<?php
/* =====================================================================
 *  LƯỚI NÚT TRANG CHỦ — CHỈ HIỆN TRÊN MOBILE (≤768px)
 *  ---------------------------------------------------------------------
 *  Thay cho thanh menu cha ngang của header-home.php (CSS ẩn thanh đó trên mobile):
 *  mỗi NHÓM menu = 1 khối có tiêu đề; mỗi VIEW = 1 nút gồm icon + tên ở dưới.
 *  Bấm nút = vào thẳng view (không qua menu con).
 *  - ≤ 4 nút : 1 hàng.
 *  - 5–8 nút : 2 hàng × 4 cột, vừa khít, không cuộn.
 *  - > 8 nút : 2 hàng, cuộn NGANG (vuốt) + mũi tên bên phải để biết còn nút khác.
 *  Cần $menu_groups (đã áp thứ tự đã lưu) — truyền từ modules/home/views/index.php.
 *  Desktop: khối này display:none (header_home.css) nên giao diện cũ giữ nguyên.
 * ===================================================================== */

if (!function_exists('home_launcher_view_icon')) {
    /**
     * Icon (Font Awesome 6 Free, solid) cho từng view, khoá "module.action".
     * View mới chưa có trong bảng sẽ lấy icon của NHÓM, rồi đến icon mặc định.
     */
    function home_launcher_view_icon($module, $action, $group = '')
    {
        static $view = [
            // ADMIN - NHÀ MÁY (hiển thị "Dữ liệu nhà máy")
            'admin_factory.manage_product_list'                => 'box-open',
            'admin_factory.manage_material_list'               => 'boxes-stacked',
            'admin_factory.manage_supplier_list'               => 'truck-field',
            'admin_factory.manage_customer_list'               => 'address-book',
            'admin_factory.manage_user_list'                   => 'users-gear',
            'admin_factory.manage_permissions'                 => 'user-shield',
            'admin_factory.purchase_order'                     => 'file-invoice',
            'admin_factory.sales_orders'                       => 'file-invoice-dollar',
            'admin_factory.finished_product_production_data'   => 'cubes',
            'admin_factory.purchased_finished_product_data'    => 'cart-flatbed',
            'admin_factory.raw_material_purchase_data'         => 'basket-shopping',
            'admin_factory.raw_material_production_issue_data' => 'dolly',
            'admin_factory.sale_inventory_issue_data'          => 'truck-ramp-box',
            'admin_factory.accounting_data'                    => 'calculator',
            'admin_factory.cash_transactions_data'             => 'money-bill-transfer',
            'admin_factory.supplier_payment_history'           => 'clock-rotate-left',
            // Bán hàng - nhà máy
            'sell_factory.order_factory'                       => 'warehouse',
            'sell_factory.order_place'                         => 'cart-shopping',
            'sell_factory.production_forecast'                 => 'calendar-days',
            'sell_factory.order_history'                       => 'clock-rotate-left',
            // Báo cáo / tồn kho
            'report.factory_events'                            => 'calendar-check',
            'report.daily_dashboard'                           => 'chart-line',
            'report.category_analysis'                         => 'chart-pie',
            'report.auto_report_admin'                         => 'paper-plane',
            'report.finished_goods_inventory'                  => 'boxes-packing',
            'report.material_inventory'                        => 'boxes-stacked',
            'report.stock_at_point'                            => 'clock',
            // Biểu mẫu QL VSATTP
            'vsattp.material_receiving'                        => 'clipboard-check',
            'vsattp.production_log'                            => 'book',
            'vsattp.process_control'                           => 'list-check',
            'vsattp.finished_goods_ledger'                     => 'book-open',
            'vsattp.sanitation_log'                            => 'broom',
            'vsattp.health_training_log'                       => 'heart-pulse',
            'vsattp.traceability'                              => 'route',
            'vsattp.product_stock'                             => 'boxes-packing',
            'vsattp.material_stock'                            => 'boxes-stacked',
            // Công nợ / thu chi
            'supplier_debt.payment_history'                    => 'hand-holding-dollar',
            'cash_transactions.cash_transactions'              => 'money-bill-trend-up',
            'cash_transactions.purchase_request'               => 'basket-shopping',
            // Hồ sơ sản phẩm
            'product_profile.list'                             => 'folder-open',
            'product_profile.company_profile'                  => 'building',
            'product_profile.standard_dossier'                 => 'certificate',
            // Kế toán / kho / lương / nhân sự
            'accounting_factory.material_flow'                 => 'timeline',
            'accounting_factory.product_flow'                  => 'diagram-project',
            'warehouse.picking_task'                           => 'dolly',
            'payroll.timesheet'                                => 'user-clock',
            'payroll.payslip'                                  => 'money-check-dollar',
            'payroll.my_payslip'                               => 'wallet',
            'hr.list'                                          => 'users',
            // Nhập kho / xuất kho
            'inventory_management.dashboard'                   => 'boxes-packing',
            'inventory_management.investment_products'         => 'coins',
            'inventory_management.other_receipt'               => 'box-open',
            'inventory_management.sales_return_receipt'        => 'rotate-left',
            'inventory_receiving.other_row_material_receiving' => 'truck-ramp-box',
            'inventory_receiving.row_material_receiving'       => 'cart-flatbed',
            'inventory_receiving.price_change_check'           => 'chart-line',
            'purchase_photos.purchase_photos'                  => 'images',
            'warehouse_outbound.other_warehouse_outbound'      => 'truck-fast',
            'warehouse_outbound.sales_delivery_note'           => 'truck-fast',
            // Đơn hàng
            'customer_orders.orders'                           => 'file-invoice',
            'order_management.branch_orders'                   => 'clipboard-check',
            'order_management.picking_slip'                    => 'dolly',
            // Sản xuất
            'production_staff.plan_for_staff'                  => 'clipboard-list',
            'production_staff.long_term_production_plan'       => 'calendar-days',
            'production_formula.production_formula'            => 'flask',
            'production_norm.production_norm'                  => 'scale-balanced',
            'order_material.order_material'                    => 'cart-shopping',
            'order_coffee.order_coffee'                        => 'mug-hot',
            'production_label.production_label'                => 'tags',
            'tea_label.tea_label'                              => 'leaf',
            'coffee_date_label.coffee_date_label'              => 'mug-saucer',
            'sample_label.sample_label'                        => 'vial',
            'siro_label.siro_label'                            => 'bottle-droplet',
            'customer_packaging.customer_packaging'            => 'box',
            'tea_scent_group.tea_scent_group'                  => 'spa',
            // Tiện ích / văn phòng
            'file_management.file_manager'                     => 'folder-tree',
            'project_management.dashboard'                     => 'bars-progress',
            'daily_events.daily_events'                        => 'comments',
            'tasks.task_list'                                  => 'list-check',
            'office.docs'                                      => 'file-lines',
            'office.sheets'                                    => 'file-excel',
        ];
        static $group_icon = [
            'NHẬP KHO'                => 'truck-ramp-box',
            'NHẬP NGUYÊN VẬT LIỆU'    => 'boxes-stacked',
            'XUẤT KHO'                => 'truck-fast',
            'SẢN XUẤT'                => 'industry',
            'THU CHI'                 => 'money-bill-trend-up',
            'CÔNG NỢ'                 => 'file-invoice-dollar',
            'BÁO CÁO'                 => 'chart-column',
            'TỒN KHO'                 => 'boxes-packing',
            'BÁN HÀNG - NHÀ MÁY'      => 'cart-shopping',
            'KHO SẢN PHẨM'            => 'warehouse',
            'NHÂN SỰ'                 => 'users',
            'HỒ SƠ SẢN PHẨM'          => 'folder-open',
            'ADMIN - NHÀ MÁY'         => 'screwdriver-wrench',
            'BIỂU MẪU QL VSATTP'      => 'clipboard-list',
            'KẾ TOÁN - NHÀ MÁY'       => 'calculator',
            'QUẢN TRỊ HỆ THỐNG'       => 'user-shield',
            'ĐƠN ĐẶT HÀNG'            => 'clipboard-check',
            'QUẢN LÝ ĐƠN HÀNG'        => 'file-invoice',
            'KHO'                     => 'dolly',
            'VĂN PHÒNG'               => 'briefcase',
            'LƯƠNG'                   => 'money-check-dollar',
            'Tiện ích'                => 'toolbox',
        ];
        $key = (string) $module . '.' . (string) $action;
        if (isset($view[$key]))        return $view[$key];
        if (isset($group_icon[$group])) return $group_icon[$group];
        return 'table-cells-large';
    }
}

