<?php
/**
 * report model
 * - Truy vấn dữ liệu cho trang finished_goods_inventory
 */

/** Đăng ký/di chuyển 3 view tồn kho vào nhóm menu "TỒN KHO" (idempotent — chạy ở trang chính). */
function rp_ensure_inventory_views_group()
{
    if (db_num_rows("SHOW TABLES LIKE 'tbl_views'") <= 0) return;
    db_query("INSERT INTO tbl_views (module, controller, action, label, group_label, sort)
              VALUES ('report','report','finished_goods_inventory','Tồn kho thành phẩm','TỒN KHO', 60)
              ON DUPLICATE KEY UPDATE group_label = VALUES(group_label), sort = VALUES(sort)");
    db_query("INSERT INTO tbl_views (module, controller, action, label, group_label, sort)
              VALUES ('report','report','material_inventory','Tồn kho nguyên vật liệu','TỒN KHO', 61)
              ON DUPLICATE KEY UPDATE group_label = VALUES(group_label), sort = VALUES(sort)");
    db_query("INSERT INTO tbl_views (module, controller, action, label, group_label, sort)
              VALUES ('report','report','stock_at_point','Tồn kho tại thời điểm','TỒN KHO', 62)
              ON DUPLICATE KEY UPDATE group_label = VALUES(group_label), sort = VALUES(sort)");
}

/**
 * Lấy danh sách sản phẩm có tồn > 0 nhóm theo danh mục (kèm quy đổi bao bì ngoài).
 * Trả về mảng [{category_id, category_name, products: [{...}]}].
 * $user_id > 0: ưu tiên thứ tự CÁ NHÂN HÓA (kéo-thả đổi vị trí ngay trên lưới) của user đó
 * trong từng danh mục — sản phẩm đã có thứ tự cá nhân lên trước, xếp theo thứ tự đó; các sản
 * phẩm còn lại (chưa từng kéo) rơi xuống dưới, xếp theo thứ tự chung (tab "Thứ tự hiển thị").
 */
function rp_fgi_get_products_grouped_by_category($user_id = 0)
{
    pack_heal_outer_specs();   // điền quy cách (chữ -> bảng cấu trúc) cho SP còn trống, 1 lần/request
    rp_fgi_ensure_display_order_table();
    rp_fgi_ensure_personal_display_order_table();
    rp_ensure_product_common_name_column();
    $uid = (int) $user_id;
    $sql = "SELECT
                p.id                          AS product_id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                COALESCE(NULLIF(p.unit, ''), '') AS unit,
                pc.id                         AS category_id,
                pc.category_name,
                fgi.quantity                  AS qt_fgi,
                ops.outer_packaging_short_name,
                ops.quantity                  AS qt_ops
            FROM finished_goods_inventory fgi
            INNER JOIN products           p   ON p.id  = fgi.product_id
            INNER JOIN product_categories pc  ON pc.id = p.category_id
            LEFT  JOIN outer_packaging_specifications ops ON ops.product_id = p.id
            LEFT  JOIN sf_product_display_order pdo ON pdo.product_id = p.id
            LEFT  JOIN sf_product_display_order_personal pdop ON pdop.product_id = p.id AND pdop.user_id = $uid
            WHERE fgi.quantity > 0
            ORDER BY pc.id ASC,
                     (pdop.sort_order IS NULL) ASC, pdop.sort_order ASC,
                     (pdo.sort_order IS NULL) ASC, pdo.sort_order ASC,
                     p.product_name ASC";

    $rows = db_fetch_array($sql) ?: [];

    $groups = [];
    foreach ($rows as $r) {
        $cid = $r['category_id'];
        if (!isset($groups[$cid])) {
            $groups[$cid] = [
                'category_id'   => $cid,
                'category_name' => $r['category_name'],
                'products'      => [],
            ];
        }
        $qt_fgi = (int) $r['qt_fgi'];
        $qt_ops = $r['qt_ops'] !== null ? (int) $r['qt_ops'] : 0;
        $groups[$cid]['products'][] = [
            'product_id'                 => $r['product_id'],
            'product_name'               => $r['product_name'],
            'unit'                       => $r['unit'],
            'qt_fgi'                     => $qt_fgi,
            'qt_ops'                     => $qt_ops,
            'outer_packaging_short_name' => $r['outer_packaging_short_name'],
            'pack_conv_text'             => rp_fgi_format_pack_conv(
                                                $qt_fgi,
                                                $qt_ops,
                                                $r['outer_packaging_short_name'],
                                                $r['unit']
                                            ),
        ];
    }
    return array_values($groups);
}

/**
 * Quy đổi tồn theo quy cách bao bì ngoài.
 *  - qt_fgi  < qt_ops  →  "qt_fgi unit"            (vd: "7 gói")
 *  - phần dư = 0       →  "whole ops_name"         (vd: "6 Bao")
 *  - phần dư > 0       →  "whole ops_name rem unit" (vd: "6 Bao 12 gói")
 */
function rp_fgi_format_pack_conv($qt_fgi, $qt_ops, $ops_name, $unit)
{
    $unit     = trim((string) $unit);
    $ops_name = trim((string) $ops_name);

    if ($qt_ops <= 0 || $qt_fgi < $qt_ops) {
        return $qt_fgi . ' ' . $unit;
    }
    $whole     = intdiv($qt_fgi, $qt_ops);
    $remainder = $qt_fgi % $qt_ops;

    if ($remainder === 0) {
        return $whole . ' ' . $ops_name;
    }
    return $whole . ' ' . $ops_name . ' ' . $remainder . ' ' . $unit;
}

/* ============================================================
 *  Thứ tự hiển thị sản phẩm (dùng chung bảng sf_product_display_order
 *  với order_factory — sửa 1 nơi áp dụng cả 2 trang).
 * ============================================================ */

function rp_fgi_ensure_display_order_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS sf_product_display_order (
        product_id INT NOT NULL PRIMARY KEY,
        sort_order INT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Toàn bộ sản phẩm + thứ tự hiển thị hiện tại (cho modal cài đặt). */
function rp_fgi_all_products_for_order()
{
    rp_fgi_ensure_display_order_table();
    return db_fetch_array(
        "SELECT p.id AS product_id, p.product_name,
                pc.category_name, pdo.sort_order
         FROM products p
         LEFT JOIN product_categories pc ON pc.id = p.category_id
         LEFT JOIN sf_product_display_order pdo ON pdo.product_id = p.id
         ORDER BY pc.id ASC, (pdo.sort_order IS NULL) ASC, pdo.sort_order ASC, p.product_name ASC"
    ) ?: [];
}

/** Ghi đè thứ tự hiển thị: $map = [product_id => sort_order|''|null]. */
function rp_fgi_save_display_order($map)
{
    rp_fgi_ensure_display_order_table();
    if (!is_array($map)) return false;
    foreach ($map as $pid => $order) {
        $pid = (int) $pid;
        if ($pid <= 0) continue;
        $has = ($order !== '' && $order !== null && is_numeric($order));
        if ($has) {
            $ord = (int) $order;
            $exists = db_num_rows("SELECT 1 FROM sf_product_display_order WHERE product_id = $pid") > 0;
            if ($exists) db_update('sf_product_display_order', ['sort_order' => $ord], "product_id = $pid");
            else db_insert('sf_product_display_order', ['product_id' => $pid, 'sort_order' => $ord]);
        } else {
            db_delete('sf_product_display_order', "product_id = $pid");
        }
    }
    return true;
}

/* ============================================================
 *  Thứ tự hiển thị CÁ NHÂN HÓA (kéo-giữ chuột đổi vị trí 2 sản phẩm ngay
 *  trên lưới .of-inventory) — riêng theo từng user, KHÔNG ảnh hưởng thứ
 *  tự chung (sf_product_display_order) mà các user khác/tab cài đặt vẫn
 *  thấy. Sản phẩm chưa từng kéo thì dùng lại thứ tự chung làm nền.
 * ============================================================ */

function rp_fgi_ensure_personal_display_order_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS sf_product_display_order_personal (
        user_id    INT NOT NULL,
        product_id INT NOT NULL,
        sort_order INT NOT NULL,
        PRIMARY KEY (user_id, product_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/**
 * Ghi lại thứ tự cá nhân cho 1 danh mục (sau khi user kéo đổi vị trí 2 sản phẩm):
 * $ordered_ids = TOÀN BỘ product_id trong danh mục đó, theo đúng thứ tự hiển thị
 * mới trên lưới — đánh lại sort_order 1..N. Phải ghi cả danh mục (không chỉ 2 sản
 * phẩm vừa đổi chỗ), nếu không 2 sản phẩm đó sẽ nhảy lên đầu (đứng trước các sản
 * phẩm chưa có thứ tự cá nhân) do cách so sánh NULL trong rp_fgi_get_products_grouped_by_category().
 */
function rp_fgi_save_personal_display_order($user_id, $ordered_ids)
{
    rp_fgi_ensure_personal_display_order_table();
    $uid = (int) $user_id;
    if ($uid <= 0 || !is_array($ordered_ids)) return false;
    $i = 1;
    foreach ($ordered_ids as $pid) {
        $pid = (int) $pid;
        if ($pid <= 0) continue;
        db_query("INSERT INTO sf_product_display_order_personal (user_id, product_id, sort_order)
                  VALUES ($uid, $pid, $i)
                  ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order)");
        $i++;
    }
    return true;
}

/* ============================================================
 *  Điều chỉnh tồn kho thủ công (tab "Điều chỉnh tồn kho" — chỉ admin,
 *  gate quyền ở controller). Sửa thẳng finished_goods_inventory.quantity,
 *  áp dụng cho MỌI sản phẩm (kể cả sản phẩm đang tồn 0, không lọt lưới
 *  chính vì lưới chính chỉ hiện quantity > 0).
 * ============================================================ */

/** Toàn bộ sản phẩm + tồn kho hiện tại (cho tab "Điều chỉnh tồn kho"). */
function rp_fgi_all_products_with_stock()
{
    return db_fetch_array(
        "SELECT p.id AS product_id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                pc.category_name,
                COALESCE(fgi.quantity, 0) AS quantity
         FROM products p
         LEFT JOIN product_categories pc ON pc.id = p.category_id
         LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
         ORDER BY pc.id ASC, p.product_name ASC"
    ) ?: [];
}

/** Ghi đè tồn kho: $map = [product_id => quantity]. Bỏ qua giá trị không hợp lệ/âm. */
function rp_fgi_save_stock_adjustment($map)
{
    if (!is_array($map)) return false;
    foreach ($map as $pid => $qty) {
        $pid = (int) $pid;
        if ($pid <= 0 || !is_numeric($qty)) continue;
        $q = max(0, (int) $qty);
        $exists = db_num_rows("SELECT 1 FROM finished_goods_inventory WHERE product_id = $pid") > 0;
        if ($exists) db_update('finished_goods_inventory', ['quantity' => $q], "product_id = $pid");
        else db_insert('finished_goods_inventory', ['product_id' => $pid, 'quantity' => $q]);
    }
    return true;
}

/* ============================================================
 *  Nhóm sản phẩm "đã lâu chưa bán" — dựa 2 LÔ sản xuất gần nhất
 *  của sản phẩm (production_receipts). Tham số $months: 1|3|6|12.
 *
 *  Gọi: a = tồn hiện tại (fgi.quantity)
 *       b, d1 = số lượng & ngày của lô sản xuất gần nhất
 *       c, d2 = số lượng & ngày của lô sản xuất trước đó
 *  k = a - b:
 *    - k > 0  (tồn nhiều hơn cả lô gần nhất → còn ≥ 2 lô trong tồn)
 *              → ngày được xét = d2
 *    - k <= 0 (tồn nằm gọn trong lô gần nhất → chỉ 1 lô)
 *              → ngày được xét = d1
 *  Nếu không có d2 (chưa đủ 2 lô) thì luôn dùng d1 dù k > 0.
 *  Điều kiện lọc: còn tồn (> 0) VÀ ngày được xét cách hiện tại
 *  > $months tháng (hoặc sản phẩm chưa từng sản xuất).
 * ============================================================ */
function rp_fgi_long_unsold($months)
{
    pack_heal_outer_specs();
    $m = (int) $months;
    if (!in_array($m, [1, 3, 6, 12], true)) $m = 3;
    rp_fgi_ensure_discontinued_table();
    rp_ensure_product_common_name_column();

    $sql = "SELECT p.id AS product_id,
                   COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                   COALESCE(NULLIF(p.unit, ''), '') AS unit,
                   COALESCE(pc.category_name, 'Chưa phân loại') AS category_name,
                   fgi.quantity AS qt_fgi,
                   ops.outer_packaging_short_name,
                   ops.quantity AS qt_ops,
                   r1.quantity   AS last_qty,
                   r1.created_at AS last_prod,
                   r2.quantity   AS prev_qty,
                   r2.created_at AS prev_prod
            FROM finished_goods_inventory fgi
            INNER JOIN products p ON p.id = fgi.product_id
            LEFT JOIN product_categories pc ON pc.id = p.category_id
            LEFT JOIN outer_packaging_specifications ops ON ops.product_id = p.id
            LEFT JOIN (
                SELECT product_id, quantity, created_at,
                       ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY created_at DESC, id DESC) AS rn
                FROM production_receipts
            ) r1 ON r1.product_id = p.id AND r1.rn = 1
            LEFT JOIN (
                SELECT product_id, quantity, created_at,
                       ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY created_at DESC, id DESC) AS rn
                FROM production_receipts
            ) r2 ON r2.product_id = p.id AND r2.rn = 2
            WHERE fgi.quantity > 0
              AND p.id NOT IN (SELECT product_id FROM fgi_discontinued_products)";

    $rows = db_fetch_array($sql) ?: [];
    $threshold_t = strtotime("-$m months");

    $out = [];
    foreach ($rows as $r) {
        $qt_fgi   = (int) $r['qt_fgi'];
        $qt_ops   = $r['qt_ops'] !== null ? (int) $r['qt_ops'] : 0;
        $last_qty = $r['last_qty'] !== null ? (float) $r['last_qty'] : null;
        $last     = $r['last_prod'];
        $prev     = $r['prev_prod'];

        $k = $last_qty !== null ? ($qt_fgi - $last_qty) : null;
        $considered = ($k !== null && $k > 0 && $prev) ? $prev : $last;
        $considered_t = $considered ? strtotime($considered) : 0;

        if ($considered_t !== 0 && $considered_t >= $threshold_t) continue;

        $out[] = [
            'product_id'     => (int) $r['product_id'],
            'product_name'   => $r['product_name'],
            'category_name'  => $r['category_name'],
            'unit'           => $r['unit'],
            'qt_fgi'         => $qt_fgi,
            'pack_conv_text' => rp_fgi_format_pack_conv($qt_fgi, $qt_ops, $r['outer_packaging_short_name'], $r['unit']),
            'last_prod'      => $considered,
            'last_prod_text' => $considered_t ? date('d/m/Y', $considered_t) : 'Chưa từng sản xuất',
            'days_ago'       => $considered_t ? (int) floor((time() - $considered_t) / 86400) : null,
        ];
    }

    usort($out, function ($a, $b) {
        if (($a['last_prod'] === null) !== ($b['last_prod'] === null)) {
            return $a['last_prod'] === null ? -1 : 1;
        }
        $cmp = strcmp((string) $a['last_prod'], (string) $b['last_prod']);
        if ($cmp !== 0) return $cmp;
        return strcmp($a['product_name'], $b['product_name']);
    });

    return $out;
}

/* ---- Thẻ "Ngưng bán" cho sản phẩm (ẩn khỏi nhóm "đã lâu chưa bán") ---- */

function rp_fgi_ensure_discontinued_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS fgi_discontinued_products (
        product_id INT NOT NULL PRIMARY KEY,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Gắn/bỏ thẻ "Ngưng bán" cho 1 sản phẩm. */
function rp_fgi_set_discontinued($product_id, $on)
{
    rp_fgi_ensure_discontinued_table();
    $pid = (int) $product_id;
    if ($pid <= 0) return false;
    if ($on) {
        if (db_num_rows("SELECT 1 FROM fgi_discontinued_products WHERE product_id = $pid") === 0) {
            db_insert('fgi_discontinued_products', ['product_id' => $pid]);
        }
    } else {
        db_delete('fgi_discontinued_products', "product_id = $pid");
    }
    return true;
}

/** Danh sách sản phẩm đang "Ngưng bán" (kèm tồn + lần sản xuất gần nhất). */
function rp_fgi_discontinued_list()
{
    pack_heal_outer_specs();
    rp_fgi_ensure_discontinued_table();
    rp_ensure_product_common_name_column();
    $sql = "SELECT p.id AS product_id,
                   COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                   COALESCE(NULLIF(p.unit, ''), '') AS unit,
                   COALESCE(pc.category_name, 'Chưa phân loại') AS category_name,
                   COALESCE(fgi.quantity, 0) AS qt_fgi,
                   ops.outer_packaging_short_name, ops.quantity AS qt_ops,
                   d.created_at
            FROM fgi_discontinued_products d
            INNER JOIN products p ON p.id = d.product_id
            LEFT JOIN product_categories pc ON pc.id = p.category_id
            LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
            LEFT JOIN outer_packaging_specifications ops ON ops.product_id = p.id
            ORDER BY p.product_name ASC";
    $rows = db_fetch_array($sql) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $qt_fgi = (int) $r['qt_fgi'];
        $qt_ops = $r['qt_ops'] !== null ? (int) $r['qt_ops'] : 0;
        $out[] = [
            'product_id'     => (int) $r['product_id'],
            'product_name'   => $r['product_name'],
            'category_name'  => $r['category_name'],
            'unit'           => $r['unit'],
            'qt_fgi'         => $qt_fgi,
            'pack_conv_text' => rp_fgi_format_pack_conv($qt_fgi, $qt_ops, $r['outer_packaging_short_name'], $r['unit']),
        ];
    }
    return $out;
}

/**
 * Lấy danh sách NVL có tồn > 0 nhóm theo nhà cung cấp.
 * Trả về mảng [{supplier_id, supplier_name, materials: [{...}]}].
 *
 * $keyword (tuỳ chọn): lọc theo material_name (LIKE %kw%).
 */
function rp_mi_get_materials_grouped_by_supplier($keyword = '')
{
    $kw   = trim((string) $keyword);
    $cond = '';
    if ($kw !== '') {
        $kw_safe = escape_string($kw);
        $cond = " AND mi.material_name LIKE '%$kw_safe%'";
    }

    $sql = "SELECT
                mi.id            AS material_id,
                mi.material_name,
                mi.unit,
                s.id             AS supplier_id,
                s.supplier_name,
                minv.quantity    AS qt
            FROM material_inventory minv
            INNER JOIN material_information mi ON mi.id = minv.material_id
            LEFT  JOIN suppliers s             ON s.id  = mi.supplier_id
            WHERE minv.quantity > 0
              $cond
            ORDER BY s.id ASC, mi.material_name ASC";

    $rows = db_fetch_array($sql) ?: [];

    $groups = [];
    foreach ($rows as $r) {
        $sid = $r['supplier_id'] !== null ? (int) $r['supplier_id'] : 0;
        if (!isset($groups[$sid])) {
            $groups[$sid] = [
                'supplier_id'   => $sid,
                'supplier_name' => $r['supplier_name'] !== null ? $r['supplier_name'] : 'Chưa có nhà cung cấp',
                'materials'     => [],
            ];
        }
        $groups[$sid]['materials'][] = [
            'material_id'    => (int) $r['material_id'],
            'material_name'  => $r['material_name'],
            'unit'           => trim((string) $r['unit']),
            'quantity'       => (float) $r['qt'],
            'inventory_text' => rp_mi_format_inventory((float) $r['qt'], $r['unit']),
        ];
    }
    return array_values($groups);
}

/** Admin sửa trực tiếp tồn kho NVL (cột "Tồn kho" ở view material_inventory). */
function rp_mi_update_quantity($material_id, $quantity)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return false;
    db_update('material_inventory', ['quantity' => (float) $quantity], "material_id = $mid");
    return true;
}

/**
 * Format tồn NVL: "{quantity} {unit}". Bỏ phần thập phân nếu là số nguyên.
 */
function rp_mi_format_inventory($qty, $unit)
{
    $unit = trim((string) $unit);
    $q = (float) $qty;
    $q_text = ($q == (int) $q) ? (string) (int) $q : rtrim(rtrim(number_format($q, 3, '.', ''), '0'), '.');
    return $q_text . ' ' . $unit;
}

/**
 * Toàn bộ NVL đang có dòng tồn kho (kể cả hết = 0 hoặc âm) ở dạng bảng phẳng
 * (Tên NVL | NCC | đơn vị | phân loại | tồn kho). Lọc/sắp xếp/nhóm xử lý phía client.
 */
function rp_mi_get_materials_table()
{
    rp_mi_ensure_display_order_table();
    $sql = "SELECT
                mi.id            AS material_id,
                mi.material_name,
                COALESCE(NULLIF(mi.unit, ''), '') AS unit,
                COALESCE(NULLIF(mi.classification, ''), 'Chưa phân loại') AS classification,
                COALESCE(NULLIF(s.supplier_name, ''), 'Chưa có nhà cung cấp') AS supplier_name,
                minv.quantity    AS qt
            FROM material_inventory minv
            INNER JOIN material_information mi ON mi.id = minv.material_id
            LEFT  JOIN suppliers s             ON s.id  = mi.supplier_id
            LEFT  JOIN mi_material_display_order mdo ON mdo.material_id = mi.id
            ORDER BY (mdo.sort_order IS NULL) ASC, mdo.sort_order ASC, mi.material_name ASC";

    $rows = db_fetch_array($sql) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'material_id'    => (int) $r['material_id'],
            'material_name'  => $r['material_name'],
            'supplier_name'  => $r['supplier_name'],
            'unit'           => trim((string) $r['unit']),
            'classification' => $r['classification'],
            'quantity'       => (float) $r['qt'],
            'inventory_text' => rp_mi_format_inventory((float) $r['qt'], $r['unit']),
        ];
    }
    return $out;
}

/* ============================================================
 *  Thứ tự hiển thị NVL (bảng riêng mi_material_display_order),
 *  logic giống thứ tự hiển thị sản phẩm tồn thành phẩm.
 * ============================================================ */

function rp_mi_ensure_display_order_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS mi_material_display_order (
        material_id INT NOT NULL PRIMARY KEY,
        sort_order  INT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Toàn bộ NVL + thứ tự hiển thị hiện tại (cho modal cài đặt). */
function rp_mi_all_materials_for_order()
{
    rp_mi_ensure_display_order_table();
    return db_fetch_array(
        "SELECT mi.id AS material_id, mi.material_name,
                COALESCE(NULLIF(s.supplier_name, ''), 'Chưa có nhà cung cấp') AS supplier_name,
                mdo.sort_order
         FROM material_information mi
         LEFT JOIN suppliers s ON s.id = mi.supplier_id
         LEFT JOIN mi_material_display_order mdo ON mdo.material_id = mi.id
         ORDER BY (mdo.sort_order IS NULL) ASC, mdo.sort_order ASC, mi.material_name ASC"
    ) ?: [];
}

/** Ghi đè thứ tự hiển thị NVL: $map = [material_id => sort_order|''|null]. */
function rp_mi_save_display_order($map)
{
    rp_mi_ensure_display_order_table();
    if (!is_array($map)) return false;
    foreach ($map as $mid => $order) {
        $mid = (int) $mid;
        if ($mid <= 0) continue;
        $has = ($order !== '' && $order !== null && is_numeric($order));
        if ($has) {
            $ord = (int) $order;
            $exists = db_num_rows("SELECT 1 FROM mi_material_display_order WHERE material_id = $mid") > 0;
            if ($exists) db_update('mi_material_display_order', ['sort_order' => $ord], "material_id = $mid");
            else db_insert('mi_material_display_order', ['material_id' => $mid, 'sort_order' => $ord]);
        } else {
            db_delete('mi_material_display_order', "material_id = $mid");
        }
    }
    return true;
}

/* ============================================================
 *  NVL "đã lâu chưa dùng" — dựa 2 LẦN NHẬP gần nhất của NVL
 *  (raw_material_purchase_data). Tham số $months: 1|3|6|12.
 *
 *  Gọi: a = tồn hiện tại (minv.quantity)
 *       b, d1 = số lượng & ngày của lần nhập gần nhất
 *       c, d2 = số lượng & ngày của lần nhập trước đó
 *  k = a - b:
 *    - k > 0  (tồn nhiều hơn cả lần nhập gần nhất → còn ≥ 2 lô trong tồn)
 *              → ngày được xét = d2
 *    - k <= 0 (tồn nằm gọn trong lần nhập gần nhất → chỉ 1 lô)
 *              → ngày được xét = d1
 *  Nếu không có d2 (chưa đủ 2 lần nhập) thì luôn dùng d1 dù k > 0.
 *  Điều kiện lọc: còn tồn (> 0) VÀ ngày được xét cách hiện tại
 *  > $months tháng (hoặc NVL chưa từng nhập kho).
 * ============================================================ */
function rp_mi_long_unused($months)
{
    $m = (int) $months;
    if (!in_array($m, [1, 3, 6, 12], true)) $m = 3;
    rp_mi_ensure_discontinued_table();

    $sql = "SELECT
                mi.id            AS material_id,
                mi.material_name,
                COALESCE(NULLIF(mi.unit, ''), '') AS unit,
                COALESCE(NULLIF(mi.classification, ''), 'Chưa phân loại') AS classification,
                COALESCE(NULLIF(s.supplier_name, ''), 'Chưa có nhà cung cấp') AS supplier_name,
                minv.quantity    AS qt,
                r1.quantity      AS last_qty,
                r1.created_at    AS last_import,
                r2.quantity      AS prev_qty,
                r2.created_at    AS prev_import
            FROM material_inventory minv
            INNER JOIN material_information mi ON mi.id = minv.material_id
            LEFT  JOIN suppliers s             ON s.id  = mi.supplier_id
            LEFT JOIN (
                SELECT material_id, quantity, created_at,
                       ROW_NUMBER() OVER (PARTITION BY material_id ORDER BY created_at DESC, id DESC) AS rn
                FROM raw_material_purchase_data
            ) r1 ON r1.material_id = mi.id AND r1.rn = 1
            LEFT JOIN (
                SELECT material_id, quantity, created_at,
                       ROW_NUMBER() OVER (PARTITION BY material_id ORDER BY created_at DESC, id DESC) AS rn
                FROM raw_material_purchase_data
            ) r2 ON r2.material_id = mi.id AND r2.rn = 2
            WHERE minv.quantity > 0
              AND mi.id NOT IN (SELECT material_id FROM mi_discontinued_materials)";

    $rows = db_fetch_array($sql) ?: [];
    $threshold_t = strtotime("-$m months");

    $out = [];
    foreach ($rows as $r) {
        $qt       = (float) $r['qt'];
        $last_qty = $r['last_qty'] !== null ? (float) $r['last_qty'] : null;
        $last     = $r['last_import'];
        $prev     = $r['prev_import'];

        $k = $last_qty !== null ? ($qt - $last_qty) : null;
        $considered = ($k !== null && $k > 0 && $prev) ? $prev : $last;
        $considered_t = $considered ? strtotime($considered) : 0;

        if ($considered_t !== 0 && $considered_t >= $threshold_t) continue;

        $out[] = [
            'material_id'    => (int) $r['material_id'],
            'material_name'  => $r['material_name'],
            'supplier_name'  => $r['supplier_name'],
            'unit'           => trim((string) $r['unit']),
            'classification' => $r['classification'],
            'quantity'       => $qt,
            'inventory_text' => rp_mi_format_inventory($qt, $r['unit']),
            'last_used'      => $considered,
            'last_used_text' => $considered_t ? date('d/m/Y', $considered_t) : 'Chưa từng nhập kho',
            'days_ago'       => $considered_t ? (int) floor((time() - $considered_t) / 86400) : null,
        ];
    }

    usort($out, function ($a, $b) {
        if (($a['last_used'] === null) !== ($b['last_used'] === null)) {
            return $a['last_used'] === null ? -1 : 1;
        }
        $cmp = strcmp((string) $a['last_used'], (string) $b['last_used']);
        if ($cmp !== 0) return $cmp;
        return strcmp($a['material_name'], $b['material_name']);
    });

    return $out;
}

/* ---- Thẻ "Ngưng dùng" cho NVL (ẩn khỏi nhóm "đã lâu chưa dùng") ---- */

function rp_mi_ensure_discontinued_table()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS mi_discontinued_materials (
        material_id INT NOT NULL PRIMARY KEY,
        created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Gắn/bỏ thẻ "Ngưng dùng" cho 1 NVL. */
function rp_mi_set_discontinued($material_id, $on)
{
    rp_mi_ensure_discontinued_table();
    $mid = (int) $material_id;
    if ($mid <= 0) return false;
    if ($on) {
        if (db_num_rows("SELECT 1 FROM mi_discontinued_materials WHERE material_id = $mid") === 0) {
            db_insert('mi_discontinued_materials', ['material_id' => $mid]);
        }
    } else {
        db_delete('mi_discontinued_materials', "material_id = $mid");
    }
    return true;
}

/** Danh sách NVL đang "Ngưng dùng" (kèm tồn + lần xuất dùng gần nhất). */
function rp_mi_discontinued_list()
{
    rp_mi_ensure_discontinued_table();
    $sql = "SELECT mi.id AS material_id, mi.material_name,
                   COALESCE(NULLIF(mi.unit, ''), '') AS unit,
                   COALESCE(NULLIF(mi.classification, ''), 'Chưa phân loại') AS classification,
                   COALESCE(NULLIF(s.supplier_name, ''), 'Chưa có nhà cung cấp') AS supplier_name,
                   COALESCE(minv.quantity, 0) AS qt
            FROM mi_discontinued_materials d
            INNER JOIN material_information mi ON mi.id = d.material_id
            LEFT JOIN suppliers s ON s.id = mi.supplier_id
            LEFT JOIN material_inventory minv ON minv.material_id = mi.id
            ORDER BY mi.material_name ASC";
    $rows = db_fetch_array($sql) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'material_id'    => (int) $r['material_id'],
            'material_name'  => $r['material_name'],
            'supplier_name'  => $r['supplier_name'],
            'unit'           => trim((string) $r['unit']),
            'classification' => $r['classification'],
            'quantity'       => (float) $r['qt'],
            'inventory_text' => rp_mi_format_inventory((float) $r['qt'], $r['unit']),
        ];
    }
    return $out;
}

/* ============================================================
 *  XÓA VĨNH VIỄN sản phẩm / NVL khỏi danh mục + dữ liệu cấu hình
 *  liên quan. GIỮ LẠI dữ liệu nhập/xuất (stock_imports, stock_exports,
 *  production_receipts, raw_material_production_issue_data, ...).
 * ============================================================ */

function rp_table_exists($table)
{
    $t = escape_string((string) $table);
    return db_num_rows("SELECT 1 FROM information_schema.TABLES
                        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '$t'") > 0;
}

/** Xóa 1 sản phẩm + dữ liệu cấu hình liên quan (giữ lại nhập/xuất). */
function rp_fgi_delete_product($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return false;

    // Công thức mẻ: xóa items theo batch trước (khác bảng nên IN subquery hợp lệ).
    if (rp_table_exists('product_batch_recipe_items') && rp_table_exists('product_batch_recipes')) {
        db_query("DELETE FROM product_batch_recipe_items
                  WHERE batch_id IN (SELECT id FROM product_batch_recipes WHERE product_id = $pid)");
    }
    $tables = [
        'finished_goods_inventory', 'bill_of_materials', 'branch_product_selling_prices',
        'fgi_discontinued_products', 'long_term_production_backup', 'long_term_production_plans',
        'om_slip_display_order', 'outer_packaging_specifications', 'pre_production_notes',
        'pricing_policies', 'production_plans', 'product_batch_recipes', 'product_files',
        'product_info_basic', 'product_materials', 'product_prices', 'product_purchase_prices',
        'product_recipe_notes', 'product_weights', 'purchase_price_changes', 'sf_product_display_order',
    ];
    foreach ($tables as $t) { if (rp_table_exists($t)) db_delete($t, "product_id = $pid"); }
    db_delete('products', "id = $pid");
    return true;
}

/** Xóa 1 NVL + dữ liệu cấu hình liên quan (giữ lại nhập/xuất). */
function rp_mi_delete_material($material_id)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return false;

    $tables = [
        'material_inventory', 'bill_of_materials', 'branch_material_selling_prices',
        'material_images', 'material_purchase_prices', 'material_supplier_map',
        'mi_discontinued_materials', 'mi_material_display_order', 'product_batch_recipe_items',
        'product_materials', 'purchase_price_changes',
    ];
    foreach ($tables as $t) { if (rp_table_exists($t)) db_delete($t, "material_id = $mid"); }
    db_delete('material_information', "id = $mid");
    return true;
}

/* ============================================================
 *  TAB: stock_at_point (Tồn tại một thời điểm)
 *  Phương pháp "trừ ngược từ tồn hiện tại":
 *     tồn(T) = tồn_hiện_tại
 *              − Σ stock_imports(created_at trong khoảng "sau T")
 *              + Σ stock_exports(created_at trong khoảng "sau T")
 *  Tức hoàn tác mọi chuyển động xảy ra SAU mốc T.
 *  - Đầu ngày D : T = ngay trước 00:00:00 ngày D → hoàn tác created_at >= 'D 00:00:00'
 *                 (KHÔNG tính phát sinh trong ngày D).
 *  - Cuối ngày D: T = 23:59:59 ngày D → hoàn tác created_at > 'D 23:59:59'
 *                 (TÍNH luôn phát sinh trong ngày D).
 * ============================================================ */

/** Chuẩn hoá 'Y-m-d'; rỗng/không hợp lệ → hôm nay. */
function rp_sap_sanitize_date($date)
{
    $d = trim((string) $date);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) {
        $t = strtotime($d);
        if ($t) return date('Y-m-d', $t);
    }
    return date('Y-m-d');
}

/**
 * Điều kiện SQL chọn các dòng ledger cần HOÀN TÁC (phát sinh sau mốc T).
 * $mode: 'start' (đầu ngày) | 'end' (cuối ngày).
 */
function rp_sap_undo_cond($date_ymd, $mode)
{
    if ($mode === 'start') {
        $t = escape_string($date_ymd . ' 00:00:00');
        return "created_at >= '$t'";
    }
    $t = escape_string($date_ymd . ' 23:59:59');
    return "created_at > '$t'";
}

/** Tồn thành phẩm tại thời điểm. Trả [{product_id, name, category, unit, quantity}]. */
function rp_sap_products_at($date_ymd, $mode)
{
    $date_ymd = rp_sap_sanitize_date($date_ymd);
    $mode     = ($mode === 'start') ? 'start' : 'end';
    $undo     = rp_sap_undo_cond($date_ymd, $mode);

    $sql = "SELECT p.id AS product_id, p.product_name,
                   COALESCE(NULLIF(p.unit, ''), '') AS unit,
                   COALESCE(pc.category_name, 'Chưa phân loại') AS category_name,
                   (fgi.quantity - COALESCE(imp.q, 0) + COALESCE(exp.q, 0)) AS qty_at
            FROM finished_goods_inventory fgi
            INNER JOIN products p ON p.id = fgi.product_id
            LEFT JOIN product_categories pc ON pc.id = p.category_id
            LEFT JOIN (SELECT product_id, SUM(quantity) q FROM stock_imports
                       WHERE product_id IS NOT NULL AND $undo
                       GROUP BY product_id) imp ON imp.product_id = p.id
            LEFT JOIN (SELECT product_id, SUM(quantity) q FROM stock_exports
                       WHERE product_id IS NOT NULL AND $undo
                       GROUP BY product_id) exp ON exp.product_id = p.id
            ORDER BY category_name ASC, p.product_name ASC";

    $rows = db_fetch_array($sql) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'product_id' => (int) $r['product_id'],
            'name'       => $r['product_name'],
            'category'   => $r['category_name'],
            'unit'       => $r['unit'],
            'quantity'   => (float) $r['qty_at'],
        ];
    }
    return $out;
}

