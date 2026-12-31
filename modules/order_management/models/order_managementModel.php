<?php
/**
 * order_management model — phía NHÀ MÁY nhận đơn từ chi nhánh.
 * Tái dùng bảng factory_order_sales_history (do sell_factory "Gửi nhà máy" đẩy vào).
 *
 * Quy ước ký hiệu kiện (bao bì ngoài): Bao -> B, Thùng -> T, còn lại -> K.
 */

// Khách con của chi nhánh (2/12/2026) — chỉ dùng ở tạo đơn + gửi soạn hàng, xem libraries/branch_customers.php.
require_once __DIR__ . '/../../../libraries/branch_customers.php';

/** Nhắc "trước bốc hàng" theo chi nhánh (Điểm nhắc) — mảng note áp dụng cho $customer_id. */
function om_get_branch_pickup_reminders($customer_id)
{
    require_once __DIR__ . '/../../../libraries/reminder_points.php';
    rp_ensure_tables();
    return rp_get_branch_reminders_for_customer($customer_id);
}

/** Nhắc "trước bốc hàng" theo sản phẩm (Điểm nhắc) — 1 note áp dụng cho $product_id. */
function om_get_product_pickup_note($product_id)
{
    require_once __DIR__ . '/../../../libraries/reminder_points.php';
    rp_ensure_tables();
    return rp_get_product_pickup_note($product_id);
}

/* =====================================================================
 *  "XEM HÀNG THIẾU" (modal Xem đơn hàng) — đối chiếu công thức (product_materials)
 *  với tồn NVL để quyết định có sản xuất bù đủ số thiếu hay không.
 * ===================================================================== */

/**
 * Nhân định mức từng thành phần công thức (product_materials) của 1 SP với
 * số lượng đang thiếu ($shortage_qty) rồi đối chiếu tồn NVL hiện có.
 * Trả về danh sách thành phần + quyết định tổng ('enough' true/false) + lý do.
 */
function om_check_shortage_recipe($product_id, $shortage_qty)
{
    $pid  = (int) $product_id;
    $need = (float) $shortage_qty;
    if ($pid <= 0 || $need <= 0) return ['ok' => false, 'msg' => 'Thiếu dữ liệu'];

    $rows = db_fetch_array(
        "SELECT pm.material_id, pm.quantity_required AS quantity,
                COALESCE(NULLIF(mi.common_material_name, ''), mi.material_name) AS material_name,
                mi.unit, COALESCE(inv.quantity, 0) AS stock
         FROM product_materials pm
         JOIN material_information mi ON mi.id = pm.material_id
         LEFT JOIN material_inventory inv ON inv.material_id = pm.material_id
         WHERE pm.product_id = $pid
         ORDER BY pm.sort_order ASC, pm.id ASC"
    ) ?: [];

    if (!$rows) return ['ok' => true, 'has_recipe' => false, 'components' => [], 'enough' => null, 'reason' => ''];

    $components  = [];
    $short_lines = [];
    $idx = 0;
    foreach ($rows as $r) {
        $idx++;
        $required = (float) $r['quantity'] * $need;
        $stock    = (float) $r['stock'];
        $short    = round($required - $stock, 3);
        if ($short < 0) $short = 0;
        $name = (string) $r['material_name'];
        $unit = (string) $r['unit'];
        $components[] = [
            'idx'      => $idx,
            'name'     => $name,
            'unit'     => $unit,
            'required' => $required,
            'stock'    => $stock,
            'short'    => $short,
            'enough'   => $short <= 0,
        ];
        if ($short > 0) {
            $short_lines[] = 'Thành phần số ' . $idx . ' (' . $name . ') bị thiếu tồn '
                . rtrim(rtrim(number_format($short, 2, '.', ''), '0'), '.') . ($unit !== '' ? ' ' . $unit : '');
        }
    }
    $enough = empty($short_lines);
    return [
        'ok'         => true,
        'has_recipe' => true,
        'components' => $components,
        'enough'     => $enough,
        'reason'     => $enough ? '' : ('Không sản xuất đủ do ' . implode('; ', $short_lines) . '.'),
    ];
}

/* =====================================================================
 *  QUY ĐỔI KIỆN
 * ===================================================================== */

/** Ký hiệu kiện từ tên bao bì ngoài. */
function om_kien_letter($short_name)
{
    $s = mb_strtolower(trim((string) $short_name), 'UTF-8');
    if ($s === '') return '';
    if (mb_strpos($s, 'bao') !== false) return 'B';
    if (mb_strpos($s, 'thùng') !== false || mb_strpos($s, 'thung') !== false) return 'T';
    return 'K';
}

/**
 * Quy đổi 1 số lượng (đơn vị nhỏ) sang ký hiệu kiện.
 *  vd 90 gói, 30 gói/bao -> "3B"; 65 chai, 12 chai/thùng -> "5T 5".
 * Trả ['text','whole','letter','rem'].
 */
function om_qty_to_kien($qty, $ops_qty, $short_name, $unit = '')
{
    $qty     = (float) $qty;
    $ops_qty = (float) $ops_qty;
    $unit    = trim((string) $unit);

    if ($ops_qty <= 0) {
        // Không có quy cách ngoài -> giữ nguyên đơn vị nhỏ.
        $n = rtrim(rtrim(number_format($qty, 2, '.', ''), '0'), '.');
        return ['text' => $n . ($unit !== '' ? ' ' . $unit : ''), 'whole' => 0, 'letter' => '', 'rem' => $qty];
    }
    $letter = om_kien_letter($short_name);
    $whole  = (int) floor($qty / $ops_qty);
    $rem    = $qty - $whole * $ops_qty;
    $rem_n  = rtrim(rtrim(number_format($rem, 2, '.', ''), '0'), '.');

    if ($whole === 0) {
        // Chưa đủ 1 kiện -> hiển thị số lẻ theo đơn vị nhỏ (vd "7 gói").
        $text = $rem_n . ($unit !== '' ? ' ' . $unit : '');
    } else {
        $text = $whole . $letter;
        if ($rem > 0) $text .= ' ' . $rem_n;
    }
    return ['text' => $text, 'whole' => $whole, 'letter' => $letter, 'rem' => $rem];
}

/** Tồn kho quy đổi sang kiện, dạng "23B 11". */
function om_inventory_kien($stock, $ops_qty, $short_name, $unit = '')
{
    return om_qty_to_kien($stock, $ops_qty, $short_name, $unit)['text'];
}

/* =====================================================================
 *  THÔNG TIN SẢN PHẨM (cho làm giàu đơn + nhập tay phiếu soạn)
 * ===================================================================== */

/** Bao bì ngoài + tồn hiện tại + đơn vị của 1 sản phẩm. */
function om_get_product_packaging($product_id)
{
    pack_heal_outer_specs();   // điền quy cách (chữ -> bảng cấu trúc) cho SP còn trống, 1 lần/request
    $product_id = (int) $product_id;
    $sql = "SELECT
                p.id AS product_id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                COALESCE(NULLIF(p.unit, ''), pib.unit) AS unit,
                COALESCE(ops.quantity, 0)   AS ops_qty,
                ops.outer_packaging_short_name AS short_name,
                COALESCE(fgi.quantity, 0)   AS stock,
                COALESCE(pw.weight_kg, 0)   AS weight_kg,
                COALESCE(pp.system_price,0) AS system_price,
                p.image_url                 AS image_url
            FROM products p
            LEFT JOIN product_info_basic pib ON pib.product_id = p.id
            LEFT JOIN outer_packaging_specifications ops ON ops.product_id = p.id
            LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
            LEFT JOIN product_weights pw ON pw.product_id = p.id
            LEFT JOIN product_prices  pp ON pp.product_id = p.id
            WHERE p.id = $product_id
            LIMIT 1";
    return db_fetch_row($sql);
}

