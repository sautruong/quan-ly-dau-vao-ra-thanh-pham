<?php
// Hint cho IDE (PHP Intelephense) resolve load_* và pn_*.
if (!function_exists('__pn_intelephense_hint_stub')) {
    function __pn_intelephense_hint_stub()
    {
        require_once __DIR__ . '/../../../core/base.php';
        require_once __DIR__ . '/../models/production_normModel.php';
    }
}

function construct()
{
    load_model('production_norm');
}

function pn_json($payload)
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Chốt quyền cho các endpoint AJAX. permission_guard() chỉ chặn TRANG (action có trong tbl_views), còn
 * permission_user_can_edit() lại trả true cho người CHƯA được gán view — nên phải tự kiểm cả hai ở đây,
 * không thì ai đăng nhập cũng đọc được giá mua và ghi được định mức.
 */
function pn_require_access($write = false)
{
    if (permission_is_admin(permission_current_user())) return;
    if (!pn_user_can_view()) {
        pn_json(['success' => false, 'message' => 'Bạn chưa được cấp quyền xem Định mức.']);
    }
    if ($write) {
        permission_require_can_edit('production_norm', 'production_norm', 'production_norm');
    }
}

/* ============================================================
 *  Page
 * ============================================================ */

function production_normAction()
{
    permission_ensure_static_views();
    pn_ensure_schema();
    load_view('production_norm', [
        'pn_products' => pn_list_products(),
        'pn_can_edit' => permission_user_can_edit('production_norm', 'production_norm', 'production_norm'),
        'pn_company'  => pn_company_header(),
        // Bản điện thoại có nút sang "Công thức sản xuất" của món đang xem: không vào được màn đó thì không hiện.
        'pn_formula_url' => pn_user_has_view('production_formula', 'production_formula', 'production_formula')
            ? '?mod=production_formula&controllers=production_formula&action=production_formula&pid=' : '',
    ]);
}

/* ============================================================
 *  AJAX
 * ============================================================ */

function get_normAction()
{
    pn_require_access();
    pn_ensure_schema();
    $detail = pn_get_detail((int) ($_POST['product_id'] ?? 0));
    if (!$detail) pn_json(['success' => false, 'message' => 'Không tìm thấy sản phẩm.']);
    pn_json(['success' => true, 'data' => $detail]);
}

/** Danh sách kèm giá vốn, cho bản điện thoại lấy số mới mà không phải tải lại trang. */
function list_productsAction()
{
    pn_require_access();
    pn_ensure_schema();
    pn_json(['success' => true, 'data' => pn_list_products()]);
}

function list_materialsAction()
{
    pn_require_access();
    pn_json(['success' => true, 'data' => pn_list_materials()]);
}

function save_normAction()
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        pn_json(['success' => false, 'message' => 'Yêu cầu không hợp lệ.']);
    }
    pn_require_access(true);
    pn_ensure_schema();

    $pid   = (int) ($_POST['product_id'] ?? 0);
    $items = json_decode((string) ($_POST['items'] ?? ''), true);
    if (!is_array($items)) pn_json(['success' => false, 'message' => 'Dữ liệu gửi lên không hợp lệ.']);

    $res = pn_save_norm($pid, $items, (string) ($_POST['version'] ?? ''));
    if (!$res['success']) pn_json($res);

    $row = pn_list_products($pid);
    pn_json(['success' => true, 'data' => pn_get_detail($pid), 'row' => $row[0] ?? null]);
}

/** Giá vốn theo danh sách sản phẩm — cho "Qui tắc giá" ở "Xuất kho bán hàng". */
function get_costsAction()
{
    if (!pn_user_can_price_rule()) {
        pn_json(['success' => false, 'message' => 'Bạn chưa được cấp quyền dùng Qui tắc giá.']);
    }
    pn_ensure_schema();
    $ids = json_decode((string) ($_POST['product_ids'] ?? ''), true);
    if (!is_array($ids) || count($ids) > 500) pn_json(['success' => false, 'message' => 'Dữ liệu gửi lên không hợp lệ.']);
    pn_json(['success' => true, 'data' => (object) pn_product_costs($ids)]);
}

function check_databaseAction()
{
    require_once __DIR__ . '/../../../libraries/check_database.php';
    cdb_handle_ajax();
}
