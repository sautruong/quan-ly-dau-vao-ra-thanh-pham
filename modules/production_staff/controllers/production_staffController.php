<?php
function construct()
{
    load_model('production_staff');
    ps_ensure_product_common_name_column();
}

function check_databaseAction()
{
    require_once __DIR__ . '/../../../libraries/check_database.php';
    cdb_handle_ajax();
}

/** Nạp thư viện lịch sử kế hoạch hằng ngày (idempotent). */
function phs_boot()
{
    require_once __DIR__ . '/../../../libraries/plan_history.php';
    phs_ensure_table();
}

/**
 * Cất lại bản lưu lịch sử của kế hoạch hiện hành sau 1 thao tác điều chỉnh. Không bao giờ làm hỏng
 * thao tác chính (xem quy tắc 1 trong libraries/plan_history.php) nên gọi ở mọi action ghi là an toàn.
 */
function phs_after_edit($source = 'edit')
{
    require_once __DIR__ . '/../../../libraries/plan_history.php';
    phs_touch($source);
}

function plan_for_staffAction()
{
    global $conn;

    // Ngày của kế hoạch hằng ngày = ngày CARD dài ngày vừa được công bố gần nhất (vd share card
    // Thứ 3 thì hiển thị 10/11), KHÔNG phải ngày hôm nay. Lấy từ ltp_share_state; chưa share lần
    // nào thì mặc định hôm nay.
    require_once __DIR__ . '/../../../libraries/ltp_share_notify.php';
    ltpn_ensure_tables();
    phs_boot();
    $live_date = phs_live_date();

    // XEM LẠI NGÀY CŨ: ?plan_date=YYYY-MM-DD khác ngày hiện hành → dựng trang từ bản lưu của ngày đó,
    // CHỈ XEM. Trùng ngày hiện hành thì vẫn là trang thật (sửa được) — không có "bản cũ" của ngày đang chạy.
    $req_date = phs_norm_date($_GET['plan_date'] ?? '');
    $pf_hist  = null;
    $pf_fx_remind = [];   // SP có công thức chưa duyệt cần nhắc admin (chỉ sau "XUẤT KH")
    $pf_formula = [];     // (điện thoại, admin) product_id => ['image' => có hình công thức, 'approved' => đã duyệt]
    $pf_unsent = false;   // (điện thoại, admin) còn chỗ sửa mà nhân viên chưa nhận chuông
    if ($req_date !== '' && $req_date !== $live_date) {
        $snap = phs_get($req_date);
        $pf_hist = [
            'date'     => $req_date,
            'found'    => (bool) $snap,
            'saved_at' => $snap ? $snap['last_saved_at'] : '',
            'saved_by' => $snap ? $snap['saved_by_name'] : '',
            'source'   => $snap ? phs_source_label($snap['source']) : '',
        ];
    }

    if ($pf_hist) {
        $plans     = $snap ? $snap['plans'] : [];
        $tasks     = $snap ? $snap['tasks'] : [];
        $plan_date = $req_date;
        // Ngày cũ: không có nút quản trị, không có hình công thức (duyệt công thức gắn với kế hoạch đang chạy).
        $pf_is_admin      = false;
        $formula_approved = [];
    } else {
        // Kế hoạch đang chạy có từ TRƯỚC khi có tính năng lịch sử → cất bản đầu tiên ngay lần xem này.
        phs_capture_if_missing($live_date);

        $live  = phs_fetch_live();
        $plans = $live['plans'];
        $tasks = $live['tasks'];
        $plan_date = $live_date;

        // Hình công thức: admin thấy nút quản lý; user thường chỉ thấy nút xem với SP đã được duyệt
        // cho kế hoạch (plan_date) này.
        require_once __DIR__ . '/../../../libraries/formula_image.php';
        $pf_is_admin      = function_exists('permission_is_admin') && permission_is_admin();
        $formula_approved = fmi_approved_pids($plan_date);

        // Vừa bấm "XUẤT KH" ở board dài ngày (cờ flash do export_plan_by_date đặt) → NỐI TIẾP nhắc admin
        // vào xem công thức để duyệt cho NV. Cờ dùng 1 lần; quá 10 phút coi như cũ, bỏ qua.
        if (!empty($_SESSION['pf_fx_remind'])) {
            $flash_ts = (int) $_SESSION['pf_fx_remind'];
            unset($_SESSION['pf_fx_remind']);
            if ($pf_is_admin && (time() - $flash_ts) <= 600) {
                $pf_fx_remind = fmi_pending_review($plan_date, $plans);
            }
        }

        if ($pf_is_admin) {
            foreach ($plans as $p) {
                $pf_formula[(int) $p['product_id']] = pfs_formula_state($p['product_id'], $p['quantity'], $formula_approved);
            }
            $pf_unsent = !empty($plans) && phs_has_unsent_edit($live_date);
        }
    }

    $data = [
        'plans'            => $plans ?: [],
        'tasks'            => $tasks ?: [],
        'plan_date'        => $plan_date,
        'pf_is_admin'      => $pf_is_admin,
        'pf_fx_remind'     => $pf_fx_remind,
        'formula_approved' => $formula_approved,
        'pf_hist'          => $pf_hist,       // null = trang hiện hành; mảng = đang xem lịch sử
        'pf_live_date'     => $live_date,
        'pf_formula'       => $pf_formula,
        'pf_unsent'        => $pf_unsent,
    ];
    load_view('plan_for_staff', $data);
}

/**
 * JSON: các ngày CÓ lịch sử trong 1 tháng — cấp dữ liệu cho popover lịch ở trang plan_for_staff.
 * GET month=YYYY-MM. Trả {ok, month, live_date, days:{ 'Y-m-d': {items, tasks} }}.
 * Ai xem được trang này cũng gọi được (chỉ đọc).
 */
