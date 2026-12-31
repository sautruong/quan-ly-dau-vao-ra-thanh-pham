<?php
/**
 * Bảng lương gửi qua WEB (app) để nhân viên xem trên điện thoại — 7/12/2026.
 *
 *  payroll_web_accounts : nhân viên (hồ sơ HR) dùng tài khoản đăng nhập nào. Quản lý TỰ CHỌN một lần,
 *                         KHÔNG tự đoán theo email (có người 2 tài khoản; đoán sai = lộ lương).
 *  payroll_web_payslips : MỖI LẦN GỬI LÀ MỘT DÒNG (bản chụp bảng lương lúc gửi), không ghi đè, không xóa.
 *                         Bản đang hiệu lực của một tháng = dòng chưa thu hồi có id lớn nhất.
 *
 * Luật gửi (chốt 7/12/2026):
 *  - Trong 24 giờ từ lúc gửi: chỉ được THU HỒI (rồi sửa, Lưu, gửi lại).
 *  - Quá 24 giờ: không thu hồi được nữa; muốn sửa thì gửi BẢN ĐIỀU CHỈNH (bản trước vẫn lưu).
 *  - Thu hồi một bản điều chỉnh thì bản gửi trước đó có hiệu lực trở lại.
 *
 * Nội dung gửi = đúng bản ĐÃ LƯU (payroll_monthly_summary + payroll_monthly_entries).
 * Quyền xem tính theo payroll_web_accounts hiện tại: đổi tài khoản là tài khoản cũ mất quyền xem ngay.
 *
 * Dùng chung với payrollModel.php (phải nạp trước).
 */

/** Số giờ còn được thu hồi kể từ lúc gửi. */
const PYW_RECALL_HOURS = 24;

function pyw_tz()
{
    return new DateTimeZone('Asia/Ho_Chi_Minh');
}

/** Giờ Việt Nam. php.ini máy chủ để Europe/Berlin nên date() trần sẽ lệch 6–7 tiếng. */
function pyw_now()
{
    return (new DateTime('now', pyw_tz()))->format('Y-m-d H:i:s');
}

/** '2026-12-07 15:31:24' -> '15:31 07/12/2026'. */
function pyw_time_text($datetime)
{
    return $datetime ? (new DateTime((string) $datetime, pyw_tz()))->format('H:i d/m/Y') : '';
}

/** Hạn cuối còn thu hồi được của một lần gửi ('Y-m-d H:i:s'). */
function pyw_recall_until($sent_at)
{
    return (new DateTime((string) $sent_at, pyw_tz()))->modify('+' . PYW_RECALL_HOURS . ' hours')->format('Y-m-d H:i:s');
}

function pyw_can_recall($sent_at)
{
    return pyw_now() < pyw_recall_until($sent_at);
}

