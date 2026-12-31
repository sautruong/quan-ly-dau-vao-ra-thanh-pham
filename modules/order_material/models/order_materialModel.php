<?php
/**
 * =====================================================================
 *  Đặt hàng NVL (order_material) — Model
 * =====================================================================
 *  Bảng dùng:
 *   - suppliers                          : nhà cung cấp (search + info)
 *   - material_information               : NVL (supplier_id, common_material_name)
 *   - material_supplier_map              : NVL <-> NCC (nhiều NCC / 1 NVL)
 *   - material_inventory                 : tồn NVL hiện tại
 *   - material_min_stock_settings        : định mức tồn tối thiểu + cảnh báo
 *   - raw_material_production_issue_data : NVL xuất cho sản xuất (định mức dùng)
 *   - finished_product_production_data   : thành phẩm tạo ra
 *   - finished_goods_inventory           : tồn thành phẩm
 *   - sales_inventory_issue_data         : xuất kho bán hàng
 *   - product_materials                  : công thức (định mức BOM)
 *   - stock_imports                      : lần nhập kho NVL gần đây
 *   - material_purchase_orders           : đơn đặt hàng NVL (lưu/nhận/xóa)
 *   - om_material_hidden_supplier        : NVL tạm ẩn khỏi danh sách 1 NCC
 *   - app_settings                       : tiêu đề phiếu + tên người ký
 *
 *  Prefix hàm: om_*.
 */

/* ============================================================
 *  Khởi tạo bảng (idempotent)
 * ============================================================ */