function plan_history_datesAction()
{
    header('Content-Type: application/json; charset=utf-8');
    phs_boot();

    $month = (string) ($_GET['month'] ?? date('Y-m'));
    if (!preg_match('/^(\d{4})-(\d{2})$/', $month, $m) || (int) $m[2] < 1 || (int) $m[2] > 12) {
        echo json_encode(['ok' => false, 'message' => 'Tháng không hợp lệ.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $from = $month . '-01';
    $to   = date('Y-m-t', strtotime($from));

    echo json_encode([
        'ok'        => true,
        'month'     => $month,
        'live_date' => phs_live_date(),
        'days'      => (object) phs_dates_between($from, $to),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/* =====================================================================
 *  KẾ HOẠCH SẢN XUẤT DÀI NGÀY (long_term_production_plan)
 * =====================================================================*/

function long_term_production_planAction()
{
    // Dọn các dòng dự phòng quá hạn (date-driven, không cron).
    ltp_backup_purge_expired();

    // 2 ngày dẫn đầu (hôm qua + hôm nay) + 10 ngày tới = 12 thẻ.
    $days = ltp_build_plan_window();
    $from = $days[0]['date'];
    $to   = $days[count($days) - 1]['date'];

    load_view('long_term_production_plan', [
        'days'          => $days,
        'items_by_date' => ltp_get_items_grouped($from, $to),
        'tasks_by_date' => ltp_get_tasks_grouped($from, $to),
        'completed'     => ltp_get_completed($from), // < ngày bắt đầu board
        'backup_items'  => ltp_get_backup_items(),
        'backup_ttl'    => ltp_backup_ttl_get(),
        'phone'         => ltp_phone_data(),
    ]);
}

/** Số liệu của bản điện thoại: nhúng sẵn trong trang; lệnh nào gửi kèm state=1 thì câu trả lời cũng mang bản mới nhất. */
function ltp_phone_data()
{
    $user = permission_current_user();
    $view = permission_find_view('production_staff', 'production_staff', 'plan_for_staff');
    return ltp_phone_state() + [
        // Nút "Xuất kế hoạch" và lối sang Kế hoạch hằng ngày: đúng điều kiện của export_plan_by_date và của trang đó.
        'canExport' => permission_user_can_edit('production_staff', 'production_staff', 'plan_for_staff'),
        'canOpen'   => !$view || permission_is_admin($user) || permission_user_has_view($user['id'] ?? 0, $view['id']),
        'isAdmin'   => permission_is_admin($user),
    ];
}

/** Trả lời một lệnh của màn này rồi dừng. */
function ltp_reply(array $res)
{
    header('Content-Type: application/json; charset=utf-8');
    if (!empty($_POST['state'])) $res['data'] = ltp_phone_data();
    echo json_encode($res, JSON_UNESCAPED_UNICODE);
    exit;
}

/* ----- Chỉ bản điện thoại gọi. Phải được cấp màn này: khai trong helper/permission_writes.php ----- */

/** Lấy lại số mới. POST: state=1 */
function ltp_dataAction()
{
    ltp_reply(['ok' => true]);
}

/** Mọi sản phẩm, nguyên vật liệu kèm tồn: để tìm không dấu ngay trên máy. */
function ltp_catalogAction()
{
    ltp_reply(['ok' => true] + ltp_phone_catalog());
}

/** Các ngày đã cất vào "Đã hoàn thành", mới trước. */
function ltp_completedAction()
{
    ltp_reply(['ok' => true, 'days' => array_map(static fn($d) => [
        'date'  => $d['date'],
        'items' => array_map(static fn($r) => ['name' => (string) $r['product_name'] ?: '#' . $r['product_id'], 'unit' => (string) $r['unit'], 'qty' => (float) $r['quantity']], $d['items']),
        'tasks' => array_column($d['tasks'], 'content'),
    ], ltp_get_completed(ltp_board_start())['days'])]);
}

/** Thêm nhiều món một lần. POST: plan_date (để trống = dự phòng), items (JSON [{product_id, quantity}]) */
function ltp_add_productsAction()
{
    $items = json_decode((string) ($_POST['items'] ?? ''), true);
    ltp_reply(ltp_add_products((string) ($_POST['plan_date'] ?? ''), is_array($items) ? array_filter($items, 'is_array') : []));
}

/** Chuyển nhiều món, việc khác sang ngày khác. POST: from, to (để trống = dự phòng), products, tasks (mã dòng, cách nhau dấu phẩy) */
function ltp_move_itemsAction()
{
    $ids = static fn($key) => array_filter(array_map('intval', explode(',', (string) ($_POST[$key] ?? ''))));
    ltp_reply(ltp_move_items($_POST['from'] ?? '', (string) ($_POST['to'] ?? ''), $ids('products'), $ids('tasks')));
}

/* ----- Kế hoạch sản xuất DỰ PHÒNG (AJAX) ----- */

/** Thêm 1 sản phẩm dự phòng. POST: product_id, quantity */
function ltp_backup_addAction()
{
    $id = ltp_backup_add($_POST['product_id'] ?? 0, $_POST['quantity'] ?? 0);
    if ($id <= 0) ltp_reply(['ok' => false, 'message' => 'Dữ liệu không hợp lệ.']);
    $row = ltp_backup_row($id);
    ltp_reply([
        'ok'   => true,
        'item' => [
            'id'           => $id,
            'product_id'   => (int) ($row['product_id'] ?? 0),
            'product_name' => $row['product_name'] ?? '',
            'unit'         => $row['unit'] ?? '',
            'quantity'     => (float) ($row['quantity'] ?? 0),
            'created_at'   => $row['created_at'] ?? '',
        ],
    ]);
}

/** Sửa 1 dòng dự phòng. POST: id, quantity, product_id? */
function ltp_backup_updateAction()
{
    ltp_reply(['ok' => ltp_backup_update($_POST['id'] ?? 0, $_POST['quantity'] ?? 0, $_POST['product_id'] ?? 0)]);
}

/** Sửa ghi chú 1 dòng dự phòng. POST: id, note */
function ltp_backup_update_noteAction()
{
    $ok = ltp_backup_update_note($_POST['id'] ?? 0, $_POST['note'] ?? '');
    ltp_reply(['ok' => $ok, 'note' => trim((string) ($_POST['note'] ?? ''))]);
}

/** Xóa 1 dòng dự phòng. POST: id */
function ltp_backup_deleteAction()
{
    ltp_reply(['ok' => ltp_backup_delete($_POST['id'] ?? 0)]);
}

/** Sắp xếp lại danh sách dự phòng. POST: ids (JSON mảng id theo thứ tự mới) */
function ltp_backup_reorderAction()
{
    $ids = json_decode((string) ($_POST['ids'] ?? '[]'), true);
    ltp_reply(['ok' => ltp_backup_reorder(is_array($ids) ? $ids : [])]);
}

/** AJAX: sắp xếp lại "Việc khác" trong cùng 1 ngày (kéo-thả lên/xuống). POST: ids (JSON array) */
function ltp_task_reorderAction()
{
    $ids = json_decode((string) ($_POST['ids'] ?? '[]'), true);
    ltp_reply(['ok' => ltp_task_reorder(is_array($ids) ? $ids : [])]);
}

/** Đưa 1 dòng dự phòng lên kế hoạch 1 ngày. POST: id, plan_date, merge? (1 = ngày đó đã có món này thì cộng số lượng) */
function ltp_backup_to_dayAction()
{
    $date    = $_POST['plan_date'] ?? '';
    $merge   = !empty($_POST['merge']);
    $blocked = $merge ? ltp_day_blocked($date) : '';
    if ($blocked !== '') ltp_reply(['ok' => false, 'message' => $blocked]);
    $item = ltp_backup_to_day($_POST['id'] ?? 0, $date, $merge);
    if ($item === null) ltp_reply(['ok' => false, 'message' => $merge ? 'Món này không còn trong dự phòng. Xem lại ngày đó đã có chưa.' : 'Không thể chuyển.']);
    ltp_reply(['ok' => true, 'item' => $item]);
}

/**
 * Đặt thời gian tự xóa dự phòng. POST: ttl (1w|2w|1m), confirm?
 * Thời hạn mới làm một số món quá hạn ngay (lần mở trang sau sẽ xóa): trả tên các món ở `expired`, chưa lưu;
 * người dùng đồng ý thì gửi lại kèm confirm=1.
 */
function ltp_backup_set_ttlAction()
{
    $expired = empty($_POST['confirm']) ? ltp_backup_expired_names($_POST['ttl'] ?? '') : [];
    if ($expired) ltp_reply(['ok' => false, 'expired' => $expired]);
    ltp_reply(['ok' => ltp_backup_ttl_set($_POST['ttl'] ?? '')]);
}

/** AJAX: TASK 5 — xóa (reset) toàn bộ danh sách "Đã hoàn thành". POST: upto? (ngày mới nhất người bấm đang thấy) */
function ltp_clear_completedAction()
{
    ltp_clear_completed(ltp_board_start(), $_POST['upto'] ?? '');
    ltp_reply(['ok' => true]);
}

/** AJAX: thêm sản phẩm vào 1 ngày. POST: plan_date, product_id, quantity */
function ltp_add_productAction()
{
    $id = ltp_add_product($_POST['plan_date'] ?? '', $_POST['product_id'] ?? 0, $_POST['quantity'] ?? 0);
    if ($id <= 0) ltp_reply(['ok' => false, 'message' => 'Dữ liệu không hợp lệ.']);

    $pid = (int) ($_POST['product_id'] ?? 0);
    // TÊN THƯỜNG GỌI, đúng như ô gợi ý và như card sau khi F5 (ltp_get_items_grouped).
    // Trước đây chỗ này trả tên gốc nên vừa bấm "Thêm sản phẩm" là card hiện một tên, F5 xong
    // lại hiện tên khác — cùng một sản phẩm mà nhìn như bị đổi.
    $p = db_fetch_row(
        "SELECT COALESCE(NULLIF(common_product_name, ''), product_name) AS product_name, unit
         FROM products WHERE id = $pid LIMIT 1"
    );
    ltp_reply([
        'ok'   => true,
        'item' => [
            'id'           => $id,
            'product_id'   => $pid,
            'product_name' => $p['product_name'] ?? '',
            'unit'         => $p['unit'] ?? '',
            'quantity'     => (float) ($_POST['quantity'] ?? 0),
        ],
    ]);
}

/** AJAX: thêm việc khác vào 1 ngày. POST: plan_date, content, after_id? (điện thoại: xem ltp_add_task) */
function ltp_add_taskAction()
{
    $id = ltp_add_task($_POST['plan_date'] ?? '', $_POST['content'] ?? '', $_POST['after_id'] ?? null);
    if ($id <= 0) ltp_reply(['ok' => false, 'message' => 'Nội dung không hợp lệ.']);
    ltp_reply(['ok' => true, 'task' => ['id' => $id, 'content' => trim((string) ($_POST['content'] ?? ''))]]);
}

/** AJAX: sửa số lượng (và đổi sản phẩm nếu có product_id) của 1 dòng. POST: id, quantity, product_id? */
function ltp_update_productAction()
{
    ltp_reply(['ok' => ltp_update_product($_POST['id'] ?? 0, $_POST['quantity'] ?? 0, $_POST['product_id'] ?? 0)]);
}

/** AJAX: sửa nội dung 1 việc khác. POST: id, content */
function ltp_update_taskAction()
{
    if (!ltp_update_task($_POST['id'] ?? 0, $_POST['content'] ?? '')) ltp_reply(['ok' => false, 'message' => 'Nội dung không hợp lệ.']);
    ltp_reply(['ok' => true, 'content' => trim((string) ($_POST['content'] ?? ''))]);
}

/** AJAX: xóa 1 sản phẩm/việc khác. POST: type (product|task), id */
function ltp_deleteAction()
{
    ltp_reply(['ok' => ltp_delete((string) ($_POST['type'] ?? ''), $_POST['id'] ?? 0)]);
}

/** AJAX: thêm 1 ngày vào cuối board (lưu lại, không giới hạn số thẻ). */
function ltp_add_dayAction()
{
    $date = ltp_add_day();
    ltp_reply([
        'ok'      => true,
        'date'    => $date,
        'weekday' => ltp_weekday_vi($date),
        'display' => date('j/n/Y', strtotime($date)),
        'sunday'  => ((int) date('N', strtotime($date)) === 7),
    ]);
}

/** AJAX: chuyển 1 dòng sang ngày khác (kéo-thả). POST: type (product|task), id, plan_date */
function ltp_move_itemAction()
{
    ltp_reply(['ok' => ltp_move_item((string) ($_POST['type'] ?? ''), $_POST['id'] ?? 0, $_POST['plan_date'] ?? '')]);
}

/** AJAX: thêm 1 ngày vào ĐẦU board (lùi điểm bắt đầu 1 ngày). */
function ltp_add_day_firstAction()
{
    ltp_reply(['ok' => true, 'date' => ltp_add_day_start()]);
}

/**
 * AJAX: xóa ngày. Card đầu/cuối -> xóa hẳn (mode=removed); card giữa -> chỉ xóa nội dung (mode=cleared).
 * POST: plan_date, keep? (1 = cất card đầu vào "Đã hoàn thành", không xóa nội dung), mark? (điện thoại: xem ltp_remove_day).
 */
function ltp_remove_dayAction()
{
    $mode = ltp_remove_day($_POST['plan_date'] ?? '', !empty($_POST['keep']), $_POST['mark'] ?? null);
    if ($mode === 'changed') ltp_reply(['ok' => false, 'message' => 'Kế hoạch ngày này vừa được sửa ở nơi khác. Xem lại rồi hãy xóa.']);
    ltp_reply($mode === false ? ['ok' => false] : ['ok' => true, 'mode' => $mode]);
}

/** AJAX: tráo nội dung 2 ngày (kéo card). POST: date_a, date_b, mark_a?, mark_b? (điện thoại: xem ltp_swap_days) */
function ltp_swap_daysAction()
{
    $ok = ltp_swap_days($_POST['date_a'] ?? '', $_POST['date_b'] ?? '', $_POST['mark_a'] ?? null, $_POST['mark_b'] ?? null);
    if ($ok === 'changed') ltp_reply(['ok' => false, 'message' => 'Kế hoạch hai ngày này vừa được sửa ở nơi khác. Xem lại rồi hãy đổi.']);
    ltp_reply(['ok' => $ok]);
}

function search_productAction()
{
    global $conn;
    header('Content-Type: application/json');

    $keyword = trim($_POST['keyword'] ?? '');
    if ($keyword === '') {
        echo json_encode(['data' => []]);
        exit;
    }

    $keyword_safe = escape_string($keyword);
    $sql = "SELECT id, COALESCE(NULLIF(common_product_name, ''), product_name) AS product_name
            FROM products
            WHERE product_name LIKE '%$keyword_safe%' OR common_product_name LIKE '%$keyword_safe%'
            ORDER BY product_name ASC
            LIMIT 15";
    $result = db_fetch_array($sql);

    echo json_encode(['data' => $result ?: []]);
    exit;
}

/** Xem nhanh tồn 1 NGUYÊN VẬT LIỆU. POST: keyword -> [{id,name,unit,quantity}] */
function ltp_material_stock_searchAction()
{
    header('Content-Type: application/json; charset=utf-8');

    $keyword = trim($_POST['keyword'] ?? '');
    if ($keyword === '') { echo json_encode(['data' => []]); exit; }

    $kw  = escape_string($keyword);
    $sql = "SELECT mi.id,
                   mi.material_name AS name,
                   COALESCE(NULLIF(mi.unit, ''), '') AS unit,
                   COALESCE(minv.quantity, 0) AS quantity
            FROM material_information mi
            LEFT JOIN material_inventory minv ON minv.material_id = mi.id
            WHERE mi.material_name LIKE '%$kw%'
            ORDER BY mi.material_name ASC
            LIMIT 15";
    $rows = db_fetch_array($sql);

    echo json_encode(['data' => $rows ?: []], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Xem nhanh tồn 1 THÀNH PHẨM. POST: keyword -> [{id,name,unit,quantity}] */
function ltp_product_stock_searchAction()
{
    header('Content-Type: application/json; charset=utf-8');

    $keyword = trim($_POST['keyword'] ?? '');
    if ($keyword === '') { echo json_encode(['data' => []]); exit; }

    $kw  = escape_string($keyword);
    // Cũng đi theo tên thường gọi: gõ tên quen tay ("Đường Nâu Mật Mía") mà chỉ dò
    // p.product_name thì không ra kết quả nào, trong khi ô gợi ý bên cạnh lại ra.
    $sql = "SELECT p.id,
                   COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS name,
                   COALESCE(NULLIF(p.unit, ''), '') AS unit,
                   COALESCE(fgi.quantity, 0) AS quantity
            FROM products p
            LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
            WHERE p.product_name LIKE '%$kw%' OR p.common_product_name LIKE '%$kw%'
            ORDER BY p.product_name ASC
            LIMIT 15";
    $rows = db_fetch_array($sql);

    echo json_encode(['data' => $rows ?: []], JSON_UNESCAPED_UNICODE);
    exit;
}

function get_product_dataAction()
{
    global $conn;
    header('Content-Type: application/json');

    $product_id = (int) ($_POST['product_id'] ?? 0);
    if ($product_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Invalid product_id']);
        exit;
    }

    $sql = "SELECT id, COALESCE(NULLIF(common_product_name, ''), product_name) AS product_name
            FROM products WHERE id = $product_id LIMIT 1";
    $product = db_fetch_row($sql);

    if (empty($product)) {
        echo json_encode(['success' => false, 'message' => 'Product not found']);
        exit;
    }

    // Sản lượng đề xuất: lấy quantity của lần nhập sản xuất gần nhất (created_at mới nhất)
    $sql_qty = "SELECT quantity
                FROM finished_product_production_data
                WHERE product_id = $product_id
                ORDER BY created_at DESC, id DESC
                LIMIT 1";
    $qty_row = db_fetch_row($sql_qty);
    $last_quantity = isset($qty_row['quantity']) ? (int) $qty_row['quantity'] : '';

    require_once __DIR__ . '/../../../libraries/reminder_points.php';
    rp_ensure_tables();

    echo json_encode([
        'success' => true,
        'data' => [
            'product_id'    => (int) $product['id'],
            'product_name'  => $product['product_name'],
            'reminders'     => rp_get_pre_plan_reminders_for_product($product_id),
            'last_quantity' => $last_quantity
        ]
    ]);
    exit;
}

/** AJAX: sửa tiêu đề phiếu Share KHSX (company_name/company_address, dùng chung app_settings với production_formula). POST: key, value */
function save_share_settingAction()
{
    header('Content-Type: application/json');
    $key   = (string) ($_POST['key'] ?? '');
    $value = (string) ($_POST['value'] ?? '');
    echo json_encode(['success' => ps_save_share_setting($key, $value)], JSON_UNESCAPED_UNICODE);
    exit;
}

/** AJAX: sửa tên thường gọi 1 sản phẩm (name-product ở production_plan). POST: product_id, value */
function save_product_common_nameAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');
    $pid   = (int) ($_POST['product_id'] ?? 0);
    $value = (string) ($_POST['value'] ?? '');
    if ($pid <= 0) {
        echo json_encode(['success' => false, 'message' => 'Thiếu sản phẩm.']);
        exit;
    }
    $ok = ps_save_product_common_name($pid, $value);
    if ($ok) phs_after_edit();   // tên SP hiện trong kế hoạch hằng ngày → cập nhật bản lưu của ngày
    echo json_encode(['success' => $ok, 'value' => trim($value)], JSON_UNESCAPED_UNICODE);
    exit;
}

/** AJAX: sửa tên thường gọi 1 nguyên vật liệu (bao bì trong/ngoài ở plan_for_staff). POST: material_id, value */
function save_material_common_nameAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');
    $mid   = (int) ($_POST['material_id'] ?? 0);
    $value = (string) ($_POST['value'] ?? '');
    if ($mid <= 0) {
        echo json_encode(['success' => false, 'message' => 'Thiếu nguyên liệu.']);
        exit;
    }
    $ok = ps_save_material_common_name($mid, $value);
    if ($ok) phs_after_edit();   // tên bao bì hiện trong kế hoạch hằng ngày → cập nhật bản lưu của ngày
    echo json_encode(['success' => $ok, 'value' => trim($value)], JSON_UNESCAPED_UNICODE);
    exit;
}

function search_materialAction()
{
    header('Content-Type: application/json');

    $keyword = trim($_POST['keyword'] ?? '');
    if ($keyword === '') {
        echo json_encode(['data' => []]);
        exit;
    }

    $kw = escape_string($keyword);
    $sql = "SELECT mi.id, COALESCE(NULLIF(mi.common_material_name, ''), mi.material_name) AS material_name, s.supplier_name
            FROM material_information mi
            LEFT JOIN suppliers s ON s.id = mi.supplier_id
            WHERE mi.material_name LIKE '%$kw%' OR mi.common_material_name LIKE '%$kw%'
            ORDER BY mi.material_name ASC
            LIMIT 20";

    echo json_encode(['data' => db_fetch_array($sql) ?: []], JSON_UNESCAPED_UNICODE);
    exit;
}

function ajax_update_product_basicAction()
{
    global $conn;
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $product_id = (int) ($_POST['product_id'] ?? 0);
    $field      = $_POST['field'] ?? '';
    $value      = $_POST['value'] ?? '';

    $allowed = ['inner_packaging_spec', 'outer_packaging_spec', 'inner_packaging_id', 'outer_packaging_id'];
    if ($product_id <= 0 || !in_array($field, $allowed, true)) {
        echo json_encode(['success' => false, 'message' => 'Dữ liệu không hợp lệ.']);
        exit;
    }

    // Đảm bảo đã có bản ghi product_info_basic cho sản phẩm
    $exists = db_fetch_row("SELECT id FROM product_info_basic WHERE product_id = $product_id LIMIT 1");
    if (empty($exists)) {
        db_insert('product_info_basic', ['product_id' => $product_id]);
    }

    $resp = ['success' => true];

    if (substr($field, -3) === '_id') {
        // Bao bì trong/ngoài: lưu id nguyên liệu (FK material_information)
        $v = (int) $value;
        if ($v > 0) {
            db_update('product_info_basic', [$field => $v], "product_id = $product_id");
            $r = db_fetch_row("SELECT COALESCE(NULLIF(common_material_name, ''), material_name) AS material_name FROM material_information WHERE id = $v LIMIT 1");
            $resp['name'] = $r['material_name'] ?? '';
        } else {
            db_query("UPDATE product_info_basic SET `$field` = NULL WHERE product_id = $product_id");
            $resp['name'] = '';
        }
    } else {
        db_update('product_info_basic', [$field => trim($value)], "product_id = $product_id");
        if ($field === 'outer_packaging_spec') pack_sync_outer_spec($product_id);   // chữ -> bảng cấu trúc
    }

    phs_after_edit();   // bao bì / quy cách là một phần của kế hoạch ngày → cập nhật bản lưu

    echo json_encode($resp, JSON_UNESCAPED_UNICODE);
    exit;
}

function save_noteAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');
    require_once __DIR__ . '/../../../libraries/reminder_points.php';

    $product_id = (int) ($_POST['product_id'] ?? 0);
    $note       = trim($_POST['note'] ?? '');

    if ($product_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Invalid product_id']);
        exit;
    }

    rp_save_pre_production_note($product_id, $note);
    phs_after_edit();   // "Lưu ý" hiện trong card kế hoạch → cập nhật bản lưu của ngày

    if ($note === '') {
        echo json_encode(['success' => true, 'deleted' => true]);
        exit;
    }

    echo json_encode(['success' => true]);
    exit;
}

function delete_noteAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');
    require_once __DIR__ . '/../../../libraries/reminder_points.php';

    $product_id = (int) ($_POST['product_id'] ?? 0);
    if ($product_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Invalid product_id']);
        exit;
    }

    rp_delete_pre_production_note($product_id);
    phs_after_edit();
    echo json_encode(['success' => true]);
    exit;
}

/** AJAX: nhân viên tích chọn 1 trong 3 cờ QC (lấy mẫu/test/kiểm tồn) ở plan_for_staff. POST: plan_id, field, value */
function ajax_update_plan_qcAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $plan_id = (int) ($_POST['plan_id'] ?? 0);
    $field   = (string) ($_POST['field'] ?? '');
    $value   = !empty($_POST['value']) ? 1 : 0;
    $allowed = ['sample', 'test', 'check_inventory'];

    if ($plan_id <= 0 || !in_array($field, $allowed, true)) {
        echo json_encode(['success' => false, 'message' => 'Dữ liệu không hợp lệ.']);
        exit;
    }

    db_update('production_plans', [$field => $value], "id = {$plan_id}");
    phs_after_edit();
    echo json_encode(['success' => true]);
    exit;
}

/** AJAX: nhân viên sửa số lượng sản xuất 1 sản phẩm (plan_for_staff). POST: plan_id, quantity */
function ajax_update_plan_quantityAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $plan_id = (int) ($_POST['plan_id'] ?? 0);
    $quantity = (int) ($_POST['quantity'] ?? 0);

    if ($plan_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Dữ liệu không hợp lệ.']);
        exit;
    }

    db_update('production_plans', ['quantity' => $quantity], "id = {$plan_id}");
    phs_after_edit();
    echo json_encode(['success' => true, 'quantity' => $quantity]);
    exit;
}

/** Hình công thức của 1 SP trong kế hoạch: đã có hình dùng được cho số lượng này chưa, đã duyệt cho nhân viên xem chưa. */
function pfs_formula_state($product_id, $quantity, $approved_pids)
{
    return [
        'image'    => (bool) fmi_find_image((int) $product_id, (int) $quantity),
        'approved' => in_array((int) $product_id, $approved_pids, true),
    ];
}

/** AJAX: nhân viên thêm 1 sản phẩm mới vào KHSX hiện hành (plan_for_staff). POST: product_id */
function ajax_add_plan_productAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $product_id = (int) ($_POST['product_id'] ?? 0);
    if ($product_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Dữ liệu không hợp lệ.']);
        exit;
    }

    $dup = db_fetch_row("SELECT id FROM production_plans WHERE product_id = $product_id LIMIT 1");
    if (!empty($dup)) {
        echo json_encode(['success' => false, 'message' => 'Sản phẩm đã có trong kế hoạch.']);
        exit;
    }

    $qty_row = db_fetch_row("SELECT quantity FROM finished_product_production_data
                              WHERE product_id = $product_id ORDER BY created_at DESC, id DESC LIMIT 1");
    $quantity = isset($qty_row['quantity']) ? (int) $qty_row['quantity'] : 0;

    $plan_id = db_insert('production_plans', [
        'product_id'      => $product_id,
        'quantity'        => $quantity,
        'note'            => '',
        'sample'          => 0,
        'test'            => 0,
        'check_inventory' => 0
    ]);
    phs_after_edit();

    $sql = "SELECT pp.id AS plan_id, pp.product_id, pp.quantity,
                   pp.sample, pp.test, pp.check_inventory,
                   COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                   p.product_name AS system_product_name,
                   p.image_url,
                   fgi.quantity AS stock_qty,
                   COALESCE(NULLIF(mi_in.common_material_name, ''), mi_in.material_name) AS inner_packaging,
                   COALESCE(NULLIF(mi_out.common_material_name, ''), mi_out.material_name) AS outer_packaging,
                   pib.inner_packaging_id, pib.outer_packaging_id,
                   pib.inner_packaging_spec, pib.outer_packaging_spec,
                   ppn.note AS pre_note
            FROM production_plans pp
            LEFT JOIN products p ON p.id = pp.product_id
            LEFT JOIN pre_production_notes ppn ON ppn.product_id = pp.product_id
            LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = pp.product_id
            LEFT JOIN product_info_basic pib ON pib.product_id = pp.product_id
            LEFT JOIN material_information mi_in ON mi_in.id = pib.inner_packaging_id
            LEFT JOIN material_information mi_out ON mi_out.id = pib.outer_packaging_id
            WHERE pp.id = $plan_id LIMIT 1";
    $row = db_fetch_row($sql);
    // Thẻ vừa thêm có đủ "Lưu ý" và nút xem công thức như lúc tải lại trang.
    fmi_boot();
    $row['pre_note'] = trim((string) ($row['pre_note'] ?? ''));
    $row['formula']  = pfs_formula_state($product_id, $quantity, fmi_approved_pids(ltpn_current_plan_date()));

    echo json_encode(['success' => true, 'plan' => $row], JSON_UNESCAPED_UNICODE);
    exit;
}

/** AJAX: nhân viên thêm 1 "việc khác" vào KHSX hiện hành (plan_for_staff). POST: description */
function ajax_add_taskAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $desc = trim((string) ($_POST['description'] ?? ''));
    if ($desc === '') {
        echo json_encode(['success' => false, 'message' => 'Nội dung trống.']);
        exit;
    }

    // "Việc khác" gắn về plan_id của kế hoạch hiện hành (đại diện = dòng đầu tiên,
    // giống cách save_planAction gắn tasks về $first_plan_id).
    $plan_row = db_fetch_row("SELECT id FROM production_plans ORDER BY id ASC LIMIT 1");
    if (empty($plan_row)) {
        echo json_encode(['success' => false, 'message' => 'Chưa có kế hoạch sản xuất để gắn việc khác.']);
        exit;
    }

    $id = db_insert('additional_tasks', [
        'plan_id'     => (int) $plan_row['id'],
        'description' => $desc
    ]);
    phs_after_edit();

    echo json_encode(['success' => true, 'id' => (int) $id], JSON_UNESCAPED_UNICODE);
    exit;
}

/** AJAX: nhân viên gỡ 1 "việc khác" khỏi KHSX hiện hành (plan_for_staff). POST: task_id */
function ajax_delete_taskAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $task_id = (int) ($_POST['task_id'] ?? 0);
    if ($task_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Dữ liệu không hợp lệ.']);
        exit;
    }

    db_delete('additional_tasks', "id = {$task_id}");
    phs_after_edit();
    echo json_encode(['success' => true]);
    exit;
}

