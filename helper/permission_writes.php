<?php
/* =====================================================================
 *  LỆNH GHI (thêm, sửa, xóa) THUỘC MÀN NÀO  (bổ sung 30/12/2026)
 *
 *  Chủ chốt 30/12/2026: người CHƯA được cấp một màn thì không gửi được lệnh thêm, sửa, xóa của màn đó,
 *  vá một đợt cho mọi màn. Trước đây permission_guard() chỉ khóa TRANG; lệnh gửi ngầm (AJAX) thì cho qua hết,
 *  nên ai đăng nhập được mà biết đường gọi là ghi được.
 *
 *  Bảng dưới: module => [ 'màn, màn' => 'lệnh lệnh …' ].
 *    - Màn viết theo cột `action` của tbl_views; màn của module khác thì viết 'module/action'.
 *    - Người dùng có MỘT trong các màn ghi ở vế trái là gửi được lệnh. Mức "chỉ xem", "sửa trong ngày" vẫn do
 *      permission_require_can_edit…() trong từng lệnh xét tiếp, ở đây không đụng tới.
 *
 *  THÊM LỆNH GHI MỚI thì khai vào đây. Quên khai mà lệnh có gọi permission_require_can_edit() thì vẫn được chặn
 *  theo đúng màn mà lệnh đó kiểm (permission_write_default_guard); lệnh nào nhiều màn cùng gọi thì bắt buộc khai.
 *
 *  CỐ Ý KHÔNG CÓ TRONG BẢNG (đã tự kiểm quyền, hoặc phải mở):
 *    - auth, home, chat, push: của mọi người đã đăng nhập, dữ liệu theo từng người.
 *    - Lệnh chỉ quản trị mới gọi được: permission_require_admin(), permission_require_admin_or_deputy().
 *    - Kiểm theo từng bản ghi: office (tài liệu được chia sẻ), project_management (thành viên dự án), daily_events/wall_*
 *      (bài gắn thẻ mình), order_management/note_feedback_*, customer_orders, purchase_photos, cash_transactions pr_* /
 *      photos_* / exp_supplier_*, warehouse (wh_guard_json), file_management/add_from_chat, quick_add_product, quick_add_material.
 *    - Chạy tự động bằng tài khoản được ủy quyền, chưa chắc được cấp màn: report/auto_report_*.
 * ===================================================================== */

