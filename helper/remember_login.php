<?php
/* =====================================================================
 *  GHI NHỚ ĐĂNG NHẬP AN TOÀN  ("Ghi nhớ" ở trang đăng nhập)
 *  ---------------------------------------------------------------------
 *  Trước 15/12/2026 trình duyệt giữ cookie is_login=1 + user_login=<tên đăng nhập> và máy chủ
 *  TIN LUÔN hai cookie đó → ai tự đặt đúng 2 cookie này (biết tên đăng nhập là đủ) là thành người
 *  đó, kể cả admin, không cần mật khẩu.
 *
 *  Nay cookie `nv_remember` chỉ chứa 1 mã ngẫu nhiên "selector:validator" (8 + 32 byte ngẫu nhiên).
 *  Máy chủ chỉ lưu BĂM SHA-256 của validator trong bảng auth_remember_tokens và so bằng
 *  hash_equals(): có đọc được cả bảng cũng không dựng lại được cookie, và đoán cookie là bất khả thi.
 *
 *  - Cookie cũ is_login / user_login / fullname KHÔNG còn được tin (bị bỏ qua và xoá khi gặp).
 *  - Mã hết hạn sau 30 ngày kể từ lúc đăng nhập (giống trước), mỗi thiết bị 1 mã, tối đa 10 mã/người.
 *  - Mã bị thu hồi khi: Đăng xuất (mã của trình duyệt đó), đổi/đặt lại mật khẩu (mọi mã của người đó),
 *    người đó rời hệ thống, hoặc tài khoản không còn 'active'.
 *  - Khi dùng mã để vào lại: tạo id phiên mới (chống cố định phiên).
 *
 *  File này được require_once từ helper/permission.php (đã autoload) nên mọi nơi đều gọi được.
 * ===================================================================== */

