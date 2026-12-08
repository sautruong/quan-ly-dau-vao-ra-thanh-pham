<?php

/**
 * production_norm — "Định mức" (8/12/2026): định mức cho 1 ĐƠN VỊ sản phẩm.
 *
 * Nguồn dữ liệu:
 *   - product_materials          : định mức (quantity_required, sort_order). CHUNG bảng với "Công thức sản xuất"
 *                                  và "Nhập giá vốn sản xuất" nên sửa ở đâu cũng khớp.
 *   - material_information       : tên, đơn vị, classification (Nguyên liệu / Bao bì trong / Bao bì ngoài / Nhãn).
 *   - raw_material_purchase_data : "Giá mua gần nhất" = Tổng GTNK / Số lượng của ngày mua mới nhất
 *                                  (bảng do view "Nhập mua hàng hóa" ghi).
 *   - production_cost_settings   : CPSX chung cho mọi sản phẩm (production_cost_rate()).
 *   - products.exclude_production_cost : sản phẩm không tính CPSX.
 *   - fgi_discontinued_products  : sản phẩm ngưng bán (ẩn khỏi danh sách).
 *   - material_purchase_prices   : bảng giá NVL — CHỈ dùng bù cho NVL chưa từng nhập mua.
 *   - branch_product_selling_prices : "Giá xuất xưởng" (view "Quản lý sản phẩm").
 *
 * GIÁ VỐN 1 đơn vị sản phẩm = Σ(định mức × giá NVL) + CPSX — tính ở pn_cost_summary(), MỘT chỗ duy nhất
 * cho danh sách "Định mức", drawer và "Qui tắc giá" bên "Xuất kho bán hàng".
 */

/** Trần của DECIMAL(14,6) — chặn trước để MySQL không cắt ngầm. */
define('PN_QTY_MAX', 99999999.0);

/**
 * Người đang đăng nhập có được xem "Định mức" không (admin, hoặc đã được gán view). Xem được thì thấy giá mua
 * từng nguyên liệu, CPSX và giá vốn.
 */
function pn_user_can_view()
{
    $user = permission_current_user();
    if (permission_is_admin($user)) return true;
    $view = permission_find_view('production_norm', 'production_norm', 'production_norm');
    return $view && permission_user_has_view((int) ($user['id'] ?? 0), (int) $view['id']);
}

/**
 * Ai được hỏi giá vốn cho "Qui tắc giá": người được vào "Xuất kho bán hàng" (chủ chốt 8/12), và người xem được
 * "Định mức". Chỉ mở TỔNG giá vốn theo sản phẩm (get_costs); giá mua từng nguyên liệu vẫn theo pn_user_can_view().
 */
function pn_user_can_price_rule()
{
    if (pn_user_can_view()) return true;
    $user = permission_current_user();
    $view = permission_find_view('warehouse_outbound', 'warehouse_outbound', 'sales_delivery_note');
    return $view && permission_user_has_view((int) ($user['id'] ?? 0), (int) $view['id']);
}

/* ============================================================
 *  Schema (tự nâng cấp khi mở view — không phải chạy SQL tay)
 * ============================================================ */

/**
 * quantity_required vốn DECIMAL(10,3): đơn vị kg thì dưới 1 g không lưu được (hương liệu, phụ gia ra 0.000).
 * Nới lên 6 số lẻ — chỉ mở rộng, không làm đổi giá trị đang có.
 */
function pn_ensure_schema()
{
    static $done = false;
    if ($done) return;
    $done = true;

    $col = db_fetch_row(
        "SELECT NUMERIC_SCALE AS scale FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_materials'
            AND COLUMN_NAME = 'quantity_required' LIMIT 1"
    );
    if ($col && (int) $col['scale'] < 6) {
        db_query("ALTER TABLE product_materials MODIFY quantity_required DECIMAL(14,6) NOT NULL");
    }
    if (db_num_rows("SHOW COLUMNS FROM products LIKE 'exclude_production_cost'") <= 0) {
        db_query("ALTER TABLE products ADD COLUMN exclude_production_cost TINYINT(1) NOT NULL DEFAULT 0");
    }
}

