(function () {
    'use strict';

    const CFG = window.INVENTORY_CONFIG || { baseUrl: '?mod=inventory_management&controllers=inventory_management&action=' };
    const INITIAL = window.INVENTORY_DATA || { planDate: '', history: [], typeImport: 'fg_receipt_production' };
    const TYPE_IMPORT = INITIAL.typeImport || 'fg_receipt_production';

    const addedProducts = new Set();
    let dropdownItems = [];
    let activeIdx = -1;
    let editingBatchKey = null; // null = chế độ Ghi mới; chuỗi = đang sửa batch này
    // Danh sách sản phẩm người dùng đang gõ dở TRƯỚC khi bấm "Sửa" ở bảng Lịch sử. Chế độ Sửa dùng lại
    // chính khung danh sách này nên phải cất bản đang gõ đi; Hủy / Sửa xong thì trả lại đúng như cũ
    // (trước đây Hủy xoá sạch rồi nạp lại từ kế hoạch sản xuất -> mất sản phẩm vừa nhập).
    let draftBeforeEdit = null;
    let historyPage = 1;
    let pageSize = 10; // số dòng/trang — đổi qua select #hf-page-size
    // Bộ lọc lịch sử (client-side trên INITIAL.history đã nạp sẵn).
    const histFilter = { keyword: '', dateFrom: '', dateTo: '' };

    const $search      = document.getElementById('search-product');
    const $dropdown    = document.getElementById('search-dropdown');
    const $searchClear = document.getElementById('search-clear');
    const $searchArrow = document.getElementById('search-arrow');
    const $list     = document.getElementById('list-product');
    const $btnRec   = document.getElementById('btn-record');
    const $btnEdit  = document.getElementById('btn-edit');
    const $histBody = document.getElementById('history-tbody');
    const $histPager = document.getElementById('history-pagination');
    const $hfDateFrom = document.getElementById('hf-date-from');
    const $hfDateTo   = document.getElementById('hf-date-to');
    const $hfPageSize = document.getElementById('hf-page-size');
    const $hfReset    = document.getElementById('hf-reset');
    const $hfCount    = document.getElementById('hf-count');
    const $hfKeyword    = document.getElementById('hf-keyword');
    const $hfKeywordBtn = document.getElementById('hf-keyword-btn');
    const $hfKeywordPop = document.getElementById('hf-keyword-pop');
    const $banner   = document.getElementById('edit-batch-banner');
    const $bannerLb = document.getElementById('edit-batch-label');
    const $btnCancelEdit = document.getElementById('cancel-edit-batch');
    const $dateTime = document.getElementById('record-datetime');

    // ---------- Helpers ----------
    function postForm(action, payload) {
        const body = new URLSearchParams();
        Object.keys(payload || {}).forEach(k => body.append(k, payload[k]));
        return fetch(CFG.baseUrl + action, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString()
        }).then(r => r.json());
    }

    function debounce(fn, wait) {
        let t;
        return function () {
            const ctx = this, args = arguments;
            clearTimeout(t);
            t = setTimeout(() => fn.apply(ctx, args), wait);
        };
    }

    function escapeHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // Textarea tự giãn chiều dọc theo nội dung
    function autoResize(el) {
        if (!el || el.tagName !== 'TEXTAREA') return;
        el.style.height = 'auto';
        el.style.height = el.scrollHeight + 'px';
    }

    function buildInterpretation(name, date) {
        return 'Nhập kho sản lượng ' + name + ' ngày ' + date;
    }

    // ---------- Datetime picker helpers ----------
    function pad2(n) { return String(n).padStart(2, '0'); }

    function nowLocalValue() {
        const d = new Date();
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
             + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }

    function parseLocalValue(v) {
        const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(v || ''));
        if (!m) return null;
        return { y: m[1], M: m[2], d: m[3], h: m[4], min: m[5], s: m[6] || '00' };
    }

    function pickerToDateVN() {
        const p = parseLocalValue($dateTime.value);
        if (!p) return INITIAL.planDate || '';
        return p.d + '/' + p.M + '/' + p.y;
    }

    function pickerToMysql() {
        const p = parseLocalValue($dateTime.value);
        if (!p) return '';
        return p.y + '-' + p.M + '-' + p.d + ' ' + p.h + ':' + p.min + ':' + p.s;
    }

    function pickerToDateYMD() {
        const p = parseLocalValue($dateTime.value);
        if (!p) return '';
        return p.y + '-' + p.M + '-' + p.d;
    }

    // Thay thế chuỗi "dd/mm/yyyy" trong mọi .input-interpretation bằng ngày mới
    function syncInterpretationsDate() {
        const dateVN = pickerToDateVN();
        INITIAL.planDate = dateVN;
        const dateRe = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/;
        $list.querySelectorAll('.input-interpretation').forEach(inp => {
            if (dateRe.test(inp.value)) {
                inp.value = inp.value.replace(dateRe, dateVN);
                autoResize(inp);
            }
        });
    }

    function mysqlToLocalValue(s) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2}):(\d{2}):(\d{2})$/.exec(String(s || ''));
        if (!m) return null;
        return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
    }

    // ---------- Search ----------
    function updateSearchClear() {
        if ($searchClear) $searchClear.style.display = $search.value.trim() ? '' : 'none';
    }

    const runSearch = debounce(function () {
        updateSearchClear();
        const kw = $search.value.trim();
        if (kw === '') { hideDropdown(); return; }
        postForm('search_product', { keyword: kw }).then(res => {
            renderDropdown(res.data || []);
        });
    }, 220);

    function renderDropdown(items) {
        dropdownItems = items;
        activeIdx = -1;
        if (!items.length) {
            $dropdown.innerHTML = '<li class="empty">Không tìm thấy sản phẩm</li>';
        } else {
            $dropdown.innerHTML = items.map((it, i) =>
                `<li data-id="${it.id}" data-idx="${i}">${escapeHtml(it.product_name)}</li>`
            ).join('');
        }
        $dropdown.classList.add('active');
        if ($searchArrow) $searchArrow.classList.add('open');
    }

    function hideDropdown() {
        $dropdown.classList.remove('active');
        $dropdown.innerHTML = '';
        activeIdx = -1;
        if ($searchArrow) $searchArrow.classList.remove('open');
    }

    function selectDropdownItem(el) {
        const id = parseInt(el.getAttribute('data-id'), 10);
        if (!id || Number.isNaN(id)) return;
        if (addedProducts.has(id)) {
            alert('Sản phẩm đã có trong danh sách.');
            hideDropdown();
            return;
        }
        // Gửi kèm NGÀY của "Ngày giờ ghi" + loại phiếu: server đối chiếu lịch sử và trả `same_day` = các lần sản phẩm
        // này đã được ghi trong cùng ngày -> hiện thông báo nổi để người dùng khỏi nhập trùng.
        postForm('get_product', { product_id: id, date: pickerToDateYMD(), type_import: TYPE_IMPORT }).then(res => {
            if (!res.success) { alert(res.message || 'Lỗi'); return; }
            addProductItem({
                product_id:    res.data.product_id,
                product_name:  res.data.product_name,
                image_url:     res.data.image_url,
                quantity:      '',
                plan_date:     res.data.plan_date || INITIAL.planDate,
                current_stock: res.data.current_stock
            });
            $search.value = '';
            hideDropdown();
            updateSearchClear();
            if (res.data.same_day && res.data.same_day.length) {
                showSeenToast(res.data.product_name, res.data.same_day, res.data.same_day_date);
            }
        });
    }

    // ---------- Thông báo nổi "X đã nhập trước đó lúc HH:MM" ----------
    // Hiện khi chọn 1 sản phẩm mà trong CÙNG NGÀY (ngày của "Ngày giờ ghi") đã có phiếu ghi sản phẩm đó.
    // KHÔNG tự tắt — phải bấm "Đã hiểu" để chắc người dùng đã đọc (mục đích: khỏi nhập trùng). Nhiều sản phẩm
    // chọn liên tiếp thì xếp chồng, mỗi sản phẩm 1 thẻ. Chưa lưu người ghi (phiếu cũ) thì chỉ báo giờ.
    function showSeenToast(productName, entries, dateVN) {
        let box = document.getElementById('im-seen-box');
        if (!box) {
            box = document.createElement('div');
            box.id = 'im-seen-box';
            box.className = 'im-seen-box';
            box.setAttribute('aria-live', 'assertive');
            document.body.appendChild(box);
        }
        const MAX_LINES = 3;
        const shown = entries.slice(0, MAX_LINES);
        const lines = shown.map(e => {
            const who = String(e.by || '').trim();
            const qty = Number(e.quantity);
            const qtyTxt = Number.isFinite(qty) && qty > 0 ? ' <span class="im-seen-qty">· SL ' + fmtStock(qty) + '</span>' : '';
            const when = '<b>' + escapeHtml(e.time || '') + '</b>';
            return '<li>' + (who ? '<b>' + escapeHtml(who) + '</b> đã' : 'Đã') + ' nhập trước đó lúc ' + when + qtyTxt + '</li>';
        });
        if (entries.length > MAX_LINES) {
            lines.push('<li class="im-seen-more">… và ' + (entries.length - MAX_LINES) + ' lần khác trong ngày</li>');
        }
        // Chọn ngày khác hôm nay (ghi bù ngày cũ) thì nói rõ là ngày nào, kẻo tưởng là hôm nay.
        const d = new Date();
        const todayVN = pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
        const dateNote = (dateVN && dateVN !== todayVN) ? ' <span class="im-seen-date">— ngày ' + escapeHtml(dateVN) + '</span>' : '';

        const card = document.createElement('div');
        card.className = 'im-seen';
        card.setAttribute('role', 'alert');
        card.innerHTML =
            '<i class="fa-solid fa-circle-info im-seen-ic" aria-hidden="true"></i>'
          + '<div class="im-seen-body">'
          +   '<div class="im-seen-title">' + escapeHtml(productName || '') + dateNote + '</div>'
          +   '<ul class="im-seen-list">' + lines.join('') + '</ul>'
          + '</div>'
          + '<button type="button" class="im-seen-ok">Đã hiểu</button>';
        box.appendChild(card);

        const dong = () => {
            card.classList.add('is-out');
            setTimeout(() => card.remove(), 180);
        };
        card.querySelector('.im-seen-ok').addEventListener('click', dong);
    }

    $search.addEventListener('input', runSearch);
    $search.addEventListener('focus', function () {
        if ($search.value.trim() !== '' && dropdownItems.length) {
            $dropdown.classList.add('active');
        }
    });
    $search.addEventListener('keydown', function (e) {
        if (!$dropdown.classList.contains('active')) return;
        const items = $dropdown.querySelectorAll('li:not(.empty)');
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            activeIdx = (activeIdx + 1) % items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            activeIdx = (activeIdx - 1 + items.length) % items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            // Enter hoặc Tab đều chọn item đang active (hoặc item đầu nếu chưa di chuyển).
            const idx = activeIdx >= 0 ? activeIdx : 0;
            if (items[idx]) { e.preventDefault(); selectDropdownItem(items[idx]); }
            return;
        } else if (e.key === 'Escape') {
            hideDropdown();
            return;
        } else {
            return;
        }
        items.forEach(li => li.classList.remove('active'));
        items[activeIdx].classList.add('active');
        items[activeIdx].scrollIntoView({ block: 'nearest' });
    });

    $dropdown.addEventListener('click', function (e) {
        const li = e.target.closest('li');
        if (!li || li.classList.contains('empty')) return;
        selectDropdownItem(li);
    });

    document.addEventListener('click', function (e) {
        if (!e.target.closest('.wp-search')) hideDropdown();
    });

    // Arrow: xổ danh sách sản phẩm theo kế hoạch hôm nay
    if ($searchArrow) {
        $searchArrow.addEventListener('click', (e) => {
            e.stopPropagation();
            if ($dropdown.classList.contains('active')) { hideDropdown(); return; }
            $searchArrow.disabled = true;
            postForm('get_all_products', {}).then(res => {
                $searchArrow.disabled = false;
                if (!res || !res.success || !Array.isArray(res.data)) return;
                renderDropdown(res.data.map(p => ({ id: parseInt(p.id, 10), product_name: p.product_name })));
            }).catch(() => { $searchArrow.disabled = false; });
        });
    }

    // Clear: xóa keyword, đóng dropdown
    if ($searchClear) {
        $searchClear.addEventListener('click', () => {
            $search.value = '';
            hideDropdown();
            updateSearchClear();
            $search.focus();
        });
    }

    // ---------- Render product-item ----------
    function fmtStock(n) {
        if (!Number.isFinite(n)) return '—';
        return n.toLocaleString('vi-VN');
    }

    // products.image_url lưu đường dẫn TƯƠNG ĐỐI với public/images/ (vd 'product_profile/VAT_Tea/ABC.png').
    // Mã hoá từng đoạn để tên file có dấu cách / ký tự lạ (# ? %) vẫn tải được; rỗng = chưa có ảnh.
    function productImageSrc(u) {
        u = String(u == null ? '' : u).trim();
        if (!u) return '';
        return 'public/images/' + u.split('/').map(encodeURIComponent).join('/');
    }
    const PROD_IMG_PLACEHOLDER = '<i class="fa-solid fa-box" aria-hidden="true"></i>';

    function addProductItem(p) {
        const pid = p.product_id;
        const qty = (p.quantity === 0 || p.quantity) ? p.quantity : '';
        const name = p.product_name || '';
        // Ngày trong .input-interpretation luôn bám theo #record-datetime tại thời điểm thêm,
        // fallback về plan_date từ server nếu picker chưa init.
        const date = pickerToDateVN() || p.plan_date || INITIAL.planDate || '';
        const interp = (p.interpretation && p.interpretation !== '') ? p.interpretation : buildInterpretation(name, date);
        const importId = p.import_id ? p.import_id : '';
        const planId   = p.plan_id   ? p.plan_id   : '';

        const stock = (p.current_stock !== undefined && p.current_stock !== null)
            ? parseFloat(p.current_stock) : null;
        const qtyNum = parseFloat(qty) || 0;
        const stockHtml = Number.isFinite(stock) ? `
            <div class="wp-stock-info">
                <span>Tồn trước nhập: <strong>${fmtStock(stock)}</strong></span>
                <span>Tồn sau nhập: <strong class="val-stock-after">${fmtStock(stock + qtyNum)}</strong></span>
            </div>` : '';

        // Ảnh sản phẩm nằm ở ô TRỐNG bên trái "Số lượng" (bo góc nhẹ); chưa có ảnh thì hiện ô thay thế
        // để mọi card cùng một bố cục.
        const imgSrc = productImageSrc(p.image_url);
        const imgBoxHtml = '<div class="wp-prod-img' + (imgSrc ? '' : ' is-empty') + '">'
            + (imgSrc ? '<img src="' + escapeHtml(imgSrc) + '" alt="" loading="lazy" draggable="false">' : PROD_IMG_PLACEHOLDER)
            + '</div>';

        const li = document.createElement('li');
        li.className = 'product-item';
        li.setAttribute('data-product-id', pid);
        if (importId) li.setAttribute('data-import-id', importId);
        if (planId)   li.setAttribute('data-plan-id', planId);
        // Giữ nguyên dữ liệu gốc của dòng để cất / trả lại danh sách đang gõ dở (xem snapshotDraft).
        li._src = {
            product_id:     pid,
            product_name:   name,
            image_url:      p.image_url,
            plan_date:      p.plan_date,
            current_stock:  p.current_stock,
            interpretation: p.interpretation
        };
        li.innerHTML = `
            <button type="button" class="btn-remove-product" title="Xóa">×</button>
            <div class="wp-top-product">
                <div class="name-product">
                    <p>${escapeHtml(name)}</p>
                </div>
            </div>
            <div class="wp-card-body${stockHtml ? '' : ' no-stock'}">
                ${imgBoxHtml}
                <div class="wp-card-main">
                    <div class="wp-qty-row">
                        <label class="qty-label">Số lượng</label>
                        <input type="text" class="input-quantity" value="${escapeHtml(qty)}" placeholder="0">
                    </div>
                    ${stockHtml}
                </div>
            </div>
        `;

        // File ảnh bị mất / không tải được (vd đường dẫn cũ) -> đổi sang ô thay thế, bố cục card không đổi.
        const $img = li.querySelector('.wp-prod-img img');
        if ($img) {
            $img.addEventListener('error', function () {
                const box = this.parentNode;
                box.classList.add('is-empty');
                box.innerHTML = PROD_IMG_PLACEHOLDER;
            });
        }

        if (Number.isFinite(stock)) {
            const $qtyInput  = li.querySelector('.input-quantity');
            const $stockAfter = li.querySelector('.val-stock-after');
            $qtyInput.addEventListener('input', function () {
                $stockAfter.textContent = fmtStock(stock + (parseFloat(this.value) || 0));
                // "Tồn sau nhập" dài ra (vd 999 -> 1.050) có thể làm dòng tồn kho không còn vừa cạnh ảnh.
                // Chỉ chuyển SANG xếp chồng (không chuyển ngược lại lúc đang gõ) để bố cục không nhảy qua lại.
                if (!li.classList.contains('is-tight')) fitCardLayout(li);
            });
        }

        li.querySelector('.btn-remove-product').addEventListener('click', () => {
            if (editingBatchKey) {
                li.classList.add('is-removing');
                setTimeout(() => { li.remove(); addedProducts.delete(pid); }, 260);
                return;
            }
            li.classList.add('is-removing');
            postForm('remove_day_product', {
                product_id: pid,
                date: pickerToDateYMD(),
                source: 'dashboard'
            }).then(res => {
                if (!res || !res.success) {
                    li.classList.remove('is-removing');
                    alert((res && res.message) || 'Gỡ thất bại.');
                    return;
                }
                li.remove();
                addedProducts.delete(pid);
            }).catch(() => {
                li.classList.remove('is-removing');
                alert('Lỗi kết nối khi gỡ.');
            });
        });

        $list.appendChild(li);
        addedProducts.add(pid);
        fitCardLayout(li);   // cần card đã nằm trong DOM mới đo được bề rộng
    }

    /**
     * Thân card xếp [ảnh | dòng "Số lượng" + dòng "Tồn trước/sau nhập"] sao cho đáy ảnh thẳng đáy dòng tồn kho,
     * dòng tồn kho luôn 1 hàng và cách ảnh >= 12px (xem khối "THÂN CARD" trong dashboard.css). Ảnh co giãn
     * 44–84px theo chỗ còn lại; nếu số tồn dài / màn hẹp tới mức không đủ chỗ cho ảnh 44px thì card
     * chuyển sang bố cục xếp chồng (.is-tight): dòng tồn kho nằm trọn 1 hàng bên dưới, không bị ép xuống dòng.
     * "Quá chật" = lưới bị tràn ngang: mép phải dòng tồn kho vượt mép phải vùng nội dung của thân card.
     */
    function fitCardLayout(li) {
        if (!li) return;
        const body = li.querySelector('.wp-card-body');
        const info = li.querySelector('.wp-stock-info');
        li.classList.remove('is-tight');
        if (!body || !info) return;
        const cs = getComputedStyle(body);
        const rightEdge = body.getBoundingClientRect().right - (parseFloat(cs.paddingRight) || 0);
        if (info.getBoundingClientRect().right > rightEdge + 0.5) li.classList.add('is-tight');
    }

    function fitAllCards() {
        $list.querySelectorAll('.product-item').forEach(fitCardLayout);
    }
    // Xoay máy / đổi cỡ cửa sổ: tính lại từ đầu (cả chiều chuyển về bố cục cạnh nhau khi đã rộng hơn).
    window.addEventListener('resize', debounce(fitAllCards, 150));
    // Font chữ web (Be Vietnam Pro) nạp xong mới đo đúng bề rộng chữ -> đo lại một lần.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAllCards);

    function clearList() {
        $list.innerHTML = '';
        addedProducts.clear();
    }

    function collectItemsForRecord() {
        const items = [];
        $list.querySelectorAll('.product-item').forEach(li => {
            const pid = parseInt(li.getAttribute('data-product-id'), 10);
            const qty = parseFloat((li.querySelector('.input-quantity') || {}).value || '0') || 0;
            const interp = (li.querySelector('.input-interpretation') || {}).value || '';
            items.push({ product_id: pid, quantity: qty, interpretation: interp });
        });
        return items;
    }

    // import_id > 0 → cập nhật dòng đã có; import_id = 0 (kèm product_id) → dòng
    // sản phẩm mới được thêm trong lúc đang sửa nhóm, backend sẽ chèn thêm.
    function collectItemsForEdit() {
        const items = [];
        $list.querySelectorAll('.product-item').forEach(li => {
            const iid = parseInt(li.getAttribute('data-import-id'), 10) || 0;
            const pid = parseInt(li.getAttribute('data-product-id'), 10) || 0;
            if (!iid && !pid) return;
            const qty = parseFloat((li.querySelector('.input-quantity') || {}).value || '0') || 0;
            const interp = (li.querySelector('.input-interpretation') || {}).value || '';
            items.push({ import_id: iid, product_id: pid, quantity: qty, interpretation: interp });
        });
        return items;
    }

    // ---------- Edit batch mode ----------
    // Cất danh sách đang gõ dở (đúng như người dùng đang thấy: sản phẩm + số lượng đã gõ).
    function snapshotDraft() {
        const out = [];
        $list.querySelectorAll('.product-item').forEach(li => {
            const src = li._src || {};
            const inp = li.querySelector('.input-quantity');
            out.push(Object.assign({}, src, {
                product_id: parseInt(li.getAttribute('data-product-id'), 10) || src.product_id,
                quantity:   inp ? inp.value : ''
            }));
        });
        return out;
    }

    // Trả lại danh sách đã cất (nếu có). Không nạp gì từ kế hoạch sản xuất.
    function restoreDraft() {
        const items = draftBeforeEdit || [];
        draftBeforeEdit = null;
        items.forEach(it => addProductItem(it));
    }

    function enterEditMode(batch) {
        // Lần ĐẦU vào chế độ Sửa mới cất; bấm Sửa sang dòng khác khi đang sửa thì danh sách lúc này là
        // của dòng đang sửa, không phải bản đang gõ dở -> không cất đè.
        if (editingBatchKey === null) draftBeforeEdit = snapshotDraft();
        editingBatchKey = batch.group_key;
        // Đồng bộ picker về thời điểm gốc của batch
        const localVal = mysqlToLocalValue(batch.created_at);
        if (localVal) {
            $dateTime.value = localVal;
            INITIAL.planDate = pickerToDateVN();
        }
        clearList();
        batch.items.forEach(it => {
            addProductItem({
                product_id:     it.product_id,
                product_name:   it.product_name,
                image_url:      it.image_url,
                quantity:       it.quantity,
                interpretation: it.interpretation,
                import_id:      it.import_id,
                plan_date:      INITIAL.planDate
            });
        });
        $banner.style.display = 'flex';
        $bannerLb.textContent = batch.date_display;
        $btnRec.style.display = 'none';  // tránh user ghi nhầm thành batch mới
        $btnEdit.style.display = '';     // chỉ hiện nút Sửa khi đang ở chế độ sửa
        document.querySelector('.content').scrollIntoView({ behavior: 'smooth' });
    }

    // Thoát chế độ Sửa.
    //  · Hủy (keepEdits rỗng): bỏ các dòng đang sửa và TRẢ LẠI danh sách đang gõ dở trước khi bấm Sửa
    //    (rỗng nếu trước đó chưa gõ gì). Không còn nạp danh sách từ kế hoạch sản xuất.
    //  · Sửa xong (keepEdits = true): giữ nguyên các dòng vừa sửa như trước nay; riêng khi trước đó có
    //    danh sách đang gõ dở thì trả lại danh sách đó, kẻo mất công người dùng đã nhập.
    function exitEditMode(keepEdits) {
        editingBatchKey = null;
        $banner.style.display = 'none';
        $btnRec.style.display = '';
        $btnEdit.style.display = 'none';
        if (keepEdits && !(draftBeforeEdit && draftBeforeEdit.length)) {
            draftBeforeEdit = null;
            return;
        }
        clearList();
        restoreDraft();
    }

    // (30/11/2026) ĐÃ BỎ việc "gõ số lượng ở ô này là ghi đè luôn số lượng của Kế hoạch sản xuất hằng ngày":
    // số lượng ở đây là SẢN LƯỢNG THỰC NHẬP KHO, không phải kế hoạch — chỉ ghi vào stock_imports khi bấm Ghi/Sửa.

    $btnCancelEdit.addEventListener('click', (e) => {
        e.preventDefault();
        exitEditMode();
    });

    // ---------- Record & Edit buttons ----------
    function flashActive(btn) {
        [$btnRec, $btnEdit].forEach(b => b && b.classList.remove('active'));
        if (btn) btn.classList.add('active');
    }

    /**
     * Có sản phẩm đã ghi trước đó trong ngày -> hiện hộp cảnh báo 2 nút "Ghi đè" / "Hủy".
     * onOk(overwrite) — overwrite=true thì server dọn bản ghi cũ trước khi ghi số mới,
     * tức SỐ MỚI THAY THẾ số cũ chứ không cộng thêm một bản ghi thứ hai.
     */
    function checkDuplicatesThen(productIds, onOk) {
        if (!productIds.length) { onOk(false); return; }
        postForm('check_duplicates', {
            product_ids: JSON.stringify(productIds),
            plan_date:   pickerToDateYMD(),
            type_import: TYPE_IMPORT
        }).then(res => {
            const dups = (res && res.data) || [];
            if (!dups.length) { onOk(false); return; }
            showDupDialog(dups, () => onOk(true));
        });
    }

    /** Hộp cảnh báo trùng — dựng tại chỗ, không dùng confirm() của trình duyệt (không đổi được
     *  chữ trên nút, mà ở đây bắt buộc phải ghi rõ "Ghi đè" để người dùng biết hậu quả). */
    function showDupDialog(dups, onOverwrite) {
        document.querySelectorAll('.im-dup-mask').forEach(el => el.remove());

        const mask = document.createElement('div');
        mask.className = 'im-dup-mask';
        mask.innerHTML =
            '<div class="im-dup-box" role="dialog" aria-modal="true">'
          + '<div class="im-dup-head"><i class="fa-solid fa-triangle-exclamation"></i> Sản phẩm hiện đã ghi trước đó</div>'
          + '<ul class="im-dup-list">'
          + dups.map(d => '<li><b>' + escapeHtml(d.product_name) + '</b>'
                + (d.date_vn ? ' <span class="im-dup-date">— đã ghi ngày ' + escapeHtml(d.date_vn) + '</span>' : '')
                + '</li>').join('')
          + '</ul>'
          + '<p class="im-dup-note">Bấm <b>Ghi đè</b> để lấy số mới này thay cho số đã ghi trước đó.</p>'
          + '<div class="im-dup-actions">'
          + '<button type="button" class="im-dup-cancel">Hủy</button>'
          + '<button type="button" class="im-dup-ok">Ghi đè</button>'
          + '</div></div>';
        document.body.appendChild(mask);

        const dong = () => mask.remove();
        mask.querySelector('.im-dup-cancel').addEventListener('click', dong);
        mask.addEventListener('click', e => { if (e.target === mask) dong(); });
        mask.querySelector('.im-dup-ok').addEventListener('click', () => { dong(); onOverwrite(); });
        document.addEventListener('keydown', function esc(e) {
            if (e.key === 'Escape') { dong(); document.removeEventListener('keydown', esc); }
        });
    }

    $btnRec.addEventListener('click', () => {
        if (editingBatchKey) return; // ẩn rồi nhưng vẫn chặn an toàn
        const items = collectItemsForRecord().filter(it => it.quantity > 0);
        if (!items.length) {
            alert('Chưa có sản phẩm nào có số lượng hợp lệ để ghi.');
            return;
        }
        const productIds = items.map(it => it.product_id).filter(Boolean);
        checkDuplicatesThen(productIds, (overwrite) => {
            flashActive($btnRec);
            postForm('record_stock', {
                items:       JSON.stringify(items),
                created_at:  pickerToMysql(),
                type_import: TYPE_IMPORT,
                overwrite:   overwrite ? 1 : 0
            }).then(res => {
                if (res && res.success) {
                    // Thay alert xác nhận bằng hiệu ứng bay vào khối "Lịch sử" — reload lại trang
                    // (lấy ngày giờ ghi mới + làm sạch danh sách) sau khi hiệu ứng chạy xong.
                    if (window.appFlyToHistory) window.appFlyToHistory($btnRec);
                    setTimeout(() => window.location.reload(), 950);
                } else {
                    alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
                }
            });
        });
    });

    $btnEdit.addEventListener('click', () => {
        if (!editingBatchKey) {
            alert('Hãy chọn "Sửa" ở bảng Lịch sử để chỉnh nhóm cần sửa.');
            return;
        }
        const items = collectItemsForEdit();
        if (!items.length) {
            alert('Không có dòng nào để cập nhật.');
            return;
        }
        flashActive($btnEdit);
        postForm('edit_batch_stock', {
            items:       JSON.stringify(items),
            created_at:  pickerToMysql(),
            type_import: TYPE_IMPORT
        }).then(res => {
            if (res && res.success) {
                if (window.appFlyToHistory) window.appFlyToHistory($btnEdit);
                renderHistory(res.history || []);
                // Giữ nguyên list user vừa sửa — không revert về production_plans.
                exitEditMode(true);
            } else {
                alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
            }
        });
    });

    // ---------- History render + actions ----------
    function renderHistory(batches) {
        // cập nhật cache để edit dùng
        INITIAL.history = batches || [];
        historyPage = 1;
        renderHistoryPage();
    }

    // Ngày của batch dạng 'YYYY-MM-DD'. Ưu tiên created_at ('YYYY-MM-DD HH:MM:SS');
    // fallback parse từ date_display ('HH:ii:ss dd/mm/yyyy' hoặc 'dd/mm/yyyy').
    // So sánh chuỗi 'YYYY-MM-DD' đúng thứ tự nên dùng trực tiếp cho khoảng ngày.
    function batchDateYMD(b) {
        const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(b && b.created_at ? b.created_at : ''));
        if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
        const vn = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(b && b.date_display ? b.date_display : ''));
        if (vn) return vn[3] + '-' + pad2(vn[2]) + '-' + pad2(vn[1]);
        return '';
    }

    // Áp dụng bộ lọc (từ khóa + khoảng ngày) lên INITIAL.history.
    function getFilteredHistory() {
        const all = INITIAL.history || [];
        const kw = histFilter.keyword.trim().toLowerCase();
        const from = histFilter.dateFrom;
        const to   = histFilter.dateTo;
        if (!kw && !from && !to) return all;
        return all.filter(b => {
            if (kw) {
                const inSummary = String(b.summary || '').toLowerCase().indexOf(kw) !== -1;
                const inItems = Array.isArray(b.items) && b.items.some(it =>
                    String(it.product_name || '').toLowerCase().indexOf(kw) !== -1);
                if (!inSummary && !inItems) return false;
            }
            if (from || to) {
                const d = batchDateYMD(b);
                if (from && d < from) return false;
                if (to && d > to) return false;
            }
            return true;
        });
    }

    function updateFilterUI() {
        const active = histFilter.keyword.trim() !== '';
        if ($hfKeywordBtn) $hfKeywordBtn.classList.toggle('active', active);
    }

    // Người đã nhập nhóm này (avatar + họ tên) — chỉ hiện ở card lịch sử trên điện thoại, nằm cạnh trái
    // "Sửa | Xóa" (CSS .hist-by ở dashboard.css). Phiếu cũ chưa lưu người nhập thì không hiện gì.
    function initialOf(name) {
        const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        const w = parts.length ? parts[parts.length - 1] : '';
        return w ? w.charAt(0).toUpperCase() : '?';
    }
    function byHtml(b) {
        const name = String((b && b.by_name) || '').trim();
        if (!name) return '';
        const av = b.by_avatar
            ? '<img src="' + escapeHtml(b.by_avatar) + '" alt="" loading="lazy" draggable="false">'
            : '<span class="hist-by-ini">' + escapeHtml(initialOf(name)) + '</span>';
        return '<span class="hist-by" title="Người nhập: ' + escapeHtml(name) + '">'
             + '<span class="hist-by-av">' + av + '</span>'
             + '<span class="hist-by-name">' + escapeHtml(name) + '</span>'
             + '</span>';
    }

    function renderHistoryPage() {
        const total = (INITIAL.history || []).length;
        const data = getFilteredHistory();
        const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
        if (historyPage > totalPages) historyPage = totalPages;
        if (historyPage < 1) historyPage = 1;

        if ($hfCount) {
            $hfCount.textContent = data.length === total
                ? (total + ' nhóm')
                : (data.length + '/' + total + ' nhóm');
        }
        updateFilterUI();

        if (!data.length) {
            const msg = total ? 'Không có nhóm nào khớp bộ lọc.' : 'Chưa có thao tác nào.';
            $histBody.innerHTML = '<tr class="history-empty"><td colspan="3">' + msg + '</td></tr>';
            if ($histPager) $histPager.innerHTML = '';
            return;
        }

        const start = (historyPage - 1) * pageSize;
        const slice = data.slice(start, start + pageSize);
        // data-group-key là khóa duy nhất → handler Sửa/Xóa tra cứu theo nó,
        // không phụ thuộc index (an toàn khi đang lọc/phân trang).
        $histBody.innerHTML = slice.map(b => {
            return `
                <tr data-group-key="${escapeHtml(b.group_key)}">
                    <td class="${b.date_color ? 'hist-date-' + b.date_color : ''}">${escapeHtml(b.date_display)}</td>
                    <td title="${escapeHtml(b.summary)}">${escapeHtml(b.summary)}</td>
                    <td class="history-actions">
                        ${byHtml(b)}
                        <a href="#" class="edit-list-import"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> Sửa</a>
                        <span class="sep">|</span>
                        <a href="#" class="delete-list-import"><i class="fa-regular fa-trash-can" aria-hidden="true"></i> Xóa</a>
                    </td>
                </tr>
            `;
        }).join('');

        renderPager(totalPages);
    }

    function renderPager(totalPages) {
        if (!$histPager) return;
        if (totalPages <= 1) { $histPager.innerHTML = ''; return; }
        const parts = [];
        parts.push(`<button type="button" class="page-btn page-prev" ${historyPage === 1 ? 'disabled' : ''}>«</button>`);

        const range = pageRange(historyPage, totalPages);
        range.forEach(p => {
            if (p === '...') {
                parts.push('<span class="page-ellipsis">…</span>');
            } else {
                parts.push(`<button type="button" class="page-btn page-num ${p === historyPage ? 'active' : ''}" data-page="${p}">${p}</button>`);
            }
        });

        parts.push(`<button type="button" class="page-btn page-next" ${historyPage === totalPages ? 'disabled' : ''}>»</button>`);
        $histPager.innerHTML = parts.join('');
    }

    function pageRange(current, total) {
        // Kiểu "1 2 3 4 .. 17 .. 30": cửa sổ 4 trang quanh trang hiện tại
        // + 1 số nhảy ở giữa + trang cuối (yêu cầu R2-4).
        const out = [];
        if (total <= 7) { for (let i = 1; i <= total; i++) out.push(i); return out; }
        let start = current <= 1 ? 1 : current - 1;
        let end = start + 3;
        if (end >= total - 1) { start = Math.max(1, total - 4); for (let i = start; i <= total; i++) out.push(i); return out; }
        for (let i = start; i <= end; i++) out.push(i);
        out.push('...');
        const mid = Math.round((end + total) / 2);
        if (mid > end && mid < total) { out.push(mid); out.push('...'); }
        out.push(total);
        return out;
    }

    if ($histPager) {
        $histPager.addEventListener('click', (e) => {
            const $btn = e.target.closest('.page-btn');
            if (!$btn || $btn.disabled) return;
            if ($btn.classList.contains('page-prev')) historyPage = Math.max(1, historyPage - 1);
            else if ($btn.classList.contains('page-next')) historyPage = historyPage + 1;
            else if ($btn.classList.contains('page-num')) historyPage = parseInt($btn.getAttribute('data-page'), 10) || 1;
            renderHistoryPage();
        });
    }

    $histBody.addEventListener('click', (e) => {
        const editLink = e.target.closest('.edit-list-import');
        const delLink  = e.target.closest('.delete-list-import');
        if (!editLink && !delLink) return;
        e.preventDefault();
        const tr = e.target.closest('tr');
        if (!tr) return;
        const gk = tr.getAttribute('data-group-key');
        const batch = (INITIAL.history || []).find(b => b.group_key === gk);
        if (!batch) return;

        if (editLink) {
            enterEditMode(batch);
            return;
        }
        if (delLink) {
            if (!confirm('Xóa nhóm nhập ngày "' + batch.date_display + '"? Tồn kho sẽ bị trừ tương ứng.')) return;
            postForm('delete_batch_stock', { group_key: batch.group_key, type_import: TYPE_IMPORT }).then(res => {
                if (res && res.success) {
                    alert('Đã xóa ' + res.removed + ' dòng.');
                    renderHistory(res.history || []);
                    if (editingBatchKey === batch.group_key) exitEditMode();
                } else {
                    alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
                }
            });
        }
    });

    // ---------- History filter wiring ----------
    function setupHistoryFilter() {
        if ($hfPageSize) {
            pageSize = parseInt($hfPageSize.value, 10) || 10;
            $hfPageSize.addEventListener('change', () => {
                pageSize = parseInt($hfPageSize.value, 10) || 10;
                historyPage = 1;
                renderHistoryPage();
            });
        }
        if ($hfDateFrom) {
            $hfDateFrom.addEventListener('change', () => {
                histFilter.dateFrom = $hfDateFrom.value;
                historyPage = 1;
                renderHistoryPage();
            });
        }
        if ($hfDateTo) {
            $hfDateTo.addEventListener('change', () => {
                histFilter.dateTo = $hfDateTo.value;
                historyPage = 1;
                renderHistoryPage();
            });
        }
        if ($hfKeyword) {
            $hfKeyword.addEventListener('input', () => {
                histFilter.keyword = $hfKeyword.value;
                historyPage = 1;
                renderHistoryPage();
            });
        }
        // Mở/đóng popover phễu
        if ($hfKeywordBtn && $hfKeywordPop) {
            $hfKeywordBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const open = $hfKeywordPop.classList.toggle('open');
                if (open && $hfKeyword) $hfKeyword.focus();
            });
            $hfKeywordPop.addEventListener('click', (e) => e.stopPropagation());
            document.addEventListener('click', () => $hfKeywordPop.classList.remove('open'));
            $hfKeyword && $hfKeyword.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') $hfKeywordPop.classList.remove('open');
            });
        }
        if ($hfReset) {
            $hfReset.addEventListener('click', () => {
                histFilter.keyword = '';
                histFilter.dateFrom = '';
                histFilter.dateTo = '';
                if ($hfKeyword)  $hfKeyword.value = '';
                if ($hfDateFrom) $hfDateFrom.value = '';
                if ($hfDateTo)   $hfDateTo.value = '';
                if ($hfKeywordPop) $hfKeywordPop.classList.remove('open');
                historyPage = 1;
                renderHistoryPage();
            });
        }
    }

    // ---------- Init ----------
    function init() {
        $dateTime.value = nowLocalValue();
        INITIAL.planDate = pickerToDateVN();
        $dateTime.addEventListener('change', syncInterpretationsDate);

        // Mặc định chỉ hiện nút Ghi; nút Sửa chỉ hiện khi đang trong chế độ sửa phiếu
        $btnEdit.style.display = 'none';

        setupHistoryFilter();

        // Danh sách sản phẩm CHỈ do người dùng tự tìm và chọn ở ô tìm kiếm — màn này không tự nạp
        // gì từ kế hoạch sản xuất (cả lúc mở trang lẫn khi Hủy sửa).
        renderHistory(INITIAL.history || []);
    }

    init();
})();
