<?php

/**
 * ============================================================================
 *  KHO — model (prefix wh_)
 * ----------------------------------------------------------------------------
 *  PHIẾU SOẠN cho nhân viên kho. Admin bấm "Gửi phiếu soạn" ở
 *  /order_management/branch_orders -> đổ danh sách hàng của đơn qua đây thành
 *  một BẢN SAO ĐỘC LẬP.
 *
 *  LUẬT QUAN TRỌNG NHẤT: phiếu soạn KHÔNG phải là đơn hàng.
 *  Nhân viên kho thêm / sửa / xóa dòng thoải mái mà đơn gốc trong
 *  factory_order_sales_history KHÔNG suy suyển. Chỉ khi admin xem phiếu đã soạn
 *  xong rồi bấm "Cập nhật đơn hàng" (wh_sync_to_order) thì số của nhân viên mới
 *  ghi đè lên đơn gốc. Nhờ vậy nhân viên bốc thiếu/bốc dư không tự ý làm sai
 *  lệch đơn của bán hàng.
 *
 *  Bảng (tự tạo, không chạy SQL tay khi deploy):
 *    wh_picking_slips  — mỗi lần gửi 1 phiếu
 *    wh_picking_items  — các dòng hàng của phiếu (bản chụp)
 *
 *  Tái dùng của order_management (om_*): quy đổi kiện, bao bì ngoài, tồn kho,
 *  thứ tự hiển thị phiếu soạn — để 2 nơi luôn ra cùng một con số.
 * ============================================================================
 */

/* BẪY ĐÃ DÍNH: load_model() dùng `require` TRẦN (core/base.php), không phải require_once.
   Nên khi đang chạy trong module order_management mà file này kéo sẵn model kia vào, tới
   lượt construct() gọi load_model('order_management') là "Cannot redeclare" ngay. Chốt chặn
   bằng function_exists: chỉ nạp khi thật sự chưa có. */
if (!function_exists('om_get_product_packaging')) {
    require_once __DIR__ . '/../../order_management/models/order_managementModel.php';
}

/* =====================================================================
 *  SCHEMA
 * ===================================================================== */