function permission_write_map()
{
    return [
        // Mẫu bút toán đi kèm phiếu: tám màn nhập liệu cùng dùng
        'accounting' => [
            'inventory_management/investment_products, inventory_management/other_receipt, inventory_management/sales_return_receipt,
             inventory_receiving/row_material_receiving, inventory_receiving/other_row_material_receiving,
             warehouse_outbound/sales_delivery_note, warehouse_outbound/other_warehouse_outbound,
             cash_transactions/cash_transactions' => 'save',
        ],
        'admin_factory' => [
            'manage_product_list'  => 'create_product update_product_field upload_product_image set_product_discontinued merge_product delete_product',
            'manage_material_list' => 'create_material update_material_field delete_material',
            'manage_supplier_list' => 'create_supplier update_supplier_field delete_supplier',
            'manage_customer_list' => 'create_customer update_customer_field delete_customer
                                       create_branch_customer update_branch_customer_field delete_branch_customer',
            'sales_orders'         => 'update_sales_order_weight',
            'purchase_order, sales_orders, supplier_payment_history' => 'receipt_invoice_upload receipt_invoice_delete',
        ],
        'cash_transactions' => [
            'cash_transactions' => 'record edit delete',
        ],
        'customer_packaging' => [
            'customer_packaging' => 'setup_add setup_delete confirm',
            // Nhập giá vốn sản xuất trừ bao bì của khách ngay lúc nhập
            'customer_packaging, inventory_management/investment_products' => 'entry_add',
        ],
        'daily_events' => [
            // Người được gắn thẻ mà chưa có màn chỉ xem và bình luận đúng bài đó, không đăng bài mới
            'daily_events' => 'wall_post_add
                               item_add item_update item_delete upload_images image_delete comment_add comment_delete share_add share_remove',
        ],
        'file_management' => [
            'file_manager' => 'create_folder rename_folder set_folder_color delete_folder upload upload_folder rename_file delete_file delete_files_bulk
                               move_file toggle_star make_copy reorder add_to_library
                               share_user share_respond revoke_share leave_share share_to_chat share_to_project',
        ],
        'hr' => [
            'list' => 'insert update delete save_contract_setting',
        ],
        'inventory_management' => [
            'dashboard, other_receipt'       => 'record_stock edit_batch_stock delete_batch_stock',
            'dashboard, investment_products' => 'remove_day_product',
            'investment_products'  => 'record_investment edit_investment_batch delete_investment_batch
                                       save_production_cost_rate remove_production_cost_from_product
                                       update_material_qty update_product_norm update_material_purchase_price',
            'sales_return_receipt' => 'record_sales_return edit_sales_return delete_sales_return_item delete_sales_return_batch handle_sales_return',
            // Xuất kho bán hàng là màn của module warehouse_outbound nhưng lệnh nằm ở đây
            'warehouse_outbound/sales_delivery_note' => 'record_sales_issue edit_sales_issue_batch delete_sales_issue_batch update_item_unit
                                                         save_print_setting delete_branch_pickup_reminder',
            'inventory_receiving/row_material_receiving' => 'upload_purchase_invoice',
        ],
        'inventory_receiving' => [
            'row_material_receiving'       => 'record_row_material edit_row_material delete_row_material
                                               update_material_price upload_purchase_invoice save_print_setting',
            'other_row_material_receiving' => 'record_other_row_material edit_other_row_material delete_other_row_material',
            'row_material_receiving, other_row_material_receiving' => 'update_material_unit',
        ],
        'office' => [
            'docs, sheets' => 'create',
        ],
        'order_coffee' => [
            'order_coffee' => 'save_order set_received delete_order update_supplier save_setting
                               save_recipe delete_recipe update_recipe_note
                               packaging_add packaging_confirm ledger_evidence_upload ledger_evidence_delete',
        ],
        'order_management' => [
            'branch_orders' => 'create_manual_order delete_order set_confirmed set_pickup set_picked set_lock update_quantities confirm_outbound
                                send_picking_slip sync_picking_slip restore_picking_item ajax_add_shortage_to_plan set_auto_delete_setting create_branch_customer',
            'picking_slip'  => 'slip_order_save',
        ],
        'order_material' => [
            'order_material' => 'save_order update_order set_received delete_order update_supplier save_setting
                                 hide_material unhide_material save_min_setting save_min_settings_bulk',
        ],
        'payroll' => [
            'timesheet' => 'set_timesheet_mark set_holiday_column off_reason_save off_reason_delete',
            'payslip'   => 'save_month save_setting save_position_allowance output_adjustment_save output_adjustment_delete
                            send_payslip_email send_payslip_web recall_payslip_web',
        ],
        'production_formula' => [
            'production_formula' => 'add_recipe_item update_quantity delete_item reorder save_note save_recipe
                                     save_batch save_batch_edit duplicate_batch delete_batch update_batch_note update_batch_output_qty update_batch_label
                                     add_batch_item update_batch_item update_batch_item_conversion reorder_batch_items delete_batch_item
                                     update_material rename_material_common upload_material_image delete_material_image save_share_setting',
        ],
        'production_label' => [
            'production_label' => 'save_hotline save_product_common_name',
        ],
        'production_norm' => [
            'production_norm' => 'save_norm',
        ],
        'production_staff' => [
            'plan_for_staff' => 'save_plan save_note delete_note plan_notify_changed save_share_setting
                                 ajax_add_plan_product ajax_update_plan_quantity ajax_update_plan_qc ajax_delete_plan_product
                                 ajax_add_task ajax_delete_task
                                 ajax_update_product_basic save_product_common_name save_material_common_name',
            'long_term_production_plan' => 'ltp_add_product ltp_add_task ltp_update_product ltp_update_task ltp_delete ltp_move_item ltp_task_reorder
                                            ltp_add_day ltp_add_day_first ltp_remove_day ltp_swap_days ltp_clear_completed
                                            ltp_backup_add ltp_backup_update ltp_backup_update_note ltp_backup_delete ltp_backup_reorder
                                            ltp_backup_to_day ltp_backup_set_ttl
                                            ltp_add_products ltp_move_items
                                            ltp_data ltp_catalog ltp_completed',      // dòng này là lệnh đọc, chỉ bản điện thoại của màn này gọi
            // Công bố kế hoạch dài ngày sang kế hoạch hằng ngày: bấm được ở cả hai màn
            'plan_for_staff, long_term_production_plan' => 'export_plan_by_date',
        ],
        'product_profile' => [
            // Trang chi tiết hồ sơ mở được từ cả Danh sách hồ sơ sản phẩm và Hồ sơ tiêu chuẩn
            'list, standard_dossier' => 'ready_add_product ready_edit_product delete_product update_pricing_policy
                                         ready_add_file ready_update_file delete_file ready_add_file_supplier ready_add_file_material
                                         ready_add_composition ajax_add_composition ajax_reorder_composition ajax_delete_composition
                                         ready_replace_composition_material ready_replace_composition_file delete_composition_file
                                         ajax_upload_composition_file ajax_rename_composition_file
                                         ready_add_material_invoice delete_material_invoice ajax_delete_material_invoice ajax_rename_material_invoice
                                         ajax_update_invoice_remind ajax_save_label_ingredients ajax_toggle_nutrition_fact_confirmed ajax_toggle_has_nutrition_fact
                                         ajax_update_product_basic ajax_update_product_image ajax_toggle_standard_set ajax_toggle_supplier_check_profile
                                         ajax_upload_product_file ajax_rename_product_file ajax_delete_product_file',
            'company_profile' => 'ajax_add_company_profile',
            'list, company_profile, standard_dossier' => 'ajax_delete_file',
        ],
        'project_management' => [
            'dashboard' => 'createProject',     // các lệnh khác xét theo thành viên của từng dự án
        ],
        // Điểm nhắc: nút trên đầu trang có quyền riêng, và ô nhắc nằm ngay trong màn tương ứng
        'reminder_points' => [
            'header_widget/reminder_points, inventory_management/investment_products' => 'rp_pre_input_save rp_pre_input_delete',
            'header_widget/reminder_points, production_staff/plan_for_staff'          => 'rp_pre_plan_add rp_pre_plan_update rp_pre_plan_delete',
            'header_widget/reminder_points, order_management/branch_orders'           => 'rp_pickup_branch_save rp_pickup_branch_update rp_pickup_branch_delete
                                                                                          rp_pickup_product_save rp_pickup_product_update rp_pickup_product_delete',
        ],
        'report' => [
            'finished_goods_inventory' => 'fgi_save_stock_adjustment fgi_save_display_order fgi_swap_display_order fgi_set_discontinued
                                           fgi_delete_product fgi_save_product_common_name',
            'material_inventory'       => 'mi_update_quantity mi_save_display_order mi_set_discontinued mi_delete_material',
            'daily_dashboard'          => 'daily_dashboard_save_settings daily_dashboard_save_month_overrides daily_dashboard_save_export_month_overrides
                                           daily_dashboard_save_fund_opening_balance daily_dashboard_save_logo_caption
                                           daily_dashboard_sw_hide daily_dashboard_sw_save_cover',
        ],
        'sample_label' => ['sample_label' => 'save_fixed_text'],
        'siro_label'   => ['siro_label'   => 'save_fixed_text'],
        'tea_label'    => ['tea_label'    => 'save_fixed_text'],
        'sell_factory' => [
            'order_factory, order_place, order_history' => 'save_order update_order delete_history delete_history_bulk note_feedback_reply
                                                            share_order_to_chat save_display_order save_hidden_cols set_branch zalo_greetings_save',
        ],
        'supplier_debt' => [
            'payment_history' => 'record edit delete upload_attachments save_supplier_address save_print_setting save_sign_setting',
        ],
        'tasks' => [
            'task_list' => 'groupCreate groupRename groupDelete groupClearDone groupsReorder itemCreate itemUpdate itemToggle itemDelete reorder',
        ],
        'tea_scent_group' => [
            'tea_scent_group' => 'group_add group_update_threshold group_delete setup_add setup_update_ratio setup_delete opening_set receipt_add',
        ],
        'warehouse_outbound' => [
            'other_warehouse_outbound' => 'record_other_outbound edit_other_outbound_batch delete_other_outbound_batch',
        ],
    ];
}