/** Tồn NVL tại thời điểm. Trả [{material_id, name, supplier, unit, quantity}]. */
function rp_sap_materials_at($date_ymd, $mode)
{
    $date_ymd = rp_sap_sanitize_date($date_ymd);
    $mode     = ($mode === 'start') ? 'start' : 'end';
    $undo     = rp_sap_undo_cond($date_ymd, $mode);

    $sql = "SELECT mi.id AS material_id, mi.material_name,
                   COALESCE(NULLIF(mi.unit, ''), '') AS unit,
                   COALESCE(s.supplier_name, 'Chưa có nhà cung cấp') AS supplier_name,
                   (minv.quantity - COALESCE(imp.q, 0) + COALESCE(exp.q, 0)) AS qty_at
            FROM material_inventory minv
            INNER JOIN material_information mi ON mi.id = minv.material_id
            LEFT JOIN suppliers s ON s.id = mi.supplier_id
            LEFT JOIN (SELECT material_id, SUM(quantity) q FROM stock_imports
                       WHERE material_id IS NOT NULL AND $undo
                       GROUP BY material_id) imp ON imp.material_id = mi.id
            LEFT JOIN (SELECT material_id, SUM(quantity) q FROM stock_exports
                       WHERE material_id IS NOT NULL AND $undo
                       GROUP BY material_id) exp ON exp.material_id = mi.id
            ORDER BY supplier_name ASC, mi.material_name ASC";

    $rows = db_fetch_array($sql) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'material_id' => (int) $r['material_id'],
            'name'        => $r['material_name'],
            'supplier'    => $r['supplier_name'],
            'unit'        => $r['unit'],
            'quantity'    => (float) $r['qty_at'],
        ];
    }
    return $out;
}

/* ============================================================
 *  PHÂN TÍCH 1 SẢN PHẨM (modal trong finished_goods_inventory)
 *  - Tồn kho hiện tại            : finished_goods_inventory
 *  - Ngày sản xuất gần đây + SL  : finished_product_production_data
 *  - Xuất kho 1/3/6 tháng        : sales_inventory_issue_data
 *    (mốc = NOW() − 30 / 90 / 180 ngày)
 * ============================================================ */
function rp_fgi_product_analysis($product_id)
{
    pack_heal_outer_specs();
    $pid = (int) $product_id;
    if ($pid <= 0) return null;
    rp_ensure_product_common_name_column();

    // Thông tin SP + tồn hiện tại (quy đổi quy cách bao bì ngoài).
    $info = db_fetch_row(
        "SELECT COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                COALESCE(NULLIF(p.unit, ''), '') AS unit,
                COALESCE(pc.category_name, 'Chưa phân loại') AS category_name,
                COALESCE(fgi.quantity, 0) AS qt_fgi,
                ops.outer_packaging_short_name, ops.quantity AS qt_ops
         FROM products p
         LEFT JOIN product_categories pc ON pc.id = p.category_id
         LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
         LEFT JOIN outer_packaging_specifications ops ON ops.product_id = p.id
         WHERE p.id = $pid LIMIT 1"
    );
    if (!$info) return null;

    $qt_fgi = (int) $info['qt_fgi'];
    $qt_ops = $info['qt_ops'] !== null ? (int) $info['qt_ops'] : 0;
    $unit   = trim((string) $info['unit']);

    // Lần sản xuất gần nhất + số lượng mẻ đó.
    $last = db_fetch_row(
        "SELECT quantity, created_at FROM finished_product_production_data
         WHERE product_id = $pid ORDER BY created_at DESC, id DESC LIMIT 1"
    );
    $last_t   = $last && $last['created_at'] ? strtotime($last['created_at']) : 0;
    $last_qty = $last ? (float) $last['quantity'] : 0;

    // Xuất kho theo mốc thời gian (đơn giản hoá: NOW − N ngày).
    $issued = function ($days) use ($pid) {
        $d = (int) $days;
        $row = db_fetch_row(
            "SELECT COALESCE(SUM(quantity), 0) AS s FROM sales_inventory_issue_data
             WHERE product_id = $pid AND created_at >= (NOW() - INTERVAL $d DAY)"
        );
        return (float) ($row['s'] ?? 0);
    };
    $iss1 = $issued(30);
    $iss3 = $issued(90);
    $iss6 = $issued(180);

    $fmt = function ($q) use ($unit) {
        $q_text = ($q == (int) $q) ? (string) (int) $q
            : rtrim(rtrim(number_format($q, 2, '.', ''), '0'), '.');
        return $q_text . ($unit !== '' ? ' ' . $unit : '');
    };

    $opsName = (string) $info['outer_packaging_short_name'];
    $pack = function ($q) use ($qt_ops, $opsName, $unit) { return rp_fgi_format_pack_conv((int) round($q), $qt_ops, $opsName, $unit); };

    return [
        'product_id'      => $pid,
        'product_name'    => (string) $info['product_name'],
        'category_name'   => (string) $info['category_name'],
        'unit'            => $unit,
        'stock_qty'       => $qt_fgi,
        'stock_text'      => rp_fgi_format_pack_conv($qt_fgi, $qt_ops, $opsName, $unit),
        'stock_text_raw'  => $fmt($qt_fgi),
        'last_prod_date'  => $last_t ? date('d/m/Y', $last_t) : '—',
        'last_prod_qty'   => $last ? $fmt($last_qty) : '—',
        'issue_1m'        => $fmt($iss1),
        'issue_3m'        => $fmt($iss3),
        'issue_6m'        => $fmt($iss6),
        'issue_1m_pack'   => $pack($iss1),
        'issue_3m_pack'   => $pack($iss3),
        'issue_6m_pack'   => $pack($iss6),
        'issue_1m_raw'    => $iss1,
        'issue_3m_raw'    => $iss3,
        'issue_6m_raw'    => $iss6,
    ];
}

/** Đảm bảo cột products.common_product_name tồn tại (idempotent — xem [[product-common-name]]). */
function rp_ensure_product_common_name_column()
{
    static $done = false;
    if ($done) return;
    $done = true;
    $col = db_fetch_row("SHOW COLUMNS FROM products LIKE 'common_product_name'");
    if (!$col) {
        db_query("ALTER TABLE products ADD COLUMN common_product_name VARCHAR(255) NULL AFTER product_name");
    }
}

/** Lưu "Tên thường gọi" của 1 sản phẩm (sửa tại chỗ trong modal phân tích sản phẩm). */
function rp_fgi_save_product_common_name($product_id, $value)
{
    rp_ensure_product_common_name_column();
    $pid = (int) $product_id;
    if ($pid <= 0) return false;
    $v = trim((string) $value);
    return db_update('products', ['common_product_name' => ($v !== '' ? $v : null)], "id = {$pid}");
}

/* ============================================================
 *  PHÂN TÍCH 1 NVL (modal trong material_inventory)
 *  - Tồn kho hiện tại         : material_inventory
 *  - Ngày mua gần đây + SL    : raw_material_purchase_data
 *  - Dùng 1/3/6 tháng         : raw_material_production_issue_data
 * ============================================================ */
function rp_mi_material_analysis($material_id)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return null;

    $info = db_fetch_row(
        "SELECT mi.material_name,
                COALESCE(NULLIF(mi.unit, ''), '') AS unit,
                COALESCE(NULLIF(mi.classification, ''), 'Chưa phân loại') AS classification,
                COALESCE(NULLIF(s.supplier_name, ''), 'Chưa có nhà cung cấp') AS supplier_name,
                COALESCE(minv.quantity, 0) AS qt
         FROM material_information mi
         LEFT JOIN suppliers s ON s.id = mi.supplier_id
         LEFT JOIN material_inventory minv ON minv.material_id = mi.id
         WHERE mi.id = $mid LIMIT 1"
    );
    if (!$info) return null;

    $unit = trim((string) $info['unit']);

    // Lần mua gần nhất + số lượng.
    $last = db_fetch_row(
        "SELECT quantity, created_at FROM raw_material_purchase_data
         WHERE material_id = $mid ORDER BY created_at DESC, id DESC LIMIT 1"
    );
    $last_t   = $last && $last['created_at'] ? strtotime($last['created_at']) : 0;
    $last_qty = $last ? (float) $last['quantity'] : 0;

    // Dùng (xuất sản xuất) theo mốc thời gian.
    $used = function ($days) use ($mid) {
        $d = (int) $days;
        $row = db_fetch_row(
            "SELECT COALESCE(SUM(quantity), 0) AS s FROM raw_material_production_issue_data
             WHERE material_id = $mid AND created_at >= (NOW() - INTERVAL $d DAY)"
        );
        return (float) ($row['s'] ?? 0);
    };

    return [
        'material_id'    => $mid,
        'material_name'  => (string) $info['material_name'],
        'classification' => (string) $info['classification'],
        'supplier_name'  => (string) $info['supplier_name'],
        'unit'           => $unit,
        'stock_text'     => rp_mi_format_inventory((float) $info['qt'], $unit),
        'last_buy_date'  => $last_t ? date('d/m/Y', $last_t) : '—',
        'last_buy_qty'   => $last ? rp_mi_format_inventory($last_qty, $unit) : '—',
        'use_1m'         => rp_mi_format_inventory($used(30), $unit),
        'use_3m'         => rp_mi_format_inventory($used(90), $unit),
        'use_6m'         => rp_mi_format_inventory($used(180), $unit),
    ];
}

/* =====================================================================
 *  SỰ KIỆN NHÀ MÁY (factory_events) — báo cáo dạng lịch, chỉ đọc.
 *  Prefix hàm: rp_fev_*.
 * =====================================================================*/

function rp_fev_ensure_view_registered()
{
    if (db_num_rows("SHOW TABLES LIKE 'tbl_views'") <= 0) return;
    db_query("INSERT INTO tbl_views (module, controller, action, label, group_label, sort)
              VALUES ('report','report','factory_events','Sự kiện nhà máy','BÁO CÁO', 63)
              ON DUPLICATE KEY UPDATE group_label = VALUES(group_label), sort = VALUES(sort)");
}

/** suppliers.short_name có thể chưa tồn tại nếu admin_factory chưa từng chạy trong phiên này. */
function rp_fev_ensure_supplier_short_name_column()
{
    static $done = false;
    if ($done) return;
    $done = true;
    $existed = db_num_rows("SHOW COLUMNS FROM suppliers LIKE 'short_name'") > 0;
    db_query("ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS short_name VARCHAR(100) DEFAULT NULL");
    if (!$existed) {
        db_query("UPDATE suppliers SET short_name = supplier_name WHERE short_name IS NULL OR short_name = ''");
    }
}

/** Chuẩn hóa mã màu HEX về '#rrggbb'; rỗng/không hợp lệ -> đen. */
function rp_fev_normalize_hex_color($value)
{
    $v = strtolower(trim((string) $value));
    if (preg_match('/^#?([0-9a-f]{6})$/', $v, $m)) return '#' . $m[1];
    return '#000000';
}

/** 155000000 -> "155 triệu" ; 9580000 -> "9.58 triệu" ; 132500000 -> "132.5 triệu". */
function rp_fev_format_million($value)
{
    $m = round(((float) $value) / 1000000, 2);
    $s = rtrim(rtrim(number_format($m, 2, '.', ''), '0'), '.');
    if ($s === '' || $s === '-') $s = '0';
    return $s . ' triệu';
}

/** Số lượng gọn: bỏ phần thập phân dư (5000.00 -> "5000", 12.50 -> "12.5"). */
function rp_fev_format_qty($value)
{
    $v = (float) $value;
    $s = rtrim(rtrim(number_format($v, 2, '.', ''), '0'), '.');
    return $s === '' || $s === '-' ? '0' : $s;
}

function rp_fev_ids_csv($ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) $ids), function ($v) { return $v > 0; })));
    return $ids ? implode(',', $ids) : '';
}

/* ---------------- Tìm kiếm gợi ý (autocomplete) ---------------- */

function rp_fev_search_suppliers($keyword)
{
    rp_fev_ensure_supplier_short_name_column();
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    $rows = db_fetch_array(
        "SELECT id, supplier_name, short_name FROM suppliers
         WHERE supplier_name LIKE '%$k%' OR short_name LIKE '%$k%'
         ORDER BY supplier_name ASC LIMIT 20"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $label = trim((string) $r['short_name']) !== '' ? $r['short_name'] : $r['supplier_name'];
        $out[] = ['id' => (int) $r['id'], 'label' => (string) $label];
    }
    return $out;
}

function rp_fev_search_materials($keyword)
{
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    $rows = db_fetch_array(
        "SELECT id, material_name, common_material_name FROM material_information
         WHERE material_name LIKE '%$k%' OR common_material_name LIKE '%$k%'
         ORDER BY material_name ASC LIMIT 20"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $label = trim((string) $r['common_material_name']) !== '' ? $r['common_material_name'] : $r['material_name'];
        $out[] = ['id' => (int) $r['id'], 'label' => (string) $label];
    }
    return $out;
}

function rp_fev_search_customers($keyword)
{
    if (trim((string) $keyword) === '') return [];
    $rows = db_fetch_array(
        "SELECT id, name, short_name, secondary_color FROM customers
         WHERE " . rp_dd_like_cond(['name, short_name'], $keyword) . "
         ORDER BY name ASC LIMIT 20"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $label = trim((string) $r['short_name']) !== '' ? $r['short_name'] : $r['name'];
        $out[] = ['id' => (int) $r['id'], 'label' => (string) $label, 'color' => (string) ($r['secondary_color'] ?? '')];
    }
    return $out;
}

function rp_fev_search_products($keyword)
{
    if (trim((string) $keyword) === '') return [];
    $rows = db_fetch_array(
        "SELECT id, product_name, common_product_name FROM products
         WHERE " . rp_dd_like_cond(['product_name, common_product_name'], $keyword) . "
         ORDER BY product_name ASC LIMIT 20"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $label = trim((string) $r['common_product_name']) !== '' ? $r['common_product_name'] : $r['product_name'];
        $out[] = ['id' => (int) $r['id'], 'label' => (string) $label];
    }
    return $out;
}

/** "Nhập kho - Hàng hóa": gợi ý cả NVL lẫn sản phẩm thương mại. id trả về dạng "material:ID"/"product:ID". */
function rp_fev_search_goods($keyword)
{
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    $out = [];
    $mats = db_fetch_array(
        "SELECT id, material_name, common_material_name FROM material_information
         WHERE material_name LIKE '%$k%' OR common_material_name LIKE '%$k%'
         ORDER BY material_name ASC LIMIT 15"
    ) ?: [];
    foreach ($mats as $r) {
        $label = trim((string) $r['common_material_name']) !== '' ? $r['common_material_name'] : $r['material_name'];
        $out[] = ['id' => 'material:' . (int) $r['id'], 'label' => (string) $label];
    }
    $prods = db_fetch_array(
        "SELECT id, product_name, common_product_name FROM products
         WHERE product_name LIKE '%$k%' OR common_product_name LIKE '%$k%'
         ORDER BY product_name ASC LIMIT 15"
    ) ?: [];
    foreach ($prods as $r) {
        $label = trim((string) $r['common_product_name']) !== '' ? $r['common_product_name'] : $r['product_name'];
        $out[] = ['id' => 'product:' . (int) $r['id'], 'label' => (string) $label];
    }
    return $out;
}

/** Tách mảng id dạng "material:ID"/"product:ID" thành 2 csv số nguyên: [material_csv, product_csv]. */
function rp_fev_split_goods_ids($ids)
{
    $mat = [];
    $prod = [];
    foreach ((array) $ids as $id) {
        if (preg_match('/^material:(\d+)$/', (string) $id, $m)) $mat[] = (int) $m[1];
        elseif (preg_match('/^product:(\d+)$/', (string) $id, $m)) $prod[] = (int) $m[1];
    }
    return [rp_fev_ids_csv($mat), rp_fev_ids_csv($prod)];
}

/* ---------------- Truy vấn sự kiện theo từng loại ---------------- */
/* Mỗi hàm trả về mảng các dòng: ['dt' => datetime, 'date' => 'Y-m-d', 'dot' => '#hex',
   'text' => string, 'text_html' => string, 'chip_bg' => '#hex'|null, 'click' => array|null]. */

