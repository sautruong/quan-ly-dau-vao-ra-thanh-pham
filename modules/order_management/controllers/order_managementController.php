<?php
/**
 * order_management controller — phía nhà máy: xem đơn từ chi nhánh + in phiếu soạn hàng.
 */
require_once __DIR__ . '/../../../libraries/notifications.php';
require_once __DIR__ . '/../../../libraries/order_feedback.php';

function construct()
{
    load_model('order_management');
}

/**
 * Nạp model module Kho (phiếu soạn) — chỉ nạp MODEL, không nạp controller bên đó
 * để khỏi trùng tên hàm.
 *
 * PHẢI gọi TRONG action, không được require ở đầu tệp: load_model() dùng `require`
 * trần nên nếu warehouseModel kéo order_managementModel vào trước construct() thì
 * construct() nạp lại lần nữa -> "Cannot redeclare om_get_branch_pickup_reminders()".
 */
function om_load_warehouse_model()
{
    require_once __DIR__ . '/../../warehouse/models/warehouseModel.php';
}

/** Id user nhà máy đang thao tác (để gắn actor cho chuông). */
function om_actor_id()
{
    if (!function_exists('permission_current_user')) return 0;
    $u = permission_current_user();
    return (int) ($u['id'] ?? 0);
}

/** Đẩy chuông cho người gửi đơn (bán hàng) khi nhà máy có thao tác. */
function om_notify_seller($order_meta, $title, $message)
{
    $uid = (int) ($order_meta['user_id'] ?? 0);
    if ($uid <= 0) return;
    $link = '?mod=sell_factory&controllers=sell_factory&action=order_history';
    notify_create($uid, $title, $message, $link, 'factory_order', om_actor_id());
}

/* ------------------------------------------------------------------
 * VIEW: Đơn hàng từ chi nhánh
 * ------------------------------------------------------------------ */
function branch_ordersAction()
{
    om_apply_auto_delete_picked();
    $page = isset($_GET['page']) ? (int) $_GET['page'] : 1;
    $data = om_get_branch_orders($page, 10);
    $data['customers'] = om_get_customers();
    // Khách con của chi nhánh (2/12/2026): ô chọn khách ở "Thêm đơn hàng thủ công" xếp khách con ngay dưới khách mẹ.
    bc_ensure_tables();
    $data['branch_customers'] = om_get_branch_customers_by_parent();
    $data['auto_delete_days'] = om_get_auto_delete_days();
    // Trạng thái phiếu soạn của từng đơn (1 truy vấn cho cả trang) -> nút "Gửi phiếu soạn"
    // biết mình đang ở trạng thái nào: chưa gửi / đang soạn / đã soạn xong.
    om_load_warehouse_model();
    $data['slip_map'] = wh_slip_map_for_orders(array_map(
        static fn($r) => (int) $r['id'],
        $data['rows']
    ));
    // Phản hồi (emoji + tin) của nhà máy vào ghi chú chi nhánh — chỉ đơn có ghi chú + có người đặt mới hiện khối này.
    $data['feedback'] = ofb_load(array_map(static fn($r) => (int) $r['id'], $data['rows']), om_actor_id());
    load_view('branch_orders', [
        'data' => $data,
    ]);
}

/* ------------------------------------------------------------------
 * PHẢN HỒI GHI CHÚ CỦA CHI NHÁNH: thả emoji + viết phản hồi (libraries/order_feedback.php)
 * permission_guard() mở cho action không có trong tbl_views nên tự kiểm quyền ở đây:
 * chỉ người có view "Đơn hàng từ chi nhánh" (và admin) mới phản hồi được.
 * ------------------------------------------------------------------ */
