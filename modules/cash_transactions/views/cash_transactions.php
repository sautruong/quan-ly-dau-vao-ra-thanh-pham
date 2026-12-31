<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Nhập thu chi</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/dashboard.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/accounting/journal_entry.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/cash_transactions/cash_transactions.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/cash_transactions/purchase_request.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/datetime_picker.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/history_filter.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/invoice_upload.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/photo_tools.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/cash_transactions/pph_cash.css'); ?>">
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
                    <h1>NHẬP THU CHI</h1>
                </div>
                <label for="menu-toggle" class="menu-toggle-btn" aria-label="Mở menu">
                    <i class="fa-solid fa-bars"></i>
                </label>
            </div>
            <nav>
                <ul class="main-tab">
                    <li class="tab-item active">
                        <a href="?mod=cash_transactions&controllers=cash_transactions&action=cash_transactions">Nhập thu chi</a>
                    </li>
                </ul>
            </nav>
            <?php if (permission_can_check_db('cash_transactions', 'cash_transactions', 'cash_transactions')): ?>
            <div class="cdb-actions">
                <button type="button" class="btn-check-db"
                    data-tables="cash_transactions,transactions">
                    <i class="fa-solid fa-database"></i> Check Database
                </button>
            </div>
            <?php endif; ?>
        </div>

        <div class="content">
            <div class="wp-date-picker">
                <label for="record-datetime">Ngày giờ ghi</label>
                <input type="datetime-local" id="record-datetime" class="js-green-datetime js-green-datetime-highlight" step="1">
            </div>

            <div class="edit-batch-banner" id="edit-batch-banner" style="display:none;">
                <span>Đang sửa phiếu: <strong id="edit-batch-label"></strong></span>
                <a href="#" id="cancel-edit-batch">Hủy</a>
            </div>

            <?php render_journal_entry_block('cash_transactions', 'je-card', true, 'none', 'auto', true); ?>
            <script>
                /* Giá trị bút toán chạy theo Số tiền của phiếu: chọn tên nghiệp vụ có mẫu thì không lấy số tiền cũ của mẫu. */
                window.JE_CONFIG = window.JE_CONFIG || {};
                window.JE_CONFIG.amountFromItems = true;
            </script>

            <div class="ct-form" id="ct-form">
                <div class="ct-form-row">
                    <label for="ct-description">Diễn giải</label>
                    <input type="text" id="ct-description" class="ct-input" placeholder="Nội dung thu / chi..." autocomplete="off">
                </div>
                <div class="ct-form-row">
                    <label for="ct-type">Phân loại</label>
                    <select id="ct-type" class="ct-input">
                        <option value="Chi">Chi</option>
                        <option value="Thu">Thu</option>
                    </select>
                </div>
                <div class="ct-form-row">
                    <label for="ct-account">Tài khoản</label>
                    <select id="ct-account" class="ct-input">
                        <option value="TM">TM — Tiền mặt</option>
                        <option value="TG">TG — Tiền gửi</option>
                    </select>
                </div>
                <div class="ct-form-row" id="ct-account-number-row" style="display:none;">
                    <label for="ct-account-number">Số tài khoản</label>
                    <input type="text" id="ct-account-number" class="ct-input" placeholder="Số tài khoản ngân hàng..." autocomplete="off">
                </div>
                <div class="ct-form-row">
                    <label for="ct-amount">Số tiền</label>
                    <input type="text" id="ct-amount" class="ct-input ct-input-amount" inputmode="numeric" placeholder="0" autocomplete="off">
                </div>
            </div>

            <?php /* Hình ảnh đính kèm khoản thu chi: kéo thả · Ctrl+V · Chọn tệp · (điện thoại) Chụp. Ảnh tải lên sau khi bấm Ghi/Sửa. */ ?>
            <div class="ct-photos-box">
                <div class="ct-photos-label"><i class="fa-regular fa-image"></i> Hình ảnh đính kèm <small>(không bắt buộc)</small></div>
                <div class="wp-invoice-upload" id="ct-photo-drop">
                    <div class="iu-dropzone">
                        <p class="ct-photos-hint">Kéo thả ảnh vào đây · bấm vào vùng này rồi <b>Ctrl+V</b> để dán</p>
                        <div class="ct-photos-btns">
                            <button type="button" class="iu-btn-choose">Chọn tệp</button>
                            <button type="button" class="ct-photo-cam-btn" id="ct-photo-cam-btn"><i class="fa-solid fa-camera"></i> Chụp</button>
                        </div>
                        <input type="file" class="iu-input" multiple accept="image/*" hidden>
                        <input type="file" id="ct-photo-cam-input" accept="image/*" capture="environment" hidden>
                    </div>
                    <div class="iu-preview"></div>
                </div>
            </div>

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
                    <p>Lịch sử</p>
                </div>
                <?php /* Sổ nhà cung cấp CHI PHÍ (riêng, không lẫn nhà cung cấp mua hàng) — dùng ở view Hình ảnh mua hàng › tab Chi phí.
                         Đặt NGOÀI .history-filter: nhóm đó bị ẩn hết trên điện thoại (history_filter.css), còn nút này cần dùng được cả ở đó. */ ?>
                <button type="button" class="pr-manage-btn ct-supplier-book-btn" id="ct-supplier-book-btn" title="Danh sách nhà cung cấp dùng cho chi phí">
                    <i class="fa-solid fa-address-book"></i> Danh sách nhà cung cấp
                </button>
                <div class="history-filter" id="history-filter">
                <?php /* QL danh sách đề nghị mua đồ: nằm cạnh TRÁI bộ lọc từ ngày–đến ngày (yêu cầu 19/11/2026). */ ?>
                <button type="button" class="pr-manage-btn" id="pr-manage-btn" title="Thêm / sửa / xóa danh sách đề nghị mua đồ">
                    <i class="fa-solid fa-list-check"></i> QL danh sách đề nghị
                </button>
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
                                <button type="button" class="th-filter-btn" id="hf-keyword-btn" title="Lọc theo diễn giải">
                                    <i class="fa-solid fa-filter"></i>
                                </button>
                                <div class="th-filter-pop" id="hf-keyword-pop">
                                    <input type="text" id="hf-keyword" placeholder="Lọc theo diễn giải..." autocomplete="off">
                                </div>
                            </div>
                        </td>
                        <td class="ct-photos-th">Hình ảnh</td>
                        <td>Thao tác</td>
                    </tr>
                </thead>
                <tbody id="history-tbody"></tbody>
            </table>
            <div class="history-pagination" id="history-pagination"></div>
        </div>


    </div>

    <script>
        window.CT_CONFIG = {
            baseUrl: '?mod=cash_transactions&controllers=cash_transactions&action=',
            canEdit: <?php echo !isset($can_edit) || $can_edit ? 'true' : 'false'; ?>
        };
        window.CT_DATA = {
            history: <?php echo json_encode($history ?? [], JSON_UNESCAPED_UNICODE); ?>,
            userId: <?php echo (int) (permission_current_user()['id'] ?? 0); ?>
        };
    </script>
    <script src="<?php echo asset_ver('public/js/accounting/journal_entry.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/invoice_dropzone.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/photo_tools.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/cash_transactions/pph_cash.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/cash_transactions/cash_transactions.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/cash_transactions/pr_common.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/cash_transactions/pr_catalog.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/check_database.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/datetime_picker.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
    <?php /* Bản điện thoại: khung dùng chung + màn này. Trên máy tính không hiện gì. */ ?>
    <script src="<?php echo asset_ver('public/js/shared/mobile_app.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/mobile_draft.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/mobile_receipt.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/accounting/journal_entry_mobile.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/cash_transactions/cash_transactions_mobile.js'); ?>"></script>
</body>

</html>