function rp_fev_nk_supplier_events($from, $to, $ids)
{
    $csv = rp_fev_ids_csv($ids);
    if ($csv === '') return [];
    rp_fev_ensure_supplier_short_name_column();
    $rows = db_fetch_array(
        "SELECT i.id, i.supplier_id, i.inventory_value, i.created_at,
                s.supplier_name, s.short_name
         FROM stock_import_invoices i
         INNER JOIN suppliers s ON s.id = i.supplier_id
         WHERE i.supplier_id IN ($csv) AND i.created_at >= '$from 00:00:00' AND i.created_at <= '$to 23:59:59'
         ORDER BY i.created_at ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $name = trim((string) $r['short_name']) !== '' ? $r['short_name'] : $r['supplier_name'];
        $valText = rp_fev_format_million($r['inventory_value']);
        $out[] = [
            'dt'        => $r['created_at'],
            'date'      => date('Y-m-d', strtotime($r['created_at'])),
            'dot'       => '#16a34a',
            'chip_bg'   => '#dcfce7',
            'text'      => 'NK ' . $name . ' ' . $valText,
            'text_html' => 'NK ' . htmlspecialchars($name, ENT_QUOTES, 'UTF-8')
                            . ' <strong class="fev-amt" style="color:#16a34a">' . htmlspecialchars($valText, ENT_QUOTES, 'UTF-8') . '</strong>',
            'click'     => ['kind' => 'invoices_by_supplier_date', 'supplier_id' => (int) $r['supplier_id'], 'date' => date('Y-m-d', strtotime($r['created_at']))],
        ];
    }
    return $out;
}

/** "Nhập kho - Hàng hóa": gộp raw_material_purchase_data (NVL) + purchased_finished_product_data (sản phẩm thương mại). */
function rp_fev_nk_goods_events($from, $to, $ids)
{
    list($matCsv, $prodCsv) = rp_fev_split_goods_ids($ids);
    $out = [];

    if ($matCsv !== '') {
        $rows = db_fetch_array(
            "SELECT d.id, d.material_id, d.supplier_id, d.quantity, d.created_at,
                    m.material_name, m.common_material_name, m.unit
             FROM raw_material_purchase_data d
             INNER JOIN material_information m ON m.id = d.material_id
             WHERE d.material_id IN ($matCsv) AND d.created_at >= '$from 00:00:00' AND d.created_at <= '$to 23:59:59'
             ORDER BY d.created_at ASC"
        ) ?: [];
        foreach ($rows as $r) {
            $name = trim((string) $r['common_material_name']) !== '' ? $r['common_material_name'] : $r['material_name'];
            $qty  = rp_fev_format_qty($r['quantity']) . trim((string) $r['unit']);
            $out[] = [
                'dt'        => $r['created_at'],
                'date'      => date('Y-m-d', strtotime($r['created_at'])),
                'dot'       => '#16a34a',
                'chip_bg'   => '#dcfce7',
                'text'      => 'NK ' . $name . ' ' . $qty,
                'text_html' => 'NK ' . htmlspecialchars($name, ENT_QUOTES, 'UTF-8')
                                . ' <strong class="fev-amt" style="color:#16a34a">' . htmlspecialchars($qty, ENT_QUOTES, 'UTF-8') . '</strong>',
                'click'     => ['kind' => 'invoices_by_supplier_date', 'supplier_id' => (int) $r['supplier_id'], 'date' => date('Y-m-d', strtotime($r['created_at']))],
            ];
        }
    }

    if ($prodCsv !== '') {
        $rows = db_fetch_array(
            "SELECT d.id, d.product_id, d.supplier_id, d.quantity, d.created_at,
                    p.product_name, p.common_product_name, p.unit
             FROM purchased_finished_product_data d
             INNER JOIN products p ON p.id = d.product_id
             WHERE d.product_id IN ($prodCsv) AND d.created_at >= '$from 00:00:00' AND d.created_at <= '$to 23:59:59'
             ORDER BY d.created_at ASC"
        ) ?: [];
        foreach ($rows as $r) {
            $name = trim((string) $r['common_product_name']) !== '' ? $r['common_product_name'] : $r['product_name'];
            $qty  = rp_fev_format_qty($r['quantity']) . trim((string) $r['unit']);
            $out[] = [
                'dt'        => $r['created_at'],
                'date'      => date('Y-m-d', strtotime($r['created_at'])),
                'dot'       => '#16a34a',
                'chip_bg'   => '#dcfce7',
                'text'      => 'NK ' . $name . ' ' . $qty,
                'text_html' => 'NK ' . htmlspecialchars($name, ENT_QUOTES, 'UTF-8')
                                . ' <strong class="fev-amt" style="color:#16a34a">' . htmlspecialchars($qty, ENT_QUOTES, 'UTF-8') . '</strong>',
                'click'     => ['kind' => 'invoices_by_supplier_date', 'supplier_id' => (int) $r['supplier_id'], 'date' => date('Y-m-d', strtotime($r['created_at']))],
            ];
        }
    }

    return $out;
}

function rp_fev_tt_supplier_events($from, $to, $ids)
{
    $csv = rp_fev_ids_csv($ids);
    if ($csv === '') return [];
    rp_fev_ensure_supplier_short_name_column();
    $rows = db_fetch_array(
        "SELECT p.id, p.supplier_id, p.amount, p.created_at,
                s.supplier_name, s.short_name
         FROM supplier_payments p
         INNER JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.supplier_id IN ($csv) AND p.created_at >= '$from 00:00:00' AND p.created_at <= '$to 23:59:59'
         ORDER BY p.created_at ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $name = trim((string) $r['short_name']) !== '' ? $r['short_name'] : $r['supplier_name'];
        $valText = rp_fev_format_million($r['amount']);
        $out[] = [
            'dt'        => $r['created_at'],
            'date'      => date('Y-m-d', strtotime($r['created_at'])),
            'dot'       => '#d97706',
            'chip_bg'   => '#fef3c7',
            'text'      => 'TT ' . $name . ' ' . $valText,
            'text_html' => 'TT ' . htmlspecialchars($name, ENT_QUOTES, 'UTF-8')
                            . ' <strong class="fev-amt" style="color:#d97706">' . htmlspecialchars($valText, ENT_QUOTES, 'UTF-8') . '</strong>',
            'click'     => ['kind' => 'payment_attachments', 'payment_id' => (int) $r['id']],
        ];
    }
    return $out;
}

/** "Xuất kho - Khách hàng": gộp sales_orders (lịch sử) + sales_warehouse_export_invoices (phiếu xuất bán mới). */
function rp_fev_xk_customer_events($from, $to, $ids)
{
    $csv = rp_fev_ids_csv($ids);
    if ($csv === '') return [];

    $rows1 = db_fetch_array(
        "SELECT o.id, o.customer_id, o.value, o.created_at,
                c.name, c.short_name, c.secondary_color
         FROM sales_orders o
         INNER JOIN customers c ON c.id = o.customer_id
         WHERE o.customer_id IN ($csv) AND o.created_at >= '$from 00:00:00' AND o.created_at <= '$to 23:59:59'
         ORDER BY o.created_at ASC"
    ) ?: [];
    $rows2 = db_fetch_array(
        "SELECT s.id, s.customer_id, s.goods_value, s.created_at,
                c.name, c.short_name, c.secondary_color
         FROM sales_warehouse_export_invoices s
         INNER JOIN customers c ON c.id = s.customer_id
         WHERE s.customer_id IN ($csv) AND s.created_at >= '$from 00:00:00' AND s.created_at <= '$to 23:59:59'
         ORDER BY s.created_at ASC"
    ) ?: [];
    // Giá trị từng phiếu lấy cùng cách với bảng tổng quan (cộng dòng hàng trước), không nhân thẳng goods_value.
    $batchMap  = rp_dd_export_batch_value_map($rows2);
    $dayMap    = rp_dd_export_invoice_value_map($rows2);
    $dayCounts = rp_dd_export_day_invoice_counts($rows2);
    foreach ($rows2 as $i => $r) {
        $rows2[$i]['value'] = rp_dd_export_invoice_value($r, $batchMap, $dayMap, $dayCounts);
    }

    $out = [];
    foreach ([['rows' => $rows1, 'kind' => 'sales_invoices'], ['rows' => $rows2, 'kind' => 'sales_export_invoices']] as $branch) {
        foreach ($branch['rows'] as $r) {
            $name = trim((string) $r['short_name']) !== '' ? $r['short_name'] : $r['name'];
            $hasColor = preg_match('/^#[0-9a-f]{6}$/i', (string) ($r['secondary_color'] ?? '')) === 1;
            $color = $hasColor ? rp_fev_normalize_hex_color($r['secondary_color']) : '#000000';
            $valText = rp_fev_format_million($r['value']);
            $out[] = [
                'dt'        => $r['created_at'],
                'date'      => date('Y-m-d', strtotime($r['created_at'])),
                'dot'       => '#dc2626',
                'text'      => 'XK ' . $name . ' ' . $valText,
                'text_html' => 'XK <span style="color:' . $color . '">' . htmlspecialchars($name, ENT_QUOTES, 'UTF-8') . '</span> '
                                . htmlspecialchars($valText, ENT_QUOTES, 'UTF-8'),
                'click'     => ['kind' => $branch['kind'], 'sales_order_id' => (int) $r['id']],
            ];
        }
    }
    return $out;
}

function rp_fev_sx_product_events($from, $to, $ids)
{
    $csv = rp_fev_ids_csv($ids);
    if ($csv === '') return [];
    $rows = db_fetch_array(
        "SELECT d.id, d.product_id, d.quantity, d.created_at,
                p.product_name, p.common_product_name
         FROM finished_product_production_data d
         INNER JOIN products p ON p.id = d.product_id
         WHERE d.product_id IN ($csv) AND d.created_at >= '$from 00:00:00' AND d.created_at <= '$to 23:59:59'
         ORDER BY d.created_at ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $name = trim((string) $r['common_product_name']) !== '' ? $r['common_product_name'] : $r['product_name'];
        $qtyText = rp_fev_format_qty($r['quantity']);
        $out[] = [
            'dt'        => $r['created_at'],
            'date'      => date('Y-m-d', strtotime($r['created_at'])),
            'dot'       => '#16a34a',
            'text'      => 'SX ' . $name . ' ' . $qtyText,
            'text_html' => 'SX ' . htmlspecialchars($name, ENT_QUOTES, 'UTF-8')
                            . ' <strong class="fev-amt" style="color:#16a34a">' . htmlspecialchars($qtyText, ENT_QUOTES, 'UTF-8') . '</strong>',
            'click'     => null,
        ];
    }
    return $out;
}

function rp_fev_xk_product_events($from, $to, $ids)
{
    $csv = rp_fev_ids_csv($ids);
    if ($csv === '') return [];
    $rows = db_fetch_array(
        "SELECT s.id, s.product_id, s.customer_id, s.quantity, s.created_at,
                c.name AS customer_name, c.short_name AS customer_short_name, c.secondary_color
         FROM sales_inventory_issue_data s
         INNER JOIN customers c ON c.id = s.customer_id
         WHERE s.product_id IN ($csv) AND s.created_at >= '$from 00:00:00' AND s.created_at <= '$to 23:59:59'
         ORDER BY s.created_at ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $cname = trim((string) $r['customer_short_name']) !== '' ? $r['customer_short_name'] : $r['customer_name'];
        $hasColor = preg_match('/^#[0-9a-f]{6}$/i', (string) ($r['secondary_color'] ?? '')) === 1;
        $color = $hasColor ? rp_fev_normalize_hex_color($r['secondary_color']) : '#000000';
        $qtyText = rp_fev_format_qty($r['quantity']);
        $eventDate = date('Y-m-d', strtotime($r['created_at']));
        $out[] = [
            'dt'          => $r['created_at'],
            'date'        => $eventDate,
            'dot'         => '#dc2626',
            'text'        => 'XK ' . $qtyText . ' (' . $cname . ')',
            'text_html'   => 'XK ' . htmlspecialchars($qtyText, ENT_QUOTES, 'UTF-8')
                              . ' (<span style="color:' . $color . '">' . htmlspecialchars($cname, ENT_QUOTES, 'UTF-8') . '</span>)',
            'click'       => ['kind' => 'invoices_by_customer_date', 'customer_id' => (int) $r['customer_id'], 'date' => $eventDate],
        ];
    }
    return $out;
}

/** Ảnh hóa đơn nhập kho của 1 NCC trong 1 ngày (khớp chính xác hoặc suy luận theo NVL/hàng hóa). */
function rp_fev_invoice_images_by_supplier_date($supplier_id, $date)
{
    $sid = (int) $supplier_id;
    $d   = escape_string((string) $date);
    if ($sid <= 0 || $d === '') return [];
    $invoices = db_fetch_array(
        "SELECT id FROM stock_import_invoices WHERE supplier_id = $sid AND DATE(created_at) = '$d'"
    ) ?: [];
    $images = [];
    foreach ($invoices as $inv) {
        $wr_id = wri_wr_id_by_invoice((int) $inv['id']);
        if ($wr_id > 0) {
            foreach (wri_list($wr_id, 'purchase_invoice') as $img) $images[] = $img;
        }
    }
    return $images;
}

/** Ảnh hóa đơn xuất bán của 1 khách hàng trong 1 ngày (suy luận theo NVL export sản phẩm — sales_inventory_issue_data không có FK đơn/hóa đơn). */
function rp_fev_invoice_images_by_customer_date($customer_id, $date)
{
    $cid = (int) $customer_id;
    $d   = escape_string((string) $date);
    if ($cid <= 0 || $d === '') return [];
    $images = [];
    $orders = db_fetch_array(
        "SELECT id FROM sales_orders WHERE customer_id = $cid AND DATE(created_at) = '$d'"
    ) ?: [];
    foreach ($orders as $o) {
        foreach (wri_list((int) $o['id'], 'sales_invoice') as $img) $images[] = $img;
    }
    $exports = db_fetch_array(
        "SELECT id FROM sales_warehouse_export_invoices WHERE customer_id = $cid AND DATE(created_at) = '$d'"
    ) ?: [];
    foreach ($exports as $e) {
        foreach (wri_list((int) $e['id'], 'sales_export_invoice') as $img) $images[] = $img;
    }
    return $images;
}

/** Ảnh đính kèm của 1 phiếu chi NCC (supplier_payment_attachments). */
function rp_fev_payment_attachments($payment_id)
{
    $pid = (int) $payment_id;
    if ($pid <= 0) return [];
    return db_fetch_array(
        "SELECT id, file_url FROM supplier_payment_attachments WHERE payment_id = $pid ORDER BY id ASC"
    ) ?: [];
}

/** Gộp toàn bộ sự kiện theo bộ lọc, nhóm theo ngày, sắp xếp theo thời gian ghi dữ liệu. */
function rp_fev_range($from, $to, array $filters)
{
    $from = escape_string((string) $from);
    $to   = escape_string((string) $to);
    $all  = [];

    if (!empty($filters['nk_supplier'])) $all = array_merge($all, rp_fev_nk_supplier_events($from, $to, $filters['nk_supplier']));
    if (!empty($filters['nk_goods']))    $all = array_merge($all, rp_fev_nk_goods_events($from, $to, $filters['nk_goods']));
    if (!empty($filters['tt_supplier'])) $all = array_merge($all, rp_fev_tt_supplier_events($from, $to, $filters['tt_supplier']));
    if (!empty($filters['xk_customer'])) $all = array_merge($all, rp_fev_xk_customer_events($from, $to, $filters['xk_customer']));
    if (!empty($filters['sx_product']))  $all = array_merge($all, rp_fev_sx_product_events($from, $to, $filters['sx_product']));
    if (!empty($filters['xk_product']))  $all = array_merge($all, rp_fev_xk_product_events($from, $to, $filters['xk_product']));

    $byDate = [];
    foreach ($all as $ev) $byDate[$ev['date']][] = $ev;
    foreach ($byDate as &$list) {
        usort($list, function ($a, $b) { return strcmp($a['dt'], $b['dt']); });
    }
    unset($list);
    return $byDate;
}

/* ============================================================
 *  DASHBOARD: daily_dashboard (BC SẢN XUẤT HẰNG NGÀY) — v2
 *  6 khối cố định (không phụ thuộc time-picker):
 *   1. Sản lượng (5 tháng gần nhất + hiệu quả + điều tiết cung/cầu)
 *   2. Nhập kho theo NCC (tháng hiện tại)
 *   3. Xuất kho theo KH (tháng hiện tại + 7 tháng trước)
 *   4. Sản xuất hôm nay
 *   5. Đặt hàng nguyên liệu đang chờ (NVL + cà phê)
 *   6. Chi nhánh đặt hàng (tái dùng om_get_branch_orders) + Quỹ
 * ============================================================ */

/** Đăng ký menu (nhóm BÁO CÁO) + gỡ menu "BÁO CÁO SẢN XUẤT" cũ. Idempotent. */
function rp_dd_ensure_view_registered()
{
    if (db_num_rows("SHOW TABLES LIKE 'tbl_views'") <= 0) return;
    db_query(
        "INSERT INTO tbl_views (module, controller, action, label, group_label, sort)
         VALUES ('report','report','daily_dashboard','BC sản xuất trong ngày','BÁO CÁO', 63)
         ON DUPLICATE KEY UPDATE label = VALUES(label), group_label = VALUES(group_label), sort = VALUES(sort)"
    );
    db_query("DELETE FROM tbl_views WHERE module = 'report' AND action = 'production_daily'");
}

/** Bảng cấu hình "sản phẩm chủ lực" (tồn tối thiểu) — idempotent. */
function rp_dd_ensure_tables()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS app_settings (
        setting_key   VARCHAR(100) NOT NULL PRIMARY KEY,
        setting_value TEXT DEFAULT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    db_query("CREATE TABLE IF NOT EXISTS key_product_stock_settings (
        product_id   INT NOT NULL PRIMARY KEY,
        min_quantity DECIMAL(15,3) NOT NULL DEFAULT 0,
        updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    db_query("CREATE TABLE IF NOT EXISTS daily_dashboard_month_overrides (
        ym         CHAR(7)       NOT NULL PRIMARY KEY,
        value      DECIMAL(15,2) NOT NULL DEFAULT 0,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    // Danh sách SP/NVL bị "ẩn" khỏi khối Theo dõi tồn kho (không xét nữa) — bật lại được
    // trong nút bánh răng của chính khối đó. kind = 'product' | 'material'.
    db_query("CREATE TABLE IF NOT EXISTS daily_dashboard_stock_watch_hidden (
        kind      VARCHAR(16) NOT NULL,
        item_id   INT NOT NULL,
        hidden_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (kind, item_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    rp_dd_ensure_month_overrides_metric_column();
}

/** Cột phân loại "output"/"export" trong daily_dashboard_month_overrides (idempotent). PK đổi thành (ym, metric). */
function rp_dd_ensure_month_overrides_metric_column()
{
    static $done = false;
    if ($done) return;
    $done = true;
    $col = db_fetch_row("SHOW COLUMNS FROM daily_dashboard_month_overrides LIKE 'metric'");
    if (!$col) {
        db_query("ALTER TABLE daily_dashboard_month_overrides ADD COLUMN metric VARCHAR(20) NOT NULL DEFAULT 'output' AFTER ym");
        db_query("ALTER TABLE daily_dashboard_month_overrides DROP PRIMARY KEY, ADD PRIMARY KEY (ym, metric)");
    }
}

/** Điều kiện SQL "DATE(col) BETWEEN from AND to" (đã escape). */
function rp_dd_range_cond($column, $from, $to)
{
    $f = escape_string($from);
    $t = escape_string($to);
    return "DATE($column) BETWEEN '$f' AND '$t'";
}

/** Điều kiện SQL "mọi chữ đang gõ đều có trong tên", không kể dấu, không kể thứ tự. $names: mỗi phần tử là danh sách cột tên của MỘT bảng
 *  (bảng sản phẩm và bảng NVL khác kiểu so chữ, trộn vào một phép so là lỗi). Kiểu so chữ của CSDL tự bỏ dấu, riêng đ khác d nên đổi trước. */
function rp_dd_like_cond(array $names, $keyword)
{
    $words = preg_split('/\s+/u', trim((string) $keyword), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    if (!$words) return '1';
    $or = [];
    foreach ($names as $cols) {
        $and = [];
        foreach ($words as $w) {
            $like  = escape_string(addcslashes(str_replace(['đ', 'Đ'], 'd', $w), '%_\\'));
            $and[] = "REPLACE(LOWER(CONCAT_WS(' ', $cols)), 'đ', 'd') LIKE '%$like%'";
        }
        $or[] = '(' . implode(' AND ', $and) . ')';
    }
    return '(' . implode(' OR ', $or) . ')';
}

/** Đếm số phần tử JSON (order_items/groups) — trả 0 nếu không decode được. */
function rp_dd_json_count($json)
{
    $d = json_decode((string) $json, true);
    return is_array($d) ? count($d) : 0;
}

/** Tên viết tắt tháng tiếng Anh (không phụ thuộc locale hệ điều hành). */
function rp_dd_month_short($m)
{
    static $labels = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    $m = (int) $m;
    return $labels[$m] ?? '';
}

/** "04 jul,26" — ngày rút gọn dùng cho các dòng "gần đây". */
function rp_dd_short_date($datetime)
{
    $ts = strtotime((string) $datetime);
    if (!$ts) return '';
    return strtolower(date('d M,y', $ts));
}

/** In hoa ký tự đầu mỗi từ (tên sản phẩm hiển thị ở khối Sản xuất hôm nay). */
function rp_dd_title_case($s)
{
    $s = trim((string) $s);
    if ($s === '') return $s;
    return mb_convert_case($s, MB_CASE_TITLE, 'UTF-8');
}

/** Class màu bullet cảnh báo giá vốn — cùng ngưỡng với investment_products (inventory_management). */
function rp_dd_margin_dot_class($k)
{
    if ($k === null) return '';
    if ($k < 0.15) return 'dot-red';
    if ($k < 0.25) return 'dot-yellow';
    if ($k <= 1) return '';
    return 'dot-green';
}

/* ============================================================
 *  1) SẢN LƯỢNG — hiệu quả sản xuất + điều tiết cung/cầu
 * ============================================================ */

/** Đọc/lưu ngưỡng "sản lượng tối đa 1 ngày/1 công" (app_settings, key riêng của dashboard). */
function rp_dd_get_max_output_setting()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'daily_dashboard.max_output_per_worker' LIMIT 1");
    if ($row && $row['setting_value'] !== null && $row['setting_value'] !== '') return (float) $row['setting_value'];
    return 150.0;
}

function rp_dd_save_max_output_setting($value)
{
    rp_dd_ensure_tables();
    $v = escape_string((string) max(0, (float) $value));
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.max_output_per_worker'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $v], "setting_key = 'daily_dashboard.max_output_per_worker'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.max_output_per_worker', 'setting_value' => $v]);
    return true;
}

/** Danh sách "sản phẩm chủ lực" đã cấu hình + tồn kho hiện tại (finished_goods_inventory). */
function rp_dd_key_products()
{
    rp_dd_ensure_tables();
    $rows = db_fetch_array(
        "SELECT k.product_id, k.min_quantity,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS name,
                COALESCE(fgi.quantity, 0) AS stock_qty
         FROM key_product_stock_settings k
         LEFT JOIN products p ON p.id = k.product_id
         LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = k.product_id
         ORDER BY name ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'product_id'   => (int) $r['product_id'],
            'name'         => (string) ($r['name'] ?: ('#' . $r['product_id'])),
            'min_quantity' => (float) $r['min_quantity'],
            'stock_qty'    => (float) $r['stock_qty'],
            'is_below'     => (float) $r['stock_qty'] < (float) $r['min_quantity'],
        ];
    }
    return $out;
}

/** Lưu danh sách sản phẩm chủ lực (upsert theo product_id, xoá dòng bị bỏ khỏi danh sách). */
function rp_dd_save_key_products(array $items)
{
    rp_dd_ensure_tables();
    $ids = [];
    foreach ($items as $it) {
        $pid = (int) ($it['product_id'] ?? 0);
        if ($pid <= 0) continue;
        $min = (float) ($it['min_quantity'] ?? 0);
        $ids[] = $pid;
        $exists = db_num_rows("SELECT 1 FROM key_product_stock_settings WHERE product_id = $pid") > 0;
        if ($exists) db_update('key_product_stock_settings', ['min_quantity' => $min], "product_id = $pid");
        else db_insert('key_product_stock_settings', ['product_id' => $pid, 'min_quantity' => $min]);
    }
    if ($ids) {
        $inList = implode(',', $ids);
        db_query("DELETE FROM key_product_stock_settings WHERE product_id NOT IN ($inList)");
    } else {
        db_query("DELETE FROM key_product_stock_settings");
    }
    return true;
}

/** Đọc toàn bộ giá trị "tạm" (ym => value) đã thiết lập theo $metric ('output'|'export'), ưu tiên hơn dữ liệu tính từ DB. */
function rp_dd_get_month_overrides($metric = 'output')
{
    rp_dd_ensure_tables();
    $m = escape_string((string) $metric);
    $rows = db_fetch_array("SELECT ym, value FROM daily_dashboard_month_overrides WHERE metric = '$m'") ?: [];
    $out = [];
    foreach ($rows as $r) $out[(string) $r['ym']] = (float) $r['value'];
    return $out;
}

/** Lưu/xoá giá trị tạm cho từng tháng theo $metric. $items = [{ym:'2026-07', value:'' | số}]; value rỗng -> xoá override (quay lại tính từ DB). */
function rp_dd_save_month_overrides(array $items, $metric = 'output')
{
    rp_dd_ensure_tables();
    $m = escape_string((string) $metric);
    foreach ($items as $it) {
        $ym = trim((string) ($it['ym'] ?? ''));
        if (!preg_match('/^\d{4}-\d{2}$/', $ym)) continue;
        $raw = $it['value'] ?? '';
        $ymSafe = escape_string($ym);
        if ($raw === '' || $raw === null) {
            db_query("DELETE FROM daily_dashboard_month_overrides WHERE ym = '$ymSafe' AND metric = '$m'");
            continue;
        }
        if (!is_numeric($raw)) continue;   // không phải số: giữ nguyên, đừng ghi thành 0
        $v = escape_string((string) (float) $raw);
        $exists = db_num_rows("SELECT 1 FROM daily_dashboard_month_overrides WHERE ym = '$ymSafe' AND metric = '$m'") > 0;
        if ($exists) db_update('daily_dashboard_month_overrides', ['value' => $v], "ym = '$ymSafe' AND metric = '$m'");
        else db_insert('daily_dashboard_month_overrides', ['ym' => $ym, 'metric' => $metric, 'value' => $v]);
    }
    return true;
}

/** Từng tháng cho màn "Nhập số tạm theo tháng", mới trước: ['output' | 'export' | 'export_qty' => [['ym', 'tam' số đặt tay hoặc null, 'may' số máy cộng được], …]].
 *  Tháng đang chạy phải lấy số máy, chỉ có trong danh sách khi máy tính đã lỡ đặt tay cho nó (để còn bỏ đi được). */
function rp_dd_month_values()
{
    $out = [];
    foreach ([
        'output'     => [8, 'py_calc_output_qty'],
        'export'     => [6, 'rp_dd_exports_real_value_for_month'],
        'export_qty' => [6, 'rp_dd_exports_qty_real_value_for_month'],
    ] as $metric => [$n, $may]) {
        $tam = rp_dd_get_month_overrides($metric);
        for ($i = 0; $i <= $n; $i++) {
            $ts = mktime(0, 0, 0, (int) date('n') - $i, 1, (int) date('Y'));
            $ym = date('Y-m', $ts);
            if ($i === 0 && !isset($tam[$ym])) continue;
            $out[$metric][] = ['ym' => $ym, 'tam' => $tam[$ym] ?? null, 'may' => (float) $may((int) date('Y', $ts), (int) date('n', $ts))];
        }
    }
    return $out;
}

/** Sản lượng của 1 tháng: ưu tiên giá trị tạm đã thiết lập, không có thì tính từ py_calc_output_qty(). */
function rp_dd_output_value_for_month($year, $month, $overrides = null)
{
    $ym = sprintf('%04d-%02d', (int) $year, (int) $month);
    if ($overrides === null) $overrides = rp_dd_get_month_overrides('output');
    if (array_key_exists($ym, $overrides)) return (float) $overrides[$ym];
    return py_calc_output_qty((int) $year, (int) $month);
}

/** 6 tháng gần nhất (không tính tháng hiện tại) + giá trị sản lượng tháng hiện tại. */
function rp_dd_output_series()
{
    $y = (int) date('Y');
    $m = (int) date('n');
    $overrides = rp_dd_get_month_overrides();
    $months = [];
    // 8 tháng trước + tháng hiện tại (2026-07-15: mở rộng từ 6 lên 8 tháng trước theo yêu cầu).
    for ($i = 8; $i >= 1; $i--) {
        $ts = mktime(0, 0, 0, $m - $i, 1, $y);
        $yy = (int) date('Y', $ts);
        $mm = (int) date('n', $ts);
        $months[] = [
            'ym'         => sprintf('%04d-%02d', $yy, $mm),
            'label'      => strtoupper(rp_dd_month_short($mm)),
            // Tháng thuộc năm khác năm hiện tại -> hiện thêm số năm viết gọn (2 số) cạnh tên tháng,
            // vd DEC25/NOV25 — rỗng nếu cùng năm hiện tại (đa số trường hợp).
            'year_short' => $yy !== $y ? substr((string) $yy, -2) : '',
            'value'      => rp_dd_output_value_for_month($yy, $mm, $overrides),
        ];
    }
    $currentYm = sprintf('%04d-%02d', $y, $m);
    return [
        'months'     => $months,
        'current'    => rp_dd_output_value_for_month($y, $m, $overrides),
        'current_ym' => $currentYm,
    ];
}

/** Tổng "công" tháng hiện tại: nhân viên (job_title='Nhân viên') thuộc chi nhánh cấu hình payroll,
 *  mark='x' tính 1 công, mark='half' tính 0.5 công. */
/** Tổng công đã chấm TÍNH ĐẾN HÔM NAY (month-to-date, khớp "Sản lượng tháng" cũng tính đến hiện tại
 *  — xem rp_dd_output_series()) của các nhân viên (role "Nhân viên"). 2026-07-17: SỬA LẠI hoàn toàn —
 *  bản cũ COUNT(mark='x') từ payroll_timesheet_entries luôn ra 0 vì bảng này CHỈ lưu NGOẠI LỆ
 *  (off/half), ngày công bình thường KHÔNG có dòng nào (views timesheet tự hiển thị "x" mặc định
 *  khi không có dòng, không phải đọc từ DB) — nay mirror đúng logic py_calc_attendance() (nguồn đã
 *  đúng, payroll module dùng) nhưng CẮT còn đến hôm nay thay vì cả tháng (py_calc_attendance() vốn
 *  tính cho quyết toán cuối tháng nên lấy trọn 31 ngày, không phù hợp cho work-in-progress). */
function rp_dd_total_cong($year, $month)
{
    if (!function_exists('py_employees_for_branch') || !function_exists('py_normalize_job_title')
        || !function_exists('py_month_days') || !function_exists('py_timesheet_marks')
        || !function_exists('py_calc_effective_mark')) return 0.0;
    $y = (int) $year;
    $m = (int) $month;
    $employees = py_employees_for_branch();
    $ids = [];
    foreach ($employees as $e) {
        if (py_normalize_job_title($e['job_title'] ?? '') === 'nhan_vien') $ids[] = (int) $e['id'];
    }
    if (!$ids) return 0.0;

    $days = array_filter(py_month_days($y, $m), function ($d) { return $d['is_past'] || $d['is_today']; });
    $marksMap = py_timesheet_marks($ids, $y, $m);

    $total = 0.0;
    foreach ($ids as $eid) {
        $empMarks = $marksMap[$eid] ?? [];
        foreach ($days as $day) {
            $stored = $empMarks[$day['date']]['mark'] ?? null;
            $mark = py_calc_effective_mark($day['is_sunday'], $stored);
            if ($mark === 'x') $total += 1;
            elseif ($mark === 'half') $total += 0.5;
        }
    }
    return $total;
}

/**
 * Tổng công của CỬA SỔ $days ngày gần nhất (tính cả hôm nay).
 *
 * Bản theo tháng ở trên chỉ chạy được cho 1 (năm, tháng) vì py_month_days/py_timesheet_marks
 * đều nhận (y, m). Cửa sổ 30/60/90 ngày VẮT QUA nhiều tháng, nên phải đi từng tháng mà cửa sổ
 * chạm tới rồi chỉ cộng những ngày NẰM TRONG cửa sổ — cộng trọn tháng là đội công lên rất nhiều.
 *
 * Giữ nguyên quy ước của bản theo tháng: chỉ tính nhân viên (job_title 'nhan_vien'), chỉ ngày đã
 * qua hoặc hôm nay, 'x' = 1 công, 'half' = 0.5 công.
 */
function rp_dd_total_cong_last_days($days)
{
    if (!function_exists('py_employees_for_branch') || !function_exists('py_normalize_job_title')
        || !function_exists('py_month_days') || !function_exists('py_timesheet_marks')
        || !function_exists('py_calc_effective_mark')) return 0.0;

    $n = (int) $days;
    if ($n <= 0) return 0.0;

    $employees = py_employees_for_branch();
    $ids = [];
    foreach ($employees as $e) {
        if (py_normalize_job_title($e['job_title'] ?? '') === 'nhan_vien') $ids[] = (int) $e['id'];
    }
    if (!$ids) return 0.0;

    // Cửa sổ [from, today] — cùng quy ước "N ngày gần nhất" của rp_dd_output_qty_last_days.
    $today = date('Y-m-d');
    $from  = date('Y-m-d', strtotime('-' . ($n - 1) . ' day'));

    // Các (năm, tháng) mà cửa sổ chạm tới.
    $months = [];
    $cur = strtotime(date('Y-m-01', strtotime($from)));
    $end = strtotime(date('Y-m-01', strtotime($today)));
    while ($cur <= $end) {
        $months[] = [(int) date('Y', $cur), (int) date('n', $cur)];
        $cur = strtotime('+1 month', $cur);
    }

    $total = 0.0;
    foreach ($months as [$y, $m]) {
        $mdays = array_filter(py_month_days($y, $m), function ($d) use ($from, $today) {
            if (!($d['is_past'] || $d['is_today'])) return false;
            return $d['date'] >= $from && $d['date'] <= $today;   // 'Y-m-d' so chuỗi được
        });
        if (!$mdays) continue;
        $marksMap = py_timesheet_marks($ids, $y, $m);
        foreach ($ids as $eid) {
            $empMarks = $marksMap[$eid] ?? [];
            foreach ($mdays as $day) {
                $stored = $empMarks[$day['date']]['mark'] ?? null;
                $mark = py_calc_effective_mark($day['is_sunday'], $stored);
                if ($mark === 'x') $total += 1;
                elseif ($mark === 'half') $total += 0.5;
            }
        }
    }
    return $total;
}

/**
 * Hiệu quả theo KỲ CHỌN ở modal (user chốt 5/8/2026: bổ sung Tháng này / 30 / 60 / 90 ngày cho
 * giống ô "Điều tiết" bên cạnh). Dùng CHUNG danh mục kỳ với điều tiết để 2 ô không lệch nhãn.
 *
 * Trả cùng shape với rp_dd_efficiency() + 'period' và 'period_note' để view/JS hiện chú thích kỳ.
 */
/** Kỳ Hiệu quả đang chọn (lưu app_settings) — giống Điều tiết: chọn ở modal là ÁP CHO CẢ TRANG. */
function rp_dd_get_efficiency_period()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'daily_dashboard.efficiency_period' LIMIT 1");
    return rp_dd_regulation_period($row ? (string) $row['setting_value'] : 'month');
}