/**
 * Đường dẫn ảnh sản phẩm dùng cho <img> (products.image_url lưu tương đối với public/images/) — cùng quy tắc với
 * sf_product_image_src() của sell_factory ("Đơn hiện tại"). Trả '' nếu SP chưa có ảnh -> JS vẽ ô tròn xám thay thế.
 */
function om_product_image_src($image_url)
{
    $image_url = trim((string) $image_url);
    return $image_url === '' ? '' : 'public/images/' . $image_url;
}

/** Thông tin SP cho 1 dòng phiếu soạn nhập tay (gồm quy đổi kiện). */
function om_get_product_for_slip($product_id)
{
    $row = om_get_product_packaging($product_id);
    if (!$row) return null;
    $row['item_type'] = 'product';
    $row['image_url'] = om_product_image_src($row['image_url'] ?? '');   // ảnh bên trái tên SP ở "Thêm đơn hàng thủ công"
    $row['ops_qty']    = (int) $row['ops_qty'];
    $row['stock']      = (float) $row['stock'];
    $row['weight_kg']  = (float) ($row['weight_kg'] ?? 0);
    $row['system_price'] = (float) ($row['system_price'] ?? 0);
    $row['letter']     = om_kien_letter($row['short_name']);
    $row['inv_kien']   = om_inventory_kien($row['stock'], $row['ops_qty'], $row['short_name'], $row['unit']);
    $row['pack_label'] = ($row['ops_qty'] > 0 && $row['short_name'])
        ? ($row['ops_qty'] . ' ' . $row['unit'] . '/' . mb_strtolower($row['short_name'], 'UTF-8'))
        : '';
    $smap = om_slip_order_map([(int) $row['product_id']]);
    $row['sort_order'] = $smap[(int) $row['product_id']] ?? null;
    $row['reminder_note'] = om_get_product_pickup_note((int) $row['product_id']);
    return $row;
}

/** Thông tin 1 NVL bao bì cho 1 dòng phiếu soạn nhập tay (không có quy cách ngoài). */
function om_get_material_for_slip($material_id)
{
    $mid = (int) $material_id;
    // Giá bán NVL cho chi nhánh = selling_price mới nhất trong branch_material_selling_prices —
    // CÙNG nguồn với sf_get_material_order_info() (sell_factory). Trước đây hardcode 0 làm mọi
    // dòng NVL thêm qua order_management (Xem đơn/đơn thủ công/phiếu soạn) mất giá trị.
    // TÊN THƯỜNG GỌI cho gọn — tên gốc của NVL dài lê thê ("Nguyên liệu thực phẩm: Bột kem
    // không sữa - Non Dairy Creamer FES 70"), dán lên phiếu soạn thì tràn hết dòng. Phải
    // khớp với ô gợi ý (om_search_products) kẻo chọn một tên mà dòng hiện tên khác.
    $row = db_fetch_row(
        "SELECT m.id AS product_id,
                COALESCE(NULLIF(m.common_material_name, ''), m.material_name) AS product_name,
                m.unit,
                COALESCE(minv.quantity, 0) AS stock,
                COALESCE((
                    SELECT b.selling_price
                    FROM branch_material_selling_prices b
                    WHERE b.material_id = m.id
                    ORDER BY b.updated_at DESC, b.id DESC
                    LIMIT 1
                ), 0) AS system_price
         FROM material_information m
         LEFT JOIN material_inventory minv ON minv.material_id = m.id
         WHERE m.id = $mid LIMIT 1"
    );
    if (!$row) return null;
    $row['item_type']    = 'material';
    $row['image_url']    = '';   // NVL không có ảnh -> ô tròn xám như "Đơn hiện tại"
    $row['ops_qty']      = 0;
    $row['short_name']   = '';
    $row['letter']       = '';
    $row['stock']        = (float) $row['stock'];
    $row['weight_kg']    = 0.0;
    $row['system_price'] = (float) $row['system_price'];
    $row['inv_kien']     = om_inventory_kien($row['stock'], 0, '', $row['unit']);
    $row['pack_label']   = '';
    $row['sort_order']   = null; // NVL luôn ở nhóm cuối, không gắn thứ tự
    return $row;
}

/**
 * Auto-complete cho nhập tay phiếu soạn: products + NVL bao bì (trong/ngoài).
 * Trả {type:'product'|'material', product_id, name, unit}.
 */
function om_search_products($keyword)
{
    $keyword = escape_string($keyword);
    $sql = "SELECT 'product' AS type, p.id AS product_id,
                   COALESCE(NULLIF(p.common_product_name, ''), p.product_name) COLLATE utf8mb4_general_ci AS name,
                   COALESCE(NULLIF(p.unit, ''), pib.unit) COLLATE utf8mb4_general_ci AS unit
            FROM products p
            LEFT JOIN product_info_basic pib ON pib.product_id = p.id
            WHERE p.product_name LIKE '%$keyword%' OR p.product_code LIKE '%$keyword%'
               OR p.common_product_name LIKE '%$keyword%'
            UNION ALL
            SELECT 'material' AS type, m.id AS product_id,
                   COALESCE(NULLIF(m.common_material_name, ''), m.material_name) COLLATE utf8mb4_general_ci AS name,
                   m.unit COLLATE utf8mb4_general_ci AS unit
            FROM material_information m
            WHERE m.classification IN ('Bao bì trong', 'Bao bì ngoài')
              AND (m.material_name LIKE '%$keyword%' OR m.material_code LIKE '%$keyword%'
                   OR m.common_material_name LIKE '%$keyword%')
            ORDER BY name ASC
            LIMIT 20";
    return db_fetch_array($sql) ?: [];
}

/**
 * Dữ liệu prefill cho phiếu xuất kho bán hàng (sales_delivery_note) từ 1 đơn.
 * Trả {customer_id, customer_name, items:[{product_id,item_type,product_name,quantity,unit,weight_kg,unit_price}]}.
 */
function om_get_order_prefill($id)
{
    $o = om_get_order($id);
    if (!$o) return null;
    $items = [];
    foreach ($o['items'] as $it) {
        $isMat = !empty($it['material_id']);
        $name  = (string) $it['product_name'];
        // Chứng từ xuất kho phải ghi TÊN PHỔ THÔNG (products.product_name chính thức) —
        // khác với product_name ở trên vốn ưu tiên "tên thường gọi" (common_product_name)
        // chỉ để tiện nhận diện trên phiếu soạn nội bộ.
        if (!$isMat && (int) $it['product_id'] > 0) {
            $official = om_get_official_product_name((int) $it['product_id']);
            if ($official !== '') $name = $official;
        }
        $items[] = [
            'product_id'   => $isMat ? (int) $it['material_id'] : (int) $it['product_id'],
            'item_type'    => $isMat ? 'material' : 'product',
            'product_name' => $name,
            'quantity'     => (float) $it['qt_order'],
            'unit'         => (string) $it['unit'],
            'weight_kg'    => (float) $it['weight_kg'],
            'unit_price'   => (float) $it['system_price'],
        ];
    }
    // XUẤT KHO BÁN HÀNG LUÔN GHI KHÁCH MẸ (anh Sáu chốt 2/12/2026): đơn có thể gắn khách con (Khách A của PLHCM) để soạn hàng + giao
    // đúng điểm đến, nhưng phiếu xuất kho / doanh số / khối lượng vẫn thuộc khách chính. Nên tên ở đây lấy thẳng từ bảng
    // customers theo customer_id (khách mẹ) — không bao giờ lấy tên khách con từ đơn hay từ phiếu soạn.
    $parent_name = trim((string) ($o['c_name'] ?? ''));
    if ($parent_name === '') $parent_name = (string) ($o['customer_name'] ?? '');
    return [
        'customer_id'   => (int) ($o['customer_id'] ?? 0),
        'customer_name' => $parent_name,
        'items'         => $items,
    ];
}