function om_feedback_guard_json($tu_choi = 'Bạn không có quyền phản hồi đơn hàng.')
{
    header('Content-Type: application/json; charset=utf-8');
    $u = function_exists('permission_current_user') ? permission_current_user() : null;
    if (!$u) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.'], JSON_UNESCAPED_UNICODE); exit; }
    if (!in_array((int) $u['id'], permission_user_ids_for_view('order_management', 'order_management', 'branch_orders'), true)) {
        echo json_encode(['ok' => false, 'msg' => $tu_choi], JSON_UNESCAPED_UNICODE); exit;
    }
    return (int) $u['id'];
}

/* AJAX, CHỈ ĐỌC, cho bản điện thoại: tìm, lọc, đếm đơn. GET nhom (xem om_orders_list), q, page — hoặc id để lấy đúng 1 đơn (rows rỗng: đơn đã bị xóa).
 * 'ngay' = cài đặt tự xóa đơn đã bốc. */
function orders_listAction()
{
    $uid = om_feedback_guard_json('Bạn không có quyền xem đơn hàng từ chi nhánh.');
    om_load_warehouse_model();
    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    $r  = $id > 0
        ? ['rows' => om_branch_order_rows('AND h.id = ' . $id, 1)]
        : om_orders_list((string) ($_GET['nhom'] ?? 'chua'), (string) ($_GET['q'] ?? ''), (int) ($_GET['page'] ?? 1));
    $ids   = array_map(static fn($o) => (int) $o['id'], $r['rows']);
    $slips = wh_slip_map_for_orders($ids);
    $fb    = ofb_load($ids, $uid);
    $r['rows'] = array_map(static fn($o) => om_order_json($o, $slips[(int) $o['id']] ?? null, $fb[(int) $o['id']]), $r['rows']);
    echo json_encode(['ok' => true, 'ngay' => om_get_auto_delete_days()] + $r, JSON_UNESCAPED_UNICODE);
}

/* AJAX: thả / đổi / bỏ emoji vào ghi chú của 1 đơn. POST order_id, emoji. Trả bản phản hồi mới của đơn. */
function note_feedback_reactAction()
{
    $uid = om_feedback_guard_json();
    $oid = isset($_POST['order_id']) ? (int) $_POST['order_id'] : 0;
    $r   = ofb_react($oid, $uid, (string) ($_POST['emoji'] ?? ''));
    if (empty($r['ok'])) { echo json_encode($r, JSON_UNESCAPED_UNICODE); return; }
    $all = ofb_load([$oid], $uid);
    echo json_encode(['ok' => true, 'action' => $r['action'], 'fb' => $all[$oid]], JSON_UNESCAPED_UNICODE);
}

/* AJAX: gửi phản hồi vào ghi chú của 1 đơn (báo chuông cho chi nhánh). POST order_id, text. */
function note_feedback_replyAction()
{
    $uid = om_feedback_guard_json();
    $oid = isset($_POST['order_id']) ? (int) $_POST['order_id'] : 0;
    $r   = ofb_reply($oid, $uid, (string) ($_POST['text'] ?? ''));
    if (empty($r['ok'])) { echo json_encode($r, JSON_UNESCAPED_UNICODE); return; }
    $all = ofb_load([$oid], $uid);
    echo json_encode(['ok' => true, 'fb' => $all[$oid]], JSON_UNESCAPED_UNICODE);
}

/* AJAX: "Xem hàng thiếu" (modal Xem đơn hàng) -> click ô Thiếu để đối chiếu công thức với tồn NVL. */
function check_shortage_recipeAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $pid      = isset($_GET['product_id']) ? (int) $_GET['product_id'] : 0;
    $shortage = isset($_GET['shortage']) ? (float) $_GET['shortage'] : 0;
    if ($pid <= 0 || $shortage <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu dữ liệu']); return; }
    echo json_encode(om_check_shortage_recipe($pid, $shortage), JSON_UNESCAPED_UNICODE);
}

/* AJAX: "Thêm vào lịch sản xuất" (modal Xem hàng thiếu) -> gán các sản phẩm thiếu vào Kế hoạch
 * sản xuất dài ngày (production_staff / long_term_production_plans), ngày tính theo tùy chọn
 * chọn từ dropdown. Số lượng dự kiến = lần sản xuất gần nhất (finished_product_production_data),
 * chưa có lần nào thì lấy 0. POST: product_ids (JSON mảng product_id), option. */
