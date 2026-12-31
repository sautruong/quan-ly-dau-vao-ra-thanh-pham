<?php
// JSON_HEX_TAG: tên sản phẩm có "<" hay "</script>" cũng không phá được thẻ script.
$pn_json_flags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Định mức</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/photo_tools.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/production_norm/production_norm.css'); ?>">
</head>

<body>
    <div id="wrapper" class="has-sider">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>

        <div class="content pn-content">
            <div class="pn-toolbar">
                <label class="pn-search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="search" id="pn-search" placeholder="Tìm sản phẩm..." autocomplete="off">
                </label>
                <div class="pn-seg" id="pn-type" role="group" aria-label="Loại sản phẩm">
                    <button type="button" data-type="Sản xuất" class="active">Sản xuất</button>
                    <button type="button" data-type="Thương mại">Thương mại</button>
                    <button type="button" data-type="">Tất cả</button>
                </div>
                <select id="pn-category" class="pn-select" aria-label="Phân loại"></select>
                <?php if (permission_can_check_db('production_norm', 'production_norm', 'production_norm')): ?>
                    <button type="button" class="btn-check-db pn-btn"
                        data-tables="product_materials,material_information,raw_material_purchase_data,material_purchase_prices,branch_product_selling_prices,production_cost_settings,products,material_images">
                        <i class="fa-solid fa-database"></i> Check Database
                    </button>
                <?php endif; ?>
            </div>

            <div class="pn-tabs" id="pn-status"></div>

            <div class="pn-card">
                <table class="pn-table">
                    <thead>
                        <tr>
                            <th class="pn-c-stt">#</th>
                            <th>Tên sản phẩm</th>
                            <th class="pn-c-cat">Phân loại</th>
                            <th class="pn-c-unit">Đơn vị</th>
                            <th class="pn-c-count">Thành phần</th>
                            <th class="pn-c-cost" title="Σ(định mức × giá nguyên vật liệu) + CPSX, cho 1 đơn vị sản phẩm">Giá vốn hiện tại</th>
                            <th class="pn-c-state">Trạng thái</th>
                            <th class="pn-c-act">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody id="pn-rows"></tbody>
                </table>
                <div class="pn-empty" id="pn-empty" hidden>Không có sản phẩm phù hợp.</div>
            </div>
        </div>
    </div>

    <!-- Drawer xem / sửa: đặt NGOÀI #wrapper để giao diện tối đảo màu đúng như các modal khác. -->
    <div class="pn-modal" id="pn-modal" hidden>
        <div class="pn-dialog" role="dialog" aria-modal="true" aria-labelledby="pn-title">
            <div class="pn-head">
                <img class="pn-head-img" id="pn-head-img" alt="" hidden>
                <div class="pn-head-text">
                    <h2 id="pn-title">Định mức</h2>
                    <p id="pn-sub"></p>
                </div>
                <button type="button" class="pn-x pn-zoom" id="pn-zoom" title="Phóng to" aria-label="Phóng to"><i class="fa-solid fa-expand"></i></button>
                <button type="button" class="pn-x" id="pn-close" aria-label="Đóng">&times;</button>
            </div>
            <div class="pn-body" id="pn-body"></div>
            <div class="pn-sum" id="pn-sum" hidden></div>
            <div class="pn-foot" id="pn-foot"></div>
        </div>
    </div>

    <!-- Vùng dựng phiếu để chụp ảnh / in (nằm ngoài màn hình). -->
    <div id="pn-sheet-root" aria-hidden="true"></div>

    <script>
        window.PN_CONFIG = {
            baseUrl: '?mod=production_norm&controllers=production_norm&action=',
            canEdit: <?php echo $pn_can_edit ? 'true' : 'false'; ?>,
            formulaUrl: <?php echo json_encode($pn_formula_url, $pn_json_flags); ?>,
            products: <?php echo json_encode($pn_products, $pn_json_flags); ?>,
            company: <?php echo json_encode($pn_company, $pn_json_flags); ?>
        };
    </script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script src="<?php echo asset_ver('public/js/shared/photo_tools.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/production_norm/production_norm.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/check_database.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/mobile_app.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/mobile_receipt.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/admin_factory/catalog_mobile.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/production_norm/production_norm_mobile.js'); ?>"></script>
</body>

</html>
