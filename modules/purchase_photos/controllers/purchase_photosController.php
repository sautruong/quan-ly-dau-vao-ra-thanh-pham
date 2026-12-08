<?php
defined('APPPATH') OR exit('Không được quyền truy cập phần này');
/**
 * HÌNH ẢNH MUA HÀNG (nghiệp vụ MUA HÀNG) — nghiệp vụ ở libraries/purchase_photos.php (pph_*).
 * Controller chỉ là cửa HTTP: kiểm quyền, đọc POST, gọi thư viện, trả JSON.
 *
 * Các action AJAX KHÔNG nằm trong tbl_views nên guard cấp trang (permission_guard) bỏ qua chúng -> tự kiểm quyền ở pph_guard().
 */

require_once __DIR__ . '/../../../libraries/purchase_photos.php';

function construct()
{
    // Không cần model riêng — toàn bộ nghiệp vụ ở thư viện.
}

/** Trả JSON sạch rồi dừng (xả sạch mọi output đã lỡ in để client không gặp "Unexpected token <"). */
function pph_json($payload)
{
    while (ob_get_level() > 0) { ob_end_clean(); }
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

/**
 * Chốt chặn cho action AJAX: phải đăng nhập + (admin hoặc được gán view "Hình ảnh mua hàng"). Đóng-kín khi view chưa
 * đăng ký (không cho user thường). Chốt chặn GHI/SỬA/XÓA nằm ở pph_deny() — nó cần biết phiếu nào, lập ngày nào.
 */
function pph_guard()
{
    $user = permission_current_user();
    if (!$user) pph_json(['ok' => false, 'message' => 'Chưa đăng nhập.']);
    if (!permission_is_admin($user)) {
        $view = permission_find_view('purchase_photos', 'purchase_photos', 'purchase_photos');
        if (!$view || !permission_user_has_view((int) $user['id'], (int) $view['id'])) {
            pph_json(['ok' => false, 'message' => 'Bạn chưa được cấp quyền dùng chức năng này.']);
        }
    }
    return $user;
}

/**
 * Phạm vi GHI của user hiện tại ở view này: ['full', 'edit_today', 'delete_today'] (xem permission_user_write_scope).
 * full = admin hoặc không ở chế độ "chỉ xem" -> mọi ngày. Còn lại là hai CỬA HẸP "Sửa trong ngày" / "Xóa trong ngày"
 * do Phân quyền cấp, tính theo NGÀY LẬP PHIẾU (created_at) — KHÔNG theo "Ngày ghi" vì ngày ghi chọn lùi được.
 */
function pph_scope()
{
    static $s = null;
    if ($s === null) $s = permission_user_write_scope('purchase_photos', 'purchase_photos', 'purchase_photos');
    return $s;
}

/**
 * User hiện tại có được làm $op ('create' | 'edit' | 'delete') với phiếu lập lúc $created_at không?
 * ($created_at = null: phiếu mới, tức hôm nay; 'edit' gồm cả sửa ảnh, đổi NCC/ngày ghi, liên kết thu chi, thêm nhanh NCC.)
 * Trả null = được; ngược lại là câu giải thích ĐÚNG lý do (không dùng chung câu "chỉ có quyền xem" khi họ vẫn làm được
 * việc khác hôm nay — báo sai lý do là người dùng đi xin thêm quyền một cách vô ích). QUA NGÀY LÀ CHẶN.
 */
function pph_deny($op, $created_at = null)
{
    $s = pph_scope();
    if ($s['full']) return null;
    $today = date('Y-m-d');
    $c     = trim((string) $created_at);
    $day   = $c === '' ? $today : date('Y-m-d', strtotime($c));
    $day_vn = date('d/m/Y', strtotime($day));
    if ($op === 'delete') {
        if (!$s['delete_today']) {
            return $s['edit_today'] ? 'Bạn được sửa phiếu trong ngày nhưng chưa được cấp quyền xóa phiếu.' : 'Bạn chỉ có quyền xem, không được xóa phiếu.';
        }
        return $day === $today ? null : 'Bạn chỉ được xóa phiếu trong ngày lập. Phiếu này lập ngày ' . $day_vn . ' nên đã bị khóa.';
    }
    if (!$s['edit_today']) {
        return $s['delete_today'] ? 'Bạn được xóa phiếu trong ngày nhưng chưa được cấp quyền tạo/sửa phiếu.' : 'Bạn chỉ có quyền xem, không thể ghi/sửa dữ liệu.';
    }
    return $day === $today ? null : 'Bạn chỉ được sửa phiếu trong ngày lập. Phiếu này lập ngày ' . $day_vn . ' nên đã bị khóa.';
}

/** Gắn can_edit / can_del cho 1 phiếu (JS dựa vào đó để ẩn nút Sửa/Xóa/Liên kết; máy chủ vẫn chặn lại ở pph_deny). */
function pph_decorate($t)
{
    if (!is_array($t)) return $t;
    $t['can_edit'] = pph_deny('edit', $t['created_at'] ?? null) === null;
    $t['can_del']  = pph_deny('delete', $t['created_at'] ?? null) === null;
    return $t;
}

function pph_decorate_list($list)
{
    return array_map('pph_decorate', is_array($list) ? $list : []);
}

/** Chạy $fn, mọi lỗi (kể cả SQL) -> JSON {ok:false} thay vì trang lỗi HTML. */
function pph_run(callable $fn)
{
    try {
        pph_json($fn());
    } catch (\Throwable $e) {
        error_log('[purchase_photos] ' . $e->getMessage());
        pph_json(['ok' => false, 'message' => 'Lỗi máy chủ: ' . $e->getMessage()]);
    }
}

/* ============================================================
 *  TRANG
 * ============================================================ */

function purchase_photosAction()
{
    pph_ensure_tables();
    $user = permission_current_user();
    $first = pph_tickets_page(['kind' => 'purchase', 'page' => 1, 'per_page' => 10]);   // trang đầu dựng sẵn cho nhanh
    $scope = pph_scope();
    load_view('purchase_photos', [
        'can_edit'   => $scope['full'],                                      // ghi/sửa/xóa MỌI ngày
        'can_create' => $scope['full'] || $scope['edit_today'],             // hiện form tạo phiếu
        'scope'      => $scope,
        'me'       => ['id' => (int) $user['id'], 'name' => trim((string) (($user['fullname'] ?? '') ?: ($user['username'] ?? '')))],
        'today'    => date('Y-m-d'),
        'tickets'  => pph_decorate_list($first['tickets']),
        'paging'   => ['total' => $first['total'], 'page' => $first['page'], 'pages' => $first['pages'], 'per_page' => $first['per_page']],
    ]);
}

/* ============================================================
 *  ĐỌC
 * ============================================================ */

/**
 * POST: kind, q (từ khoá diễn giải/NCC), supplier_id, from, to, page, per_page (10|20|50|100), focus_id
 * -> {ok, tickets[], total, page, pages, per_page}. PHÂN TRANG PHÍA MÁY CHỦ; focus_id = nhảy tới trang chứa phiếu đó.
 */
function listAction()
{
    pph_guard();
    pph_run(function () {
        $res = pph_tickets_page([
            'kind'        => $_POST['kind'] ?? 'purchase',
            'q'           => $_POST['q'] ?? '',
            'supplier_id' => (int) ($_POST['supplier_id'] ?? 0),
            'from'        => $_POST['from'] ?? '',
            'to'          => $_POST['to'] ?? '',
            'page'        => (int) ($_POST['page'] ?? 1),
            'per_page'    => (int) ($_POST['per_page'] ?? 10),
            'focus_id'    => (int) ($_POST['focus_id'] ?? 0),
        ]);
        $res['tickets'] = pph_decorate_list($res['tickets']);
        return ['ok' => true] + $res;
    });
}

/** POST: id -> {ok, ticket} (mô tả luôn tính lại từ phiếu nhập mua hiện có — dùng cho hộp xem trước khi sao chép) */
function getAction()
{
    pph_guard();
    pph_run(function () {
        $t = pph_ticket_payload((int) ($_POST['id'] ?? 0));
        return $t ? ['ok' => true, 'ticket' => pph_decorate($t)] : ['ok' => false, 'message' => 'Không tìm thấy phiếu (có thể đã bị xoá).'];
    });
}

/** POST: kind, q -> {ok, suppliers[{id,name,short}]} — tìm theo TÊN VIẾT TẮT (và cả tên hệ thống). */
function supplier_searchAction()
{
    pph_guard();
    pph_run(function () {
        return ['ok' => true, 'suppliers' => pph_supplier_search($_POST['kind'] ?? 'purchase', $_POST['q'] ?? '')];
    });
}

/** POST: kind, date, supplier_id, exclude_id -> {ok, count} — để cảnh báo MỀM khi trùng NCC trong ngày. */
function dup_checkAction()
{
    pph_guard();
    pph_run(function () {
        return ['ok' => true, 'count' => pph_dup_count($_POST['kind'] ?? 'purchase', $_POST['date'] ?? '', (int) ($_POST['supplier_id'] ?? 0), (int) ($_POST['exclude_id'] ?? 0))];
    });
}

/* ============================================================
 *  GHI
 * ============================================================ */

/** POST: kind, name, short_name -> thêm nhanh nhà cung cấp (mua hàng: bảng suppliers; chi phí: sổ riêng). */
function supplier_createAction()
{
    $user = pph_guard();
    if ($deny = pph_deny('create')) pph_json(['ok' => false, 'message' => $deny]);
    pph_run(function () use ($user) {
        return pph_supplier_create($_POST['kind'] ?? 'purchase', $_POST['name'] ?? '', $_POST['short_name'] ?? '', (int) $user['id']);
    });
}

/**
 * POST multipart: id (0 = phiếu mới), kind, date, supplier_id, files[] (ảnh thêm), remove (JSON [{src,id}] ảnh gỡ),
 * move_to ('purchase'|'expense': chỉ khi SỬA — chuyển phiếu nhập nhầm sang tab kia; khi đó kind và supplier_id là của tab MỚI).
 * Trả {ok, ticket, dup, errors[]}. `dup` = số phiếu KHÁC cùng (loại, ngày, NCC) — chỉ để báo, không bao giờ chặn.
 */
function saveAction()
{
    $user = pph_guard();
    pph_run(function () use ($user) {
        $uid  = (int) $user['id'];
        $id   = (int) ($_POST['id'] ?? 0);
        $old  = $id > 0 ? pph_ticket_get($id) : null;
        if ($id > 0 && !$old) return ['ok' => false, 'message' => 'Không tìm thấy phiếu (có thể đã bị xoá).'];
        // Tạo mới = hôm nay; sửa = theo NGÀY LẬP của phiếu (qua ngày là chặn) — chặn Ở MÁY CHỦ chứ không chỉ ẩn nút.
        if ($deny = pph_deny($old ? 'edit' : 'create', $old ? $old['created_at'] : null)) return ['ok' => false, 'message' => $deny];

        // Chuyển tab chỉ khi client nói RÕ bằng move_to (không suy ra từ `kind`, để một lời gọi thiếu/cũ không vô tình chuyển phiếu).
        $move = $old ? (string) ($_POST['move_to'] ?? '') : '';
        if (($move !== 'purchase' && $move !== 'expense') || ($old && $move === $old['kind'])) $move = '';
        $kind = $old ? ($move !== '' ? $move : $old['kind']) : pph_kind($_POST['kind'] ?? 'purchase');
        // Form đang ở tab khác loại thật của phiếu (người khác vừa chuyển nó) -> NCC gửi lên thuộc sổ kia: bắt tải lại, đừng ghi nhầm.
        if ($old && isset($_POST['kind']) && pph_kind($_POST['kind']) !== $kind) {
            return ['ok' => false, 'message' => 'Phiếu này vừa được chuyển sang tab khác — hãy tải lại trang rồi sửa tiếp.'];
        }
        $date = pph_norm_date($_POST['date'] ?? '');
        if ($date === '') return ['ok' => false, 'message' => 'Ngày ghi không hợp lệ.'];

        $sid = (int) ($_POST['supplier_id'] ?? 0);
        if ($sid > 0 && !pph_supplier_get($kind, $sid)) return ['ok' => false, 'message' => 'Không tìm thấy nhà cung cấp đã chọn.'];
        // NCC có thể ĐỂ TRỐNG (user chốt 3/12/2026): phiếu lưu với supplier_id NULL, hiển thị PPH_NO_SUPPLIER ("Không xác định ncc"); bổ sung tên sau bằng nút Sửa.
        // (Trước đó phiếu mới bắt buộc có NCC, chỉ phiếu do "Nhập thu chi" tạo mới được chưa có.) Chỉ còn kiểm khi CÓ chọn (dòng trên).

        $has_new = !empty($_FILES['files']) && is_array($_FILES['files']['name'] ?? null) && count(array_filter($_FILES['files']['name'], 'strlen')) > 0;
        $remove  = json_decode((string) ($_POST['remove'] ?? '[]'), true);
        $remove  = is_array($remove) ? $remove : [];

        if (!$old) {
            if (!$has_new) return ['ok' => false, 'message' => 'Chưa có ảnh nào — hãy chụp, dán hoặc chọn ảnh.'];
            $id = pph_ticket_create($kind, $date, $sid, $uid);
            if ($id <= 0) return ['ok' => false, 'message' => 'Không tạo được phiếu.'];
            $res = pph_files_add($id, $_FILES['files'], $uid);
            if (!$res['saved']) {                       // không lưu được ảnh nào -> bỏ phiếu rỗng
                pph_ticket_delete($id);
                return ['ok' => false, 'message' => $res['errors'] ? implode("\n", $res['errors']) : 'Không lưu được ảnh.'];
            }
            return ['ok' => true, 'ticket' => pph_decorate(pph_ticket_payload($id)), 'dup' => pph_dup_count($kind, $date, $sid, $id), 'errors' => $res['errors']];
        }

        // --- Sửa phiếu có sẵn: không để phiếu hết sạch ảnh (muốn bỏ hết thì xoá phiếu)
        $cur = pph_ticket_payload($id);
        $cur_keys = [];
        $stay = 0;       // ảnh HDMH ở lại bên Mua hàng khi chuyển sang Chi phí: không tính, và cũng KHÔNG được gỡ (gỡ = xoá hóa đơn bên đó)
        foreach ($cur['files'] as $f) {
            if ($move === 'expense' && !empty($f['from_receipt'])) { $stay++; continue; }
            $cur_keys[$f['src'] . ':' . $f['id']] = true;
        }
        $gone = 0;
        foreach ($remove as $r) { if (isset($cur_keys[($r['src'] ?? '') . ':' . (int) ($r['id'] ?? 0)])) $gone++; }
        if (count($cur_keys) - $gone <= 0 && !$has_new) {
            return ['ok' => false, 'message' => $stay > 0
                ? 'Không có ảnh nào để chuyển: ảnh HDMH là hóa đơn của phiếu Nhập mua hàng hóa nên ở lại bên Mua hàng.'
                : 'Phiếu phải còn ít nhất 1 ảnh. Muốn bỏ hết ảnh hãy xoá cả phiếu.'];
        }

        if ($move !== '') pph_ticket_move($id, $move, $uid);
        pph_ticket_update($id, $date, $sid, $uid);
        foreach ($remove as $r) {
            $key = ($r['src'] ?? '') . ':' . (int) ($r['id'] ?? 0);
            if (isset($cur_keys[$key])) pph_file_delete($id, $r['src'] === 'wri' ? 'wri' : 'pph', (int) $r['id']);
        }
        $errors = [];
        if ($has_new) $errors = pph_files_add($id, $_FILES['files'], $uid)['errors'];
        return ['ok' => true, 'ticket' => pph_decorate(pph_ticket_payload($id)), 'dup' => pph_dup_count($kind, $date, $sid, $id), 'errors' => $errors];
    });
}

/** POST: id -> xoá phiếu (file ảnh của phiếu bị gỡ; HDMH của phiếu nhập mua được giữ nguyên). */
function deleteAction()
{
    pph_guard();
    pph_run(function () {
        $id = (int) ($_POST['id'] ?? 0);
        $t  = $id > 0 ? pph_ticket_get($id) : null;
        if (!$t) return ['ok' => false, 'message' => 'Không tìm thấy phiếu (có thể đã bị xoá).'];
        if ($deny = pph_deny('delete', $t['created_at'])) return ['ok' => false, 'message' => $deny];   // qua ngày lập là chặn
        pph_ticket_delete($id);
        return ['ok' => true];
    });
}

/* ============================================================
 *  LIÊN KẾT với "Nhập thu chi" (tab Chi phí)
 * ============================================================ */

/** POST: q -> {ok, items[]} các khoản CHI gần đây để nối thủ công. */
function link_candidatesAction()
{
    pph_guard();
    pph_run(function () {
        return ['ok' => true, 'items' => pph_cash_recent($_POST['q'] ?? '', 60)];
    });
}

/** POST: id (phiếu ảnh), cash_id (0 = bỏ liên kết) */
function linkAction()
{
    $user = pph_guard();
    pph_run(function () use ($user) {
        $tk = pph_ticket_get((int) ($_POST['id'] ?? 0));
        if ($tk && ($deny = pph_deny('edit', $tk['created_at']))) return ['ok' => false, 'message' => $deny];   // liên kết = sửa phiếu
        if (!$tk && ($deny = pph_deny('edit', null))) return ['ok' => false, 'message' => $deny];
        $res = pph_ticket_link_cash((int) ($_POST['id'] ?? 0), (int) ($_POST['cash_id'] ?? 0), (int) $user['id']);
        if (!empty($res['ok'])) $res['ticket'] = pph_decorate(pph_ticket_payload((int) ($_POST['id'] ?? 0)));
        return $res;
    });
}