function ajax_add_shortage_to_planAction()
{
    header('Content-Type: application/json; charset=utf-8');
    require_once __DIR__ . '/../../production_staff/models/production_staffModel.php';

    $offsets = ['tomorrow' => 1, '2d' => 2, '3d' => 3, 'nextweek' => 7];
    $option  = (string) ($_POST['option'] ?? '');
    if (!isset($offsets[$option])) {
        echo json_encode(['ok' => false, 'msg' => 'Chưa chọn thời điểm.']);
        exit;
    }
    $plan_date = date('Y-m-d', strtotime('+' . $offsets[$option] . ' day'));

    $ids = $_POST['product_ids'] ?? '';
    if (is_string($ids)) {
        $decoded = json_decode($ids, true);
        $ids     = is_array($decoded) ? $decoded : [];
    }
    if (!is_array($ids) || empty($ids)) {
        echo json_encode(['ok' => false, 'msg' => 'Không có sản phẩm nào để thêm.']);
        exit;
    }

    $added = 0;
    foreach ($ids as $pid) {
        $pid = (int) $pid;
        if ($pid <= 0) continue;
        $row = db_fetch_row(
            "SELECT quantity FROM finished_product_production_data
             WHERE product_id = $pid ORDER BY created_at DESC, id DESC LIMIT 1"
        );
        $qty = $row ? (float) $row['quantity'] : 0;
        if (ltp_add_product($plan_date, $pid, $qty) > 0) $added++;
    }

    echo json_encode(['ok' => true, 'added' => $added, 'plan_date' => $plan_date], JSON_UNESCAPED_UNICODE);
    exit;
}

/* AJAX: lưu cài đặt tự xóa đơn đã bốc (0/1/3/7/30 ngày). */
function set_auto_delete_settingAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $days = isset($_POST['days']) ? (int) $_POST['days'] : 0;
    echo json_encode(['ok' => om_set_auto_delete_days($days)], JSON_UNESCAPED_UNICODE);
}

/* AJAX: nhà máy tạo đơn hàng thủ công cho 1 chi nhánh (không qua bán hàng gửi lên). */
function create_manual_orderAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $customer_id = isset($_POST['customer_id']) ? (int) $_POST['customer_id'] : 0;
    $items       = isset($_POST['items']) ? json_decode($_POST['items'], true) : [];
    $order_date  = isset($_POST['order_date']) ? trim((string) $_POST['order_date']) : '';
    $note        = isset($_POST['note']) ? trim((string) $_POST['note']) : '';
    // Khách con của chi nhánh (0 = đặt thẳng cho khách mẹ). customer_id luôn là KHÁCH MẸ — xem libraries/branch_customers.php.
    $bc_id       = isset($_POST['branch_customer_id']) ? (int) $_POST['branch_customer_id'] : 0;
    if ($customer_id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Chưa chọn chi nhánh']); return; }
    if (!is_array($items) || !$items) { echo json_encode(['ok' => false, 'msg' => 'Chưa có sản phẩm']); return; }
    if ($bc_id > 0) {
        $bc = bc_get($bc_id);
        if (!$bc || !$bc['active'] || (int) $bc['parent_id'] !== $customer_id) {
            echo json_encode(['ok' => false, 'msg' => 'Khách con không thuộc khách đã chọn (hoặc đã bị ẩn). Chọn lại khách.'], JSON_UNESCAPED_UNICODE);
            return;
        }
    }
    $id = om_create_manual_order($customer_id, $items, $order_date, $note, $bc_id);
    if (!$id) { echo json_encode(['ok' => false, 'msg' => 'Không tạo được đơn']); return; }
    echo json_encode(['ok' => true, 'id' => $id], JSON_UNESCAPED_UNICODE);
}