/** Tên phổ thông chính thức (products.product_name) — dùng cho chứng từ xuất kho. */
function om_get_official_product_name($product_id)
{
    $row = db_fetch_row('SELECT product_name FROM products WHERE id = ' . (int) $product_id . ' LIMIT 1');
    return $row ? (string) $row['product_name'] : '';
}

/* =====================================================================
 *  THỨ TỰ HIỂN THỊ SẢN PHẨM TRÊN PHIẾU SOẠN (nhà máy tự cấu hình)
 *  Giống cơ chế sf_product_display_order của order_factory nhưng bảng riêng.
 * ===================================================================== */

function om_ensure_slip_order_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS om_slip_display_order (
        product_id INT NOT NULL PRIMARY KEY,
        sort_order INT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Toàn bộ SP + thứ tự hiển thị hiện tại (cho modal cài đặt phiếu soạn). */
function om_get_products_with_slip_order()
{
    om_ensure_slip_order_table();
    return db_fetch_array(
        "SELECT p.id AS product_id, p.product_name, pc.category_name, pdo.sort_order
         FROM products p
         LEFT JOIN product_categories pc ON pc.id = p.category_id
         LEFT JOIN om_slip_display_order pdo ON pdo.product_id = p.id
         ORDER BY pc.id ASC, (pdo.sort_order IS NULL) ASC, pdo.sort_order ASC, p.product_name ASC"
    ) ?: [];
}

/** Ghi đè thứ tự hiển thị phiếu soạn. $map = [product_id => sort|''|null]. */
function om_save_slip_order($map)
{
    om_ensure_slip_order_table();
    if (!is_array($map)) return false;
    foreach ($map as $pid => $order) {
        $pid = (int) $pid;
        if ($pid <= 0) continue;
        $has = ($order !== '' && $order !== null && is_numeric($order));
        if ($has) {
            $ord = (int) $order;
            $exists = db_num_rows("SELECT 1 FROM om_slip_display_order WHERE product_id = $pid") > 0;
            if ($exists) db_update('om_slip_display_order', ['sort_order' => $ord], "product_id = $pid");
            else db_insert('om_slip_display_order', ['product_id' => $pid, 'sort_order' => $ord]);
        } else {
            db_delete('om_slip_display_order', "product_id = $pid");
        }
    }
    return true;
}

/** Map [product_id => sort_order] cho danh sách product id. */
function om_slip_order_map($pids)
{
    om_ensure_slip_order_table();
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) $pids), static fn($v) => $v > 0)));
    if (!$ids) return [];
    $in   = implode(',', $ids);
    $rows = db_fetch_array("SELECT product_id, sort_order FROM om_slip_display_order WHERE product_id IN ($in)") ?: [];
    $map  = [];
    foreach ($rows as $r) $map[(int) $r['product_id']] = $r['sort_order'];
    return $map;
}

/* =====================================================================
 *  CÀI ĐẶT: tự xóa (ẩn) đơn đã bốc sau X ngày — dùng chung bảng key-value
 *  app_settings (giống print_settings.php / system_settings.php), prefix 'om.'.
 * ===================================================================== */

function om_settings_ensure_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS app_settings (
        setting_key   VARCHAR(100) NOT NULL,
        setting_value TEXT DEFAULT NULL,
        PRIMARY KEY (setting_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

// key app_settings: 'om.auto_delete_picked_days'; giá trị hợp lệ: 0 (tắt), 1, 3, 7, 30 ngày.

/** Số ngày sau khi "đã bốc" thì tự xóa (ẩn) đơn; 0 = tắt (mặc định). */
function om_get_auto_delete_days()
{
    om_settings_ensure_table();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'om.auto_delete_picked_days' LIMIT 1");
    $v = $row ? (int) $row['setting_value'] : 0;
    return in_array($v, [0, 1, 3, 7, 30], true) ? $v : 0;
}

function om_set_auto_delete_days($days)
{
    om_settings_ensure_table();
    $days = (int) $days;
    if (!in_array($days, [0, 1, 3, 7, 30], true)) return false;
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'om.auto_delete_picked_days'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => (string) $days], "setting_key = 'om.auto_delete_picked_days'");
    else db_insert('app_settings', ['setting_key' => 'om.auto_delete_picked_days', 'setting_value' => (string) $days]);
    return true;
}

/** Điều kiện SQL của đơn "Đã bốc" quá hạn giữ: $days ngày, tính từ lúc đánh dấu. $t: tiền tố bảng, vd 'h.'. */
function om_picked_expired_sql($days, $t = '')
{
    return "{$t}picked = 1 AND {$t}picked_at IS NOT NULL AND {$t}picked_at <= DATE_SUB(NOW(), INTERVAL " . (int) $days . " DAY)";
}

/**
 * Tự xóa (ẩn, không xóa cứng — giống om_delete_order) các đơn đã đánh dấu
 * "Đã bốc" quá X ngày theo cài đặt. Date-driven: gọi mỗi lần tải trang
 * branch_orders, không cần cron.
 */
function om_apply_auto_delete_picked()
{
    $days = om_get_auto_delete_days();
    if ($days <= 0) return;
    om_ensure_order_flags();
    $rows = db_fetch_array(
        "SELECT id FROM factory_order_sales_history
         WHERE factory_hidden = 0 AND " . om_picked_expired_sql($days)
    ) ?: [];
    foreach ($rows as $r) om_delete_order((int) $r['id']);
}

/** Danh sách chi nhánh (customers) cho select khi in phiếu nhập tay. */
function om_get_customers()
{
    return db_fetch_array(
        "SELECT id, name, short_name, receiver, secondary_color FROM customers ORDER BY name ASC"
    ) ?: [];
}

/**
 * Khách con của chi nhánh đang dùng, nhóm theo khách mẹ: [customer_id => [khách con, ...]] —
 * ô chọn khách ở "Thêm đơn hàng thủ công" xếp khách con ngay dưới khách mẹ của nó.
 */
function om_get_branch_customers_by_parent()
{
    return bc_list_by_parent();
}

/**
 * Tách khách con ra khỏi hàng đơn (các cột bc_* do JOIN branch_customers đổ vào) -> mảng gọn hoặc null.
 * Màu: khách con có màu riêng thì dùng, không thì theo màu khách mẹ ($parent_color).
 */
function om_take_sub_customer(array &$r, $parent_color = '')
{
    $id   = (int) ($r['branch_customer_id'] ?? 0);
    $name = trim((string) ($r['bc_name'] ?? ''));
    $sub  = null;
    if ($id > 0 && $name !== '') {
        $short = trim((string) ($r['bc_short'] ?? ''));
        $own   = bc_color($r['bc_color'] ?? '');
        $par   = bc_color($parent_color);
        $sub = [
            'id'       => $id,
            'name'     => $name,
            'short'    => $short,
            'label'    => bc_label($name, $short),
            'address'  => trim((string) ($r['bc_address'] ?? '')),
            'receiver' => trim((string) ($r['bc_receiver'] ?? '')),
            'phone'    => trim((string) ($r['bc_phone'] ?? '')),
            'color'    => $own !== '' ? $own : ($par !== '' ? $par : '#16a34a'),
        ];
    }
    unset($r['bc_name'], $r['bc_short'], $r['bc_address'], $r['bc_receiver'], $r['bc_phone'], $r['bc_color']);
    return $sub;
}