function om_ensure_tables()
{
    static $done = false;
    if ($done) return;
    $done = true;

    db_query("CREATE TABLE IF NOT EXISTS material_min_stock_settings (
        material_id  INT           NOT NULL PRIMARY KEY,
        min_quantity DECIMAL(15,3) NOT NULL DEFAULT 0,
        lead_days    INT           NOT NULL DEFAULT 0,
        usage_window VARCHAR(10)   NOT NULL DEFAULT 'none',
        updated_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    db_query("CREATE TABLE IF NOT EXISTS material_purchase_orders (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        user_id       INT          DEFAULT NULL,
        supplier_id   INT          DEFAULT NULL,
        supplier_name VARCHAR(255) DEFAULT NULL,
        order_items   LONGTEXT     DEFAULT NULL,
        note          TEXT         DEFAULT NULL,
        status        VARCHAR(20)  NOT NULL DEFAULT 'new',
        received      TINYINT(1)   NOT NULL DEFAULT 0,
        received_at   DATETIME     DEFAULT NULL,
        hidden        TINYINT(1)   NOT NULL DEFAULT 0,
        created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_supplier (supplier_id),
        KEY idx_created  (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    // Snapshot giá trị lúc tự động xác nhận "Đã nhận" (khớp phiếu ở inventory_receiving) — dùng để
    // daily_dashboard hiển thị so sánh dự kiến/thực nhận mà không bị trôi theo giá NVL cập nhật sau đó.
    db_query("ALTER TABLE material_purchase_orders ADD COLUMN IF NOT EXISTS expected_value_snapshot DECIMAL(15,2) DEFAULT NULL AFTER received_at");
    db_query("ALTER TABLE material_purchase_orders ADD COLUMN IF NOT EXISTS actual_value_snapshot   DECIMAL(15,2) DEFAULT NULL AFTER expected_value_snapshot");
    // Phiếu nhập (stock_import_invoices.id) đã tự xác nhận "Đã nhận" cho đơn này — để khi user SỬA phiếu
    // sau đó (đổi giá/số lượng) còn biết đơn nào phải chốt lại actual_value_snapshot (om_resync_received_orders).
    db_query("ALTER TABLE material_purchase_orders ADD COLUMN IF NOT EXISTS receipt_invoice_id INT DEFAULT NULL AFTER actual_value_snapshot");

    db_query("CREATE TABLE IF NOT EXISTS app_settings (
        setting_key   VARCHAR(100) NOT NULL PRIMARY KEY,
        setting_value TEXT DEFAULT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    // "Tạm ẩn" NVL khỏi danh sách của 1 NCC (không xóa dữ liệu — chỉ ẩn/hiện lại khi search).
    // Khóa theo CẶP (material_id, supplier_id) vì 1 NVL có thể gắn nhiều NCC (material_supplier_map).
    db_query("CREATE TABLE IF NOT EXISTS om_material_hidden_supplier (
        material_id INT      NOT NULL,
        supplier_id INT      NOT NULL,
        hidden_at   DATETIME NOT NULL,
        PRIMARY KEY (material_id, supplier_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    // Cột địa chỉ NCC (có thể đã được module công nợ NCC thêm trước đó).
    db_query("ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS address VARCHAR(255) DEFAULT NULL");
}

/** Đăng ký view vào menu "SẢN XUẤT" (idempotent — chạy ở trang chính). */
function om_ensure_view_registered()
{
    if (db_num_rows("SHOW TABLES LIKE 'tbl_views'") <= 0) return;
    db_query("INSERT IGNORE INTO tbl_views (module, controller, action, label, group_label, sort)
              VALUES ('order_material','order_material','order_material','Đặt hàng NVL','SẢN XUẤT', 45)");
}

/* ============================================================
 *  Helpers
 * ============================================================ */

/** Tên hiển thị NVL: lấy theo TÊN PHỔ THÔNG (material_name), fallback tên thường gọi. */
function om_display_name($row)
{
    $m = trim((string) ($row['material_name'] ?? ''));
    return $m !== '' ? $m : (string) ($row['common_material_name'] ?? '');
}

/** Số ngày tương ứng "Thời gian dùng". 0 = không xét thời gian. */
function om_window_days($code)
{
    switch ((string) $code) {
        case '1m': return 30;
        case '3m': return 90;
        case '6m': return 180;
        case '1y': return 365;
        default:   return 0; // none
    }
}

/* ============================================================
 *  app_settings (tiêu đề phiếu + tên người ký) — sửa 1 lần dùng nhiều lần
 * ============================================================ */
function om_get_setting($key, $default = '')
{
    om_ensure_tables();
    $k = escape_string((string) $key);
    $row = db_fetch_row("SELECT setting_value FROM app_settings WHERE setting_key = '$k' LIMIT 1");
    if (!$row || $row['setting_value'] === null) return $default;
    return $row['setting_value'];
}

function om_set_setting($key, $value)
{
    om_ensure_tables();
    $k = (string) $key;
    if ($k === '') return false;
    $ke = escape_string($k);
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = '$ke'") > 0;
    if ($exists) {
        db_update('app_settings', ['setting_value' => (string) $value], "setting_key = '$ke'");
    } else {
        db_insert('app_settings', ['setting_key' => $k, 'setting_value' => (string) $value]);
    }
    return true;
}

/** Toàn bộ thông tin cố định của phiếu đặt hàng (có default). */
function om_doc_settings()
{
    // Danh mục chức danh ký (có thể thêm/sửa/xóa).
    $roles_raw = om_get_setting('order_material.sign_roles', '');
    $roles = $roles_raw !== '' ? json_decode($roles_raw, true) : null;
    if (!is_array($roles) || empty($roles)) {
        $roles = ['Giám đốc', 'Kế toán trưởng', 'Thủ kho', 'Người lên đơn'];
    }

    // Các cụm chữ ký đang hiển thị (đã chọn) — [{role, name}].
    $signs_raw = om_get_setting('order_material.signs', '');
    $signs = $signs_raw !== '' ? json_decode($signs_raw, true) : null;
    if (!is_array($signs)) {
        // Seed lần đầu từ 3 người ký cũ (tương thích ngược).
        $signs = [
            ['role' => 'Người lên đơn',  'name' => om_get_setting('order_material.signer_orderer', '')],
            ['role' => 'Thủ kho',        'name' => om_get_setting('order_material.signer_warehouse', '')],
            ['role' => 'Kế toán trưởng', 'name' => om_get_setting('order_material.signer_accountant', '')],
        ];
    }

    return [
        'company_name'      => om_get_setting('order_material.company_name', 'VUA AN TOÀN'),
        'company_enname'    => om_get_setting('order_material.company_enname', 'SAFE KING Co,.LTD'),
        'company_address'   => om_get_setting('order_material.company_address', '1/13Z Ấp Tiền Lân, Xã Bà Điểm, TP Hồ Chí Minh, Việt Nam'),
        'company_phone'     => om_get_setting('order_material.company_phone', ''),
        'company_email'     => om_get_setting('order_material.company_email', ''),
        'signer_orderer'    => om_get_setting('order_material.signer_orderer', ''),
        'signer_warehouse'  => om_get_setting('order_material.signer_warehouse', ''),
        'signer_accountant' => om_get_setting('order_material.signer_accountant', ''),
        'sign_roles'        => array_values(array_filter(array_map('strval', $roles))),
        'signs'             => $signs,
    ];
}

/* ============================================================
 *  Nhà cung cấp (search dropdown + info)
 * ============================================================ */
function om_search_suppliers($keyword)
{
    $kw = trim((string) $keyword);
    $k  = escape_string($kw);
    $where = $kw === '' ? '' : "WHERE supplier_name LIKE '%$k%'";
    // Không có từ khóa = nút mũi tên "xổ danh sách" -> trả về ĐẦY ĐỦ NCC; có từ khóa thì chỉ gợi ý 15 dòng.
    $limit = $kw === '' ? '' : 'LIMIT 15';
    $sql = "SELECT id, supplier_name, phone_number, email, website, address
            FROM suppliers
            $where
            ORDER BY supplier_name ASC
            $limit";
    $rows = db_fetch_array($sql) ?: [];
    foreach ($rows as &$r) $r['id'] = (int) $r['id'];
    unset($r);
    return $rows;
}

function om_supplier_info($supplier_id)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return null;
    $row = db_fetch_row("SELECT * FROM suppliers WHERE id = $sid LIMIT 1");
    if ($row) $row['id'] = (int) $row['id'];
    return $row;
}

/** Cập nhật thông tin NCC (sửa ngay trong modal -> ghi DB). */
function om_update_supplier($supplier_id, $data)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return false;
    $allow = ['supplier_name', 'phone_number', 'email', 'website', 'address'];
    $set = [];
    foreach ($allow as $f) {
        if (array_key_exists($f, $data)) $set[$f] = (string) $data[$f];
    }
    if (empty($set)) return false;
    db_update('suppliers', $set, "id = $sid");
    return true;
}

/* ============================================================
 *  Danh sách NVL của 1 nhà cung cấp (+ tồn + cảnh báo nên đặt + SL đặt gần nhất)
 * ============================================================ */
function om_supplier_materials($supplier_id)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return [];

    // NVL gắn trực tiếp (supplier_id) HOẶC qua bảng map nhiều NCC — trừ NVL đang "tạm ẩn" với ĐÚNG NCC này.
    $sql = "SELECT mi.id, mi.material_name, mi.common_material_name,
                   COALESCE(NULLIF(mi.unit,''),'') AS unit,
                   COALESCE(inv.quantity,0) AS stock,
                   mss.min_quantity, mss.lead_days, mss.usage_window
            FROM material_information mi
            LEFT JOIN material_inventory inv ON inv.material_id = mi.id
            LEFT JOIN material_min_stock_settings mss ON mss.material_id = mi.id
            WHERE (mi.supplier_id = $sid
               OR EXISTS (SELECT 1 FROM material_supplier_map msm
                          WHERE msm.material_id = mi.id AND msm.supplier_id = $sid))
              AND NOT EXISTS (SELECT 1 FROM om_material_hidden_supplier h
                               WHERE h.material_id = mi.id AND h.supplier_id = $sid)
            ORDER BY mi.material_name ASC";
    $rows = db_fetch_array($sql) ?: [];

    $lastQty = om_last_order_qty_map($sid);

    $out = [];
    foreach ($rows as $r) {
        $mid   = (int) $r['id'];
        $stock = (float) $r['stock'];
        $hasSetting = $r['min_quantity'] !== null;
        $min   = $hasSetting ? (float) $r['min_quantity'] : 0.0;
        $win   = $hasSetting ? (string) $r['usage_window'] : 'none';

        // Cảnh báo nên đặt: tồn < định mức tối thiểu (đã thiết lập) VÀ
        // trong "Thời gian dùng" có dùng NVL này (none = bỏ qua điều kiện thời gian).
        $warn = false;
        if ($hasSetting && $stock < $min) {
            $days = om_window_days($win);
            $warn = ($days === 0) ? true : om_material_used_within($mid, $days);
        }

        $commonName = trim((string) ($r['common_material_name'] ?? ''));
        $out[] = [
            'id'           => $mid,
            'display_name' => om_display_name($r),
            'common_name'  => $commonName !== '' ? $commonName : (string) $r['material_name'],
            'unit'         => $r['unit'],
            'stock'        => $stock,
            'has_setting'  => $hasSetting,
            'min_quantity' => $min,
            'usage_window' => $win,
            'lead_days'    => $hasSetting ? (int) $r['lead_days'] : 0,
            'warn'         => $warn,
            'last_qty'     => isset($lastQty[$mid]) ? (float) $lastQty[$mid] : 0.0,
        ];
    }
    return $out;
}

/* ============================================================
 *  "Tạm ẩn" NVL khỏi danh sách của 1 NCC (theo cặp material_id + supplier_id)
 * ============================================================ */

function om_hide_material($material_id, $supplier_id)
{
    om_ensure_tables();
    $mid = (int) $material_id;
    $sid = (int) $supplier_id;
    if ($mid <= 0 || $sid <= 0) return false;
    $exists = db_num_rows(
        "SELECT 1 FROM om_material_hidden_supplier WHERE material_id = $mid AND supplier_id = $sid"
    ) > 0;
    if (!$exists) {
        db_insert('om_material_hidden_supplier', [
            'material_id' => $mid,
            'supplier_id' => $sid,
            'hidden_at'   => date('Y-m-d H:i:s'),
        ]);
    }
    return true;
}

function om_unhide_material($material_id, $supplier_id)
{
    om_ensure_tables();
    $mid = (int) $material_id;
    $sid = (int) $supplier_id;
    if ($mid <= 0 || $sid <= 0) return false;
    db_delete('om_material_hidden_supplier', "material_id = $mid AND supplier_id = $sid");
    return true;
}

/** Danh sách NVL đang "tạm ẩn" của 1 NCC — cho khối "Thành phần tạm ẩn". */
function om_hidden_materials($supplier_id)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return [];
    $rows = db_fetch_array(
        "SELECT mi.id, mi.material_name, mi.common_material_name, h.hidden_at
         FROM om_material_hidden_supplier h
         JOIN material_information mi ON mi.id = h.material_id
         WHERE h.supplier_id = $sid
         ORDER BY h.hidden_at DESC"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id'           => (int) $r['id'],
            'display_name' => om_display_name($r),
        ];
    }
    return $out;
}

/** NVL có được xuất cho sản xuất trong $days ngày qua không. */
function om_material_used_within($material_id, $days)
{
    $mid = (int) $material_id;
    $d   = (int) $days;
    if ($mid <= 0 || $d <= 0) return false;
    $row = db_fetch_row(
        "SELECT COALESCE(SUM(quantity),0) AS q
         FROM raw_material_production_issue_data
         WHERE material_id = $mid AND created_at >= (NOW() - INTERVAL $d DAY)"
    );
    return $row && (float) $row['q'] > 0;
}

/** Map material_id => số lượng đặt gần nhất (từ các đơn của NCC này). */
function om_last_order_qty_map($supplier_id)
{
    $sid = (int) $supplier_id;
    if ($sid <= 0) return [];
    $rows = db_fetch_array(
        "SELECT order_items FROM material_purchase_orders
         WHERE supplier_id = $sid AND hidden = 0
         ORDER BY created_at DESC, id DESC
         LIMIT 30"
    ) ?: [];
    $map = [];
    foreach ($rows as $r) {
        $items = json_decode((string) $r['order_items'], true);
        if (!is_array($items)) continue;
        foreach ($items as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            if ($mid <= 0 || isset($map[$mid])) continue; // đơn mới nhất xét trước -> giữ
            if (!empty($it['orig_unit']) && empty($it['orig_qty'])) continue; // đặt "4 bao" mà chưa rõ bao nhiêu kg -> không gợi ý theo
            $map[$mid] = om_item_stock_qty($it);
        }
    }
    return $map;
}

/* ============================================================
 *  Thiết lập tồn tối thiểu (modal list NVL của NCC)
 * ============================================================ */
function om_save_min_setting($material_id, $min_quantity, $lead_days, $usage_window)
{
    om_ensure_tables();
    $mid = (int) $material_id;
    if ($mid <= 0) return false;
    $valid = ['1m', '3m', '6m', '1y', 'none'];
    $win = in_array($usage_window, $valid, true) ? $usage_window : 'none';
    $data = [
        'min_quantity' => (float) $min_quantity,
        'lead_days'    => (int) $lead_days,
        'usage_window' => $win,
    ];
    $exists = db_num_rows("SELECT 1 FROM material_min_stock_settings WHERE material_id = $mid") > 0;
    if ($exists) {
        db_update('material_min_stock_settings', $data, "material_id = $mid");
    } else {
        $data['material_id'] = $mid;
        db_insert('material_min_stock_settings', $data);
    }
    return true;
}

/** Bỏ thiết lập tồn tối thiểu của 1 NVL: từ đó không cảnh báo nên đặt. */
function om_clear_min_setting($material_id)
{
    om_ensure_tables();
    db_delete('material_min_stock_settings', 'material_id = ' . (int) $material_id);
}

/* ============================================================
 *  Phân tích NVL (modal khi click tên NVL)
 * ============================================================ */
function om_material_usage_sum($material_id, $days)
{
    $mid = (int) $material_id;
    $d   = (int) $days;
    $row = db_fetch_row(
        "SELECT COALESCE(SUM(quantity),0) AS q
         FROM raw_material_production_issue_data
         WHERE material_id = $mid AND created_at >= (NOW() - INTERVAL $d DAY)"
    );
    return $row ? (float) $row['q'] : 0.0;
}

function om_product_sales_sum($product_id, $days)
{
    $pid = (int) $product_id;
    $d   = (int) $days;
    $row = db_fetch_row(
        "SELECT COALESCE(SUM(quantity),0) AS q
         FROM sales_inventory_issue_data
         WHERE product_id = $pid AND created_at >= (NOW() - INTERVAL $d DAY)"
    );
    return $row ? (float) $row['q'] : 0.0;
}

function om_material_analysis($material_id)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return null;

    $mat = db_fetch_row(
        "SELECT mi.id, mi.material_name, mi.common_material_name,
                COALESCE(NULLIF(mi.unit,''),'') AS unit,
                COALESCE(inv.quantity,0) AS stock
         FROM material_information mi
         LEFT JOIN material_inventory inv ON inv.material_id = mi.id
         WHERE mi.id = $mid LIMIT 1"
    );
    if (!$mat) return null;

    // Lần nhập kho NVL gần đây nhất.
    $last_import = db_fetch_row(
        "SELECT created_at, quantity FROM stock_imports
         WHERE material_id = $mid AND type_import = 'row_material_receiving'
         ORDER BY created_at DESC, id DESC LIMIT 1"
    );

    // Danh sách sản phẩm dùng NVL này.
    $prodRows = db_fetch_array(
        "SELECT pm.product_id, p.product_name, COALESCE(NULLIF(p.unit,''),'') AS unit,
                pm.quantity_required AS bom_norm,
                COALESCE(fgi.quantity,0) AS stock
         FROM product_materials pm
         JOIN products p ON p.id = pm.product_id
         LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
         WHERE pm.material_id = $mid
         ORDER BY p.product_name ASC"
    ) ?: [];

    $products = [];
    foreach ($prodRows as $pr) {
        $pid = (int) $pr['product_id'];

        // Thành phẩm: số SP tạo ra của lần sản xuất gần nhất.
        $prodOut = db_fetch_row(
            "SELECT quantity FROM finished_product_production_data
             WHERE product_id = $pid
             ORDER BY created_at DESC, id DESC LIMIT 1"
        );

        $products[] = [
            'product_id'  => $pid,
            'name'        => (string) $pr['product_name'],
            'unit'        => (string) $pr['unit'],
            'bom_norm'    => (float) $pr['bom_norm'],
            'produced'    => $prodOut ? (float) $prodOut['quantity'] : 0.0,
            'stock'       => (float) $pr['stock'],
            'sale_1m'     => om_product_sales_sum($pid, 30),
            'sale_3m'     => om_product_sales_sum($pid, 90),
            'sale_6m'     => om_product_sales_sum($pid, 180),
        ];
    }

    return [
        'material_id'  => $mid,
        'display_name' => om_display_name($mat),
        'unit'         => (string) $mat['unit'],
        'stock'        => (float) $mat['stock'],
        'use_1m'       => om_material_usage_sum($mid, 30),
        'use_3m'       => om_material_usage_sum($mid, 90),
        'use_6m'       => om_material_usage_sum($mid, 180),
        'last_import'  => $last_import ? [
            'date' => (string) $last_import['created_at'],
            'qty'  => (float) $last_import['quantity'],
        ] : null,
        'products'     => $products,
    ];
}

/* ============================================================
 *  Đơn đặt hàng — lưu / danh sách / chi tiết / nhận / xóa
 * ============================================================ */
/**
 * Đơn trùng = CÙNG NGÀY (hôm nay) + CÙNG NCC + CÙNG TẬP MẶT HÀNG (material_id).
 * (Bỏ qua số lượng — chỉ xét danh mục mặt hàng.)
 */
function om_find_duplicate_order($supplier_id, $items)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return false;

    $newSet = [];
    foreach ((array) $items as $it) {
        $mid = (int) ($it['material_id'] ?? 0);
        if ($mid > 0) $newSet[$mid] = true;
    }
    if (empty($newSet)) return false;
    $newKeys = array_keys($newSet);
    sort($newKeys);

    $rows = db_fetch_array(
        "SELECT order_items FROM material_purchase_orders
         WHERE supplier_id = $sid AND hidden = 0 AND DATE(created_at) = CURDATE()"
    ) ?: [];
    foreach ($rows as $r) {
        $items2 = json_decode((string) $r['order_items'], true);
        if (!is_array($items2)) continue;
        $set2 = [];
        foreach ($items2 as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            if ($mid > 0) $set2[$mid] = true;
        }
        $keys2 = array_keys($set2);
        sort($keys2);
        if ($keys2 === $newKeys) return true;
    }
    return false;
}