/* AJAX: THÊM NHANH khách con của chi nhánh ngay ở màn "Thêm đơn hàng thủ công" (nút "+ Thêm" cạnh ô chọn khách -> drawer).
 * Cùng sổ với tab "Danh sách khách của chi nhánh" ở Quản lý khách hàng. Quyền: người có view "Đơn hàng từ chi nhánh" VÀ được sửa
 * (không phải chỉ xem). POST: parent_customer_id, name, short_name, address, receiver, phone, secondary_color. */
function create_branch_customerAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $u = function_exists('permission_current_user') ? permission_current_user() : null;
    if (!$u) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.'], JSON_UNESCAPED_UNICODE); return; }
    if (!in_array((int) $u['id'], permission_user_ids_for_view('order_management', 'order_management', 'branch_orders'), true)) {
        echo json_encode(['ok' => false, 'msg' => 'Bạn không có quyền thêm khách ở đây.'], JSON_UNESCAPED_UNICODE); return;
    }
    permission_require_can_edit('order_management', 'order_management', 'branch_orders', 'ok');
    $r = bc_create($_POST, (int) $u['id']);
    if (empty($r['ok'])) { echo json_encode(['ok' => false, 'msg' => (string) ($r['message'] ?? 'Không lưu được.')], JSON_UNESCAPED_UNICODE); return; }
    echo json_encode(['ok' => true, 'row' => $r['row']], JSON_UNESCAPED_UNICODE);
}

/* ------------------------------------------------------------------
 * VIEW: Phiếu soạn hàng (A4) — từ đơn (order_id) hoặc nhập tay
 * ------------------------------------------------------------------ */
function picking_slipAction()
{
    $order_id = isset($_GET['order_id']) ? (int) $_GET['order_id'] : 0;
    $order    = $order_id > 0 ? om_get_order($order_id) : null;
    load_view('picking_slip', [
        'order'     => $order,
        'customers' => om_get_customers(),
    ]);
}

/* ------------------------------------------------------------------
 * AJAX: tìm sản phẩm cho nhập tay phiếu soạn
 * ------------------------------------------------------------------ */
function search_product_slipAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $keyword = isset($_GET['keyword']) ? trim($_GET['keyword']) : '';
    if ($keyword === '') { echo json_encode(['ok' => true, 'data' => []]); return; }
    echo json_encode(['ok' => true, 'data' => om_search_products($keyword)], JSON_UNESCAPED_UNICODE);
}

/** Quyền xem tồn ở view "Thêm đơn hàng thủ công": đã đăng nhập + có view "Đơn hàng từ chi nhánh". Không đủ quyền -> đã echo JSON lỗi, trả false. */
function om_new_order_stock_allowed()
{
    $u = function_exists('permission_current_user') ? permission_current_user() : null;
    if (!$u) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.']); return false; }
    if (!in_array((int) $u['id'], permission_user_ids_for_view('order_management', 'order_management', 'branch_orders'), true)) {
        echo json_encode(['ok' => false, 'msg' => 'Bạn không có quyền xem tồn kho ở đây.']); return false;
    }
    return true;
}

/* AJAX: tồn kho thành phẩm nhóm theo danh mục — cột trái của view "Thêm đơn hàng thủ công" (chỉ người có view Đơn hàng từ chi nhánh). */
function new_order_stockAction()
{
    header('Content-Type: application/json; charset=utf-8');
    if (!om_new_order_stock_allowed()) return;
    echo json_encode(['ok' => true, 'groups' => om_stock_groups_for_new_order()], JSON_UNESCAPED_UNICODE);
}

/* AJAX: SP ĐANG HẾT / TỒN ÂM khớp từ khoá — cột trái chỉ liệt kê SP còn tồn, nên khi gõ từ khoá ở ô tìm thì bù thêm nhóm này để vẫn bấm thêm
 * vào đơn được (giống "Đang hết / tồn âm" ở order_factory). GET: keyword. Cùng quyền với new_order_stock. */
