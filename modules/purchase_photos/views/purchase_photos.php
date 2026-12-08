<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Hình ảnh mua hàng</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/inventory_management/dashboard.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/invoice_upload.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/photo_tools.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/datetime_picker.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/purchase_photos/purchase_photos.css'); ?>">
</head>

<body class="pph-page">
    <div id="wrapper">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>

        <div class="content pph">

            <div class="pph-grid">

                <?php /* Cột TRÁI = một thẻ cha gồm 2 tab + form (máy tính: khung trắng bo góc; điện thoại: không khung, chỉ xếp dọc như trước).
                         Trước 3/12/2026 hai tab nằm NGOÀI lưới nên không thể gom chung một thẻ với form. */ ?>
                <div class="pph-left" id="pph-left">

                <!-- Hai tab: Mua hàng (ảnh liên quan phiếu Nhập mua hàng hóa) | Chi phí (ảnh liên quan khoản chi ở Nhập thu chi) -->
                <div class="pph-tabs" id="pph-tabs" role="tablist">
                    <button type="button" class="pph-tab on" data-kind="purchase" role="tab" aria-selected="true">
                        <i class="fa-solid fa-cart-flatbed"></i> Mua hàng
                    </button>
                    <button type="button" class="pph-tab" data-kind="expense" role="tab" aria-selected="false">
                        <i class="fa-solid fa-receipt"></i> Chi phí
                    </button>
                </div>

                <!-- ============ FORM: tạo / sửa phiếu ảnh ============ -->
                <section class="pph-card pph-form" id="pph-form">
                    <div class="pph-card-head">
                        <h2 id="pph-form-title">Phiếu ảnh mới</h2>
                        <button type="button" class="pph-link" id="pph-form-cancel" hidden>Hủy sửa</button>
                    </div>

                    <!-- Đang sửa mà bấm tab kia = CHUYỂN phiếu sang tab đó (nhập nhầm): báo trước, chỉ ghi khi bấm Lưu -->
                    <div class="pph-move" id="pph-move" role="status" hidden>
                        <i class="fa-solid fa-right-left" aria-hidden="true"></i>
                        <div id="pph-move-text"></div>
                    </div>

                    <?php /* Ngày ghi dùng bộ chọn ngày CHUNG của app ở chế độ CHỈ NGÀY (data-date-only): máy tính hiện nút ngày màu xanh;
                             điện thoại (≤768px) ẨN ô này, thay bằng icon LỊCH trên header — bấm để đổi ngày (xem public/js/shared/datetime_picker.js).
                             Giá trị là datetime-local, phần giờ cố định 00:00:00 và không dùng tới. */ ?>
                    <div class="pph-field">
                        <label for="pph-date">Ngày ghi</label>
                        <input type="datetime-local" id="pph-date" class="pph-input js-green-datetime" data-date-only="1" step="1"
                               value="<?php echo htmlspecialchars((string) ($today ?? date('Y-m-d')), ENT_QUOTES, 'UTF-8'); ?>T00:00:00">
                    </div>

                    <div class="pph-field">
                        <label for="pph-sup-input">Tên nhà cung cấp</label>
                        <div class="pph-combo" id="pph-combo">
                            <i class="fa-solid fa-magnifying-glass pph-combo-ic"></i>
                            <input type="text" id="pph-sup-input" class="pph-input" placeholder="Tìm theo tên viết tắt…" autocomplete="off">
                            <button type="button" class="pph-combo-add" id="pph-sup-add" title="Thêm nhanh nhà cung cấp" aria-label="Thêm nhanh nhà cung cấp">
                                <i class="fa-solid fa-plus"></i>
                            </button>
                            <ul class="pph-combo-list" id="pph-sup-list" hidden></ul>
                        </div>
                        <div class="pph-chip" id="pph-sup-chip" hidden>
                            <span class="pph-chip-main"><b id="pph-chip-short"></b><small id="pph-chip-name"></small></span>
                            <button type="button" id="pph-chip-clear" aria-label="Bỏ chọn nhà cung cấp">&times;</button>
                        </div>
                    </div>

                    <!-- Cảnh báo MỀM: phiếu thứ 2 trở đi của cùng NCC trong ngày — chỉ nhắc, không chặn lưu -->
                    <div class="pph-warn" id="pph-dup-warn" hidden>
                        <i class="fa-solid fa-triangle-exclamation"></i>
                        <span id="pph-dup-text"></span>
                    </div>

                    <!-- Ảnh đã lưu của phiếu đang sửa (bấm ✕ để gỡ khi bấm Lưu) -->
                    <div class="pph-existing" id="pph-existing" hidden>
                        <div class="pph-sub">Ảnh đã lưu trong phiếu</div>
                        <div class="pph-existing-list" id="pph-existing-list"></div>
                    </div>

                    <!-- Tải ảnh: kéo thả · Ctrl+V · Chọn tệp · (điện thoại) Chụp. Dùng chung InvoiceDropzone -->
                    <div class="wp-invoice-upload pph-drop" id="pph-drop">
                        <div class="iu-dropzone">
                            <i class="fa-solid fa-images"></i>
                            <p class="pph-drop-hint">Kéo thả ảnh vào đây · bấm vào vùng này rồi <b>Ctrl+V</b> để dán</p>
                            <div class="pph-drop-btns">
                                <button type="button" class="iu-btn-choose"><i class="fa-solid fa-cloud-arrow-up pph-choose-ic" aria-hidden="true"></i> Chọn tệp</button>
                                <button type="button" class="pph-cam-btn" id="pph-cam-btn"><i class="fa-solid fa-camera"></i> Chụp</button>
                            </div>
                            <input type="file" class="iu-input" multiple accept="image/*" hidden>
                            <input type="file" id="pph-cam-input" accept="image/*" capture="environment" hidden>
                        </div>
                        <div class="iu-preview"></div>
                    </div>

                    <!-- Điện thoại: ô Ngày ghi đã ẩn lên header, nên khi ngày KHÁC hôm nay phải nhắc rõ ở đây (tránh ghi nhầm ngày) -->
                    <div class="pph-date-note" id="pph-date-note" hidden>
                        <i class="fa-regular fa-calendar"></i>
                        <span>Ngày ghi: <b id="pph-date-note-text"></b></span>
                        <button type="button" id="pph-date-today">Về hôm nay</button>
                    </div>

                    <div class="pph-form-foot">
                        <button type="button" class="pph-btn pph-btn-primary" id="pph-save">
                            <i class="fa-solid fa-floppy-disk"></i> <span id="pph-save-text">Lưu phiếu</span>
                        </button>
                    </div>
                </section>
                </div><!-- /.pph-left -->

                <!-- ============ LỊCH SỬ ============ -->
                <section class="pph-hist" id="pph-hist">
                    <div class="pph-hist-head">
                        <span class="pph-hist-ic" aria-hidden="true"><i class="fa-solid fa-clock-rotate-left"></i></span>
                        <div class="pph-hist-title">
                            <h2>Lịch sử</h2>
                            <span class="pph-count" id="pph-count"></span>
                        </div>
                        <button type="button" class="pph-btn pph-btn-ghost" id="pph-filter-toggle">
                            <i class="fa-solid fa-filter"></i> Bộ lọc <span class="pph-dot" id="pph-filter-dot" hidden></span>
                        </button>
                    </div>

                    <div class="pph-filter" id="pph-filter">
                        <div class="pph-field">
                            <label for="pph-f-sup">Nhà cung cấp</label>
                            <div class="pph-combo" id="pph-f-combo">
                                <i class="fa-solid fa-magnifying-glass pph-combo-ic"></i>
                                <input type="text" id="pph-f-sup" class="pph-input" placeholder="Tất cả nhà cung cấp" autocomplete="off">
                                <ul class="pph-combo-list" id="pph-f-sup-list" hidden></ul>
                            </div>
                        </div>
                        <div class="pph-field">
                            <label for="pph-f-q">Diễn giải</label>
                            <input type="text" id="pph-f-q" class="pph-input" placeholder="Từ khóa trong diễn giải…" autocomplete="off">
                        </div>
                        <div class="pph-field pph-field-half">
                            <label for="pph-f-from">Từ ngày</label>
                            <input type="date" id="pph-f-from" class="pph-input">
                        </div>
                        <div class="pph-field pph-field-half">
                            <label for="pph-f-to">Đến ngày</label>
                            <input type="date" id="pph-f-to" class="pph-input">
                        </div>
                        <div class="pph-field pph-field-half pph-f-per">
                            <label for="pph-f-per">Số dòng</label>
                            <select id="pph-f-per" class="pph-input">
                                <option value="10">10</option>
                                <option value="20">20</option>
                                <option value="50">50</option>
                                <option value="100">100</option>
                            </select>
                        </div>
                        <button type="button" class="pph-btn pph-btn-ghost pph-f-reset" id="pph-f-reset">
                            <i class="fa-solid fa-rotate-left"></i> Bỏ lọc
                        </button>
                    </div>

                    <div class="pph-cols" aria-hidden="true">
                        <span>Ngày</span><span>Nhà cung cấp</span><span>Diễn giải</span><span>Thao tác</span>
                    </div>
                    <div class="pph-list" id="pph-list"></div>
                    <div class="pph-pager" id="pph-pager"></div>
                </section>
            </div>
        </div>
    </div>

    <script>
        window.PPH = {
            noSupplier: <?php echo json_encode(defined('PPH_NO_SUPPLIER') ? PPH_NO_SUPPLIER : 'Không xác định ncc', JSON_UNESCAPED_UNICODE); ?>,   // tên hiển thị khi phiếu chưa có NCC (cùng chữ với mô tả của máy chủ)
            baseUrl: '?mod=purchase_photos&controllers=purchase_photos&action=',
            cashUrl: '?mod=cash_transactions&controllers=cash_transactions&action=',
            canEdit: <?php echo !empty($can_edit) ? 'true' : 'false'; ?>,        // ghi/sửa/xóa MỌI ngày (admin hoặc không "chỉ xem")
            canCreate: <?php echo !empty($can_create) ? 'true' : 'false'; ?>,    // hiện form tạo phiếu (đủ quyền, hoặc có "Sửa trong ngày")
            scope: <?php echo json_encode($scope ?? ['full' => !empty($can_edit), 'edit_today' => false, 'delete_today' => false]); ?>,   // hai cửa hẹp "trong ngày" — để viết dòng ghi chú
            today: <?php echo json_encode((string) ($today ?? date('Y-m-d'))); ?>,
            me: <?php echo json_encode($me ?? ['id' => 0, 'name' => ''], JSON_UNESCAPED_UNICODE); ?>,
            tickets: <?php echo json_encode($tickets ?? [], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); ?>,
            // Phân trang phía máy chủ: trang đầu đã dựng sẵn ở trên; các trang sau tải bằng action `list` (page, per_page).
            paging: <?php echo json_encode($paging ?? ['total' => count($tickets ?? []), 'page' => 1, 'pages' => 1, 'per_page' => 10]); ?>
        };
    </script>
    <script src="<?php echo asset_ver('public/js/shared/invoice_dropzone.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/datetime_picker.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/photo_tools.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/purchase_photos/purchase_photos.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
</body>

</html>