/** AJAX: admin xoá 1 sản phẩm khỏi KHSX hiện hành (nút ở chân card). POST: plan_id */
function ajax_delete_plan_productAction()
{
    header('Content-Type: application/json');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $plan_id = (int) ($_POST['plan_id'] ?? 0);
    if ($plan_id <= 0) {
        echo json_encode(['success' => false, 'message' => 'Dữ liệu không hợp lệ.']);
        exit;
    }
    // "Việc khác" là của CẢ kế hoạch, chỉ gắn nhờ plan_id của món đầu tiên. Xoá đúng món đó thì chuyển việc sang món còn lại;
    // không còn món nào thì mới xoá theo (plan_id bắt buộc trỏ về một dòng production_plans).
    $other = db_fetch_row("SELECT id FROM production_plans WHERE id <> {$plan_id} ORDER BY id ASC LIMIT 1");
    if (!empty($other)) {
        db_update('additional_tasks', ['plan_id' => (int) $other['id']], "plan_id = {$plan_id}");
    } else {
        db_delete('additional_tasks', "plan_id = {$plan_id}");
    }
    db_delete('production_plans', "id = {$plan_id}");
    phs_after_edit();   // (nếu xoá hết SP thì bản lưu cũ được giữ nguyên — xem quy tắc 2 ở plan_history.php)
    echo json_encode(['success' => true, 'empty' => empty($other)]);   // empty: kế hoạch không còn món nào → việc khác cũng hết
    exit;
}