function pyw_ensure_tables()
{
    static $done = false;
    if ($done) return;
    $done = true;

    db_query("CREATE TABLE IF NOT EXISTS payroll_web_accounts (
        employee_id INT NOT NULL PRIMARY KEY,
        user_id     INT NOT NULL,
        updated_by  INT NOT NULL DEFAULT 0,
        updated_at  DATETIME NOT NULL,
        UNIQUE KEY uniq_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    db_query("CREATE TABLE IF NOT EXISTS payroll_web_payslips (
        id          INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        employee_id INT NOT NULL,
        year        SMALLINT NOT NULL,
        month       TINYINT NOT NULL,
        payload     LONGTEXT NOT NULL,
        sent_by     INT NOT NULL DEFAULT 0,
        sent_at     DATETIME NOT NULL,
        viewed_at   DATETIME DEFAULT NULL,
        recalled_at DATETIME DEFAULT NULL,
        recalled_by INT NOT NULL DEFAULT 0,
        KEY idx_emp_month (employee_id, year, month)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    pyw_upgrade_payslips_table();
}

/**
 * Bản đầu (chiều 7/12/2026) khóa chính theo (nhân viên, năm, tháng) nên gửi lại là ghi đè, không thu hồi được.
 * Chuyển sang mỗi lần gửi một dòng; các phiếu đã gửi giữ nguyên.
 */
function pyw_upgrade_payslips_table()
{
    $check = "SHOW COLUMNS FROM payroll_web_payslips LIKE 'recalled_at'";
    if (db_num_rows($check) > 0) return;

    db_query("SELECT GET_LOCK('pyw_upgrade', 15)");
    if (db_num_rows($check) == 0) {
        db_query("ALTER TABLE payroll_web_payslips
            DROP PRIMARY KEY,
            ADD COLUMN id INT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST,
            ADD COLUMN recalled_at DATETIME DEFAULT NULL,
            ADD COLUMN recalled_by INT NOT NULL DEFAULT 0,
            ADD KEY idx_emp_month (employee_id, year, month)");
    }
    db_query("SELECT RELEASE_LOCK('pyw_upgrade')");
}

/** Tài khoản có thể nhận bảng lương: đang hoạt động, không phải tài khoản hệ thống hay khách hàng. */
function pyw_account_options()
{
    $rows = db_fetch_array(
        "SELECT id, username, fullname, email, last_seen FROM tbl_users
         WHERE status = 'active' AND role <> 'system' AND COALESCE(user_kind, '') <> 'customer'
         ORDER BY fullname, username"
    ) ?: [];
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id'        => (int) $r['id'],
            'username'  => trim((string) $r['username']),
            'fullname'  => trim((string) $r['fullname']),
            'email'     => trim((string) $r['email']),
            'last_seen' => $r['last_seen'],
        ];
    }
    return $out;
}

/** [employee_id => user_id] */
function pyw_account_map()
{
    pyw_ensure_tables();
    $out = [];
    foreach ((db_fetch_array("SELECT employee_id, user_id FROM payroll_web_accounts") ?: []) as $r) {
        $out[(int) $r['employee_id']] = (int) $r['user_id'];
    }
    return $out;
}

/** employee_id gắn với tài khoản này (0 nếu chưa gắn). */
function pyw_employee_of_user($user_id)
{
    pyw_ensure_tables();
    $uid = (int) $user_id;
    if ($uid <= 0) return 0;
    $r = db_fetch_row("SELECT employee_id FROM payroll_web_accounts WHERE user_id = $uid LIMIT 1");
    return $r ? (int) $r['employee_id'] : 0;
}

/* ============================================================
 *  Nội dung một bản gửi
 * ============================================================ */

/** Bản đang hiệu lực (đã gửi, chưa thu hồi) của một tháng; null nếu không có. */
function pyw_active($employee_id, $year, $month)
{
    pyw_ensure_tables();
    $eid = (int) $employee_id; $y = (int) $year; $m = (int) $month;
    return db_fetch_row(
        "SELECT * FROM payroll_web_payslips
         WHERE employee_id = $eid AND year = $y AND month = $m AND recalled_at IS NULL
         ORDER BY id DESC LIMIT 1"
    ) ?: null;
}

/** Nội dung sẽ gửi: đúng bản đã Lưu + các ngày nghỉ. null nếu tháng này chưa được lưu. */
function pyw_snapshot($employee_id, $year, $month)
{
    $eid = (int) $employee_id; $y = (int) $year; $m = (int) $month;
    $emp     = db_fetch_row("SELECT full_name FROM employees WHERE id = $eid LIMIT 1");
    $summary = db_fetch_row("SELECT * FROM payroll_monthly_summary WHERE year = $y AND month = $m LIMIT 1");
    $entry   = db_fetch_row("SELECT * FROM payroll_monthly_entries WHERE employee_id = $eid AND year = $y AND month = $m LIMIT 1");
    if (!$emp || !$summary || !$entry) return null;
    return [
        'full_name' => (string) $emp['full_name'],
        'entry'     => $entry,
        'summary'   => $summary,
        'off_days'  => py_off_days_with_reasons($eid, $y, $m),
        'company'   => (string) py_get_setting('payroll.company_name', 'CÔNG TY TNHH VUA AN TOÀN'),
        'signer'    => (string) py_get_setting('payroll.signer_title', 'TRƯỞNG PHÒNG SẢN XUẤT'),
    ];
}

/** Chuỗi đại diện nội dung lương của một bản, để biết hai bản có khác nhau không (bỏ id và giờ ghi). */
function pyw_content_key(array $data)
{
    $strip = static function ($row) {
        $row = is_array($row) ? $row : [];
        unset($row['id'], $row['created_at'], $row['updated_at']);
        ksort($row);
        return $row;
    };
    return json_encode([
        $strip($data['entry'] ?? []),
        $strip($data['summary'] ?? []),
        array_values((array) ($data['off_days'] ?? [])),
    ], JSON_UNESCAPED_UNICODE);
}

/** Các khoản khác nhau giữa hai bản: để quản lý xác nhận trước khi gửi, và để nhân viên biết đã đổi gì. */
function pyw_changes(array $old, array $new)
{
    $fields = [   // cột => [tên hiện, là số ngày?]
        'net_pay'            => ['Thực lãnh', false],
        'base_total_r'       => ['Lương theo ngày công', false],
        'discipline_allow_j' => ['Phụ cấp kỷ luật', false],
        'position_allow_k'   => ['Phụ cấp chức vụ', false],
        'flat_allow_y1'      => ['Bốc hàng · dọn dẹp · hư hỏng', false],
        'kpi_o'              => ['Thưởng KPI sản lượng', false],
        'ot_total'           => ['Tiền tăng ca', false],
        'other_bonus'        => ['Thưởng khác', false],
        'bhxh_employee'      => ['BHXH nhân viên đóng', false],
        'violation_deduct_t' => ['Vi phạm nội quy', false],
        'advance_amount'     => ['Tiền đã ứng', false],
        'days_worked_c'      => ['Số ngày đi làm', true],
        'off_days_g'         => ['Số ngày off', true],
        'total_days_h'       => ['Ngày tính lương', true],
    ];
    $out = [];
    foreach ($fields as $key => [$label, $is_days]) {
        $a = (float) ($old['entry'][$key] ?? 0);
        $b = (float) ($new['entry'][$key] ?? 0);
        if (abs($a - $b) < ($is_days ? 0.01 : 1)) continue;
        $fmt = static function ($v) use ($is_days) {
            return $is_days ? str_replace('.', ',', (string) round($v, 2)) : py_money($v);
        };
        $out[] = ['label' => $label, 'old' => $fmt($a), 'new' => $fmt($b)];
    }
    return $out;
}

/* ============================================================
 *  Bảng lương của quản lý
 * ============================================================ */

/** Trạng thái gửi web của 1 tháng, cho bảng lương của quản lý. */
function pyw_status($year, $month)
{
    pyw_ensure_tables();
    $y = (int) $year; $m = (int) $month;
    $accounts = pyw_account_options();
    $map = pyw_account_map();

    $by_email = [];
    foreach ($accounts as $a) {
        $key = mb_strtolower($a['email'], 'UTF-8');
        if ($key !== '') $by_email[$key][] = $a['id'];
    }

    $sends = [];   // employee_id => các lần gửi, cũ -> mới
    foreach ((db_fetch_array("SELECT employee_id, payload, sent_at, viewed_at, recalled_at FROM payroll_web_payslips
                              WHERE year = $y AND month = $m ORDER BY id") ?: []) as $r) {
        $sends[(int) $r['employee_id']][] = $r;
    }

    $employees = [];
    foreach (py_employees_for_branch() as $e) {
        $eid = (int) $e['id'];
        $key = mb_strtolower(trim((string) $e['email']), 'UTF-8');
        // Chỉ GỢI Ý khi đúng 1 tài khoản trùng email và tài khoản đó chưa thuộc người khác.
        $suggest = 0;
        if ($key !== '' && isset($by_email[$key]) && count($by_email[$key]) === 1 && !in_array($by_email[$key][0], $map, true)) {
            $suggest = $by_email[$key][0];
        }

        $kept = []; $recalled_at = null;
        foreach ($sends[$eid] ?? [] as $s) {
            if ($s['recalled_at'] === null) $kept[] = $s;
            else $recalled_at = max((string) $recalled_at, (string) $s['recalled_at']);
        }
        $active = $kept ? $kept[count($kept) - 1] : null;

        $changed = false;
        if ($active) {
            $saved = pyw_snapshot($eid, $y, $m);
            $sent  = json_decode((string) $active['payload'], true);
            $changed = $saved && is_array($sent) && pyw_content_key($saved) !== pyw_content_key($sent);
        }

        $employees[$eid] = [
            'user_id'           => $map[$eid] ?? 0,
            'suggested_user_id' => $suggest,
            'sent_at'           => $active['sent_at'] ?? null,
            'viewed_at'         => $active['viewed_at'] ?? null,
            'can_recall'        => $active ? pyw_can_recall($active['sent_at']) : false,
            'recall_until'      => $active ? pyw_recall_until($active['sent_at']) : null,
            'adjust_no'         => max(0, count($kept) - 1),
            'changed'           => $changed,
            'recalled_at'       => $active ? null : $recalled_at,
        ];
    }
    return ['accounts' => $accounts, 'employees' => $employees];
}

/**
 * Bản đã Lưu có còn khớp số đang tính trên màn hình không. Trả các chỗ lệch [['label', 'old' đã lưu, 'new' đang tính], …] (rỗng = khớp).
 */
function pyw_saved_vs_live($employee_id, $year, $month, array $entry)
{
    $emp = py_employee_for_calc($employee_id);
    if (!$emp) return [];
    $live = py_calc_employee_month($emp, $year, $month);
    if (empty($live['supported'])) return [];

    $labels = [
        'net_pay'        => 'Thực lãnh',
        'kpi_o'          => 'Thưởng KPI sản lượng',
        'base_total_r'   => 'Tổng lương cơ bản',
        'total_allow_l'  => 'Tổng phụ cấp',
        'flat_allow_y1'  => 'Phụ cấp bốc hàng/dọn dẹp/hư hỏng',
        'ot_total'       => 'Tiền tăng ca',
        'days_worked_c'  => 'Số ngày đi làm',
        'off_days_g'     => 'Số ngày off',
    ];
    $diff = [];
    foreach ($labels as $key => $label) {
        $a = (float) ($entry[$key] ?? 0);
        $b = (float) ($live[$key] ?? 0);
        $is_days = ($key === 'days_worked_c' || $key === 'off_days_g');
        if (abs($a - $b) < ($is_days ? 0.01 : 1)) continue;
        $fmt = static function ($v) use ($is_days) {
            return $is_days ? str_replace('.', ',', (string) round($v, 1)) : py_money($v);
        };
        $diff[] = ['label' => $label, 'old' => $fmt($a), 'new' => $fmt($b)];
    }
    return $diff;
}

/** Câu hỏi lại khi bản đã Lưu khác số đang tính. */
function pyw_saved_vs_live_text($name, array $entry, array $diff)
{
    $saved_at = pyw_time_text($entry['updated_at'] ?? '');
    $lines = array_map(static function ($d) { return '- ' . $d['label'] . ': đã lưu ' . $d['old'] . ', đang tính ' . $d['new']; }, $diff);
    return 'Bản đã Lưu' . ($saved_at !== '' ? ' lúc ' . $saved_at : '') . ' của ' . $name
        . " khác số đang tính:\n" . implode("\n", $lines)
        . "\n\nOK = vẫn gửi bản ĐÃ LƯU.\nHủy = không gửi (muốn gửi số mới thì bấm \"Lưu\" rồi gửi lại).";
}

/* ============================================================
 *  Gửi / thu hồi
 * ============================================================ */

/** Cho tài khoản thấy mục "Bảng lương của tôi" trên menu (đã có thì thôi). */
function pyw_grant_view($user_id)
{
    $uid = (int) $user_id;
    if ($uid <= 0) return;
    if (function_exists('permission_ensure_static_views')) permission_ensure_static_views();
    $view = permission_find_view('payroll', 'payroll', 'my_payslip');
    if (!$view) return;
    db_query("INSERT IGNORE INTO tbl_user_views (user_id, view_id) VALUES ($uid, " . (int) $view['id'] . ")");
}

function pyw_revoke_view($user_id)
{
    $uid = (int) $user_id;
    if ($uid <= 0) return;
    $view = permission_find_view('payroll', 'payroll', 'my_payslip');
    if (!$view) return;
    db_delete('tbl_user_views', "user_id = $uid AND view_id = " . (int) $view['id']);
}

/** Ghi tài khoản nhận. Đổi tài khoản: tài khoản cũ mất mục menu, tài khoản mới chưa xem gì. */
function pyw_set_account($employee_id, $user_id, $old_user_id, $actor_id)
{
    $eid = (int) $employee_id; $uid = (int) $user_id; $old = (int) $old_user_id;
    if ($uid === $old) return;
    db_query(
        "INSERT INTO payroll_web_accounts (employee_id, user_id, updated_by, updated_at)
         VALUES ($eid, $uid, " . (int) $actor_id . ", '" . pyw_now() . "')
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)"
    );
    if ($old > 0) {
        pyw_revoke_view($old);
        db_query("UPDATE payroll_web_payslips SET viewed_at = NULL WHERE employee_id = $eid");
    }
}

/** Chuông + thông báo điện thoại. KHÔNG ghi số tiền: thông báo hiện cả trên màn hình khóa. */
function pyw_notify($user_id, $title, $message, $year, $month, $actor_id)
{
    require_once __DIR__ . '/../../../libraries/notifications.php';
    notify_create(
        (int) $user_id,
        $title,
        $message,
        '?mod=payroll&controllers=payroll&action=my_payslip&year=' . (int) $year . '&month=' . (int) $month,
        'payslip',
        (int) $actor_id
    );
}

/** Khóa theo (nhân viên, tháng) để bấm đúp hoặc hai người cùng bấm không tạo hai bản gửi. */
function pyw_locked($employee_id, $year, $month, callable $fn)
{
    pyw_ensure_tables();
    $name = 'pyw_' . (int) $employee_id . '_' . (int) $year . '_' . (int) $month;
    $got = db_fetch_row("SELECT GET_LOCK('$name', 10) AS ok");
    if (empty($got['ok'])) return ['success' => false, 'message' => 'Phiếu này đang được xử lý, thử lại sau vài giây.'];
    $result = $fn();
    db_query("SELECT RELEASE_LOCK('$name')");
    return $result;
}

/**
 * Gửi bảng lương một tháng cho một nhân viên: lần đầu, gửi lại sau khi thu hồi, hoặc bản điều chỉnh.
 *  - $target_user_id > 0 : quản lý vừa chọn tài khoản nhận (nhớ cho các lần sau). Phiếu đang gửi mà chọn
 *                          tài khoản khác thì chỉ CHUYỂN người xem, giữ nguyên nội dung và giờ gửi.
 *  - $confirmed          : quản lý đã đồng ý lời hỏi lại (số đã lưu khác số đang tính / nội dung điều chỉnh).
 * Trả ['success', 'message', 'need_account'?, 'need_confirm'?]. need_confirm kèm 'changes' (khác phiếu đã gửi) và 'diff' (khác số đang tính).
 */
function pyw_send($employee_id, $year, $month, $target_user_id = 0, $actor_id = 0, $confirmed = false)
{
    $eid = (int) $employee_id; $y = (int) $year; $m = (int) $month;
    return pyw_locked($eid, $y, $m, static function () use ($eid, $y, $m, $target_user_id, $actor_id, $confirmed) {
        return pyw_send_locked($eid, $y, $m, (int) $target_user_id, (int) $actor_id, (bool) $confirmed);
    });
}

function pyw_send_locked($eid, $y, $m, $target, $actor_id, $confirmed)
{
    $emp = db_fetch_row("SELECT id, full_name FROM employees WHERE id = $eid LIMIT 1");
    if (!$emp) return ['success' => false, 'message' => 'Không tìm thấy nhân viên.'];
    $name = (string) $emp['full_name'];
    $period = 'tháng ' . $m . '/' . $y;

    $data = pyw_snapshot($eid, $y, $m);
    if (!$data) {
        return ['success' => false, 'message' => 'Tháng này chưa được lưu bảng lương. Bấm "Lưu" trước khi gửi.'];
    }

    $map = pyw_account_map();
    $old = $map[$eid] ?? 0;
    if ($target <= 0) $target = $old;
    if ($target <= 0) {
        return ['success' => false, 'need_account' => true, 'message' => 'Chưa chọn tài khoản nhận cho ' . $name . '.'];
    }
    if (!in_array($target, array_column(pyw_account_options(), 'id'), true)) {
        return ['success' => false, 'need_account' => true, 'message' => 'Tài khoản nhận không hợp lệ (đã khóa hoặc là tài khoản khách hàng). Hãy chọn lại.'];
    }
    $owner = array_search($target, $map, true);
    if ($owner !== false && (int) $owner !== $eid) {
        $other = db_fetch_row("SELECT full_name FROM employees WHERE id = " . (int) $owner . " LIMIT 1");
        return ['success' => false, 'need_account' => true,
            'message' => 'Tài khoản này đang nhận bảng lương của ' . ($other['full_name'] ?? 'người khác') . '. Hãy chọn tài khoản khác.'];
    }

    $active = pyw_active($eid, $y, $m);
    $sent = $active ? json_decode((string) $active['payload'], true) : null;
    $changed = !is_array($sent) || pyw_content_key($sent) !== pyw_content_key($data);

    // Đang gửi mà chọn tài khoản khác (gửi nhầm người): chuyển ngay, không tính là lần gửi mới.
    if ($active && $target !== $old) {
        pyw_set_account($eid, $target, $old, $actor_id);
        pyw_grant_view($target);
        pyw_notify($target, 'Bảng lương ' . $period, 'Bảng lương ' . $period . ' của bạn đã được gửi. Chạm để xem.', $y, $m, $actor_id);
        return ['success' => true, 'message' => 'Đã chuyển bảng lương của ' . $name . ' sang tài khoản mới; tài khoản cũ không còn xem được.'
            . ($changed ? "\nNội dung vẫn là bản đã gửi trước đó." : '')];
    }

    if ($active && pyw_can_recall($active['sent_at'])) {
        return ['success' => false, 'message' => 'Bảng lương ' . $period . ' của ' . $name . ' đã gửi lúc ' . pyw_time_text($active['sent_at'])
            . '. Muốn gửi lại thì bấm "Thu hồi" trước (thu hồi được tới ' . pyw_time_text(pyw_recall_until($active['sent_at'])) . ').'];
    }
    if ($active && !$changed) {
        return ['success' => false, 'message' => 'Chưa có gì để điều chỉnh: bản đã Lưu giống bản đã gửi cho ' . $name . '. Sửa số rồi bấm "Lưu" trước.'];
    }

    if (!$confirmed) {
        $ask = [];
        $changes = $active ? pyw_changes((array) $sent, $data) : [];
        if ($active) {
            $lines = [];
            foreach ($changes as $c) $lines[] = '- ' . $c['label'] . ': ' . $c['old'] . ' → ' . $c['new'];
            $ask[] = 'Gửi BẢNG LƯƠNG ĐIỀU CHỈNH ' . $period . ' cho ' . $name . "?\n"
                . ($lines ? "So với bản đã gửi:\n" . implode("\n", $lines) : 'Số tiền không đổi, chỉ khác chi tiết chấm công hoặc ghi chú.');
        }
        $diff = pyw_saved_vs_live($eid, $y, $m, $data['entry']);
        if ($diff) $ask[] = pyw_saved_vs_live_text($name, $data['entry'], $diff);
        if ($ask) return ['success' => false, 'need_confirm' => true, 'adjust' => (bool) $active, 'changes' => $changes, 'diff' => $diff, 'message' => implode("\n\n", $ask)];
    }

    $was_recalled = !$active && pyw_was_recalled($eid, $y, $m);
    pyw_set_account($eid, $target, $old, $actor_id);

    $now = pyw_now();
    $p = escape_string(json_encode($data, JSON_UNESCAPED_UNICODE));
    db_query("INSERT INTO payroll_web_payslips (employee_id, year, month, payload, sent_by, sent_at)
              VALUES ($eid, $y, $m, '$p', $actor_id, '$now')");
    pyw_grant_view($target);

    if ($active) {
        $title = 'Bảng lương điều chỉnh ' . $period;
        $text  = 'Bảng lương ' . $period . ' của bạn có bản điều chỉnh. Chạm để xem.';
    } elseif ($was_recalled) {
        $title = 'Bảng lương ' . $period . ' (gửi lại)';
        $text  = 'Bảng lương ' . $period . ' của bạn đã được gửi lại. Chạm để xem.';
    } else {
        $title = 'Bảng lương ' . $period;
        $text  = 'Bảng lương ' . $period . ' của bạn đã được gửi. Chạm để xem.';
    }
    pyw_notify($target, $title, $text, $y, $m, $actor_id);

    return ['success' => true, 'message' => ($active ? 'Đã gửi bảng lương điều chỉnh cho ' : 'Đã gửi bảng lương lên app cho ') . $name
        . '. Thu hồi được tới ' . pyw_time_text(pyw_recall_until($now)) . '.'];
}

/** Thu hồi bản đang hiệu lực, chỉ trong PYW_RECALL_HOURS giờ kể từ lúc gửi bản đó. */
function pyw_recall($employee_id, $year, $month, $actor_id = 0)
{
    $eid = (int) $employee_id; $y = (int) $year; $m = (int) $month; $actor = (int) $actor_id;
    return pyw_locked($eid, $y, $m, static function () use ($eid, $y, $m, $actor) {
        $emp = db_fetch_row("SELECT full_name FROM employees WHERE id = $eid LIMIT 1");
        $name = (string) ($emp['full_name'] ?? 'nhân viên');
        $period = 'tháng ' . $m . '/' . $y;

        $active = pyw_active($eid, $y, $m);
        if (!$active) return ['success' => false, 'message' => 'Không có bảng lương ' . $period . ' nào đang gửi cho ' . $name . '.'];
        if (!pyw_can_recall($active['sent_at'])) {
            return ['success' => false, 'expired' => true, 'message' => 'Bản gửi lúc ' . pyw_time_text($active['sent_at']) . ' đã quá '
                . PYW_RECALL_HOURS . ' giờ, không thu hồi được nữa. Sửa số, bấm "Lưu" rồi dùng "Gửi điều chỉnh".'];
        }

        db_query("UPDATE payroll_web_payslips SET recalled_at = '" . pyw_now() . "', recalled_by = $actor
                  WHERE id = " . (int) $active['id'] . " AND recalled_at IS NULL");
        $previous = pyw_active($eid, $y, $m);

        $user_id = pyw_account_map()[$eid] ?? 0;
        if ($user_id > 0) {
            pyw_notify(
                $user_id,
                'Thu hồi bảng lương ' . $period,
                $previous
                    ? 'Bản điều chỉnh bảng lương ' . $period . ' đã được thu hồi. Bạn đang xem lại bản gửi trước đó.'
                    : 'Bảng lương ' . $period . ' đã được thu hồi để kiểm tra lại. Bạn sẽ nhận thông báo khi được gửi lại.',
                $y, $m, $actor
            );
        }

        return ['success' => true, 'message' => $previous
            ? 'Đã thu hồi bản điều chỉnh. ' . $name . ' đang xem lại bản gửi lúc ' . pyw_time_text($previous['sent_at']) . '.'
            : 'Đã thu hồi. ' . $name . ' không còn thấy bảng lương ' . $period . '. Sửa số, bấm "Lưu" rồi "Gửi web" lại.'];
    });
}

/* ============================================================
 *  Trang "Bảng lương của tôi"
 * ============================================================ */

/**
 * Lịch sử của một nhân viên: mỗi tháng đang có bản hiệu lực là một phần tử, mới nhất trước.
 * ['id','year','month','sent_at','viewed_at','data','adjust_no','previous' => ['sent_at','data'] hoặc null]
 */
function pyw_history($employee_id)
{
    pyw_ensure_tables();
    $eid = (int) $employee_id;
    if ($eid <= 0) return [];
    $rows = db_fetch_array(
        "SELECT id, year, month, payload, sent_at, viewed_at FROM payroll_web_payslips
         WHERE employee_id = $eid AND recalled_at IS NULL ORDER BY year DESC, month DESC, id DESC"
    ) ?: [];

    $out = [];
    foreach ($rows as $r) {
        $data = json_decode((string) $r['payload'], true);
        if (!is_array($data)) continue;
        $key = $r['year'] . '-' . $r['month'];
        if (!isset($out[$key])) {
            $out[$key] = [
                'id'        => (int) $r['id'],
                'year'      => (int) $r['year'],
                'month'     => (int) $r['month'],
                'sent_at'   => $r['sent_at'],
                'viewed_at' => $r['viewed_at'],
                'data'      => $data,
                'adjust_no' => 0,
                'previous'  => null,
            ];
            continue;
        }
        $out[$key]['adjust_no']++;
        if ($out[$key]['previous'] === null) $out[$key]['previous'] = ['sent_at' => $r['sent_at'], 'data' => $data];
    }
    return array_values($out);
}

/** Các tháng đã bị thu hồi mà chưa gửi lại, mới nhất trước: [['year'=>, 'month'=>], …]. */
function pyw_pending_months($employee_id)
{
    pyw_ensure_tables();
    $eid = (int) $employee_id;
    if ($eid <= 0) return [];
    return db_fetch_array(
        "SELECT year, month FROM payroll_web_payslips WHERE employee_id = $eid
         GROUP BY year, month HAVING SUM(recalled_at IS NULL) = 0
         ORDER BY year DESC, month DESC"
    ) ?: [];
}

function pyw_was_recalled($employee_id, $year, $month)
{
    $eid = (int) $employee_id; $y = (int) $year; $m = (int) $month;
    return db_num_rows("SELECT 1 FROM payroll_web_payslips
                        WHERE employee_id = $eid AND year = $y AND month = $m AND recalled_at IS NOT NULL LIMIT 1") > 0;
}

function pyw_mark_viewed($payslip_id)
{
    db_query("UPDATE payroll_web_payslips SET viewed_at = '" . pyw_now() . "'
              WHERE id = " . (int) $payslip_id . " AND viewed_at IS NULL");
}

/**
 * Câu giải thích bước "quy đổi theo chuyên cần" — suy ra từ CHÍNH các số đã lưu, không tính lại theo luật hiện hành,
 * nên bản lương cũ (theo luật cũ) vẫn được giải thích đúng và không bao giờ mâu thuẫn với số tiền đã gửi.
 */
function pyw_kpi_prorate_text(array $entry)
{
    $base  = (float) ($entry['kpi_o_base'] ?? 0);
    $after = (float) ($entry['kpi_o'] ?? 0) - (float) ($entry['new_product_bonus'] ?? 0);
    $b = (float) ($entry['workdays_in_month_b'] ?? 0);
    $c = (float) ($entry['days_worked_c'] ?? 0);
    if ($base <= 0 || $b <= 0) return '';
    if (abs($after - $base) < 1) return 'Giữ nguyên (không bị quy đổi)';
    $num = static function ($v) { return str_replace('.', ',', (string) round($v, 2)); };
    foreach ([$c, $b - 1] as $factor) {
        if (abs(round($base * $factor / $b) - $after) < 1) {
            return py_money($base) . ' × ' . $num($factor) . ' / ' . $num($b);
        }
    }
    return '';
}