/**
 * Tồn kho thành phẩm nhóm theo danh mục — cột trái của view "Thêm đơn hàng thủ công" (giống cột tồn của "Đơn hiện tại" ở
 * sell_factory/order_factory: cùng nguồn finished_goods_inventory, cùng thứ tự hiển thị sf_product_display_order nếu có).
 * Chỉ SP còn tồn > 0. Trả [{category_id, category_name, products:[{product_id, name, unit, qty, inv}]}].
 */
function om_stock_groups_for_new_order()
{
    pack_heal_outer_specs();   // điền quy cách (chữ -> bảng cấu trúc) cho SP còn trống, 1 lần/request
    $has_order = db_num_rows("SHOW TABLES LIKE 'sf_product_display_order'") > 0;
    $rows = db_fetch_array(
        "SELECT p.id AS product_id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                COALESCE(NULLIF(p.unit, ''), pib.unit) AS unit,
                pc.id AS category_id, pc.category_name,
                fgi.quantity AS qt_fgi,
                ops.outer_packaging_short_name AS short_name,
                ops.quantity AS ops_qty
         FROM finished_goods_inventory fgi
         INNER JOIN products p            ON p.id  = fgi.product_id
         INNER JOIN product_categories pc ON pc.id = p.category_id
         LEFT JOIN outer_packaging_specifications ops ON ops.product_id = p.id
         LEFT JOIN product_info_basic pib ON pib.product_id = p.id
         " . ($has_order ? "LEFT JOIN sf_product_display_order pdo ON pdo.product_id = p.id" : "") . "
         WHERE fgi.quantity > 0
         ORDER BY pc.id ASC, " . ($has_order ? "(pdo.sort_order IS NULL) ASC, pdo.sort_order ASC, " : "") . "p.product_name ASC"
    ) ?: [];

    $groups = [];
    foreach ($rows as $r) {
        $cid = (int) $r['category_id'];
        if (!isset($groups[$cid])) {
            $groups[$cid] = ['category_id' => $cid, 'category_name' => (string) $r['category_name'], 'products' => []];
        }
        $ops = ($r['ops_qty'] !== null) ? (int) $r['ops_qty'] : 0;
        $groups[$cid]['products'][] = [
            'product_id' => (int) $r['product_id'],
            'name'       => (string) $r['product_name'],
            'unit'       => (string) $r['unit'],
            'qty'        => (int) $r['qt_fgi'],
            'inv'        => om_inventory_kien((float) $r['qt_fgi'], $ops, (string) $r['short_name'], (string) $r['unit']),
        ];
    }
    return array_values($groups);
}

/**
 * Sản phẩm ĐANG HẾT (tồn = 0 / chưa có dòng tồn) và TỒN ÂM (tồn < 0) khớp từ khoá — cột trái "Thêm đơn hàng thủ công" vốn chỉ liệt kê
 * SP còn tồn > 0 nên gõ từ khoá thì bù thêm nhóm này để vẫn bấm thêm vào đơn được (giống sf_search_out_of_stock của order_factory).
 * Khớp cả tên thường gọi (tên hiển thị ở cột trái). qt_fgi < 0 -> nhãn "Tồn âm", = 0 -> "Đang hết".
 */
function om_search_out_of_stock($keyword)
{
    $keyword = escape_string($keyword);
    $rows = db_fetch_array(
        "SELECT p.id AS product_id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                COALESCE(NULLIF(p.unit, ''), pib.unit) AS unit,
                COALESCE(fgi.quantity, 0) AS qt_fgi
         FROM products p
         LEFT JOIN product_info_basic pib ON pib.product_id = p.id
         LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
         WHERE (p.product_name LIKE '%$keyword%'
                OR p.common_product_name LIKE '%$keyword%'
                OR p.product_code LIKE '%$keyword%')
           AND COALESCE(fgi.quantity, 0) <= 0
         ORDER BY p.product_name ASC
         LIMIT 20"
    ) ?: [];
    foreach ($rows as &$r) {
        $r['product_id'] = (int) $r['product_id'];
        $r['qt_fgi']     = (int) $r['qt_fgi'];
    }
    unset($r);
    return $rows;
}

/* =====================================================================
 *  ĐƠN HÀNG TỪ CHI NHÁNH
 * ===================================================================== */

/** Làm giàu 1 dòng item của đơn: bao bì, tồn, quy đổi kiện, cờ thiếu tồn. */
function om_enrich_item($it)
{
    $pid  = (int) ($it['product_id'] ?? 0);
    $qty  = (float) ($it['qt_order'] ?? 0);
    $name = (string) ($it['product_name'] ?? '');
    $unit = (string) ($it['unit'] ?? '');

    $ops_qty = 0; $short = ''; $stock = 0.0; $on_hand = null;
    if ($pid > 0) {
        $pk = om_get_product_packaging($pid);
        if ($pk) {
            $ops_qty = (int) $pk['ops_qty'];
            $short   = (string) $pk['short_name'];
            $stock   = (float) $pk['stock'];
            $on_hand = $stock;
            if ($unit === '') $unit = (string) $pk['unit'];
            // Ưu tiên tên thường gọi hiện tại (COALESCE trong om_get_product_packaging) thay vì tên đã lưu lúc đặt đơn.
            if ($pk['product_name'] !== '' && $pk['product_name'] !== null) $name = (string) $pk['product_name'];
        }
    }
    // $on_hand = tồn đang có ở nhà máy, CHỈ để xem đối chiếu (cột "Tồn kho" ở view Xem đơn): thành phẩm lấy tồn thành phẩm,
    // dòng NVL lấy tồn NVL; null = không xác định được. Báo thiếu (is_short) vẫn chỉ tính cho thành phẩm như trước.
    if (!empty($it['material_id'])) {
        $mat     = om_get_material_for_slip((int) $it['material_id']);
        $on_hand = $mat ? (float) $mat['stock'] : null;
    }

    $kien = om_qty_to_kien($qty, $ops_qty, $short, $unit);
    return [
        'product_id'   => $pid,
        'material_id'  => $it['material_id'] ?? null,
        'product_name' => $name,
        'unit'         => $unit,
        'qt_order'     => $qty,
        'weight_kg'    => (float) ($it['weight_kg'] ?? 0),
        'system_price' => (float) ($it['system_price'] ?? 0),
        'line_weight'  => (float) ($it['line_weight'] ?? ($qty * (float) ($it['weight_kg'] ?? 0))),
        'line_value'   => (float) ($it['line_value'] ?? ($qty * (float) ($it['system_price'] ?? 0))),
        'ops_qty'      => $ops_qty,
        'short_name'   => $short,
        'letter'       => om_kien_letter($short),
        'stock'        => $stock,
        'on_hand'      => $on_hand,
        'kien_text'    => $kien['text'],
        'kien_whole'   => $kien['whole'],
        'kien_rem'     => $kien['rem'],
        'inv_kien'     => om_inventory_kien($stock, $ops_qty, $short, $unit),
        'pack_label'   => ($ops_qty > 0 && $short) ? ($ops_qty . ' ' . $unit . '/' . mb_strtolower($short, 'UTF-8')) : '',
        'is_short'     => ($pid > 0 && $qty > $stock),
        'reminder_note' => ($pid > 0) ? om_get_product_pickup_note($pid) : '',
    ];
}

/** Thống kê tổng từ danh sách item đã làm giàu. */
function om_order_stats($items)
{
    $w = 0; $v = 0; $short = 0;
    foreach ($items as $it) {
        $w += (float) $it['line_weight'];
        $v += (float) $it['line_value'];
        if (!empty($it['is_short'])) $short++;
    }
    return ['weight_total' => $w, 'value_total' => $v, 'short_count' => $short];
}

