/*
 * ============================================================================
 *  KHO — view "Soạn hàng" (/warehouse/picking_task)
 * ----------------------------------------------------------------------------
 *  Nhân viên kho thao tác trực tiếp trên điện thoại hoặc máy tính.
 *
 *  MỌI THAY ĐỔI ĐỀU GHI THẲNG LÊN SERVER rồi vẽ lại từ dữ liệu server trả về —
 *  cố ý không giữ trạng thái ở client, vì phiếu có thể mở song song trên điện
 *  thoại và máy tính, giữ ở client là hai bên lệch nhau ngay.
 *
 *  THỨ TỰ DÒNG PHẢI GIỮ NGUYÊN GIỮA CÁC LẦN VẼ LẠI (yêu cầu của anh Sáu):
 *  chốt một lần lúc mở phiếu (thuTuDong). Đổi số lượng hay bấm quy đổi kiện/số
 *  làm dòng rơi sang nhóm quy cách khác; nếu sắp lại theo nhóm thì dòng nhảy đi
 *  mất chỗ ngay dưới tay đang bốc.
 *
 *  Thao tác trên 1 dòng (không còn cử chỉ gạt — đứng bốc hàng một tay thì gạt
 *  trúng/trượt thất thường, bấm dứt khoát hơn):
 *   - Bấm TÊN HÀNG        -> modal đánh số chung kiện
 *   - Bấm Ô SỐ LƯỢNG      -> quy đổi kiện <-> số
 *   - Bấm ĐÚP Ô SỐ LƯỢNG  -> modal đổi số bốc thực tế
 * ============================================================================
 */