function new_order_stock_outAction()
{
    header('Content-Type: application/json; charset=utf-8');
    if (!om_new_order_stock_allowed()) return;
    $keyword = isset($_GET['keyword']) ? trim((string) $_GET['keyword']) : '';
    if ($keyword === '') { echo json_encode(['ok' => true, 'data' => []]); return; }
    echo json_encode(['ok' => true, 'data' => om_search_out_of_stock($keyword)], JSON_UNESCAPED_UNICODE);
}

/* AJAX: đánh dấu / bỏ đánh dấu đã bốc. */
function set_pickedAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id     = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    $picked = !empty($_POST['picked']);
    echo json_encode(['ok' => om_set_picked($id, $picked)], JSON_UNESCAPED_UNICODE);
}

/* AJAX: khóa / mở khóa đơn. */
function set_lockAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id     = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    $locked = !empty($_POST['locked']);
    echo json_encode(['ok' => om_set_lock($id, $locked)], JSON_UNESCAPED_UNICODE);
}

/* AJAX: nhà máy ẩn đơn. Nếu đơn CHƯA bốc -> báo bán hàng "đã xem & bỏ qua". */
function delete_orderAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    if ($id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu id']); return; }
    $meta = om_get_order_meta($id);
    $ok   = om_delete_order($id);
    if ($ok) {
        // Kho đang soạn dở thì phiếu của đơn này dừng theo, kẻo kho cứ soạn một đơn không còn. Phiếu đã soạn xong giữ lại làm lịch sử.
        om_load_warehouse_model();
        wh_ensure_tables();
        db_query("UPDATE wh_picking_slips SET status = 'cancelled' WHERE order_id = $id AND status IN ('new','doing')");
    }
    // Chưa đánh dấu đã bốc mà nhà máy bỏ đơn -> báo lại cho bán hàng.
    if ($ok && $meta && empty($meta['picked'])) {
        om_notify_seller($meta, 'Nhà máy đã bỏ qua đơn hàng',
            'Nhà máy đã xem đơn "' . ($meta['customer_name'] ?? '') . '" và bỏ qua đơn hàng này.');
    }
    echo json_encode(['ok' => $ok], JSON_UNESCAPED_UNICODE);
}

/* AJAX: nhà máy "Xác nhận đơn hàng" -> đẩy chuông cho khách hàng (chỉ khi TÍCH, bỏ tích thì không). */
function set_confirmedAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id        = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    $confirmed = !empty($_POST['confirmed']);
    if ($id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu id']); return; }
    $meta = om_get_order_meta($id);
    $ok   = om_set_confirmed($id, $confirmed);
    if ($ok && $confirmed && $meta) {
        om_notify_seller($meta, 'Đơn hàng đã được xác nhận',
            'Nhà máy đã xác nhận đơn "' . ($meta['customer_name'] ?? '') . '".');
    }
    echo json_encode(['ok' => $ok], JSON_UNESCAPED_UNICODE);
}

/* AJAX: hẹn ngày bốc + gửi thông báo cho bán hàng. */
function set_pickupAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id     = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    $pickup = isset($_POST['pickup_time']) ? trim($_POST['pickup_time']) : '';
    if ($id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu id']); return; }
    $meta = om_get_order_meta($id);
    om_set_pickup($id, $pickup);
    $when = $pickup ? date('H:i d/m/Y', strtotime($pickup)) : '';
    om_notify_seller($meta, 'Nhà máy hẹn lịch bốc hàng',
        'Đơn "' . ($meta['customer_name'] ?? '') . '" sẽ được bốc lúc ' . $when);
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
}

