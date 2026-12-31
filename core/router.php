<?php
//Triệu gọi đến file xử lý thông qua request

// Tên module / controller / lệnh chỉ gồm chữ, số, gạch dưới. Trước đây gõ thêm "./" hay "../" vào các tên này là lách được
// chốt phân quyền bên dưới: tệp vẫn mở được mà bảng màn không thấy tên lạ nên cho qua (vá 30/12/2026).
foreach (array(get_module(), get_controller(), get_action()) as $request_name) {
    if (!is_string($request_name) || !preg_match('/^[A-Za-z0-9_]+$/D', $request_name)) {
        http_response_code(404);
        exit('Không tìm thấy trang.');
    }
}
unset($request_name);

$request_path = MODULESPATH . DIRECTORY_SEPARATOR . get_module() . DIRECTORY_SEPARATOR . 'controllers' . DIRECTORY_SEPARATOR . get_controller().'Controller.php';

if (file_exists($request_path)) {
    require $request_path;
} else {
    echo "Không tìm thấy:$request_path ";
}

// Chốt chặn phân quyền: chặn user truy cập view chưa được admin gán.
permission_guard();

$action_name = get_action().'Action';

call_function(array('construct', $action_name));


