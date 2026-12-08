<?php

/** @var array $data */
$data = isset($data) ? $data : ['rows' => [], 'total_pages' => 0, 'page' => 1, 'customers' => []];
if (!isset($data['customers']) || !is_array($data['customers'])) $data['customers'] = [];
if (!isset($data['branch_customers']) || !is_array($data['branch_customers'])) $data['branch_customers'] = [];   // [khách mẹ id => [khách con...]]
// Danh sách khách mẹ cho drawer "+ Thêm" (khách con) — id/tên/màu.
$bc_parents = [];
foreach ($data['customers'] as $c) {
    $bc_parents[] = ['id' => (int) $c['id'], 'name' => (string) $c['name'], 'short' => (string) ($c['short_name'] ?? ''), 'color' => (string) ($c['secondary_color'] ?? '')];
}
// Màu nhận diện thứ cấp (#rrggbb) -> nền nhạt của ô chọn khách ở "Thêm đơn hàng thủ công" (JS đọc data-color). Sai định dạng = '' (JS tô trắng).
$om_hex = function ($v) {
    $v = strtolower(trim((string) $v));
    return preg_match('/^#[0-9a-f]{6}$/', $v) ? $v : '';
};
if (!isset($data['auto_delete_days'])) $data['auto_delete_days'] = 0;
if (!isset($data['slip_map']) || !is_array($data['slip_map'])) $data['slip_map'] = [];

if (!function_exists('om_money')) {
    function om_money($n) { return number_format((float) $n, 0, ',', '.'); }
    function om_wt($n)    { return rtrim(rtrim(number_format((float) $n, 2, ',', '.'), '0'), ','); }
}
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Đơn hàng từ chi nhánh</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/order_management/order_management.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/branch_customer_drawer.css'); ?>">
    <!-- Khung xem ảnh dùng chung (PhotoTools.gallery): ảnh hàng ngoài luồng trong modal Phiếu soạn mở chồng lên modal, không bật tab mới. -->
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/photo_tools.css'); ?>">
    <script src="<?php echo asset_ver('public/js/jquery-4.0.0.js'); ?>"></script>
</head>