/* AJAX: nhà máy điều chỉnh số lượng -> cập nhật đơn + đẩy chuông bán hàng. */
function update_quantitiesAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $raw     = file_get_contents('php://input');
    $payload = json_decode($raw, true);
    $id      = (int) ($payload['id'] ?? 0);
    $qty_map = (is_array($payload) && isset($payload['quantities']) && is_array($payload['quantities']))
        ? $payload['quantities'] : [];
    $additions = (is_array($payload) && isset($payload['additions']) && is_array($payload['additions']))
        ? $payload['additions'] : [];
    $removed = (is_array($payload) && isset($payload['removed']) && is_array($payload['removed']))
        ? $payload['removed'] : [];
    if ($id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu id']); return; }
    $meta = om_get_order_meta($id);
    $ok   = om_update_quantities($id, $qty_map, $additions, $removed);
    // Đơn do NHÀ MÁY (admin) tự tạo thì sửa được ghi chú ngay trong view Xem đơn (gửi kèm lúc Lưu). Đơn của chi nhánh: bỏ qua, ghi chú không đổi
    // (om_update_admin_order_note tự từ chối khi user_id > 0 nên không thể sửa lời chi nhánh dù có gửi lên).
    if ($ok && is_array($payload) && array_key_exists('note', $payload) && is_string($payload['note'])) {
        om_update_admin_order_note($id, $payload['note']);
    }
    if ($ok) {
        om_notify_seller($meta, 'Nhà máy đã điều chỉnh đơn hàng',
            'Số lượng đơn "' . ($meta['customer_name'] ?? '') . '" đã được nhà máy chỉnh cho phù hợp quy cách.');
    }
    echo json_encode(['ok' => $ok], JSON_UNESCAPED_UNICODE);
}

/* AJAX: thông tin 1 SP / NVL (bao bì, tồn, quy đổi kiện) cho dòng phiếu soạn nhập tay. */
function product_slip_infoAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $pid  = isset($_GET['product_id']) ? (int) $_GET['product_id'] : 0;
    $type = isset($_GET['type']) ? trim((string) $_GET['type']) : 'product';
    if ($pid <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu product_id']); return; }
    $row = ($type === 'material') ? om_get_material_for_slip($pid) : om_get_product_for_slip($pid);
    if (!$row) { echo json_encode(['ok' => false, 'msg' => 'Không tìm thấy hàng hóa']); return; }
    echo json_encode(['ok' => true, 'data' => $row], JSON_UNESCAPED_UNICODE);
}

/* AJAX: danh sách SP + thứ tự hiển thị phiếu soạn (cho modal Setting). */
function slip_order_listAction()
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => true, 'data' => om_get_products_with_slip_order()], JSON_UNESCAPED_UNICODE);
}

/* AJAX: lưu thứ tự hiển thị phiếu soạn. POST JSON { orders: { product_id: sort } }. */
function slip_order_saveAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $raw     = file_get_contents('php://input');
    $payload = json_decode($raw, true);
    $orders  = (is_array($payload) && isset($payload['orders']) && is_array($payload['orders']))
        ? $payload['orders'] : [];
    echo json_encode(['ok' => om_save_slip_order($orders)], JSON_UNESCAPED_UNICODE);
}

/* AJAX: prefill phiếu xuất kho bán hàng từ 1 đơn (picking_slip chế độ từ đơn). */
function order_prefillAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu id']); return; }
    $data = om_get_order_prefill($id);
    if (!$data) { echo json_encode(['ok' => false, 'msg' => 'Không tìm thấy đơn']); return; }
    echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE);
}

/* ==================================================================
 *  PHIẾU SOẠN GỬI NHÂN VIÊN KHO  (module Kho / view "Soạn hàng")
 * ================================================================== */

/** Ai được nhận chuông "có phiếu soạn mới": user được cấp view Soạn hàng; chưa cấp ai thì báo admin. */
function om_picking_receiver_ids()
{
    $ids  = [];
    $view = permission_find_view('warehouse', 'warehouse', 'picking_task');
    if ($view) {
        $vid = (int) $view['id'];
        foreach ((db_fetch_array("SELECT user_id FROM tbl_user_views WHERE view_id = $vid") ?: []) as $r) {
            $ids[] = (int) $r['user_id'];
        }
    }
    if (!$ids) $ids = notify_admin_ids();
    return array_values(array_unique(array_filter($ids, static fn($v) => $v > 0)));
}

