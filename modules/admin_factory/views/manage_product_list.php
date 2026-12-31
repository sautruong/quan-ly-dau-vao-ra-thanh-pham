<?php
defined('APPPATH') OR exit('Không được quyền truy cập phần này');
/** @var array $products */
/** @var array $categories */
/** @var array $suppliers */
$products   = isset($products)   && is_array($products)   ? $products   : [];
$categories = isset($categories) && is_array($categories) ? $categories : [];
$suppliers  = isset($suppliers)  && is_array($suppliers)  ? $suppliers  : [];

$image_base = 'public/images/';
$ajax_base  = '?mod=admin_factory&controllers=admin&action=';
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>QUẢN LÝ DANH SÁCH SẢN PHẨM</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/dashboard.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/investment_products.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/accounting/journal_entry.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <style>
        /* .content (dashboard.css) là flex column + align-items:center để canh giữa các
           cụm hẹp hơn nó — nhưng product-table thường RỘNG HƠN .content (nhiều cột min-width
           cộng lại). Khi 1 con flex bị canh giữa mà rộng hơn container, mép ĐẦU (trái) của nó
           bị tràn ra ngoài vùng cuộn — nhiều trình duyệt không cho kéo scroll tới mép đó được
           (chỉ kéo hết mép phải), nhìn như "mép trái bị che". Bỏ canh giữa riêng cho bảng này
           (ghim trái) + cho .content tự cuộn ngang khi cần → mép trái luôn ở đúng vị trí cuộn=0. */
        .content { overflow-x: auto; }
        .content .product-table { align-self: flex-start; }

        .product-table { width: 100%; border-collapse: collapse; font-size: 13px; }
        .product-table th, .product-table td { border: 1px solid #ccc; padding: 6px; vertical-align: middle; text-align: center; }
        .product-table thead th { background: #f0f3f7; font-weight: 600; text-align: center; }
        /* Input/select trong td: ẩn viền mặc định, chỉ hiện khi hover/focus. */
        .product-table input[type="text"], .product-table input[type="number"], .product-table select {
            width: 100%; box-sizing: border-box; padding: 4px 6px;
            border: 1px solid transparent; border-radius: 4px; background: transparent;
            transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease;
        }
        .product-table input[type="text"]:hover, .product-table input[type="number"]:hover, .product-table select:hover {
            border-color: #d0d4da; background: #fff;
        }
        .product-table input[type="text"]:focus, .product-table input[type="number"]:focus, .product-table select:focus {
            border-color: #16a34a; background: #fff; outline: none;
            box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.15);
        }
        /* select (cột Danh mục / Loại sản phẩm) dùng chrome mặc định của trình duyệt —
           chrome đó tự vẽ thêm viền/hiệu ứng riêng khi hover, đè lên border-color ở trên
           và tạo cảm giác "rung" (2 lớp viền lệch nhau đổi liên tục). Tắt appearance mặc
           định + vẽ mũi tên riêng bằng CSS → chỉ còn đúng 1 lớp viền do ta kiểm soát. */
        .product-table select {
            -webkit-appearance: none;
            -moz-appearance: none;
            appearance: none;
            cursor: pointer;
            background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6'><path d='M0 0l5 6 5-6z' fill='%23667085'/></svg>");
            background-repeat: no-repeat;
            background-position: right 8px center;
            padding-right: 22px;
        }
        .product-table .col-name      { min-width: 220px; }
        .product-table .col-common-name { min-width: 220px; }
        .product-table .col-unit      { min-width: 80px; text-align: center; }
        .product-table .col-unit input { text-align: center; }
        .product-table .col-image     { min-width: 170px; text-align: center; }
        .product-table .col-category  { min-width: 140px; }
        .product-table .col-pack-in   { min-width: 130px; }
        .product-table .col-pack-out  { min-width: 130px; }
        .product-table .col-weight    { min-width: 90px; }
        .product-table .col-nutri     { min-width: 70px;  text-align: center; }
        .product-table .col-newprod   { min-width: 70px;  text-align: center; }
        .product-table .col-price     { min-width: 120px; }
        .product-table .col-type      { min-width: 130px; }
        .product-table .col-supplier  { min-width: 200px; }

        /* Checkbox "Dinh dưỡng": tròn, xanh lá khi tích (thay cho checkbox vuông mặc định). */
        .product-table .col-nutri input[type="checkbox"] {
            -webkit-appearance: none;
            -moz-appearance: none;
            appearance: none;
            width: 18px; height: 18px;
            border: 1.5px solid #c2c8d0;
            border-radius: 50%;
            background: #fff;
            cursor: pointer;
            position: relative;
            vertical-align: middle;
            transition: background-color .15s ease, border-color .15s ease;
        }
        .product-table .col-nutri input[type="checkbox"]:hover { border-color: #16a34a; }
        .product-table .col-nutri input[type="checkbox"]:checked {
            background: #16a34a; border-color: #16a34a;
        }
        .product-table .col-nutri input[type="checkbox"]:checked::after {
            content: ""; position: absolute; left: 50%; top: 45%;
            width: 5px; height: 10px;
            border: solid #fff; border-width: 0 2px 2px 0;
            transform: translate(-50%, -50%) rotate(45deg);
        }

        /* Autocomplete nhà cung cấp (loại SP = Thương mại): input text + dropdown gợi ý. */
        .supplier-autocomplete { position: relative; }
        .supplier-dropdown {
            position: absolute; top: 100%; left: 0; right: 0; margin: 0; padding: 0;
            list-style: none; background: #fff; border: 1px solid #c2c8d0; border-top: none;
            max-height: 220px; overflow-y: auto; z-index: 50; display: none;
            box-shadow: 0 4px 10px rgba(0,0,0,0.08);
        }
        .supplier-dropdown li { padding: 6px 8px; cursor: pointer; font-size: 13px; }
        .supplier-dropdown li:hover, .supplier-dropdown li.active { background: #eef2f7; }
        .supplier-dropdown li.empty { color: #999; font-style: italic; cursor: default; }
        .modal-body .supplier-autocomplete { position: relative; }
        /* Nút trong .image-actions: chữ không xuống dòng (full width theo cột, xếp dọc),
           ẩn viền mặc định — chỉ hiện viền khi hover. */
        .btn-mini {
            padding: 4px 8px; font-size: 12px;
            border: 1px solid transparent; background: #fff; border-radius: 4px; cursor: pointer;
            white-space: nowrap;
        }
        .btn-mini:hover { background: #eef2f7; border-color: #c2c8d0; }
        /* "Xem hình ảnh" / "Chọn hình ảnh" thu gọn thành icon, xếp 1 hàng ngang. */
        .btn-mini.btn-icon {
            width: 30px; height: 30px; padding: 0;
            display: inline-flex; align-items: center; justify-content: center; font-size: 13px;
        }
        .image-actions { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 6px; }
        .supplier-fixed { color: #555; font-style: italic; padding: 4px 6px; }
        .save-flash { transition: background-color 0.4s ease; }
        .save-flash.ok  { background-color: #e6f7e6; }
        .save-flash.err { background-color: #fde2e2; }
        .toast {
            position: fixed; right: 16px; bottom: 16px;
            background: #333; color: #fff; padding: 10px 14px; border-radius: 4px;
            font-size: 13px; opacity: 0; transform: translateY(8px); transition: opacity .2s, transform .2s;
            z-index: 9999;
        }
        .toast.show { opacity: 1; transform: translateY(0); }
        .toast.err  { background: #b22; }
        .toolbar { display: flex; align-items: center; justify-content: space-between; margin: 0 0 10px; }
        .toolbar .search-input {
            padding: 6px 10px; min-width: 300px; border: 1px solid #c2c8d0;
            border-radius: 4px; font-size: 13px;
        }
        .btn-add {
            background: #096926; color: #fff; border: 0; padding: 7px 16px;
            border-radius: 4px; cursor: pointer; font-size: 13px;
        }
        .btn-add:hover { background: #128140; }
        .btn-delete {
            display: inline-flex; align-items: center; justify-content: center;
            width: 30px; height: 30px;
            background: #fff; color: #b22; border: 1px solid #e0a8a8;
            border-radius: 4px; cursor: pointer; font-size: 13px;
        }
        .btn-delete:hover { background: #fde2e2; }
        .btn-merge {
            display: inline-flex; align-items: center; justify-content: center;
            width: 30px; height: 30px; margin-right: 4px;
            background: #fff; color: #1d5fa8; border: 1px solid #a9c4e4;
            border-radius: 4px; cursor: pointer; font-size: 13px;
        }
        .btn-merge:hover { background: #e3eefb; }
        .col-action { min-width: 150px; text-align: center; white-space: nowrap; }

        /* Nút Ngưng / Bán lại (thẻ "Ngưng bán" dùng chung với Báo cáo tồn kho thành phẩm) */
        .btn-stop {
            display: inline-flex; align-items: center; justify-content: center; gap: 5px;
            height: 30px; padding: 0 9px; margin-right: 4px;
            background: #fff; color: #92400e; border: 1px solid #e8cf94;
            border-radius: 4px; cursor: pointer; font-size: 12px; white-space: nowrap;
        }
        .btn-stop::after { content: 'Ngưng'; }
        .btn-stop.is-on::after { content: 'Bán lại'; }
        .btn-stop:hover { background: #fff6e0; }
        .btn-stop:disabled { opacity: .6; cursor: wait; }
        .btn-stop.is-on { background: #fff3cd; color: #7a4b00; border-color: #e0b64d; font-weight: 600; }
        .disc-badge {
            display: none; margin-top: 3px; padding: 1px 8px; font-size: 11px; font-weight: 600;
            color: #92400e; background: #fff3cd; border: 1px solid #e8cf94; border-radius: 10px;
        }
        /* Dòng đang ngưng bán: nền xám, chữ nhạt (không dùng opacity vì cột đầu có thể dính khi cuộn ngang). */
        .product-table tr.is-discontinued > td { background: #f1f2f4; }
        .product-table tr.is-discontinued > td input[type="text"],
        .product-table tr.is-discontinued > td input[type="number"],
        .product-table tr.is-discontinued > td select { color: #868c96; background: #f1f2f4; }
        .product-table tr.is-discontinued .disc-badge { display: inline-block; }

        /* Modal Gộp sản phẩm */
        .merge-modal .modal { width: 560px; }
        .merge-modal .merge-body { padding: 16px; font-size: 13px; line-height: 1.5; }
        .merge-modal .merge-src { background: #fdf3f3; border: 1px solid #efc3c3; border-radius: 4px; padding: 8px 10px; margin-bottom: 12px; }
        .merge-modal .merge-search { width: 100%; box-sizing: border-box; padding: 6px 8px; border: 1px solid #c2c8d0; border-radius: 4px; font-size: 13px; margin-bottom: 6px; }
        .merge-modal .merge-list { max-height: 220px; overflow-y: auto; border: 1px solid #c2c8d0; border-radius: 4px; }
        .merge-modal .merge-item { padding: 6px 10px; cursor: pointer; border-bottom: 1px solid #f0f2f4; display: flex; gap: 8px; justify-content: space-between; }
        .merge-modal .merge-item:last-child { border-bottom: 0; }
        .merge-modal .merge-item:hover { background: #f3f7fb; }
        .merge-modal .merge-item.active { background: #dcebfb; font-weight: 600; }
        .merge-modal .merge-item .meta { color: #666; font-size: 12px; white-space: nowrap; }
        .merge-modal .merge-item.same { border-left: 3px solid #e0a000; }
        .merge-modal .merge-note { margin-top: 12px; padding: 8px 10px; background: #fff8e5; border: 1px solid #f0d98a; border-radius: 4px; color: #6b5200; }
        .btn-merge-ok { background: #1d5fa8; color: #fff; border: 0; padding: 7px 16px; border-radius: 4px; cursor: pointer; font-size: 13px; }
        .btn-merge-ok:hover { background: #174f8c; }
        .btn-merge-ok:disabled { background: #9db6d3; cursor: not-allowed; }

        /* Modal */
        .modal-backdrop {
            position: fixed; inset: 0; background: rgba(0,0,0,0.4);
            display: none; align-items: flex-start; justify-content: center;
            z-index: 1000; padding: 40px 0; overflow-y: auto;
        }
        .modal-backdrop.show { display: flex; }
        .modal {
            background: #fff; border-radius: 6px; width: 640px; max-width: 90vw;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .modal-header { padding: 12px 16px; border-bottom: 1px solid #e1e4e8; font-weight: 600; font-size: 14px; }
        .modal-body   {
            padding: 16px; display: grid; grid-template-columns: 170px 1fr;
            gap: 10px 14px; align-items: center;
        }
        .modal-body label { font-size: 13px; }
        .modal-body input[type="text"], .modal-body input[type="number"], .modal-body select {
            width: 100%; box-sizing: border-box; padding: 6px 8px; border: 1px solid #c2c8d0; border-radius: 4px; font-size: 13px;
        }
        .modal-footer {
            padding: 12px 16px; border-top: 1px solid #e1e4e8;
            display: flex; justify-content: flex-end; gap: 8px;
        }
        .btn-cancel {
            background: #eee; border: 1px solid #c2c8d0; padding: 6px 14px;
            border-radius: 4px; cursor: pointer; font-size: 13px;
        }
        .btn-cancel:hover { background: #e2e2e2; }
    </style>
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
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
                    <h1>QUẢN LÝ DANH SÁCH</h1>
                </div>
                <label for="menu-toggle" class="menu-toggle-btn" aria-label="Mở menu">
                    <i class="fa-solid fa-bars"></i>
                </label>
            </div>
            <nav>
                <ul class="main-tab">
                    <li class="tab-item active">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_product_list">Danh sách sản phẩm</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_material_list">Danh sách NVL</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_customer_list">Danh sách khách hàng</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_supplier_list">Danh sách nhà cung cấp</a>
                    </li>
                </ul>
            </nav>
        </div>

        <div class="content">
            <div class="toolbar" data-sticky-top>
                <input type="text" class="search-input" id="searchInput" placeholder="Tìm theo tên sản phẩm...">
                <div class="toolbar-actions" style="display:flex;gap:8px;">
                    <button type="button" class="btn-export-excel" data-export-excel data-export-target=".product-table"
                        style="background:#1d6f42;color:#fff;border:0;padding:7px 14px;border-radius:4px;cursor:pointer;font-size:13px;">
                        <i class="fa-solid fa-file-excel"></i> Xuất Excel
                    </button>
                    <button type="button" class="btn-add" id="btnOpenAdd">+ Thêm</button>
                </div>
            </div>
            <table class="product-table" data-sticky-thead>
                <thead>
                    <tr>
                        <th class="col-name">Tên sản phẩm</th>
                        <th class="col-common-name">Tên thường gọi</th>
                        <th class="col-unit">Đơn vị</th>
                        <th class="col-image">Hình ảnh</th>
                        <th class="col-category">Danh mục</th>
                        <th class="col-pack-in">Quy cách bao bì trong</th>
                        <th class="col-pack-out">Quy cách bao bì ngoài</th>
                        <th class="col-weight">Khối lượng (kg)</th>
                        <th class="col-nutri">Dinh dưỡng</th>
                        <th class="col-newprod">Sản phẩm mới</th>
                        <th class="col-price">Giá xuất xưởng</th>
                        <th class="col-type">Loại sản phẩm</th>
                        <th class="col-supplier">Nhà cung cấp</th>
                        <th class="col-action">Thao tác</th>
                    </tr>
                </thead>
                <tbody>
                <?php if (empty($products)): ?>
                    <tr><td colspan="14" style="text-align:center; padding:16px;">Chưa có sản phẩm</td></tr>
                <?php else: foreach ($products as $p):
                    $pid          = (int) $p['id'];
                    $name         = htmlspecialchars((string) ($p['product_name'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $common_raw   = trim((string) ($p['common_product_name'] ?? ''));
                    $common_name  = htmlspecialchars($common_raw !== '' ? $common_raw : (string) ($p['product_name'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $unit         = htmlspecialchars((string) ($p['unit'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $image_url    = (string) ($p['image_url'] ?? '');
                    $cat_id       = (int) ($p['category_id'] ?? 0);
                    $inner_spec   = htmlspecialchars((string) ($p['inner_packaging_spec'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $outer_spec   = htmlspecialchars((string) ($p['outer_packaging_spec'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $weight_kg    = $p['weight_kg'] !== null ? (float) $p['weight_kg'] : '';
                    $has_nutri    = (int) ($p['has_nutrition_fact'] ?? 0) === 1;
                    $is_new       = (int) ($p['is_new_product'] ?? 0) === 1;
                    $selling_price= $p['selling_price'] !== null ? (float) $p['selling_price'] : '';
                    $type         = (string) ($p['type'] ?? 'Sản xuất');
                    $supplier_id  = (int) ($p['supplier_id'] ?? 0);
                    $supplier_name= htmlspecialchars((string) ($p['supplier_name'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $is_disc      = (int) ($p['is_discontinued'] ?? 0) === 1;
                ?>
                    <tr data-product-id="<?php echo $pid; ?>"<?php echo $is_disc ? ' class="is-discontinued"' : ''; ?>>
                        <td class="col-name">
                            <input type="text" data-field="product_name" value="<?php echo $name; ?>">
                            <span class="disc-badge">Ngưng bán</span>
                        </td>
                        <td class="col-common-name">
                            <input type="text" data-field="common_product_name" value="<?php echo $common_name; ?>" placeholder="Tên thường gọi..." data-own="<?php echo $common_raw !== '' ? 1 : 0; ?>">
                        </td>
                        <td class="col-unit">
                            <input type="text" data-field="unit" value="<?php echo $unit; ?>">
                        </td>
                        <td class="col-image">
                            <div class="image-actions">
                                <button type="button" class="btn-mini btn-icon btn-view-image" title="Xem hình ảnh"
                                    data-image-url="<?php echo htmlspecialchars($image_url, ENT_QUOTES, 'UTF-8'); ?>"><i class="fa-solid fa-eye"></i></button>
                                <button type="button" class="btn-mini btn-icon btn-pick-image" title="Chọn hình ảnh"><i class="fa-solid fa-upload"></i></button>
                                <input type="file" class="file-input" accept="image/*" style="display:none;">
                            </div>
                        </td>
                        <td class="col-category">
                            <select data-field="category_id">
                                <option value="">-- Chọn --</option>
                                <?php foreach ($categories as $c):
                                    $cid_opt = (int) $c['id'];
                                    $cname   = htmlspecialchars((string) $c['category_name'], ENT_QUOTES, 'UTF-8');
                                    $sel     = $cid_opt === $cat_id ? ' selected' : '';
                                ?>
                                    <option value="<?php echo $cid_opt; ?>"<?php echo $sel; ?>><?php echo $cname; ?></option>
                                <?php endforeach; ?>
                            </select>
                        </td>
                        <td class="col-pack-in">
                            <input type="text" data-field="inner_packaging_spec" value="<?php echo $inner_spec; ?>">
                        </td>
                        <td class="col-pack-out">
                            <input type="text" data-field="outer_packaging_spec" value="<?php echo $outer_spec; ?>">
                        </td>
                        <td class="col-weight">
                            <input type="number" step="0.001" min="0" data-field="weight_kg" value="<?php echo $weight_kg === '' ? '' : htmlspecialchars((string) $weight_kg, ENT_QUOTES, 'UTF-8'); ?>">
                        </td>
                        <td class="col-nutri">
                            <input type="checkbox" data-field="has_nutrition_fact" <?php echo $has_nutri ? 'checked' : ''; ?>>
                        </td>
                        <td class="col-newprod">
                            <label class="app-round-check">
                                <input type="checkbox" data-field="is_new_product" <?php echo $is_new ? 'checked' : ''; ?>>
                                <span class="app-round-check-mark"><i class="fa-solid fa-check"></i></span>
                            </label>
                        </td>
                        <td class="col-price">
                            <input type="number" step="0.01" min="0" data-field="selling_price" value="<?php echo $selling_price === '' ? '' : htmlspecialchars((string) $selling_price, ENT_QUOTES, 'UTF-8'); ?>">
                        </td>
                        <td class="col-type">
                            <select data-field="type">
                                <option value="Sản xuất"<?php echo $type === 'Sản xuất' ? ' selected' : ''; ?>>Sản xuất</option>
                                <option value="Thương mại"<?php echo $type === 'Thương mại' ? ' selected' : ''; ?>>Thương mại</option>
                            </select>
                        </td>
                        <td class="col-supplier">
                            <span class="supplier-fixed"<?php echo $type === 'Sản xuất' ? '' : ' style="display:none;"'; ?>>VAT</span>
                            <div class="supplier-autocomplete"<?php echo $type === 'Sản xuất' ? ' style="display:none;"' : ''; ?>>
                                <input type="text" class="supplier-input"
                                    value="<?php echo $supplier_name; ?>"
                                    data-supplier-id="<?php echo $supplier_id; ?>"
                                    placeholder="Nhập tên nhà cung cấp..." autocomplete="off">
                                <ul class="supplier-dropdown"></ul>
                            </div>
                        </td>
                        <td class="col-action">
                            <!-- Chữ "Ngưng" / "Bán lại" do CSS (::after) vẽ, không nằm trong text của ô — để xuất Excel không lẫn chữ này vào cột Thao tác. -->
                            <button type="button" class="btn-stop<?php echo $is_disc ? ' is-on' : ''; ?>" data-action="toggle-discontinued"
                                title="<?php echo $is_disc ? 'Đang ngưng bán — bấm để bán lại' : 'Ngưng bán sản phẩm này (chỉ gắn thẻ, giữ nguyên lịch sử)'; ?>"
                                aria-label="<?php echo $is_disc ? 'Bán lại' : 'Ngưng bán'; ?>">
                                <i class="fa-solid <?php echo $is_disc ? 'fa-rotate-left' : 'fa-ban'; ?>"></i>
                            </button>
                            <button type="button" class="btn-merge" data-action="merge-product" title="Gộp vào sản phẩm khác (chuyển toàn bộ lịch sử sang sản phẩm kia rồi xóa bản này)">
                                <i class="fa-solid fa-code-merge"></i>
                            </button>
                            <button type="button" class="btn-delete" data-action="delete-product" title="Xóa">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </td>
                    </tr>
                <?php endforeach; endif; ?>
                </tbody>
            </table>
        </div>
    </div>

    <!-- Modal: Gộp sản phẩm trùng -->
    <div class="modal-backdrop merge-modal" id="mergeModal">
        <div class="modal">
            <div class="modal-header">Gộp sản phẩm</div>
            <div class="merge-body">
                <div class="merge-src">
                    <b>Sản phẩm sẽ bị xóa (nguồn):</b><br>
                    <span id="mergeSrcLabel"></span>
                </div>
                <div style="margin-bottom:6px;"><b>Gộp vào sản phẩm (được giữ lại):</b></div>
                <input type="text" class="merge-search" id="mergeSearch" placeholder="Tìm theo tên..." autocomplete="off">
                <div class="merge-list" id="mergeList"></div>
                <div class="merge-note">
                    Toàn bộ <b>phiếu xuất/nhập kho, sản xuất, bán hàng, phiếu soạn, đơn đặt hàng nhà máy</b> của sản phẩm nguồn sẽ chuyển sang sản phẩm được chọn;
                    <b>tồn kho được cộng dồn</b>. Thông tin mô tả (quy cách, khối lượng, giá, công thức) <b>giữ theo sản phẩm được chọn</b>.
                    Sau đó sản phẩm nguồn bị xóa. Thao tác <b>không thể hoàn tác</b> — nên sao lưu CSDL trước.
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn-cancel" id="btnCancelMerge">Hủy</button>
                <button type="button" class="btn-merge-ok" id="btnDoMerge" disabled>Gộp</button>
            </div>
        </div>
    </div>

    <!-- Modal: Thêm sản phẩm -->
    <div class="modal-backdrop" id="addModal">
        <div class="modal">
            <div class="modal-header">Thêm sản phẩm mới</div>
            <form id="addForm" enctype="multipart/form-data">
                <div class="modal-body">
                    <label>Tên sản phẩm</label>
                    <input type="text" name="product_name" required>

                    <label>Đơn vị</label>
                    <input type="text" name="unit">

                    <label>Hình ảnh</label>
                    <input type="file" name="image" accept="image/*">

                    <label>Danh mục</label>
                    <select name="category_id">
                        <option value="">-- Chọn --</option>
                        <?php foreach ($categories as $c):
                            $cid_opt = (int) $c['id'];
                            $cname   = htmlspecialchars((string) $c['category_name'], ENT_QUOTES, 'UTF-8');
                        ?>
                            <option value="<?php echo $cid_opt; ?>"><?php echo $cname; ?></option>
                        <?php endforeach; ?>
                    </select>

                    <label>Quy cách bao bì trong</label>
                    <input type="text" name="inner_packaging_spec">

                    <label>Quy cách bao bì ngoài</label>
                    <input type="text" name="outer_packaging_spec">

                    <label>Khối lượng (kg)</label>
                    <input type="number" step="0.001" min="0" name="weight_kg">

                    <label>Dinh dưỡng</label>
                    <input type="checkbox" name="has_nutrition_fact" value="1" style="width:auto;">

                    <label>Sản phẩm mới</label>
                    <label class="app-round-check">
                        <input type="checkbox" name="is_new_product" value="1">
                        <span class="app-round-check-mark"><i class="fa-solid fa-check"></i></span>
                    </label>

                    <label>Giá xuất xưởng</label>
                    <input type="number" step="0.01" min="0" name="selling_price">

                    <label>Loại sản phẩm</label>
                    <select name="type" id="addType">
                        <option value="Sản xuất">Sản xuất</option>
                        <option value="Thương mại">Thương mại</option>
                    </select>

                    <label>Nhà cung cấp</label>
                    <div>
                        <span id="addSupplierFixed" style="font-style:italic;color:#555;">VAT</span>
                        <div class="supplier-autocomplete" id="addSupplierWrap" style="display:none;">
                            <input type="text" id="addSupplierInput" placeholder="Nhập tên nhà cung cấp..." autocomplete="off">
                            <input type="hidden" name="supplier_id" id="addSupplierId">
                            <ul class="supplier-dropdown" id="addSupplierDropdown"></ul>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn-cancel" id="btnCancelAdd">Hủy</button>
                    <button type="submit" class="btn-add">Thêm</button>
                </div>
            </form>
        </div>
    </div>

    <div id="toast" class="toast"></div>

    <script>
    (function () {
        var IMG_BASE  = <?php echo json_encode($image_base); ?>;
        var AJAX_BASE = <?php echo json_encode($ajax_base); ?>;
        var SUPPLIERS = <?php echo json_encode(array_map(function ($s) {
            return ['id' => (int) $s['id'], 'supplier_name' => (string) $s['supplier_name']];
        }, $suppliers), JSON_UNESCAPED_UNICODE); ?>;

        function escHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
        function escAttr(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

        /* ----------- Autocomplete nhà cung cấp (client-side, danh sách đã nạp sẵn) -----------
         * ArrowUp/Down: di chuyển gợi ý đang chọn. Tab/Enter: chọn dòng đang active (hoặc dòng
         * đầu nếu chưa di chuyển). Escape: đóng dropdown. Click chuột: chọn trực tiếp. */
        function bindSupplierAutocomplete(input, dropdown, opts) {
            var activeIdx = -1;

            function filterSuppliers(kw) {
                var k = String(kw || '').trim().toLowerCase();
                if (k === '') return SUPPLIERS.slice(0, 20);
                return SUPPLIERS.filter(function (s) {
                    return s.supplier_name.toLowerCase().indexOf(k) !== -1;
                }).slice(0, 20);
            }

            function render(items) {
                activeIdx = -1;
                if (!items.length) {
                    dropdown.innerHTML = '<li class="empty">Không tìm thấy</li>';
                } else {
                    dropdown.innerHTML = items.map(function (s) {
                        return '<li data-id="' + s.id + '" data-name="' + escAttr(s.supplier_name) + '">' + escHtml(s.supplier_name) + '</li>';
                    }).join('');
                }
                dropdown.style.display = 'block';
            }

            function hide() {
                dropdown.style.display = 'none';
                dropdown.innerHTML = '';
                activeIdx = -1;
            }

            function pick(li) {
                var id   = li.getAttribute('data-id');
                var name = li.getAttribute('data-name');
                input.value = name;
                input.setAttribute('data-supplier-id', id);
                hide();
                if (opts && opts.onPick) opts.onPick(id, name);
            }

            input.addEventListener('input', function () {
                input.setAttribute('data-supplier-id', '');
                render(filterSuppliers(input.value));
            });
            input.addEventListener('focus', function () {
                render(filterSuppliers(input.value));
            });
            input.addEventListener('blur', function () {
                setTimeout(hide, 150); // delay để mousedown trên dropdown kịp xử lý
            });
            input.addEventListener('keydown', function (e) {
                if (dropdown.style.display !== 'block') return;
                var lis = dropdown.querySelectorAll('li:not(.empty)');
                if (!lis.length) return;
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    activeIdx = (activeIdx + 1) % lis.length;
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    activeIdx = (activeIdx - 1 + lis.length) % lis.length;
                } else if (e.key === 'Enter' || e.key === 'Tab') {
                    var idx = activeIdx >= 0 ? activeIdx : 0;
                    if (lis[idx]) {
                        e.preventDefault();
                        pick(lis[idx]);
                    }
                    return;
                } else if (e.key === 'Escape') {
                    hide();
                    return;
                } else {
                    return;
                }
                lis.forEach(function (li) { li.classList.remove('active'); });
                lis[activeIdx].classList.add('active');
                lis[activeIdx].scrollIntoView({ block: 'nearest' });
            });
            dropdown.addEventListener('mousedown', function (e) {
                var li = e.target.closest('li');
                if (!li || li.classList.contains('empty')) return;
                e.preventDefault(); // giữ focus, tránh blur trước khi chọn
                pick(li);
            });
        }

        /* Lọc bảng theo tên sản phẩm (client-side, contains, không phân biệt hoa thường). */
        var searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                var kw = searchInput.value.trim().toLowerCase();
                document.querySelectorAll('.product-table tbody tr[data-product-id]').forEach(function (tr) {
                    var inp  = tr.querySelector('input[data-field="product_name"]');
                    var name = inp ? inp.value.toLowerCase() : '';
                    tr.style.display = (kw === '' || name.indexOf(kw) !== -1) ? '' : 'none';
                });
            });
        }

        // ms: thời gian hiện (mặc định 1,8s; lỗi/cảnh báo dài nên cho lâu hơn để kịp đọc).
        function showToast(msg, isErr, ms) {
            var t = document.getElementById('toast');
            t.textContent = msg;
            t.classList.toggle('err', !!isErr);
            t.classList.add('show');
            clearTimeout(t._timer);
            t._timer = setTimeout(function () { t.classList.remove('show'); }, ms || (isErr ? 4500 : 1800));
        }

        function flash(cell, ok) {
            if (!cell) return;
            cell.classList.remove('save-flash', 'ok', 'err');
            void cell.offsetWidth;
            cell.classList.add('save-flash', ok ? 'ok' : 'err');
            setTimeout(function () {
                cell.classList.remove('save-flash', 'ok', 'err');
            }, 600);
        }

        /* Gọi máy chủ, một chỗ cho mọi lệnh của trang. data: đối tượng { tên: giá trị }, hoặc FormData dựng sẵn. */
        function post(action, data) {
            var fd = data;
            if (!(data instanceof FormData)) {
                fd = new FormData();
                Object.keys(data).forEach(function (k) { fd.append(k, data[k]); });
            }
            return fetch(AJAX_BASE + action, { method: 'POST', body: fd, credentials: 'same-origin' })
                .then(function (r) { return r.json(); });
        }

        /* Việc gắn vào từng dòng của bảng: chạy ngay, và chạy lại mỗi khi bảng được lấy mới (reloadRows). */
        var rowBinders = [];
        function onRows(f) { rowBinders.push(f); f(); }

        function saveField(productId, field, value, cell) {
            return post('update_product_field', { product_id: productId, field: field, value: value })
            .then(function (res) {
                if (res && res.ok) {
                    flash(cell, true);
                    if (field === 'common_product_name') cell.querySelector('input').setAttribute('data-own', String(value).trim() === '' ? '0' : '1');
                    // Đổi tên trùng SP khác: vẫn lưu, nhưng nhắc để gộp/đổi tên sớm.
                    if (res.warning) showToast(res.warning, true, 7000);
                } else {
                    flash(cell, false);
                    showToast((res && res.message) || 'Lưu thất bại', true);
                }
                return res;
            })
            .catch(function () {
                flash(cell, false);
                showToast('Lỗi kết nối', true);
            });
        }

        function rowProductId(el) {
            var tr = el.closest('tr');
            return tr ? parseInt(tr.getAttribute('data-product-id'), 10) : 0;
        }

        // Lưu khi input text/number rời focus (change).
        onRows(function () {
            document.querySelectorAll('.product-table input[type="text"][data-field], .product-table input[type="number"][data-field]')
                .forEach(function (input) {
                    input.addEventListener('change', function () {
                        var pid = rowProductId(input);
                        var field = input.getAttribute('data-field');
                        saveField(pid, field, input.value, input.closest('td'));
                    });
                });
        });

        // Checkbox dinh dưỡng.
        onRows(function () {
            document.querySelectorAll('.product-table input[type="checkbox"][data-field]')
                .forEach(function (cb) {
                    cb.addEventListener('change', function () {
                        var pid = rowProductId(cb);
                        saveField(pid, cb.getAttribute('data-field'), cb.checked ? '1' : '0', cb.closest('td'));
                    });
                });
        });

        // Loại "Sản xuất": nhà cung cấp là VAT, không chọn được. "Thương mại": hiện ô tìm nhà cung cấp.
        function showSupplier(tr, type) {
            var fixedSpan     = tr.querySelector('.supplier-fixed');
            var supplierWrap  = tr.querySelector('.supplier-autocomplete');
            var supplierInput = supplierWrap ? supplierWrap.querySelector('.supplier-input') : null;
            if (type === 'Sản xuất') {
                if (fixedSpan)  fixedSpan.style.display  = '';
                if (supplierWrap) supplierWrap.style.display = 'none';
                if (supplierInput) {
                    supplierInput.value = '';
                    supplierInput.setAttribute('data-supplier-id', '');
                }
            } else {
                if (fixedSpan)  fixedSpan.style.display  = 'none';
                if (supplierWrap) supplierWrap.style.display = '';
            }
        }

        // Select danh mục / loại sản phẩm.
        onRows(function () {
            document.querySelectorAll('.product-table select[data-field]')
                .forEach(function (sel) {
                    sel.addEventListener('change', function () {
                        var field = sel.getAttribute('data-field');
                        if (field === 'type') showSupplier(sel.closest('tr'), sel.value);
                        saveField(rowProductId(sel), field, sel.value, sel.closest('td'));
                    });
                });
        });

        // Autocomplete nhà cung cấp trên từng dòng (loại SP = Thương mại).
        onRows(function () {
            document.querySelectorAll('.product-table .supplier-autocomplete').forEach(function (wrap) {
                var input    = wrap.querySelector('.supplier-input');
                var dropdown = wrap.querySelector('.supplier-dropdown');
                if (!input || !dropdown) return;
                bindSupplierAutocomplete(input, dropdown, {
                    onPick: function (id) {
                        saveField(rowProductId(input), 'supplier_id', id, wrap.closest('td'));
                    }
                });
            });
        });

        // Xem hình ảnh.
        onRows(function () {
            document.querySelectorAll('.btn-view-image').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var url = btn.getAttribute('data-image-url');
                    if (!url) {
                        showToast('Sản phẩm chưa có hình ảnh', true);
                        return;
                    }
                    window.open(IMG_BASE + url, '_blank');
                });
            });
        });

        /* ----------- Xoá dòng ----------- */
        onRows(function () {
            document.querySelectorAll('[data-action="delete-product"]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var pid = rowProductId(btn);
                    if (!pid) return;
                    var tr = btn.closest('tr');
                    var nameInput = tr.querySelector('input[data-field="product_name"]');
                    var name = nameInput ? nameInput.value : ('#' + pid);
                    if (!confirm('Xóa sản phẩm "' + name + '"? Thao tác này không thể hoàn tác.')) return;
                    post('delete_product', { product_id: pid })
                        .then(function (res) {
                            if (res && res.ok) {
                                // Phiếu soạn / đơn cũ đã xong còn trỏ về SP này: vẫn đọc được vì mỗi dòng tự lưu tên, đơn vị, giá.
                                var kept = (res.kept || []).length
                                    ? ' — ' + res.kept.join(', ') + ' vẫn giữ tên cũ' : '';
                                showToast('Đã xóa sản phẩm' + kept, false, kept ? 3500 : 1800);
                                setTimeout(function () { location.reload(); }, kept ? 2600 : 350);
                            } else if (res && res.blocked) {
                                // Đã có phát sinh nghiệp vụ: KHÔNG xóa, dữ liệu giữ nguyên. Gợi ý gộp.
                                var same = res.same_name || [];
                                if (same.length) {
                                    var list = same.map(function (s) {
                                        return '#' + s.id + ' ' + s.product_name + ' (' + (s.category_name || '—') + ', tồn ' + s.stock + ')';
                                    }).join('\n');
                                    if (confirm(res.message + '\n\nĐang có sản phẩm cùng tên:\n' + list +
                                                '\n\nBấm OK để mở hộp thoại GỘP vào sản phẩm đó (chuyển toàn bộ lịch sử sang, rồi xóa bản này).')) {
                                        openMerge(pid, parseInt(same[0].id, 10));
                                    }
                                } else {
                                    alert(res.message + '\n\nSản phẩm đã có chứng từ (hoặc phiếu soạn / đơn còn dang dở) nên không thể xóa. ' +
                                          'Nếu đây là bản trùng, dùng nút Gộp (biểu tượng ⤵ cạnh nút xóa) để chuyển lịch sử sang sản phẩm đúng. ' +
                                          'Nếu chỉ muốn ngừng bán, bấm nút Ngưng.');
                                }
                            } else {
                                showToast((res && res.message) || 'Xóa thất bại', true, 6000);
                            }
                        })
                        .catch(function () { showToast('Lỗi kết nối', true); });
                });
            });
        });

        /* ----------- Ngưng bán / Bán lại ----------- */
        function applyDiscontinued(tr, on) {
            tr.classList.toggle('is-discontinued', on);
            var b = tr.querySelector('[data-action="toggle-discontinued"]');
            if (!b) return;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-label', on ? 'Bán lại' : 'Ngưng bán');
            b.title = on ? 'Đang ngưng bán — bấm để bán lại' : 'Ngưng bán sản phẩm này (chỉ gắn thẻ, giữ nguyên lịch sử)';
            var ic = b.querySelector('i');
            if (ic) ic.className = 'fa-solid ' + (on ? 'fa-rotate-left' : 'fa-ban');
        }
        onRows(function () {
            document.querySelectorAll('[data-action="toggle-discontinued"]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var pid = rowProductId(btn);
                    if (!pid) return;
                    var tr = btn.closest('tr');
                    var turnOn = !tr.classList.contains('is-discontinued');
                    var nameInput = tr.querySelector('input[data-field="product_name"]');
                    var name = nameInput ? nameInput.value : ('#' + pid);
                    if (turnOn && !confirm('Ngưng bán "' + name + '"?\n\nChỉ gắn thẻ "Ngưng bán" (cùng thẻ với Báo cáo tồn kho thành phẩm). ' +
                                           'Lịch sử và tồn kho giữ nguyên; bấm "Bán lại" để bỏ thẻ.')) return;
                    btn.disabled = true;
                    post('set_product_discontinued', { product_id: pid, on: turnOn ? '1' : '0' })
                        .then(function (res) {
                            btn.disabled = false;
                            if (res && res.ok) {
                                applyDiscontinued(tr, !!res.discontinued);
                                showToast(res.discontinued ? 'Đã ngưng bán "' + name + '"' : 'Đã bán lại "' + name + '"');
                            } else {
                                showToast((res && res.message) || 'Không thực hiện được', true, 6000);
                            }
                        })
                        .catch(function () { btn.disabled = false; showToast('Lỗi kết nối', true); });
                });
            });
        });

        /* ----------- Gộp sản phẩm trùng ----------- */
        var mergeModal  = document.getElementById('mergeModal');
        var mergeList   = document.getElementById('mergeList');
        var mergeSearch = document.getElementById('mergeSearch');
        var btnDoMerge  = document.getElementById('btnDoMerge');
        var mergeFrom   = null;   // {id, name}
        var mergeInto   = 0;

        function normText(s) {
            return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
        }
        function allProducts() {
            var out = [];
            document.querySelectorAll('.product-table tbody tr[data-product-id]').forEach(function (tr) {
                var n = tr.querySelector('input[data-field="product_name"]');
                var c = tr.querySelector('input[data-field="common_product_name"]');
                var s = tr.querySelector('select[data-field="category_id"]');
                out.push({
                    id: parseInt(tr.getAttribute('data-product-id'), 10),
                    name: n ? n.value : '',
                    common: c ? c.value : '',
                    cat: (s && s.selectedIndex >= 0) ? s.options[s.selectedIndex].text.trim() : ''
                });
            });
            return out;
        }
        function renderMergeList() {
            var kw = normText(mergeSearch.value);
            var srcKey = normText(mergeFrom.name);
            var items = allProducts().filter(function (p) {
                return p.id !== mergeFrom.id && (kw === '' || normText(p.name + ' ' + p.common).indexOf(kw) !== -1);
            });
            // Sản phẩm cùng tên với nguồn xếp lên đầu (thường là bản trùng cần gộp).
            items.sort(function (a, b) {
                var as = normText(a.name) === srcKey ? 0 : 1, bs = normText(b.name) === srcKey ? 0 : 1;
                return as - bs || a.name.localeCompare(b.name, 'vi');
            });
            mergeList.innerHTML = '';
            if (!items.length) {
                var e = document.createElement('div');
                e.className = 'merge-item';
                e.textContent = 'Không có sản phẩm phù hợp.';
                mergeList.appendChild(e);
                return;
            }
            items.forEach(function (p) {
                var d = document.createElement('div');
                d.className = 'merge-item' + (normText(p.name) === srcKey ? ' same' : '') + (p.id === mergeInto ? ' active' : '');
                d.setAttribute('data-id', p.id);
                var l = document.createElement('span');
                l.textContent = p.name + (p.common && p.common !== p.name ? ' — ' + p.common : '');
                var m = document.createElement('span');
                m.className = 'meta';
                m.textContent = '#' + p.id + (p.cat ? ' · ' + p.cat : '') + (normText(p.name) === srcKey ? ' · TRÙNG TÊN' : '');
                d.appendChild(l); d.appendChild(m);
                mergeList.appendChild(d);
            });
        }
        function openMerge(fromId, preselectId) {
            var tr = document.querySelector('.product-table tbody tr[data-product-id="' + fromId + '"]');
            var n = tr ? tr.querySelector('input[data-field="product_name"]') : null;
            mergeFrom = { id: fromId, name: n ? n.value : ('#' + fromId) };
            mergeInto = preselectId || 0;
            document.getElementById('mergeSrcLabel').textContent = mergeFrom.name + '  (#' + fromId + ')';
            mergeSearch.value = '';
            btnDoMerge.disabled = !mergeInto;
            renderMergeList();
            mergeModal.classList.add('show');
            var active = mergeList.querySelector('.merge-item.active');
            if (active) active.scrollIntoView({ block: 'nearest' });
        }
        mergeList.addEventListener('click', function (e) {
            var it = e.target.closest('.merge-item[data-id]');
            if (!it) return;
            mergeInto = parseInt(it.getAttribute('data-id'), 10);
            btnDoMerge.disabled = !mergeInto;
            mergeList.querySelectorAll('.merge-item').forEach(function (x) { x.classList.remove('active'); });
            it.classList.add('active');
        });
        mergeSearch.addEventListener('input', renderMergeList);
        document.getElementById('btnCancelMerge').addEventListener('click', function () { mergeModal.classList.remove('show'); });
        mergeModal.addEventListener('click', function (e) { if (e.target === mergeModal) mergeModal.classList.remove('show'); });
        onRows(function () {
            document.querySelectorAll('[data-action="merge-product"]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var pid = rowProductId(btn);
                    if (pid) openMerge(pid, 0);
                });
            });
        });
        btnDoMerge.addEventListener('click', function () {
            if (!mergeFrom || !mergeInto) return;
            var target = allProducts().filter(function (p) { return p.id === mergeInto; })[0];
            var tname = target ? target.name : ('#' + mergeInto);
            if (!confirm('GỘP "' + mergeFrom.name + '" (#' + mergeFrom.id + ') vào "' + tname + '" (#' + mergeInto + ')?\n\n' +
                         'Sản phẩm #' + mergeFrom.id + ' sẽ bị xóa; toàn bộ lịch sử và tồn kho chuyển sang #' + mergeInto + '.\nKhông thể hoàn tác.')) return;
            btnDoMerge.disabled = true;
            post('merge_product', { from_id: mergeFrom.id, into_id: mergeInto })
                .then(function (res) {
                    if (res && res.ok) {
                        mergeModal.classList.remove('show');
                        showToast(res.message || 'Đã gộp sản phẩm', false, 2500);
                        setTimeout(function () { location.reload(); }, 900);
                    } else {
                        btnDoMerge.disabled = false;
                        alert((res && res.message) || 'Gộp thất bại.');
                    }
                })
                .catch(function () { btnDoMerge.disabled = false; showToast('Lỗi kết nối', true); });
        });

        /* ----------- Modal Thêm ----------- */
        var addModal       = document.getElementById('addModal');
        var addForm        = document.getElementById('addForm');
        var addTypeSelect  = document.getElementById('addType');
        var addSupplierFix   = document.getElementById('addSupplierFixed');
        var addSupplierWrap  = document.getElementById('addSupplierWrap');
        var addSupplierInput = document.getElementById('addSupplierInput');
        var addSupplierId    = document.getElementById('addSupplierId');
        var addSupplierDropdown = document.getElementById('addSupplierDropdown');

        bindSupplierAutocomplete(addSupplierInput, addSupplierDropdown, {
            onPick: function (id) { addSupplierId.value = id; }
        });

        function resetAddSupplier() {
            addSupplierId.value = '';
            addSupplierInput.value = '';
            addSupplierInput.setAttribute('data-supplier-id', '');
        }

        function setAddSupplierMode() {
            if (addTypeSelect.value === 'Sản xuất') {
                addSupplierFix.style.display  = '';
                addSupplierWrap.style.display = 'none';
                resetAddSupplier();
            } else {
                addSupplierFix.style.display  = 'none';
                addSupplierWrap.style.display = '';
            }
        }
        addTypeSelect.addEventListener('change', setAddSupplierMode);

        document.getElementById('btnOpenAdd').addEventListener('click', function () {
            addForm.reset();
            resetAddSupplier();
            setAddSupplierMode();
            addModal.classList.add('show');
        });
        document.getElementById('btnCancelAdd').addEventListener('click', function () {
            addModal.classList.remove('show');
        });
        addModal.addEventListener('click', function (e) {
            if (e.target === addModal) addModal.classList.remove('show');
        });

        addForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var fd = new FormData(addForm);
            // Checkbox unchecked => không có trong FormData; chuẩn hoá thành 0.
            if (!fd.has('has_nutrition_fact')) fd.set('has_nutrition_fact', '0');
            if (!fd.has('is_new_product')) fd.set('is_new_product', '0');
            function submitCreate(formData) {
                post('create_product', formData)
                    .then(function (res) {
                        if (res && res.ok) {
                            showToast('Đã thêm sản phẩm');
                            setTimeout(function () { location.reload(); }, 350);
                        } else if (res && res.duplicate) {
                            // Đã có SP cùng tên: hỏi lại, đồng ý mới gửi force=1.
                            var list = (res.existing || []).map(function (s) {
                                return '#' + s.id + ' ' + s.product_name + ' (' + (s.category_name || '—') + ', tồn ' + s.stock + ')';
                            }).join('\n');
                            if (confirm(res.message + '\n\n' + list + '\n\nBấm OK nếu vẫn muốn tạo thêm sản phẩm trùng tên. Bấm Hủy để kiểm tra lại (nên dùng sản phẩm đã có).')) {
                                formData.set('force', '1');
                                submitCreate(formData);
                            }
                        } else {
                            showToast((res && res.message) || 'Thêm thất bại', true);
                        }
                    })
                    .catch(function () { showToast('Lỗi kết nối', true); });
            }
            submitCreate(fd);
        });

        // Chọn hình ảnh => mở file picker, upload, cập nhật url.
        onRows(function () {
            document.querySelectorAll('.btn-pick-image').forEach(function (btn) {
                var fileInput = btn.parentNode.querySelector('.file-input');
                btn.addEventListener('click', function () { fileInput.click(); });
                fileInput.addEventListener('change', function () {
                    if (!fileInput.files || !fileInput.files[0]) return;
                    post('upload_product_image', { product_id: rowProductId(fileInput), image: fileInput.files[0] })
                        .then(function (res) {
                            if (res && res.ok) {
                                var viewBtn = btn.parentNode.querySelector('.btn-view-image');
                                if (viewBtn) viewBtn.setAttribute('data-image-url', res.image_url);
                                flash(btn.closest('td'), true);
                                showToast('Đã cập nhật hình ảnh');
                            } else {
                                flash(btn.closest('td'), false);
                                showToast((res && res.message) || 'Upload thất bại', true);
                            }
                            fileInput.value = '';
                        })
                        .catch(function () {
                            flash(btn.closest('td'), false);
                            showToast('Lỗi kết nối', true);
                            fileInput.value = '';
                        });
                });
            });
        });
        /* ----------- Cho bản điện thoại (manage_product_list_mobile.js) -----------
         * Bảng trên trang là nơi giữ số liệu duy nhất: bản điện thoại đọc từ các dòng của bảng, ghi bằng đúng những lệnh ở trên,
         * ghi xong thì sửa luôn dòng đó. Nhờ vậy kéo rộng ra khổ máy tính là thấy số mới, không phải tải lại trang. */
        function rowOf(pid) { return document.querySelector('.product-table tbody tr[data-product-id="' + pid + '"]'); }
        function fieldOf(tr, name) { return tr.querySelector('[data-field="' + name + '"]'); }

        function readRow(tr) {
            var o = { id: parseInt(tr.getAttribute('data-product-id'), 10), discontinued: tr.classList.contains('is-discontinued') };
            tr.querySelectorAll('[data-field]').forEach(function (x) { o[x.getAttribute('data-field')] = x.type === 'checkbox' ? x.checked : x.value; });
            var cat = fieldOf(tr, 'category_id'), sup = tr.querySelector('.supplier-input');
            if (fieldOf(tr, 'common_product_name').getAttribute('data-own') !== '1') o.common_product_name = '';   // ô đang hiện nhờ tên sản phẩm
            o.weight_kg     = Number(o.weight_kg) || 0;
            o.selling_price = Number(o.selling_price) || 0;
            o.category_id   = parseInt(cat.value, 10) || 0;
            o.category_name = o.category_id ? cat.options[cat.selectedIndex].text.trim() : '';
            o.supplier_id   = parseInt(sup.getAttribute('data-supplier-id'), 10) || 0;
            o.supplier_name = o.supplier_id ? sup.value : '';
            o.image_url     = tr.querySelector('.btn-view-image').getAttribute('data-image-url') || '';
            return o;
        }

        /** Ghi xong một ô thì đưa giá trị đó vào dòng của bảng, đúng như máy chủ vừa lưu. */
        function writeRow(tr, name, value) {
            if (!tr) return;
            var x = fieldOf(tr, name), v = String(value).trim();
            if (name === 'supplier_id') {
                var s = SUPPLIERS.filter(function (m) { return m.id === Number(v); })[0];
                x = tr.querySelector('.supplier-input');
                x.value = s ? s.supplier_name : '';
                x.setAttribute('data-supplier-id', s ? s.id : '');
            } else if (x.type === 'checkbox') {
                x.checked = v === '1';
            } else if (name === 'weight_kg' || name === 'selling_price') {
                x.value = String(Number(v) || 0);
            } else {
                x.value = v;
            }
            if (name === 'type') showSupplier(tr, v);
            var c = fieldOf(tr, 'common_product_name');
            if (name === 'common_product_name') c.setAttribute('data-own', v === '' ? '0' : '1');
            if (/product_name$/.test(name) && c.getAttribute('data-own') !== '1') c.value = fieldOf(tr, 'product_name').value;
        }

        /** Lấy lại cả bảng từ máy chủ mà không tải lại trang. */
        function reloadRows() {
            return fetch(location.href, { credentials: 'same-origin' })
                .then(function (r) { return r.text(); })
                .then(function (html) {
                    var fresh = new DOMParser().parseFromString(html, 'text/html').querySelector('.product-table tbody');
                    if (!fresh) throw new Error('Chưa lấy được danh sách mới. Mở lại màn này; máy hỏi thì đăng nhập lại.');
                    document.querySelector('.product-table tbody').replaceWith(document.importNode(fresh, true));
                    rowBinders.forEach(function (f) { f(); });
                    searchInput.dispatchEvent(new Event('input'));
                });
        }

        function must(res, msg) {
            if (res && res.ok) return res;
            throw new Error((res && res.message) || msg);
        }

        window.MPL_CORE = {
            // đọc
            products:   function () { return Array.prototype.map.call(document.querySelectorAll('.product-table tbody tr[data-product-id]'), readRow); },
            product:    function (pid) { var tr = rowOf(pid); return tr ? readRow(tr) : null; },
            categories: Array.prototype.filter.call(addForm.elements.category_id.options, function (x) { return x.value; })
                             .map(function (x) { return { id: Number(x.value), name: x.text.trim() }; }),
            suppliers:  SUPPLIERS,
            imageUrl:   function (rel) { return IMG_BASE + rel; },
            reload:     reloadRows,
            // ghi: lệnh nào hỏng thì Promise báo lỗi kèm câu của máy chủ
            save:       function (pid, name, value) {
                return post('update_product_field', { product_id: pid, field: name, value: value }).then(function (res) {
                    must(res, 'Lưu thất bại');
                    writeRow(rowOf(pid), name, value);
                    return res;                                     // res.warning: tên vừa đổi trùng với sản phẩm khác
                });
            },
            upload:     function (pid, file) {
                return post('upload_product_image', { product_id: pid, image: file }).then(function (res) {
                    var tr = rowOf(pid);
                    must(res, 'Chưa lưu được ảnh');
                    if (tr) tr.querySelector('.btn-view-image').setAttribute('data-image-url', res.image_url);
                    return res.image_url;
                });
            },
            stop:       function (pid, on) {                        // true = ngưng bán, false = bán lại
                return post('set_product_discontinued', { product_id: pid, on: on ? '1' : '0' }).then(function (res) {
                    var tr = rowOf(pid);
                    must(res, 'Không thực hiện được');
                    if (tr) applyDiscontinued(tr, !!res.discontinued);
                });
            },
            remove:     function (pid) {                            // { ok, kept } hoặc { blocked, message, usage, same_name }
                return post('delete_product', { product_id: pid }).then(function (res) {
                    if (!res || !res.blocked) must(res, 'Xóa thất bại');
                    var tr = rowOf(pid);
                    if (res.ok && tr) tr.remove();
                    return res;
                });
            },
            merge:      function (fromId, intoId) {                 // { moved: { nhãn: số } }; bảng lấy mới xong mới trả lời
                return post('merge_product', { from_id: fromId, into_id: intoId }).then(function (res) {
                    must(res, 'Gộp thất bại');
                    var tr = rowOf(fromId);
                    if (tr) tr.remove();
                    return reloadRows().catch(function () { /* đã gộp xong; mất mạng thì lần lấy mới sau sẽ đúng */ }).then(function () { return res; });
                });
            },
            create:     function (data) {                           // { id } hoặc { duplicate, existing }; bảng lấy mới xong mới trả lời
                return post('create_product', data).then(function (res) {
                    if (res && res.duplicate) return res;
                    must(res, 'Thêm thất bại');
                    return reloadRows().catch(function () { /* như trên */ }).then(function () { return res; });
                });
            }
        };
    })();
    </script>
    <script src="<?php echo asset_ver('public/js/admin_factory/data_export_excel.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/admin_factory/sticky_table.js'); ?>"></script>
    <?php /* Bản điện thoại: khung dùng chung + màn này. Trên máy tính không hiện gì. */ ?>
    <script>
        <?php $mpl_uid = (int) (permission_current_user()['id'] ?? 0); ?>
        window.MPL_CONFIG = {
            canEdit:      <?php echo json_encode(permission_user_can_edit('admin_factory', 'admin', 'manage_product_list')); ?>,
            canSuppliers: <?php echo json_encode(in_array($mpl_uid, permission_user_ids_for_view('admin_factory', 'admin', 'manage_supplier_list'), true)); ?>,
            userId:       <?php echo $mpl_uid; ?>
        };
    </script>
    <script src="<?php echo asset_ver('public/js/shared/mobile_app.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/mobile_draft.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/admin_factory/catalog_mobile.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/admin_factory/manage_product_list_mobile.js'); ?>"></script>
</body>

</html>
