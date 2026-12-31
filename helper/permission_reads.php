<?php
/* =====================================================================
 *  LỆNH XEM THUỘC MÀN NÀO  (bổ sung 30/12/2026, cặp với permission_writes.php)
 *
 *  Người CHƯA được cấp một màn thì không lấy được số liệu của màn đó bằng cách gõ thẳng địa chỉ lệnh.
 *  permission_guard() mục 6 chỉ khóa TRANG có trong tbl_views; lệnh lấy dữ liệu ngầm và các trang con
 *  không có trong tbl_views trước đây cho qua hết.
 *
 *  Bảng cùng khuôn với permission_write_map(): module => [ 'màn, màn' => 'lệnh lệnh …' ], người dùng có MỘT trong
 *  các màn ở vế trái là xem được. Quản trị không bị xét.
 *
 *  THÊM LỆNH LẤY DỮ LIỆU MỚI thì khai vào đây; màn khác cũng gọi lệnh đó thì ghi đủ các màn, thiếu là màn kia bị chặn nhầm.
 *
 *  CỐ Ý KHÔNG CÓ TRONG BẢNG (đã tự kiểm quyền, hoặc phải mở):
 *    - auth, home, chat, push: của mọi người đã đăng nhập, dữ liệu theo từng người.
 *    - check_database của mọi module: permission_can_check_db_in_module().
 *    - Kiểm theo từng bản ghi hoặc từng người: file_management, office, tasks, project_management, daily_events/wall_* và
 *      search_users (người chỉ được gắn thẻ vẫn đọc đúng bài đó), order_management/orders_list, note_feedback_*,
 *      report/auto_report_mine, payroll/my_payslip.
 *    - Tự kiểm màn trong lệnh: customer_orders, purchase_photos, production_norm, warehouse (wh_guard_json),
 *      cash_transactions pr_* / photos_list / exp_suppliers, production_formula phone_*, inventory_management/activity_log,
 *      report/daily_dashboard_* (rp_dd_require_access).
 *    - Khai ở bảng lệnh ghi: production_staff ltp_data, ltp_catalog, ltp_completed.
 * ===================================================================== */