/** Gộp "số kiện dự kiến": tổng whole theo letter + đếm SP lẻ. */
function om_kien_summary($items)
{
    $by_letter = []; $le = 0;
    foreach ($items as $it) {
        $w = (int) ($it['kien_whole'] ?? 0);
        $l = (string) ($it['letter'] ?? '');
        if ($w > 0 && $l !== '') {
            $by_letter[$l] = ($by_letter[$l] ?? 0) + $w;
        }
        // SP lẻ: có phần dư hoặc không đủ 1 kiện.
        if (!empty($it['kien_rem']) && $it['kien_rem'] > 0) $le++;
        elseif ($w === 0) $le++;
    }
    $parts = [];
    foreach ($by_letter as $l => $n) $parts[] = $n . $l;
    return ['parts' => $parts, 'loose' => $le];
}

/** 1 đơn hàng (đã làm giàu item + stats + màu chi nhánh + người nhận). */
function om_get_order($id)
{
    $id = (int) $id;
    om_ensure_order_flags();   // có cả cột branch_customer_id + bảng khách con cho phép JOIN bên dưới
    $row = db_fetch_row(
        "SELECT h.id, h.user_id, h.customer_id, h.customer_name, h.order_items,
                h.weight_total, h.value_total, h.description, h.note, h.status, h.created_at, h.branch_customer_id,
                c.secondary_color, c.receiver, c.short_name, c.name AS c_name,
                b.name AS bc_name, b.short_name AS bc_short, b.address AS bc_address,
                b.receiver AS bc_receiver, b.phone AS bc_phone, b.secondary_color AS bc_color
         FROM factory_order_sales_history h
         LEFT JOIN customers c ON c.id = h.customer_id
         LEFT JOIN branch_customers b ON b.id = h.branch_customer_id AND h.branch_customer_id > 0
         WHERE h.id = $id LIMIT 1"
    );
    if (!$row) return null;
    // Khách con (nếu đơn gắn): điểm đến + liên hệ + màu dùng cho phiếu soạn; khách mẹ vẫn là customer_id/customer_name/c_name.
    $row['sub'] = om_take_sub_customer($row, $row['secondary_color'] ?? '');

    $raw = !empty($row['order_items']) ? json_decode($row['order_items'], true) : [];
    $items = [];
    foreach ((array) $raw as $it) $items[] = om_enrich_item($it);

    // Gắn thứ tự hiển thị (cấu hình phiếu soạn) cho từng SP.
    $pids = [];
    foreach ($items as $it) if (!empty($it['product_id'])) $pids[] = (int) $it['product_id'];
    $smap = om_slip_order_map($pids);
    foreach ($items as &$it) {
        $pid = (int) ($it['product_id'] ?? 0);
        $it['sort_order'] = ($pid > 0 && array_key_exists($pid, $smap)) ? $smap[$pid] : null;
    }
    unset($it);

    $row['items']   = $items;
    $row['stats']   = om_order_stats($items);
    $row['kien_sum'] = om_kien_summary($items);
    unset($row['order_items']);
    return $row;
}

/** Các đơn nhà máy còn thấy, đã làm giàu để hiển thị: chưa bốc trước, mới đặt trước. $where: điều kiện thêm, vd 'AND h.id = 5'. $limit: phần sau chữ LIMIT. */
function om_branch_order_rows($where, $limit)
{
    om_ensure_order_flags();
    $rows = db_fetch_array(
        "SELECT h.id, h.user_id, h.customer_id, h.customer_name, h.order_items,
                h.weight_total, h.value_total, h.note, h.status, h.created_at,
                h.picked, h.picked_at, h.pickup_time, h.locked, h.confirmed, h.branch_customer_id,
                c.secondary_color, c.receiver, c.short_name AS cust_short,
                b.name AS bc_name, b.short_name AS bc_short, b.address AS bc_address,
                b.receiver AS bc_receiver, b.phone AS bc_phone, b.secondary_color AS bc_color
         FROM factory_order_sales_history h
         LEFT JOIN customers c ON c.id = h.customer_id
         LEFT JOIN branch_customers b ON b.id = h.branch_customer_id AND h.branch_customer_id > 0
         WHERE h.factory_hidden = 0 $where
         ORDER BY h.picked ASC, h.created_at DESC, h.id DESC
         LIMIT $limit"
    ) ?: [];

    $orders = [];
    foreach ($rows as $r) {
        $r['sub'] = om_take_sub_customer($r, $r['secondary_color'] ?? '');   // khách con của đơn (null = đơn thường)
        $raw   = !empty($r['order_items']) ? json_decode($r['order_items'], true) : [];
        $items = [];
        foreach ((array) $raw as $it) $items[] = om_enrich_item($it);
        $r['items'] = $items;
        $r['stats'] = om_order_stats($items);
        $r['branch_reminders'] = om_get_branch_pickup_reminders((int) $r['customer_id']);
        unset($r['order_items']);
        $orders[] = $r;
    }
    return $orders;
}

/** Danh sách đơn hàng từ chi nhánh (phân trang), đã làm giàu để hiển thị. */
function om_get_branch_orders($page = 1, $per_page = 10)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;

    $orders = om_branch_order_rows('', "$per_page OFFSET $offset");
    $total  = (int) db_num_rows("SELECT id FROM factory_order_sales_history WHERE factory_hidden = 0");
    return [
        'rows'        => $orders,
        'total'       => $total,
        'page'        => $page,
        'per_page'    => $per_page,
        'total_pages' => (int) ceil($total / $per_page),
    ];
}

/**
 * Sản phẩm thiếu tồn của 1 đơn: [product_id => ['name', 'qty', 'stock', 'unit', 'lack']].
 * 1 sản phẩm có thể nằm nhiều dòng trong đơn -> so TỔNG SL các dòng với tồn, mỗi sản phẩm liệt kê 1 lần
 * (cờ is_short từng dòng của om_enrich_item không đủ). NVL không so tồn.
 */
function om_order_shorts($items)
{
    $shorts = [];
    foreach ($items as $it) {
        $pid = (int) ($it['product_id'] ?? 0);
        if ($pid <= 0) continue;
        if (!isset($shorts[$pid])) {
            $shorts[$pid] = ['name' => (string) $it['product_name'], 'qty' => 0.0, 'stock' => (float) $it['stock'], 'unit' => (string) $it['unit']];
        }
        $shorts[$pid]['qty'] += (float) $it['qt_order'];
    }
    foreach ($shorts as $pid => $s) {
        if ($s['qty'] > $s['stock']) $shorts[$pid]['lack'] = $s['qty'] - $s['stock'];
        else unset($shorts[$pid]);
    }
    return $shorts;
}

/**
 * Nội dung thẻ của 1 đơn (1 hàng của om_branch_order_rows): trang máy tính và bản điện thoại cùng lấy từ đây.
 * 'data' là dữ liệu JS của thẻ (data-order): view Xem đơn, Hàng thiếu và ảnh gửi khách đều dựng từ nó.
 */