/**
 * Các dòng hàng để lưu vào đơn (bỏ dòng không có số lượng): material_id, name, unit, qty.
 * Đặt theo đơn vị khác đơn vị kho (4 bao = 100 kg) thì lưu thêm orig_unit (kg) và orig_qty (100);
 * chưa rõ 1 bao bao nhiêu kg thì chỉ có orig_unit.
 */
function om_clean_order_items($items)
{
    $clean = [];
    foreach ((array) $items as $it) {
        $qty = (float) ($it['qty'] ?? 0);
        if ($qty <= 0) continue;
        $row = [
            'material_id' => (int) ($it['material_id'] ?? 0),
            'name'        => (string) ($it['name'] ?? ''),
            'unit'        => (string) ($it['unit'] ?? ''),
            'qty'         => $qty,
        ];
        $orig_unit = (string) ($it['orig_unit'] ?? '');
        if ($orig_unit !== '' && $orig_unit !== $row['unit']) {
            $row['orig_unit'] = $orig_unit;
            $orig_qty = (float) ($it['orig_qty'] ?? 0);
            if ($orig_qty > 0) $row['orig_qty'] = $orig_qty;
        }
        $clean[] = $row;
    }
    return $clean;
}

/** Số lượng của 1 dòng hàng tính theo đơn vị kho (chưa rõ quy đổi thì lấy số ghi trên đơn) — nhân với giá mua, gợi ý lần đặt sau. */
function om_item_stock_qty($it)
{
    $orig_qty = (float) ($it['orig_qty'] ?? 0);
    return $orig_qty > 0 ? $orig_qty : (float) ($it['qty'] ?? 0);
}