function pn_table_exists($table)
{
    static $cache = [];
    if (!isset($cache[$table])) {
        $t = escape_string($table);
        $cache[$table] = db_num_rows("SHOW TABLES LIKE '$t'") > 0;
    }
    return $cache[$table];
}

/**
 * Tên + địa chỉ công ty in trên phiếu — dùng CHUNG thiết lập của phiếu Share bên "Công thức sản xuất"
 * (app_settings pf_share.*), sửa 1 lần bên đó là cả hai cùng đổi.
 */
function pn_company_header()
{
    $out = [
        'company_name'    => 'VUA AN TOÀN',
        'company_address' => '1/13Z Ấp Tiền Lân, Xã Bà Điểm, TP Hồ Chí Minh, Việt Nam',
    ];
    if (!pn_table_exists('app_settings')) return $out;
    $rows = db_fetch_array("SELECT setting_key, setting_value FROM app_settings WHERE setting_key LIKE 'pf_share.%'") ?: [];
    foreach ($rows as $r) {
        $k = substr((string) $r['setting_key'], strlen('pf_share.'));
        if (isset($out[$k]) && $r['setting_value'] !== null) $out[$k] = (string) $r['setting_value'];
    }
    return $out;
}

/* ============================================================
 *  Danh sách sản phẩm
 * ============================================================ */

/**
 * Sản phẩm đang bán kèm tình trạng định mức. $product_id > 0 → chỉ 1 sản phẩm (cập nhật lại 1 dòng sau khi lưu).
 * zero_count = số dòng định mức 0; dup_count = số dòng thừa do trùng thành phần.
 */
function pn_list_products($product_id = 0)
{
    $pid = (int) $product_id;
    $where = [];
    $join_disc = '';
    if (pn_table_exists('fgi_discontinued_products')) {
        $join_disc = 'LEFT JOIN fgi_discontinued_products d ON d.product_id = p.id';
        $where[] = 'd.product_id IS NULL';
    }
    if ($pid > 0) $where[] = "p.id = $pid";
    $where_sql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $rows = db_fetch_array(
        "SELECT p.id, p.product_code, p.product_name, p.common_product_name, p.unit, p.type,
                p.category_id, c.category_name, p.image_url,
                COALESCE(s.item_count, 0) AS item_count,
                COALESCE(s.zero_count, 0) AS zero_count,
                COALESCE(s.dup_count, 0)  AS dup_count
           FROM products p
           LEFT JOIN product_categories c ON c.id = p.category_id
           LEFT JOIN (
                SELECT product_id,
                       COUNT(*) AS item_count,
                       SUM(quantity_required <= 0) AS zero_count,
                       COUNT(*) - COUNT(DISTINCT material_id) AS dup_count
                  FROM product_materials
                 GROUP BY product_id
           ) s ON s.product_id = p.id
           $join_disc
           $where_sql
          ORDER BY p.product_name ASC, p.id ASC"
    ) ?: [];

    $costs = pn_product_costs(array_column($rows, 'id'));
    foreach ($rows as &$r) {
        foreach (['id', 'category_id', 'item_count', 'zero_count', 'dup_count'] as $k) $r[$k] = (int) $r[$k];
        $r['cost'] = $costs[$r['id']] ?? null;
    }
    unset($r);
    return $rows;
}

function pn_get_product($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return null;
    $p = db_fetch_row(
        "SELECT p.id, p.product_code, p.product_name, p.common_product_name, p.unit, p.type, p.image_url,
                p.exclude_production_cost, c.category_name
           FROM products p
           LEFT JOIN product_categories c ON c.id = p.category_id
          WHERE p.id = $pid LIMIT 1"
    );
    if (!$p) return null;
    $p['id'] = (int) $p['id'];
    $p['exclude_production_cost'] = (int) $p['exclude_production_cost'] === 1;
    return $p;
}

/* ============================================================
 *  Định mức của 1 sản phẩm
 * ============================================================ */

