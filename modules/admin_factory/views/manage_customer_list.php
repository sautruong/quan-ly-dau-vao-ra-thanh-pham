<?php
defined('APPPATH') OR exit('Không được quyền truy cập phần này');
/** @var array $customers */
/** @var array $branch_customers  khách con của chi nhánh (libraries/branch_customers.php: bc_list()) */
$customers = isset($customers) && is_array($customers) ? $customers : [];
$branch_customers = isset($branch_customers) && is_array($branch_customers) ? $branch_customers : [];
$ajax_base = '?mod=admin_factory&controllers=admin&action=';
// Khách mẹ cho drawer "+ Thêm" và ô chọn khách mẹ của từng dòng khách con.
$bc_parents = [];
foreach ($customers as $c) {
    $bc_parents[] = ['id' => (int) $c['id'], 'name' => (string) ($c['name'] ?? ''), 'short' => (string) ($c['short_name'] ?? ''), 'color' => (string) ($c['secondary_color'] ?? '')];
}
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>QUẢN LÝ DANH SÁCH KHÁCH HÀNG</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/dashboard.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/investment_products.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/accounting/journal_entry.css'); ?>">
    <style>
        .admin-table { width: 100%; border-collapse: collapse; font-size: 13px; }
        .admin-table th, .admin-table td { border: 1px solid #ccc; padding: 6px; vertical-align: middle; text-align: left; }
        .admin-table thead th { background: #f0f3f7; font-weight: 600; text-align: center; }
        /* Input/select trong td: ẩn viền mặc định, chỉ hiện khi hover/focus. */
        .admin-table input[type="text"], .admin-table input[type="number"], .admin-table select {
            width: 100%; box-sizing: border-box; padding: 4px 6px;
            border: 1px solid transparent; border-radius: 4px; background: transparent;
            transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease;
        }
        .admin-table input[type="text"]:hover, .admin-table input[type="number"]:hover, .admin-table select:hover {
            border-color: #d0d4da; background: #fff;
        }
        .admin-table input[type="text"]:focus, .admin-table input[type="number"]:focus, .admin-table select:focus {
            border-color: #16a34a; background: #fff; outline: none;
            box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.15);
        }
        .col-name        { min-width: 240px; }
        .col-short-name  { min-width: 140px; }
        .col-address     { min-width: 280px; }
        .col-receiver    { min-width: 180px; }
        .col-phone       { min-width: 130px; }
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
            background: #fff; color: #b22; border: 1px solid #e0a8a8;
            padding: 4px 10px; border-radius: 4px; cursor: pointer; font-size: 12px;
        }
        .btn-delete:hover { background: #fde2e2; }
        .col-action { min-width: 80px; text-align: center; }

        /* ----- Màu nhận diện thứ cấp ----- */
        .col-color { min-width: 150px; text-align: center; }
        .color-picker {
            display: inline-flex; align-items: center; gap: 8px;
            padding: 4px 10px; border: 1px solid #d0d4da; border-radius: 6px;
            cursor: pointer; background: #fff; transition: border-color .15s ease, box-shadow .15s ease;
        }
        .color-picker:hover { border-color: #16a34a; box-shadow: 0 0 0 2px rgba(22,163,74,0.12); }
        .color-swatch {
            width: 20px; height: 20px; border-radius: 50%;
            border: 1px solid rgba(0,0,0,0.15); flex-shrink: 0; display: inline-block;
        }
        .color-text { font-size: 12px; color: #374151; }
        /* Ẩn input color gốc — click vào label vẫn mở bảng RGB của trình duyệt. */
        .color-picker input[type="color"] {
            position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none;
        }

        .modal-backdrop {
            position: fixed; inset: 0; background: rgba(0,0,0,0.4);
            display: none; align-items: flex-start; justify-content: center;
            z-index: 1000; padding: 40px 0; overflow-y: auto;
        }
        .modal-backdrop.show { display: flex; }
        .modal {
            background: #fff; border-radius: 6px; width: 600px; max-width: 90vw;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .modal-header { padding: 12px 16px; border-bottom: 1px solid #e1e4e8; font-weight: 600; font-size: 14px; }
        .modal-body   {
            padding: 16px; display: grid; grid-template-columns: 170px 1fr;
            gap: 10px 14px; align-items: center;
        }
        .modal-body label { font-size: 13px; }
        .modal-body input[type="text"] {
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

        /* ----- 2 tab: Khách hàng | Danh sách khách của chi nhánh (2/12/2026) ----- */
        .mc-tabs { display: flex; gap: 6px; padding: 8px 0 0; border-bottom: 1px solid #d9dee5; margin: 0 0 10px; flex-wrap: wrap; }
        .mc-tab {
            border: 1px solid transparent; border-bottom: 0; background: transparent; cursor: pointer;
            padding: 8px 16px; font-size: 13px; font-weight: 600; color: #4b5563; border-radius: 8px 8px 0 0;
            display: inline-flex; align-items: center; gap: 8px; position: relative; top: 1px;
        }
        .mc-tab:hover { background: #f3f6f9; color: #111827; }
        .mc-tab.is-active { background: #fff; border-color: #d9dee5; color: #096926; }
        .mc-tab .mc-tab-n {
            min-width: 20px; padding: 1px 6px; border-radius: 999px; background: #e5e7eb; color: #374151;
            font-size: 11.5px; font-weight: 700; text-align: center;
        }
        .mc-tab.is-active .mc-tab-n { background: #dcfce7; color: #166534; }
        /* Mỗi tab là 1 khung tự bố trí y hệt .content (cột, căn giữa) để tab "Khách hàng" hiển thị đúng như trước khi có tab. */
        .mc-pane { align-self: stretch; display: flex; flex-direction: column; align-items: center; }
        .mc-pane[hidden] { display: none; }
        /* Tab chi nhánh: 8 cột nên căn TRÁI + cuộn ngang khi màn hẹp (căn giữa thì phần tràn bị xén mất bên trái, không cuộn tới được). */
        #mcPaneBranch { align-items: stretch; }
        #mcTableBranch .col-parent, #mcTableBranch .col-bc-name { min-width: 180px; }
        #mcTableBranch .col-short-name { min-width: 100px; }
        #mcTableBranch .col-address { min-width: 230px; }
        #mcTableBranch .col-receiver { min-width: 140px; }
        #mcTableBranch .col-phone { min-width: 115px; }
        #mcTableBranch .col-color { min-width: 130px; }
        #mcTableBranch .col-action { min-width: 70px; }
        .mc-note { margin: 12px 0 0; padding: 8px 12px; border-radius: 6px; background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; font-size: 12.5px; line-height: 1.5; }
        .col-parent { min-width: 200px; }
        .col-bc-name { min-width: 200px; }
        .color-reset { border: 0; background: transparent; color: #2563eb; cursor: pointer; font-size: 11.5px; padding: 2px 4px; display: block; margin: 3px auto 0; }
        .color-reset:hover { text-decoration: underline; }
        .btn-delete.is-hide { color: #92400e; border-color: #e8cf94; }
    </style>
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/branch_customer_drawer.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/admin_factory/admin_table_mobile.css'); ?>">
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
                    <li class="tab-item">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_product_list">Danh sách sản phẩm</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_material_list">Danh sách NVL</a>
                    </li>
                    <li class="tab-item active">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_customer_list">Danh sách khách hàng</a>
                    </li>
                    <li class="tab-item">
                        <a href="?mod=admin_factory&controllers=admin&action=manage_supplier_list">Danh sách nhà cung cấp</a>
                    </li>
                </ul>
            </nav>
        </div>

        <div class="content">
            <!-- 2 tab (2/12/2026): "Khách hàng" = màn cũ giữ NGUYÊN; "Danh sách khách của chi nhánh" = sổ riêng các khách con
                 (Khách A ở Cà Mau, Khách B ở Kiên Giang… thuộc khách mẹ PLHCM). Sổ này KHÔNG đụng bảng customers nên mọi logic cũ
                 (bán hàng, công nợ, báo cáo, xuất kho) chạy y như trước. -->
            <div class="mc-tabs" data-sticky-top role="tablist">
                <button type="button" class="mc-tab is-active" id="mcTabMain" data-tab="main" role="tab" aria-selected="true">
                    <i class="fa-solid fa-users"></i> Khách hàng <span class="mc-tab-n"><?php echo count($customers); ?></span>
                </button>
                <button type="button" class="mc-tab" id="mcTabBranch" data-tab="branch" role="tab" aria-selected="false">
                    <i class="fa-solid fa-diagram-project"></i> Danh sách khách của chi nhánh <span class="mc-tab-n" id="mcBranchCount"><?php echo count($branch_customers); ?></span>
                </button>
            </div>

            <section id="mcPaneMain" class="mc-pane" role="tabpanel">
            <div class="toolbar" data-sticky-top>
                <input type="text" class="search-input" id="searchInput" placeholder="Tìm theo tên khách hàng...">
                <div class="toolbar-actions" style="display:flex;gap:8px;">
                    <button type="button" class="btn-export-excel" data-export-excel data-export-target="#mcTableMain"
                        style="background:#1d6f42;color:#fff;border:0;padding:7px 14px;border-radius:4px;cursor:pointer;font-size:13px;">
                        <i class="fa-solid fa-file-excel"></i> Xuất Excel
                    </button>
                    <button type="button" class="btn-add" id="btnOpenAdd">+ Thêm</button>
                </div>
            </div>
            <table class="admin-table" id="mcTableMain" data-sticky-thead>
                <thead>
                    <tr>
                        <th class="col-name">Tên khách hàng</th>
                        <th class="col-short-name">Tên viết tắt</th>
                        <th class="col-address">Địa chỉ</th>
                        <th class="col-receiver">Người nhận</th>
                        <th class="col-phone">Số điện thoại</th>
                        <th class="col-color">Màu nhận diện thứ cấp</th>
                        <th class="col-action">Thao tác</th>
                    </tr>
                </thead>
                <tbody>
                <?php if (empty($customers)): ?>
                    <tr><td colspan="7" style="text-align:center; padding:16px;">Chưa có khách hàng</td></tr>
                <?php else: foreach ($customers as $c):
                    $cid       = (int) $c['id'];
                    $name      = htmlspecialchars((string) ($c['name'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $short     = htmlspecialchars((string) ($c['short_name'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $address   = htmlspecialchars((string) ($c['address'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $receiver  = htmlspecialchars((string) ($c['receiver'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $phone     = htmlspecialchars((string) ($c['phone'] ?? ''), ENT_QUOTES, 'UTF-8');
                    $color     = (string) ($c['secondary_color'] ?? '');
                    if (!preg_match('/^#[0-9a-fA-F]{6}$/', $color)) { $color = '#000000'; }
                    $color     = htmlspecialchars($color, ENT_QUOTES, 'UTF-8');
                ?>
                    <tr data-customer-id="<?php echo $cid; ?>">
                        <td class="col-name">
                            <input type="text" data-field="name" value="<?php echo $name; ?>">
                        </td>
                        <td class="col-short-name">
                            <input type="text" data-field="short_name" value="<?php echo $short; ?>">
                        </td>
                        <td class="col-address">
                            <input type="text" data-field="address" value="<?php echo $address; ?>">
                        </td>
                        <td class="col-receiver">
                            <input type="text" data-field="receiver" value="<?php echo $receiver; ?>">
                        </td>
                        <td class="col-phone">
                            <input type="text" data-field="phone" value="<?php echo $phone; ?>">
                        </td>
                        <td class="col-color">
                            <label class="color-picker" title="Chọn màu nhận diện cho chi nhánh">
                                <span class="color-swatch" style="background:<?php echo $color; ?>"></span>
                                <span class="color-text">Chọn màu</span>
                                <input type="color" data-field="secondary_color" value="<?php echo $color; ?>">
                            </label>
                        </td>
                        <td class="col-action">
                            <button type="button" class="btn-delete" data-action="delete-customer">Xóa</button>
                        </td>
                    </tr>
                <?php endforeach; endif; ?>
                </tbody>
            </table>
            </section>

            <!-- ====== TAB 2: DANH SÁCH KHÁCH CỦA CHI NHÁNH ====== -->
            <section id="mcPaneBranch" class="mc-pane" role="tabpanel" hidden>
            <div class="toolbar" data-sticky-top>
                <input type="text" class="search-input" id="searchBranch" placeholder="Tìm theo khách mẹ / khách con / địa chỉ...">
                <div class="toolbar-actions" style="display:flex;gap:8px;">
                    <button type="button" class="btn-export-excel" data-export-excel data-export-target="#mcTableBranch"
                        style="background:#1d6f42;color:#fff;border:0;padding:7px 14px;border-radius:4px;cursor:pointer;font-size:13px;">
                        <i class="fa-solid fa-file-excel"></i> Xuất Excel
                    </button>
                    <button type="button" class="btn-add" id="btnOpenAddBranch">+ Thêm</button>
                </div>
            </div>
            <table class="admin-table" id="mcTableBranch" data-sticky-thead>
                <thead>
                    <tr>
                        <th class="col-parent">Tên khách mẹ</th>
                        <th class="col-bc-name">Tên khách con</th>
                        <th class="col-short-name">Tên viết tắt</th>
                        <th class="col-address">Địa chỉ</th>
                        <th class="col-receiver">Người nhận</th>
                        <th class="col-phone">Số điện thoại</th>
                        <th class="col-color">Màu thứ cấp</th>
                        <th class="col-action">Thao tác</th>
                    </tr>
                </thead>
                <tbody id="mcBranchBody">
                <?php if (empty($branch_customers)): ?>
                    <tr class="empty-row" id="mcBranchEmpty"><td colspan="8" style="text-align:center; padding:16px;">Chưa có khách con nào — bấm "+ Thêm" để tạo.</td></tr>
                <?php else: foreach ($branch_customers as $b):
                    $bid     = (int) $b['id'];
                    $bcolor  = htmlspecialchars((string) $b['color'], ENT_QUOTES, 'UTF-8');
                    $hasOwn  = ((string) $b['own_color'] !== '');
                ?>
                    <tr data-bc-id="<?php echo $bid; ?>">
                        <td class="col-parent">
                            <select data-field="parent_customer_id" data-prev="<?php echo (int) $b['parent_id']; ?>">
                                <?php foreach ($customers as $c):
                                    // Tên viết tắt trước (PLHCM — CÔNG TY…) để cột hẹp vẫn nhận ra khách mẹ.
                                    $c_short = trim((string) ($c['short_name'] ?? ''));
                                    $c_name  = (string) ($c['name'] ?? '');
                                    $c_text  = ($c_short !== '' && $c_short !== $c_name) ? ($c_short . ' — ' . $c_name) : $c_name;
                                ?>
                                    <option value="<?php echo (int) $c['id']; ?>"<?php echo ((int) $c['id'] === (int) $b['parent_id']) ? ' selected' : ''; ?>><?php echo htmlspecialchars($c_text, ENT_QUOTES, 'UTF-8'); ?></option>
                                <?php endforeach; ?>
                            </select>
                        </td>
                        <td class="col-bc-name"><input type="text" data-field="name" value="<?php echo htmlspecialchars((string) $b['name'], ENT_QUOTES, 'UTF-8'); ?>"></td>
                        <td class="col-short-name"><input type="text" data-field="short_name" value="<?php echo htmlspecialchars((string) $b['short'], ENT_QUOTES, 'UTF-8'); ?>"></td>
                        <td class="col-address"><input type="text" data-field="address" value="<?php echo htmlspecialchars((string) $b['address'], ENT_QUOTES, 'UTF-8'); ?>"></td>
                        <td class="col-receiver"><input type="text" data-field="receiver" value="<?php echo htmlspecialchars((string) $b['receiver'], ENT_QUOTES, 'UTF-8'); ?>"></td>
                        <td class="col-phone"><input type="text" data-field="phone" value="<?php echo htmlspecialchars((string) $b['phone'], ENT_QUOTES, 'UTF-8'); ?>"></td>
                        <td class="col-color">
                            <label class="color-picker" title="Chọn màu nhận diện của khách con">
                                <span class="color-swatch" style="background:<?php echo $bcolor; ?>"></span>
                                <span class="color-text"><?php echo $hasOwn ? 'Màu riêng' : 'Theo khách mẹ'; ?></span>
                                <input type="color" data-field="secondary_color" value="<?php echo $bcolor; ?>">
                            </label>
                            <button type="button" class="color-reset" data-action="reset-bc-color"<?php echo $hasOwn ? '' : ' hidden'; ?>>Dùng màu khách mẹ</button>
                        </td>
                        <td class="col-action">
                            <button type="button" class="btn-delete" data-action="delete-bc">Xóa</button>
                        </td>
                    </tr>
                <?php endforeach; endif; ?>
                </tbody>
            </table>
            <!-- Chú thích để DƯỚI bảng: đặt trên bảng sẽ bị dải trắng của tiêu đề cố định (sticky_table.js) che mất. -->
            <p class="mc-note">
                Khách con của chi nhánh (vd PLHCM có Khách A ở Cà Mau, Khách B ở Kiên Giang). Chọn khách con ở <b>Đơn hàng từ chi nhánh › Thêm đơn hàng thủ công</b>
                thì <b>tên, điểm đến, liên hệ</b> trên phiếu soạn của kho là của khách con; còn <b>doanh số, khối lượng, xuất kho bán hàng</b> vẫn tính cho khách mẹ.
            </p>
            </section>
        </div>
    </div>

    <!-- Modal: Thêm khách hàng -->
    <div class="modal-backdrop" id="addModal">
        <div class="modal">
            <div class="modal-header">Thêm khách hàng mới</div>
            <form id="addForm">
                <div class="modal-body">
                    <label>Tên khách hàng</label>
                    <input type="text" name="name" required>

                    <label>Tên viết tắt</label>
                    <input type="text" name="short_name">

                    <label>Địa chỉ</label>
                    <input type="text" name="address">

                    <label>Người nhận</label>
                    <input type="text" name="receiver">

                    <label>Số điện thoại</label>
                    <input type="text" name="phone">

                    <label>Màu nhận diện thứ cấp</label>
                    <label class="color-picker" title="Chọn màu nhận diện cho chi nhánh" style="justify-self:start;">
                        <span class="color-swatch" style="background:#000000"></span>
                        <span class="color-text">Chọn màu</span>
                        <input type="color" name="secondary_color" value="#000000">
                    </label>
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
        var AJAX_BASE = <?php echo json_encode($ajax_base); ?>;

        /* Lọc bảng theo tên khách hàng. */
        var searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                var kw = searchInput.value.trim().toLowerCase();
                document.querySelectorAll('.admin-table tbody tr[data-customer-id]').forEach(function (tr) {
                    var inp  = tr.querySelector('input[data-field="name"]');
                    var name = inp ? inp.value.toLowerCase() : '';
                    tr.style.display = (kw === '' || name.indexOf(kw) !== -1) ? '' : 'none';
                });
            });
        }

        function showToast(msg, isErr) {
            var t = document.getElementById('toast');
            t.textContent = msg;
            t.classList.toggle('err', !!isErr);
            t.classList.add('show');
            clearTimeout(t._timer);
            t._timer = setTimeout(function () { t.classList.remove('show'); }, 1800);
        }
        function flash(cell, ok) {
            if (!cell) return;
            cell.classList.remove('save-flash', 'ok', 'err');
            void cell.offsetWidth;
            cell.classList.add('save-flash', ok ? 'ok' : 'err');
            setTimeout(function () { cell.classList.remove('save-flash', 'ok', 'err'); }, 600);
        }
        function rowCustomerId(el) {
            var tr = el.closest('tr');
            return tr ? parseInt(tr.getAttribute('data-customer-id'), 10) : 0;
        }
        function saveField(customerId, field, value, cell) {
            var fd = new FormData();
            fd.append('customer_id', customerId);
            fd.append('field', field);
            fd.append('value', value);
            return fetch(AJAX_BASE + 'update_customer_field', { method: 'POST', body: fd, credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (res && res.ok) flash(cell, true);
                    else { flash(cell, false); showToast((res && res.message) || 'Lưu thất bại', true); }
                })
                .catch(function () { flash(cell, false); showToast('Lỗi kết nối', true); });
        }

        document.querySelectorAll('#mcTableMain input[data-field]').forEach(function (input) {
            input.addEventListener('change', function () {
                saveField(rowCustomerId(input), input.getAttribute('data-field'), input.value, input.closest('td'));
            });
        });

        /* Đồng bộ ô màu (swatch) khi chọn màu — cả lúc kéo (input) lẫn khi đóng (change). */
        function syncSwatch(colorInput) {
            var sw = colorInput.parentNode.querySelector('.color-swatch');
            if (sw) sw.style.background = colorInput.value;
        }
        document.querySelectorAll('#mcTableMain input[type="color"], #addForm input[type="color"]').forEach(function (ci) {
            ci.addEventListener('input', function () { syncSwatch(ci); });
            ci.addEventListener('change', function () { syncSwatch(ci); });
        });

        /* ----------- Xoá dòng ----------- */
        document.querySelectorAll('[data-action="delete-customer"]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var cid = rowCustomerId(btn);
                if (!cid) return;
                var tr = btn.closest('tr');
                var nameInput = tr.querySelector('input[data-field="name"]');
                var name = nameInput ? nameInput.value : ('#' + cid);
                if (!confirm('Xóa khách hàng "' + name + '"? Thao tác này không thể hoàn tác.')) return;
                var fd = new FormData();
                fd.append('customer_id', cid);
                fetch(AJAX_BASE + 'delete_customer', { method: 'POST', body: fd, credentials: 'same-origin' })
                    .then(function (r) { return r.json(); })
                    .then(function (res) {
                        if (res && res.ok) {
                            showToast('Đã xóa khách hàng');
                            setTimeout(function () { location.reload(); }, 350);
                        } else {
                            showToast((res && res.message) || 'Xóa thất bại', true);
                        }
                    })
                    .catch(function () { showToast('Lỗi kết nối', true); });
            });
        });

        /* ----------- Modal Thêm ----------- */
        var addModal = document.getElementById('addModal');
        var addForm  = document.getElementById('addForm');
        document.getElementById('btnOpenAdd').addEventListener('click', function () {
            addForm.reset();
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
            fetch(AJAX_BASE + 'create_customer', { method: 'POST', body: fd, credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (res && res.ok) {
                        showToast('Đã thêm khách hàng');
                        setTimeout(function () { location.reload(); }, 350);
                    } else {
                        showToast((res && res.message) || 'Thêm thất bại', true);
                    }
                })
                .catch(function () { showToast('Lỗi kết nối', true); });
        });

        /* =====================================================================
           TAB 2 — DANH SÁCH KHÁCH CỦA CHI NHÁNH (khách con của khách mẹ)
           Sửa trực tiếp từng ô như tab 1; "+ Thêm" mở drawer dùng chung với màn Thêm đơn hàng thủ công.
           ===================================================================== */
        var BC_PARENTS = <?php echo json_encode($bc_parents, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP); ?>;
        var paneMain = document.getElementById('mcPaneMain');
        var paneBranch = document.getElementById('mcPaneBranch');
        var tabMain = document.getElementById('mcTabMain');
        var tabBranch = document.getElementById('mcTabBranch');
        var bcBody = document.getElementById('mcBranchBody');

        /* Chuyển tab; ghi #branch vào địa chỉ để tải lại trang (sau thêm/xoá) vẫn ở đúng tab. */
        function showTab(name) {
            var isBranch = (name === 'branch');
            paneMain.hidden = isBranch;
            paneBranch.hidden = !isBranch;
            tabMain.classList.toggle('is-active', !isBranch);
            tabBranch.classList.toggle('is-active', isBranch);
            tabMain.setAttribute('aria-selected', isBranch ? 'false' : 'true');
            tabBranch.setAttribute('aria-selected', isBranch ? 'true' : 'false');
            setHash(isBranch ? '#branch' : '');
            window.dispatchEvent(new Event('resize'));   // sticky_table.js đo lại chiều cao các cụm ghim theo tab đang hiện
        }
        /* Trang có thẻ base-href (do libraries/nav.php tự chèn) nên KHÔNG được truyền '#branch' trần cho replaceState (bị dịch thành "/#branch",
           mất đường dẫn + query): luôn ghép đủ pathname + search. CẤM viết chuỗi mở thẻ base (dấu nhỏ hơn + chữ base) vào view, kể cả trong
           chú thích: nav_inject_base_tag() thấy chuỗi đó là bỏ chèn thẻ thật -> mất sạch CSS/JS. */
        function setHash(h) {
            try { history.replaceState(null, '', location.pathname + location.search + h); } catch (e) {}
        }
        tabMain.addEventListener('click', function () { showTab('main'); });
        tabBranch.addEventListener('click', function () { showTab('branch'); });
        if (location.hash === '#branch') showTab('branch');

        function bcRowId(el) {
            var tr = el.closest('tr');
            return tr ? parseInt(tr.getAttribute('data-bc-id'), 10) : 0;
        }
        function bcSave(id, field, value, cell) {
            var fd = new FormData();
            fd.append('id', id);
            fd.append('field', field);
            fd.append('value', value);
            return fetch(AJAX_BASE + 'update_branch_customer_field', { method: 'POST', body: fd, credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (res && res.ok) { flash(cell, true); return res; }
                    flash(cell, false);
                    showToast((res && res.message) || 'Lưu thất bại', true);
                    return null;
                })
                .catch(function () { flash(cell, false); showToast('Lỗi kết nối', true); return null; });
        }
        /* Ô màu của 1 dòng: hiện màu thực dùng + nhãn "Màu riêng" / "Theo khách mẹ" + nút đặt lại. */
        function bcPaintColor(tr, color, own) {
            var ci = tr.querySelector('input[type="color"]');
            if (ci && /^#[0-9a-f]{6}$/i.test(color || '')) { ci.value = color; ci.defaultValue = color; syncSwatch(ci); }
            var tx = tr.querySelector('.color-text'); if (tx) tx.textContent = own ? 'Màu riêng' : 'Theo khách mẹ';
            var rb = tr.querySelector('[data-action="reset-bc-color"]'); if (rb) rb.hidden = !own;
        }

        bcBody.addEventListener('input', function (e) {
            if (e.target.type === 'color') syncSwatch(e.target);
        });
        bcBody.addEventListener('change', function (e) {
            var el = e.target;
            var field = el.getAttribute && el.getAttribute('data-field');
            if (!field) return;
            var tr = el.closest('tr');
            var id = bcRowId(el);
            if (!id) return;
            bcSave(id, field, el.value, el.closest('td')).then(function (res) {
                if (!res) {   // lỗi -> trả ô về giá trị đã lưu
                    if (el.tagName === 'SELECT') el.value = el.getAttribute('data-prev');
                    else { el.value = el.defaultValue; if (el.type === 'color') syncSwatch(el); }
                    return;
                }
                if (el.tagName === 'SELECT') el.setAttribute('data-prev', el.value);
                else el.defaultValue = el.value;
                var row = res.row || {};
                if (field === 'secondary_color') bcPaintColor(tr, row.color, !!row.own_color);
                if (field === 'parent_customer_id' && !row.own_color) bcPaintColor(tr, row.color, false);   // chưa có màu riêng -> màu theo khách mẹ mới
            });
        });
        bcBody.addEventListener('click', function (e) {
            var rb = e.target.closest('[data-action="reset-bc-color"]');
            if (rb) {
                var trc = rb.closest('tr');
                bcSave(bcRowId(rb), 'secondary_color', '', rb.closest('td')).then(function (res) {
                    if (res && res.row) bcPaintColor(trc, res.row.color, false);
                });
                return;
            }
            var del = e.target.closest('[data-action="delete-bc"]');
            if (!del) return;
            var tr = del.closest('tr');
            var id = bcRowId(del);
            if (!id) return;
            var nm = tr.querySelector('input[data-field="name"]');
            if (!confirm('Xóa khách con "' + (nm ? nm.value : ('#' + id)) + '"?')) return;
            var fd = new FormData();
            fd.append('id', id);
            fetch(AJAX_BASE + 'delete_branch_customer', { method: 'POST', body: fd, credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (res && res.ok) {
                        showToast(res.message || 'Đã xóa khách con');
                        setTimeout(function () { location.reload(); }, res.mode === 'hidden' ? 1400 : 350);
                    } else {
                        showToast((res && res.message) || 'Xóa thất bại', true);
                    }
                })
                .catch(function () { showToast('Lỗi kết nối', true); });
        });

        /* Tìm theo khách mẹ / khách con / viết tắt / địa chỉ / người nhận / điện thoại. */
        var searchBranch = document.getElementById('searchBranch');
        if (searchBranch) {
            searchBranch.addEventListener('input', function () {
                var kw = searchBranch.value.trim().toLowerCase();
                bcBody.querySelectorAll('tr[data-bc-id]').forEach(function (tr) {
                    var hay = '';
                    tr.querySelectorAll('input[type="text"]').forEach(function (i) { hay += ' ' + i.value; });
                    var sel = tr.querySelector('select');
                    if (sel && sel.options[sel.selectedIndex]) hay += ' ' + sel.options[sel.selectedIndex].text;
                    tr.style.display = (kw === '' || hay.toLowerCase().indexOf(kw) !== -1) ? '' : 'none';
                });
            });
        }

        /* "+ Thêm" -> drawer (cùng drawer với màn Thêm đơn hàng thủ công). Lưu xong tải lại, vẫn ở tab này nhờ #branch. */
        document.getElementById('btnOpenAddBranch').addEventListener('click', function () {
            if (!window.BranchCustomerDrawer) { showToast('Chưa tải được ô thêm khách. Tải lại trang.', true); return; }
            window.BranchCustomerDrawer.open({
                url: AJAX_BASE + 'create_branch_customer',
                parents: BC_PARENTS,
                parentId: 0,
                onSaved: function () {
                    showToast('Đã thêm khách con');
                    if (location.hash !== '#branch') setHash('#branch');
                    setTimeout(function () { location.reload(); }, 350);
                }
            });
        });
    })();
    </script>
    <script src="<?php echo asset_ver('public/js/shared/branch_customer_drawer.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/admin_factory/data_export_excel.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/admin_factory/sticky_table.js'); ?>"></script>
</body>

</html>
