(function () {
    'use strict';

    const CFG = window.CT_CONFIG || { baseUrl: '?mod=cash_transactions&controllers=cash_transactions&action=' };
    const INITIAL = window.CT_DATA || { history: [] };

    let editingId = null;
    let jeSeq = 0;         // lượt dựng bút toán: tăng mỗi khi hỏi máy chủ lượt mới hoặc form sang phiếu khác. Câu trả lời của lượt cũ về trễ thì bỏ
    let journalJob = Promise.resolve(true);    // bút toán của form: true = đã hiện đủ, false = chưa lấy được
    let recorded = null;   // phiếu đang sửa: { kind, amount, entries: bút toán đã ghi (null = chưa về), swapped: đang thay bằng gợi ý của loại khác }
    let saving = false;    // đang gửi phiếu: bấm thêm lần nữa thì bỏ qua
    let unsure = null;     // phiếu bấm Ghi mà mất mạng, chưa rõ đã vào sổ chưa
    let historyPage = 1;
    let pageSize = 10; // số dòng/trang — đổi qua select #hf-page-size
    const RECENT = 100;    // máy chủ gửi sẵn 100 phiếu gần nhất
    let history = (INITIAL.history || []).slice();
    // Lọc ngày cũ hơn 100 phiếu đó: { from, to, rows, total } = phiếu máy chủ trả về cho đúng khoảng ngày. rows null = đang tìm, error = tìm chưa được.
    let dated = null;
    // Bộ lọc lịch sử (client-side trên mảng history đã nạp sẵn).
    const histFilter = { keyword: '', dateFrom: '', dateTo: '' };

    const $desc      = document.getElementById('ct-description');
    const $type      = document.getElementById('ct-type');
    const $account   = document.getElementById('ct-account');
    const $accNumRow = document.getElementById('ct-account-number-row');
    const $accNum    = document.getElementById('ct-account-number');
    const $amount    = document.getElementById('ct-amount');

    const $btnRec    = document.getElementById('btn-record');
    const $btnEdit   = document.getElementById('btn-edit');
    const $dateTime  = document.getElementById('record-datetime');
    const $histBody  = document.getElementById('history-tbody');
    const $histPager = document.getElementById('history-pagination');
    const $banner    = document.getElementById('edit-batch-banner');
    const $bannerLb  = document.getElementById('edit-batch-label');
    const $btnCancel = document.getElementById('cancel-edit-batch');
    const $hfDateFrom   = document.getElementById('hf-date-from');
    const $hfDateTo     = document.getElementById('hf-date-to');
    const $hfPageSize   = document.getElementById('hf-page-size');
    const $hfReset      = document.getElementById('hf-reset');
    const $hfCount      = document.getElementById('hf-count');
    const $hfKeyword    = document.getElementById('hf-keyword');
    const $hfKeywordBtn = document.getElementById('hf-keyword-btn');
    const $hfKeywordPop = document.getElementById('hf-keyword-pop');

    // je-card fields (render bởi helper/accounting.php)
    const $jeDebit  = document.getElementById('je-debit');
    const $jeCredit = document.getElementById('je-credit');
    const $jeAmount = document.getElementById('je-amount');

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

    function escapeHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /** "150.000", "150,000", "150.000 đ" đều là 150000 — cùng cách đọc với ô Giá trị của khối bút toán. */
    function parseMoney(s) {
        return window.JE_parseAmt(s);
    }

    function formatMoney(v) {
        const n = Math.round(Number(v) || 0);
        return n.toLocaleString('en-US') + ' đ';
    }

    function formatMoneyPlain(v) {
        const n = Math.round(Number(v) || 0);
        return n > 0 ? n.toLocaleString('en-US') : '';
    }

    // ---------- Datetime picker ----------
    function pad2(n) { return String(n).padStart(2, '0'); }
    function nowLocalValue() {
        const d = new Date();
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
             + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }
    function pickerToMysql() {
        const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String($dateTime.value || ''));
        if (!m) return '';
        return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}`;
    }
    function mysqlToLocalValue(s) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2}):(\d{2}):(\d{2})$/.exec(String(s || ''));
        if (!m) return null;
        return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
    }

    // ---------- Account TM/TG toggle ----------
    function syncAccountNumberVisibility() {
        const isTG = $account.value === 'TG';
        $accNumRow.style.display = isTG ? '' : 'none';
        if (!isTG) $accNum.value = '';
    }

    // ---------- Bút toán theo Phân loại (Thu/Chi) + Tài khoản (TM/TG) ----------
    const kindOf = o => o.transaction_type + o.account_name;       // 'ChiTM'
    const kindNow = () => ({ transaction_type: $type.value, account_name: $account.value });
    const kindText = k => 'khoản ' + k.transaction_type.toLowerCase() + ' ' + (k.account_name === 'TG' ? 'tiền gửi' : 'tiền mặt');
    const setJournal = list => { if (list && list.length) window.JE.setEntries(list); else window.JE.reset(); };

    /** Gợi ý cho loại + tài khoản đang chọn: bút toán của phiếu gần nhất cùng loại; phiếu đó không có thì nghiệp vụ dùng gần nhất. Giá trị để trống. */
    function suggestJournal() {
        const q = kindNow();
        return postForm('recent_journal', q).then(res => (res.data && res.data.length ? res.data
            : postForm('journal_name_options', q).then(r => (r.data || []).slice(0, 1))));
    }
    /** Điền sẵn bút toán gợi ý cho phiếu mới. */
    function applyRecentJournal() {
        if (editingId || !window.JE || !window.JE.setEntries) return;
        const luot = ++jeSeq;
        journalJob = suggestJournal().then(list => {
            if (luot === jeSeq) { setJournal(list); syncJeAmount(); }
            return true;
        }).catch(() => luot !== jeSeq);
    }

    /** Nạp lại chính các bút toán đã ghi của phiếu đang sửa, không dùng mẫu chung. Nạp chưa xong thì chưa lưu được: lưu lúc đó là mất bút toán. */
    function loadRecorded() {
        const luot = ++jeSeq, r = recorded;
        window.JE.reset();
        journalJob = postForm('journal_entries', { id: editingId }).then(res => {
            if (luot !== jeSeq) return true;
            if (!res || !res.success) return false;
            r.entries = res.data || [];
            showRecorded();
            kindChanged();                      // Phân loại, Tài khoản có thể đã đổi trong lúc chờ
            return true;
        }).catch(() => luot !== jeSeq);
        return journalJob;
    }
    function showRecorded() {
        recorded.swapped = false;
        setJournal(recorded.entries);
        amountBefore = recorded.amount;
        syncJeAmount();
    }

    /** Đổi Phân loại hoặc Tài khoản. Phiếu mới: lấy gợi ý của loại mới. Đang sửa: bút toán đã ghi là của loại cũ, hỏi rồi mới thay; đổi về loại cũ thì trả lại. */
    function kindChanged() {
        if (!editingId) { applyRecentJournal(); return; }
        if (!recorded || !recorded.entries || !recorded.entries.length) return;
        const kind = kindNow();
        if (kindOf(kind) === kindOf(recorded.kind)) { if (recorded.swapped) { jeSeq++; showRecorded(); } return; }
        const now = window.JE.collectEntries().map(b => 'Nợ ' + (b.debit || '…') + ' / Có ' + (b.credit || '…')).join(', ');
        if (!now || !confirm('Phiếu đổi thành ' + kindText(kind) + ', bút toán đang là ' + now + '.\n\nThay bằng bút toán gợi ý của ' + kindText(kind) + '? Không thay thì bút toán giữ nguyên.')) return;
        const luot = ++jeSeq, r = recorded;
        journalJob = suggestJournal().then(list => {
            if (luot !== jeSeq) return true;
            if (!list.length) { alert('Chưa có ' + kindText(kind) + ' nào có bút toán để lấy gợi ý. Bút toán cũ còn nguyên, sửa tay giúp.'); return true; }
            r.swapped = true;
            setJournal(list);
            syncJeAmount();
            return true;
        }).catch(() => {
            if (luot === jeSeq) alert('Chưa lấy được bút toán gợi ý vì mất mạng. Bút toán cũ còn nguyên.');
            return true;
        });
    }

    // ---------- Giá trị của bút toán đầu chạy theo Số tiền ----------
    let amountBefore = 0;      // số tiền mà bút toán đầu đang chạy theo
    function firstJeAmountEl() {
        if (window.JE && typeof window.JE.firstAmountInput === 'function') return window.JE.firstAmountInput();
        return $jeAmount; // fallback single-mode
    }
    /** Giá trị đầu là số khác Số tiền (phiếu chia nhiều bút toán, hoặc tự gõ) thì để yên. */
    function syncJeAmount() {
        const el = firstJeAmountEl();
        if (!el) return;
        const amt = Math.round(parseMoney($amount.value)), cur = parseMoney(el.value);
        if (!(amt > 0) || (cur && cur !== amountBefore)) return;
        el.value = formatMoneyPlain(amt);
        amountBefore = amt;
    }
    /** Câu báo khi bút toán không khớp phiếu, '' = khớp hoặc không có bút toán. Tiền mặt là tài khoản 111, tiền gửi là 112: khoản chi ghi bên Có, khoản thu ghi bên Nợ. */
    function journalGap(f) {
        const thu = f.transaction_type === 'Thu', side = thu ? 'debit' : 'credit', ten = thu ? 'Nợ ' : 'Có ', code = f.account_name === 'TG' ? '112' : '111';
        const list = window.JE.collectEntries().filter(b => b.amount > 0 && (b.debit || b.credit)), quy = list.filter(b => b[side].indexOf(code) === 0);
        if (!list.length) return '';
        if (!quy.length) return kindText(f).replace('k', 'K') + ' thường ghi ' + ten + code + ', bút toán này đang ghi ' + ten + (list[0][side] || 'trống') + '.';
        const sum = quy.reduce((s, b) => s + b.amount, 0);
        return Math.abs(sum - f.amount) < 1 ? '' : 'Bút toán ghi ' + ten + code + ' tổng cộng ' + formatMoney(sum) + ', khác số tiền của phiếu là ' + formatMoney(f.amount) + '.';
    }

    // Gửi tất cả bút toán (je_entries) + giữ je_debit/credit/amount của entry đầu cho tương thích.
    function jePayload() {
        const entries = (window.JE && typeof window.JE.collectEntries === 'function') ? window.JE.collectEntries() : [];
        const first = entries[0] || {};
        return {
            je_entries: JSON.stringify(entries),
            je_debit:   first.debit  || '',
            je_credit:  first.credit || '',
            je_amount:  first.amount || 0
        };
    }

    // ---------- Form read / reset ----------
    function readForm() {
        return {
            description:      $desc.value.trim(),
            transaction_type: $type.value,
            account_name:     $account.value,
            account_number:   $account.value === 'TG' ? $accNum.value.trim() : '',
            amount:           parseMoney($amount.value),
            created_at:       pickerToMysql()
        };
    }

    function validateForm(f) {
        if (f.description === '') return 'Chưa nhập Diễn giải.';
        const dai = Array.from(f.description).length;
        if (dai > 255) return 'Diễn giải dài ' + dai + ' chữ, sổ chỉ lưu được 255 chữ. Rút ngắn giúp.';
        if (['Thu', 'Chi'].indexOf(f.transaction_type) < 0) return 'Phân loại không hợp lệ.';
        if (['TM', 'TG'].indexOf(f.account_name) < 0) return 'Tài khoản không hợp lệ.';
        if (f.account_name === 'TG' && f.account_number === '') return 'Chọn TG thì phải nhập Số tài khoản.';
        if (!(f.amount > 0)) return 'Số tiền phải lớn hơn 0.';
        return '';
    }

    function resetForm() {
        $desc.value = '';
        $type.value = 'Chi';
        $account.value = 'TM';
        $accNum.value = '';
        $amount.value = '';
        syncAccountNumberVisibility();
        $dateTime.value = nowLocalValue();
        // Về 1 block bút toán trống.
        jeSeq++;
        recorded = null;
        amountBefore = 0;
        journalJob = Promise.resolve(true);
        if (window.JE && typeof window.JE.reset === 'function') window.JE.reset();
        // Bỏ các ảnh đang chờ tải lên (chưa bấm Ghi/Sửa).
        if (window.CtPhotos) window.CtPhotos.clear();
    }

    function flashActive(btn) {
        [$btnRec, $btnEdit].forEach(b => b && b.classList.remove('active'));
        if (btn) btn.classList.add('active');
    }

    // ---------- Edit mode ----------
    /** Đổ một phiếu đã ghi vào form (trừ bút toán) và bật chế độ sửa. keepPhotos: giữ các ảnh đang chờ, đó là ảnh của chính phiếu này. */
    function fillEdit(row, keepPhotos) {
        // Ảnh đang chờ của phiếu MỚI (chưa bấm Ghi) không được lẫn sang phiếu đang sửa — cùng cách các ô chữ bị nạp đè bên dưới.
        if (window.CtPhotos && !keepPhotos) window.CtPhotos.clear();
        editingId = row.id;
        recorded = { kind: { transaction_type: row.transaction_type, account_name: row.account_name }, amount: Math.round(Number(row.amount) || 0), entries: null, swapped: false };
        $desc.value = row.description || '';
        $type.value = row.transaction_type === 'Thu' ? 'Thu' : 'Chi';
        $account.value = row.account_name === 'TG' ? 'TG' : 'TM';
        syncAccountNumberVisibility();
        if (row.account_name === 'TG') $accNum.value = row.account_number || '';
        $amount.value = formatMoneyPlain(row.amount);
        const loc = mysqlToLocalValue(row.created_at);
        if (loc) $dateTime.value = loc;

        $banner.style.display = 'flex';
        $bannerLb.textContent = (row.date_display || '') + ' — ' + (row.description || '');
        $btnRec.style.display = 'none';
    }

    function enterEditMode(row) {
        fillEdit(row);
        loadRecorded().then(ok => { if (!ok) alert(NO_JOURNAL + ' Có mạng lại thì bấm "Sửa" ở dòng phiếu đó lần nữa.'); });
        document.querySelector('.content').scrollIntoView({ behavior: 'smooth' });
    }
    const NO_JOURNAL = 'Chưa tải được bút toán của phiếu này.';

    /** Bỏ chế độ sửa, form trống và chưa có bút toán. */
    function closeEdit() {
        editingId = null;
        $banner.style.display = 'none';
        $btnRec.style.display = '';
        flashActive(null);
        resetForm();
    }
    /** Về phiếu mới, có bút toán gợi ý như lúc mở trang. */
    function exitEditMode() {
        closeEdit();
        applyRecentJournal();
    }

    // ---------- Record / Edit ----------
    $btnRec.addEventListener('click', () => {
        if (saving || editingId) return;
        const err = validateForm(readForm());
        if (err) { alert(err); return; }
        saving = true;
        flashActive($btnRec);
        recordNew().catch(() => {
            alert('Chưa nhận được trả lời của máy chủ nên chưa rõ phiếu đã ghi được chưa. Có mạng lại thì bấm Ghi lần nữa: máy tự kiểm tra, không ghi trùng.');
        }).then(reloading => {
            saving = !!reloading;
            if (!reloading) flashActive(editingId ? $btnEdit : null);
        });
    });

    /** Ghi phiếu mới. Lần bấm trước mất mạng thì hỏi máy chủ phiếu đó đã vào sổ chưa rồi mới ghi. Trả true khi trang sắp tải lại; vẫn mất mạng thì ném lỗi. */
    async function recordNew() {
        await journalJob;                       // bút toán gợi ý còn đang về
        if (editingId) return false;            // trong lúc chờ đã mở một phiếu cũ ra sửa
        const f = readForm(), gap = journalGap(f);
        if (gap && !confirm(gap + '\n\nVẫn ghi?')) return false;
        if (unsure) {
            const cu = await findRecorded(unsure), same = sameReceipt(unsure, f) && unsure.created_at === f.created_at;
            unsure = null;
            if (cu && same) {
                window.PhotoTools.toast('Phiếu đã ghi được từ lần bấm trước, không ghi thêm.', 'ok', 3000);
                return finishRecord(cu);
            }
            if (cu && !confirm('Phiếu "' + cu.description + '" (' + cu.date_display + '), bấm Ghi lúc mất mạng, đã vào sổ rồi.\n\nGhi thêm phiếu đang nhập thành một phiếu nữa?')) return false;
        }
        const res = await postForm('record', Object.assign({}, f, jePayload())).catch(err => { unsure = f; throw err; });
        if (!res || !res.success) {
            alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
            return false;
        }
        history = res.history || history;
        return finishRecord(rowOf(res.id) || Object.assign({ date_display: '' }, f, { id: res.id }));
    }
    const sameReceipt = (b, f) => ['transaction_type', 'account_name', 'description'].every(k => b[k] === f[k])
        && String(b.account_number || '') === f.account_number && Number(b.amount) === f.amount;
    /** Tìm trong sổ phiếu đã gửi mà không nhận được trả lời. null = chưa vào sổ. */
    function findRecorded(f) {
        const day = (f.created_at || pickerToMysql() || nowLocalValue()).slice(0, 10);
        return between(day, day).then(r => r.rows.find(b => sameReceipt(b, f) && (!f.created_at || b.created_at === f.created_at)) || null);
    }

    /** Phiếu mới đã vào sổ: gửi ảnh đang chờ TRƯỚC khi tải lại trang, kẻo tải lại cắt ngang việc gửi. Ảnh chưa lên thì ở lại sửa chính phiếu đó để gửi tiếp. */
    async function finishRecord(row) {
        const up = await sendPhotos(row.id);
        if (up && !up.ok) {
            fillEdit(row, true);
            recorded.entries = window.JE.collectEntries();
            renderHistoryPage();
            if (!rowOf(row.id)) window.CT_CORE.reload().catch(() => {});
            alert(photoFail('Phiếu đã ghi vào sổ', up));
            return false;
        }
        if (window.appFlyToHistory) window.appFlyToHistory($btnRec);
        // TASK 1: reload lại trang để lấy ngày giờ ghi mới.
        setTimeout(() => window.location.reload(), 950);
        return true;
    }
    /** Gửi các ảnh đang chờ cho phiếu id: null = không có ảnh nào, { ok, message, history }. Ảnh máy chủ không nhận thì báo luôn. */
    async function sendPhotos(id) {
        if (!window.CtPhotos || !window.CtPhotos.hasStaged()) return null;
        const up = await window.CtPhotos.upload(id);
        if (up.ok && up.errors && up.errors.length) alert('Có ảnh không tải lên được:\n' + up.errors.join('\n'));
        return up;
    }
    const photoFail = (xong, up) => xong + ' nhưng ảnh chưa tải lên được: ' + (up.message || 'chưa rõ lý do') + '\n\nẢnh vẫn còn ở ô "Hình ảnh đính kèm". Bấm Sửa để tải ảnh lên lần nữa, không cần ghi lại phiếu.';

    $btnEdit.addEventListener('click', () => {
        if (saving) return;
        if (!editingId) {
            alert('Hãy chọn "Sửa" ở bảng Lịch sử để chỉnh phiếu cần sửa.');
            return;
        }
        const err = validateForm(readForm());
        if (err) { alert(err); return; }
        saving = true;
        flashActive($btnEdit);
        saveEdit().catch(() => {
            alert('Chưa nhận được trả lời của máy chủ nên chưa rõ phiếu đã lưu được chưa. Có mạng lại thì bấm Sửa lần nữa.');
        }).then(() => { saving = false; });
    });

    async function saveEdit() {
        const id = editingId;
        if (!await journalJob) {                // lưu lúc này là mất bút toán: nạp lại đã
            alert(await loadRecorded() ? 'Bút toán của phiếu này vừa mới tải xong. Xem lại rồi bấm Sửa lần nữa.' : NO_JOURNAL + ' Phiếu chưa lưu, kẻo mất bút toán. Có mạng lại thì bấm Sửa lần nữa.');
            return;
        }
        if (id !== editingId) return;           // trong lúc chờ đã bấm Hủy hoặc mở phiếu khác
        const f = readForm(), gap = journalGap(f);
        if (gap && !confirm(gap + '\n\nVẫn lưu?')) return;
        const res = await postForm('edit', Object.assign({ id: id }, f, jePayload()));
        if (!res || !res.success) {
            alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
            flashActive(null);
            return;
        }
        // Ảnh thêm lúc sửa: tải lên rồi lấy lịch sử MỚI (đã có số ảnh) thay cho lịch sử trả về từ lệnh sửa.
        const up = await sendPhotos(id);
        if (window.appFlyToHistory) window.appFlyToHistory($btnEdit);
        setHistory((up && up.history) || res.history);
        if (up && !up.ok) alert(photoFail('Phiếu đã lưu', up));
        else if (id === editingId) exitEditMode();
    }

    $btnCancel.addEventListener('click', (e) => {
        e.preventDefault();
        exitEditMode();
    });

    // ---------- History render + pagination ----------
    // Dựng đúng chuỗi "Diễn giải" mà user thấy ở cột summary (để khớp khi lọc từ khóa).
    function buildSummary(b) {
        const isThu = b.transaction_type === 'Thu';
        const sign = isThu ? '+' : '−';
        return b.transaction_type + ' · ' + b.account_name
            + (b.account_number ? ' (' + b.account_number + ')' : '')
            + ' · ' + sign + formatMoney(b.amount) + ' — ' + b.description;
    }

    // Ngày của phiếu dạng 'YYYY-MM-DD'. Ưu tiên created_at ('YYYY-MM-DD HH:MM:SS');
    // fallback parse từ date_display ('HH:ii:ss dd/mm/yyyy' hoặc 'dd/mm/yyyy').
    function batchDateYMD(b) {
        const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(b && b.created_at ? b.created_at : ''));
        if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
        const vn = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(b && b.date_display ? b.date_display : ''));
        if (vn) return vn[3] + '-' + pad2(vn[2]) + '-' + pad2(vn[1]);
        return '';
    }

    // Áp dụng bộ lọc (từ khóa + khoảng ngày) lên mảng history.
    function getFilteredHistory() {
        const all = dated ? (dated.rows || []) : history;
        const kw = histFilter.keyword.trim().toLowerCase();
        const from = histFilter.dateFrom;
        const to   = histFilter.dateTo;
        if (!kw && !from && !to) return all;
        return all.filter(b => {
            if (kw) {
                // Khớp với đúng nội dung user thấy ở cột Diễn giải.
                if (buildSummary(b).toLowerCase().indexOf(kw) === -1) return false;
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

    /** 100 phiếu gần nhất đã đủ cho khoảng ngày này chưa. */
    const covers = (from, to) => history.length < RECENT || (!from && !to) || (!!from && from > batchDateYMD(history[history.length - 1]));
    const older = new Map();   // id → phiếu lấy thêm theo khoảng ngày, để tra lại khi nó không nằm trong 100 phiếu gần nhất
    let version = 0;           // tăng mỗi khi có phiếu vừa ghi, sửa, xóa: danh sách lấy theo khoảng ngày phải lấy lại
    /** Phiếu trong khoảng ngày, hỏi thẳng máy chủ: { rows, total }. total lớn hơn số dòng thì đây chỉ là các phiếu mới nhất. */
    const between = (from, to) => fetch(CFG.baseUrl + 'get_history&from=' + from + '&to=' + to).then(r => r.json()).then(res => {
        res.data.forEach(b => older.set(+b.id, b));
        return { rows: res.data, total: res.total };
    });
    /** Khoảng ngày đang lọc có phiếu cũ hơn 100 phiếu gần nhất thì hỏi máy chủ, không thì lọc ngay tại chỗ. */
    function loadDated() {
        const from = histFilter.dateFrom, to = histFilter.dateTo;
        if (covers(from, to)) { dated = null; renderHistoryPage(); return; }
        const d = { from: from, to: to, rows: dated && dated.from === from && dated.to === to ? dated.rows : null, total: dated ? dated.total : 0, error: false };
        dated = d;
        renderHistoryPage();
        between(from, to).then(r => { d.rows = r.rows; d.total = r.total; }).catch(() => { d.error = true; }).then(() => { if (dated === d) renderHistoryPage(); });
    }
    /** Danh sách mới từ máy chủ sau khi ghi, sửa, xóa. */
    function setHistory(list) {
        history = Array.isArray(list) ? list : [];
        version++;
        older.clear();
        if (dated) loadDated(); else renderHistoryPage();
    }
    /** Mọi bản của phiếu id đang có trong trang (một phiếu có thể nằm ở cả hai danh sách). */
    const copiesOf = id => history.concat((dated && dated.rows) || [], older.get(+id) || []).filter(r => +r.id === +id);
    const rowOf = id => copiesOf(id)[0] || null;

    function emptyText() {
        if (dated && !dated.rows) return dated.error ? 'Chưa tìm được phiếu cũ vì mất mạng. Chọn lại ngày để tìm lần nữa.' : 'Đang tìm…';
        if (!history.length) return 'Chưa có phiếu thu chi nào.';
        return 'Không có phiếu nào khớp bộ lọc.' + (!dated && history.length >= RECENT && !histFilter.dateFrom && !histFilter.dateTo ? ' Đang tìm trong ' + RECENT + ' phiếu gần nhất, chọn thêm khoảng ngày để tìm phiếu cũ hơn.' : '');
    }

    function renderHistoryPage() {
        const total = dated ? (dated.rows || []).length : history.length;
        const data = getFilteredHistory();
        const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
        if (historyPage > totalPages) historyPage = totalPages;
        if (historyPage < 1) historyPage = 1;

        if ($hfCount) {
            $hfCount.textContent = (data.length === total
                ? (total + ' phiếu')
                : (data.length + '/' + total + ' phiếu'))
                + (dated && dated.total > total ? ' mới nhất trong ' + dated.total.toLocaleString('vi-VN') + ' phiếu' : '');
        }
        updateFilterUI();

        if (!data.length) {
            $histBody.innerHTML = '<tr class="history-empty"><td colspan="4">' + emptyText() + '</td></tr>';
            $histPager.innerHTML = '';
            return;
        }

        const start = (historyPage - 1) * pageSize;
        const slice = data.slice(start, start + pageSize);
        // data-id là khóa ổn định → handler Sửa/Xóa tra cứu theo nó,
        // không phụ thuộc index (an toàn khi đang lọc/phân trang).
        $histBody.innerHTML = slice.map((b) => {
            const isThu = b.transaction_type === 'Thu';
            const summary = buildSummary(b);
            return `
                <tr data-id="${b.id}"${isThu ? ' class="ct-row-thu"' : ''}>
                    <td class="${b.date_color ? 'hist-date-' + b.date_color : ''}">${escapeHtml(b.date_display)}</td>
                    <td class="ct-history-summary${isThu ? ' ct-type-thu' : ''}" title="${escapeHtml(summary)}">${escapeHtml(summary)}</td>
                    ${window.CtPhotos ? window.CtPhotos.cellHtml(b) : '<td class="ct-photos"></td>'}
                    <td class="history-actions">
                        <a href="#" class="edit-list-import">Sửa</a>
                        <span class="sep">|</span>
                        <a href="#" class="delete-list-import">Xóa</a>
                        <span class="sep">|</span>
                        ${b.pr_item_id
                            ? '<a href="#" class="pr-remove-link" title="Gỡ khỏi danh sách đề nghị mua đồ">Gỡ DS đề nghị</a>'
                            : '<a href="#" class="pr-add-link" title="Thêm vào danh sách đề nghị mua đồ">Thêm DS đề nghị</a>'}
                    </td>
                </tr>
            `;
        }).join('');

        renderPager(totalPages);
    }

    function renderPager(totalPages) {
        if (totalPages <= 1) { $histPager.innerHTML = ''; return; }
        const parts = [];
        parts.push(`<button type="button" class="page-btn page-prev" ${historyPage === 1 ? 'disabled' : ''}>«</button>`);
        pageRange(historyPage, totalPages).forEach(p => {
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
        if (!editLink && !delLink) return;
        e.preventDefault();
        const tr = e.target.closest('tr');
        if (!tr) return;
        const row = rowOf(tr.getAttribute('data-id'));
        if (!row) return;

        if (editLink) { enterEditMode(row); return; }
        if (delLink) {
            if (!confirm('Xóa phiếu "' + row.description + '" (' + row.date_display + ')? Bút toán liên quan cũng bị xóa.')) return;
            postForm('delete', { id: row.id }).then(res => {
                if (res && res.success) {
                    setHistory(res.history);
                    if (editingId === row.id) exitEditMode();
                } else {
                    alert(res && res.message ? res.message : 'Có lỗi xảy ra.');
                }
            }).catch(() => alert('Chưa nhận được trả lời của máy chủ nên chưa rõ phiếu đã xóa được chưa. Có mạng lại thì tải lại trang để xem.'));
        }
    });

    // ---------- Dropdown chọn nghiệp vụ đã nhập (right-click trên .je-transaction-name) ----------
    // Xổ danh sách các nghiệp vụ (Diễn giải nghiệp vụ) đã nhập trước đây, LỌC theo Phân loại
    // (.ct-type) + Tài khoản (#ct-account) hiện tại. Chọn 1 → điền cụm bút toán đó vào block.
    let $nvPanel    = null;   // panel dropdown dùng chung
    let nvOptions   = [];     // dữ liệu nghiệp vụ đang hiển thị
    let nvTarget    = null;   // .je-block đang được điền

    function fillJeBlock(block, e) {
        if (!block) return;
        const set = (sel, val) => { const el = block.querySelector(sel); if (el) el.value = val; };
        set('.je-transaction-name', e.transaction_name || '');
        set('.je-debit',       e.debit || e.debit_code || '');
        set('.je-debit-name',  e.debit_name || '');
        set('.je-credit',      e.credit || e.credit_code || '');
        set('.je-credit-name', e.credit_name || '');
        set('.je-description', e.description || '');
        // Giá trị để trống (gợi ý) — đồng bộ Số tiền vào block đầu nếu có.
        syncJeAmount();
    }

    function hideNvPanel() {
        if ($nvPanel) $nvPanel.style.display = 'none';
        nvTarget = null;
    }

    function buildNvPanel() {
        const p = document.createElement('div');
        p.className = 'ct-nv-dropdown';
        p.style.display = 'none';
        document.body.appendChild(p);
        document.addEventListener('click', (ev) => { if (!p.contains(ev.target)) hideNvPanel(); });
        document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') hideNvPanel(); });
        window.addEventListener('resize', hideNvPanel);
        p.addEventListener('click', (ev) => {
            const item = ev.target.closest('.ct-nv-item');
            if (!item) return;
            const idx = parseInt(item.getAttribute('data-idx'), 10);
            const entry = nvOptions[idx];
            if (entry) fillJeBlock(nvTarget, entry);
            hideNvPanel();
        });
        return p;
    }

    function positionNvPanel(panel, input) {
        const r = input.getBoundingClientRect();
        panel.style.left     = (window.scrollX + r.left) + 'px';
        panel.style.top      = (window.scrollY + r.bottom + 2) + 'px';
        panel.style.minWidth = r.width + 'px';
    }

    function renderNvPanel(panel) {
        if (!nvOptions.length) {
            panel.innerHTML = '<div class="ct-nv-empty">Chưa có nghiệp vụ nào cho lựa chọn này.</div>';
            return;
        }
        panel.innerHTML = nvOptions.map((e, i) => {
            const name = escapeHtml(e.transaction_name || '(không tên)');
            const acc  = [e.debit, e.credit].filter(Boolean).join(' / ');
            const desc = e.description ? ' · ' + escapeHtml(e.description) : '';
            return '<div class="ct-nv-item" data-idx="' + i + '" title="' + escapeHtml(e.transaction_name || '') + '">'
                +     '<span class="ct-nv-name">' + name + '</span>'
                +     '<span class="ct-nv-sub">' + escapeHtml(acc) + desc + '</span>'
                +  '</div>';
        }).join('');
    }

    function openNvDropdown(input) {
        nvTarget = input.closest('.je-block');
        const panel = $nvPanel || ($nvPanel = buildNvPanel());
        panel.innerHTML = '<div class="ct-nv-loading">Đang tải nghiệp vụ…</div>';
        positionNvPanel(panel, input);
        panel.style.display = 'block';
        postForm('journal_name_options', {
            transaction_type: $type.value,
            account_name:     $account.value
        }).then(res => {
            nvOptions = (res && res.success && Array.isArray(res.data)) ? res.data : [];
            renderNvPanel(panel);
            positionNvPanel(panel, input);
        }).catch(() => {
            nvOptions = [];
            renderNvPanel(panel);
        });
    }

    document.addEventListener('contextmenu', (e) => {
        const input = e.target.closest('.je-transaction-name');
        if (!input) return;
        e.preventDefault(); // chặn menu chuột phải mặc định, xổ dropdown nghiệp vụ thay thế
        openNvDropdown(input);
    });

    // ---------- Wire up ----------
    $account.addEventListener('change', () => { syncAccountNumberVisibility(); kindChanged(); });
    $type.addEventListener('change', kindChanged);
    $amount.addEventListener('input', syncJeAmount);
    // Chọn tên nghiệp vụ có mẫu: journal_entry.js điền tài khoản, còn Giá trị lấy theo Số tiền.
    document.addEventListener('input', e => { if (e.target.closest('.je-transaction-name')) syncJeAmount(); });
    $amount.addEventListener('blur', () => { $amount.value = formatMoneyPlain(parseMoney($amount.value)); });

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
                loadDated();
            });
        }
        if ($hfDateTo) {
            $hfDateTo.addEventListener('change', () => {
                histFilter.dateTo = $hfDateTo.value;
                historyPage = 1;
                loadDated();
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
                loadDated();
            });
        }
    }

    // API nhỏ cho pr_catalog.js (Thêm/Gỡ DS đề nghị): tra 1 dòng, đổi cờ "đã thêm vào DS", hoặc thay cả danh sách.
    window.CtHistory = {
        getRow: rowOf,
        setPrItem: function (id, itemId) {
            const ds = copiesOf(id);
            ds.forEach(r => { r.pr_item_id = +itemId || 0; });
            if (ds.length) renderHistoryPage();
        },
        replace: setHistory
    };

    // ---------- Cổng cho bản điện thoại (cash_transactions_mobile.js) ----------
    // Bản điện thoại chỉ vẽ màn và hỏi lại: phiếu vẫn nằm trong form này, đọc số và gửi lệnh vẫn bằng các hàm ở trên.
    // Hàm nào gọi máy chủ thì trả Promise, mất mạng thì ném lỗi; máy chủ từ chối thì trả { success: false, message } như lệnh gốc.
    const nhanLichSu = list => { if (Array.isArray(list)) setHistory(list); };
    const coHistory = res => { nhanLichSu(res && res.history); return res; };
    window.CT_CORE = {
        canEdit: CFG.canEdit !== false,
        history: () => history,                 // 100 phiếu gần nhất
        covers: covers,                         // (from, to) → 100 phiếu đó đã đủ cho khoảng ngày này chưa
        between: between,                       // (from, to) → Promise<{ rows, total }> hỏi thẳng máy chủ
        version: () => version,                 // đổi số thì danh sách đã lấy bằng between không còn mới
        /** Lấy lại 100 phiếu gần nhất. */
        reload: () => fetch(CFG.baseUrl + 'get_history').then(r => r.json()).then(res => { nhanLichSu(res.data); return history; }),

        /* ----- Phiếu trong form ----- */
        form: readForm,
        check: validateForm,                    // '' = đủ
        editing: () => editingId,
        now: nowLocalValue,                     // 'YYYY-MM-DDTHH:MM:SS'
        setDateTime(v) { $dateTime.value = v; },
        /** o = { description, transaction_type, account_name, account_number, amount }, chỉ những ô cần đổi. */
        set(o) {
            if ('description' in o) $desc.value = o.description;
            if ('transaction_type' in o) $type.value = o.transaction_type;
            if ('account_name' in o) { $account.value = o.account_name; syncAccountNumberVisibility(); }
            if ('account_number' in o) $accNum.value = o.account_number;
            if ('amount' in o) $amount.value = formatMoneyPlain(o.amount);
        },
        /** Form trống để ghi phiếu mới. */
        newForm: closeEdit,
        /** Trả form về cho bản máy tính: trống, có bút toán gợi ý như lúc mở trang. */
        release: exitEditMode,

        /* ----- Bút toán ----- */
        setJournal: setJournal,
        suggestJournal: suggestJournal,
        /** Các nghiệp vụ đã dùng cho loại và tài khoản đang chọn, mới dùng trước. */
        jobNames: () => postForm('journal_name_options', { transaction_type: $type.value, account_name: $account.value }).then(res => res.data || []),
        /** Giá trị bút toán đầu lấy theo số tiền của phiếu. Cụm chưa có tài khoản thì để trống: máy chủ cũng không ghi cụm đó. */
        followAmount() {
            const el = firstJeAmountEl(), khoi = el.closest('.je-block');
            const co = ['.je-debit', '.je-credit'].some(s => khoi.querySelector(s).value.trim() !== '');
            el.value = co ? formatMoneyPlain(parseMoney($amount.value)) : '';
        },
        journalOf: id => postForm('journal_entries', { id }).then(res => res.data || []),

        /* ----- Ghi, sửa, xóa ----- */
        record: () => postForm('record', Object.assign(readForm(), jePayload())).then(coHistory),
        /** Mở phiếu cũ ra sửa: lấy phiếu và bút toán đang có trên máy chủ, đủ cả hai mới đổ vào form. */
        openEdit(id) {
            const luot = ++jeSeq;
            return Promise.all([postForm('get_transaction', { id }), postForm('journal_entries', { id })]).then(([a, b]) => {
                if (!a.success || luot !== jeSeq) return a;
                fillEdit(a.data);
                recorded.entries = b.data || [];
                setJournal(b.data);
                return a;
            });
        },
        update: () => postForm('edit', Object.assign({ id: editingId }, readForm(), jePayload())).then(coHistory),
        remove: id => postForm('delete', { id }).then(coHistory),

        /* ----- Ảnh đính kèm ----- */
        takePhotos: () => (window.CtPhotos ? window.CtPhotos.take() : []),
        photosOf: id => postForm('photos_list', { cash_id: id }),
        uploadPhoto(id, f) {
            const fd = new FormData();
            fd.append('cash_id', id);
            fd.append('files[]', f, f.name);
            return fetch(CFG.baseUrl + 'photos_upload', { method: 'POST', body: fd }).then(r => r.json()).then(coHistory);
        },
        removePhoto: (id, f) => postForm('photos_delete', { cash_id: id, src: f.src, id: f.id }).then(coHistory),

        /* ----- Sổ nhà cung cấp chi phí ----- */
        suppliers: () => postForm('exp_suppliers', {}),
        saveSupplier: (id, name, short) => postForm('exp_supplier_save', { id, name, short_name: short }),
        removeSupplier: id => postForm('exp_supplier_delete', { id })
    };

    function init() {
        $dateTime.value = nowLocalValue();
        syncAccountNumberVisibility();
        setupHistoryFilter();
        renderHistoryPage();
    }

    init();
    // window.JE được khởi tạo trong DOMContentLoaded của journal_entry.js (nạp trước file này)
    // → prefill bút toán theo Phân loại + Tài khoản hiện tại sau khi JE sẵn sàng.
    document.addEventListener('DOMContentLoaded', applyRecentJournal);
})();