function om_save_order($supplier_id, $supplier_name, $items, $note, $user_id = 0)
{
    om_ensure_tables();
    $clean = om_clean_order_items($items);
    if (empty($clean)) return 0;

    $data = [
        'user_id'       => (int) $user_id > 0 ? (int) $user_id : null,
        'supplier_id'   => (int) $supplier_id > 0 ? (int) $supplier_id : null,
        'supplier_name' => (string) $supplier_name,
        'order_items'   => json_encode($clean, JSON_UNESCAPED_UNICODE),
        'note'          => (string) $note,
        'status'        => 'new',
    ];
    return (int) db_insert('material_purchase_orders', $data);
}

/** Sửa đơn đã lưu tại chỗ (UPDATE cùng id) — dùng cho nút "Sửa đơn" ở modal Đơn đã lưu,
 *  khác với "Đặt lại" (nạp vào phiếu rồi Lưu đơn tạo ĐƠN MỚI). */
function om_update_order($id, $supplier_id, $supplier_name, $items, $note)
{
    om_ensure_tables();
    $oid = (int) $id;
    if ($oid <= 0) return false;
    $clean = om_clean_order_items($items);
    if (empty($clean)) return false;

    db_update('material_purchase_orders', [
        'supplier_id'   => (int) $supplier_id > 0 ? (int) $supplier_id : null,
        'supplier_name' => (string) $supplier_name,
        'order_items'   => json_encode($clean, JSON_UNESCAPED_UNICODE),
        'note'          => (string) $note,
    ], "id = $oid AND hidden = 0");
    return true;
}