function om_order_card(array $o)
{
    // Đơn gắn KHÁCH CON của chi nhánh (Khách A của PLHCM): màu + người nhận + điểm đến theo khách con; tên lớn vẫn là khách mẹ
    // (doanh số / xuất kho tính cho khách mẹ). Đơn thường: $sub = null.
    $sub   = !empty($o['sub']) ? $o['sub'] : null;
    $color = !empty($o['secondary_color']) ? $o['secondary_color'] : '#16a34a';
    if ($sub) $color = (string) $sub['color'];

    // Tên hiển thị: ưu tiên tên viết tắt (PLHCM, PLDN...) — style theo màu thứ cấp.
    $short = trim((string) ($o['cust_short'] ?? ''));
    $full  = (string) ($o['customer_name'] ?: 'Khách lẻ');

    // Ghi chú chi nhánh gõ khi đặt hàng ("Ghi chú cho nhà máy...") — hiện ở card + trong view Xem đơn.
    // Câu mặc định hệ thống tự gán cho đơn thủ công KHÔNG phải ghi chú của ai nên bỏ qua, khỏi làm rối mọi card đơn thủ công.
    $note = trim((string) ($o['note'] ?? ''));
    if ($note === 'Đơn thủ công (nhà máy tự nhập)') $note = '';

    // Người nhận: đơn có khách con thì là liên hệ của khách con (không mượn của khách mẹ).
    $receiver = $sub
        ? trim((string) $sub['receiver'] . ((string) $sub['phone'] !== '' ? ' - ' . $sub['phone'] : ''), ' -')
        : (string) ($o['receiver'] ?? '');

    $items = [];
    foreach ($o['items'] as $idx => $it) {
        $items[] = [
            'idx'   => $idx,
            'pid'   => !empty($it['material_id']) ? (int) $it['material_id'] : (int) $it['product_id'],
            'type'  => !empty($it['material_id']) ? 'material' : 'product',
            'name'  => (string) $it['product_name'],
            'qty'   => (float) $it['qt_order'],
            'unit'  => (string) $it['unit'],
            'weight_kg' => (float) ($it['weight_kg'] ?? 0),
            'price' => (float) $it['system_price'],
            'value' => (float) $it['line_value'],
            'short' => !empty($it['is_short']),
            'lack'  => !empty($it['is_short']) ? ($it['qt_order'] - $it['stock']) : 0,
            'stock' => (float) $it['stock'],
            'on_hand' => $it['on_hand'],   // tồn nhà máy (cả NVL) cho cột "Tồn kho" — chỉ để xem
            'is_material' => !empty($it['material_id']),
        ];
    }

    return [
        'sub'      => $sub,
        'color'    => $color,
        'short'    => $short,
        'full'     => $full,
        'label'    => $short !== '' ? $short : $full,
        'receiver' => $receiver,
        'note'     => $note,
        'shorts'   => om_order_shorts($o['items']),
        'data'     => [
            'id'       => (int) $o['id'],
            'note'     => $note,
            // Đơn do NHÀ MÁY (admin) tự tạo ở "Thêm đơn hàng thủ công" (user_id rỗng): ghi chú là của chính nhà máy nên sửa được ở view Xem đơn.
            // Đơn chi nhánh đặt (user_id > 0): ghi chú chỉ xem.
            'admin_made' => ((int) ($o['user_id'] ?? 0) <= 0) ? 1 : 0,
            'customer' => $short !== '' ? $short : $full, // ưu tiên tên viết tắt — dùng chung cho cả modal Xem đơn + Hàng thiếu
            'sub'      => $sub ? (string) $sub['label'] : '', // khách con (nếu có) — modal Xem đơn ghi "Khách mẹ › Khách con"
            'items'    => $items,
            'weight'   => (float) $o['stats']['weight_total'],
            'value'    => (float) $o['stats']['value_total'],
            'locked'   => !empty($o['locked']) ? 1 : 0,
            'picked'   => !empty($o['picked']) ? 1 : 0,
        ],
    ];
}

/* ---------------------------------------------------------------------
 *  TÌM, LỌC, ĐẾM ĐƠN — cho bản điện thoại, CHỈ ĐỌC.
 *  Nơi gọi phải nạp model Kho trước (tìm không dấu wh_name_*, trạng thái phiếu soạn).
 * --------------------------------------------------------------------- */

/** Mọi tên của sản phẩm và NVL theo mã, để gõ tên đầy đủ hay tên thường gọi đều ra đơn: ['product' => [id => [tên, ...]], 'material' => ...]. */
function om_goods_names()
{
    $out = ['product' => [], 'material' => []];
    foreach (db_fetch_array('SELECT id, product_name AS n1, common_product_name AS n2 FROM products') ?: [] as $r) $out['product'][(int) $r['id']] = [$r['n1'], $r['n2']];
    foreach (db_fetch_array('SELECT id, material_name AS n1, common_material_name AS n2 FROM material_information') ?: [] as $r) $out['material'][(int) $r['id']] = [$r['n1'], $r['n2']];
    return $out;
}

/** Đơn $r (hàng của om_orders_list) có khớp chữ đang tìm không. $kw = wh_name_words(chữ gõ), $names = om_goods_names(). */
function om_order_matches(array $r, array $kw, array $names)
{
    $khach = [$r['customer_name'], $r['cust_short'], $r['receiver'], $r['bc_name'], $r['bc_short'], $r['bc_address'], $r['bc_receiver'], $r['bc_phone']];
    if (wh_name_match(implode(' ', $khach), $kw)) return true;                  // chữ về khách ghép làm một: gõ "phuc long quan 1" cũng ra
    if ($r['note'] !== 'Đơn thủ công (nhà máy tự nhập)' && wh_name_match($r['note'], $kw)) return true;
    foreach ($r['items'] as $it) {
        $mid = (int) ($it['material_id'] ?? 0);
        $ten = $mid > 0 ? ($names['material'][$mid] ?? []) : ($names['product'][(int) ($it['product_id'] ?? 0)] ?? []);
        $ten[] = $it['product_name'] ?? '';                                     // tên lưu lúc đặt
        foreach ($ten as $t) if (wh_name_match($t, $kw)) return true;
    }
    return false;
}

/**
 * Một trang đơn theo nhóm, kèm số đơn của từng nhóm.
 * $nhom: 'chua' chưa bốc · 'da' đã bốc · 'tat' cả hai · 'moi' chi nhánh đặt mà chưa xác nhận · 'soan' kho soạn xong mà chưa lấy số vào đơn
 *        ('moi', 'soan' chỉ tính đơn chưa bốc). $q: chữ đang tìm — có chữ thì số đếm cũng chỉ tính đơn khớp.
 * Trả ['rows', 'total', 'page', 'pages', 'dem' => [chua, da, tat, moi, soan, thieu]] ('thieu': đơn chưa bốc đang thiếu tồn).
 */
function om_orders_list($nhom, $q = '', $page = 1, $per_page = 10)
{
    om_ensure_order_flags();
    // Đơn đã bốc quá hạn giữ thì trang máy tính ẩn hẳn lúc tải trang; ở đây chỉ đọc nên bỏ qua chúng.
    $days = om_get_auto_delete_days();
    $han  = $days > 0 ? 'AND NOT (' . om_picked_expired_sql($days, 'h.') . ')' : '';
    $all  = db_fetch_array(
        "SELECT h.id, h.user_id, h.customer_name, h.order_items, h.note, h.picked, h.confirmed,
                c.short_name AS cust_short, c.receiver,
                b.name AS bc_name, b.short_name AS bc_short, b.address AS bc_address, b.receiver AS bc_receiver, b.phone AS bc_phone
         FROM factory_order_sales_history h
         LEFT JOIN customers c ON c.id = h.customer_id
         LEFT JOIN branch_customers b ON b.id = h.branch_customer_id AND h.branch_customer_id > 0
         WHERE h.factory_hidden = 0 $han
         ORDER BY h.picked ASC, h.created_at DESC, h.id DESC"
    ) ?: [];
    foreach ($all as &$r) $r['items'] = (array) json_decode((string) $r['order_items'], true);
    unset($r);

    $kw = wh_name_words($q);
    if ($kw) {
        $names = om_goods_names();
        $all   = array_filter($all, static fn($r) => om_order_matches($r, $kw, $names));
    } elseif (trim((string) $q) !== '') {
        $all = [];                                                              // chỉ gõ dấu câu
    }

    $cho = array_filter($all, static fn($r) => empty($r['picked']));            // chưa bốc
    $slips = wh_slip_map_for_orders(array_column($cho, 'id'));
    $ton = [];
    foreach (db_fetch_array('SELECT product_id, quantity FROM finished_goods_inventory') ?: [] as $r) $ton[(int) $r['product_id']] = (float) $r['quantity'];

    $dem = ['chua' => 0, 'da' => 0, 'tat' => 0, 'moi' => 0, 'soan' => 0, 'thieu' => 0];
    $ids = [];
    foreach ($all as $r) {
        $id   = (int) $r['id'];
        $chua = empty($r['picked']);
        $s    = $slips[$id] ?? null;
        $items = array_map(static fn($it) => ['stock' => $ton[(int) ($it['product_id'] ?? 0)] ?? 0] + $it + ['product_name' => '', 'unit' => '', 'qt_order' => 0], $r['items']);
        $co = [
            'chua'  => $chua,
            'da'    => !$chua,
            'tat'   => true,
            'moi'   => $chua && empty($r['confirmed']) && (int) $r['user_id'] > 0,
            'soan'  => $chua && $s && $s['status'] === 'done' && !$s['synced'],
            'thieu' => $chua && om_order_shorts($items),
        ];
        foreach ($co as $k => $v) if ($v) $dem[$k]++;
        if (!empty($co[$nhom])) $ids[] = $id;
    }

    $total = count($ids);
    $pages = max(1, (int) ceil($total / $per_page));
    $page  = min(max(1, (int) $page), $pages);
    $ids   = array_slice($ids, ($page - 1) * $per_page, $per_page);
    return [
        'rows'  => $ids ? om_branch_order_rows('AND h.id IN (' . implode(',', $ids) . ')', count($ids)) : [],
        'total' => $total,
        'page'  => $page,
        'pages' => $pages,
        'dem'   => $dem,
    ];
}

