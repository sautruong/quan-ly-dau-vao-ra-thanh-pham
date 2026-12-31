(function () {
    'use strict';

    const CFG = window.INVENTORY_CONFIG || { baseUrl: '?mod=inventory_management&controllers=inventory_management&action=' };
    const INITIAL = window.INVENTORY_DATA || { planDate: '', history: [], typeExport: 'sales_issue' };

    // Defaults — fallback khi DB chưa có dữ liệu.
    const DEFAULT_UNIT      = 'Gói';
    const DEFAULT_WAREHOUSE = 'Kho TP';      // hiển thị khi item là product
    const MATERIAL_WAREHOUSE = 'Kho NVL';    // hiển thị khi item là material
    const DEFAULT_WEIGHT    = 0;             // fallback khi product_weights không có
    const DEFAULT_PRICE     = 0;             // fallback khi branch_*_selling_prices không có

    let selectedCustomer = null; // {id, name, short_name, address, receiver, phone}

    let custDropdownItems = [];
    let custActiveIdx = -1;

    // dropdown sản phẩm bám theo input đang focus (mỗi dòng có 1 .name_product)
    let prodDropdownItems = [];
    let prodActiveIdx = -1;
    let activeProductInput = null;

    const $cust          = document.getElementById('customer');
    const $custDropdown  = document.getElementById('customer-dropdown');
    const $btnCustSelect = document.getElementById('btn-customer-select');
    const $address       = document.getElementById('address');
    const $receiver      = document.getElementById('receiver');
    const $dateTime      = document.getElementById('record-datetime');

    // Nhắc "trước bốc hàng" (Điểm nhắc) theo khách hàng — chỉ tồn tại ở sales_delivery_note.php,
    // các view khác dùng chung file JS này sẽ có $branchReminder = null -> mọi hàm dưới tự bỏ qua.
    const $branchReminder = document.getElementById('wp-branch-reminder');
    let reminders = [];                // lời nhắc đang hiện; đổi thì document phát 'sdn:reminders' (bản điện thoại nghe)
    function renderBranchReminders(list) {
        if (!$branchReminder) return;
        reminders = list || [];
        document.dispatchEvent(new CustomEvent('sdn:reminders'));
        if (!list || !list.length) { $branchReminder.style.display = 'none'; $branchReminder.innerHTML = ''; return; }
        $branchReminder.innerHTML = list.map((r, i) => `
            <div class="wp-branch-reminder-item" data-id="${r.id}">
                <span class="wp-branch-reminder-stt">${i + 1}</span>
                <span class="wp-branch-reminder-text">${escapeHtml(r.note)}</span>
                <button type="button" class="wp-branch-reminder-del" data-id="${r.id}" title="Đã thực hiện — xóa lời nhắc này"><i class="fa-solid fa-xmark"></i></button>
            </div>`).join('');
        $branchReminder.style.display = 'flex';
    }
    function loadBranchReminders(customerId) {
        if (!$branchReminder) return;
        if (!customerId) { renderBranchReminders([]); return; }
        postForm('get_branch_pickup_reminders', { customer_id: customerId })
            .then(res => renderBranchReminders(res && res.success ? res.data : []))
            .catch(() => {});
    }
    if ($branchReminder) {
        $branchReminder.addEventListener('click', e => {
            const btn = e.target.closest('.wp-branch-reminder-del');
            if (!btn) return;
            const id = parseInt(btn.getAttribute('data-id'), 10);
            const r = reminders.find(x => Number(x.id) === id);
            if (!r) return;
            if (!r.customer_id && !confirm('"' + r.note + '"\n\nLời nhắc này dùng cho MỌI khách. Bỏ đi thì phiếu của khách khác cũng hết nhắc.\n\nBỏ lời nhắc này?')) return;
            removeReminder(id).then(kq => { if (!kq.ok) alert(kq.message); });
        });
    }
    /** Bỏ 1 lời nhắc đã làm xong. Trả Promise<{ ok, message }>. */
    function removeReminder(id) {
        return postForm('delete_branch_pickup_reminder', { id }).then(res => {
            if (!res || !res.success) return fail((res && res.message) || 'Không xóa được lời nhắc.');
            const item = $branchReminder.querySelector('.wp-branch-reminder-item[data-id="' + id + '"]');
            if (item) item.remove();
            if (!$branchReminder.querySelector('.wp-branch-reminder-item')) $branchReminder.style.display = 'none';
            reminders = reminders.filter(r => Number(r.id) !== Number(id));
            return { ok: true };
        });
    }

    const $tbody         = document.getElementById('sale-tbody');
    const $totalWeight   = document.querySelector('.wp-total .wp-weight .result');
    const $totalValue    = document.querySelector('.wp-total .wp-value .result');
    // Tổng khối lượng có thể là INPUT (sửa tay trước khi lưu) hoặc text.
    const $totalWeightInput = $totalWeight ? $totalWeight.querySelector('input') : null;
    let weightManual = false;          // user đã chỉnh tay tổng khối lượng?
    let weightLastRows = -1;           // số mặt hàng lần tính trước (đổi -> tính lại tươi)
    if ($totalWeightInput) {
        $totalWeightInput.addEventListener('input', function () { weightManual = true; });
    }
    // Đọc tổng khối lượng từ input (nếu có) hoặc text.
    function readTotalWeight() {
        if ($totalWeightInput) return parseNumberFromText($totalWeightInput.value);
        return parseNumberFromText($totalWeight ? $totalWeight.textContent : '0');
    }

    const $btnRec        = document.getElementById('btn-record');
    const $btnEdit       = document.getElementById('btn-edit');

    // "Qui tắc giá" (chỉ có ở sales_delivery_note.php, với người xem được "Định mức") — xem mục cùng tên bên dưới.
    const $ruleBtn   = document.getElementById('sdn-rule-btn');
    const $rulePop   = document.getElementById('sdn-rule-pop');
    const $ruleInput = document.getElementById('sdn-rule-input');
    const $ruleApply = document.getElementById('sdn-rule-apply');
    const $ruleOff   = document.getElementById('sdn-rule-off');
    const $ruleWarn  = document.getElementById('sdn-rule-warn');
    let priceRule   = null;   // { percent } khi đang áp dụng cho phiếu đang nhập
    let rulePending = 0;      // số lượt đang chờ giá vốn

    const $jeDebit       = document.getElementById('je-debit');
    const $jeCredit      = document.getElementById('je-credit');
    const $jeAmount      = document.getElementById('je-amount');

    // TASK 3b: tự tính giá vốn hàng bán (632) qua AJAX, điền vào .je-amount của khối Nợ=632.
    const COGS_DEBIT = '632';
    let lastTotalV   = 0;
    let cogsTimer    = null;
    let cogsTurn     = 0;      // tăng khi điện thoại tính giá vốn ngay (settleCogs): câu trả lời của lượt trước về trễ thì bỏ

    function collectCogsItems() {
        return validRows().map(v => ({ id: v.id, type: v.type, qty: v.qty }));
    }

    // Trả về list ô .je-amount thuộc khối có Nợ = 632 (cả khối đầu #je-amount).
    function cogsAmountInputs() {
        const out = [];
        document.querySelectorAll('.je-entry').forEach(b => {
            const d = b.querySelector('.je-debit');
            const a = b.querySelector('.je-amount');
            if (a && d && (d.value || '').trim() === COGS_DEBIT) out.push(a);
        });
        // Chế độ single (không có .je-entry): dựa vào #je-debit.
        if (!out.length && $jeAmount && $jeDebit && ($jeDebit.value || '').trim() === COGS_DEBIT) {
            out.push($jeAmount);
        }
        return out.filter(a => !isHeld(a));
    }

    function fillCogs() {
        const targets = cogsAmountInputs();
        if (!targets.length) return;
        const items = collectCogsItems();
        if (!items.length) { targets.forEach(a => { a.value = fmtMoney(0); }); return; }
        if (cogsTimer) clearTimeout(cogsTimer);
        cogsTimer = setTimeout(() => {
            const turn = cogsTurn;
            postForm('compute_sales_cogs', { items: JSON.stringify(items) }).then(res => {
                if (!res || !res.success || turn !== cogsTurn) return;
                setCogs(res.cogs);
            });
        }, 250);
    }
    function setCogs(cogs) {
        const v = fmtMoney(Number(cogs) || 0);
        cogsAmountInputs().forEach(a => { a.value = v; });
        document.dispatchEvent(new CustomEvent('sdn:cogs'));
    }

    // Khối doanh thu (Nợ ≠ 632) = giá trị hàng hóa; khối Nợ = 632 = giá vốn (AJAX).
    function syncJeAmounts(totalV) {
        if (recordedLines !== null && recordedLines !== linesKey()) releaseJe('phieu');
        if ($jeAmount) {
            const firstDebit = $jeDebit ? ($jeDebit.value || '').trim() : '';
            if (firstDebit !== COGS_DEBIT && !isHeld($jeAmount)) $jeAmount.value = fmtMoney(totalV);
        }
        fillCogs();
    }

    /* Giá trị bút toán được giữ, không tính đè. Cụm đang giữ mang data-hold: 'phieu' = đọc lại từ phiếu đã ghi, đổi hàng hóa
       thì thôi giữ · 'tay' = người dùng tự gõ (chỉ bản điện thoại; máy tính cứ đổi hàng là tính lại như cũ). */
    let recordedLines = null;      // hàng hóa của phiếu đã ghi, viết thành chuỗi; null = không có cụm 'phieu' nào
    let onPhone = () => false;     // bản điện thoại thay hàm này
    function isHeld(input) {
        const b = input.closest('.je-entry');
        return !!(b && b.dataset.hold);
    }
    function releaseJe(kind) {
        document.querySelectorAll('.je-entry[data-hold' + (kind ? '="' + kind + '"' : '') + ']').forEach(b => { delete b.dataset.hold; });
        recordedLines = null;
    }
    function linesKey() {
        return JSON.stringify(validRows().map(v => [v.type, v.id, v.qty, v.price]));
    }
    document.addEventListener('input', (e) => {
        if (!onPhone() || !e.target || !e.target.classList || !e.target.classList.contains('je-amount')) return;
        const b = e.target.closest('.je-entry');
        if (!b) return;
        if (parseNumberFromText(e.target.value) > 0) { b.dataset.hold = 'tay'; return; }
        delete b.dataset.hold;                 // xóa trắng: cho chạy lại theo phiếu
        syncJeAmounts(lastTotalV);
    });

    // Khi user gõ tài khoản Nợ (vd 632) → tính lại ô giá trị tương ứng.
    document.addEventListener('input', (e) => {
        if (e.target && e.target.classList && e.target.classList.contains('je-debit')) {
            syncJeAmounts(lastTotalV);
        }
    });

    // Các cụm bút toán dựng ASYNC (journal_entry.js fetch template rồi mới fill Nợ/Có) —
    // với luồng prefill từ branch_orders ("Xác nhận xuất kho" -> sessionStorage), recalcTotals
    // chạy TRƯỚC khi cụm kịp dựng nên 2 ô Giá trị (doanh thu + giá vốn 632) bị bỏ trống.
    // Nghe event này để đồng bộ lại sau khi cụm đã sẵn sàng.
    document.addEventListener('je:blocks-ready', () => syncJeAmounts(lastTotalV));

    const $histBody      = document.getElementById('history-tbody');
    const $histPager     = document.getElementById('history-pagination');
    const $hfDateFrom    = document.getElementById('hf-date-from');
    const $hfDateTo      = document.getElementById('hf-date-to');
    const $hfPageSize    = document.getElementById('hf-page-size');
    const $hfReset       = document.getElementById('hf-reset');
    const $hfCount       = document.getElementById('hf-count');
    const $hfKeyword     = document.getElementById('hf-keyword');
    const $hfKeywordBtn  = document.getElementById('hf-keyword-btn');
    const $hfKeywordPop  = document.getElementById('hf-keyword-pop');
    const $banner        = document.getElementById('edit-batch-banner');
    const $bannerLabel   = document.getElementById('edit-batch-label');
    const $btnCancelEdit = document.getElementById('cancel-edit-batch');
    let pageSize = 10; // số dòng/trang — đổi qua select #hf-page-size
    let historyPage = 1;
    // Bộ lọc lịch sử (client-side trên INITIAL.history đã nạp sẵn).
    const histFilter = { keyword: '', dateFrom: '', dateTo: '' };

    // 1 dropdown sản phẩm dùng chung, gắn vào body, định vị tuyệt đối dưới input đang gõ
    // Bảng 2 cột "Tên hàng | Tồn hiện tại" + chân có nút "Thêm" (chỉ khi view dựng modal thêm nhanh).
    const $qapMask = document.getElementById('qap-mask');
    const $prodDropdown = document.createElement('div');
    $prodDropdown.className = 'product-suggest-dropdown psd-table';
    $prodDropdown.style.position = 'absolute';
    $prodDropdown.style.zIndex = '20';
    document.body.appendChild($prodDropdown);

    // ---------- Helpers ----------
    function fail(message) { return { ok: false, message: message }; }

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

    /** Thông báo nhẹ tự ẩn sau vài giây — thay cho alert() khi ghi/sửa gặp hàng hóa thiếu tồn
     *  (không cần bấm OK, dữ liệu đã được xử lý xong, chỉ là thông tin để user biết). */
    function showAutoToast(msg) {
        const el = document.createElement('div');
        el.className = 'wp-shortage-toast';
        el.textContent = msg;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('show'));
        setTimeout(() => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 250);
        }, 3200);
    }

    function fmtMoney(n) {
        // TASK 3: làm tròn 0 chữ số thập phân (đồng) — áp cho cả .je-amount.
        const v = Math.round(Number(n) || 0);
        return v.toLocaleString('vi-VN') + ' đ';
    }

    function fmtNumber(n) {
        const v = Number(n) || 0;
        return v.toLocaleString('vi-VN');
    }

    function pad2(n) { return String(n).padStart(2, '0'); }

    function nowMysql() {
        const d = new Date();
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
             + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }

    // ---------- Datetime picker (#record-datetime) ----------
    function nowLocalValue() { return localValue(new Date()); }
    function localValue(d) {
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
             + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }
    // Giá trị created_at gửi server = thời điểm trên picker; fallback về hiện tại nếu trống/sai.
    function pickerToMysql() {
        const v = $dateTime ? String($dateTime.value || '') : '';
        const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v);
        if (!m) return nowMysql();
        return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}`;
    }
    function mysqlToLocalValue(s) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2}):(\d{2}):(\d{2})$/.exec(String(s || ''));
        if (!m) return null;
        return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
    }

    function buildReceiverDisplay(c) {
        const r = (c && c.receiver) ? c.receiver.trim() : '';
        const p = (c && c.phone)    ? c.phone.trim()    : '';
        if (r && p) return r + ' - ' + p;
        return r || p || '';
    }

    // ---------- Customer search ----------
    const runCustomerSearch = debounce(function () {
        const kw = $cust.value.trim();
        if (kw === '') { hideCustomerDropdown(); return; }
        postForm('search_customer', { keyword: kw }).then(res => {
            renderCustomerDropdown(res.data || []);
        });
    }, 220);

    function renderCustomerDropdown(items) {
        custDropdownItems = items;
        custActiveIdx = -1;
        if (!items.length) {
            $custDropdown.innerHTML = '<li class="empty">Không tìm thấy khách hàng</li>';
        } else {
            $custDropdown.innerHTML = items.map((it, i) => {
                const sn = it.short_name ? ' — ' + escapeHtml(it.short_name) : '';
                return `<li data-id="${it.id}" data-idx="${i}">${escapeHtml(it.name)}${sn}</li>`;
            }).join('');
        }
        $custDropdown.classList.add('active');
    }

    function hideCustomerDropdown() {
        $custDropdown.classList.remove('active');
        $custDropdown.innerHTML = '';
        custActiveIdx = -1;
        if ($btnCustSelect) $btnCustSelect.classList.remove('open');
    }

    function selectCustomerItem(el) {
        const id = parseInt(el.getAttribute('data-id'), 10);
        if (!id) return;
        postForm('get_customer_full', { customer_id: id }).then(res => {
            if (!res.success) { alert(res.message || 'Lỗi'); return; }
            setCustomer(res.data);
            hideCustomerDropdown();
            ensureEmptyRow();
            // Auto chuyển focus sang ô "Tìm hàng hóa" của dòng trống cuối để nhập tiếp ngay
            // (address/receiver chỉ tự hiển thị, không cần dừng lại ở đó).
            const rows = $tbody.querySelectorAll('tr');
            const $name = rows.length ? rows[rows.length - 1].querySelector('.name_product') : null;
            if ($name) $name.focus();
        });
    }

    /** Gắn khách hàng vào phiếu (null = bỏ chọn), kèm lời nhắc trước bốc hàng của khách đó. */
    function setCustomer(c) {
        selectedCustomer = c;
        $cust.value = c ? c.name : '';
        $address.value = c ? (c.address || '') : '';
        $receiver.value = c ? buildReceiverDisplay(c) : '';
        loadBranchReminders(c ? c.id : null);
    }

    $cust.addEventListener('input', () => {
        if (selectedCustomer && $cust.value.trim() !== selectedCustomer.name) {
            selectedCustomer = null;
            $address.value = '';
            $receiver.value = '';
            loadBranchReminders(null);
        }
        runCustomerSearch();
    });
    $cust.addEventListener('focus', () => {
        if ($cust.value.trim() !== '' && custDropdownItems.length) {
            $custDropdown.classList.add('active');
        }
    });
    $cust.addEventListener('keydown', (e) => {
        if (!$custDropdown.classList.contains('active')) return;
        const items = $custDropdown.querySelectorAll('li:not(.empty)');
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            custActiveIdx = (custActiveIdx + 1) % items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            custActiveIdx = (custActiveIdx - 1 + items.length) % items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            // Enter hoặc Tab đều chọn gợi ý đang tô sáng (hoặc gợi ý đầu nếu chưa di chuyển).
            const idx = custActiveIdx >= 0 ? custActiveIdx : 0;
            if (items[idx]) {
                e.preventDefault();
                selectCustomerItem(items[idx]);
            }
            return;
        } else if (e.key === 'Escape') {
            hideCustomerDropdown();
            return;
        } else {
            return;
        }
        items.forEach(li => li.classList.remove('active'));
        items[custActiveIdx].classList.add('active');
        items[custActiveIdx].scrollIntoView({ block: 'nearest' });
    });

    $custDropdown.addEventListener('click', (e) => {
        const li = e.target.closest('li');
        if (!li || li.classList.contains('empty')) return;
        selectCustomerItem(li);
    });

    if ($btnCustSelect) {
        $btnCustSelect.addEventListener('click', (e) => {
            e.stopPropagation();
            // Toggle: nếu dropdown đang mở từ nút select → đóng lại
            if ($btnCustSelect.classList.contains('open')) {
                hideCustomerDropdown();
                return;
            }
            $btnCustSelect.classList.add('open');
            postForm('get_all_customers', {}).then(res => {
                renderCustomerDropdown(res.data || []);
            });
        });
    }

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.wp-customer')) hideCustomerDropdown();
        if (!e.target.closest('.name_product') && !e.target.closest('.product-suggest-dropdown')) hideProductDropdown();
    });

    // ---------- Row management ----------
    let rowKey = 0;
    /** Số lượng do máy điền vào ô: tối đa 2 số lẻ (đúng độ chính xác được lưu), để đọc lại không lẫn với dấu hàng nghìn. */
    function qtyText(q) { return String(Math.round((Number(q) || 0) * 100) / 100); }

    /** Số liệu của 1 dòng. Gõ "12,5" hay "12.5" đều là 12,5; "1.000" là một nghìn. */
    function readRow(tr) {
        const v = {
            key:       tr.dataset.key,
            id:        parseInt(tr.getAttribute('data-product-id'), 10) || 0,
            type:      tr.getAttribute('data-item-type') === 'material' ? 'material' : 'product',
            name:      (tr.querySelector('.name_product').value || '').trim(),
            unit:      (tr.querySelector('.unit-input').value || '').trim(),
            warehouse: tr.querySelector('.cell-warehouse').textContent,
            qty:       parseNumberFromText(tr.querySelector('.quantity').value),
            // Khối lượng lưu 3 số lẻ: "1.125" là 1,125 kg chứ không phải một nghìn một trăm hai mươi lăm.
            weight:    parseFloat(String(tr.querySelector('.weight-input').value).replace(',', '.')) || 0,
            price:     parseNumberFromText(tr.querySelector('.price-input').value),
        };
        v.amount = v.qty * v.price;
        v.totalWeight = v.qty * v.weight;
        return v;
    }
    /** Các dòng ghi được: đã chọn hàng và có số lượng. */
    function validRows() { return Array.from($tbody.querySelectorAll('tr'), readRow).filter(v => v.id > 0 && v.qty > 0); }

    function makeRow(opts) {
        opts = opts || {};
        const tr = document.createElement('tr');
        tr.dataset.key = String(++rowKey);
        tr.setAttribute('data-product-id', opts.product_id || '');
        tr.setAttribute('data-item-type', opts.item_type || ''); // 'product' | 'material' | ''
        const warehouse = opts.item_type === 'material' ? MATERIAL_WAREHOUSE : DEFAULT_WAREHOUSE;
        const weight    = (opts.weight_kg != null) ? Number(opts.weight_kg) : DEFAULT_WEIGHT;
        const price     = (opts.unit_price != null) ? Number(opts.unit_price) : DEFAULT_PRICE;
        tr.setAttribute('data-unit-price', String(price));
        const unit = (opts.unit != null && opts.unit !== '') ? String(opts.unit) : DEFAULT_UNIT;
        tr.innerHTML = `
            <td class="cell-stt"></td>
            <td><input type="text" class="name_product" autocomplete="off" placeholder="Tìm hàng hóa..." value="${escapeHtml(opts.product_name || '')}"></td>
            <td><input type="text" class="quantity" inputmode="numeric" value="${opts.quantity != null ? qtyText(opts.quantity) : ''}"></td>
            <td class="cell-unit"><input type="text" class="unit-input" value="${escapeHtml(unit)}"></td>
            <td class="cell-warehouse">${escapeHtml(warehouse)}</td>
            <td class="cell-weight"><input type="text" class="weight-input" inputmode="decimal" value="${escapeHtml(String(weight))}"></td>
            <td class="cell-total-weight">0</td>
            <td class="cell-price"><input type="text" class="price-input" inputmode="decimal" value="${escapeHtml(String(price))}"></td>
            <td class="cell-amount">0 đ</td>
            <td><button type="button" class="btn-remove-row" title="Xóa dòng">×</button></td>
        `;
        return tr;
    }

    function isRowEmpty(tr) {
        const pid  = parseInt(tr.getAttribute('data-product-id'), 10) || 0;
        const name = (tr.querySelector('.name_product').value || '').trim();
        const qty  = (tr.querySelector('.quantity').value || '').trim();
        return !pid && !name && !qty;
    }

    /** Đảm bảo luôn có 1 dòng trống ở cuối để user nhập tiếp. */
    function ensureEmptyRow() {
        const rows = $tbody.querySelectorAll('tr');
        if (!rows.length || !isRowEmpty(rows[rows.length - 1])) {
            $tbody.appendChild(makeRow());
        }
        recalcTotals();
    }

    function recalcRow(tr) {
        const v = readRow(tr);
        tr.setAttribute('data-unit-price', String(v.price));
        tr.querySelector('.cell-total-weight').textContent = fmtNumber(v.totalWeight);
        tr.querySelector('.cell-amount').textContent = fmtMoney(v.amount);
        tr.setAttribute('data-amount', v.amount);
        tr.setAttribute('data-total-weight', v.totalWeight);
    }

    function recalcTotals() {
        let totalW = 0, totalV = 0;
        const rows = $tbody.querySelectorAll('tr');
        rows.forEach((tr, i) => {
            const $stt = tr.querySelector('.cell-stt');
            if ($stt) $stt.textContent = String(i + 1);
            recalcRow(tr);
            totalW += parseFloat(tr.getAttribute('data-total-weight')) || 0;
            totalV += parseFloat(tr.getAttribute('data-amount')) || 0;
        });
        // Số mặt hàng đổi (thêm/bớt hàng) -> tính lại tươi, bỏ cờ chỉnh tay. Dòng trống tự ẩn, tự hiện nên không tính.
        const filled = Array.from(rows).filter(tr => !isRowEmpty(tr)).length;
        if (filled !== weightLastRows) { weightManual = false; weightLastRows = filled; }
        if ($totalWeightInput) {
            if (!weightManual) $totalWeightInput.value = String(Math.round(totalW));
        } else if ($totalWeight) {
            $totalWeight.textContent = fmtNumber(Math.round(totalW)) + ' kg';
        }
        if ($totalValue)  $totalValue.textContent  = fmtMoney(totalV);
        lastTotalV = totalV;
        syncJeAmounts(totalV);
        renderRuleWarn();
    }

    // Click X xoá dòng / typing trong .quantity / .name_product
    $tbody.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-remove-row');
        if (!btn) return;
        const tr = btn.closest('tr');
        if (!tr) return;
        tr.remove();
        ensureEmptyRow();
    });

    // Bất kỳ dòng nào đang trống (chưa nhập gì) mà rời khỏi (click/focus ra ngoài dòng) →
    // tự ẩn, kể cả dòng trống cuối cùng. Muốn nhập thêm: click vào .quantity của 1 dòng đã có
    // hàng rồi Enter để chèn dòng mới ngay sau (xem handler Enter trong .quantity bên trên).
    $tbody.addEventListener('focusout', (e) => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        setTimeout(() => {
            if (tr.contains(document.activeElement)) return; // vẫn còn trong dòng này
            if (!isRowEmpty(tr)) return;
            const rows = $tbody.querySelectorAll('tr');
            if (rows.length <= 1) return;                 // luôn giữ ít nhất 1 dòng để còn chỗ bắt đầu nhập
            tr.remove();
            recalcTotals();
        }, 0);
    });

    // Lưu unit về DB khi user blur khỏi .unit-input (chỉ khi đã chọn hàng hóa).
    $tbody.addEventListener('change', (e) => {
        if (!e.target.classList.contains('unit-input')) return;
        const tr = e.target.closest('tr');
        if (!tr) return;
        const id   = parseInt(tr.getAttribute('data-product-id'), 10) || 0;
        const type = tr.getAttribute('data-item-type') || '';
        if (!id || !type) return;
        const unit = (e.target.value || '').trim();
        postForm('update_item_unit', { id: id, type: type, unit: unit });
    });

    $tbody.addEventListener('input', (e) => {
        const tr = e.target.closest('tr');
        if (!tr) return;

        if (e.target.classList.contains('quantity')) {
            // Cảnh báo tồn được làm sạch khi user gõ lại
            tr.classList.remove('row-shortage');
            tr.removeAttribute('title');
            recalcRow(tr);
            recalcTotals();
        }
        if (e.target.classList.contains('weight-input') || e.target.classList.contains('price-input')) {
            // Gõ tay đơn giá = giữ giá đó, không còn là giá theo quy tắc.
            if (e.target.classList.contains('price-input')) clearRowRule(tr);
            // User chỉnh khối lượng/đơn giá → cập nhật cell-total-weight và tổng giá trị
            recalcRow(tr);
            recalcTotals();
        }
        if (e.target.classList.contains('name_product')) {
            // user gõ lại → reset product_id + type
            tr.setAttribute('data-product-id', '');
            tr.setAttribute('data-item-type', '');
            tr.classList.remove('row-shortage');
            tr.removeAttribute('title');
            clearRowRule(tr);
            renderRuleWarn();
            runProductSearch(e.target);
        }
    });

    // Alt+Shift+ArrowDown: chèn thêm 1 dòng hàng hóa ngay sau dòng hiện tại.
    $tbody.addEventListener('keydown', (e) => {
        if (!(e.altKey && e.shiftKey && e.key === 'ArrowDown')) return;
        e.preventDefault();
        const curTr = e.target.closest('tr');
        const newTr = makeRow();
        if (curTr) curTr.after(newTr); else $tbody.appendChild(newTr);
        recalcTotals();
        const nameInp = newTr.querySelector('.name_product');
        if (nameInp) nameInp.focus();
    });

    // .quantity: Enter → chèn dòng mới NGAY SAU dòng hiện tại (không phải dòng cuối bảng).
    // Tab → như cũ, nhảy tới dòng trống ở cuối để tiếp tục nhập.
    $tbody.addEventListener('keydown', (e) => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        if (e.target.classList.contains('quantity')) {
            const val = (e.target.value || '').trim();
            const pid = parseInt(tr.getAttribute('data-product-id'), 10) || 0;
            if (val === '' || !pid) return;
            if (e.key === 'Enter') {
                e.preventDefault();
                const newTr = makeRow();
                tr.after(newTr);
                recalcTotals();
                const nameInp = newTr.querySelector('.name_product');
                if (nameInp) nameInp.focus();
            } else if (e.key === 'Tab') {
                e.preventDefault();
                ensureEmptyRow();
                const last = $tbody.querySelectorAll('tr');
                const next = last[last.length - 1];
                const nextName = next.querySelector('.name_product');
                if (nextName) nextName.focus();
            }
        }
        // Enter trong .name_product → dùng để chọn item dropdown (handled trong product search keydown)
    });

    // ---------- Product / Material search (gắn theo input đang focus) ----------
    // Trả về items dạng {id, name, type} — type ∈ {'product','material'}.
    // Backend fallback sang material_information nếu products không có kết quả.
    const runProductSearch = debounce(function (inputEl) {
        const kw = (inputEl.value || '').trim();
        activeProductInput = inputEl;
        if (kw === '') { hideProductDropdown(); return; }
        postForm('search_product_or_material', { keyword: kw }).then(res => {
            // Kết quả về muộn (đã rời ô / gõ tiếp) thì bỏ, kẻo dropdown bật lại đè lên chỗ khác.
            if (document.activeElement !== inputEl || inputEl.value.trim() !== kw) return;
            renderProductDropdown(res.data || [], inputEl);
        });
    }, 220);

    let prodAbove = false;   // đang mở LÊN TRÊN ô (dưới ô hết chỗ, thường do bàn phím ảo)

    /* refit = tính lại chiều cao + mở lên/xuống: chỉ khi mở hoặc khổ màn hình đổi. Cuộn trang thì chỉ
       bám theo ô, không đổi chiều cao (kẻo nút "Thêm" chạy khỏi ngón tay). */
    function positionProductDropdown(inputEl, refit) {
        const r = inputEl.getBoundingClientRect();
        // Rộng bằng ô nhập nhưng tối thiểu 420px cho đủ 2 cột, và không tràn mép màn hình.
        const vw = document.documentElement.clientWidth;
        const width = Math.min(Math.max(420, r.width), vw - 16);
        const left = Math.max(8, Math.min(r.left, vw - width - 8));
        $prodDropdown.style.left  = (window.scrollX + left) + 'px';
        $prodDropdown.style.width = width + 'px';
        if (refit) fitProductList(r);
        const top = prodAbove ? r.top - 4 - $prodDropdown.offsetHeight : r.bottom + 4;
        $prodDropdown.style.top = (window.scrollY + top) + 'px';
    }

    function fitProductList(inputRect) {
        const $list = $prodDropdown.querySelector('.psd-list');
        if (!$list) return;
        const vv = window.visualViewport;
        const vvTop = vv ? vv.offsetTop : 0;
        const bottom = vvTop + (vv ? vv.height : window.innerHeight);
        const header = document.querySelector('.app-header');     // thanh đầu dính che mất phần trên
        const top = Math.max(vvTop, header ? header.getBoundingClientRect().bottom : 0);
        const chrome = $prodDropdown.offsetHeight - $list.offsetHeight;   // tiêu đề + chân
        const below = bottom - inputRect.bottom - 12 - chrome;
        const above = inputRect.top - top - 12 - chrome;
        prodAbove = below < 140 && above > below;
        $list.style.maxHeight = Math.max(96, Math.min(260, prodAbove ? above : below)) + 'px';
    }

    function renderProductDropdown(items, inputEl) {
        prodDropdownItems = items;
        prodActiveIdx = -1;
        const rows = !items.length
            ? '<li class="empty">Không tìm thấy hàng hóa</li>'
            : items.map((it, i) => {
                const badge = it.type === 'material'
                    ? ' <span class="item-type-badge material">NVL</span>'
                    : ' <span class="item-type-badge product">TP</span>';
                const stock = Number(it.stock) || 0;
                return `<li data-id="${it.id}" data-type="${escapeHtml(it.type || 'product')}" data-name="${escapeHtml(it.name)}" data-idx="${i}">`
                    + `<span class="psd-name">${escapeHtml(it.name)}${badge}</span>`
                    + `<span class="psd-stock${stock <= 0 ? ' is-out' : ''}">${fmtNumber(stock)}`
                    + `${it.unit ? ' <small>' + escapeHtml(it.unit) + '</small>' : ''}</span></li>`;
            }).join('');
        const foot = $qapMask
            ? '<div class="psd-foot"><button type="button" class="psd-add"><i class="fa-solid fa-plus"></i> Thêm</button></div>'
            : '';
        $prodDropdown.innerHTML = '<div class="psd-head"><span>Tên hàng</span><span>Tồn hiện tại</span></div>'
            + '<ul class="psd-list">' + rows + '</ul>' + foot;
        $prodDropdown.classList.add('active');
        positionProductDropdown(inputEl, true);
    }

    function hideProductDropdown() {
        $prodDropdown.classList.remove('active');
        $prodDropdown.innerHTML = '';
        prodActiveIdx = -1;
        activeProductInput = null;
    }

    function selectProductItem(el) {
        const id   = parseInt(el.getAttribute('data-id'), 10);
        const type = el.getAttribute('data-type') || 'product';
        if (!id || !activeProductInput) return;
        applyItemToRow(activeProductInput.closest('tr'), id, type, el.getAttribute('data-name') || '');
    }

    /** Gắn 1 hàng hóa vào dòng tr: từ dropdown, hoặc vừa "Thêm nhanh" xong. */
    function applyItemToRow(tr, id, type, text) {
        // Kiểm tra trùng cùng (id, type) trong các dòng khác
        const rows = $tbody.querySelectorAll('tr');
        for (const r of rows) {
            if (r === tr) continue;
            const pid  = parseInt(r.getAttribute('data-product-id'), 10) || 0;
            const ptyp = r.getAttribute('data-item-type') || '';
            if (pid === id && ptyp === type) {
                alert('Hàng hóa "' + text + '" đã có trong danh sách.');
                hideProductDropdown();
                return;
            }
        }
        hideProductDropdown();
        loadItem(tr, id, type, text);

        // Auto chuyển focus sang ô .quantity của cùng dòng
        const $qty = tr.querySelector('.quantity');
        if ($qty) { $qty.focus(); $qty.select(); }
    }

    /** Gắn hàng hóa vào dòng tr rồi lấy khối lượng, đơn giá, đơn vị trong danh mục. Trả Promise<{ ok, message }>. */
    function loadItem(tr, id, type, text) {
        clearRowRule(tr);
        tr.setAttribute('data-product-id', id);
        tr.setAttribute('data-item-type', type);
        tr.classList.remove('row-shortage');
        tr.removeAttribute('title');
        tr.querySelector('.name_product').value = text;

        // Cập nhật warehouse cell theo type ngay (UX nhanh hơn)
        const $wh = tr.querySelector('.cell-warehouse');
        $wh.textContent = (type === 'material') ? MATERIAL_WAREHOUSE : DEFAULT_WAREHOUSE;

        // Gọi server lấy weight_kg + selling_price + unit mặc định
        return postForm('get_item_defaults', { id: id, type: type }).then(res => {
            if (!res || !res.success) return fail((res && res.message) || 'Không lấy được giá và khối lượng.');
            const d = res.data || {};
            const p = Number(d.unit_price) || 0;
            tr.querySelector('.weight-input').value = Number(d.weight_kg) || 0;
            tr.setAttribute('data-unit-price', String(p));
            tr.querySelector('.price-input').value = String(p || '');
            if (d.warehouse) $wh.textContent = d.warehouse;
            tr.querySelector('.unit-input').value = (d.unit != null && d.unit !== '') ? d.unit : DEFAULT_UNIT;
            recalcRow(tr);
            recalcTotals();
            // Đơn giá danh sách vừa nạp xong; đang có quy tắc giá thì tính đè theo quy tắc.
            return Promise.resolve(priceRule ? applyRuleToRows([tr]) : null).then(() => ({ ok: true }));
        });
    }

    $tbody.addEventListener('focusin', (e) => {
        if (e.target.classList.contains('name_product')) {
            activeProductInput = e.target;
            // Quay lại ô đang gõ dở (chưa chọn hàng) thì tìm lại — tồn cũng là số mới nhất.
            const tr = e.target.closest('tr');
            if ((e.target.value || '').trim() && tr && !tr.getAttribute('data-product-id')) {
                runProductSearch(e.target);
            }
        }
    });

    $tbody.addEventListener('keydown', (e) => {
        if (!e.target.classList.contains('name_product')) return;
        if (!$prodDropdown.classList.contains('active')) return;
        // Nút "Thêm" là mục cuối của vòng mũi tên.
        const items = $prodDropdown.querySelectorAll('li:not(.empty), .psd-add');
        if (!items.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            prodActiveIdx = (prodActiveIdx + 1) % items.length;
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            prodActiveIdx = (prodActiveIdx - 1 + items.length) % items.length;
        } else if (e.key === 'Enter' || e.key === 'Tab') {
            // Enter hoặc Tab đều chọn item đang active (hoặc hàng đầu nếu chưa di chuyển).
            // Chưa di chuyển thì không bao giờ tự bấm "Thêm".
            const el = prodActiveIdx >= 0 ? items[prodActiveIdx] : $prodDropdown.querySelector('li:not(.empty)');
            if (el) {
                e.preventDefault();
                if (el.classList.contains('psd-add')) openQuickAdd();
                else selectProductItem(el);
            }
            return;
        } else if (e.key === 'Escape') {
            hideProductDropdown();
            return;
        } else {
            return;
        }
        items.forEach(li => li.classList.remove('active'));
        items[prodActiveIdx].classList.add('active');
        items[prodActiveIdx].scrollIntoView({ block: 'nearest' });
    });

    $prodDropdown.addEventListener('click', (e) => {
        if (e.target.closest('.psd-add')) { openQuickAdd(); return; }
        const li = e.target.closest('li');
        if (!li || li.classList.contains('empty')) return;
        selectProductItem(li);
    });

    /* ---------- Modal "Thêm nhanh 1 sản phẩm" ---------- */
    const $qapForm = document.getElementById('qap-form');
    let qapRow = null;    // dòng đang gõ lúc bấm "Thêm" — thêm xong thì điền vào đây
    let qapBusy = false;

    function qapError(msg, field) {
        const $err = $qapForm.querySelector('.qap-error');
        $err.textContent = msg || '';
        $err.hidden = !msg;
        if (field) field.focus();
    }

    function openQuickAdd() {
        if (!$qapMask) return;
        const input = activeProductInput;
        qapRow = input ? input.closest('tr') : null;
        const kw = input ? input.value.trim() : '';
        hideProductDropdown();
        $qapForm.reset();
        qapError('');
        $qapForm.elements.product_name.value = kw;
        $qapMask.hidden = false;
        (kw ? $qapForm.elements.category_id : $qapForm.elements.product_name).focus();
    }

    function closeQuickAdd() {
        if (qapBusy) return;
        $qapMask.hidden = true;
        const $name = qapRow && qapRow.isConnected ? qapRow.querySelector('.name_product') : null;
        if ($name) $name.focus();
    }

    if ($qapMask) {
        $qapMask.addEventListener('click', (e) => { if (e.target.closest('[data-qap-close]')) closeQuickAdd(); });
        // Nghe ở document: nút "Thêm" bị khoá lúc đang gửi nên con trỏ có thể rơi ra ngoài modal.
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$qapMask.hidden) closeQuickAdd(); });
        $qapForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (qapBusy) return;
            const f = $qapForm.elements;
            const name = f.product_name.value.trim();
            const weight = f.weight_kg.value.trim().replace(',', '.');
            if (!name) return qapError('Nhập tên sản phẩm.', f.product_name);
            if (!f.category_id.value) return qapError('Chọn danh mục.', f.category_id);
            if (weight !== '' && !(Number(weight) >= 0)) return qapError('Khối lượng phải là số, ví dụ 0,5.', f.weight_kg);
            const $ok = $qapForm.querySelector('.qap-ok');
            qapBusy = true;
            $ok.disabled = true;
            qapError('');
            quickAddProduct({
                name:       name,
                categoryId: f.category_id.value,
                unit:       f.unit.value.trim(),
                weight:     weight,
                price:      f.selling_price.value.replace(/\D/g, ''),   // "150.000" -> 150000
            }).then(res => {
                if (!res || !res.success) { qapError((res && res.message) || 'Không thêm được sản phẩm.', f.product_name); return; }
                $qapMask.hidden = true;
                let tr = qapRow && qapRow.isConnected ? qapRow : null;
                if (!tr) { ensureEmptyRow(); tr = $tbody.lastElementChild; }
                applyItemToRow(tr, res.id, 'product', res.name);
                showAutoToast('Đã thêm sản phẩm "' + res.name + '". Tồn đang là 0, nhớ nhập kho trước khi Ghi.');
            }).catch(() => qapError('Lỗi kết nối, chưa rõ đã thêm hay chưa. Đóng rồi tìm lại tên trước khi thêm lần nữa.'))
              .finally(() => { qapBusy = false; $ok.disabled = false; });
        });
    }

    /** Thêm 1 sản phẩm vào danh mục. weight viết kiểu "0.5" hoặc để trống, price là số đồng. Trả nguyên câu trả lời của máy chủ. */
    function quickAddProduct(v) {
        return postForm('quick_add_product', {
            product_name: v.name, category_id: v.categoryId, unit: v.unit, weight_kg: v.weight, selling_price: v.price,
        });
    }

    window.addEventListener('scroll', () => {
        if ($prodDropdown.classList.contains('active') && activeProductInput) {
            positionProductDropdown(activeProductInput);
        }
    }, true);
    function refitProductDropdown() {
        if ($prodDropdown.classList.contains('active') && activeProductInput) {
            positionProductDropdown(activeProductInput, true);
        }
    }
    window.addEventListener('resize', refitProductDropdown);
    // Bàn phím ảo bật/tắt chỉ đổi visualViewport (iPhone không bắn 'resize' của window).
    if (window.visualViewport) window.visualViewport.addEventListener('resize', refitProductDropdown);

    /* ---------- "Qui tắc giá": Đơn giá = Giá vốn × (100 + %) / 100, làm tròn 1.000 đ ----------
       Vào trang vẫn lấy đơn giá theo danh sách như cũ; chỉ khi bấm "Áp dụng" mới tính lại, và chỉ cho phiếu
       đang nhập. Giá vốn lấy từ view "Định mức". Sản phẩm chưa có / chưa tính đủ giá vốn: GIỮ giá danh sách
       và cảnh báo mềm (không chặn ghi). */
    const COSTS_URL = '?mod=production_norm&controllers=production_norm&action=get_costs';
    const NORM_URL  = '?mod=production_norm&controllers=production_norm&action=production_norm&pid=';
    const RULE_KEY  = 'sdn_price_rule_percent';

    function rowProduct(tr) {
        const id = parseInt(tr.getAttribute('data-product-id'), 10) || 0;
        return (id > 0 && tr.getAttribute('data-item-type') !== 'material') ? id : 0;
    }
    function setRowPrice(tr, price) {
        const $p = tr.querySelector('.price-input');
        if ($p) $p.value = String(price || '');
        tr.setAttribute('data-unit-price', String(price || 0));
    }
    function clearRowRule(tr) {
        tr.removeAttribute('data-price-before-rule');
        tr.removeAttribute('data-rule-warn');
        tr.classList.remove('sdn-row-rule-warn');
        const $p = tr.querySelector('.price-input');
        if ($p) $p.removeAttribute('title');
    }
    function percentText(n) { return String(n).replace('.', ','); }
    function parsePercent(raw) {
        const s = String(raw || '').replace(/[\s%]/g, '').replace(',', '.');
        if (!/^\d+(\.\d+)?$/.test(s)) return null;
        const n = Number(s);
        return n <= 1000 ? n : null;
    }
    function costProblem(c) {
        if (!c || c.status === 'none') return 'chưa có giá vốn (chưa có định mức)';
        const why = [];
        if (c.no_price) why.push(c.no_price + ' thành phần chưa có giá');
        if (c.zero) why.push(c.zero + ' thành phần định mức 0');
        if (c.dup) why.push(c.dup + ' dòng thành phần bị trùng');
        return why.length ? 'giá vốn chưa đủ: ' + why.join(', ') : 'giá vốn quá nhỏ để làm tròn 1.000 đ';
    }

    function updateRuleUI() {
        if (!$ruleBtn) return;
        $ruleBtn.classList.toggle('active', !!priceRule);
        $ruleBtn.querySelector('span').textContent = priceRule ? 'Qui tắc giá: +' + percentText(priceRule.percent) + '%' : 'Qui tắc giá';
        $ruleOff.hidden = !priceRule;
    }

    /* Khung cảnh báo mềm — dựng lại từ chính các dòng đang có. */
    function renderRuleWarn() {
        if (!$ruleWarn) return;
        const rows = Array.from($tbody.querySelectorAll('tr'));
        const bad = priceRule ? rows.filter(tr => rowProduct(tr) && tr.hasAttribute('data-rule-warn')) : [];
        const materials = priceRule
            ? rows.filter(tr => tr.getAttribute('data-item-type') === 'material' && (parseInt(tr.getAttribute('data-product-id'), 10) || 0) > 0).length
            : 0;
        rows.forEach(tr => tr.classList.toggle('sdn-row-rule-warn', bad.indexOf(tr) !== -1));

        // Người không được xem "Định mức" thì không đưa link (bấm vào chỉ gặp trang không có quyền).
        const canViewNorm = $ruleWarn.dataset.canViewNorm === '1';
        let html = '';
        if (bad.length) {
            html += '<p><i class="fa-solid fa-triangle-exclamation"></i> <b>' + bad.length + ' sản phẩm đang giữ đơn giá theo danh sách.</b> '
                + (canViewNorm ? 'Vào "Định mức"' : 'Báo người phụ trách "Định mức"') + ' bổ sung rồi bấm Áp dụng lại.</p><ul>'
                + bad.map(tr => '<li><b>' + escapeHtml(tr.querySelector('.name_product').value) + '</b> — ' + escapeHtml(tr.getAttribute('data-rule-warn'))
                    + (canViewNorm ? ' · <a href="' + NORM_URL + rowProduct(tr) + '" target="_blank" rel="noopener">Xem Định mức</a>' : '') + '</li>').join('')
                + '</ul>';
        }
        if (materials) html += '<p>' + materials + ' dòng nguyên vật liệu không áp quy tắc (giữ đơn giá theo danh sách).</p>';
        $ruleWarn.innerHTML = html;
        $ruleWarn.hidden = !html;
    }

    function resetPriceRule() {
        priceRule = null;
        updateRuleUI();
        renderRuleWarn();
    }
    /* "Bỏ quy tắc": trả đơn giá về như trước khi áp. Dòng user đã gõ tay thì giữ nguyên. */
    function turnRuleOff() {
        $tbody.querySelectorAll('tr[data-price-before-rule]').forEach(tr => {
            setRowPrice(tr, parseFloat(tr.getAttribute('data-price-before-rule')) || 0);
            clearRowRule(tr);
        });
        resetPriceRule();
        recalcTotals();
    }

    /** Giá vốn theo "Định mức" của các sản phẩm: { id: { status, total, … } }. */
    function fetchCosts(ids) {
        return fetch(COSTS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ product_ids: JSON.stringify(ids) }).toString()
        }).then(r => r.json()).then(res => {
            if (!res || !res.success) throw new Error('costs');
            return res.data;
        });
    }
    /** Đơn giá theo quy tắc của sản phẩm có giá vốn c; 0 = chưa có hoặc chưa đủ giá vốn. */
    function rulePrice(c, percent) {
        return (c && c.status === 'full') ? Math.round(c.total * (100 + percent) / 100 / 1000) * 1000 : 0;
    }

    /** Tính lại đơn giá các dòng theo quy tắc đang áp dụng. Trả Promise<bool>: false = không lấy được giá vốn, quy tắc đã tắt. */
    function applyRuleToRows(rows) {
        const rule = priceRule;
        const targets = rows.map(tr => ({ tr: tr, id: rowProduct(tr) })).filter(t => t.id);
        if (!rule || !targets.length) { recalcTotals(); return Promise.resolve(true); }
        rulePending++;
        let ok = true;
        return fetchCosts(targets.map(t => t.id)).then(costs => {
            if (rule !== priceRule) return;          // đã đổi / bỏ quy tắc trong lúc chờ
            targets.forEach(t => {
                const tr = t.tr;
                if (!tr.isConnected || rowProduct(tr) !== t.id) return;
                if (!tr.hasAttribute('data-price-before-rule')) {
                    tr.setAttribute('data-price-before-rule', tr.getAttribute('data-unit-price') || '0');
                }
                const c = costs[t.id];
                const price = rulePrice(c, rule.percent);
                const $p = tr.querySelector('.price-input');
                if (price > 0) {
                    setRowPrice(tr, price);
                    tr.removeAttribute('data-rule-warn');
                    if ($p) $p.title = 'Giá vốn ' + fmtMoney(Math.round(c.total)) + ' + ' + percentText(rule.percent) + '%';
                } else {
                    setRowPrice(tr, parseFloat(tr.getAttribute('data-price-before-rule')) || 0);
                    tr.setAttribute('data-rule-warn', costProblem(c));
                    if ($p) $p.title = costProblem(c) + ' — đang giữ đơn giá theo danh sách';
                }
            });
        }).catch(() => {
            // Không lấy được giá vốn thì tắt hẳn quy tắc — không để nút báo "đang áp" mà giá chưa đổi.
            ok = false;
            if (rule === priceRule) turnRuleOff();
            showAutoToast('Không lấy được giá vốn nên chưa áp quy tắc giá. Đơn giá giữ theo danh sách.');
        }).then(() => {
            rulePending--;
            recalcTotals();
            return ok;
        });
    }

    /** Đặt quy tắc giá cho phiếu đang nhập và nhớ số % cho lần sau. Trả Promise<bool> như applyRuleToRows. */
    function setPriceRule(percent) {
        try { localStorage.setItem(RULE_KEY, String(percent)); } catch (e) {}
        priceRule = { percent: percent };
        updateRuleUI();
        return applyRuleToRows(Array.from($tbody.querySelectorAll('tr')));
    }

    if ($ruleBtn) {
        const closeRulePop = () => { $rulePop.hidden = true; };
        const submitRule = () => {
            const percent = parsePercent($ruleInput.value);
            if (percent === null) { $ruleInput.classList.add('is-error'); $ruleInput.focus(); return; }
            closeRulePop();
            if (!Array.from($tbody.querySelectorAll('tr')).some(rowProduct)) showAutoToast('Đã đặt quy tắc giá. Chọn sản phẩm là đơn giá tự tính theo quy tắc.');
            setPriceRule(percent);
        };
        $ruleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!$rulePop.hidden) { closeRulePop(); return; }
            let last = '';
            try { last = localStorage.getItem(RULE_KEY) || ''; } catch (e2) {}
            $ruleInput.value = priceRule ? percentText(priceRule.percent) : percentText(last);
            $ruleInput.classList.remove('is-error');
            $rulePop.hidden = false;
            $ruleInput.focus();
            $ruleInput.select();
        });
        $rulePop.addEventListener('click', (e) => e.stopPropagation());
        document.addEventListener('click', closeRulePop);
        $ruleApply.addEventListener('click', submitRule);
        $ruleOff.addEventListener('click', () => { turnRuleOff(); closeRulePop(); });
        $ruleInput.addEventListener('input', () => $ruleInput.classList.remove('is-error'));
        $ruleInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); submitRule(); }
            else if (e.key === 'Escape') closeRulePop();
        });
    }

    // ---------- Collect & Record ----------
    // Trả về items hỗn hợp gồm cả product (TP) và material (NVL).
    // Mỗi item gắn tr_ref + type để xử lý kết quả từ server. export_id > 0: dòng có sẵn của phiếu đang sửa.
    // Diễn giải từng dòng mang ngày của phiếu.
    function collectItems() {
        const sn = selectedCustomer && selectedCustomer.short_name
            ? selectedCustomer.short_name : (selectedCustomer ? selectedCustomer.name : '');
        const interp = 'Bán hàng ' + (sn || 'KH') + ' ngày ' + pickerToMysql().slice(0, 10).split('-').reverse().join('/');
        const items = [];
        $tbody.querySelectorAll('tr').forEach(tr => {
            const v = readRow(tr);
            if (v.id <= 0 || v.qty <= 0) return;
            items.push({
                tr_ref:         tr,
                export_id:      parseInt(tr.getAttribute('data-export-id'), 10) || 0,
                id:             v.id,
                type:           v.type,
                quantity:       v.qty,
                unit_price:     v.price,
                total_amount:   v.amount,
                interpretation: interp,
            });
        });
        return items;
    }

    /** Gửi phiếu trong bảng lên máy chủ: ghi mới, hoặc lưu phiếu đang sửa. Trả nguyên câu trả lời của máy chủ. */
    function sendIssue(items) {
        const edit = !!editing.group_key;
        const sum = key => items.reduce((s, it) => s + it[key], 0);
        return postForm(edit ? 'edit_sales_issue_batch' : 'record_sales_issue', Object.assign(
            edit ? { group_key: editing.group_key, customer_id: editing.customer_id, new_customer_id: selectedCustomer.id } : { customer_id: selectedCustomer.id },
            {
                items:          JSON.stringify(items.map(it => Object.assign(edit ? { export_id: it.export_id } : {}, {
                    id:             it.id,
                    type:           it.type,
                    quantity:       it.quantity,
                    unit_price:     it.unit_price,
                    total_amount:   it.total_amount,
                    interpretation: it.interpretation,
                }))),
                created_at:     pickerToMysql(),
                total_quantity: sum('quantity'),
                weight:         readTotalWeight(),
                goods_value:    Math.round(sum('total_amount')),       // đồng; tới 29/12/2026 gửi nhầm "4.500.000 đ" thành 4.5
                je_debit:       $jeDebit  ? ($jeDebit.value  || '').trim() : '',
                je_credit:      $jeCredit ? ($jeCredit.value || '').trim() : '',
                je_amount:      parseNumberFromText($jeAmount ? $jeAmount.value : '0'),
                je_entries:     (window.JE && window.JE.collectEntries) ? JSON.stringify(window.JE.collectEntries()) : '[]',
            }));
    }

    /** Đọc số trong ô nhập hoặc chữ đã định dạng: "197.000.000 đ", "150.000", "12,5" (cùng cách đọc với ô Giá trị của bút toán). */
    function parseNumberFromText(s) { return window.JE_parseAmt(s); }

    function flashActive(btn) {
        [$btnRec, $btnEdit].forEach(b => b && b.classList.remove('active'));
        if (btn) btn.classList.add('active');
    }

    let saving = false;        // đang gửi phiếu: bấm thêm lần nữa thì bỏ qua
    let unsure = null;         // phiếu đã gửi mà rớt mạng, chưa biết máy chủ ghi chưa: { key, customerId }

    $btnRec.addEventListener('click', () => {
        if (saving || editing.group_key) return;
        if (rulePending) { showAutoToast('Đang tính đơn giá theo quy tắc giá, bấm lại sau giây lát.'); return; }
        if (!selectedCustomer || !selectedCustomer.id) {
            alert('Hãy chọn khách hàng từ danh sách trước.');
            $cust.focus();
            return;
        }
        if (!collectItems().length) {
            alert('Chưa có hàng hóa nào hợp lệ để ghi.');
            return;
        }
        // Reset trạng thái cảnh báo cũ
        $tbody.querySelectorAll('tr').forEach(tr => {
            tr.classList.remove('row-shortage');
            tr.removeAttribute('title');
        });

        // Ghi thẳng, không hỏi xác nhận OK — phản hồi bằng hiệu ứng icon bay vào "Lịch sử"
        // + nhãn "Lịch sử" chớp sáng khi ghi thành công (appFlyToHistory bên dưới).
        flashActive($btnRec);

        saving = true;
        recordNew().catch(() => {
            alert('Chưa nhận được trả lời của máy chủ nên chưa rõ phiếu đã ghi được chưa. Có mạng lại thì bấm Ghi lần nữa: máy tự kiểm tra, không ghi trùng.');
        }).then(reloading => { saving = !!reloading; });
    });

    /** Ghi phiếu mới. Lần bấm trước rớt mạng thì hỏi máy chủ phiếu đó đã vào sổ chưa rồi mới ghi. Trả true khi trang sắp tải lại. */
    async function recordNew() {
        if (unsure) {
            const b = await fetchBatch(unsure.key, unsure.customerId);
            const same = unsure.key === pickerToMysql() && unsure.customerId === Number(selectedCustomer.id);
            unsure = null;
            if (b && same) {
                if (!b.invoice) { waitInHistory(b.group_key, 'Phiếu đã nằm chờ trong Lịch sử từ lần bấm trước vì thiếu tồn.'); return false; }
                showAutoToast('Phiếu đã ghi được từ lần bấm trước, không ghi thêm.');
                setTimeout(() => window.location.reload(), 1800);
                return true;
            }
            if (b && !confirm('Phiếu của "' + b.customer.name + '" lúc ' + b.group_key + ', bấm Ghi khi mất mạng, đã vào sổ rồi.\n\nGhi thêm phiếu đang nhập thành một phiếu nữa?')) return false;
        }
        avoidSameSecond();
        const collected = collectItems(), sent = { key: pickerToMysql(), customerId: Number(selectedCustomer.id) };
        return sendIssue(collected).catch(err => { unsure = sent; throw err; }).then(res => {
            if (!res || !res.success) {
                alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
                return false;
            }
            // recorded/shortages dùng cặp (id, type) làm khoá
            const keyOf = (id, type) => (type === 'material' ? 'm:' : 'p:') + id;
            const shortageMap = new Map();
            (res.shortages || []).forEach(s => shortageMap.set(keyOf(Number(s.id), s.type || 'product'), s));

            // Highlight row thiếu hàng để user biết dòng nào cần bổ sung tồn
            collected.forEach(it => {
                const tr = it.tr_ref;
                const k = keyOf(it.id, it.type);
                if (shortageMap.has(k)) {
                    const s = shortageMap.get(k);
                    tr.classList.add('row-shortage');
                    tr.title = 'Thiếu tồn: ' + s.available + ' < cần ' + s.requested;
                }
            });

            renderHistory(res.history || []);

            if (res.shortage_batch) {
                // Cả batch không được ghi do có hàng hóa thiếu tồn.
                // Lịch sử chỉ lưu stock_exports với marker; UI giữ nguyên các dòng để user sửa.
                waitInHistory(sent.key, 'Chưa ghi dữ liệu do có ' + (res.shortages || []).length + ' hàng hóa đang thiếu tồn. Phiếu nằm chờ trong Lịch sử.');
                return false;
            }

            // Không thiếu tồn → đã ghi đầy đủ. Xoá các dòng UI vì batch đã thành công.
            const recordedSet = new Set((res.recorded || []).map(r => keyOf(Number(r.id), r.type || 'product')));
            collected.forEach(it => {
                if (recordedSet.has(keyOf(it.id, it.type))) {
                    it.tr_ref.remove();
                }
            });
            ensureEmptyRow();

            if (window.appFlyToHistory) window.appFlyToHistory($btnRec);
            // TASK 1: ghi thành công (không thiếu tồn) → reload lấy ngày giờ ghi mới.
            setTimeout(() => window.location.reload(), 950);
            return true;
        });
    }

    /** Phiếu thiếu tồn đã nằm chờ trong Lịch sử: form chuyển sang sửa chính phiếu đó, lần bấm sau lưu đè chứ không đẻ thêm phiếu. */
    function waitInHistory(key, message) {
        editing = { group_key: key, customer_id: Number(selectedCustomer.id) };
        showEditing();
        ensureEmptyRow();
        showAutoToast(message + ' Đủ tồn hoặc giảm số lượng rồi thì bấm "Sửa" để ghi.');
    }

    /** Hai phiếu cùng một giây thì lịch sử gộp làm một: phiếu sau lùi thêm 1 giây. */
    function avoidSameSecond() {
        while ((INITIAL.history || []).some(b => b.group_key === pickerToMysql())) {
            const d = new Date($dateTime ? $dateTime.value : '');
            if (isNaN(d)) return;
            d.setSeconds(d.getSeconds() + 1);
            $dateTime.value = localValue(d);
            if ($dateTime._dtpRefresh) $dateTime._dtpRefresh();
        }
    }

    // ---------- Print: PHIẾU XUẤT KHO KIÊM VẬN CHUYỂN NỘI BỘ ----------
    const $btnPrint    = document.getElementById('btn-print');
    const $printModal  = document.getElementById('print-modal');
    const $printSheet  = document.getElementById('print-sheet');
    const $printClose  = document.getElementById('print-modal-close');
    const $printDo     = document.getElementById('print-modal-do');
    const $printOverlay = document.getElementById('print-modal-overlay');

    // Thông tin cố định in phiếu (sửa trực tiếp trên modal → lưu DB dùng dài lâu).
    const PRINT_SETTINGS = Object.assign({
        company_name:    'CÔNG TY TNHH VUA AN TOÀN',
        company_address: '1/13Z Ấp Tiền Lân, Xã Bà Điểm, Thành Phố Hồ Chí Minh, Việt Nam.',
        signer_preparer: 'TRƯƠNG NGỌC SÁU',
    }, window.PRINT_SETTINGS || {});

    // 1 trường sửa-tại-chỗ: text + cây bút (hiện khi hover). Empty → gạch chân để bấm.
    function prEditable(key) {
        const v = String(PRINT_SETTINGS[key] == null ? '' : PRINT_SETTINGS[key]).trim();
        return '<span class="pr-editable' + (v ? '' : ' is-empty') + '" data-setting="' + key + '">' +
                   '<span class="pr-ed-text">' + escapeHtml(v) + '</span>' +
                   '<i class="fa-solid fa-pen pr-edit-pen" title="Sửa (lưu dùng dài lâu)"></i>' +
               '</span>';
    }

    function prEnterEdit($wrap) {
        if (!$wrap || $wrap.classList.contains('editing')) return;
        const $txt = $wrap.querySelector('.pr-ed-text');
        $wrap.classList.add('editing');
        $wrap.classList.remove('is-empty');
        $txt.dataset.orig = $txt.textContent;
        $txt.setAttribute('contenteditable', 'true');
        $txt.focus();
        const range = document.createRange();
        range.selectNodeContents($txt);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    }

    function prCommitEdit($wrap) {
        if (!$wrap || !$wrap.classList.contains('editing')) return;
        const $txt = $wrap.querySelector('.pr-ed-text');
        $wrap.classList.remove('editing');
        $txt.removeAttribute('contenteditable');
        const key = $wrap.getAttribute('data-setting');
        const val = ($txt.textContent || '').replace(/\s+/g, ' ').trim();
        $txt.textContent = val;
        if (!val) $wrap.classList.add('is-empty');
        if (key && val !== ($txt.dataset.orig || '')) {
            PRINT_SETTINGS[key] = val;
            postForm('save_print_setting', { key: key, value: val }).then(res => {
                if (!res || !res.success) console.warn('Lưu thông tin in thất bại:', res && res.message);
            }).catch(() => console.warn('Lỗi mạng khi lưu thông tin in.'));
        }
    }

    if ($printSheet) {
        $printSheet.addEventListener('click', e => {
            const $wrap = e.target.closest('.pr-editable');
            if ($wrap && !$wrap.classList.contains('editing')) { e.preventDefault(); prEnterEdit($wrap); }
        });
        $printSheet.addEventListener('blur', e => {
            if (e.target.classList && e.target.classList.contains('pr-ed-text')) {
                prCommitEdit(e.target.closest('.pr-editable'));
            }
        }, true);
        $printSheet.addEventListener('keydown', e => {
            if (!e.target.classList || !e.target.classList.contains('pr-ed-text')) return;
            if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
            else if (e.key === 'Escape') {
                const $wrap = e.target.closest('.pr-editable');
                e.target.textContent = e.target.dataset.orig || '';
                $wrap.classList.remove('editing');
                e.target.removeAttribute('contenteditable');
                if (!e.target.textContent) $wrap.classList.add('is-empty');
            }
        });
    }

    // Đọc số → chữ tiếng Việt (đủ cho số tiền VND, không vượt hàng tỷ).
    function numberToVnWords(num) {
        num = Math.round(Number(num) || 0);
        if (num === 0) return 'Không đồng';
        const ones = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
        function readTriple(n, full) {
            const tr = String(n).padStart(3, '0');
            const h = +tr[0], t = +tr[1], u = +tr[2];
            const parts = [];
            if (h !== 0 || full) {
                parts.push(ones[h] + ' trăm');
            }
            if (t === 0) {
                if (u !== 0) {
                    if (h !== 0 || full) parts.push('linh');
                    parts.push(ones[u]);
                }
            } else if (t === 1) {
                parts.push('mười');
                if (u === 1) parts.push('một');
                else if (u === 5) parts.push('lăm');
                else if (u !== 0) parts.push(ones[u]);
            } else {
                parts.push(ones[t] + ' mươi');
                if (u === 1) parts.push('mốt');
                else if (u === 5) parts.push('lăm');
                else if (u !== 0) parts.push(ones[u]);
            }
            return parts.join(' ');
        }
        const groups = [];
        let n = num;
        while (n > 0) { groups.unshift(n % 1000); n = Math.floor(n / 1000); }
        const scales = ['', 'nghìn', 'triệu', 'tỷ'];
        const out = [];
        const len = groups.length;
        for (let i = 0; i < len; i++) {
            const g = groups[i];
            const scaleIdx = len - 1 - i;
            if (g === 0) continue;
            const isFull = (i !== 0);
            out.push(readTriple(g, isFull) + (scales[scaleIdx] ? ' ' + scales[scaleIdx] : ''));
        }
        let s = out.join(' ').replace(/\s+/g, ' ').trim();
        s = s.charAt(0).toUpperCase() + s.slice(1);
        return s + ' đồng';
    }

    /** Tờ in của phiếu đang nhập: { customer: { name, address }, date: 'YYYY-MM-DD' = ngày của phiếu, rows }. */
    function formSheet() {
        return { customer: selectedCustomer, date: pickerToMysql().slice(0, 10), rows: validRows() };
    }
    /** Tờ in của phiếu đã ghi (câu trả lời của get_sales_issue_batch): in đúng ngày của phiếu. */
    function batchSheet(b) {
        return {
            customer: b.customer, date: b.group_key.slice(0, 10),
            rows: (b.items || []).map(it => ({ type: it.type, id: it.id, name: it.name, unit: it.unit, qty: it.quantity, price: it.unit_price, amount: it.total_amount })),
        };
    }

    function buildPrintHtml(sheet) {
        const cust = sheet.customer ? sheet.customer.name : '';
        const addr = sheet.customer ? (sheet.customer.address || '') : '';
        const [yyyy, mm, dd] = sheet.date.split('-');
        let sumTotal = 0;
        const trsHtml = sheet.rows.map((r, i) => {
            sumTotal += r.amount;
            return `
                <tr>
                    <td class="center">${i + 1}</td>
                    <td class="center">${(r.type === 'material' ? 'NVL-' : 'TP-') + r.id}</td>
                    <td class="pname">${escapeHtml(r.name)}</td>
                    <td class="center">${escapeHtml(r.unit || DEFAULT_UNIT)}</td>
                    <td class="num">${fmtNumber(r.qty)}</td>
                    <td class="num">${fmtNumber(r.price)}</td>
                    <td class="num">${fmtNumber(r.amount)}</td>
                </tr>
            `;
        }).join('');

        return `
            <div class="pr-header">
                <table>
                    <tr><td class="label">Tên người xuất hàng:</td><td>${prEditable('company_name')}</td></tr>
                    <tr><td class="label">Theo lệnh điều động số:</td><td></td></tr>
                    <tr><td class="label">Địa chỉ kho xuất hàng:</td><td>${prEditable('company_address')}</td></tr>
                    <tr><td class="label">Tên người vận chuyển:</td><td></td></tr>
                    <tr><td class="label">Phương tiện vận chuyển:</td><td></td></tr>
                    <tr><td class="label">Mã số thuế người xuất hàng:</td><td>0313334177</td></tr>
                </table>
            </div>

            <h2 class="pr-title">PHIẾU XUẤT KHO KIÊM VẬN CHUYỂN NỘI BỘ</h2>
            <div class="pr-date">Ngày ${dd} tháng ${mm} năm ${yyyy}</div>

            <div class="pr-receiver">
                <div class="row"><span class="lab">Tên người nhận hàng:</span>${escapeHtml(cust)}</div>
                <div class="row"><span class="lab">Địa chỉ:</span>${escapeHtml(addr)}</div>
                <div class="row"><span class="lab">Mã số thuế:</span>0313334177</div>
            </div>

            <table class="pr-table">
                <thead>
                    <tr>
                        <th style="width:5%">STT</th>
                        <th style="width:10%">Mã số</th>
                        <th class="pname">Tên nhãn hiệu, quy cách, phẩm chất vật tư (sản phẩm, hàng hóa)</th>
                        <th style="width:8%">Đơn vị tính</th>
                        <th style="width:9%">Số lượng xuất</th>
                        <th style="width:11%">Đơn giá</th>
                        <th style="width:13%">Thành tiền</th>
                    </tr>
                </thead>
                <tbody>
                    ${trsHtml || '<tr><td colspan="7" class="center"><em>(chưa có hàng hóa)</em></td></tr>'}
                </tbody>
            </table>

            <div class="pr-total-row">Tổng số tiền (Bằng số): ${fmtMoney(sumTotal)}</div>
            <div class="pr-words">Số tiền bằng chữ: ${escapeHtml(numberToVnWords(sumTotal))}</div>

            <div class="pr-signature">
                <div class="signer">
                    <div class="role">Người lập phiếu</div>
                    <div class="sub">(Ký tên)</div>
                    <div class="name">${prEditable('signer_preparer')}</div>
                </div>
            </div>
        `;
    }

    function openPrintModal(sheet) {
        $printSheet.innerHTML = buildPrintHtml(sheet);
        $printModal.style.display = 'flex';
    }
    function closePrintModal() {
        $printModal.style.display = 'none';
    }

    if ($btnPrint) {
        $btnPrint.addEventListener('click', () => {
            openPrintModal(formSheet());
        });
    }
    if ($printClose)   $printClose.addEventListener('click', closePrintModal);
    if ($printOverlay) $printOverlay.addEventListener('click', closePrintModal);
    if ($printDo)      $printDo.addEventListener('click', () => { window.print(); });

    /** Chụp tờ in thành ảnh PNG (gấp đôi điểm ảnh cho rõ nét). more: tùy chọn thêm của html2canvas. */
    async function sheetToPng($sheet, more) {
        const canvas = await window.html2canvas($sheet, Object.assign({
            backgroundColor: '#ffffff',
            scale: 2,
            useCORS: true,
            logging: false,
        }, more));
        return new Promise((resolve, reject) => {
            canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob trả về null')), 'image/png');
        });
    }

    // Share Zalo: chụp #print-sheet → copy PNG vào clipboard → mở Zalo PC qua zalo://
    // User chỉ cần Ctrl+V trong cửa sổ chat Zalo để dán ảnh phiếu xuất.
    const $printShareZalo = document.getElementById('print-modal-share-zalo');
    if ($printShareZalo) {
        $printShareZalo.addEventListener('click', async () => {
            const $sheet = document.getElementById('print-sheet');
            if (!$sheet) return;
            if (typeof window.html2canvas !== 'function') {
                alert('Không nạp được html2canvas. Kiểm tra mạng rồi thử lại.');
                return;
            }
            if (!navigator.clipboard || typeof window.ClipboardItem !== 'function') {
                alert('Trình duyệt không hỗ trợ copy ảnh vào clipboard.');
                return;
            }

            const origLabel = $printShareZalo.textContent;
            $printShareZalo.textContent = 'Đang xử lý...';
            $printShareZalo.disabled = true;
            try {
                // 1) Chụp print-sheet thành PNG rồi đưa vào clipboard.
                const blob = await sheetToPng($sheet);
                await navigator.clipboard.write([
                    new ClipboardItem({ 'image/png': blob })
                ]);

                // 2) Mở Zalo PC bằng URI scheme zalo:// — KHÔNG fallback sang web.
                // Sử dụng iframe ẩn để tránh điều hướng trang hiện tại.
                const launcher = document.createElement('iframe');
                launcher.style.display = 'none';
                launcher.src = 'zalo://';
                document.body.appendChild(launcher);
                setTimeout(() => launcher.remove(), 1500);

                alert('Đã copy ảnh phiếu xuất vào clipboard.\nMở cửa sổ chat trong Zalo và bấm Ctrl+V để dán.');
            } catch (err) {
                console.error('Share Zalo error:', err);
                alert('Không thể chia sẻ: ' + (err && err.message ? err.message : err));
            } finally {
                $printShareZalo.textContent = origLabel;
                $printShareZalo.disabled = false;
            }
        });
    }

    // ---------- History (paginated) ----------
    function renderHistory(batches) {
        INITIAL.history = batches || [];
        historyPage = 1;
        renderHistoryPage();
    }

    // Màu hợp lệ dạng #rrggbb (chống injection); rỗng/sai → đen.
    function sanitizeColor(c) {
        return /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? String(c).toLowerCase() : '#000000';
    }

    // Diễn giải lịch sử: tô màu tên viết tắt KH + số tiền theo "Màu nhận diện thứ cấp".
    // Dòng thiếu tồn giữ nguyên text gốc (không có khách hàng/số tiền để tô).
    function renderSummaryHtml(b) {
        if (b.is_shortage || !b.customer_short || !b.total_fmt) {
            return escapeHtml(b.summary);
        }
        const color = sanitizeColor(b.customer_color);
        const sn  = `<span style="color:${color};font-weight:500">${escapeHtml(b.customer_short)}</span>`;
        const amt = `<span style="color:${color};font-weight:500">${escapeHtml(b.total_fmt)}</span>`;
        return 'Bán hàng ' + sn + ' giá trị ' + amt;
    }

    // Ngày của batch dạng 'YYYY-MM-DD'. Ưu tiên created_at/group_key
    // ('YYYY-MM-DD HH:MM:SS'); fallback parse từ date_display
    // ('HH:ii:ss dd/mm/yyyy' hoặc 'dd/mm/yyyy'). So sánh chuỗi 'YYYY-MM-DD'
    // đúng thứ tự nên dùng trực tiếp cho khoảng ngày.
    function batchDateYMD(b) {
        const src = (b && b.created_at) ? b.created_at : (b && b.group_key ? b.group_key : '');
        const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(src));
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
        $histBody.innerHTML = slice.map(b => {
            const shortClass = b.is_shortage ? ' history-row-shortage' : '';
            return `
            <tr class="${shortClass}" data-group-key="${escapeHtml(b.group_key)}" data-customer-id="${b.customer_id}" data-shortage="${b.is_shortage ? '1' : '0'}">
                <td class="${b.date_color ? 'hist-date-' + b.date_color : ''}">${escapeHtml(b.date_display)}</td>
                <td title="${escapeHtml(b.summary)}">${renderSummaryHtml(b)}</td>
                <td class="history-actions">
                    <a href="#" class="edit-list-issue">Sửa</a>
                    <span class="sep">|</span>
                    <a href="#" class="delete-list-issue">Xóa</a>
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

    // ---------- Edit / Delete batch ----------
    // editing.group_key + editing.customer_id: nếu set → đang sửa batch tương ứng.
    let editing = { group_key: null, customer_id: 0 };

    /** Đưa khách hàng, hàng hóa của phiếu đã ghi vào form (khối lượng, bút toán: xem openBatch). */
    function enterEditMode(batch) {
        resetPriceRule();   // phiếu cũ giữ nguyên giá đã ghi, muốn tính lại thì bấm Áp dụng
        editing.group_key   = batch.group_key;
        editing.customer_id = batch.customer && batch.customer.id ? batch.customer.id : 0;

        // Khi sửa: nạp "ngày giờ ghi" theo created_at của batch trong DB (group_key = 'Y-m-d H:i:s').
        if ($dateTime) {
            const lv = mysqlToLocalValue(batch.group_key);
            if (lv) $dateTime.value = lv;
            if ($dateTime._dtpRefresh) $dateTime._dtpRefresh();
        }

        // Đẩy thông tin khách hàng vào form
        if (batch.customer) setCustomer(Object.assign({}, batch.customer));

        // Render từng dòng item vào table
        $tbody.innerHTML = '';
        (batch.items || []).forEach(it => {
            const tr = makeRow({
                product_id:    it.id,
                item_type:     it.type,
                product_name:  it.name,
                quantity:      it.quantity,
                weight_kg:     it.weight_kg,
                unit_price:    it.unit_price,
                unit:          it.unit,
            });
            tr.setAttribute('data-export-id', String(it.export_id || 0));
            const $wh = tr.querySelector('.cell-warehouse');
            if ($wh && it.warehouse) $wh.textContent = it.warehouse;
            $tbody.appendChild(tr);
        });
        ensureEmptyRow();
        recalcTotals();

        showEditing();
        document.querySelector('.content').scrollIntoView({ behavior: 'smooth' });
    }

    /** Banner "đang sửa phiếu …" + nút Sửa nổi bật thay cho nút Ghi. */
    function showEditing() {
        $banner.style.display = 'flex';
        $bannerLabel.textContent = editing.group_key;
        // Nút "Sửa" chỉ xuất hiện khi đang sửa batch từ lịch sử.
        $btnEdit.style.display = '';
        flashActive($btnEdit);
        $btnRec.style.display = 'none';
    }

    /** Mở phiếu đã ghi ra sửa: hàng hóa, tổng khối lượng, bút toán đúng như đã ghi. Trả { ok, message, batch, journal }: journal xem restoreJournal. */
    function openBatch(groupKey, customerId) {
        return Promise.all([fetchBatch(groupKey, customerId), jeJob]).then(([b]) => {
            if (!b) return fail('Phiếu này không còn.');
            weightManual = false;
            enterEditMode(b);
            if (b.invoice && b.invoice.weight > 0 && money2(b.invoice.weight) !== readTotalWeight()) setTotalWeight(b.invoice.weight);
            return restoreJournal(b).then(kq => ({ ok: true, batch: b, journal: kq }));
        });
    }

    /** Về phiếu mới: form trống, các mẫu định khoản như lúc mới mở trang. */
    function closeBatch() {
        weightManual = false;
        exitEditMode();
        return freshJournal();
    }

    function exitEditMode() {
        resetPriceRule();
        editing = { group_key: null, customer_id: 0 };
        $banner.style.display = 'none';
        $btnRec.style.display = '';
        // Thoát chế độ sửa → ẩn nút "Sửa" lại.
        $btnEdit.style.display = 'none';
        if (window.JE && window.JE.reset) window.JE.reset();
        [$btnRec, $btnEdit].forEach(b => b && b.classList.remove('active'));
        // Reset form về trạng thái rỗng
        $tbody.innerHTML = '';
        ensureEmptyRow();
        setCustomer(null);
        if ($dateTime) { $dateTime.value = nowLocalValue(); if ($dateTime._dtpRefresh) $dateTime._dtpRefresh(); }
        recalcTotals();
    }

    /** Phiếu đã ghi, kèm bút toán. null = không còn (phiếu đã mất thì máy chủ trả về phiếu không có dòng hàng nào). */
    function fetchBatch(groupKey, customerId) {
        return postForm('get_sales_issue_batch', { group_key: groupKey, customer_id: customerId }).then(res => (res && res.success && res.data.items.length ? res.data : null));
    }
    /** Xóa 1 phiếu. Trả Promise<{ ok, message }>. */
    function deleteBatch(groupKey, customerId) {
        return postForm('delete_sales_issue_batch', { group_key: groupKey, customer_id: customerId }).then(res => {
            if (!res || !res.success) return fail((res && res.message) ? res.message : 'Xóa không thành công.');
            renderHistory(res.history || []);
            if (editing.group_key === groupKey && editing.customer_id === customerId) closeBatch();
            return { ok: true };
        });
    }

    $histBody.addEventListener('click', (e) => {
        const editLink = e.target.closest('.edit-list-issue');
        const delLink  = e.target.closest('.delete-list-issue');
        const tr = e.target.closest('tr');
        if (!tr) return;
        // Tra cứu batch theo data-group-key (khóa duy nhất) thay vì index —
        // an toàn khi đang lọc/phân trang.
        const gk = tr.getAttribute('data-group-key') || '';
        const batch = (INITIAL.history || []).find(b => b.group_key === gk);
        if (!batch) return;
        const cid = (batch.customer && batch.customer.id)
            ? batch.customer.id
            : (parseInt(tr.getAttribute('data-customer-id'), 10) || 0);
        if (!gk || !cid) return;

        if (editLink) {
            e.preventDefault();
            openBatch(gk, cid).then(r => {
                if (!r.ok) alert(r.message);
                else if (window.JE && window.JE.fillNames) window.JE.fillNames();
            });
        }
        if (delLink) {
            e.preventDefault();
            if (!confirm('Xóa phiếu xuất kho bán hàng này? Tồn kho sẽ được hoàn lại.')) return;
            deleteBatch(gk, cid).then(r => alert(r.ok ? 'Đã xóa phiếu.' : r.message));
        }
    });

    $btnEdit.addEventListener('click', () => {
        if (saving) return;
        if (!editing.group_key) {
            alert('Chọn "Sửa" ở lịch sử trước.');
            return;
        }
        if (rulePending) { showAutoToast('Đang tính đơn giá theo quy tắc giá, bấm lại sau giây lát.'); return; }
        if (!selectedCustomer || !selectedCustomer.id) {
            alert('Thiếu khách hàng.');
            return;
        }
        const items = collectItems();
        if (!items.length) {
            alert('Phiếu phải có ít nhất 1 hàng hóa.');
            return;
        }
        if (!confirm('Lưu các thay đổi cho phiếu này?')) return;

        flashActive($btnEdit);

        saving = true;
        sendIssue(items).then(res => {
            if (!res || !res.success) {
                alert((res && res.message) ? res.message : 'Sửa không thành công.');
                return;
            }
            const shorts = res.shortages || [];
            if (shorts.length) {
                // Highlight các dòng thiếu tồn để user biết cần bổ sung tồn rồi sửa lại
                const keyOf = (id, type) => (type === 'material' ? 'm:' : 'p:') + id;
                const map = new Map(shorts.map(s => [keyOf(Number(s.id), s.type || 'product'), s]));
                items.forEach(it => {
                    const s = map.get(keyOf(it.id, it.type));
                    if (s) {
                        it.tr_ref.classList.add('row-shortage');
                        it.tr_ref.title = 'Thiếu tồn: ' + (s.available || '?') + ' < cần ' + s.requested;
                    }
                });
            }
            renderHistory(res.history || []);
            if (res.shortage_batch) {
                // Batch vẫn ở trạng thái thiếu tồn — chỉ lưu lịch sử stock_exports với marker;
                // KHÔNG ghi invoice / transactions. Giữ form mở để user tiếp tục sửa (khóa phiếu đổi theo ngày, khách vừa lưu).
                waitInHistory(pickerToMysql(), 'Chưa ghi dữ liệu do có ' + shorts.length + ' hàng hóa đang thiếu tồn. Phiếu nằm chờ trong Lịch sử.');
                return;
            }
            if (window.appFlyToHistory) window.appFlyToHistory($btnEdit);
            closeBatch();
        }, () => {
            alert('Chưa nhận được trả lời của máy chủ nên chưa rõ phiếu đã lưu được chưa. Có mạng lại thì tải lại trang, xem phiếu trong Lịch sử rồi hãy lưu lần nữa.');
        }).then(() => { saving = false; });
    });

    if ($btnCancelEdit) {
        $btnCancelEdit.addEventListener('click', (e) => {
            e.preventDefault();
            closeBatch();
        });
    }

    // ---------- TASK 3: con mắt + modal giải thích con số .je-amount ----------
    const $jeExplainModal = (function () {
        const ov = document.createElement('div');
        ov.className = 'je-explain-modal';
        ov.style.display = 'none';
        ov.innerHTML =
            '<div class="je-explain-overlay"></div>' +
            '<div class="je-explain-content">' +
                '<div class="je-explain-head">' +
                    '<h3 class="je-explain-title">Giải thích con số</h3>' +
                    '<button type="button" class="je-explain-close" title="Đóng">&times;</button>' +
                '</div>' +
                '<div class="je-explain-body"></div>' +
            '</div>';
        document.body.appendChild(ov);
        const hide = () => { ov.style.display = 'none'; };
        ov.querySelector('.je-explain-overlay').addEventListener('click', hide);
        ov.querySelector('.je-explain-close').addEventListener('click', hide);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
        return ov;
    })();

    function openJeExplain(title, html) {
        $jeExplainModal.querySelector('.je-explain-title').textContent = title;
        $jeExplainModal.querySelector('.je-explain-body').innerHTML = html;
        $jeExplainModal.style.display = 'flex';
    }

    // Hover vào 1 ô .je-amount → chèn nút con mắt (CSS lo ẩn/hiện theo hover).
    document.addEventListener('mouseover', (e) => {
        const amt = e.target.closest('.je-amount');
        if (!amt) return;
        const row = amt.closest('.je-row-amount') || amt.parentElement;
        if (!row || row.querySelector('.je-amount-eye')) return;
        row.classList.add('je-amount-has-eye');
        const eye = document.createElement('button');
        eye.type = 'button';
        eye.className = 'je-amount-eye';
        eye.title = 'Giải thích vì sao có con số này';
        eye.innerHTML = '<i class="fa-solid fa-eye"></i>';
        eye.addEventListener('click', (ev) => { ev.preventDefault(); explainAmount(amt); });
        row.appendChild(eye);
    });

    function explainAmount(amtInput) {
        const block = amtInput.closest('.je-entry') || amtInput.closest('.je-block');
        const debitEl = block ? block.querySelector('.je-debit') : null;
        const debit = debitEl ? (debitEl.value || '').trim() : ($jeDebit ? ($jeDebit.value || '').trim() : '');
        const rows = validRows();
        if (debit === COGS_DEBIT) explainCogs(rows);
        else explainRevenue(rows);
    }

    function explainRevenue(rows) {
        let sum = 0;
        const trs = rows.map(r => {
            sum += r.amount;
            return '<tr><td>' + escapeHtml(r.name) + '</td>' +
                   '<td class="num">' + fmtNumber(r.qty) + '</td>' +
                   '<td class="num">' + fmtMoney(r.price) + '</td>' +
                   '<td class="num">' + fmtMoney(r.amount) + '</td></tr>';
        }).join('') || '<tr><td colspan="4" class="center"><em>(chưa có hàng hóa)</em></td></tr>';
        const html =
            '<p>Giá trị bút toán (doanh thu) = <b>tổng (Số lượng × Đơn giá)</b> của các dòng hàng hóa đang bán:</p>' +
            '<table class="je-explain-table"><thead><tr><th>Mặt hàng</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>' +
            '<tbody>' + trs + '</tbody>' +
            '<tfoot><tr><td colspan="3" class="num"><b>Tổng cộng</b></td><td class="num"><b>' + fmtMoney(sum) + '</b></td></tr></tfoot></table>' +
            '<p class="je-explain-note">Số tiền được làm tròn 0 chữ số thập phân (đồng).</p>';
        openJeExplain('Giải thích: Giá trị hàng hóa (doanh thu)', html);
    }

    function explainCogs(rows) {
        const items = rows.map(r => ({ id: r.id, type: r.type, qty: r.qty }));
        openJeExplain('Giải thích: Giá vốn hàng bán (632)', '<p>Đang tính giá vốn...</p>');
        postForm('explain_sales_cogs', { items: JSON.stringify(items) }).then(res => {
            const $body = $jeExplainModal.querySelector('.je-explain-body');
            if (!res || !res.success || !res.data) { $body.innerHTML = '<p>Không tính được giá vốn.</p>'; return; }
            const d = res.data;
            const nameByKey = {};
            rows.forEach(r => { nameByKey[r.type + ':' + r.id] = r.name; });
            const trs = (d.rows || []).map(it => {
                const nm = nameByKey[it.type + ':' + it.id] || ('#' + it.id);
                const sub = it.type === 'product'
                    ? '(NVL ' + fmtMoney(it.material_cost) + ' + CP SX ' + fmtMoney(it.overhead) + ')'
                    : '(giá vốn tồn kho)';
                const badge = it.type === 'material' ? 'NVL' : 'TP';
                return '<tr><td>' + escapeHtml(nm) + ' <span class="je-explain-badge">' + badge + '</span></td>' +
                       '<td class="num">' + fmtNumber(it.qty) + '</td>' +
                       '<td class="num">' + fmtMoney(it.unit_cost) + '<br><span class="je-explain-sub">' + sub + '</span></td>' +
                       '<td class="num">' + fmtMoney(it.line_cost) + '</td></tr>';
            }).join('') || '<tr><td colspan="4" class="center"><em>(chưa có hàng hóa)</em></td></tr>';
            $body.innerHTML =
                '<p>Giá vốn hàng bán (TK 632) = <b>tổng (Giá vốn đơn vị × Số lượng)</b> của từng mặt hàng xuất bán.</p>' +
                '<ul class="je-explain-rules">' +
                '<li><b>Thành phẩm (TP):</b> giá vốn NVL/đơn vị (theo định mức) + chi phí sản xuất ' + fmtMoney(d.rate) + '/đơn vị.</li>' +
                '<li><b>Nguyên vật liệu (NVL):</b> đơn giá vốn tồn kho hiện tại.</li>' +
                '</ul>' +
                '<table class="je-explain-table"><thead><tr><th>Mặt hàng</th><th>SL</th><th>Giá vốn đơn vị</th><th>Thành tiền</th></tr></thead>' +
                '<tbody>' + trs + '</tbody>' +
                '<tfoot><tr><td colspan="3" class="num"><b>Tổng giá vốn</b></td><td class="num"><b>' + fmtMoney(d.total) + '</b></td></tr></tfoot></table>' +
                '<p class="je-explain-note">Số tiền được làm tròn 0 chữ số thập phân (đồng).</p>';
        });
    }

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

    /**
     * Prefill từ phiếu soạn / branch_orders (Xác nhận xuất kho): đọc sessionStorage
     * 'wo_prefill_order' do order_management ghi trước khi redirect sang đây.
     */
    let prefilled = null;      // Promise khi trang vừa mở kèm đơn chi nhánh: xong lúc đã nạp khách hàng (bản điện thoại đọc)
    function prefillFromSession() {
        let raw = null;
        try { raw = sessionStorage.getItem('wo_prefill_order'); } catch (e) { raw = null; }
        if (!raw) return;
        try { sessionStorage.removeItem('wo_prefill_order'); } catch (e) {}
        let data;
        try { data = JSON.parse(raw); } catch (e) { return; }
        if (!data || !Array.isArray(data.items) || !data.items.length) return;

        // Khách hàng: lấy đầy đủ (địa chỉ/người nhận) theo id nếu có.
        prefilled = Promise.resolve();
        if (data.customer_id) {
            prefilled = postForm('get_customer_full', { customer_id: data.customer_id }).then(res => {
                if (res && res.success) {
                    setCustomer(res.data);
                } else if (data.customer_name) {
                    $cust.value = data.customer_name;
                }
            }).catch(() => { if (data.customer_name) $cust.value = data.customer_name; });
        } else if (data.customer_name) {
            $cust.value = data.customer_name;
        }

        // Hàng hóa: dựng từng dòng từ đơn (user xem lại rồi bấm "Ghi").
        $tbody.innerHTML = '';
        data.items.forEach(it => {
            const tr = makeRow({
                product_id:   it.product_id || '',
                item_type:    it.item_type || 'product',
                product_name: it.product_name || '',
                quantity:     it.quantity,
                unit:         it.unit,
                weight_kg:    it.weight_kg,
                unit_price:   it.unit_price
            });
            $tbody.appendChild(tr);
            recalcRow(tr);
        });
        ensureEmptyRow();
        recalcTotals();
    }

    // ---------- Init ----------
    function init() {
        if ($dateTime) { $dateTime.value = nowLocalValue(); if ($dateTime._dtpRefresh) $dateTime._dtpRefresh(); }
        setupHistoryFilter();
        renderHistory(INITIAL.history || []);
        ensureEmptyRow();
        prefillFromSession();
    }

    /* ---------------------------------------------------------------------------------
       NÚT "THÊM DÒNG" (mobile) — anh Sáu chốt 11/8/2026.
       Trên máy tính dòng mới tự sinh khi gõ xong dòng cuối (ensureEmptyRow), nhưng trên điện
       thoại bàn phím ảo che mất dòng cuối và dòng trống lại bị dọn ngay khi rời ô, nên phải có
       nút bấm rõ ràng.
       Luôn thêm MỘT dòng mới rồi đưa con trỏ vào ô tên hàng của dòng đó — đỡ một lần chạm.
       Nút không có trong mọi view dùng file này nên phải kiểm tồn tại trước khi gắn.
       --------------------------------------------------------------------------------- */
    var $btnAddRow = document.getElementById('btn-add-sale-row');
    if ($btnAddRow) {
        $btnAddRow.addEventListener('click', function () {
            var tr = makeRow();
            $tbody.appendChild(tr);
            recalcTotals();
            var o = tr.querySelector('.name_product');
            if (o) { o.focus(); tr.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        });
    }

    init();

    /* ============================================================
       PHẦN DÙNG CHUNG CHO BẢN ĐIỆN THOẠI (sales_issue_mobile.js)
       Phiếu đang nhập vẫn nằm trong bảng ở trên: điện thoại đọc và ghi qua các hàm này nên số luôn giống máy tính.
       Khác máy tính có chủ ý: đợi giá vốn tính xong mới ghi.
       ============================================================ */
    const $row    = key => $tbody.querySelector('tr[data-key="' + Number(key) + '"]');
    const allRows = () => Array.from($tbody.querySelectorAll('tr'));
    const money2  = n => Math.round((Number(n) || 0) * 100) / 100;

    /** Dòng hàng, kèm giá trước khi áp quy tắc (listPrice, null = không áp) và lý do chưa áp được (warn). */
    function phoneRow(tr) {
        const before = tr.getAttribute('data-price-before-rule');
        return Object.assign(readRow(tr), { listPrice: before === null ? null : Number(before), warn: tr.getAttribute('data-rule-warn') || '' });
    }
    function dropEmptyRows() {
        allRows().filter(isRowEmpty).forEach(tr => tr.remove());
        recalcTotals();
    }
    /** Sửa tay tổng khối lượng (kg, 2 số lẻ); null = tính lại theo từng dòng. */
    function setTotalWeight(n) {
        weightManual = n !== null;
        if (weightManual) $totalWeightInput.value = String(money2(n));
        recalcTotals();
    }

    /** Tính giá vốn ngay cho phiếu trong bảng, ghi vào các cụm Nợ 632. Không tính được thì báo lỗi. */
    function settleCogs() {
        clearTimeout(cogsTimer);
        const turn = ++cogsTurn, items = collectCogsItems();
        if (!cogsAmountInputs().length) return Promise.resolve();
        if (!items.length) { setCogs(0); return Promise.resolve(); }
        return postForm('compute_sales_cogs', { items: JSON.stringify(items) }).then(res => {
            if (!res || !res.success) throw new Error('Chưa tính được giá vốn hàng bán, bấm lại giúp.');
            if (turn === cogsTurn) setCogs(res.cogs);
        });
    }

    // Khối bút toán tự nạp mẫu lúc mở trang (journal_entry.js). Mọi lần điện thoại dựng bút toán đều nối đuôi sau lượt đó, kẻo bị ghi đè.
    let baseJournal = [];          // các mẫu định khoản lúc mở trang: mất mạng thì dựng lại từ đây
    let jeJob = new Promise(done => { document.addEventListener('je:blocks-ready', done, { once: true }); setTimeout(done, 4000); })
        .then(() => { baseJournal = window.JE ? window.JE.collectEntries() : []; });
    const queueJe = work => (jeJob = jeJob.then(() => work()));

    function putJournal(entries) {
        releaseJe();
        window.JE.setEntries(entries.map(e => Object.assign({}, e, { amount: Number(e.amount) > 0 ? fmtMoney(e.amount) : '' })));
        document.querySelectorAll('.je-entry').forEach((b, i) => { if (entries[i] && entries[i].hold) b.dataset.hold = entries[i].hold; });
    }
    /** Các mẫu định khoản như lúc mới mở trang, giá trị chạy theo phiếu. */
    const freshJournal = () => queueJe(() => {
        releaseJe();
        return window.JE.prefillFromHistory().catch(() => putJournal(baseJournal)).then(() => syncJeAmounts(lastTotalV));
    });
    /** Dựng bút toán cho phiếu đã ghi vừa mở ra sửa. Trả 'ghi' = đúng bút toán đã ghi · 'chua' = phiếu chưa có bút toán · 'sai' = bút toán cũ
     *  ghi nhầm "2.806.000 đ" thành 2,81 hoặc giá vốn "180.530" thành 180,53. Hai trường hợp sau dựng theo mẫu định khoản rồi tính lại. */
    function restoreJournal(b) {
        const je = (b.je || []).slice().sort((x, y) => (x.debit === COGS_DEBIT) - (y.debit === COGS_DEBIT));      // cụm đầu là doanh thu, như các mẫu
        const wrong = je.some(p => Number(p.amount) < 1000 && (p.debit === COGS_DEBIT ? Number(p.amount) > 0 : lastTotalV >= 1000));
        if (!je.length || wrong) return freshJournal().then(() => (wrong ? 'sai' : 'chua'));
        return queueJe(() => {
            putJournal(je.map(p => Object.assign({ hold: 'phieu' }, p)));
            recordedLines = linesKey();
            return 'ghi';
        });
    }

    window.SDN_CORE = {
        useOnPhone: f => { onPhone = f; },                        // f() = đang ở khổ điện thoại: giá trị bút toán gõ tay được giữ
        // đọc
        history:    () => INITIAL.history || [],
        lines:      () => allRows().map(phoneRow).filter(v => v.id || v.name || v.qty),
        line:       key => { const tr = $row(key); return tr ? phoneRow(tr) : null; },
        totals:     () => ({ value: lastTotalV, weight: readTotalWeight(), rowsWeight: Math.round(validRows().reduce((s, v) => s + v.totalWeight, 0)), typedWeight: weightManual }),
        customer:   () => selectedCustomer,
        receiver:   buildReceiverDisplay,                         // (khách) → "Chị Hà - 09…"
        reminders:  () => reminders,                              // đổi thì document phát 'sdn:reminders'
        editing:    () => editing.group_key,
        stamp:      pickerToMysql,                                // 'YYYY-MM-DD HH:MM:SS' = khóa của phiếu sắp ghi
        now:        nowLocalValue,
        prefilled:  () => prefilled,                              // Promise nếu trang mở kèm đơn chi nhánh
        rule:       () => (priceRule ? priceRule.percent : null),
        lastPercent: () => { try { return parsePercent(localStorage.getItem(RULE_KEY)); } catch (e) { return null; } },
        parsePercent: parsePercent,                               // chữ người dùng gõ → số, null = không đúng
        rulePrice:  rulePrice,
        costProblem: costProblem,
        normUrl:    id => NORM_URL + Number(id),
        // tìm
        customers:     () => postForm('get_all_customers', {}).then(res => (res && res.data) || []),
        findCustomers: keyword => postForm('search_customer', { keyword: keyword }).then(res => (res && res.data) || []),
        findItems:     keyword => postForm('search_product_or_material', { keyword: keyword }).then(res => (res && res.data) || []),
        stockOf:       productId => postForm('get_current_stock', { product_id: productId }).then(res => (res && res.success ? Number(res.data.current_stock) || 0 : null)),
        costs:         fetchCosts,
        /** Cách tính giá vốn từng dòng của phiếu trong bảng: { rate, total, rows }. */
        explain:       () => postForm('explain_sales_cogs', { items: JSON.stringify(collectCogsItems()) }).then(res => (res && res.success ? res.data : null)),
        // soạn phiếu
        setCustomer:   id => postForm('get_customer_full', { customer_id: id }).then(res => {
            if (!res || !res.success) return fail((res && res.message) || 'Không lấy được khách hàng.');
            setCustomer(res.data);
            return { ok: true };
        }),
        putCustomer:   setCustomer,                               // { id, name, short_name, address, receiver, phone } đã có sẵn, hoặc null
        removeReminder: removeReminder,
        setDateTime:   v => { $dateTime.value = v; if ($dateTime._dtpRefresh) $dateTime._dtpRefresh(); },        // 'YYYY-MM-DDTHH:MM:SS'
        addLine:       (type, id, name) => {
            if (allRows().map(readRow).some(v => v.id === id && v.type === type)) return Promise.resolve(fail('Hàng này đã có trong phiếu.'));
            const tr = makeRow(), bo = () => { tr.remove(); recalcTotals(); };
            $tbody.appendChild(tr);
            return loadItem(tr, id, type, name).then(r => {
                if (r.ok) dropEmptyRows(); else bo();
                return Object.assign({ key: tr.dataset.key }, r);
            }, err => { bo(); throw err; });
        },
        /** Dựng lại 1 dòng của phiếu nhập dở (không hỏi máy chủ). */
        putLine:       v => {
            const tr = makeRow({ product_id: v.id, item_type: v.type, product_name: v.name, quantity: v.qty || null, unit: v.unit, weight_kg: v.weight, unit_price: money2(v.price) });
            if (v.listPrice !== null && v.listPrice !== undefined) tr.setAttribute('data-price-before-rule', String(v.listPrice));
            if (v.warn) tr.setAttribute('data-rule-warn', v.warn);
            $tbody.appendChild(tr);
            dropEmptyRows();
            return tr.dataset.key;
        },
        setLine:       (key, v) => {
            const tr = $row(key);
            if (!tr) return;
            if (v.qty    !== undefined) tr.querySelector('.quantity').value = v.qty ? qtyText(v.qty) : '';
            if (v.weight !== undefined) tr.querySelector('.weight-input').value = String(Number(v.weight) || 0);
            if (v.price  !== undefined) { clearRowRule(tr); setRowPrice(tr, money2(v.price)); }       // gõ tay thì giữ giá đó, không theo quy tắc nữa
            recalcTotals();
        },
        removeLine:    key => { const tr = $row(key); if (tr) { tr.remove(); recalcTotals(); } },
        /** Đổi đơn vị trong danh mục (mọi màn đều thấy), như khi rời ô Đơn vị trên máy tính. */
        setUnit:       (key, unit) => {
            const tr = $row(key), v = readRow(tr);
            return postForm('update_item_unit', { id: v.id, type: v.type, unit: unit }).then(res => {
                if (!res || !res.success) return fail((res && res.message) || 'Chưa đổi được đơn vị.');
                tr.querySelector('.unit-input').value = unit;
                return { ok: true };
            });
        },
        setTotalWeight: setTotalWeight,
        quickAdd:      quickAddProduct,
        setRule:       setPriceRule,                              // → Promise<bool>, false = không lấy được giá vốn
        putRule:       percent => { priceRule = percent === null ? null : { percent: percent }; updateRuleUI(); renderRuleWarn(); },
        ruleOff:       turnRuleOff,
        // bút toán
        journalReady:  () => jeJob,
        /** Bút toán đang nhập, kèm hold = '' chạy theo phiếu · 'tay' người dùng tự gõ · 'phieu' đọc lại từ phiếu đã ghi. */
        journal:       () => {
            const co = Array.from(document.querySelectorAll('.je-entry')).filter(b => ['.je-transaction-name', '.je-debit', '.je-credit'].some(s => b.querySelector(s).value.trim())
                || parseNumberFromText(b.querySelector('.je-amount').value));
            return window.JE.collectEntries().map((e, i) => Object.assign(e, { hold: co[i].dataset.hold || '' }));
        },
        setJournal:    entries => queueJe(() => { putJournal(entries); syncJeAmounts(lastTotalV); }),
        followJournal: () => { releaseJe(); syncJeAmounts(lastTotalV); },
        settle:        settleCogs,                                // đổi giá vốn thì document phát 'sdn:cogs'
        // ghi, sửa, xóa
        /** Ghi phiếu mới, hoặc lưu phiếu đang sửa; gọi sau khi journalReady() và settle() đã xong.
         *  Trả { ok, message, waiting, shortages }: waiting = thiếu tồn, máy chủ chỉ lưu chờ. */
        save:          () => sendIssue(collectItems()).then(res => {
            if (!res || !res.success) return fail((res && res.message) || 'Chưa ghi được phiếu.');
            renderHistory(res.history || []);
            return { ok: true, waiting: !!res.shortage_batch, shortages: res.shortages || [] };
        }),
        /** Form trống như lúc mới mở trang. */
        closeBatch:    closeBatch,
        openBatch:     (groupKey, customerId) => openBatch(groupKey, customerId).then(r => { if (r.ok) dropEmptyRows(); return r; }),
        findBatch:     fetchBatch,
        deleteBatch:   deleteBatch,
        tidy:          ensureEmptyRow,                            // về khổ máy tính: bảng phải có sẵn 1 dòng trống
        // in, gửi ảnh phiếu đã ghi (b = câu trả lời của findBatch)
        openPrint:     b => openPrintModal(batchSheet(b)),
        closePrint:    closePrintModal,
        /** Ảnh PNG khổ A4 của phiếu, chụp từ một tờ dựng tạm ngoài màn hình. */
        receiptPng:    async b => {
            if (typeof window.html2canvas !== 'function') throw new Error('Không nạp được công cụ chụp ảnh. Kiểm tra mạng rồi mở lại màn này.');
            const $tam = document.createElement('div');
            $tam.className = 'print-sheet';
            $tam.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;z-index:-1';
            $tam.innerHTML = buildPrintHtml(batchSheet(b));
            document.body.appendChild($tam);
            try { return await sheetToPng($tam, { windowWidth: 1200, scrollX: 0, scrollY: 0, onclone: window.NVM && window.NVM.duKieu }); } finally { $tam.remove(); }
        },
    };
})();
