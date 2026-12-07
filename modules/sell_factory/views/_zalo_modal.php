<?php
/**
 * Modal "Share Zalo" — DÙNG CHUNG order_factory + order_history (cùng JS order-factory.js).
 * Hai tab (mở mặc định tab "Dạng chữ" từ 4/12/2026):
 *   - Dạng chữ : chia 2 KHỐI.
 *       TRÁI  = "Đoạn text chào hay dùng": danh sách lời chào cá nhân hóa THEO USER, thêm / sửa / xóa được
 *               (lưu ở app_settings qua zalo_greetings_saveAction). Bấm 1 đoạn = CHỈ đổi đoạn chào ở khối phải.
 *       PHẢI  = form như cũ: ô "Đoạn chào" (đầu tin) + ô danh sách hàng cố định #zalo-text (mỗi SP một dòng "Tên: SL đơn vị",
 *               sửa/chèn thêm được) + "Sao chép nội dung" (= đoạn chào + danh sách) để dán vào khung chat Zalo.
 *   - Hình ảnh : hoá đơn #zalo-capture để chụp (cũng là tấm ảnh "Gửi qua chat" dùng).
 * Nội dung hai tab do order-factory.js đổ vào mỗi lần mở (#btn-share-zalo). Biến $zalo_greetings (mảng chuỗi) do controller truyền;
 * thiếu thì dùng bộ mẫu mặc định.
 */
$zalo_greetings = isset($zalo_greetings) && is_array($zalo_greetings) ? array_values($zalo_greetings)
    : (function_exists('sf_default_zalo_greetings') ? sf_default_zalo_greetings() : []);
?>
<!-- ============== MODAL : SHARE ZALO ============== -->
<div class="modal-mask" id="modal-zalo" style="display:none;"
     data-greetings="<?= htmlspecialchars(json_encode($zalo_greetings, JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8') ?>">
    <div class="modal-box is-text">
        <span class="modal-close" data-close="modal-zalo">&times;</span>

        <div class="of-setting-tabs zalo-tabs" id="zalo-tabs">
            <button type="button" class="of-setting-tab" data-ztab="image">Hình ảnh</button>
            <button type="button" class="of-setting-tab active" data-ztab="text">Dạng chữ</button>
        </div>

        <!-- Tab HÌNH ẢNH. Khi chụp từ nơi khác (Gửi qua chat) mà tab này đang ẩn thì JS phải
             tạm hiện ra, xem captureInvoiceCanvas(). -->
        <div class="zalo-pane" id="zalo-pane-image" style="display:none;">
            <div id="zalo-capture" class="zalo-capture">
                <div class="zalo-customer"><strong>Tên khách hàng:</strong> <span id="zalo-customer-name"></span></div>
                <div class="zalo-title">ĐẶT HÀNG NHÀ MÁY</div>
                <table class="zalo-table">
                    <thead>
                        <tr>
                            <th>Tên sản phẩm</th>
                            <th>Đơn vị</th>
                            <th>Số lượng</th>
                            <th>Khối lượng (kg)</th>
                        </tr>
                    </thead>
                    <tbody id="zalo-body"></tbody>
                </table>
                <div class="zalo-weight-total">
                    Tổng khối lượng: <span id="zalo-weight-total-value">0</span> kg
                </div>
            </div>
            <div class="modal-zalo-footer">
                <button class="btn-capture-zalo" id="btn-capture-zalo">Chụp hóa đơn</button>
            </div>
        </div>

        <!-- Tab DẠNG CHỮ (mở mặc định) — 2 khối: trái = đoạn chào hay dùng, phải = form như cũ. -->
        <div class="zalo-pane" id="zalo-pane-text">
            <div class="zalo-text-wrap">
                <!-- KHỐI TRÁI: danh sách đoạn chào của riêng user (JS đổ vào #zg-list từ data-greetings; sửa ngay tại dòng). -->
                <aside class="zg-side" id="zg-side" aria-label="Đoạn text chào hay dùng">
                    <div class="zg-head">
                        <span class="zg-title"><i class="fa-regular fa-comment-dots"></i> Đoạn text chào hay dùng</span>
                        <button type="button" class="zg-add" id="zg-add" title="Thêm đoạn chào mới"><i class="fa-solid fa-plus"></i> Thêm</button>
                    </div>
                    <p class="zg-sub">Bấm một đoạn để chèn vào đầu tin — danh sách hàng bên phải giữ nguyên.</p>
                    <div class="zg-list" id="zg-list"></div>
                </aside>

                <!-- KHỐI PHẢI: form như cũ, thêm ô "Đoạn chào" ở đầu. -->
                <div class="zg-main">
                    <div class="zg-greet-head">
                        <label for="zalo-greet">Đoạn chào</label>
                        <span class="zg-greet-actions">
                            <button type="button" class="zg-link" id="zg-save-current" title="Lưu đoạn chào đang gõ vào danh sách bên trái">Lưu vào danh sách</button>
                            <button type="button" class="zg-link zg-link-muted" id="zg-clear" title="Bỏ đoạn chào (tin chỉ còn danh sách hàng)">Bỏ chào</button>
                        </span>
                    </div>
                    <textarea class="zalo-text zalo-greet" id="zalo-greet" rows="2" spellcheck="false"
                              placeholder="Bấm một đoạn chào bên trái, hoặc gõ lời chào ở đây…"
                              aria-label="Đoạn chào đầu tin"></textarea>
                    <label class="zg-list-label" for="zalo-text">Danh sách hàng</label>
                    <textarea class="zalo-text" id="zalo-text" rows="8" spellcheck="false"
                              aria-label="Nội dung đơn hàng dạng chữ"></textarea>
                    <p class="zalo-text-hint">Có thể gõ thêm lời nhắn ở cuối danh sách. <b>Alt + Enter</b> để xuống dòng.</p>
                    <div class="modal-zalo-footer">
                        <button type="button" class="btn-capture-zalo" id="btn-copy-zalo-text">Sao chép nội dung</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