/** Dòng định mức thô theo đúng thứ tự đã lưu. LEFT JOIN để NVL đã bị xoá vẫn hiện (không âm thầm biến mất). */
function pn_get_rows($product_id, $for_update = false)
{
    $pid = (int) $product_id;
    $lock = $for_update ? ' FOR UPDATE' : '';
    return db_fetch_array(
        "SELECT id, material_id, quantity_required, sort_order
           FROM product_materials
          WHERE product_id = $pid
          ORDER BY sort_order ASC, id ASC$lock"
    ) ?: [];
}

/**
 * Dấu vân tay của định mức. Form sửa giữ dấu lúc mở; lúc lưu mà khác (vừa sửa ở "Công thức sản xuất"
 * / "Nhập giá vốn sản xuất" / máy khác) thì từ chối, tránh đè mất thay đổi của người khác.
 */
function pn_version(array $rows)
{
    $sig = [];
    foreach ($rows as $r) {
        $sig[] = (int) $r['id'] . ':' . (int) $r['material_id'] . ':'
               . number_format((float) $r['quantity_required'], 6, '.', '') . ':' . (int) $r['sort_order'];
    }
    sort($sig);
    return md5(implode('|', $sig));
}

/**
 * Giá mua gần nhất của từng NVL: Tổng GTNK / Số lượng của NGÀY mua mới nhất.
 * Cùng ngày mua nhiều nơi → gộp (tổng tiền / tổng số lượng). Dòng 0 đồng (hàng tặng, mẫu) không tính là giá mua.
 * @return array [material_id => ['price' => float, 'date' => 'Y-m-d', 'suppliers' => string]]
 */
function pn_latest_purchase_prices(array $material_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $material_ids))));
    if (!$ids || !pn_table_exists('raw_material_purchase_data')) return [];
    $in = implode(',', $ids);
    $rows = db_fetch_array(
        "SELECT r.material_id,
                DATE(r.created_at) AS buy_date,
                SUM(r.total_inventory_value) / SUM(r.quantity) AS price,
                GROUP_CONCAT(DISTINCT s.supplier_name SEPARATOR ', ') AS suppliers
           FROM raw_material_purchase_data r
          INNER JOIN (
                SELECT material_id, MAX(DATE(created_at)) AS last_date
                  FROM raw_material_purchase_data
                 WHERE material_id IN ($in) AND quantity > 0 AND total_inventory_value > 0
                 GROUP BY material_id
          ) t ON t.material_id = r.material_id AND DATE(r.created_at) = t.last_date
           LEFT JOIN suppliers s ON s.id = r.supplier_id
          WHERE r.quantity > 0 AND r.total_inventory_value > 0
          GROUP BY r.material_id, DATE(r.created_at)"
    ) ?: [];

    $out = [];
    foreach ($rows as $r) {
        $out[(int) $r['material_id']] = [
            'price'     => (float) $r['price'],
            'date'      => (string) $r['buy_date'],
            'suppliers' => (string) $r['suppliers'],
        ];
    }
    return $out;
}

/**
 * Giá trong bảng giá NVL (dòng mới nhất): ưu tiên giá đã gồm chi phí mua — cùng cách đọc với giá vốn 632.
 * @return array [material_id => ['price' => float, 'date' => 'Y-m-d']]
 */
function pn_list_prices(array $material_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $material_ids))));
    if (!$ids || !pn_table_exists('material_purchase_prices')) return [];
    $rows = db_fetch_array(
        "SELECT material_id, purchase_price, purchase_price_includes_purchase_cost AS inc, last_updated_at
           FROM material_purchase_prices
          WHERE material_id IN (" . implode(',', $ids) . ")
          ORDER BY material_id ASC, last_updated_at DESC, id DESC"
    ) ?: [];

    $out = [];
    $seen = [];
    foreach ($rows as $r) {
        $mid = (int) $r['material_id'];
        if (isset($seen[$mid])) continue;
        $seen[$mid] = true;
        $price = ($r['inc'] !== null && (float) $r['inc'] != 0.0) ? (float) $r['inc'] : (float) $r['purchase_price'];
        if ($price > 0) $out[$mid] = ['price' => $price, 'date' => substr((string) $r['last_updated_at'], 0, 10)];
    }
    return $out;
}