function om_list_orders($limit = 50)
{
    om_ensure_tables();
    $lim = (int) $limit;
    if ($lim <= 0) $lim = 50;
    $rows = db_fetch_array(
        "SELECT id, supplier_id, supplier_name, order_items, note,
                status, received, received_at, created_at
         FROM material_purchase_orders
         WHERE hidden = 0
         ORDER BY created_at DESC, id DESC
         LIMIT $lim"
    ) ?: [];
    foreach ($rows as &$r) {
        $items = json_decode((string) $r['order_items'], true);
        $r['order_items'] = is_array($items) ? $items : [];
        $r['id']          = (int) $r['id'];
        $r['received']    = (int) $r['received'];
        $r['item_count']  = count($r['order_items']);
    }
    unset($r);

    // Giá trị đơn hàng dự kiến = SUM(qty * giá mua gồm chi phí mua hàng) từng mặt hàng.
    $allMids = [];
    foreach ($rows as $r) {
        foreach ($r['order_items'] as $it) $allMids[] = (int) ($it['material_id'] ?? 0);
    }
    $priceMap = om_material_price_map($allMids);
    foreach ($rows as &$r) {
        $total = 0.0;
        foreach ($r['order_items'] as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            $total += om_item_stock_qty($it) * ($priceMap[$mid] ?? 0.0);
        }
        $r['total_value'] = $total;
    }
    unset($r);

    return $rows;
}

/**
 * Giá mua gần nhất (đã gồm chi phí mua hàng) của từng NVL.
 * Ưu tiên dòng GẦN NHẤT có "giá mua gồm CPMH" (bất kể dòng đó có phải dòng mới nhất
 * tuyệt đối hay không — tránh trường hợp dòng mới nhất chỉ cập nhật giá mua thường mà
 * bỏ trống CPMH, khiến bị rơi xuống lấy nhầm giá mua thường dù NVL đã từng có giá CPMH).
 * CHỈ lấy giá mua thường (purchase_price) khi NVL đó CHƯA TỪNG có dòng nào ghi giá gồm
 * CPMH. Chưa có giá nào cả -> 0.
 */
function om_material_price_map(array $material_ids)
{
    $ids = array_unique(array_filter(array_map('intval', $material_ids)));
    $map = [];
    foreach ($ids as $mid) {
        $p = db_fetch_row(
            "SELECT COALESCE(purchase_price_includes_purchase_cost, purchase_price) AS price
             FROM material_purchase_prices
             WHERE material_id = $mid
             ORDER BY (purchase_price_includes_purchase_cost IS NOT NULL) DESC, last_updated_at DESC, id DESC
             LIMIT 1"
        );
        $map[$mid] = $p && $p['price'] !== null ? (float) $p['price'] : 0.0;
    }
    return $map;
}

function om_get_order($id)
{
    om_ensure_tables();
    $oid = (int) $id;
    if ($oid <= 0) return null;
    $row = db_fetch_row(
        "SELECT id, supplier_id, supplier_name, order_items, note,
                status, received, received_at, created_at
         FROM material_purchase_orders WHERE id = $oid AND hidden = 0 LIMIT 1"
    );
    if (!$row) return null;
    $items = json_decode((string) $row['order_items'], true);
    $row['order_items'] = is_array($items) ? $items : [];
    $row['id']          = (int) $row['id'];
    $row['received']    = (int) $row['received'];
    return $row;
}