<body>
    <div id="wrapper">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>

        <div class="om-page">
            <div class="om-page-head">
                <!-- Điện thoại: tiêu đề này trùng với tiêu đề trên header nên ẩn (CSS .om-page-head h1); 2 nút phụ (.om-hide-m) cũng chỉ có ở máy tính. -->
                <h1>Đơn hàng từ chi nhánh</h1>
                <div class="om-page-head-actions">
                    <button type="button" class="om-btn om-btn-primary" id="om-new-order-btn">
                        <i class="fa-solid fa-plus"></i><span>Thêm đơn hàng<span class="om-hide-m"> thủ công</span></span>
                    </button>
                    <a class="om-btn om-btn-ghost om-hide-m" href="?mod=order_management&controllers=order_management&action=picking_slip">
                        <i class="fa-solid fa-pen-to-square"></i> Phiếu soạn nhập tay
                    </a>
                    <button type="button" class="om-btn om-btn-ghost om-hide-m" id="om-auto-delete-btn" title="Tự xóa đơn đã bốc theo thời gian">
                        <i class="fa-solid fa-gear"></i> Cài đặt
                    </button>
                </div>
            </div>

            <?php if (empty($data['rows'])): ?>
                <p class="om-empty">Chưa có đơn hàng nào từ chi nhánh.</p>
            <?php endif; ?>

            <div class="om-cards">
                <?php foreach ($data['rows'] as $o):
                    $color   = !empty($o['secondary_color']) ? $o['secondary_color'] : '#16a34a';
                    // Đơn gắn KHÁCH CON của chi nhánh (Khách A của PLHCM): màu + người nhận + điểm đến theo khách con; tên lớn vẫn là khách mẹ
                    // (doanh số / xuất kho tính cho khách mẹ). Đơn thường: $sub = null, mọi thứ như cũ.
                    $sub     = !empty($o['sub']) ? $o['sub'] : null;
                    if ($sub) $color = (string) $sub['color'];
                    $stats   = $o['stats'];
                    $picked  = !empty($o['picked']);
                    $locked  = !empty($o['locked']);
                    $rel     = format_time_ago_vi($o['created_at']);
                    $pickup_val = !empty($o['pickup_time']) ? date('Y-m-d\TH:i', strtotime($o['pickup_time'])) : '';

                    // 1 sản phẩm có thể nằm nhiều dòng trong đơn -> so TỔNG SL các dòng với tồn,
                    // mỗi sản phẩm liệt kê 1 lần (cờ is_short từng dòng của om_enrich_item không đủ).
                    $shorts = [];
                    foreach ($o['items'] as $it) {
                        $pid = (int) ($it['product_id'] ?? 0);
                        if ($pid <= 0) continue; // NVL không so tồn
                        if (!isset($shorts[$pid])) {
                            $shorts[$pid] = ['name' => (string) $it['product_name'], 'qty' => 0.0, 'stock' => (float) $it['stock'], 'unit' => (string) $it['unit']];
                        }
                        $shorts[$pid]['qty'] += (float) $it['qt_order'];
                    }
                    foreach ($shorts as $pid => $s) {
                        if ($s['qty'] > $s['stock']) $shorts[$pid]['lack'] = $s['qty'] - $s['stock'];
                        else unset($shorts[$pid]);
                    }
                    // Tên hiển thị: ưu tiên tên viết tắt (PLHCM, PLDN...) — style theo màu thứ cấp.
                    $cust_short = trim((string) ($o['cust_short'] ?? ''));
                    $cust_full  = (string) ($o['customer_name'] ?: 'Khách lẻ');
                    $cust_label = $cust_short !== '' ? $cust_short : $cust_full;
                    $modal_items = [];
                    foreach ($o['items'] as $idx => $it) {
                        $modal_items[] = [
                            'idx'   => $idx,
                            'pid'   => !empty($it['material_id']) ? (int) $it['material_id'] : (int) $it['product_id'],
                            'type'  => !empty($it['material_id']) ? 'material' : 'product',
                            'name'  => (string) $it['product_name'],
                            'qty'   => (float) $it['qt_order'],
                            'unit'  => (string) $it['unit'],
                            'weight_kg' => (float) ($it['weight_kg'] ?? 0),
                            'price' => (float) $it['system_price'],
                            'value' => (float) $it['line_value'],
                            'short' => !empty($it['is_short']),
                            'lack'  => !empty($it['is_short']) ? ($it['qt_order'] - $it['stock']) : 0,
                            'stock' => (float) $it['stock'],
                            'on_hand' => $it['on_hand'],   // tồn nhà máy (cả NVL) cho cột "Tồn kho" — chỉ để xem
                            'is_material' => !empty($it['material_id']),
                        ];
                    }
                    // Ghi chú chi nhánh gõ khi đặt hàng ("Ghi chú cho nhà máy...") — hiện ở card + trong view Xem đơn.
                    // Câu mặc định hệ thống tự gán cho đơn thủ công KHÔNG phải ghi chú của ai nên bỏ qua, khỏi làm rối mọi card đơn thủ công.
                    $order_note = trim((string) ($o['note'] ?? ''));
                    if ($order_note === 'Đơn thủ công (nhà máy tự nhập)') $order_note = '';
                    $payload = [
                        'id'       => (int) $o['id'],
                        'note'     => $order_note,
                        // Đơn do NHÀ MÁY (admin) tự tạo ở "Thêm đơn hàng thủ công" (user_id rỗng): ghi chú là của chính nhà máy nên sửa được ở view Xem đơn.
                        // Đơn chi nhánh đặt (user_id > 0): ghi chú chỉ xem.
                        'admin_made' => ((int) ($o['user_id'] ?? 0) <= 0) ? 1 : 0,
                        'customer' => $cust_label, // ưu tiên tên viết tắt — dùng chung cho cả modal Xem đơn + Hàng thiếu
                        'sub'      => $sub ? (string) $sub['label'] : '', // khách con (nếu có) — modal Xem đơn ghi "Khách mẹ › Khách con"
                        'items'    => $modal_items,
                        'weight'   => (float) $stats['weight_total'],
                        'value'    => (float) $stats['value_total'],
                        'locked'   => $locked ? 1 : 0,
                        'picked'   => $picked ? 1 : 0,
                    ];
                ?>
                    <div class="om-card<?= $picked ? ' is-picked' : '' ?><?= $locked ? ' is-locked' : '' ?><?= !empty($o['confirmed']) ? ' is-confirmed' : '' ?>"
                         data-id="<?= (int) $o['id'] ?>"
                         data-customer-id="<?= (int) $o['customer_id'] ?>"
                         style="--om-accent: <?= htmlspecialchars($color, ENT_QUOTES, 'UTF-8') ?>;"
                         data-order='<?= htmlspecialchars(json_encode($payload, JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8') ?>'>

                        <button type="button" class="om-card-del" title="Xóa đơn">&times;</button>
                        <?php if ($picked): ?><span class="om-picked-flag"><i class="fa-solid fa-circle-check"></i> Đã bốc</span><?php endif; ?>

                        <div class="om-card-top">
                            <span class="om-cust-dot"></span>
                            <div class="om-card-cust<?= $cust_short !== '' ? ' is-short' : '' ?>" title="<?= htmlspecialchars($cust_full, ENT_QUOTES, 'UTF-8') ?>">
                                <?= htmlspecialchars($cust_label, ENT_QUOTES, 'UTF-8') ?>
                            </div>
                        </div>

                        <?php if ($picked && !empty($o['confirmed']) && !empty($o['branch_reminders'])): ?>
                            <div class="om-branch-reminder">
                                <?php foreach ($o['branch_reminders'] as $rem): ?>
                                    <div class="om-branch-reminder-item"><i class="fa-solid fa-thumbtack"></i> <?= htmlspecialchars((string) $rem['note'], ENT_QUOTES, 'UTF-8') ?></div>
                                <?php endforeach; ?>
                            </div>
                        <?php endif; ?>

                        <?php if ($sub): ?>
                            <!-- Khách con của đơn: nhà máy nhìn là biết đơn này giao cho ai / ở đâu (kho cũng thấy đúng tên + điểm đến này ở phiếu soạn). -->
                            <div class="om-card-sub" title="Khách con của chi nhánh — xuất kho &amp; doanh số vẫn tính cho <?= htmlspecialchars($cust_full, ENT_QUOTES, 'UTF-8') ?>">
                                <i class="fa-solid fa-diagram-project"></i>
                                <span><b><?= htmlspecialchars((string) $sub['name'], ENT_QUOTES, 'UTF-8') ?></b><?php if ($sub['address'] !== ''): ?> · <?= htmlspecialchars((string) $sub['address'], ENT_QUOTES, 'UTF-8') ?><?php endif; ?></span>
                            </div>
                        <?php endif; ?>

                        <div class="om-card-rows">
                            <div class="om-card-row"><i class="fa-regular fa-clock"></i> <?= htmlspecialchars($rel, ENT_QUOTES, 'UTF-8') ?></div>
                            <?php
                            // Người nhận: đơn có khách con thì là liên hệ của khách con (không mượn của khách mẹ).
                            $card_recv = $sub
                                ? trim((string) $sub['receiver'] . ((string) $sub['phone'] !== '' ? ' - ' . $sub['phone'] : ''), ' -')
                                : (string) ($o['receiver'] ?? '');
                            ?>
                            <?php if ($card_recv !== ''): ?>
                                <div class="om-card-row"><i class="fa-solid fa-user"></i> <?= htmlspecialchars($card_recv, ENT_QUOTES, 'UTF-8') ?></div>
                            <?php endif; ?>
                        </div>

                        <?php if ($order_note !== ''): ?>
                            <div class="om-card-note" title="Ghi chú của chi nhánh">
                                <i class="fa-regular fa-note-sticky"></i>
                                <span><?= nl2br(htmlspecialchars($order_note, ENT_QUOTES, 'UTF-8')) ?></span>
                            </div>
                        <?php endif; ?>

                        <?php
                        // Phản hồi của nhà máy vào ghi chú chi nhánh: thả emoji + nút "Phản hồi". Chỉ đơn có ghi chú VÀ có người đặt
                        // (đơn nhà máy tự nhập tay không có ai nhận). JS vẽ thanh emoji + tin phản hồi từ JSON này (xem khối "PHẢN HỒI GHI CHÚ" trong branch_orders.js).
                        if ($order_note !== '' && (int) ($o['user_id'] ?? 0) > 0):
                            $fb_payload = $data['feedback'][(int) $o['id']] ?? ['emojis' => [], 'replies' => []];
                        ?>
                            <div class="om-fb" data-order-id="<?= (int) $o['id'] ?>"
                                 data-fb='<?= htmlspecialchars(json_encode($fb_payload, JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8') ?>'></div>
                        <?php endif; ?>

                        <div class="om-card-short">
                            <?php if (!empty($shorts)): ?>
                                <div class="om-card-short-head"><i class="fa-solid fa-triangle-exclamation"></i> Thiếu tồn: <b><?= count($shorts) ?> SP</b></div>
                                <ul class="om-card-short-list">
                                    <?php foreach ($shorts as $s): ?>
                                        <li><?= htmlspecialchars($s['name'], ENT_QUOTES, 'UTF-8') ?> thiếu <b><?= om_wt($s['lack']) ?></b> <?= htmlspecialchars($s['unit'], ENT_QUOTES, 'UTF-8') ?></li>
                                    <?php endforeach; ?>
                                </ul>
                            <?php else: ?>
                                <div class="om-card-enough"><i class="fa-solid fa-circle-check"></i> Đủ tồn toàn bộ</div>
                            <?php endif; ?>
                        </div>

                        <div class="om-card-totals">
                            <div><span>Khối lượng</span><b><?= om_money($stats['weight_total']) ?> kg</b></div>
                            <div><span>Giá trị</span><b><?= om_money($stats['value_total']) ?> đ</b></div>
                        </div>

                        <div class="om-card-pickup">
                            <label>Hẹn bốc:</label>
                            <div class="om-card-pick">
                                <input type="datetime-local" class="om-pickup-input" value="<?= htmlspecialchars($pickup_val, ENT_QUOTES, 'UTF-8') ?>">
                                <button type="button" class="om-send-pickup" title="Gửi thông báo cho bán hàng"><i class="fa-solid fa-paper-plane"></i></button>
                            </div>
                        </div>

                        <?php
                        // Trạng thái phiếu soạn đã gửi xuống kho (nếu có).
                        $slip = $data['slip_map'][(int) $o['id']] ?? null;
                        $slip_status = $slip ? (string) $slip['status'] : '';
                        $slip_done   = ($slip_status === 'done');
                        $slip_synced = $slip ? !empty($slip['synced']) : false;
                        if ($slip_synced)      { $send_cls = ' is-synced';  $send_title = 'Đã cập nhật đơn theo phiếu soạn — bấm để gửi thêm phiếu mới'; $send_icon = 'fa-paper-plane'; }
                        elseif ($slip_done)    { $send_cls = ' is-done';    $send_title = 'Kho đã soạn xong — bấm để xem & cập nhật đơn'; $send_icon = 'fa-clipboard-check'; }
                        elseif ($slip)         { $send_cls = ' is-doing';   $send_title = 'Kho đang soạn — bấm để xem tiến độ'; $send_icon = 'fa-clipboard-list'; }
                        else                   { $send_cls = '';            $send_title = 'Gửi phiếu soạn cho nhân viên kho'; $send_icon = 'fa-paper-plane'; }
                        ?>
                        <div class="om-card-actions">
                            <button type="button"
                                    class="om-btn om-btn-sm om-btn-icon om-send-picking<?= $send_cls ?>"
                                    data-slip-id="<?= $slip ? (int) $slip['id'] : 0 ?>"
                                    data-slip-status="<?= htmlspecialchars($slip_status, ENT_QUOTES, 'UTF-8') ?>"
                                    title="<?= htmlspecialchars($send_title, ENT_QUOTES, 'UTF-8') ?>">
                                <i class="fa-solid <?= $send_icon ?>"></i>
                            </button>
                            <a class="om-btn om-btn-primary om-btn-sm om-btn-icon om-hide-m"
                               href="?mod=order_management&controllers=order_management&action=picking_slip&order_id=<?= (int) $o['id'] ?>"
                               title="Tạo phiếu soạn">
                                <i class="fa-solid fa-clipboard-list"></i>
                            </a>
                            <button type="button" class="om-btn om-btn-ghost om-btn-sm om-btn-icon om-view-order" title="Xem đơn"><i class="fa-solid fa-eye"></i></button>
                            <button type="button" class="om-btn om-btn-success om-btn-sm om-btn-icon om-confirm-outbound" title="Xác nhận xuất kho">
                                <i class="fa-solid fa-truck-ramp-box"></i>
                            </button>
                            <button type="button" class="om-lock-btn om-btn-icon<?= $locked ? ' is-on' : '' ?>" title="<?= $locked ? 'Đã khóa' : 'Khóa đơn' ?>">
                                <i class="fa-solid <?= $locked ? 'fa-lock' : 'fa-lock-open' ?>"></i>
                            </button>
                        </div>

                        <div class="om-card-checks">
                            <div class="om-card-confirm">
                                <label class="om-confirm-toggle"><input type="checkbox" class="om-confirm-check" <?= !empty($o['confirmed']) ? 'checked' : '' ?>> Xác nhận đơn hàng</label>
                            </div>
                            <div class="om-card-flags">
                                <label class="om-picked-toggle"><input type="checkbox" class="om-picked-check" <?= $picked ? 'checked' : '' ?>> Đã bốc</label>
                            </div>
                        </div>
                    </div>
                <?php endforeach; ?>
            </div>

            <?php if ($data['total_pages'] > 1): ?>
                <div class="om-pagination">
                    <?php for ($i = 1; $i <= $data['total_pages']; $i++): ?>
                        <a href="?mod=order_management&controllers=order_management&action=branch_orders&page=<?= $i ?>"
                           class="<?= $i === $data['page'] ? 'active' : '' ?>"><?= $i ?></a>
                    <?php endfor; ?>
                </div>
            <?php endif; ?>
        </div>
    </div>

    <!-- ====== VIEW CHỒNG LÊN: XEM ĐƠN HÀNG (sửa số lượng được) ======
         Trước là modal hộp nhỏ; nay là view riêng phủ vùng nội dung (khung .app-ov-* trong
         app_shell.css), nút × đưa về danh sách card. Chỉ bảng cuộn — tiêu đề, ô thêm SP,
         "Chụp" và "Lưu & gửi bán hàng" đứng yên. Ảnh "Chụp" KHÔNG chụp thẳng vùng cuộn (bị
         cắt theo khung) mà dựng bản sao đầy đủ ở #om-order-capture (xem branch_orders.js). -->
    <div class="app-ov-view om-order-view" id="om-order-view" style="display:none;">
        <div class="app-ov-head">
            <h2 class="app-ov-title"><i class="fa-solid fa-receipt"></i> <span id="om-modal-cust"></span></h2>
            <button type="button" class="om-btn om-btn-ghost om-btn-sm" id="om-view-shortage-btn">
                <i class="fa-solid fa-triangle-exclamation"></i> Xem hàng thiếu
            </button>
            <button type="button" class="app-ov-close" id="om-order-close" title="Đóng, về danh sách đơn (Esc)">&times;</button>
        </div>

        <div class="app-ov-body">
            <!-- Ghi chú — JS đổ vào khi mở đơn. Đơn CHI NHÁNH đặt: chỉ xem (hiện khi có ghi chú). Đơn do NHÀ MÁY (admin) tự tạo: luôn hiện + sửa được
                 (ô nhập #om-order-note-edit), lưu cùng nút "Lưu & gửi bán hàng". -->
            <div class="om-order-note" id="om-order-note" hidden>
                <i class="fa-regular fa-note-sticky"></i>
                <div>
                    <b id="om-order-note-label">Ghi chú của chi nhánh</b>
                    <span id="om-order-note-text"></span>
                    <textarea id="om-order-note-edit" rows="2" maxlength="1000" placeholder="Nhập ghi chú cho đơn..." hidden></textarea>
                </div>
            </div>
            <div class="om-modal-warn" id="om-modal-warn" style="display:none;"></div>
            <div class="app-ov-scroll">
                <table class="om-items om-order-table" id="om-order-table">
                    <thead>
                        <tr>
                            <th class="text-left">Tên sản phẩm</th>
                            <th>Số lượng</th>
                            <th class="no-capture" title="Tồn đang có ở nhà máy">Tồn kho</th>
                            <th>Khối lượng</th>
                            <th>Giá bán</th>
                            <th>Giá trị</th>
                            <th class="no-capture">Trạng thái</th>
                        </tr>
                    </thead>
                    <tbody id="om-modal-body"></tbody>
                    <tfoot>
                        <tr>
                            <td class="text-left"><b>Tổng cộng</b></td>
                            <td></td>
                            <td class="no-capture"></td>
                            <td data-label="Khối lượng"><b id="om-modal-weight"></b></td>
                            <td></td>
                            <td data-label="Giá trị"><b id="om-modal-value"></b></td>
                            <td class="no-capture"></td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            <div class="om-modal-add om-ov-add">
                <div class="om-search-box">
                    <input type="text" id="om-add-search" class="om-add-input" autocomplete="off"
                           placeholder="+ Thêm sản phẩm / NVL — gõ tên hoặc mã rồi chọn...">
                    <ul class="om-suggest" id="om-add-suggest"></ul>
                </div>
            </div>
        </div>

        <div class="app-ov-foot">
            <button type="button" class="om-btn om-btn-ghost" id="om-order-capture-btn" title="Chụp đơn hàng gửi khách"><i class="fa-solid fa-camera"></i> Chụp</button>
            <button type="button" class="om-btn om-btn-primary" id="om-save-qty"><i class="fa-solid fa-floppy-disk"></i> Lưu &amp; gửi bán hàng</button>
        </div>
    </div>

    <!-- Sân khấu dựng ảnh "Chụp" đơn hàng: vô hình (opacity trên lớp ngoài), JS đổ bản sao
         tiêu đề + cảnh báo + bảng đầy đủ vào #om-order-capture rồi html2canvas đúng khối này. -->
    <div class="om-capture-stage" aria-hidden="true">
        <div id="om-order-capture"></div>
    </div>

    <!-- ====== MODAL: XEM HÀNG THIẾU ====== -->
    <div class="om-modal-mask" id="om-shortage-modal" style="display:none;">
        <div class="om-modal-box om-shortage-box">
            <span class="om-modal-close" id="om-shortage-close">&times;</span>
            <div id="om-shortage-capture">
                <h3 class="om-modal-title"><i class="fa-solid fa-triangle-exclamation"></i> Hàng thiếu — <span id="om-shortage-cust"></span></h3>
                <table class="om-items om-shortage-table" id="om-shortage-table">
                    <thead>
                        <tr>
                            <th class="text-left">Tên sản phẩm</th>
                            <th>Số lượng đặt</th>
                            <th>Tồn hiện có</th>
                            <th>Thiếu</th>
                            <th>Dự kiến ngày có lại</th>
                            <th class="no-capture">&nbsp;</th>
                        </tr>
                    </thead>
                    <tbody id="om-shortage-body"></tbody>
                </table>
                <p class="om-shortage-empty" id="om-shortage-empty" style="display:none;">Đơn này không có sản phẩm thiếu tồn.</p>
            </div>
            <div class="om-modal-foot">
                <button type="button" class="om-btn om-btn-ghost" id="om-shortage-cancel">Đóng</button>
                <button type="button" class="om-btn om-btn-primary" id="om-shortage-capture-btn"><i class="fa-solid fa-camera"></i> Chụp</button>
            </div>
        </div>
    </div>

    <!-- ====== MODAL: ĐỐI CHIẾU CÔNG THỨC (click ô Thiếu) ====== -->
    <div class="om-modal-mask" id="om-recipe-modal" style="display:none;">
        <div class="om-modal-box om-recipe-box">
            <span class="om-modal-close" id="om-recipe-close">&times;</span>
            <h3 class="om-modal-title"><i class="fa-solid fa-flask"></i> Đối chiếu công thức — <span id="om-recipe-pname"></span></h3>
            <p class="om-modal-hint" id="om-recipe-hint"></p>
            <div class="om-recipe-verdict" id="om-recipe-verdict"></div>
            <table class="om-items om-recipe-table" id="om-recipe-table" style="display:none;">
                <thead>
                    <tr>
                        <th>#</th>
                        <th class="text-left">Thành phần</th>
                        <th>Cần (đm × thiếu)</th>
                        <th>Tồn hiện có</th>
                        <th>Trạng thái</th>
                    </tr>
                </thead>
                <tbody id="om-recipe-body"></tbody>
            </table>
        </div>
    </div>

    <!-- ====== VIEW CHỒNG LÊN: THÊM ĐƠN HÀNG THỦ CÔNG (1/12/2026) ======
         Trước là modal hộp nhỏ; nay phủ kín vùng nội dung giống "Đơn hiện tại" của sell_factory/order_factory (khung .app-ov-*):
         TRÁI = tồn kho nhà máy (bấm 1 dòng là thêm vào đơn), PHẢI = chi nhánh / ngày / ghi chú + bảng đơn; chân view có tổng + nút
         "Tạo đơn hàng". Tạo xong vẫn tải lại trang ra danh sách card như logic cũ (xem #om-save-new-order trong branch_orders.js). -->
    <div class="app-ov-view om-new-view" id="om-new-order-view" style="display:none;">
        <div class="app-ov-head">
            <h2 class="app-ov-title"><i class="fa-solid fa-cart-plus"></i> <span>Thêm đơn hàng thủ công</span></h2>
            <button type="button" class="app-ov-close" id="om-new-order-close" title="Đóng, về danh sách đơn (Esc)">&times;</button>
        </div>

        <div class="app-ov-body om-no-2col">
            <aside class="om-no-stock" id="om-no-stock">
                <div class="om-no-stock-search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" id="om-no-stock-q" autocomplete="off" placeholder="Tìm sản phẩm trong kho..." title="↑ ↓ chọn dòng · Enter hoặc Tab thêm vào đơn (lần đầu SL 1, bấm tiếp mỗi lần +1) — từ khoá tự bôi đen để gõ tiếp">
                    <!-- Nút × chỉ hiện khi ô đang có từ khoá (CSS :placeholder-shown): bấm = xoá từ khoá + đưa con trỏ về ô để gõ từ khoá khác. -->
                    <button type="button" class="om-input-clear" title="Xóa từ khóa" aria-label="Xóa từ khóa">&times;</button>
                </div>
                <div class="om-no-stock-list" id="om-no-stock-list">
                    <div id="om-no-stock-groups"><p class="om-no-stock-empty">Đang tải tồn kho…</p></div>
                    <!-- SP ĐANG HẾT / TỒN ÂM: chỉ do JS đổ vào khi gõ từ khoá (bấm vẫn thêm vào đơn được). -->
                    <div class="om-no-group om-no-out" id="om-no-stock-out" hidden></div>
                    <p class="om-no-stock-empty" id="om-no-stock-empty" hidden>Không có sản phẩm phù hợp.</p>
                </div>
            </aside>

            <div class="om-no-main">
                <div class="om-no-fields">
                    <!-- Chọn khách: khách mẹ (value "c<id>") và KHÁCH CON của chi nhánh xếp ngay dưới khách mẹ (value "s<id>", data-parent = id khách mẹ).
                         Chọn khách con -> đơn ghi điểm đến + liên hệ của khách con, còn doanh số / xuất kho vẫn tính cho khách mẹ.
                         Nút "+ Thêm" mở drawer thêm nhanh khách con (cùng sổ với Quản lý khách hàng › Danh sách khách của chi nhánh). -->
                    <div class="om-no-cust">
                        <!-- data-color = màu nhận diện thứ cấp của khách (khách con: màu riêng -> màu khách mẹ -> xanh mặc định, đúng như thẻ đơn); JS tô nền nhạt ô chọn theo màu này, chưa chọn = trắng. -->
                        <select id="om-new-customer">
                            <option value="">— Chọn chi nhánh —</option>
                            <?php foreach ($data['customers'] as $c): $cid = (int) $c['id']; $pcol = $om_hex($c['secondary_color'] ?? '') ?: '#16a34a'; ?>
                                <option value="c<?= $cid ?>" data-parent="<?= $cid ?>" data-color="<?= $pcol ?>"><?= htmlspecialchars((string) $c['name'], ENT_QUOTES, 'UTF-8') ?></option>
                                <?php foreach (($data['branch_customers'][$cid] ?? []) as $b): ?>
                                    <option value="s<?= (int) $b['id'] ?>" class="om-opt-sub" data-parent="<?= $cid ?>" data-color="<?= $om_hex($b['color'] ?? '') ?: $pcol ?>"
                                            title="<?= htmlspecialchars((string) $b['address'], ENT_QUOTES, 'UTF-8') ?>">&nbsp;&nbsp;&nbsp;└ <?= htmlspecialchars((string) $b['name'], ENT_QUOTES, 'UTF-8') ?></option>
                                <?php endforeach; ?>
                            <?php endforeach; ?>
                        </select>
                        <button type="button" class="om-btn om-btn-ghost om-btn-sm om-no-cust-add" id="om-new-bc-add" title="Thêm nhanh khách con của chi nhánh">
                            <i class="fa-solid fa-plus"></i> Thêm
                        </button>
                    </div>
                    <input type="date" id="om-new-order-date" title="Ngày tạo đơn" value="<?= date('Y-m-d') ?>">
                    <textarea id="om-new-order-note" rows="2" maxlength="1000" placeholder="Nhập ghi chú..." autocomplete="off"></textarea>
                </div>

                <div class="app-ov-scroll om-no-tablewrap">
                    <table class="om-items om-no-table">
                        <thead>
                            <tr>
                                <th class="om-c-idx" title="Số thứ tự dòng">#</th>
                                <th class="text-left">Tên sản phẩm</th>
                                <th>Số lượng</th>
                                <th>Giá bán</th>
                                <th>Giá trị</th>
                                <th>Trạng thái</th>
                                <th class="om-c-act" aria-label="Xóa dòng"></th>
                            </tr>
                        </thead>
                        <tbody id="om-new-modal-body"></tbody>
                    </table>
                </div>
                <div class="om-modal-add om-no-add">
                    <button type="button" class="om-add-row-btn" id="om-new-add-row-btn">
                        <i class="fa-solid fa-plus"></i> Thêm sản phẩm / NVL
                    </button>
                </div>
            </div>
        </div>

        <div class="app-ov-foot">
            <div class="om-no-totals">
                <div class="om-no-total"><span>Tổng khối lượng:</span> <b id="om-new-modal-weight">0 kg</b></div>
                <div class="om-no-total"><span>GTHH:</span> <b id="om-new-modal-value">0 đ</b></div>
            </div>
            <button type="button" class="om-btn om-btn-primary" id="om-save-new-order"><i class="fa-solid fa-floppy-disk"></i> Tạo đơn hàng</button>
        </div>
    </div>

    <!-- ====== MODAL: CÀI ĐẶT — TỰ XÓA ĐƠN ĐÃ BỐC ====== -->
    <div class="om-modal-mask" id="om-auto-delete-modal" style="display:none;">
        <div class="om-modal-box om-auto-delete-box">
            <span class="om-modal-close" id="om-auto-delete-close">&times;</span>
            <h3 class="om-modal-title"><i class="fa-solid fa-gear"></i> Tự xóa đơn đã bốc</h3>
            <p class="om-modal-hint">Đơn đã đánh dấu "Đã bốc" sẽ tự động bị xóa khỏi danh sách sau khoảng thời gian chọn, tính từ lúc đánh dấu đã bốc.</p>
            <div class="om-auto-delete-options">
                <?php
                $ad_opts = [0 => 'Không tự xóa', 1 => 'Xóa sau 1 ngày', 3 => 'Xóa sau 3 ngày', 7 => 'Xóa sau 7 ngày', 30 => 'Xóa sau 1 tháng'];
                foreach ($ad_opts as $ad_val => $ad_label):
                ?>
                    <label class="om-auto-delete-opt">
                        <input type="radio" name="om-auto-delete" value="<?= $ad_val ?>" <?= ((int) $data['auto_delete_days'] === $ad_val) ? 'checked' : '' ?>>
                        <?= htmlspecialchars($ad_label, ENT_QUOTES, 'UTF-8') ?>
                    </label>
                <?php endforeach; ?>
            </div>
            <div class="om-modal-foot">
                <button type="button" class="om-btn om-btn-primary" id="om-auto-delete-save"><i class="fa-solid fa-floppy-disk"></i> Lưu cài đặt</button>
            </div>
        </div>
    </div>

    <!-- ====== MODAL: XEM PHIẾU SOẠN NHÂN VIÊN KHO ĐÃ CHỐT ======
         Không sửa được ở đây — admin chỉ xem rồi quyết định có lấy số của kho ghi
         đè lên đơn hay không ("Cập nhật đơn hàng"). -->
    <!-- Máy tính: modal hộp giữa màn hình như cũ. Điện thoại (≤768px): VIEW TOÀN MÀN HÌNH — mũi tên back (#om-picking-back) ở góc trái về danh sách đơn,
         mỗi dòng sản phẩm là 1 card, chân cố định dưới đáy: "Số kiện dự kiến" 2 dòng (label / số kiện) rồi nút "Cập nhật đơn hàng" riêng 1 dòng (xem order_management.css). -->
    <div class="om-modal-mask" id="om-picking-modal" style="display:none;">
        <div class="om-modal-box om-picking-box">
            <span class="om-modal-close" id="om-picking-close">&times;</span>
            <div class="om-pk-head">
                <button type="button" class="om-pk-back" id="om-picking-back" title="Quay lại danh sách đơn" aria-label="Quay lại"><i class="fa-solid fa-arrow-left"></i></button>
                <h3 class="om-modal-title"><i class="fa-solid fa-dolly"></i> Phiếu soạn — <span id="om-picking-cust"></span></h3>
            </div>
            <p class="om-modal-hint" id="om-picking-state"></p>
            <div class="om-pk-body">
                <table class="om-items om-picking-table">
                    <thead>
                        <tr>
                            <th class="om-pk-idx" title="Số thứ tự dòng">#</th>
                            <th class="text-left">Tên sản phẩm</th>
                            <th>Đơn đặt</th>
                            <th>Thực soạn</th>
                            <th>Chung kiện</th>
                            <th>Chênh lệch</th>
                        </tr>
                    </thead>
                    <tbody id="om-picking-body"></tbody>
                </table>
                <div class="om-picking-kien" id="om-picking-kien"></div>
                <div class="om-picking-removed" id="om-picking-removed" style="display:none;">
                    <div class="om-picking-removed-head"><i class="fa-solid fa-trash-can"></i> Nhân viên đã gỡ khỏi phiếu — bấm để cho vào lại</div>
                    <div id="om-picking-removed-list"></div>
                </div>
            </div>
            <div class="om-modal-foot">
                <span class="om-picking-sum" id="om-picking-sum"><span class="om-pk-sum-lab">Số kiện dự kiến</span><b class="om-pk-sum-val" id="om-picking-sum-val"></b></span>
                <button type="button" class="om-btn om-btn-primary" id="om-picking-sync">
                    <i class="fa-solid fa-rotate"></i> Cập nhật đơn hàng
                </button>
            </div>
        </div>
    </div>

    <!-- ====== MODAL: XÁC NHẬN "ĐÃ BỐC" TRƯỚC KHI XUẤT KHO ====== -->
    <div class="om-modal-mask" id="om-outbound-confirm-modal" style="display:none;">
        <div class="om-modal-box om-outbound-confirm-box">
            <span class="om-modal-close" id="om-outbound-confirm-close">&times;</span>
            <h3 class="om-modal-title"><i class="fa-solid fa-truck-ramp-box"></i> Xác nhận xuất kho</h3>
            <p class="om-modal-hint">Đơn này chưa đánh dấu "Đã bốc". Tiếp tục sẽ tự động đánh dấu "Đã bốc" và chuyển sang phiếu xuất kho bán hàng.</p>
            <div class="om-modal-foot">
                <button type="button" class="om-btn om-btn-ghost" id="om-outbound-confirm-cancel">Hủy</button>
                <button type="button" class="om-btn om-btn-primary" id="om-outbound-confirm-ok">OK, đã bốc</button>
            </div>
        </div>
    </div>

    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <!-- Drawer "Thêm khách con của chi nhánh" (dùng chung với Quản lý khách hàng) — branch_orders.js gọi BranchCustomerDrawer.open(). -->
    <script>
        window.OM_BC_PARENTS = <?= json_encode($bc_parents, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?>;
    </script>
    <script src="<?php echo asset_ver('public/js/shared/branch_customer_drawer.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/photo_tools.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/order_management/branch_orders.js'); ?>"></script>
    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
</body>

</html>