/**
 * Giá NVL dùng để tính giá vốn: GIÁ MUA GẦN NHẤT; NVL chưa từng nhập mua thì lấy bảng giá NVL.
 * 'source' = 'purchase' | 'list'. 'list_price' chỉ có khi bảng giá lệch giá mua quá 1% (để soát lại).
 * @return array [material_id => ['price','date','suppliers','source','list_price'?]]
 */
function pn_material_prices(array $material_ids)
{
    $out  = [];
    $list = pn_list_prices($material_ids);
    foreach (pn_latest_purchase_prices($material_ids) as $mid => $p) {
        $p['source'] = 'purchase';
        if (isset($list[$mid]) && abs($list[$mid]['price'] - $p['price']) > 0.01 * $p['price']) {
            $p['list_price'] = $list[$mid]['price'];
        }
        $out[$mid] = $p;
    }
    foreach ($list as $mid => $p) {
        if (!isset($out[$mid])) $out[$mid] = $p + ['suppliers' => '', 'source' => 'list'];
    }
    return $out;
}

/**
 * Giá vốn 1 đơn vị sản phẩm từ các dòng định mức.
 * status: 'none'    = chưa có định mức → chưa có giá vốn (total = null)
 *         'partial' = có thành phần chưa có giá / định mức 0 / bị trùng → total chưa đáng tin
 *         'full'    = tính đủ
 *
 * @param array $rows   [['material_id' => int, 'quantity_required' => float], ...]
 * @param array $prices kết quả pn_material_prices()
 */
function pn_cost_summary(array $rows, array $prices, $cpsx)
{
    $sum = 0.0;
    $no_price = 0;
    $zero = 0;
    $dup = 0;
    $seen = [];
    foreach ($rows as $r) {
        $mid = (int) $r['material_id'];
        $qty = (float) $r['quantity_required'];
        if (isset($seen[$mid])) $dup++;
        $seen[$mid] = true;
        $price = isset($prices[$mid]) ? (float) $prices[$mid]['price'] : 0.0;
        if ($price <= 0) $no_price++;
        if ($qty <= 0) $zero++;
        $sum += $qty * $price;
    }
    $status = !$rows ? 'none' : (($no_price || $zero || $dup) ? 'partial' : 'full');
    return [
        'status'   => $status,
        'total'    => $rows ? $sum + (float) $cpsx : null,
        'no_price' => $no_price,
        'zero'     => $zero,
        'dup'      => $dup,
    ];
}

/** "Giá xuất xưởng" (view "Quản lý sản phẩm") — cùng nguồn với đơn giá mặc định bên xuất kho bán hàng. */
function pn_selling_prices(array $product_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $product_ids))));
    if (!$ids || !pn_table_exists('branch_product_selling_prices')) return [];
    $rows = db_fetch_array(
        "SELECT product_id, selling_price FROM branch_product_selling_prices
          WHERE product_id IN (" . implode(',', $ids) . ") ORDER BY id ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) $out[(int) $r['product_id']] = (float) $r['selling_price']; // dòng id lớn nhất thắng
    return $out;
}

/**
 * Giá vốn của nhiều sản phẩm một lượt.
 * @return array [product_id => pn_cost_summary() + ['sell_price' => float]]
 */
function pn_product_costs(array $product_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $product_ids))));
    if (!$ids) return [];
    $in = implode(',', $ids);

    $bom = [];
    $material_ids = [];
    foreach (db_fetch_array("SELECT product_id, material_id, quantity_required FROM product_materials WHERE product_id IN ($in)") ?: [] as $r) {
        $bom[(int) $r['product_id']][] = $r;
        $material_ids[] = (int) $r['material_id'];
    }
    $prices = pn_material_prices($material_ids);
    $sell   = pn_selling_prices($ids);
    $rate   = function_exists('production_cost_rate') ? production_cost_rate() : 6000.0;

    $out = [];
    foreach (db_fetch_array("SELECT id, exclude_production_cost FROM products WHERE id IN ($in)") ?: [] as $p) {
        $pid  = (int) $p['id'];
        $cpsx = (int) $p['exclude_production_cost'] === 1 ? 0.0 : $rate;
        $out[$pid] = pn_cost_summary($bom[$pid] ?? [], $prices, $cpsx) + ['sell_price' => $sell[$pid] ?? 0.0];
    }
    return $out;
}

