/*
 * production_norm.js — view "Định mức" (định mức cho 1 đơn vị sản phẩm).
 * Danh sách sản phẩm → bấm 1 dòng mở drawer XEM (định mức + giá vốn); nút Sửa chuyển sang chế độ sửa.
 * Giá vốn do server tính (pn_cost_summary) — ở đây chỉ hiển thị, không tự cộng lại.
 * Mở thẳng 1 sản phẩm bằng tham số ?pid= (dùng từ cảnh báo "Qui tắc giá" bên Xuất kho bán hàng).
 * Bản điện thoại (production_norm_mobile.js) lấy dữ liệu, lệnh máy chủ và phiếu in ở window.PN_CORE, cuối tệp này.
 */
(function () {
    'use strict';

    var CFG = window.PN_CONFIG || {};
    var products = CFG.products || [];

    /* Thứ tự nhóm khi xem / sửa / in. Phân loại lạ hoặc trống rơi vào "Khác". */
    var GROUPS = [
        { key: 'Nguyên liệu', label: 'Nguyên vật liệu' },
        { key: 'Bao bì trong', label: 'Bao bì trong' },
        { key: 'Bao bì ngoài', label: 'Bao bì ngoài' },
        { key: 'Nhãn', label: 'Nhãn' },
        { key: '', label: 'Khác' }
    ];

    var filters = { q: '', type: 'Sản xuất', category: '', status: '' };
    var materials = null;      // danh mục NVL, nạp 1 lần khi sửa lần đầu
    var current = null;        // dữ liệu định mức đang mở
    var draft = null;          // các dòng đang sửa
    var dirty = false;
    var mode = 'view';
    var openSeq = 0;
    var rowSeq = 0;
    var saving = false;

    var $ = function (id) { return document.getElementById(id); };
    var $rows = $('pn-rows');
    var $modal = $('pn-modal');
    var $body = $('pn-body');
    var $foot = $('pn-foot');
    var $sum = $('pn-sum');
    var $dialog = $modal.querySelector('.pn-dialog');
    var $zoom = $('pn-zoom');

    /* ---------- Tiện ích ---------- */
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function unaccent(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
    }
    function matches(haystack, query) {
        var h = unaccent(haystack);
        return unaccent(query).split(/\s+/).every(function (w) { return !w || h.indexOf(w) !== -1; });
    }
    function toast(msg, kind) {
        if (window.PhotoTools) window.PhotoTools.toast(msg, kind || 'ok');
        else alert(msg);
    }
    var qtyFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 6 });
    var qtyPlain = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 6, useGrouping: false });
    function fmtQty(n) { return qtyFmt.format(Number(n) || 0); }
    function fmtMoney(n) {
        n = Number(n) || 0;
        return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 }).format(n);
    }
    function fmtVnd(n) {
        return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(n) || 0);
    }
    function fmtDate(ymd) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || '');
        return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
    }
    /* Nhận "0,067" lẫn "0.067"; có dấu phẩy thì dấu chấm được hiểu là ngăn nghìn. Sai định dạng → null. */
    function parseQty(raw) {
        var s = String(raw == null ? '' : raw).replace(/\s/g, '');
        if (!s) return null;
        if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
        if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
        var n = Number(s);
        return isFinite(n) ? Math.round(n * 1e6) / 1e6 : null;
    }
    function encodePath(p) { return String(p || '').split('/').map(encodeURIComponent).join('/'); }
    function productImage(p) { return p && p.image_url ? 'public/images/' + encodePath(p.image_url) : ''; }
    function shortName(m) { return String(m.common_material_name || '').trim() || m.material_name || ''; }
    function fullName(m) {
        var full = String(m.material_name || '').trim();
        return full && full !== shortName(m) ? full : '';
    }
    function groupKey(cls) {
        var c = String(cls || '').trim();
        return GROUPS.some(function (g) { return g.key === c; }) ? c : '';
    }
    function grouped(items) {
        return GROUPS.map(function (g) {
            return { key: g.key, label: g.label, items: items.filter(function (it) { return groupKey(it.classification) === g.key; }) };
        }).filter(function (g) { return g.items.length; });
    }
    function duplicatedIds(items) {
        var seen = {}, dup = {};
        items.forEach(function (it) {
            if (seen[it.material_id]) dup[it.material_id] = true;
            seen[it.material_id] = true;
        });
        return dup;
    }

    function post(action, data) {
        var body = new URLSearchParams();
        Object.keys(data || {}).forEach(function (k) { body.append(k, data[k]); });
        return fetch(CFG.baseUrl + action, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: body.toString()
        }).then(function (r) { return r.json(); });
    }

    /* ============================================================
     *  Danh sách
     * ============================================================ */
    function stateOf(p) {
        if (!p.item_count) return 'none';
        return (p.zero_count || p.dup_count) ? 'check' : 'ok';
    }
    function stateChip(p) {
        var s = stateOf(p);
        if (s === 'none') return '<span class="pn-chip is-none">Chưa có định mức</span>';
        if (s === 'ok') return '<span class="pn-chip is-ok">Có định mức</span>';
        var why = [];
        if (p.zero_count) why.push(p.zero_count + ' thành phần định mức 0');
        if (p.dup_count) why.push(p.dup_count + ' dòng trùng');
        return '<span class="pn-chip is-check" title="' + esc(why.join(' · ')) + '">Cần kiểm tra</span>';
    }

    /* Lý do giá vốn chưa đủ (theo kết quả server). */
    function costNotes(c) {
        return [
            c.no_price ? c.no_price + ' thành phần chưa có giá' : '',
            c.zero ? c.zero + ' thành phần đang có định mức 0' : '',
            c.dup ? c.dup + ' thành phần bị trùng' : ''
        ].filter(Boolean);
    }
    function costCell(p) {
        var c = p.cost;
        if (!c || c.status === 'none') return '<td class="pn-c-cost is-none">—</td>';
        var partial = c.status === 'partial';
        return '<td class="pn-c-cost' + (partial ? ' is-partial' : '') + '"' + (partial ? ' title="' + esc(costNotes(c).join(' · ')) + '"' : '') + '>'
            + '<b>' + fmtVnd(c.total) + ' đ</b>' + (partial ? '<small>chưa đủ</small>' : '') + '</td>';
    }

    function baseFiltered() {
        return products.filter(function (p) {
            if (filters.type && p.type !== filters.type) return false;
            if (filters.category && String(p.category_id) !== filters.category) return false;
            if (filters.q && !matches((p.product_name || '') + ' ' + (p.common_product_name || '') + ' ' + (p.product_code || ''), filters.q)) return false;
            return true;
        });
    }

    function renderList() {
        var base = baseFiltered();
        var tabs = [
            { key: '', label: 'Tất cả', test: function () { return true; } },
            { key: 'has', label: 'Có định mức', test: function (p) { return stateOf(p) !== 'none'; } },
            { key: 'none', label: 'Chưa có định mức', test: function (p) { return stateOf(p) === 'none'; } },
            { key: 'check', label: 'Cần kiểm tra', test: function (p) { return stateOf(p) === 'check'; } }
        ];
        $('pn-status').innerHTML = tabs.map(function (t) {
            return '<button type="button" data-status="' + t.key + '" class="' + (filters.status === t.key ? 'active' : '') + '">'
                + t.label + ' <b>' + base.filter(t.test).length + '</b></button>';
        }).join('');

        var test = tabs.filter(function (t) { return t.key === filters.status; })[0].test;
        var list = base.filter(test);
        $('pn-empty').hidden = list.length > 0;
        $rows.innerHTML = list.map(function (p, i) {
            var img = productImage(p);
            var add = !p.item_count && CFG.canEdit;
            return '<tr data-id="' + p.id + '" tabindex="0">'
                + '<td class="pn-c-stt">' + (i + 1) + '</td>'
                + '<td class="pn-c-name"><div class="pn-prod">'
                +   (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="pn-noimg"><i class="fa-solid fa-box"></i></span>')
                +   '<div><strong>' + esc(p.product_name) + '</strong>'
                +   (p.common_product_name && p.common_product_name !== p.product_name ? '<small>' + esc(p.common_product_name) + '</small>' : '')
                +   '</div></div></td>'
                + '<td class="pn-c-cat">' + esc(p.category_name || '—') + '</td>'
                + '<td class="pn-c-unit">' + esc(p.unit || '—') + '</td>'
                + '<td class="pn-c-count' + (p.item_count ? '' : ' is-none') + '">' + (p.item_count || '—') + '</td>'
                + costCell(p)
                + '<td class="pn-c-state">' + stateChip(p) + '</td>'
                + '<td class="pn-c-act"><button type="button" class="pn-btn pn-btn-sm' + (add ? ' pn-btn-soft' : '') + '" data-act="' + (add ? 'add' : 'view') + '">'
                +   (add ? '<i class="fa-solid fa-plus"></i> Thêm' : '<i class="fa-solid fa-eye"></i> Xem') + '</button></td>'
                + '</tr>';
        }).join('');
    }

    function fillCategories() {
        var seen = {}, opts = ['<option value="">Tất cả phân loại</option>'];
        products.slice().sort(function (a, b) { return a.category_id - b.category_id; }).forEach(function (p) {
            if (!p.category_id || seen[p.category_id]) return;
            seen[p.category_id] = true;
            opts.push('<option value="' + p.category_id + '">' + esc(p.category_name) + '</option>');
        });
        $('pn-category').innerHTML = opts.join('');
    }

    $('pn-search').addEventListener('input', function () { filters.q = this.value.trim(); renderList(); });
    $('pn-category').addEventListener('change', function () { filters.category = this.value; renderList(); });
    $('pn-type').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        filters.type = b.getAttribute('data-type');
        Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('active', x === b); });
        renderList();
    });
    $('pn-status').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        filters.status = b.getAttribute('data-status');
        renderList();
    });
    $rows.addEventListener('click', function (e) {
        var tr = e.target.closest('tr'); if (!tr) return;
        var act = e.target.closest('[data-act]');
        openProduct(+tr.getAttribute('data-id'), act && act.getAttribute('data-act') === 'add');
    });
    $rows.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.tagName === 'TR') openProduct(+e.target.getAttribute('data-id'), false);
    });

    /* ============================================================
     *  Drawer
     * ============================================================ */
    function setWide(wide) {
        var label = wide ? 'Thu nhỏ' : 'Phóng to';
        $dialog.classList.toggle('is-wide', wide);
        $zoom.title = label;
        $zoom.setAttribute('aria-label', label);
        $zoom.innerHTML = '<i class="fa-solid fa-' + (wide ? 'compress' : 'expand') + '"></i>';
    }
    $zoom.addEventListener('click', function () {
        var wide = !$dialog.classList.contains('is-wide');
        setWide(wide);
        try { localStorage.setItem('pn_drawer_wide', wide ? '1' : '0'); } catch (e) { }
    });
    try { setWide(localStorage.getItem('pn_drawer_wide') === '1'); } catch (e) { }

    function openProduct(pid, startEdit) {
        var seq = ++openSeq;
        var p = products.filter(function (x) { return x.id === pid; })[0] || {};
        current = null; draft = null; dirty = false; mode = 'view';
        setHead(p);
        $body.innerHTML = '<div class="pn-loading">Đang tải định mức…</div>';
        $foot.innerHTML = '';
        $sum.hidden = true;
        $modal.hidden = false;
        document.body.classList.add('pn-drawer-open');
        post('get_norm', { product_id: pid }).then(function (res) {
            if (seq !== openSeq || $modal.hidden) return;
            if (!res.success) { $body.innerHTML = '<div class="pn-loading">' + esc(res.message || 'Không tải được.') + '</div>'; return; }
            current = res.data;
            setHead(current.product);
            if (startEdit && CFG.canEdit && !current.items.length) startEditing();
            else renderView();
        }).catch(function () {
            if (seq === openSeq) $body.innerHTML = '<div class="pn-loading">Không tải được định mức. Kiểm tra mạng rồi mở lại.</div>';
        });
    }

    function setHead(p) {
        var img = productImage(p), $img = $('pn-head-img');
        $img.hidden = !img;
        if (img) $img.src = img;
        $('pn-title').textContent = p.product_name || 'Định mức';
        $('pn-sub').textContent = 'Định mức cho 1 ' + (p.unit || 'đơn vị') + ' sản phẩm';
    }

    function closeModal() {
        if (saving) return;
        if (mode === 'edit' && dirty && !confirm('Bỏ các thay đổi chưa lưu?')) return;
        $modal.hidden = true;
        $sum.hidden = true;
        document.body.classList.remove('pn-drawer-open');
        current = null; draft = null; dirty = false; mode = 'view';
        openSeq++;
    }
    $('pn-close').addEventListener('click', closeModal);
    $modal.addEventListener('mousedown', function (e) { if (e.target === $modal && mode === 'view') closeModal(); });
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || $modal.hidden) return;
        if (document.querySelector('.pt-gal')) return;      // đang xem ảnh: Esc là của khung ảnh
        closeModal();
    });
    window.addEventListener('beforeunload', function (e) {
        if (mode === 'edit' && dirty) { e.preventDefault(); e.returnValue = ''; }
    });

    /* ---------- Ô giá mua: số + nhãn ngày mua bên dưới ----------
       Chưa từng nhập mua thì server trả giá trong bảng giá NVL (source = 'list') — gắn nhãn khác màu. */
    function priceLabel(price) {
        return (price.source === 'list' ? 'Bảng giá ' : '') + fmtDate(price.date);
    }
    function priceCell(price) {
        if (!price) return '<span class="pn-muted">—</span><span class="pn-date is-empty">Chưa có giá</span>';
        var isList = price.source === 'list';
        var tip = isList ? 'Chưa từng nhập mua — lấy từ bảng giá nguyên vật liệu' : (price.suppliers || '');
        return '<span class="pn-price" title="' + esc(tip) + '">' + fmtMoney(price.price) + ' đ</span>'
            + '<span class="pn-date' + (isList ? ' is-list' : '') + '" title="' + esc(tip) + '">' + priceLabel(price) + '</span>'
            + (price.list_price ? '<span class="pn-diff" title="Bảng giá nguyên vật liệu đang ghi khác giá mua — nên soát lại">Bảng giá: ' + fmtMoney(price.list_price) + ' đ</span>' : '');
    }
    function nameCell(m, extra) {
        var full = fullName(m);
        return '<div class="pn-mname"><div><strong>' + esc(shortName(m)) + '</strong>' + (extra || '')
            + (full ? '<small>' + esc(full) + '</small>' : '') + '</div>'
            + (m.images && m.images.length
                ? '<button type="button" class="pn-imgbtn" data-images="' + m.material_id + '" title="Hình ảnh nguyên liệu"><i class="fa-solid fa-image"></i> ' + m.images.length + '</button>'
                : '')
            + '</div>';
    }
    function showImages(list, materialId) {
        var m = list.filter(function (x) { return String(x.material_id) === String(materialId); })[0];
        if (!m || !window.PhotoTools) return;
        window.PhotoTools.gallery(m.images.map(function (path) {
            return { url: encodePath(path), is_image: true, name: shortName(m) };
        }), 0);
    }

    /* ============================================================
     *  Chế độ XEM
     * ============================================================ */
    function renderView() {
        mode = 'view';
        var items = current.items, dup = duplicatedIds(items), unit = current.product.unit || 'đơn vị';
        var html = '';
        var notes = costNotes(current.cost);

        if (notes.length) {
            html += '<div class="pn-warn"><i class="fa-solid fa-triangle-exclamation"></i> '
                + notes.join(' · ') + ' — giá vốn chưa đủ, cần kiểm tra lại.</div>';
        }
        if (!items.length) html += '<div class="pn-none">Sản phẩm chưa có định mức.</div>';

        html += '<table class="pn-norm pn-viewing"><thead><tr><th class="pn-n-name">Thành phần cấu tạo</th><th class="pn-n-unit">Đơn vị</th>'
            + '<th class="pn-n-qty">Định mức</th><th class="pn-n-price" title="Tổng GTNK ÷ Số lượng của lần Nhập mua hàng hóa gần nhất">Giá mua gần nhất</th>'
            + '<th class="pn-n-amount" title="Định mức × giá">Thành tiền</th></tr></thead><tbody>';

        grouped(items).forEach(function (g) {
            html += '<tr class="pn-group"><td colspan="5">' + g.label + '</td></tr>';
            g.items.forEach(function (it) {
                var flag = (it.quantity <= 0 ? '<em class="pn-flag">định mức 0</em>' : '') + (dup[it.material_id] ? '<em class="pn-flag">bị trùng</em>' : '')
                    + (it.price ? '' : '<em class="pn-flag">chưa có giá</em>');
                html += '<tr><td class="pn-n-name">' + nameCell(it, flag) + '</td>'
                    + '<td class="pn-n-unit">' + esc(it.unit || '—') + '</td>'
                    + '<td class="pn-n-qty">' + fmtQty(it.quantity) + '<small class="pn-unit-m">' + esc(it.unit || '') + '</small></td>'
                    + '<td class="pn-n-price">' + priceCell(it.price) + '</td>'
                    + '<td class="pn-n-amount">' + amountText(it) + '</td></tr>';
            });
        });
        html += cpsxRows(unit) + '</tbody></table>';
        $body.innerHTML = html;
        $sum.innerHTML = sumHtml();
        $sum.hidden = false;

        var empty = !items.length;
        $foot.innerHTML =
            '<label class="pn-check"><input type="checkbox" id="pn-withcost"> Kèm giá mua, CPSX và giá vốn khi chụp / in</label>'
            + '<span class="pn-spacer"></span>'
            + '<button type="button" class="pn-btn" data-foot="copy"' + (empty ? ' disabled' : '') + '><i class="fa-solid fa-camera"></i> Sao chép ảnh</button>'
            + '<button type="button" class="pn-btn" data-foot="print"' + (empty ? ' disabled' : '') + '><i class="fa-solid fa-print"></i> In</button>'
            + (CFG.canEdit ? '<button type="button" class="pn-btn pn-btn-primary" data-foot="edit"><i class="fa-solid fa-pen"></i> ' + (empty ? 'Thêm định mức' : 'Sửa') + '</button>' : '')
            + '<button type="button" class="pn-btn" data-foot="close">Đóng</button>';
    }

    function amountText(it) {
        return it.price ? fmtMoney(it.quantity * it.price.price) + ' đ' : '<span class="pn-muted">—</span>';
    }

    /* 3 ô tổng: Tổng giá vốn · Giá xuất xưởng · Hệ số biên độ (= Giá xuất xưởng ÷ Giá vốn). Dùng cho drawer và phiếu. */
    function sumHtml() {
        var c = current.cost, sell = Number(current.sell_price) || 0, unit = current.product.unit || 'đơn vị';
        var has = c.status !== 'none', partial = c.status === 'partial';
        var ratio = { value: '—', note: 'Giá xuất xưởng ÷ Giá vốn', cls: '' };
        if (has && c.total > 0 && sell > 0) {
            var r = sell / c.total, pct = Math.round((r - 1) * 100);
            ratio.value = '×' + r.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            ratio.note = (r >= 1 ? '+' + pct + '% trên giá vốn' : 'Thấp hơn giá vốn ' + Math.abs(pct) + '%') + (partial ? ' (tạm tính)' : '');
            ratio.cls = r < 1 ? 'is-bad' : (partial ? 'is-warn' : '');
        }
        return [
            {
                label: 'Tổng giá vốn', value: has ? fmtVnd(c.total) + ' đ' : '—',
                note: !has ? 'Chưa có định mức' : (partial ? 'Chưa đủ thành phần' : 'cho 1 ' + unit), cls: partial ? 'is-warn' : ''
            },
            {
                label: 'Giá xuất xưởng', value: sell > 0 ? fmtVnd(sell) + ' đ' : '—',
                note: sell > 0 ? 'theo Quản lý sản phẩm' : 'Chưa nhập ở Quản lý sản phẩm', cls: ''
            },
            { label: 'Hệ số biên độ', value: ratio.value, note: ratio.note, cls: ratio.cls }
        ].map(function (b) {
            return '<div class="' + b.cls + '"><span>' + b.label + '</span><b>' + b.value + '</b><small>' + esc(b.note) + '</small></div>';
        }).join('');
    }

    function cpsxRows(unit) {
        var c = current.cpsx;
        return '<tr class="pn-group"><td colspan="5">CPSX</td></tr>'
            + '<tr><td class="pn-n-name"><div class="pn-mname"><div><strong>Chi phí sản xuất</strong>'
            + (c.excluded ? '<small>Sản phẩm này không tính CPSX</small>' : '') + '</div></div></td>'
            + '<td class="pn-n-unit">đ/' + esc(unit) + '</td>'
            + '<td class="pn-n-qty">' + fmtMoney(c.value) + '<small class="pn-unit-m">đ/' + esc(unit) + '</small></td>'
            + '<td class="pn-n-price"><span class="pn-muted">—</span></td>'
            + '<td class="pn-n-amount">' + fmtMoney(c.value) + ' đ</td></tr>';
    }

    /* ============================================================
     *  Chế độ SỬA
     * ============================================================ */
    function startEditing() {
        mode = 'edit';
        dirty = false;
        draft = current.items.map(function (it) {
            var row = {};
            Object.keys(it).forEach(function (k) { row[k] = it[k]; });
            row.key = ++rowSeq;
            row.text = qtyPlain.format(it.quantity);
            return row;
        });
        renderEdit();
        if (!materials) {
            post('list_materials', {}).then(function (res) {
                if (res.success) { materials = res.data; renderSuggest(); }
                else toast(res.message || 'Không tải được danh mục nguyên vật liệu.', 'err');
            }).catch(function () { toast('Không tải được danh mục nguyên vật liệu.', 'err'); });
        }
    }

    function renderEdit() {
        $sum.hidden = true;     // đang sửa dở thì giá vốn cũ không còn đúng — hiện lại sau khi lưu / hủy
        $body.innerHTML =
            '<table class="pn-norm pn-editing"><thead><tr><th class="pn-n-drag"></th><th class="pn-n-name">Thành phần cấu tạo</th><th class="pn-n-unit">Đơn vị</th>'
            + '<th class="pn-n-qty">Định mức</th><th class="pn-n-price">Giá mua gần nhất</th><th class="pn-n-del"></th></tr></thead><tbody id="pn-edit-rows"></tbody></table>'
            + '<div class="pn-add"><label class="pn-search"><i class="fa-solid fa-plus"></i>'
            + '<input type="search" id="pn-add-input" placeholder="Thêm thành phần: gõ tên nguyên liệu, bao bì, nhãn..." autocomplete="off"></label>'
            + '<ul class="pn-suggest" id="pn-suggest" hidden></ul></div>';
        $foot.innerHTML =
            '<span class="pn-hint">CPSX dùng chung, sửa ở "Nhập giá vốn sản xuất".</span><span class="pn-spacer"></span>'
            + '<button type="button" class="pn-btn" data-foot="cancel">Hủy</button>'
            + '<button type="button" class="pn-btn pn-btn-primary" data-foot="save"><i class="fa-solid fa-floppy-disk"></i> Lưu định mức</button>';
        renderEditRows();
        bindAdd();
    }

    function renderEditRows() {
        var tbody = $('pn-edit-rows');
        if (!tbody) return;
        if (!draft.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="pn-none">Chưa có thành phần. Thêm ở ô bên dưới.</td></tr>';
            return;
        }
        var dup = duplicatedIds(draft);
        tbody.innerHTML = grouped(draft).map(function (g) {
            return '<tr class="pn-group"><td colspan="6">' + g.label + '</td></tr>' + g.items.map(function (it) {
                return '<tr data-key="' + it.key + '" data-group="' + esc(g.key) + '" class="' + (dup[it.material_id] ? 'is-dup' : '') + '">'
                    + '<td class="pn-n-drag"><span class="pn-handle" title="Kéo để đổi thứ tự"><i class="fa-solid fa-grip-vertical"></i></span></td>'
                    + '<td class="pn-n-name">' + nameCell(it, dup[it.material_id] ? '<em class="pn-flag">bị trùng</em>' : '') + '</td>'
                    + '<td class="pn-n-unit">' + esc(it.unit || '—') + '</td>'
                    + '<td class="pn-n-qty"><input type="text" inputmode="decimal" class="pn-qty" value="' + esc(it.text) + '" placeholder="0" aria-label="Định mức ' + esc(shortName(it)) + '">'
                    +   '<small class="pn-unit-m">' + esc(it.unit || '') + '</small></td>'
                    + '<td class="pn-n-price">' + priceCell(it.price) + '</td>'
                    + '<td class="pn-n-del"><button type="button" class="pn-del" title="Bỏ thành phần"><i class="fa-solid fa-trash"></i></button></td>'
                    + '</tr>';
            }).join('');
        }).join('');
    }

    function draftByKey(key) { return draft.filter(function (r) { return r.key === +key; })[0]; }

    /* ---------- Ô "Thêm thành phần" ---------- */
    var suggestList = [], suggestIdx = 0;
    function renderSuggest() {
        var input = $('pn-add-input'), ul = $('pn-suggest');
        if (!input || !ul) return;
        var q = input.value.trim();
        if (!q) { ul.hidden = true; suggestList = []; return; }
        if (!materials) { ul.hidden = false; ul.innerHTML = '<li class="pn-muted">Đang tải danh mục…</li>'; return; }
        var used = {};
        draft.forEach(function (r) { used[r.material_id] = true; });
        suggestList = materials.filter(function (m) {
            return !used[m.id] && matches((m.material_name || '') + ' ' + (m.common_material_name || '') + ' ' + (m.material_code || ''), q);
        }).slice(0, 20);
        suggestIdx = Math.min(suggestIdx, Math.max(0, suggestList.length - 1));
        ul.hidden = false;
        ul.innerHTML = suggestList.length ? suggestList.map(function (m, i) {
            return '<li data-i="' + i + '" class="' + (i === suggestIdx ? 'active' : '') + '"><span>' + esc(shortName(m)) + '</span>'
                + '<small>' + esc((m.classification || 'Khác') + ' · ' + (m.unit || '—')) + '</small></li>';
        }).join('') : '<li class="pn-muted">Không tìm thấy (hoặc đã có trong định mức).</li>';
        var active = ul.querySelector('li.active');
        if (active) active.scrollIntoView({ block: 'nearest' });
    }
    function addMaterial(i) {
        var m = suggestList[i];
        if (!m) return;
        var row = {
            key: ++rowSeq, id: 0, material_id: m.id, material_name: m.material_name, common_material_name: m.common_material_name,
            unit: m.unit, classification: m.classification, price: m.price, images: m.images, text: ''
        };
        draft.push(row);
        dirty = true;
        $('pn-add-input').value = '';
        renderSuggest();
        renderEditRows();
        var input = $body.querySelector('tr[data-key="' + row.key + '"] .pn-qty');
        if (input) { input.focus(); input.scrollIntoView({ block: 'nearest' }); }
    }
    function bindAdd() {
        var input = $('pn-add-input'), ul = $('pn-suggest');
        input.addEventListener('input', function () { suggestIdx = 0; renderSuggest(); });
        input.addEventListener('focus', renderSuggest);
        input.addEventListener('blur', function () { ul.hidden = true; });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!suggestList.length) return;
                suggestIdx = (suggestIdx + (e.key === 'ArrowDown' ? 1 : suggestList.length - 1)) % suggestList.length;
                renderSuggest();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                addMaterial(suggestIdx);
            }
        });
        // mousedown + preventDefault: chọn xong trước khi ô nhập mất focus.
        ul.addEventListener('mousedown', function (e) {
            e.preventDefault();
            var li = e.target.closest('li[data-i]');
            if (li) addMaterial(+li.getAttribute('data-i'));
        });
    }

    $body.addEventListener('input', function (e) {
        if (!e.target.classList.contains('pn-qty')) return;
        var tr = e.target.closest('tr'), row = draftByKey(tr.getAttribute('data-key'));
        if (!row) return;
        row.text = e.target.value;
        dirty = true;
        e.target.classList.remove('is-error');
    });
    $body.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || !e.target.classList.contains('pn-qty')) return;
        e.preventDefault();
        var all = Array.prototype.slice.call($body.querySelectorAll('.pn-qty'));
        var next = all[all.indexOf(e.target) + 1] || $('pn-add-input');
        next.focus();
        if (next.select) next.select();
    });
    $body.addEventListener('click', function (e) {
        var img = e.target.closest('[data-images]');
        if (img) {
            showImages(mode === 'edit' ? draft : current.items, img.getAttribute('data-images'));
            return;
        }
        var del = e.target.closest('.pn-del');
        if (del) {
            var key = +del.closest('tr').getAttribute('data-key');
            draft = draft.filter(function (r) { return r.key !== key; });
            dirty = true;
            renderEditRows();
        }
    });

    /* ---------- Kéo đổi thứ tự trong cùng nhóm (chuột + cảm ứng) ---------- */
    $body.addEventListener('pointerdown', function (e) {
        var handle = e.target.closest('.pn-handle');
        if (!handle || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault();
        var tr = handle.closest('tr');
        var group = tr.getAttribute('data-group');
        var moved = false;
        tr.classList.add('is-dragging');

        function move(ev) {
            var hit = document.elementFromPoint(ev.clientX, ev.clientY);
            var over = hit && hit.closest('#pn-edit-rows tr[data-key]');
            if (!over || over === tr || over.getAttribute('data-group') !== group) return;
            var box = over.getBoundingClientRect();
            var before = ev.clientY < box.top + box.height / 2;
            over.parentNode.insertBefore(tr, before ? over : over.nextSibling);
            moved = true;
        }
        function up() {
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', up);
            document.removeEventListener('pointercancel', up);
            tr.classList.remove('is-dragging');
            if (!moved) return;
            var order = Array.prototype.map.call($body.querySelectorAll('#pn-edit-rows tr[data-key]'), function (x) { return +x.getAttribute('data-key'); });
            draft.sort(function (a, b) { return order.indexOf(a.key) - order.indexOf(b.key); });
            dirty = true;
        }
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
        document.addEventListener('pointercancel', up);
    });

    /* ---------- Lưu ---------- */
    function save() {
        if (saving) return;
        // Lưu theo đúng thứ tự đang thấy (đã gom nhóm).
        var ordered = [];
        grouped(draft).forEach(function (g) { ordered = ordered.concat(g.items); });

        var bad = null, zero = 0;
        var items = ordered.map(function (r) {
            var qty = parseQty(r.text);
            if (qty === null) {
                var input = $body.querySelector('tr[data-key="' + r.key + '"] .pn-qty');
                if (input) { input.classList.add('is-error'); if (!bad) bad = input; }
            } else if (qty === 0) zero++;
            return { id: r.id, material_id: r.material_id, quantity: qty };
        });
        if (bad) { bad.focus(); toast('Còn thành phần chưa nhập định mức hoặc nhập sai số.', 'err'); return; }
        if (Object.keys(duplicatedIds(ordered)).length) { toast('Có thành phần bị trùng. Gộp lại thành một dòng rồi lưu.', 'err'); return; }
        if (!items.length) {
            if (!current.items.length) { toast('Chưa có thành phần nào để lưu.', 'warn'); return; }
            if (!confirm('Xoá toàn bộ định mức của sản phẩm này?')) return;
        } else if (zero && !confirm('Còn ' + zero + ' thành phần có định mức 0. Vẫn lưu?')) {
            return;
        }

        saving = true;
        var btn = $foot.querySelector('[data-foot="save"]');
        btn.disabled = true;
        post('save_norm', { product_id: current.product.id, version: current.version, items: JSON.stringify(items) }).then(function (res) {
            saving = false;
            if (!res.success) {
                btn.disabled = false;
                toast(res.message || 'Không lưu được.', 'err');
                return;
            }
            current = res.data;
            draft = null;
            dirty = false;
            takeRow(res.row);
            renderView();
            toast('Đã lưu định mức.', 'ok');
        }).catch(function () {
            saving = false;
            btn.disabled = false;
            toast('Chưa lưu được: lỗi kết nối.', 'err');
        });
    }

    /** Một sản phẩm vừa lưu xong: thay dòng của nó trong danh sách. */
    function takeRow(row) {
        if (!row) return;
        products = products.map(function (p) { return p.id === row.id ? row : p; });
        renderList();
    }

    /* ============================================================
     *  Phiếu để Sao chép ảnh / In
     * ============================================================ */
    function buildSheet(withCost) {
        var p = current.product, unit = p.unit || 'đơn vị', n = 0, cols = withCost ? 6 : 4;
        var company = CFG.company || {};
        var rows = grouped(current.items).map(function (g) {
            return '<tr class="pn-s-group"><td colspan="' + cols + '">' + g.label + '</td></tr>' + g.items.map(function (it) {
                return '<tr><td class="c">' + (++n) + '</td><td>' + esc(shortName(it)) + '</td><td class="c">' + esc(it.unit || '') + '</td>'
                    + '<td class="r">' + fmtQty(it.quantity) + '</td>'
                    + (withCost
                        ? '<td class="r">' + (it.price ? fmtMoney(it.price.price) + ' đ<small>' + priceLabel(it.price) + '</small>' : '—') + '</td>'
                            + '<td class="r">' + (it.price ? fmtMoney(it.quantity * it.price.price) + ' đ' : '—') + '</td>'
                        : '')
                    + '</tr>';
            }).join('');
        }).join('');
        if (withCost) {
            rows += '<tr class="pn-s-group"><td colspan="6">CPSX</td></tr>'
                + '<tr><td class="c">' + (++n) + '</td><td>Chi phí sản xuất</td><td class="c">đ/' + esc(unit) + '</td>'
                + '<td class="r">' + fmtMoney(current.cpsx.value) + '</td><td class="r">—</td><td class="r">' + fmtMoney(current.cpsx.value) + ' đ</td></tr>';
        }
        var notes = costNotes(current.cost);
        var totals = !withCost ? '' : '<div class="pn-s-sum">' + sumHtml() + '</div>'
            + (notes.length ? '<p class="pn-s-note">Giá vốn chưa đủ: ' + notes.join(' · ') + '.</p>' : '');
        var now = new Date();
        var today = ('0' + now.getDate()).slice(-2) + '/' + ('0' + (now.getMonth() + 1)).slice(-2) + '/' + now.getFullYear();
        return '<div class="pn-sheet">'
            + '<div class="pn-s-head"><img src="public/images/logo/logo_vat_png.png" alt=""><div><b>' + esc(company.company_name) + '</b><span>' + esc(company.company_address) + '</span></div></div>'
            + '<h3>ĐỊNH MỨC SẢN PHẨM</h3>'
            + '<p class="pn-s-product">' + esc(p.product_name) + '</p>'
            + '<p class="pn-s-per">Định mức cho 1 ' + esc(unit) + ' sản phẩm</p>'
            + '<table><thead><tr><th class="c">STT</th><th>Thành phần</th><th class="c">Đơn vị</th><th class="r">Định mức</th>'
            + (withCost ? '<th class="r">Giá mua gần nhất</th><th class="r">Thành tiền</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table>'
            + totals
            + '<p class="pn-s-foot">Ngày lập phiếu: ' + today + '</p>'
            + '</div>';
    }

    function mountSheet(withCost) {
        var root = $('pn-sheet-root');
        root.innerHTML = buildSheet(withCost);
        var imgs = Array.prototype.slice.call(root.querySelectorAll('img'));
        return Promise.all(imgs.map(function (img) {
            return img.complete ? Promise.resolve() : new Promise(function (done) { img.onload = img.onerror = done; });
        })).then(function () { return root.firstChild; });
    }

    function copyImage(btn) {
        if (typeof window.html2canvas !== 'function') { toast('Không tải được công cụ chụp ảnh. Kiểm tra mạng.', 'err'); return; }
        var withCost = $('pn-withcost').checked;
        var name = 'dinh-muc-' + unaccent(current.product.product_name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
        btn.disabled = true;
        var blob = mountSheet(withCost).then(function (el) {
            return window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
        }).then(function (canvas) {
            return new Promise(function (resolve, reject) {
                canvas.toBlob(function (b) { if (b) resolve(b); else reject(new Error('no blob')); }, 'image/png');
            });
        });
        function download() {
            return blob.then(function (b) {
                var a = document.createElement('a');
                a.href = URL.createObjectURL(b);
                a.download = name;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
                toast('Trình duyệt không cho chép ảnh — đã tải ảnh về máy.', 'warn');
            });
        }
        var done;
        if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
            // Đưa thẳng Promise vào ClipboardItem để không mất "cử chỉ người dùng" trong lúc chờ chụp.
            try {
                done = navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
                    .then(function () { toast('Đã sao chép ảnh — dán (Ctrl+V) vào nơi cần gửi.', 'ok'); }, download);
            } catch (e) { done = download(); }
        } else {
            done = download();
        }
        done.catch(function () { toast('Không chụp được ảnh.', 'err'); })
            .then(function () { btn.disabled = false; });
    }

    function printSheet() {
        mountSheet($('pn-withcost').checked).then(function () {
            document.body.classList.add('pn-printing');
            window.print();
        });
    }
    window.addEventListener('afterprint', function () { document.body.classList.remove('pn-printing'); });

    $foot.addEventListener('click', function (e) {
        var b = e.target.closest('[data-foot]'); if (!b || !current) return;
        var act = b.getAttribute('data-foot');
        if (act === 'close') closeModal();
        else if (act === 'edit') startEditing();
        else if (act === 'copy') copyImage(b);
        else if (act === 'print') printSheet();
        else if (act === 'save') save();
        else if (act === 'cancel') {
            if (dirty && !confirm('Bỏ các thay đổi chưa lưu?')) return;
            dirty = false; draft = null;
            renderView();
        }
    });

    /* ============================================================
     *  Cho bản điện thoại: cùng danh sách, cùng lệnh máy chủ, cùng phiếu in với bản máy tính.
     * ============================================================ */
    /** Máy chủ không nhận thì ném lỗi kèm câu máy chủ trả về, err.res = cả câu trả lời. Mất mạng: TypeError của fetch. */
    function call(action, data) {
        return post(action, data).then(function (res) {
            if (res && res.success) return res;
            var err = new Error((res && res.message) || 'Máy chủ chưa làm được việc này. Thử lại.');
            err.res = res;
            throw err;
        });
    }
    window.PN_CORE = {
        canEdit: !!CFG.canEdit,
        company: CFG.company || {},
        /** Trang "Công thức sản xuất", nối thêm mã món. Rỗng: người này không vào được màn đó. */
        formulaUrl: CFG.formulaUrl || '',
        products: function () { return products; },
        call: call,
        /** Lấy lại cả danh sách từ máy chủ. */
        reload: function () { return call('list_products').then(function (res) { products = res.data; renderList(); }); },
        takeRow: takeRow,
        /** Danh mục nguyên vật liệu kèm giá, hình. Tải một lần, dùng chung với ô "Thêm thành phần". */
        materials: function () { return materials ? Promise.resolve(materials) : call('list_materials').then(function (res) { materials = res.data; return materials; }); },
        stateOf: stateOf,
        costNotes: costNotes,
        grouped: grouped,
        duplicatedIds: duplicatedIds,
        shortName: shortName,
        fullName: fullName,
        productImage: productImage,
        encodePath: encodePath,
        /** Phiếu A4 của một sản phẩm. data = câu trả lời của get_norm. */
        sheetHtml: function (data, withCost) {
            var keep = current, html;
            current = data;
            html = buildSheet(withCost);
            current = keep;
            return html;
        },
        /** Mở một sản phẩm ở bản máy tính (lúc kéo cửa sổ rộng ra). */
        open: function (pid) { openProduct(pid, false); }
    };

    fillCategories();
    renderList();

    var wanted = +new URLSearchParams(window.location.search).get('pid');
    if (wanted > 0) openProduct(wanted, false);
})();