function rp_dd_save_efficiency_period($period)
{
    rp_dd_ensure_tables();
    $v = escape_string(rp_dd_regulation_period($period));
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.efficiency_period'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $v], "setting_key = 'daily_dashboard.efficiency_period'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.efficiency_period', 'setting_value' => $v]);
    return true;
}

/**
 * $period = null -> lấy kỳ ĐÃ LƯU (dùng khi dựng trang / ảnh chụp báo cáo).
 * Truyền kỳ cụ thể -> tính theo kỳ đó (modal đang xem thử).
 */
function rp_dd_efficiency_period($period = null)
{
    $p       = $period === null ? rp_dd_get_efficiency_period() : rp_dd_regulation_period($period);
    $periods = rp_dd_regulation_periods();

    if ($p === 'month') {
        $y = (int) date('Y');
        $m = (int) date('n');
        $output     = rp_dd_output_value_for_month($y, $m);
        $total_cong = rp_dd_total_cong($y, $m);
    } else {
        $days       = (int) $p;
        $output     = rp_dd_output_qty_last_days($days);
        $total_cong = rp_dd_total_cong_last_days($days);
    }

    $avg   = $total_cong > 0 ? round($output / $total_cong) : 0.0;
    $max   = rp_dd_get_max_output_setting();
    $value = $max > 0 ? round($avg / $max * 10, 1) : 0.0;

    return [
        'avg_per_cong' => $avg,
        'total_cong'   => $total_cong,
        'max_setting'  => $max,
        'value'        => $value,
        'output'       => $output,
        'period'       => $p,
        'period_note'  => $periods[$p]['note'] ?? '',
    ];
}

/** Hiệu quả = round(round(sản_lượng_tháng/tổng_công) / ngưỡng_cài_đặt * 10, 2). */
function rp_dd_efficiency($current_output)
{
    $y = (int) date('Y');
    $m = (int) date('n');
    $total_cong = rp_dd_total_cong($y, $m);
    $avg = $total_cong > 0 ? round($current_output / $total_cong) : 0.0;
    $max = rp_dd_get_max_output_setting();
    $value = $max > 0 ? round($avg / $max * 10, 1) : 0.0;
    return ['avg_per_cong' => $avg, 'total_cong' => $total_cong, 'max_setting' => $max, 'value' => $value];
}

/** Các kỳ tính chỉ số a của "Điều tiết" (option ở modal): tháng hiện tại (mặc định, giữ nguyên hành vi cũ)
 *  hoặc cửa sổ 30/60/90 ngày gần nhất. key => [nhãn nút, ghi chú kỳ]. */
function rp_dd_regulation_periods()
{
    return [
        'month' => ['label' => 'Tháng này', 'note' => 'tháng này (đến hôm nay)'],
        '30'    => ['label' => '30 ngày',   'note' => '30 ngày gần nhất'],
        '60'    => ['label' => '60 ngày',   'note' => '60 ngày gần nhất'],
        '90'    => ['label' => '90 ngày',   'note' => '90 ngày gần nhất'],
    ];
}

/** Chuẩn hoá tham số kỳ nhận từ AJAX; giá trị lạ -> 'month'. */
function rp_dd_regulation_period($period)
{
    $p = trim((string) $period);
    return array_key_exists($p, rp_dd_regulation_periods()) ? $p : 'month';
}

/** Kỳ đang chọn (lưu ở app_settings) — chọn ở modal là ÁP DỤNG LUÔN cho thẻ "Điều tiết" ngoài
 *  trang và cho ảnh báo cáo, giữ nguyên sau khi tải lại. Cùng kiểu cài đặt chung của dashboard
 *  (max_output_per_worker, logo_caption, fund_opening_balance...). */
function rp_dd_get_regulation_period()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'daily_dashboard.regulation_period' LIMIT 1");
    return rp_dd_regulation_period($row ? (string) $row['setting_value'] : 'month');
}

function rp_dd_save_regulation_period($period)
{
    rp_dd_ensure_tables();
    $v = escape_string(rp_dd_regulation_period($period));
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.regulation_period'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $v], "setting_key = 'daily_dashboard.regulation_period'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.regulation_period', 'setting_value' => $v]);
    return true;
}

/** Sản lượng sản xuất trong N ngày gần nhất — mirror nguồn của py_calc_output_qty() (sản xuất thành phẩm
 *  + hàng bán trả lại "Thay bao bì") nhưng cắt theo cửa sổ ngày thay vì theo tháng. Cửa sổ nằm vắt qua
 *  nhiều tháng nên KHÔNG áp "giá trị tạm" theo tháng (daily_dashboard_month_overrides). */
function rp_dd_output_qty_last_days($days)
{
    $d = max(1, (int) $days);
    // Loại hàng mẫu y như nhánh tháng (py_calc_output_qty) — nếu không, kỳ tháng và kỳ 30/60/90
    // ngày sẽ tính theo 2 luật khác nhau, chỉ số điều tiết so kiểu gì cũng lệch.
    $noSample = function_exists('py_exclude_sample_sql') ? py_exclude_sample_sql('p') : '';
    $pr = db_fetch_row(
        "SELECT COALESCE(SUM(t.quantity), 0) AS q FROM finished_product_production_data t
         LEFT JOIN products p ON p.id = t.product_id
         WHERE t.created_at >= DATE_SUB(CURDATE(), INTERVAL $d DAY) $noSample"
    );
    $sr = db_fetch_row(
        "SELECT COALESCE(SUM(t.quantity), 0) AS q FROM sales_returns t
         LEFT JOIN products p ON p.id = t.product_id
         WHERE t.handling_method = 'Thay bao bì' AND t.created_at >= DATE_SUB(CURDATE(), INTERVAL $d DAY) $noSample"
    );
    return (float) ($pr['q'] ?? 0) + (float) ($sr['q'] ?? 0);
}

/** Số lượng xuất kho trong N ngày gần nhất (cùng nguồn với nhánh tháng của rp_dd_regulation()). */
function rp_dd_export_qty_last_days($days)
{
    $d   = max(1, (int) $days);
    $row = db_fetch_row(
        "SELECT COALESCE(SUM(quantity), 0) AS q FROM sales_warehouse_export_invoices
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL $d DAY)"
    );
    return $row ? (float) $row['q'] : 0.0;
}

/**
 * Điều tiết cung/cầu:
 *  a = round(sản_xuất / xuất_kho * 10, 1) — cùng kỳ $period ('month' = tháng hiện tại đến hôm nay,
 *      hoặc '30'/'60'/'90' = cửa sổ N ngày gần nhất, chọn ở modal "Chỉ số điều tiết").
 *      $period = null -> lấy kỳ đang lưu trong app_settings (mặc định cho cả trang).
 *  b = (số SP chủ lực ĐỦ hàng: tồn từ mức tối thiểu trở lên) / (tổng số SP chủ lực đã cấu hình) — tồn hiện tại, không theo kỳ.
 *      Chủ chốt 30/12/2026; trước đó đếm món THIẾU nên đủ hàng hết vẫn báo "Cung yếu".
 *  cung yếu: a<9 || b<0.5 | vượt cầu: a>9 && b>0.5 | còn lại: ổn định.
 */
function rp_dd_regulation($period = null)
{
    $period  = $period === null ? rp_dd_get_regulation_period() : rp_dd_regulation_period($period);
    $periods = rp_dd_regulation_periods();

    if ($period === 'month') {
        $y = (int) date('Y');
        $m = (int) date('n');
        $output    = rp_dd_output_value_for_month($y, $m);
        $exportRow = db_fetch_row(
            "SELECT COALESCE(SUM(quantity), 0) AS q FROM sales_warehouse_export_invoices
             WHERE YEAR(created_at) = $y AND MONTH(created_at) = $m"
        );
        $exportQty = $exportRow ? (float) $exportRow['q'] : 0.0;
    } else {
        $days      = (int) $period;
        $output    = rp_dd_output_qty_last_days($days);
        $exportQty = rp_dd_export_qty_last_days($days);
    }
    $a = $exportQty > 0 ? round($output / $exportQty * 10, 1) : 0.0;

    $keyProducts = rp_dd_key_products();
    $total = count($keyProducts);
    $enough = 0;
    foreach ($keyProducts as $kp) if (!$kp['is_below']) $enough++;
    $b = $total > 0 ? $enough / $total : 0.0;

    // 21/12/2026 (user chốt): Cung yếu = a<9 HOẶC b<0.5 (chỉ cần 1 trong 2); trước đây là a<9 VÀ b>0.5.
    if ($a < 9 || $b < 0.5)      $state = 'cung_yeu';
    elseif ($a > 9 && $b > 0.5)  $state = 'vuot_cau';
    else                         $state = 'on_dinh';

    $labels = ['cung_yeu' => 'Cung yếu', 'vuot_cau' => 'Vượt cầu', 'on_dinh' => 'Ổn định'];
    return [
        'state' => $state, 'label' => $labels[$state], 'a' => $a, 'b' => $b,
        // Số thô để hiển thị giải thích công thức ở modal (click .dd2-regulation-value) — không đổi ý nghĩa 'a'/'b' đã có.
        'output' => $output, 'export_qty' => $exportQty, 'key_total' => $total, 'key_enough' => $enough,
        'period' => $period, 'period_note' => $periods[$period]['note'],
    ];
}

/** Gộp toàn bộ khối "Sản lượng" cho controller/view. */
function rp_dd_output_block()
{
    $series = rp_dd_output_series();
    $overridesMap = rp_dd_get_month_overrides();

    // Danh sách tháng cho modal "Thiết lập giá trị tạm": 6 tháng cột biểu đồ + tháng hiện tại.
    $overrideMonths = $series['months'];
    $overrideMonths[] = ['ym' => $series['current_ym'], 'label' => strtoupper(rp_dd_month_short((int) date('n'))), 'value' => $series['current']];
    foreach ($overrideMonths as &$om) {
        $om['has_override']   = array_key_exists($om['ym'], $overridesMap);
        $om['override_value'] = $om['has_override'] ? $overridesMap[$om['ym']] : null;
    }
    unset($om);

    return [
        'months'          => $series['months'],
        'current'         => $series['current'],
        'current_label'   => strtolower(rp_dd_month_short((int) date('n'))) . ', ' . date('Y'),
        // Dùng bản CÓ KỲ (kỳ đã lưu) — user chốt 5/8/2026: đổi kỳ ở modal phải áp luôn ra thẻ
        // ngoài trang và vào ảnh chụp báo cáo, giống hệt "Điều tiết".
        // rp_dd_efficiency() cũ giữ nguyên cho chỗ khác còn gọi, KHÔNG xoá.
        'efficiency'      => rp_dd_efficiency_period(null),
        'regulation'      => rp_dd_regulation(),
        'key_products'    => rp_dd_key_products(),
        'override_months' => $overrideMonths,
    ];
}

/* ============================================================
 *  2) NHẬP KHO (theo NCC, tháng hiện tại)
 * ============================================================ */

function rp_dd_imports_month_summary($supplier_id = null)
{
    $sid = (int) $supplier_id;
    $from = date('Y-m-01');
    $to   = date('Y-m-t');
    $cond = rp_dd_range_cond('created_at', $from, $to);
    $extra = $sid > 0 ? " AND supplier_id = $sid" : '';
    $r = db_fetch_row(
        "SELECT COUNT(*) AS cnt, COALESCE(SUM(inventory_value), 0) AS value, COALESCE(SUM(purchase_cost), 0) AS cost
         FROM stock_import_invoices WHERE $cond$extra"
    );
    return [
        'count'           => $r ? (int) $r['cnt'] : 0,
        'inventory_value' => $r ? (float) $r['value'] : 0.0,
        'purchase_cost'   => $r ? (float) $r['cost'] : 0.0,
        'month_label'     => strtolower(rp_dd_month_short((int) date('n'))) . ', ' . date('Y'),
    ];
}

/** Mặt hàng của từng hóa đơn nhập kho: [mã hóa đơn => [dòng…]]. CPMH một dòng = VAT + chi phí khác.
 *  Đọc theo stock_imports.import_invoice_id nên hai hóa đơn cùng NCC cùng ngày không lẫn hàng của nhau, và có cả thành phẩm mua về.
 *  Đã đối chiếu 29/12/2026: 102/102 hóa đơn có dòng hàng đều cộng đúng bằng inventory_value. (Trước đây khớp theo NCC + ngày ở
 *  raw_material_purchase_data: bảng đó gộp cả ngày và không có thành phẩm.) */
function rp_dd_import_items_map(array $invoice_ids)
{
    $ids = array_filter(array_map('intval', $invoice_ids));
    if (!$ids) return [];
    $rows = db_fetch_array(
        "SELECT s.import_invoice_id, s.quantity, s.unit_price,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name, NULLIF(mi.common_material_name, ''), mi.material_name) AS name,
                COALESCE(p.unit, mi.unit) AS unit,
                (SELECT COALESCE(SUM(c.price), 0) FROM stock_import_purchase_costs c WHERE c.stock_import_id = s.id) AS cpmh
         FROM stock_imports s
         LEFT JOIN products p ON p.id = s.product_id
         LEFT JOIN material_information mi ON mi.id = s.material_id
         WHERE s.import_invoice_id IN (" . implode(',', $ids) . ")
         ORDER BY s.id ASC"
    ) ?: [];
    $map = [];
    foreach ($rows as $r) {
        $map[(int) $r['import_invoice_id']][] = [
            'name'  => (string) ($r['name'] ?? ''),
            'unit'  => (string) ($r['unit'] ?? ''),
            'qty'   => (float) $r['quantity'],
            'price' => (float) $r['unit_price'],
            'cpmh'  => (float) $r['cpmh'],
            'value' => round((float) $r['quantity'] * (float) $r['unit_price'], 2) + (float) $r['cpmh'],
        ];
    }
    return $map;
}

function rp_dd_imports_recent($page = 1, $per_page = 3, $supplier_id = null)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;
    $sid = (int) $supplier_id;
    $from = date('Y-m-01');
    $to   = date('Y-m-t');
    $cond = rp_dd_range_cond('i.created_at', $from, $to);
    $extra = $sid > 0 ? " AND i.supplier_id = $sid" : '';
    $rows = db_fetch_array(
        "SELECT i.id, i.supplier_id, i.inventory_value, i.purchase_cost, i.created_at,
                COALESCE(NULLIF(s.short_name, ''), s.supplier_name) AS supplier_label
         FROM stock_import_invoices i
         LEFT JOIN suppliers s ON s.id = i.supplier_id
         WHERE $cond$extra
         ORDER BY i.created_at DESC
         LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT id FROM stock_import_invoices i WHERE $cond$extra");
    $items = rp_dd_import_items_map(array_column($rows, 'id'));
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id'              => (int) $r['id'],
            'supplier_id'     => (int) $r['supplier_id'],
            'supplier_label'  => (string) ($r['supplier_label'] ?: ('#' . $r['supplier_id'])),
            'inventory_value' => (float) $r['inventory_value'],
            'purchase_cost'   => (float) $r['purchase_cost'],
            'date_label'      => rp_dd_short_date($r['created_at']),
            'date_iso'        => date('Y-m-d', strtotime($r['created_at'])),
            'items'           => $items[(int) $r['id']] ?? [],
        ];
    }
    return ['rows' => $out, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page))];
}

/** Danh sách ĐẦY ĐỦ (mọi thời gian, không chỉ tháng hiện tại) cho modal sidebar "Nhập kho" — mirror rp_dd_imports_recent() bỏ điều kiện tháng.
 *  $keyword: lọc theo tên nhà cung cấp; $in_items = true thì tìm cả tên hàng trong hóa đơn (bản điện thoại). $from, $to: lọc ngày, trống = không lọc.
 *  Trả kèm 'totals' = SUM GTNK/CPMH + số nhà cung cấp của TOÀN BỘ kết quả lọc (không chỉ trang hiện tại). */
function rp_dd_imports_all($page = 1, $per_page = 10, $supplier_id = null, $keyword = '', $from = '', $to = '', $in_items = false)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;
    $sid = (int) $supplier_id;
    $conds = [];
    if ($sid > 0) $conds[] = "i.supplier_id = $sid";
    if (trim((string) $keyword) !== '') {
        $byName = rp_dd_like_cond(['s.short_name, s.supplier_name'], $keyword);
        $conds[] = !$in_items ? $byName : "($byName OR EXISTS (
            SELECT 1 FROM stock_imports si
            LEFT JOIN products p ON p.id = si.product_id
            LEFT JOIN material_information mi ON mi.id = si.material_id
            WHERE si.import_invoice_id = i.id AND " . rp_dd_like_cond(['p.product_name, p.common_product_name', 'mi.material_name, mi.common_material_name'], $keyword) . "))";
    }
    foreach (['>=' => rp_dd_valid_date_iso($from), '<=' => rp_dd_valid_date_iso($to)] as $op => $iso) if ($iso !== '') $conds[] = "DATE(i.created_at) $op '$iso'";
    $extra = $conds ? ('WHERE ' . implode(' AND ', $conds)) : '';
    $rows = db_fetch_array(
        "SELECT i.id, i.supplier_id, i.inventory_value, i.purchase_cost, i.created_at,
                COALESCE(NULLIF(s.short_name, ''), s.supplier_name) AS supplier_label
         FROM stock_import_invoices i
         LEFT JOIN suppliers s ON s.id = i.supplier_id
         $extra
         ORDER BY i.created_at DESC, i.id DESC
         LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT i.id FROM stock_import_invoices i LEFT JOIN suppliers s ON s.id = i.supplier_id $extra");
    $totalsRow = db_fetch_row(
        "SELECT COALESCE(SUM(i.inventory_value), 0) AS gtnk, COALESCE(SUM(i.purchase_cost), 0) AS cpmh, COUNT(DISTINCT i.supplier_id) AS ncc
         FROM stock_import_invoices i LEFT JOIN suppliers s ON s.id = i.supplier_id $extra"
    );
    $items = rp_dd_import_items_map(array_column($rows, 'id'));
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id'              => (int) $r['id'],
            'supplier_id'     => (int) $r['supplier_id'],
            'supplier_label'  => (string) ($r['supplier_label'] ?: ('#' . $r['supplier_id'])),
            'inventory_value' => (float) $r['inventory_value'],
            'purchase_cost'   => (float) $r['purchase_cost'],
            'date_label'      => rp_dd_short_date($r['created_at']),
            'date_iso'        => date('Y-m-d', strtotime($r['created_at'])),
            'items'           => $items[(int) $r['id']] ?? [],
        ];
    }
    return [
        'rows' => $out, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page)),
        'totals' => [
            'inventory_value' => $totalsRow ? (float) $totalsRow['gtnk'] : 0.0, 'purchase_cost' => $totalsRow ? (float) $totalsRow['cpmh'] : 0.0,
            'suppliers' => $totalsRow ? (int) $totalsRow['ncc'] : 0,
        ],
    ];
}