$__hl_groups = isset($menu_groups) && is_array($menu_groups) ? $menu_groups : [];
$__hl_has    = false;
foreach ($__hl_groups as $__items) { if (!empty($__items)) { $__hl_has = true; break; } }
if (!$__hl_has) { return; }
?>
<main class="hm-launcher" id="home-m-launcher" aria-label="Chức năng">
    <?php foreach ($__hl_groups as $gkey => $items):
        if (empty($items)) continue;
        $n     = count($items);
        // Số hàng / số cột theo số nút (xem mô tả đầu file).
        if ($n <= 4)      { $rows = 1; $cols = 4; $scroll = false; }
        elseif ($n <= 8)  { $rows = 2; $cols = 4; $scroll = false; }
        else              { $rows = 2; $cols = (int) ceil($n / 2); $scroll = true; }
        $gdisplay = function_exists('permission_group_display_label') ? permission_group_display_label($gkey) : $gkey;
        $gtitle   = htmlspecialchars(mb_strtoupper((string) $gdisplay, 'UTF-8'), ENT_QUOTES, 'UTF-8');
    ?>
        <section class="hm-sec">
            <h2 class="hm-sec-title"><span><?php echo $gtitle; ?></span></h2>
            <div class="hm-scroll-wrap">
                <div class="hm-scroller<?php echo $scroll ? ' is-scroll' : ''; ?>" style="--hm-cols:<?php echo (int) $cols; ?>;">
                    <?php foreach ($items as $v):
                        $label = htmlspecialchars((string) ($v['label'] ?? ''), ENT_QUOTES, 'UTF-8');
                        $url   = htmlspecialchars(home_nav_view_url($v), ENT_QUOTES, 'UTF-8');
                        $icon  = home_launcher_view_icon($v['module'] ?? '', $v['action'] ?? '', (string) $gkey);
                    ?>
                        <a class="hm-item" href="<?php echo $url; ?>">
                            <span class="hm-ic"><i class="fa-solid fa-<?php echo htmlspecialchars($icon, ENT_QUOTES, 'UTF-8'); ?>"></i></span>
                            <span class="hm-lb"><?php echo $label; ?></span>
                        </a>
                    <?php endforeach; ?>
                </div>
                <?php if ($scroll): ?>
                    <button type="button" class="hm-arrow hm-arrow-prev" aria-label="Xem các nút phía trước" hidden>
                        <i class="fa-solid fa-chevron-left"></i>
                    </button>
                    <button type="button" class="hm-arrow hm-arrow-next" aria-label="Xem thêm các nút bên phải">
                        <i class="fa-solid fa-chevron-right"></i>
                    </button>
                <?php endif; ?>
            </div>
        </section>
    <?php endforeach; ?>
</main>
