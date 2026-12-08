/*
 * branch_orders.js — thao tác đơn hàng phía nhà máy:
 *  xóa, đánh dấu đã bốc, khóa, hẹn bốc + gửi TB, xem đơn (sửa SL) + gửi TB.
 */
(function ($) {
    'use strict';

    var BASE = '?mod=order_management&controllers=order_management&action=';
    function money(n) { return (Number(n) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 0 }); }
    function wt(n) { return (Number(n) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }

    /* ---------- Xóa đơn ---------- */
    $(document).on('click', '.om-card-del', function () {
        var $card = $(this).closest('.om-card');
        if (!confirm('Xóa đơn này? Thao tác không thể hoàn tác.')) return;
        $.post(BASE + 'delete_order', { id: $card.data('id') }, function (res) {
            if (res && res.ok) $card.fadeOut(150, function () { $(this).remove(); });
            else alert('Không xóa được.');
        }, 'json');
    });

    /* ---------- Xác nhận đơn hàng (check -> báo bán hàng; bỏ check -> không báo) ---------- */
    $(document).on('change', '.om-confirm-check', function () {
        var $card = $(this).closest('.om-card');
        var confirmed = $(this).is(':checked');
        $.post(BASE + 'set_confirmed', { id: $card.data('id'), confirmed: confirmed ? 1 : '' }, function (res) {
            if (!res || !res.ok) return;
            $card.toggleClass('is-confirmed', confirmed);
        }, 'json');
    });

    /* ---------- Đánh dấu đã bốc ---------- */
    $(document).on('change', '.om-picked-check', function () {
        var $card = $(this).closest('.om-card');
        var picked = $(this).is(':checked');
        $.post(BASE + 'set_picked', { id: $card.data('id'), picked: picked ? 1 : '' }, function (res) {
            if (res && res.ok) {
                $card.toggleClass('is-picked', picked);
                if (picked && !$card.find('.om-picked-flag').length) {
                    $card.find('.om-card-del').after('<span class="om-picked-flag"><i class="fa-solid fa-circle-check"></i> Đã bốc</span>');
                } else if (!picked) {
                    $card.find('.om-picked-flag').remove();
                }
            }
        }, 'json');
    });

    /* ---------- Khóa / mở khóa ---------- */
    $(document).on('click', '.om-lock-btn', function () {
        var $btn = $(this), $card = $btn.closest('.om-card');
        var lock = !$btn.hasClass('is-on');
        $.post(BASE + 'set_lock', { id: $card.data('id'), locked: lock ? 1 : '' }, function (res) {
            if (!res || !res.ok) return;
            $btn.toggleClass('is-on', lock);
            $card.toggleClass('is-locked', lock);
            $btn.find('i').attr('class', 'fa-solid ' + (lock ? 'fa-lock' : 'fa-lock-open'));
            $btn.attr('title', lock ? 'Đã khóa' : 'Khóa đơn');
            // đồng bộ payload
            var d = $card.data('order'); if (d) { d.locked = lock ? 1 : 0; $card.data('order', d); }
        }, 'json');
    });

    /* ---------- Hẹn bốc + gửi thông báo ---------- */
    $(document).on('click', '.om-send-pickup', function () {
        var $card = $(this).closest('.om-card');
        var val = $card.find('.om-pickup-input').val();
        if (!val) { alert('Chọn ngày giờ bốc trước.'); return; }
        $.post(BASE + 'set_pickup', { id: $card.data('id'), pickup_time: val }, function (res) {
            if (res && res.ok) alert('Đã gửi thông báo lịch bốc cho bán hàng.');
            else alert('Không gửi được.');
        }, 'json');
    });

    /* ---------- Xác nhận xuất kho: tích đã bốc + báo bán hàng + đẩy sang phiếu xuất kho ----------
     * Nếu đơn chưa tích "Đã bốc" -> hỏi qua modal trước; chọn OK thì tự tích "Đã bốc" (tái dùng handler
     * .om-picked-check ở trên) rồi mới thực hiện. Đã tích sẵn -> chạy thẳng, không hỏi lại. */
    var pendingOutbound = null; // { $card, $btn }
    function runConfirmOutbound($card, $btn) {
        $btn.prop('disabled', true);
        $.post(BASE + 'confirm_outbound', { id: $card.data('id') }, function (res) {
            if (res && res.ok) {
                try { sessionStorage.setItem('wo_prefill_order', JSON.stringify(res.prefill || {})); } catch (e) {}
                window.location.href = '?mod=warehouse_outbound&controllers=warehouse_outbound&action=sales_delivery_note';
            } else {
                alert((res && res.msg) || 'Không xử lý được.');
                $btn.prop('disabled', false);
            }
        }, 'json').fail(function () { alert('Lỗi mạng/Server.'); $btn.prop('disabled', false); });
    }
    $(document).on('click', '.om-confirm-outbound', function () {
        var $card = $(this).closest('.om-card'), $btn = $(this);
        if ($card.find('.om-picked-check').is(':checked')) { runConfirmOutbound($card, $btn); return; }
        pendingOutbound = { $card: $card, $btn: $btn };
        $('#om-outbound-confirm-modal').fadeIn(120);
    });
    function closeOutboundConfirm() { $('#om-outbound-confirm-modal').fadeOut(120); pendingOutbound = null; }
    $(document).on('click', '#om-outbound-confirm-cancel, #om-outbound-confirm-close', closeOutboundConfirm);
    $(document).on('click', '#om-outbound-confirm-modal', function (e) { if (e.target === this) closeOutboundConfirm(); });
    $(document).on('click', '#om-outbound-confirm-ok', function () {
        if (!pendingOutbound) { $('#om-outbound-confirm-modal').fadeOut(120); return; }
        var p = pendingOutbound; pendingOutbound = null;
        $('#om-outbound-confirm-modal').fadeOut(120);
        p.$card.find('.om-picked-check').prop('checked', true).trigger('change'); // tự tích "Đã bốc" (đồng bộ AJAX qua handler sẵn có)
        runConfirmOutbound(p.$card, p.$btn);
    });

    /* ---------- Xem đơn + sửa số lượng ----------
     * Mở dạng VIEW CHỒNG LÊN (#om-order-view, khung .app-ov-* của app_shell.css) thay cho modal:
     * phủ vùng nội dung, nút × trên thanh đầu đưa về danh sách card. */
    var curId = 0, curItems = [], curRemoved = [], curAdminMade = false;
    $(document).on('click', '.om-view-order', function () {
        var data = $(this).closest('.om-card').data('order');
        if (!data) return;
        curId = data.id;
        curItems = data.items || [];
        curRemoved = [];
        curAdminMade = !!Number(data.admin_made);
        // Đơn gắn khách con: "PLHCM › Khách A" (khách mẹ trước) — chữ này cũng là tiêu đề ảnh "Chụp" và modal Hàng thiếu.
        $('#om-modal-cust').text((data.customer || '') + (data.sub ? ' › ' + data.sub : ''));
        // Khối ghi chú (vàng) phía trên bảng.
        //  - Đơn CHI NHÁNH đặt: ghi chú là lời của chi nhánh -> chỉ xem; không có ghi chú thì ẩn hẳn.
        //  - Đơn do NHÀ MÁY (admin) tự tạo: ghi chú của chính nhà máy -> luôn hiện ô nhập để xem/sửa/thêm (lưu cùng nút "Lưu & gửi bán hàng").
        var noteTxt = String(data.note || '').trim();
        if (curAdminMade) {
            $('#om-order-note-label').text('Ghi chú');
            $('#om-order-note-text').prop('hidden', true).text('');
            $('#om-order-note-edit').prop('hidden', false).val(noteTxt);
            $('#om-order-note').prop('hidden', false);
        } else {
            $('#om-order-note-label').text('Ghi chú của chi nhánh');
            $('#om-order-note-edit').prop('hidden', true).val('');
            $('#om-order-note-text').prop('hidden', false).text(noteTxt);
            $('#om-order-note').prop('hidden', noteTxt === '');
        }
        renderModal();
        $('#om-add-search').val('');
        $('#om-add-suggest').empty().hide();
        $('#om-order-view').scrollTop(0).find('.app-ov-scroll').scrollTop(0);
        $('body').addClass('app-ov-open');
        $('#om-order-view').fadeIn(120);
    });

    /* ---------- Thêm sản phẩm vào đơn (autocomplete + điều khiển bằng phím) ---------- */
    var addTimer = null, omAddIdx = -1;
    $(document).on('input', '#om-add-search', function () {
        var kw = $(this).val().trim(), $sug = $('#om-add-suggest');
        clearTimeout(addTimer);
        if (kw.length < 1) { $sug.empty().hide(); omAddIdx = -1; return; }
        addTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_product_slip', { keyword: kw }, function (res) {
                if (!res || !res.ok || !res.data || !res.data.length) { $sug.empty().hide(); omAddIdx = -1; return; }
                var html = '';
                $.each(res.data, function (i, r) {
                    html += '<li data-type="' + esc(r.type) + '" data-id="' + r.product_id + '">'
                          + esc(r.name) + ' <span class="muted">(' + esc(r.unit || '') + ')</span></li>';
                });
                omAddIdx = -1;
                $sug.html(html).show();
            });
        }, 250);
    });

    // Mũi tên lên/xuống chọn, Tab/Enter xác nhận, Esc đóng.
    $(document).on('keydown', '#om-add-search', function (e) {
        var $items = $('#om-add-suggest li');
        if (!$items.length || $('#om-add-suggest').is(':hidden')) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault(); omAddIdx = (omAddIdx + 1) % $items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault(); omAddIdx = (omAddIdx - 1 + $items.length) % $items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            omChooseSuggest($items.eq(omAddIdx >= 0 ? omAddIdx : 0));
            return;
        } else if (e.key === 'Escape') {
            $('#om-add-suggest').hide(); return;
        } else { return; }
        $items.removeClass('active');
        $items.eq(omAddIdx).addClass('active')[0].scrollIntoView({ block: 'nearest' });
    });

    $(document).on('click', '#om-add-suggest li', function () { omChooseSuggest($(this)); });

    // Chọn 1 gợi ý -> lấy thông tin (giá/đơn vị/khối lượng/tồn), chèn thẳng dòng mới, focus lại input.
    function omChooseSuggest($li) {
        if (!$li || !$li.length) return;
        var type = String($li.data('type') || 'product'), id = $li.data('id');
        $('#om-add-search').val(''); $('#om-add-suggest').empty().hide(); omAddIdx = -1;
        var refocus = function () { setTimeout(function () { $('#om-add-search').focus(); }, 30); };
        // Đã có trong đơn -> CHỈ cảnh báo, vẫn thêm dòng thứ 2 (1 SP được phép nằm nhiều dòng với số
        // khác nhau; xuất kho trừ tồn từng dòng). Dòng trùng được gắn nhãn "Trùng SP" qua markDupes().
        if ($('#om-modal-body tr[data-pid="' + id + '"][data-type="' + type + '"]').length) {
            omToast('Sản phẩm này đã có trong đơn — vẫn thêm thành dòng mới.', 'warn');
        }
        $.getJSON(BASE + 'product_slip_info', { product_id: id, type: type }, function (res) {
            if (!res || !res.ok || !res.data) { alert('Không lấy được thông tin hàng hóa.'); refocus(); return; }
            var d = res.data;
            var name = d.product_name || '', unit = d.unit || '';
            var price = Number(d.system_price) || 0, weight = Number(d.weight_kg) || 0;
            var hasStock = (type !== 'material');
            var $tr = $('<tr data-new="1" data-idx="" data-pid="' + id + '" data-type="' + esc(type) + '"'
                + ' data-price="' + price + '" data-weight="' + weight + '"'
                + ' data-stock="' + (hasStock ? (Number(d.stock) || 0) : '') + '"'
                + ' data-onhand="' + onHandAttr(d.stock) + '"'
                + ' data-name="' + esc(name) + '" data-unit="' + esc(unit) + '">'
                + '<td class="text-left"><button type="button" class="om-row-del no-capture" title="Bỏ dòng">&times;</button> ' + nameSwapHtml(name) + '</td>'
                + '<td data-label="Số lượng"><input type="text" inputmode="decimal" class="om-qty-input" value="1"> <span class="om-unit">' + esc(unit) + '</span></td>'
                + '<td class="om-onhand-cell no-capture" data-label="Tồn kho"></td>'
                + '<td class="om-line-weight" data-label="Khối lượng">' + wt(1 * weight) + '</td>'
                + '<td class="om-line-price" data-label="Giá bán">' + money(price) + '</td>'
                + '<td class="om-line-value" data-label="Giá trị">' + money(price) + '</td>'
                + '<td class="om-status-cell no-capture" data-label="Trạng thái"></td>'
                + '</tr>');
            $('#om-modal-body').append($tr);
            refreshRows();
            // Dòng mới nằm cuối bảng -> cuộn vùng bảng xuống cho thấy ngay.
            var sc = $('#om-order-view .app-ov-scroll')[0];
            if (sc) sc.scrollTop = sc.scrollHeight;
            refocus(); // chọn xong -> sẵn sàng nhập thêm
        });
    }

    // Xóa 1 dòng: dòng cũ -> ghi nhận idx để báo backend bỏ khỏi đơn; dòng mới -> chỉ gỡ khỏi DOM.
    $(document).on('click', '.om-row-del', function () {
        var $tr = $(this).closest('tr');
        var idx = $tr.attr('data-idx');
        if (!$tr.attr('data-new') && idx !== '' && idx != null) curRemoved.push(Number(idx));
        $tr.remove();
        refreshRows();
    });

    // Ẩn gợi ý khi click ra ngoài.
    $(document).on('click', function (e) {
        if (!$(e.target).closest('.om-search-box').length) {
            $('#om-add-suggest').hide();
            $('.om-new-row-suggest').hide();
        }
    });

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Tên sản phẩm trong dòng: hover hiện viền, click đổi sang sản phẩm/NVL khác (xem khối "Đổi sản
    // phẩm trong dòng" phía dưới, gần cuối file).
    function nameSwapHtml(name) {
        return '<span class="om-name-swap-wrap"><span class="om-name-swap" title="Đổi sản phẩm">' + esc(name) + '</span></span>';
    }

    function renderModal() {
        var rows = '';
        $.each(curItems, function (i, it) {
            var hasStock = (it.stock != null && it.stock !== '' && !it.is_material);
            var weight = Number(it.weight_kg) || 0;
            rows += '<tr data-idx="' + it.idx + '" data-price="' + it.price + '" data-weight="' + weight + '"'
                  + ' data-pid="' + (it.pid || '') + '" data-type="' + (it.type || 'product') + '"'
                  + ' data-stock="' + (hasStock ? it.stock : '') + '"'
                  + ' data-onhand="' + onHandAttr(it.on_hand) + '"'
                  + ' data-name="' + esc(it.name) + '" data-unit="' + esc(it.unit || '') + '">'
                  + '<td class="text-left"><button type="button" class="om-row-del no-capture" title="Xóa sản phẩm khỏi đơn">&times;</button> ' + nameSwapHtml(it.name) + '</td>'
                  + '<td data-label="Số lượng"><input type="text" inputmode="decimal" class="om-qty-input" value="' + it.qty + '"> '
                  + '<span class="om-unit">' + esc(it.unit || '') + '</span></td>'
                  + '<td class="om-onhand-cell no-capture" data-label="Tồn kho"></td>'
                  + '<td class="om-line-weight" data-label="Khối lượng">' + wt(it.qty * weight) + '</td>'
                  + '<td class="om-line-price" data-label="Giá bán">' + money(it.price) + '</td>'
                  + '<td class="om-line-value" data-label="Giá trị">' + money(it.value) + '</td>'
                  + '<td class="om-status-cell no-capture" data-label="Trạng thái"></td>'
                  + '</tr>';
        });
        $('#om-modal-body').html(rows);
        refreshRows();
    }

    /* 1 sản phẩm có thể nằm NHIỀU dòng -> mọi phép so tồn phải cộng dồn SL các dòng cùng
     * (loại, id): 2 dòng 6 + 6 với tồn 10 là thiếu 2, dù từng dòng riêng lẻ vẫn "đủ". */
    function rowKey($tr) { return ($tr.attr('data-type') || 'product') + ':' + ($tr.attr('data-pid') || ''); }

    function qtyTotals() {
        var tot = {};
        $('#om-modal-body tr').each(function () {
            var $tr = $(this), k = rowKey($tr);
            tot[k] = (tot[k] || 0) + (Number($tr.find('.om-qty-input').val()) || 0);
        });
        return tot;
    }

    /* Cột "Tồn kho": tồn đang có ở NHÀ MÁY (thành phẩm hoặc NVL) đặt cạnh Số lượng để đối chiếu. Chỉ để XEM — báo Đủ/Thiếu vẫn theo
     * data-stock (NVL không so tồn). Ô mang .no-capture nên không vào ảnh "Chụp" gửi khách. */
    function onHandAttr(v) { return (v == null || v === '') ? '' : (Number(v) || 0); }

    function paintOnHand($tr) {
        var v = $tr.attr('data-onhand');
        $tr.find('.om-onhand-cell').html(v === '' || v == null
            ? '<span class="om-unit">—</span>'
            : '<b>' + wt(v) + '</b> <span class="om-unit">' + esc($tr.attr('data-unit') || '') + '</span>');
    }

    // Làm mới trạng thái mọi dòng + nhãn trùng + banner + tổng — gọi sau MỌI thay đổi dòng/SL,
    // vì đổi SL 1 dòng làm đổi trạng thái của các dòng trùng sản phẩm với nó.
    function refreshRows() {
        var tot = qtyTotals();
        $('#om-modal-body tr').each(function () { updateStatus($(this), tot); paintOnHand($(this)); });
        markDupes();
        updateWarn(tot);
        recalc();
    }

    // Trạng thái 1 dòng: so TỔNG SL của sản phẩm (mọi dòng) với tồn (data-stock). NVL/không có tồn -> "Đủ".
    function updateStatus($tr, tot) {
        var stockAttr = $tr.attr('data-stock');
        var qty = (tot || qtyTotals())[rowKey($tr)] || 0;
        var html, lack = 0;
        if (stockAttr !== '' && stockAttr != null) {
            var stock = Number(stockAttr);
            if (qty > stock) {
                lack = Math.round((qty - stock) * 100) / 100;
                html = '<span class="om-tag-short">Thiếu ' + wt(lack) + '</span>';
            } else {
                html = '<span class="om-tag-ok">Đủ</span>';
            }
        } else {
            html = '<span class="om-tag-ok">Đủ</span>';
        }
        $tr.toggleClass('is-short', lack > 0);
        $tr.find('.om-status-cell').html(html);
    }

    // Nhãn "Trùng SP" (chỉ để chú ý, không chặn) trên các dòng cùng sản phẩm; không vào ảnh Chụp.
    function markDupes() {
        var count = {};
        var $rows = $('#om-modal-body tr');
        $rows.each(function () { var k = rowKey($(this)); count[k] = (count[k] || 0) + 1; });
        $rows.each(function () {
            var $tr = $(this), dupe = count[rowKey($tr)] > 1;
            var $cell = $tr.children('td').eq(0);
            $tr.toggleClass('is-dupe', dupe);
            if (dupe && !$cell.children('.om-dupe-tag').length) {
                $cell.append(' <span class="om-dupe-tag no-capture" title="Sản phẩm này có nhiều dòng trong đơn — xuất kho trừ tồn từng dòng">Trùng SP</span>');
            } else if (!dupe) {
                $cell.children('.om-dupe-tag').remove();
            }
        });
    }

    // Banner cảnh báo tổng hợp các sản phẩm vượt tồn (mỗi sản phẩm 1 dòng, SL đã cộng dồn).
    function updateWarn(tot) {
        tot = tot || qtyTotals();
        var lines = [], seen = {};
        $('#om-modal-body tr').each(function () {
            var $tr = $(this), k = rowKey($tr);
            var stockAttr = $tr.attr('data-stock');
            if (seen[k] || stockAttr === '' || stockAttr == null) return;
            seen[k] = true;
            var stock = Number(stockAttr);
            var qty = tot[k] || 0;
            if (qty > stock) {
                lines.push({ name: $tr.attr('data-name') || '', unit: $tr.attr('data-unit') || '',
                             stock: stock, lack: Math.round((qty - stock) * 100) / 100 });
            }
        });
        var $w = $('#om-modal-warn');
        if (!lines.length) { $w.hide().empty(); return; }
        var html = '<div class="om-warn-head"><i class="fa-solid fa-triangle-exclamation"></i> Vượt tồn — điều chỉnh quá tồn hiện có:</div><ul>';
        lines.forEach(function (l) {
            html += '<li><b>' + esc(l.name) + '</b>: tồn ' + wt(l.stock) + ', thiếu <b>' + wt(l.lack) + '</b> ' + esc(l.unit) + '</li>';
        });
        html += '</ul>';
        $w.html(html).show();
    }

    $(document).on('input', '.om-qty-input', function () {
        var $tr = $(this).closest('tr');
        var qty = Number($(this).val()) || 0;
        var price = Number($tr.data('price')) || 0;
        var weight = Number($tr.data('weight')) || 0;
        $tr.find('.om-line-value').text(money(qty * price));
        $tr.find('.om-line-weight').text(wt(qty * weight));
        refreshRows();
    });

    /* Bấm ĐÚP vào 1 ô cột Số lượng (cả khoảng trống quanh ô nhập lẫn nhãn đơn vị — ô nhập chỉ 56px, không viền nên trông như chữ trong ô bảng tính)
       -> con trỏ vào ô nhập + BÔI ĐEN con số để gõ đè ngay. Dùng chung cho bảng "Xem đơn" (#om-modal-body, .om-qty-input)
       và bảng "Thêm đơn hàng thủ công" (#om-new-modal-body, .om-new-qty-input); dòng nháp chưa có ô nhập thì bỏ qua. */
    $(document).on('dblclick', '#om-modal-body td[data-label="Số lượng"], #om-new-modal-body td.om-c-qty', function () {
        var inp = $(this).find('.om-qty-input, .om-new-qty-input')[0];
        if (!inp || inp.disabled || inp.readOnly) return;
        inp.focus();
        inp.select();
    });

    function recalc() {
        var val = 0, wgt = 0;
        $('#om-modal-body tr').each(function () {
            var qty = Number($(this).find('.om-qty-input').val()) || 0;
            val += qty * (Number($(this).data('price')) || 0);
            wgt += qty * (Number($(this).data('weight')) || 0);
        });
        $('#om-modal-value').text(money(val) + ' đ');
        $('#om-modal-weight').text(money(wgt) + ' kg');
    }

    $(document).on('click', '#om-save-qty', function () {
        var q = {}, additions = [];
        $('#om-modal-body tr').each(function () {
            var $tr = $(this);
            var qty = Number($tr.find('.om-qty-input').val()) || 0;
            if ($tr.attr('data-new')) {
                if (qty <= 0) return; // dòng mới SL 0 -> bỏ qua
                additions.push({
                    type: $tr.attr('data-type') || 'product',
                    product_id: Number($tr.attr('data-pid')) || 0,
                    product_name: $tr.attr('data-name') || '',
                    unit: $tr.attr('data-unit') || '',
                    system_price: Number($tr.attr('data-price')) || 0,
                    weight_kg: Number($tr.attr('data-weight')) || 0,
                    qty: qty
                });
            } else {
                q[$tr.data('idx')] = qty;
            }
        });
        if (!$('#om-modal-body tr').length) { alert('Đơn phải còn ít nhất 1 sản phẩm.'); return; }
        var $btn = $(this).prop('disabled', true);
        var body = { id: curId, quantities: q, additions: additions, removed: curRemoved };
        if (curAdminMade) body.note = $('#om-order-note-edit').val();   // chỉ đơn nhà máy tạo mới gửi ghi chú (server cũng chỉ nhận cho loại đơn này)
        $.ajax({
            url: BASE + 'update_quantities', method: 'POST',
            contentType: 'application/json',
            data: JSON.stringify(body), dataType: 'json'
        }).done(function (res) {
            if (res && res.ok) {
                // Không hỏi xác nhận -> ẩn modal, ghi nhớ id đơn để chớp sáng card sau khi
                // trang tải lại (dùng chung flashNewOrderCard() ở cuối file).
                try { sessionStorage.setItem('om_new_order_id', String(curId)); } catch (e) {}
                close();
                location.reload();
            } else { alert('Không lưu được.'); $btn.prop('disabled', false); }
        }).fail(function () { alert('Lỗi mạng/Server.'); $btn.prop('disabled', false); });
    });

    /* ---------- Đóng view "Xem đơn hàng" -> về danh sách card ---------- */
    function close() {
        $('#om-add-suggest').empty().hide();
        $('#om-order-view').fadeOut(120, function () { $('body').removeClass('app-ov-open'); });
    }
    $(document).on('click', '#om-order-close', close);

    /* ---------- "Chụp" đơn hàng -> copy ảnh vào clipboard để gửi khách (giống Chụp hàng thiếu) ----------
     * Bảng giờ nằm trong vùng cuộn có chiều cao cố định, chụp thẳng thì đơn dài bị cắt theo khung.
     * Nên dựng BẢN SAO đầy đủ (tiêu đề + cảnh báo + bảng) vào #om-order-capture — nằm trong sân
     * khấu vô hình .om-capture-stage — rồi chụp khối đó. Bản sao bỏ sẵn phần .no-capture (nút xoá
     * dòng, cột Trạng thái, nhãn Trùng SP) và thay ô nhập SL bằng chữ; gỡ id để không trùng id thật. */
    function buildOrderCapture() {
        var $cap = $('#om-order-capture').empty();
        $('<h3 class="om-modal-title"><i class="fa-solid fa-receipt"></i> </h3>')
            .append(document.createTextNode($('#om-modal-cust').text()))
            .appendTo($cap);
        if ($('#om-modal-warn').is(':visible')) {
            $('#om-modal-warn').clone().removeAttr('id').removeAttr('style').appendTo($cap);
        }
        var $tbl = $('#om-order-table').clone();
        // .clone() không mang theo giá trị ô nhập user vừa gõ (chỉ thuộc tính value ban đầu) -> đọc từ bảng thật theo thứ tự.
        var qtys = $('#om-order-table .om-qty-input').map(function () { return this.value; }).get();
        $tbl.find('.om-qty-input').each(function (i) {
            $(this).replaceWith($('<span class="om-cap-qty"></span>').text(qtys[i] != null ? qtys[i] : ''));
        });
        $tbl.find('.no-capture').remove();
        $tbl.find('tr.is-dupe').removeClass('is-dupe'); // nền vàng "trùng SP" là dấu nhắc nội bộ, không gửi khách
        $tbl.removeAttr('id').find('[id]').removeAttr('id');
        $cap.append($tbl);
        return $cap[0];
    }

    $(document).on('click', '#om-order-capture-btn', function () {
        var $btn = $(this).prop('disabled', true);
        var el = buildOrderCapture();
        var done = function () { $('#om-order-capture').empty(); $btn.prop('disabled', false); };
        html2canvas(el, { backgroundColor: '#fff', scale: 2 }).then(function (canvas) {
            canvas.toBlob(function (blob) {
                if (navigator.clipboard && window.ClipboardItem) {
                    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
                        alert('Đã copy ảnh đơn hàng vào clipboard. Dán (Ctrl+V) để gửi cho khách hàng.');
                    }).catch(function () { downloadOrderCanvas(canvas); });
                } else { downloadOrderCanvas(canvas); }
                done();
            }, 'image/png');
        }, function () { done(); alert('Không chụp được ảnh đơn hàng.'); });
    });
    function downloadOrderCanvas(canvas) {
        var a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = 'don-hang.png';
        a.click();
    }

    /* =====================================================================
     *  Đổi sản phẩm trong dòng (modal Xem đơn hàng) — hover tên SP hiện viền,
     *  click biến tên thành ô tìm sản phẩm/NVL khác (tái dùng search_product_slip/
     *  product_slip_info như khối "+ Thêm sản phẩm" ở trên). Dòng CŨ (có data-idx
     *  thật, đọc từ đơn đã lưu) không thể đổi product_id tại chỗ ở backend
     *  (om_update_quantities chỉ nhận {idx: qty}) -> khi đổi, đánh dấu idx cũ vào
     *  curRemoved rồi biến dòng thành "dòng mới" (data-new=1) mang product_id mới,
     *  y hệt cách 1 dòng "Thêm sản phẩm" hoạt động — Lưu sẽ gửi đúng sang additions[].
     * ===================================================================== */
    var omSwapIdx = -1, swapTimer = null;

    $(document).on('click', '.om-name-swap', function (e) {
        e.stopPropagation();
        var $span = $(this);
        if ($span.closest('.om-name-swap-wrap').hasClass('is-editing')) return;
        var $wrap = $span.closest('.om-name-swap-wrap');
        var orig = $span.text();
        $wrap.addClass('is-editing').html(
            '<input type="text" class="om-swap-input" autocomplete="off" placeholder="Gõ tên SP/NVL khác...">' +
            '<ul class="om-suggest om-swap-suggest"></ul>'
        );
        $wrap.data('orig', orig);
        var $inp = $wrap.find('.om-swap-input');
        $inp.val('').focus();
    });

    function omRestoreSwapName($wrap, name) {
        omSwapIdx = -1;
        $wrap.removeClass('is-editing').html(
            '<span class="om-name-swap" title="Đổi sản phẩm">' + esc(name) + '</span>'
        );
    }

    $(document).on('input', '.om-swap-input', function () {
        var $inp = $(this), $sug = $inp.siblings('.om-swap-suggest');
        var kw = $inp.val().trim();
        clearTimeout(swapTimer);
        if (kw.length < 1) { $sug.empty().hide(); omSwapIdx = -1; return; }
        swapTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_product_slip', { keyword: kw }, function (res) {
                if (!res || !res.ok || !res.data || !res.data.length) { $sug.empty().hide(); omSwapIdx = -1; return; }
                var html = '';
                $.each(res.data, function (i, r) {
                    html += '<li data-type="' + esc(r.type) + '" data-id="' + r.product_id + '">'
                          + esc(r.name) + ' <span class="muted">(' + esc(r.unit || '') + ')</span></li>';
                });
                omSwapIdx = -1;
                $sug.html(html).show();
            });
        }, 250);
    });

    $(document).on('keydown', '.om-swap-input', function (e) {
        var $inp = $(this), $wrap = $inp.closest('.om-name-swap-wrap');
        if (e.key === 'Escape') { e.preventDefault(); omRestoreSwapName($wrap, $wrap.data('orig')); return; }
        var $items = $inp.siblings('.om-swap-suggest').find('li');
        if (!$items.length || $inp.siblings('.om-swap-suggest').is(':hidden')) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault(); omSwapIdx = (omSwapIdx + 1) % $items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault(); omSwapIdx = (omSwapIdx - 1 + $items.length) % $items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            omDoSwap($inp, $items.eq(omSwapIdx >= 0 ? omSwapIdx : 0));
            return;
        } else { return; }
        $items.removeClass('active');
        $items.eq(omSwapIdx).addClass('active')[0].scrollIntoView({ block: 'nearest' });
    });

    $(document).on('click', '.om-swap-suggest li', function () {
        omDoSwap($(this).closest('.om-swap-suggest').siblings('.om-swap-input'), $(this));
    });

    // Click ra ngoài / rời ô mà chưa chọn -> khôi phục tên cũ (delay để li kịp nhận click trước blur).
    $(document).on('focusout', '.om-swap-input', function () {
        var $inp = $(this), $wrap = $inp.closest('.om-name-swap-wrap');
        setTimeout(function () {
            if ($wrap.find('.om-swap-input:focus').length) return;
            if ($wrap.hasClass('is-editing')) omRestoreSwapName($wrap, $wrap.data('orig'));
        }, 150);
    });

    function omDoSwap($inp, $li) {
        if (!$li || !$li.length) return;
        var type = String($li.data('type') || 'product'), id = $li.data('id');
        var $wrap = $inp.closest('.om-name-swap-wrap');
        var $tr = $inp.closest('tr');
        var origName = $wrap.data('orig');

        if (String(id) === String($tr.attr('data-pid')) && type === $tr.attr('data-type')) {
            omRestoreSwapName($wrap, origName); return; // chọn lại đúng SP đang có -> không đổi gì
        }
        // Trùng SP đã có ở dòng khác -> chỉ cảnh báo, vẫn đổi (giống "+ Thêm sản phẩm").
        var dupe = $('#om-modal-body tr').not($tr).filter('[data-pid="' + id + '"][data-type="' + type + '"]');
        if (dupe.length) omToast('Sản phẩm này đã có ở dòng khác trong đơn — vẫn đổi, đơn sẽ có 2 dòng.', 'warn');

        $inp.prop('disabled', true);
        $.getJSON(BASE + 'product_slip_info', { product_id: id, type: type }, function (res) {
            if (!res || !res.ok || !res.data) { alert('Không lấy được thông tin hàng hóa.'); omRestoreSwapName($wrap, origName); return; }
            var d = res.data;
            var name = d.product_name || '', unit = d.unit || '';
            var price = Number(d.system_price) || 0, weight = Number(d.weight_kg) || 0;
            var hasStock = (type !== 'material');
            var qty = Number($tr.find('.om-qty-input').val()) || 0;

            // Dòng CŨ (idx thật) -> báo backend bỏ dòng cũ, biến dòng này thành dòng "mới" mang SP mới.
            var oldIdx = $tr.attr('data-idx');
            if (!$tr.attr('data-new') && oldIdx !== '' && oldIdx != null) curRemoved.push(Number(oldIdx));

            $tr.attr('data-new', '1').attr('data-idx', '')
               .attr('data-pid', id).attr('data-type', type)
               .attr('data-stock', hasStock ? (Number(d.stock) || 0) : '')
               .attr('data-onhand', onHandAttr(d.stock))
               .attr('data-name', name).attr('data-unit', unit)
               .data('price', price).data('weight', weight);
            $tr.find('.om-unit').text(unit);
            $tr.find('.om-line-price').text(money(price));
            $tr.find('.om-line-value').text(money(qty * price));
            $tr.find('.om-line-weight').text(wt(qty * weight));
            omRestoreSwapName($wrap, name);
            refreshRows();
        }).fail(function () {
            alert('Lỗi mạng/Server.'); omRestoreSwapName($wrap, origName);
        });
    }

    /* =====================================================================
     *  XEM HÀNG THIẾU (trong modal Xem đơn hàng) — chỉ các dòng đang thiếu
     *  tồn (curItems[].short). "Gỡ tạm" + "dự kiến ngày có lại" chỉ tồn tại
     *  trong phiên xem hiện tại (không lưu DB) — đóng modal là mất.
     * ===================================================================== */
    var shortageItems = [];
    var SHORTAGE_MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

    function fmtShortageDate(dateYMD) {
        if (!dateYMD) return { label: 'Chưa xác định', unset: true };
        var p = dateYMD.split('-');
        var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
        var today = new Date(); today.setHours(0, 0, 0, 0);
        var diff = Math.round((d - today) / 86400000);
        var dm = d.getDate() + ' ' + SHORTAGE_MONTH[d.getMonth()];
        var label;
        if (diff > 0) label = diff + ' ngày tới (' + dm + ')';
        else if (diff === 0) label = 'Hôm nay (' + dm + ')';
        else label = 'Đã trễ ' + Math.abs(diff) + ' ngày (' + dm + ')';
        return { label: label, unset: false };
    }

    function renderShortageTable() {
        var rows = '';
        $.each(shortageItems, function (i, it) {
            var dinfo = fmtShortageDate(it.planDate);
            var unit = it.unit || '';
            rows += '<tr data-i="' + i + '">'
                  + '<td class="text-left">' + esc(it.name) + '</td>'
                  + '<td>' + wt(it.qty) + ' ' + esc(unit) + '</td>'
                  + '<td>' + wt(it.stock) + ' ' + esc(unit) + '</td>'
                  + '<td class="om-shortage-lack">' + wt(it.lack) + ' ' + esc(unit) + '</td>'
                  + '<td class="om-shortage-date' + (dinfo.unset ? ' is-unset' : '') + '">' + esc(dinfo.label) + '</td>'
                  + '<td class="no-capture">'
                  + (it.is_material ? '' : '<button type="button" class="om-shortage-row-addplan" title="Thêm sản phẩm này vào lịch sản xuất"><i class="fa-solid fa-calendar-plus"></i></button>')
                  + '<button type="button" class="om-shortage-row-del" title="Gỡ tạm khỏi danh sách">&times;</button></td>'
                  + '</tr>';
        });
        $('#om-shortage-body').html(rows);
        $('#om-shortage-table').toggle(shortageItems.length > 0);
        $('#om-shortage-empty').toggle(shortageItems.length === 0);
    }

    $(document).on('click', '#om-view-shortage-btn', function () {
        // Gộp các dòng cùng sản phẩm (đơn cho phép 1 SP nhiều dòng): thiếu = tổng SL − tồn, mỗi SP 1 dòng.
        var byKey = {}, order = [];
        $.each(curItems || [], function (i, it) {
            var k = (it.type || 'product') + ':' + it.pid;
            if (!byKey[k]) {
                byKey[k] = { pid: it.pid, name: it.name, unit: it.unit, qty: 0, stock: Number(it.stock) || 0,
                             is_material: !!it.is_material, planDate: '' };
                order.push(k);
            }
            byKey[k].qty += Number(it.qty) || 0;
        });
        shortageItems = order.map(function (k) { return byKey[k]; }).filter(function (it) {
            if (it.is_material) return false; // NVL không so tồn (giống cờ is_short phía server)
            it.lack = Math.round((it.qty - it.stock) * 100) / 100;
            return it.lack > 0;
        });
        $('#om-shortage-cust').text($('#om-modal-cust').text());
        renderShortageTable();
        $('#om-shortage-modal').fadeIn(120);
    });

    $(document).on('click', '.om-shortage-row-del', function () {
        var i = Number($(this).closest('tr').data('i'));
        shortageItems.splice(i, 1);
        renderShortageTable();
    });

    // Click ô "Dự kiến ngày có lại" -> mở input date; rời đi (blur) là chốt giá trị
    // (để trống -> quay lại "Chưa xác định").
    $(document).on('click', '#om-shortage-body td.om-shortage-date', function () {
        if ($(this).find('input').length) return;
        var $td = $(this), i = Number($td.closest('tr').data('i'));
        $td.html('<input type="date" value="' + (shortageItems[i].planDate || '') + '">');
        $td.find('input').focus().on('blur', function () {
            shortageItems[i].planDate = $(this).val() || '';
            renderShortageTable();
        });
    });

    function closeShortage() { $('#om-shortage-modal').fadeOut(120); }
    $(document).on('click', '#om-shortage-close, #om-shortage-cancel', closeShortage);
    $(document).on('click', '#om-shortage-modal', function (e) { if (e.target === this) closeShortage(); });

    /* Toast góc trái dưới màn hình, tự ẩn — dùng cho các thông báo không cần bấm OK xác nhận. */
    function omToast(msg) {
        var $t = $('<div class="om-toast">' + esc(msg) + '</div>').appendTo('body');
        requestAnimationFrame(function () { $t.addClass('show'); });
        setTimeout(function () {
            $t.removeClass('show');
            setTimeout(function () { $t.remove(); }, 250);
        }, 2200);
    }

    /* ---------- "Thêm vào lịch sản xuất" — TỪNG DÒNG riêng biệt (cạnh nút gỡ tạm), không phải
     * thêm hết 1 lượt: bấm icon -> ô đó xổ ra select 4 mốc, chọn xong gán riêng SẢN PHẨM CỦA DÒNG
     * ĐÓ vào Kế hoạch sản xuất dài ngày (giống hệt cách ô "Dự kiến ngày có lại" xổ input[date]). ---------- */
    $(document).on('click', '.om-shortage-row-addplan', function () {
        var $td = $(this).closest('td');
        if ($td.find('select').length) return; // đang mở rồi
        var i = Number($td.closest('tr').data('i'));
        var it = shortageItems[i];
        if (!it) return;
        var $sel = $(
            '<select class="om-shortage-row-select">' +
                '<option value="">— Chọn thời điểm —</option>' +
                '<option value="tomorrow">Ngày mai</option>' +
                '<option value="2d">2 ngày tới</option>' +
                '<option value="3d">3 ngày tới</option>' +
                '<option value="nextweek">Tuần sau</option>' +
            '</select>'
        );
        $td.empty().append($sel);
        $sel.trigger('focus');
        var done = false;
        function restore() { if (done) return; done = true; renderShortageTable(); }
        $sel.on('blur', restore);
        $sel.on('change', function () {
            var option = $sel.val();
            if (!option) { restore(); return; }
            done = true; // đã xử lý -> chặn blur restore lại lần nữa
            $.post(BASE + 'ajax_add_shortage_to_plan', { product_ids: JSON.stringify([it.pid]), option: option }, function (res) {
                if (res && res.ok) {
                    var p = String(res.plan_date || '').split('-'); // Y-m-d -> d/m/Y
                    var dLabel = p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : res.plan_date;
                    omToast('Đã thêm "' + it.name + '" vào Kế hoạch sản xuất dài ngày, ngày ' + dLabel + '.');
                } else {
                    alert((res && res.msg) || 'Không thêm được.');
                }
            }, 'json').fail(function () { alert('Lỗi mạng/Server.'); }).always(renderShortageTable);
        });
    });

    /* ---------- "Chụp" hàng thiếu -> copy ảnh vào clipboard để báo khách hàng ---------- */
    $(document).on('click', '#om-shortage-capture-btn', function () {
        var $btn = $(this).prop('disabled', true);
        var el = document.getElementById('om-shortage-capture');
        html2canvas(el, {
            backgroundColor: '#fff', scale: 2,
            ignoreElements: function (node) { return node.classList && node.classList.contains('no-capture'); }
        }).then(function (canvas) {
            canvas.toBlob(function (blob) {
                if (navigator.clipboard && window.ClipboardItem) {
                    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
                        alert('Đã copy ảnh hàng thiếu vào clipboard. Dán (Ctrl+V) để gửi cho khách hàng.');
                    }).catch(function () { downloadShortageCanvas(canvas); });
                } else { downloadShortageCanvas(canvas); }
                $btn.prop('disabled', false);
            }, 'image/png');
        });
    });
    function downloadShortageCanvas(canvas) {
        var a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = 'hang-thieu.png';
        a.click();
    }

    /* =====================================================================
     *  ĐỐI CHIẾU CÔNG THỨC (click ô "Thiếu" trong bảng hàng thiếu)
     *  Định mức product_materials × số lượng thiếu, đối chiếu tồn NVL.
     * ===================================================================== */
    $(document).on('click', '#om-shortage-body td.om-shortage-lack', function () {
        var i = Number($(this).closest('tr').data('i'));
        var it = shortageItems[i];
        if (!it) return;
        if (it.is_material) { alert('NVL / bao bì không có công thức sản xuất để đối chiếu.'); return; }
        openRecipeModal(it);
    });

    function openRecipeModal(it) {
        $('#om-recipe-pname').text(it.name);
        $('#om-recipe-hint').text('Thiếu ' + wt(it.lack) + ' ' + (it.unit || '') + ' — đối chiếu định mức công thức × số lượng thiếu với tồn NVL hiện có.');
        $('#om-recipe-verdict').removeClass('is-ok is-bad').text('Đang kiểm tra…');
        $('#om-recipe-table').hide();
        $('#om-recipe-body').empty();
        $('#om-recipe-modal').fadeIn(120);
        $.getJSON(BASE + 'check_shortage_recipe', { product_id: it.pid, shortage: it.lack }, function (res) {
            if (!res || !res.ok) {
                $('#om-recipe-verdict').removeClass('is-ok').addClass('is-bad').text((res && res.msg) || 'Không kiểm tra được.');
                return;
            }
            if (!res.has_recipe) {
                $('#om-recipe-verdict').removeClass('is-ok is-bad').text('Sản phẩm này chưa có công thức (product_materials) để đối chiếu.');
                return;
            }
            if (res.enough) {
                $('#om-recipe-verdict').removeClass('is-bad').addClass('is-ok').text('✓ Có khả năng sản xuất đủ.');
            } else {
                $('#om-recipe-verdict').removeClass('is-ok').addClass('is-bad').text('✗ ' + res.reason);
            }
            var rows = '';
            $.each(res.components, function (i2, c) {
                var unit = c.unit || '';
                rows += '<tr>'
                      + '<td>' + c.idx + '</td>'
                      + '<td class="text-left">' + esc(c.name) + '</td>'
                      + '<td>' + wt(c.required) + ' ' + esc(unit) + '</td>'
                      + '<td>' + wt(c.stock) + ' ' + esc(unit) + '</td>'
                      + '<td class="' + (c.enough ? 'is-ok' : 'is-short') + '">' + (c.enough ? 'Đủ' : ('Thiếu ' + wt(c.short) + ' ' + esc(unit))) + '</td>'
                      + '</tr>';
            });
            $('#om-recipe-body').html(rows);
            $('#om-recipe-table').show();
        });
    }

    function closeRecipe() { $('#om-recipe-modal').fadeOut(120); }
    $(document).on('click', '#om-recipe-close', closeRecipe);
    $(document).on('click', '#om-recipe-modal', function (e) { if (e.target === this) closeRecipe(); });

    /* =====================================================================
     *  THÊM ĐƠN HÀNG THỦ CÔNG (nhà máy tự nhập cho 1 chi nhánh)
     *  Modal + bảng riêng (#om-new-*) để không đụng state của modal Xem đơn.
     *
     *  Nhập nhanh kiểu bảng tính: 1 dòng nháp (.om-new-row-draft) luôn nằm cuối
     *  bảng khi đang soạn — gõ tên -> chọn gợi ý (mũi tên/Tab/Enter) -> nhảy
     *  sang ô Số lượng -> Enter chốt dòng NGAY và mở dòng nháp kế tiếp để gõ
     *  liên tục. Dòng nháp bỏ trống mà rời đi (click ra ngoài/blur) sẽ tự ẩn,
     *  gọi lại qua nút "+ Thêm sản phẩm / NVL" (#om-new-add-row-btn).
     * ===================================================================== */
    /* Từ 1/12/2026 đây là VIEW CHỒNG LÊN toàn khung (#om-new-order-view, khung .app-ov-* như "Đơn hiện tại" của sell_factory):
       cột trái = tồn kho nhà máy (bấm 1 dòng là thêm vào đơn), cột phải = chi nhánh/ngày/ghi chú + bảng đơn. Logic bảng giữ nguyên. */
    function todayLocal() {
        var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
    $(document).on('click', '#om-new-order-btn', function () {
        $('#om-new-customer').val('');
        paintNewCustomer();                                   // chưa chọn khách -> nền ô chọn về trắng
        $('#om-new-order-date').val(todayLocal());
        $('#om-new-order-note').val('');
        $('#om-new-modal-body').empty();
        $('#om-no-stock-q').val('');
        noActive = null; newOutSince = 0; newKeyPending = {};  // dòng tô bằng bàn phím + trạng thái chờ + lần bấm phím dồn của lần mở trước
        $('#om-no-stock-out').empty().prop('hidden', true);   // nhóm "Đang hết / tồn âm" của lần mở trước
        recalcNew();
        loadNewStock();
        $('body').addClass('app-ov-open');
        $('#om-new-order-view').scrollTop(0).fadeIn(120);
        addDraftRow(true);
    });

    /** Đóng view tạo đơn. Có sản phẩm đã nhập mà chưa tạo thì hỏi lại — view to nên dễ bấm nhầm dấu × làm mất cả đơn đang gõ. */
    function newOrderHasRows() {
        return $('#om-new-modal-body tr[data-pid]').length > 0;
    }
    function closeNewOrder(force) {
        if (force !== true && newOrderHasRows() && !confirm('Đơn này chưa được tạo — đóng sẽ mất các sản phẩm đã nhập. Đóng?')) return;
        $('.om-new-row-suggest').hide();
        $('#om-new-order-view').fadeOut(120, function () { $('body').removeClass('app-ov-open'); });
    }
    $(document).on('click', '#om-new-order-close', function () { closeNewOrder(); });
    // Esc chỉ đóng khi CHƯA nhập gì (đang có dữ liệu mà lỡ tay Esc là mất đơn).
    $(document).on('keydown', function (e) {
        if (e.key !== 'Escape' || !$('#om-new-order-view').is(':visible')) return;
        if ($('.om-new-row-suggest:visible').length || newOrderHasRows()) return;
        closeNewOrder(true);
    });

    /* ---- Cột trái: tồn kho nhà máy (tải 1 lần, lọc tại chỗ không dấu) ---- */
    var newStockGroups = null;
    function foldVi(s) {
        return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    }
    var newStockShown = 0, newOutTimer = null;
    function setNewStockEmpty(show, text) {
        $('#om-no-stock-empty').text(text || 'Không có sản phẩm phù hợp.').prop('hidden', !show);
    }
    function renderNewStock() {
        var $box = $('#om-no-stock-groups');
        if (!newStockGroups) return;
        var raw = String($('#om-no-stock-q').val() || '');
        var kw = foldVi(raw).trim();
        var html = '', shown = 0;
        newStockGroups.forEach(function (g) {
            var rows = (g.products || []).filter(function (p) { return !kw || foldVi(p.name).indexOf(kw) !== -1; });
            if (!rows.length) return;
            shown += rows.length;
            html += '<div class="om-no-group"><div class="om-no-group-title">' + esc(g.category_name) + '</div>' +
                rows.map(function (p) {
                    return '<div class="om-no-row" data-id="' + p.product_id + '" data-type="product" title="' + esc(p.name + ' — tồn ' + p.inv + ' (bấm để thêm vào đơn)') + '">' +
                        '<span class="om-no-name">' + esc(p.name) + ' <b>- ' + p.qty + '</b></span>' +
                        '<span class="om-no-lead"></span>' +
                        '<span class="om-no-inv">' + esc(p.inv) + '</span></div>';
                }).join('') + '</div>';
        });
        $box.html(html);
        newStockShown = shown;
        // Không có từ khoá: kho trống thì báo luôn. Có từ khoá: còn phải chờ kết quả SP ĐANG HẾT / TỒN ÂM rồi mới quyết định báo "không có".
        setNewStockEmpty(!kw && shown === 0, 'Kho chưa có sản phẩm nào còn tồn.');
        searchNewStockOut(raw.trim());      // trước: đánh dấu nhóm "Đang hết" là is-pending để dòng cũ của nó không bị tô nhầm
        noSync(true);                       // danh sách vừa vẽ lại do gõ/lọc -> dòng đang tô quay về dòng đầu (khi đã có từ khoá)
    }

    /* Gõ từ khoá ở ô tìm -> xổ thêm nhóm "Đang hết / tồn âm" khớp từ khoá (cột trái chỉ có SP tồn > 0), bấm vẫn thêm vào đơn được
       (giống order_factory). Gọi server sau 300ms ngừng gõ; từ khoá đổi/xoá trong lúc chờ thì bỏ kết quả cũ. */
    function outTagNew(p) {
        var q = parseInt(p.qt_fgi, 10) || 0, neg = q < 0;
        return '<span class="om-no-inv om-out-tag' + (neg ? ' om-out-neg' : '') + '">'
             + (neg ? 'Tồn âm: ' + q + (p.unit ? ' ' + esc(p.unit) : '') : 'Đang hết') + '</span>';
    }
    var newOutSince = 0;                    // mốc lúc bắt đầu chờ nhóm "Đang hết / tồn âm" (0 = không chờ) — dùng cho phím Tab/Enter ở ô tìm
    function searchNewStockOut(raw) {
        clearTimeout(newOutTimer);
        var $out = $('#om-no-stock-out');
        if (!raw) { newOutSince = 0; $out.removeClass('is-pending').empty().prop('hidden', true); noSync(false); return; }
        // Đang chờ kết quả của từ khoá MỚI: dòng còn nằm trong nhóm này là của từ khoá cũ -> phím mũi tên/Enter/Tab bỏ qua chúng (is-pending).
        newOutSince = Date.now();
        $out.addClass('is-pending');
        newOutTimer = setTimeout(function () {
            $.getJSON(BASE + 'new_order_stock_out', { keyword: raw }, function (res) {
                if (String($('#om-no-stock-q').val() || '').trim() !== raw) return;
                newOutSince = 0; $out.removeClass('is-pending');
                var rows = (res && res.ok && res.data) ? res.data : [];
                if (!rows.length) { $out.empty().prop('hidden', true); setNewStockEmpty(newStockShown === 0); noSync(false); return; }
                var html = '<div class="om-no-group-title"><i class="fa-solid fa-box-open"></i> Đang hết / tồn âm</div>' +
                    rows.map(function (p) {
                        var neg = (parseInt(p.qt_fgi, 10) || 0) < 0;
                        return '<div class="om-no-row om-no-row-out" data-id="' + p.product_id + '" data-type="product" title="' +
                            esc(p.product_name + ' — ' + (neg ? 'tồn âm' : 'đang hết') + ' (bấm để thêm vào đơn)') + '">' +
                            '<span class="om-no-name">' + esc(p.product_name) + '</span>' +
                            '<span class="om-no-lead"></span>' + outTagNew(p) + '</div>';
                    }).join('');
                $out.html(html).prop('hidden', false);
                setNewStockEmpty(false);
                noSync(false);              // nhóm này đến sau: giữ dòng đang tô; chưa có dòng nào (cột trái trống) thì tô dòng đầu của nhóm này
            }).fail(function () {
                if (String($('#om-no-stock-q').val() || '').trim() !== raw) return;
                newOutSince = 0; $out.removeClass('is-pending');
                $out.empty().prop('hidden', true);
                setNewStockEmpty(newStockShown === 0);
                noSync(false);
            });
        }, 300);
    }

    function loadNewStock() {
        if (newStockGroups) { renderNewStock(); return; }
        setNewStockEmpty(false);
        $('#om-no-stock-groups').html('<p class="om-no-stock-empty">Đang tải tồn kho…</p>');
        $.getJSON(BASE + 'new_order_stock', function (res) {
            if (!res || !res.ok) { $('#om-no-stock-groups').html('<p class="om-no-stock-empty">' + esc((res && res.msg) || 'Không tải được tồn kho.') + '</p>'); return; }
            newStockGroups = res.groups || [];
            renderNewStock();
        }).fail(function () { $('#om-no-stock-groups').html('<p class="om-no-stock-empty">Lỗi mạng khi tải tồn kho.</p>'); });
    }
    $(document).on('input', '#om-no-stock-q', renderNewStock);
    // Không để bấm vào cột trái cướp focus của ô đang gõ (dòng nháp sẽ tự ẩn khi mất focus).
    $(document).on('mousedown', '.om-no-row', function (e) { e.preventDefault(); });
    $(document).on('click', '.om-no-row', function () {
        // Chụp vị trí dòng nguồn NGAY (trước khi chờ AJAX) để icon bay xuất phát đúng chỗ dù danh sách có vẽ lại.
        var r = this.getBoundingClientRect();
        addNewProduct(Number($(this).data('id')) || 0, String($(this).data('type') || 'product'),
            { left: r.left, top: r.top, width: r.width, height: r.height });
    });

    /* ---- Ô tìm cột trái: điều khiển bằng BÀN PHÍM (4/12/2026) ----
       ↑ / ↓ di chuyển dòng đang tô (đi vòng), Enter hoặc Tab thêm dòng đó vào đơn. Thêm xong ô tìm GIỮ con trỏ và BÔI ĐEN từ khoá để gõ luôn
       từ khoá kế tiếp (gõ là thay) — tìm → thêm → tìm → thêm không cần chạm chuột. Đã gõ từ khoá thì dòng ĐẦU tự được tô, nên gõ xong bấm
       Enter là thêm đúng kết quả đầu. Ô trống mà chưa bấm mũi tên thì Enter/Tab KHÔNG thêm gì (khỏi thêm nhầm SP đầu kho; Tab đi tiếp như thường).
       Khác với bấm chuột: thêm bằng bàn phím KHÔNG nhảy sang ô Số lượng (mặc định 1, sửa sau) — vì mục đích là tìm-thêm liên tục. */
    var noActive = null;                    // {id, type} của dòng đang tô (khoá theo SP chứ không theo số thứ tự: nhóm "Đang hết" đến sau làm danh sách đổi)
    // Dòng của nhóm "Đang hết / tồn âm" khi nhóm đó còn chờ kết quả của từ khoá mới (is-pending) là dòng CŨ -> không cho phím chọn nhầm.
    function noRows() { return $('#om-no-stock-list .om-no-row').not('#om-no-stock-out.is-pending .om-no-row'); }
    function noKey($r) { return { id: String($r.attr('data-id')), type: String($r.attr('data-type') || 'product') }; }
    function noPaint(scroll) {
        $('#om-no-stock-list .om-no-row').removeClass('is-active');          // gỡ cả ở dòng cũ của nhóm đang chờ (noRows() không gồm chúng)
        var $rows = noRows();
        if (!noActive) return;
        var $hit = $rows.filter(function () { var x = noKey($(this)); return x.id === noActive.id && x.type === noActive.type; }).first();
        if (!$hit.length) { noActive = null; return; }
        $hit.addClass('is-active');
        if (scroll) { try { $hit[0].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    }
    /** Đồng bộ dòng tô sau khi danh sách đổi. reset=true: vừa gõ/lọc lại -> bỏ dòng cũ. Có từ khoá mà chưa có dòng tô -> tô dòng đầu tiên. */
    function noSync(reset) {
        if (reset) noActive = null;
        if (!noActive && String($('#om-no-stock-q').val() || '').trim() !== '') {
            var $f = noRows().first();
            if ($f.length) noActive = noKey($f);
        }
        noPaint(false);
    }
    $(document).on('keydown', '#om-no-stock-q', function (e) {
        var k = e.key;
        if (k !== 'ArrowDown' && k !== 'ArrowUp' && k !== 'Enter' && k !== 'Tab') return;
        var oe = e.originalEvent || e;                                       // jQuery không chép isComposing / repeat sang đối tượng sự kiện của nó
        if (oe.isComposing || e.keyCode === 229) return;                     // đang gõ dở bằng bộ gõ tiếng Việt: để bộ gõ xử lý
        if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;        // Shift+Tab đi lùi, Ctrl+… giữ nguyên chức năng của trình duyệt
        var $rows = noRows(), kw = String($(this).val() || '').trim();
        if (!$rows.length) {
            // Chưa có dòng nào nhưng nhóm "Đang hết / tồn âm" còn đang tải -> nuốt Tab/Enter, khỏi bị nhảy focus đi nơi khác khi gõ nhanh.
            if ((k === 'Tab' || k === 'Enter') && kw && newOutSince && Date.now() - newOutSince < 2500) e.preventDefault();
            return;
        }
        if (k === 'ArrowDown' || k === 'ArrowUp') {
            e.preventDefault();
            var cur = $rows.index($rows.filter('.is-active').first()), n = $rows.length;      // -1 nếu chưa có dòng nào được tô
            var next = (k === 'ArrowDown') ? (cur + 1) % n : (cur <= 0 ? n - 1 : cur - 1);
            noActive = noKey($rows.eq(next));
            noPaint(true);
            return;
        }
        // Enter / Tab: thêm dòng đang tô; chưa tô mà đã gõ từ khoá thì thêm dòng đầu; ô trống + chưa bấm mũi tên thì không làm gì.
        var $pick = $rows.filter('.is-active').first();
        if (!$pick.length) { if (!kw) return; $pick = $rows.first(); }
        e.preventDefault();                                                  // Tab: giữ con trỏ ở ô tìm
        if (oe.repeat) return;                                               // giữ phím Enter/Tab không thêm lặp liên tục
        var r = $pick[0].getBoundingClientRect();
        this.select();                                                       // BÔI ĐEN từ khoá ngay: gõ tiếp là thay bằng từ khoá mới
        addNewProduct(Number($pick.attr('data-id')) || 0, String($pick.attr('data-type') || 'product'),
            { left: r.left, top: r.top, width: r.width, height: r.height }, true);
    });

    /* Nút × trong ô tìm (ô tìm SP ở cột trái + ô gõ tên trong dòng nháp): chỉ hiện khi ô đang có từ khoá (CSS :placeholder-shown).
       Bấm = xoá từ khoá, đưa con trỏ về ô để gõ từ khoá khác. mousedown chặn mặc định để ô KHÔNG mất focus (dòng nháp tự ẩn khi mất focus). */
    $(document).on('mousedown', '.om-input-clear', function (e) { e.preventDefault(); });
    $(document).on('click', '.om-input-clear', function () {
        $(this).siblings('input').first().val('').trigger('input').trigger('focus');
    });

    /* Số thứ tự (#) các dòng trong bảng đơn: đánh lại theo thứ tự hiện tại mỗi khi thêm / xoá dòng. Dòng nháp (đang gõ) cũng có số kế tiếp. */
    function renumberNew() {
        $('#om-new-modal-body tr').each(function (i) { $(this).find('td.om-c-idx').text(i + 1); });
    }

    /* Ảnh tròn 18px bên trái tên SP — giống "Đơn hiện tại" (order_factory). NVL / SP chưa có ảnh dùng ô tròn xám có icon để cột tên vẫn thẳng hàng. */
    function omThumbHtml(src) {
        return src
            ? '<img class="om-row-thumb" src="' + esc(src) + '" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=&quot;om-row-thumb is-empty&quot;><i class=&quot;fa-solid fa-image&quot;></i></span>\'">'
            : '<span class="om-row-thumb is-empty"><i class="fa-solid fa-image"></i></span>';
    }

    /* Icon tròn bay từ dòng tồn (cột trái) tới dòng vừa thêm / dòng đã có trong đơn; tới nơi thì dòng đó chớp sáng — giống order_factory.
       $from: toạ độ dòng nguồn đã chụp lúc bấm {left, top, width, height} (hoặc null -> chỉ chớp sáng). */
    function omFlyToRow(from, $to) {
        if (!$to || !$to.length) return;
        try { $to[0].scrollIntoView({ block: 'nearest' }); } catch (e) {}     // cuộn tới dòng đích trước, kẻo icon bay ra ngoài vùng nhìn thấy
        var flash = function () {
            $to.addClass('om-row-flash');
            setTimeout(function () { $to.removeClass('om-row-flash'); }, 1200);
        };
        if (!from) { flash(); return; }
        var thumb = $to.find('.om-row-thumb')[0];
        var b = (thumb || $to[0]).getBoundingClientRect();
        var ax = from.left + from.width / 2, ay = from.top + from.height / 2;
        var tx = thumb ? b.left + b.width / 2 : b.left + 24, ty = b.top + b.height / 2;
        var $dot = $('<div class="app-fly-history"><i class="fa-solid fa-cart-plus"></i></div>')
            .css({ left: (ax - 17) + 'px', top: (ay - 17) + 'px' })
            .appendTo('body');
        $dot[0].getBoundingClientRect();     // ép tính layout trước khi gắn class đích, nếu không transition không chạy
        $dot.css({ '--fh-dx': (tx - ax) + 'px', '--fh-dy': (ty - ay) + 'px' }).addClass('is-arrived');
        setTimeout(function () { $dot.remove(); flash(); }, 560);
    }

    /** Cộng thêm `by` đơn vị vào ô Số lượng của 1 dòng (thêm bằng bàn phím: mỗi lần Enter/Tab = +1). Bắn 'input' để dòng tự tính lại giá trị / trạng thái / tổng. */
    function bumpNewQty($row, by) {
        var $q = $row.find('.om-new-qty-input').first();
        if (!$q.length || !by) return;
        var cur = parseFloat(String($q.val()).replace(',', '.')) || 0;
        $q.val(Math.round((cur + by) * 1e6) / 1e6).trigger('input');
    }
    // "loại:id" -> {n, t}: số lần bấm phím dồn thêm khi dòng ĐẦU của SP còn chờ máy chủ trả thông tin (bấm nhanh 2-3 lần vẫn ra 1 dòng số lượng 2-3, không ra 2-3 dòng).
    var newKeyPending = {};

    /** Bấm 1 SP ở cột trái: đã có trong đơn thì nhảy tới ô số lượng của nó (không báo lỗi), chưa có thì thêm dòng mới.
        keepSearch = true (thêm bằng bàn phím từ ô tìm): KHÔNG nhảy sang ô Số lượng — con trỏ ở yên ô tìm (từ khoá đã bôi đen) để gõ tiếp.
        Bàn phím: lần Enter/Tab đầu thêm dòng với Số lượng 1, mỗi lần bấm tiếp trên SP đó cộng thêm 1 đơn vị. Bấm chuột giữ nguyên (nhảy sang ô Số lượng, không đổi số). */
    function addNewProduct(id, type, from, keepSearch) {
        if (!id) return;
        var key = type + ':' + id;
        var $dup = $('#om-new-modal-body tr[data-pid="' + id + '"][data-type="' + type + '"]');
        if ($dup.length) {
            if (keepSearch) bumpNewQty($dup, 1);     // bàn phím: mỗi lần bấm tiếp = +1 đơn vị
            omFlyToRow(from, $dup);                  // đã có trong đơn -> icon bay tới dòng cũ + chớp sáng (không thêm dòng mới)
            if (!keepSearch) $dup.find('.om-new-qty-input').trigger('focus').trigger('select');
            return;
        }
        if (keepSearch) {
            var pend = newKeyPending[key];
            if (pend && Date.now() - pend.t < 10000) { pend.n++; return; }   // dòng đầu còn đang tải: dồn lần bấm này, tải xong mới cộng vào
            newKeyPending[key] = { n: 0, t: Date.now() };
        }
        addDraftRow(false);
        var $tr = $('#om-new-modal-body tr.om-new-row-draft').first();
        // Chốt dòng xong (đã có ảnh/tên/giá) mới cho icon bay tới đó rồi chớp sáng.
        omChooseNewSuggest($tr, $('<li>').data({ type: type, id: id }), function ($row) {
            var pend = newKeyPending[key];
            delete newKeyPending[key];
            if (pend && pend.n > 0) bumpNewQty($row, pend.n);        // dòng mới mặc định SL 1, cộng thêm các lần bấm dồn trong lúc chờ
            omFlyToRow(from, $row);
        }, keepSearch === true);
    }

    $(document).on('click', '#om-new-add-row-btn', function () { addDraftRow(true); });

    // Tạo dòng nháp (nếu chưa có) ở cuối bảng, ẩn nút "+ Thêm sản phẩm".
    function addDraftRow(focus) {
        var $exist = $('#om-new-modal-body tr.om-new-row-draft');
        if ($exist.length) { if (focus) $exist.find('.om-new-row-search').focus(); return; }
        // Mỗi ô có class riêng (om-c-*) — JS chọn ô theo class chứ không theo thứ tự cột, để thêm/bớt cột không làm lệch.
        var $tr = $(
            '<tr class="om-new-row-draft">' +
                '<td class="om-c-idx"></td>' +
                '<td class="text-left om-c-name">' + omSearchBoxHtml() + '</td>' +
                '<td class="om-c-qty"></td><td class="om-c-price"></td><td class="om-c-val"></td><td class="om-c-status"></td><td class="om-c-act"></td>' +
            '</tr>'
        );
        $('#om-new-modal-body').append($tr);
        renumberNew();
        $('#om-new-add-row-btn').hide();
        if (focus) setTimeout(function () { $tr.find('.om-new-row-search').focus(); }, 30);
    }
    /** Ô gõ tên SP / NVL trong dòng (kèm nút × xoá từ khoá + danh sách gợi ý). */
    function omSearchBoxHtml() {
        return '<div class="om-search-box">' +
                   '<input type="text" class="om-new-row-search" autocomplete="off" placeholder="Gõ tên sản phẩm / NVL...">' +
                   '<button type="button" class="om-input-clear" tabindex="-1" title="Xóa từ khóa" aria-label="Xóa từ khóa">&times;</button>' +
                   '<ul class="om-suggest om-new-row-suggest"></ul>' +
               '</div>';
    }
    // Bỏ dòng nháp còn trống, hiện lại nút "+ Thêm sản phẩm".
    function removeDraftRow() {
        $('#om-new-modal-body tr.om-new-row-draft').remove();
        renumberNew();
        $('#om-new-add-row-btn').show();
    }

    var newAddTimer = null, newAddIdx = -1;
    $(document).on('input', '.om-new-row-search', function () {
        var $tr = $(this).closest('tr'), $sug = $tr.find('.om-new-row-suggest');
        var kw = $(this).val().trim();
        clearTimeout(newAddTimer);
        if (kw.length < 1) { $sug.empty().hide(); newAddIdx = -1; return; }
        newAddTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_product_slip', { keyword: kw }, function (res) {
                if (!res || !res.ok || !res.data || !res.data.length) { $sug.empty().hide(); newAddIdx = -1; return; }
                var html = '';
                $.each(res.data, function (i, r) {
                    html += '<li data-type="' + esc(r.type) + '" data-id="' + r.product_id + '">'
                          + esc(r.name) + ' <span class="muted">(' + esc(r.unit || '') + ')</span></li>';
                });
                newAddIdx = -1;
                $sug.html(html).show();
            });
        }, 250);
    });

    // Mũi tên lên/xuống chọn, Tab/Enter xác nhận, Esc đóng (giống ô thêm SP ở modal Xem đơn).
    $(document).on('keydown', '.om-new-row-search', function (e) {
        var $tr = $(this).closest('tr'), $items = $tr.find('.om-new-row-suggest li');
        if (!$items.length || $tr.find('.om-new-row-suggest').is(':hidden')) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault(); newAddIdx = (newAddIdx + 1) % $items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault(); newAddIdx = (newAddIdx - 1 + $items.length) % $items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            omChooseNewSuggest($tr, $items.eq(newAddIdx >= 0 ? newAddIdx : 0));
            return;
        } else if (e.key === 'Escape') {
            $tr.find('.om-new-row-suggest').hide(); return;
        } else { return; }
        $items.removeClass('active');
        $items.eq(newAddIdx).addClass('active')[0].scrollIntoView({ block: 'nearest' });
    });

    $(document).on('click', '.om-new-row-suggest li', function () { omChooseNewSuggest($(this).closest('tr'), $(this)); });

    // Dòng nháp bị bỏ trống mà rời focus (click ra ngoài) -> tự ẩn (gọi lại qua nút "+").
    // Dòng đang SỬA (đổi sang SP khác) mà rời focus -> khôi phục lại nội dung cũ.
    $(document).on('focusout', '.om-new-row-search', function () {
        var $tr = $(this).closest('tr');
        setTimeout(function () {
            if ($tr.find(':focus').length) return;               // focus vẫn còn trong dòng (vd đang bấm gợi ý)
            if ($tr.hasClass('om-new-row-draft')) { removeDraftRow(); return; }
            if ($tr.hasClass('om-new-row-editing')) {
                var bak = $tr.data('om-backup');
                if (bak) $tr.html(bak);
                $tr.removeClass('om-new-row-editing').removeData('om-backup');
            }
        }, 150);
    });

    // Hover ô tên SP (đã chọn) hiện viền -> click để đổi sang sản phẩm khác.
    $(document).on('click', '#om-new-modal-body td.om-c-name', function () {
        var $tr = $(this).closest('tr');
        if ($tr.hasClass('om-new-row-draft') || $tr.hasClass('om-new-row-editing')) return; // đang gõ rồi
        $tr.data('om-backup', $tr.html());
        $tr.addClass('om-new-row-editing');
        $tr.find('td.om-c-name').html(omSearchBoxHtml());
        setTimeout(function () { $tr.find('.om-new-row-search').focus(); }, 30);
    });

    // Chọn 1 gợi ý -> lấy thông tin hàng hóa, chốt NGAY vào dòng nháp/dòng đang sửa rồi nhảy sang ô Số lượng
    // (noFocus = true: thêm từ ô tìm cột trái bằng bàn phím -> KHÔNG đụng tới focus, để con trỏ ở yên ô tìm cho người dùng gõ tiếp).
    function omChooseNewSuggest($tr, $li, done, noFocus) {
        if (!$li || !$li.length) return;
        var type = String($li.data('type') || 'product'), id = $li.data('id');
        $tr.find('.om-new-row-suggest').empty().hide();
        newAddIdx = -1;
        if ($('#om-new-modal-body tr').not($tr).filter('[data-pid="' + id + '"][data-type="' + type + '"]').length) {
            alert('Sản phẩm này đã có trong đơn.');
            $tr.find('.om-new-row-search').val('').focus();
            return;
        }
        var wasEditing = $tr.hasClass('om-new-row-editing');
        $tr.removeClass('om-new-row-draft om-new-row-editing'); // chặn focusout xoá/khôi phục dòng trong lúc chờ AJAX (giữ backup phòng khi lỗi)
        $.getJSON(BASE + 'product_slip_info', { product_id: id, type: type }, function (res) {
            if (!res || !res.ok || !res.data) {
                alert('Không lấy được thông tin hàng hóa.');
                $tr.addClass(wasEditing ? 'om-new-row-editing' : 'om-new-row-draft');
                if (!noFocus) $tr.find('.om-new-row-search').focus();
                return;
            }
            var d = res.data;
            var name = d.product_name || '', unit = d.unit || '';
            var price = Number(d.system_price) || 0, weight = Number(d.weight_kg) || 0;
            var hasStock = (type !== 'material');
            $tr.removeData('om-backup');
            $tr.attr({
                'data-pid': id, 'data-type': type, 'data-price': price, 'data-weight': weight,
                'data-stock': hasStock ? (Number(d.stock) || 0) : '',
                'data-name': name, 'data-unit': unit
            });
            // Điền từng ô theo class (không theo thứ tự cột). Ảnh SP bên trái tên (như "Đơn hiện tại"); nút xóa = icon thùng rác ở ô cuối (bên phải dòng).
            var img = hasStock ? (d.image_url || '') : '';
            $tr.find('td.om-c-name').html(omThumbHtml(img) + '<span class="om-row-name">' + esc(name) + '</span>');
            $tr.find('td.om-c-qty').html('<input type="number" class="om-new-qty-input" min="0" value="1"> <span class="om-unit">' + esc(unit) + '</span>');
            $tr.find('td.om-c-price').text(money(price));
            $tr.find('td.om-c-val').addClass('om-new-line-value').text(money(price));
            $tr.find('td.om-c-status').addClass('om-new-status-cell');
            $tr.find('td.om-c-act').html('<button type="button" class="om-new-row-del om-trash-btn" title="Xóa dòng" aria-label="Xóa dòng"><i class="fa-solid fa-trash-can"></i></button>');
            updateStatusNew($tr);
            renumberNew();
            recalcNew();
            if (!noFocus) $tr.find('.om-new-qty-input').focus().select(); // (#2) chọn xong -> nhảy qua Số lượng
            if (typeof done === 'function') done($tr);
        });
    }

    $(document).on('click', '.om-new-row-del', function () {
        $(this).closest('tr').remove();
        renumberNew();
        recalcNew();
    });

    // Giá / khối lượng đọc từ ATTRIBUTE chứ không dùng .data(): jQuery cache .data() ở lần đọc đầu nên khi ĐỔI sản phẩm của 1 dòng
    // (attribute đổi) giá trị dòng + tổng vẫn tính theo SP cũ.
    $(document).on('input', '.om-new-qty-input', function () {
        var $tr = $(this).closest('tr');
        var qty = Number($(this).val()) || 0;
        var price = Number($tr.attr('data-price')) || 0;
        $tr.find('.om-new-line-value').text(money(qty * price));
        updateStatusNew($tr);
        recalcNew();
    });

    // Enter ở ô Số lượng -> chốt dòng (đã tự cập nhật qua 'input' ở trên) rồi mở dòng nháp kế tiếp để gõ liên tục.
    $(document).on('keydown', '.om-new-qty-input', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        addDraftRow(true);
    });

    // Trạng thái 1 dòng: so SL hiện tại với tồn (data-stock). NVL/không có tồn -> "Đủ".
    function updateStatusNew($tr) {
        var stockAttr = $tr.attr('data-stock');
        var qty = Number($tr.find('.om-new-qty-input').val()) || 0;
        var html, lack = 0;
        if (stockAttr !== '' && stockAttr != null) {
            var stock = Number(stockAttr);
            if (qty > stock) {
                lack = Math.round((qty - stock) * 100) / 100;
                html = '<span class="om-tag-short">Thiếu ' + wt(lack) + '</span>';
            } else {
                html = '<span class="om-tag-ok">Đủ</span>';
            }
        } else {
            html = '<span class="om-tag-ok">Đủ</span>';
        }
        $tr.toggleClass('is-short', lack > 0);
        $tr.find('.om-new-status-cell').html(html);
    }

    function recalcNew() {
        var val = 0, kg = 0;
        $('#om-new-modal-body tr').each(function () {
            var qty = Number($(this).find('.om-new-qty-input').val()) || 0;
            val += qty * (Number($(this).attr('data-price')) || 0);
            kg  += qty * (Number($(this).attr('data-weight')) || 0);     // khối lượng 1 đơn vị (kg) lấy từ product_weights lúc chọn SP
        });
        $('#om-new-modal-weight').text(wt(kg) + ' kg');
        $('#om-new-modal-value').text(money(val) + ' đ');
    }

    /* ---- Ô chọn khách: khách mẹ (value "c<id>") hoặc KHÁCH CON của chi nhánh (value "s<id>", data-parent = id khách mẹ) ----
       Đơn luôn lưu khách MẸ làm khách chính (doanh số / xuất kho); khách con chỉ gắn thêm để soạn hàng + giao đúng điểm đến. */
    function readNewCustomer() {
        var v = String($('#om-new-customer').val() || '');
        if (!v) return { parent: 0, sub: 0 };
        var parent = Number($('#om-new-customer option:selected').attr('data-parent')) || 0;
        return { parent: parent, sub: v.charAt(0) === 's' ? (Number(v.slice(1)) || 0) : 0 };
    }

    /* Nền ô chọn khách = màu nhận diện thứ cấp của khách đang chọn (data-color của <option>), CSS pha nhạt 12% với trắng;
       chưa chọn khách (hoặc màu sai định dạng) -> bỏ biến để ô trở về trắng. */
    function paintNewCustomer() {
        var $sel = $('#om-new-customer'), c = '';
        if ($sel.val()) c = String($sel.find('option:selected').attr('data-color') || '');
        if (/^#[0-9a-f]{6}$/i.test(c)) $sel[0].style.setProperty('--om-cust-tint', c);
        else $sel[0].style.removeProperty('--om-cust-tint');
    }
    $(document).on('change', '#om-new-customer', paintNewCustomer);

    /* Nút "+ Thêm" cạnh ô chọn khách -> drawer thêm nhanh khách con; lưu xong chèn vào ô chọn (ngay dưới khách mẹ) và chọn luôn. */
    $(document).on('click', '#om-new-bc-add', function () {
        if (!window.BranchCustomerDrawer) { alert('Chưa tải được ô thêm khách. Tải lại trang rồi thử lại.'); return; }
        window.BranchCustomerDrawer.open({
            url: BASE + 'create_branch_customer',
            parents: window.OM_BC_PARENTS || [],
            parentId: readNewCustomer().parent,
            onSaved: function (row) {
                if (!row) return;
                var $sel = $('#om-new-customer');
                var $opt = $('<option class="om-opt-sub"></option>')
                    .val('s' + row.id)
                    .attr('data-parent', row.parent_id)
                    .attr('data-color', row.color || '')       // màu hiển thị của khách con (riêng -> khách mẹ -> xanh mặc định): tô nền ô chọn
                    .attr('title', row.address || '')
                    .text('   └ ' + row.name);
                var $last = $sel.find('option[data-parent="' + row.parent_id + '"]').last();   // cuối nhóm của khách mẹ đó
                if ($last.length) $last.after($opt); else $sel.append($opt);
                $sel.val('s' + row.id).trigger('change');
            }
        });
    });

    $(document).on('click', '#om-save-new-order', function () {
        var pick = readNewCustomer();
        var customerId = pick.parent;
        if (!customerId) { alert('Chọn chi nhánh trước.'); return; }
        var items = [];
        $('#om-new-modal-body tr').each(function () {
            var $tr = $(this);
            var qty = Number($tr.find('.om-new-qty-input').val()) || 0;
            if (qty <= 0) return;
            items.push({
                type: $tr.attr('data-type') || 'product',
                product_id: Number($tr.attr('data-pid')) || 0,
                product_name: $tr.attr('data-name') || '',
                unit: $tr.attr('data-unit') || '',
                system_price: Number($tr.attr('data-price')) || 0,
                weight_kg: Number($tr.attr('data-weight')) || 0,
                qty: qty
            });
        });
        if (!items.length) { alert('Thêm ít nhất 1 sản phẩm.'); return; }
        var orderDate = $('#om-new-order-date').val() || '';
        var note = $('#om-new-order-note').val().trim();
        var $btn = $(this).prop('disabled', true);
        $.post(BASE + 'create_manual_order', { customer_id: customerId, branch_customer_id: pick.sub, items: JSON.stringify(items), order_date: orderDate, note: note }, function (res) {
            if (res && res.ok) {
                // Không hỏi xác nhận -> ghi nhớ id đơn vừa tạo để phóng to nhẹ card sau khi
                // trang tải lại (xem flashNewOrderCard() cuối file).
                try { sessionStorage.setItem('om_new_order_id', String(res.id)); } catch (e) {}
                location.reload();
            } else {
                alert((res && res.msg) || 'Không tạo được đơn.'); $btn.prop('disabled', false);
            }
        }, 'json').fail(function () { alert('Lỗi mạng/Server.'); $btn.prop('disabled', false); });
    });

    /* =====================================================================
     *  CÀI ĐẶT: tự xóa (ẩn) đơn đã bốc sau X ngày
     * ===================================================================== */
    $(document).on('click', '#om-auto-delete-btn', function () {
        $('#om-auto-delete-modal').fadeIn(120);
    });
    function closeAutoDelete() { $('#om-auto-delete-modal').fadeOut(120); }
    $(document).on('click', '#om-auto-delete-close', closeAutoDelete);
    $(document).on('click', '#om-auto-delete-modal', function (e) { if (e.target === this) closeAutoDelete(); });

    $(document).on('click', '#om-auto-delete-save', function () {
        var days = Number($('input[name="om-auto-delete"]:checked').val()) || 0;
        var $btn = $(this).prop('disabled', true);
        $.post(BASE + 'set_auto_delete_setting', { days: days }, function (res) {
            $btn.prop('disabled', false);
            if (res && res.ok) { alert('Đã lưu cài đặt.'); closeAutoDelete(); }
            else alert('Không lưu được.');
        }, 'json').fail(function () { $btn.prop('disabled', false); alert('Lỗi mạng/Server.'); });
    });

    /* ---------- Card đơn vừa tạo thủ công: phóng to nhẹ rồi trở lại kích cỡ ban đầu
       (thay cho hộp thoại "OK" xác nhận) — id ghi lại trước khi reload ở #om-save-new-order. */
    (function flashNewOrderCard() {
        var id;
        try { id = sessionStorage.getItem('om_new_order_id'); } catch (e) { id = null; }
        if (!id) return;
        try { sessionStorage.removeItem('om_new_order_id'); } catch (e) {}
        var $card = $('.om-card[data-id="' + id + '"]');
        if (!$card.length) return;
        $card.addClass('om-card-pulse');
        setTimeout(function () { $card.removeClass('om-card-pulse'); }, 650);
    })();

    /* =====================================================================
     *  PHIẾU SOẠN GỬI KHO
     * ---------------------------------------------------------------------
     *  Nút trên card có 4 trạng thái:
     *   - chưa gửi   -> bấm là gửi phiếu xuống /warehouse/picking_task
     *   - đang soạn  -> bấm là mở modal xem tiến độ (chưa cho cập nhật đơn)
     *   - soạn xong  -> bấm là mở modal + cho "Cập nhật đơn hàng"
     *   - đã đồng bộ -> chỉ xem lại
     *
     *  LUẬT: phiếu soạn KHÔNG tự ghi vào đơn. Nhân viên kho sửa/xóa thoải mái;
     *  chỉ khi admin bấm "Cập nhật đơn hàng" số của kho mới ghi đè đơn gốc.
     * ===================================================================== */
    var pickingSlip = null;

    /** Báo xong việc rồi tự tắt — không bắt bấm OK cho một việc đã chắc chắn thành công.
     *  kind = 'warn' -> icon tam giác vàng, dùng cho cảnh báo chỉ để chú ý (không chặn thao tác). */
    function omToast(msg, kind) {
        var $t = $('#om-toast');
        if (!$t.length) $t = $('<div id="om-toast" class="om-toast"></div>').appendTo('body');
        var warn = (kind === 'warn');
        $t.toggleClass('is-warn', warn)
          .html('<i class="fa-solid ' + (warn ? 'fa-triangle-exclamation' : 'fa-circle-check') + '"></i> ' + esc(msg))
          .addClass('is-on');
        clearTimeout(omToast._t);
        omToast._t = setTimeout(function () { $t.removeClass('is-on'); }, warn ? 3200 : 2600);
    }

    $(document).on('click', '.om-send-picking', function () {
        var $btn = $(this);
        var $card = $btn.closest('.om-card');
        var slipId = Number($btn.data('slip-id')) || 0;
        var daDongBo = $btn.hasClass('is-synced');

        // Phiếu đang soạn dở / đã soạn xong nhưng CHƯA cập nhật đơn -> bấm là xem lại.
        // Phiếu ĐÃ cập nhật đơn thì vòng đó khép rồi, bấm là gửi phiếu MỚI — kho hay cần
        // soạn bổ sung cho chính đơn đó.
        if (slipId > 0 && !daDongBo) { openPickingModal(slipId); return; }

        var cust = $card.find('.om-card-cust').text().trim();
        var hoi = daDongBo
            ? 'Đơn "' + cust + '" đã cập nhật theo phiếu soạn trước. Gửi thêm một phiếu soạn MỚI xuống kho?'
            : 'Gửi phiếu soạn đơn "' + cust + '" xuống cho nhân viên kho?';
        if (!confirm(hoi)) return;
        $btn.prop('disabled', true);
        $.post(BASE + 'send_picking_slip', { order_id: $card.data('id') }, function (res) {
            $btn.prop('disabled', false);
            if (!res || !res.ok) { alert((res && res.msg) || 'Không gửi được phiếu soạn.'); return; }
            $btn.attr('data-slip-id', res.id).data('slip-id', res.id)
                .removeClass('is-synced is-done').addClass('is-doing')
                .attr('title', 'Kho đang soạn — bấm để xem tiến độ')
                .find('i').attr('class', 'fa-solid fa-clipboard-list');
            omToast('Đã gửi phiếu soạn xuống kho.');
        }, 'json').fail(function () { $btn.prop('disabled', false); alert('Lỗi mạng/Server.'); });
    });

    function openPickingModal(slipId) {
        $.getJSON(BASE + 'picking_slip_review', { slip_id: slipId }, function (res) {
            if (!res || !res.ok) { alert((res && res.msg) || 'Không tải được phiếu soạn.'); return; }
            pickingSlip = res.slip;
            renderPicking();
            // body.om-pk-open: điện thoại thì modal này là view toàn màn hình -> ẩn bong bóng chat nổi (che nút "Cập nhật đơn hàng" ở đáy) + khoá cuộn nền (CSS).
            $('body').addClass('om-pk-open');
            $('#om-picking-modal').find('.om-pk-body').scrollTop(0).end().fadeIn(120);
        }).fail(function () { alert('Lỗi mạng/Server.'); });
    }
    function closePickingModal() {
        $('body').removeClass('om-pk-open');
        $('#om-picking-modal').fadeOut(120);
    }

    function renderPicking() {
        var s = pickingSlip;
        if (!s) return;
        var label = (s.customer_short && String(s.customer_short).trim()) || s.customer_name || '';
        $('#om-picking-cust').text(label);

        var done = (s.status === 'done');
        var synced = !!Number(s.synced);
        $('#om-picking-state').text(
            synced ? 'Đã cập nhật đơn hàng theo phiếu này.'
                   : (done ? 'Kho báo soạn xong. Xem lại rồi bấm "Cập nhật đơn hàng" để lấy số thực soạn ghi đè lên đơn.'
                           : 'Kho đang soạn dở — chờ nhân viên bấm "Soạn xong" rồi hãy cập nhật đơn.')
        );
        $('#om-picking-sync').prop('disabled', !done || synced);

        var live = (s.items || []).filter(function (i) { return !i.removed; });
        var gone = (s.items || []).filter(function (i) { return i.removed; });

        $('#om-picking-body').html(live.map(function (it, i) {
            // Cột # = số thứ tự dòng đang hiện (1, 2, 3…; hàng ngoài luồng cũng được đếm vì nằm cùng bảng). Dòng nhân viên đã gỡ
            // nằm ở khối "Nhân viên đã gỡ khỏi phiếu" bên dưới nên không có số. Điện thoại: CSS vẽ ô này thành chấm tròn ở góc thẻ.
            var no = '<td class="om-pk-idx">' + (i + 1) + '</td>';
            // HÀNG NGOÀI LUỒNG (kho tự thêm + chụp ảnh): chỉ để admin XEM — "Cập nhật đơn hàng" không lấy, xuất kho bán hàng cũng không.
            if (it.off_flow) {
                // Bấm ảnh -> khung xem ảnh CHỒNG lên modal (xem handler '.om-pk-ph' bên dưới); href + target=_blank chỉ là đường lui khi thiếu thư viện.
                var pics = (it.photos || []).map(function (p, pi) {
                    return '<a class="om-pk-ph" href="' + esc(p.url) + '" target="_blank" rel="noopener" data-item-id="' + it.id + '" data-i="' + pi + '" title="Bấm để xem ảnh lớn">' +
                        '<img src="' + esc(p.url) + '" alt="" loading="lazy"></a>';
                }).join('');
                // Số kg kho nhập cho hàng ngoài luồng (đã cộng vào "Số kiện dự kiến · … kg" ở chân modal): hiện ở ô Thực soạn; chưa nhập thì ẩn ô như cũ.
                var offKg = Number(it.weight_kg) || 0;
                // data-label: điện thoại vẽ mỗi dòng thành 1 card, mỗi ô có nhãn nhỏ phía trên (CSS td::before) — máy tính không dùng.
                return '<tr class="om-pk-offrow">' + no +
                    '<td class="text-left">' + esc(it.product_name) + ' <span class="om-pk-off">ngoài luồng</span>' +
                        (it.picked ? ' <i class="fa-solid fa-circle-check om-pk-ok" title="Kho đã tích bốc đủ"></i>' : '') +
                        '<div class="om-pk-phs">' + (pics || '<span class="om-pk-nophoto">chưa có hình</span>') + '</div></td>' +
                    '<td class="om-pk-empty" data-label="Đơn đặt">—</td>' +
                    (offKg > 0 ? '<td data-label="Khối lượng"><b>' + wt(offKg) + ' kg</b></td>' : '<td class="om-pk-empty" data-label="Thực soạn">—</td>') +
                    '<td data-label="Chung kiện">' + (it.kien_group != null ? it.kien_group : '') + '</td>' +
                    '<td data-label="Chênh lệch"><span class="om-pk-notin">không vào đơn</span></td>' +
                    '</tr>';
            }
            var d = Number(it.qty_actual) - Number(it.qty_order);
            var dCell = it.added_by_staff
                ? '<span class="om-pk-add">kho thêm</span>'
                : (Math.abs(d) < 0.0001 ? '<span class="om-pk-same">—</span>'
                    : '<span class="om-pk-diff">' + (d > 0 ? '+' : '') + wt(d) + '</span>');
            return '<tr>' + no +
                '<td class="text-left">' + esc(it.product_name) +
                    (it.picked ? ' <i class="fa-solid fa-circle-check om-pk-ok" title="Kho đã tích bốc đủ"></i>' : '') + '</td>' +
                '<td data-label="Đơn đặt">' + (it.added_by_staff ? '—' : esc(it.order_kien || wt(it.qty_order))) + '</td>' +
                '<td data-label="Thực soạn"><b>' + esc(it.kien_text || wt(it.qty_actual)) + '</b></td>' +
                '<td data-label="Chung kiện">' + (it.kien_group != null ? it.kien_group : '') + '</td>' +
                '<td data-label="Chênh lệch">' + dCell + '</td>' +
                '</tr>';
        }).join('') || '<tr><td colspan="6" class="text-center">Phiếu không còn dòng nào.</td></tr>');

        var groups = (s.summary && s.summary.groups) || [];
        var kmap = s.kien_map || {};
        $('#om-picking-kien').html(groups.length
            ? '<b>Đóng chung kiện:</b> ' + groups.slice().sort(function (a, b) { return a - b; })
                .map(function (g) { return 'Kiện (' + g + ') = ' + esc(kmap[String(g)] || '?'); }).join(' · ')
            : '');

        if (!gone.length) $('#om-picking-removed').hide();
        else {
            $('#om-picking-removed').show();
            $('#om-picking-removed-list').html(gone.map(function (it) {
                return '<button type="button" class="om-pk-restore" data-item-id="' + it.id + '">' +
                    '<i class="fa-solid fa-rotate-left"></i> ' + esc(it.product_name) + '</button>';
            }).join(''));
        }

        var sum = s.summary || {};
        // 2 phần: nhãn "Số kiện dự kiến" (CSS: máy tính nối cùng dòng, điện thoại tách thành 2 dòng) + giá trị.
        $('#om-picking-sum-val').text((sum.text || '—') + (sum.weight ? ' · ' + wt(sum.weight) + ' kg' : ''));
    }

    // Cho lại 1 dòng nhân viên đã gỡ vào phiếu (dùng chung endpoint của module Kho).
    $(document).on('click', '.om-pk-restore', function () {
        var id = Number($(this).data('item-id')) || 0;
        if (!id) return;
        $.post('?mod=warehouse&controllers=warehouse&action=set_item_removed',
            { item_id: id, removed: '' }, function (res) {
                if (!res || !res.ok) { alert((res && res.msg) || 'Không phục hồi được.'); return; }
                pickingSlip = res.slip;
                renderPicking();
            }, 'json').fail(function () { alert('Lỗi mạng/Server.'); });
    });

    $(document).on('click', '#om-picking-sync', function () {
        if (!pickingSlip) return;
        if (!confirm('Lấy số nhân viên kho đã soạn ghi đè lên đơn hàng gốc? Số cũ của đơn sẽ mất.')) return;
        var $btn = $(this).prop('disabled', true);
        $.post(BASE + 'sync_picking_slip', { slip_id: pickingSlip.id }, function (res) {
            $btn.prop('disabled', false);
            if (!res || !res.ok) { alert((res && res.msg) || 'Không cập nhật được.'); return; }
            alert('Đã cập nhật đơn hàng: ' + res.lines + ' dòng, ' + wt(res.weight) + ' kg.');
            location.reload();
        }, 'json').fail(function () { $btn.prop('disabled', false); alert('Lỗi mạng/Server.'); });
    });

    /* Ảnh của hàng ngoài luồng: mở KHUNG XEM ẢNH chồng lên modal Phiếu soạn (PhotoTools.gallery: máy tính lăn chuột phóng/thu, nắm kéo,
       xoay trái/phải, tải xuống, Esc đóng — Esc chỉ đóng khung ảnh, modal phía sau vẫn mở) thay vì bật tab trình duyệt mới.
       Thiếu thư viện thì không chặn gì: liên kết <a target=_blank> mở tab như cũ. */
    $(document).on('click', '#om-picking-modal .om-pk-ph', function (e) {
        var P = window.PhotoTools;
        if (!P || !P.gallery || !pickingSlip) return;
        var id = Number($(this).data('item-id')) || 0;
        var it = (pickingSlip.items || []).filter(function (x) { return Number(x.id) === id; })[0];
        var files = ((it && it.photos) || []).map(function (p) { return { url: p.url, is_image: true, name: '' }; });
        if (!files.length) return;
        e.preventDefault();
        P.gallery(files, Number($(this).data('i')) || 0);
    });

    // × (máy tính) và mũi tên back (điện thoại) cùng đóng về danh sách đơn.
    $(document).on('click', '#om-picking-close, #om-picking-back', closePickingModal);
    $(document).on('click', '#om-picking-modal', function (e) {
        if (e.target === this) closePickingModal();
    });

    /* =====================================================================
     *  PHẢN HỒI GHI CHÚ CỦA CHI NHÁNH (2/12/2026) — thả emoji + nút "Phản hồi"
     * ---------------------------------------------------------------------
     *  Chỉ có ở card đơn CÓ ghi chú của chi nhánh và có người đặt (PHP chỉ in khối .om-fb cho đơn đó).
     *  - Thanh emoji: bấm 1 emoji = thả; bấm lại đúng emoji đó = bỏ; bấm emoji khác = đổi (mỗi người 1 emoji / đơn).
     *  - "Phản hồi": mở khung soạn ngay trong card, gửi xong tin hiện dưới ghi chú; chi nhánh nhận chuông + thấy ở
     *    "Lịch sử đặt hàng của tôi". Ctrl+Enter gửi nhanh.
     *  Dữ liệu (emoji được phép, tên người, giờ…) do máy chủ cấp qua JSON (data-fb / phản hồi AJAX) — JS không giữ danh sách emoji
     *  riêng để khỏi lệch với danh sách máy chủ chấp nhận.
     * ===================================================================== */
    function fbRender($fb, d) {
        d = d || {};
        var bar = '<div class="om-fb-emojis">' + (d.emojis || []).map(function (x) {
            return '<button type="button" class="om-fb-emo' + (x.mine ? ' is-mine' : '') + '" data-emo="' + esc(x.e) + '"' +
                (x.n ? ' title="' + esc((x.who || []).join(', ')) + '"' : ' title="Thả cảm xúc"') + '>' +
                esc(x.e) + (x.n ? '<i>' + x.n + '</i>' : '') + '</button>';
        }).join('') + '</div>' +
        '<button type="button" class="om-fb-reply-btn"><i class="fa-regular fa-comment-dots"></i> Phản hồi</button>';
        $fb.find('.om-fb-bar').html(bar);
        $fb.find('.om-fb-thread').html((d.replies || []).map(function (r) {
            // Luồng 2 chiều: tin của CHI NHÁNH (trả lời lại) có nhãn + nền riêng; tin của nhà máy giữ như cũ.
            var branch = r.side === 'branch';
            return '<div class="om-fb-msg' + (r.mine ? ' is-mine' : '') + (branch ? ' is-branch' : '') + '"><div class="om-fb-msg-top"><b>' + (branch ? 'Chi nhánh · ' : '') + esc(r.name) + '</b><time>' + esc(r.at) + '</time></div>' +
                '<div class="om-fb-msg-text">' + esc(r.text) + '</div></div>';
        }).join('')).prop('hidden', !(d.replies || []).length);
    }
    function fbInit() {
        $('.om-fb').each(function () {
            var $fb = $(this);
            if ($fb.data('fbInit')) return;
            $fb.data('fbInit', 1);
            $fb.html(
                '<div class="om-fb-bar"></div>' +
                '<div class="om-fb-thread" hidden></div>' +
                '<div class="om-fb-form" hidden>' +
                    '<textarea class="om-fb-text" rows="2" maxlength="1000" placeholder="Viết phản hồi gửi chi nhánh…"></textarea>' +
                    '<div class="om-fb-form-act">' +
                        '<button type="button" class="om-btn om-btn-ghost om-btn-sm om-fb-cancel">Hủy</button>' +
                        '<button type="button" class="om-btn om-btn-primary om-btn-sm om-fb-send"><i class="fa-solid fa-paper-plane"></i> Gửi</button>' +
                    '</div>' +
                '</div>'
            );
            var d = $fb.data('fb');                   // jQuery tự parse JSON ở thuộc tính data-fb
            fbRender($fb, (d && typeof d === 'object') ? d : {});
        });
    }
    fbInit();

    function fbPost(action, $fb, fields, done) {
        fields.order_id = $fb.data('order-id');
        $fb.addClass('is-busy');
        $.post(BASE + action, fields, function (res) {
            $fb.removeClass('is-busy');
            if (!res || !res.ok) { alert((res && res.msg) || 'Không gửi được.'); return; }
            fbRender($fb, res.fb);
            if (done) done(res);
        }, 'json').fail(function () { $fb.removeClass('is-busy'); alert('Lỗi mạng/Server.'); });
    }

    $(document).on('click', '.om-fb-emo', function () {
        var $fb = $(this).closest('.om-fb');
        if ($fb.hasClass('is-busy')) return;
        fbPost('note_feedback_react', $fb, { emoji: String($(this).data('emo')) });
    });
    $(document).on('click', '.om-fb-reply-btn', function () {
        var $form = $(this).closest('.om-fb').find('.om-fb-form');
        $form.prop('hidden', !$form.prop('hidden'));
        if (!$form.prop('hidden')) $form.find('.om-fb-text').trigger('focus');
    });
    $(document).on('click', '.om-fb-cancel', function () {
        $(this).closest('.om-fb-form').prop('hidden', true).find('.om-fb-text').val('');
    });
    function fbSend($fb) {
        if ($fb.hasClass('is-busy')) return;
        var $t = $fb.find('.om-fb-text');
        var text = String($t.val() || '').trim();
        if (!text) { omToast('Hãy nhập nội dung phản hồi.', 'warn'); $t.trigger('focus'); return; }
        fbPost('note_feedback_reply', $fb, { text: text }, function () {
            $t.val('');
            $fb.find('.om-fb-form').prop('hidden', true);
            omToast('Đã gửi phản hồi cho chi nhánh.');
        });
    }
    $(document).on('click', '.om-fb-send', function () { fbSend($(this).closest('.om-fb')); });
    $(document).on('keydown', '.om-fb-text', function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fbSend($(this).closest('.om-fb')); }
    });

})(jQuery);
