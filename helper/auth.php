<?php
function check_auth()
{
    /* ===============================
 * 2. CHECK COKIE
 * # Nếu có cookie thì gửi qua session
 * =============================== */
    // Đã bỏ việc chép cookie is_login/user_login vào session (giả cookie là vào được, không cần mật khẩu).
    // Ghi nhớ đăng nhập xử lý trong permission_boot_session() bằng mã ngẫu nhiên — xem helper/remember_login.php.
    if (function_exists('permission_boot_session')) {
        permission_boot_session();
    }
    /* ===============================
 * 2. CHECK LOGIN
 * # Check_login: nếu chưa cho session thì đẩy qua login
 * =============================== */
    if (empty($_SESSION['is_login'])) {
        header('Location:?mod=auth&controller=index&action=login');
        exit();
    }
}

function check_login($username, $password, $list_users)
{
    // show_data($list_users);
    foreach ($list_users as $user) {
        if ($username == $user['username'] && $password == $user['password']) {
            return $user['fullname'];
        }
        return FALSE;
    }
}