/** Nhập kho gộp theo NCC, xếp theo $field: 'count' số hóa đơn, 'cost' CPMH, 'value' giá trị. $from, $to đều null: tháng này; '' ở đầu nào thì không chặn đầu đó. */
function rp_dd_imports_group_by_supplier($field, $from = null, $to = null)
{
    $orderBy = ['cost' => 'cost', 'value' => 'value'][$field] ?? 'cnt';
    if ($from === null && $to === null) [$from, $to] = [date('Y-m-01'), date('Y-m-t')];
    $cond = rp_dd_range_cond('i.created_at', rp_dd_valid_date_iso($from) ?: '1000-01-01', rp_dd_valid_date_iso($to) ?: '9999-12-31');
    $rows = db_fetch_array(
        "SELECT i.supplier_id, COALESCE(NULLIF(s.short_name, ''), s.supplier_name) AS supplier_label,
                COUNT(*) AS cnt, COALESCE(SUM(i.inventory_value), 0) AS value, COALESCE(SUM(i.purchase_cost), 0) AS cost
         FROM stock_import_invoices i
         LEFT JOIN suppliers s ON s.id = i.supplier_id
         WHERE $cond
         GROUP BY i.supplier_id, supplier_label
         ORDER BY $orderBy DESC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'supplier_id'    => (int) $r['supplier_id'],
            'supplier_label' => (string) ($r['supplier_label'] ?: ('#' . $r['supplier_id'])),
            'count'          => (int) $r['cnt'],
            'value'          => (float) $r['value'],
            'cost'           => (float) $r['cost'],
        ];
    }
    return $out;
}

/* ============================================================
 *  3) XUẤT KHO (theo KH, tháng hiện tại + 7 tháng trước)
 * ============================================================ */

/** sales_warehouse_export_invoices.goods_value đổi về ĐỒNG.
 *  Trước bản sửa 29/12/2026, màn Xuất kho bán hàng đọc "5.510.000 đ" thành 5.51 nên phiếu cũ lưu theo TRIỆU và luôn
 *  dưới 1.000; sau bản sửa lưu đúng số đồng. Admin và Đơn hàng khách dùng cùng quy tắc này trong câu SQL. */
function rp_dd_goods_value_vnd($value)
{
    $v = (float) $value;
    return $v < 1000 ? $v * 1000000 : $v;
}

function rp_dd_exports_month_total($customer_id = null)
{
    $cid = (int) $customer_id;
    $from = date('Y-m-01');
    $to   = date('Y-m-t');
    $cond = rp_dd_range_cond('created_at', $from, $to);
    $extra = $cid > 0 ? " AND customer_id = $cid" : '';
    $r = db_fetch_row("SELECT COUNT(*) AS cnt, COALESCE(SUM(quantity), 0) AS qty
                        FROM sales_warehouse_export_invoices WHERE $cond$extra");
    return [
        'count'       => $r ? (int) $r['cnt'] : 0,
        'value'       => rp_dd_exports_real_value_for_month((int) date('Y'), (int) date('n'), $customer_id),
        'quantity'    => $r ? (float) $r['qty'] : 0.0,
        'month_label' => strtolower(rp_dd_month_short((int) date('n'))) . ', ' . date('Y'),
    ];
}

/**
 * Giá trị xuất kho THỰC TÍNH (không qua override) của 1 tháng bất kỳ =
 * TỔNG GIÁ TRỊ CỦA TỪNG PHIẾU trong tháng, dùng đúng hàm rp_dd_export_invoice_value() mà modal
 * "Xuất kho" đang hiển thị — nên số tổng luôn khớp với danh sách phiếu bên dưới nó.
 *
 * 2026-09-12 — SỬA NGUỒN: trước đây cộng thẳng SUM(amount) của `sales_inventory_issue_data`.
 * Bảng đó giữ 1 dòng / (hàng hóa, khách, NGÀY) nên khi 1 phiếu có NHIỀU DÒNG CÙNG SẢN PHẨM
 * (đơn nhà máy cho phép nhập trùng) thì dòng sau ghi đè dòng trước -> tổng bị thiếu. Số thật:
 * phiếu PLHCM 12/9/2026 là 158.397.000 đ (27 dòng stock_exports) nhưng bảng tổng chỉ còn 23 dòng
 * = 126.267.000 đ, đúng bằng con số dashboard hiển thị sai. Xem thêm im_sii_write_item() đã được
 * vá để không mất dòng về sau; hàm này sửa cho cả dữ liệu CŨ đã lỡ ghi thiếu.
 *
 * Vẫn giữ 3 lớp ưu tiên cũ (stock_exports theo phiếu -> bảng tổng theo ngày -> goods_value) nên
 * dữ liệu cũ chưa có stock_exports không bị về 0.
 */
function rp_dd_exports_real_value_for_month($year, $month, $customer_id = null)
{
    $cid = (int) $customer_id;
    $from = sprintf('%04d-%02d-01', (int) $year, (int) $month);
    $to   = date('Y-m-t', strtotime($from));
    $cond = rp_dd_range_cond('created_at', $from, $to);
    $extra = $cid > 0 ? " AND customer_id = $cid" : '';

    $rows = db_fetch_array(
        "SELECT id, customer_id, created_at, goods_value
         FROM sales_warehouse_export_invoices
         WHERE $cond$extra"
    ) ?: [];
    if (!$rows) return 0.0;

    $batchMap  = rp_dd_export_batch_value_map($rows);
    $dayMap    = rp_dd_export_invoice_value_map($rows);
    $dayCounts = rp_dd_export_day_invoice_counts($rows);

    $sum = 0.0;
    foreach ($rows as $r) {
        $sum += rp_dd_export_invoice_value($r, $batchMap, $dayMap, $dayCounts);
    }
    return (float) $sum;
}

/** Giá trị xuất kho của 1 tháng: ưu tiên giá trị tạm đã thiết lập (metric='export'), không có thì tính thực.
 *  Giá trị tạm là số của CẢ XƯỞNG: đang lọc theo khách thì bỏ qua, nếu không tháng nào của khách cũng hiện số cả xưởng. */
function rp_dd_export_value_for_month($year, $month, $overrides = null, $customer_id = null)
{
    $ym = sprintf('%04d-%02d', (int) $year, (int) $month);
    if ($overrides === null) $overrides = rp_dd_get_month_overrides('export');
    if (!(int) $customer_id && array_key_exists($ym, $overrides)) return (float) $overrides[$ym];
    return rp_dd_exports_real_value_for_month((int) $year, (int) $month, $customer_id);
}

/** 6 tháng gần nhất (không tính tháng hiện tại) + giá trị xuất kho tháng hiện tại — mirror rp_dd_output_series(). */
function rp_dd_exports_series_7m($customer_id = null)
{
    $y = (int) date('Y');
    $m = (int) date('n');
    $overrides = rp_dd_get_month_overrides('export');
    $months = [];
    for ($i = 6; $i >= 1; $i--) {
        $ts = mktime(0, 0, 0, $m - $i, 1, $y);
        $yy = (int) date('Y', $ts);
        $mm = (int) date('n', $ts);
        $months[] = [
            'ym'    => sprintf('%04d-%02d', $yy, $mm),
            'label' => strtoupper(rp_dd_month_short($mm)),
            'value' => rp_dd_export_value_for_month($yy, $mm, $overrides, $customer_id),
        ];
    }
    $currentYm = sprintf('%04d-%02d', $y, $m);
    return [
        'months'     => $months,
        'current'    => rp_dd_export_value_for_month($y, $m, $overrides, $customer_id),
        'current_ym' => $currentYm,
    ];
}

/** Số lượng (SL) xuất kho THỰC TÍNH của 1 tháng — nguồn sales_warehouse_export_invoices.quantity
 *  (khác value: value quy ra tiền qua sales_inventory_issue_data, quantity thì đọc thẳng SL). */
function rp_dd_exports_qty_real_value_for_month($year, $month, $customer_id = null)
{
    $cid = (int) $customer_id;
    $from = sprintf('%04d-%02d-01', (int) $year, (int) $month);
    $to   = date('Y-m-t', strtotime($from));
    $cond = rp_dd_range_cond('created_at', $from, $to);
    $extra = $cid > 0 ? " AND customer_id = $cid" : '';
    $r = db_fetch_row("SELECT COALESCE(SUM(quantity), 0) AS qty FROM sales_warehouse_export_invoices WHERE $cond$extra");
    return $r ? (float) $r['qty'] : 0.0;
}

/** SL xuất kho của 1 tháng: ưu tiên giá trị tạm đã thiết lập (metric='export_qty'), không có hoặc đang lọc theo khách thì tính thực. */
function rp_dd_export_qty_value_for_month($year, $month, $overrides = null, $customer_id = null)
{
    $ym = sprintf('%04d-%02d', (int) $year, (int) $month);
    if ($overrides === null) $overrides = rp_dd_get_month_overrides('export_qty');
    if (!(int) $customer_id && array_key_exists($ym, $overrides)) return (float) $overrides[$ym];
    return rp_dd_exports_qty_real_value_for_month((int) $year, (int) $month, $customer_id);
}

/** 6 tháng gần nhất + SL xuất kho tháng hiện tại — mirror rp_dd_exports_series_7m() nhưng theo SL thay vì Doanh thu. */
function rp_dd_exports_qty_series_7m($customer_id = null)
{
    $y = (int) date('Y');
    $m = (int) date('n');
    $overrides = rp_dd_get_month_overrides('export_qty');
    $months = [];
    for ($i = 6; $i >= 1; $i--) {
        $ts = mktime(0, 0, 0, $m - $i, 1, $y);
        $yy = (int) date('Y', $ts);
        $mm = (int) date('n', $ts);
        $months[] = [
            'ym'    => sprintf('%04d-%02d', $yy, $mm),
            'label' => strtoupper(rp_dd_month_short($mm)),
            'value' => rp_dd_export_qty_value_for_month($yy, $mm, $overrides, $customer_id),
        ];
    }
    $currentYm = sprintf('%04d-%02d', $y, $m);
    return [
        'months'     => $months,
        'current'    => rp_dd_export_qty_value_for_month($y, $m, $overrides, $customer_id),
        'current_ym' => $currentYm,
    ];
}

/** Giá trị THỰC của các hóa đơn xuất kho, khớp theo customer_id + ngày (sales_inventory_issue_data không có
 *  FK hóa đơn — xem rp_dd_exports_real_value_for_month). goods_value ở sales_warehouse_export_invoices là nhập
 *  tay, đã xác minh có dòng lệch đơn vị nên KHÔNG dùng làm nguồn chính, chỉ fallback khi không khớp được ngày nào.
 *  2026-07-18: bỏ warehouse='Kho TP' — 1 đơn có thể có dòng xuất thẳng Kho NVL (bán nguyên liệu), lọc riêng
 *  Kho TP làm sót giá trị dòng đó (VD: đơn PLHCM 07/07 thiếu 1 dòng NVL). */
function rp_dd_export_invoice_value_map(array $rows)
{
    $pairs = [];
    foreach ($rows as $r) {
        $cid = (int) $r['customer_id'];
        $d = date('Y-m-d', strtotime($r['created_at']));
        $pairs[$cid . '|' . $d] = true;
    }
    if (!$pairs) return [];
    $conds = [];
    foreach (array_keys($pairs) as $key) {
        list($cid, $d) = explode('|', $key);
        $conds[] = "(customer_id = " . (int) $cid . " AND DATE(created_at) = '" . escape_string($d) . "')";
    }
    $rowsV = db_fetch_array(
        "SELECT customer_id, DATE(created_at) AS d, SUM(amount) AS amt
         FROM sales_inventory_issue_data
         WHERE " . implode(' OR ', $conds) . "
         GROUP BY customer_id, DATE(created_at)"
    ) ?: [];
    $map = [];
    foreach ($rowsV as $rv) {
        $map[(int) $rv['customer_id'] . '|' . $rv['d']] = (float) $rv['amt'];
    }
    return $map;
}

/* ---------------------------------------------------------------------------
 *  2026-07-29 — TÁCH GIÁ TRỊ THEO TỪNG PHIẾU XUẤT
 *
 *  Bug: 1 khách lấy >1 đơn trong CÙNG NGÀY thì mọi phiếu của khách hôm đó đều
 *  hiện CÙNG một con số = tổng cả ngày. Nguyên nhân: sales_inventory_issue_data
 *  lưu created_at DẠNG NGÀY (00:00:00) nên chỉ khớp được tới mức (khách, ngày).
 *
 *  Cách tách: stock_exports giữ created_at ĐẦY ĐỦ giờ-phút-giây, và giá trị đó
 *  CHÍNH LÀ group_key của phiếu — trùng khít sales_warehouse_export_invoices.created_at
 *  (xem im_find_sales_delivery_invoice()). Vậy khớp phiếu ↔ dòng hàng qua
 *  (customer_id, created_at đầy đủ) là tách được từng đơn, KHÔNG cần đổi schema
 *  và KHÔNG ghi gì vào DB.
 *
 *  Thứ tự ưu tiên khi lấy giá trị 1 phiếu (rp_dd_export_invoice_value):
 *    1. stock_exports theo đúng phiếu           -> chuẩn nhất, tách được từng đơn
 *    2. sales_inventory_issue_data theo ngày    -> chỉ dùng khi ngày đó CHỈ CÓ 1 phiếu
 *       (giữ nguyên số liệu cũ cho dữ liệu 2025 nhập trước khi có stock_exports)
 *    3. goods_value (rp_dd_goods_value_vnd)     -> phiếu cũ nhiều-đơn/ngày mà không có
 *       stock_exports; goods_value là của RIÊNG phiếu nên vẫn không bị trùng
 *  Đã đối chiếu dữ liệu thật: 9 phiếu ở các ngày nhiều đơn đổi về đúng giá trị
 *  riêng (khớp goods_value từng phiếu), 56 phiếu còn lại giữ nguyên y như cũ.
 * ------------------------------------------------------------------------- */

/** Điều kiện SQL khớp ĐÚNG từng phiếu: (customer_id, created_at đầy đủ). */
function rp_dd_export_batch_conds(array $rows)
{
    $pairs = [];
    foreach ($rows as $r) {
        $cid = (int) $r['customer_id'];
        $ca  = date('Y-m-d H:i:s', strtotime($r['created_at']));
        if ($cid > 0) $pairs[$cid . '|' . $ca] = true;
    }
    $conds = [];
    foreach (array_keys($pairs) as $key) {
        list($cid, $ca) = explode('|', $key);
        $conds[] = "(customer_id = " . (int) $cid . " AND created_at = '" . escape_string($ca) . "')";
    }
    return $conds;
}

/** Giá trị của TỪNG phiếu xuất, khớp stock_exports theo (customer_id, created_at đầy đủ).
 *  Key trả về: "{customer_id}|{Y-m-d H:i:s}". */
function rp_dd_export_batch_value_map(array $rows)
{
    $conds = rp_dd_export_batch_conds($rows);
    if (!$conds) return [];
    $rowsV = db_fetch_array(
        "SELECT customer_id, created_at, SUM(total_amount) AS amt
         FROM stock_exports
         WHERE type_export = 'sales_issue' AND (" . implode(' OR ', $conds) . ")
         GROUP BY customer_id, created_at"
    ) ?: [];
    $map = [];
    foreach ($rowsV as $rv) {
        $map[(int) $rv['customer_id'] . '|' . date('Y-m-d H:i:s', strtotime($rv['created_at']))] = (float) $rv['amt'];
    }
    return $map;
}

/** Số PHIẾU của mỗi (khách, ngày) — để biết ngày nào có nhiều đơn thì không được
 *  phép rơi về cách tính theo ngày (sẽ lại cộng chung). Key: "{customer_id}|{Y-m-d}". */
function rp_dd_export_day_invoice_counts(array $rows)
{
    $pairs = [];
    foreach ($rows as $r) {
        $cid = (int) $r['customer_id'];
        $d   = date('Y-m-d', strtotime($r['created_at']));
        if ($cid > 0) $pairs[$cid . '|' . $d] = true;
    }
    if (!$pairs) return [];
    $conds = [];
    foreach (array_keys($pairs) as $key) {
        list($cid, $d) = explode('|', $key);
        $conds[] = "(customer_id = " . (int) $cid . " AND DATE(created_at) = '" . escape_string($d) . "')";
    }
    $rowsC = db_fetch_array(
        "SELECT customer_id, DATE(created_at) AS d, COUNT(*) AS n
         FROM sales_warehouse_export_invoices
         WHERE " . implode(' OR ', $conds) . "
         GROUP BY customer_id, DATE(created_at)"
    ) ?: [];
    $map = [];
    foreach ($rowsC as $rc) $map[(int) $rc['customer_id'] . '|' . $rc['d']] = (int) $rc['n'];
    return $map;
}

/** Giá trị 1 phiếu theo thứ tự ưu tiên đã mô tả ở khối chú thích phía trên. */
function rp_dd_export_invoice_value($row, array $batchMap, array $dayMap, array $dayCounts)
{
    $cid     = (int) $row['customer_id'];
    $dateIso = date('Y-m-d', strtotime($row['created_at']));
    $batchKey = $cid . '|' . date('Y-m-d H:i:s', strtotime($row['created_at']));
    if (isset($batchMap[$batchKey])) return (float) $batchMap[$batchKey];

    $dayKey = $cid . '|' . $dateIso;
    // Chỉ tin số theo ngày khi ngày đó đúng 1 phiếu; nhiều phiếu mà rơi vào đây
    // nghĩa là phiếu cũ không có stock_exports -> lấy goods_value của RIÊNG phiếu.
    if (isset($dayMap[$dayKey]) && (int) ($dayCounts[$dayKey] ?? 1) <= 1) return (float) $dayMap[$dayKey];

    return rp_dd_goods_value_vnd($row['goods_value']);
}

/** Chi tiết mặt hàng của ĐÚNG 1 phiếu — đọc stock_exports theo (customer_id, created_at đầy đủ).
 *  Trả [] nếu phiếu không có dòng nào trong stock_exports (dữ liệu cũ) để bên gọi rơi về
 *  rp_dd_export_invoice_items() theo ngày. */
function rp_dd_export_batch_items($customer_id, $created_at)
{
    $cid = (int) $customer_id;
    $ca  = escape_string(date('Y-m-d H:i:s', strtotime((string) $created_at)));
    if ($cid <= 0) return [];
    $rows = db_fetch_array(
        "SELECT s.quantity, s.unit_price, s.total_amount AS amount,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name, NULLIF(mi.common_material_name, ''), mi.material_name) AS name,
                COALESCE(p.unit, mi.unit) AS unit
         FROM stock_exports s
         LEFT JOIN products p ON p.id = s.product_id
         LEFT JOIN material_information mi ON mi.id = s.material_id
         WHERE s.type_export = 'sales_issue' AND s.customer_id = $cid AND s.created_at = '$ca'
         ORDER BY s.id ASC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'name'  => (string) ($r['name'] ?? ''),
            'unit'  => (string) ($r['unit'] ?? ''),
            'qty'   => (float) $r['quantity'],
            'price' => (float) $r['unit_price'],
            'value' => (float) $r['amount'],
        ];
    }
    return $out;
}

/** Chi tiết mặt hàng 1 phiếu: ưu tiên theo đúng phiếu, hết cách mới lấy theo ngày
 *  (và chỉ khi ngày đó 1 phiếu, nếu không sẽ hiện nhầm hàng của đơn khác). */
function rp_dd_export_items_for_invoice($row, array $dayCounts)
{
    $cid     = (int) $row['customer_id'];
    $dateIso = date('Y-m-d', strtotime($row['created_at']));
    $items = rp_dd_export_batch_items($cid, $row['created_at']);
    if ($items) return $items;
    if ((int) ($dayCounts[$cid . '|' . $dateIso] ?? 1) <= 1) return rp_dd_export_invoice_items($cid, $dateIso);
    return [];
}

/** Chi tiết từng dòng của 1 phiếu xuất kho — sales_warehouse_export_invoices KHÔNG có FK tới dòng
 *  chi tiết, nên khớp qua (customer_id, DATE(created_at)) giống rp_dd_export_invoice_value_map().
 *  Item có thể là product_id (Kho TP) HOẶC material_id (Kho NVL, bán nguyên liệu) — item.type ở
 *  im_sii_write_item() — join cả 2 bảng, COALESCE lấy tên/đơn vị của nhánh nào khớp. */
function rp_dd_export_invoice_items($customer_id, $date_iso)
{
    $cid = (int) $customer_id;
    $d = escape_string((string) $date_iso);
    if ($cid <= 0 || $d === '') return [];
    $rows = db_fetch_array(
        "SELECT s.quantity, s.unit_price, s.amount,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name, NULLIF(mi.common_material_name, ''), mi.material_name) AS name,
                COALESCE(p.unit, mi.unit) AS unit
         FROM sales_inventory_issue_data s
         LEFT JOIN products p ON p.id = s.product_id
         LEFT JOIN material_information mi ON mi.id = s.material_id
         WHERE s.customer_id = $cid AND DATE(s.created_at) = '$d'"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'name'  => (string) ($r['name'] ?? ''),
            'unit'  => (string) ($r['unit'] ?? ''),
            'qty'   => (float) $r['quantity'],
            'price' => (float) $r['unit_price'],
            'value' => (float) $r['amount'],
        ];
    }
    return $out;
}

function rp_dd_exports_recent($page = 1, $per_page = 3, $customer_id = null)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;
    $cid = (int) $customer_id;
    $from = date('Y-m-01');
    $to   = date('Y-m-t');
    $cond = rp_dd_range_cond('e.created_at', $from, $to);
    $extra = $cid > 0 ? " AND e.customer_id = $cid" : '';
    $rows = db_fetch_array(
        "SELECT e.id, e.customer_id, e.goods_value, e.weight, e.created_at,
                COALESCE(NULLIF(c.short_name, ''), c.name) AS customer_label, c.secondary_color
         FROM sales_warehouse_export_invoices e
         LEFT JOIN customers c ON c.id = e.customer_id
         WHERE $cond$extra
         ORDER BY e.created_at DESC
         LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT id FROM sales_warehouse_export_invoices e WHERE $cond$extra");
    // Giá trị TỪNG phiếu (không cộng chung cả ngày) — xem khối chú thích ở rp_dd_export_batch_value_map().
    $batchMap  = rp_dd_export_batch_value_map($rows);
    $valueMap  = rp_dd_export_invoice_value_map($rows);
    $dayCounts = rp_dd_export_day_invoice_counts($rows);
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id'             => (int) $r['id'],
            'customer_id'    => (int) $r['customer_id'],
            'customer_label' => (string) ($r['customer_label'] ?: ('#' . $r['customer_id'])),
            'color'          => (string) ($r['secondary_color'] ?: ''),
            'weight'         => (float) $r['weight'],
            'value'          => rp_dd_export_invoice_value($r, $batchMap, $valueMap, $dayCounts),
            'date_label'     => rp_dd_short_date($r['created_at']),
            'date_iso'       => date('Y-m-d', strtotime($r['created_at'])),
        ];
    }
    return ['rows' => $out, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page))];
}

/**
 * Đơn xuất bán HÔM NAY, gộp theo khách hàng — khối nổi trên biểu đồ Xuất kho (daily_dashboard.php,
 * "+ {khách hàng viết tắt}: {giá trị}").
 *
 * 2026-09-12 — cộng giá trị theo TỪNG PHIẾU bằng rp_dd_export_invoice_value() (ưu tiên stock_exports)
 * thay vì lấy thẳng SUM(amount) của sales_inventory_issue_data: bảng tổng đó mất dòng khi 1 phiếu có
 * nhiều dòng cùng sản phẩm, làm PLHCM 12/9 hiện 126.267.000 đ thay vì 158.397.000 đ.
 */
function rp_dd_exports_today_by_customer()
{
    $today = date('Y-m-d');
    $invoices = db_fetch_array(
        "SELECT e.id, e.customer_id, e.quantity, e.goods_value, e.created_at,
                COALESCE(NULLIF(c.short_name, ''), c.name) AS customer_label, c.secondary_color
         FROM sales_warehouse_export_invoices e
         LEFT JOIN customers c ON c.id = e.customer_id
         WHERE DATE(e.created_at) = '$today'
         ORDER BY e.customer_id ASC, e.created_at ASC"
    ) ?: [];
    if (!$invoices) return [];

    $batchMap  = rp_dd_export_batch_value_map($invoices);
    $dayMap    = rp_dd_export_invoice_value_map($invoices);
    $dayCounts = rp_dd_export_day_invoice_counts($invoices);

    $agg = [];
    foreach ($invoices as $r) {
        $cid = (int) $r['customer_id'];
        if (!isset($agg[$cid])) {
            $agg[$cid] = [
                'customer_id'    => $cid,
                'customer_label' => (string) ($r['customer_label'] ?: ('#' . $cid)),
                'color'          => (string) ($r['secondary_color'] ?: ''),
                'count'          => 0,
                'quantity'       => 0.0,
                'value'          => 0.0,
            ];
        }
        $agg[$cid]['count']++;
        $agg[$cid]['quantity'] += (float) $r['quantity'];
        $agg[$cid]['value']    += rp_dd_export_invoice_value($r, $batchMap, $dayMap, $dayCounts);
    }
    return array_values($agg);
}

/** Danh sách ĐẦY ĐỦ (mọi thời gian) cho modal sidebar/"Sales Order" — mirror rp_dd_exports_recent() bỏ điều kiện tháng.
 *  $keyword: lọc theo tên khách hàng; $in_items = true thì tìm cả tên hàng trong phiếu (bản điện thoại).
 *  Trả kèm 'totals' = SUM SL/khối lượng/doanh thu của TOÀN BỘ kết quả lọc. */