/** Các màn dùng lệnh này theo một bảng (bảng ghi hoặc bảng xem), dạng ['module/action', …]; mảng rỗng nếu lệnh không khai. Tên hàm PHP không phân biệt hoa thường nên so bằng chữ thường. */
function permission_map_screens(array $map, $module, $action)
{
    $module = strtolower((string) $module);
    $action = strtolower((string) $action);
    foreach ($map[$module] ?? [] as $screens => $commands) {
        if (!in_array($action, preg_split('/\s+/', strtolower($commands), -1, PREG_SPLIT_NO_EMPTY), true)) continue;
        return array_map(
            static fn($s) => strpos($s, '/') === false ? $module . '/' . $s : $s,
            preg_split('/[\s,]+/', strtolower($screens), -1, PREG_SPLIT_NO_EMPTY)
        );
    }
    return [];
}

/** Các màn được gửi lệnh ghi này. */
function permission_write_screens($module, $action)
{
    return permission_map_screens(permission_write_map(), $module, $action);
}

/**
 * Tên các màn mà người này PHẢI được cấp một màn thì mới gửi được lệnh; null = gửi được.
 * Màn chưa có trong tbl_views (chưa đăng ký) thì không xét: lúc đó trang của nó cũng đang mở cho mọi người.
 */