/** 1 đơn gửi cho bản điện thoại: dữ liệu JS của thẻ + những gì thẻ hiện thêm. $slip = phiếu soạn mới nhất, $fb = phản hồi ghi chú (ofb_load). */
function om_order_json(array $o, $slip, $fb)
{
    $card = om_order_card($o);
    $d    = $card['data'];
    foreach ($d['items'] as $i => $it) {
        $d['items'][$i]['ops']  = $o['items'][$i]['ops_qty'];                   // quy cách: mấy đơn vị một kiện, kiện gọi là gì
        $d['items'][$i]['pack'] = $o['items'][$i]['short_name'];
    }
    foreach ($card['shorts'] as $pid => $s) $d['shorts'][] = $s + ['pid' => $pid];
    return $d + [
        'shorts'      => [],
        'full'        => $card['full'],
        'color'       => $card['color'],
        'receiver'    => $card['receiver'],
        'to'          => $card['sub'],                                          // khách con: tên, địa chỉ, người nhận
        'created_at'  => (string) $o['created_at'],
        'confirmed'   => !empty($o['confirmed']) ? 1 : 0,
        'pickup_time' => (string) $o['pickup_time'],
        'picked_at'   => (string) $o['picked_at'],
        'kien'        => om_kien_summary($o['items']),
        'reminders'   => $o['branch_reminders'],
        'slip'        => $slip,
        // Chỉ đơn có ghi chú và có người đặt mới có ai để phản hồi (đơn nhà máy tự nhập thì không).
        'fb'          => ($card['note'] !== '' && !$d['admin_made']) ? $fb : null,
    ];
}

/**
 * Nhà máy tự tạo 1 đơn hàng thủ công cho 1 chi nhánh (không qua bán hàng gửi lên).
 * $items: [{type:'product'|'material', product_id, product_name, unit, system_price, weight_kg, qty}, ...]
 * Dùng lại đúng cấu trúc order_items như om_update_quantities() để om_enrich_item() đọc được.
 *
 * $branch_customer_id (2/12/2026): khách con của chi nhánh (Khách A của PLHCM) — chỉ để soạn hàng/giao đúng điểm đến.
 * customer_id/customer_name vẫn là KHÁCH MẸ nên doanh số, khối lượng, xuất kho bán hàng tính cho khách mẹ. Khách con
 * phải thuộc đúng khách mẹ đang chọn, không thì từ chối (false) — controller kiểm trước để báo lỗi rõ.
 */
function om_create_manual_order($customer_id, $items, $order_date = '', $note = '', $branch_customer_id = 0)
{
    $customer_id = (int) $customer_id;
    if ($customer_id <= 0 || !is_array($items) || !$items) return false;

    $cust = db_fetch_row("SELECT name FROM customers WHERE id = $customer_id LIMIT 1");
    if (!$cust) return false;

    $branch_customer_id = (int) $branch_customer_id;
    if ($branch_customer_id > 0) {
        $bc = bc_get($branch_customer_id);
        if (!$bc || !$bc['active'] || (int) $bc['parent_id'] !== $customer_id) return false;
    }

    $order_items = [];
    $wt = 0; $val = 0;
    foreach ($items as $a) {
        $q   = (float) ($a['qty'] ?? 0);
        $pid = (int) ($a['product_id'] ?? 0);
        if ($q <= 0 || $pid <= 0) continue;
        $type  = ($a['type'] ?? 'product') === 'material' ? 'material' : 'product';
        $wkg   = (float) ($a['weight_kg'] ?? 0);
        $price = (float) ($a['system_price'] ?? 0);
        $lw = $q * $wkg;
        $lv = $q * $price;
        $order_items[] = [
            'product_id'   => $type === 'material' ? null : $pid,
            'material_id'  => $type === 'material' ? $pid : null,
            'type'         => $type,
            'product_name' => (string) ($a['product_name'] ?? ''),
            'unit'         => (string) ($a['unit'] ?? ''),
            'qt_order'     => $q,
            'weight_kg'    => $wkg,
            'system_price' => $price,
            'line_weight'  => $lw,
            'line_value'   => $lv,
        ];
        $wt  += $lw;
        $val += $lv;
    }
    if (!$order_items) return false;

    om_ensure_order_flags();
    $description = 'order nhà máy ' . number_format($wt, 0, ',', '.') . 'kg - ' . number_format($val, 0, ',', '.') . ' đ';
    $row = [
        'user_id'       => null,
        'customer_id'   => $customer_id,
        'customer_name' => $cust['name'],
        'branch_customer_id' => $branch_customer_id,
        'order_items'   => json_encode($order_items, JSON_UNESCAPED_UNICODE),
        'weight_total'  => $wt,
        'value_total'   => $val,
        'description'   => $description,
        'note'          => $note !== '' ? $note : 'Đơn thủ công (nhà máy tự nhập)',
        'status'        => 'new',
    ];
    // Ngày tạo đơn nhà máy tự chọn -> giữ nguyên giờ hiện tại, chỉ đổi phần ngày
    // (để thứ tự "mới nhất trước" trong cùng ngày vẫn hợp lý).
    if ($order_date !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $order_date)) {
        $row['created_at'] = $order_date . ' ' . date('H:i:s');
    }
    return db_insert('factory_order_sales_history', $row);
}

/**
 * Sửa GHI CHÚ của đơn do NHÀ MÁY (admin) tự tạo ở "Thêm đơn hàng thủ công" (user_id rỗng). Đơn do chi nhánh đặt (user_id > 0) KHÔNG sửa
 * được ghi chú — đó là lời của chi nhánh (nhà máy chỉ phản hồi qua emoji/tin ở libraries/order_feedback.php).
 * Ghi chú xoá trống -> trả về câu mặc định hệ thống như lúc tạo đơn (om_create_manual_order) để phiếu soạn/giao diện xử lý như cũ.
 * Phiếu soạn đã gửi kho là bản chụp nên GIỮ ghi chú cũ; gửi phiếu mới sẽ lấy ghi chú mới.
 *
 * @return bool true nếu đơn thuộc nhà máy và đã cập nhật; false nếu không tìm thấy / là đơn của chi nhánh.
 */