/** AJAX: nút "Lưu & Gửi kế hoạch" — đẩy chuông "KH đã có thay đổi/bổ sung" cho user có quyền xem. */
function plan_notify_changedAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    require_once __DIR__ . '/../../../libraries/ltp_share_notify.php';
    phs_after_edit();   // "Lưu & Gửi kế hoạch" = chốt các điều chỉnh → chắc chắn bản lưu của ngày là bản mới nhất
    $user = permission_current_user();
    $n = ltpn_mark_and_notify(ltpn_current_plan_date(), $user ? (int) $user['id'] : 0, true);
    echo json_encode(['success' => true, 'notified' => (int) $n], JSON_UNESCAPED_UNICODE);
    exit;
}

function save_planAction()
{
    global $conn;
    header('Content-Type: application/json');
    // User "chỉ xem" view KH hằng ngày không được công bố/reset. Admin & người không bị giới hạn
    // (vd người dùng board dài ngày) vẫn qua — xem permission_user_can_edit().
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $items_raw   = $_POST['items'] ?? '[]';
    $tasks_raw   = $_POST['tasks'] ?? '[]';
    $force_clear = !empty($_POST['force_clear']);
    // Ngày của kế hoạch đang công bố (nút "XUẤT KH" gửi lên theo card). Rỗng → coi như hôm nay.
    $plan_date   = (string) ($_POST['plan_date'] ?? '');

    $items = json_decode($items_raw, true) ?: [];
    $tasks = json_decode($tasks_raw, true) ?: [];

    if (empty($items) && !$force_clear) {
        echo json_encode(['success' => false, 'message' => 'Không có sản phẩm nào trong kế hoạch.']);
        exit;
    }
    // Danh sách rỗng = nút Reset, xoá sạch kế hoạch đang chạy: chỉ quản trị (chủ chốt 29/12/2026).
    if (empty($items) && !permission_is_admin()) {
        echo json_encode(['success' => false, 'message' => 'Chỉ quản trị mới được xóa toàn bộ kế hoạch.']);
        exit;
    }

    // 1) Xóa plan cũ + tasks cũ (1 kế hoạch hiện hành)
    db_query("DELETE FROM additional_tasks");
    db_query("DELETE FROM production_plans");

    // 2) Insert plans
    $first_plan_id = 0;
    foreach ($items as $item) {
        $pid = (int) ($item['product_id'] ?? 0);
        $qty = (int) ($item['quantity'] ?? 0);
        $note = trim($item['note'] ?? '');
        $sample = !empty($item['sample']) ? 1 : 0;
        $test = !empty($item['test']) ? 1 : 0;
        $check_inventory = !empty($item['check_inventory']) ? 1 : 0;
        if ($pid <= 0) continue;

        $plan_id = db_insert('production_plans', [
            'product_id'      => $pid,
            'quantity'        => $qty,
            'note'            => $note,
            'sample'          => $sample,
            'test'            => $test,
            'check_inventory' => $check_inventory
        ]);
        if ($first_plan_id === 0) $first_plan_id = (int) $plan_id;
    }

    // 3) Insert tasks (gắn về plan đầu tiên — đại diện kế hoạch)
    if ($first_plan_id > 0 && !empty($tasks)) {
        foreach ($tasks as $desc) {
            $desc = trim((string) $desc);
            if ($desc === '') continue;
            db_insert('additional_tasks', [
                'plan_id'     => $first_plan_id,
                'description' => $desc
            ]);
        }
    }

    // Công bố thật (có sản phẩm) → đẩy chuông cho user có quyền xem KH hằng ngày (YC2/YC3).
    // Reset (force_clear + rỗng) là GỠ kế hoạch, không phải công bố → không báo.
    if (!empty($items)) {
        // Lưu lịch sử của NGÀY được công bố (rỗng → hôm nay, khớp ltpn_mark_and_notify).
        // Chuẩn hoá giống ltpn_mark_and_notify (tại thời điểm này ltp_share_state CHƯA trỏ sang ngày mới,
        // nên không được để phs_capture tự suy ngày hiện hành).
        require_once __DIR__ . '/../../../libraries/plan_history.php';
        phs_capture(ltpn_norm_date($plan_date) ?: date('Y-m-d'), 'publish');

        require_once __DIR__ . '/../../../libraries/ltp_share_notify.php';
        $__u = permission_current_user();
        ltpn_mark_and_notify($plan_date, $__u ? (int) $__u['id'] : 0);
    }

    echo json_encode(['success' => true]);
    exit;
}