if (!function_exists('remember_cookie_name')) {

    function remember_cookie_name()
    {
        return 'nv_remember';
    }

    function remember_days()
    {
        return 30;
    }

    /** Có nên gắn cờ Secure cho cookie không (nằm sau Cloudflare thì $_SERVER['HTTPS'] trống, phải xem header). */
    function remember_cookie_secure()
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') return true;
        if (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') return true;
        if (stripos((string) ($_SERVER['HTTP_CF_VISITOR'] ?? ''), 'https') !== false) return true;
        return false;
    }

    function remember_set_cookie($name, $value, $expires)
    {
        if (headers_sent()) return;
        setcookie($name, $value, [
            'expires'  => $expires,
            'path'     => '/',
            'secure'   => remember_cookie_secure(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    function remember_ensure_table()
    {
        static $done = false;
        if ($done) return;
        $done = true;
        db_query("CREATE TABLE IF NOT EXISTS auth_remember_tokens (
            id           INT(11) NOT NULL AUTO_INCREMENT,
            user_id      INT(11) NOT NULL,
            selector     CHAR(16) NOT NULL,
            token_hash   CHAR(64) NOT NULL,
            expires_ts   INT(10) UNSIGNED NOT NULL,
            created_at   DATETIME NOT NULL,
            last_used_at DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uq_selector (selector),
            KEY idx_user (user_id),
            KEY idx_expires (expires_ts)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    }

    /** [selector, validator] từ cookie, hoặc null nếu không có/sai khuôn dạng. */
    function remember_parse_cookie()
    {
        $raw = $_COOKIE[remember_cookie_name()] ?? '';
        if (!is_string($raw) || !preg_match('/^([a-f0-9]{16}):([a-f0-9]{64})$/', $raw, $m)) {
            return null;
        }
        return [$m[1], $m[2]];
    }

    /** Xoá cookie cũ is_login/user_login/fullname (kiểu đăng nhập đã bỏ vì giả được). */
    function remember_clear_legacy_cookies()
    {
        foreach (['is_login', 'user_login', 'fullname'] as $n) {
            if (isset($_COOKIE[$n])) {
                remember_set_cookie($n, '', time() - 86400);
            }
        }
    }

    /** Cấp mã ghi nhớ cho $user_id và đặt cookie. Gọi sau khi đăng nhập đúng mật khẩu + tích "Ghi nhớ". */
    function remember_issue($user_id)
    {
        $uid = (int) $user_id;
        if ($uid <= 0) return false;
        remember_ensure_table();

        // Dọn mã hết hạn + giữ tối đa 9 mã mới nhất của người này (cộng mã sắp cấp = 10).
        db_delete('auth_remember_tokens', 'expires_ts < ' . time());
        $old = db_fetch_array("SELECT id FROM auth_remember_tokens WHERE user_id = {$uid} ORDER BY id DESC LIMIT 9, 1000");
        if ($old) {
            $ids = array_map(static function ($r) { return (int) $r['id']; }, $old);
            db_delete('auth_remember_tokens', 'id IN (' . implode(',', $ids) . ')');
        }

        $selector  = bin2hex(random_bytes(8));
        $validator = bin2hex(random_bytes(32));
        $expires   = time() + remember_days() * 86400;
        db_insert('auth_remember_tokens', [
            'user_id'    => $uid,
            'selector'   => $selector,
            'token_hash' => hash('sha256', $validator),
            'expires_ts' => $expires,
            'created_at' => date('Y-m-d H:i:s'),
        ]);
        remember_set_cookie(remember_cookie_name(), $selector . ':' . $validator, $expires);
        return true;
    }

    /**
     * Phiên chưa đăng nhập mà có cookie ghi nhớ → đối chiếu bảng, hợp lệ thì dựng lại phiên.
     * Trả true nếu đã đăng nhập được.
     */
    function remember_login_from_cookie()
    {
        $p = remember_parse_cookie();
        if (!$p) {
            if (isset($_COOKIE[remember_cookie_name()])) {
                remember_set_cookie(remember_cookie_name(), '', time() - 86400);
            }
            return false;
        }
        remember_ensure_table();
        $sel = escape_string($p[0]);
        $row = db_fetch_row("SELECT id, user_id, token_hash, expires_ts FROM auth_remember_tokens WHERE selector = '{$sel}' LIMIT 1");

        $ok = $row
            && (int) $row['expires_ts'] >= time()
            && hash_equals((string) $row['token_hash'], hash('sha256', $p[1]));

        if (!$ok) {
            // selector có thật mà validator sai/hết hạn → huỷ luôn dòng đó.
            if ($row) db_delete('auth_remember_tokens', 'id = ' . (int) $row['id']);
            remember_set_cookie(remember_cookie_name(), '', time() - 86400);
            return false;
        }

        $uid  = (int) $row['user_id'];
        $user = db_fetch_row("SELECT username, fullname, status FROM tbl_users WHERE id = {$uid} LIMIT 1");
        if (!$user || (string) $user['status'] !== 'active') {
            db_delete('auth_remember_tokens', 'id = ' . (int) $row['id']);
            remember_set_cookie(remember_cookie_name(), '', time() - 86400);
            return false;
        }

        if (!headers_sent() && session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }
        $_SESSION['is_login']   = true;
        $_SESSION['user_login'] = $user['username'];
        $_SESSION['fullname']   = $user['fullname'];
        db_update('auth_remember_tokens', ['last_used_at' => date('Y-m-d H:i:s')], 'id = ' . (int) $row['id']);
        return true;
    }

    /** Đăng xuất / đăng nhập lại: thu mã của trình duyệt này + xoá cookie (cả cookie cũ). */
    function remember_forget_current()
    {
        $p = remember_parse_cookie();
        if ($p) {
            remember_ensure_table();
            db_delete('auth_remember_tokens', "selector = '" . escape_string($p[0]) . "'");
        }
        if (isset($_COOKIE[remember_cookie_name()])) {
            remember_set_cookie(remember_cookie_name(), '', time() - 86400);
        }
        remember_clear_legacy_cookies();
    }

    /** Thu mọi mã của 1 người (đổi mật khẩu, rời hệ thống...). */
    function remember_forget_user($user_id)
    {
        $uid = (int) $user_id;
        if ($uid <= 0) return;
        remember_ensure_table();
        db_delete('auth_remember_tokens', "user_id = {$uid}");
    }
}