(function ($) {
    'use strict';

    var BASE  = '?mod=warehouse&controllers=warehouse&action=';
    var SLIP  = window.WPK_SLIP || null;
    var SLIPS = window.WPK_SLIPS || [];
    var ME     = window.WPK_ME || { id: 0 };
    var CHIXEM = false;   // đang xem lại 1 phiếu trong lịch sử -> khoá mọi thao tác
    /* KHACH = chi nhánh ĐẶT HÀNG vào xem tiến độ soạn đơn của mình (chuông "đã gửi xuống kho"):
       chỉ xem, không thao tác gì — server cũng chặn mọi endpoint ghi (wh_guard_json). */
    var KHACH  = !!Number(ME.readonly || 0);

    var rawMode   = {};   // {itemId: true} — dòng đang hiện SỐ thay vì quy đổi kiện
    var kienTimer = {};   // {group: timeoutId} — hẹn 2s mới báo sai định dạng
    var thuTuDong = {};   // {itemId: thứ tự} — CHỐT lúc mở phiếu, không sắp lại nữa
    /* KHACH-only: khi nhà máy đổi số lượng thực bốc, hiện tạm số CŨ (gạch, nhỏ) bên dưới số MỚI
       để chi nhánh nhận ra ngay có điều chỉnh — xem noteQtyChange()/rowHtml(). */
    var qtyChangeMap = {};      // {itemId: {old: "text cũ", ts: epoch_ms}}
    var QTY_CHANGE_TTL = 30000; // 30s đủ để nhận ra, không lưu vĩnh viễn gây rối mắt

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function num(n) {
        n = Number(n) || 0;
        return (Math.round(n * 100) / 100).toLocaleString('vi-VN');
    }
    /** Số kg hiển thị: tối đa 3 số lẻ, dấu phẩy kiểu Việt ("2,5"). */
    function numKg(n) {
        n = Number(n) || 0;
        return (Math.round(n * 1000) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 3 });
    }
    /** Số kg nhân viên gõ ("2,5" hoặc "2.5", để trống = 0) -> chuỗi dùng dấu chấm để gửi máy chủ; sai định dạng -> null. */
    function chuanKg(raw) {
        var s = String(raw == null ? '' : raw).trim().replace(',', '.');
        if (s === '') return '';
        return /^\d{1,6}(\.\d+)?$/.test(s) ? s : null;
    }
    /** Thông báo nổi tự tắt (PhotoTools.toast: 'ok' xanh · 'warn' cam · 'err' đỏ). Thiếu thư viện thì rơi về hộp thoại. */
    function wpkToast(msg, kind, ms) {
        if (window.PhotoTools && window.PhotoTools.toast) window.PhotoTools.toast(msg, kind || 'ok', ms);
        else alert(msg);
    }
    function slipId() { return SLIP ? Number(SLIP.id) : 0; }
    function editable() {
        if (CHIXEM || KHACH) return false;   // xem lại phiếu cũ / chi nhánh xem nhờ: chỉ đọc
        return !!SLIP && !Number(SLIP.synced) && (SLIP.status === 'new' || SLIP.status === 'doing');
    }
    function dongSong() { return ((SLIP && SLIP.items) || []).filter(function (i) { return !i.removed; }); }
    function timDong(id) {
        var r = ((SLIP && SLIP.items) || []).filter(function (x) { return Number(x.id) === Number(id); });
        return r[0] || null;
    }

    /* =====================================================================
     *  THỨ TỰ DÒNG — chốt một lần, sau đó giữ nguyên
     * ---------------------------------------------------------------------
     *  Thuật toán sắp giống hệt phiếu soạn A4 (picking_slip.js) để nhân viên
     *  cầm phiếu giấy và nhìn màn hình thấy cùng một thứ tự:
     *  nhóm 1 chẵn quy cách · 2 quy cách + lẻ · 3 đã quy đổi ra số · 4 lẻ ·
     *  5 nguyên vật liệu. Nhưng CHỈ chạy lúc mở phiếu — xem chú thích đầu tệp.
     * ===================================================================== */
    function rowGroup(it) {
        if (it.item_type === 'offflow' || it.off_flow) return 6;     // hàng ngoài luồng luôn nằm CUỐI danh sách
        if (it.item_type === 'material') return 5;
        var ops = Number(it.ops_qty) || 0;
        var whole = Number(it.kien_whole) || 0;
        var rem = Number(it.kien_rem) || 0;
        if (ops > 0 && whole > 0 && rem === 0) return 1;
        if (ops > 0 && whole > 0 && rem > 0) return 2;
        return 4;
    }
    function cmpRow(a, b) {
        var sa = a.sort_order, sb = b.sort_order;
        var na = (sa !== null && sa !== '' && !isNaN(sa)) ? Number(sa) : null;
        var nb = (sb !== null && sb !== '' && !isNaN(sb)) ? Number(sb) : null;
        if (na !== null && nb !== null) { if (na !== nb) return na - nb; }
        else if (na !== null) return -1;
        else if (nb !== null) return 1;
        return String(a.product_name || '').localeCompare(String(b.product_name || ''), 'vi');
    }
    /** Chốt thứ tự cho phiếu vừa mở. Dòng thêm sau nhận số lớn dần -> luôn xuống cuối. */
    function chotThuTu() {
        thuTuDong = {};
        dongSong().slice().sort(function (a, b) {
            var ga = rowGroup(a), gb = rowGroup(b);
            if (ga !== gb) return ga - gb;
            return cmpRow(a, b);
        }).forEach(function (it, i) { thuTuDong[it.id] = i; });
    }
    function theoThuTu(items) {
        var max = Object.keys(thuTuDong).length;
        return items.slice().sort(function (a, b) {
            var xa = (thuTuDong[a.id] != null) ? thuTuDong[a.id] : (max + Number(a.id));
            var xb = (thuTuDong[b.id] != null) ? thuTuDong[b.id] : (max + Number(b.id));
            return xa - xb;
        });
    }

    /* =====================================================================
     *  VẼ
     * ===================================================================== */

    /** Nút "máy ảnh + số hình" của dòng hàng ngoài luồng: bấm để xem / chụp thêm. Chưa có hình -> viền cam nhắc chụp. */
    function nutAnhHtml(it) {
        var n = (it.photos || []).length;
        return '<button type="button" class="wpk-offph' + (n ? '' : ' is-empty') + '" title="' + (n ? 'Xem hình đính kèm' : 'Chưa có hình — bấm để chụp') + '">' +
            '<i class="fa-solid fa-camera"></i><b>' + n + '</b></button>';
    }

    function rowHtml(it) {
        var locked = !!it.picked;
        var isOff = (it.item_type === 'offflow') || !!it.off_flow;
        var qtyText = rawMode[it.id] ? num(it.qty_actual) : (it.kien_text || '');
        // KHACH: nhà máy vừa đổi số bốc thực tế -> hiện số CŨ (gạch, nhỏ) dưới số MỚI ~30s.
        var chg = (KHACH && qtyChangeMap[it.id]) ? qtyChangeMap[it.id] : null;
        var sub = [];
        if (it.pack_label) sub.push(esc(it.pack_label));
        if (it.inv_kien) sub.push('TK: ' + esc(it.inv_kien));
        if (it.item_type === 'material') sub.push('<span class="wpk-tag">NVL</span>');
        if (isOff) {
            sub.push('<span class="wpk-tag wpk-tag-off">ngoài luồng</span>');
            // Số kg của dòng ngoài luồng (cộng vào tổng khối lượng báo nhà vận chuyển): đang soạn thì là nút bấm để sửa/nhập, xem lại thì chỉ là nhãn.
            var kgv = Number(it.weight_kg) || 0;
            if (editable() && !locked) sub.push('<button type="button" class="wpk-tag wpk-tag-kg wpk-offkg' + (kgv > 0 ? '' : ' is-empty') + '" title="' + (kgv > 0 ? 'Bấm để sửa số kg' : 'Chưa nhập số kg — bấm để nhập') + '">' +
                '<i class="fa-solid fa-weight-hanging"></i> ' + (kgv > 0 ? numKg(kgv) + ' kg' : 'nhập kg') + '</button>');
            else if (kgv > 0) sub.push('<span class="wpk-tag wpk-tag-kg"><i class="fa-solid fa-weight-hanging"></i> ' + numKg(kgv) + ' kg</span>');
        } else if (it.added_by_staff) sub.push('<span class="wpk-tag wpk-tag-add">kho thêm</span>');

        var warn = it.is_short
            ? '<i class="fa-solid fa-triangle-exclamation wpk-short" title="Thiếu tồn: cần ' + num(it.qty_actual) + ', tồn ' + num(it.stock) + '"></i>'
            : '';
        // Số chung kiện nằm SÁT TRÁI, cùng dòng với tên hàng (không xuống dòng riêng).
        var grp = (it.kien_group !== null && it.kien_group !== undefined)
            ? '<span class="wpk-grp-badge" title="Chung kiện ' + it.kien_group + '">' + it.kien_group + '</span>' : '';
        var remind = it.reminder_note
            ? '<div class="wpk-remind"><i class="fa-solid fa-thumbtack"></i> ' + esc(it.reminder_note) + '</div>' : '';

        /* Xem lại phiếu cũ: GIỮ NGUYÊN bố cục đang soạn — vẫn quy cách, tồn kho, cảnh báo
           thiếu và dấu tích xanh. Chỉ khác: dấu tích bị khoá, không có nút xoá, không có ô
           nhập, và KHÔNG làm mờ dòng (phiếu này soạn xong rồi, mờ đi lại khó đọc). */
        if (CHIXEM) {
            return '' +
                '<div class="wpk-row is-readonly" data-id="' + it.id + '">' +
                  '<div class="wpk-row-main">' +
                    '<div class="wpk-name-wrap">' + grp +
                      '<div class="wpk-name">' +
                        '<div class="wpk-name-text">' + warn + esc(String(it.product_name || '').toUpperCase()) + '</div>' +
                        (sub.length ? '<div class="wpk-sub">' + sub.join(' · ') + '</div>' : '') +
                      '</div>' +
                    '</div>' +
                    '<div class="wpk-qty-wrap">' +
                      '<label class="wpk-chk is-lock"><input type="checkbox" checked disabled><span></span></label>' +
                      (isOff ? nutAnhHtml(it) : '<span class="wpk-qty">' + esc(qtyText) + '</span>') +
                    '</div>' +
                  '</div>' +
                '</div>';
        }

        return '' +
            '<div class="wpk-row' + (locked ? ' is-picked' : '') + '" data-id="' + it.id + '">' +
              '<div class="wpk-row-main">' +
                '<div class="wpk-name-wrap">' +
                  grp +
                  '<div class="wpk-name">' +
                    '<div class="wpk-name-text">' + warn + esc(String(it.product_name || '').toUpperCase()) + '</div>' +
                    (sub.length ? '<div class="wpk-sub">' + sub.join(' · ') + '</div>' : '') +
                    remind +
                  '</div>' +
                '</div>' +
                '<div class="wpk-qty-wrap">' +
                  '<label class="wpk-chk"><input type="checkbox" class="wpk-picked"' + (locked ? ' checked' : '') + '><span></span></label>' +
                  (isOff ? nutAnhHtml(it) : chg
                    ? '<span class="wpk-qty wpk-qty-changed' + (quyDoiDuoc(it) ? '' : ' is-plain') + '" title="Vừa được nhà máy điều chỉnh">' +
                        '<span class="wpk-qty-new">' + esc(qtyText) + '</span>' +
                        '<span class="wpk-qty-old">' + esc(chg.old) + '</span>' +
                      '</span>'
                    : '<span class="wpk-qty' + (quyDoiDuoc(it) ? '' : ' is-plain') + '">' + esc(qtyText) + '</span>') +
                '</div>' +
                (KHACH ? '' : '<button type="button" class="wpk-del" title="Gỡ khỏi phiếu">&times;</button>') +
              '</div>' +
            '</div>';
    }

    function renderList() {
        var $list = $('#wpk-list');
        if (!$list.length || !SLIP) return;

        var live = dongSong();
        var gone = ((SLIP.items) || []).filter(function (i) { return i.removed; });

        var html = '';
        theoThuTu(live).forEach(function (it) { html += rowHtml(it); });
        $list.html(html || '<p class="wpk-empty">Phiếu này không còn dòng hàng nào.</p>');

        $('#wpk-total-label').text('TỔNG ' + live.length + ' SP');

        // Khối "đã gỡ": giữ lại để admin (và cả nhân viên lỡ tay) bấm cho vào lại.
        // Chi nhánh xem nhờ (KHACH) CŨNG được thấy khối này (biết SP nào bị gỡ khỏi đơn mình) —
        // chỉ khác là không có nút "Đưa lại vào phiếu". Xem lại phiếu cũ (CHIXEM) thì ẩn hẳn
        // (giữ nguyên hành vi cũ, phiếu đã chốt không còn ý nghĩa "gỡ tạm" nữa).
        var $rm = $('#wpk-removed');
        if (!gone.length || CHIXEM) { $rm.attr('hidden', true); }
        else {
            $rm.removeAttr('hidden');
            $('#wpk-removed-count').text('(' + gone.length + ')');
            $('#wpk-removed-list').html(gone.map(function (it) {
                var restoreBtn = KHACH ? '' : '<button type="button" class="wpk-restore" title="Đưa lại vào phiếu"><i class="fa-solid fa-rotate-left"></i></button>';
                return '<div class="wpk-removed-item' + (KHACH ? ' is-readonly' : '') + '" data-id="' + it.id + '">' +
                    '<span>' + esc(it.product_name) + '</span>' +
                    restoreBtn +
                    '</div>';
            }).join(''));
        }

        $('#wpk-slip').toggleClass('is-locked', !editable()).toggleClass('is-readonly', CHIXEM || KHACH);
        // Xem lại phiếu cũ / chi nhánh xem nhờ: giấu ô thêm hàng, nút dưới đổi thành "Chi tiết".
        $('#wpk-toolbar').toggle(!CHIXEM && !KHACH);
        // Nút "+ Thêm hàng ngoài luồng" dưới danh sách: chỉ khi thao tác được (không xem lại lịch sử / không phải chi nhánh / phiếu chưa chốt hẳn).
        $('#wpk-off-add').toggle(!CHIXEM && !KHACH && !Number(SLIP.synced));
        // Chi nhánh không có quyền CHỐT phiếu ("Soạn xong") nhưng VẪN được bấm "Chi tiết" khi
        // đang xem lại 1 phiếu trong lịch sử (CHIXEM) — nút chỉ thật sự ẩn khi KHACH ở màn "đang
        // soạn" hiện tại (không có gì để họ bấm chốt).
        $('#wpk-finish')
            .toggle(!KHACH || CHIXEM)
            .prop('disabled', CHIXEM ? false : !editable())
            .html(CHIXEM
                ? '<i class="fa-solid fa-circle-info"></i> Chi tiết'
                : '<i class="fa-solid fa-circle-check"></i> Soạn xong');
    }

    function renderKien() {
        var $box = $('#wpk-kien');
        if (!$box.length || !SLIP) return;
        var groups = (SLIP.summary && SLIP.summary.groups) || [];
        if (!groups.length) { $box.empty().attr('hidden', true); return; }

        // Giữ đúng ô đang gõ: chỉ dựng lại khi tập nhóm thay đổi.
        var kyHieu = groups.slice().sort(function (a, b) { return a - b; }).join(',');
        if ($box.attr('data-groups') === kyHieu) return;
        $box.attr('data-groups', kyHieu);

        var map = SLIP.kien_map || {};
        var html = '<div class="wpk-kien-head"><i class="fa-solid fa-box"></i> Đóng chung kiện</div>';
        groups.slice().sort(function (a, b) { return a - b; }).forEach(function (g) {
            html += '<div class="wpk-kien-row" data-group="' + g + '">' +
                '<label>Kiện (' + g + ') =</label>' +
                '<input type="text" class="wpk-kien-input" value="' + esc(map[String(g)] || '') + '" placeholder="1T hoặc 1B" autocomplete="off">' +
                '<div class="wpk-kien-err" hidden>Bắt buộc có <b>T</b> (thùng) hoặc <b>B</b> (bao) — ví dụ <b>1T</b>, <b>2B</b>.</div>' +
                '</div>';
        });
        $box.html(html).removeAttr('hidden');
    }

    /** "8B + 31T + 6 SP lẻ = 800 kg" — số kiện đi kèm khối lượng để biết luôn xe nào chở nổi.
        Khối lượng LÀM TRÒN 0 số lẻ (359,5 -> 360): đứng bốc hàng không ai cần tới lạng. */
    function chuoiKien(s) {
        if (!s) return '—';
        var t = s.text || '';
        var kg = Math.round(Number(s.weight) || 0);
        if (!t && !kg) return '—';
        return (t || '—') + (kg ? ' = ' + kg.toLocaleString('vi-VN') + ' kg' : '');
    }

    function renderSummary() {
        if (!SLIP) return;
        $('#wpk-sum').text(chuoiKien(SLIP.summary));
        var shorts = dongSong().filter(function (i) { return i.is_short; });
        var $w = $('#wpk-warn');
        if (!shorts.length || CHIXEM) { $w.attr('hidden', true).empty(); return; }
        /* FAQ "{chip} Thiếu tồn (N)": trên điện thoại MẶC ĐỊNH GẬP, bấm tiêu đề mới xổ danh sách (CSS .wpk-warn.is-open); máy tính vẫn
           luôn mở. Trạng thái gập/mở nhớ ở biến warnOpen vì renderSummary chạy lại sau mỗi lần tích / poll — không nhớ thì đang xổ lại bị gập. */
        // Mỗi mặt hàng MỘT DÒNG — gộp hết vào một dòng dài thì đứng bốc hàng không đọc nổi.
        $w.removeAttr('hidden').toggleClass('is-open', warnOpen).html(
            '<button type="button" class="wpk-warn-toggle" aria-expanded="' + (warnOpen ? 'true' : 'false') + '">' +
                '<span class="wpk-warn-chip"><i class="fa-solid fa-triangle-exclamation"></i></span>' +
                '<span class="wpk-warn-title">Thiếu tồn (' + shorts.length + ')</span>' +
                '<i class="fa-solid fa-chevron-down wpk-warn-chev"></i>' +
            '</button>' +
            '<div class="wpk-warn-body">' +
            shorts.map(function (i) {
                return '<div class="wpk-warn-line"><b>' + esc(i.product_name) + '</b>' +
                    '<span>tồn ' + num(i.stock) + ' ' + esc(i.unit || '') + '</span></div>';
            }).join('') +
            '</div>'
        );
    }
    var warnOpen = false;
    $(document).on('click', '.wpk-warn-toggle', function () {
        warnOpen = !warnOpen;
        $('#wpk-warn').toggleClass('is-open', warnOpen);
        $(this).attr('aria-expanded', warnOpen ? 'true' : 'false');
    });

    /* ---- Chip chọn phiếu: nhiều phiếu cùng lúc, bộ đếm cập nhật ngay khi tích ---- */
    function renderChips() {
        var $box = $('#wpk-chips');
        if (!$box.length) return;
        $box.html(SLIPS.map(function (s) {
            var mo   = SLIP && Number(s.id) === slipId();
            var done = String(s.status) === 'done';
            var tot = Number(s.total_items) || 0, pk = Number(s.picked_items) || 0;
            // MÀU RIÊNG TỪNG KHÁCH (customers.secondary_color) — chip PLDN vẫn vàng dù đang
            // mở PLHCM màu đỏ. Đổ vào biến --c của riêng chip đó, CSS đọc var(--c) nên không
            // chip nào ăn theo màu của phiếu đang mở.
            var mau = s.accent || '#16a34a';
            // Phiếu đang mở -> is-open (nền màu khách); phiếu CÒN PHẢI SOẠN -> is-active
            // (chữ + viền màu khách) để nhân viên thấy ngay còn mấy phiếu và nhảy qua lại.
            var cls = 'wpk-chip' + (mo ? ' is-open' : '') + (done ? ' is-done' : ' is-active');
            return '<button type="button" class="' + cls + '" data-slip-id="' + s.id + '"' +
                ' style="--c: ' + esc(mau) + '">' +
                '<span class="wpk-chip-name">' + esc(s.label) + '</span>' +
                '<span class="wpk-chip-count">' + pk + '/' + tot + '</span>' +
                (done ? '<i class="fa-solid fa-circle-check"></i>' : '') +
                // Điện thoại: bấm lại chip đang mở -> xem thông tin khách (khối thông tin ở đầu phiếu đã ẩn). Icon chỉ hiện ở chip đang mở, trên điện thoại (CSS).
                (mo ? '<i class="fa-solid fa-circle-info wpk-chip-info" title="Xem thông tin khách hàng"></i>' : '') +
                (ME.is_admin ? '<span class="wpk-chip-del" title="Gỡ phiếu soạn này">&times;</span>' : '') +
                '</button>';
        }).join(''));
    }
    /* ---- KHÔNG còn hộp "Các thay đổi bạn đã thực hiện có thể không được lưu" khi rời trang (bỏ 3/12/2026) ----
       Bản cũ chặn beforeunload mỗi khi còn phiếu chưa "Soạn xong". Hộp đó SAI NGHĨA: trang này lưu NGAY từng thao tác
       (tích dòng, đổi số, chung kiện, thêm/gỡ hàng... đều qua post() lên máy chủ liền) nên không có gì "chưa lưu"; chữ trong hộp do
       trình duyệt tự đặt, không sửa được; lại còn nhảy ra cả với chi nhánh chỉ xem hay khi chưa đụng vào gì. Điều nó thật sự nhắc là
       "còn phiếu chưa bấm Soạn xong" (chuông chỉ báo admin lúc đó) — hàng chip ở đầu trang đã cho thấy còn mấy phiếu dở. */

    /** Đồng bộ bộ đếm của phiếu đang mở từ dữ liệu vừa nhận (không đợi tải lại trang). */
    function capNhatChipHienTai() {
        if (!SLIP) return;
        var live = dongSong();
        for (var i = 0; i < SLIPS.length; i++) {
            if (Number(SLIPS[i].id) !== slipId()) continue;
            SLIPS[i].total_items  = live.length;
            SLIPS[i].picked_items = live.filter(function (x) { return x.picked; }).length;
            SLIPS[i].status       = SLIP.status;
            break;
        }
        renderChips();
    }

    function renderAll() { renderList(); renderKien(); renderSummary(); capNhatChipHienTai(); }

    /* =====================================================================
     *  GỬI LỆNH
     * ===================================================================== */
    function post(action, data, done) {
        $.post(BASE + action, data, null, 'json')
            .done(function (res) {
                if (!res || !res.ok) { alert((res && res.msg) || 'Không lưu được.'); return; }
                if (res.slip) { SLIP = res.slip; renderAll(); }
                if (typeof done === 'function') done(res);
            })
            .fail(function () { alert('Lỗi mạng / máy chủ.'); });
    }

    /* ----- Tích "bốc đủ" = khóa dòng; tích lại = mở ra sửa ----- */
    $(document).on('change', '.wpk-picked', function () {
        var id = Number($(this).closest('.wpk-row').data('id')) || 0;
        if (!id) return;
        post('set_item_picked', { item_id: id, picked: this.checked ? 1 : 0 });
    });

    /* ----- Gỡ / phục hồi dòng ----- */
    $(document).on('click', '.wpk-del', function () {
        var $row = $(this).closest('.wpk-row');
        var id = Number($row.data('id')) || 0;
        if (!id) return;
        if (!confirm('Gỡ "' + $row.find('.wpk-name-text').text().trim() + '" khỏi phiếu soạn?')) return;
        post('set_item_removed', { item_id: id, removed: 1 });
    });
    $(document).on('click', '.wpk-restore', function () {
        var id = Number($(this).closest('.wpk-removed-item').data('id')) || 0;
        if (!id) return;
        post('set_item_removed', { item_id: id, removed: 0 });
    });

    /** Dòng có gì để quy đổi không? Số lượng chưa đủ 1 kiện (vd 10 gói mà quy cách
        15 gói/thùng) thì ô vốn đã hiện số lẻ rồi — bấm vào chẳng đổi được gì. */
    function quyDoiDuoc(it) {
        return !!it && (Number(it.ops_qty) || 0) > 0 && (Number(it.kien_whole) || 0) > 0;
    }

    /* =====================================================================
     *  BẤM Ô SỐ LƯỢNG
     *   1 lần  -> quy đổi kiện <-> số (không đụng thứ tự dòng)
     *   2 lần  -> modal đổi số bốc thực tế
     *  Bấm đúp cũng sinh ra 2 cú click, nên phải HOÃN việc quy đổi ~230ms rồi
     *  huỷ nếu bấm đúp tới — không thì màn hình nháy 2 lần trước khi modal mở.
     * ===================================================================== */
    var henQuyDoi = null;

    $(document).on('click', '.wpk-qty', function () {
        var $o = $(this);
        var id = Number($o.closest('.wpk-row').data('id')) || 0;
        if (!id) return;
        var it = timDong(id);
        if (!quyDoiDuoc(it)) return;              // nhỏ hơn quy cách -> giữ nguyên
        clearTimeout(henQuyDoi);
        henQuyDoi = setTimeout(function () {
            rawMode[id] = !rawMode[id];
            $o.text(rawMode[id] ? num(it.qty_actual) : (it.kien_text || ''));
        }, 230);
    });

    $(document).on('dblclick', '.wpk-qty', function () {
        clearTimeout(henQuyDoi);
        if (!editable()) return;
        var id = Number($(this).closest('.wpk-row').data('id')) || 0;
        var it = id ? timDong(id) : null;
        if (!it) return;
        if (it.picked) { alert('Dòng đã tích bốc đủ — bỏ tích trước rồi mới sửa được số.'); return; }
        dongDangSua = id;
        $('#wpk-qty-sub').html(esc(it.product_name) +
            (it.pack_label ? ' · ' + esc(it.pack_label) : '') +
            ' · đơn đặt <b>' + esc(it.order_kien || num(it.qty_order)) + '</b>');
        $('#wpk-qty-unit').text(it.unit || '');
        $('#wpk-qty-val').val(Number(it.qty_actual) || 0);
        veTruocQuyDoi();
        $('#wpk-qty-modal').removeAttr('hidden');
        setTimeout(function () { $('#wpk-qty-val').trigger('focus').trigger('select'); }, 30);
    });

    /* =====================================================================
     *  BẤM TÊN HÀNG -> modal đánh số chung kiện
     * ===================================================================== */
    $(document).on('click', '.wpk-name-wrap', function () {
        if (!editable()) return;
        var id = Number($(this).closest('.wpk-row').data('id')) || 0;
        var it = id ? timDong(id) : null;
        if (!it) return;
        if (it.picked) { alert('Dòng đã tích bốc đủ — bỏ tích trước rồi mới đánh chung kiện được.'); return; }
        dongDangSua = id;
        $('#wpk-group-sub').html(esc(it.product_name) +
            (it.inv_kien ? ' · TK ' + esc(it.inv_kien) : ''));
        $('#wpk-group-val').val(it.kien_group != null ? it.kien_group : '');
        $('#wpk-group-modal').removeAttr('hidden');
        setTimeout(function () { $('#wpk-group-val').trigger('focus').trigger('select'); }, 30);
    });

    /* ---- Hai modal nhập: lưu / bỏ / đóng ---- */
    var dongDangSua = 0;

    function dongModal(id) { $('#' + id).attr('hidden', true); }
    $(document).on('click', '[data-wpk-close]', function () { dongModal($(this).data('wpk-close')); });
    $(document).on('click', '.wpk-modal-mask', function (e) {
        if (e.target === this) $(this).attr('hidden', true);
    });

    /** Nháy sáng số chung kiện vừa đặt. */
    function nhaySoKien(id) {
        var $o = $('.wpk-row[data-id="' + id + '"] .wpk-grp-badge');
        if (!$o.length) return;
        $o.removeClass('is-flash');
        void $o[0].offsetWidth;
        $o.addClass('is-flash');
        setTimeout(function () { $o.removeClass('is-flash'); }, 1100);
    }

    /* Giống hệt modal đổi số: CHỈ "Xác nhận" mới ghi, bấm × là không đổi gì.
       Bỏ trống ô rồi Xác nhận = bỏ chung kiện (khỏi cần nút riêng). */
    $(document).on('click', '#wpk-group-save', function () {
        var raw = String($('#wpk-group-val').val() || '').trim();
        var id  = dongDangSua;
        if (!id) return;
        if (raw !== '' && (isNaN(Number(raw)) || Number(raw) <= 0)) {
            alert('Nhập số kiện chung lớn hơn 0, hoặc để trống để bỏ chung kiện.');
            return;
        }
        dongModal('wpk-group-modal');
        post('set_item_group', { item_id: id, group: raw === '' ? '' : Number(raw) },
            function () { nhaySoKien(id); });
    });

    /** Xem trước: gõ 90 mà quy cách 30 gói/bao thì báo luôn "= 3B".
        Dưới 1 kiện VẪN LƯU BÌNH THƯỜNG — chỉ nói cho biết sẽ hiện ra số lẻ. */
    function veTruocQuyDoi() {
        var it = timDong(dongDangSua);
        var v = Number($('#wpk-qty-val').val());
        var ops = it ? (Number(it.ops_qty) || 0) : 0;
        if (!it || isNaN(v) || v < 0 || ops <= 0) { $('#wpk-qty-preview').text(''); return; }
        var chan = Math.floor(v / ops), du = v - chan * ops;
        $('#wpk-qty-preview').text(chan > 0
            ? ('= ' + chan + (it.letter || '') + (du > 0 ? ' + ' + num(du) + ' ' + (it.unit || '') : ''))
            : ('= ' + num(v) + ' ' + (it.unit || '') + ' (chưa đủ 1 ' + (it.short_name || 'kiện') + ')'));
    }
    $(document).on('input', '#wpk-qty-val', veTruocQuyDoi);

    /** Nháy sáng ô số lượng vừa đổi — để mắt bắt được ngay là số nào vừa thay. */
    function nhayOSoLuong(id) {
        var $o = $('.wpk-row[data-id="' + id + '"] .wpk-qty');
        if (!$o.length) return;
        $o.removeClass('is-flash');
        void $o[0].offsetWidth;          // ép tính lại layout, không thì chạy 2 lần liên tiếp mất hiệu ứng
        $o.addClass('is-flash');
        setTimeout(function () { $o.removeClass('is-flash'); }, 1100);
    }

    $(document).on('click', '#wpk-qty-save', function () {
        var v = Number($('#wpk-qty-val').val());
        var id = dongDangSua;
        if (!id) return;
        if (isNaN(v) || v < 0) { alert('Số lượng không hợp lệ.'); return; }
        dongModal('wpk-qty-modal');
        /* Đưa dòng về hiển thị QUY ĐỔI KIỆN. Nếu trước đó người dùng đã bấm để xem số thô,
           cờ rawMode của dòng vẫn còn bật, vẽ lại sẽ ra "95" thay vì "3B 5" — trong khi số
           bốc phải đọc theo kiện mới đúng nghiệp vụ. Muốn xem lại số thô thì bấm 1 cái. */
        delete rawMode[id];
        // Số dưới quy cách vẫn ghi bình thường; sau khi vẽ lại thì nháy sáng ô đó.
        post('set_item_qty', { item_id: id, qty: v }, function () { nhayOSoLuong(id); });
    });
    $(document).on('keydown', '#wpk-group-val, #wpk-qty-val', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        $(this.id === 'wpk-group-val' ? '#wpk-group-save' : '#wpk-qty-save').trigger('click');
    });

    /* =====================================================================
     *  KHAI CHUNG KIỆN "Kiện (1) = 1T"
     *  Chỉ báo sai định dạng khi nhân viên NGƯNG GÕ 2s — báo ngay từng phím
     *  thì gõ "1" đã đỏ lòm trong khi họ đang định gõ tiếp "T".
     * ===================================================================== */
    function collectKien() {
        var map = {};
        $('#wpk-kien .wpk-kien-row').each(function () {
            map[String($(this).data('group'))] = String($(this).find('.wpk-kien-input').val() || '').trim();
        });
        return map;
    }
    $(document).on('input', '.wpk-kien-input', function () {
        var $row = $(this).closest('.wpk-kien-row');
        var g = String($row.data('group'));
        var v = String($(this).val() || '').trim().toUpperCase();
        var hopLe = (v === '') || /^\d+\s*[TB]$/.test(v);
        if (hopLe) { $row.removeClass('is-bad').find('.wpk-kien-err').attr('hidden', true); }

        clearTimeout(kienTimer[g]);
        var map = collectKien();
        kienTimer[g] = setTimeout(function () {
            if (!hopLe) { $row.addClass('is-bad').find('.wpk-kien-err').removeAttr('hidden'); return; }
            // Vẽ lại khối kiện sẽ cướp con trỏ đang gõ -> chỉ cập nhật dòng tổng.
            $.post(BASE + 'save_kien', { slip_id: slipId(), map: JSON.stringify(map) }, null, 'json')
                .done(function (res) {
                    if (res && res.ok && res.slip) { SLIP = res.slip; renderSummary(); }
                });
        }, 2000);
    });

    /* ----- Ghi chú CỦA CHI NHÁNH (chỉ xem) -----
       Ghi chú này là chuỗi chi nhánh gõ lúc đặt hàng, chép vào phiếu khi gửi xuống kho — kho chỉ ĐỌC, không sửa
       (trước đây là ô nhập tự lưu, đã bỏ). Khung dưới label tự cao theo độ dài chuỗi; không có ghi chú thì ẩn cả khối.
       Câu mặc định hệ thống gán cho đơn nhà máy tự nhập tay KHÔNG phải ghi chú của ai nên cũng ẩn (giống card đơn hàng). */
    var GHI_CHU_MAC_DINH = 'Đơn thủ công (nhà máy tự nhập)';
    function tuCaoGhiChu() {
        var el = document.getElementById('wpk-note');
        if (!el || el.offsetParent === null) return;       // đang ẩn (chưa có phiếu / khối ghi chú ẩn) -> không đo được
        el.style.height = 'auto';
        el.style.height = (el.scrollHeight + (el.offsetHeight - el.clientHeight)) + 'px';   // + phần viền
    }
    function dungGhiChu() {
        var v = String((SLIP && SLIP.note) || '').trim();
        if (v === GHI_CHU_MAC_DINH) v = '';
        $('#wpk-note').val(v);
        // Có ghi chú -> hiện khối và TÔ NỔI chuỗi "Ghi chú của chi nhánh" (class has-note, CSS .wpk-foot-note.has-note label);
        // ghi chú trống -> khối vẫn ẩn như cũ, gỡ luôn class để lần sau mở phiếu khác không bị dính màu.
        $('#wpk-note-wrap').prop('hidden', v === '').toggleClass('has-note', v !== '');
        if (v !== '') tuCaoGhiChu();
    }
    $(window).on('resize', tuCaoGhiChu);

    /* =====================================================================
     *  THÊM HÀNG VÀO PHIẾU — gõ ra gợi ý, mũi tên chọn, Enter/Tab xác nhận.
     *  CỐ Ý cho trùng tên: nhân viên có thể tách 1 mặt hàng thành 2 dòng để
     *  đóng vào 2 kiện khác nhau.
     * ===================================================================== */
    var sgTimer = null, sgIdx = -1;
    $(document).on('input', '#wpk-search', function () {
        clearTimeout(sgTimer);
        var kw = String($(this).val() || '').trim();
        if (!kw) { $('#wpk-suggest').empty().hide(); sgIdx = -1; return; }
        sgTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_item', { keyword: kw }, function (res) {
                if (!res || !res.ok) return;
                var html = '';
                (res.data || []).forEach(function (p) {
                    html += '<li data-id="' + p.product_id + '" data-type="' + esc(p.type || 'product') + '">' +
                        esc(p.name) + (p.type === 'material' ? ' <span class="wpk-tag">NVL</span>' : '') +
                        ' <span class="wpk-sg-unit">(' + esc(p.unit || '') + ')</span></li>';
                });
                sgIdx = html ? 0 : -1;
                $('#wpk-suggest').html(html).toggle(html !== '').children().eq(0).addClass('is-active');
            });
        }, 250);
    });
    $(document).on('keydown', '#wpk-search', function (e) {
        var $items = $('#wpk-suggest li');
        if (!$items.length || $('#wpk-suggest').is(':hidden')) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); sgIdx = (sgIdx + 1) % $items.length; }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sgIdx = (sgIdx - 1 + $items.length) % $items.length; }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); chooseSuggest($items.eq(sgIdx >= 0 ? sgIdx : 0)); return; }
        else if (e.key === 'Escape') { $('#wpk-suggest').hide(); return; }
        else { return; }
        $items.removeClass('is-active');
        $items.eq(sgIdx).addClass('is-active')[0].scrollIntoView({ block: 'nearest' });
    });
    $(document).on('click', '#wpk-suggest li', function () { chooseSuggest($(this)); });
    $(document).on('click', function (e) {
        if (!$(e.target).closest('.wpk-search-box').length) $('#wpk-suggest').hide();
    });
    function chooseSuggest($li) {
        if (!$li || !$li.length) return;
        var id = Number($li.data('id')) || 0;
        var type = String($li.data('type') || 'product');
        $('#wpk-search').val('');
        $('#wpk-suggest').empty().hide();
        sgIdx = -1;
        post('add_item', { slip_id: slipId(), type: type, item_id: id }, function (res) {
            // Dòng mới chưa có trong thuTuDong -> tự rơi xuống cuối; mở sẵn ô nhập số.
            var $row = $('.wpk-row[data-id="' + res.new_item_id + '"]');
            if ($row.length) moSlot($row, 'qty');
        });
        setTimeout(function () { $('#wpk-search').trigger('focus'); }, 30);
    }

    /* =====================================================================
     *  SOẠN XONG
     * ===================================================================== */
    $(document).on('click', '#wpk-finish', function () {
        if (!SLIP) return;
        if (CHIXEM) { moModalChiTiet(); return; }   // đang xem lịch sử -> nút là "Chi tiết"
        /* MỌI kết quả của lần bấm "Soạn xong" đều báo bằng TOAST (không dùng hộp thoại chặn): gửi thành công, bị chặn trước khi gửi
           (còn hàng chưa tích / thiếu ảnh hàng ngoài luồng), máy chủ từ chối, hoặc lỗi mạng. Câu mở đầu giữ đúng chữ "Gửi thành công /
           Gửi không thành công" để nhân viên nhìn là biết. Lỗi giữ lâu hơn (đọc kịp lý do + cách xử lý). */
        var nhan = ((SLIP.customer_short && String(SLIP.customer_short).trim()) || SLIP.customer_name || '').trim();
        var left = dongSong().filter(function (i) { return !i.picked; });
        if (left.length) {
            wpkToast('Gửi không thành công: còn ' + left.length + ' mặt hàng chưa tích bốc đủ. Tích hết mới báo soạn xong được.', 'warn', 6000);
            return;
        }
        // HÀNG NGOÀI LUỒNG: có thì phải đính kèm ÍT NHẤT 1 hình (máy chủ cũng chặn lại — wh_finish_slip). Báo rõ để biết phải làm gì.
        var offLive = dongSong().filter(function (i) { return i.off_flow || i.item_type === 'offflow'; });
        if (offLive.length && !offLive.some(function (i) { return (i.photos || []).length > 0; })) {
            wpkToast('Gửi không thành công: phiếu có hàng ngoài luồng (' + offLive.slice(0, 5).map(function (i) { return i.product_name; }).join(', ') + (offLive.length > 5 ? '…' : '') +
                     ') nhưng chưa có hình ảnh đính kèm. Bấm biểu tượng máy ảnh ở dòng hàng ngoài luồng để chụp ít nhất 1 hình, rồi bấm "Soạn xong" lại.', 'warn', 8000);
            $('.wpk-offph.is-empty').addClass('is-flash');
            setTimeout(function () { $('.wpk-offph').removeClass('is-flash'); }, 1600);
            return;
        }
        var $btn = $(this).prop('disabled', true);
        var htmlCu = $btn.html();
        $btn.html('<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi…');
        $.post(BASE + 'finish_slip', { slip_id: slipId() }, null, 'json')
            .done(function (res) {
                if (!res || !res.ok) {
                    $btn.prop('disabled', false).html(htmlCu);
                    wpkToast('Gửi không thành công: ' + ((res && res.msg) || 'máy chủ chưa chốt được phiếu, hãy bấm "Soạn xong" lại.'), 'err', 8000);
                    return;
                }
                $btn.prop('disabled', false);
                SLIP = res.slip;
                if (res.slips) SLIPS = res.slips;
                renderAll();
                wpkToast('Gửi thành công: phiếu ' + (nhan ? '"' + nhan + '" ' : '') + 'đã báo soạn xong.', 'ok', 4000);
                histPage = 1;
                loadHistory();          // phiếu vừa chốt phải có mặt trong Lịch sử ngay
                // Còn phiếu khác đang chờ -> nhảy thẳng sang, khỏi bắt bấm lại.
                var conLai = SLIPS.filter(function (s) { return String(s.status) !== 'done'; });
                if (conLai.length) moPhieu(Number(conLai[0].id));
            })
            .fail(function (xhr) {
                $btn.prop('disabled', false).html(htmlCu);
                var lyDo = (xhr && xhr.status)
                    ? 'máy chủ báo lỗi (mã ' + xhr.status + ')'
                    : 'mất kết nối mạng';
                wpkToast('Gửi không thành công: ' + lyDo + '. Phiếu chưa được báo soạn xong — hãy bấm "Soạn xong" lại.', 'err', 8000);
            });
    });

    /** Đổ phần đầu phiếu (khách / người nhận / địa chỉ / ghi chú / màu) từ SLIP.
        Dùng chung cho cả đổi phiếu đang soạn lẫn xem lại phiếu trong lịch sử. */
    function dungThongTinPhieu() {
        if (!SLIP) return;
        $('#wpk-cust').text((SLIP.customer_short && String(SLIP.customer_short).trim()) || SLIP.customer_name || '');
        $('#wpk-receiver').text([SLIP.receiver, SLIP.phone].filter(Boolean).join(' - '));
        $('#wpk-address').text(SLIP.address || '');
        // Phiếu của khách con: hiện thêm "Thuộc khách: <khách mẹ>"; phiếu thường ẩn dòng này.
        var me = String(SLIP.parent_customer_name || '').trim();
        $('#wpk-parent').text(me);
        $('#wpk-parent-row').prop('hidden', me === '');
        dungGhiChu();
        $('#wpk-slip').attr('data-slip-id', SLIP.id);
        var mau = SLIP.accent || '#16a34a';
        var page = document.querySelector('.wpk-page');
        if (page) page.style.setProperty('--wpk-accent', mau);
        // Cả :root nữa — modal nằm ngoài .wpk-page, không đặt ở đây thì chúng giữ màu
        // mặc định thay vì màu của khách đang mở.
        document.documentElement.style.setProperty('--wpk-accent', mau);
    }

    /* ----- Đổi phiếu: nạp bằng AJAX, không tải lại cả trang ----- */
    function moPhieu(id) {
        if (!id) return;
        $.getJSON(BASE + 'slip_data', { slip_id: id }, function (res) {
            if (!res || !res.ok) { alert((res && res.msg) || 'Không mở được phiếu.'); return; }
            CHIXEM = false;                     // rời chế độ xem lịch sử
            lichSuDangXem = null;
            SLIP = res.slip;
            if (res.slips) SLIPS = res.slips;
            rawMode = {};
            warnOpen = false;                   // mở phiếu mới: "Thiếu tồn" quay về trạng thái gập
            $('#wpk-kien').removeAttr('data-groups');
            $('#wpk-empty').attr('hidden', true);
            $('#wpk-slip').removeAttr('hidden');
            dungThongTinPhieu();
            chotThuTu();
            renderAll();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(nhacGhiChuLanDau, 250);   // điện thoại: phiếu có ghi chú mà CHƯA nhắc lần nào thì hiện hộp nhắc (xem bên dưới)
        });
    }
    /* ----- Điện thoại: bấm tab khách hàng (chip của phiếu ĐANG HIỆN) -> sheet thông tin khách hàng -----
       Khối "Khách hàng / Người nhận / Địa chỉ" ở đầu phiếu bị ẩn trên điện thoại (CSS) cho đỡ chật; muốn xem thì bấm chip.
       Chip phiếu khác vẫn là chuyển phiếu như cũ. Máy tính: khối thông tin luôn hiện, chip không mở sheet. */
    function laDienThoai() {
        return !!(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
    }
    function moThongTinKhach() {
        if (!SLIP) return;
        var ten = (SLIP.customer_short && String(SLIP.customer_short).trim()) || SLIP.customer_name || '';
        var nguoiNhan = [SLIP.receiver, SLIP.phone].filter(Boolean).join(' - ');
        $('#wpk-cm-cust').text(ten || '—');
        $('#wpk-cm-receiver').text(nguoiNhan || '—');
        $('#wpk-cm-address').text(SLIP.address || '—');
        var me = String(SLIP.parent_customer_name || '').trim();
        $('#wpk-cm-parent').text(me);
        $('#wpk-cm-parent-row').prop('hidden', me === '');
        $('#wpk-cust-modal').removeAttr('hidden');
    }
    $(document).on('click', '.wpk-chip', function () {
        var id = Number($(this).data('slip-id')) || 0;
        if (id && SLIP && id === slipId() && laDienThoai()) { moThongTinKhach(); return; }
        // Đang xem lịch sử thì bấm lại chính chip đó cũng phải quay về chế độ soạn.
        if (!id || (id === slipId() && !CHIXEM)) return;
        moPhieu(id);
    });

    /* =====================================================================
     *  NHẮC GHI CHÚ CỦA CHI NHÁNH — chỉ ĐIỆN THOẠI (3/12/2026)
     * ---------------------------------------------------------------------
     *  Phiếu có ghi chú của chi nhánh (SLIP.note) mà nhân viên MỞ LẦN ĐẦU thì hiện hộp nổi vài giây (thanh đếm ngược, thời gian đọc tính theo
     *  độ dài chữ như "Lời nhắc công thức" ở Kế hoạch sản xuất hằng ngày), nút "Đã hiểu" / chạm nền (sau 1s) để bỏ qua nhanh.
     *  CHỈ MỘT LẦN cho mỗi phiếu: chuyển tab các phiếu qua lại KHÔNG hiện lại. Nhớ bằng sessionStorage (sống qua F5 trong cùng tab, hết khi đóng
     *  tab) + bộ nhớ tạm khi trình duyệt chặn storage; khoá = id phiếu + dấu vân tay nội dung ghi chú.
     *  Chỉ chạy khi MỞ phiếu (lúc tải trang + moPhieu) — nhịp poll cập nhật số liệu KHÔNG gọi tới đây. Không hiện ở: máy tính (khối ghi chú đã
     *  tô nổi ở chân phiếu), chi nhánh chỉ xem (KHACH — chính họ viết ghi chú), xem lại lịch sử (CHIXEM), phiếu chỉ có câu mặc định của hệ thống.
     * ===================================================================== */
    var NOTE_SEEN_KEY = 'wpk_note_seen_v1';
    var noteSeenMem = {};                  // dự phòng khi sessionStorage bị chặn (chế độ riêng tư…)
    var noteTimer = 0, noteOpenedAt = 0, noteClosing = false;
    var NOTE_FADE_OUT = 900;               // ms: ẩn dần khi hết giờ
    var NOTE_FADE_FAST = 180;              // ms: mờ nhanh khi nhân viên chủ động bỏ qua
    var NOTE_SKIP_AFTER = 1000;            // ms: chạm nền sớm hơn mốc này bị bỏ qua (tránh lỡ tay là mất ghi chú)

    function ghiChuCuaPhieu(s) {
        var v = String((s && s.note) || '').trim();
        return v === GHI_CHU_MAC_DINH ? '' : v;      // câu mặc định hệ thống gán cho đơn nhà máy tự nhập KHÔNG phải ghi chú của ai
    }
    function khoaNhacGhiChu(s, note) {
        var h = 5381;
        for (var i = 0; i < note.length; i++) h = ((h * 33) ^ note.charCodeAt(i)) >>> 0;
        return Number(s.id) + ':' + h.toString(36);
    }
    function docDaNhac() {
        try { var a = JSON.parse(sessionStorage.getItem(NOTE_SEEN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
    }
    function daNhacGhiChu(k) { return !!noteSeenMem[k] || docDaNhac().indexOf(k) !== -1; }
    function danhDauDaNhac(k) {
        noteSeenMem[k] = 1;
        try {
            var a = docDaNhac();
            if (a.indexOf(k) === -1) { a.push(k); sessionStorage.setItem(NOTE_SEEN_KEY, JSON.stringify(a.slice(-200))); }
        } catch (e) {}
    }
    /** Dọn hộp nhắc NGAY (không hiệu ứng): đổi sang phiếu khác trong lúc hộp còn đang chạy. */
    function anNhacGhiChuNgay() {
        clearTimeout(noteTimer); noteClosing = false;
        $('#wpk-note-ov').removeClass('is-open').attr('aria-hidden', 'true');
        $('#wpk-note-card').removeClass('is-in is-out').css('transition', '');
    }
    /** Kết thúc hộp nhắc: mờ dần rồi ẩn. fast = nhân viên chủ động bỏ qua. */
    function ketThucNhacGhiChu(fast) {
        if (noteClosing || !$('#wpk-note-ov').hasClass('is-open')) return;
        noteClosing = true;
        clearTimeout(noteTimer);
        var $card = $('#wpk-note-card');
        if (fast === true) $card.css('transition', 'opacity ' + NOTE_FADE_FAST + 'ms ease');
        $card.removeClass('is-in').addClass('is-out');
        noteTimer = setTimeout(anNhacGhiChuNgay, fast === true ? NOTE_FADE_FAST : NOTE_FADE_OUT);
    }
    function hienNhacGhiChu(s, note) {
        if (!$('#wpk-note-ov').length) return;
        anNhacGhiChuNgay();
        $('#wpk-note-cust').text((s.customer_short && String(s.customer_short).trim()) || s.customer_name || '');
        $('#wpk-note-text').text(note);                              // chữ thuần (xuống dòng giữ nhờ white-space:pre-wrap)
        // thời gian đọc: ~2,5s + 60ms/ký tự, kẹp 3,5s…12s (cùng công thức "Lời nhắc công thức")
        var hold = Math.min(12000, Math.max(3500, 2500 + note.length * 60));
        var $card = $('#wpk-note-card'), $bar = $('#wpk-note-barfill');
        $bar.css({ transition: 'none', width: '100%' });
        $('#wpk-note-ov').addClass('is-open').attr('aria-hidden', 'false');
        noteOpenedAt = Date.now();
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                $card.addClass('is-in');
                $bar.css({ transition: 'width ' + hold + 'ms linear', width: '0%' });
            });
        });
        noteTimer = setTimeout(ketThucNhacGhiChu, hold);
    }
    /** Gọi khi một phiếu VỪA ĐƯỢC MỞ (lúc tải trang / moPhieu). Không đủ điều kiện hoặc đã nhắc rồi -> chỉ gỡ hộp cũ (nếu còn chạy của phiếu trước). */
    function nhacGhiChuLanDau() {
        if (!SLIP || KHACH || CHIXEM || !laDienThoai()) { anNhacGhiChuNgay(); return; }
        var note = ghiChuCuaPhieu(SLIP);
        if (!note) { anNhacGhiChuNgay(); return; }
        var k = khoaNhacGhiChu(SLIP, note);
        if (daNhacGhiChu(k)) { anNhacGhiChuNgay(); return; }
        danhDauDaNhac(k);                      // đánh dấu NGAY khi hiện (không đợi bấm) — chuyển tab đi/về sau đó không hiện lại
        hienNhacGhiChu(SLIP, note);
    }
    $(document).on('click', '#wpk-note-ok', function (e) { e.stopPropagation(); ketThucNhacGhiChu(true); });
    $(document).on('click', '#wpk-note-ov', function (e) {
        if ($(e.target).closest('#wpk-note-card').length) return;     // chạm vào chính thẻ ghi chú: không đóng (chỉ chạm nền / nút)
        if (Date.now() - noteOpenedAt >= NOTE_SKIP_AFTER) ketThucNhacGhiChu(true);
    });

    /* =====================================================================
     *  LỊCH SỬ SOẠN HÀNG — lọc ngày + phân trang (khối dùng chung history_filter)
     *  Bấm 1 thẻ để ĐỔ NGƯỢC phiếu cũ lên chính khối .wpk-slip ở trên, ở chế độ
     *  CHỈ XEM (CHIXEM) — nhìn y như lúc đang soạn, chỉ khác là không sửa được gì.
     *  Nút dưới cùng lúc đó đổi thành "Chi tiết" để mở modal số liệu.
     * ===================================================================== */
    var histPage = 1;

    function ngayGio(s) {
        if (!s) return '';
        var p = String(s).split(/[- :]/);
        if (p.length < 5) return String(s);
        return p[3] + ':' + p[4] + ' ' + p[2] + '/' + p[1] + '/' + p[0];
    }

    /** Avatar 1 người soạn; chưa có ảnh thì lấy chữ cái đầu. */
    function avatarHtml(u, cls) {
        var t = 'title="' + esc(u.name || u.username || '') + '"';
        if (u.avatar) {
            return '<span class="wpk-ava ' + (cls || '') + ' has-img" ' + t + '>' +
                '<img src="public/images/avatar/' + esc(u.avatar) + '" alt=""></span>';
        }
        return '<span class="wpk-ava ' + (cls || '') + '" ' + t + '>' + esc(u.initial || '?') + '</span>';
    }
    function avatarsHtml(list) {
        if (!list || !list.length) return '<span class="wpk-ava-none">—</span>';
        return '<span class="wpk-ava-group">' + list.map(function (u) { return avatarHtml(u); }).join('') + '</span>';
    }
    /** Họ tên người soạn (cạnh phải avatar ở thẻ lịch sử); nhiều người thì nối bằng dấu phẩy. */
    function tenNguoiSoanHtml(list) {
        if (!list || !list.length) return '';
        var ten = list.map(function (u) { return u.name || u.username || ''; }).filter(Boolean).join(', ');
        return ten ? '<span class="wpk-ava-name" title="' + esc(ten) + '">' + esc(ten) + '</span>' : '';
    }

    /* ---- Ô tìm theo tên hàng hóa (cạnh tiêu đề): có từ khoá thì thẻ đổi sang dạng "kết quả tìm" ---- */
    var histKw = '';        // từ khoá đang áp dụng
    var histKwTimer = null;
    var histReq = 0;        // đánh số lượt hỏi: đang gõ tiếp thì bỏ câu trả lời của lượt cũ về trễ

    /** 'YYYY-MM-DD HH:MM:SS' -> 'dd/mm/yyyy'. */
    function ngayThang(s) {
        var p = String(s || '').split(/[- :]/);
        return p.length >= 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
    }

    function thePhieu(r) {
        var mau = r.accent || '#16a34a';
        return '<div class="wpk-hist-card" data-slip-id="' + r.id + '" style="--c: ' + esc(mau) + '">' +
            '<div class="wpk-hist-top">' +
                '<b class="wpk-hist-cust">' + esc(r.label) + '</b>' +
                (Number(r.synced)
                    ? '<span class="wpk-hist-ok">Đã cập nhật đơn</span>'
                    : '<span class="wpk-hist-wait">Chờ cập nhật</span>') +
            '</div>' +
            '<div class="wpk-hist-mid">' +
                '<span>' + esc(ngayGio(r.done_at)) + '</span>' +
                '<span>' + r.lines + ' SP</span>' +
                '<span><b>' + esc(chuoiKien({ text: r.kien, weight: r.weight })) + '</b></span>' +
            '</div>' +
            '<div class="wpk-hist-bot">' +
                '<div class="wpk-hist-who">' + avatarsHtml(r.pickers) + tenNguoiSoanHtml(r.pickers) + '</div>' +
                (ME.is_admin ? '<button type="button" class="wpk-hist-del" title="Xoá phiếu soạn"><i class="fa-solid fa-trash-can"></i></button>' : '') +
            '</div>' +
            '</div>';
    }

    /** Thẻ khi đang tìm: chi nhánh · ngày soạn · số kiện · người soạn · CHỈ các mặt hàng khớp từ khoá (tên - số lượng thực soạn). */
    function theKetQuaTim(r) {
        var dong = (r.found || []).map(function (f) {
            var sl = Number(f.off)   // hàng ngoài luồng không có số lượng, chỉ có số kg (nếu kho nhập)
                ? '<span class="wpk-tag wpk-tag-off">ngoài luồng</span>' + (Number(f.kg) > 0 ? ' ' + numKg(f.kg) + ' kg' : '')
                : esc((num(f.qty) + ' ' + (f.unit || '')).trim());
            var khong = !Number(f.off) && !Number(f.qty);   // có trên phiếu nhưng thực soạn 0 -> chữ xám
            return '<li><span class="wpk-find-name">' + esc(f.name) + '</span><b class="wpk-find-qty' + (khong ? ' is-zero' : '') + '">' + sl + '</b></li>';
        }).join('');
        return '<div class="wpk-hist-card wpk-find-card" data-slip-id="' + r.id + '" style="--c: ' + esc(r.accent || '#16a34a') + '">' +
            '<div class="wpk-hist-top">' +
                '<b class="wpk-hist-cust">' + esc(r.label) + '</b>' +
                '<span class="wpk-find-date" title="Ngày soạn"><i class="fa-regular fa-calendar-days" aria-hidden="true"></i> ' + esc(ngayThang(r.done_at)) + '</span>' +
            '</div>' +
            '<div class="wpk-find-kien">Số kiện: <b>' + esc(chuoiKien({ text: r.kien, weight: r.weight })) + '</b></div>' +
            '<div class="wpk-hist-bot">' +
                '<div class="wpk-hist-who">' + avatarsHtml(r.pickers) + tenNguoiSoanHtml(r.pickers) + '</div>' +
            '</div>' +
            '<ul class="wpk-find-list">' + dong + '</ul>' +
            '</div>';
    }

    function loadHistory() {
        var $body = $('#wpk-hist-body');
        if (!$body.length) return;
        var luot = ++histReq;
        var kw = histKw;
        $.getJSON(BASE + 'history', {
            from: $('#hf-date-from').val() || '',
            to:   $('#hf-date-to').val() || '',
            page: histPage,
            per:  $('#hf-page-size').val() || 4,
            kw:   kw
        }, function (res) {
            if (luot !== histReq) return;
            if (!res || !res.ok) { $body.html('<p class="wpk-hist-empty">Không tải được lịch sử.</p>'); return; }
            var d = res.data;
            var tim = !!d.searching;
            histPage = d.page;
            $('#hf-count').text(d.total ? ((tim ? 'Tìm thấy ' : 'Tổng ') + d.total + ' phiếu') : '');
            $body.toggleClass('is-find', tim);
            if (!d.rows.length) {
                $body.html('<p class="wpk-hist-empty">' + (tim
                    ? 'Không có phiếu đã soạn nào có hàng khớp “' + esc(kw) + '”.'
                    : 'Chưa có phiếu nào soạn xong.') + '</p>');
            } else {
                $body.html(d.rows.map(tim ? theKetQuaTim : thePhieu).join(''));
            }
            renderHistPager(d.total_pages);
        }).fail(function () {
            if (luot === histReq) $body.html('<p class="wpk-hist-empty">Không tải được lịch sử.</p>');
        });
    }

    /** Áp từ khoá trong ô tìm. Gõ liên tục thì đợi ngừng tay một nhịp; Enter / nút ✕ thì chạy ngay. */
    function apTuKhoa(ngayLapTuc) {
        clearTimeout(histKwTimer);
        var raw = $('#wpk-hist-q').val() || '';
        $('#wpk-hist-q-clear').prop('hidden', raw === '');
        var chay = function () {
            var kw = raw.trim();
            if (kw === histKw) return;
            histKw = kw;
            histPage = 1;
            loadHistory();
        };
        if (ngayLapTuc) chay(); else histKwTimer = setTimeout(chay, 300);
    }
    $(document).on('input', '#wpk-hist-q', function () { apTuKhoa(false); });
    $(document).on('keydown', '#wpk-hist-q', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            apTuKhoa(true);
            if (mqDienThoai && mqDienThoai.matches) this.blur();   // điện thoại: cất bàn phím để thấy kết quả
        } else if (e.key === 'Escape') {
            this.value = '';
            apTuKhoa(true);
        }
    });
    $(document).on('click', '#wpk-hist-q-clear', function () {
        $('#wpk-hist-q').val('').trigger('focus');
        apTuKhoa(true);
    });

    /* ---- Điện thoại: chạm vào ô tìm thì tiêu đề thu lại, ô nở hết bề ngang; ô còn trống mà chạm ra ngoài thì trả như cũ.
       Ẩn/hiện + chuyển động nằm ở CSS (chỉ áp từ 768px trở xuống); ở đây chỉ bật/tắt lớp .is-searching. ---- */
    function doBeNgangTieuDe() {
        var h = document.querySelector('.wpk-history .history-bar .history');
        if (h && h.scrollWidth) h.style.setProperty('--wpk-title-w', h.scrollWidth + 'px');
    }
    function moRongOTim(mo) {
        $('.wpk-history .history-bar').toggleClass('is-searching', mo);
    }
    // Đo sẵn lúc mở trang (và lại khi phông chữ tải xong) để ngay lần chạm đầu tiên chuyển động đã bắt đầu đúng mép chữ.
    // Xoay máy / đổi cỡ thì cỡ chữ tiêu đề có thể đổi -> đo lại, kẻo chữ bị cắt theo số đo cũ.
    $(doBeNgangTieuDe);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(doBeNgangTieuDe);
    window.addEventListener('resize', doBeNgangTieuDe);
    $(document).on('focusin', '#wpk-hist-q', function () {
        doBeNgangTieuDe();
        moRongOTim(true);
    });
    $(document).on('focusout', '#wpk-hist-q', function () {
        if (this.value.trim()) return;      // đang có từ khoá: giữ ô rộng cho tới khi xoá
        this.value = '';
        $('#wpk-hist-q-clear').prop('hidden', true);
        moRongOTim(false);
    });
    // iPhone: chạm vào vùng trống không phải lúc nào cũng làm ô mất con trỏ -> tự bắt cú CHẠM ra ngoài (vuốt để cuộn thì không tính).
    var diemCham = null;
    document.addEventListener('touchstart', function (e) {
        var t = e.touches[0];
        diemCham = t ? { x: t.clientX, y: t.clientY } : null;
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
        var o = document.getElementById('wpk-hist-q');
        var t = e.changedTouches[0];
        if (!o || document.activeElement !== o || !diemCham || !t) return;
        if (e.target.closest && e.target.closest('.wpk-hist-search, input, textarea, select')) return;
        if (Math.abs(t.clientX - diemCham.x) > 10 || Math.abs(t.clientY - diemCham.y) > 10) return;
        o.blur();
    }, { passive: true });

    /* Dãy số trang RÚT GỌN — cùng kiểu chuẩn của các danh sách khác trong app (pageRange ở inventory_management/dashboard.js,
       yêu cầu R2-4): cửa sổ vài trang quanh trang hiện tại + 1 số nhảy ở giữa phần bị ẩn + trang cuối.
       Trước đây vẽ ĐỦ mọi trang nên 20 trang = 20 nút tràn màn hình điện thoại.
       Điện thoại: cửa sổ 3 trang  ->  « 1 2 3 … 12 … 20 »;  máy tính: 4 trang  ->  « 1 2 3 4 … 12 … 20 ». */
    function dayTrang(current, total, win) {
        var out = [], keep = [], i;
        if (total <= 7) { for (i = 1; i <= total; i++) out.push(i); return out; }
        var start = current <= 1 ? 1 : current - 1;
        var end   = start + win - 1;
        if (end >= total - 1) {                       // đang ở cuối: hiện luôn win+1 trang cuối
            start = Math.max(1, total - win);
            for (i = start; i <= total; i++) keep.push(i);
        } else {
            for (i = start; i <= end; i++) keep.push(i);
            var mid = Math.round((end + total) / 2);  // số nhảy: giữa phần bị ẩn
            if (mid > end + 1 && mid < total - 1) keep.push(mid);
            keep.push(total);
        }
        // Nối bằng "…" chỉ khi hở từ 2 trang trở lên; hở đúng 1 trang thì hiện luôn trang đó (đừng vẽ "…" che có 1 trang).
        for (i = 0; i < keep.length; i++) {
            if (i > 0) {
                var gap = keep[i] - keep[i - 1];
                if (gap === 2) out.push(keep[i] - 1);
                else if (gap > 2) out.push('...');
            }
            out.push(keep[i]);
        }
        return out;
    }

    var mqDienThoai = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;
    var histTotalPages = 0;
    function renderHistPager(totalPages) {
        var $p = $('#wpk-hist-pager');
        if (!$p.length) return;
        histTotalPages = Number(totalPages) || 0;
        if (histTotalPages <= 1) { $p.empty(); return; }
        var win = (mqDienThoai && mqDienThoai.matches) ? 3 : 4;
        var out = '<button type="button" class="page-btn page-prev"' + (histPage === 1 ? ' disabled' : '') + '>«</button>';
        dayTrang(histPage, histTotalPages, win).forEach(function (p) {
            out += (p === '...')
                ? '<span class="page-ellipsis">…</span>'
                : '<button type="button" class="page-btn page-num' + (p === histPage ? ' active' : '') + '" data-page="' + p + '">' + p + '</button>';
        });
        out += '<button type="button" class="page-btn page-next"' + (histPage === histTotalPages ? ' disabled' : '') + '>»</button>';
        $p.html(out);
    }
    // Xoay ngang / đổi cỡ cửa sổ qua mốc 768px -> vẽ lại với cỡ cửa sổ phù hợp.
    if (mqDienThoai) {
        var veLaiPager = function () { if (histTotalPages > 1) renderHistPager(histTotalPages); };
        if (mqDienThoai.addEventListener) mqDienThoai.addEventListener('change', veLaiPager);
        else if (mqDienThoai.addListener) mqDienThoai.addListener(veLaiPager);
    }

    $(document).on('click', '#wpk-hist-pager .page-num', function () {
        histPage = Number($(this).data('page')) || 1; loadHistory();
    });
    $(document).on('click', '#wpk-hist-pager .page-prev', function () {
        if (histPage > 1) { histPage--; loadHistory(); }
    });
    $(document).on('click', '#wpk-hist-pager .page-next', function () { histPage++; loadHistory(); });
    $(document).on('change', '#hf-date-from, #hf-date-to, #hf-page-size', function () { histPage = 1; loadHistory(); });
    $(document).on('click', '#hf-reset', function () {
        $('#hf-date-from, #hf-date-to').val('');
        $('#hf-page-size').val('4');
        clearTimeout(histKwTimer);
        histKw = '';
        $('#wpk-hist-q').val('');
        $('#wpk-hist-q-clear').prop('hidden', true);
        moRongOTim(false);
        histPage = 1; loadHistory();
    });

    /* ---- Bấm 1 thẻ lịch sử: dựng lại phiếu cũ ở chế độ chỉ xem ---- */
    var lichSuDangXem = null;

    /** Nắn dữ liệu lịch sử về đúng hình dạng của 1 phiếu để dùng lại nguyên bộ hàm vẽ. */
    function slipTuLichSu(d) {
        var s = d.snapshot || {};
        return {
            id: d.id,
            customer_short: d.label, customer_name: d.label,
            receiver: d.receiver, phone: d.phone, address: d.address, note: d.note,
            parent_customer_name: d.parent_name || '',
            accent: d.accent, status: 'done', synced: d.synced ? 1 : 0,
            kien_map: s.kien_map || {},
            summary: { text: s.kien || '', weight: s.weight || 0, groups: [], invalid: [] },
            // Bản chụp mang theo cả quy cách + thứ tự nên chotThuTu() dựng lại ĐÚNG thứ tự
            // lúc đang soạn (chẵn quy cách -> quy cách + lẻ -> lẻ -> NVL), không phải A→B.
            items: (s.items || []).map(function (it, i) {
                return {
                    id: 'h' + i, product_name: it.name, unit: it.unit,
                    qty_order: it.order, qty_actual: it.pick,
                    kien_text: it.kien, order_kien: '', kien_group: it.group,
                    picked: true, removed: false, added_by_staff: false,
                    // Hàng ngoài luồng (bản chụp lúc báo xong): giữ cờ + số kg + ảnh để xem lại được từ lịch sử (bản chụp cũ chưa có kg -> 0).
                    off_flow: !!Number(it.off || 0),
                    weight_kg: Number(it.off || 0) ? (Number(it.kg) || 0) : 0,
                    photos: (it.photos || []).map(function (u) { return { id: 0, url: u }; }),
                    item_type: Number(it.off || 0) ? 'offflow' : (it.type || 'product'),
                    ops_qty: Number(it.ops) || 0,
                    kien_whole: Number(it.whole) || 0,
                    kien_rem: Number(it.rem) || 0,
                    stock: Number(it.stock) || 0,
                    is_short: !!it.short,
                    inv_kien: it.tk || '',
                    pack_label: it.pack || '',
                    reminder_note: '',
                    sort_order: (it.sort === undefined ? null : it.sort)
                };
            })
        };
    }

    $(document).on('click', '.wpk-hist-card', function () {
        var id = Number($(this).data('slip-id')) || 0;
        if (!id) return;
        $.getJSON(BASE + 'history_detail', { slip_id: id }, function (res) {
            if (!res || !res.ok) { alert((res && res.msg) || 'Không xem được phiếu.'); return; }
            lichSuDangXem = res.data;
            CHIXEM = true;
            SLIP = slipTuLichSu(res.data);
            rawMode = {};
            warnOpen = false;
            $('#wpk-kien').removeAttr('data-groups');
            dungThongTinPhieu();
            $('#wpk-empty').attr('hidden', true);
            $('#wpk-slip').removeAttr('hidden');
            chotThuTu();
            renderList(); renderKien(); renderSummary(); renderChips();
            $('html, body').animate({ scrollTop: 0 }, 200);
        });
    });

    /* ---- Nút "Chi tiết" (chỉ có ở chế độ xem lịch sử) -> modal số liệu ---- */
    function moModalChiTiet() {
        var d = lichSuDangXem;
        if (!d) return;
        var s = d.snapshot || {};
        $('#wpk-hist-title').text('Phiếu soạn — ' + (d.label || ''));
        $('#wpk-hist-meta').html(
            '<div><span>Soạn xong:</span><b>' + esc(ngayGio(d.done_at)) + '</b></div>' +
            '<div><span>Người soạn:</span><b>' + avatarsHtml(d.pickers) + '</b></div>' +
            '<div><span>Người nhận:</span><b>' + esc(d.receiver || '—') + '</b></div>' +
            '<div><span>Địa chỉ:</span><b>' + esc(d.address || '—') + '</b></div>' +
            (d.parent_name ? '<div><span>Thuộc khách:</span><b>' + esc(d.parent_name) + '</b></div>' : '') +
            (d.note ? '<div><span>Ghi chú:</span><b>' + esc(d.note) + '</b></div>' : '')
        );
        $('#wpk-hist-items').html((s.items || []).map(function (it, idx) {
            var lech = Number(it.pick) - Number(it.order);
            // Hàng ngoài luồng: nhãn + nút xem hình (chỉ có tên + kiện, không có số lượng / chênh lệch).
            if (Number(it.off || 0)) {
                var np = (it.photos || []).length;
                return '<tr class="wpk-hist-off">' +
                    '<td>' + esc(it.name) + ' <span class="wpk-tag wpk-tag-off">ngoài luồng</span>' + (Number(it.kg) > 0 ? ' <span class="wpk-tag wpk-tag-kg">' + numKg(it.kg) + ' kg</span>' : '') + (it.group != null ? ' <span class="wpk-grp-badge">' + it.group + '</span>' : '') + '</td>' +
                    '<td colspan="3"><button type="button" class="wpk-offph' + (np ? '' : ' is-empty') + '" data-hist-idx="' + idx + '"><i class="fa-solid fa-camera"></i><b>' + np + '</b></button></td>' +
                    '</tr>';
            }
            return '<tr>' +
                '<td>' + esc(it.name) + (it.group != null ? ' <span class="wpk-grp-badge">' + it.group + '</span>' : '') + '</td>' +
                '<td>' + num(it.order) + '</td>' +
                '<td><b>' + num(it.pick) + '</b>' +
                    (Math.abs(lech) > 0.0001 ? ' <span class="wpk-hist-diff">' + (lech > 0 ? '+' : '') + num(lech) + '</span>' : '') + '</td>' +
                '<td>' + esc(it.kien || '') + '</td>' +
                '</tr>';
        }).join('') || '<tr><td colspan="4">Không có dòng nào.</td></tr>');
        var kmap = s.kien_map || {};
        var kienKhai = Object.keys(kmap).sort(function (a, b) { return a - b; })
            .map(function (g) { return 'Kiện (' + g + ') = ' + esc(kmap[g]); }).join(' · ');
        $('#wpk-hist-foot').html(
            '<div><b>Số kiện:</b> ' + esc(chuoiKien({ text: s.kien, weight: s.weight })) + '</div>' +
            (kienKhai ? '<div>' + kienKhai + '</div>' : '') +
            '<div>' + (d.synced
                ? '<span class="wpk-hist-ok">Đã cập nhật vào đơn hàng lúc ' + esc(ngayGio(d.synced_at)) + '</span>'
                : '<span class="wpk-hist-wait">Chưa được admin cập nhật vào đơn hàng</span>') + '</div>'
        );
        $('#wpk-hist-modal').removeAttr('hidden');
    }
    $(document).on('click', '#wpk-hist-close', function () { $('#wpk-hist-modal').attr('hidden', true); });
    $(document).on('click', '#wpk-hist-modal', function (e) {
        if (e.target === this) $(this).attr('hidden', true);
    });

    /* =====================================================================
     *  HÀNG NGOÀI LUỒNG (1/12/2026)
     * ---------------------------------------------------------------------
     *  Kho đóng thêm hàng KHÔNG nằm trong đơn: gõ tên + đánh kiện số + chụp ảnh (nhiều ảnh, bấm "Chụp" lặp lại trước khi "Thêm").
     *  Dòng mới nằm chung danh sách (cuối cùng), chỉ ghi ở phiếu soạn; "Cập nhật đơn hàng" và xuất kho bán hàng KHÔNG lấy nó.
     *  "Soạn xong" cần ít nhất 1 ảnh đính kèm. Ảnh xem lại được ở dòng hàng (máy ảnh + số hình) cả khi mở phiếu từ Lịch sử.
     *  Ảnh phone chụp 3-8 MB nên thu nhỏ ở trình duyệt trước khi gửi (PhotoTools.downscale) — vừa nhanh qua 4G vừa không vượt
     *  post_max_size của máy chủ.
     * ===================================================================== */
    var offFiles = [];       // File[] đã chụp trong sheet "Thêm", chờ gửi
    var offThumbUrls = [];   // object URL của thumb (thu hồi khi dọn)
    var offPhItem = null;    // id dòng đang xem trong sheet ảnh

    function thuNhoAnh(file) {
        return (window.PhotoTools && window.PhotoTools.downscale) ? window.PhotoTools.downscale(file) : Promise.resolve(file);
    }
    /** FileList -> Promise<File[]> chỉ gồm ảnh, đã thu nhỏ. */
    function docAnh(fileList) {
        var arr = Array.prototype.slice.call(fileList || []).filter(function (f) { return !f.type || /^image\//.test(f.type); });
        return Promise.all(arr.map(thuNhoAnh));
    }
    function timDongAny(id) {
        var r = ((SLIP && SLIP.items) || []).filter(function (x) { return String(x.id) === String(id); });
        return r[0] || null;
    }
    function galleryAnh(photos, i) {
        if (!window.PhotoTools || !window.PhotoTools.gallery) return;
        window.PhotoTools.gallery((photos || []).map(function (p) { return { url: p.url, is_image: true, name: '' }; }), i || 0);
    }

    /** POST multipart (ảnh) — trả lỗi bằng alert như post(); res.slip thì vẽ lại cả phiếu. */
    function postForm(action, fd, done, fail) {
        $.ajax({ url: BASE + action, type: 'POST', data: fd, processData: false, contentType: false, dataType: 'json' })
            .done(function (res) {
                if (!res || !res.ok) { if (fail) fail(); alert((res && res.msg) || 'Không lưu được.'); return; }
                if (res.slip) { SLIP = res.slip; renderAll(); }
                if (done) done(res);
                if (res.upload_errors && res.upload_errors.length) alert('Có ảnh chưa tải lên được:\n' + res.upload_errors.join('\n'));
            })
            .fail(function () { if (fail) fail(); alert('Lỗi mạng / máy chủ.'); });
    }

    /* ---- Sheet "Thêm hàng ngoài luồng" ---- */
    function veThumbsThem() {
        offThumbUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
        offThumbUrls = offFiles.map(function (f) { return URL.createObjectURL(f); });
        $('#wpk-off-thumbs').html(offThumbUrls.map(function (u, i) {
            return '<div class="wpk-off-th" data-i="' + i + '"><img src="' + u + '" alt=""><button type="button" class="wpk-off-th-x" title="Bỏ hình này">&times;</button></div>';
        }).join(''));
    }
    function datLaiSheetThem() {
        offFiles = [];
        $('#wpk-off-name').val('');
        $('#wpk-off-kien').val('');
        $('#wpk-off-kg').val('');
        veThumbsThem();
    }
    $(document).on('click', '#wpk-off-open', function () {
        if (!SLIP || CHIXEM || KHACH) return;
        datLaiSheetThem();
        $('#wpk-off-modal').removeAttr('hidden');
        setTimeout(function () { $('#wpk-off-name').trigger('focus'); }, 60);
    });
    $(document).on('click', '#wpk-off-cam', function () { document.getElementById('wpk-off-file').click(); });
    $(document).on('change', '#wpk-off-file', function () {
        var inp = this;
        docAnh(inp.files).then(function (arr) {
            arr.forEach(function (f) { offFiles.push(f); });
            inp.value = '';
            veThumbsThem();
        });
    });
    $(document).on('click', '.wpk-off-th-x', function () {
        var i = Number($(this).closest('.wpk-off-th').data('i'));
        if (isNaN(i)) return;
        offFiles.splice(i, 1);
        veThumbsThem();
    });
    // Enter đi tiếp: Tên hàng -> Kiện số -> Số kg -> Thêm.
    $(document).on('keydown', '#wpk-off-name, #wpk-off-kien, #wpk-off-kg', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (this.id === 'wpk-off-name') $('#wpk-off-kien').trigger('focus');
        else if (this.id === 'wpk-off-kien') $('#wpk-off-kg').trigger('focus');
        else $('#wpk-off-save').trigger('click');
    });
    $(document).on('click', '#wpk-off-save', function () {
        // jQuery 4 đã BỎ $.trim — dùng String.prototype.trim.
        var name = String($('#wpk-off-name').val() || '').trim();
        if (!name) { alert('Hãy nhập tên hàng ngoài luồng.'); $('#wpk-off-name').trigger('focus'); return; }
        var raw = String($('#wpk-off-kien').val() || '').trim();
        if (raw !== '' && (isNaN(Number(raw)) || Number(raw) <= 0 || Math.floor(Number(raw)) !== Number(raw))) {
            alert('Kiện số phải là số nguyên lớn hơn 0, hoặc để trống.');
            $('#wpk-off-kien').trigger('focus');
            return;
        }
        // Số kg: gõ "2,5" hoặc "2.5"; để trống = 0. Sai định dạng thì chặn ngay (máy chủ cũng kiểm lại).
        var kg = chuanKg($('#wpk-off-kg').val());
        if (kg === null) {
            alert('Số kg phải là số không âm, ví dụ 2,5 — hoặc để trống.');
            $('#wpk-off-kg').trigger('focus');
            return;
        }
        var fd = new FormData();
        fd.append('slip_id', slipId());
        fd.append('name', name);
        fd.append('group', raw);
        fd.append('kg', kg);
        offFiles.forEach(function (f, i) { fd.append('photos[]', f, f.name || ('anh_' + (i + 1) + '.jpg')); });
        var $btn = $(this).prop('disabled', true).text('Đang thêm…');
        var xong = function () { $btn.prop('disabled', false).text('Thêm'); };
        postForm('add_offflow', fd, function (res) {
            xong();
            dongModal('wpk-off-modal');
            datLaiSheetThem();
            // Dòng mới nằm cuối danh sách: cuộn tới + nháy sáng để thấy nó đã vào phiếu.
            var $row = $('.wpk-row[data-id="' + res.new_item_id + '"]');
            if ($row.length) {
                $row[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
                $row.addClass('is-newflash');
                setTimeout(function () { $row.removeClass('is-newflash'); }, 1400);
            }
        }, xong);
    });

    /* ---- Sửa số kg của 1 hàng ngoài luồng (bấm chip số kg ở dòng hàng) ----
       Số kg là TỔNG kg của dòng (không nhân số lượng), được máy chủ cộng vào tổng khối lượng báo nhà vận chuyển (wh_kien_summary). */
    $(document).on('click', '.wpk-offkg', function (e) {
        e.stopPropagation();      // chip nằm trong khối tên hàng — không để cú bấm xuyên xuống mở modal "Chung kiện"
        if (!editable()) return;
        var id = Number($(this).closest('.wpk-row').data('id')) || 0;
        var it = id ? timDong(id) : null;
        if (!it) return;
        if (it.picked) { wpkToast('Dòng đã tích bốc đủ — bỏ tích trước rồi mới sửa được số kg.', 'warn'); return; }
        dongDangSua = id;
        $('#wpk-kg-sub').text(it.product_name || '');
        $('#wpk-kg-val').val(Number(it.weight_kg) > 0 ? String(Number(it.weight_kg)).replace('.', ',') : '');
        $('#wpk-kg-modal').removeAttr('hidden');
        setTimeout(function () { $('#wpk-kg-val').trigger('focus').trigger('select'); }, 30);
    });
    $(document).on('click', '#wpk-kg-save', function () {
        var id = dongDangSua;
        if (!id) return;
        var kg = chuanKg($('#wpk-kg-val').val());
        if (kg === null) {
            wpkToast('Số kg phải là số không âm, ví dụ 2,5 — hoặc để trống để bỏ số kg.', 'warn');
            $('#wpk-kg-val').trigger('focus');
            return;
        }
        dongModal('wpk-kg-modal');
        post('set_offflow_kg', { item_id: id, kg: kg }, function () {
            var $o = $('.wpk-row[data-id="' + id + '"] .wpk-offkg');
            if (!$o.length) return;
            $o.addClass('is-flash');
            setTimeout(function () { $o.removeClass('is-flash'); }, 1100);
        });
    });
    $(document).on('keydown', '#wpk-kg-val', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        $('#wpk-kg-save').trigger('click');
    });

    /* ---- Sheet xem / chụp thêm ảnh của 1 hàng ngoài luồng ---- */
    function veSheetAnh() {
        var it = offPhItem != null ? timDongAny(offPhItem) : null;
        if (!it) { dongModal('wpk-offph-modal'); return; }
        var ds = it.photos || [], sua = editable();
        $('#wpk-offph-name').text(it.product_name || 'Hình ảnh');
        $('#wpk-offph-grid').html(ds.length ? ds.map(function (p, i) {
            return '<div class="wpk-offph-item" data-i="' + i + '"><img src="' + esc(p.url) + '" alt="" loading="lazy">' +
                (sua && Number(p.id) ? '<button type="button" class="wpk-offph-del" data-pid="' + Number(p.id) + '" title="Xoá hình">&times;</button>' : '') + '</div>';
        }).join('') : '<p class="wpk-offph-empty">Chưa có hình nào.</p>');
        $('#wpk-offph-foot').toggle(sua);
    }
    $(document).on('click', '.wpk-row .wpk-offph', function () {
        offPhItem = $(this).closest('.wpk-row').data('id');
        veSheetAnh();
        $('#wpk-offph-modal').removeAttr('hidden');
    });
    // Mở phiếu cũ từ lịch sử -> bảng "Chi tiết": bấm máy ảnh xem thẳng ảnh đã chụp lúc báo xong.
    $(document).on('click', '#wpk-hist-items .wpk-offph', function () {
        var it = lichSuDangXem && lichSuDangXem.snapshot && (lichSuDangXem.snapshot.items || [])[Number($(this).data('hist-idx'))];
        var ds = it ? (it.photos || []).map(function (u) { return { url: u }; }) : [];
        if (!ds.length) { alert('Phiếu này không có hình đính kèm.'); return; }
        galleryAnh(ds, 0);
    });
    $(document).on('click', '#wpk-offph-grid .wpk-offph-item img', function () {
        var it = timDongAny(offPhItem);
        if (it) galleryAnh(it.photos, Number($(this).closest('.wpk-offph-item').data('i')) || 0);
    });
    $(document).on('click', '.wpk-offph-del', function (e) {
        e.stopPropagation();
        var pid = Number($(this).data('pid')) || 0;
        if (!pid || !confirm('Xoá hình này?')) return;
        postForm('delete_offflow_photo', (function () { var f = new FormData(); f.append('photo_id', pid); return f; })(), function () { veSheetAnh(); });
    });
    $(document).on('click', '#wpk-offph-cam', function () { document.getElementById('wpk-offph-file').click(); });
    $(document).on('change', '#wpk-offph-file', function () {
        var inp = this, id = Number(offPhItem) || 0;
        if (!id) return;
        docAnh(inp.files).then(function (arr) {
            inp.value = '';
            if (!arr.length) return;
            var fd = new FormData();
            fd.append('item_id', id);
            arr.forEach(function (f, i) { fd.append('photos[]', f, f.name || ('anh_' + (i + 1) + '.jpg')); });
            var $b = $('#wpk-offph-cam').prop('disabled', true);
            postForm('offflow_photos', fd, function () { $b.prop('disabled', false); veSheetAnh(); }, function () { $b.prop('disabled', false); });
        });
    });

    /* =====================================================================
     *  REAL-TIME — người này tích, người kia thấy ngay
     * ---------------------------------------------------------------------
     *  Không có websocket nên đi bằng polling (giống chat widget). Chỉ chạy khi
     *  tab đang hiện và phiếu còn sửa được; đang gõ trong ô nhập thì hoãn một
     *  nhịp để không giật mất con trỏ.
     * ===================================================================== */
    var POLL_MS = 4000;
    var pollTimer = null, pollJob = null;

    function dangGo() {
        var el = document.activeElement;
        return !!(el && el.tagName === 'INPUT' && el.closest && el.closest('#wpk-slip'));
    }

    /** Ghi nhận 1 dòng vừa bị nhà máy đổi số bốc thực tế (KHACH xem) — tự dọn sau TTL. */
    function noteQtyChange(id, oldText) {
        qtyChangeMap[id] = { old: oldText, ts: Date.now() };
        var sid = slipId();
        setTimeout(function () {
            var c = qtyChangeMap[id];
            if (c && Date.now() - c.ts >= QTY_CHANGE_TTL - 50) {
                delete qtyChangeMap[id];
                if (slipId() === sid) renderList();
            }
        }, QTY_CHANGE_TTL);
    }

    /** Bay avatar người vừa tích lên từ đúng ô checkbox rồi tan dần. */
    function bayAvatar(itemId, nguoi) {
        var el = document.querySelector('.wpk-row[data-id="' + itemId + '"] .wpk-chk');
        if (!el || !nguoi) return;
        var r = el.getBoundingClientRect();
        var $fly = $('<span class="wpk-ava-fly">' + avatarHtml(nguoi) + '</span>').appendTo('body');
        $fly.css({ left: (r.left + r.width / 2 - 16) + 'px', top: (r.top + r.height / 2 - 16) + 'px' });
        // Ép trình duyệt tính layout trước khi gắn class chạy, nếu không nó gộp 2 bước và mất hiệu ứng.
        void $fly[0].offsetWidth;
        $fly.addClass('is-fly');
        setTimeout(function () { $fly.remove(); }, 1300);
    }

    function nhipPoll() {
        if (!SLIP || CHIXEM || document.hidden || dangGo()) return;
        // Chi nhánh xem nhờ: editable() luôn false nhưng VẪN phải poll — họ vào đây chính là để
        // nhìn kho soạn tới đâu theo thời gian thực.
        if (!editable() && !KHACH) return;
        $.getJSON(BASE + 'slip_data', { slip_id: slipId() }, function (res) {
            if (!res || !res.ok || !res.slip) return;
            if (Number(res.slip.id) !== slipId() || CHIXEM) return;   // đã đổi phiếu giữa chừng

            // Dòng nào vừa chuyển sang ĐÃ TÍCH do NGƯỜI KHÁC -> bay avatar của họ.
            var truoc = {};
            ((SLIP.items) || []).forEach(function (i) { truoc[i.id] = !!i.picked; });
            var danhBa = {};
            ((res.slip.pickers) || []).forEach(function (u) { danhBa[u.id] = u; });
            var moiTich = [];
            ((res.slip.items) || []).forEach(function (i) {
                if (i.picked && truoc[i.id] === false && Number(i.picked_by) !== Number(ME.id)) {
                    moiTich.push({ id: i.id, nguoi: danhBa[i.picked_by] });
                }
            });

            // KHACH: nhà máy đổi số bốc thực tế của dòng nào -> ghi nhận để hiện số cũ (gạch, nhỏ).
            if (KHACH) {
                var truocQty = {};
                ((SLIP.items) || []).forEach(function (i) { truocQty[i.id] = { qty: Number(i.qty_actual), text: i.kien_text || num(i.qty_actual) }; });
                ((res.slip.items) || []).forEach(function (i) {
                    var t = truocQty[i.id];
                    if (!t || i.removed) return;   // dòng mới thêm / vừa gỡ -> không phải "điều chỉnh"
                    if (Number(i.qty_actual) !== t.qty) noteQtyChange(i.id, t.text);
                });
            }

            SLIP = res.slip;
            if (res.slips) SLIPS = res.slips;
            renderAll();
            moiTich.forEach(function (x) { bayAvatar(x.id, x.nguoi); });
        });
    }
    function batPoll() {
        clearInterval(pollTimer);
        // Dừng khi tab bị ẩn, chạy lại ngay khi quay lại màn hình
        // (AppPoll — xem đầu public/js/shared/app_shell.js).
        if (window.AppPoll) {
            if (pollJob) pollJob.stop();
            pollJob = window.AppPoll.every('picking-task', nhipPoll, { interval: POLL_MS, maxInterval: POLL_MS });
            return;
        }
        pollTimer = setInterval(nhipPoll, POLL_MS);
    }

    /* =====================================================================
     *  ADMIN: XOÁ PHIẾU SOẠN
     *  Dùng khi admin cần sửa lại đơn rồi gửi phiếu mới — bỏ hẳn phiếu cũ cho
     *  nhân viên khỏi soạn nhầm bản lỗi thời.
     * ===================================================================== */
    function xoaPhieu(id, nhan, sauKhiXong) {
        if (!ME.is_admin) return;
        if (!confirm('Xoá hẳn phiếu soạn "' + nhan + '"? Không khôi phục lại được.')) return;
        $.post(BASE + 'delete_slip', { slip_id: id }, function (res) {
            if (!res || !res.ok) { alert((res && res.msg) || 'Không xoá được.'); return; }
            SLIPS = SLIPS.filter(function (s) { return Number(s.id) !== Number(id); });
            if (Number(id) === slipId()) {
                // Đang mở đúng phiếu vừa xoá -> nhảy sang phiếu còn lại, hết thì dọn trống.
                if (SLIPS.length) { moPhieu(Number(SLIPS[0].id)); }
                else {
                    SLIP = null; CHIXEM = false;
                    $('#wpk-slip').attr('hidden', true);
                    $('#wpk-empty').removeAttr('hidden');
                    renderChips();
                }
            } else { renderChips(); }
            if (typeof sauKhiXong === 'function') sauKhiXong();
        }, 'json').fail(function () { alert('Lỗi mạng / máy chủ.'); });
    }

    $(document).on('click', '.wpk-chip-del', function (e) {
        e.stopPropagation();                       // đừng để lọt xuống handler mở phiếu
        var $chip = $(this).closest('.wpk-chip');
        xoaPhieu(Number($chip.data('slip-id')) || 0, $chip.find('.wpk-chip-name').text());
    });
    $(document).on('click', '.wpk-hist-del', function (e) {
        e.stopPropagation();                       // đừng để lọt xuống handler xem lại phiếu
        var $card = $(this).closest('.wpk-hist-card');
        var id = Number($card.data('slip-id')) || 0;
        xoaPhieu(id, $card.find('.wpk-hist-cust').text(), function () {
            if (lichSuDangXem && Number(lichSuDangXem.id) === id) {
                lichSuDangXem = null; CHIXEM = false;
                $('#wpk-slip').attr('hidden', true);
                if (!SLIPS.length) $('#wpk-empty').removeAttr('hidden');
            }
            loadHistory();
        });
    });

    $(function () {
        if (SLIP && SLIP.accent) document.documentElement.style.setProperty('--wpk-accent', SLIP.accent);
        renderChips();
        if (SLIP) { chotThuTu(); renderAll(); dungGhiChu(); }
        setTimeout(nhacGhiChuLanDau, 350);   // phiếu đang hiện lúc mở trang cũng được nhắc ghi chú (1 lần) — điện thoại
        loadHistory();
        batPoll();
        // Quay lại tab thì hỏi server ngay, khỏi đợi hết nhịp.
        document.addEventListener('visibilitychange', function () { if (!document.hidden) nhipPoll(); });
    });

})(jQuery);