function rp_dd_exports_all($page = 1, $per_page = 10, $customer_id = null, $keyword = '', $from = '', $to = '', $in_items = false)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;
    $cid = (int) $customer_id;
    $conds = [];
    if ($cid > 0) $conds[] = "e.customer_id = $cid";
    if (trim((string) $keyword) !== '') {
        $byName = rp_dd_like_cond(['c.short_name, c.name'], $keyword);
        // Hàng của phiếu nằm ở stock_exports; phiếu cũ không có dòng nào ở đó thì xem bảng tổng theo ngày (cùng thứ tự với rp_dd_export_items_for_invoice).
        $ofSlip = "FROM stock_exports x LEFT JOIN products p ON p.id = x.product_id LEFT JOIN material_information mi ON mi.id = x.material_id
                   WHERE x.type_export = 'sales_issue' AND x.customer_id = e.customer_id AND x.created_at = e.created_at";
        $ofDay  = "FROM sales_inventory_issue_data d LEFT JOIN products p ON p.id = d.product_id LEFT JOIN material_information mi ON mi.id = d.material_id
                   WHERE d.customer_id = e.customer_id AND DATE(d.created_at) = DATE(e.created_at)";
        $byItem = rp_dd_like_cond(['p.product_name, p.common_product_name', 'mi.material_name, mi.common_material_name'], $keyword);
        $conds[] = !$in_items ? $byName : "($byName OR EXISTS (SELECT 1 $ofSlip AND $byItem) OR (NOT EXISTS (SELECT 1 $ofSlip) AND EXISTS (SELECT 1 $ofDay AND $byItem)))";
    }
    // Lọc từ ngày đến ngày (2026-07-29) — 2 đầu đều tùy chọn, so theo DATE() để bao trọn cả ngày biên.
    $fromIso = rp_dd_valid_date_iso($from);
    $toIso   = rp_dd_valid_date_iso($to);
    if ($fromIso !== '' && $toIso !== '' && $fromIso > $toIso) { $tmp = $fromIso; $fromIso = $toIso; $toIso = $tmp; }
    if ($fromIso !== '') $conds[] = "DATE(e.created_at) >= '" . escape_string($fromIso) . "'";
    if ($toIso   !== '') $conds[] = "DATE(e.created_at) <= '" . escape_string($toIso) . "'";
    $extra = $conds ? ('WHERE ' . implode(' AND ', $conds)) : '';
    $rows = db_fetch_array(
        "SELECT e.id, e.customer_id, e.quantity, e.goods_value, e.weight, e.created_at,
                COALESCE(NULLIF(c.short_name, ''), c.name) AS customer_label, c.secondary_color
         FROM sales_warehouse_export_invoices e
         LEFT JOIN customers c ON c.id = e.customer_id
         $extra
         ORDER BY e.created_at DESC, e.id DESC
         LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT e.id FROM sales_warehouse_export_invoices e LEFT JOIN customers c ON c.id = e.customer_id $extra");

    // Totals trên TOÀN BỘ kết quả lọc (không chỉ trang hiện tại) — value phải qua value-map (không SUM(goods_value) trực tiếp).
    // Trước 2026-07-29 khối này cộng giá-trị-cả-ngày MỘT LẦN CHO MỖI PHIẾU nên ngày nhiều đơn bị tính lặp;
    // giờ mỗi phiếu góp đúng giá trị của riêng nó.
    $allRows = db_fetch_array(
        "SELECT e.customer_id, e.quantity, e.weight, e.goods_value, e.created_at
         FROM sales_warehouse_export_invoices e LEFT JOIN customers c ON c.id = e.customer_id $extra"
    ) ?: [];
    $allBatchMap  = rp_dd_export_batch_value_map($allRows);
    $allValueMap  = rp_dd_export_invoice_value_map($allRows);
    $allDayCounts = rp_dd_export_day_invoice_counts($allRows);
    $sumQty = 0.0; $sumWeight = 0.0; $sumValue = 0.0;
    foreach ($allRows as $ar) {
        $sumQty += (float) $ar['quantity'];
        $sumWeight += (float) $ar['weight'];
        $sumValue += rp_dd_export_invoice_value($ar, $allBatchMap, $allValueMap, $allDayCounts);
    }

    $batchMap  = rp_dd_export_batch_value_map($rows);
    $valueMap  = rp_dd_export_invoice_value_map($rows);
    $dayCounts = rp_dd_export_day_invoice_counts($rows);
    $out = [];
    foreach ($rows as $r) {
        $dateIso = date('Y-m-d', strtotime($r['created_at']));
        $dayKey  = (int) $r['customer_id'] . '|' . $dateIso;
        $out[] = [
            'id'             => (int) $r['id'],
            'customer_id'    => (int) $r['customer_id'],
            'customer_label' => (string) ($r['customer_label'] ?: ('#' . $r['customer_id'])),
            'color'          => (string) ($r['secondary_color'] ?: ''),
            'quantity'       => (float) $r['quantity'],
            'weight'         => (float) $r['weight'],
            'value'          => rp_dd_export_invoice_value($r, $batchMap, $valueMap, $dayCounts),
            'date_label'     => rp_dd_short_date($r['created_at']),
            'date_iso'       => $dateIso,
            // Giờ lấy hàng: để phân biệt 2 đơn CÙNG NGÀY của cùng 1 khách; chỉ hiện khi ngày đó >1 phiếu.
            'time_label'     => date('H:i', strtotime($r['created_at'])),
            'same_day_count' => (int) ($dayCounts[$dayKey] ?? 1),
            'items'          => rp_dd_export_items_for_invoice($r, $dayCounts),
        ];
    }
    return [
        'rows' => $out, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page)),
        'totals' => ['quantity' => $sumQty, 'weight' => $sumWeight, 'value' => $sumValue, 'count' => count($allRows)],
        'from' => $fromIso, 'to' => $toIso,
    ];
}

/** 'Y-m-d' hợp lệ thì trả lại, còn lại trả ''. Dùng cho các bộ lọc từ ngày/đến ngày. */
function rp_dd_valid_date_iso($v)
{
    $v = trim((string) $v);
    if ($v === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) return '';
    return $v;
}

/* ============================================================
 *  4) SẢN XUẤT HÔM NAY
 * ============================================================ */

/** Danh sách sản phẩm sản xuất trong khoảng (tên phổ thông/SL/giá vốn/giá trị).
 *  Lưu ý: 1 sản phẩm/1 ngày có thể có NHIỀU dòng production_receipts nếu người dùng lưu lại nhiều lần
 *  (sửa/nhập lại) trên investment_products — các dòng cũ là bản nháp bị thay thế, KHÔNG được cộng dồn.
 *  finished_product_production_data luôn chỉ giữ 1 dòng/ngày (giá trị cuối cùng) nên dùng nó làm chuẩn:
 *  mỗi (product_id, ngày) chỉ lấy dòng production_receipts MỚI NHẤT rồi mới cộng dồn qua các ngày trong khoảng. */
function rp_dd_products($from, $to)
{
    rp_ensure_product_common_name_column();
    $condF = rp_dd_range_cond('f.created_at', $from, $to);
    $condR = rp_dd_range_cond('created_at', $from, $to);
    $sql = "SELECT f.product_id,
                   COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                   p.image_url, p.unit,
                   COALESCE(SUM(f.quantity), 0) AS qty,
                   COALESCE(pr.cost, 0)  AS cost,
                   COALESCE(pr.value, 0) AS value
            FROM finished_product_production_data f
            LEFT JOIN products p ON p.id = f.product_id
            LEFT JOIN (
                SELECT product_id, SUM(total_cost) AS cost, SUM(expected_value) AS value
                FROM (
                    SELECT product_id, total_cost, expected_value,
                           ROW_NUMBER() OVER (PARTITION BY product_id, DATE(created_at) ORDER BY created_at DESC) AS rn
                    FROM production_receipts WHERE $condR
                ) latest
                WHERE rn = 1
                GROUP BY product_id
            ) pr ON pr.product_id = f.product_id
            WHERE $condF
            GROUP BY f.product_id, product_name, p.image_url, p.unit, pr.cost, pr.value
            ORDER BY value DESC";
    $rows = db_fetch_array($sql) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $cost   = (float) $r['cost'];
        $value  = (float) $r['value'];
        $margin = $cost > 0 ? round(($value - $cost) / $cost, 4) : null;
        $out[] = [
            'product_id' => (int) $r['product_id'],
            'name'       => $r['product_name'] ?: ('#' . (int) $r['product_id']),
            'image_url'  => trim((string) $r['image_url']),
            'unit'       => (string) $r['unit'],
            'quantity'   => (float) $r['qty'],
            'cost'       => $cost,
            'value'      => $value,
            'margin'     => $margin,
        ];
    }
    return $out;
}

/** Nhãn tiêu đề card "Sản xuất..." theo số ngày lùi so với hôm nay (0/1/2/≥3). */
function rp_dd_production_day_label($date)
{
    $days = (int) round((strtotime(date('Y-m-d')) - strtotime(date('Y-m-d', strtotime((string) $date)))) / 86400);
    if ($days <= 0) return 'Sản xuất hôm nay';
    if ($days === 1) return 'Sản xuất hôm qua';
    if ($days === 2) return 'Sản xuất hôm trước';
    return 'Sản xuất ngày ' . date('d/m/y', strtotime((string) $date));
}

/** Danh sách SP sản xuất 1 ngày cụ thể — đủ cột cho modal "Sản xuất" (gộp rp_fgi_product_analysis()),
 *  dùng chung cho cả điều hướng ngày trên card "Sản xuất hôm nay" (chỉ lấy subset field cũ). */
function rp_dd_production_day_detail($date)
{
    $d = date('Y-m-d', strtotime((string) $date));
    $rows = rp_dd_products($d, $d);
    $out = [];
    foreach ($rows as $r) {
        $analysis = function_exists('rp_fgi_product_analysis') ? rp_fgi_product_analysis($r['product_id']) : null;
        $stockQty = $analysis['stock_qty'] ?? 0;
        $out[] = [
            'product_id'    => $r['product_id'],
            'name'          => rp_dd_title_case($r['name']),
            'raw_name'      => $r['name'],
            'image_url'     => $r['image_url'],
            'unit'          => $r['unit'],
            'quantity'      => $r['quantity'],
            'cost'          => $r['cost'],
            'value'         => $r['value'],
            'margin'        => $r['margin'],
            'warn_class'    => rp_dd_margin_dot_class($r['margin']),
            'stock_current' => (float) $stockQty,   // lúc ghi sản lượng tồn đã tăng rồi, đừng cộng thêm
            'issue_1m'      => $analysis['issue_1m'] ?? '—',
            'issue_3m'      => $analysis['issue_3m'] ?? '—',
            'issue_6m'      => $analysis['issue_6m'] ?? '—',
        ];
    }
    // Ưu tiên hiển thị SP sản xuất NHIỀU trước (số lượng giảm dần). Dùng chung cho cả
    // lần tải đầu lẫn khi điều hướng ngày (controller daily_dashboard_production_full
    // cũng gọi hàm này) nên chỉ cần sắp ở đây là mọi nơi đồng bộ.
    usort($out, function ($a, $b) {
        return (float) $b['quantity'] <=> (float) $a['quantity'];
    });
    return $out;
}

/** Ngày có sản xuất gần nhất TRƯỚC $date: ['date', 'rows' => [['name', 'quantity'], …] nhiều trước]. Chưa có ngày nào thì null. */
function rp_dd_production_last($date)
{
    $r = db_fetch_row("SELECT DATE(MAX(created_at)) AS d FROM finished_product_production_data WHERE created_at < '" . date('Y-m-d', strtotime((string) $date)) . "'");
    if (empty($r['d'])) return null;
    $rows = array_map(static fn($p) => ['name' => $p['name'], 'quantity' => $p['quantity']], rp_dd_products($r['d'], $r['d']));
    usort($rows, static fn($a, $b) => $b['quantity'] <=> $a['quantity']);
    return ['date' => $r['d'], 'rows' => $rows];
}

/** Danh sách ĐẦY ĐỦ (từng dòng sản xuất, KHÔNG gộp theo SP như rp_dd_products()) cho modal "Sản lượng"
 *  sidebar: Ngày | Sản phẩm (tên hệ thống, không COALESCE common name) | Số lượng | Giá vốn | Giá trị
 *  hàng hóa — tháng hiện tại, mới nhất trước. Giá vốn lấy thẳng finished_product_production_data.production_cost
 *  (đã là giá vốn của đúng dòng product+ngày đó). Giá trị hàng hóa (expected_value) không có sẵn trên bảng
 *  này — join sang production_receipts theo (product_id, ngày), lấy dòng mới nhất/ngày (cùng quy ước với
 *  rp_dd_products()), vì finished_product_production_data vốn unique theo (product_id, ngày) do upsert. */
function rp_dd_output_rows_month($page = 1, $per_page = 10, $keyword = '')
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;
    $from = date('Y-m-01');
    $to   = date('Y-m-t');
    $cond  = rp_dd_range_cond('f.created_at', $from, $to);
    $condR = rp_dd_range_cond('created_at', $from, $to);
    if (trim((string) $keyword) !== '') $cond .= ' AND ' . rp_dd_like_cond(['p.product_name, p.common_product_name'], $keyword);
    $joinValue = "LEFT JOIN (
        SELECT product_id, DATE(created_at) AS d, SUM(expected_value) AS value
        FROM (
            SELECT product_id, created_at, expected_value,
                   ROW_NUMBER() OVER (PARTITION BY product_id, DATE(created_at) ORDER BY created_at DESC) AS rn
            FROM production_receipts WHERE $condR
        ) latest
        WHERE rn = 1
        GROUP BY product_id, d
    ) pr ON pr.product_id = f.product_id AND pr.d = DATE(f.created_at)";

    $rows = db_fetch_array(
        "SELECT f.created_at, f.quantity, f.production_cost, p.product_name, p.common_product_name, COALESCE(pr.value, 0) AS goods_value
         FROM finished_product_production_data f
         LEFT JOIN products p ON p.id = f.product_id
         $joinValue
         WHERE $cond
         ORDER BY f.created_at DESC, f.id DESC
         LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT f.id FROM finished_product_production_data f LEFT JOIN products p ON p.id = f.product_id WHERE $cond");
    $totalsRow = db_fetch_row(
        "SELECT COALESCE(SUM(f.quantity), 0) AS qty, COALESCE(SUM(f.production_cost), 0) AS cost, COALESCE(SUM(pr.value), 0) AS value
         FROM finished_product_production_data f
         LEFT JOIN products p ON p.id = f.product_id
         $joinValue
         WHERE $cond"
    );
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'date_label'   => date('d/m/Y', strtotime($r['created_at'])),
            'date_iso'     => date('Y-m-d', strtotime($r['created_at'])),
            'product_name' => (string) ($r['product_name'] ?: '—'),
            'common_name'  => trim((string) $r['common_product_name']),
            'quantity'     => (float) $r['quantity'],
            'cost'         => (float) $r['production_cost'],
            'value'        => (float) $r['goods_value'],
        ];
    }
    return [
        'rows' => $out, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page)),
        'totals' => [
            'quantity' => $totalsRow ? (float) $totalsRow['qty']   : 0.0,
            'cost'     => $totalsRow ? (float) $totalsRow['cost']  : 0.0,
            'value'    => $totalsRow ? (float) $totalsRow['value'] : 0.0,
        ],
    ];
}

/** Modal drill-down 1 sản phẩm — tồn kho hiện tại + xuất kho 1/3/6 tháng (tái dùng rp_fgi_product_analysis). */
function rp_dd_product_detail($product_id, $date = null)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return null;
    $d = $date ? date('Y-m-d', strtotime((string) $date)) : date('Y-m-d');

    $row = null;
    foreach (rp_dd_products($d, $d) as $r) {
        if ($r['product_id'] === $pid) { $row = $r; break; }
    }
    $analysis = function_exists('rp_fgi_product_analysis') ? rp_fgi_product_analysis($pid) : null;
    if (!$row && !$analysis) return null;

    return [
        'product_id'   => $pid,
        'product_name' => $row ? rp_dd_title_case($row['name']) : ($analysis ? $analysis['product_name'] : ''),
        'quantity'     => $row ? $row['quantity'] : 0.0,
        'cost'         => $row ? $row['cost'] : 0.0,
        'value'        => $row ? $row['value'] : 0.0,
        'margin'       => $row ? $row['margin'] : null,
        'stock_text'      => $analysis['stock_text'] ?? '—',
        'stock_text_raw'  => $analysis['stock_text_raw'] ?? '—',
        'issue_1m'        => $analysis['issue_1m'] ?? '—',
        'issue_3m'        => $analysis['issue_3m'] ?? '—',
        'issue_6m'        => $analysis['issue_6m'] ?? '—',
        'issue_1m_pack'   => $analysis['issue_1m_pack'] ?? '—',
        'issue_3m_pack'   => $analysis['issue_3m_pack'] ?? '—',
        'issue_6m_pack'   => $analysis['issue_6m_pack'] ?? '—',
    ];
}

/* ============================================================
 *  5) ĐẶT HÀNG NGUYÊN LIỆU đang chờ (NVL + cà phê, hidden=0 AND received=0)
 * ============================================================ */

/** Nhãn + màu tuổi đơn: hôm nay xanh lá, 27-28 vàng, 29-30 đỏ, còn lại xám. */
function rp_dd_order_age_label($days)
{
    $days = (int) $days;
    if ($days <= 0)  return ['text' => 'Hôm nay',            'color' => 'today'];
    if ($days === 1) return ['text' => 'Hôm qua',            'color' => 'gray'];
    if ($days >= 29) return ['text' => $days . ' ngày trước', 'color' => 'danger'];
    if ($days >= 27) return ['text' => $days . ' ngày trước', 'color' => 'warn'];
    return ['text' => $days . ' ngày trước', 'color' => 'gray'];
}

/** Danh sách NVL phẳng (material_id/name/unit/qty) từ 1 đơn — gộp cả 2 dạng
 *  material_purchase_orders (mảng phẳng) và oc_orders (mảng nhóm groups[].items[]).
 *  Đơn NVL có thêm stock_qty/stock_unit: số lượng theo đơn vị kho, để nhân với giá mua. Đơn ghi theo
 *  bao/thùng thì lấy orig_qty/orig_unit (mirror om_item_stock_qty() của order_material). */
function rp_dd_flatten_order_items($decoded, $src)
{
    if (!is_array($decoded)) return [];
    $out = [];
    if ($src === 'coffee') {
        foreach ($decoded as $group) {
            foreach ((array) ($group['items'] ?? []) as $it) {
                $out[] = [
                    'material_id' => (int) ($it['material_id'] ?? 0),
                    'name'        => (string) ($it['name'] ?? ''),
                    'unit'        => (string) ($it['unit'] ?? ''),
                    'qty'         => (float) ($it['qty'] ?? 0),
                ];
            }
        }
    } else {
        foreach ($decoded as $it) {
            $converted = (float) ($it['orig_qty'] ?? 0) > 0;
            $out[] = [
                'material_id' => (int) ($it['material_id'] ?? 0),
                'name'        => (string) ($it['name'] ?? ''),
                'unit'        => (string) ($it['unit'] ?? ''),
                'qty'         => (float) ($it['qty'] ?? 0),
                'stock_unit'  => (string) ($it[$converted ? 'orig_unit' : 'unit'] ?? ''),
                'stock_qty'   => (float) ($it[$converted ? 'orig_qty' : 'qty'] ?? 0),
            ];
        }
    }
    return $out;
}

/** Đơn giá NVL gần nhất theo từng material_id (từ raw_material_purchase_data). */
/** Giá mua gần nhất (đã gồm CPMH) theo material_id — mirror ĐÚNG logic om_material_price_map()
 *  (module order_material, nguồn chuẩn) thay vì raw_material_purchase_data.unit_price như trước
 *  (2026-07-17: phát hiện lệch giá trị "Đặt hàng nguyên liệu" so với modal "Đơn đặt hàng đã lưu"
 *  của order_material vì đọc nhầm bảng — raw_material_purchase_data không phải nguồn giá chuẩn,
 *  material_purchase_prices mới đúng, ưu tiên dòng có purchase_price_includes_purchase_cost trước). */
function rp_dd_latest_material_prices(array $material_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $material_ids))));
    if (!$ids) return [];
    $idList = implode(',', $ids);
    $rows = db_fetch_array(
        "SELECT material_id, price FROM (
            SELECT material_id,
                   COALESCE(purchase_price_includes_purchase_cost, purchase_price) AS price,
                   ROW_NUMBER() OVER (
                       PARTITION BY material_id
                       ORDER BY (purchase_price_includes_purchase_cost IS NOT NULL) DESC, last_updated_at DESC, id DESC
                   ) AS rn
            FROM material_purchase_prices
            WHERE material_id IN ($idList)
         ) t WHERE rn = 1"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[(int) $r['material_id']] = $r['price'] !== null ? (float) $r['price'] : 0.0;
    }
    return $out;
}

/** Tên thường gọi theo từng material_id (COALESCE common_material_name, material_name — quy ước
 *  dùng chung toàn app, xem [[product-common-name]]). Dùng để hiển thị "items_description" của đơn
 *  đặt hàng NVL/cà phê thay cho tên lưu cứng lúc tạo đơn (đọc lại table thay vì name đã lưu trong
 *  order_items JSON, để tự động khớp nếu tên thường gọi được đổi về sau). */
function rp_dd_material_common_names(array $material_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $material_ids))));
    if (!$ids) return [];
    $idList = implode(',', $ids);
    $rows = db_fetch_array(
        "SELECT id, material_name, common_material_name FROM material_information WHERE id IN ($idList)"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $label = trim((string) $r['common_material_name']) !== '' ? $r['common_material_name'] : $r['material_name'];
        $out[(int) $r['id']] = (string) $label;
    }
    return $out;
}

/** Giá nhập kho (đã gồm CPMH) gần nhất theo từng product_id (từ product_purchase_prices) — dùng để định giá
 *  đơn cà phê (oc_orders) theo SẢN PHẨM đặt (order_qty của từng nhóm), KHÔNG theo NVL cấu thành như đơn NVL
 *  thường — xem [[order-coffee-module]]. */
function rp_dd_latest_product_prices(array $product_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $product_ids))));
    if (!$ids) return [];
    $idList = implode(',', $ids);
    $rows = db_fetch_array(
        "SELECT product_id, price_including_tax FROM product_purchase_prices
         WHERE product_id IN ($idList) ORDER BY created_at DESC, id DESC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $pid = (int) $r['product_id'];
        if (!isset($out[$pid])) $out[$pid] = (float) $r['price_including_tax'];
    }
    return $out;
}

/** "Hương ổi - 1kg, Trà BOP - 60kg, ..." (2026-07-17: đổi từ "Tên (SL đơn vị)" sang "Tên - SLđơn vị"
 *  theo tên thường gọi) — mô tả đầy đủ, cắt hiển thị bằng CSS ellipsis. */
function rp_dd_order_items_description(array $items)
{
    $parts = [];
    foreach ($items as $it) {
        if ($it['name'] === '') continue;
        $qty = ($it['qty'] == (int) $it['qty']) ? (string) (int) $it['qty'] : rtrim(rtrim(number_format($it['qty'], 2, '.', ''), '0'), '.');
        $parts[] = $it['name'] . ' - ' . $qty . $it['unit'];
    }
    return implode(', ', $parts);
}

/**
 * Đảm bảo material_purchase_orders có đủ cột snapshot dùng cho card "Đặt hàng nguyên liệu".
 * KHÔNG gọi om_ensure_tables() (module order_material) từ report vì cả 2 module order_material
 * và order_management đều dùng chung tiền tố hàm "om_*" — require chung 1 request sẽ đụng độ tên
 * hàm (vd om_get_order() khai báo ở cả 2 nơi) và gây "Cannot redeclare". Tự ALTER TABLE riêng ở đây,
 * idempotent như các module khác (vd payrollModel.php).
 */
function rp_dd_ensure_material_order_columns()
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (db_num_rows("SHOW TABLES LIKE 'material_purchase_orders'") <= 0) return;
    db_query("ALTER TABLE material_purchase_orders ADD COLUMN IF NOT EXISTS expected_value_snapshot DECIMAL(15,2) DEFAULT NULL AFTER received_at");
    db_query("ALTER TABLE material_purchase_orders ADD COLUMN IF NOT EXISTS actual_value_snapshot   DECIMAL(15,2) DEFAULT NULL AFTER expected_value_snapshot");
    // Đơn cà phê (oc_orders) cũng có cặp snapshot tương đương (expected chốt lúc LƯU đơn,
    // actual chốt lúc phiếu nhập khớp đơn) — cùng lý do không require order_coffee model ở đây.
    if (db_num_rows("SHOW TABLES LIKE 'oc_orders'") > 0) {
        db_query("ALTER TABLE oc_orders ADD COLUMN IF NOT EXISTS expected_value DECIMAL(15,2) DEFAULT NULL AFTER received_at");
        db_query("ALTER TABLE oc_orders ADD COLUMN IF NOT EXISTS actual_value   DECIMAL(15,2) DEFAULT NULL AFTER expected_value");
    }
}

/** Số dòng/trang của card "Đặt hàng nguyên liệu" (2026-07-28: 6 -> 5, khớp các khối khác)
 *  và card "Biến động giá nhập". Khai báo 1 chỗ để view/controller/model dùng chung. */
if (!defined('RP_DD_MATERIAL_ORDERS_PER_PAGE')) define('RP_DD_MATERIAL_ORDERS_PER_PAGE', 5);
// Số dòng card "Biến động giá nhập" (JS có hằng PC_PAGE_SIZE phải sửa đồng bộ).
if (!defined('RP_DD_PRICE_CHANGES_PER_PAGE'))   define('RP_DD_PRICE_CHANGES_PER_PAGE', 6);

/** Đơn đặt NVL + cà phê. Mặc định: đơn đang chờ trong 30 ngày, đơn đặt hôm nay trước rồi cũ nhất trước.
 *  $all = true: danh sách ĐẦY ĐỦ (đã nhận, chưa nhận, không kể bao lâu), mới nhất trước. */