/** @return array [material_id => [file_path, ...]] */
function pn_material_images(array $material_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $material_ids))));
    if (!$ids || !pn_table_exists('material_images')) return [];
    $rows = db_fetch_array(
        "SELECT material_id, file_path FROM material_images
          WHERE material_id IN (" . implode(',', $ids) . ") ORDER BY id ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) $out[(int) $r['material_id']][] = (string) $r['file_path'];
    return $out;
}

/** Toàn bộ NVL cho ô "Thêm thành phần" (vài trăm dòng — lọc không dấu ở trình duyệt). */
function pn_list_materials()
{
    $rows = db_fetch_array(
        "SELECT id, material_code, material_name, common_material_name, unit, classification
           FROM material_information
          ORDER BY material_name ASC"
    ) ?: [];
    $ids    = array_column($rows, 'id');
    $prices = pn_material_prices($ids);
    $images = pn_material_images($ids);
    foreach ($rows as &$r) {
        $r['id']     = (int) $r['id'];
        $r['price']  = $prices[$r['id']] ?? null;
        $r['images'] = $images[$r['id']] ?? [];
    }
    unset($r);
    return $rows;
}

/** Dữ liệu đầy đủ cho modal xem/sửa. null nếu không có sản phẩm. */
function pn_get_detail($product_id)
{
    $product = pn_get_product($product_id);
    if (!$product) return null;
    $pid = $product['id'];

    $rows = db_fetch_array(
        "SELECT pm.id, pm.material_id, pm.quantity_required, pm.sort_order,
                mi.material_code, mi.material_name, mi.common_material_name, mi.unit, mi.classification
           FROM product_materials pm
           LEFT JOIN material_information mi ON mi.id = pm.material_id
          WHERE pm.product_id = $pid
          ORDER BY pm.sort_order ASC, pm.id ASC"
    ) ?: [];

    $mids   = array_column($rows, 'material_id');
    $prices = pn_material_prices($mids);
    $images = pn_material_images($mids);

    $items = [];
    foreach ($rows as $r) {
        $mid = (int) $r['material_id'];
        $items[] = [
            'id'                   => (int) $r['id'],
            'material_id'          => $mid,
            'quantity'             => (float) $r['quantity_required'],
            'material_code'        => (string) $r['material_code'],
            'material_name'        => $r['material_name'] !== null ? (string) $r['material_name'] : ('NVL đã xoá #' . $mid),
            'common_material_name' => (string) $r['common_material_name'],
            'unit'                 => (string) $r['unit'],
            'classification'       => (string) $r['classification'],
            'price'                => $prices[$mid] ?? null,
            'images'               => $images[$mid] ?? [],
        ];
    }

    $rate = function_exists('production_cost_rate') ? production_cost_rate() : 6000.0;

    return [
        'product' => $product,
        'items'   => $items,
        'cpsx'    => [
            'rate'     => $rate,
            'excluded' => $product['exclude_production_cost'],
            'value'    => $product['exclude_production_cost'] ? 0.0 : $rate,
        ],
        'cost'       => pn_cost_summary($rows, $prices, $product['exclude_production_cost'] ? 0.0 : $rate),
        'sell_price' => pn_selling_prices([$pid])[$pid] ?? 0.0,
        'version'    => pn_version($rows),
    ];
}

/* ============================================================
 *  Lưu định mức
 * ============================================================ */