/**
 * $expected_value/$actual_value: snapshot giá trị dự kiến (lúc đặt) và giá trị nhập kho thực
 * (lúc ghi phiếu ở inventory_receiving) — chỉ có khi tự động xác nhận qua khớp phiếu
 * (xem om_match_order_for_receipt()); bỏ trống (null) khi user tự tay bật/tắt "Đã nhận" ở
 * module order_material — khi đó không có gì để snapshot, và tắt "Đã nhận" luôn xóa snapshot cũ.
 * $receipt_invoice_id: id phiếu nhập đã khớp đơn (chỉ truyền khi tự xác nhận qua phiếu) — lưu lại để
 * sửa phiếu sau đó còn chốt lại được giá thực nhận (om_resync_received_orders()).
 */
function om_set_received($id, $received, $expected_value = null, $actual_value = null, $receipt_invoice_id = null)
{
    om_ensure_tables();
    $oid = (int) $id;
    if ($oid <= 0) return false;
    $rc = $received ? 1 : 0;
    db_update('material_purchase_orders', [
        'received'                => $rc,
        'status'                  => $rc ? 'received' : 'new',
        'received_at'             => $rc ? db_fetch_row('SELECT NOW() AS t')['t'] : null,   // giờ của CSDL như created_at: date() của PHP theo php.ini, có máy lệch mấy tiếng
        'expected_value_snapshot' => ($rc && $expected_value !== null) ? (float) $expected_value : null,
        'actual_value_snapshot'   => ($rc && $actual_value !== null) ? (float) $actual_value : null,
        'receipt_invoice_id'      => ($rc && (int) $receipt_invoice_id > 0) ? (int) $receipt_invoice_id : null,
    ], "id = $oid");
    return true;
}

/** Phiếu nhập bị xóa: các đơn mà phiếu đó đã tự xác nhận "Đã nhận" trở lại chưa nhận. Trả số đơn. */
function om_unreceive_by_invoice($invoice_id)
{
    om_ensure_tables();
    $iid = (int) $invoice_id;
    if ($iid <= 0) return 0;
    $rows = db_fetch_array("SELECT id FROM material_purchase_orders WHERE receipt_invoice_id = $iid") ?: [];
    foreach ($rows as $r) om_set_received((int) $r['id'], false);
    return count($rows);
}

/**
 * Gọi SAU KHI user SỬA 1 phiếu nhập (ir_edit_batch): chốt lại actual_value_snapshot của các đơn đã được
 * phiếu này tự xác nhận "Đã nhận", theo nội dung phiếu MỚI. Không có bước này thì giá thực nhận kẹt ở
 * số lúc ghi phiếu lần đầu -> sửa giá nhập cho đúng thực tế mà daily_dashboard vẫn báo "khớp", không gạch giá.
 *
 * Cách tính giống lúc khớp ban đầu (om_match_orders_for_receipt): tiền thực nhập = Σ qty × giá gồm thuế
 * của các dòng phiếu thuộc bộ NVL của (các) đơn đã gắn với phiếu; chia cho từng đơn theo tỉ lệ giá trị dự kiến
 * đã chốt, phần dư dồn vào đơn cuối để tổng không lệch. expected_value_snapshot GIỮ NGUYÊN (giá lúc đặt).
 * Dòng phiếu thêm mới KHÔNG thuộc NVL của đơn nào thì không tính vào giá trị thực nhận của đơn.
 *
 * $receipt_lines: như ir_extract_material_lines() — [ ['material_id'=>, 'qty'=>, 'price_incl'=>], ... ].
 * Trả về danh sách [ ['order_id','expected_value','actual_value'], ... ] đã cập nhật (rỗng nếu không có đơn gắn).
 */
function om_resync_received_orders($invoice_id, array $receipt_lines)
{
    om_ensure_tables();
    $iid = (int) $invoice_id;
    if ($iid <= 0) return [];

    $rows = db_fetch_array(
        "SELECT id, order_items, expected_value_snapshot
         FROM material_purchase_orders
         WHERE receipt_invoice_id = $iid AND received = 1 AND hidden = 0
           AND expected_value_snapshot IS NOT NULL
         ORDER BY created_at ASC, id ASC"
    ) ?: [];
    if (empty($rows)) return [];

    // Bộ NVL thuộc các đơn gắn với phiếu này.
    $mids = [];
    foreach ($rows as $r) {
        $items = json_decode((string) $r['order_items'], true);
        foreach ((array) $items as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            if ($mid > 0) $mids[$mid] = true;
        }
    }
    $actualTotal = 0.0;
    foreach ($receipt_lines as $l) {
        if (!isset($mids[(int) ($l['material_id'] ?? 0)])) continue;
        $actualTotal += (float) ($l['qty'] ?? 0) * (float) ($l['price_incl'] ?? 0);
    }
    // Phiếu sau khi sửa không còn dòng nào của các đơn này -> không có cơ sở để chốt lại, giữ nguyên.
    if ($actualTotal <= 0) return [];

    $totalExpected = 0.0;
    foreach ($rows as $r) $totalExpected += (float) $r['expected_value_snapshot'];

    $out       = [];
    $allocated = 0.0;
    $k         = count($rows);
    foreach ($rows as $n => $r) {
        $exp = (float) $r['expected_value_snapshot'];
        if ($n === $k - 1) {
            $actual = round($actualTotal - $allocated, 2);
        } else {
            $actual = $totalExpected > 0
                ? round($actualTotal * $exp / $totalExpected, 2)
                : round($actualTotal / $k, 2);
            $allocated += $actual;
        }
        db_update('material_purchase_orders', ['actual_value_snapshot' => $actual], 'id = ' . (int) $r['id']);
        $out[] = ['order_id' => (int) $r['id'], 'expected_value' => round($exp, 2), 'actual_value' => $actual];
    }
    return $out;
}

function om_delete_order($id)
{
    om_ensure_tables();
    $oid = (int) $id;
    if ($oid <= 0) return false;
    db_update('material_purchase_orders', ['hidden' => 1], "id = $oid");
    return true;
}

/* ============================================================
 *  Khớp đơn đã lưu <-> phiếu nhập kho thực tế (gọi từ module inventory_receiving)
 * ============================================================ */