function rp_dd_pending_material_orders($page = 1, $per_page = RP_DD_MATERIAL_ORDERS_PER_PAGE, $all_orders = false)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    rp_dd_ensure_material_order_columns();

    // Đơn đã "Đã nhận" (tự động xác nhận khi khớp phiếu ở inventory_receiving) vẫn hiển thị thêm
    // 1 ngày (chưa ẩn ngay) để card kịp show trạng thái "ĐÃ NHẬN".
    $cond = 'o.hidden = 0' . ($all_orders ? '' : ' AND (o.received = 0 OR o.received_at >= (NOW() - INTERVAL 1 DAY))');
    $rows1 = db_fetch_array(
        "SELECT o.id, o.supplier_id, COALESCE(NULLIF(s.short_name, ''), o.supplier_name) AS supplier_label,
                o.order_items AS items_json, o.created_at, o.received, o.received_at,
                o.expected_value_snapshot, o.actual_value_snapshot, 'material' AS src
         FROM material_purchase_orders o
         LEFT JOIN suppliers s ON s.id = o.supplier_id
         WHERE $cond"
    ) ?: [];
    $rows2 = [];
    if (db_num_rows("SHOW TABLES LIKE 'oc_orders'") > 0) {
        $rows2 = db_fetch_array(
            "SELECT o.id, o.supplier_id, COALESCE(NULLIF(s.short_name, ''), o.supplier_name) AS supplier_label,
                    o.groups AS items_json, o.created_at, o.received, o.received_at,
                    o.expected_value AS expected_value_snapshot, o.actual_value AS actual_value_snapshot, 'coffee' AS src
             FROM oc_orders o
             LEFT JOIN suppliers s ON s.id = o.supplier_id
             WHERE $cond"
        ) ?: [];
    }
    $all = array_merge($rows1, $rows2);
    $todayTs = strtotime(date('Y-m-d'));

    // Gom tất cả material_id (đơn NVL + đơn cà phê, cả 2 đều có material_id sau khi flatten) / product_id
    // (đơn cà phê) cần tra đơn giá gần nhất + tên thường gọi (1 query/loại cho cả trang thay vì N).
    $flatByRow = [];
    $allMaterialIds = [];
    $allProductIds = [];
    foreach ($all as $idx => $r) {
        $decoded = json_decode((string) $r['items_json'], true);
        $flat = rp_dd_flatten_order_items($decoded, $r['src']);
        $flatByRow[$idx] = $flat;
        foreach ($flat as $it) if ($it['material_id'] > 0) $allMaterialIds[] = $it['material_id'];
        if ($r['src'] === 'coffee') {
            foreach ((array) $decoded as $g) if ((int) ($g['product_id'] ?? 0) > 0) $allProductIds[] = (int) $g['product_id'];
        }
    }
    $priceMap = rp_dd_latest_material_prices($allMaterialIds);
    $productPriceMap = rp_dd_latest_product_prices($allProductIds);
    $commonNameMap = rp_dd_material_common_names($allMaterialIds);

    $list = [];
    foreach ($all as $idx => $r) {
        $received = !empty($r['received']);
        $ts = strtotime(date('Y-m-d', strtotime($r['created_at'])));
        $days = (int) round(($todayTs - $ts) / 86400);
        // Đơn đã "Đã nhận" tự có cửa sổ hiển thị riêng (1 ngày kể từ received_at, lọc ở SQL) —
        // không áp cắt "quá 30 ngày kể từ lúc ĐẶT" cho trường hợp này (đơn có thể đặt lâu rồi mới nhận).
        if (!$all_orders && $days > 30 && !$received) continue;
        $flat = $flatByRow[$idx];
        $expectedValue = 0.0;
        $priceBreakdown = [];
        if ($r['src'] === 'coffee') {
            // Đơn cà phê: định giá theo SẢN PHẨM đặt (order_qty × giá nhập gần nhất của SP), không theo NVL cấu thành —
            // nên breakdown giải thích cũng theo SẢN PHẨM (không phải NVL) để khớp đúng cách tính ra expected_value.
            $decoded = json_decode((string) $r['items_json'], true);
            foreach ((array) $decoded as $g) {
                $pid = (int) ($g['product_id'] ?? 0);
                $qty = (float) ($g['order_qty'] ?? 0);
                if ($pid <= 0 || $qty <= 0) continue;
                $price = $productPriceMap[$pid] ?? 0.0;
                $expectedValue += $qty * $price;
                $priceBreakdown[] = ['name' => (string) ($g['product_name'] ?? ''), 'qty' => $qty, 'unit' => '', 'price' => $price];
            }
            // Đơn cà phê chốt expected_value NGAY LÚC LƯU (oc_save_order) — ưu tiên snapshot để giá
            // trị dự kiến CỐ ĐỊNH cho đối soát, không trôi khi giá nhập mới ghi đè product_purchase_prices.
            if ($r['expected_value_snapshot'] !== null) $expectedValue = (float) $r['expected_value_snapshot'];
        } else {
            foreach ($flat as $it) {
                $price = $priceMap[$it['material_id']] ?? 0.0;
                $expectedValue += $it['stock_qty'] * $price;
                $name = ($it['material_id'] > 0 && !empty($commonNameMap[$it['material_id']])) ? $commonNameMap[$it['material_id']] : $it['name'];
                $priceBreakdown[] = ['name' => $name, 'qty' => $it['stock_qty'], 'unit' => $it['stock_unit'], 'price' => $price];
            }
        }
        $flatDisplay = array_map(function ($it) use ($commonNameMap) {
            if ($it['material_id'] > 0 && !empty($commonNameMap[$it['material_id']])) $it['name'] = $commonNameMap[$it['material_id']];
            return $it;
        }, $flat);

        // Đã nhận + có snapshot (tự động khớp phiếu ở inventory_receiving) -> ưu tiên hiển thị ĐÚNG giá
        // trị lúc đặt/lúc nhận thay vì giá trị dự kiến tính lại theo giá NVL hiện tại (có thể đã đổi sau khi nhận).
        $actualValue = null;
        $valueMatch  = null;
        if ($received && $r['expected_value_snapshot'] !== null && $r['actual_value_snapshot'] !== null) {
            $expectedValue = (float) $r['expected_value_snapshot'];
            $actualValue   = (float) $r['actual_value_snapshot'];
            // So khớp theo VNĐ làm tròn (không phải bằng tuyệt đối) — VND không có phần lẻ và giá trị
            // dự kiến/thực nhận đều cộng dồn qua nhiều dòng NVL (mỗi dòng có thể lệch vài đồng do làm
            // tròn đơn giá), nên so bằng float tuyệt đối (0.01) gần như luôn ra "lệch" dù số hiển thị
            // (đã làm tròn, xem dd2_money()) giống hệt nhau — khiến trạng thái "khớp" không bao giờ lên.
            $valueMatch = (int) round($actualValue) === (int) round($expectedValue);
        }

        $list[] = [
            'id'              => (int) $r['id'],
            'src'             => $r['src'],
            'supplier_name'   => (string) ($r['supplier_label'] ?: '#' . $r['supplier_id']),
            'item_label'      => count($flat) . ($r['src'] === 'coffee' ? ' nhóm NL' : ' mặt hàng'),
            'items_description' => rp_dd_order_items_description($flatDisplay),
            'expected_value'  => $expectedValue,
            'price_breakdown' => $priceBreakdown,
            'days_old'        => $days,
            'created_at'      => $r['created_at'],
            'date_label'      => date('d/m/Y', strtotime($r['created_at'])),
            'age'             => rp_dd_order_age_label($days),
            'received'        => $received,
            'actual_value'    => $actualValue,
            'value_match'     => $valueMatch,
        ];
    }
    // Thứ tự: đơn đặt hôm nay xếp trước (mới nhất trước trong nhóm này); các đơn còn lại xếp
    // theo CŨ NHẤT trước rồi lần lượt tới đơn mới hơn (2026-07-17).
    usort($list, function ($a, $b) use ($all_orders) {
        if ($all_orders) return strtotime($b['created_at']) <=> strtotime($a['created_at']);
        $aToday = $a['days_old'] <= 0;
        $bToday = $b['days_old'] <= 0;
        if ($aToday !== $bToday) return $aToday ? -1 : 1;
        if ($aToday) return strtotime($b['created_at']) <=> strtotime($a['created_at']);
        return strtotime($a['created_at']) <=> strtotime($b['created_at']);
    });

    $total  = count($list);
    $offset = ($page - 1) * $per_page;
    $pageRows = array_slice($list, $offset, $per_page);
    return ['rows' => $pageRows, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page))];
}

/* ============================================================
 *  6) QUỸ (cash_transactions, lũy kế toàn bộ lịch sử)
 * ============================================================ */

/** Đọc/lưu "tồn đầu" của Quỹ — cộng vào lũy kế Thu-Chi để ra số dư hiện tại. */
function rp_dd_get_fund_opening_balance()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'daily_dashboard.fund_opening_balance' LIMIT 1");
    return ($row && $row['setting_value'] !== null && $row['setting_value'] !== '') ? (float) $row['setting_value'] : 0.0;
}

function rp_dd_save_fund_opening_balance($value)
{
    rp_dd_ensure_tables();
    $v = escape_string((string) (float) $value);
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.fund_opening_balance'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $v], "setting_key = 'daily_dashboard.fund_opening_balance'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.fund_opening_balance', 'setting_value' => $v]);
    return true;
}

/** Chú thích logo trang dashboard này (mặc định "VUA AN TOÀN"), sửa tại chỗ, chỉ áp dụng riêng trang này. */
function rp_dd_get_logo_caption()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'daily_dashboard.logo_caption' LIMIT 1");
    return ($row && $row['setting_value'] !== null && $row['setting_value'] !== '') ? (string) $row['setting_value'] : 'VUA AN TOÀN';
}

function rp_dd_save_logo_caption($value)
{
    rp_dd_ensure_tables();
    $v = trim((string) $value);   // db_insert / db_update tự escape
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.logo_caption'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $v], "setting_key = 'daily_dashboard.logo_caption'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.logo_caption', 'setting_value' => $v]);
    return true;
}

/** Mốc bắt đầu + bước nhảy trục giá trị chart Xuất kho (thiết lập tay qua modal, mặc định ẩn trục khi step=0). */
function rp_dd_get_export_axis_setting()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = 'daily_dashboard.export_axis' LIMIT 1");
    $raw = $row ? (string) $row['setting_value'] : '';
    // Bản lưu trước 29/12/2026 bị escape hai lần ({\"min\":…}) nên không đọc được, trục không bao giờ hiện.
    $decoded = json_decode($raw, true) ?? json_decode(stripslashes($raw), true);
    return [
        'min'  => (is_array($decoded) && isset($decoded['min'])) ? (float) $decoded['min'] : 0.0,
        'step' => (is_array($decoded) && isset($decoded['step'])) ? (float) $decoded['step'] : 0.0,
    ];
}

function rp_dd_save_export_axis_setting($min, $step)
{
    rp_dd_ensure_tables();
    $v = json_encode(['min' => (float) $min, 'step' => max(0, (float) $step)]);   // db_insert / db_update tự escape
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.export_axis'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $v], "setting_key = 'daily_dashboard.export_axis'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.export_axis', 'setting_value' => $v]);
    return true;
}

/** Các số của Quỹ: 'opening' tồn đầu, 'in' tổng thu, 'out' tổng chi, 'balance' đang có, 'today' thu trừ chi hôm nay, 'today_count' số khoản hôm nay. */
function rp_dd_fund_sums()
{
    $today = date('Y-m-d');
    $rows  = db_fetch_array(
        "SELECT transaction_type, COALESCE(SUM(amount), 0) AS total,
                COALESCE(SUM(IF(DATE(created_at) = '$today', amount, 0)), 0) AS today, SUM(DATE(created_at) = '$today') AS today_count
         FROM cash_transactions GROUP BY transaction_type"
    ) ?: [];
    $by  = array_column($rows, null, 'transaction_type');
    $so  = static fn($loai, $cot) => (float) ($by[$loai][$cot] ?? 0);
    $dau = rp_dd_get_fund_opening_balance();
    return [
        'opening'     => $dau,
        'in'          => $so('Thu', 'total'),
        'out'         => $so('Chi', 'total'),
        'balance'     => $dau + $so('Thu', 'total') - $so('Chi', 'total'),
        'today'       => $so('Thu', 'today') - $so('Chi', 'today'),
        'today_count' => (int) ($so('Thu', 'today_count') + $so('Chi', 'today_count')),
    ];
}

function rp_dd_fund_balance()
{
    return rp_dd_fund_sums()['balance'];
}

/** $type: 'Thu'|'Chi'|null (null/'' = tất cả) — lọc theo loại giao dịch. */
function rp_dd_fund_recent($page = 1, $per_page = 2, $type = null)
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;
    $type = (string) $type;
    $extra = ($type === 'Thu' || $type === 'Chi') ? " WHERE transaction_type = '" . escape_string($type) . "'" : '';
    $rows = db_fetch_array(
        "SELECT description, transaction_type, amount, created_at FROM cash_transactions
         $extra ORDER BY created_at DESC, id DESC LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT id FROM cash_transactions $extra");
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'description' => (string) $r['description'],
            'is_income'   => $r['transaction_type'] === 'Thu',
            'amount'      => (float) $r['amount'],
            'date_label'  => date('d/m/Y', strtotime($r['created_at'])),
            'date_iso'    => date('Y-m-d', strtotime($r['created_at'])),
            'time'        => date('H:i', strtotime($r['created_at'])),   // 00:00 = khoản chỉ ghi ngày, không có giờ
        ];
    }
    return ['rows' => $out, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page))];
}

/** Danh sách ĐẦY ĐỦ thu/chi cho modal sidebar "Quỹ" — rp_dd_fund_recent() vốn đã không giới hạn theo ngày, chỉ đổi $per_page. */
function rp_dd_fund_all($page = 1, $per_page = 10, $type = null)
{
    return rp_dd_fund_recent($page, $per_page, $type);
}

/* ============================================================
 *  TỔNG HỢP TOÀN BỘ DASHBOARD (bootstrap lần render đầu)
 * ============================================================ */

/** % "hàng đang có" của 1 đơn chi nhánh, theo SỐ LƯỢNG (không phải đếm SP): tổng min(đặt, tồn) / tổng đặt. Một sản phẩm nằm nhiều
 *  dòng thì cộng các dòng rồi mới so tồn; NVL bán thẳng không so tồn (cùng luật với om_order_shorts()). Không có gì để so = đủ 100%. */
function rp_dd_branch_order_fulfill_percent($order)
{
    $ordered = $stock = [];
    foreach ($order['items'] ?? [] as $it) {
        $pid = (int) ($it['product_id'] ?? 0);
        if ($pid <= 0) continue;
        $ordered[$pid] = ($ordered[$pid] ?? 0.0) + max(0.0, (float) ($it['qt_order'] ?? 0));
        $stock[$pid]   = max(0.0, (float) ($it['stock'] ?? 0));
    }
    $total = array_sum($ordered);
    if ($total <= 0) return 100.0;
    $avail = 0.0;
    foreach ($ordered as $pid => $qty) $avail += min($qty, $stock[$pid]);
    return round($avail / $total * 100, 1);
}

/** Các sản phẩm kho không đủ cho đơn: [['pid', 'name', 'qty' đặt, 'stock', 'unit', 'lack' còn thiếu, 'recipe' có công thức không,
 *  'materials' => tên NVL không đủ để làm bù], …]. Công thức nhân với ĐÚNG PHẦN CÒN THIẾU, cùng hàm với "Xem hàng thiếu" ở màn
 *  Đơn hàng từ chi nhánh (trước 30/12/2026 nhân với cả số đặt nên báo thiếu NVL trong khi màn kia báo đủ). */
function rp_dd_branch_order_lacks($order)
{
    $out = [];
    foreach (om_order_shorts($order['items'] ?? []) as $pid => $s) {
        $r = om_check_shortage_recipe($pid, $s['lack']);
        $s['recipe']    = !empty($r['has_recipe']);
        $s['materials'] = array_column(array_filter($r['components'], static fn($c) => !$c['enough']), 'name');
        $out[] = ['pid' => $pid] + $s;
    }
    return $out;
}

/** Mỗi món thiếu một câu cho bản máy tính: "Tên SP thiếu NVL1, NVL2"; NVL đủ làm bù hoặc món chưa có công thức thì "Tên SP (thiếu N đơn vị)"
 *  — JS tô màu khác phần trong ngoặc, xem dd2-shortage-qty. */
function rp_dd_branch_order_shortage_lines(array $lacks)
{
    return array_map(static fn($s) => $s['name'] . ($s['materials']
        ? ' thiếu ' . implode(', ', $s['materials'])
        : ' (thiếu ' . rtrim(rp_dd_num_vn($s['lack']) . ' ' . trim($s['unit'])) . ')'), $lacks);
}

/** Điều kiện SQL theo nhóm đơn: 'chua' chưa bốc | 'da' đã bốc | '' mọi đơn. */
function rp_dd_branch_cond($nhom)
{
    return ['chua' => 'AND h.picked = 0', 'da' => 'AND h.picked = 1'][$nhom] ?? '';
}

/** Đơn chi nhánh kèm phần kho còn thiếu ('lacks', 'shortage_lines', 'fulfill_percent'). Đơn đã bốc thì không so tồn nữa: hàng đã rời kho. */
function rp_dd_branch_rows($nhom, $limit)
{
    if (!function_exists('om_branch_order_rows')) return [];
    $out = [];
    foreach (om_branch_order_rows(rp_dd_branch_cond($nhom), $limit) as $o) {
        $wait = empty($o['picked']);
        $o['lacks']           = $wait ? rp_dd_branch_order_lacks($o) : [];
        $o['shortage_lines']  = rp_dd_branch_order_shortage_lines($o['lacks']);
        $o['fulfill_percent'] = $wait ? rp_dd_branch_order_fulfill_percent($o) : 100.0;
        $out[] = $o;
    }
    return $out;
}

/** Danh sách đơn chi nhánh có phân trang (bảng đầy đủ của bản máy tính, "Đã bốc" và "Tất cả" của bản điện thoại). */
function rp_dd_branch_orders_all($page = 1, $per_page = 10, $nhom = '')
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $rows  = rp_dd_branch_rows($nhom, $per_page . ' OFFSET ' . ($page - 1) * $per_page);
    $total = (int) db_num_rows("SELECT h.id FROM factory_order_sales_history h WHERE h.factory_hidden = 0 " . rp_dd_branch_cond($nhom));
    return ['rows' => $rows, 'page' => $page, 'per_page' => $per_page, 'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page))];
}

/** Một đơn chi nhánh (hàng của rp_dd_branch_rows) rút gọn cho bản điện thoại. */
function rp_dd_branch_json(array $o)
{
    return [
        'id'      => (int) $o['id'],
        'name'    => trim((string) ($o['cust_short'] ?? '')) ?: ((string) $o['customer_name'] ?: 'Khách lẻ'),
        'sub'     => (string) ($o['sub']['label'] ?? ''),   // khách con của chi nhánh
        'at'      => (string) $o['created_at'],
        'picked'  => !empty($o['picked']),
        'weight'  => (float) $o['stats']['weight_total'],
        'value'   => (float) $o['stats']['value_total'],
        'percent' => $o['fulfill_percent'],
        'lacks'   => $o['lacks'],
        'items'   => array_map(static fn($it) => [
            'name'  => (string) $it['product_name'],
            'unit'  => (string) $it['unit'],
            'qty'   => (float) $it['qt_order'],
            'price' => (float) $it['system_price'],
            'value' => (float) $it['line_value'],
        ], $o['items']),
    ];
}

/** Modal chi tiết NVL đã dùng SX hôm nay của 1 sản phẩm — giải thích con số "giá vốn sản xuất". */
/** Modal chi tiết NVL — $date mặc định hôm nay nhưng PHẢI truyền đúng ngày đang xem trên card
 *  "Sản xuất" (điều hướng ngày) khi gọi từ đó, nếu không sẽ luôn hiện dữ liệu của hôm nay dù
 *  đang xem ngày khác. */
function rp_dd_product_cost_breakdown($product_id, $date = null)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return null;
    $d = $date ? date('Y-m-d', strtotime((string) $date)) : date('Y-m-d');
    $cond = rp_dd_range_cond('r.created_at', $d, $d);
    $product = db_fetch_row("SELECT product_name FROM products WHERE id = $pid LIMIT 1");
    $rows = db_fetch_array(
        "SELECT r.material_id, COALESCE(NULLIF(mi.common_material_name, ''), mi.material_name) AS material_name, mi.unit,
                SUM(r.quantity) AS qty, SUM(r.amount) AS amount
         FROM raw_material_production_issue_data r
         LEFT JOIN material_information mi ON mi.id = r.material_id
         WHERE r.product_id = $pid AND $cond
         GROUP BY r.material_id, material_name, mi.unit
         ORDER BY amount DESC"
    ) ?: [];
    $out = [];
    $total = 0.0;
    foreach ($rows as $r) {
        $qty = (float) $r['qty'];
        $amount = (float) $r['amount'];
        $total += $amount;
        $out[] = [
            'material_id'   => (int) $r['material_id'],
            'name'          => (string) ($r['material_name'] ?: ('#' . $r['material_id'])),
            'unit'          => trim((string) $r['unit']),
            'quantity'      => $qty,
            'unit_price'    => $qty > 0 ? $amount / $qty : 0.0,
            'amount'        => $amount,
        ];
    }
    // GVSX hiển thị ở khối "Sản xuất" = giá vốn NVL + CPSX (SL sản xuất trong ngày x đơn giá CPSX) —
    // thêm dòng này để tổng của modal khớp với GVSX trên bảng, tương tự cách investment_products hiển thị.
    $condF = rp_dd_range_cond('created_at', $d, $d);
    $qtyRow = db_fetch_row("SELECT COALESCE(SUM(quantity), 0) AS qty FROM finished_product_production_data WHERE product_id = $pid AND $condF");
    $cpsxQty = $qtyRow ? (float) $qtyRow['qty'] : 0.0;
    if ($cpsxQty > 0) {
        $rate = production_cost_rate();
        $cpsxAmount = $cpsxQty * $rate;
        $total += $cpsxAmount;
        $out[] = [
            'material_id'   => 0,
            'name'          => 'Chi phí sản xuất',
            'unit'          => '',
            'quantity'      => $cpsxQty,
            'unit_price'    => $rate,
            'amount'        => $cpsxAmount,
        ];
    }
    return [
        'product_id'   => $pid,
        'product_name' => $product ? (string) $product['product_name'] : ('#' . $pid),
        'materials'    => $out,
        'total'        => $total,
    ];
}

/**
 * Nhân sự "vắng" hôm nay (off/nửa công) — dùng cho khối "Chấm công" ở đầu trang daily_dashboard.
 * Chỉ tính mark 'off'/'half' có dòng lưu trong payroll_timesheet_entries — đi làm đủ (mặc định
 * 'x' khi không có dòng) không hiển thị; 'holiday' (Lễ/Tết áp dụng chung) và 'dash' (không tính
 * công, vd tăng ca CN) cũng không phải "vắng" nên bỏ qua. Dùng chung nguồn nhân sự/chấm công với
 * payroll module (py_employees_for_branch/py_timesheet_marks) — xem rp_dd_total_cong() ở trên.
 */
function rp_dd_attendance_today()
{
    if (!function_exists('py_employees_for_branch') || !function_exists('py_timesheet_marks')) return [];
    $today = date('Y-m-d');
    $employees = py_employees_for_branch();
    $ids = array_column($employees, 'id');
    if (!$ids) return [];
    $marksMap = py_timesheet_marks($ids, (int) date('Y'), (int) date('n'));

    $markLabels = ['off' => 'Nghỉ', 'half' => 'Nửa công'];
    $out = [];
    foreach ($employees as $emp) {
        $eid = (int) $emp['id'];
        $entry = $marksMap[$eid][$today] ?? null;
        $mark = $entry['mark'] ?? null;
        if (!in_array($mark, ['off', 'half'], true)) continue;
        $reason = trim((string) ($entry['reason'] ?? ''));
        $out[] = [
            'employee_id' => $eid,
            'full_name'   => (string) $emp['full_name'],
            'mark'        => $mark,
            'reason'      => $reason !== '' ? $reason : $markLabels[$mark],
        ];
    }
    return $out;
}

/* ============================================================
 *  KHỐI "THEO DÕI TỒN KHO" (hàng dưới cùng) — pin dung lượng 10 vạch
 *  ------------------------------------------------------------
 *  Ý tưởng: tồn hiện tại đủ bán/dùng bao nhiêu % của 2 TUẦN tới?
 *    mức chuẩn (100%) = (SL xuất 90 ngày / 90) * 14
 *    phần trăm        = tồn hiện tại / mức chuẩn * 100
 *  Màu: >50% xanh, 25-50% vàng, <25% đỏ (vạch chưa lấp đầy để xám).
 * ============================================================ */

/** Số ngày lấy dữ liệu "bán chạy / dùng nhiều" và số mục hiển thị mỗi cột. */
if (!defined('RP_DD_SW_WINDOW_DAYS')) define('RP_DD_SW_WINDOW_DAYS', 90);
if (!defined('RP_DD_SW_TOP'))         define('RP_DD_SW_TOP', 6);   // 6 mục = 2 dòng x 3 cột
/** Mặc định "đảm bảo bán/dùng" trong 2 tuần (đổi được trong bánh răng của khối). */
if (!defined('RP_DD_SW_COVER_DEFAULT')) define('RP_DD_SW_COVER_DEFAULT', 14);

/** 4 mốc thời gian cho phép chọn: số ngày => nhãn. */
function rp_dd_sw_cover_options()
{
    return [
        14 => '2 tuần',
        21 => '3 tuần',
        30 => '1 tháng',
        60 => '2 tháng',
    ];
}

