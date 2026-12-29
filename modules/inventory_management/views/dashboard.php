<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Nhập kho</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/dashboard.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/activity_log.css'); ?>">

    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/datetime_picker.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/history_filter.css'); ?>">
</head>

<body>
    <div id="wrapper">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>
        <div class="header" style="display:none" aria-hidden="true">
            <input type="checkbox" id="menu-toggle" class="menu-toggle">
            <div class="wp-logo-title">
                <div class="logo">
                    <a href="?mod=home">
                        <img src="public/images/logo/logo_vat_png.png" alt="" style="width:40px">
                    </a>
                </div>
                <div class="title">
                    <h1>NHẬP KHO</h1>
                </div>
                <label for="menu-toggle" class="menu-toggle-btn" aria-label="Mở menu">
                    <i class="fa-solid fa-bars"></i>
                </label>
            </div>
            <nav>
                <ul class="main-tab">
                    <li class="tab-item active">
                        <a href="<?php echo nav_url('inventory_management', 'inventory_management', 'dashboard'); ?>">Nhập thành phẩm sản xuất</a>
                    </li>
                    <li class="tab-item">
                        <a href="<?php echo nav_url('inventory_management', 'inventory_management', 'investment_products'); ?>">Nhập giá vốn sản xuất</a>
                    </li>
                    <li class="tab-item">
                        <a href="<?php echo nav_url('inventory_management', 'inventory_management', 'other_receipt'); ?>">Nhập kho khác</a>
                    </li>
                    <li class="tab-item">
                        <a href="<?php echo nav_url('inventory_management', 'inventory_management', 'sales_return_receipt'); ?>">Nhập hàng bán trả lại</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=inventory_receiving&controllers=inventory_receiving&action=row_material_receiving">Nhập mua hàng hóa</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=inventory_receiving&controllers=inventory_receiving&action=other_row_material_receiving">Nhập NVL (khác)</a>
                    </li>

                </ul>
            </nav>
            <?php if (permission_can_check_db('inventory_management', 'inventory_management', 'dashboard')): ?>
            <div class="cdb-actions">
                <button type="button" class="btn-check-db"
                    data-tables="finished_product_production_data,production_receipts,production_materials,production_costs_daily,finished_goods_inventory,products">
                    <i class="fa-solid fa-database"></i> Check Database
                </button>
            </div>
            <?php endif; ?>
        </div>
        <div class="content">
            <div class="wp-toolbar">
                <div class="wp-search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" id="search-product" name="search-product" placeholder="Tìm kiếm sản phẩm..." autocomplete="off">
                    <button type="button" class="search-clear" id="search-clear" title="Xóa" style="display:none">×</button>
                    <button type="button" class="search-arrow" id="search-arrow" title="Xem danh sách hôm nay">
                        <i class="fa-solid fa-chevron-down"></i>
                    </button>
                    <ul class="search-dropdown" id="search-dropdown"></ul>
                </div>
                <!-- Input ngày giờ ghi -->
                <div class="wp-date-picker">
                    <label for="record-datetime">Ngày giờ ghi</label>
                    <input type="datetime-local" id="record-datetime" class="js-green-datetime js-green-datetime-highlight" step="1">
                </div>
            </div>

            <div class="edit-batch-banner" id="edit-batch-banner" style="display:none;">
                <span>Đang sửa nhóm: <strong id="edit-batch-label"></strong></span>
                <a href="#" id="cancel-edit-batch">Hủy</a>
            </div>

            <ul class="list-product" id="list-product"></ul>

            <div class="wp-button">
                <div class="btn-record" id="btn-record">
                    <p>Ghi</p>
                </div>
                <div class="btn-edit" id="btn-edit">
                    <p>Sửa</p>
                </div>
            </div>
            <div class="line"></div>
            <div class="history-bar">
                <div class="history">
                    <p><span class="history-icon"><i class="fa-solid fa-clock-rotate-left"></i></span>Lịch sử</p>
                    <button type="button" class="act-log-btn" id="act-log-open" aria-haspopup="dialog" aria-controls="actlog" aria-label="Nhật ký chi tiết" title="Nhật ký chi tiết">
                        <span class="act-log-ico"><i class="fa-solid fa-list-check"></i></span><span>Nhật ký</span>
                    </button>
                </div>
                <div class="history-filter" id="history-filter">
                <div class="hf-group hf-daterange">
                    <span class="hf-cal-icon"><i class="fa-regular fa-calendar-days"></i></span>
                    <label for="hf-date-from">Từ ngày</label>
                    <input type="date" id="hf-date-from" class="hf-date">
                    <span class="hf-arrow"><i class="fa-solid fa-arrow-right-long"></i></span>
                    <label for="hf-date-to">đến ngày</label>
                    <input type="date" id="hf-date-to" class="hf-date">
                </div>
                <div class="hf-group hf-rows">
                    <label for="hf-page-size">Số dòng</label>
                    <select id="hf-page-size" class="hf-select">
                        <option value="10">10</option>
                        <option value="20">20</option>
                        <option value="50">50</option>
                        <option value="100">100</option>
                    </select>
                </div>
                <span class="hf-count" id="hf-count"></span>
                <button type="button" class="hf-reset" id="hf-reset" title="Bỏ tất cả bộ lọc">
                    <i class="fa-solid fa-rotate-left"></i> Bỏ lọc
                </button>
                </div>
            </div>
            <table class="history-table" id="history-table">
                <thead>
                    <tr>
                        <td>Ngày</td>
                        <td>
                            <div class="th-filterable">
                                <span>Diễn giải</span>
                                <button type="button" class="th-filter-btn" id="hf-keyword-btn" title="Lọc theo sản phẩm đã nhập">
                                    <i class="fa-solid fa-filter"></i>
                                </button>
                                <div class="th-filter-pop" id="hf-keyword-pop">
                                    <input type="text" id="hf-keyword" placeholder="Lọc sản phẩm đã nhập..." autocomplete="off">
                                </div>
                            </div>
                        </td>
                        <td>Thao tác</td>
                    </tr>
                </thead>
                <tbody id="history-tbody"></tbody>
            </table>
            <div class="history-pagination" id="history-pagination"></div>
        </div>

    </div>
    <!-- NHẬT KÝ CHI TIẾT: màn toàn màn hình, ✕ ở góc trên trái để đóng -->
    <div class="actlog" id="actlog" role="dialog" aria-modal="true" aria-label="Nhật ký chi tiết" tabindex="-1" hidden>
        <div class="actlog-top">
            <button type="button" class="actlog-close" id="actlog-close" aria-label="Đóng nhật ký">
                <i class="fa-solid fa-xmark"></i>
            </button>
            <div class="actlog-title">
                <strong>Nhật ký chi tiết</strong>
                <small>Nhập sản lượng sản xuất</small>
            </div>
            <button type="button" class="actlog-refresh" id="actlog-refresh" aria-label="Tải lại" title="Tải lại">
                <i class="fa-solid fa-arrows-rotate"></i>
            </button>
        </div>
        <div class="actlog-filters" role="group" aria-label="Lọc theo hoạt động">
            <button type="button" class="actlog-chip" data-act="" aria-pressed="true">Tất cả</button>
            <button type="button" class="actlog-chip" data-act="create" aria-pressed="false">Thêm</button>
            <button type="button" class="actlog-chip" data-act="edit" aria-pressed="false">Sửa</button>
            <button type="button" class="actlog-chip" data-act="delete" aria-pressed="false">Xoá</button>
        </div>
        <div class="actlog-body">
            <div class="actlog-inner">
                <div id="actlog-list"></div>
            </div>
        </div>
        <nav class="actlog-foot" id="actlog-pager" aria-label="Phân trang nhật ký" hidden>
            <div class="actlog-pg-info" id="actlog-pg-info"></div>
            <div class="actlog-pg-btns" id="actlog-pg-btns"></div>
        </nav>
    </div>
    <script>
        window.INVENTORY_CONFIG = {
            baseUrl: '?mod=inventory_management&controllers=inventory_management&action='
        };
        window.INVENTORY_DATA = {
            planDate: <?php echo json_encode($plan_date ?? date('d/m/Y')); ?>,
            history: <?php echo json_encode($history ?? [], JSON_UNESCAPED_UNICODE); ?>,
            typeImport: <?php echo json_encode($type_import ?? 'fg_receipt_production'); ?>
        };
    </script>
    <script src="<?php echo asset_ver('public/js/inventory_management/dashboard.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/inventory_management/activity_log.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/check_database.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/datetime_picker.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
</body>

</html>