function permission_write_missing($user_id, array $screens)
{
    $where = [];
    foreach ($screens as $s) {
        [$m, $a] = explode('/', $s);
        $where[] = "(v.module = '" . escape_string($m) . "' AND v.action = '" . escape_string($a) . "')";
    }
    if (!$where) return null;
    $rows = db_fetch_array(
        "SELECT v.label, uv.view_id AS granted FROM tbl_views v
         LEFT JOIN tbl_user_views uv ON uv.view_id = v.id AND uv.user_id = " . (int) $user_id . "
         WHERE v.is_active = 1 AND (" . implode(' OR ', $where) . ") ORDER BY v.id"
    );
    $labels = [];
    foreach ($rows as $r) {
        if ($r['granted'] !== null) return null;
        $labels[] = $r['label'];
    }
    return $labels ?: null;
}

/** Trả lời "chưa được cấp màn" rồi dừng: mở như trang thì ra trang báo, gọi ngầm thì ra JSON (đủ các khóa mà các màn đang đọc). */
function permission_write_deny(array $labels, $viec = 'lưu')
{
    if (stripos((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'text/html') !== false) {
        permission_forbidden(implode('" hoặc "', $labels));
    }
    $msg = 'Bạn chưa được cấp màn "' . implode('" hoặc "', $labels) . '" nên không ' . $viec . ' được. Liên hệ quản trị viên để được cấp quyền.';
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'success' => false, 'message' => $msg, 'msg' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

/** permission_guard() gọi trước khi chạy lệnh: lệnh có trong bảng mà người này không có màn nào thì dừng. */
function permission_write_guard($user, $module, $action)
{
    $labels = permission_write_missing($user['id'] ?? 0, permission_write_screens($module, $action));
    if ($labels) permission_write_deny($labels);
}

/**
 * Lệnh ghi CHƯA khai trong bảng nhưng có gọi permission_require_can_edit(màn): vẫn phải được cấp đúng màn đó.
 * Lệnh đã khai thì bảng quyết (có lệnh nhiều màn cùng gọi mà bên trong chỉ kiểm "chỉ xem" của một màn).
 */
function permission_write_default_guard($module, $action)
{
    $user = permission_current_user();
    if (!$user || permission_is_admin($user) || permission_write_screens(get_module(), get_action())) return;
    $labels = permission_write_missing($user['id'], [strtolower($module . '/' . $action)]);
    if ($labels) permission_write_deny($labels);
}

/**
 * Lệnh ghi dùng chung cho nhiều màn mà không gắn với bản ghi nào (vd lưu mẫu bút toán): phải được SỬA ở ít nhất một trong các màn đó.
 * "Sửa trong ngày" tính là được, vì người đó vẫn lập phiếu hôm nay. Chỉ có mức "chỉ xem" ở mọi màn thì trả lời như permission_require_can_edit().
 */
function permission_write_require_edit_any($module, $action)
{
    $user = permission_current_user();
    if (permission_is_admin($user)) return;
    $where = [];
    foreach (permission_write_screens($module, $action) as $s) {
        [$m, $a] = explode('/', $s);
        $where[] = "(v.module = '" . escape_string($m) . "' AND v.action = '" . escape_string($a) . "')";
    }
    if (!$where) return;
    permission_ensure_edit_today_column();
    if (db_num_rows(
        "SELECT 1 FROM tbl_user_views uv JOIN tbl_views v ON v.id = uv.view_id AND v.is_active = 1
         WHERE uv.user_id = " . (int) ($user['id'] ?? 0) . " AND (uv.can_edit <> 0 OR uv.can_edit_today = 1)
           AND (" . implode(' OR ', $where) . ") LIMIT 1"
    ) > 0) return;
    $msg = 'Bạn chỉ có quyền xem, không thể ghi/sửa dữ liệu.';
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'success' => false, 'message' => $msg, 'msg' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}