/** Mốc đang chọn (số ngày). Giá trị lạ / chưa đặt -> mặc định 14. */
function rp_dd_sw_cover_days()
{
    rp_dd_ensure_tables();
    $row = db_fetch_row("SELECT setting_value FROM app_settings
                         WHERE setting_key = 'daily_dashboard.stock_watch_cover_days' LIMIT 1");
    $v = $row ? (int) $row['setting_value'] : 0;
    return array_key_exists($v, rp_dd_sw_cover_options()) ? $v : RP_DD_SW_COVER_DEFAULT;
}

/** Lưu mốc thời gian (chỉ nhận 1 trong 4 mốc hợp lệ). */
function rp_dd_sw_save_cover_days($days)
{
    $d = (int) $days;
    if (!array_key_exists($d, rp_dd_sw_cover_options())) return false;
    rp_dd_ensure_tables();
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = 'daily_dashboard.stock_watch_cover_days'") > 0;
    if ($exists) db_update('app_settings', ['setting_value' => $d], "setting_key = 'daily_dashboard.stock_watch_cover_days'");
    else db_insert('app_settings', ['setting_key' => 'daily_dashboard.stock_watch_cover_days', 'setting_value' => $d]);
    return true;
}

/** Quy đổi 1 dòng thành các chỉ số pin. $used = SL đã xuất/dùng trong cửa sổ ngày. */
function rp_dd_sw_metrics($used, $stock)
{
    $used  = (float) $used;
    $stock = (float) $stock;
    $avg_day = $used > 0 ? $used / RP_DD_SW_WINDOW_DAYS : 0;
    $target  = $avg_day * rp_dd_sw_cover_days();        // mức 100% của pin (mốc chọn ở bánh răng)
    $percent = $target > 0 ? ($stock / $target) * 100 : ($stock > 0 ? 100 : 0);
    if ($percent < 0) $percent = 0;                      // tồn âm (lệch sổ) -> pin rỗng

    // 10 vạch pin. Còn hàng nhưng <5% vẫn để 1 vạch để nhìn thấy màu cảnh báo.
    $segments = (int) round(min($percent, 100) / 10);
    if ($segments <= 0 && $percent > 0) $segments = 1;
    if ($segments > 10) $segments = 10;

    $level = $percent > 50 ? 'ok' : ($percent >= 25 ? 'warn' : 'low');
    return [
        'used'     => $used,
        'avg_day'  => $avg_day,
        'target'   => $target,
        'stock'    => $stock,
        // Dưới 10% lấy 1 chữ số thập phân: tránh hiện "0%" trong khi pin vẫn còn 1 vạch đỏ.
        'percent'  => $percent < 10 ? round($percent, 1) : round($percent),
        'segments' => $segments,
        'level'    => $level,
    ];
}

/* ---- Ẩn / bật lại 1 mục khỏi khối (bảng daily_dashboard_stock_watch_hidden) ---- */

/** Danh sách id đang bị ẩn của 1 loại ('product'|'material'). */
function rp_dd_sw_hidden_ids($kind)
{
    rp_dd_ensure_tables();
    $k = escape_string($kind === 'material' ? 'material' : 'product');
    $rows = db_fetch_array("SELECT item_id FROM daily_dashboard_stock_watch_hidden WHERE kind = '$k'") ?: [];
    return array_map(static fn($r) => (int) $r['item_id'], $rows);
}

/** Mệnh đề SQL loại các id đang ẩn (rỗng nếu chưa ẩn gì). */
function rp_dd_sw_hidden_cond($kind, $column)
{
    $ids = rp_dd_sw_hidden_ids($kind);
    return $ids ? " AND $column NOT IN (" . implode(',', $ids) . ")" : '';
}

/** Ẩn ($hidden=true) hoặc bật lại 1 mục. */
function rp_dd_sw_set_hidden($kind, $item_id, $hidden = true)
{
    rp_dd_ensure_tables();
    $k  = $kind === 'material' ? 'material' : 'product';
    $id = (int) $item_id;
    if ($id <= 0) return false;
    if ($hidden) {
        db_query("INSERT IGNORE INTO daily_dashboard_stock_watch_hidden (kind, item_id)
                  VALUES ('" . escape_string($k) . "', $id)");
    } else {
        db_delete('daily_dashboard_stock_watch_hidden', "kind = '" . escape_string($k) . "' AND item_id = $id");
    }
    return true;
}

/** Danh sách mục đang ẩn kèm tên (cho modal bánh răng). */
function rp_dd_sw_hidden_list()
{
    rp_dd_ensure_tables();
    $out = [];
    $pids = rp_dd_sw_hidden_ids('product');
    if ($pids) {
        $rows = db_fetch_array(
            "SELECT id, COALESCE(NULLIF(common_product_name, ''), product_name) AS name
             FROM products WHERE id IN (" . implode(',', $pids) . ") ORDER BY name"
        ) ?: [];
        foreach ($rows as $r) $out[] = ['kind' => 'product', 'id' => (int) $r['id'], 'name' => (string) $r['name']];
    }
    $mids = rp_dd_sw_hidden_ids('material');
    if ($mids) {
        $rows = db_fetch_array(
            "SELECT id, COALESCE(NULLIF(common_material_name, ''), material_name) AS name
             FROM material_information WHERE id IN (" . implode(',', $mids) . ") ORDER BY name"
        ) ?: [];
        foreach ($rows as $r) $out[] = ['kind' => 'material', 'id' => (int) $r['id'], 'name' => (string) $r['name']];
    }
    return $out;
}

/* ---- Chi tiết khi bấm vào 1 mục ---- */

/** Bấm 1 SẢN PHẨM -> các NVL trong công thức + tồn kho NVL đó. */
function rp_dd_sw_product_detail($product_id)
{
    $pid = (int) $product_id;
    $p = db_fetch_row("SELECT id, COALESCE(NULLIF(common_product_name, ''), product_name) AS name, unit
                       FROM products WHERE id = $pid LIMIT 1");
    if (!$p) return null;

    $rows = db_fetch_array(
        "SELECT pm.material_id AS id,
                COALESCE(NULLIF(mi.common_material_name, ''), mi.material_name) AS name,
                mi.unit AS unit,
                pm.quantity_required AS need,
                COALESCE(inv.quantity, 0) AS stock
         FROM product_materials pm
         JOIN material_information mi ON mi.id = pm.material_id
         LEFT JOIN material_inventory inv ON inv.material_id = pm.material_id
         WHERE pm.product_id = $pid
         ORDER BY pm.sort_order ASC, pm.id ASC"
    ) ?: [];

    $items = [];
    foreach ($rows as $r) {
        $items[] = [
            'id'        => (int) $r['id'],
            'name'      => (string) $r['name'],
            'unit'      => (string) $r['unit'],   // đơn vị NVL — dùng cho cả tồn kho
            'need_unit' => (string) $r['unit'],   // định mức cũng tính theo đơn vị NVL
            'need'      => (float) $r['need'],
            'stock'     => (float) $r['stock'],
        ];
    }
    return ['title' => (string) $p['name'], 'unit' => (string) $p['unit'], 'items' => $items];
}

/** Số lượng + đơn vị của 1 dòng công thức mẻ (quy đổi đơn vị riêng của dòng; kg<1 đọc theo gam)
 *  — cùng quy ước hiển thị với module Công thức sản xuất. */
function rp_dd_qty_text($qty, $unit, $conv_unit = '', $conv_ratio = 0)
{
    $qty  = (float) $qty;
    $unit = trim((string) $unit);
    $conv_unit  = trim((string) $conv_unit);
    $conv_ratio = (float) $conv_ratio;
    if ($conv_unit !== '' && $conv_ratio > 0) {
        return rp_dd_num_vn($qty / $conv_ratio) . ' ' . $conv_unit;
    }
    if (strtolower($unit) === 'kg' && $qty > 0 && $qty < 1) {
        return rp_dd_num_vn($qty * 1000) . ' g';
    }
    return rp_dd_num_vn($qty) . ($unit !== '' ? ' ' . $unit : '');
}

/** Số gọn: bỏ .00 thừa, ngăn cách ngàn bằng dấu phẩy (khớp fmtNum phía JS). */
function rp_dd_num_vn($n)
{
    $n = (float) $n;
    if (abs($n - round($n)) < 1e-9) return number_format(round($n), 0, '.', ',');
    return rtrim(rtrim(number_format($n, 3, '.', ','), '0'), '.');
}

/**
 * Lượng dùng của 1 NVL trong CÔNG THỨC MẺ ĐẦU TIÊN của từng sản phẩm.
 * Trả [product_id => ['text' => '7.6 kg', 'label' => 'Bột Phô Mai (10 gói)']].
 * "Mẻ đầu tiên" = product_batch_recipes cũ nhất (cùng quy ước với module Công thức sản xuất).
 */
function rp_dd_sw_batch_usage_map($material_id, array $product_ids)
{
    $mid = (int) $material_id;
    $ids = array_values(array_filter(array_map('intval', $product_ids), static fn($v) => $v > 0));
    if ($mid <= 0 || !$ids) return [];
    $in = implode(',', $ids);

    $rows = db_fetch_array(
        "SELECT b.product_id, b.label, i.quantity, i.unit, i.conv_unit, i.conv_ratio
         FROM (
             SELECT id, product_id, label,
                    ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY created_at ASC, id ASC) AS rn
             FROM product_batch_recipes
             WHERE product_id IN ($in)
         ) b
         JOIN product_batch_recipe_items i ON i.batch_id = b.id AND i.material_id = $mid
         WHERE b.rn = 1"
    ) ?: [];

    $map = [];
    foreach ($rows as $r) {
        $map[(int) $r['product_id']] = [
            'text'  => rp_dd_qty_text($r['quantity'], $r['unit'], $r['conv_unit'], $r['conv_ratio']),
            'label' => trim((string) $r['label']),
        ];
    }
    return $map;
}

/** Bấm 1 NGUYÊN LIỆU -> các sản phẩm dùng nó + tồn kho thành phẩm. */
function rp_dd_sw_material_detail($material_id)
{
    $mid = (int) $material_id;
    $m = db_fetch_row("SELECT id, COALESCE(NULLIF(common_material_name, ''), material_name) AS name, unit
                       FROM material_information WHERE id = $mid LIMIT 1");
    if (!$m) return null;

    $rows = db_fetch_array(
        "SELECT p.id AS id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS name,
                p.unit AS unit,
                pm.quantity_required AS need,
                COALESCE(fg.quantity, 0) AS stock
         FROM product_materials pm
         JOIN products p ON p.id = pm.product_id
         LEFT JOIN finished_goods_inventory fg ON fg.product_id = p.id
         WHERE pm.material_id = $mid
         ORDER BY name ASC"
    ) ?: [];

    // Lượng dùng trong công thức MẺ ĐẦU TIÊN của từng sản phẩm (1 truy vấn cho cả danh sách).
    $batch = rp_dd_sw_batch_usage_map($mid, array_map(static fn($r) => (int) $r['id'], $rows));

    $items = [];
    foreach ($rows as $r) {
        $pid = (int) $r['id'];
        $items[] = [
            'id'          => $pid,
            'name'        => (string) $r['name'],
            'unit'        => (string) $r['unit'],       // đơn vị SẢN PHẨM (cột tồn kho)
            // Định mức là lượng NGUYÊN LIỆU cần cho 1 đơn vị SP -> phải dùng đơn vị NVL,
            // không phải đơn vị SP (nếu không sẽ ra "5 gói" thay vì "5 kg").
            'need_unit'   => (string) $m['unit'],
            'need'        => (float) $r['need'],
            'stock'       => (float) $r['stock'],
            'batch_text'  => $batch[$pid]['text']  ?? '',   // rỗng = SP chưa lưu công thức mẻ nào
            'batch_label' => $batch[$pid]['label'] ?? '',
        ];
    }
    return ['title' => (string) $m['name'], 'unit' => (string) $m['unit'], 'items' => $items];
}

/** Top sản phẩm BÁN CHẠY 90 ngày (sales_inventory_issue_data — nguồn tin cậy của khối Xuất kho). */
function rp_dd_sw_products($limit = RP_DD_SW_TOP)
{
    $limit = max(1, (int) $limit);
    $win   = (int) RP_DD_SW_WINDOW_DAYS;
    $hide  = rp_dd_sw_hidden_cond('product', 's.product_id');
    $rows  = db_fetch_array(
        "SELECT s.product_id AS id,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS name,
                p.unit AS unit,
                SUM(s.quantity) AS used,
                COALESCE(fg.quantity, 0) AS stock
         FROM sales_inventory_issue_data s
         JOIN products p ON p.id = s.product_id
         LEFT JOIN finished_goods_inventory fg ON fg.product_id = s.product_id
         WHERE s.product_id IS NOT NULL
           AND s.created_at >= DATE_SUB(CURDATE(), INTERVAL $win DAY)$hide
         GROUP BY s.product_id, name, p.unit, stock
         ORDER BY used DESC
         LIMIT $limit"
    ) ?: [];

    $out = [];
    foreach ($rows as $r) {
        $out[] = array_merge(
            ['id' => (int) $r['id'], 'name' => (string) $r['name'], 'unit' => (string) $r['unit']],
            rp_dd_sw_metrics($r['used'], $r['stock'])
        );
    }
    return $out;
}

/** Top nguyên vật liệu DÙNG NHIỀU 90 ngày. Xếp hạng theo SL quy đổi kg (g/gr chia 1000);
 *  phần trăm pin thì không phụ thuộc đơn vị (tồn và mức dùng cùng đơn vị gốc). */
function rp_dd_sw_materials($limit = RP_DD_SW_TOP)
{
    $limit = max(1, (int) $limit);
    $win   = (int) RP_DD_SW_WINDOW_DAYS;
    $hide  = rp_dd_sw_hidden_cond('material', 'r.material_id');
    $rows  = db_fetch_array(
        "SELECT r.material_id AS id,
                COALESCE(NULLIF(m.common_material_name, ''), m.material_name) AS name,
                m.unit AS unit,
                SUM(r.quantity) AS used,
                SUM(r.quantity) / (CASE WHEN LOWER(TRIM(m.unit)) IN ('g', 'gr', 'gram') THEN 1000 ELSE 1 END) AS used_kg,
                COALESCE(inv.quantity, 0) AS stock
         FROM raw_material_production_issue_data r
         JOIN material_information m ON m.id = r.material_id
         LEFT JOIN material_inventory inv ON inv.material_id = r.material_id
         WHERE r.created_at >= DATE_SUB(CURDATE(), INTERVAL $win DAY)$hide
         GROUP BY r.material_id, name, m.unit, stock
         ORDER BY used_kg DESC
         LIMIT $limit"
    ) ?: [];

    $out = [];
    foreach ($rows as $r) {
        $out[] = array_merge(
            ['id' => (int) $r['id'], 'name' => (string) $r['name'], 'unit' => (string) $r['unit']],
            rp_dd_sw_metrics($r['used'], $r['stock'])
        );
    }
    return $out;
}

/** Dữ liệu khối "Theo dõi tồn kho": 2 cột thành phẩm / nguyên liệu. */
function rp_dd_stock_watch()
{
    $cover = rp_dd_sw_cover_days();
    $opts  = [];
    foreach (rp_dd_sw_cover_options() as $days => $label) {
        $opts[] = ['days' => $days, 'label' => $label];
    }
    return [
        'products'       => rp_dd_sw_products(),
        'materials'      => rp_dd_sw_materials(),
        'window'         => RP_DD_SW_WINDOW_DAYS,
        'cover'          => $cover,
        'cover_label'    => rp_dd_sw_cover_options()[$cover] ?? '',
        'cover_options'  => $opts,
    ];
}

/* ============================================================
 *  KHỐI "BIẾN ĐỘNG GIÁ NHẬP" (hàng dưới cùng)
 *  Nguồn: purchase_price_changes (ghi khi nhập mua hàng hóa — xem
 *  libraries/purchase_price_changes.php). product_id XOR material_id.
 * ============================================================ */

/** Các món TĂNG giá trong $days ngày qua: ['count' số món, 'top' tên món tăng nhiều phần trăm nhất]. Một món tăng nhiều lần tính một. */
function rp_dd_price_rises($days = 7)
{
    $rows = db_fetch_array(
        "SELECT COALESCE(NULLIF(m.common_material_name, ''), m.material_name) AS material_name,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name)   AS product_name,
                MAX((c.new_price - c.old_price) / c.old_price) AS up
         FROM purchase_price_changes c
         LEFT JOIN products p             ON p.id = c.product_id
         LEFT JOIN material_information m ON m.id = c.material_id
         WHERE c.old_price > 0 AND c.new_price > c.old_price AND c.created_at >= '" . date('Y-m-d', strtotime('-' . (int) $days . ' days')) . "'
         GROUP BY c.material_id, c.product_id, material_name, product_name
         ORDER BY up DESC"
    ) ?: [];
    return ['count' => count($rows), 'top' => (string) ($rows ? ($rows[0]['material_name'] ?? $rows[0]['product_name']) : '')];
}

/** 1 trang biến động giá nhập, mới nhất trước. $keyword: lọc theo tên món. */
function rp_dd_price_changes($page = 1, $per_page = 5, $keyword = '')
{
    $page     = max(1, (int) $page);
    $per_page = max(1, (int) $per_page);
    $offset   = ($page - 1) * $per_page;

    $from = "FROM purchase_price_changes c
         LEFT JOIN products p             ON p.id = c.product_id
         LEFT JOIN material_information m ON m.id = c.material_id
         WHERE " . rp_dd_like_cond(['p.product_name, p.common_product_name', 'm.material_name, m.common_material_name'], $keyword);
    $rows = db_fetch_array(
        "SELECT c.id, c.product_id, c.material_id, c.old_price, c.new_price, c.change_rate, c.created_at,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name)   AS product_name,
                COALESCE(NULLIF(m.common_material_name, ''), m.material_name) AS material_name,
                m.unit AS material_unit, p.unit AS product_unit
         $from
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT $per_page OFFSET $offset"
    ) ?: [];
    $total = (int) db_num_rows("SELECT c.id $from");

    $out = [];
    foreach ($rows as $r) {
        $isMaterial = !empty($r['material_id']);
        $name = $isMaterial ? (string) $r['material_name'] : (string) $r['product_name'];
        if (trim($name) === '') $name = $isMaterial ? ('NVL #' . (int) $r['material_id']) : ('SP #' . (int) $r['product_id']);
        // Hướng biến động lấy theo GIÁ (chắc chắn), change_rate chỉ để hiển thị.
        $old = (float) $r['old_price'];
        $new = (float) $r['new_price'];
        $out[] = [
            'id'          => (int) $r['id'],
            'kind'        => $isMaterial ? 'material' : 'product',
            'item_id'     => $isMaterial ? (int) $r['material_id'] : (int) $r['product_id'],
            'name'        => $name,
            'unit'        => (string) ($isMaterial ? $r['material_unit'] : $r['product_unit']),
            'old_price'   => $old,
            'new_price'   => $new,
            'change_rate' => (float) $r['change_rate'],
            'is_up'       => $new > $old,
            'date_label'  => date('d/m/Y', strtotime($r['created_at'])),
            'date_iso'    => date('Y-m-d', strtotime($r['created_at'])),
        ];
    }
    return [
        'rows' => $out, 'page' => $page, 'per_page' => $per_page,
        'total' => $total, 'total_pages' => max(1, (int) ceil($total / $per_page)),
    ];
}

function rp_dd_dashboard_bootstrap()
{
    rp_dd_ensure_tables();
    $today  = date('Y-m-d');
    $branch = rp_dd_branch_rows('chua', 200);
    return [
        'output'          => rp_dd_output_block(),
        'imports'         => ['summary' => rp_dd_imports_month_summary(), 'recent' => rp_dd_imports_recent(1, 3)],
        // 'recent' (mini-list) đã gỡ khỏi card Xuất kho, thay bằng chart — chỉ còn cần summary + series.
        'exports'         => ['summary' => rp_dd_exports_month_total(), 'series' => rp_dd_exports_series_7m(), 'series_qty' => rp_dd_exports_qty_series_7m(), 'axis' => rp_dd_get_export_axis_setting(), 'today_by_customer' => rp_dd_exports_today_by_customer()],
        'production_day'  => ['date' => $today, 'label' => rp_dd_production_day_label($today), 'rows' => rp_dd_production_day_detail($today)],
        'material_orders' => rp_dd_pending_material_orders(1, RP_DD_MATERIAL_ORDERS_PER_PAGE),
        'branch_orders'   => array_slice($branch, 0, 4),   // khối trên máy tính chỉ có chỗ cho 4 đơn
        'branch_waiting'  => $branch,
        'fund'            => ['balance' => rp_dd_fund_balance(), 'recent' => rp_dd_fund_recent(1, 3)],
        'stock_watch'     => rp_dd_stock_watch(),
        'price_changes'   => rp_dd_price_changes(1, RP_DD_PRICE_CHANGES_PER_PAGE),
        'logo_caption'    => rp_dd_get_logo_caption(),
        'attendance_today'=> rp_dd_attendance_today(),
    ];
}

/** Số liệu của bản điện thoại (daily_dashboard_mobile.js): nhúng sẵn trong trang, và là câu trả lời của "Lấy số mới nhất". $d = rp_dd_dashboard_bootstrap(). */
function rp_dd_phone_state(array $d)
{
    $day = $d['production_day'];
    return [
        'now'     => date('Y-m-d H:i'),
        'edit'    => permission_user_can_edit('report', 'report', 'daily_dashboard'),
        // Nút sang màn khác chỉ hiện khi người đó vào được màn ấy.
        'open'    => [
            'formula' => pf_can_view('production_formula', 'production_formula', 'production_formula'),
            'order'   => pf_can_view('order_material', 'order_material', 'order_material'),
            'branch'  => pf_can_view('order_management', 'order_management', 'branch_orders'),
        ],
        'absent'  => $d['attendance_today'],
        'day'     => ['date' => $day['date'], 'rows' => $day['rows'], 'last' => $day['rows'] ? null : rp_dd_production_last($day['date'])],
        'output'  => $d['output'],
        'exports' => $d['exports'],
        'imports' => $d['imports']['summary'],
        'orders'  => rp_dd_pending_material_orders(1, 500)['rows'],
        'branch'  => array_map('rp_dd_branch_json', $d['branch_waiting']),
        'fund'    => rp_dd_fund_sums(),
        'watch'   => $d['stock_watch'] + ['hidden' => count(rp_dd_sw_hidden_ids('product')) + count(rp_dd_sw_hidden_ids('material'))],
        'rises'   => rp_dd_price_rises(),
        'customers' => array_map(static fn($c) => ['id' => (int) $c['id'], 'label' => (string) $c['label']],
            db_fetch_array("SELECT id, COALESCE(NULLIF(short_name, ''), name) AS label FROM customers ORDER BY label") ?: []),
    ];
}

/* =====================================================================
 *  PHÂN TÍCH DANH MỤC SẢN PHẨM (category_analysis) — chỉ đọc.
 *  Prefix hàm: rp_cat_*.
 * =====================================================================*/

/**
 * Các dòng xuất kho bán hàng, gộp theo (ngày, khách, sản phẩm).
 *
 * Nguồn ưu tiên giống khối "Xuất kho" của daily_dashboard: stock_exports (type_export='sales_issue')
 * giữ đủ từng dòng phiếu; sales_inventory_issue_data chỉ dùng cho (khách, ngày) KHÔNG có trong
 * stock_exports (dữ liệu 2025). Không cộng thẳng sales_inventory_issue_data vì bảng đó 1 dòng /
 * (hàng, khách, ngày), phiếu trùng sản phẩm bị ghi đè nên thiếu tiền — xem
 * rp_dd_exports_real_value_for_month().
 *
 * product_id = 0: dòng bán nguyên liệu / bao bì, không thuộc danh mục sản phẩm nào.
 * @return array [[số ngày từ 1970-01-01, customer_id, product_id, số lượng, giá trị], ...]
 */
function rp_cat_sales_rows()
{
    $rows = db_fetch_array(
        "SELECT TO_DAYS(t.d) - 719528 AS dn, t.cid, t.pid, SUM(t.q) AS q, SUM(t.a) AS a
         FROM (
             SELECT DATE(e.created_at) AS d, COALESCE(e.customer_id, 0) AS cid, COALESCE(e.product_id, 0) AS pid,
                    e.quantity AS q, e.total_amount AS a
             FROM stock_exports e
             WHERE e.type_export = 'sales_issue'
             UNION ALL
             SELECT DATE(s.created_at), COALESCE(s.customer_id, 0), COALESCE(s.product_id, 0), s.quantity, s.amount
             FROM sales_inventory_issue_data s
             LEFT JOIN (
                 SELECT DISTINCT DATE(created_at) AS d, COALESCE(customer_id, 0) AS cid
                 FROM stock_exports WHERE type_export = 'sales_issue'
             ) x ON x.d = DATE(s.created_at) AND x.cid = COALESCE(s.customer_id, 0)
             WHERE x.d IS NULL
         ) t
         WHERE t.d IS NOT NULL
         GROUP BY t.d, t.cid, t.pid
         ORDER BY t.d, t.cid, t.pid"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [(int) $r['dn'], (int) $r['cid'], (int) $r['pid'], round((float) $r['q'], 2), round((float) $r['a'])];
    }
    return $out;
}

/** Khách có màu nhận diện thứ cấp khác đen -> trả '#rrggbb'; đen / trống / sai định dạng -> '' (nhóm "Khác"). */
function rp_cat_customer_color($hex)
{
    $hex = strtolower(trim((string) $hex));
    if (!preg_match('/^#[0-9a-f]{6}$/', $hex) || $hex === '#000000') return '';
    return $hex;
}

/** Toàn bộ dữ liệu của trang; lọc theo kỳ / nhóm làm ở trình duyệt nên đổi kỳ không phải tải lại. */
function rp_cat_bootstrap()
{
    $rows = rp_cat_sales_rows();
    $used = [];
    foreach ($rows as $r) $used[$r[2]] = true;

    $cats = [];
    foreach (db_fetch_array("SELECT id, category_name FROM product_categories ORDER BY id") ?: [] as $c) {
        $name = mb_strtolower(trim((string) $c['category_name']), 'UTF-8');
        $cats[] = [
            'id'   => (int) $c['id'],
            'name' => mb_strtoupper(mb_substr($name, 0, 1, 'UTF-8'), 'UTF-8') . mb_substr($name, 1, null, 'UTF-8'),
        ];
    }

    $products = [];
    foreach (db_fetch_array(
        "SELECT id, category_id, unit, COALESCE(NULLIF(common_product_name, ''), product_name) AS name FROM products"
    ) ?: [] as $p) {
        if (!isset($used[(int) $p['id']])) continue;
        $products[(int) $p['id']] = [(string) $p['name'], (int) $p['category_id'], (string) $p['unit']];
    }

    $customers = [];
    foreach (db_fetch_array("SELECT id, name, short_name, secondary_color FROM customers ORDER BY id") ?: [] as $c) {
        $customers[(int) $c['id']] = [
            trim((string) $c['short_name']) !== '' ? (string) $c['short_name'] : (string) $c['name'],
            rp_cat_customer_color($c['secondary_color']),
        ];
    }

    return [
        'today'      => date('Y-m-d'),
        'categories' => $cats,
        'products'   => (object) $products,
        'customers'  => (object) $customers,
        'rows'       => $rows,
    ];
}