/**
 * Ghi định mức của 1 sản phẩm theo đúng danh sách + thứ tự trên form.
 * Dòng còn giữ thì UPDATE (giữ nguyên id), dòng mới INSERT, dòng bỏ đi DELETE; sort_order = vị trí 1..n.
 *
 * @param array  $items   [['id' => pm_id|0, 'material_id' => int, 'quantity' => string|float], ...]
 * @param string $version dấu vân tay lúc mở form
 * @return array ['success' => bool, 'message' => string, 'conflict' => bool]
 */
function pn_save_norm($product_id, array $items, $version)
{
    global $conn;
    $fail = static function ($message, $conflict = false) {
        return ['success' => false, 'message' => $message, 'conflict' => $conflict];
    };

    $pid = (int) $product_id;
    if (!pn_get_product($pid)) return $fail('Không tìm thấy sản phẩm.');
    if (count($items) > 200) return $fail('Quá nhiều thành phần.');

    // 1) Chuẩn hóa + chặn dữ liệu sai TRƯỚC khi đụng bảng.
    $clean = [];
    $seen  = [];
    foreach ($items as $it) {
        if (!is_array($it)) return $fail('Dữ liệu thành phần không hợp lệ.');
        $mid = (int) ($it['material_id'] ?? 0);
        $raw = $it['quantity'] ?? null;
        if ($mid <= 0) return $fail('Có thành phần chưa chọn nguyên vật liệu.');
        if (!is_numeric($raw)) return $fail('Có thành phần chưa nhập định mức.');
        $qty = (float) $raw;
        if (!is_finite($qty) || $qty < 0 || $qty > PN_QTY_MAX) return $fail('Định mức phải là số từ 0 trở lên và không quá lớn.');
        if (isset($seen[$mid])) return $fail('Có thành phần bị trùng. Hãy gộp lại thành một dòng rồi lưu.');
        $seen[$mid] = true;
        $clean[] = [
            'id'          => (int) ($it['id'] ?? 0),
            'material_id' => $mid,
            'quantity'    => number_format($qty, 6, '.', ''),
        ];
    }

    // 2) Ghi trong 1 transaction, khóa các dòng của sản phẩm rồi mới so dấu vân tay.
    mysqli_begin_transaction($conn);
    $old = pn_get_rows($pid, true);
    if (pn_version($old) !== (string) $version) {
        mysqli_rollback($conn);
        return $fail('Định mức này vừa được sửa ở nơi khác. Hãy mở lại để xem số mới rồi sửa tiếp.', true);
    }

    $old_by_id = [];
    foreach ($old as $r) $old_by_id[(int) $r['id']] = (int) $r['material_id'];

    $kept = [];
    foreach ($clean as &$c) {
        // id lạ (không thuộc sản phẩm này) hoặc dùng lại 2 lần → coi như dòng mới.
        if (!isset($old_by_id[$c['id']]) || isset($kept[$c['id']])) $c['id'] = 0;
        if ($c['id'] > 0) $kept[$c['id']] = true;

        // NVL mới đưa vào phải có thật; NVL đã xoá nhưng đang nằm sẵn trong dòng cũ thì cho giữ nguyên.
        $is_same_old = $c['id'] > 0 && $old_by_id[$c['id']] === $c['material_id'];
        if (!$is_same_old && !db_fetch_row("SELECT id FROM material_information WHERE id = {$c['material_id']} LIMIT 1")) {
            mysqli_rollback($conn);
            return $fail('Có nguyên vật liệu không còn trong danh mục.');
        }
    }
    unset($c);

    foreach (array_keys($old_by_id) as $old_id) {
        if (!isset($kept[$old_id])) db_delete('product_materials', "id = $old_id AND product_id = $pid");
    }
    foreach ($clean as $i => $c) {
        $data = [
            'material_id'       => $c['material_id'],
            'quantity_required' => $c['quantity'],
            'sort_order'        => $i + 1,
        ];
        if ($c['id'] > 0) {
            db_update('product_materials', $data, "id = {$c['id']} AND product_id = $pid");
        } else {
            db_insert('product_materials', ['product_id' => $pid] + $data);
        }
    }
    mysqli_commit($conn);

    return ['success' => true, 'message' => '', 'conflict' => false];
}
