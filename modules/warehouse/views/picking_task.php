<?php

/**
 * KHO — view "Soạn hàng".
 * Toàn bộ danh sách hàng do JS vẽ từ JSON (WPK_SLIP) để mỗi lần AJAX xong chỉ
 * chạy đúng MỘT hàm render — không có 2 bản markup PHP/JS lệch nhau.
 *
 * @var array      $slips
 * @var array|null $slip
 */
$slips = isset($slips) && is_array($slips) ? $slips : [];
$slip  = isset($slip) && is_array($slip) ? $slip : null;

if (!function_exists('wpk_esc')) {
    function wpk_esc($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
}
$accent = $slip && !empty($slip['accent']) ? (string) $slip['accent'] : '#16a34a';
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Soạn hàng</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/history_filter.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/photo_tools.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/warehouse/picking_task.css'); ?>">
    <script src="<?php echo asset_ver('public/js/jquery-4.0.0.js'); ?>"></script>
</head>

<body>
    <div id="wrapper">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>

        <div class="wpk-page<?php echo !empty($readonly) ? ' is-guest' : ''; ?>" style="--wpk-accent: <?php echo wpk_esc($accent); ?>;">

            <?php if (!empty($readonly)): ?>
                <!-- Chi nhánh đặt hàng vào từ chuông "đơn đã gửi xuống kho": chỉ theo dõi tiến độ. -->
                <div class="wpk-guest-note" title="Bạn đang theo dõi kho soạn hàng cho đơn của mình — tự cập nhật theo thời gian thực, không thao tác được.">
                    <i class="fa-solid fa-eye"></i> Chỉ xem
                </div>
            <?php endif; ?>

            <!-- Chọn phiếu đang soạn — JS dựng để bộ đếm "PLCT 3/9" cập nhật ngay khi tích,
                 và đổi phiếu không phải tải lại cả trang. -->
            <div class="wpk-chips" id="wpk-chips"></div>

            <p class="wpk-empty" id="wpk-empty"<?php echo $slip ? ' hidden' : ''; ?>>Chưa có yêu cầu soạn hàng nào</p>

                <div class="wpk-slip" id="wpk-slip" data-slip-id="<?php echo $slip ? (int) $slip['id'] : 0; ?>"<?php echo $slip ? '' : ' hidden'; ?>>

                    <div class="wpk-info">
                        <div class="wpk-info-row"><span>Khách hàng:</span><b id="wpk-cust"><?php echo $slip ? wpk_esc(trim((string) $slip['customer_short']) !== '' ? $slip['customer_short'] : $slip['customer_name']) : ''; ?></b></div>
                        <div class="wpk-info-row"><span>Người nhận:</span><b id="wpk-receiver"><?php
                            if ($slip) {
                                $rc = trim((string) $slip['receiver']);
                                $ph = trim((string) $slip['phone']);
                                echo wpk_esc($rc . ($ph !== '' ? ' - ' . $ph : ''));
                            }
                        ?></b></div>
                        <div class="wpk-info-row"><span>Địa chỉ:</span><b id="wpk-address"><?php echo $slip ? wpk_esc($slip['address']) : ''; ?></b></div>
                        <!-- Phiếu của KHÁCH CON (vd Khách A của PLHCM): tên/người nhận/địa chỉ ở trên là điểm đến của khách con; dòng này
                             ghi khách mẹ để kho biết xuất kho + doanh số vẫn tính cho khách đó. Phiếu thường: ẩn. -->
                        <?php $wpk_parent = $slip ? trim((string) ($slip['parent_customer_name'] ?? '')) : ''; ?>
                        <div class="wpk-info-row wpk-info-parent" id="wpk-parent-row"<?php echo $wpk_parent === '' ? ' hidden' : ''; ?>><span>Thuộc khách:</span><b id="wpk-parent"><?php echo wpk_esc($wpk_parent); ?></b></div>
                    </div>

                    <div class="wpk-toolbar" id="wpk-toolbar">
                        <div class="wpk-search-box">
                            <input type="text" id="wpk-search" autocomplete="off" placeholder="Thêm sản phẩm / NVL vào phiếu...">
                            <ul class="wpk-suggest" id="wpk-suggest"></ul>
                        </div>
                    </div>

                    <div class="wpk-table-head">
                        <span id="wpk-total-label">TỔNG 0 SP</span>
                        <span>Đặt hàng</span>
                    </div>

                    <div class="wpk-list" id="wpk-list"></div>

                    <!-- Hàng KHÔNG nằm trong đơn (kho tự thêm): tên + kiện số + ảnh chụp. Chỉ ghi ở phiếu soạn. JS ẩn khi phiếu khoá / xem lại. -->
                    <div class="wpk-off-add" id="wpk-off-add">
                        <button type="button" class="wpk-off-btn" id="wpk-off-open"><i class="fa-solid fa-plus"></i> Thêm hàng ngoài luồng</button>
                    </div>

                    <div class="wpk-removed" id="wpk-removed" hidden>
                        <div class="wpk-removed-head"><i class="fa-solid fa-trash-can"></i> Đã gỡ khỏi phiếu <span id="wpk-removed-count"></span></div>
                        <div class="wpk-removed-list" id="wpk-removed-list"></div>
                    </div>

                    <div class="wpk-kien" id="wpk-kien"></div>

                    <div class="wpk-warn" id="wpk-warn" hidden></div>

                    <div class="wpk-foot">
                        <!-- Ghi chú CỦA CHI NHÁNH (gõ lúc đặt hàng): chỉ xem, không sửa ở phiếu soạn. Label trên, khung dưới tự cao theo độ dài chuỗi; không có ghi chú thì JS ẩn cả khối. -->
                        <div class="wpk-foot-note" id="wpk-note-wrap" hidden>
                            <label for="wpk-note">Ghi chú của chi nhánh</label>
                            <textarea id="wpk-note" rows="1" readonly tabindex="-1"><?php echo $slip ? wpk_esc($slip['note']) : ''; ?></textarea>
                        </div>
                        <div class="wpk-foot-sum">
                            <span class="wpk-foot-sum-lab">Số kiện dự kiến</span>
                            <b class="wpk-foot-sum-val" id="wpk-sum"></b>
                        </div>
                        <button type="button" class="wpk-btn wpk-btn-done" id="wpk-finish">
                            <i class="fa-solid fa-circle-check"></i> Soạn xong
                        </button>
                    </div>
                </div>

            <!-- ===== LỊCH SỬ SOẠN HÀNG — dùng khối lọc ngày + phân trang chung ===== -->
            <div class="wpk-history">
                <div class="history-bar">
                    <div class="history"><p><span class="wpk-hist-ico" aria-hidden="true"><i class="fa-solid fa-clock-rotate-left"></i></span>Lịch sử soạn hàng</p></div>
                    <!-- Tìm theo tên hàng hóa trong phiếu cũ. Đứng NGOÀI .history-filter vì điện thoại ẩn cả khối lọc đó. -->
                    <div class="wpk-hist-search">
                        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                        <input type="text" id="wpk-hist-q" placeholder="Tìm tên hàng…" maxlength="100" autocomplete="off" enterkeyhint="search" aria-label="Tìm phiếu đã soạn theo tên hàng hóa">
                        <button type="button" id="wpk-hist-q-clear" title="Xoá từ khoá" aria-label="Xoá từ khoá" hidden><i class="fa-solid fa-xmark"></i></button>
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
                                <option value="4" selected>4</option>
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
                <div class="wpk-hist-cards" id="wpk-hist-body"></div>
                <div class="hf-pager" id="wpk-hist-pager"></div>
            </div>
        </div>
    </div>

    <!-- MODAL: xem lại 1 phiếu trong lịch sử (chỉ đọc) -->
    <div class="wpk-modal-mask" id="wpk-hist-modal" hidden>
        <div class="wpk-modal-box wpk-hist-box">
            <button type="button" class="wpk-modal-close" id="wpk-hist-close">&times;</button>
            <h3 class="wpk-modal-title" id="wpk-hist-title"></h3>
            <div class="wpk-hist-meta" id="wpk-hist-meta"></div>
            <div class="wpk-hist-scroll">
                <table class="wpk-hist-items">
                    <thead><tr><td>Tên sản phẩm</td><td>Đơn đặt</td><td>Thực soạn</td><td>Kiện</td></tr></thead>
                    <tbody id="wpk-hist-items"></tbody>
                </table>
            </div>
            <div class="wpk-hist-foot" id="wpk-hist-foot"></div>
        </div>
    </div>

    <!-- MODAL: đánh số chung kiện (bấm vào tên hàng) -->
    <div class="wpk-modal-mask" id="wpk-group-modal" hidden>
        <div class="wpk-modal-box">
            <button type="button" class="wpk-modal-close" data-wpk-close="wpk-group-modal">&times;</button>
            <h3 class="wpk-modal-title"><i class="fa-solid fa-box"></i> Chung kiện số</h3>
            <p class="wpk-modal-sub" id="wpk-group-sub"></p>
            <input type="number" class="wpk-modal-input" id="wpk-group-val" min="1" step="1"
                   inputmode="numeric" placeholder="Nhập số kiện chung...">
            <!-- Giống modal đổi số: CHỈ nút này mới ghi, bấm × ở góc là không đổi gì.
                 Để trống ô rồi Xác nhận = bỏ chung kiện (xem #wpk-group-save trong JS). -->
            <div class="wpk-modal-foot is-center">
                <button type="button" class="wpk-mbtn wpk-mbtn-ok wpk-mbtn-wide" id="wpk-group-save">Xác nhận</button>
            </div>
        </div>
    </div>

    <!-- MODAL: sửa số kg của hàng ngoài luồng (bấm vào chip số kg ở dòng hàng). Giống modal đổi số: CHỈ nút Xác nhận mới ghi. -->
    <div class="wpk-modal-mask" id="wpk-kg-modal" hidden>
        <div class="wpk-modal-box">
            <button type="button" class="wpk-modal-close" data-wpk-close="wpk-kg-modal">&times;</button>
            <h3 class="wpk-modal-title"><i class="fa-solid fa-weight-hanging"></i> Số kg hàng ngoài luồng</h3>
            <p class="wpk-modal-sub" id="wpk-kg-sub"></p>
            <div class="wpk-modal-inline">
                <input type="text" class="wpk-modal-input" id="wpk-kg-val" inputmode="decimal" autocomplete="off" placeholder="Nhập số kg...">
                <span class="wpk-modal-unit">kg</span>
            </div>
            <p class="wpk-modal-hint">Số kg này được cộng vào tổng khối lượng báo nhà vận chuyển. Để trống rồi Xác nhận = bỏ số kg.</p>
            <div class="wpk-modal-foot is-center">
                <button type="button" class="wpk-mbtn wpk-mbtn-ok wpk-mbtn-wide" id="wpk-kg-save">Xác nhận</button>
            </div>
        </div>
    </div>

    <!-- MODAL: đổi số lượng bốc thực tế (bấm đúp vào ô số lượng) -->
    <div class="wpk-modal-mask" id="wpk-qty-modal" hidden>
        <div class="wpk-modal-box">
            <button type="button" class="wpk-modal-close" data-wpk-close="wpk-qty-modal">&times;</button>
            <h3 class="wpk-modal-title"><i class="fa-solid fa-pen-to-square"></i> Bốc thực tế</h3>
            <p class="wpk-modal-sub" id="wpk-qty-sub"></p>
            <div class="wpk-modal-inline">
                <input type="number" class="wpk-modal-input" id="wpk-qty-val" min="0" step="1" inputmode="decimal">
                <span class="wpk-modal-unit" id="wpk-qty-unit"></span>
            </div>
            <p class="wpk-modal-hint" id="wpk-qty-preview"></p>
            <!-- CHỈ nút này mới ghi số mới. Muốn bỏ thì bấm × ở góc — bấm nhầm rồi thoát ra
                 mà số vẫn bị đổi thì rất khó truy. -->
            <div class="wpk-modal-foot is-center">
                <button type="button" class="wpk-mbtn wpk-mbtn-ok wpk-mbtn-wide" id="wpk-qty-save">Xác nhận</button>
            </div>
        </div>
    </div>


    <!-- SHEET: thông tin khách hàng — điện thoại ẩn khối thông tin ở đầu phiếu, bấm tab khách (hàng chip) mới trượt từ chân màn hình lên.
         Mỗi mục: label ở trên, thông tin ở dưới. JS đổ dữ liệu từ phiếu đang mở (xem moThongTinKhach trong picking_task.js). -->
    <div class="wpk-modal-mask wpk-sheet-mask" id="wpk-cust-modal" hidden>
        <div class="wpk-modal-box wpk-sheet" role="dialog" aria-labelledby="wpk-cust-title">
            <button type="button" class="wpk-modal-close" data-wpk-close="wpk-cust-modal">&times;</button>
            <h3 class="wpk-modal-title" id="wpk-cust-title"><i class="fa-solid fa-address-card"></i> Thông tin khách hàng</h3>
            <div class="wpk-cust-field"><span>Khách hàng</span><b id="wpk-cm-cust"></b></div>
            <div class="wpk-cust-field"><span>Người nhận</span><b id="wpk-cm-receiver"></b></div>
            <div class="wpk-cust-field"><span>Địa chỉ</span><b id="wpk-cm-address"></b></div>
            <div class="wpk-cust-field" id="wpk-cm-parent-row" hidden><span>Thuộc khách</span><b id="wpk-cm-parent"></b></div>
        </div>
    </div>

    <!-- SHEET: thêm hàng ngoài luồng (điện thoại: trượt từ chân màn hình lên; máy tính: hộp giữa màn hình) -->
    <div class="wpk-modal-mask wpk-sheet-mask" id="wpk-off-modal" hidden>
        <div class="wpk-modal-box wpk-sheet" role="dialog" aria-labelledby="wpk-off-title">
            <button type="button" class="wpk-modal-close" data-wpk-close="wpk-off-modal">&times;</button>
            <h3 class="wpk-modal-title" id="wpk-off-title"><i class="fa-solid fa-boxes-packing"></i> Thêm hàng ngoài luồng</h3>
            <p class="wpk-modal-sub">Hàng này chỉ ghi ở phiếu soạn — không cập nhật vào đơn hàng và không sang xuất kho bán hàng. Số kg được cộng vào tổng khối lượng báo nhà vận chuyển.</p>

            <label class="wpk-off-lab" for="wpk-off-name">Tên hàng</label>
            <input type="text" class="wpk-off-input" id="wpk-off-name" maxlength="255" autocomplete="off" placeholder="Tên tự nhập...">

            <label class="wpk-off-lab" for="wpk-off-kien">Kiện số</label>
            <input type="number" class="wpk-off-input" id="wpk-off-kien" min="1" step="1" inputmode="numeric" placeholder="Nhập kiện số...">

            <!-- Số kg của cả dòng hàng này (không nhân số lượng). Gõ "2,5" hoặc "2.5"; để trống = chưa biết (0 kg). -->
            <label class="wpk-off-lab" for="wpk-off-kg">Số kg</label>
            <input type="text" class="wpk-off-input" id="wpk-off-kg" inputmode="decimal" autocomplete="off" placeholder="Nhập số kg...">

            <div class="wpk-off-photobar">
                <button type="button" class="wpk-off-cam" id="wpk-off-cam"><i class="fa-solid fa-camera"></i> Chụp</button>
                <input type="file" id="wpk-off-file" accept="image/*" capture="environment" multiple hidden>
            </div>
            <div class="wpk-off-thumbs" id="wpk-off-thumbs"></div>

            <div class="wpk-modal-foot is-center">
                <button type="button" class="wpk-mbtn wpk-mbtn-ok wpk-mbtn-wide" id="wpk-off-save">Thêm</button>
            </div>
        </div>
    </div>

    <!-- SHEET: xem ảnh của 1 hàng ngoài luồng (đang soạn: chụp thêm / xoá được; xem lại lịch sử: chỉ xem) -->
    <div class="wpk-modal-mask wpk-sheet-mask" id="wpk-offph-modal" hidden>
        <div class="wpk-modal-box wpk-sheet" role="dialog" aria-labelledby="wpk-offph-title">
            <button type="button" class="wpk-modal-close" data-wpk-close="wpk-offph-modal">&times;</button>
            <h3 class="wpk-modal-title" id="wpk-offph-title"><i class="fa-regular fa-images"></i> <span id="wpk-offph-name">Hình ảnh</span></h3>
            <div class="wpk-offph-grid" id="wpk-offph-grid"></div>
            <div class="wpk-modal-foot is-center" id="wpk-offph-foot">
                <button type="button" class="wpk-off-cam" id="wpk-offph-cam"><i class="fa-solid fa-camera"></i> Chụp thêm</button>
                <input type="file" id="wpk-offph-file" accept="image/*" capture="environment" multiple hidden>
            </div>
        </div>
    </div>

    <!-- NHẮC GHI CHÚ CỦA CHI NHÁNH (chỉ điện thoại): lần đầu mở 1 phiếu CÓ ghi chú thì hiện nổi vài giây (thanh đếm ngược) rồi mờ dần; nút
         "Đã hiểu" bỏ qua nhanh. Cùng kiểu "Lời nhắc công thức" ở Kế hoạch sản xuất hằng ngày. Phiếu đã nhắc rồi thì chuyển tab qua lại KHÔNG hiện lại
         (xem nhacGhiChuLanDau trong picking_task.js). -->
    <div class="wpk-note-ov" id="wpk-note-ov" aria-hidden="true" role="alertdialog" aria-labelledby="wpk-note-title">
        <div class="wpk-note-card" id="wpk-note-card">
            <div class="wpk-note-ico"><i class="fa-solid fa-bell"></i></div>
            <div class="wpk-note-title" id="wpk-note-title">Ghi chú của chi nhánh</div>
            <div class="wpk-note-cust" id="wpk-note-cust"></div>
            <div class="wpk-note-text" id="wpk-note-text"></div>
            <div class="wpk-note-bar"><span id="wpk-note-barfill"></span></div>
            <button type="button" class="wpk-note-ok" id="wpk-note-ok">Đã hiểu</button>
        </div>
    </div>

    <script>
        window.WPK_SLIP  =<?php echo $slip ? json_encode($slip, JSON_UNESCAPED_UNICODE) : 'null'; ?>;
        window.WPK_SLIPS = <?php echo json_encode($slips, JSON_UNESCAPED_UNICODE); ?>;
        window.WPK_ME    = <?php echo json_encode(isset($me) ? $me : ['id' => 0], JSON_UNESCAPED_UNICODE); ?>;
    </script>
    <script src="<?php echo asset_ver('public/js/shared/photo_tools.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/warehouse/picking_task.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
</body>

</html>