/**
 * Tìm đơn đã lưu (chưa nhận, cùng NCC) có ĐÚNG BỘ NVL trùng với $material_ids
 * (số lượng không cần khớp). Nhiều đơn cùng khớp -> chọn đơn tạo sớm nhất (FIFO).
 */
function om_find_matching_order($supplier_id, array $material_ids)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return null;

    $set = array_values(array_unique(array_filter(array_map('intval', $material_ids))));
    if (empty($set)) return null;
    sort($set);

    $rows = db_fetch_array(
        "SELECT id, supplier_id, supplier_name, order_items, note,
                status, received, received_at, created_at
         FROM material_purchase_orders
         WHERE supplier_id = $sid AND hidden = 0 AND received = 0
         ORDER BY created_at ASC, id ASC"
    ) ?: [];

    foreach ($rows as $r) {
        $items = json_decode((string) $r['order_items'], true);
        if (!is_array($items) || empty($items)) continue;
        $oSet = [];
        foreach ($items as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            if ($mid > 0) $oSet[$mid] = true;
        }
        $oKeys = array_keys($oSet);
        sort($oKeys);
        if ($oKeys === $set) {
            $r['order_items'] = $items;
            $r['id']          = (int) $r['id'];
            return $r;
        }
    }
    return null;
}

/**
 * Gọi khi CHUẨN BỊ ghi 1 phiếu nhập NVL, TRƯỚC khi phiếu đó ghi đè
 * material_purchase_prices (để "giá trị dự kiến" còn lấy được giá cũ). Chỉ ĐỌC —
 * không ghi gì. Nếu đúng bộ NVL của phiếu khớp với 1 đơn đã lưu (cùng NCC, chưa
 * nhận) -> trả về so sánh giá trị dự kiến (giá trước phiếu này) với giá trị thực
 * nhập (phiếu vừa ghi). Việc đánh dấu "Đã nhận" chỉ nên thực hiện SAU KHI phiếu ghi
 * thành công — gọi om_set_received($result['order_id'], true) lúc đó.
 * $receipt_lines: [ ['material_id'=>, 'qty'=>, 'price_incl'=>], ... ] các dòng NVL của phiếu.
 * Trả về mảng kết quả hoặc null nếu không khớp đơn nào.
 */
function om_match_order_for_receipt($supplier_id, array $receipt_lines)
{
    $matches = om_match_orders_for_receipt($supplier_id, $receipt_lines);
    return $matches ? $matches[0] : null;
}

/**
 * Bản NHIỀU ĐƠN của om_match_order_for_receipt(): 1 phiếu nhập có thể trả cho NHIỀU đơn
 * đã lưu của CÙNG NCC — tình huống thật là user tách 2 (hoặc nhiều) lần đặt nhưng NCC giao
 * gộp 1 lần nên chỉ nhập 1 phiếu chung. Khi đó cả 2 đơn đều phải đóng dấu "ĐÃ NHẬN", và
 * nếu tổng tiền phiếu = tổng giá trị dự kiến các đơn thì KHÔNG được gạch giá (không lệch).
 *
 * Thứ tự ưu tiên chọn tổ hợp đơn (đều phải phủ ĐÚNG bộ NVL của phiếu — không thiếu, không thừa):
 *  1) Tổ hợp có TỔNG dự kiến khớp tiền phiếu (so theo VNĐ làm tròn, giống daily_dashboard);
 *     nhiều tổ hợp cùng khớp thì lấy tổ hợp NHIỀU ĐƠN nhất rồi FIFO. Nhờ (1) mà 2 đơn giống
 *     nhau y hệt không bị đánh dấu oan: phiếu chỉ trả tiền 1 đơn thì chỉ 1 đơn được chọn.
 *  2) Một đơn duy nhất trùng đúng bộ NVL — HÀNH VI CŨ, giữ nguyên cho case đang chạy.
 *  3) Tổ hợp nhiều đơn KHÔNG trùng NVL nhau (đơn tách rõ ràng): vẫn đóng dấu "ĐÃ NHẬN" cho
 *     tất cả, tiền lệch thì card tự gạch giá như thường.
 *
 * Tiền thực nhập được chia cho từng đơn theo TỈ LỆ giá trị dự kiến (phần dư dồn vào đơn cuối
 * để tổng không lệch): tổng khớp thì từng đơn cũng khớp -> không đơn nào bị gạch giá.
 *
 * $receipt_lines: [ ['material_id'=>, 'qty'=>, 'price_incl'=>], ... ]
 * Trả về mảng các match (shape từng phần tử giống om_match_order_for_receipt, thêm group_*),
 * hoặc [] nếu không khớp đơn nào. CHỈ ĐỌC — việc đánh dấu do om_set_received() làm sau.
 */
