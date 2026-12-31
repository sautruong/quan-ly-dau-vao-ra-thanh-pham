/* =====================================================================
 *  BÚT TOÁN KẾ TOÁN — BẢN ĐIỆN THOẠI (≤ 768px), dùng chung cho mọi màn có khối "Bút toán kế toán"  —  window.JEM
 *  ---------------------------------------------------------------------
 *  Không giữ số liệu riêng: đọc và ghi thẳng vào khối bút toán của bản máy tính ([data-je-multi], journal_entry.js). Nhờ vậy nút Ghi của màn
 *  gửi đi đúng những gì đang hiện ở đây, và việc tự lưu mẫu định khoản vẫn do journal_entry.js lo như khi gõ trên máy tính.
 *  Nạp sau journal_entry.js và mobile_app.js, trước tệp …_mobile.js của màn.
 *
 *    JEM.doc()                        → [{ el, dg, mo, no, noTen, co, coTen, gt }] mọi cụm đang có, kể cả cụm trống
 *    JEM.khoi(viec)                   → HTML khối "Bút toán" của màn Kiểm lại. Bấm "Sửa hoặc thêm bút toán" thì chạy việc data-do="viec"
 *    JEM.mo({ nhac, tuDong, xong, nghiepVu })     mở màn Bút toán. nhac: lời nhắc cuối màn · xong(): vừa bấm Xong và có chỗ đổi · tuDong(): người
 *                                     dùng xóa trắng giá trị của bút toán đầu, màn cho giá trị đó chạy lại theo tổng · nghiepVu(bút toán) →
 *                                     Promise<{ dg, mo, no, noTen, co, coTen } | 'moi' | null>: màn tự cho chọn nghiệp vụ khi bấm dòng Diễn
 *                                     giải; 'moi' = mở khung gõ tay như khi không truyền
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, CFG = window.JE_CONFIG, KHOI = document.querySelector('[data-je-multi] .je-list');
    if (!N || !CFG || !KHOI) return;

    const { e, tien, ic, goIc, btn, mini, foot, sec, row, line, box, add, fld, field } = N;
    const O_BT = { dg: '.je-transaction-name', mo: '.je-description', no: '.je-debit', noTen: '.je-debit-name', co: '.je-credit', coTen: '.je-credit-name' };
    const coGi = b => !!(b.dg || b.no || b.co || b.gt);

    /* ---------- Đọc / ghi khối bút toán của trang ---------- */
    function doc() {
        return [...KHOI.querySelectorAll('.je-block')].map(el => {
            const b = { el, gt: window.JE.parseAmt(el.querySelector('.je-amount').value) };
            Object.keys(O_BT).forEach(k => { b[k] = el.querySelector(O_BT[k]).value.trim(); });
            return b;
        });
    }
    function ghi(ds, bo) {
        bo.forEach(el => el.querySelector('.btn-remove-je').click());
        ds.forEach(b => {
            const el = b.el || window.JE.addBlock();
            const doi = Object.keys(O_BT).filter(k => el.querySelector(O_BT[k]).value.trim() !== b[k]);
            doi.forEach(k => { el.querySelector(O_BT[k]).value = b[k]; });
            // Phát 'input' để khối bút toán tự lưu mẫu như khi gõ trên máy tính. Gõ giá trị thì từ đó thôi chạy theo tổng.
            const am = el.querySelector('.je-amount');
            if (b.gtTay) am.value = b.gt ? b.gt.toLocaleString('en-US') : '';
            // Có tên mà hết cả Nợ lẫn Có (phiếu này không cần bút toán) thì đừng phát: khối bút toán sẽ lưu mẫu trống, mất tài khoản của mẫu cũ.
            if ((b.gtTay || doi.length) && (b.no || b.co || !b.dg)) (b.gtTay ? am : el.querySelector('.je-debit')).dispatchEvent(new Event('input', { bubbles: true }));
            if (b.dg && doi.length) mau = null;         // mẫu vừa đổi: lần sau hỏi lại máy chủ
        });
    }

    /* ---------- Mẫu định khoản đã lưu của màn này ---------- */
    let mau = null, daHoi = false;
    const tenTk = new Map();        // số hiệu → tên tài khoản, lấy từ các mẫu
    function layMau() {
        if (mau) return Promise.resolve(mau);
        daHoi = true;
        return fetch((CFG.ajaxBase || '?mod=accounting&controllers=accounting&action=') + 'list_names&transaction_group=' + encodeURIComponent(CFG.transactionGroup), { credentials: 'same-origin' })
            .then(r => r.json()).then(j => {
                mau = (j && j.data) || [];
                mau.forEach(m => ['debit', 'credit'].forEach(x => { const a = (m.entries || {})[x]; if (a && a.account_code) tenTk.set(a.account_code, a.account_name || tenTk.get(a.account_code) || ''); }));
                return mau;
            }, () => []);
    }

    /** "152 · Nguyên liệu, vật liệu". Bút toán đọc lại từ phiếu cũ chỉ có số hiệu thì lấy tên trong các mẫu. */
    const tk = (ma, t) => [e(ma), e(t || tenTk.get(ma))].filter(Boolean).join(' · ') || '<span class="or">chưa nhập</span>';

    function khoi(viec) {
        if (!daHoi) layMau().then(N.refresh);
        const ds = doc().filter(coGi), co = ds.filter(b => b.gt > 0), trong = ds.length - co.length;
        const cuoi = (trong ? `<p class="hint">${co.length ? `Còn ${trong} bút toán` : 'Bút toán'} chưa có giá trị nên không ghi.</p>` : co.length ? '' : '<p class="hint">Chưa có bút toán nào.</p>') + add('Sửa hoặc thêm bút toán', 'pen', viec);
        return (co.length ? co : [null]).map((b, i) => sec(co.length > 1 ? `Bút toán ${i + 1}` : 'Bút toán',
            (b ? row('Nợ', tk(b.no, b.noTen)) + row('Có', tk(b.co, b.coTen)) + row('Giá trị', tien(b.gt)) : '') + (i >= co.length - 1 ? cuoi : ''))).join('');
    }

    /* ---------- Màn Bút toán ---------- */
    function mo(o) {
        o = o || {};
        const ds = doc(), bo = [];
        let dirty = false;
        const chua = f => { f(); dirty = true; };
        const L0 = N.open({
            title: 'Bút toán', x: true,
            dirty: () => dirty,
            body: () => ds.map((b, i) => sec(`Bút toán ${i + 1}`,
                row('Diễn giải', e(b.dg) || (coGi(b) ? '<span class="l">không bắt buộc</span>' : '<span class="or">chưa nhập</span>'), { i: 'go', do: 'dg', id: i })
                + row('Nợ', tk(b.no, b.noTen), { i: 'go', do: 'no', id: i }) + row('Có', tk(b.co, b.coTen), { i: 'go', do: 'co', id: i })
                + `<div class="row"><span class="l">Giá trị</span>${fld('gt' + i, b.gt || '', 'tien', { nhan: 'Giá trị bút toán ' + (i + 1) })}</div>`
                + field('Mô tả', 'mo' + i, b.mo, 'vanban', { dong: 2, ph: 'Không bắt buộc…' }), i ? mini('Bỏ', 'bin', { do: 'bo', id: i }) : '')).join('')
                + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm bút toán</button>` + (o.nhac ? box('g', o.nhac) : ''),
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Xong', 'pri', 'ok', 'xong')),
            input: (f, x) => {
                const b = ds[Number(f.slice(2))];
                chua(() => { if (f.slice(0, 2) === 'mo') b.mo = x.value; else { b.gt = Number(x.value.replace(/\D/g, '')) || 0; b.gtTay = true; } });
            },
            on: {
                them: (id, L) => { chua(() => ds.push({ el: null, dg: '', mo: '', no: '', noTen: '', co: '', coTen: '', gt: 0 })); L.refresh(); },
                bo: (i, L) => { chua(() => { const b = ds.splice(Number(i), 1)[0]; if (b.el) bo.push(b.el); }); L.refresh(); N.motCham(); },
                dg: async (i, L) => {
                    const v = o.nghiepVu ? await o.nghiepVu(ds[i]) : 'moi';
                    if (!v || (v === 'moi' && !await suaDienGiai(ds[i]))) return;
                    if (v !== 'moi') Object.assign(ds[i], v);
                    chua(() => L.refresh());
                },
                no: async (i, L) => { if (await suaTaiKhoan(ds[i], 'no', 'Tài khoản Nợ')) chua(() => L.refresh()); },
                co: async (i, L) => { if (await suaTaiKhoan(ds[i], 'co', 'Tài khoản Có')) chua(() => L.refresh()); },
                xong: (id, L) => {
                    if (dirty) {
                        ghi(ds, bo);
                        if (o.tuDong && ds[0] && ds[0].gtTay && !ds[0].gt) o.tuDong();
                        if (o.xong) o.xong();
                    }
                    dirty = false;
                    L.close();
                    N.refresh();
                }
            }
        });
        const coTen = tenTk.size;
        layMau().then(() => { if (tenTk.size !== coTen && !dirty && N.layers.indexOf(L0) >= 0) L0.refresh(); });       // tên tài khoản vừa tải về
    }

    /** Mở khung nhập nhỏ, trả true nếu đã đổi. */
    const hoiO = man => new Promise(xong => { let kq = false; N.sheet(Object.assign(man(L => { kq = true; L.close(); }), { leave: () => xong(kq) })); });
    async function suaDienGiai(b) {
        const ds = await layMau();
        return hoiO(chot => ({
            title: 'Diễn giải',
            body: () => field('Diễn giải nghiệp vụ', 'dg', b.dg, 'vanban', { dong: 2 }) + (ds.length ? '<p class="hint">Hoặc chọn mẫu đã lưu:</p>' : '') + ds.map((m, i) => line(e(m.transaction_name), e(m.description), goIc, { do: 'mau', id: i })).join(''),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Xong', 'pri', 'ok', 'xong'),
            on: {
                mau: (i, L) => {
                    const m = ds[i], d = (m.entries || {}).debit || {}, c = (m.entries || {}).credit || {};
                    Object.assign(b, { dg: m.transaction_name, mo: m.description || '', no: d.account_code || '', noTen: d.account_name || '', co: c.account_code || '', coTen: c.account_name || '' });
                    chot(L);
                },
                xong: (id, L) => { const v = L.val('dg').replace(/\s*\n\s*/g, ' '); if (v === b.dg) { L.close(); return; } b.dg = v; chot(L); }
            }
        }));
    }
    async function suaTaiKhoan(b, k, tieuDe) {
        await layMau();             // tài khoản đã dùng trong các mẫu: chọn cho nhanh
        return hoiO(chot => ({
            title: tieuDe,
            body: () => field('Số hiệu', 'ma', b[k], 'ma', { max: 10 }) + field('Tên tài khoản', 'ten', b[k + 'Ten'] || tenTk.get(b[k]) || '', 'chu')
                + (tenTk.size ? '<p class="hint">Hoặc chọn tài khoản đã dùng:</p>' : '') + [...tenTk].map(([ma, t]) => line(tk(ma, t), '', goIc, { do: 'chon', id: ma })).join(''),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Xong', 'pri', 'ok', 'xong'),
            on: {
                chon: (ma, L) => { b[k] = ma; b[k + 'Ten'] = tenTk.get(ma); chot(L); },
                xong: (id, L) => { const ma = L.val('ma'), t = L.val('ten'); if (ma === b[k] && t === (b[k + 'Ten'] || tenTk.get(ma) || '')) { L.close(); return; } b[k] = ma; b[k + 'Ten'] = t; chot(L); }
            }
        }));
    }

    window.JEM = { doc, khoi, mo };
})();