function wh_ensure_tables()
{
    static $done = false;
    if ($done) return;
    $done = true;

    db_query("CREATE TABLE IF NOT EXISTS wh_picking_slips (
        id             INT(11) NOT NULL AUTO_INCREMENT,
        order_id       INT(11) NOT NULL DEFAULT 0,
        customer_id    INT(11) NOT NULL DEFAULT 0,
        customer_name  VARCHAR(255) DEFAULT NULL,
        customer_short VARCHAR(100) DEFAULT NULL,
        receiver       VARCHAR(255) DEFAULT NULL,
        phone          VARCHAR(100) DEFAULT NULL,
        address        TEXT DEFAULT NULL,
        accent         VARCHAR(9)  DEFAULT NULL,
        note           TEXT DEFAULT NULL,
        kien_map       TEXT DEFAULT NULL,
        status         VARCHAR(20) NOT NULL DEFAULT 'new',
        synced         TINYINT(1)  NOT NULL DEFAULT 0,
        synced_at      DATETIME DEFAULT NULL,
        sent_by        INT(11) NOT NULL DEFAULT 0,
        sent_at        DATETIME DEFAULT NULL,
        done_by        INT(11) NOT NULL DEFAULT 0,
        done_at        DATETIME DEFAULT NULL,
        PRIMARY KEY (id),
        KEY idx_order (order_id),
        KEY idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    db_query("CREATE TABLE IF NOT EXISTS wh_picking_items (
        id             INT(11) NOT NULL AUTO_INCREMENT,
        slip_id        INT(11) NOT NULL,
        source_index   INT(11) DEFAULT NULL,
        item_type      VARCHAR(20) NOT NULL DEFAULT 'product',
        item_id        INT(11) NOT NULL DEFAULT 0,
        product_name   VARCHAR(255) DEFAULT NULL,
        unit           VARCHAR(50)  DEFAULT NULL,
        weight_kg      DECIMAL(14,4) NOT NULL DEFAULT 0,
        system_price   DECIMAL(16,2) NOT NULL DEFAULT 0,
        qty_order      DECIMAL(14,3) NOT NULL DEFAULT 0,
        qty_actual     DECIMAL(14,3) NOT NULL DEFAULT 0,
        kien_group     INT(11) DEFAULT NULL,
        picked         TINYINT(1) NOT NULL DEFAULT 0,
        removed        TINYINT(1) NOT NULL DEFAULT 0,
        added_by_staff TINYINT(1) NOT NULL DEFAULT 0,
        seq            INT(11) NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY idx_slip (slip_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    // Bản chụp lúc bấm "Soạn xong" — xem wh_finish_slip(). Thêm sau nên phải vá lười.
    if (!db_fetch_row("SHOW COLUMNS FROM wh_picking_slips LIKE 'finish_snapshot'")) {
        db_query("ALTER TABLE wh_picking_slips ADD finish_snapshot TEXT DEFAULT NULL");
    }
    // Ai tích dòng này — một phiếu có thể do 2-3 người cùng bốc, nên phải ghi theo TỪNG DÒNG
    // chứ không chỉ done_by (người bấm nút cuối).
    if (!db_fetch_row("SHOW COLUMNS FROM wh_picking_items LIKE 'picked_by'")) {
        db_query("ALTER TABLE wh_picking_items ADD picked_by INT(11) NOT NULL DEFAULT 0");
    }
    // KHÁCH CON của chi nhánh (2/12/2026): đơn gắn khách con (Khách A của PLHCM) thì phiếu soạn ghi tên/điểm đến/liên hệ của KHÁCH CON
    // (customer_name/short/receiver/phone/address/accent ở trên), còn 2 cột này giữ dấu vết "thuộc khách mẹ nào" để kho biết
    // xuất kho + doanh số vẫn tính cho khách mẹ. branch_customer_id = 0: phiếu thường.
    if (!db_fetch_row("SHOW COLUMNS FROM wh_picking_slips LIKE 'branch_customer_id'")) {
        db_query("ALTER TABLE wh_picking_slips ADD branch_customer_id INT(11) NOT NULL DEFAULT 0");
    }
    if (!db_fetch_row("SHOW COLUMNS FROM wh_picking_slips LIKE 'parent_customer_name'")) {
        db_query("ALTER TABLE wh_picking_slips ADD parent_customer_name VARCHAR(255) DEFAULT NULL");
    }

    // ẢNH của "hàng ngoài luồng" (1/12/2026): hàng kho tự ghi tên + chụp ảnh, KHÔNG thuộc đơn gốc. Mỗi dòng ngoài luồng là một
    // wh_picking_items có item_type = 'offflow'; ảnh đính kèm nằm ở bảng này (nhiều ảnh / dòng), file lưu ở public/uploads/picking_offflow.
    db_query("CREATE TABLE IF NOT EXISTS wh_picking_photos (
        id         INT(11) NOT NULL AUTO_INCREMENT,
        slip_id    INT(11) NOT NULL,
        item_id    INT(11) NOT NULL,
        file_url   VARCHAR(255) NOT NULL,
        file_name  VARCHAR(255) DEFAULT NULL,
        created_by INT(11) NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT NULL,
        PRIMARY KEY (id),
        KEY idx_item (item_id),
        KEY idx_slip (slip_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Đăng ký view "Soạn hàng" vào danh mục phân quyền (idempotent). */
function wh_ensure_view_registered()
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (db_num_rows("SHOW TABLES LIKE 'tbl_views'") <= 0) return;
    db_query(
        "INSERT IGNORE INTO tbl_views (module, controller, action, label, group_label, sort, is_active)
         VALUES ('warehouse', 'warehouse', 'picking_task', 'Soạn hàng', 'KHO', 152, 1)"
    );
}

/* =====================================================================
 *  TẠO PHIẾU TỪ ĐƠN
 * ===================================================================== */

/**
 * Chụp toàn bộ dòng hàng của 1 đơn thành 1 phiếu soạn mới.
 * Gửi lại đơn đã có phiếu -> tạo phiếu MỚI và bỏ các phiếu cũ chưa soạn xong
 * (status 'new'/'doing') của chính đơn đó, để nhân viên không soạn nhầm bản cũ.
 * Phiếu cũ ĐÃ soạn xong thì giữ nguyên làm lịch sử.
 *
 * @return array ['ok'=>bool, 'id'=>int, 'msg'=>string]
 */
function wh_create_slip_from_order($order_id, $sent_by = 0)
{
    wh_ensure_tables();
    $order_id = (int) $order_id;
    if ($order_id <= 0) return ['ok' => false, 'msg' => 'Thiếu id đơn hàng.'];

    $o = om_get_order($order_id);
    if (!$o) return ['ok' => false, 'msg' => 'Không tìm thấy đơn hàng.'];
    if (empty($o['items'])) return ['ok' => false, 'msg' => 'Đơn này chưa có hàng hóa nào.'];

    // Phiếu đang soạn dở của cùng đơn -> hủy, tránh 2 bản song song.
    db_query("UPDATE wh_picking_slips SET status = 'cancelled'
              WHERE order_id = $order_id AND status IN ('new','doing')");

    $cust = db_fetch_row("SELECT name, short_name, receiver, phone, address, secondary_color
                          FROM customers WHERE id = " . (int) $o['customer_id'] . " LIMIT 1");

    // Thông tin khách ghi lên phiếu: mặc định là KHÁCH MẸ (customer_id của đơn).
    $slip_name   = (string) ($o['customer_name'] ?? '');
    $slip_short  = (string) ($cust['short_name'] ?? '');
    $slip_recv   = (string) ($cust['receiver'] ?? '');
    $slip_phone  = (string) ($cust['phone'] ?? '');
    $slip_addr   = (string) ($cust['address'] ?? '');
    $slip_accent = (string) ($cust['secondary_color'] ?? '#16a34a');
    $slip_bc     = 0;
    $slip_parent = '';

    // ĐƠN CÓ KHÁCH CON (Khách A của PLHCM): phiếu soạn lấy TÊN + ĐIỂM ĐẾN + LIÊN HỆ + MÀU của khách con. Không mượn địa chỉ/liên hệ của
    // khách mẹ cho ô còn trống — hàng đi Cà Mau mà phiếu ghi địa chỉ HCM còn nguy hơn để trống. Khách mẹ ghi ở parent_customer_name để kho
    // biết xuất kho/doanh số vẫn tính cho khách đó. Phiếu là bản chụp tại lúc gửi nên sửa khách con về sau không làm đổi phiếu cũ.
    if (!empty($o['sub'])) {
        $sub = $o['sub'];
        $slip_name   = (string) $sub['name'];
        $slip_short  = (string) $sub['short'];
        $slip_recv   = (string) $sub['receiver'];
        $slip_phone  = (string) $sub['phone'];
        $slip_addr   = (string) $sub['address'];
        $slip_accent = (string) $sub['color'];
        $slip_bc     = (int) $sub['id'];
        $slip_parent = trim((string) ($o['c_name'] ?? '')) !== '' ? (string) $o['c_name'] : (string) ($o['customer_name'] ?? '');
    }

    $slip_id = db_insert('wh_picking_slips', [
        'order_id'       => $order_id,
        'customer_id'    => (int) $o['customer_id'],
        'customer_name'  => $slip_name,
        'customer_short' => $slip_short,
        'receiver'       => $slip_recv,
        'phone'          => $slip_phone,
        'address'        => $slip_addr,
        'accent'         => $slip_accent,
        'branch_customer_id'   => $slip_bc,
        'parent_customer_name' => $slip_parent !== '' ? $slip_parent : null,
        'note'           => (string) ($o['note'] ?? ''),
        'kien_map'       => '{}',
        'status'         => 'new',
        'sent_by'        => (int) $sent_by,
        'sent_at'        => date('Y-m-d H:i:s'),
    ]);
    if (!$slip_id) return ['ok' => false, 'msg' => 'Không tạo được phiếu soạn.'];

    $seq = 0;
    foreach ($o['items'] as $idx => $it) {
        $isMat = !empty($it['material_id']);
        $seq += 10;
        db_insert('wh_picking_items', [
            'slip_id'      => (int) $slip_id,
            'source_index' => (int) $idx,
            'item_type'    => $isMat ? 'material' : 'product',
            'item_id'      => $isMat ? (int) $it['material_id'] : (int) $it['product_id'],
            'product_name' => (string) $it['product_name'],
            'unit'         => (string) $it['unit'],
            'weight_kg'    => (float) $it['weight_kg'],
            'system_price' => (float) $it['system_price'],
            'qty_order'    => (float) $it['qt_order'],
            'qty_actual'   => (float) $it['qt_order'],
            'seq'          => $seq,
        ]);
    }

    // customer_name / customer_short = tên + TÊN VIẾT TẮT ĐÃ GHI vào phiếu (khách con nếu có, không thì khách mẹ) — chuông "Có phiếu soạn mới"
    // gọi khách theo tên viết tắt (PLHCM...) giống tiêu đề phiếu soạn; chưa có tên viết tắt mới dùng tên đầy đủ.
    return ['ok' => true, 'id' => (int) $slip_id, 'customer_name' => $slip_name, 'customer_short' => $slip_short];
}

/* =====================================================================
 *  ĐỌC PHIẾU
 * ===================================================================== */

/**
 * Làm giàu 1 dòng phiếu: bao bì ngoài, tồn hiện tại, quy đổi kiện, cờ thiếu tồn,
 * thứ tự hiển thị. Dùng CHUNG hàm om_* nên số liệu khớp với phiếu soạn A4.
 */
function wh_enrich_item($r)
{
    /* HÀNG NGOÀI LUỒNG (item_type = 'offflow'): kho tự gõ tên + đánh số kiện + chụp ảnh, không thuộc SP/NVL nào của hệ thống nên KHÔNG
       tra quy cách / tồn / nhắc nhở, và KHÔNG BAO GIỜ thiếu tồn. Chỉ nằm trong phiếu soạn — không đồng bộ về đơn (wh_sync_to_order)
       và không sang xuất kho bán hàng. */
    $isOff = ((string) ($r['item_type'] ?? 'product')) === 'offflow';
    $isMat = ((string) ($r['item_type'] ?? 'product')) === 'material';
    $id    = (int) ($r['item_id'] ?? 0);
    $name  = (string) ($r['product_name'] ?? '');
    $unit  = (string) ($r['unit'] ?? '');

    $ops = 0; $short = ''; $stock = 0.0;
    if ($isOff) {
        // không tra gì cả
    } elseif ($isMat) {
        $m = om_get_material_for_slip($id);
        if ($m) {
            $stock = (float) $m['stock'];
            if ($unit === '') $unit = (string) $m['unit'];
            if ($name === '') $name = (string) $m['product_name'];
        }
    } else {
        $pk = om_get_product_packaging($id);
        if ($pk) {
            $ops   = (int) $pk['ops_qty'];
            $short = (string) $pk['short_name'];
            $stock = (float) $pk['stock'];
            if ($unit === '') $unit = (string) $pk['unit'];
            // Tên thường gọi HIỆN TẠI thắng tên đã chụp lúc gửi phiếu (SP có thể được đổi tên).
            if (!empty($pk['product_name'])) $name = (string) $pk['product_name'];
        }
    }

    $qty_actual = (float) ($r['qty_actual'] ?? 0);
    $qty_order  = (float) ($r['qty_order'] ?? 0);
    $k          = om_qty_to_kien($qty_actual, $ops, $short, $unit);
    $ko         = om_qty_to_kien($qty_order, $ops, $short, $unit);

    return [
        'id'           => (int) $r['id'],
        'source_index' => ($r['source_index'] === null || $r['source_index'] === '') ? null : (int) $r['source_index'],
        'item_type'    => $isOff ? 'offflow' : ($isMat ? 'material' : 'product'),
        'item_id'      => $id,
        'product_name' => $name,
        'unit'         => $unit,
        'weight_kg'    => (float) ($r['weight_kg'] ?? 0),
        'system_price' => (float) ($r['system_price'] ?? 0),
        'qty_order'    => $qty_order,
        'qty_actual'   => $qty_actual,
        'kien_group'   => ($r['kien_group'] === null || $r['kien_group'] === '') ? null : (int) $r['kien_group'],
        'picked'       => !empty($r['picked']),
        'picked_by'    => (int) ($r['picked_by'] ?? 0),
        'removed'      => !empty($r['removed']),
        'added_by_staff' => !empty($r['added_by_staff']),
        'seq'          => (int) ($r['seq'] ?? 0),

        'ops_qty'      => $ops,
        'short_name'   => $short,
        'letter'       => om_kien_letter($short),
        'stock'        => $stock,
        'kien_text'    => $k['text'],
        'kien_whole'   => (int) $k['whole'],
        'kien_rem'     => (float) $k['rem'],
        'order_kien'   => $ko['text'],
        'inv_kien'     => $isOff ? '' : om_inventory_kien($stock, $ops, $short, $unit),   // hàng ngoài luồng không có tồn kho -> không hiện "TK: 0"
        'pack_label'   => ($ops > 0 && $short !== '') ? ($ops . ' ' . $unit . '/' . mb_strtolower($short, 'UTF-8')) : '',
        'is_short'     => (!$isOff && !$isMat && $qty_actual > $stock),
        'reminder_note' => (!$isOff && !$isMat && $id > 0) ? om_get_product_pickup_note($id) : '',
        'off_flow'     => $isOff,
        'photos'       => [],     // gắn ở wh_get_slip() (hàng ngoài luồng): [{id, url}]
        'sort_order'   => null,   // gắn ở wh_get_slip()
    ];
}

/**
 * 1 phiếu soạn + toàn bộ dòng (kể cả dòng nhân viên đã xóa, để admin xem lại).
 * $for_guest = true (chi nhánh ĐẶT HÀNG xem nhờ tiến độ): BỎ hàng ngoài luồng — nó không thuộc đơn của họ và kèm ảnh nội bộ của kho,
 * không nên lộ ra ngoài; tổng kiện cũng tính lại không có nó.
 */
function wh_get_slip($slip_id, $for_guest = false)
{
    wh_ensure_tables();
    $slip_id = (int) $slip_id;
    if ($slip_id <= 0) return null;
    $s = db_fetch_row("SELECT * FROM wh_picking_slips WHERE id = $slip_id LIMIT 1");
    if (!$s) return null;

    $rows = db_fetch_array("SELECT * FROM wh_picking_items WHERE slip_id = $slip_id ORDER BY seq ASC, id ASC") ?: [];
    $items = [];
    foreach ($rows as $r) $items[] = wh_enrich_item($r);

    // Ảnh của hàng ngoài luồng: 1 truy vấn cho cả phiếu rồi gắn theo item_id.
    $photo_map = [];
    foreach ((db_fetch_array("SELECT id, item_id, file_url FROM wh_picking_photos WHERE slip_id = $slip_id ORDER BY id ASC") ?: []) as $p) {
        $photo_map[(int) $p['item_id']][] = ['id' => (int) $p['id'], 'url' => (string) $p['file_url']];
    }
    foreach ($items as &$it0) {
        if (!empty($it0['off_flow'])) $it0['photos'] = $photo_map[(int) $it0['id']] ?? [];
    }
    unset($it0);
    if ($for_guest) $items = array_values(array_filter($items, static fn($i) => empty($i['off_flow'])));

    // Thứ tự hiển thị phiếu soạn (om_slip_display_order) — dùng CHUNG cấu hình với phiếu A4.
    $pids = [];
    foreach ($items as $it) if ($it['item_type'] === 'product' && $it['item_id'] > 0) $pids[] = $it['item_id'];
    $smap = om_slip_order_map($pids);
    foreach ($items as &$it) {
        $it['sort_order'] = ($it['item_type'] === 'product' && array_key_exists($it['item_id'], $smap))
            ? $smap[$it['item_id']] : null;
    }
    unset($it);

    $kien_map = json_decode((string) ($s['kien_map'] ?? '{}'), true);
    if (!is_array($kien_map)) $kien_map = [];

    // Cột finish_snapshot (bản chụp lúc báo xong) có sẵn dòng ngoài luồng + đường dẫn ảnh -> KHÔNG gửi cho chi nhánh. Lịch sử của chi nhánh
    // đi đường khác (wh_history_detail đọc phiếu đầy đủ rồi tự lọc), nên bỏ cột này ở đây là an toàn.
    if ($for_guest) unset($s['finish_snapshot']);

    $s['items']    = $items;
    $s['kien_map'] = $kien_map;
    $s['summary']  = wh_kien_summary($items, $kien_map);
    // Danh bạ người soạn (id -> avatar/tên) để phía màn hình kia dựng được avatar bay lên
    // ngay khi đồng nghiệp tích một dòng.
    $s['pickers']  = wh_slip_pickers($slip_id, (int) ($s['done_by'] ?? 0));
    return $s;
}

/**
 * Danh sách phiếu cho NHÂN VIÊN KHO: mọi phiếu chưa soạn xong, cộng thêm phiếu
 * vừa soạn xong trong 24h (để xem lại / sửa nếu lỡ tay).
 */
function wh_list_slips_for_staff()
{
    wh_ensure_tables();
    $rows = db_fetch_array(
        "SELECT s.id, s.order_id, s.customer_name, s.customer_short, s.status, s.sent_at, s.done_at, s.accent,
                (SELECT COUNT(*) FROM wh_picking_items i WHERE i.slip_id = s.id AND i.removed = 0) AS total_items,
                (SELECT COUNT(*) FROM wh_picking_items i WHERE i.slip_id = s.id AND i.removed = 0 AND i.picked = 1) AS picked_items
         FROM wh_picking_slips s
         LEFT JOIN factory_order_sales_history h ON h.id = s.order_id
         WHERE COALESCE(h.picked, 0) = 0
           AND (s.status IN ('new','doing')
                OR (s.status = 'done' AND s.done_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)))
         ORDER BY (s.status = 'done') ASC, s.sent_at DESC, s.id DESC"
    ) ?: [];
    foreach ($rows as &$r) {
        $r['label'] = trim((string) $r['customer_short']) !== ''
            ? (string) $r['customer_short'] : (string) $r['customer_name'];
    }
    unset($r);
    return $rows;
}

/* =====================================================================
 *  PHẠM VI "CHỦ ĐƠN" — chi nhánh đặt hàng được XEM (không thao tác) phiếu soạn
 *  của chính đơn mình, để biết kho đang soạn tới đâu.
 * ===================================================================== */

/** user_id của người đã đặt đơn gắn với phiếu soạn này (0 nếu không có). */
function wh_slip_owner_uid($slip_id)
{
    $sid = (int) $slip_id;
    if ($sid <= 0) return 0;
    wh_ensure_tables();
    $row = db_fetch_row(
        "SELECT h.user_id FROM wh_picking_slips s
         INNER JOIN factory_order_sales_history h ON h.id = s.order_id
         WHERE s.id = $sid LIMIT 1"
    );
    return $row ? (int) $row['user_id'] : 0;
}

/** User này có phiếu soạn nào (của đơn mình đặt) không — dùng để mở quyền XEM trang Soạn hàng. */
function wh_user_has_any_slip($user_id)
{
    $uid = (int) $user_id;
    if ($uid <= 0) return false;
    wh_ensure_tables();
    return db_num_rows(
        "SELECT s.id FROM wh_picking_slips s
         INNER JOIN factory_order_sales_history h ON h.id = s.order_id
         WHERE h.user_id = $uid LIMIT 1"
    ) > 0;
}

/**
 * ĐÚNG 1 phiếu, cùng khuôn dữ liệu với wh_list_slips_for_staff() (để renderChips() ở client vẽ được
 * chip như bình thường) — dùng cho chi nhánh xem nhờ (14/9/2026, anh Sáu chốt): "đi theo cửa chuông
 * vào từ đơn nào thì xem đơn đó", KHÔNG cho thấy/chuyển sang các phiếu KHÁC của chính họ dù có thể
 * đang có nhiều đơn đặt khác nhau cùng lúc đang hoặc đã soạn xong. Trả [] nếu không có slip.
 */
function wh_list_slips_single($slip_id)
{
    $sid = (int) $slip_id;
    if ($sid <= 0) return [];
    wh_ensure_tables();
    $r = db_fetch_row(
        "SELECT s.id, s.order_id, s.customer_name, s.customer_short, s.status, s.sent_at, s.done_at, s.accent,
                (SELECT COUNT(*) FROM wh_picking_items i WHERE i.slip_id = s.id AND i.removed = 0 AND i.item_type <> 'offflow') AS total_items,
                (SELECT COUNT(*) FROM wh_picking_items i WHERE i.slip_id = s.id AND i.removed = 0 AND i.picked = 1 AND i.item_type <> 'offflow') AS picked_items
         FROM wh_picking_slips s
         WHERE s.id = $sid LIMIT 1"
    );
    if (!$r) return [];
    $r['label'] = trim((string) $r['customer_short']) !== ''
        ? (string) $r['customer_short'] : (string) $r['customer_name'];
    return [$r];
}

/** Phiếu mới nhất của 1 đơn (cho trạng thái nút trên card đơn hàng). */
function wh_latest_slip_for_order($order_id)
{
    wh_ensure_tables();
    $order_id = (int) $order_id;
    if ($order_id <= 0) return null;
    return db_fetch_row(
        "SELECT id, status, synced, sent_at, done_at FROM wh_picking_slips
         WHERE order_id = $order_id AND status <> 'cancelled'
         ORDER BY id DESC LIMIT 1"
    );
}

/** Map [order_id => {id,status,synced}] cho cả trang danh sách đơn (1 truy vấn). */
function wh_slip_map_for_orders(array $order_ids)
{
    wh_ensure_tables();
    $ids = array_values(array_unique(array_filter(array_map('intval', $order_ids), static fn($v) => $v > 0)));
    if (!$ids) return [];
    $in   = implode(',', $ids);
    $rows = db_fetch_array(
        "SELECT s.order_id, s.id, s.status, s.synced
         FROM wh_picking_slips s
         JOIN (SELECT order_id, MAX(id) AS mx FROM wh_picking_slips
               WHERE order_id IN ($in) AND status <> 'cancelled' GROUP BY order_id) t
           ON t.mx = s.id"
    ) ?: [];
    $map = [];
    foreach ($rows as $r) {
        $map[(int) $r['order_id']] = [
            'id'     => (int) $r['id'],
            'status' => (string) $r['status'],
            'synced' => !empty($r['synced']),
        ];
    }
    return $map;
}

/* =====================================================================
 *  SỐ KIỆN DỰ KIẾN
 * ---------------------------------------------------------------------
 *  Khác om_kien_summary() ở đúng một điểm — điểm anh Sáu yêu cầu:
 *  các dòng lẻ được nhân viên đánh CHUNG KIỆN (số 1, 2, 3...) không còn
 *  đếm là "SP lẻ" nữa, mà cộng thẳng vào tổng T/B theo con số nhân viên
 *  khai ở "Kiện (1) = 1T". Nhờ vậy 10B + 3T + 2 SP lẻ trở thành 10B + 4T.
 * ===================================================================== */

/** Tách "1T" / "2B" -> ['n'=>int,'letter'=>'T'|'B'] ; sai định dạng -> null. */
function wh_parse_pack($text)
{
    $t = strtoupper(trim((string) $text));
    if ($t === '') return null;
    if (!preg_match('/^(\d+)\s*([TB])$/u', $t, $m)) return null;
    $n = (int) $m[1];
    if ($n <= 0) return null;
    return ['n' => $n, 'letter' => $m[2]];
}

/**
 * Tổng hợp kiện.
 * @param array $items    dòng đã làm giàu (wh_enrich_item)
 * @param array $kien_map ['1' => '1T', '2' => '2B']
 * @return array ['text','parts','loose','groups','invalid','weight']
 */
function wh_kien_summary($items, $kien_map)
{
    $by_letter = [];
    $loose     = 0;
    $groups    = [];    // số nhóm đang được dùng
    $invalid   = [];    // nhóm khai sai định dạng
    $weight    = 0.0;

    foreach ($items as $it) {
        if (!empty($it['removed'])) continue;
        // Hàng ngoài luồng không có số lượng: số KIỆN mà kho đánh cho nó được tính vào "Kiện (N) = 1T" chung với hàng khác (không cộng SP lẻ).
        // KHỐI LƯỢNG: weight_kg của dòng ngoài luồng là TỔNG KG do kho tự nhập (khác hàng của đơn: weight_kg là kg/1 đơn vị, nhân với số
        // lượng bốc) -> cộng thẳng vào tổng khối lượng báo nhà vận chuyển, để xe chở đúng cả phần hàng không nằm trong đơn.
        if (($it['item_type'] ?? '') === 'offflow') {
            $go = $it['kien_group'];
            if ($go !== null && (int) $go > 0) $groups[(int) $go] = true;
            $weight += max(0.0, (float) ($it['weight_kg'] ?? 0));
            continue;
        }
        $qty = (float) $it['qty_actual'];
        if ($qty <= 0) continue;
        $weight += $qty * (float) $it['weight_kg'];

        $g = $it['kien_group'];
        if ($g !== null && (int) $g > 0) $groups[(int) $g] = true;

        $whole  = (int) $it['kien_whole'];
        $letter = (string) $it['letter'];
        if ($whole > 0 && $letter !== '') {
            $by_letter[$letter] = ($by_letter[$letter] ?? 0) + $whole;
        }

        // Phần lẻ: nếu dòng đã được gán chung kiện thì KHÔNG tính là SP lẻ nữa —
        // nó sẽ được cộng qua con số khai ở "Kiện (N) = ...".
        $has_loose = ((float) $it['kien_rem'] > 0) || ($whole === 0);
        if ($has_loose && ($g === null || (int) $g <= 0)) $loose++;
    }

    foreach (array_keys($groups) as $g) {
        $p = wh_parse_pack($kien_map[(string) $g] ?? ($kien_map[$g] ?? ''));
        if ($p === null) { $invalid[] = (int) $g; continue; }
        $by_letter[$p['letter']] = ($by_letter[$p['letter']] ?? 0) + $p['n'];
    }

    // Thứ tự hiển thị cố định B trước T rồi tới ký hiệu khác, cho phiếu nào cũng đọc giống nhau.
    $order = ['B' => 0, 'T' => 1, 'K' => 2];
    $keys  = array_keys($by_letter);
    usort($keys, static fn($a, $b) => ($order[$a] ?? 9) <=> ($order[$b] ?? 9));

    $parts = [];
    foreach ($keys as $l) $parts[] = $by_letter[$l] . $l;
    $segs = $parts;
    if ($loose > 0) $segs[] = $loose . ' SP lẻ';

    return [
        'text'    => implode(' + ', $segs),
        'parts'   => $parts,
        'loose'   => $loose,
        'groups'  => array_values(array_map('intval', array_keys($groups))),
        'invalid' => $invalid,
        'weight'  => $weight,
    ];
}

/* =====================================================================
 *  NHÂN VIÊN THAO TÁC TRÊN PHIẾU
 * ===================================================================== */

/**
 * Phiếu còn cho sửa không?
 * MỐC KHÓA DUY NHẤT là synced — tức admin đã bấm "Cập nhật đơn hàng". Trạng thái
 * 'done' CỐ Ý vẫn cho sửa: nhân viên bấm "Soạn xong" rồi mới phát hiện sai vẫn phải
 * sửa lại được, và admin phải bấm được nút cho dòng đã gỡ quay lại phiếu.
 */
function wh_slip_editable($slip_row)
{
    if (!$slip_row) return false;
    if (!empty($slip_row['synced'])) return false;
    return in_array((string) $slip_row['status'], ['new', 'doing', 'done'], true);
}

/**
 * Mọi thao tác ghi đều gọi hàm này: 'new' -> 'doing', và kéo NGƯỢC 'done' -> 'doing'.
 * Kéo ngược là cố ý — phiếu đã báo xong mà bị sửa thì không còn xong nữa, để nguyên
 * 'done' sẽ khiến admin thấy "đã soạn xong" trong khi có dòng chưa tích.
 */
function wh_touch_slip($slip_id)
{
    $slip_id = (int) $slip_id;
    db_query("UPDATE wh_picking_slips SET status = 'doing'
              WHERE id = $slip_id AND synced = 0 AND status IN ('new','done')");
}

/** Dòng + phiếu của nó (kèm kiểm tra dòng thuộc đúng phiếu). */
function wh_get_item($item_id)
{
    wh_ensure_tables();
    $item_id = (int) $item_id;
    if ($item_id <= 0) return null;
    return db_fetch_row("SELECT * FROM wh_picking_items WHERE id = $item_id LIMIT 1");
}

/**
 * Đổi số lượng thực bốc của 1 dòng.
 * Dòng đã tích "bốc đủ" thì khóa — muốn sửa phải bỏ tích trước (luật anh Sáu chốt).
 */
function wh_set_item_qty($item_id, $qty)
{
    $it = wh_get_item($item_id);
    if (!$it) return ['ok' => false, 'msg' => 'Không tìm thấy dòng hàng.'];
    if (!empty($it['picked'])) return ['ok' => false, 'msg' => 'Dòng đã tích bốc đủ — bỏ tích để sửa.'];
    $qty = (float) $qty;
    if ($qty < 0) $qty = 0;
    db_update('wh_picking_items', ['qty_actual' => $qty], 'id = ' . (int) $item_id);
    wh_touch_slip((int) $it['slip_id']);
    return ['ok' => true, 'slip_id' => (int) $it['slip_id']];
}

/** Gán / bỏ số chung kiện cho 1 dòng. $group rỗng hoặc <=0 = bỏ gán. */
function wh_set_item_group($item_id, $group)
{
    $it = wh_get_item($item_id);
    if (!$it) return ['ok' => false, 'msg' => 'Không tìm thấy dòng hàng.'];
    if (!empty($it['picked'])) return ['ok' => false, 'msg' => 'Dòng đã tích bốc đủ — bỏ tích để sửa.'];
    $g = ($group === '' || $group === null) ? null : (int) $group;
    if ($g !== null && $g <= 0) $g = null;
    db_update('wh_picking_items', ['kien_group' => $g], 'id = ' . (int) $item_id);
    wh_touch_slip((int) $it['slip_id']);
    return ['ok' => true, 'slip_id' => (int) $it['slip_id']];
}

/** Tích / bỏ tích "đã bốc đủ" (tích = khóa dòng, bỏ tích = mở lại). */
function wh_set_item_picked($item_id, $picked, $user_id = 0)
{
    $it = wh_get_item($item_id);
    if (!$it) return ['ok' => false, 'msg' => 'Không tìm thấy dòng hàng.'];
    db_update('wh_picking_items', [
        'picked'    => $picked ? 1 : 0,
        'picked_by' => $picked ? (int) $user_id : 0,
    ], 'id = ' . (int) $item_id);
    wh_touch_slip((int) $it['slip_id']);
    return ['ok' => true, 'slip_id' => (int) $it['slip_id']];
}

/**
 * Nhân viên gỡ 1 dòng khỏi phiếu (hàng không có để xuất).
 * XÓA MỀM: giữ dòng lại để admin xem "nhân viên đã gỡ những gì" và bấm cho vào lại.
 */
function wh_remove_item($item_id, $removed = true)
{
    $it = wh_get_item($item_id);
    if (!$it) return ['ok' => false, 'msg' => 'Không tìm thấy dòng hàng.'];
    db_update('wh_picking_items', [
        'removed' => $removed ? 1 : 0,
        'picked'  => $removed ? 0 : (int) $it['picked'],
    ], 'id = ' . (int) $item_id);
    wh_touch_slip((int) $it['slip_id']);
    return ['ok' => true, 'slip_id' => (int) $it['slip_id']];
}

/**
 * Nhân viên thêm 1 SP / NVL vào phiếu.
 * CỐ Ý cho phép trùng tên: một mặt hàng có thể tách làm 2 dòng để đóng 2 kiện khác nhau.
 */
function wh_add_item($slip_id, $type, $item_id, $qty = 0)
{
    wh_ensure_tables();
    $slip_id = (int) $slip_id;
    $item_id = (int) $item_id;
    $type    = ($type === 'material') ? 'material' : 'product';
    if ($slip_id <= 0 || $item_id <= 0) return ['ok' => false, 'msg' => 'Thiếu dữ liệu.'];

    $slip = db_fetch_row("SELECT * FROM wh_picking_slips WHERE id = $slip_id LIMIT 1");
    if (!wh_slip_editable($slip)) return ['ok' => false, 'msg' => 'Phiếu này không còn sửa được.'];

    $info = ($type === 'material') ? om_get_material_for_slip($item_id) : om_get_product_for_slip($item_id);
    if (!$info) return ['ok' => false, 'msg' => 'Không tìm thấy hàng hóa.'];

    $max = db_fetch_row("SELECT COALESCE(MAX(seq), 0) AS mx FROM wh_picking_items WHERE slip_id = $slip_id");
    $new_id = db_insert('wh_picking_items', [
        'slip_id'        => $slip_id,
        'source_index'   => null,
        'item_type'      => $type,
        'item_id'        => $item_id,
        'product_name'   => (string) $info['product_name'],
        'unit'           => (string) $info['unit'],
        'weight_kg'      => (float) ($info['weight_kg'] ?? 0),
        'system_price'   => (float) ($info['system_price'] ?? 0),
        'qty_order'      => 0,
        'qty_actual'     => (float) $qty,
        'added_by_staff' => 1,
        'seq'            => (int) ($max['mx'] ?? 0) + 10,
    ]);
    if (!$new_id) return ['ok' => false, 'msg' => 'Không thêm được dòng.'];
    wh_touch_slip($slip_id);
    return ['ok' => true, 'id' => (int) $new_id];
}

/* =====================================================================
 *  HÀNG NGOÀI LUỒNG (1/12/2026, anh Sáu yêu cầu)
 * ---------------------------------------------------------------------
 *  Kho đóng thêm hàng KHÔNG nằm trong đơn (quà tặng, hàng đổi trả, hàng nhờ gửi...). Kho tự gõ tên, đánh số kiện chung với hàng khác và
 *  chụp ảnh làm bằng chứng. LUẬT:
 *    · Chỉ sống trong phiếu soạn (wh_picking_items.item_type = 'offflow'), nằm CHUNG danh sách với hàng của đơn.
 *    · KHÔNG đồng bộ về đơn gốc (wh_sync_to_order bỏ qua) -> "Cập nhật đơn hàng" không đụng tới, và vì order_items của đơn không có nó
 *      nên chuyển sang xuất kho bán hàng (om_get_order_prefill) cũng không lấy.
 *    · "Soạn xong" mà phiếu có hàng ngoài luồng thì phải có ÍT NHẤT 1 ảnh đính kèm (wh_finish_slip).
 *    · Bản chụp lịch sử mang theo tên + kiện + đường dẫn ảnh, để xem lại được từ Lịch sử soạn hàng.
 * ===================================================================== */

if (!defined('WH_OFF_MAX_BYTES'))  define('WH_OFF_MAX_BYTES', 20 * 1024 * 1024);   // mỗi ảnh
if (!defined('WH_OFF_MAX_PHOTOS')) define('WH_OFF_MAX_PHOTOS', 12);                // mỗi lần tải

/** $_FILES['x'] (mảng song song) -> danh sách file phẳng; nhận cả trường hợp 1 file đơn. */
function wh_normalize_files($files)
{
    $out = [];
    if (!is_array($files) || !isset($files['name'])) return $out;
    if (is_array($files['name'])) {
        foreach ($files['name'] as $i => $n) {
            $out[] = [
                'name'     => $n,
                'type'     => $files['type'][$i] ?? '',
                'tmp_name' => $files['tmp_name'][$i] ?? '',
                'error'    => $files['error'][$i] ?? UPLOAD_ERR_NO_FILE,
                'size'     => $files['size'][$i] ?? 0,
            ];
        }
    } else {
        $out[] = $files;
    }
    return $out;
}

/** Thư mục lưu ảnh (tuyệt đối) theo tháng; tự tạo. */
function wh_storage_dir()
{
    $abs = APPPATH . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'uploads'
         . DIRECTORY_SEPARATOR . 'picking_offflow' . DIRECTORY_SEPARATOR . date('Y') . DIRECTORY_SEPARATOR . date('m');
    if (!is_dir($abs)) @mkdir($abs, 0777, true);
    return $abs;
}

/** Xoá file ảnh nếu nằm trong thư mục của module (không bao giờ xoá file ngoài thư mục đó). */
function wh_unlink_url($url)
{
    $rel = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, ltrim((string) $url, '/\\'));
    if (strpos($rel, 'uploads' . DIRECTORY_SEPARATOR . 'picking_offflow' . DIRECTORY_SEPARATOR) === false) return;
    if (strpos($rel, '..') !== false) return;
    $abs = APPPATH . DIRECTORY_SEPARATOR . $rel;
    if (is_file($abs)) @unlink($abs);
}

/**
 * Lưu ảnh tải lên cho 1 dòng ngoài luồng. Kiểm NỘI DUNG THẬT (getimagesize), không tin đuôi file: chỉ nhận JPG/PNG/GIF/WEBP.
 * Trả ['saved' => [{id,url}], 'errors' => [thông báo]].
 */
function wh_save_photos($slip_id, $item_id, $files, $user_id)
{
    wh_ensure_tables();
    $saved = []; $errors = [];
    $mime_ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif', 'image/webp' => 'webp'];
    $abs_dir  = wh_storage_dir();
    $rel_web  = 'public/uploads/picking_offflow/' . date('Y') . '/' . date('m');
    $n = 0;

    foreach (wh_normalize_files($files) as $f) {
        $err = $f['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($err === UPLOAD_ERR_NO_FILE) continue;
        $label = (string) ($f['name'] ?? '');
        if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) { $errors[] = 'Ảnh quá lớn so với giới hạn của máy chủ: ' . $label; continue; }
        if ($err !== UPLOAD_ERR_OK) { $errors[] = 'Tải thất bại: ' . $label; continue; }
        if ($n >= WH_OFF_MAX_PHOTOS) { $errors[] = 'Mỗi lần chỉ nhận tối đa ' . WH_OFF_MAX_PHOTOS . ' ảnh.'; break; }
        if ((int) ($f['size'] ?? 0) > WH_OFF_MAX_BYTES) { $errors[] = 'Ảnh quá lớn (tối đa 20 MB): ' . $label; continue; }
        $tmp  = (string) ($f['tmp_name'] ?? '');
        $info = $tmp !== '' ? @getimagesize($tmp) : false;
        $mime = $info ? (string) ($info['mime'] ?? '') : '';
        if (!isset($mime_ext[$mime])) { $errors[] = 'Không phải ảnh JPG/PNG/GIF/WEBP: ' . $label; continue; }

        $name = 's' . (int) $slip_id . '_i' . (int) $item_id . '_' . time() . '_' . substr(md5($label . mt_rand() . microtime(true)), 0, 8) . '.' . $mime_ext[$mime];
        $dest = $abs_dir . DIRECTORY_SEPARATOR . $name;
        $moved = is_uploaded_file($tmp) ? move_uploaded_file($tmp, $dest) : @rename($tmp, $dest);
        if (!$moved) { $errors[] = 'Không lưu được: ' . $label; continue; }

        $url = $rel_web . '/' . $name;
        $pid = (int) db_insert('wh_picking_photos', [
            'slip_id'    => (int) $slip_id,
            'item_id'    => (int) $item_id,
            'file_url'   => $url,
            'file_name'  => mb_substr($label, 0, 255, 'UTF-8'),
            'created_by' => (int) $user_id,
            'created_at' => date('Y-m-d H:i:s'),
        ]);
        $saved[] = ['id' => $pid, 'url' => $url];
        $n++;
    }
    return ['saved' => $saved, 'errors' => $errors];
}

/**
 * Số kg kho gõ cho hàng ngoài luồng -> float (làm tròn 3 số lẻ), '' = 0 (chưa biết cân nặng), sai định dạng / âm / quá lớn -> null.
 * Chấp nhận cả dấu phẩy ("2,5" — nhân viên gõ kiểu Việt) lẫn dấu chấm.
 */
function wh_parse_kg($v)
{
    $s = str_replace(',', '.', trim((string) $v));
    if ($s === '') return 0.0;
    if (!preg_match('/^\d{1,6}(\.\d+)?$/', $s)) return null;
    return round((float) $s, 3);
}

/**
 * Thêm 1 dòng HÀNG NGOÀI LUỒNG vào phiếu: tên tự gõ + số kiện (chung kiện, có thể để trống) + số kg (có thể để trống = 0; cộng vào tổng
 * khối lượng báo nhà vận chuyển, xem wh_kien_summary) + ảnh (có thể thêm sau, nhưng "Soạn xong" cần ít nhất 1 ảnh cho cả phiếu).
 * Dòng mới nằm cuối danh sách, chưa tích.
 */
function wh_add_offflow($slip_id, $name, $group, $files, $user_id = 0, $kg = '')
{
    wh_ensure_tables();
    $slip_id = (int) $slip_id;
    $slip = $slip_id > 0 ? db_fetch_row("SELECT * FROM wh_picking_slips WHERE id = $slip_id LIMIT 1") : null;
    if (!wh_slip_editable($slip)) return ['ok' => false, 'msg' => 'Phiếu này không còn sửa được.'];

    $name = trim((string) preg_replace('/\s+/u', ' ', (string) $name));
    if ($name === '') return ['ok' => false, 'msg' => 'Hãy nhập tên hàng ngoài luồng.'];
    if (mb_strlen($name, 'UTF-8') > 255) return ['ok' => false, 'msg' => 'Tên hàng quá dài (tối đa 255 ký tự).'];
    $g = ($group === '' || $group === null) ? null : (int) $group;
    if ($g !== null && ($g <= 0 || $g > 9999)) return ['ok' => false, 'msg' => 'Số kiện phải là số nguyên dương (hoặc để trống).'];
    $w = wh_parse_kg($kg);
    if ($w === null) return ['ok' => false, 'msg' => 'Số kg phải là số không âm, ví dụ 2,5 (hoặc để trống).'];

    $max = db_fetch_row("SELECT COALESCE(MAX(seq), 0) AS mx FROM wh_picking_items WHERE slip_id = $slip_id");
    $new_id = db_insert('wh_picking_items', [
        'slip_id'        => $slip_id,
        'source_index'   => null,
        'item_type'      => 'offflow',
        'item_id'        => 0,
        'product_name'   => $name,
        'unit'           => '',
        'weight_kg'      => $w,   // hàng ngoài luồng: TỔNG kg của dòng (không nhân số lượng)
        'system_price'   => 0,
        'qty_order'      => 0,
        'qty_actual'     => 0,
        'kien_group'     => $g,
        'added_by_staff' => 1,
        'seq'            => (int) ($max['mx'] ?? 0) + 10,
    ]);
    if (!$new_id) return ['ok' => false, 'msg' => 'Không thêm được hàng ngoài luồng.'];

    $res = wh_save_photos($slip_id, (int) $new_id, $files, $user_id);
    wh_touch_slip($slip_id);
    return ['ok' => true, 'id' => (int) $new_id, 'saved' => count($res['saved']), 'errors' => $res['errors']];
}

/**
 * Sửa số kg của 1 dòng ngoài luồng đã có (quên nhập / nhập sai lúc thêm). Giống số lượng và chung kiện: dòng đã tích "bốc đủ" thì khóa,
 * muốn sửa phải bỏ tích trước. $kg rỗng = 0 (xoá số kg).
 */
function wh_set_offflow_kg($item_id, $kg)
{
    $it = wh_get_item($item_id);
    if (!$it || (string) $it['item_type'] !== 'offflow') return ['ok' => false, 'msg' => 'Không phải hàng ngoài luồng.'];
    if (!empty($it['picked'])) return ['ok' => false, 'msg' => 'Dòng đã tích bốc đủ — bỏ tích để sửa.'];
    $w = wh_parse_kg($kg);
    if ($w === null) return ['ok' => false, 'msg' => 'Số kg phải là số không âm, ví dụ 2,5 (hoặc để trống).'];
    db_update('wh_picking_items', ['weight_kg' => $w], 'id = ' . (int) $item_id);
    wh_touch_slip((int) $it['slip_id']);
    return ['ok' => true, 'slip_id' => (int) $it['slip_id']];
}

/** Thêm ảnh cho 1 dòng ngoài luồng đã có (chụp bổ sung, hoặc quên chụp lúc thêm). */
function wh_add_offflow_photos($item_id, $files, $user_id = 0)
{
    $it = wh_get_item($item_id);
    if (!$it || (string) $it['item_type'] !== 'offflow') return ['ok' => false, 'msg' => 'Không phải hàng ngoài luồng.'];
    $slip_id = (int) $it['slip_id'];
    $slip = db_fetch_row("SELECT * FROM wh_picking_slips WHERE id = $slip_id LIMIT 1");
    if (!wh_slip_editable($slip)) return ['ok' => false, 'msg' => 'Phiếu này không còn sửa được.'];
    $res = wh_save_photos($slip_id, (int) $it['id'], $files, $user_id);
    if ($res['saved']) wh_touch_slip($slip_id);
    return ['ok' => (bool) $res['saved'], 'slip_id' => $slip_id, 'saved' => count($res['saved']), 'errors' => $res['errors'],
            'msg' => $res['saved'] ? '' : ($res['errors'] ? implode("\n", $res['errors']) : 'Chưa có ảnh nào được tải lên.')];
}

/** Xoá 1 ảnh của hàng ngoài luồng (file vật lý + dòng). */
function wh_delete_photo($photo_id)
{
    wh_ensure_tables();
    $photo_id = (int) $photo_id;
    $p = $photo_id > 0 ? db_fetch_row("SELECT * FROM wh_picking_photos WHERE id = $photo_id LIMIT 1") : null;
    if (!$p) return ['ok' => false, 'msg' => 'Không tìm thấy ảnh.'];
    $slip_id = (int) $p['slip_id'];
    $slip = db_fetch_row("SELECT * FROM wh_picking_slips WHERE id = $slip_id LIMIT 1");
    if (!wh_slip_editable($slip)) return ['ok' => false, 'msg' => 'Phiếu này không còn sửa được.'];
    wh_unlink_url((string) $p['file_url']);
    db_query("DELETE FROM wh_picking_photos WHERE id = $photo_id");
    wh_touch_slip($slip_id);
    return ['ok' => true, 'slip_id' => $slip_id];
}

/** Lưu bảng khai chung kiện ['1'=>'1T', ...]. Trả kèm danh sách nhóm khai sai. */
function wh_save_kien_map($slip_id, $map)
{
    wh_ensure_tables();
    $slip_id = (int) $slip_id;
    if ($slip_id <= 0 || !is_array($map)) return ['ok' => false, 'msg' => 'Thiếu dữ liệu.'];
    $clean = []; $invalid = [];
    foreach ($map as $g => $v) {
        $g = (int) $g;
        if ($g <= 0) continue;
        $v = strtoupper(trim((string) $v));
        if ($v === '') continue;
        if (wh_parse_pack($v) === null) $invalid[] = $g;
        $clean[(string) $g] = $v;
    }
    db_update('wh_picking_slips', ['kien_map' => json_encode($clean, JSON_UNESCAPED_UNICODE)], "id = $slip_id");
    wh_touch_slip($slip_id);
    return ['ok' => true, 'invalid' => $invalid];
}

/** Ghi chú phiếu. */
function wh_save_note($slip_id, $note)
{
    wh_ensure_tables();
    $slip_id = (int) $slip_id;
    if ($slip_id <= 0) return false;
    db_update('wh_picking_slips', ['note' => (string) $note], "id = $slip_id");
    return true;
}

/**
 * "Soạn xong": bắt buộc mọi dòng còn lại đã tích, và mọi nhóm chung kiện đã
 * khai đúng định dạng (có T hoặc B).
 */
function wh_finish_slip($slip_id, $user_id = 0)
{
    wh_ensure_tables();
    $slip = wh_get_slip($slip_id);
    if (!$slip) return ['ok' => false, 'msg' => 'Không tìm thấy phiếu soạn.'];

    $left = [];
    foreach ($slip['items'] as $it) {
        if (!empty($it['removed'])) continue;
        if (empty($it['picked'])) $left[] = (string) $it['product_name'];
    }
    if ($left) {
        return [
            'ok'  => false,
            'msg' => 'Còn ' . count($left) . ' mặt hàng chưa tích bốc đủ: ' . implode(', ', array_slice($left, 0, 5))
                     . (count($left) > 5 ? '…' : ''),
        ];
    }
    /* HÀNG NGOÀI LUỒNG: phiếu có dòng ngoài luồng (còn trong phiếu, chưa gỡ) thì PHẢI có ít nhất 1 ảnh đính kèm — ảnh là bằng chứng
       của thứ hàng không có trong đơn. Không có ảnh nào thì chặn + nói rõ để kho biết phải chụp. */
    $off_live = array_values(array_filter($slip['items'], static fn($i) => empty($i['removed']) && !empty($i['off_flow'])));
    if ($off_live) {
        $n_photos = 0;
        foreach ($off_live as $i) $n_photos += count($i['photos'] ?? []);
        if ($n_photos === 0) {
            $names = array_map(static fn($i) => (string) $i['product_name'], $off_live);
            return [
                'ok'   => false,
                'code' => 'offflow_photo',
                'msg'  => 'Phiếu có hàng ngoài luồng (' . implode(', ', array_slice($names, 0, 5)) . (count($names) > 5 ? '…' : '')
                          . ') nhưng chưa có hình ảnh đính kèm. Hãy chụp ít nhất 1 hình cho hàng ngoài luồng rồi bấm "Soạn xong" lại.',
            ];
        }
    }
    if (!empty($slip['summary']['invalid'])) {
        return [
            'ok'  => false,
            'msg' => 'Kiện ' . implode(', ', $slip['summary']['invalid'])
                     . ' chưa khai đúng — phải là số kèm T (thùng) hoặc B (bao), ví dụ 1T hoặc 2B.',
        ];
    }

    /* BẢN CHỤP LÚC BÁO XONG — đây mới là "lịch sử soạn hàng" đúng nghĩa.
       Các dòng trong wh_picking_items vẫn còn sửa được cho tới khi admin đồng bộ, nên nếu
       chỉ đọc lại dòng thì con số trong lịch sử sẽ trôi theo lần sửa sau. Chốt cứng ở đây
       thì về sau vẫn tra được đúng thứ nhân viên đã báo vào thời điểm bấm nút. */
    $live = array_values(array_filter($slip['items'], static fn($i) => empty($i['removed'])));
    $snapshot = [
        'at'       => date('Y-m-d H:i:s'),
        'by'       => (int) $user_id,
        'kien'     => (string) ($slip['summary']['text'] ?? ''),
        'weight'   => (float) ($slip['summary']['weight'] ?? 0),
        'lines'    => count($live),
        'removed'  => count($slip['items']) - count($live),
        'kien_map' => $slip['kien_map'],
        'pickers'  => wh_slip_pickers((int) $slip['id'], (int) $user_id),
        // Kèm luôn quy cách + thứ tự hiển thị: xem lại phiếu cũ phải ra ĐÚNG thứ tự lúc
        // đang soạn (nhóm chẵn quy cách -> quy cách + lẻ -> lẻ -> NVL), không phải A->B.
        'items'    => array_map(static fn($i) => [
            'name'  => (string) $i['product_name'],
            'unit'  => (string) $i['unit'],
            'order' => (float) $i['qty_order'],
            'pick'  => (float) $i['qty_actual'],
            'kien'  => (string) $i['kien_text'],
            'group' => $i['kien_group'],
            'ops'   => (int) $i['ops_qty'],
            'whole' => (int) $i['kien_whole'],
            'rem'   => (float) $i['kien_rem'],
            'type'  => (string) $i['item_type'],
            'sort'  => $i['sort_order'],
            'pack'  => (string) $i['pack_label'],
            'tk'    => (string) $i['inv_kien'],
            'short' => !empty($i['is_short']),
            'stock' => (float) $i['stock'],
            // Hàng ngoài luồng: đánh dấu + số kg + đường dẫn ảnh, để xem lại từ Lịch sử soạn hàng.
            'off'    => !empty($i['off_flow']) ? 1 : 0,
            'kg'     => !empty($i['off_flow']) ? (float) $i['weight_kg'] : 0,   // chỉ dòng ngoài luồng (hàng của đơn: weight_kg là kg/đơn vị)
            'photos' => array_map(static fn($p) => (string) $p['url'], (array) ($i['photos'] ?? [])),
        ], $live),
    ];

    db_update('wh_picking_slips', [
        'status'          => 'done',
        'done_by'         => (int) $user_id,
        'done_at'         => date('Y-m-d H:i:s'),
        'finish_snapshot' => json_encode($snapshot, JSON_UNESCAPED_UNICODE),
    ], 'id = ' . (int) $slip_id);
    return ['ok' => true, 'slip' => wh_get_slip($slip_id)];
}

/* =====================================================================
 *  LỊCH SỬ SOẠN HÀNG
 * ===================================================================== */

/**
 * Những ai đã soạn phiếu này (để hiện avatar).
 * Gộp người tích từng dòng (wh_picking_items.picked_by) với người bấm "Soạn xong"
 * (done_by) — một phiếu 2-3 người cùng bốc là chuyện thường, chỉ lấy done_by thì
 * mất công người còn lại.
 * Trả [{id, name, username, avatar, initial}, ...]
 */
function wh_slip_pickers($slip_id, $done_by = 0)
{
    $slip_id = (int) $slip_id;
    $ids = [];
    if ($slip_id > 0) {
        foreach ((db_fetch_array(
            "SELECT DISTINCT picked_by FROM wh_picking_items
             WHERE slip_id = $slip_id AND picked = 1 AND picked_by > 0"
        ) ?: []) as $r) $ids[] = (int) $r['picked_by'];
    }
    if ((int) $done_by > 0) $ids[] = (int) $done_by;
    $ids = array_values(array_unique(array_filter($ids)));
    if (!$ids) return [];

    $rows = db_fetch_array(
        'SELECT id, fullname, username, avatar FROM tbl_users WHERE id IN (' . implode(',', $ids) . ')'
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $ten = trim((string) $r['fullname']) !== '' ? (string) $r['fullname'] : (string) $r['username'];
        $out[] = [
            'id'       => (int) $r['id'],
            'name'     => $ten,
            'username' => (string) $r['username'],
            'avatar'   => (string) ($r['avatar'] ?? ''),
            'initial'  => mb_strtoupper(mb_substr($ten, 0, 1, 'UTF-8'), 'UTF-8'),
        ];
    }
    return $out;
}

/* ---- Tìm phiếu theo TÊN HÀNG HÓA (ô tìm cạnh tiêu đề "Lịch sử soạn hàng") ---- */

/** Tách tên thành các chữ không dấu: "Ô Long (1kg)" -> ['o', 'long', '1kg']. */
function wh_name_words($s)
{
    static $map = null;
    if ($map === null) {
        $map = [];
        $groups = [
            'a' => 'àáạảãâầấậẩẫăằắặẳẵ', 'e' => 'èéẹẻẽêềếệểễ', 'i' => 'ìíịỉĩ',
            'o' => 'òóọỏõôồốộổỗơờớợởỡ', 'u' => 'ùúụủũưừứựửữ', 'y' => 'ỳýỵỷỹ', 'd' => 'đ',
        ];
        foreach ($groups as $base => $chars) {
            foreach (preg_split('//u', $chars, -1, PREG_SPLIT_NO_EMPTY) as $ch) $map[$ch] = $base;
        }
    }
    $s = strtr(mb_strtolower((string) $s, 'UTF-8'), $map);
    $s = (string) preg_replace('/[\x{0300}-\x{036f}]/u', '', $s);   // dấu gõ rời (ký tự tổ hợp)
    return preg_split('/[^\p{L}\p{N}]+/u', $s, -1, PREG_SPLIT_NO_EMPTY) ?: [];
}

/**
 * Tên có khớp từ khoá không ($kw = wh_name_words của từ khoá). Khớp khi: viết liền / viết rời khác nhau ("olong" ~ "Ô Long",
 * "1 kg" ~ "1kg"); hoặc đủ mọi chữ, không cần đúng thứ tự ("bot royal" ~ "Bột Sữa Royal's"); gõ MỘT chữ thì nằm đâu trong tên cũng được.
 * Nhiều chữ thì mỗi chữ gõ phải là phần đầu của một chữ trong tên — để "o long" không dính vào "kẹo longan".
 */
function wh_name_match($name, $kw)
{
    $words = wh_name_words($name);
    if (!$words || !$kw) return false;

    $compact = implode('', $kw);
    foreach ($words as $i => $t) {
        if (count($kw) === 1 && strpos($t, $compact) !== false) return true;
        if (strpos(implode('', array_slice($words, $i)), $compact) === 0) return true;
    }

    foreach ($kw as $w) {
        $found = false;
        foreach ($words as $t) {
            if (strpos($t, $w) === 0) { $found = true; break; }
        }
        if (!$found) return false;
    }
    return true;
}

/**
 * Mỗi SP / NVL có thể có 2 tên: tên đầy đủ và tên thường gọi (tên ngắn). Bản chụp phiếu chỉ giữ 1 tên -> tra bảng này để gõ tên nào cũng
 * ra, và để thẻ kết quả hiện tên thường gọi. Khoá "<loại>|<tên chữ thường>" -> ['short' => tên thường gọi, 'other' => [tên còn lại]].
 */
function wh_goods_name_map()
{
    $map = [];
    $sources = [
        'product'  => 'SELECT product_name AS full_name, common_product_name AS short_name FROM products',
        'material' => 'SELECT material_name AS full_name, common_material_name AS short_name FROM material_information',
    ];
    foreach ($sources as $type => $sql) {
        foreach ((db_fetch_array($sql) ?: []) as $r) {
            $full  = trim((string) $r['full_name']);
            $short = trim((string) $r['short_name']);
            if ($full === '' || $short === '') continue;
            $kf = $type . '|' . mb_strtolower($full, 'UTF-8');
            $ks = $type . '|' . mb_strtolower($short, 'UTF-8');
            if (!isset($map[$kf])) $map[$kf] = ['short' => $short, 'other' => []];
            $map[$kf]['other'][] = $short;
            if (!isset($map[$ks])) $map[$ks] = ['short' => $short, 'other' => []];
            $map[$ks]['short'] = $short;
            $map[$ks]['other'][] = $full;
        }
    }
    return $map;
}

/**
 * Các dòng của 1 phiếu có tên khớp từ khoá, gộp dòng trùng tên + đơn vị. Trả [{name, unit, qty (thực soạn), off, kg}].
 * $for_guest: chi nhánh KHÔNG được thấy hàng ngoài luồng (xem wh_get_slip) nên cũng không được dò ra bằng ô tìm.
 */
function wh_history_found_items($items, $kw, $names, $for_guest)
{
    $out = [];
    foreach ((array) $items as $i) {
        $type = (string) ($i['type'] ?? '');
        $off  = !empty($i['off']) || $type === 'offflow';
        if ($off && $for_guest) continue;

        $name = (string) ($i['name'] ?? '');
        $info = null;
        if (!$off) {
            $low = mb_strtolower(trim($name), 'UTF-8');
            foreach (($type !== '' ? [$type] : ['product', 'material']) as $t) {
                if (isset($names[$t . '|' . $low])) { $info = $names[$t . '|' . $low]; break; }
            }
        }
        $match = false;
        foreach (array_merge([$name], $info ? $info['other'] : []) as $n) {
            if (wh_name_match($n, $kw)) { $match = true; break; }
        }
        if (!$match) continue;

        $show = $info ? $info['short'] : $name;
        $unit = $off ? '' : (string) ($i['unit'] ?? '');
        $key  = ($off ? '1|' : '0|') . mb_strtolower($show . '|' . $unit, 'UTF-8');
        if (!isset($out[$key])) $out[$key] = ['name' => $show, 'unit' => $unit, 'qty' => 0.0, 'off' => $off ? 1 : 0, 'kg' => 0.0];
        if ($off) $out[$key]['kg'] += (float) ($i['kg'] ?? 0);
        else      $out[$key]['qty'] += (float) ($i['pick'] ?? 0);
    }
    return array_values($out);
}

/** Giữ lại những phiếu có hàng khớp từ khoá, gắn 'found'. Đọc bản chụp lúc báo xong; phiếu không có bản chụp thì đọc dòng hiện tại. */
function wh_history_search($slips, $kw, $for_guest)
{
    $names = wh_goods_name_map();

    $no_snap = [];
    foreach ($slips as $s) {
        if (trim((string) $s['finish_snapshot']) === '') $no_snap[] = (int) $s['id'];
    }
    $live = [];
    if ($no_snap) {
        foreach ((db_fetch_array(
            'SELECT slip_id, item_type, product_name, unit, qty_actual, weight_kg FROM wh_picking_items
             WHERE removed = 0 AND slip_id IN (' . implode(',', $no_snap) . ') ORDER BY seq ASC, id ASC'
        ) ?: []) as $d) {
            $live[(int) $d['slip_id']][] = [
                'name' => $d['product_name'], 'unit' => $d['unit'], 'pick' => $d['qty_actual'], 'type' => $d['item_type'],
                'kg'   => $d['item_type'] === 'offflow' ? $d['weight_kg'] : 0,
            ];
        }
    }

    $out = [];
    foreach ($slips as $s) {
        $snap  = json_decode((string) $s['finish_snapshot'], true);
        $items = (is_array($snap) && !empty($snap['items'])) ? $snap['items'] : ($live[(int) $s['id']] ?? []);
        $found = wh_history_found_items($items, $kw, $names, $for_guest);
        if ($found) {
            $s['found'] = $found;
            $out[] = $s;
        }
    }
    return $out;
}

/**
 * Lịch sử phiếu đã soạn xong, lọc theo khoảng ngày + phân trang.
 * Lọc theo done_at (ngày báo xong) chứ không phải sent_at — người tra cứu nghĩ theo
 * "hôm đó soạn cái gì", không phải "hôm đó admin gửi cái gì".
 * $owner_uid > 0: CHỈ phiếu của các đơn do user đó đặt (chi nhánh xem lịch sử soạn đơn của mình).
 * $keyword khác rỗng: CHỈ phiếu có hàng hóa khớp tên; mỗi dòng trả thêm 'found' (các mặt hàng khớp + số lượng thực soạn).
 */
function wh_history_slips($from = '', $to = '', $page = 1, $per_page = 10, $owner_uid = 0, $keyword = '')
{
    wh_ensure_tables();
    $page = max(1, (int) $page);
    $per  = max(1, min(100, (int) $per_page));
    $off  = ($page - 1) * $per;
    $owner_uid = (int) $owner_uid;

    $where = ["s.status = 'done'", 's.done_at IS NOT NULL'];
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $from)) $where[] = "s.done_at >= '" . escape_string($from) . " 00:00:00'";
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $to))   $where[] = "s.done_at <= '" . escape_string($to) . " 23:59:59'";
    if ($owner_uid > 0) $where[] = "h.user_id = $owner_uid";
    $w = implode(' AND ', $where);
    $join = $owner_uid > 0 ? 'INNER JOIN factory_order_sales_history h ON h.id = s.order_id' : '';

    $sql = "SELECT s.id, s.order_id, s.customer_name, s.customer_short, s.accent, s.done_at, s.done_by,
                   s.synced, s.synced_at, s.finish_snapshot
            FROM wh_picking_slips s
            $join
            WHERE $w
            ORDER BY s.done_at DESC, s.id DESC";
    $kw = wh_name_words(mb_substr((string) $keyword, 0, 100, 'UTF-8'));
    if ($kw) {
        // Tìm theo hàng: tên nằm trong JSON bản chụp nên phải lọc ở PHP rồi mới phân trang.
        $matched = wh_history_search(db_fetch_array($sql) ?: [], $kw, $owner_uid > 0);
        $total   = count($matched);
        $rows    = array_slice($matched, $off, $per);
    } else {
        $rows  = db_fetch_array("$sql LIMIT $per OFFSET $off") ?: [];
        $total = (int) db_num_rows("SELECT s.id FROM wh_picking_slips s $join WHERE $w");
    }

    foreach ($rows as &$r) {
        $snap = json_decode((string) $r['finish_snapshot'], true);
        if (!is_array($snap)) $snap = [];
        $r['label'] = trim((string) $r['customer_short']) !== ''
            ? (string) $r['customer_short'] : (string) $r['customer_name'];

        // Phiếu chốt TRƯỚC khi có cột finish_snapshot thì không có bản chụp — dựng tạm từ
        // dòng hiện tại để lịch sử không hiện "0 dòng". Chỉ chạy cho phiếu cũ, tối đa
        // bằng số dòng 1 trang nên không nặng.
        if (!$snap) {
            $s = wh_get_slip((int) $r['id']);
            if ($s) {
                $live = array_filter($s['items'], static fn($i) => empty($i['removed']));
                $snap = [
                    'kien'   => (string) ($s['summary']['text'] ?? ''),
                    'lines'  => count($live),
                    'weight' => (float) ($s['summary']['weight'] ?? 0),
                ];
            }
        }
        $r['kien']    = (string) ($snap['kien'] ?? '');
        $r['lines']   = (int) ($snap['lines'] ?? 0);
        // Chi nhánh (owner_uid > 0) không thấy hàng ngoài luồng -> số SP của họ không tính nó (xem wh_get_slip $for_guest).
        if ($owner_uid > 0 && !empty($snap['items']) && is_array($snap['items'])) {
            $r['lines'] = max(0, $r['lines'] - count(array_filter($snap['items'], static fn($i) => !empty($i['off']))));
        }
        $r['weight']  = (float) ($snap['weight'] ?? 0);
        // Nhiều người cùng soạn 1 phiếu -> trả cả danh sách để hiện nhiều avatar.
        $r['pickers'] = wh_slip_pickers((int) $r['id'], (int) $r['done_by']);
        unset($r['finish_snapshot']);
    }
    unset($r);

    return [
        'rows'        => $rows,
        'searching'   => (bool) $kw,   // từ khoá chỉ toàn ký hiệu ("-", "%") coi như không tìm -> màn hình phải vẽ thẻ thường
        'total'       => $total,
        'page'        => $page,
        'per_page'    => $per,
        'total_pages' => (int) ceil($total / $per),
    ];
}

/** Chi tiết 1 phiếu trong lịch sử: ưu tiên bản chụp lúc báo xong, chưa có thì đọc dòng hiện tại. $for_guest: chi nhánh xem -> bỏ hàng ngoài luồng. */
function wh_history_detail($slip_id, $for_guest = false)
{
    // Đọc phiếu ĐẦY ĐỦ (cần cột finish_snapshot); chi nhánh thì lọc hàng ngoài luồng ở khối $for_guest phía dưới.
    $slip = wh_get_slip($slip_id);
    if (!$slip) return null;
    $snap = json_decode((string) ($slip['finish_snapshot'] ?? ''), true);

    /* Bản chụp làm TRƯỚC khi bổ sung 5 trường quy cách (ops/whole/rem/type/sort) thì không
       dựng lại được thứ tự -> vá từ chính các dòng còn trong CSDL. Khớp theo VỊ TRÍ là an
       toàn: cả 2 danh sách đều sinh ra từ cùng một truy vấn sắp theo seq, id. */
    if (is_array($snap) && !empty($snap['items']) && !array_key_exists('ops', $snap['items'][0])) {
        $live = array_values(array_filter($slip['items'], static fn($i) => empty($i['removed'])));
        foreach ($snap['items'] as $k => $it) {
            if (!isset($live[$k])) break;
            $snap['items'][$k]['ops']   = (int) $live[$k]['ops_qty'];
            $snap['items'][$k]['whole'] = (int) $live[$k]['kien_whole'];
            $snap['items'][$k]['rem']   = (float) $live[$k]['kien_rem'];
            $snap['items'][$k]['type']  = (string) $live[$k]['item_type'];
            $snap['items'][$k]['sort']  = $live[$k]['sort_order'];
            $snap['items'][$k]['pack']  = (string) $live[$k]['pack_label'];
            $snap['items'][$k]['tk']    = (string) $live[$k]['inv_kien'];
            $snap['items'][$k]['short'] = !empty($live[$k]['is_short']);
            $snap['items'][$k]['stock'] = (float) $live[$k]['stock'];
        }
    }

    if (!is_array($snap) || empty($snap['items'])) {
        $live = array_values(array_filter($slip['items'], static fn($i) => empty($i['removed'])));
        $snap = [
            'at'     => (string) ($slip['done_at'] ?? ''),
            'kien'   => (string) ($slip['summary']['text'] ?? ''),
            'weight' => (float) ($slip['summary']['weight'] ?? 0),
            'lines'  => count($live),
            'items'  => array_map(static fn($i) => [
                'name'  => (string) $i['product_name'],
                'unit'  => (string) $i['unit'],
                'order' => (float) $i['qty_order'],
                'pick'  => (float) $i['qty_actual'],
                'kien'  => (string) $i['kien_text'],
                'group' => $i['kien_group'],
                'ops'   => (int) $i['ops_qty'],
                'whole' => (int) $i['kien_whole'],
                'rem'   => (float) $i['kien_rem'],
                'type'  => (string) $i['item_type'],
                'sort'  => $i['sort_order'],
                'pack'  => (string) $i['pack_label'],
                'tk'    => (string) $i['inv_kien'],
                'short' => !empty($i['is_short']),
                'stock' => (float) $i['stock'],
                'off'    => !empty($i['off_flow']) ? 1 : 0,
                'kg'     => !empty($i['off_flow']) ? (float) $i['weight_kg'] : 0,
                'photos' => array_map(static fn($p) => (string) $p['url'], (array) ($i['photos'] ?? [])),
            ], $live),
        ];
    }

    // Bản chụp lúc báo xong có sẵn dòng ngoài luồng (+ ảnh) -> chi nhánh xem thì lọc ra, kẻo lộ hàng/ảnh nội bộ của kho.
    if ($for_guest && is_array($snap) && !empty($snap['items'])) {
        $snap['items'] = array_values(array_filter($snap['items'], static fn($i) => empty($i['off'])));
        $snap['lines'] = count($snap['items']);
    }

    return [
        'id'        => (int) $slip['id'],
        'order_id'  => (int) $slip['order_id'],
        'label'     => trim((string) $slip['customer_short']) !== '' ? (string) $slip['customer_short'] : (string) $slip['customer_name'],
        'receiver'  => (string) $slip['receiver'],
        'address'   => (string) $slip['address'],
        'parent_name' => (string) ($slip['parent_customer_name'] ?? ''),   // khách mẹ (chỉ có khi phiếu của khách con)
        'note'      => (string) $slip['note'],
        'done_at'   => (string) ($slip['done_at'] ?? ''),
        'pickers'   => wh_slip_pickers((int) $slip['id'], (int) ($slip['done_by'] ?? 0)),
        'accent'    => (string) ($slip['accent'] ?? '#16a34a'),
        'phone'     => (string) ($slip['phone'] ?? ''),
        'synced'    => !empty($slip['synced']),
        'synced_at' => (string) ($slip['synced_at'] ?? ''),
        'snapshot'  => $snap,
    ];
}

/* =====================================================================
 *  ADMIN: ĐỒNG BỘ NGƯỢC VỀ ĐƠN HÀNG
 * ===================================================================== */

/**
 * Ghi đè order_items của đơn gốc bằng đúng những gì nhân viên đã chốt soạn.
 * CHỈ đụng vào đơn trong factory_order_sales_history; KHÔNG tự đẩy sang xuất
 * kho bán hàng — anh Sáu chốt bước đó vẫn làm tay ở /warehouse_outbound.
 */
function wh_sync_to_order($slip_id)
{
    wh_ensure_tables();
    $slip = wh_get_slip($slip_id);
    if (!$slip) return ['ok' => false, 'msg' => 'Không tìm thấy phiếu soạn.'];
    $order_id = (int) $slip['order_id'];
    if ($order_id <= 0) return ['ok' => false, 'msg' => 'Phiếu này không gắn với đơn hàng nào.'];
    if (!db_fetch_row("SELECT id FROM factory_order_sales_history WHERE id = $order_id LIMIT 1")) {
        return ['ok' => false, 'msg' => 'Đơn hàng gốc không còn tồn tại.'];
    }

    $items = [];
    $wt = 0.0; $val = 0.0;
    foreach ($slip['items'] as $it) {
        if (!empty($it['removed'])) continue;
        // HÀNG NGOÀI LUỒNG chỉ nằm ở phiếu soạn: không ghi đè vào đơn gốc (nên cũng không sang xuất kho bán hàng).
        if (($it['item_type'] ?? '') === 'offflow' || !empty($it['off_flow'])) continue;
        $q = (float) $it['qty_actual'];
        if ($q <= 0) continue;
        $isMat = ($it['item_type'] === 'material');
        $wkg   = (float) $it['weight_kg'];
        $price = (float) $it['system_price'];
        $lw = $q * $wkg;
        $lv = $q * $price;
        $items[] = [
            'product_id'   => $isMat ? null : (int) $it['item_id'],
            'material_id'  => $isMat ? (int) $it['item_id'] : null,
            'type'         => $isMat ? 'material' : 'product',
            'product_name' => (string) $it['product_name'],
            'unit'         => (string) $it['unit'],
            'qt_order'     => $q,
            'weight_kg'    => $wkg,
            'system_price' => $price,
            'line_weight'  => $lw,
            'line_value'   => $lv,
        ];
        $wt  += $lw;
        $val += $lv;
    }
    if (!$items) return ['ok' => false, 'msg' => 'Phiếu soạn không còn dòng hàng nào có số lượng.'];

    db_update('factory_order_sales_history', [
        'order_items'  => json_encode($items, JSON_UNESCAPED_UNICODE),
        'weight_total' => $wt,
        'value_total'  => $val,
        'description'  => 'order nhà máy ' . number_format($wt, 0, ',', '.') . 'kg - ' . number_format($val, 0, ',', '.') . ' đ',
    ], "id = $order_id");

    db_update('wh_picking_slips', [
        'synced'    => 1,
        'synced_at' => date('Y-m-d H:i:s'),
    ], 'id = ' . (int) $slip['id']);

    return ['ok' => true, 'order_id' => $order_id, 'lines' => count($items), 'weight' => $wt, 'value' => $val];
}

/**
 * Xoá hẳn 1 phiếu soạn + toàn bộ dòng của nó.
 * XOÁ CỨNG là cố ý: phiếu soạn chỉ là bản nháp công việc của kho, không phải chứng
 * từ. Đơn hàng gốc và các bút toán xuất kho nằm chỗ khác nên không bị ảnh hưởng —
 * kể cả phiếu đã đồng bộ, số đã ghi vào đơn vẫn còn nguyên trong đơn.
 */
function wh_delete_slip($slip_id)
{
    wh_ensure_tables();
    $slip_id = (int) $slip_id;
    if ($slip_id <= 0) return false;
    if (!db_fetch_row("SELECT id FROM wh_picking_slips WHERE id = $slip_id LIMIT 1")) return false;
    // Ảnh hàng ngoài luồng đi theo phiếu: xoá file vật lý rồi mới xoá dòng.
    foreach ((db_fetch_array("SELECT file_url FROM wh_picking_photos WHERE slip_id = $slip_id") ?: []) as $p) wh_unlink_url((string) $p['file_url']);
    db_query("DELETE FROM wh_picking_photos WHERE slip_id = $slip_id");
    db_query("DELETE FROM wh_picking_items WHERE slip_id = $slip_id");
    db_query("DELETE FROM wh_picking_slips WHERE id = $slip_id");
    return true;
}

/** Admin bấm cho 1 dòng nhân viên đã gỡ quay lại phiếu. */
function wh_restore_item($item_id)
{
    return wh_remove_item($item_id, false);
}