function om_match_orders_for_receipt($supplier_id, array $receipt_lines)
{
    om_ensure_tables();
    $sid = (int) $supplier_id;
    if ($sid <= 0) return [];

    // Bộ NVL + tổng tiền thực nhập của phiếu.
    $rset = [];
    $actualTotal = 0.0;
    foreach ($receipt_lines as $l) {
        $mid = (int) ($l['material_id'] ?? 0);
        if ($mid <= 0) continue;
        $rset[$mid] = true;
        $actualTotal += (float) ($l['qty'] ?? 0) * (float) ($l['price_incl'] ?? 0);
    }
    if (empty($rset)) return [];

    $rows = db_fetch_array(
        "SELECT id, supplier_id, supplier_name, order_items, note,
                status, received, received_at, created_at
         FROM material_purchase_orders
         WHERE supplier_id = $sid AND hidden = 0 AND received = 0
         ORDER BY created_at ASC, id ASC"
    ) ?: [];

    // Ứng viên: đơn không chứa NVL nào NGOÀI bộ NVL của phiếu (đơn có NVL lạ thì chắc chắn
    // không phải đơn mà phiếu này giao).
    $cands  = [];
    $allMids = [];
    foreach ($rows as $r) {
        $items = json_decode((string) $r['order_items'], true);
        if (!is_array($items) || empty($items)) continue;
        $mset = [];
        foreach ($items as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            if ($mid > 0) $mset[$mid] = true;
        }
        if (empty($mset)) continue;
        $hasExtra = false;
        foreach (array_keys($mset) as $mid) {
            if (!isset($rset[$mid])) { $hasExtra = true; break; }
        }
        if ($hasExtra) continue;
        $r['id']          = (int) $r['id'];
        $r['order_items'] = $items;
        $cands[] = ['row' => $r, 'mset' => $mset, 'expected' => 0.0];
        foreach (array_keys($mset) as $mid) $allMids[] = $mid;
    }
    if (empty($cands)) return [];

    // Giá dự kiến = giá NVL TRƯỚC khi phiếu này ghi đè (hàm được gọi trước ir_record_batch).
    $priceMap = om_material_price_map($allMids);
    foreach ($cands as &$c) {
        $exp = 0.0;
        foreach ($c['row']['order_items'] as $it) {
            $mid = (int) ($it['material_id'] ?? 0);
            $exp += om_item_stock_qty($it) * ($priceMap[$mid] ?? 0.0);
        }
        $c['expected'] = round($exp, 2);
    }
    unset($c);

    $pick = om_pick_order_cover($cands, array_keys($rset), $actualTotal);
    if (empty($pick)) return [];

    // Chia tiền thực nhập theo tỉ lệ dự kiến; phần dư dồn vào đơn cuối để Σ actual = tiền phiếu.
    $totalExpected = 0.0;
    foreach ($pick as $i) $totalExpected += $cands[$i]['expected'];
    $totalExpected = round($totalExpected, 2);

    $matches   = [];
    $allocated = 0.0;
    $k         = count($pick);
    foreach ($pick as $n => $i) {
        $c   = $cands[$i];
        $exp = $c['expected'];
        if ($n === $k - 1) {
            $actual = round($actualTotal - $allocated, 2);
        } else {
            $actual = $totalExpected > 0
                ? round($actualTotal * $exp / $totalExpected, 2)
                : round($actualTotal / $k, 2);
            $allocated += $actual;
        }
        $matches[] = [
            'order_id'             => $c['row']['id'],
            'supplier_name'        => $c['row']['supplier_name'],
            'created_at'           => $c['row']['created_at'],
            'item_count'           => count($c['row']['order_items']),
            'expected_value'       => $exp,
            'actual_value'         => $actual,
            'diff'                 => round($actual - $exp, 2),
            'diff_rate'            => $exp > 0 ? round((($actual - $exp) / $exp) * 100, 2) : 0.0,
            'group_size'           => $k,
            'group_expected_total' => $totalExpected,
            'group_actual_total'   => round($actualTotal, 2),
        ];
    }
    return $matches;
}

/**
 * Chọn tổ hợp đơn phủ ĐÚNG bộ NVL của phiếu, theo 3 mức ưu tiên mô tả ở
 * om_match_orders_for_receipt(). Trả về mảng index trong $cands (đã theo FIFO).
 * Số đơn chờ của 1 NCC thường rất nhỏ nên duyệt bitmask; quá 14 đơn thì chỉ xét
 * từng đơn lẻ + tổ hợp tất cả đơn để không nổ số tổ hợp.
 */
function om_pick_order_cover(array $cands, array $receipt_mids, $actualTotal)
{
    $n = count($cands);
    $rkeys = array_values(array_unique(array_map('intval', $receipt_mids)));
    sort($rkeys);

    $masks = [];
    if ($n <= 14) {
        for ($mask = 1; $mask < (1 << $n); $mask++) $masks[] = $mask;
    } else {
        for ($i = 0; $i < $n; $i++) $masks[] = (1 << $i);
        $masks[] = (1 << $n) - 1;
    }

    $covers = [];
    foreach ($masks as $mask) {
        $union = [];
        $sum   = 0.0;
        $idx   = [];
        $sizes = 0;
        for ($i = 0; $i < $n; $i++) {
            if (!($mask & (1 << $i))) continue;
            $idx[]  = $i;
            $sum   += $cands[$i]['expected'];
            $sizes += count($cands[$i]['mset']);
            foreach (array_keys($cands[$i]['mset']) as $mid) $union[$mid] = true;
        }
        $ukeys = array_keys($union);
        sort($ukeys);
        if ($ukeys !== $rkeys) continue;   // phải phủ đúng bộ NVL của phiếu
        $covers[] = [
            'idx'     => $idx,
            'sum'     => round($sum, 2),
            'count'   => count($idx),
            'overlap' => ($sizes !== count($ukeys)),
        ];
    }
    if (empty($covers)) return [];

    // Sắp: nhiều đơn trước, rồi FIFO (đơn có index nhỏ nhất). Tự so tay để không phụ thuộc
    // tính ổn định của usort giữa các bản PHP.
    $prefer = function ($list) {
        usort($list, function ($a, $b) {
            if ($a['count'] !== $b['count']) return $b['count'] <=> $a['count'];
            return $a['idx'][0] <=> $b['idx'][0];
        });
        return $list[0]['idx'];
    };

    // (1) Tổng dự kiến khớp tiền phiếu.
    $exact = [];
    foreach ($covers as $c) {
        if ((int) round($c['sum']) === (int) round($actualTotal)) $exact[] = $c;
    }
    if ($exact) return $prefer($exact);

    // (2) Một đơn trùng đúng bộ NVL (hành vi cũ).
    foreach ($covers as $c) {
        if ($c['count'] === 1) return $c['idx'];
    }

    // (3) Tổ hợp nhiều đơn không trùng NVL nhau.
    $disjoint = [];
    foreach ($covers as $c) {
        if (!$c['overlap']) $disjoint[] = $c;
    }
    if ($disjoint) return $prefer($disjoint);

    return [];
}