function permission_read_map()
{
    return [
        // Danh sách mẫu bút toán: cùng tám màn với lệnh lưu mẫu
        'accounting' => [
            'inventory_management/investment_products, inventory_management/other_receipt, inventory_management/sales_return_receipt,
             inventory_receiving/row_material_receiving, inventory_receiving/other_row_material_receiving,
             warehouse_outbound/sales_delivery_note, warehouse_outbound/other_warehouse_outbound,
             cash_transactions/cash_transactions' => 'list_names',
        ],
        'accounting_factory' => [
            'material_flow, product_flow' => 'search_item',
            'material_flow' => 'material_flow_data',
            'product_flow'  => 'product_flow_data',
        ],
        'admin_factory' => [
            'manage_material_list' => 'search_suppliers',
            'purchase_order'       => 'purchase_value_detail',
            'sales_orders'         => 'sales_value_detail',
            'purchase_order, sales_orders, supplier_payment_history' => 'receipt_invoice_list',
            'purchase_order, sales_orders, supplier_payment_history, finished_product_production_data, purchased_finished_product_data,
             raw_material_purchase_data, raw_material_production_issue_data, sale_inventory_issue_data' => 'data_filter_search',
        ],
        'cash_transactions' => [
            'cash_transactions' => 'recent_journal journal_entries journal_name_options get_history get_transaction',
        ],
        'customer_packaging' => [
            'customer_packaging' => 'search_products customer_suggest packaging_suggest setup_list ledger_book',
        ],
        'daily_events' => [
            // Bản cũ của màn Thảo luận, nay không trang nào gọi
            'daily_events' => 'item_list search_products',
        ],
        'hr' => [
            // Các trang con của Danh sách nhân sự, không có trong tbl_views
            'list' => 'dashboard organization create_contract process_list_hr edit add',
        ],
        'inventory_management' => [
            'dashboard' => 'get_all_products',
            'dashboard, other_receipt' => 'check_duplicates',
            'dashboard, other_receipt, sales_return_receipt' => 'search_product get_product',
            'investment_products' => 'get_history get_production_cost_rate get_investment_items_for_date get_similar_production_materials
                                      search_materials compute_material_issue_cost check_investment_duplicates get_investment_batch_detail',
            'sales_return_receipt' => 'get_customer get_sales_return_batch',
            'sales_return_receipt, warehouse_outbound/sales_delivery_note' => 'search_customer',
            // Xuất kho bán hàng là màn của module warehouse_outbound nhưng lệnh nằm ở đây; sales_issue là địa chỉ cũ của chính trang đó
            'warehouse_outbound/sales_delivery_note' => 'sales_issue get_customer_full get_branch_pickup_reminders get_current_stock get_all_customers
                                                         compute_sales_cogs explain_sales_cogs search_product_or_material get_item_defaults
                                                         get_sales_issue_batch',
        ],
        'inventory_receiving' => [
            'row_material_receiving'       => 'list_purchase_invoices analysis_row_material search_suppliers get_batch get_history',
            'other_row_material_receiving' => 'search_materials get_material_info get_other_batch get_other_history compute_other_je_amount',
            'price_change_check'           => 'pcc_check_product pcc_check_material pcc_price_history',
            'row_material_receiving, price_change_check' => 'search_items get_item_info',
            // Bảng biến động giá trong BC sản xuất trong ngày cũng mở hai khung này
            'row_material_receiving, price_change_check, report/daily_dashboard' => 'ajax_material_cost_impact ajax_product_cost_breakdown',
        ],
        'order_coffee' => [
            'order_coffee' => 'search_suppliers search_products search_materials search_packaging supplier_info list_recipes list_orders order_detail
                               packaging_book packaging_milestones packaging_report',
        ],
        'order_management' => [
            'branch_orders' => 'check_shortage_recipe new_order_stock new_order_stock_out picking_slip_review',
            'picking_slip'  => 'slip_order_list order_prefill',
            'branch_orders, picking_slip' => 'search_product_slip product_slip_info',
        ],
        'order_material' => [
            'order_material' => 'search_suppliers supplier_info supplier_materials hidden_materials material_analysis check_order_saved list_orders order_detail',
        ],
        'payroll' => [
            // Cả module còn một lớp nữa là py_access_guard()
            'timesheet' => 'timesheet_grid off_reasons_list',
            'payslip'   => 'monthly_info output_by_product output_adjustments_list payslip_data list_position_allowances check_already_saved
                            load_history_month saved_months web_status',
        ],
        'product_profile' => [
            // Trang chi tiết hồ sơ và các trang con mở được từ cả Danh sách hồ sơ sản phẩm và Hồ sơ tiêu chuẩn
            'list, standard_dossier' => 'product_detail add_product edit_product add_file update_file add_file_supplier add_file_material
                                         replace_composition_file process_table_price search_products_for_detail
                                         download_file download_material_invoice
                                         ajax_missing_docs_standard ajax_all_files_standard ajax_standard_products_using_material
                                         ajax_file_frequency ajax_label_ingredients ajax_dossier_manifest ajax_list_suppliers_check_profile',
            'list, company_profile, standard_dossier' => 'dashboard search_material download_composition_file',
        ],
        'production_formula' => [
            'production_formula' => 'search_products get_recipe list_batches get_batch search_materials material_stock_search product_stock_search
                                     get_material_info list_material_images list_recipe_images_gallery',
        ],
        'production_label' => [
            'production_label' => 'search_products get_sample_label_data get_outer_label_data',
        ],
        'production_staff' => [
            'plan_for_staff' => 'plan_history_dates search_material formula_image_get material_check_get',
            'long_term_production_plan' => 'ltp_material_stock_search ltp_product_stock_search get_product_data',
            'plan_for_staff, long_term_production_plan' => 'search_product',
        ],
        // Điểm nhắc: nút trên đầu trang có quyền riêng, và ô nhắc nằm ngay trong màn tương ứng
        'reminder_points' => [
            'header_widget/reminder_points, inventory_management/investment_products' => 'rp_pre_input_list',
            'header_widget/reminder_points, production_staff/plan_for_staff'          => 'rp_pre_plan_list',
            'header_widget/reminder_points, order_management/branch_orders'           => 'rp_search_customer rp_pickup_branch_list rp_pickup_product_list',
            'header_widget/reminder_points, inventory_management/investment_products, production_staff/plan_for_staff,
             order_management/branch_orders' => 'rp_search_product',
        ],
        'report' => [
            'finished_goods_inventory' => 'fgi_stock_adjust_list fgi_display_order_list fgi_long_unsold fgi_discontinued_list fgi_product_analysis',
            'material_inventory'       => 'mi_material_analysis mi_display_order_list mi_long_unused mi_discontinued_list',
            'stock_at_point'           => 'stock_at_point_data',
            'factory_events'           => 'fev_range fev_payment_attachments fev_sales_invoices fev_sales_export_invoices',
            // Ô tìm và danh sách phiếu theo ngày dùng chung với BC sản xuất trong ngày
            'factory_events, daily_dashboard' => 'fev_search_suppliers fev_search_materials fev_search_customers fev_search_products fev_search_goods
                                                  fev_invoices_by_supplier_date fev_invoices_by_customer_date',
        ],
        'sample_label' => ['sample_label' => 'search_product'],
        'sell_factory' => [
            'order_factory, order_place, order_history' => 'chat_contacts display_order_list order_inventory_check product_detail material_order_info
                                                            product_order_info search_customer search_product search_out_of_stock
                                                            history history_detail order_statuses recent_quantities',
        ],
        'supplier_debt' => [
            'payment_history' => 'search_suppliers get_supplier get_history get_payment list_attachments get_supplier_purchases',
        ],
        'tea_label' => ['tea_label' => 'search_materials search_suppliers'],
        'tea_scent_group' => [
            'tea_scent_group' => 'search_materials search_products material_products group_list group_detail',
        ],
        'vsattp' => [
            'material_receiving'    => 'search_materials material_receiving_data',
            'production_log'        => 'production_log_data',
            'process_control'       => 'process_control_data',
            'finished_goods_ledger' => 'finished_goods_ledger_data',
            'sanitation_log'        => 'sanitation_log_data',
            'traceability'          => 'traceability_data',
            'product_stock'         => 'product_stock_data',
            'material_stock'        => 'material_stock_data',
            // Tám bảng cùng dùng một ô tìm sản phẩm
            'production_log, process_control, finished_goods_ledger, sanitation_log, health_training_log, traceability, product_stock, material_stock' => 'search_products',
        ],
        'warehouse_outbound' => [
            'other_warehouse_outbound' => 'search_product_or_material get_item_defaults',
        ],
    ];
}

/** permission_guard() gọi trước khi chạy lệnh: lệnh xem có trong bảng mà người này không có màn nào thì dừng. */
function permission_read_guard($user, $module, $action)
{
    $labels = permission_write_missing($user['id'] ?? 0, permission_map_screens(permission_read_map(), $module, $action));
    if ($labels) permission_write_deny($labels, 'xem');
}