/**
 * AJAX: CÔNG BỐ ("XUẤT KH") kế hoạch của 1 ngày trên board dài ngày — chạy HOÀN TOÀN server-side.
 *
 * VÌ SAO KHÔNG CÀO DOM như trước: nút cũ gom sản phẩm từ DOM rồi post sang save_plan — mong manh
 * (dòng vừa thêm chưa kịp gắn data-product-id, bấm nhầm card... → "không có sản phẩm để xuất" dù
 * card có hàng). Bản này đọc THẲNG long_term_production_plans của plan_date qua pae_export_plan_date().
 * Đây là đường DUY NHẤT đưa kế hoạch dài ngày sang hằng ngày: lịch tự chạy 16:50 đã bỏ (chủ chốt 30/12/2026).
 *
 * POST: plan_date (Y-m-d), preview? Trả {success, item_count, notified (số người nhận chuông) | message}.
 */
function export_plan_by_dateAction()
{
    header('Content-Type: application/json; charset=utf-8');
    // User "chỉ xem" view KH hằng ngày không được công bố.
    permission_require_can_edit('production_staff', 'production_staff', 'plan_for_staff');

    $plan_date = (string) ($_POST['plan_date'] ?? '');
    if ($plan_date === '' || !strtotime($plan_date)) {
        ltp_reply(['success' => false, 'message' => 'Thiếu ngày kế hoạch cần xuất.']);
    }

    require_once __DIR__ . '/../../../libraries/plan_auto_export.php';
    // preview=1: chỉ trả những gì SẼ xuất và kế hoạch đang chạy sẽ bị thay, để trang hỏi lại trước khi xuất thật.
    if (!empty($_POST['preview'])) ltp_reply(pae_preview_plan_date($plan_date));
    $exp = pae_export_plan_date($plan_date);
    if (empty($exp['ok'])) ltp_reply(['success' => false, 'message' => $exp['error'] ?? 'Không có sản phẩm để xuất.']);

    // Đổ từ dài ngày sang hằng ngày thành công → cất lịch sử của ngày đó (gồm SP + việc khác).
    require_once __DIR__ . '/../../../libraries/plan_history.php';
    phs_capture($exp['plan_date'] ?? $plan_date, 'publish');

    // Công bố thành công → đẩy chuông cho user có quyền xem KH hằng ngày + ghi nhận "đã share".
    require_once __DIR__ . '/../../../libraries/ltp_share_notify.php';
    $__u = permission_current_user();
    $notified = ltpn_mark_and_notify($exp['plan_date'] ?? $plan_date, $__u ? (int) $__u['id'] : 0);

    // Admin vừa xuất → trang KH hằng ngày (mở ngay sau đó) sẽ nhắc admin vào xem công thức để duyệt.
    // Cờ flash theo session, chỉ đặt cho admin (duyệt công thức là quyền admin).
    if (function_exists('permission_is_admin') && permission_is_admin()) {
        $_SESSION['pf_fx_remind'] = time();
    }

    ltp_reply(['success' => true, 'item_count' => (int) $exp['item_count'], 'notified' => (int) $notified]);
}