/* AJAX: admin bấm "Gửi phiếu soạn" trên 1 card đơn hàng. */
function send_picking_slipAction()
{
    header('Content-Type: application/json; charset=utf-8');
    om_load_warehouse_model();
    if (!permission_current_user()) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.']); return; }
    $order_id = isset($_POST['order_id']) ? (int) $_POST['order_id'] : 0;
    $actor    = om_actor_id();

    $r = wh_create_slip_from_order($order_id, $actor);
    if (empty($r['ok'])) { echo json_encode($r, JSON_UNESCAPED_UNICODE); return; }

    $meta  = om_get_order_meta($order_id);
    // Tên khách trên chuông / thông báo nổi / push: TÊN VIẾT TẮT (PLHCM...) như tiêu đề phiếu soạn và thông báo "Kho đã soạn xong đơn ..."
    // (warehouseController::finish_slipAction) — chưa có tên viết tắt thì mới dùng tên đầy đủ. ƯU TIÊN KHÁCH CON nếu đơn có:
    // wh_create_slip_from_order trả đúng tên + tên viết tắt đã ghi vào phiếu; thiếu nữa thì lấy tên khách mẹ của đơn.
    $short = trim((string) ($r['customer_short'] ?? ''));
    $full  = (string) (($r['customer_name'] ?? '') !== '' ? $r['customer_name'] : ($meta['customer_name'] ?? ''));
    $label = $short !== '' ? $short : $full;
    $link  = '?mod=warehouse&controllers=warehouse&action=picking_task&slip_id=' . (int) $r['id'];
    $seen  = [];
    foreach (om_picking_receiver_ids() as $uid) {
        if ((int) $uid === $actor || isset($seen[(int) $uid])) continue;
        $seen[(int) $uid] = true;
        notify_create((int) $uid, 'Có phiếu soạn mới',
            'Đơn "' . $label . '" đã được gửi xuống kho để soạn hàng.', $link, 'picking_slip', $actor);
    }
    // Báo luôn cho CHI NHÁNH đã đặt đơn: bấm vào là mở trang Soạn hàng ở chế độ chỉ xem, theo dõi
    // realtime kho soạn tới đâu (quyền xem mở trong permission_guard, mọi endpoint ghi vẫn chặn).
    $owner = (int) ($meta['user_id'] ?? 0);
    if ($owner > 0 && $owner !== $actor && !isset($seen[$owner])) {
        notify_create($owner, 'Đơn của bạn đã xuống kho soạn hàng',
            'Đơn hàng "' . $label . '" đã được gửi xuống kho để soạn — bấm để xem tiến độ soạn.',
            $link, 'picking_slip', $actor);
    }
    echo json_encode(['ok' => true, 'id' => (int) $r['id']], JSON_UNESCAPED_UNICODE);
}

/* AJAX: admin xem lại phiếu nhân viên đã soạn (modal trên card đơn). */
function picking_slip_reviewAction()
{
    header('Content-Type: application/json; charset=utf-8');
    om_load_warehouse_model();
    if (!permission_current_user()) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.']); return; }
    $slip_id  = isset($_GET['slip_id']) ? (int) $_GET['slip_id'] : 0;
    $order_id = isset($_GET['order_id']) ? (int) $_GET['order_id'] : 0;
    if ($slip_id <= 0 && $order_id > 0) {
        $latest  = wh_latest_slip_for_order($order_id);
        $slip_id = $latest ? (int) $latest['id'] : 0;
    }
    // Người KHÔNG thuộc phía nhà máy (không có view Đơn hàng từ chi nhánh) mà gọi endpoint này thì không được thấy hàng ngoài luồng
    // của kho (không thuộc đơn của họ, kèm ảnh nội bộ) — giống chế độ chỉ xem của chi nhánh ở module Kho.
    $cu = permission_current_user();
    $is_factory = $cu && in_array((int) $cu['id'], permission_user_ids_for_view('order_management', 'order_management', 'branch_orders'), true);
    $slip = $slip_id > 0 ? wh_get_slip($slip_id, !$is_factory) : null;
    if (!$slip) { echo json_encode(['ok' => false, 'msg' => 'Đơn này chưa có phiếu soạn.']); return; }
    echo json_encode(['ok' => true, 'slip' => $slip], JSON_UNESCAPED_UNICODE);
}

