<?php
defined('APPPATH') OR exit('Không được quyền truy cập phần này');
/** @var array $payload */
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Phân tích danh mục sản phẩm</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/report/category_analysis.css'); ?>">
</head>

<body>
    <div id="wrapper" class="has-sider">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>

        <div class="content cta-page" id="cta-page">
            <div class="cta-filters">
                <div class="cta-seg" id="cta-gran" role="group" aria-label="Mốc thời gian">
                    <button type="button" data-v="week">Tuần</button>
                    <button type="button" data-v="month">Tháng</button>
                    <button type="button" data-v="quarter">Quý</button>
                    <button type="button" data-v="half">Nửa năm</button>
                </div>
                <div class="cta-period">
                    <button type="button" id="cta-prev" aria-label="Kỳ trước"><i class="fa-solid fa-chevron-left"></i></button>
                    <select id="cta-period" aria-label="Chọn kỳ"></select>
                    <button type="button" id="cta-next" aria-label="Kỳ sau"><i class="fa-solid fa-chevron-right"></i></button>
                </div>
                <div class="cta-seg" id="cta-metric" role="group" aria-label="Chỉ số">
                    <button type="button" data-v="amount">Giá trị</button>
                    <button type="button" data-v="qty">Số lượng</button>
                </div>
                <div class="cta-chips" id="cta-cats" role="group" aria-label="Nhóm sản phẩm"></div>
            </div>

            <div class="cta-tiles" id="cta-tiles"></div>

            <section class="cta-card">
                <div class="cta-head">
                    <div>
                        <h2 id="cta-line-title"></h2>
                        <p id="cta-line-sub"></p>
                    </div>
                    <div class="cta-seg cta-seg-sm" id="cta-mode" role="group" aria-label="Cách xem đường">
                        <button type="button" data-v="across">Qua các kỳ</button>
                        <button type="button" data-v="inside">Trong kỳ</button>
                    </div>
                </div>
                <div class="cta-line-box"><canvas id="cta-line" role="img" aria-label="Biểu đồ đường theo nhóm sản phẩm"></canvas></div>
                <div class="cta-legend" id="cta-line-legend"></div>
            </section>

            <div class="cta-grid2">
                <section class="cta-card">
                    <div class="cta-head"><div><h2>Tỷ trọng theo nhóm</h2><p data-period></p></div></div>
                    <div class="cta-donut">
                        <div class="cta-donut-box"><canvas id="cta-donut-cat" role="img" aria-label="Tỷ trọng theo nhóm sản phẩm"></canvas></div>
                        <ul class="cta-dl" id="cta-donut-cat-legend"></ul>
                    </div>
                </section>
                <section class="cta-card">
                    <div class="cta-head"><div><h2>Tỷ trọng theo khách hàng</h2><p data-scope></p></div></div>
                    <div class="cta-donut">
                        <div class="cta-donut-box"><canvas id="cta-donut-cus" role="img" aria-label="Tỷ trọng theo khách hàng"></canvas></div>
                        <ul class="cta-dl" id="cta-donut-cus-legend"></ul>
                    </div>
                </section>
            </div>

            <section class="cta-card">
                <div class="cta-head"><div><h2>Điểm cần chú ý</h2><p>Tính theo giá trị, <span data-period></span></p></div></div>
                <ul class="cta-notes" id="cta-notes"></ul>
            </section>

            <section class="cta-card">
                <div class="cta-head"><div><h2>Đánh giá từng nhóm</h2><p id="cta-eval-sub"></p></div></div>
                <div class="cta-scroll"><table class="cta-table" id="cta-eval"></table></div>
            </section>

            <div class="cta-grid2 is-wide-left">
                <section class="cta-card">
                    <div class="cta-head"><div><h2>Khách mua nhóm nào</h2><p data-period></p></div></div>
                    <div class="cta-scroll"><table class="cta-table cta-matrix" id="cta-matrix"></table></div>
                </section>
                <section class="cta-card">
                    <div class="cta-head"><div><h2>10 sản phẩm dẫn đầu</h2><p data-scope></p></div></div>
                    <ol class="cta-top" id="cta-top"></ol>
                </section>
            </div>

            <p class="cta-foot" id="cta-foot"></p>
        </div>
    </div>

    <script>
        window.CTA_DATA = <?php echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP); ?>;
    </script>
    <script src="<?php echo asset_ver('public/js/chart.min.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/report/category_analysis_calc.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/report/category_analysis.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
</body>

</html>