/* =====================================================================================
 *  HÌNH CÔNG THỨC (formula image) + DUYỆT — nghiệp vụ ở libraries/formula_image.php (fmi_*)
 * ===================================================================================== */
function fmi_boot()
{
    require_once __DIR__ . '/../../../libraries/formula_image.php';
    require_once __DIR__ . '/../../../libraries/ltp_share_notify.php';
    fmi_ensure_tables();
}

/** JSON: lấy ảnh công thức cho (product, qty) + trạng thái duyệt. Admin xem luôn; user chỉ khi đã duyệt. */
function formula_image_getAction()
{
    header('Content-Type: application/json; charset=utf-8');
    fmi_boot();
    $user     = permission_current_user();
    $pid      = (int) ($_GET['product_id'] ?? ($_POST['product_id'] ?? 0));
    $qty      = (int) ($_GET['quantity'] ?? ($_POST['quantity'] ?? 0));
    $isAdmin  = function_exists('permission_is_admin') && permission_is_admin($user);
    $planDate = ltpn_current_plan_date();
    $approved = fmi_is_approved($planDate, $pid);

    if (!$isAdmin && !$approved) {
        echo json_encode(['ok' => true, 'allowed' => false, 'approved' => false], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $img = fmi_find_image($pid, $qty);
    echo json_encode([
        'ok'              => true,
        'allowed'         => true,
        'is_admin'        => $isAdmin,
        'approved'        => $approved,
        'plan_date'       => $planDate,
        'has_image'       => $img ? true : false,
        'image_url'       => $img ? $img['image_file'] : '',
        'source_quantity' => $img ? $img['source_quantity'] : 0,
        'exact'           => $img ? (bool) $img['exact'] : false,
        'note'            => fmi_get_note($pid),   // lời nhắc (HTML đã lọc): NV thấy TRƯỚC khi xem hình
        // mô tả (chữ thuần): hiện ở CHÂN hình rồi ẩn — chỉ kèm theo HÌNH: chưa có hình thì NV không nhận mô tả
        // (admin vẫn nhận để soạn sẵn). Lời nhắc ở trên thì KHÔNG phụ thuộc hình.
        'description'     => ($img || $isAdmin) ? fmi_get_desc($pid, $qty) : '',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/** JSON: admin lưu / xoá MÔ TẢ của hình công thức (POST product_id, quantity = sản lượng thẻ, description; rỗng = xoá). */
function formula_desc_saveAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_admin(true);
    fmi_boot();
    $user = permission_current_user();
    $res  = fmi_set_desc(
        (int) ($_POST['product_id'] ?? 0),
        (int) ($_POST['quantity'] ?? 0),
        (string) ($_POST['description'] ?? ''),
        $user ? (int) $user['id'] : 0
    );
    if (empty($res['ok'])) {
        echo json_encode(['ok' => false, 'message' => $res['message'] ?? 'Lưu mô tả thất bại.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(['ok' => true, 'description' => $res['description']], JSON_UNESCAPED_UNICODE);
    exit;
}

/** JSON: admin lưu / xoá LỜI NHẮC của công thức sản phẩm (POST product_id, note; note rỗng = xoá). */
function formula_note_saveAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_admin(true);
    fmi_boot();
    $user  = permission_current_user();
    $pid   = (int) ($_POST['product_id'] ?? 0);
    // Lời nhắc là HTML định dạng đơn giản (b/i/u/ul/li/màu) — fmi_set_note lọc rồi mới lưu, trả HTML đã lọc.
    $res = fmi_set_note($pid, (string) ($_POST['note'] ?? ''), $user ? (int) $user['id'] : 0);
    if (empty($res['ok'])) {
        echo json_encode(['ok' => false, 'message' => $res['message'] ?? 'Lưu lời nhắc thất bại.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(['ok' => true, 'note' => $res['note']], JSON_UNESCAPED_UNICODE);
    exit;
}

/** JSON: admin tải ảnh công thức cho (product, qty). multipart: image. */
function formula_image_uploadAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_admin(true);
    fmi_boot();
    $user = permission_current_user();
    $res  = fmi_save_image(
        (int) ($_POST['product_id'] ?? 0),
        (int) ($_POST['quantity'] ?? 0),
        $_FILES['image'] ?? null,
        $user ? (int) $user['id'] : 0
    );
    echo json_encode(!empty($res['ok'])
        ? ['ok' => true, 'image_url' => $res['image_file']]
        : ['ok' => false, 'message' => $res['message'] ?? 'Lỗi lưu ảnh.'], JSON_UNESCAPED_UNICODE);
    exit;
}

/** JSON: admin GỠ hình công thức đang hiển thị cho (product, qty) — xoá DB + file ảnh (POST product_id, quantity). */
function formula_image_deleteAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_admin(true);
    fmi_boot();
    $res = fmi_delete_image((int) ($_POST['product_id'] ?? 0), (int) ($_POST['quantity'] ?? 0));
    echo json_encode(!empty($res['ok'])
        ? ['ok' => true, 'quantity' => (int) $res['quantity']]
        : ['ok' => false, 'message' => $res['message'] ?? 'Gỡ hình thất bại.'], JSON_UNESCAPED_UNICODE);
    exit;
}

/** JSON: admin duyệt / gỡ duyệt công thức cho SP trong kế hoạch hiện hành (POST product_id, on). */
function formula_approveAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_admin(true);
    fmi_boot();
    $user     = permission_current_user();
    $pid      = (int) ($_POST['product_id'] ?? 0);
    $on       = !empty($_POST['on']);
    $planDate = ltpn_current_plan_date();
    fmi_set_approved($planDate, $pid, $user ? (int) $user['id'] : 0, $on);
    echo json_encode(['ok' => true, 'approved' => $on, 'plan_date' => $planDate], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * JSON: admin ĐỒNG Ý đẩy chuông cho nhân viên sau khi vừa duyệt công thức (POST product_id, quantity).
 * Người nhận = admin + mọi user được gán view "Kế hoạch sản xuất hằng ngày" (plan_for_staff), trừ chính
 * người bấm. Chỉ đẩy khi SP đang được duyệt cho kế hoạch hiện hành (không đẩy cho công thức chưa duyệt).
 * Không tự đẩy lúc duyệt: admin được hỏi trước ("Có đẩy chuông cho nhân viên hay không?").
 */
function formula_notifyAction()
{
    header('Content-Type: application/json; charset=utf-8');
    permission_require_admin(true);
    fmi_boot();
    require_once __DIR__ . '/../../../libraries/notifications.php';

    $user     = permission_current_user();
    $actor    = $user ? (int) $user['id'] : 0;
    $pid      = (int) ($_POST['product_id'] ?? 0);
    $planDate = ltpn_current_plan_date();

    if ($pid <= 0 || !in_array($pid, fmi_approved_pids($planDate), true)) {
        echo json_encode(['ok' => false, 'message' => 'Công thức này chưa được duyệt nên chưa đẩy chuông được.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $p    = db_fetch_row("SELECT product_name FROM products WHERE id = $pid LIMIT 1");
    $name = $p ? trim((string) $p['product_name']) : ('SP #' . $pid);
    // Số lượng trong kế hoạch hiện hành (nếu có) để nhân viên biết đang nói tới công thức của mẻ nào.
    $q   = db_fetch_row("SELECT quantity FROM production_plans WHERE product_id = $pid ORDER BY id ASC LIMIT 1");
    $qty = $q ? (int) $q['quantity'] : (int) ($_POST['quantity'] ?? 0);

    $msg  = 'Công thức ' . $name . ($qty > 0 ? ' (' . $qty . ')' : '') . ' đã được duyệt cho kế hoạch ngày '
          . date('d/m/Y', strtotime($planDate)) . '. Mở để xem công thức.';
    $link = 'production_staff/plan_for_staff';

    $n = 0;
    foreach (permission_user_ids_for_view('production_staff', 'production_staff', 'plan_for_staff') as $uid) {
        $uid = (int) $uid;
        if ($uid <= 0 || $uid === $actor) continue;
        if (notify_create($uid, 'Công thức đã được duyệt', $msg, $link, 'formula_approved', $actor) > 0) $n++;
    }
    echo json_encode(['ok' => true, 'notified' => $n], JSON_UNESCAPED_UNICODE);
    exit;
}

/** JSON: đối chiếu tồn NVL cho (product, qty) theo định mức lần SX gần nhất. Ai xem KH cũng gọi được. */
function material_check_getAction()
{
    header('Content-Type: application/json; charset=utf-8');
    require_once __DIR__ . '/../../../libraries/material_check.php';
    $pid = (int) ($_GET['product_id'] ?? ($_POST['product_id'] ?? 0));
    $qty = (float) ($_GET['quantity'] ?? ($_POST['quantity'] ?? 0));
    echo json_encode(matchk_compare($pid, $qty), JSON_UNESCAPED_UNICODE);
    exit;
}