function om_update_admin_order_note($id, $note)
{
    $id = (int) $id;
    if ($id <= 0) return false;
    $row = db_fetch_row("SELECT user_id FROM factory_order_sales_history WHERE id = $id LIMIT 1");
    if (!$row || (int) ($row['user_id'] ?? 0) > 0) return false;
    $note = trim((string) $note);
    $note = function_exists('mb_substr') ? mb_substr($note, 0, 1000, 'UTF-8') : substr($note, 0, 1000);
    $default = defined('OFB_NOTE_DEFAULT') ? OFB_NOTE_DEFAULT : 'Đơn thủ công (nhà máy tự nhập)';
    db_update('factory_order_sales_history', ['note' => $note !== '' ? $note : $default], "id = $id");
    return true;
}

/* =====================================================================
 *  TRẠNG THÁI ĐƠN (nhà máy thao tác) + cập nhật số lượng
 * ===================================================================== */

/**
 * Bảo đảm các cột cờ ẩn 2 chiều + xác nhận đơn tồn tại (idempotent).
 * Trùng logic với sf_ensure_order_flags() bên sell_factory.
 */
function om_ensure_order_flags()
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (!db_fetch_row("SHOW COLUMNS FROM factory_order_sales_history LIKE 'factory_hidden'"))
        db_query("ALTER TABLE factory_order_sales_history ADD factory_hidden TINYINT(1) NOT NULL DEFAULT 0");
    if (!db_fetch_row("SHOW COLUMNS FROM factory_order_sales_history LIKE 'seller_hidden'"))
        db_query("ALTER TABLE factory_order_sales_history ADD seller_hidden TINYINT(1) NOT NULL DEFAULT 0");
    if (!db_fetch_row("SHOW COLUMNS FROM factory_order_sales_history LIKE 'confirmed'"))
        db_query("ALTER TABLE factory_order_sales_history ADD confirmed TINYINT(1) NOT NULL DEFAULT 0");
    // Khách con của chi nhánh: bảng + cột gắn vào đơn (các truy vấn đơn hàng JOIN sang bảng này).
    bc_ensure_tables();
    bc_ensure_order_columns();
}

/** Meta tối thiểu của 1 đơn (cho kiểm tra/đẩy chuông). */
function om_get_order_meta($id)
{
    $id = (int) $id;
    return db_fetch_row(
        "SELECT id, user_id, customer_name, picked, locked, confirmed, pickup_time
         FROM factory_order_sales_history WHERE id = $id LIMIT 1"
    );
}

/** Nhà máy "Xác nhận đơn hàng" / bỏ xác nhận. */
function om_set_confirmed($id, $confirmed)
{
    $id = (int) $id;
    if ($id <= 0) return false;
    om_ensure_order_flags();
    db_update('factory_order_sales_history', ['confirmed' => $confirmed ? 1 : 0], "id = $id");
    return true;
}

/** Đánh dấu đã bốc / bỏ đánh dấu. */
function om_set_picked($id, $picked)
{
    $id = (int) $id;
    if ($id <= 0) return false;
    $p = $picked ? 1 : 0;
    db_update('factory_order_sales_history', [
        'picked'    => $p,
        'picked_at' => $p ? date('Y-m-d H:i:s') : null,
    ], "id = $id");
    return true;
}

/** Khóa / mở khóa đơn (khóa = không cho bán hàng sửa). */
function om_set_lock($id, $locked)
{
    $id = (int) $id;
    if ($id <= 0) return false;
    db_update('factory_order_sales_history', ['locked' => $locked ? 1 : 0], "id = $id");
    return true;
}

/**
 * Nhà máy ẩn 1 đơn khỏi danh sách của mình.
 * KHÔNG xóa cứng: lịch sử đặt hàng thuộc quyền quản lý của bán hàng nên giữ nguyên.
 */
function om_delete_order($id)
{
    $id = (int) $id;
    if ($id <= 0) return false;
    om_ensure_order_flags();
    db_update('factory_order_sales_history', ['factory_hidden' => 1], "id = $id");
    return true;
}

/** Lưu ngày giờ bốc (nhà máy hẹn). */
function om_set_pickup($id, $pickup_time)
{
    $id = (int) $id;
    if ($id <= 0) return false;
    $ts = $pickup_time ? date('Y-m-d H:i:s', strtotime($pickup_time)) : null;
    db_update('factory_order_sales_history', ['pickup_time' => $ts], "id = $id");
    return true;
}

/**
 * Nhà máy điều chỉnh số lượng các dòng -> cập nhật order_items + tổng.
 * $qty_map    = [index => qty]. Giữ nguyên thông tin SP, chỉ đổi qt_order.
 * $additions  = [ {type, product_id, product_name, unit, system_price, weight_kg, qty}, ... ]
 *               các dòng SP/NVL mới nhà máy bổ sung vào đơn.
 * $removed    = [index, ...] các dòng nhà máy xóa khỏi đơn.
 */
function om_update_quantities($id, $qty_map, $additions = [], $removed = [])
{
    $id = (int) $id;
    if ($id <= 0 || !is_array($qty_map)) return false;
    $row = db_fetch_row("SELECT order_items FROM factory_order_sales_history WHERE id = $id LIMIT 1");
    if (!$row) return false;
    $items = json_decode((string) $row['order_items'], true);
    if (!is_array($items)) return false;

    $removed = is_array($removed) ? array_map('intval', $removed) : [];

    // Cập nhật SL + bỏ các dòng đã xóa; tái lập chỉ số tuần tự.
    $kept = [];
    foreach ($items as $i => $it) {
        if (in_array((int) $i, $removed, true)) continue; // dòng đã xóa
        if (array_key_exists((string) $i, $qty_map) || array_key_exists($i, $qty_map)) {
            $q = (float) ($qty_map[$i] ?? $qty_map[(string) $i] ?? 0);
            $it['qt_order']    = $q;
            $it['line_weight'] = $q * (float) ($it['weight_kg'] ?? 0);
            $it['line_value']  = $q * (float) ($it['system_price'] ?? 0);
        }
        $kept[] = $it;
    }
    $items = $kept;

    // Bổ sung các dòng mới (giữ cùng cấu trúc với item gốc trong order_items).
    if (is_array($additions)) {
        foreach ($additions as $a) {
            $q = (float) ($a['qty'] ?? 0);
            $pid = (int) ($a['product_id'] ?? 0);
            if ($q <= 0 || $pid <= 0) continue;
            $type  = ($a['type'] ?? 'product') === 'material' ? 'material' : 'product';
            $wkg   = (float) ($a['weight_kg'] ?? 0);
            $price = (float) ($a['system_price'] ?? 0);
            $items[] = [
                'product_id'   => $type === 'material' ? null : $pid,
                'material_id'  => $type === 'material' ? $pid : null,
                'type'         => $type,
                'product_name' => (string) ($a['product_name'] ?? ''),
                'unit'         => (string) ($a['unit'] ?? ''),
                'qt_order'     => $q,
                'weight_kg'    => $wkg,
                'system_price' => $price,
                'line_weight'  => $q * $wkg,
                'line_value'   => $q * $price,
            ];
        }
    }

    // Tính lại tổng trên danh sách cuối.
    $wt = 0; $val = 0;
    foreach ($items as $it) {
        $wt  += (float) ($it['line_weight'] ?? 0);
        $val += (float) ($it['line_value'] ?? 0);
    }

    db_update('factory_order_sales_history', [
        'order_items'  => json_encode($items, JSON_UNESCAPED_UNICODE),
        'weight_total' => $wt,
        'value_total'  => $val,
        'description'  => 'order nhà máy ' . number_format($wt, 0, ',', '.') . 'kg - ' . number_format($val, 0, ',', '.') . ' đ',
    ], "id = $id");
    return true;
}