/* AJAX: "Cho vào lại" 1 dòng kho đã gỡ khỏi phiếu soạn. Có đường riêng ở màn này (không gọi module Kho) vì người duyệt đơn
 * chưa chắc được cấp màn Soạn hàng. */
function restore_picking_itemAction()
{
    header('Content-Type: application/json; charset=utf-8');
    if (!permission_current_user()) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.']); return; }
    permission_require_can_edit('order_management', 'order_management', 'branch_orders', 'ok');
    om_load_warehouse_model();
    $it   = wh_get_item((int) ($_POST['item_id'] ?? 0));
    $slip = $it ? db_fetch_row('SELECT * FROM wh_picking_slips WHERE id = ' . (int) $it['slip_id'] . ' LIMIT 1') : null;
    if (!$slip) { echo json_encode(['ok' => false, 'msg' => 'Không tìm thấy dòng hàng.'], JSON_UNESCAPED_UNICODE); return; }
    if (!wh_slip_editable($slip)) { echo json_encode(['ok' => false, 'msg' => 'Phiếu này đã chốt, không sửa được nữa.'], JSON_UNESCAPED_UNICODE); return; }
    wh_restore_item((int) $it['id']);
    echo json_encode(['ok' => true, 'slip' => wh_get_slip((int) $slip['id'])], JSON_UNESCAPED_UNICODE);
}

/* AJAX: "Cập nhật đơn hàng" — lấy số nhân viên đã chốt soạn ghi đè lên đơn gốc. */
function sync_picking_slipAction()
{
    header('Content-Type: application/json; charset=utf-8');
    om_load_warehouse_model();
    if (!permission_current_user()) { echo json_encode(['ok' => false, 'msg' => 'Chưa đăng nhập.']); return; }
    $slip_id = isset($_POST['slip_id']) ? (int) $_POST['slip_id'] : 0;
    if ($slip_id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu slip_id.']); return; }

    $r = wh_sync_to_order($slip_id);
    if (empty($r['ok'])) { echo json_encode($r, JSON_UNESCAPED_UNICODE); return; }

    $meta = om_get_order_meta((int) $r['order_id']);
    om_notify_seller($meta, 'Đơn hàng đã cập nhật theo thực tế soạn',
        'Đơn "' . ($meta['customer_name'] ?? '') . '" vừa được cập nhật theo số lượng nhân viên kho thực soạn.');
    echo json_encode($r, JSON_UNESCAPED_UNICODE);
}

/* AJAX: "Xác nhận xuất kho" -> đánh dấu đã bốc + báo bán hàng + trả prefill để đẩy sang sales_delivery_note. */
function confirm_outboundAction()
{
    header('Content-Type: application/json; charset=utf-8');
    $id = isset($_POST['id']) ? (int) $_POST['id'] : 0;
    if ($id <= 0) { echo json_encode(['ok' => false, 'msg' => 'Thiếu id']); return; }
    $meta    = om_get_order_meta($id);
    $prefill = om_get_order_prefill($id);
    // Xác nhận xuất kho = tích đã bốc.
    om_set_picked($id, true);
    if ($meta && empty($meta['picked'])) {
        om_notify_seller($meta, 'Đơn đã được xuất kho',
            'Đơn "' . ($meta['customer_name'] ?? '') . '" đã được nhà máy xác nhận xuất kho (đã bốc).');
    }
    echo json_encode(['ok' => true, 'prefill' => $prefill], JSON_UNESCAPED_UNICODE);
}
