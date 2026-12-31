(function () {
    'use strict';

    const CFG = window.INVENTORY_CONFIG || { baseUrl: '?mod=inventory_management&controllers=inventory_management&action=' };
    const INITIAL = window.INVENTORY_DATA || { items: [], planDate: '', history: [], typeImport: 'investment_production' };
    const TYPE_IMPORT = INITIAL.typeImport || 'investment_production';
    let pageSize = 10; // số dòng/trang — đổi qua select #hf-page-size
    // Bộ lọc lịch sử (client-side trên INITIAL.history đã nạp sẵn).
    const histFilter = { keyword: '', dateFrom: '', dateTo: '' };

    // TASK 3a: đơn giá "Chi phí sản xuất" (overhead/đơn vị). Mặc định 6000, user đổi được.
    let prodCostRate = Number(INITIAL.productionCostRate);
    if (!isFinite(prodCostRate) || prodCostRate < 0) prodCostRate = 6000;

    let editingBatchKey = null;
    let dateBeforeEdit = '';  // ngày giờ đang chọn trước khi mở phiếu cũ — bấm Hủy thì trả lại
    let historyPage = 1;
    let currentItems = (INITIAL.items || []).slice(); // last items loaded by date
    let matActiveIdx = -1; // vị trí đang chọn (phím mũi tên) trong .material-dropdown đang mở
    let rowSeq  = 0;       // đánh số dòng nguyên liệu (data-key) để bản điện thoại trỏ đúng dòng
    let loadSeq = 0;       // lượt nạp danh sách theo ngày — đổi ngày liên tiếp thì chỉ lượt cuối được vẽ
    let waiting = 0;       // số lượt hỏi giá vốn / lần sản xuất trước còn chờ máy chủ

    const $list      = document.getElementById('list-product');
    const $btnRec    = document.getElementById('btn-record');
    const $btnEdit   = document.getElementById('btn-edit');
    const $histBody  = document.getElementById('history-tbody');
    const $histPager = document.getElementById('history-pagination');
    const $hfDateFrom = document.getElementById('hf-date-from');
    const $hfDateTo   = document.getElementById('hf-date-to');
    const $hfPageSize = document.getElementById('hf-page-size');
    const $hfReset    = document.getElementById('hf-reset');
    const $hfCount    = document.getElementById('hf-count');
    const $hfKeyword    = document.getElementById('hf-keyword');
    const $hfKeywordBtn = document.getElementById('hf-keyword-btn');
    const $hfKeywordPop = document.getElementById('hf-keyword-pop');
    const $banner    = document.getElementById('edit-batch-banner');
    const $bannerLb  = document.getElementById('edit-batch-label');
    const $btnCancel = document.getElementById('cancel-edit-batch');
    const $dateTime  = document.getElementById('record-datetime');
    const $totalCost = document.querySelector('#total-list .total-list-value-cost');
    const $totalVal  = document.querySelector('#total-list-value .total-list-value-amount');
    const $totalCount = document.querySelector('#total-count .total-count-number');

    // ---------- Journal Entry (form GHI BÚT TOÁN KẾ TOÁN) ----------
    const JE_DEFAULTS = { debit: '155', credit: '152' };
    const $jeDebit  = document.getElementById('je-debit');
    const $jeCredit = document.getElementById('je-credit');
    const $jeAmount = document.getElementById('je-amount');
    let jeAmountTouched = false;

    function jeFormatAmount(n) {
        const v = Math.round(Number(n) || 0);
        return v > 0 ? v.toLocaleString('en-US') : '';
    }
    function jeParseAmount(s) {
        return Number(String(s == null ? '' : s).replace(/[^\d.-]/g, '')) || 0;
    }
    function jeSyncAmountFromTotals() {
        if (jeAmountTouched || !$jeAmount) return;
        const cost = $totalCost ? Number(String($totalCost.textContent || '').replace(/[^\d.-]/g, '')) || 0 : 0;
        $jeAmount.value = jeFormatAmount(cost);
    }
    function jePayload() {
        const p = {
            je_debit:  ($jeDebit  && $jeDebit.value.trim())  || '',
            je_credit: ($jeCredit && $jeCredit.value.trim()) || '',
            je_amount: jeParseAmount($jeAmount && $jeAmount.value)
        };
        if (window.JE && window.JE.collectEntries) p.je_entries = JSON.stringify(window.JE.collectEntries());
        return p;
    }
    function setupJe() {
        if (!$jeDebit || !$jeCredit || !$jeAmount) return;
        if (!$jeDebit.value)  $jeDebit.value  = JE_DEFAULTS.debit;
        if (!$jeCredit.value) $jeCredit.value = JE_DEFAULTS.credit;
        $jeAmount.addEventListener('input', () => { jeAmountTouched = true; });
        $jeAmount.addEventListener('blur', () => {
            $jeAmount.value = jeFormatAmount(jeParseAmount($jeAmount.value));
        });
        $jeAmount.addEventListener('focus', () => {
            const n = jeParseAmount($jeAmount.value);
            $jeAmount.value = n > 0 ? String(n) : '';
        });
        // Cụm bút toán dựng xong SAU khi đã có tổng vốn (mạng chậm) thì "Giá trị" đang trống / đang là số cũ của mẫu: lấy lại.
        document.addEventListener('je:blocks-ready', jeSyncAmountFromTotals);
        jeSyncAmountFromTotals();
    }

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

    // Gọi sang module customer_packaging (nghiệp vụ "Xuất dùng" xử lý tại chỗ, xem openCpkgModal).
    const CPKG_BASE = '?mod=customer_packaging&controllers=customer_packaging&action=';
    function postCpkg(action, payload) {
        const body = new URLSearchParams();
        Object.keys(payload || {}).forEach(k => body.append(k, payload[k]));
        return fetch(CPKG_BASE + action, {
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

    // Kết quả của các thao tác trên thẻ sản phẩm: { ok, message }. Các hàm đó KHÔNG tự hỏi, KHÔNG tự báo —
    // nơi gọi lo phần đó (máy tính dùng hộp của trình duyệt, điện thoại dùng khung của nó).
    const OK = { ok: true, message: '' };
    function fail(message) { return { ok: false, message: message || '' }; }
    function save(action, payload, message) {
        return postForm(action, payload).then(
            res => (res && res.success ? OK : fail((res && res.message) || message)),
            () => fail('Mất kết nối, chưa lưu được. Thử lại.')
        );
    }
    function say(res) { if (res && !res.ok && res.message) alert(res.message); }

    // Báo cho bản điện thoại (investment_products_mobile.js) là số liệu vừa đổi; nhiều thay đổi liền nhau gom thành một lần.
    let changedTimer = 0;
    function changed() {
        if (changedTimer) return;
        changedTimer = setTimeout(() => { changedTimer = 0; document.dispatchEvent(new CustomEvent('ip:changed')); }, 16);
    }

    function escapeHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // Thông báo ngắn tự ẩn (không cần bấm OK) — dùng cho phản hồi "+ Lịch" ở modal cảnh báo tồn NVL.
    function toast(msg) {
        const t = document.createElement('div');
        t.className = 'ip-toast';
        t.textContent = msg;
        document.body.appendChild(t);
        requestAnimationFrame(() => t.classList.add('show'));
        setTimeout(() => {
            t.classList.remove('show');
            setTimeout(() => t.remove(), 300);
        }, 2200);
    }

    function formatMoney(v) {
        const n = Math.round(Number(v) || 0);
        return n.toLocaleString('en-US') + ' đ';
    }

    function parseMoney(s) {
        return Number(String(s || '').replace(/[^\d.-]/g, '')) || 0;
    }

    // Định mức (product_materials.quantity_required) lưu 6 số lẻ — làm tròn ít hơn là mất hương liệu / phụ gia nhỏ.
    function round6(n) {
        const x = Number(n) || 0;
        return Math.round(x * 1e6) / 1e6;
    }

    // Hiện tối thiểu 2 số lẻ, dài hơn chỉ khi định mức thực sự có.
    function formatQR(v) {
        return round6(v).toFixed(6).replace(/(\.\d{2}\d*?)0+$/, '$1');
    }

    function formatTotalQty(v) {
        const n = Number(v) || 0;
        const r = Math.round(n * 100) / 100;
        // Lượng rất nhỏ (làm tròn 2 số lẻ ra 0) thì hiện đủ, không thì tưởng là 0.
        if (r === 0 && round6(n) !== 0) return round6(n).toFixed(6).replace(/0+$/, '');
        return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/\.?0+$/, '');
    }

    // ---------- Datetime picker ----------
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
    function mysqlToLocalValue(s) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2}):(\d{2}):(\d{2})$/.exec(String(s || ''));
        if (!m) return null;
        return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
    }

    // ---------- Render product-item (FAQ-style materials) ----------
    // persisted=true → dòng đã có trong product_materials (live-save .input-total-qty được phép).
    // persisted=false → dòng mới user vừa "Thêm thành phần", chỉ lưu khi bấm "Cập nhật định mức".
    // data-saved-id = mã nguyên liệu đang nằm trong định mức ở dòng này (0 = chưa lưu) — xem isSaved().
    // Thẻ của phiếu cũ thì "định mức" trên thẻ là lượng đã ghi trong phiếu đó, không lưu vào product_materials — xem fromBatch().
    function buildMaterialHTML(mat, productQty, persisted) {
        const qr        = Number(mat.quantity_required) || 0;
        const price     = Number(mat.purchase_price)    || 0;
        const mid       = mat.material_id ? mat.material_id : 0;
        const totalQty  = qr * productQty;
        const totalCost = totalQty * price;
        const hasQty    = productQty > 0;
        return `
            <li class="material-item" draggable="false"
                data-key="${++rowSeq}"
                data-material-id="${mid}"
                data-unit="${escapeHtml(mat.unit || '')}"
                data-classification="${escapeHtml(mat.classification || '')}"
                data-quantity-required="${qr}"
                data-purchase-price="${price}"
                data-saved-id="${persisted ? mid : 0}">
                <span class="material-drag-handle" title="Kéo để sắp xếp">⋮⋮</span>
                <div class="name-material">
                    <div class="material-name-field">
                        <textarea rows="1" class="input-material-name"
                               placeholder="Tên thành phần" autocomplete="off">${escapeHtml(mat.material_name || '')}</textarea>
                        <ul class="material-dropdown"></ul>
                    </div>
                    <input type="text" class="input-formula" value="${hasQty ? formatQR(qr) + 'x' + productQty : ''}" readonly>
                    <input type="text" class="input-total-qty" value="${totalQty ? formatTotalQty(totalQty) : ''}">
                    <div class="mat-cost-wrap">
                        <span class="mat-cost-label">Tổng:</span>
                        <input type="text" class="input-cost" value="${formatMoney(totalCost)}">
                    </div>
                </div>
                <button type="button" class="btn-remove-material" title="Loại bỏ thành phần">×</button>
            </li>
        `;
    }

    // TASK 3a: dòng cố định "Chi phí sản xuất" đặt cuối .list-material.
    // Vẫn là .material-item (để cộng vào Tổng vốn) nhưng data-material-id=0 +
    // class .production-cost-item → KHÔNG ghi product_materials, KHÔNG gọi giá vốn 2 lớp.
    // .input-cost = qty × prodCostRate; sửa .input-cost = đổi đơn giá (lưu config).
    function buildProductionCostRow(productQty) {
        const qty  = Number(productQty) || 0;
        const cost = qty * prodCostRate;
        return `
            <li class="material-item production-cost-item" draggable="false"
                data-material-id="0"
                data-line-cost="${cost}">
                <span class="material-drag-handle" style="visibility:hidden;">⋮⋮</span>
                <div class="name-material">
                    <div class="material-name-field">
                        <textarea rows="1" class="input-material-name" readonly
                               title="Chi phí sản xuất trung bình (mặt bằng, nhân công, điện nước...)">Chi phí sản xuất</textarea>
                    </div>
                    <input type="text" class="input-formula" value="${qty ? '1x' + qty : ''}" readonly>
                    <input type="text" class="input-total-qty" value="${qty ? formatTotalQty(qty) : ''}" readonly>
                    <div class="mat-cost-wrap">
                        <span class="mat-cost-label">Tổng:</span>
                        <input type="text" class="input-cost" value="${formatMoney(cost)}"
                               title="Đơn giá ${formatMoney(prodCostRate)}/đơn vị — sửa để đổi đơn giá">
                    </div>
                </div>
                <button type="button" class="btn-remove-production-cost" title="Gỡ khỏi sản phẩm này (vd hàng mẫu không tính chi phí sản xuất)">×</button>
            </li>
        `;
    }

    function addProductItem(p) {
        const pid        = p.product_id;
        const productQty = Number(p.quantity) || 0;
        const sysPrice   = Number(p.system_price) || 0;
        const materials  = Array.isArray(p.materials) ? p.materials : [];

        // "Chi phí sản xuất" bị gỡ khỏi sản phẩm này (vd hàng mẫu) -> không dựng dòng.
        const matsHtml = materials.map(m => buildMaterialHTML(m, productQty, true)).join('')
            + (p.exclude_production_cost ? '' : buildProductionCostRow(productQty));

        const li = document.createElement('li');
        li.className = 'product-item';
        li.setAttribute('data-product-id', pid);
        li.setAttribute('data-system-price', sysPrice);
        li.setAttribute('data-quantity', productQty);
        if (editingBatchKey) li.setAttribute('data-from-batch', editingBatchKey);
        li.innerHTML = `
            <button type="button" class="btn-remove-product" title="Xóa">×</button>
            <div class="wp-top-product">
                <div class="name-product">
                    <p>${escapeHtml(p.product_name || '')}</p>
                </div>
                <input type="text" class="input-quantity" value="${productQty}" placeholder="SL" readonly>
                <span class="ip-qty-text">Sản lượng: ${productQty} gói</span>
            </div>
            <div class="interpretation">
                <p class="interp-text">Nhập giá vốn sản xuất ${escapeHtml(p.product_name || '')}</p>
            </div>
            <div class="material-faq open">
                <button type="button" class="material-faq-header" aria-expanded="true">
                    <span class="faq-label">Chi tiết nguyên liệu (${materials.length})</span>
                    <span class="faq-icon">▾</span>
                </button>
                <div class="material-faq-body">
                    <ul class="list-material">${matsHtml}</ul>
                    <div class="material-actions">
                        <button type="button" class="btn-add-material">+ Thêm thành phần</button>
                        <button type="button" class="btn-restore-production-cost" title="Đang không tính chi phí sản xuất cho sản phẩm này"${p.exclude_production_cost ? '' : ' style="display:none;"'}>+ Tính lại chi phí sản xuất</button>
                        <button type="button" class="btn-update-norm" style="display:none;">Cập nhật định mức</button>
                    </div>
                </div>
            </div>
            <div class="sub-total">
                <div class="sub-total-group sub-total-group-cost">
                    <div class="title-total"><p>Tổng vốn:</p></div>
                    <div class="total"><p>0 đ</p></div>
                </div>
                <div class="sub-total-group sub-total-group-value">
                    <div class="value-total"><p>Giá trị:</p></div>
                    <div class="total"><p>0 đ</p><span class="value-warning-dot" title=""></span></div>
                </div>
            </div>
            ${p.reminder_note ? `
            <div class="product-reminder">
                <span class="product-reminder-label">Ghi chú:</span>
                <span class="product-reminder-text" contenteditable="true">${escapeHtml(p.reminder_note)}</span>
                <button type="button" class="product-reminder-del" title="Xóa ghi chú">×</button>
            </div>` : ''}
            ${Array.isArray(p.customer_pkg) && p.customer_pkg.length ? `
            <div class="product-cpkg-warning">
                <i class="fa-solid fa-triangle-exclamation"></i>
                Trừ bao bì khách hàng nếu có
                <span class="product-cpkg-list">(${p.customer_pkg.map(c => `${escapeHtml(c.customer_name)} — ${escapeHtml(c.packaging_name)}`).join(', ')})</span>
                <a class="product-cpkg-link" href="?mod=customer_packaging&controllers=customer_packaging&action=customer_packaging" target="_blank">Mở QL bao bì khách hàng ↗</a>
            </div>` : ''}
        `;

        li._pkg = Array.isArray(p.customer_pkg) ? p.customer_pkg : [];
        rememberNorm(li);

        li.querySelector('.btn-remove-product').addEventListener('click', () => {
            // Đang SỬA nhóm lịch sử: chỉ bỏ dòng khỏi form (lưu bằng nút "Sửa"),
            // không đụng phiếu nhập thành phẩm của ngày.
            if (editingBatchKey) { dropProduct(li); return; }
            if (!confirm('Gỡ "' + (p.product_name || '') + '" khỏi ngày này?\n\n'
                + 'Sẽ XÓA phiếu nhập thành phẩm của sản phẩm trong ngày và TRỪ LẠI tồn kho. '
                + 'Sản phẩm cũng biến mất ở trang "Nhập thành phẩm sản xuất". Không hồi phục được.')) return;
            removeDayProduct(li).then(say);
        });

        // Cảnh báo trừ bao bì khách hàng: mở modal xử lý tại chỗ (nghiệp vụ "Xuất dùng")
        // thay vì redirect sang trang QL bao bì khách hàng.
        const $cpkgLink = li.querySelector('.product-cpkg-link');
        if ($cpkgLink) {
            $cpkgLink.addEventListener('click', (e) => {
                e.preventDefault();
                openCpkgModal(pid, p.product_name || '', productQty, Array.isArray(p.customer_pkg) ? p.customer_pkg : []);
            });
        }

        // Ghi chú "Điểm nhắc trước nhập sản xuất": sửa tại chỗ (blur lưu), × xóa —
        // không có ghi chú thì không hiển thị khối này (chỉ thiết lập mới từ app head).
        const $remind = li.querySelector('.product-reminder');
        if ($remind) {
            const $remindText = $remind.querySelector('.product-reminder-text');
            const $remindDel  = $remind.querySelector('.product-reminder-del');
            $remindText.addEventListener('blur', () => saveReminder(li, $remindText.textContent.trim()).then(say));
            $remindText.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); $remindText.blur(); }
            });
            $remindDel.addEventListener('click', () => saveReminder(li, '').then(say));
        }

        $list.appendChild(li);
        growNames(li);
        recomputeProductSubtotals(li);
        // Tính giá vốn 2 lớp cho từng NVL đã có sẵn (không cảnh báo khi nạp danh sách).
        // Bỏ qua dòng "Chi phí sản xuất" (không phải material).
        li.querySelectorAll('.material-item:not(.production-cost-item)').forEach($li => applyIssueCost($li, false));

        // TASK 2: chỉ khi Ghi mới (không phải đang Sửa batch lịch sử) mới ưu tiên nạp lại
        // total_qty NVL từ lần sản xuất trước có sản lượng tương đồng (±3%).
        if (!editingBatchKey && productQty > 0) {
            applySimilarProductionIssue(li, productQty);
        }
    }

    // Ô tên cao vừa chữ. Đang ẩn (bản điện thoại phủ lên) thì chưa đo được: relayout() đo lại khi hiện ra.
    function growNames($root) {
        $root.querySelectorAll('textarea.input-material-name').forEach($ta => {
            $ta.style.height = 'auto';
            if ($ta.scrollHeight) $ta.style.height = $ta.scrollHeight + 'px';
        });
    }
    // Phông chữ tải xong hoặc bề rộng đổi (kéo cửa sổ, thu thanh bên) thì chữ xuống dòng khác đi: đo lại.
    let listWidth = 0, growTimer = 0;
    new ResizeObserver(() => {
        if ($list.offsetWidth === listWidth) return;
        listWidth = $list.offsetWidth;
        clearTimeout(growTimer);
        growTimer = setTimeout(() => growNames($list), 120);
    }).observe($list);
    if (document.fonts) document.fonts.addEventListener('loadingdone', () => growNames($list));

    function clearList() { $list.innerHTML = ''; }

    /** Bỏ thẻ sản phẩm khỏi danh sách đang soạn, không đụng máy chủ. */
    function dropProduct($product) {
        $product.remove();
        recomputeAllTotals();
    }

    /** Gỡ sản phẩm khỏi NGÀY: xóa phiếu nhập thành phẩm trong ngày và trừ lại tồn kho. Không hồi phục được. */
    function removeDayProduct($product) {
        const pid = productId($product);
        return save('remove_day_product', { product_id: pid, date: pickerToDateYMD(), source: 'investment_products' }, 'Gỡ thất bại.').then(r => {
            if (r.ok) {
                currentItems = currentItems.filter(it => Number(it.product_id) !== pid);
                dropProduct($product);
            }
            return r;
        });
    }

    /** Ghi chú "Điểm nhắc trước nhập sản xuất" của sản phẩm; để trống = xóa ghi chú. */
    function saveReminder($product, note) {
        const act = note === '' ? 'rp_pre_input_delete' : 'rp_pre_input_save';
        return fetch('?mod=reminder_points&controllers=reminder_points&action=' + act, {
            method: 'POST',
            body: new URLSearchParams({ product_id: productId($product), note })
        }).then(r => r.json()).then(res => {
            if (res && res.success === false) return fail(res.message || 'Không lưu được ghi chú.');
            const $box = $product.querySelector('.product-reminder');
            if ($box && note === '') $box.remove();
            else if ($box) $box.querySelector('.product-reminder-text').textContent = note;
            changed();
            return OK;
        }, () => fail('Mất kết nối, chưa lưu được ghi chú.'));
    }

    function renderListFrom(items) {
        clearList();
        (items || []).forEach(it => addProductItem(it));
        recomputeAllTotals();
    }

    // ---------- Recompute helpers ----------
    function recomputeMaterialRow($li, productQty) {
        const qr    = Number($li.getAttribute('data-quantity-required')) || 0;
        const price = Number($li.getAttribute('data-purchase-price')) || 0;
        const totalQty  = qr * productQty;
        const totalCost = totalQty * price;
        $li.querySelector('.input-formula').value   = formatQR(qr) + 'x' + productQty;
        $li.querySelector('.input-total-qty').value = formatTotalQty(totalQty);
        $li.querySelector('.input-cost').value      = formatMoney(totalCost);
    }

    function productId($product) { return parseInt($product.getAttribute('data-product-id'), 10) || 0; }
    function materialId($li)     { return parseInt($li.getAttribute('data-material-id'), 10) || 0; }

    /** Thẻ dựng từ một phiếu đã ghi: sửa gì cũng chỉ đổi phiếu đó, không bao giờ đổi định mức. Lưu phiếu xong thẻ còn nằm trên màn thì vẫn vậy. */
    function fromBatch($product) { return $product.hasAttribute('data-from-batch'); }

    /** Dòng này có đang nằm trong định mức đã lưu không (đổi sang nguyên liệu khác thì không còn). */
    function isSaved($li) { return materialId($li) > 0 && $li.getAttribute('data-saved-id') === $li.getAttribute('data-material-id'); }

    /** Nhớ các thành phần đang có trong định mức, để biết đã thêm / bỏ gì kể từ lần lưu gần nhất. */
    function rememberNorm($product) {
        $product._norm = [...$product.querySelectorAll('.material-item:not(.production-cost-item)')].filter(isSaved)
            .map($li => ({ id: materialId($li), name: $li.querySelector('.input-material-name').value.trim() }));
    }

    // Đọc total_qty từ chính .input-total-qty để tôn trọng đúng giá trị user đã nhập
    // (không reformat / không tính lại từ qr × productQty — tránh nhảy số).
    function readMaterialTotalQty($li) {
        const $inp = $li.querySelector('.input-total-qty');
        return parseFloat($inp ? $inp.value : '0') || 0;
    }

    // Định mức của 1 dòng khi "Cập nhật định mức". Ô tổng chỉ hiện 2 số lẻ nên dòng CHƯA sửa phải giữ
    // đúng số đã lưu, không được tính ngược từ số đã làm tròn trên màn hình.
    function normOfRow($li, productQty) {
        const qr    = Number($li.getAttribute('data-quantity-required')) || 0;
        const $inp  = $li.querySelector('.input-total-qty');
        const shown = qr * productQty;
        const untouched = $inp && $inp.value === (shown ? formatTotalQty(shown) : '');
        return untouched ? qr : round6(readMaterialTotalQty($li) / productQty);
    }

    // ---------- Giá vốn xuất NVL theo MÔ HÌNH 2 LỚP GIÁ (server-side) ----------
    // Mỗi .material-item lưu data-line-cost (giá vốn đã tách lớp) + data-blended-price
    // (giá bình quân = cost/qty). getLineCost() ưu tiên giá trị server; fallback qty×giá.
    function getLineCost($li, totalQty) {
        const stored = $li.getAttribute('data-line-cost');
        if (stored !== null && stored !== '' && isFinite(Number(stored))) return Number(stored);
        const price = Number($li.getAttribute('data-purchase-price')) || 0;
        return totalQty * price;
    }

    function clearLineCost($li) {
        $li.removeAttribute('data-line-cost');
        $li.removeAttribute('data-blended-price');
        $li.removeAttribute('data-cost-failed');
        $li._split = null;
    }

    function fmtSplitQty(v) {
        const n = Number(v) || 0;
        const r = Math.round(n * 100) / 100;
        return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/\.?0+$/, '');
    }

    /** Hỏi máy chủ giá vốn 2 lớp của một lượng nguyên liệu tại ngày giờ đang chọn. */
    function quoteCost(mid, totalQty) {
        return postForm('compute_material_issue_cost', { material_id: mid, qty: totalQty, as_of: pickerToMysql() })
            .then(res => { if (!res || !res.success || !res.data) throw new Error('Chưa tính được giá vốn.'); return res.data; });
    }

    // Gọi endpoint tính giá 2 lớp cho 1 material-item, set .input-cost + data-line-cost,
    // rồi recompute tổng. notify=true → hiện cảnh báo tách giá khi qt > tồn-trước-nhập.
    // Hỏng giữa chừng thì đánh dấu data-cost-failed (dòng tạm tính theo qty × giá).
    function applyIssueCost($li, notify) {
        const mid      = materialId($li);
        const totalQty = readMaterialTotalQty($li);
        const $product = $li.closest('.product-item');
        const seq = (Number($li.getAttribute('data-cost-seq')) || 0) + 1;
        $li.setAttribute('data-cost-seq', String(seq));
        if (mid <= 0 || !(totalQty > 0)) {
            clearLineCost($li);
            recomputeMaterialCostFromTotal($li);
            if ($product) recomputeProductSubtotals($product);
            recomputeGrandTotals();
            return Promise.resolve();
        }
        // Bỏ qua response cũ nếu user đã đổi tiếp (race).
        const stale = () => (Number($li.getAttribute('data-cost-seq')) || 0) !== seq;

        waiting++;
        return quoteCost(mid, totalQty).then(d => {
            if (stale()) return;
            $li.removeAttribute('data-cost-failed');
            $li.setAttribute('data-line-cost', String(d.total_cost));
            $li.setAttribute('data-blended-price', String(d.unit_price));
            if (d.unit) $li.setAttribute('data-unit', d.unit);
            $li._split = d.warn ? { qOld: d.q_old, priceOld: d.price_old, qNew: d.q_new, priceNew: d.price_new } : null;
            const $c = $li.querySelector('.input-cost');
            if ($c) $c.value = formatMoney(d.total_cost);
            if ($product) recomputeProductSubtotals($product);
            recomputeGrandTotals();

            if (notify && d.warn) {
                const unit = d.unit ? (' ' + d.unit) : '';
                alert(
                    'Tách giá vốn "' + (d.material_name || '') + '":\n' +
                    '• Lớp cũ (lần nhập trước): ' + fmtSplitQty(d.q_old) + unit + ' × ' + formatMoney(d.price_old) + '\n' +
                    '• Lớp mới (lần nhập gần đây): ' + fmtSplitQty(d.q_new) + unit + ' × ' + formatMoney(d.price_new) + '\n' +
                    '= ' + formatMoney(d.total_cost)
                );
            }
        }).catch(err => {
            if (!stale()) $li.setAttribute('data-cost-failed', '1');
            console.warn('[investment_products] tính giá vốn:', err);
        }).then(() => { waiting--; changed(); });
    }

    /** Tính lại những dòng bị hỏng giữa chừng (mất mạng). */
    function retryFailedCosts() {
        return Promise.all([...$list.querySelectorAll('.material-item[data-cost-failed]')].map($li => applyIssueCost($li, false)));
    }

    // ---------- TASK 2: nạp total_qty NVL từ lần sản xuất tương đồng (±3% sản lượng) ----------
    // Ưu tiên truy vấn ngược finished_product_production_data theo iqt (= productQty).
    // Tìm thấy → ghi đè .input-total-qty của các material-item theo material_id rồi tính
    // lại định mức + giá vốn 2 lớp. Không tìm thấy → giữ nguyên cách load hiện tại.
    function applySimilarProductionIssue($product, productQty) {
        const pid = productId($product);
        if (pid <= 0 || !(productQty > 0)) return;
        waiting++;
        postForm('get_similar_production_materials', {
            product_id:   pid,
            quantity:     productQty,
            exclude_date: pickerToDateYMD()
        }).then(res => {
            if (!res || !res.success || !res.matched) return;
            const map = {};
            (res.materials || []).forEach(m => { map[parseInt(m.material_id, 10)] = Number(m.total_qty); });
            let applied = 0;
            $product.querySelectorAll('.material-item:not(.production-cost-item)').forEach($li => {
                const mid = parseInt($li.getAttribute('data-material-id'), 10) || 0;
                if (!mid) return;
                // Phân loại NVL: 'Bao bì trong' và 'Nhãn' dùng đúng SL sản xuất của SP
                // (1 SP = 1 đơn vị), KHÔNG lấy theo lần sản xuất tương đồng. Các loại còn
                // lại ('Nguyên liệu', 'Bao bì ngoài', …) giữ logic cũ: lấy total_qty từ lần
                // sản xuất gần đúng ±3%.
                const cls = ($li.getAttribute('data-classification') || '').trim();
                const usesProductQty = (cls === 'Bao bì trong' || cls === 'Nhãn');
                let newTotal;
                if (usesProductQty) {
                    newTotal = productQty;
                } else {
                    if (!(mid in map)) return;
                    newTotal = map[mid];
                }
                if (!isFinite(newTotal) || newTotal < 0) return;
                const newQR = round6(newTotal / productQty);
                $li.setAttribute('data-quantity-required', newQR);
                const price = Number($li.getAttribute('data-purchase-price')) || 0;
                const $inp = $li.querySelector('.input-total-qty');
                if ($inp) $inp.value = formatTotalQty(newTotal);
                const $f = $li.querySelector('.input-formula');
                if ($f) $f.value = formatQR(newQR) + 'x' + productQty;
                const $c = $li.querySelector('.input-cost');
                if ($c) $c.value = formatMoney(newTotal * price);
                clearLineCost($li);
                applyIssueCost($li, false); // seq guard đảm bảo response mới nhất thắng
                applied++;
            });
            if (applied > 0) {
                recomputeAllTotals();
                $product._similar = { date: res.source_date || '', qty: Number(res.source_quantity) || 0, off: Number(res.deviation) || 0 };
                const $lbl = $product.querySelector('.faq-label');
                if ($lbl) {
                    $lbl.title = 'Định mức NVL lấy theo lần sản xuất ngày ' + (res.source_date || '?')
                        + ' (SL ' + formatTotalQty(res.source_quantity || 0)
                        + ', lệch ' + (res.deviation != null ? res.deviation : 0) + '%).';
                }
            }
        }).catch(err => console.warn('[investment_products] tra lần sản xuất trước:', err)).then(() => { waiting--; changed(); });
    }

    // TASK 3a: cập nhật mọi dòng "Chi phí sản xuất" theo prodCostRate hiện tại.
    function refreshProductionCostRows() {
        $list.querySelectorAll('.product-item').forEach($p => {
            const qty = Number($p.getAttribute('data-quantity')) || 0;
            $p.querySelectorAll('.production-cost-item').forEach($li => {
                const cost = qty * prodCostRate;
                $li.setAttribute('data-line-cost', String(cost));
                const $c = $li.querySelector('.input-cost');
                if ($c) {
                    $c.value = formatMoney(cost);
                    $c.title = 'Đơn giá ' + formatMoney(prodCostRate) + '/đơn vị — sửa để đổi đơn giá';
                }
            });
        });
        recomputeAllTotals();
    }

    // TASK 1.2: cảnh báo tỉ lệ (Giá trị - Tổng vốn) / Tổng vốn = k bằng chấm tròn bên
    // phải "Giá trị". k<0.15 đỏ · 0.15<=k<0.25 vàng · 0.25<=k<=1 không cảnh báo · k>1 xanh.
    function updateValueWarningDot($product, a, b) {
        const $dot = $product.querySelector('.value-warning-dot');
        if (!$dot) return;
        $dot.className = 'value-warning-dot';
        $dot.removeAttribute('title');
        if (!(a > 0)) return; // chưa xác định được tỉ lệ khi tổng vốn = 0
        const k = (b - a) / a;
        const pct = (k * 100).toFixed(1) + '%';
        if (k < 0.15) {
            $dot.classList.add('dot-red');
            $dot.title = 'Giá trị chỉ cao hơn vốn ' + pct + ' — biên lợi nhuận thấp.';
        } else if (k < 0.25) {
            $dot.classList.add('dot-yellow');
            $dot.title = 'Giá trị cao hơn vốn ' + pct + ' — biên lợi nhuận trung bình.';
        } else if (k <= 1) {
            // trong khoảng bình thường, không cảnh báo
        } else {
            $dot.classList.add('dot-green');
            $dot.title = 'Giá trị cao hơn vốn ' + pct + ' — biên lợi nhuận cao.';
        }
    }

    function recomputeProductSubtotals($product) {
        const productQty = Number($product.getAttribute('data-quantity')) || 0;
        const sysPrice   = Number($product.getAttribute('data-system-price')) || 0;
        let subtotalCost = 0;
        $product.querySelectorAll('.material-item').forEach($li => {
            const totalQty = readMaterialTotalQty($li);
            subtotalCost += getLineCost($li, totalQty);
        });
        const subtotalValue = productQty * sysPrice;
        const totals = $product.querySelectorAll('.sub-total .total p');
        if (totals[0]) totals[0].textContent = formatMoney(subtotalCost);
        if (totals[1]) totals[1].textContent = formatMoney(subtotalValue);
        updateValueWarningDot($product, subtotalCost, subtotalValue);
    }

    function recomputeGrandTotals() {
        let totalCost = 0, totalValue = 0;
        const $products = $list.querySelectorAll('.product-item'); // mỗi sản phẩm của ngày = 1 thẻ
        $products.forEach($p => {
            const totals = $p.querySelectorAll('.sub-total .total p');
            if (totals[0]) totalCost  += parseMoney(totals[0].textContent);
            if (totals[1]) totalValue += parseMoney(totals[1].textContent);
        });
        if ($totalCount) $totalCount.textContent = $products.length;
        if ($totalCost) $totalCost.textContent = formatMoney(totalCost);
        if ($totalVal)  $totalVal.textContent  = formatMoney(totalValue);
        jeSyncAmountFromTotals();
        changed();
    }

    // Hàm tổng hợp: gọi khi bất kỳ thay đổi nào ảnh hưởng đến số liệu hiển thị.
    function recomputeAllTotals() {
        $list.querySelectorAll('.product-item').forEach($p => recomputeProductSubtotals($p));
        recomputeGrandTotals();
    }

    function readGrandTotals() {
        return {
            cost_price:  $totalCost ? parseMoney($totalCost.textContent) : 0,
            goods_value: $totalVal  ? parseMoney($totalVal.textContent)  : 0,
        };
    }

    // Build payload items[] có materials từ DOM hiện tại — dùng cho cả Ghi và Sửa.
    // Mỗi item bao gồm product_qty + total_cost + expected_value đọc thẳng từ
    // .sub-total .total p (vị trí 1 = Tổng vốn, vị trí 2 = Giá trị) để khớp DOM 1:1.
    function collectItemsForPayload() {
        const items = [];
        $list.querySelectorAll('.product-item').forEach($p => {
            const pid = parseInt($p.getAttribute('data-product-id'), 10);
            if (!pid) return;
            const productQty = Number($p.getAttribute('data-quantity')) || 0;
            const materials = [];
            $p.querySelectorAll('.material-item').forEach($li => {
                const mid   = parseInt($li.getAttribute('data-material-id'), 10);
                if (!mid) return;
                const price     = Number($li.getAttribute('data-purchase-price')) || 0;
                const total_qty = readMaterialTotalQty($li);
                const total_cost = getLineCost($li, total_qty);  // giá vốn 2 lớp (nếu có)
                const blended    = Number($li.getAttribute('data-blended-price'));
                const unit_price = (isFinite(blended) && blended > 0) ? blended : price;
                materials.push({
                    material_id: mid,
                    total_qty:   total_qty,
                    unit_price:  unit_price,
                    total_cost:  total_cost,
                });
            });

            const totals = $p.querySelectorAll('.sub-total .total p');
            const total_cost     = totals[0] ? parseMoney(totals[0].textContent) : 0;
            const expected_value = totals[1] ? parseMoney(totals[1].textContent) : 0;

            items.push({
                product_id:     pid,
                product_qty:    productQty,
                total_cost:     total_cost,
                expected_value: expected_value,
                materials:      materials,
            });
        });
        return items;
    }

    // ---------- Edit material total-qty (the "144" input) ----------
    /**
     * Áp tổng lượng dùng đang nằm trong .input-total-qty: tính lại định mức + giá vốn của dòng.
     * Dòng đã có trong định mức thì lưu luôn định mức mới; dòng mới chờ "Cập nhật định mức"; phiếu cũ thì chỉ đổi trên phiếu.
     */
    function applyMaterialTotal($li, notify) {
        const $product   = $li.closest('.product-item');
        const productQty = Number($product.getAttribute('data-quantity')) || 0;
        if (productQty <= 0) {
            recomputeMaterialRow($li, productQty);
            return Promise.resolve(fail('Số lượng sản phẩm không hợp lệ — chưa có dữ liệu nhập kho cho ngày này.'));
        }
        const newTotal = Number($li.querySelector('.input-total-qty').value);
        if (!isFinite(newTotal) || newTotal < 0) {
            recomputeMaterialRow($li, productQty);
            return Promise.resolve(fail(''));
        }
        // qty_required mới = total / quantity (tròn 6 số lẻ) — chỉ dùng cho .input-formula
        // và lưu DB. KHÔNG ghi đè .input-total-qty (giữ đúng giá trị user vừa nhập).
        const newQR = round6(newTotal / productQty);
        $li.setAttribute('data-quantity-required', newQR);
        const price = Number($li.getAttribute('data-purchase-price')) || 0;
        $li.querySelector('.input-formula').value = formatQR(newQR) + 'x' + productQty;
        // Hiển thị tạm qty×giá; clear override cũ rồi gọi server tính giá vốn 2 lớp.
        $li.querySelector('.input-cost').value    = formatMoney(newTotal * price);
        clearLineCost($li);
        recomputeAllTotals();
        applyIssueCost($li, notify);

        if (!isSaved($li) || fromBatch($product)) return Promise.resolve(OK);
        return save('update_material_qty', {
            product_id:        productId($product),
            material_id:       materialId($li),
            quantity_required: newQR
        }, 'Không lưu được giá trị.');
    }

    $list.addEventListener('change', (e) => {
        const $inp = e.target.closest('.input-total-qty');
        const $li  = $inp && $inp.closest('.material-item');
        if ($li) applyMaterialTotal($li, true).then(say);
    });

    // ---------- Edit material total-cost → cập nhật purchase_price ----------
    /** Thành tiền mới kéo theo giá mua mỗi đơn vị bao nhiêu? { ok, message, price, same } — same: giá không đổi sau khi làm tròn. */
    function priceFromCost($li, newCost) {
        const totalQty = readMaterialTotalQty($li);
        if (!isFinite(newCost) || newCost < 0 || totalQty <= 0) return fail(totalQty <= 0 ? 'Tổng số lượng nguyên liệu không hợp lệ.' : '');
        const price = Math.round(newCost / totalQty);
        return { ok: true, message: '', price, same: price === (Number($li.getAttribute('data-purchase-price')) || 0) };
    }

    /** Đưa ô thành tiền về đúng số đang tính trong tổng vốn. */
    function showLineCost($li) {
        $li.querySelector('.input-cost').value = formatMoney(getLineCost($li, readMaterialTotalQty($li)));
    }

    /**
     * Nhận tổng giá vốn người dùng gõ tay cho một dòng (ghi đè giá 2 lớp tự động). Giá mỗi đơn vị đổi thì lưu luôn
     * thành giá mua mới của nguyên liệu — nơi gọi phải hỏi trước. Máy chủ không nhận thì trả lại số cũ.
     */
    function setMaterialCost($li, newCost) {
        const p = priceFromCost($li, newCost);
        if (!p.ok) { showLineCost($li); return Promise.resolve(p); }
        const KEYS = ['data-purchase-price', 'data-line-cost', 'data-blended-price'];
        const old = KEYS.map(k => $li.getAttribute(k)), oldSplit = $li._split;
        $li.setAttribute('data-cost-seq', String((Number($li.getAttribute('data-cost-seq')) || 0) + 1)); // bỏ lượt tính đang chờ
        $li.removeAttribute('data-cost-failed');
        $li.setAttribute('data-line-cost', String(newCost));
        $li._split = null;
        if (!p.same) {
            $li.setAttribute('data-purchase-price', p.price);
            $li.setAttribute('data-blended-price', String(p.price));
        }
        showLineCost($li);
        recomputeAllTotals();
        if (p.same) return Promise.resolve(OK);

        return save('update_material_purchase_price', { material_id: materialId($li), price: p.price }, 'Không lưu được giá mua.').then(r => {
            if (!r.ok) {
                KEYS.forEach((k, i) => { if (old[i] === null) $li.removeAttribute(k); else $li.setAttribute(k, old[i]); });
                $li._split = oldSplit;
                showLineCost($li);
                recomputeAllTotals();
            }
            return r;
        });
    }

    /** Đổi đơn giá "Chi phí sản xuất" — áp dụng cho TẤT CẢ sản phẩm, nơi gọi phải hỏi trước. */
    function setProductionRate(newRate) {
        const oldRate = prodCostRate;
        prodCostRate = newRate;
        refreshProductionCostRows();
        return save('save_production_cost_rate', { rate: newRate }, 'Không lưu được đơn giá.').then(r => {
            if (!r.ok) { prodCostRate = oldRate; refreshProductionCostRows(); }
            return r;
        });
    }

    // newPrice = input-cost / input-total-qty. Confirm trước khi gọi API.
    $list.addEventListener('change', (e) => {
        const $inp = e.target.closest('.input-cost');
        if (!$inp) return;
        const $li = $inp.closest('.material-item');
        if (!$li) return;
        const newCost = parseMoney($inp.value);

        // TASK 3a: dòng "Chi phí sản xuất" → sửa .input-cost = đổi đơn giá (lưu config).
        if ($li.classList.contains('production-cost-item')) {
            const $product = $li.closest('.product-item');
            const qty = Number($product ? $product.getAttribute('data-quantity') : 0) || 0;
            const newRate = qty > 0 ? Math.round(newCost / qty) : prodCostRate;
            $inp.value = formatMoney(qty * prodCostRate);
            if (qty <= 0) { alert('Số lượng sản phẩm không hợp lệ.'); return; }
            if (newCost < 0 || newRate === prodCostRate) return;
            if (!confirm('Đổi đơn giá chi phí sản xuất thành ' + formatMoney(newRate) + '/đơn vị?\n(áp dụng cho tất cả sản phẩm)')) return;
            setProductionRate(newRate).then(say);
            return;
        }

        const p = priceFromCost($li, newCost);
        if (p.ok && !p.same) {
            const matName = $li.querySelector('.input-material-name').value.trim();
            if (!confirm('Cập nhật thay đổi giá mua ' + matName + ' thành ' + formatMoney(p.price) + '?')) { showLineCost($li); return; }
        }
        setMaterialCost($li, newCost).then(say);
    });

    // ---------- FAQ toggle ----------
    $list.addEventListener('click', (e) => {
        const $hdr = e.target.closest('.material-faq-header');
        if (!$hdr) return;
        const $faq = $hdr.parentElement;
        const open = $faq.classList.toggle('open');
        $hdr.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    /* ============================================================
     *   MATERIAL EDITING (x / Thêm thành phần / kéo sắp xếp / đổi NVL)
     *   Bất kỳ thay đổi cấu trúc nào (xóa / thêm / kéo / đổi tên) đều hiện
     *   button "Cập nhật định mức" để user đồng bộ product_materials.
     *   Riêng thẻ của phiếu cũ thì không: phiếu cũ không được đổi định mức.
     * ============================================================ */
    function markProductDirty($product) {
        if (!$product) return;
        const btn = $product.querySelector('.btn-update-norm');
        if (btn && !fromBatch($product)) btn.style.display = '';
        changed();
    }

    function updateFaqCount($product) {
        if (!$product) return;
        const n   = $product.querySelectorAll('.material-item:not(.production-cost-item)').length;
        const lbl = $product.querySelector('.faq-label');
        if (lbl) lbl.textContent = 'Chi tiết nguyên liệu (' + n + ')';
    }

    // Tính lại formula + cost của 1 material-item từ .input-total-qty và data-purchase-price hiện tại.
    function recomputeMaterialCostFromTotal($li) {
        const $product   = $li.closest('.product-item');
        const productQty = Number($product.getAttribute('data-quantity')) || 0;
        const totalQty   = readMaterialTotalQty($li);
        const price      = Number($li.getAttribute('data-purchase-price')) || 0;
        const qr         = productQty > 0 ? round6(totalQty / productQty) : 0;
        $li.setAttribute('data-quantity-required', qr);
        const $f = $li.querySelector('.input-formula');
        if ($f) $f.value = productQty > 0 ? formatQR(qr) + 'x' + productQty : '';
        const $c = $li.querySelector('.input-cost');
        if ($c) $c.value = formatMoney(totalQty * price);
    }

    // ---------- Material name suggestion dropdown ----------
    function hideMatDropdown($dd) {
        if (!$dd) return;
        $dd.classList.remove('active');
        $dd.innerHTML = '';
        matActiveIdx = -1;
    }

    function hideAllMatDropdowns() {
        $list.querySelectorAll('.material-dropdown.active').forEach(hideMatDropdown);
    }

    function renderMatDropdown($dd, items) {
        matActiveIdx = -1;
        if (!items.length) {
            $dd.innerHTML = '<li class="empty">Không tìm thấy NVL</li>';
        } else {
            $dd.innerHTML = items.map(it =>
                `<li data-id="${it.id}" data-price="${Number(it.purchase_price) || 0}" data-unit="${escapeHtml(it.unit || '')}" data-classification="${escapeHtml(it.classification || '')}" data-name="${escapeHtml(it.material_name)}">${escapeHtml(it.material_name)}</li>`
            ).join('');
        }
        $dd.classList.add('active');
    }

    const runMaterialNameSearch = debounce(function ($input) {
        const $field = $input.closest('.material-name-field');
        const $dd    = $field ? $field.querySelector('.material-dropdown') : null;
        if (!$dd) return;
        const kw = $input.value.trim();
        if (kw === '') { hideMatDropdown($dd); return; }
        postForm('search_materials', { keyword: kw }).then(res => {
            renderMatDropdown($dd, (res && res.data) || []);
        });
    }, 220);

    /** Gán một nguyên liệu (món trong kết quả tìm) vào dòng. Dòng đổi sang nguyên liệu khác thì chờ "Cập nhật định mức". */
    function applyMaterial($li, mat, notify) {
        $li.setAttribute('data-material-id', Number(mat.id) || 0);
        $li.setAttribute('data-classification', mat.classification || '');
        $li.setAttribute('data-unit', mat.unit || '');
        $li.setAttribute('data-purchase-price', Number(mat.purchase_price) || 0);
        $li.querySelector('.input-material-name').value = mat.material_name || '';
        const $product = $li.closest('.product-item');
        clearLineCost($li); // đổi NVL → bỏ giá vốn cũ, tính lại theo 2 lớp
        recomputeMaterialCostFromTotal($li);
        recomputeProductSubtotals($product);
        recomputeGrandTotals();
        markProductDirty($product);
        return applyIssueCost($li, notify);
    }

    function pickMaterial($opt) {
        const $li = $opt.closest('.material-item');
        if (!$li) return;
        const at = k => $opt.getAttribute('data-' + k) || '';
        hideMatDropdown($opt.closest('.material-dropdown'));
        applyMaterial($li, { id: at('id'), material_name: at('name'), unit: at('unit'), classification: at('classification'), purchase_price: at('price') }, true);
        // Chọn xong → focus qua SL để user nhập luôn số lượng.
        const $qty = $li.querySelector('.input-total-qty');
        if ($qty) { $qty.focus(); $qty.select(); }
    }

    // Gõ vào ô tên → tìm gợi ý; reset material-id về 0 (buộc chọn lại từ dropdown).
    $list.addEventListener('input', (e) => {
        const $name = e.target.closest('.input-material-name');
        if (!$name) return;
        if ($name.tagName === 'TEXTAREA') {
            $name.style.height = 'auto';
            $name.style.height = $name.scrollHeight + 'px';
        }
        const $li = $name.closest('.material-item');
        $li.setAttribute('data-material-id', '0');
        clearLineCost($li);
        runMaterialNameSearch($name);
        markProductDirty($li.closest('.product-item'));
    });

    // Điều khiển dropdown gợi ý NVL bằng bàn phím: ArrowUp/Down di chuyển,
    // Tab/Enter chọn dòng đang active (hoặc dòng đầu nếu chưa di chuyển).
    $list.addEventListener('keydown', (e) => {
        // Enter trên SL/giá trị chỉ để chốt giá trị (kích hoạt 'change') — không được
        // làm gì khác (không thêm dòng, không submit ẩn).
        const $qtyOrCost = e.target.closest('.input-total-qty, .input-cost');
        if ($qtyOrCost) {
            if (e.key === 'Enter') { e.preventDefault(); $qtyOrCost.blur(); }
            return;
        }
        const $name = e.target.closest('.input-material-name');
        if (!$name) return;
        const $field = $name.closest('.material-name-field');
        const $dd = $field ? $field.querySelector('.material-dropdown') : null;
        const ddActive = $dd && $dd.classList.contains('active');
        if ($name.tagName === 'TEXTAREA' && e.key === 'Enter' && !ddActive) {
            e.preventDefault();
            return;
        }
        if (!ddActive) return;
        const items = $dd.querySelectorAll('li:not(.empty)');
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            matActiveIdx = (matActiveIdx + 1) % items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            matActiveIdx = (matActiveIdx - 1 + items.length) % items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            const idx = matActiveIdx >= 0 ? matActiveIdx : 0;
            if (items[idx]) {
                e.preventDefault();
                pickMaterial(items[idx]);
            }
            return;
        } else if (e.key === 'Escape') {
            hideMatDropdown($dd);
            return;
        } else {
            return;
        }
        items.forEach(li => li.classList.remove('active'));
        items[matActiveIdx].classList.add('active');
        items[matActiveIdx].scrollIntoView({ block: 'nearest' });
    });

    // ---------- Click: xóa thành phần / thêm thành phần / cập nhật định mức ----------
    function removeMaterial($li) {
        const $product = $li.closest('.product-item');
        $li.remove();
        updateFaqCount($product);
        markProductDirty($product);
        recomputeProductSubtotals($product);
        recomputeGrandTotals();
    }

    /** Thêm một dòng thành phần trống ở cuối thẻ, trả về dòng đó. */
    function addMaterialRow($product) {
        const $listMat = $product.querySelector('.list-material');
        $listMat.insertAdjacentHTML('beforeend', buildMaterialHTML(
            { material_id: 0, material_name: '', quantity_required: 0, purchase_price: 0 },
            Number($product.getAttribute('data-quantity')) || 0, false
        ));
        updateFaqCount($product);
        markProductDirty($product);
        return $listMat.lastElementChild;
    }

    /**
     * Có tính "Chi phí sản xuất" cho sản phẩm này không (vd hàng mẫu thì không) — lưu ngay (flag riêng trên
     * products, không thuộc product_materials nên không cần "Cập nhật định mức").
     */
    function setProductionCostExcluded($product, excluded) {
        return save('remove_production_cost_from_product', { product_id: productId($product), restore: excluded ? '' : 1 },
            excluded ? 'Không gỡ được.' : 'Không tính lại được.').then(r => {
            if (!r.ok) return r;
            const $row = $product.querySelector('.production-cost-item');
            if ($row) $row.remove();
            if (!excluded) $product.querySelector('.list-material').insertAdjacentHTML('beforeend', buildProductionCostRow($product.getAttribute('data-quantity')));
            $product.querySelector('.btn-restore-production-cost').style.display = excluded ? '' : 'none';
            recomputeProductSubtotals($product);
            recomputeGrandTotals();
            return r;
        });
    }

    $list.addEventListener('click', (e) => {
        const $b = e.target.closest('.btn-remove-material, .btn-remove-production-cost, .btn-restore-production-cost, .btn-add-material, .btn-update-norm');
        if (!$b) return;
        const $product = $b.closest('.product-item');
        if ($b.classList.contains('btn-remove-material')) removeMaterial($b.closest('.material-item'));
        else if ($b.classList.contains('btn-remove-production-cost')) setProductionCostExcluded($product, true).then(say);
        else if ($b.classList.contains('btn-restore-production-cost')) setProductionCostExcluded($product, false).then(say);
        else if ($b.classList.contains('btn-add-material')) addMaterialRow($product).querySelector('.input-material-name').focus();
        else saveNorm($product).then(r => (r.ok ? toast('Đã cập nhật định mức.') : say(r)));
    });

    /** "Cập nhật định mức": các thành phần và lượng đang có trên thẻ trở thành công thức của sản phẩm (product_materials). */
    function saveNorm($product) {
        const pid        = productId($product);
        const productQty = Number($product.getAttribute('data-quantity')) || 0;
        const no = message => Promise.resolve(fail(message));
        if (fromBatch($product)) return no('Sửa phiếu cũ thì không đổi định mức. Muốn đổi, mở màn Định mức hoặc Công thức sản xuất.');
        if (!pid) return no('Thiếu mã sản phẩm.');
        if (productQty <= 0) return no('Số lượng sản phẩm không hợp lệ — không thể tính định mức.');

        const $rows = [...$product.querySelectorAll('.material-item:not(.production-cost-item)')];
        const materials = [];
        let invalid = false;
        $rows.forEach($li => {
            const mid  = materialId($li);
            const name = ($li.querySelector('.input-material-name').value || '').trim();
            if (!mid) { if (name !== '') invalid = true; return; }
            materials.push({ material_id: mid, quantity_required: normOfRow($li, productQty) });
        });
        if (invalid) return no('Có thành phần chưa được chọn từ danh sách gợi ý. Vui lòng chọn lại.');
        if (!materials.length) return no('Cần ít nhất 1 thành phần.');

        return save('update_product_norm', { product_id: pid, materials: JSON.stringify(materials) }, 'Không cập nhật được định mức.').then(r => {
            if (!r.ok) return r;
            $rows.forEach($li => $li.setAttribute('data-saved-id', $li.getAttribute('data-material-id')));
            rememberNorm($product);
            $product.querySelector('.btn-update-norm').style.display = 'none';
            changed();
            return r;
        });
    }

    // ---------- Mousedown: chọn NVL trong dropdown / bật kéo qua tay cầm ----------
    $list.addEventListener('mousedown', (e) => {
        const $opt = e.target.closest('.material-dropdown li');
        if ($opt && !$opt.classList.contains('empty')) {
            e.preventDefault(); // giữ focus, tránh blur trước khi chọn
            pickMaterial($opt);
            return;
        }
        const $handle = e.target.closest('.material-drag-handle');
        if ($handle) {
            const $li = $handle.closest('.material-item');
            if ($li) $li.draggable = true;
        }
    });

    // Ẩn dropdown khi click ra ngoài ô tên.
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.material-name-field')) hideAllMatDropdowns();
    });

    // ---------- Drag & drop sắp xếp .material-item (trong cùng 1 list-material) ----------
    let $dragEl = null;

    function getDragAfterElement($listMat, y) {
        const els = [...$listMat.querySelectorAll('.material-item:not(.dragging)')];
        let closest = { offset: -Infinity, el: null };
        els.forEach($el => {
            const box    = $el.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            if (offset < 0 && offset > closest.offset) closest = { offset, el: $el };
        });
        return closest.el;
    }

    $list.addEventListener('dragstart', (e) => {
        const $li = e.target.closest('.material-item');
        if (!$li || !$li.draggable) return;
        $dragEl = $li;
        $li.classList.add('dragging');
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });

    $list.addEventListener('dragover', (e) => {
        if (!$dragEl) return;
        const $listMat = e.target.closest('.list-material');
        if (!$listMat || $listMat !== $dragEl.parentElement) return; // chỉ trong cùng list
        e.preventDefault();
        const $after = getDragAfterElement($listMat, e.clientY);
        if ($after == null) $listMat.appendChild($dragEl);
        else $listMat.insertBefore($dragEl, $after);
    });

    $list.addEventListener('dragend', () => {
        if (!$dragEl) return;
        $dragEl.classList.remove('dragging');
        $dragEl.draggable = false;
        const $product = $dragEl.closest('.product-item');
        markProductDirty($product);
        recomputeProductSubtotals($product);
        recomputeGrandTotals();
        $dragEl = null;
    });

    // Nhấn tay cầm rồi thả mà không kéo → tắt lại draggable để không cản thao tác input.
    document.addEventListener('mouseup', () => {
        if ($dragEl) return;
        $list.querySelectorAll('.material-item[draggable="true"]').forEach($li => { $li.draggable = false; });
    });

    // ---------- Date-driven reload ----------
    function reloadItemsForCurrentDate() {
        const date = pickerToDateYMD();
        if (!date) return Promise.resolve([]);
        const seq = ++loadSeq;
        return postForm('get_investment_items_for_date', { date }).then(res => {
            const items = (res && res.success && Array.isArray(res.data)) ? res.data : [];
            if (seq !== loadSeq) return items; // đã đổi sang ngày khác trong lúc chờ
            currentItems = items;
            if (!editingBatchKey) renderListFrom(items);
            return items;
        });
    }

    // ---------- Edit batch mode ----------
    function enterEditMode(batch) {
        if (!editingBatchKey) dateBeforeEdit = $dateTime.value;
        editingBatchKey = batch.group_key;
        const localVal = mysqlToLocalValue(batch.created_at);
        if (localVal) $dateTime.value = localVal;
        jeAmountTouched = false;
        if (window.JE && window.JE.loadTemplatesAsBlocks) window.JE.loadTemplatesAsBlocks(); // xong thì phát 'je:blocks-ready'

        // Load list-material từ stock_exports lịch sử của batch
        return postForm('get_investment_batch_detail', { group_key: batch.group_key }).then(res => {
            const items = (res && res.success && Array.isArray(res.data)) ? res.data : [];
            if (editingBatchKey !== batch.group_key) return items; // đã thoát / mở phiếu khác trong lúc chờ
            renderListFrom(items);
            $banner.style.display = 'flex';
            $bannerLb.textContent = batch.date_display;
            $btnRec.style.display = 'none';
            if ($btnEdit) $btnEdit.style.display = ''; // chỉ hiện "Sửa" khi sửa từ lịch sử
            document.querySelector('.content').scrollIntoView({ behavior: 'smooth' });
            return items;
        });
    }

    // keepEdits=true → giữ nguyên list-product user vừa sửa (không nạp lại
    // items theo ngày từ server). Dùng sau khi user nhấn Sửa thành công.
    function exitEditMode(keepEdits) {
        editingBatchKey = null;
        $banner.style.display = 'none';
        $btnRec.style.display = '';
        if ($btnEdit) $btnEdit.style.display = 'none'; // thoát sửa → ẩn lại "Sửa"
        // Dựng lại bút toán mẫu như lúc mới mở trang. Để trống thì lần Ghi ngay sau đó (chưa tải lại trang) sẽ thiếu bút toán.
        jeAmountTouched = false;
        if (window.JE && window.JE.prefillFromHistory) window.JE.prefillFromHistory().then(jeSyncAmountFromTotals, () => {});
        changed();
        if (keepEdits) return;
        // Danh sách quay về ngày trước đó thì ngày giờ cũng phải quay về, không thì lần Ghi kế tiếp rơi vào ngày của phiếu cũ.
        if (dateBeforeEdit) $dateTime.value = dateBeforeEdit;
        renderListFrom(currentItems);
    }

    $btnCancel.addEventListener('click', (e) => {
        e.preventDefault();
        exitEditMode();
    });

    // ---------- Picker change ----------
    $dateTime.addEventListener('change', () => {
        if (editingBatchKey) return;
        reloadItemsForCurrentDate();
    });

    // ---------- Record / Edit buttons ----------
    function flashActive(btn) {
        [$btnRec, $btnEdit].forEach(b => b && b.classList.remove('active'));
        if (btn) btn.classList.add('active');
    }

    // TASK 1.2: lời nhắc lịch nhanh cho NVL "sắp hết" (ip-warn-caution) — thêm
    // vào calendar_events qua evcalCreate (module home/index), nội dung
    // "Order {tên thường gọi}". Ngày tính từ hôm nay theo lựa chọn.
    const CAL_REMIND_OPTIONS = [
        { label: 'Ngày mai', days: 1 },
        { label: '3 ngày sau', days: 3 },
        { label: 'Tuần sau', days: 7 },
        { label: '2 tuần sau', days: 14 },
        { label: 'Tháng sau', months: 1 },
    ];

    function calRemindDateYMD(opt) {
        const d = new Date();
        if (opt.months) d.setMonth(d.getMonth() + opt.months);
        if (opt.days) d.setDate(d.getDate() + opt.days);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    // Giờ gợi ý = giờ sự kiện cuối cùng (có giờ) trong ngày + 15 phút; chưa có sự kiện
    // nào thì mặc định 09:00 — giống hệt logic suggestTime() ở trang Lịch phóng to
    // (public/js/calendar_full.js).
    function suggestCalTime(events) {
        const evs = (events || []).filter(it => it && it.event_time);
        if (!evs.length) return '09:00';
        const last = evs[evs.length - 1];
        const parts = last.event_time.split(':');
        const mins = (parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10) + 15) % 1440;
        const pad2 = n => String(n).padStart(2, '0');
        return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60);
    }

    function fetchCalDayEvents(dateYMD) {
        const body = new URLSearchParams({ date: dateYMD });
        return fetch('?mod=home&controllers=index&action=evcalDay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString()
        }).then(r => r.json());
    }

    function addMaterialCalReminder(materialName, dateYMD) {
        return fetchCalDayEvents(dateYMD).then(res => {
            const timeStr = suggestCalTime((res && res.data) || []);
            const body = new URLSearchParams({ date: dateYMD, time: timeStr, content: 'Order ' + materialName });
            return fetch('?mod=home&controllers=index&action=evcalCreate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: body.toString()
            }).then(r => r.json());
        });
    }

    // TASK 1.1: gom cảnh báo tồn NVL (không đủ / sắp hết) trả về từ record_investment
    // thành 1 modal duy nhất. n1 = tồn trước xuất, q1 = SL xuất, k = n1 - q1.
    function buildStockWarningRow(w) {
        const unit = w.unit ? (' ' + w.unit) : '';
        const insufficient = w.type === 'insufficient';
        const cls = insufficient ? 'ip-warn-item ip-warn-danger' : 'ip-warn-item ip-warn-caution';
        const msg = insufficient
            ? 'Tồn không đủ để xuất sản xuất — thiếu ' + fmtSplitQty(Math.abs(w.k)) + unit + '.'
            : 'Tồn còn lại ' + fmtSplitQty(w.k) + unit + ' (' + fmtSplitQty(w.n1 > 0 ? (w.k * 100 / w.n1) : 0) + '% so với trước xuất) — sắp hết, nên xem xét đặt thêm.';
        const calBtn = insufficient ? '' : `
                    <div class="ip-warn-cal">
                        <button type="button" class="ip-warn-cal-btn" data-material="${escapeHtml(w.common_name || w.material_name)}">+ Lịch</button>
                        <ul class="ip-warn-cal-menu" hidden>${CAL_REMIND_OPTIONS.map((o, i) => `<li data-idx="${i}">${o.label}</li>`).join('')}</ul>
                    </div>`;
        return `
            <li class="${cls}">
                <span class="ip-warn-icon">${insufficient ? '⛔' : '⚠'}</span>
                <div class="ip-warn-body">
                    <p class="ip-warn-name">${escapeHtml(w.material_name)}</p>
                    <p class="ip-warn-msg">${msg}</p>
                    <p class="ip-warn-detail">Tồn trước xuất: ${fmtSplitQty(w.n1)}${unit} · SL xuất: ${fmtSplitQty(w.q1)}${unit}</p>
                    ${calBtn}
                </div>
            </li>`;
    }

    // TASK: cảnh báo NVL "kiểm soát" (module tea_scent_group) sắp cần ủ thêm.
    // a = tồn trước xuất, b = SL xuất lần này, times_left = round(a/b, 2).
    function buildTeaScentWarningRow(w) {
        const unit = w.unit ? (' ' + w.unit) : '';
        const products = (w.products || []).join(', ');
        return `
            <li class="ip-warn-item ip-warn-caution">
                <span class="ip-warn-icon">⚠</span>
                <div class="ip-warn-body">
                    <p class="ip-warn-name">${escapeHtml(w.material_name)}</p>
                    <p class="ip-warn-msg">Tồn chỉ còn đủ dùng khoảng ${fmtSplitQty(w.times_left)} lần nữa (ngưỡng cảnh báo: ${fmtSplitQty(w.threshold)} lần) — nên ủ thêm.</p>
                    <p class="ip-warn-detail">Tồn trước xuất: ${fmtSplitQty(w.a)}${unit} · SL xuất lần này: ${fmtSplitQty(w.b)}${unit}${products ? (' · SP: ' + escapeHtml(products)) : ''}</p>
                </div>
            </li>`;
    }

    function showTeaScentWarnings(warnings, onClose) {
        if (!Array.isArray(warnings) || !warnings.length) {
            if (onClose) onClose();
            return;
        }
        const rows = warnings.map(buildTeaScentWarningRow).join('');
        const wrap = document.createElement('div');
        wrap.innerHTML = `
            <div class="ip-warn-mask">
                <div class="ip-warn-box">
                    <div class="ip-warn-title">Cảnh báo NVL ủ hương</div>
                    <ul class="ip-warn-list">${rows}</ul>
                    <div class="ip-warn-foot">
                        <button type="button" class="ip-warn-close-btn">Đã hiểu</button>
                    </div>
                </div>
            </div>`;
        const $mask = wrap.firstElementChild;
        document.body.appendChild($mask);
        const close = () => { $mask.remove(); if (onClose) onClose(); };
        $mask.querySelector('.ip-warn-close-btn').addEventListener('click', close);
        $mask.addEventListener('click', (e) => { if (e.target === $mask) close(); });
    }

    // Menu dùng position:fixed (thoát khỏi overflow-y:auto của .ip-warn-list) nên
    // toạ độ phải tính bằng tay theo vị trí nút trên viewport; lật lên trên nếu
    // không đủ chỗ bên dưới.
    function positionCalMenu(btn, menu) {
        const r = btn.getBoundingClientRect();
        menu.style.left = r.left + 'px';
        const menuH = menu.offsetHeight || (CAL_REMIND_OPTIONS.length * 30 + 8);
        const spaceBelow = window.innerHeight - r.bottom;
        if (spaceBelow < menuH + 8 && r.top > menuH + 8) {
            menu.style.top = (r.top - menuH - 4) + 'px';
        } else {
            menu.style.top = (r.bottom + 4) + 'px';
        }
    }

    function showStockWarnings(warnings, onClose) {
        if (!Array.isArray(warnings) || !warnings.length) {
            if (onClose) onClose();
            return;
        }
        const rows = warnings.map(buildStockWarningRow).join('');
        const wrap = document.createElement('div');
        wrap.innerHTML = `
            <div class="ip-warn-mask">
                <div class="ip-warn-box">
                    <div class="ip-warn-title">Cảnh báo tồn nguyên liệu</div>
                    <ul class="ip-warn-list">${rows}</ul>
                    <div class="ip-warn-foot">
                        <button type="button" class="ip-warn-close-btn">Đã hiểu</button>
                    </div>
                </div>
            </div>`;
        const $mask = wrap.firstElementChild;
        document.body.appendChild($mask);
        const $list = $mask.querySelector('.ip-warn-list');
        $list.addEventListener('scroll', () => {
            $mask.querySelectorAll('.ip-warn-cal-menu').forEach(m => { m.hidden = true; });
        });
        const close = () => { $mask.remove(); if (onClose) onClose(); };
        $mask.querySelector('.ip-warn-close-btn').addEventListener('click', close);
        $mask.addEventListener('click', (e) => {
            if (e.target === $mask) { close(); return; }
            const calBtn = e.target.closest('.ip-warn-cal-btn');
            if (calBtn) {
                e.stopPropagation();
                const menu = calBtn.nextElementSibling;
                $mask.querySelectorAll('.ip-warn-cal-menu').forEach(m => { if (m !== menu) m.hidden = true; });
                const willOpen = menu.hidden;
                menu.hidden = !willOpen;
                if (willOpen) positionCalMenu(calBtn, menu);
                return;
            }
            const opt = e.target.closest('.ip-warn-cal-menu li');
            if (opt) {
                e.stopPropagation();
                const menu = opt.closest('.ip-warn-cal-menu');
                const btn = menu.previousElementSibling;
                const cfg = CAL_REMIND_OPTIONS[Number(opt.dataset.idx)];
                const dateYMD = calRemindDateYMD(cfg);
                menu.hidden = true;
                addMaterialCalReminder(btn.dataset.material, dateYMD).then(res => {
                    if (res && res.ok) toast('Đã thêm lời nhắc vào lịch ngày ' + dateYMD + '.');
                    else toast(res && res.message ? res.message : 'Không thêm được lời nhắc.');
                });
            }
        });
    }

    // Modal cảnh báo trùng phiếu giá vốn: liệt kê SP đã có phiếu cùng ngày, cho chọn
    // "Ghi đè" (xóa phiếu cũ trước khi ghi phiếu mới) hoặc "Hủy" (không ghi).
    function buildDuplicateRow(d) {
        return `
            <li class="ip-warn-item ip-warn-caution">
                <span class="ip-warn-icon">⚠</span>
                <div class="ip-warn-body">
                    <p class="ip-warn-name">${escapeHtml(d.product_name)}</p>
                    <p class="ip-warn-msg">Đã có phiếu giá vốn sản xuất ngày ${escapeHtml(d.date_vn)}.</p>
                </div>
            </li>`;
    }

    function showDuplicateModal(dups, onOverwrite, onCancel) {
        const rows = dups.map(buildDuplicateRow).join('');
        const wrap = document.createElement('div');
        wrap.innerHTML = `
            <div class="ip-warn-mask">
                <div class="ip-warn-box">
                    <div class="ip-warn-title">Trùng phiếu giá vốn sản xuất</div>
                    <ul class="ip-warn-list">${rows}</ul>
                    <div class="ip-warn-foot">
                        <button type="button" class="ip-dup-cancel-btn">Hủy</button>
                        <button type="button" class="ip-dup-overwrite-btn">Ghi đè</button>
                    </div>
                </div>
            </div>`;
        const $mask = wrap.firstElementChild;
        document.body.appendChild($mask);
        const close = () => $mask.remove();
        $mask.querySelector('.ip-dup-cancel-btn').addEventListener('click', () => { close(); if (onCancel) onCancel(); });
        $mask.querySelector('.ip-dup-overwrite-btn').addEventListener('click', () => { close(); onOverwrite(); });
        $mask.addEventListener('click', (e) => { if (e.target === $mask) { close(); if (onCancel) onCancel(); } });
    }

    // Modal "Trừ bao bì khách hàng": xử lý tại chỗ nghiệp vụ "Xuất dùng cho sản phẩm"
    // (customer_packagingModel::cpm_entry_add, entry_type='usage') thay vì redirect
    // sang trang QL bao bì khách hàng. pairs = p.customer_pkg [{customer_name, packaging_name}].
    function openCpkgModal(pid, productName, productQty, pairs) {
        if (!pairs || !pairs.length) return;
        const options = pairs.map((c, i) =>
            `<option value="${i}">${escapeHtml(c.customer_name)} — ${escapeHtml(c.packaging_name)}</option>`
        ).join('');
        const todayYMD = new Date().toISOString().slice(0, 10);
        const fullPageHref = '?mod=customer_packaging&controllers=customer_packaging&action=customer_packaging';

        const wrap = document.createElement('div');
        wrap.innerHTML = `
            <div class="ip-warn-mask">
                <div class="ip-warn-box ip-cpkg-box">
                    <div class="ip-warn-title ip-cpkg-title">Trừ bao bì khách hàng — ${escapeHtml(productName)}</div>
                    <div class="ip-cpkg-field">
                        <label>Khách hàng — Bao bì</label>
                        <select class="ip-cpkg-pair">${options}</select>
                    </div>
                    <div class="ip-cpkg-field-row">
                        <div class="ip-cpkg-field">
                            <label>Số lượng trừ</label>
                            <input type="text" class="ip-cpkg-qty" inputmode="decimal" value="${productQty || ''}">
                        </div>
                        <div class="ip-cpkg-field">
                            <label>Ngày</label>
                            <input type="date" class="ip-cpkg-date" value="${todayYMD}">
                        </div>
                    </div>
                    <a class="ip-cpkg-fullpage-link" href="${fullPageHref}" target="_blank">Mở trang quản lý đầy đủ ↗</a>
                    <div class="ip-warn-foot">
                        <button type="button" class="ip-dup-cancel-btn ip-cpkg-cancel-btn">Hủy</button>
                        <button type="button" class="ip-warn-close-btn ip-cpkg-submit-btn">Ghi sổ (trừ bao bì)</button>
                    </div>
                </div>
            </div>`;
        const $mask = wrap.firstElementChild;
        document.body.appendChild($mask);
        const close = () => $mask.remove();
        $mask.querySelector('.ip-cpkg-cancel-btn').addEventListener('click', close);
        $mask.addEventListener('click', (e) => { if (e.target === $mask) close(); });

        $mask.querySelector('.ip-cpkg-submit-btn').addEventListener('click', function () {
            const btn  = this;
            const idx  = parseInt($mask.querySelector('.ip-cpkg-pair').value, 10) || 0;
            const pair = pairs[idx];
            const qty  = parseFloat(String($mask.querySelector('.ip-cpkg-qty').value || '').replace(',', '.')) || 0;
            const date = $mask.querySelector('.ip-cpkg-date').value;
            if (!pair || qty <= 0) { alert('Nhập số lượng trừ hợp lệ.'); return; }
            btn.disabled = true;
            postCpkg('entry_add', {
                customer_name: pair.customer_name,
                packaging_name: pair.packaging_name,
                entry_type: 'usage',
                qty: qty,
                entry_date: date,
                product_id: pid,
                product_name: productName
            }).then(res => {
                btn.disabled = false;
                if (res && res.success) {
                    close();
                    toast('Đã trừ bao bì "' + pair.packaging_name + '" của ' + pair.customer_name + '.');
                } else {
                    alert((res && res.message) || 'Trừ bao bì thất bại.');
                }
            });
        });
    }

    /** Sản phẩm nào đã có phiếu giá vốn trong ngày đang chọn? → [{ product_id, product_name, date_vn, group_key }] */
    function findDuplicates(productIds) {
        if (!productIds.length) return Promise.resolve([]);
        return postForm('check_investment_duplicates', {
            product_ids: JSON.stringify(productIds),
            plan_date:   pickerToDateYMD()
        }).then(res => (res && res.data) || []);
    }
    function duplicateKeys(dups) { return Array.from(new Set(dups.map(d => d.group_key).filter(Boolean))); }

    // onOk(overwriteKeys) — overwriteKeys rỗng nếu không có trùng.
    function checkDuplicatesThen(productIds, onOk) {
        findDuplicates(productIds).then(dups => {
            if (!dups.length) { onOk([]); return; }
            showDuplicateModal(dups, () => onOk(duplicateKeys(dups)));
        });
    }

    /** Ghi phiếu giá vốn. overwriteKeys = các phiếu cũ phải xóa trước. Trả nguyên câu trả lời của máy chủ. */
    function recordNow(items, overwriteKeys) {
        const totals = readGrandTotals();
        return postForm('record_investment', Object.assign({
            items:          JSON.stringify(items),
            cost_price:     totals.cost_price,
            goods_value:    totals.goods_value,
            created_at:     pickerToMysql(),
            overwrite_keys: JSON.stringify(overwriteKeys || [])
        }, jePayload()));
    }

    /** Lưu phiếu cũ đang sửa; xong thì thoát chế độ sửa, giữ nguyên danh sách vừa sửa. Trả nguyên câu trả lời của máy chủ. */
    function saveBatchEdit() {
        const totals = readGrandTotals();
        return postForm('edit_investment_batch', Object.assign({
            group_key:   editingBatchKey,
            items:       JSON.stringify(collectItemsForPayload()),
            cost_price:  totals.cost_price,
            goods_value: totals.goods_value
        }, jePayload())).then(res => {
            if (res && res.success) {
                renderHistory(res.history || []);
                // Giữ nguyên list user vừa sửa — không revert về items theo ngày.
                exitEditMode(true);
            }
            return res;
        });
    }

    $btnRec.addEventListener('click', () => {
        if (editingBatchKey) return;
        const items = collectItemsForPayload();
        if (!items.length) {
            alert('Chưa có sản phẩm nào để ghi.');
            return;
        }
        const pids = items.map(it => it.product_id);
        checkDuplicatesThen(pids, (overwriteKeys) => {
            flashActive($btnRec);
            recordNow(items, overwriteKeys).then(res => {
                if (res && res.success) {
                    if (window.appFlyToHistory) window.appFlyToHistory($btnRec);
                    // Auto reload trang để refresh tồn nguyên liệu, lịch sử, list-product...
                    // (sau khi user đóng modal cảnh báo tồn, nếu có + đợi hiệu ứng bay chạy xong).
                    showStockWarnings(res.stock_warnings, () => {
                        showTeaScentWarnings(res.tea_scent_warnings, () => setTimeout(() => window.location.reload(), 950));
                    });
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
        flashActive($btnEdit);
        saveBatchEdit().then(res => {
            if (res && res.success) {
                alert('Đã lưu các thay đổi giá vốn của nhóm.');
                showTeaScentWarnings(res.tea_scent_warnings);
            } else {
                alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
            }
        });
    });

    // ---------- History (with pagination) ----------
    function renderHistory(batches) {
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

    /** Xóa một phiếu giá vốn (hoàn lại tồn nguyên liệu). Trả nguyên câu trả lời của máy chủ. */
    function deleteBatch(groupKey) {
        return postForm('delete_investment_batch', { group_key: groupKey }).then(res => {
            if (res && res.success) {
                renderHistory(res.history || []);
                if (editingBatchKey === groupKey) exitEditMode();
            }
            return res;
        });
    }

    function renderHistoryPage() {
        changed();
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
            $histPager.innerHTML = '';
            return;
        }

        const start = (historyPage - 1) * pageSize;
        const slice = data.slice(start, start + pageSize);
        // data-group-key là khóa duy nhất → handler Sửa/Xóa tra cứu theo nó,
        // không phụ thuộc index (an toàn khi đang lọc/phân trang).
        $histBody.innerHTML = slice.map(b => {
            const actions = b.needs_investment
                ? `<a href="#" class="record-investment-supplement">${b.is_supplement ? 'Nhập giá vốn bổ sung' : 'Nhập giá vốn'}</a>`
                : `<a href="#" class="edit-list-import">Sửa</a>
                   <span class="sep">|</span>
                   <a href="#" class="delete-list-import">Xóa</a>`;
            return `
                <tr data-group-key="${escapeHtml(b.group_key)}">
                    <td class="${b.date_color ? 'hist-date-' + b.date_color : ''}">${escapeHtml(b.date_display)}</td>
                    <td title="${escapeHtml(b.summary)}">${escapeHtml(b.summary)}</td>
                    <td class="history-actions">${actions}</td>
                </tr>
            `;
        }).join('');

        renderPager(totalPages);
    }

    function renderPager(totalPages) {
        if (totalPages <= 1) { $histPager.innerHTML = ''; return; }
        const parts = [];
        parts.push(`<button type="button" class="page-btn page-prev" ${historyPage === 1 ? 'disabled' : ''}>«</button>`);
        const range = pageRange(historyPage, totalPages);
        range.forEach(p => {
            if (p === '...') parts.push('<span class="page-ellipsis">…</span>');
            else parts.push(`<button type="button" class="page-btn page-num ${p === historyPage ? 'active' : ''}" data-page="${p}">${p}</button>`);
        });
        parts.push(`<button type="button" class="page-btn page-next" ${historyPage === totalPages ? 'disabled' : ''}>»</button>`);
        $histPager.innerHTML = parts.join('');
    }

    function pageRange(current, total) {
        // Kiểu "1 2 3 4 .. 17 .. 30" (yêu cầu R2-4).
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

    $histPager.addEventListener('click', (e) => {
        const $btn = e.target.closest('.page-btn');
        if (!$btn || $btn.disabled) return;
        if ($btn.classList.contains('page-prev')) historyPage = Math.max(1, historyPage - 1);
        else if ($btn.classList.contains('page-next')) historyPage = historyPage + 1;
        else if ($btn.classList.contains('page-num')) historyPage = parseInt($btn.getAttribute('data-page'), 10) || 1;
        renderHistoryPage();
    });

    $histBody.addEventListener('click', (e) => {
        const editLink = e.target.closest('.edit-list-import');
        const delLink  = e.target.closest('.delete-list-import');
        const supLink  = e.target.closest('.record-investment-supplement');
        if (!editLink && !delLink && !supLink) return;
        e.preventDefault();
        const tr = e.target.closest('tr');
        if (!tr) return;
        const gk = tr.getAttribute('data-group-key');
        const batch = (INITIAL.history || []).find(b => b.group_key === gk);
        if (!batch) return;

        if (supLink) {
            if (editingBatchKey) exitEditMode(true);
            const localVal = mysqlToLocalValue(batch.created_at);
            if (localVal) $dateTime.value = localVal;
            reloadItemsForCurrentDate().then(() => {
                document.querySelector('.content').scrollIntoView({ behavior: 'smooth' });
            });
            return;
        }
        if (editLink) { enterEditMode(batch); return; }
        if (delLink) {
            if (!confirm('Xóa nhóm "' + batch.date_display + '"? Tồn nguyên liệu sẽ được hoàn lại.')) return;
            deleteBatch(batch.group_key).then(res => {
                alert(res && res.success ? 'Đã xóa.' : (res && res.message) || 'Có lỗi xảy ra.');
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

    // ---------- Nút "..." gom: bút toán, ngày, database (mobile) ----------
    (function () {
        var $jeCard    = document.getElementById('je-card');
        var $appHeader = document.querySelector('.app-header');
        if (!$appHeader) return;

        // Nút "..."
        var $btn = document.createElement('button');
        $btn.type = 'button';
        $btn.className = 'ip-more-btn';
        $btn.id = 'ip-more-btn';
        $btn.title = 'Thêm thao tác';
        $btn.setAttribute('aria-label', 'Thêm thao tác');
        $btn.setAttribute('aria-expanded', 'false');
        $btn.innerHTML = '<i class="fa-solid fa-ellipsis-vertical"></i>';
        $appHeader.appendChild($btn);

        // Panel popover
        var $panel = document.createElement('div');
        $panel.id = 'ip-more-panel';
        $panel.className = 'ip-more-panel';
        $panel.setAttribute('role', 'menu');
        document.body.appendChild($panel);

        function makeItem(iconCls, label, onClick) {
            var $item = document.createElement('button');
            $item.type = 'button';
            $item.className = 'ip-more-item';
            $item.setAttribute('role', 'menuitem');
            $item.innerHTML = '<i class="fa-solid ' + iconCls + '"></i><span>' + label + '</span>';
            $item.addEventListener('click', onClick);
            $panel.appendChild($item);
        }

        // 1. Bút toán kế toán
        makeItem('fa-file-pen', 'Bút toán kế toán', function () {
            closePanel();
            if (!$jeCard) return;
            $jeCard.style.top = Math.round($appHeader.getBoundingClientRect().bottom) + 'px';
            $jeCard.classList.toggle('ip-je-open');
        });

        // 2. Ngày giờ ghi — kích vào gdtp-m-hdr-btn do datetime_picker tạo
        makeItem('fa-clock', 'Ngày giờ ghi', function () {
            closePanel();
            var $dtBtn = document.getElementById('gdtp-m-hdr-btn');
            if ($dtBtn) { $dtBtn.click(); return; }
            var $dt = document.getElementById('record-datetime');
            if ($dt) {
                $dt.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(function () { $dt.click(); }, 300);
            }
        });

        // 3. Check Database – thêm sau setTimeout để đảm bảo DOM đã load đủ
        setTimeout(function () {
            var $btnDb = document.querySelector('.btn-check-db');
            if ($btnDb) {
                makeItem('fa-database', 'Check Database', function () {
                    closePanel();
                    $btnDb.click();
                });
            }
        }, 0);

        function positionPanel() {
            var hRect = $appHeader.getBoundingClientRect();
            $panel.style.top = (Math.round(hRect.bottom) + 8) + 'px';
        }

        function openPanel() {
            positionPanel();
            $btn.setAttribute('aria-expanded', 'true');
            $panel.classList.add('ip-more-open');
        }

        function closePanel() {
            $btn.setAttribute('aria-expanded', 'false');
            $panel.classList.remove('ip-more-open');
        }

        $btn.addEventListener('click', function (e) {
            e.stopPropagation();
            if ($panel.classList.contains('ip-more-open')) closePanel();
            else openPanel();
        });

        document.addEventListener('click', function (e) {
            if ($panel.classList.contains('ip-more-open')
                    && !$panel.contains(e.target)
                    && !$btn.contains(e.target)) {
                closePanel();
            }
            if ($jeCard && $jeCard.classList.contains('ip-je-open')
                    && !$jeCard.contains(e.target)
                    && !$btn.contains(e.target)) {
                $jeCard.classList.remove('ip-je-open');
            }
        });
    })();

    // ---------- Init ----------
    function init() {
        $dateTime.value = nowLocalValue();
        renderListFrom(currentItems);
        setupJe();
        setupHistoryFilter();
        renderHistory(INITIAL.history || []);
    }

    init();

    // ---------- Cổng cho bản điện thoại (investment_products_mobile.js) ----------
    // Bản điện thoại KHÔNG có phép tính riêng: nó đọc số đang nằm trên các thẻ ở đây và gọi đúng những hàm bản máy tính
    // dùng, nên hai bên luôn ra cùng một kết quả. Số đổi thì document phát sự kiện 'ip:changed'.
    function readRow($li) {
        const total = readMaterialTotalQty($li);
        return {
            key:    $li.getAttribute('data-key'),
            id:     materialId($li),
            name:   $li.querySelector('.input-material-name').value.trim(),
            unit:   $li.getAttribute('data-unit') || '',
            norm:   Number($li.getAttribute('data-quantity-required')) || 0,
            total,
            price:  Number($li.getAttribute('data-purchase-price')) || 0,
            cost:   getLineCost($li, total),
            split:  $li._split || null,
            saved:  isSaved($li),
            failed: $li.hasAttribute('data-cost-failed'),
        };
    }
    function readProduct($p) {
        const totals = $p.querySelectorAll('.sub-total .total p');
        const $cost  = $p.querySelector('.production-cost-item');
        const $note  = $p.querySelector('.product-reminder-text');
        return {
            id:       productId($p),
            name:     $p.querySelector('.name-product p').textContent,
            qty:      Number($p.getAttribute('data-quantity')) || 0,
            price:    Number($p.getAttribute('data-system-price')) || 0,
            cost:     parseMoney(totals[0].textContent),
            value:    parseMoney(totals[1].textContent),
            rows:     [...$p.querySelectorAll('.material-item:not(.production-cost-item)')].map(readRow).filter(r => r.id || r.name),
            overhead: $cost ? getLineCost($cost, 0) : null,   // null = sản phẩm này không tính chi phí sản xuất
            note:     $note ? $note.textContent.trim() : '',
            pkg:      $p._pkg || [],
            similar:  $p._similar || null,
            norm:     $p._norm || [],
            dirty:    $p.querySelector('.btn-update-norm').style.display !== 'none',
        };
    }
    const $product = pid => $list.querySelector('.product-item[data-product-id="' + Number(pid) + '"]');
    const $row     = key => $list.querySelector('.material-item[data-key="' + Number(key) + '"]');
    const gone     = () => Promise.resolve(fail('Dòng này không còn trong danh sách. Mở lại sản phẩm.'));

    window.IP_CORE = {
        // đọc
        products:  () => [...$list.querySelectorAll('.product-item')].map(readProduct),
        product:   pid => { const $p = $product(pid); return $p ? readProduct($p) : null; },
        totals:    readGrandTotals,
        rate:      () => prodCostRate,
        history:   () => INITIAL.history || [],
        editing:   () => editingBatchKey,
        waiting:   () => waiting,
        date:      pickerToDateYMD,
        stamp:     pickerToMysql,                                 // 'YYYY-MM-DD HH:MM:SS' đang chọn = khóa của phiếu sắp ghi
        quoteCost,
        findMaterials: keyword => postForm('search_materials', { keyword }).then(res => (res && res.data) || []),
        reloadHistory: () => postForm('get_history', { type_import: TYPE_IMPORT }).then(res => { if (res && Array.isArray(res.data)) renderHistory(res.data); }),
        batchDetail:   groupKey => postForm('get_investment_batch_detail', { group_key: groupKey }).then(res => (res && res.data) || []),
        // ngày giờ + danh sách
        setDateTime: v => { $dateTime.value = v; },              // 'YYYY-MM-DDTHH:MM:SS', không nạp lại danh sách
        now:         nowLocalValue,
        reload:      reloadItemsForCurrentDate,
        // soạn
        setTotal: (key, total) => {
            const $li = $row(key);
            if (!$li) return gone();
            $li.querySelector('.input-total-qty').value = String(total);
            return applyMaterialTotal($li, false);
        },
        setCost:         (key, cost) => { const $li = $row(key); return $li ? setMaterialCost($li, cost) : gone(); },
        swapMaterial:    (key, mat) => { const $li = $row(key); if ($li) applyMaterial($li, mat, false); },
        addMaterial:     (pid, mat) => { const $li = addMaterialRow($product(pid)); applyMaterial($li, mat, false); return $li.getAttribute('data-key'); },
        removeMaterial:  key => { const $li = $row(key); if ($li) removeMaterial($li); },
        saveNorm:        pid => saveNorm($product(pid)),
        setRate:         setProductionRate,
        excludeCost:     (pid, on) => setProductionCostExcluded($product(pid), on),
        saveNote:        (pid, note) => saveReminder($product(pid), note),
        dropProduct:     pid => dropProduct($product(pid)),
        removeDayProduct: pid => removeDayProduct($product(pid)),
        retryFailedCosts,
        // ghi, sửa, xóa phiếu
        findDuplicates:  () => findDuplicates(collectItemsForPayload().map(it => it.product_id)),
        record:          dups => recordNow(collectItemsForPayload(), duplicateKeys(dups || [])).then(res => {
            if (res && res.success) renderHistory(res.history || []);   // máy tính thì tải lại cả trang
            return res;
        }),
        openBatch:       enterEditMode,
        saveBatch:       saveBatchEdit,
        closeBatch:      exitEditMode,
        deleteBatch,
        usePackaging:    data => postCpkg('entry_add', data),
        remindOrder:     addMaterialCalReminder,
        syncJournal:     () => { jeAmountTouched = false; jeSyncAmountFromTotals(); },
        relayout:        () => growNames($list),
    };
})();
