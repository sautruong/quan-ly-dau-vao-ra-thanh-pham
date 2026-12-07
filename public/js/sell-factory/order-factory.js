/*
 * order-factory.js (V2)
 * - Lưới tồn theo nhóm + search tức thì.
 * - Giỏ hàng dạng modal (FAB góc phải + badge).
 * - Cá nhân hóa: ghi nhớ chi nhánh, ghi chú đơn, "Trước đó" / "Đặt lại".
 */
(function ($) {
    'use strict';

    var BASE = '?mod=sell_factory&controllers=sell_factory&action=';

    /* --------------------------- Helpers --------------------------- */
    function fmtMoney(n) {
        n = Number(n) || 0;
        return n.toLocaleString('vi-VN', { maximumFractionDigits: 0 });
    }
    function fmtWeight(n) {
        n = Number(n) || 0;
        return n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
    }
    function openModal(id) { $('#' + id).fadeIn(120); }
    function closeModal(id) { $('#' + id).fadeOut(120); }

    $(document).on('click', '.modal-close', function () { closeModal($(this).data('close')); });
    $(document).on('click', '.modal-mask', function (e) { if (e.target === this) $(this).fadeOut(120); });

    /* --------------------------- View "Đơn hiện tại" ---------------------------
     * Không còn là modal: #of-order-view phủ vùng nội dung (khung .app-ov-* của app_shell.css),
     * nút × trả về view "Tồn thành phẩm nhà máy". body.app-ov-open khoá cuộn trang nền (view này
     * cho cuộn body — xem cuối order-factory.css). */
    function openOrderView() {
        $('body').addClass('app-ov-open');
        $('#of-order-view').fadeIn(120);
        if (typeof applyColVisibility === 'function') applyColVisibility();
    }
    function closeOrderView() {
        $('#brand-suggest, #goods-suggest').hide();
        $('#of-order-view').fadeOut(120, function () { $('body').removeClass('app-ov-open'); });
    }
    $(document).on('click', '#of-order-close', closeOrderView);
    // Mục menu "Đặt hàng nhà máy" (action order_place): máy chủ đã dựng view ở trạng thái MỞ (data-open="1" + body.app-ov-open) nên chỉ cần
    // áp trạng thái ẩn/hiện cột cá nhân hóa như khi mở từ giỏ. Đóng bằng × vẫn là closeOrderView() như mọi lần, đơn đang soạn giữ nguyên.
    $(function () {
        if ($('#of-order-view').attr('data-open') === '1' && typeof applyColVisibility === 'function') applyColVisibility();
    });

    /* --------------------------- Chế độ SỬA ĐƠN (order_history) ---------------------------
     * Panel là cùng một markup (_order_panel.php); ở order_history nó mang data-mode="edit":
     * mở từ nút "Chỉnh sửa" của 1 dòng lịch sử, chân view là "Lưu thay đổi" thay vì "Gửi nhà máy".
     * window.ofEditingOrderId để khối realtime của order_history biết đừng vẽ đè dòng đang sửa. */
    function panelIsEdit() { return $('#of-order-view').attr('data-mode') === 'edit'; }

    $(document).on('click', '.ofh-edit', function (e) {
        e.preventDefault();
        var id = $(this).data('id');
        $.getJSON(BASE + 'history_detail', { id: id }, function (res) {
            if (!res.ok || !res.data) { alert('Không tải được đơn hàng.'); return; }
            var d = res.data;
            if (Number(d.picked) === 1 || Number(d.locked) === 1) {
                alert('Đơn đã bị khóa hoặc đã bốc, không thể sửa.');
                return;
            }
            window.ofEditingOrderId = d.id;
            loadHistoryIntoForm(d);
            $('#of-order-title').text('Chỉnh sửa đơn hàng');
            openOrderView();
            setTimeout(runInventoryCheck, 400);   // báo ngay SP nào vượt tồn nhà máy
        }).fail(function () { alert('Lỗi mạng/Server.'); });
    });

    $(document).on('click', '#btn-save-edit', function () {
        var payload = collectOrderPayload();
        if (!payload.items.length) { alert('Đơn phải có ít nhất 1 sản phẩm.'); return; }
        if (!window.ofEditingOrderId) { alert('Không xác định được đơn đang sửa.'); return; }
        if (recentPending) { commitSuggestInput($('#order-table .qt-input.is-suggested')); setRecentButtons(false); }
        var $btn = $(this).prop('disabled', true);
        $.ajax({
            url: BASE + 'update_order', method: 'POST', contentType: 'application/json',
            data: JSON.stringify({
                id: window.ofEditingOrderId, items: payload.items,
                weight_total: payload.weight_total, value_total: payload.value_total,
                note: payload.note || ''
            }), dataType: 'json'
        }).done(function (res) {
            if (res && res.ok) { alert('Đã lưu và gửi thông báo cho nhà máy.'); location.reload(); }
            else { alert((res && res.msg) || 'Không lưu được.'); $btn.prop('disabled', false); }
        }).fail(function () { alert('Lỗi mạng/Server.'); $btn.prop('disabled', false); });
    });

    /* --------------------------- Cart badge --------------------------- */
    function updateCartCount() {
        var n = $('#order-table tbody tr').length;
        $('#of-cart-count').text(n);
        $('#of-cart-cur-count').text(n);
    }
    // Hover xổ dropdown (CSS). Click "Đơn hàng hiện tại" -> mở view đơn.
    $(document).on('click', '#of-cart-current', openOrderView);

    /* --------------------------- Search lọc tức thì --------------------------- */
    // Bỏ dấu tiếng Việt để tìm không phụ thuộc dấu ("hong tra" khớp "Hồng Trà").
    function noAccent(s) {
        return String(s || '')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd').replace(/Đ/g, 'D')
            .toLowerCase();
    }
    function escHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    /** Trong phạm vi này còn dòng nào ĐANG HIỆN (chưa bị bộ lọc ẩn) không? Đọc style.display của chính dòng, KHÔNG dùng :visible:
     *  dòng nằm trong nhóm/khối đang bị ẩn luôn "không visible" nên nhóm đó không bao giờ hiện lại khi từ khoá nới rộng
     *  (tìm nối tiếp sang nhóm khác mà không xoá từ khoá cũ, hoặc Backspace) -> chỉ còn mỗi khối "Đang hết / tồn âm" của máy chủ. */
    function anyShown($scope, sel) {
        var found = false;
        $scope.find(sel).each(function () { if (this.style.display !== 'none') { found = true; return false; } });
        return found;
    }
    var outStockTimer = null, lastShownInStock = 0;
    $(document).on('input', '#of-search-input', function () {
        // Lưới tồn lọc không phụ thuộc dấu; out-of-stock dùng keyword gốc cho LIKE phía server.
        var raw = String($(this).val() || '').trim();
        var kw = noAccent(raw);
        var shown = 0, total = 0;
        $('#of-inventory .of-block .of-prod').each(function () {
            total++;
            var hay = noAccent($(this).attr('data-search'));
            var ok = kw === '' || hay.indexOf(kw) !== -1;
            $(this).toggle(ok);
            if (ok) shown++;
        });
        // Ẩn nhóm/cột rỗng khi đang lọc.
        $('.of-group-col').each(function () {
            $(this).toggle(kw === '' || anyShown($(this), '.of-prod'));
        });
        $('.of-block').each(function () {
            $(this).toggle(kw === '' || anyShown($(this), '.of-prod'));
        });
        lastShownInStock = shown;
        $('#of-result-info').text(kw === '' ? '' : (shown + ' sản phẩm'));
        searchOutOfStock(raw, shown);
    });

    /** Nhãn tình trạng tồn của SP không còn tồn dương: "Tồn âm: -2 Gói" (qt_fgi < 0) hoặc "Đang hết" (qt_fgi = 0). */
    function outTagHtml(p, baseClass) {
        var q = parseInt(p.qt_fgi, 10) || 0;
        var neg = q < 0;
        return '<span class="' + baseClass + ' of-out-tag' + (neg ? ' of-out-neg' : '') + '">'
             + (neg ? 'Tồn âm: ' + q + (p.unit ? ' ' + escHtml(p.unit) : '') : 'Đang hết')
             + '</span>';
    }

    /* --- SP đang hết / tồn âm: chỉ hiện khi search, bấm vào vẫn thêm vào giỏ được --- */
    function searchOutOfStock(rawKw, shown) {
        clearTimeout(outStockTimer);
        var $box = $('#of-out-stock');
        if (!rawKw) { $box.empty().hide(); $('#of-empty-search').hide(); return; }
        $('#of-empty-search').toggle(shown === 0); // tạm; callback dưới sẽ chỉnh lại
        outStockTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_out_of_stock', { keyword: rawKw }, function (res) {
                var rows = (res && res.ok && res.data) ? res.data : [];
                if (!rows.length) {
                    $box.empty().hide();
                    $('#of-empty-search').toggle(lastShownInStock === 0);
                    return;
                }
                var html = '<div class="of-out-head"><i class="fa-solid fa-box-open"></i> Sản phẩm đang hết / tồn âm:</div>'
                         + '<div class="of-out-list">';
                $.each(rows, function (i, p) {
                    html += '<div class="of-prod of-prod-out product-item btn-order-product" data-product-id="' + p.product_id + '" title="Thêm vào giỏ hàng">'
                          + '<span class="of-prod-name">' + escHtml(p.product_name) + '</span>'
                          + '<span class="of-prod-lead"></span>'
                          + outTagHtml(p, 'of-prod-inv')
                          + '</div>';
                });
                html += '</div>';
                $box.html(html).show();
                $('#of-empty-search').hide(); // có gợi ý SP đang hết -> không báo "không có SP"
            }).fail(function () { $box.empty().hide(); });
        }, 300);
    }

    /* --------------------------- Autocomplete: Chi nhánh --------------------------- */
    var brandTimer = null;
    $(document).on('input', '#brand', function () {
        clearTimeout(brandTimer);
        var kw = String($(this).val() || '').trim();
        $('#brand_id').val('');
        if (kw.length === 0) { $('#brand-suggest').empty().hide(); return; }
        brandTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_customer', { keyword: kw }, function (res) {
                if (!res.ok) return;
                var html = '';
                $.each(res.data, function (i, c) {
                    html += '<li data-id="' + c.id + '" data-name="' + escHtml(c.name) + '" data-short="' + escHtml(c.short_name || '') + '">'
                          + escHtml(c.name) + (c.short_name ? ' <span class="muted">(' + escHtml(c.short_name) + ')</span>' : '')
                          + '</li>';
                });
                $('#brand-suggest').html(html).toggle(html !== '');
            });
        }, 250);
    });
    $(document).on('click', '#brand-suggest li', function () {
        var name = $(this).data('name'), id = $(this).data('id');
        var short = String($(this).data('short') || '').trim();
        // Ô chi nhánh hiển thị TÊN VIẾT TẮT (PLHCM, PLDN…); tên đầy đủ giữ ở #brand_full để gửi server.
        $('#brand').val(short !== '' ? short : name);
        $('#brand_full').val(name);
        $('#brand_id').val(id);
        $('#brand-suggest').empty().hide();
        rememberBranch();
    });
    // Ghi nhớ chi nhánh (nhập 1 lần dùng nhiều lần).
    function rememberBranch() {
        $.post(BASE + 'set_branch', {
            customer_id: $('#brand_id').val() || '',
            customer_name: branchFullName()
        });
    }
    $(document).on('change', '#brand', rememberBranch);

    /** Tên đầy đủ của chi nhánh (gửi lên server); chưa chọn từ gợi ý thì lấy đúng chữ user gõ. */
    function branchFullName() {
        return String($('#brand_full').val() || $('#brand').val() || '').trim();
    }
    /** Tên hiển thị cho khách xem (hoá đơn Zalo/chat): ưu tiên tên viết tắt đang hiện trong ô. */
    function branchLabel() {
        return String($('#brand').val() || '').trim();
    }

    /* --------------------------- Nút × xóa nhanh từ khóa trong ô tìm --------------------------- */
    $(document).on('click', '.of-input-clear', function () {
        var $inp = $('#' + $(this).data('clear'));
        $inp.val('').trigger('input').focus();
    });

    /* --------------------------- Autocomplete: Sản phẩm --------------------------- */
    var goodsTimer = null, goodsIdx = -1;
    $(document).on('input', '#search-goods', function () {
        clearTimeout(goodsTimer);
        var kw = String($(this).val() || '').trim();
        if (kw.length === 0) { $('#goods-suggest').empty().hide(); goodsIdx = -1; return; }
        goodsTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_product', { keyword: kw }, function (res) {
                if (!res.ok) return;
                var html = '';
                $.each(res.data, function (i, p) {
                    var tag = p.type === 'material' ? ' · NVL' : '';
                    html += '<li data-type="' + p.type + '" data-id="' + p.ref_id + '">'
                          + escHtml(p.name) + ' <span class="muted">(' + escHtml(p.unit || '') + tag + ')</span>'
                          + '</li>';
                });
                goodsIdx = -1;
                $('#goods-suggest').html(html).toggle(html !== '');
            });
        }, 250);
    });

    // Mũi tên lên/xuống chọn, Tab/Enter xác nhận, Esc đóng (cùng mẫu với các ô tìm khác trong app).
    $(document).on('keydown', '#search-goods', function (e) {
        var $items = $('#goods-suggest li');
        if (!$items.length || $('#goods-suggest').is(':hidden')) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault(); goodsIdx = (goodsIdx + 1) % $items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault(); goodsIdx = (goodsIdx - 1 + $items.length) % $items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            chooseGoods($items.eq(goodsIdx >= 0 ? goodsIdx : 0));
            return;
        } else if (e.key === 'Escape') {
            $('#goods-suggest').hide(); return;
        } else { return; }
        $items.removeClass('active');
        $items.eq(goodsIdx).addClass('active')[0].scrollIntoView({ block: 'nearest' });
    });

    function chooseGoods($li) {
        if (!$li || !$li.length) return;
        var type = $li.data('type'), id = $li.data('id');
        $('#search-goods').val('').focus();
        $('#goods-suggest').empty().hide();
        goodsIdx = -1;
        if (type === 'material') addMaterialToOrder(id);
        else addProductToOrder(id);
    }
    $(document).on('click', '#goods-suggest li', function () { chooseGoods($(this)); });

    /* --------------------------- Click sản phẩm trên lưới tồn = thêm vào giỏ --------------------------- */
    $(document).on('click', '.btn-order-product', function () {
        var pid = $(this).closest('.product-item').data('product-id');
        addProductToOrder(pid); // chỉ ghi vào giỏ, KHÔNG mở modal -> user thêm nhiều lượt.
        // Phản hồi nhẹ: nháy badge giỏ hàng.
        $('#of-cart-btn').addClass('of-cart-bump');
        setTimeout(function () { $('#of-cart-btn').removeClass('of-cart-bump'); }, 300);
    });

    /* --------------------------- Xem info: click tên SP trong bảng đơn (tbody) --------------------------- */
    function showProductInfo(pid) {
        $.getJSON(BASE + 'product_detail', { product_id: pid }, function (res) {
            if (!res.ok || !res.data) return;
            var d = res.data;
            $('#m-info-image').attr('src', d.image_url || '');
            $('#m-info-name').text(d.product_name || '');
            $('#m-info-unit').text(d.unit || '');
            $('#m-info-qty').text((d.quantity != null ? d.quantity : 0) + ' ' + (d.unit || ''));
            $('#m-info-inner').text(d.inner_packaging_spec || '-');
            $('#m-info-outer').text(d.outer_packaging_spec || '-');
            $('#m-info-price').text(d.system_price != null ? fmtMoney(d.system_price) + ' đ' : '-');
            openModal('modal-info');
        });
    }
    $(document).on('click', '#order-table tbody td.text-left', function () {
        var pid = $(this).closest('tr').data('product-id');
        if (pid) showProductInfo(pid); // chỉ SP (NVL không có info quy cách).
    });

    /* --------------------------- Thêm dòng vào đơn --------------------------- */
    function addProductToOrder(pid) {
        var $exist = $('#order-table tbody tr[data-product-id="' + pid + '"]');
        if ($exist.length) { $exist.find('.qt-input').focus(); return; }
        $.getJSON(BASE + 'product_order_info', { product_id: pid }, function (res) {
            if (!res.ok || !res.data) return;
            appendOrderRow(res.data, false);
        });
    }
    function addMaterialToOrder(mid) {
        var $exist = $('#order-table tbody tr[data-material-id="' + mid + '"]');
        if ($exist.length) { $exist.find('.qt-input').focus(); return; }
        $.getJSON(BASE + 'material_order_info', { material_id: mid }, function (res) {
            if (!res.ok || !res.data) return;
            appendOrderRow(res.data, true);
        });
    }
    /* Ảnh tròn 18px cạnh tên SP. NVL và SP chưa có ảnh dùng ô tròn xám có icon để cột tên
       vẫn thẳng hàng (ảnh thật lấy từ products.image_url, server đã ghép sẵn đường dẫn). */
    function thumbHtml(src) {
        return src
            ? '<img class="of-row-thumb" src="' + escHtml(src) + '" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=&quot;of-row-thumb is-empty&quot;><i class=&quot;fa-solid fa-image&quot;></i></span>\'">'
            : '<span class="of-row-thumb is-empty"><i class="fa-solid fa-image"></i></span>';
    }

    function appendOrderRow(d, isMaterial, qtyVal, lineWeight) {
        var idAttr = isMaterial
            ? 'data-material-id="' + (d.material_id != null ? d.material_id : d.product_id) + '"'
            : 'data-product-id="' + d.product_id + '"';
        var nameSuffix = isMaterial ? ' <span class="muted">(NVL)</span>' : '';
        var thumb = thumbHtml(isMaterial ? '' : (d.image_url || ''));
        var stock = Number(d.stock) || 0;
        // Ô số lượng: type=text + inputmode để KHÔNG có mũi tên tăng/giảm của input[number].
        var tr = '<tr ' + idAttr
               + ' data-weight-kg="' + d.weight_kg + '"'
               + ' data-system-price="' + d.system_price + '"'
               + ' data-stock="' + stock + '">'
               + '<td class="of-col-idx"></td>'   // số thứ tự dòng: renumberOrderRows() điền
               + '<td class="text-left">' + thumb + '<span class="of-row-name">' + escHtml(d.product_name) + nameSuffix + '</span></td>'
               + '<td class="of-col-unit">' + escHtml(d.unit || '') + '</td>'
               + '<td><input type="text" inputmode="decimal" class="qt-input" value="' + (qtyVal != null ? qtyVal : '') + '"></td>'
               + '<td class="td-weight of-col-weight">' + (lineWeight != null ? fmtWeight(lineWeight) : '0') + '</td>'
               + '<td class="td-stock of-col-stock" title="' + escHtml(d.stock_text || '') + '">' + fmtWeight(stock) + '</td>'
               + '<td class="text-center"><button type="button" class="btn-remove-row" title="Xóa dòng" aria-label="Xóa dòng"><i class="fa-solid fa-trash-can"></i></button></td>'
               + '</tr>';
        var $tr = $(tr);
        $('#order-table tbody').append($tr);
        renumberOrderRows();
        applyColVisibility($tr);
        markOverStock($tr);
        recalcTotal();
        updateCartCount();
        return $tr;
    }

    /** Cột # (số thứ tự dòng): đánh lại theo thứ tự hiện tại mỗi khi thêm / xóa dòng. */
    function renumberOrderRows() {
        $('#order-table tbody tr').each(function (i) { $(this).find('td.of-col-idx').text(i + 1); });
    }

    /** SL đặt vượt tồn nhà máy -> tô đỏ số để user chú ý (không chặn đặt). */
    function markOverStock($tr) {
        var qty = parseFloat($tr.find('.qt-input').val()) || 0;
        var stock = parseFloat($tr.attr('data-stock'));
        var over = !isNaN(stock) && qty > stock;
        $tr.toggleClass('is-over-stock', over);
        $tr.find('.qt-input').toggleClass('is-over', over);
    }

    /* --------------------------- Tính tổng --------------------------- */
    $(document).on('input', '.qt-input', function () {
        var $tr = $(this).closest('tr');
        var qty = parseFloat($(this).val()) || 0;
        var wkg = parseFloat($tr.data('weight-kg')) || 0;
        $tr.find('.td-weight').text(fmtWeight(qty * wkg));
        markOverStock($tr);
        recalcTotal();
    });
    // Bấm ĐÚP vào ô cột "Số lượng đặt" (cả khoảng trống quanh ô nhập — ô nhập chỉ ~70px, ô bảng rộng hơn nhiều)
    // -> con trỏ vào ô nhập + BÔI ĐEN con số để gõ đè ngay. Dùng chung cho Đơn hiện tại (order_factory) và Chỉnh sửa đơn (order_history).
    $(document).on('dblclick', '#order-table tbody td', function () {
        var inp = $(this).children('.qt-input')[0];
        if (!inp || inp.disabled || inp.readOnly) return;
        inp.focus();
        inp.select();
    });
    // Xóa dòng: mờ + thu lại rồi mới gỡ khỏi DOM (đỡ giật so với biến mất đột ngột).
    $(document).on('click', '.btn-remove-row', function () {
        var $tr = $(this).closest('tr');
        if ($tr.hasClass('is-vanishing')) return;
        $tr.addClass('is-vanishing');
        setTimeout(function () {
            $tr.remove();
            renumberOrderRows();
            recalcTotal();
            updateCartCount();
            scheduleInvCheck();
            // Xóa hết dòng đang mang số tạm -> thu cặp "Đồng ý / Hủy" về lại 1 nút.
            if (recentPending && !$('#order-table .qt-input.is-suggested').length) setRecentButtons(false);
        }, 260);
    });
    function recalcTotal() {
        var wTotal = 0, vTotal = 0;
        $('#order-table tbody tr').each(function () {
            var $tr = $(this);
            var qty = parseFloat($tr.find('.qt-input').val()) || 0;
            var wkg = parseFloat($tr.data('weight-kg')) || 0;
            var price = parseFloat($tr.data('system-price')) || 0;
            wTotal += qty * wkg;
            vTotal += qty * price;
        });
        $('#weight-total-result').text(fmtWeight(wTotal) + ' kg');
        $('#value-total-result').text(fmtMoney(vTotal) + ' đ');
    }

    /* =================================================================================
       KHỐI TỒN KHO NHÀ MÁY (cột trái của view "Đơn hiện tại")
       ---------------------------------------------------------------------------------
       Danh sách dọc theo nhóm, lọc tức thì không dấu. Bấm 1 dòng = thêm thẳng vào đơn bên
       phải, kèm icon bay từ dòng tồn sang dòng vừa thêm + dòng đó chớp sáng, để khách đang
       xem đơn đặt thêm hàng mà không phải đóng view ra lưới tồn.
       ================================================================================= */
    var stockOutTimer = null, stockShown = 0;
    $(document).on('input', '#of-stock-search', function () {
        var raw = String($(this).val() || '').trim();
        var kw = noAccent(raw);
        var shown = 0;
        // Khối "đang hết / tồn âm" (#of-ov-stock-out) KHÔNG nằm trong phép lọc client này — nó do server trả theo từ khoá.
        $('#of-ov-stock-list .of-stock-row:not(.of-stock-row-out)').each(function () {
            var ok = kw === '' || noAccent($(this).attr('data-search')).indexOf(kw) !== -1;
            $(this).toggle(ok);
            if (ok) shown++;
        });
        $('#of-ov-stock-list .of-stock-group:not(#of-ov-stock-out)').each(function () {
            $(this).toggle(kw === '' || anyShown($(this), '.of-stock-row:not(.of-stock-row-out)'));
        });
        stockShown = shown;
        // Có từ khoá: chờ kết quả SP đang hết / tồn âm rồi mới quyết định hiện "Không có sản phẩm phù hợp".
        $('#of-stock-empty').prop('hidden', raw !== '' || shown !== 0);
        searchStockOut(raw);
        stkSync(true);       // danh sách vừa đổi -> tô lại dòng đầu (điều khiển bằng bàn phím, xem khối bên dưới)
    });

    /* Gõ từ khoá ở cột trái -> xổ thêm SP "Đang hết" + SP "Tồn âm" khớp từ khoá (lưới tồn chỉ có SP tồn > 0),
       để khách vẫn bấm đặt được. Dùng chung API search_out_of_stock với ô tìm ở lưới chính. */
    function searchStockOut(raw) {
        clearTimeout(stockOutTimer);
        var $box = $('#of-ov-stock-out');
        if (!raw) { stkOutSince = 0; $box.removeClass('is-pending').empty().hide(); return; }
        // Đang chờ kết quả của từ khoá MỚI: các dòng còn nằm trong khối này là của từ khoá cũ -> bàn phím bỏ qua chúng (is-pending).
        stkOutSince = Date.now();
        $box.addClass('is-pending');
        stockOutTimer = setTimeout(function () {
            $.getJSON(BASE + 'search_out_of_stock', { keyword: raw }, function (res) {
                // User đã gõ tiếp / xoá từ khoá trong lúc chờ -> bỏ kết quả cũ.
                if (String($('#of-stock-search').val() || '').trim() !== raw) return;
                stkOutSince = 0; $box.removeClass('is-pending');
                var rows = (res && res.ok && res.data) ? res.data : [];
                if (!rows.length) {
                    $box.empty().hide();
                    $('#of-stock-empty').prop('hidden', stockShown !== 0);
                    stkSync(false);
                    return;
                }
                var html = '<div class="of-stock-group-title"><i class="fa-solid fa-box-open"></i> Đang hết / tồn âm</div>';
                $.each(rows, function (i, p) {
                    var nm = escHtml(p.product_name);
                    var neg = (parseInt(p.qt_fgi, 10) || 0) < 0;
                    html += '<div class="of-stock-row of-stock-row-out" data-product-id="' + p.product_id + '"'
                          + ' data-step="' + (parseInt(p.qt_ops, 10) || 0) + '"'     // quy cách bao bì ngoài (BBN) — bước nhảy của công tắc "Đặt theo bao/thùng"
                          + ' title="' + nm + ' — ' + (neg ? 'tồn âm' : 'đang hết') + ' (bấm để thêm vào đơn)">'
                          + '<span class="of-stock-name">' + nm + '</span>'
                          + '<span class="of-stock-lead"></span>'
                          + outTagHtml(p, 'of-stock-inv')
                          + '</div>';
                });
                $box.html(html).show();
                $('#of-stock-empty').prop('hidden', true);   // có SP gợi ý -> không báo "không có SP"
                stkSync(false);      // nhóm này đến sau: giữ dòng đang tô; chưa có dòng nào (cột trái trống) thì tô dòng đầu của nhóm này
            }).fail(function () {
                if (String($('#of-stock-search').val() || '').trim() !== raw) return;
                stkOutSince = 0; $box.removeClass('is-pending');
                $box.empty().hide();
                $('#of-stock-empty').prop('hidden', stockShown !== 0);
                stkSync(false);
            });
        }, 300);
    }

    /* ---- Điều khiển bằng BÀN PHÍM ở ô tìm cột trái ("Tìm sản phẩm trong kho...") — 4/12/2026 ----
       ↑ ↓ chọn dòng · Enter hoặc Tab thêm dòng đang tô vào đơn · thêm xong BÔI ĐEN lại từ khoá để gõ tiếp từ khoá khác.
       - Có từ khoá mà chưa bấm mũi tên: dòng đầu tiên đang hiện được tô sẵn (Enter/Tab thêm luôn dòng đó). Từ khoá trống: Enter/Tab
         không làm gì (Tab đi tiếp như thường) cho tới khi bấm mũi tên.
       - Con trỏ ở lại ô tìm (không nhảy sang ô Số lượng), danh sách giữ nguyên kết quả lọc để thêm tiếp dòng kế; SP đã có trong đơn
         thì chỉ chớp dòng đó.
       - Khối "Đang hết / tồn âm" tải chậm hơn danh sách tồn: lúc còn chờ (class is-pending) các dòng cũ trong khối đó bị bỏ qua; chưa có dòng
         nào thì Tab/Enter bị giữ lại tối đa 2,5 giây để gõ nhanh không bị Tab văng khỏi ô.
       - Shift/Ctrl/Alt/Meta + phím, giữ phím lặp (repeat) và lúc đang gõ dấu tiếng Việt (IME) không bị bắt. */
    var stkActive = null;                    // {id, out} dòng đang tô
    var stkOutSince = 0;                     // mốc bắt đầu chờ khối "Đang hết / tồn âm" (0 = không chờ)
    function stkRows() { return $('#of-ov-stock-list .of-stock-row:visible').not('#of-ov-stock-out.is-pending .of-stock-row'); }
    function stkKey($r) { return { id: String($r.attr('data-product-id')), out: $r.hasClass('of-stock-row-out') }; }
    function stkPaint(scroll) {
        $('#of-ov-stock-list .of-stock-row').removeClass('is-active');
        if (!stkActive) return;
        var $hit = stkRows().filter(function () { var x = stkKey($(this)); return x.id === stkActive.id && x.out === stkActive.out; }).first();
        if (!$hit.length) { stkActive = null; return; }
        $hit.addClass('is-active');
        if (scroll) { try { $hit[0].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    }
    /** Đồng bộ dòng đang tô sau khi danh sách đổi. reset = true: bỏ dòng cũ (từ khoá mới). Có từ khoá mà chưa tô dòng nào -> tô dòng đầu. */
    function stkSync(reset) {
        if (reset) stkActive = null;
        if (!stkActive && String($('#of-stock-search').val() || '').trim() !== '') {
            var $f = stkRows().first();
            if ($f.length) stkActive = stkKey($f);
        }
        stkPaint(false);
    }
    $(document).on('keydown', '#of-stock-search', function (e) {
        var k = e.key;
        if (k !== 'ArrowDown' && k !== 'ArrowUp' && k !== 'Enter' && k !== 'Tab') return;
        var oe = e.originalEvent || e;       // jQuery không chép isComposing / repeat sang đối tượng sự kiện của nó
        if (oe.isComposing || e.keyCode === 229) return;
        if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        var $rows = stkRows(), kw = String($(this).val() || '').trim();
        if (!$rows.length) {
            if ((k === 'Tab' || k === 'Enter') && kw && stkOutSince && Date.now() - stkOutSince < 2500) e.preventDefault();
            return;
        }
        if (k === 'ArrowDown' || k === 'ArrowUp') {
            e.preventDefault();
            var cur = $rows.index($rows.filter('.is-active').first()), n = $rows.length;
            var next = (k === 'ArrowDown') ? (cur + 1) % n : (cur <= 0 ? n - 1 : cur - 1);
            stkActive = stkKey($rows.eq(next));
            stkPaint(true);
            return;
        }
        // Enter / Tab: thêm dòng đang tô (chưa tô thì dòng đầu tiên — chỉ khi đã có từ khoá).
        var $pick = $rows.filter('.is-active').first();
        if (!$pick.length) { if (!kw) return; $pick = $rows.first(); }
        e.preventDefault();
        if (oe.repeat) return;               // giữ phím Enter/Tab không thêm lặp liên tục
        this.select();                       // bôi đen từ khoá: gõ tiếp là thay luôn bằng từ khoá khác
        addStockRow($pick, true);
    });

    /** Cộng thêm `by` đơn vị vào ô "Số lượng đặt" của 1 dòng (bàn phím: mỗi lần Enter/Tab = +1; ô trống tính là 0). Bắn 'input' để dòng tự tính lại
     *  khối lượng, cảnh báo vượt tồn, tổng và kiểm tồn như khi gõ tay. */
    function bumpOrderQty($tr, by) {
        var $q = $tr.find('.qt-input').first();
        if (!$q.length || !by) return;
        var cur = parseFloat(String($q.val()).replace(',', '.')) || 0;
        $q.val(Math.round((cur + by) * 1e6) / 1e6).trigger('input');
    }
    // pid -> {n, t}: số ĐƠN VỊ dồn thêm (các lần bấm phím sau lần đầu) khi dòng ĐẦU của SP còn chờ máy chủ trả thông tin
    // — bấm nhanh 2-3 lần vẫn ra 1 dòng số lượng 2-3 (hoặc 2-3 bao/thùng), không ra 2-3 dòng.
    var stkPending = {};

    /* ---- Công tắc "Đặt theo bao/thùng" (bước nhảy quy cách bao bì ngoài – BBN), CHỈ có ở màn Đặt hàng nhà máy ----
       Bật: mỗi lần bấm Enter/Tab ở ô tìm kho cộng 1 bao/thùng = data-step của dòng tồn (outer_packaging_specifications.quantity, vd 30 gói/bao
       -> 30, 60, 90…); SP chưa có quy cách (data-step 0) vẫn +1 đơn vị. Tắt (mặc định mỗi lần vào trang) hoặc màn Chỉnh sửa đơn (không có công tắc): +1.
       Chỉ đổi lần bấm PHÍM — bấm chuột / gõ tay không bị ảnh hưởng. */
    function stepOn() { return $('#of-step-toggle').prop('checked') === true; }
    /** Số đơn vị mỗi lần bấm phím trên dòng tồn $src: bước nhảy BBN khi công tắc bật và SP có quy cách, ngược lại 1. */
    function keyStep($src) {
        if (!stepOn()) return 1;
        var s = parseInt($src.attr('data-step'), 10);
        return s > 0 ? s : 1;
    }
    $(document).on('change', '#of-step-toggle', function () {
        $('#of-step').toggleClass('is-on', this.checked);
        // Bấm công tắc bằng chuột xong trả con trỏ về ô tìm kho để gõ/bấm phím tiếp ngay (bấm bằng phím Space thì để nguyên).
        if (stepByPointer) { stepByPointer = false; $('#of-stock-search').trigger('focus'); }
    });
    var stepByPointer = false;
    $(document).on('pointerdown', '#of-step .of-switch, #of-step .of-step-label', function () { stepByPointer = true; });
    $(document).on('click', function () { setTimeout(function () { stepByPointer = false; }, 0); });   // bấm xong mà không gạt được công tắc thì bỏ cờ
    // Chú thích đầy đủ: bấm "i" mở / đóng; bấm ra ngoài hoặc Esc cũng đóng.
    function setStepNote(open) {
        $('#of-step-note').prop('hidden', !open);
        $('#of-step-info').attr('aria-expanded', open ? 'true' : 'false').toggleClass('is-open', open);
    }
    $(document).on('click', '#of-step-info', function () { setStepNote($('#of-step-note').prop('hidden')); });
    $(document).on('click', function (e) {
        if (!$('#of-step-note').prop('hidden') && !$(e.target).closest('#of-step-note, #of-step-info').length) setStepNote(false);
    });
    $(document).on('keydown', function (e) {
        if (e.key === 'Escape' && !$('#of-step-note').prop('hidden')) setStepNote(false);
    });

    /** Thêm 1 dòng tồn kho vào đơn. keepSearch = true (đi bằng bàn phím): KHÔNG nhảy con trỏ sang ô Số lượng; lần Enter/Tab đầu thêm dòng với
     *  Số lượng đặt = 1 đơn vị (công tắc "Đặt theo bao/thùng" bật: 1 bao/thùng), mỗi lần bấm tiếp trên SP đó cộng thêm đúng bấy nhiêu.
     *  Bấm chuột giữ nguyên: SP mới vào đơn với ô số lượng trống, SP đã có thì con trỏ nhảy vào ô Số lượng của nó (không đổi số). */
    function addStockRow($src, keepSearch) {
        var pid = $src.data('product-id');
        if (!pid) return;
        // Chụp vị trí dòng nguồn NGAY (trước khi chờ AJAX): gõ tiếp từ khoá làm dòng này bị ẩn thì icon bay vẫn xuất phát đúng chỗ.
        var r = $src[0].getBoundingClientRect(), from = { left: r.left, top: r.top, width: r.width, height: r.height };
        var step = keepSearch ? keyStep($src) : 1;   // chốt NGAY lúc bấm (công tắc có thể bị gạt giữa chừng lúc chờ máy chủ)
        var $exist = $('#order-table tbody tr[data-product-id="' + pid + '"]');
        if ($exist.length) {                       // đã có trong đơn -> nhấn mạnh dòng cũ (bàn phím: cộng 1 đơn vị / 1 bao-thùng)
            if (keepSearch) bumpOrderQty($exist, step);
            flyToOrderRow(from, $exist);
            if (!keepSearch) $exist.find('.qt-input').focus().select();
            return;
        }
        if (keepSearch) {
            var pend = stkPending[pid];
            if (pend && Date.now() - pend.t < 10000) { pend.n += step; return; }   // dòng đầu còn đang tải: dồn lần bấm này, tải xong mới cộng vào
            stkPending[pid] = { n: 0, t: Date.now() };
        }
        $.getJSON(BASE + 'product_order_info', { product_id: pid }, function (res) {
            var extra = 0;
            if (keepSearch) { var p = stkPending[pid]; extra = p ? p.n : 0; delete stkPending[pid]; }
            if (!res.ok || !res.data) return;
            // Bàn phím: dòng mới vào với SL 1 đơn vị (hoặc 1 bao/thùng) + các lần bấm dồn trong lúc chờ; khối lượng dòng tính luôn theo số đó.
            var q = keepSearch ? step + extra : null;
            var $tr = appendOrderRow(res.data, false, q, q != null ? q * (parseFloat(res.data.weight_kg) || 0) : null);
            flyToOrderRow(from, $tr);
            scheduleInvCheck();
        }).fail(function () { if (keepSearch) delete stkPending[pid]; });
    }
    $(document).on('click', '.of-stock-row', function () { addStockRow($(this), false); });

    /** Icon tròn bay từ dòng tồn sang dòng trong đơn, tới nơi thì dòng đó chớp sáng.
     *  $from: dòng tồn (jQuery) HOẶC hình chữ nhật {left, top, width, height} đã chụp sẵn. */
    function flyToOrderRow($from, $to) {
        var a = null;
        if ($from && $from.jquery) { if ($from.length) a = $from[0].getBoundingClientRect(); }
        else if ($from && typeof $from.left === 'number') a = $from;
        if (!a || !$to || !$to.length) { if ($to) $to.addClass('of-row-flash'); return; }
        var b = $to[0].getBoundingClientRect();
        var $dot = $('<div class="app-fly-history"><i class="fa-solid fa-cart-plus"></i></div>')
            .css({ left: (a.left + a.width / 2 - 17) + 'px', top: (a.top + a.height / 2 - 17) + 'px' })
            .appendTo('body');
        // Ép trình duyệt tính layout trước khi gắn class đích, nếu không transition không chạy.
        $dot[0].getBoundingClientRect();
        $dot.css({
            '--fh-dx': (b.left + 24 - (a.left + a.width / 2)) + 'px',
            '--fh-dy': (b.top + b.height / 2 - (a.top + a.height / 2)) + 'px'
        }).addClass('is-arrived');
        setTimeout(function () {
            $dot.remove();
            $to.addClass('of-row-flash');
            setTimeout(function () { $to.removeClass('of-row-flash'); }, 1200);
        }, 560);
    }

    /* =================================================================================
       ẨN / HIỆN TẠM CỘT "Khối lượng (kg)" và "Tồn nhà máy"
       Nút mắt gạch nằm trong ô tiêu đề (hiện khi hover); ẩn rồi thì nút mở lại nằm cùng
       hàng với "Lấy số đặt gần đây".
       ================================================================================= */
    // Trạng thái ẩn cột CÁ NHÂN HÓA theo user — server render sẵn từ data-hidden-cols
    // (xem _order_panel.php + sf_get_hidden_cols) để không bị "chớp" hiện rồi mới ẩn lúc tải trang.
    var hiddenCols = {};
    (function initHiddenCols() {
        var raw = String($('#of-order-view').attr('data-hidden-cols') || '').trim();
        if (!raw) return;
        raw.split(',').forEach(function (c) { c = c.trim(); if (c) hiddenCols[c] = true; });
    })();
    function applyColVisibility($scope) {
        $.each(['weight', 'stock'], function (i, col) {
            var hide = !!hiddenCols[col];
            ($scope || $('#of-order-view')).find('.of-col-' + col).toggle(!hide);
            $('#of-order-view .of-col-show[data-col="' + col + '"]').prop('hidden', !hide);
        });
    }
    /** Ghi lại lên server để lần vào trang sau vẫn giữ đúng cột đang ẩn (mỗi user riêng). */
    function saveHiddenCols() {
        var cols = Object.keys(hiddenCols).filter(function (c) { return hiddenCols[c]; });
        $.post(BASE + 'save_hidden_cols', { cols: cols.join(',') });
    }
    $(document).on('click', '.of-col-hide', function (e) {
        e.stopPropagation();
        hiddenCols[$(this).data('col')] = true;
        applyColVisibility();
        saveHiddenCols();
    });
    $(document).on('click', '.of-col-show', function () {
        hiddenCols[$(this).data('col')] = false;
        applyColVisibility();
        saveHiddenCols();
    });

    /* =================================================================================
       LẤY SỐ ĐẶT GẦN ĐÂY (góc phải bảng hàng)
       ---------------------------------------------------------------------------------
       Nguồn số liệu là DỮ LIỆU XUẤT KHO của nhà máy cho chi nhánh này (`stock_exports`), tức số
       lượng chi nhánh THỰC SỰ lấy hàng lần gần nhất — không phải số đã đặt.

       Bấm nút -> điền số vào cột "Số lượng đặt" bằng màu xám (tạm), hàng chưa từng lấy để trống;
       nút đổi thành cặp "Đồng ý / Hủy":
         - Đồng ý -> số xám thành số thật (đen), sửa tiếp được trước khi gửi. Nút trở lại
                     "Lấy số đặt gần đây" nhưng ở dạng CHÌM (.is-used) để user biết đã lấy 1 lần.
         - Hủy    -> trả các ô về giá trị trước khi bấm (thường là rỗng) để nhập tay.
       Bấm LẠI (kể cả khi nút đang chìm) = nạp lại số mới nhất, GHI ĐÈ mọi số đang có — đúng ý
       "load lại rồi chỉnh sửa tiếp".
       ================================================================================= */
    var recentPending = false, recentUsed = false, recentBackup = null;

    function setRecentButtons(pending) {
        recentPending = pending;
        $('#of-recent-qty-btn').prop('hidden', pending).toggleClass('is-used', recentUsed);
        $('#of-recent-confirm').prop('hidden', !pending);
    }

    /** Chốt các ô xám thành số thật (dùng cho "Đồng ý" và khi user tự gõ đè). */
    function commitSuggestInput($inp) {
        $inp.removeClass('is-suggested');
    }

    $(document).on('click', '#of-recent-qty-btn', function () {
        var $rows = $('#order-table tbody tr');
        if (!$rows.length) { alert('Chưa có sản phẩm nào trong đơn để lấy số.'); return; }
        var cid = $('#brand_id').val() || '';
        if (!cid) { alert('Chọn chi nhánh từ danh sách gợi ý trước để lấy số mua gần đây.'); $('#brand').focus(); return; }

        var $btn = $(this).prop('disabled', true);
        $.getJSON(BASE + 'recent_quantities', { customer_id: cid }, function (res) {
            $btn.prop('disabled', false);
            if (!res || !res.ok) { alert((res && res.msg) || 'Không lấy được số mua gần đây.'); return; }
            var map = res.data || {};
            var filled = 0;
            recentBackup = [];   // để nút "Hủy" trả lại đúng số đang có trước khi nạp
            $rows.each(function () {
                var $tr = $(this);
                var mid = $tr.data('material-id'), pid = $tr.data('product-id');
                var key = (mid != null ? 'material:' + mid : 'product:' + pid);
                var $inp = $tr.find('.qt-input');
                recentBackup.push({ $inp: $inp, val: $inp.val() });
                var qty = map[key];
                if (qty == null) { $inp.val('').removeClass('is-suggested'); }   // chưa từng lấy -> bỏ trống
                else { $inp.val(qty).addClass('is-suggested'); filled++; }
                $tr.find('.td-weight').text(fmtWeight((Number(qty) || 0) * (parseFloat($tr.data('weight-kg')) || 0)));
                markOverStock($tr);
            });
            if (!filled) {
                alert('Chi nhánh này chưa từng lấy các mặt hàng đang có trong đơn (không có dữ liệu xuất kho).');
            }
            recalcTotal();
            scheduleInvCheck();
            setRecentButtons(true);
        }).fail(function () { $btn.prop('disabled', false); alert('Lỗi mạng/Server.'); });
    });

    $(document).on('click', '#of-recent-qty-ok', function () {
        commitSuggestInput($('#order-table .qt-input.is-suggested'));
        recentUsed = true;               // nút trở lại dạng chìm: đã lấy số 1 lần
        recentBackup = null;
        setRecentButtons(false);
    });

    $(document).on('click', '#of-recent-qty-cancel', function () {
        $.each(recentBackup || [], function (i, b) {
            var $tr = b.$inp.closest('tr');
            b.$inp.val(b.val).removeClass('is-suggested');
            $tr.find('.td-weight').text(fmtWeight((parseFloat(b.val) || 0) * (parseFloat($tr.data('weight-kg')) || 0)));
            markOverStock($tr);
        });
        recentBackup = null;
        recalcTotal();
        scheduleInvCheck();
        setRecentButtons(false);
    });

    // User tự sửa 1 ô đang là số tạm -> ô đó thành số thật; hết ô tạm thì thu lại về 1 nút.
    $(document).on('input', '.qt-input.is-suggested', function () {
        commitSuggestInput($(this));
        if (!$('#order-table .qt-input.is-suggested').length) { recentUsed = true; setRecentButtons(false); }
    });

    /* --------------------------- Payload --------------------------- */
    function collectOrderPayload() {
        var items = [], wTotal = 0, vTotal = 0;
        $('#order-table tbody tr').each(function () {
            var $tr = $(this);
            var qty = parseFloat($tr.find('.qt-input').val()) || 0;
            if (qty <= 0) return;
            var wkg = parseFloat($tr.data('weight-kg')) || 0;
            var price = parseFloat($tr.data('system-price')) || 0;
            var mid = $tr.data('material-id');
            var pid = $tr.data('product-id');
            items.push({
                product_id: pid != null ? pid : null,
                material_id: mid != null ? mid : null,
                type: mid != null ? 'material' : 'product',
                // Chọn ô theo class (không theo thứ tự cột): đã có thêm cột # ở đầu dòng.
                product_name: $tr.find('td.text-left').text(),
                unit: $tr.find('td.of-col-unit').text(),
                qt_order: qty,
                weight_kg: wkg,
                system_price: price,
                line_weight: qty * wkg,
                line_value: qty * price
            });
            wTotal += qty * wkg;
            vTotal += qty * price;
        });
        return {
            customer_id: $('#brand_id').val() || null,
            customer_name: branchFullName(),
            customer_label: branchLabel(),   // tên viết tắt — chỉ dùng để hiển thị/hoá đơn
            note: $('#order-note').val() || '',
            items: items,
            weight_total: wTotal,
            value_total: vTotal
        };
    }

    /* --------------------------- Gửi nhà máy --------------------------- */
    $(document).on('click', '#btn-share-factory', function () {
        // Gửi đơn = coi như đã đồng ý các số tạm còn sót lại (số vẫn đang hiện trên bảng).
        if (recentPending) { commitSuggestInput($('#order-table .qt-input.is-suggested')); setRecentButtons(false); }
        var payload = collectOrderPayload();
        if (payload.items.length === 0) { alert('Bạn chưa thêm sản phẩm nào để đặt.'); return; }
        if (!payload.customer_name) { alert('Vui lòng chọn/nhập chi nhánh.'); $('#brand').focus(); return; }
        runInventoryCheck();
        $.ajax({
            url: BASE + 'save_order', method: 'POST',
            contentType: 'application/json', data: JSON.stringify(payload), dataType: 'json'
        }).done(function (res) {
            if (!res.ok) { alert(res.msg || 'Có lỗi xảy ra'); return; }
            alert('Đã gửi đơn hàng tới nhà máy.');
            reloadRecent();
            // Reset đơn sau khi gửi.
            $('#order-table tbody').empty();
            $('#order-note').val('');
            recalcTotal();
            updateCartCount();
            $('#order-inv-status').attr('hidden', '').empty();
            closeOrderView(); // đơn đã gửi -> trả về view "Tồn thành phẩm nhà máy"
        }).fail(function () { alert('Lỗi mạng/Server.'); });
    });

    /* --------------------------- Trước đó / Đặt lại --------------------------- */
    function reloadRecent() {
        $.getJSON(BASE + 'history', { page: 1 }, function (res) {
            if (!res.ok) return;
            var rows = res.data.rows || [];
            var html = '';
            $.each(rows, function (i, h) {
                var d = new Date(String(h.created_at).replace(' ', 'T'));
                var ds = String(d.getDate()).padStart(2, '0') + '/' +
                         String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
                html += '<li>'
                      + '<a href="#" class="btn-reorder of-recent-desc" data-id="' + h.id + '">Đặt hàng ' + ds + ' — ' + h.description + '</a>'
                      + '<span class="of-recent-del btn-delete-history" data-id="' + h.id + '" title="Xóa đơn">&times;</span>'
                      + '</li>';
            });
            if (!html) html = '<li class="of-recent-empty">Chưa có đơn nào.</li>';
            $('#of-recent-list').html(html);
        });
    }

    $(document).on('click', '.btn-reorder', function (e) {
        e.preventDefault();
        var id = $(this).data('id');
        loadOrderById(id);
    });
    function loadOrderById(id) {
        $.getJSON(BASE + 'history_detail', { id: id }, function (res) {
            if (!res.ok || !res.data) return;
            loadHistoryIntoForm(res.data);
            openOrderView();
            setTimeout(runInventoryCheck, 500);
        });
    }
    function loadHistoryIntoForm(row) {
        var short = String(row.customer_short || '').trim();
        $('#brand').val(short !== '' ? short : (row.customer_name || ''));
        $('#brand_full').val(row.customer_name || '');
        $('#brand_id').val(row.customer_id || '');
        $('#order-note').val(row.note || '');
        $('#order-table tbody').empty();
        if (Array.isArray(row.order_items)) {
            $.each(row.order_items, function (i, it) {
                appendOrderRow({
                    product_id: it.product_id,
                    material_id: it.material_id,
                    product_name: it.product_name,
                    unit: it.unit,
                    weight_kg: it.weight_kg,
                    system_price: it.system_price,
                    // image_url + stock do server gắn thêm trong sf_get_history_row()
                    image_url: it.image_url,
                    stock: it.stock
                }, !!it.material_id, it.qt_order, it.line_weight);
            });
        }
        recalcTotal();
        updateCartCount();
    }

    /* --------------------------- Xóa đơn khỏi lịch sử --------------------------- */
    $(document).on('click', '.btn-delete-history', function (e) {
        e.preventDefault();
        var id = $(this).data('id');
        if (!confirm('Xóa đơn này khỏi lịch sử? Thao tác không thể hoàn tác.')) return;
        var $row = $(this).closest('tr, li');
        $.post(BASE + 'delete_history', { id: id }, function (res) {
            if (res && res.ok) $row.remove();
            else alert((res && res.msg) || 'Không xóa được.');
        }, 'json').fail(function () { alert('Lỗi mạng/Server.'); });
    });

    /* --------------------------- Share Zalo --------------------------- */
    $(document).on('click', '#btn-share-zalo', function () {
        // Dựng hoá đơn bằng ĐÚNG hàm mà nút "Gửi qua chat" dùng -> hai đường không bao giờ lệch.
        var payload = fillInvoicePreview();
        if (!payload) { alert('Chưa có sản phẩm để chia sẻ.'); return; }
        // Mỗi lần mở: dựng lại danh sách hàng theo đơn hiện tại, bỏ đoạn chào của lần trước (chọn lại có chủ ý, khỏi gửi nhầm lời chào cũ)
        // và mở tab "Dạng chữ" (tab ưu tiên, từ 4/12/2026).
        var ta = document.getElementById('zalo-text');
        ta.value = buildOrderText(payload);
        ta.rows = Math.min(14, Math.max(6, payload.items.length + 3));
        try { ta.setSelectionRange(0, 0); } catch (e) { /* phần tử đang ẩn: bỏ qua */ }
        ta.scrollTop = 0;
        $('#zalo-greet').val('');
        zgEdit = null;
        zgRender();
        zgSync();
        switchZaloTab('text');
        openModal('modal-zalo');
    });

    /* ----- Tab "Hình ảnh" / "Dạng chữ" của modal Share Zalo -----
       Tab "Dạng chữ" có 2 khối (đoạn chào hay dùng + form) nên hộp rộng hơn; tab "Hình ảnh" giữ nguyên khổ A4 (class is-text bật/tắt ở đây). */
    function switchZaloTab(tab) {
        $('#zalo-tabs .of-setting-tab').each(function () {
            $(this).toggleClass('active', $(this).data('ztab') === tab);
        });
        $('#zalo-pane-image').toggle(tab === 'image');
        $('#zalo-pane-text').toggle(tab === 'text');
        $('#modal-zalo .modal-box').toggleClass('is-text', tab === 'text');
        if (tab === 'text') document.getElementById('zalo-text').focus();
    }
    $(document).on('click', '#zalo-tabs .of-setting-tab', function () {
        switchZaloTab($(this).data('ztab'));
    });

    /** Mỗi sản phẩm một dòng "Tên: số lượng đơn vị". Chỉ dùng '\n' để dán vào khung chat Zalo
     *  vẫn xuống dòng đúng từng dòng (Zalo không gửi đi khi dán nhiều dòng). */
    function buildOrderText(payload) {
        function gon(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
        return payload.items.map(function (it) {
            var unit = gon(it.unit);
            // Số lượng nguyên văn như cột "Số lượng" ở tab Hình ảnh (không chèn dấu . , phân cách).
            return gon(it.product_name) + ': ' + it.qt_order + (unit ? ' ' + unit : '');
        }).join('\n');
    }

    /* ----- "Đoạn text chào hay dùng" (khối TRÁI tab Dạng chữ) — cá nhân hóa THEO USER, thêm / sửa / xóa (4/12/2026) -----
       Danh sách lưu ở máy chủ (app_settings, xem zalo_greetings_saveAction); trang nhận bản đầu từ data-greetings của #modal-zalo.
       Bấm 1 đoạn = CHỈ đặt lại ô "Đoạn chào" (#zalo-greet), danh sách hàng cố định #zalo-text không bị đụng tới.
       Bản trong trang là bản gốc: mọi thay đổi cập nhật ngay rồi ghi lên máy chủ NỐI TIẾP từng lần (không chạy song song làm bản cũ ghi đè bản mới). */
    var ZG_MAX = 30, ZG_LEN = 300;
    var zgList = [];
    try { zgList = $.map(JSON.parse($('#modal-zalo').attr('data-greetings') || '[]') || [], function (s) { return typeof s === 'string' ? s : null; }); } catch (e) { zgList = []; }
    var zgEdit = null;               // null = không sửa | 'new' = đang thêm | số = đang sửa đoạn thứ i
    var zgBusy = false, zgDirty = false;

    /** Gọn 1 đoạn chào: xuống dòng chuẩn '\n', bỏ khoảng trắng thừa đầu/cuối, tối đa 300 ký tự (khớp luật máy chủ). */
    function zgNorm(s) {
        s = String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/^\s+|\s+$/g, '');
        return s.length > ZG_LEN ? s.slice(0, ZG_LEN).replace(/\s+$/, '') : s;
    }
    function zgPersist() {
        if (zgBusy) { zgDirty = true; return; }
        zgBusy = true; zgDirty = false;
        $.post(BASE + 'zalo_greetings_save', { list: JSON.stringify(zgList) }, function (res) {
            if (!res || !res.ok) alert((res && res.msg) || 'Chưa lưu được danh sách đoạn chào.');
        }, 'json').fail(function () {
            alert('Lỗi mạng/Server — chưa lưu được danh sách đoạn chào. Danh sách trên màn hình vẫn dùng được; thay đổi kế tiếp sẽ thử lưu lại.');
        }).always(function () {
            zgBusy = false;
            if (zgDirty) zgPersist();
        });
    }
    function zgEditorHtml(text, idx) {
        return '<div class="zg-editor" data-i="' + idx + '">'
             + '<textarea class="zg-edit-ta" rows="3" maxlength="' + ZG_LEN + '" placeholder="Nhập nội dung đoạn chào..." spellcheck="false">' + escHtml(text) + '</textarea>'
             + '<div class="zg-edit-btns"><button type="button" class="zg-ed-save">Lưu</button><button type="button" class="zg-ed-cancel">Hủy</button>'
             + '<span class="zg-edit-hint">Ctrl + Enter lưu · Esc hủy</span></div></div>';
    }
    /** Vẽ lại danh sách bên trái (đoạn đang dùng ở ô "Đoạn chào" được tô xanh). */
    function zgRender() {
        var cur = zgNorm($('#zalo-greet').val()), html = '';
        $.each(zgList, function (i, t) {
            if (zgEdit === i) { html += zgEditorHtml(t, i); return; }
            html += '<div class="zg-item' + (cur !== '' && cur === t ? ' is-active' : '') + '" data-i="' + i + '" tabindex="0" role="button" title="Bấm để chèn vào đầu tin">'
                  + '<span class="zg-text">' + escHtml(t) + '</span>'
                  + '<span class="zg-act">'
                  + '<button type="button" class="zg-ic zg-edit" title="Sửa đoạn này" aria-label="Sửa đoạn này"><i class="fa-solid fa-pen"></i></button>'
                  + '<button type="button" class="zg-ic zg-del" title="Xóa đoạn này" aria-label="Xóa đoạn này"><i class="fa-solid fa-trash-can"></i></button>'
                  + '</span></div>';
        });
        if (zgEdit === 'new') html += zgEditorHtml('', 'new');
        if (!zgList.length && zgEdit !== 'new') {
            html = '<p class="zg-empty">Chưa có đoạn chào nào. Bấm &ldquo;+ Thêm&rdquo;, hoặc gõ lời chào ở khung bên phải rồi bấm &ldquo;Lưu vào danh sách&rdquo;.</p>';
        }
        $('#zg-list').html(html);
        var $ta = $('#zg-list .zg-edit-ta');
        if ($ta.length) {
            $ta.trigger('focus');
            var n = $ta.val().length; try { $ta[0].setSelectionRange(n, n); } catch (e) {}
            var el = $ta.closest('.zg-editor')[0]; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
        }
    }
    /** Đồng bộ theo nội dung ô "Đoạn chào": tô đoạn đang dùng, bật/tắt "Lưu vào danh sách" + "Bỏ chào", chỉnh chiều cao ô. */
    function zgSync() {
        var $g = $('#zalo-greet'), cur = zgNorm($g.val());
        $('#zg-list .zg-item').each(function () {
            $(this).toggleClass('is-active', cur !== '' && zgList[$(this).data('i')] === cur);
        });
        $('#zg-save-current').prop('disabled', cur === '' || $.inArray(cur, zgList) !== -1);
        $('#zg-clear').prop('disabled', cur === '');
        $g.attr('rows', Math.min(5, Math.max(2, String($g.val()).split('\n').length)));
    }
    function zgFlash(i) {
        var $it = $('#zg-list .zg-item[data-i="' + i + '"]');
        if (!$it.length) return;
        if ($it[0].scrollIntoView) $it[0].scrollIntoView({ block: 'nearest' });
        $it.addClass('is-flash');
        setTimeout(function () { $it.removeClass('is-flash'); }, 1200);
    }
    /** Thêm 1 đoạn mới (đã gọn). Trả vị trí trong danh sách, hoặc -1 nếu không thêm được (kèm thông báo). */
    function zgAdd(text) {
        var at = $.inArray(text, zgList);
        if (at !== -1) { alert('Đoạn chào này đã có trong danh sách.'); return at; }
        if (zgList.length >= ZG_MAX) { alert('Danh sách tối đa ' + ZG_MAX + ' đoạn chào. Hãy xóa bớt đoạn ít dùng.'); return -1; }
        zgList.push(text);
        zgPersist();
        return zgList.length - 1;
    }
    // Bấm 1 đoạn (hoặc Enter/Space khi đang chọn bằng Tab) -> chỉ đổi ĐOẠN CHÀO, giữ nguyên danh sách hàng.
    function zgApply(i) {
        var t = zgList[i];
        if (t == null) return;
        $('#zalo-greet').val(t);
        zgSync();
    }
    $(document).on('click', '#zg-list .zg-item', function (e) {
        if ($(e.target).closest('.zg-act').length) return;       // nút Sửa / Xóa có handler riêng
        zgApply($(this).data('i'));
    });
    $(document).on('keydown', '#zg-list .zg-item', function (e) {
        if (e.target !== this || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        zgApply($(this).data('i'));
    });
    $(document).on('click', '#zg-add', function () { zgEdit = 'new'; zgRender(); });
    $(document).on('click', '#zg-list .zg-edit', function () { zgEdit = $(this).closest('.zg-item').data('i'); zgRender(); });
    $(document).on('click', '#zg-list .zg-del', function () {
        var i = $(this).closest('.zg-item').data('i'), t = zgList[i];
        if (t == null || !confirm('Xóa đoạn chào này?\n\n' + t)) return;
        zgList.splice(i, 1);
        zgPersist();
        zgEdit = null;
        zgRender();
        zgSync();
    });
    function zgEditorSave($ed) {
        var text = zgNorm($ed.find('.zg-edit-ta').val()), idx = $ed.data('i');
        if (text === '') { alert('Đoạn chào đang để trống.'); $ed.find('.zg-edit-ta').trigger('focus'); return; }
        var at;
        if (idx === 'new') {
            var same = $.inArray(text, zgList);
            if (same !== -1) { alert('Đoạn chào này đã có trong danh sách.'); zgFlash(same); return; }   // giữ ô nhập để sửa lại hoặc Hủy
            at = zgAdd(text);
            if (at === -1) return;                               // đã thông báo (đầy danh sách); giữ ô nhập để user xóa bớt/sửa
        } else {
            var dup = $.inArray(text, zgList);
            if (dup !== -1 && dup !== idx) { alert('Đoạn chào này đã có trong danh sách.'); return; }
            zgList[idx] = text; at = idx;
            zgPersist();
        }
        zgEdit = null;
        zgRender();
        zgSync();
        zgFlash(at);
    }
    $(document).on('click', '#zg-list .zg-ed-save', function () { zgEditorSave($(this).closest('.zg-editor')); });
    $(document).on('click', '#zg-list .zg-ed-cancel', function () { zgEdit = null; zgRender(); zgSync(); });
    $(document).on('keydown', '#zg-list .zg-edit-ta', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zgEdit = null; zgRender(); zgSync(); }
        else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); zgEditorSave($(this).closest('.zg-editor')); }
    });
    // Gõ lời chào mới ngay ở khối phải rồi lưu vào danh sách (đỡ phải mở ô "+ Thêm").
    $(document).on('click', '#zg-save-current', function () {
        var text = zgNorm($('#zalo-greet').val());
        if (text === '') return;
        var at = zgAdd(text);
        if (at === -1) return;
        zgEdit = null; zgRender(); zgSync(); zgFlash(at);
    });
    $(document).on('click', '#zg-clear', function () { $('#zalo-greet').val('').trigger('focus'); zgSync(); });
    $(document).on('input', '#zalo-greet', zgSync);
    zgRender();
    zgSync();

    /* Trong ô chữ: Alt + Enter = xuống dòng (Enter thường vẫn xuống dòng như mặc định). */
    $(document).on('keydown', '#zalo-text, #zalo-greet', function (e) {
        if (e.key !== 'Enter' || !e.altKey) return;
        e.preventDefault();
        // insertText giữ được Ctrl+Z; setRangeText là đường dự phòng nếu trình duyệt không hỗ trợ.
        if (!document.execCommand || !document.execCommand('insertText', false, '\n')) {
            this.setRangeText('\n', this.selectionStart, this.selectionEnd, 'end');
        }
    });

    /** Dự phòng khi navigator.clipboard không dùng được (trang http, trình duyệt cũ). */
    function legacyCopyText(text) {
        var t = document.createElement('textarea');
        t.value = text;
        t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
        document.body.appendChild(t);
        t.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(t);
        return ok;
    }

    $(document).on('click', '#btn-copy-zalo-text', function () {
        var $btn = $(this);
        // Tin = đoạn chào (đầu tin, có thể trống) + danh sách hàng. Mỗi phần bỏ dòng trống đầu và khoảng trắng cuối (hay dư khi gõ lời nhắn) cho tin gọn;
        // hai phần nối bằng đúng 1 dấu xuống dòng như khi trước đây gõ lời chào ở đầu ô chữ.
        var gon = function (s) { return String(s || '').replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').replace(/\s+$/, ''); };
        var greet = gon($('#zalo-greet').val()), list = gon($('#zalo-text').val());
        var text = greet !== '' && list !== '' ? greet + '\n' + list : greet + list;
        if (text === '') { alert('Chưa có nội dung để sao chép.'); return; }

        var xong = function () {
            $btn.text('Đã sao chép ✓');
            setTimeout(function () { $btn.text('Sao chép nội dung'); }, 1500);
        };
        var thatBai = function () {
            alert('Trình duyệt không cho sao chép tự động. Hãy bấm vào khung chữ, Ctrl+A rồi Ctrl+C.');
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(xong, function () {
                if (legacyCopyText(text)) xong(); else thatBai();
            });
        } else if (legacyCopyText(text)) {
            xong();
        } else {
            thatBai();
        }
    });
    /* ---------------------------------------------------------------------------------
       CHỤP HOÁ ĐƠN — hàm dùng chung cho "Chụp hóa đơn" (Zalo) và "Gửi qua chat", để hai
       đường luôn ra CÙNG MỘT tấm ảnh.

       Ba việc phải làm quanh lúc chụp:
       1. Gỡ viền gạch đứt của .zalo-capture — nó chỉ để nhìn trên màn hình, không được vào ảnh.
       2. Nếu #modal-zalo đang đóng (đường "Gửi qua chat" không mở nó ra) thì phải cho nó
          ĐƯỢC BỐ TRÍ, nếu không html2canvas đo ra 0x0 và ảnh rỗng. Dùng display:flex kèm
          opacity:0 thay vì mở modal thật: opacity nằm trên lớp mask (cha), mà html2canvas chỉ
          đọc computed style của CHÍNH #zalo-capture trở xuống nên ảnh vẫn đục bình thường.
       3. Modal có tab "Dạng chữ": nếu lần trước đóng modal ở tab đó thì khung ảnh đang ẩn,
          cũng phải tạm hiện ra rồi trả lại như cũ.
       --------------------------------------------------------------------------------- */
    function captureInvoiceCanvas() {
        var el = document.getElementById('zalo-capture');
        var $mask = $('#modal-zalo');
        var dangHien = $mask.is(':visible');
        var styleCu = $mask.attr('style') || '';
        // Modal có 2 tab: đang đứng ở "Dạng chữ" thì khung ảnh bị display:none -> cũng đo ra 0x0.
        // Đọc display tính toán của CHÍNH khung ảnh (không bị ảnh hưởng bởi modal cha đang ẩn).
        var $pane = $('#zalo-pane-image');
        var paneAn = $pane.css('display') === 'none';
        var paneStyleCu = $pane.attr('style') || '';
        // Tab "Dạng chữ" (mặc định) làm hộp modal RỘNG hơn khổ A4 (class is-text) -> khung ảnh sẽ giãn theo và ảnh chụp ra khác khổ thường.
        // Tạm bỏ class đó lúc chụp để ảnh luôn đúng khổ như khi chụp từ tab Hình ảnh.
        var $box = $mask.find('.modal-box');
        var boxText = $box.hasClass('is-text');
        if (boxText) $box.removeClass('is-text');

        if (!dangHien) $mask.css({ display: 'flex', opacity: 0, pointerEvents: 'none' });
        if (paneAn) $pane.css('display', 'block');
        $(el).addClass('of-capturing');

        // html2canvas trả Promise GỐC (không phải Deferred của jQuery) nên KHÔNG có .always() —
        // phải dọn dẹp ở cả 2 nhánh bằng tay, nếu không viền gạch đứt sẽ mất luôn trên màn hình
        // và #modal-zalo kẹt ở display:flex khi chụp lỗi.
        var donDep = function () {
            $(el).removeClass('of-capturing');
            if (boxText) $box.addClass('is-text');
            if (paneAn) {
                if (paneStyleCu) $pane.attr('style', paneStyleCu);
                else $pane.removeAttr('style');
            }
            if (!dangHien) {
                if (styleCu) $mask.attr('style', styleCu);
                else $mask.removeAttr('style').hide();
            }
        };
        return html2canvas(el, { backgroundColor: '#fff', scale: 2 }).then(
            function (canvas) { donDep(); return canvas; },
            function (err) { donDep(); throw err; }
        );
    }

    /** Bọc canvas -> Blob PNG (toBlob không trả Promise sẵn). */
    function canvasToBlob(canvas) {
        return new Promise(function (resolve, reject) {
            canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('Không dựng được ảnh.')); }, 'image/png');
        });
    }

    $(document).on('click', '#btn-capture-zalo', function () {
        var $btn = $(this).prop('disabled', true).text('Đang chụp...');
        captureInvoiceCanvas().then(function (canvas) {
            canvas.toBlob(function (blob) {
                if (navigator.clipboard && window.ClipboardItem) {
                    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
                        alert('Đã copy hóa đơn vào clipboard. Mở Zalo và dán bằng Ctrl+V.');
                    }).catch(function () { downloadCanvas(canvas); });
                } else { downloadCanvas(canvas); }
                $btn.prop('disabled', false).text('Chụp hóa đơn');
            }, 'image/png');
        });
    });

    /* =================================================================================
       GỬI ĐƠN QUA CHAT — dựng đúng hoá đơn của "Share Zalo" rồi gửi ảnh đó vào hộp thoại
       chat với người được chọn. Server: sf_share_order_to_chat().
       ================================================================================= */

    /** Đổ nội dung đơn hiện tại vào #zalo-capture. Trả payload, hoặc null nếu đơn rỗng. */
    function fillInvoicePreview() {
        var payload = collectOrderPayload();
        if (payload.items.length === 0) return null;
        // Hoá đơn gửi khách: tên chi nhánh viết tắt, tổng khối lượng làm tròn số nguyên.
        $('#zalo-customer-name').text(payload.customer_label || payload.customer_name || '________');
        var rows = '';
        $.each(payload.items, function (i, it) {
            rows += '<tr><td>' + escHtml(it.product_name) + '</td><td>' + escHtml(it.unit || '') + '</td>'
                  + '<td>' + it.qt_order + '</td><td>' + fmtWeight(it.line_weight) + '</td></tr>';
        });
        $('#zalo-body').html(rows);
        $('#zalo-weight-total-value').text(Math.round(Number(payload.weight_total) || 0).toLocaleString('vi-VN'));
        return payload;
    }

    $(document).on('click', '#btn-share-chat', function () {
        if (!fillInvoicePreview()) { alert('Chưa có sản phẩm để gửi.'); return; }
        $('#of-chat-status').text('');
        $('#of-chat-filter').val('');
        openModal('modal-share-chat');
        loadChatContacts();
    });

    var chatContactsLoaded = false;
    function loadChatContacts() {
        if (chatContactsLoaded) return;
        $.getJSON(BASE + 'chat_contacts', function (res) {
            if (!res || !res.ok) { $('#of-chat-list').html('<div class="of-chat-empty">Không tải được danh bạ.</div>'); return; }
            var rows = (res.data || []).map(function (u) {
                var ten = u.alias || u.fullname || u.username || '';
                var ava = u.avatar
                    ? '<img class="of-chat-ava" src="' + escHtml(u.avatar) + '" alt="">'
                    : '<span class="of-chat-ava of-chat-ava-x">' + escHtml(ten.charAt(0)) + '</span>';
                return '<label class="of-chat-row">'
                     + '<input type="checkbox" class="of-chat-pick" value="' + (+u.id) + '">'
                     + ava + '<span>' + escHtml(ten) + '</span>'
                     + (u.online ? '<span class="of-chat-dot" title="Đang online"></span>' : '')
                     + '</label>';
            }).join('');
            $('#of-chat-list').html(rows || '<div class="of-chat-empty">Chưa có ai trong danh bạ.</div>');
            chatContactsLoaded = true;
        }).fail(function () {
            $('#of-chat-list').html('<div class="of-chat-empty">Lỗi mạng khi tải danh bạ.</div>');
        });
    }

    $(document).on('input', '#of-chat-filter', function () {
        var kw = noAccent(String($(this).val() || ''));
        $('#of-chat-list .of-chat-row').each(function () {
            $(this).toggle(kw === '' || noAccent($(this).text()).indexOf(kw) !== -1);
        });
    });

    $(document).on('click', '#of-chat-send', function () {
        var $btn = $(this);
        var targets = $('#of-chat-list .of-chat-pick:checked').map(function () { return +this.value; }).get();
        if (!targets.length) { $('#of-chat-status').text('Chưa chọn người nhận.'); return; }

        $btn.prop('disabled', true).text('Đang gửi…');
        $('#of-chat-status').text('Đang dựng ảnh hoá đơn…');

        captureInvoiceCanvas()
            .then(canvasToBlob)
            .then(function (blob) {
                var fd = new FormData();
                fd.append('image', blob, 'don-hang.png');
                fd.append('note', $('#of-chat-note').val() || '');
                $.each(targets, function (i, id) { fd.append('targets[]', id); });
                $('#of-chat-status').text('Đang gửi…');
                return $.ajax({
                    url: BASE + 'share_order_to_chat', method: 'POST', data: fd,
                    processData: false, contentType: false, dataType: 'json'
                });
            })
            .then(function (res) {
                if (res && res.ok) {
                    closeModal('modal-share-chat');
                    alert('Đã gửi hoá đơn cho ' + res.sent + ' người qua chat.');
                    $('#of-chat-note').val('');
                    $('#of-chat-list .of-chat-pick:checked').prop('checked', false);
                } else {
                    $('#of-chat-status').text((res && res.msg) || 'Gửi thất bại.');
                }
            })
            .catch(function () { $('#of-chat-status').text('Lỗi mạng khi gửi.'); })
            .then(function () { $btn.prop('disabled', false).text('Gửi'); });
    });
    function downloadCanvas(canvas) {
        var a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = 'don-hang-nha-may.png';
        a.click();
    }

    /* --------------------------- Đóng dropdown khi click ngoài --------------------------- */
    $(document).on('click', function (e) {
        if (!$(e.target).closest('.wp-search-branch').length) $('#brand-suggest').hide();
        if (!$(e.target).closest('.wp-search-goods').length) $('#goods-suggest').hide();
    });

    /* --------------------------- Tình hình đơn hàng (đối chiếu tồn) --------------------------- */
    var invCheckTimer = null;
    function collectOrderProducts() {
        var items = [];
        $('#order-table tbody tr').each(function () {
            var $tr = $(this);
            var pid = $tr.data('product-id');
            var qty = parseFloat($tr.find('.qt-input').val()) || 0;
            if (pid && qty > 0) items.push({ product_id: pid, qty: qty });
        });
        return items;
    }
    /* Đơn dài (>10 SP) thì khối này chiếm hết màn hình -> gập lại kiểu FAQ, bấm tiêu đề mới xổ.
       Đơn ngắn giữ nguyên kiểu cũ (luôn mở) cho khỏi phải bấm thêm 1 nhịp. */
    var FAQ_FROM = 10;
    function renderInvStatus(data) {
        var $box = $('#order-inv-status');
        var rowCount = $('#order-table tbody tr').length;
        var faq = rowCount > FAQ_FROM;
        var wasOpen = $box.hasClass('is-open');
        var shortCount = (data.all_enough || !data.lines) ? 0 : data.lines.length;

        var head = 'Tình hình đơn hàng:';
        if (faq) {
            head = '<button type="button" class="ois-toggle"><i class="fa-solid fa-chevron-right"></i> Tình hình đơn hàng'
                 + (shortCount ? ' <span class="ois-badge">' + shortCount + ' SP thiếu</span>'
                               : ' <span class="ois-badge is-ok">đủ tồn</span>') + '</button>';
        }
        var html = '<div class="ois-title">' + head + '</div><div class="ois-content">';
        if (data.all_enough) {
            html += '<div class="ois-ok"><i class="fa-solid fa-circle-check"></i> Đơn hàng đủ tồn để nhà máy xuất</div>';
        } else {
            html += '<ul class="ois-list">';
            $.each(data.lines, function (i, l) {
                var unit = l.unit ? (' ' + l.unit) : '';
                var line = '<strong>' + escHtml(l.product_name) + '</strong>: Thiếu ' +
                           fmtWeight(l.shortage) + unit + ' (order ' + fmtWeight(l.order_qty) + ')';
                if (l.plan) {
                    line += ' - <span class="ois-plan">Sẽ được sản xuất vào ' + escHtml(l.plan.weekday) + ' (' + escHtml(l.plan.display) + ')</span>';
                } else {
                    line += ' - <span class="ois-noplan">Chưa có lịch sản xuất</span>';
                }
                html += '<li>' + line + '</li>';
            });
            html += '</ul>';
        }
        html += '</div>';
        $box.html(html).removeAttr('hidden')
            .toggleClass('is-faq', faq)
            .toggleClass('is-open', faq ? wasOpen : true);
    }
    $(document).on('click', '.ois-toggle', function () {
        $('#order-inv-status').toggleClass('is-open');
    });
    function runInventoryCheck() {
        var items = collectOrderProducts();
        if (!items.length) { $('#order-inv-status').attr('hidden', '').empty(); return; }
        $.ajax({
            url: BASE + 'order_inventory_check', method: 'POST',
            contentType: 'application/json', data: JSON.stringify({ items: items }), dataType: 'json'
        }).done(function (res) { if (res && res.ok) renderInvStatus(res.data); });
    }
    function scheduleInvCheck() { clearTimeout(invCheckTimer); invCheckTimer = setTimeout(runInventoryCheck, 400); }
    $(document).on('input', '.qt-input', scheduleInvCheck);
    // (Xóa dòng gọi scheduleInvCheck trong handler .btn-remove-row — phải đợi dòng biến mất hẳn.)
    // Kiểm tồn định kỳ: dừng khi tab bị ẩn (AppPoll — public/js/shared/app_shell.js).
    var invTick = function () { if (collectOrderProducts().length) runInventoryCheck(); };
    if (window.AppPoll) window.AppPoll.every('of-inventory', invTick, { interval: 20000, maxInterval: 60000 });
    else setInterval(invTick, 20000);

    /* --------------------------- Cài đặt thứ tự hiển thị --------------------------- */
    var settingLoaded = false;
    $(document).on('click', '#of-setting-btn', function () {
        openModal('modal-setting');
        if (settingLoaded) return;
        $.getJSON(BASE + 'display_order_list', function (res) {
            if (!res.ok) { $('#of-setting-list').html('<div class="of-setting-loading">Không tải được.</div>'); return; }
            var html = '<table class="of-set-table"><thead><tr>'
                     + '<th>Tên sản phẩm</th><th style="width:90px;">Thứ tự</th></tr></thead><tbody>';
            $.each(res.data, function (i, p) {
                var nm = String(p.product_name || '');
                var cat = p.category_name ? '<div class="of-set-cat">' + p.category_name + '</div>' : '';
                html += '<tr data-name="' + nm.toLowerCase() + '">'
                      + '<td>' + nm + cat + '</td>'
                      + '<td><input type="number" class="of-set-order-input" min="1" step="1"'
                      + ' data-product-id="' + p.product_id + '"'
                      + ' value="' + (p.sort_order != null ? p.sort_order : '') + '"></td>'
                      + '</tr>';
            });
            html += '</tbody></table>';
            $('#of-setting-list').html(html);
            settingLoaded = true;
        });
    });
    $(document).on('input', '#of-setting-search', function () {
        var kw = String($(this).val() || '').trim().toLowerCase();
        $('#of-setting-list .of-set-table tbody tr').each(function () {
            $(this).toggle(kw === '' || String($(this).data('name')).indexOf(kw) !== -1);
        });
    });
    $(document).on('click', '#of-setting-save', function () {
        var orders = {};
        $('#of-setting-list .of-set-order-input').each(function () {
            orders[$(this).data('product-id')] = $(this).val();
        });
        var $btn = $(this).prop('disabled', true).text('Đang lưu...');
        $.ajax({
            url: BASE + 'save_display_order', method: 'POST',
            contentType: 'application/json', data: JSON.stringify({ orders: orders }), dataType: 'json'
        }).done(function (res) {
            if (res && res.ok) { location.reload(); }
            else { alert('Không lưu được.'); $btn.prop('disabled', false).text('Lưu thứ tự'); }
        }).fail(function () { alert('Lỗi mạng/Server.'); $btn.prop('disabled', false).text('Lưu thứ tự'); });
    });

    /* --------------------------- Khởi tạo --------------------------- */
    $(function () {
        updateCartCount();
        // "Đặt lại" chuyển từ trang lịch sử qua.
        var rid = null;
        try { rid = sessionStorage.getItem('sf_reorder_id'); sessionStorage.removeItem('sf_reorder_id'); } catch (e) {}
        if (rid) loadOrderById(rid);

        flashRecentlyProduced();
    });

    /* ---------------------------------------------------------------------------------
       CHỚP SÁNG SẢN PHẨM CỦA MẺ SẢN XUẤT GẦN NHẤT
       View gắn sẵn data-recent-produced="1" cho những ô thuộc ngày sản xuất mới nhất trong
       finished_product_production_data (xem sf_get_recent_production_product_ids()).
       Ở đây chỉ bật/tắt class — toàn bộ phồng/giữ màu/nhạt dần nằm ở CSS .of-prod-flash.

       Gỡ class sau khi animation kết thúc để ô trở lại HOÀN TOÀN giống các ô khác: nếu để
       lại, `background` của keyframe cuối vẫn thắng rule :hover nên di chuột vào ô đó sẽ
       không đổi màu như những ô còn lại.
       --------------------------------------------------------------------------------- */
    function flashRecentlyProduced() {
        var $items = $('.of-prod[data-recent-produced="1"]');
        if (!$items.length) return;

        $items.addClass('of-prod-flash');
        $items.one('animationend', function () { $(this).removeClass('of-prod-flash'); });
        /* Chốt chặn theo thời gian (5.8s của keyframes + 0.4s dư): ô bị bộ lọc tìm kiếm ẩn đi
           (display:none) giữa chừng thì animation dừng và animationend KHÔNG BAO GIỜ bắn — gõ
           tìm kiếm ngay khi vừa vào trang là dính. Không có dòng này thì ô đó giữ nền xanh mãi. */
        setTimeout(function () { $items.removeClass('of-prod-flash'); }, 6200);
    }

})(jQuery);
