/* =====================================================================
 *  NHẬP THU CHI — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, lịch, khung trượt: NVM     (public/js/shared/mobile_app.js)
 *    · Đọc số, ghi, sửa, xóa, gửi ảnh:     CT_CORE (cash_transactions.js) — đúng những hàm bản máy tính đang dùng.
 *    · Danh sách đề nghị mua đồ: PR (pr_common.js) · bút toán: JEM · giữ phiếu nhập dở trên điện thoại: NVNhap · ngày giờ, bộ lọc, ảnh chờ gửi: NVPhieu
 *  Phiếu đang nhập nằm ngay trong form của bản máy tính (đang ẩn). Gõ tới đâu ghi vào đó tới đó, và cất thêm một bản trên điện thoại: luu().
 *
 *  Màn đầu → Ghi khoản chi, khoản thu → Kiểm lại trước khi ghi → Kết quả
 *          → Lịch sử thu chi → Phiếu đã ghi → Sửa · Xóa · Ảnh đính kèm · Thêm vào danh sách đề nghị
 *          → Danh sách đề nghị mua đồ · Nhà cung cấp chi phí
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.CT_CORE, J = window.JEM, P = window.NVPhieu, R = window.PR;
    if (!N || !C || !J || !P || !R || !window.NVNhap) return;

    const { e, nf, tien, norm, ngayVN, homNay, ic, goIc, btn, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, fld, field, paging } = N;
    const { thu, ngayGon, nr, con } = P;
    const suaDuoc = C.canEdit;                  // chỉ có quyền xem thì ẩn hết nút ghi
    const NGUOI = (window.CT_DATA || {}).userId;

    N.css(`.oto{position:relative;display:block}.oto i{position:absolute;right:14px;bottom:0;line-height:58px;font-style:normal;font-size:20px;font-weight:700;color:var(--tien);pointer-events:none}.oto .fld{height:58px;padding:0 38px 0 14px;font-size:26px;font-weight:800;text-align:right}
.vua{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}.vua button{height:44px;max-width:100%;padding:0 14px;border:1px solid var(--vien2);border-radius:99px;background:var(--the);font-weight:600;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vua .on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}
.cot{display:flex;flex-direction:column;gap:8px}.dem{display:block;margin-top:5px;text-align:right}.dem:empty{display:none}.sl{display:inline-flex;align-items:center;gap:3px;vertical-align:-3px;margin-left:8px;color:var(--lachu);font-weight:600}
.th{width:44px;height:44px;flex:none;border-radius:9px;overflow:hidden;background:var(--xam);color:var(--mo);display:flex;align-items:center;justify-content:center}.th img{width:100%;height:100%;object-fit:cover;display:block}.nutsua{width:44px;height:44px;margin:-12px -10px -12px 0;flex:none;display:flex;align-items:center;justify-content:center;color:var(--lachu);align-self:center}
.phieu .o4 .bo{display:none}.hong>span{background:var(--y1);color:var(--cam)}.den .fb:has(>:nth-child(4)){flex-wrap:wrap}.den .fb:has(>:nth-child(4)) .btn{flex:1 1 40%}.cogo .btn[data-do=nut][data-id="0"]{border-color:#F87171;color:#FCA5A5}`);

    /* ---------- Chữ ---------- */
    const TK = { TM: 'Tiền mặt', TG: 'Tiền gửi' }, TU = { Chi: 'Chi từ', Thu: 'Thu vào' };
    const khoan = f => 'khoản ' + f.transaction_type.toLowerCase();                 // 'khoản chi'
    const nhanKhoan = f => chip(f.transaction_type === 'Thu' ? 'Khoản thu' : 'Khoản chi', f.transaction_type === 'Thu' ? 'g' : 'y');
    const coDau = b => (b.transaction_type === 'Thu' ? `<b class="gr">+${tien(b.amount)}</b>` : `<b class="money">−${tien(b.amount)}</b>`);
    const theTong = f => `<section class="sec sum">${nhanKhoan(f)}<b class="big ${f.transaction_type === 'Thu' ? 'gr' : 'money'}" style="margin-top:8px">${tien(f.amount)}</b><small>${e(f.description)}</small></section>`;
    const dongTu = f => row(TU[f.transaction_type], TK[f.account_name] + (f.account_number ? `<small>${e(f.account_number)}</small>` : ''));
    const noCo = b => `Nợ ${e(b.no) || '…'} · Có ${e(b.co) || '…'}`;
    /** Hai nút chọn một: ds = [[mã, chữ]]. */
    const chonMot = (viec, ds, on) => `<div class="dvs" role="group">${ds.map(([id, t]) => `<button type="button"${id === on ? ' class="on" aria-pressed="true"' : ''} data-do="${viec}" data-id="${id}">${t}</button>`).join('')}</div>`;

    /* ---------- Phiếu trong lịch sử ---------- */
    const ngayCua = b => String(b.created_at).slice(0, 10);
    const gioCua = b => String(b.created_at).slice(11, 16);
    const timPhieu = id => window.CtHistory.getRow(id);
    /** Hai phiếu cùng nội dung, chưa kể ngày giờ. */
    const giong = (b, f) => ['transaction_type', 'account_name', 'description'].every(k => b[k] === f[k]) && String(b.account_number || '') === f.account_number && Number(b.amount) === f.amount;
    const chuTim = new WeakMap();               // phiếu → chữ để tìm: diễn giải, số tài khoản, số tiền viết đủ kiểu
    const chuCua = b => { if (!chuTim.has(b)) chuTim.set(b, norm([b.description, b.account_number, b.amount, nf(b.amount, 0), Number(b.amount).toLocaleString('en-US')].join(' | '))); return chuTim.get(b); };
    /** Chưa chọn khoảng ngày thì chỉ tìm trong 100 phiếu gần nhất: nói rõ, kẻo tưởng phiếu cũ không có. */
    const nhacTam = () => { const ds = C.history(); return ds.length < 100 ? '' : `Đang tìm trong 100 phiếu gần nhất (từ ${ngayVN(ngayCua(ds[ds.length - 1]))}). Lọc theo ngày thì tìm được phiếu cũ hơn.`; };

    /* =================================================================
     *  PHIẾU ĐANG NHẬP: giữ trên điện thoại tới khi ghi xong
     * ================================================================= */
    const kho = window.NVNhap.mo('nhap-thu-chi', NGUOI);
    let nhap = suaDuoc ? kho.doc() : null;      // bản cất gần nhất của phiếu chưa ghi
    /** Phiếu đang nằm trong form: { sua: phiếu cũ đang sửa hoặc null · ngay: 'YYYY-MM-DDTHH:MM:SS', '' = lấy giờ lúc bấm Ghi · anh: cụm ảnh (phiếu mới)
     *  · treo: nội dung lần bấm Ghi bị mất kết nối · goc: nội dung lúc mở (khi sửa) · ve(): vẽ lại màn nhập
     *  · bt: Promise đang lấy bút toán gợi ý, btHong: chưa lấy được · btTay: bút toán đã sửa tay · theo: giá trị bút toán đầu chạy theo số tiền } */
    let S = null;
    let tam = null;                             // phiếu mới đang nhập dở, tạm nhường form cho phiếu cũ mở ra sửa
    let daNhacCat = false;

    function cumAnh() {
        const k = N.attach({
            max: 30, title: 'Ảnh đính kèm',
            changed: () => {
                if (!S || S.anh !== k) return;
                if (!k.busy) { kho.anh.ghi(k.files()).then(ok => { if (!ok) nhacCat(); }); luu(); }
                if (S.ve) S.ve();
                N.refresh();
            }
        });
        return k;
    }
    const phien = sua => ({ sua: sua || null, ngay: '', anh: sua ? null : cumAnh(), treo: null, goc: '', ve: null, bt: null, btHong: false, btTay: false, theo: true });

    /** Nội dung phiếu (trừ ảnh) viết thành một chuỗi: so hai lúc xem có gì đổi không. */
    const chup = () => { const f = C.form(); if (!S.sua) f.created_at = S.ngay; return JSON.stringify([f, window.JE.collectEntries()]); };
    const trong = () => { const f = C.form(); return !f.description && !f.amount && !f.account_number && !S.anh.files().length && !S.anh.busy; };
    function nhacCat() {
        if (daNhacCat) return;
        daNhacCat = true;
        N.toast('Điện thoại này không cho giữ phiếu nhập dở. Ghi xong rồi hãy đóng trang.', 'r');
    }
    /** Cất phiếu mới đang nhập. Đang sửa phiếu cũ thì không cất. */
    function luu() {
        if (!S || S.sua) return;
        const f = C.form();
        nhap = trong() ? null : {
            loai: f.transaction_type, tk: f.account_name, so: f.account_number, tien: f.amount, dg: f.description, ngay: S.ngay, anh: S.anh.files().length,
            treo: S.treo, luc: homNay(), je: window.JE.collectEntries(), theo: S.theo, btTay: S.btTay
        };
        if (!kho.ghi(nhap) && nhap) nhacCat();
    }
    const doi = () => { luu(); if (S && S.ve) S.ve(); N.refresh(); };
    function xoaKho() {
        nhap = null;
        kho.ghi(null);
        kho.anh.ghi([]);
        if (tam) { tam.anh.close(); tam = null; }
    }
    /** Trả form về trống, bỏ phiếu đang nằm trong đó. */
    function dongPhieu() {
        const s = S;
        S = null;
        C.release();
        if (s && !s.sua) { s.anh.close(); xoaKho(); }
        N.refresh();
    }

    /** Điền sẵn bút toán gợi ý cho loại và tài khoản đang chọn. */
    function napGoiY(s) {
        const kieu = () => { const f = C.form(); return f.transaction_type + f.account_name; }, k = kieu();
        const dung = () => S === s && !s.btTay && kieu() === k;
        C.setJournal([]);
        Object.assign(s, { btHong: false, btTay: false, theo: true });
        s.bt = C.suggestJournal().then(ds => {
            if (!dung()) return;
            C.setJournal(ds);
            C.followAmount();
            luu();
        }).catch(() => { if (dung()) s.btHong = true; });
    }
    /** Sau khi nạp hoặc sửa bút toán: giá trị đầu còn trống hoặc đang bằng số tiền thì cho chạy theo số tiền tiếp. */
    function datTheo(s) {
        const d = J.doc()[0];
        s.theo = !d.gt || d.gt === C.form().amount;
        if (s.theo) C.followAmount();
    }

    function phieuMoi(loai) {
        C.newForm();
        S = phien();
        C.set({ transaction_type: loai });
        napGoiY(S);
        moForm();
    }
    /** Mở lại phiếu đang nhập dở. */
    async function phieuDo() {
        if (S && !S.sua) { moForm(); return; }          // vẫn còn nguyên trong form
        const d = nhap, tep = tam ? tam.anh.files() : d.anh ? await kho.anh.doc() : [];
        if (tam) { tam.anh.close(); tam = null; }
        C.newForm();
        const s = S = phien();
        C.set({ transaction_type: d.loai, account_name: d.tk, account_number: d.so, amount: d.tien, description: d.dg });
        s.ngay = d.ngay || '';
        if (s.ngay) C.setDateTime(s.ngay);
        s.treo = d.treo || null;
        s.anh.ds = tep.map(f => ({ file: f, url: URL.createObjectURL(f), name: f.name }));
        if (d.btTay || d.je.length) { C.setJournal(d.je); s.theo = d.theo; s.btTay = d.btTay; } else napGoiY(s);
        moForm();
        if (d.anh > tep.length) N.toast('Điện thoại không giữ được ảnh của phiếu này, chụp lại giúp.', 'r');
        if (!s.treo) return;
        try {                                           // lần bấm Ghi trước mất câu trả lời: hỏi luôn máy chủ xem đã vào sổ chưa
            const b = await timTreo(s.treo);
            if (b && S === s) xongPhieu(s, b, true);
        } catch (err) { /* vẫn chưa có mạng: bấm Ghi thì hỏi lại */ }
    }
    async function nhapPhieu(loai) {
        if (!nhap) { phieuMoi(loai); return; }
        const v = await P.hoiDo(moTaNhap());
        if (v === 'tiep') await phieuDo();
        if (v === 'bo') { if (S && !S.sua) dongPhieu(); else xoaKho(); phieuMoi(loai); }
    }
    const moTaNhap = () => [nhap.loai, nhap.tien ? tien(nhap.tien) : '', e(nhap.dg), nhap.anh ? nhap.anh + ' ảnh' : '', nhap.luc !== homNay() ? 'để từ ' + ngayGon(nhap.luc) : ''].filter(Boolean).join(' · ');

    /* ---------- Ảnh chờ gửi: phiếu ghi xong mới gửi, từng tấm một ---------- */
    const hang = P.anhCho({ man: 'nhap-thu-chi-anh', nguoi: NGUOI, ten: 'Ảnh đính kèm', gui: C.uploadPhoto });
    /** Dựng lại cụm ảnh k của phiếu id: ảnh đã ở máy chủ ds đứng trước, ảnh còn nằm trên điện thoại này đứng sau. */
    function xepAnh(k, id, ds) {
        const cho = hang.ds(id).map(a => a.f), cu = k.ds.filter(m => m.file), nhan = hang.dang() ? 'Đang gửi' : 'Chưa gửi';
        cu.forEach(m => { if (cho.indexOf(m.file) < 0) URL.revokeObjectURL(m.url); });
        k.ds = ds.concat(cho.map(f => Object.assign(cu.find(m => m.file === f) || { file: f, url: URL.createObjectURL(f), name: f.name }, { nhan })));
    }

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    const manDau = {
        title: 'Nhập thu chi',
        live: true,
        body: () => (suaDuoc ? sec('Nhập liệu', menu('minus', 'Ghi khoản chi', 'Tiền mặt hoặc tiền gửi', { do: 'moi', id: 'Chi', c: 'co' }) + menu('plus', 'Ghi khoản thu', 'Tiền mặt hoặc tiền gửi', { do: 'moi', id: 'Thu', c: 'cg' })
                + (nhap ? menu('clock', 'Phiếu đang nhập dở', moTaNhap(), { do: 'do', n: 1, red: 1, c: 'co' }) : '') + hang.menu('anhcho')) : '')
            + sec('Xem', searchIn('Tìm phiếu theo diễn giải…', 'tim') + menu('hist', 'Lịch sử thu chi', C.history().length < 100 ? C.history().length + ' phiếu' : '100 phiếu gần nhất', { do: 'lichsu', c: 'cb' }))
            + sec('Danh sách', menu('note', 'Danh sách đề nghị mua đồ', 'Món hay mua, để chọn khi đề nghị', { do: 'denghi' }) + menu('user', 'Nhà cung cấp chi phí', 'Sổ riêng, khác nhà cung cấp mua hàng', { do: 'ncc' }))
            + (suaDuoc ? '' : box('g', 'Bạn có quyền xem màn này, chưa có quyền ghi hoặc sửa.')),
        foot: () => foot(suaDuoc ? btn('Ghi thu', 'out', 'plus', { do: 'moi', id: 'Thu' }) + btn('Ghi chi', 'pri', 'minus', { do: 'moi', id: 'Chi' }) : btn('Lịch sử thu chi', 'pri', 'hist', 'lichsu')),
        on: {
            moi: loai => nhapPhieu(loai),
            do: () => phieuDo(),
            anhcho: () => hang.mo(),
            tim: id => moLichSu({ noi: id === 'noi', focus: true }),
            lichsu: () => moLichSu(),
            denghi: () => moDeNghi(),
            ncc: () => moNcc()
        }
    };

    /* =================================================================
     *  NHẬP MỘT KHOẢN (ghi mới và sửa phiếu cũ dùng chung)
     * ================================================================= */
    function hoiThoat() {
        const f = C.form(), n = S.anh.files().length;
        return P.hoiGiu({
            dong: row(f.transaction_type === 'Thu' ? 'Khoản thu' : 'Khoản chi', f.amount ? tien(f.amount) : 'Chưa nhập số tiền', { m: f.amount > 0 }) + row('Diễn giải', e(f.description) || 'Chưa ghi') + (n ? row('Ảnh đính kèm', n + ' ảnh') : ''),
            chua: 'chưa vào sổ', giu: !daNhacCat, luu, bo: dongPhieu
        });
    }
    /** Chỗ còn thiếu nên chưa ghi được: báo rồi đưa con trỏ tới đúng ô. Trả true nếu còn thiếu. */
    function thieu(L) {
        const f = C.form();
        const o = !f.amount ? ['tien', 'Nhập số tiền trước đã.'] : !f.description ? ['dg', 'Ghi diễn giải trước đã.'] : f.account_name === 'TG' && !f.account_number ? ['so', 'Tiền gửi thì ghi thêm số tài khoản.'] : null;
        if (!o) return false;
        N.toast(o[1], 'r');
        L.$(`[data-f="${o[0]}"]`).focus();
        return true;
    }
    /** Lời nhắc khi bút toán chưa khớp phiếu. Tiền mặt là tài khoản 111, tiền gửi là 112: khoản chi ghi bên Có, khoản thu ghi bên Nợ. */
    function nhacBt() {
        const f = C.form(), ds = J.doc().filter(b => b.gt > 0 && (b.no || b.co));
        if (!ds.length || !f.amount) return '';
        const ve = f.transaction_type === 'Thu' ? 'no' : 'co', ten = ve === 'no' ? 'Nợ' : 'Có', ma = f.account_name === 'TG' ? '112' : '111';
        const quy = ds.filter(b => b[ve].indexOf(ma) === 0), cong = quy.reduce((a, b) => a + b.gt, 0);
        if (!quy.length) return box('y', `Khoản ${f.transaction_type.toLowerCase()} ${TK[f.account_name].toLowerCase()} thường ghi ${ten} ${ma}. Bút toán này đang ghi ${ten} ${e(ds[0][ve]) || 'trống'}, xem lại giúp.`);
        return cong === f.amount ? '' : box('y', `Bút toán ghi ${ten} ${ma} tổng cộng ${tien(cong)}, khác số tiền của phiếu là ${tien(f.amount)}.`);
    }
    const moButToan = s => J.mo({
        nhac: 'Bấm Diễn giải để chọn nghiệp vụ đã dùng. Giá trị tự chạy theo số tiền cho tới khi bạn sửa tay.',
        tuDong: () => C.followAmount(), xong: () => { s.btTay = true; datTheo(s); doi(); }, nghiepVu: chonNghiepVu
    });
    /** Các nghiệp vụ đã dùng cho đúng loại và tài khoản này. 'moi' = gõ tay. */
    async function chonNghiepVu() {
        const f = C.form(), ds = await C.jobNames().catch(() => []);
        if (!ds.length) return 'moi';
        const v = await N.choose({
            title: 'Chọn nghiệp vụ', ph: 'Tìm nghiệp vụ…', focus: false, items: ds, nhom: `Đã dùng cho ${khoan(f)}, ${TK[f.account_name].toLowerCase()}`,
            text: x => [x.transaction_name, x.debit, x.credit].join(' '), line: (x, o) => line(e(x.transaction_name), noCo({ no: x.debit, co: x.credit }), goIc, o), empty: 'Không có nghiệp vụ nào khớp',
            note: 'Chọn xong máy điền luôn tài khoản Nợ và Có. Giá trị giữ nguyên.', foot: () => foot(btn('Nhập nghiệp vụ mới', 'out', 'plus', 'xong')), done: () => 'moi'
        });
        return v && v !== 'moi' ? { dg: v.transaction_name, mo: v.description || '', no: v.debit, noTen: v.debit_name || '', co: v.credit, coTen: v.credit_name || '' } : v;
    }

    function moForm() {
        const s = S, sua = s.sua;
        const so = [...new Set(C.history().filter(b => b.account_name === 'TG' && b.account_number).map(b => b.account_number))].slice(0, 6);        // số tài khoản vừa dùng
        const vua = f => so.map(x => `<button type="button"${x === f.account_number ? ' class="on" aria-pressed="true"' : ''} data-do="so" data-id="${e(x)}">${e(x)}</button>`).join('');
        const dem = f => (f.description.length > 200 ? `${f.description.length}/255 chữ` : '');
        const khoiBt = () => {
            const ds = J.doc().filter(b => b.dg || b.no || b.co || b.gt);
            return sec('Bút toán' + (ds.length ? ' · ' + ds.length : ''), ds.map(b => line(e(b.dg) || 'Chưa có diễn giải', noCo(b), nr(b.gt ? tien(b.gt) : 'chưa có giá trị') + goIc, { do: 'buttoan' })).join('') || add('Thêm bút toán', 'plus', 'buttoan')) + nhacBt();
        };
        const chan = f => (f.amount === Number(sua.amount) ? tong('Số tiền', f.amount) : tong('Đổi thành', f.amount, 'Phiếu đang ghi ' + tien(sua.amount)));
        const kieu = async o => {
            const f = C.form();
            if (Object.keys(o).every(k => f[k] === o[k])) return;
            if (!sua && s.btTay && !await N.ask({ title: 'Lấy bút toán gợi ý khác?', text: 'Đổi chỗ này thì bút toán bạn vừa sửa tay được thay bằng bút toán gợi ý.', ok: 'Đổi', cancel: 'Giữ nguyên' })) return;
            C.set(o);
            if (!sua) napGoiY(s);
            doi();
        };
        const L0 = N.open({
            title: () => (sua ? `Sửa phiếu ${ngayVN(ngayCua(sua))}` : 'Ghi ' + khoan(C.form())), x: true, focus: sua || C.form().amount ? '' : 'tien',
            dirty: () => (S !== s ? false : !sua ? (trong() ? false : { hoi: hoiThoat })
                : chup() !== s.goc && { title: 'Hủy sửa phiếu?', text: 'Những chỗ vừa sửa chưa lưu vào phiếu này sẽ mất.', ok: 'Hủy sửa', cancel: 'Sửa tiếp' }),
            leave: () => { if (S === s && (sua || trong())) dongPhieu(); else N.refresh(); },
            body: () => {
                const f = C.form(), luc = s.ngay || C.now();
                return (s.treo ? box('y', 'Lần bấm Ghi trước bị mất kết nối, chưa rõ đã vào sổ chưa. Cứ bấm lại: máy tự kiểm tra, không ghi trùng.') : '')
                    + sec('', `<div class="ta" style="padding-top:5px">${chonMot('loai', [['Chi', 'Khoản chi'], ['Thu', 'Khoản thu']], f.transaction_type)}</div>`
                        + `<label class="ta"><span class="l">Số tiền</span><span class="oto">${fld('tien', f.amount || '', 'tien', { trai: 1, nhan: 'Số tiền' })}<i>₫</i></span></label>`
                        + field(`Diễn giải<small class="dem" data-p="dem">${dem(f)}</small>`, 'dg', f.description, 'vanban', { dong: 2, max: 255, ph: 'Nội dung thu, chi…' }))
                    + sec('', `<div class="ta"><span class="l">${TU[f.transaction_type]}</span>${chonMot('tk', [['TM', TK.TM], ['TG', TK.TG]], f.account_name)}</div>`
                        + (f.account_name === 'TG' ? `<div class="ta"><label><span class="l">Số tài khoản</span>${fld('so', f.account_number, 'chu', { trai: 1, max: 50, nhan: 'Số tài khoản', ph: 'Số tài khoản ngân hàng…' })}</label>${so.length ? `<div class="vua" data-p="vua">${vua(f)}</div>` : ''}</div>` : '')
                        + row('Ngày giờ ghi', `${thu(luc)}, ${ngayVN(luc)}<small>${s.ngay ? luc.slice(11, 16) : 'Lấy giờ lúc bấm Ghi'}</small>`, { i: 'cal', do: 'ngay' }))
                    + (sua ? `<div class="cot" data-p="bt">${khoiBt()}</div>` : sec('Ảnh đính kèm' + (s.anh.ds.length ? ' · ' + s.anh.ds.length : ''), s.anh.html()));
            },
            foot: () => (sua ? foot(btn('Hủy sửa', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'), `<div data-p="chan">${chan(C.form())}</div>`) : foot(btn('Kiểm lại', 'pri', 'go', 'kiem'))),
            input: (t, x, L) => {
                if (t === 'tien') { C.set({ amount: Number(x.value.replace(/\D/g, '')) || 0 }); if (s.theo) C.followAmount(); }
                if (t === 'dg') C.set({ description: x.value.replace(/\s*\n\s*/g, ' ').normalize('NFC') });
                if (t === 'so') C.set({ account_number: x.value });
                luu();
                const f = C.form();
                L.set('dem', dem(f));
                L.set('vua', vua(f));
                if (sua) { L.set('chan', chan(f)); L.set('bt', khoiBt()); }
            },
            on: {
                loai: id => kieu({ transaction_type: id }),
                tk: id => kieu({ account_name: id }),
                so: x => { C.set({ account_number: x }); doi(); },
                ngay: async () => {
                    const r = await P.ngayGio({ luc: s.ngay || C.now(), nay: C.now, sua: !!sua, dots: [...new Set(C.history().map(ngayCua))], note: 'Ngày đã có phiếu thu chi.' });
                    if (!r || S !== s) return;
                    s.ngay = r.ngay;
                    C.setDateTime(r.v);
                    doi();
                },
                buttoan: () => moButToan(s),
                kiem: (id, L) => {
                    if (thieu(L)) return null;
                    if (s.btHong) napGoiY(s);
                    return s.bt ? s.bt.then(() => { if (S === s) moKiemLai(); }) : moKiemLai();
                },
                luu: (id, L) => (thieu(L) ? null : luuSua(L))
            }
        });
        s.ve = () => { if (con(L0)) L0.refresh(); };
    }

    /* =================================================================
     *  KIỂM LẠI VÀ GHI
     * ================================================================= */
    function moKiemLai() {
        const s = S;
        N.open({
            title: 'Kiểm lại trước khi ghi', live: true,
            body: () => {
                if (S !== s) return '';
                const f = C.form(), luc = s.ngay || C.now(), n = s.anh.files().length, coBt = window.JE.collectEntries().length > 0;
                const cu = C.history().find(b => ngayCua(b) === luc.slice(0, 10) && giong(b, f));
                return theTong(f) + (cu ? box('y', `Ngày ${ngayGon(ngayCua(cu))} đã có một phiếu giống hệt, ghi lúc ${gioCua(cu)}. Đúng là hai khoản khác nhau thì cứ ghi.`) : '')
                    + sec('', dongTu(f) + row('Ngày giờ ghi', `${ngayVN(luc)} ${s.ngay ? luc.slice(11, 16) : '<small>Lấy giờ lúc bấm Ghi</small>'}`) + row('Ảnh đính kèm', n ? n + ' ảnh' : 'Không có'))
                    + J.khoi('buttoan') + nhacBt()
                    + (s.btHong ? box('y', 'Chưa tải được bút toán gợi ý. Thêm tay, hoặc quay lại rồi bấm Kiểm lại lần nữa.') : coBt && !s.btTay ? `<p class="hint">Bút toán điền sẵn theo ${khoan(f)} ${TK[f.account_name].toLowerCase()} gần nhất. Xem lại nếu khoản này khác loại.</p>` : '');
            },
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Ghi', 'pri', 'ok', 'ghi')),
            on: { buttoan: () => moButToan(s), ghi: () => ghiMoi() }
        });
    }

    /** Lần bấm Ghi trước mất câu trả lời: tải lại lịch sử, tìm đúng phiếu đã gửi. null = chưa có trong sổ. */
    const timTreo = t => C.reload().then(ds => ds.find(b => b.created_at === t.created_at && giong(b, t)) || null);
    /** Gửi phiếu trong form. Mất kết nối thì giữ lại dấu vết (s.treo) để lần bấm sau hỏi máy chủ trước, không ghi trùng. */
    async function ghiMoi() {
        const s = S;
        if (s.anh.busy) throw new Error('Đang thu nhỏ ảnh, chờ một chút rồi bấm lại.');
        if (s.treo) {
            const cu = await timTreo(s.treo), ds = C.history();
            if (S !== s) return;
            if (cu) { xongPhieu(s, cu, true); return; }
            if (ds.length >= 100 && s.treo.created_at < ds[ds.length - 1].created_at && !await N.ask({
                title: 'Vẫn ghi phiếu này?', text: `Lần bấm Ghi trước mất kết nối. Phiếu ngày ${ngayVN(s.treo.created_at)} cũ hơn 100 phiếu gần nhất nên máy không tự kiểm tra được.`,
                warn: 'Nếu lần trước đã vào sổ thì ghi nữa là thành hai phiếu.', ok: 'Vẫn ghi', cancel: 'Để tôi xem lại'
            })) return;
        }
        if (!s.ngay || s.ngay > C.now()) C.setDateTime(C.now());
        const f = C.form();
        s.treo = Object.assign({ chup: chup() }, f);
        luu();
        let r;
        try { r = await C.record(); } catch (err) { doi(); throw err; }
        if (!r.success) { s.treo = null; doi(); throw new Error(r.message); }
        xongPhieu(s, timPhieu(r.id) || Object.assign({ id: r.id, photo_count: 0, pr_item_id: 0 }, f));
    }
    /** Đã vào sổ: dọn phiếu khỏi form và điện thoại, gửi ảnh, mở màn Kết quả. truoc: phiếu vào sổ từ lần bấm trước. */
    function xongPhieu(s, b, truoc) {
        const tep = s.anh.files(), k = { b, truoc, khac: truoc && s.treo.chup !== chup(), bt: truoc ? null : J.doc().filter(x => x.gt > 0 && (x.no || x.co)) };
        hang.xep(b.id, b.description, tep);
        dongPhieu();
        N.root();
        hang.gui();
        moKetQua(k, tep.length);
    }

    function moKetQua(k, soAnh) {
        const cum = N.attach({ xem: true, title: 'Ảnh đính kèm' });
        const cho = () => hang.ds(k.b.id), hong = () => cho().length > 0 && !hang.dang();
        N.open({
            title: 'Kết quả', done: true, live: true,
            leave: () => cum.close(),
            body: () => {
                const b = timPhieu(k.b.id) || k.b, n = cho().length;
                xepAnh(cum, b.id, []);
                return `<div class="done${hong() ? ' hong' : ''}"><span>${ic(hong() ? 'warn' : 'ok', 38)}</span><h2>${hong() ? 'Phiếu đã ghi, ảnh chưa lên' : 'Đã ghi ' + khoan(b)}</h2><b class="big ${b.transaction_type === 'Thu' ? 'gr' : 'money'}">${tien(b.amount)}</b><small>${e(b.description)}</small></div>`
                    + (k.truoc ? box(k.khac ? 'y' : 'g', k.khac ? 'Phiếu đã vào sổ từ lần bấm trước. <b>Những chỗ sửa sau lần đó chưa được ghi</b>: bấm Xem phiếu rồi Sửa phiếu.' : 'Phiếu đã vào sổ từ lần bấm trước, chỉ mất câu trả lời của máy chủ. Máy không ghi trùng.') : '')
                    + (hong() ? sec(`Ảnh chưa tải lên · ${n}`, cum.html()) + box('y', `${cho()[0].loi ? e(cho()[0].loi) + '. ' : ''}Ảnh vẫn giữ trên điện thoại này, <b>không cần ghi lại phiếu</b>.`) : '')
                    + sec('', dongTu(b) + row('Ngày giờ ghi', `${ngayVN(b.created_at)} ${gioCua(b)}`)
                        + (soAnh && !hong() ? row('Ảnh đã tải lên', n ? `${soAnh - n}/${soAnh}, đang tải…` : soAnh + ' ảnh') : '')
                        + (k.bt ? row('Bút toán', k.bt.length === 1 ? noCo(k.bt[0]) : k.bt.length ? k.bt.length + ' bút toán' : 'Không có') : ''))
                    + (b.transaction_type === 'Thu' ? '' : sec('', b.pr_item_id ? line('Đã có trong danh sách đề nghị', 'Nhân viên chọn được khi đề nghị mua đồ', '', { i: 'ok' }) : line('Thêm vào danh sách đề nghị', 'Lần sau nhân viên chọn được món này', goIc, { i: 'note', do: 'denghi' })));
            },
            foot: () => foot(hong() ? btn('Để sau', 'out', '', 've') + btn('Tải lại ảnh', 'pri', 'cam', 'guianh') : btn('Xem phiếu', 'out', '', 'phieu') + btn('Ghi khoản nữa', 'pri', 'plus', 'nua')),
            on: {
                denghi: () => themDeNghi(k.b),
                guianh: () => { hang.gui(); },
                ve: () => { N.root(); },
                phieu: () => { N.root(); moPhieu(timPhieu(k.b.id) || k.b); },
                nua: () => { N.root(); return nhapPhieu(k.b.transaction_type); }
            }
        });
    }

    /* =================================================================
     *  LỊCH SỬ THU CHI
     * ================================================================= */
    const dongLs = b => line(e(b.description), `${gioCua(b)} · ${TK[b.account_name] || e(b.account_name)}${b.photo_count ? `<span class="sl">${ic('img', 15)}${b.photo_count}</span>` : ''}`, `<span class="nr">${coDau(b)}</span>${goIc}`, { do: 'phieu', id: b.id });
    const tenNgay = d => (d === homNay() ? 'Hôm nay' : d === homNay(-1) ? 'Hôm qua' : thu(d)) + ', ' + ngayVN(d);
    function moLichSu(tim) {
        const loc = { kw: '', tu: '', den: '', loai: '' };
        let cu = null;          // khoảng ngày có phiếu cũ hơn 100 phiếu gần nhất thì lấy từ máy chủ: { ds, tong, ver, tai: 'dang' · 'loi' · '' }
        async function lay(L) {
            if (C.covers(loc.tu, loc.den)) { cu = null; return; }
            const x = cu = { ds: cu && cu.tu === loc.tu && cu.den === loc.den ? cu.ds : null, tong: cu ? cu.tong : 0, tu: loc.tu, den: loc.den, ver: C.version(), tai: 'dang' };
            try { const r = await C.between(x.tu, x.den); x.ds = r.rows; x.tong = r.total; x.tai = ''; } catch (err) { x.tai = 'loi'; }
            if (cu === x && con(L)) L.refresh();
        }
        const locDs = (ds, loai) => { const k = norm(loc.kw); return ds.filter(b => { const d = ngayCua(b); return (!loai || b.transaction_type === loai) && !(loc.tu && d < loc.tu) && !(loc.den && d > loc.den) && (!k || chuCua(b).indexOf(k) >= 0); }); };
        const hop = loai => locDs(cu ? cu.ds || [] : C.history(), loai);
        N.open({
            title: 'Lịch sử thu chi', live: true,
            search: { ph: 'Tìm theo diễn giải, số tiền…', focus: !!(tim && tim.focus), noi: !!(tim && tim.noi), input: (v, L) => { loc.kw = v; L.refresh(); } },
            body: L => {
                if (cu && cu.ver !== C.version()) lay(L);                // vừa sửa, xóa một phiếu cũ: danh sách theo ngày lấy lại
                if (cu && !cu.ds) return cu.tai === 'loi' ? P.chuaTai('Chưa tìm được phiếu cũ') : loading('Đang tìm…');
                const ds = hop(loc.loai), p = paging(L, ds, 10, cu ? (cu.tong > cu.ds.length ? 'phiếu mới nhất' : 'phiếu') : ds.length >= 100 ? 'phiếu gần nhất' : 'phiếu'), ngay = new Map();
                p.ds.forEach(b => ngay.set(ngayCua(b), (ngay.get(ngayCua(b)) || []).concat(b)));
                return tabs([['', 'Tất cả'], ['Chi', 'Chi'], ['Thu', 'Thu']].map(([id, t]) => [id, `${t} ${hop(id).length}`]), loc.loai, 'tab')
                    + ([...ngay].map(([d, x]) => sec(tenNgay(d), x.map(dongLs).join(''))).join('') || empty('hist', C.history().length ? 'Không có phiếu nào khớp' : 'Chưa có phiếu thu chi nào', C.history().length ? (loc.tu || loc.den ? '' : nhacTam()) || 'Thử chữ khác hoặc nới khoảng ngày.' : ''))
                    + p.html;
            },
            foot: () => foot(btn(P.nhanLoc(loc), 'pri', 'filt', 'loc')),
            on: {
                tab: (id, L) => { loc.loai = id; L.page = 1; L.refresh(); },
                phieu: id => { const b = timPhieu(id); if (b) moPhieu(b); },
                lai: (id, L) => { const x = lay(L); L.refresh(); return x; },
                loc: (id, L) => P.boLoc(loc, () => (C.covers(loc.tu, loc.den) ? locDs(C.history(), loc.loai).length : ''), () => { L.page = 1; lay(L); L.refresh(); })
            }
        });
    }

    /* =================================================================
     *  PHIẾU ĐÃ GHI
     * ================================================================= */
    /** b: dòng lịch sử. Phiếu cũ hơn 100 phiếu gần nhất không còn trong lịch sử, lúc đó dùng chính b. */
    function moPhieu(b) {
        const id = Number(b.id), nay = () => timPhieu(id) || b, ten = () => `Phiếu ${nay().transaction_type.toLowerCase()} ${ngayVN(ngayCua(nay()))}`;
        let anh = [], taiAnh = 'dang', bt = [], taiBt = 'dang';        // taiAnh, taiBt: 'dang' đang tải · 'loi' · '' xong
        const nhanAnh = r => { anh = r.files.map(f => ({ url: f.url, name: f.name, tep: !f.is_image, f })); taiAnh = ''; };
        const layAnh = () => { taiAnh = 'dang'; return C.photosOf(id).then(nhanAnh).catch(() => { taiAnh = 'loi'; }).then(N.refresh); };
        const layBt = () => { taiBt = 'dang'; return C.journalOf(id).then(ds => { bt = ds; taiBt = ''; }).catch(() => { taiBt = 'loi'; }).then(N.refresh); };
        const daXep = new Set();                                        // tệp chọn ở màn này đã đưa vào hàng chờ gửi
        const cum = N.attach({
            xem: !suaDuoc, max: 60, title: 'Ảnh đính kèm',
            changed: () => {                                            // vừa chụp, vừa chọn: gửi luôn
                const moi = cum.files().filter(f => !daXep.has(f) && !hang.ds(id).some(a => a.f === f));
                moi.forEach(f => daXep.add(f));
                hang.xep(id, nay().description, moi);
                N.refresh();
                hang.gui();
            }
        });
        const coAnh = (pid, r) => { if (pid === id) nhanAnh(r); };
        const khoiBt = () => (taiBt ? sec('Bút toán', taiBt === 'loi' ? `<p class="hint">Chưa tải được bút toán.</p>${add('Tải lại', 'hist', 'laibt')}` : '<p class="hint">Đang tải bút toán…</p>') : !bt.length ? sec('Bút toán', '<p class="hint">Phiếu này chưa có bút toán.</p>')
            : bt.map((x, i) => sec(bt.length > 1 ? `Bút toán ${i + 1}` : 'Bút toán', (x.transaction_name ? row('Diễn giải', e(x.transaction_name)) : '') + [['Nợ', x.debit, x.debit_name], ['Có', x.credit, x.credit_name]].map(([t, ma, tenTk]) => row(t, [e(ma), e(tenTk)].filter(Boolean).join(' · ') || 'không có')).join('') + row('Giá trị', tien(x.amount)))).join(''));
        const L0 = N.open({
            title: ten, live: true, cls: 'phieu',
            more: suaDuoc ? () => moThem() : null,
            leave: () => { hang.nghe.delete(coAnh); cum.close(); },
            body: () => {
                const p = nay(), cho = hang.ds(id);
                xepAnh(cum, id, anh);
                return theTong(p) + sec('', dongTu(p) + row('Ngày giờ ghi', `${ngayVN(p.created_at)} ${gioCua(p)}`))
                    + sec('Ảnh đính kèm' + (cum.ds.length ? ' · ' + cum.ds.length : ''), (suaDuoc || cum.ds.length ? cum.html() : '') + (taiAnh === 'loi' ? `<p class="hint">Chưa tải được ảnh đã lưu.</p>${add('Tải lại', 'hist', 'laianh')}`
                        : taiAnh ? (p.photo_count ? '<p class="hint">Đang tải ảnh…</p>' : '') : suaDuoc || cum.ds.length ? '' : '<p class="hint">Phiếu này chưa có ảnh.</p>'))
                    + (cho.length && !hang.dang() ? box('y', `${cho.length} ảnh chưa gửi được${cho[0].loi ? ': ' + e(cho[0].loi) : ''}. Ảnh vẫn giữ trên điện thoại này.`) + `<div class="fb">${btn('Gửi lại ảnh', 'out', 'share', 'guianh')}</div>` : '')
                    + khoiBt();
            },
            foot: () => (suaDuoc ? foot(btn('Sửa phiếu', 'pri', 'pen', 'sua')) : ''),
            on: {
                _dkxem: i => cham(cum.ds[Number(i.split('.')[1])]),
                laianh: () => layAnh(),
                laibt: () => layBt(),
                guianh: () => { hang.gui(); },
                sua: () => moSua(nay(), f => { b = Object.assign({}, b, f); layBt(); })
            }
        });
        hang.nghe.add(coAnh);
        layAnh();
        layBt();

        /* ----- Ảnh ----- */
        async function cham(m) {
            if (m.tep) {                    // hóa đơn PDF: máy mở bằng ứng dụng khác nên nút gỡ nằm ở đây
                const v = suaDuoc ? await N.options({ title: 'Tệp đính kèm', text: e(m.name), items: [{ id: 'mo', i: 'clip', t: 'Mở tệp' }, { id: 'go', i: 'bin', red: 1, t: 'Gỡ tệp' }] }) : 'mo';
                if (v === 'mo') window.open(m.url, '_blank');
                if (v === 'go') await goAnh(m);
                return;
            }
            const ds = cum.ds.filter(x => !x.tep), dang = L => ds.find(x => x.url === L.$('.vung img').getAttribute('src'));
            const L = N.viewer({
                title: 'Ảnh đính kèm', ds: ds.map(x => ({ src: x.url })), i: ds.indexOf(m),
                nut: (suaDuoc ? [{ t: 'Gỡ ảnh', i: 'bin', run: l => goAnh(dang(l), l) }] : []).concat({ t: 'Gửi ảnh', i: 'share', run: l => layTep(dang(l)).then(f => P.chiaSe(f, ten())) })
            });
            if (suaDuoc) L.el.classList.add('cogo');
            layTep(m).catch(() => {});      // lấy sẵn: bảng chia sẻ chỉ mở được ngay sau cú bấm
        }
        function layTep(m) {
            if (!m.lay) m.lay = m.file ? Promise.resolve(m.file) : fetch(m.url).then(r => { if (!r.ok) throw new TypeError('fetch ' + r.status); return r.blob(); }).then(x => new File([x], m.name || 'anh.jpg', { type: x.type || 'image/jpeg' })).catch(err => { m.lay = null; throw err; });
            return m.lay;
        }
        async function goAnh(m, L) {
            const t = m.tep ? 'tệp' : 'ảnh';
            if (m.file && hang.ds(id).every(a => a.f !== m.file)) { L.close(); N.toast('Ảnh vừa gửi xong. Mở lại ảnh rồi gỡ.'); return; }
            const ok = await N.ask({
                title: `Gỡ ${t} này?`, text: m.file ? 'Ảnh chưa gửi lên, bỏ là mất khỏi điện thoại này.' : `${m.tep ? 'Tệp' : 'Ảnh'} bị gỡ khỏi ${khoan(nay())} và khỏi màn Hình ảnh mua hàng. <b>Không lấy lại được.</b>`,
                warn: m.f && m.f.from_receipt ? `Đây cũng là hóa đơn của một phiếu nhập mua. <b>Gỡ ở đây thì phiếu nhập mua đó cũng mất ${t}.</b>` : '',
                ok: `Gỡ ${t}`, kind: 'dan', icon: 'bin',
                run: async () => {
                    if (m.file) { hang.bo(id, m.file); return; }
                    const r = await C.removePhoto(id, m.f);
                    if (!r.ok) throw new Error(r.message);
                    nhanAnh(r);
                }
            });
            if (!ok) return;
            if (L) L.close();
            N.refresh();
            N.toast(`Đã gỡ ${t}.`);
        }

        /* ----- Nút ba chấm ----- */
        async function moThem() {
            const p = nay(), v = await N.options({
                title: ten(),
                items: [p.pr_item_id ? { id: 'go', i: 'note', t: 'Gỡ khỏi danh sách đề nghị', s: 'Nhân viên không chọn được món này nữa' } : { id: 'them', i: 'note', t: 'Thêm vào danh sách đề nghị', s: 'Để nhân viên chọn khi đề nghị mua đồ' },
                    { id: 'xoa', i: 'bin', red: 1, t: 'Xóa phiếu', s: 'Hỏi lại trước khi xóa' }]
            });
            if (v === 'them') await themDeNghi(p);
            if (v === 'go') await goDeNghi(p);
            if (v === 'xoa') await xoaPhieu(p);
        }
        async function xoaPhieu(p) {
            const coAnh2 = cum.ds.length || p.photo_count;
            const ok = await N.ask({
                title: `Xóa phiếu ${p.transaction_type.toLowerCase()} này?`, text: `<b>${e(p.description)}</b><br>${tien(p.amount)}, ${ngayVN(p.created_at)} ${gioCua(p)}`,
                warn: 'Bút toán của phiếu cũng bị xóa. <b>Không lấy lại được.</b>' + (coAnh2 ? '<br>Ảnh vẫn còn ở màn Hình ảnh mua hàng, mục Chi phí.' : ''), ok: 'Xóa phiếu', kind: 'dan', icon: 'bin',
                run: async () => { const r = await C.remove(id); if (!r.success) throw new Error(r.message); }
            });
            if (!ok) return;
            hang.bo(id);
            L0.close();
            N.refresh();
            N.toast(`Đã xóa phiếu ${p.transaction_type.toLowerCase()}.`);
        }
    }

    /** Mở phiếu cũ ra sửa. Phiếu mới đang nhập dở (nếu có) đã cất trên điện thoại, sửa xong mở lại được. xong(nội dung mới): vừa lưu. */
    async function moSua(b, xong) {
        if (S && !S.sua) { luu(); tam = S; S = null; }
        const s = S = phien(b);
        let r;
        try { r = await C.openEdit(b.id); } catch (err) { if (S === s) dongPhieu(); throw err; }
        if (S !== s) return;
        if (!r.success) {
            dongPhieu();
            if (await N.ask({ title: 'Phiếu này không còn', text: 'Có thể vừa bị xóa ở máy khác.', ok: 'Tải lại lịch sử', cancel: 'Đóng' })) { await C.reload(); N.root(); moLichSu(); }
            return;
        }
        s.sua = r.data;
        s.xong = xong;
        s.ngay = String(r.data.created_at).replace(' ', 'T');
        datTheo(s);
        s.goc = chup();
        moForm();
    }
    async function luuSua(L) {
        const s = S, khac = chup() !== s.goc, f = C.form();
        if (khac) { const r = await C.update(); if (!r.success) throw new Error(r.message); }
        dongPhieu();
        L.close();
        if (khac) s.xong(f);
        N.refresh();
        N.toast(khac ? 'Đã lưu phiếu.' : 'Phiếu không có gì thay đổi.');
    }

    /* =================================================================
     *  DANH SÁCH ĐỀ NGHỊ MUA ĐỒ
     * ================================================================= */
    const layMuc = () => R.get('pr_catalog').then(r => { if (!r.ok) throw new Error(r.message); R.setCatalog(r.catalog); });
    /** Gọi một lệnh sửa danh sách; máy chủ trả luôn danh sách mới. */
    const lenhMuc = (lenh, o) => R.api(lenh, o).then(r => { if (!r.ok) throw new Error(r.message); R.setCatalog(r.catalog); return r; });
    async function themDeNghi(b) {
        if (!R.catalog.length) await layMuc();
        moMon({ phieu: b });
    }
    async function goDeNghi(b) {
        const m = R.findItem(b.pr_item_id);
        if (!await N.ask({
            title: 'Gỡ khỏi danh sách đề nghị?', text: `<b>${e(m ? m.name : b.description)}</b><br>Các đề nghị đang chờ vẫn giữ nguyên.`, ok: 'Gỡ', kind: 'dan', icon: 'bin',
            run: () => lenhMuc('pr_item_remove_by_cash', { cash_id: b.id }).then(() => window.CtHistory.setPrItem(b.id, 0))
        })) return;
        N.refresh();
        N.toast('Đã gỡ khỏi danh sách đề nghị.');
    }

    function moDeNghi() {
        let kw = '', tai = 'dang', daDoi = false;           // tai: 'dang' đang tải · 'loi' · '' xong
        const lay = L => { tai = 'dang'; return layMuc().then(() => { tai = ''; }, () => { tai = 'loi'; }).then(() => { if (con(L)) L.refresh(); }); };
        const mon = m => { const ruot = `<span class="th">${m.image_url ? `<img src="${e(m.image_url)}" alt="" loading="lazy">` : ic('img', 20)}</span><span class="mt"><b>${e(m.name)}</b></span>`; return suaDuoc ? `<button type="button" class="nl" data-do="mon" data-id="${m.id}">${ruot}${goIc}</button>` : `<div class="nl">${ruot}</div>`; };
        const vua = L => { daDoi = true; L.refresh(); };
        const L0 = N.open({
            title: 'Danh sách đề nghị mua đồ',
            leave: () => { if (daDoi) C.reload().then(N.refresh, () => {}); },         // dòng "Thêm / Gỡ danh sách đề nghị" của các phiếu theo danh sách mới
            search: { ph: 'Tìm món…', input: (v, L) => { kw = v; L.refresh(); } },
            body: () => {
                const k = norm(kw), ds = R.catalog.map(c => [c, c.items.filter(m => !k || norm(m.name).indexOf(k) >= 0)]).filter(x => !k || x[1].length);
                if (!R.catalog.length && tai) return tai === 'loi' ? P.chuaTai('Chưa tải được danh sách') : loading();
                return (tai === 'loi' ? box('y', 'Chưa tải được danh sách mới nhất, đây là bản lúc mở trang.') : '')
                    + (ds.map(([c, x]) => sec(`${e(c.name)} · ${x.length}`, x.map(mon).join('') || '<p class="hint" style="padding:12px 2px">Chưa có món nào.</p>', suaDuoc ? `<button type="button" class="nutsua" data-do="muc" data-id="${c.id}" aria-label="Sửa mục ${e(c.name)}">${ic('pen', 19)}</button>` : '')).join('')
                        || (k ? empty('find', 'Không có món nào khớp', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`) : empty('note', 'Chưa có mục chi nào', suaDuoc ? 'Bấm Thêm mục để bắt đầu.' : '')));
            },
            foot: () => (suaDuoc ? foot(btn('Thêm mục', 'out', 'plus', 'themmuc') + btn('Thêm món', 'pri', 'plus', 'themmon')) : ''),
            on: {
                lai: (id, L) => { const p = lay(L); L.refresh(); return p; },
                mon: (id, L) => { const m = R.findItem(id); if (m) moMon({ mon: m, xong: () => vua(L) }); },
                muc: (id, L) => { const c = R.catalog.find(x => Number(x.id) === Number(id)); return c ? moMuc(c).then(v => { if (v) vua(L); }) : null; },
                themmuc: (id, L) => moMuc().then(v => { if (v) vua(L); }),
                themmon: (id, L) => moMon({ xong: () => vua(L) })
            }
        });
        lay(L0);
    }

    /** Thêm (không truyền c) hoặc sửa, xóa một mục chi → Promise<mã mục vừa lưu | 'xoa' | null>. */
    const moMuc = c => new Promise(xong => {
        let kq = null;
        N.sheet({
            title: c ? 'Sửa mục chi' : 'Thêm mục chi', focus: c ? '' : 'ten',
            dirty: L => L.val('ten') !== (c ? c.name : ''),
            body: () => field('Tên mục chi', 'ten', c ? c.name : '', 'chu', { max: 120, ph: 'Ví dụ: Đồ dùng y tế' }) + (c && c.items.length ? `<p class="hint">Mục đang có ${c.items.length} món nên chưa xóa được. Chuyển hoặc xóa hết các món trước.</p>` : ''),
            foot: () => (c ? btn('Xóa mục', 'red', 'bin', { do: 'xoa', off: c.items.length > 0 }) : btn('Thôi', 'out', '', '_dong')) + btn(c ? 'Lưu' : 'Thêm', 'pri', c ? 'ok' : 'plus', 'luu'),
            leave: () => xong(kq),
            on: {
                luu: async (id, L) => {
                    const ten = L.val('ten');
                    if (!ten) { N.toast('Nhập tên mục chi trước đã.', 'r'); L.$('[data-f="ten"]').focus(); return; }
                    if (c && ten === c.name) { L.close(); return; }
                    const r = await lenhMuc('pr_category_save', { id: c ? c.id : 0, name: ten });
                    kq = Number(r.id);
                    L.close();
                    N.toast(c ? 'Đã đổi tên mục chi.' : 'Đã thêm mục chi.');
                },
                xoa: async (id, L) => {
                    if (!await N.ask({ title: 'Xóa mục chi này?', text: `<b>${e(c.name)}</b><br>Mục không còn món nào.`, ok: 'Xóa mục', kind: 'dan', icon: 'bin', run: () => lenhMuc('pr_category_delete', { id: c.id }) })) return;
                    kq = 'xoa';
                    L.close();
                    N.toast('Đã xóa mục chi.');
                }
            }
        });
    });
    /** Chọn mục chi cho một món, thêm được mục mới ngay tại đây → mã mục | null. */
    async function chonMuc(dang) {
        if (!R.catalog.length) return moMuc();
        const v = await N.choose({
            title: 'Chọn mục chi', ph: 'Tìm mục chi…', focus: false, items: R.catalog, text: c => c.name, nhom: 'Mục chi',
            line: (c, o) => line(e(c.name), c.items.length + ' món', Number(c.id) === dang ? chip('Đang chọn', 'g') : goIc, o),
            foot: () => foot(btn('Thêm mục chi mới', 'out', 'plus', 'xong')), done: () => 'moi'
        });
        return v === 'moi' ? moMuc() : v && Number(v.id);
    }

    /** Thêm hoặc sửa một món. o = { mon: món đang sửa } | { phieu: phiếu chi lấy tên } | {} · xong(): vừa lưu hoặc vừa xóa. */
    function moMon(o) {
        const m = o.mon, dau = { ten: m ? m.name : o.phieu ? o.phieu.description : '', muc: m ? Number(m.category_id) : R.lastCategoryId };
        const tenMuc = id => (R.catalog.find(c => Number(c.id) === id) || {}).name;
        if (!tenMuc(dau.muc)) dau.muc = 0;
        let ten = dau.ten, muc = dau.muc, anh = null, url = m ? m.image_url : '';      // anh: ảnh mới đã thu nhỏ
        const boUrl = () => { if (anh) URL.revokeObjectURL(url); };
        const lay = (chup, L) => N.takeFiles({ chup }, ([f]) => R.compressImage(f).then(b => { boUrl(); anh = b; url = URL.createObjectURL(b); if (con(L)) L.refresh(); }, N.fail));
        const L0 = N.open({
            title: m ? 'Sửa món đề nghị' : o.phieu ? 'Thêm vào danh sách đề nghị' : 'Thêm món đề nghị', x: true, focus: dau.ten ? '' : 'ten',
            dirty: () => ten.trim() !== dau.ten || muc !== dau.muc || !!anh || !!(m && m.image_url && !url),
            leave: boUrl,
            body: () => sec('', row('Mục chi', muc ? e(tenMuc(muc)) : '<span class="or">Chưa chọn</span>', { i: 'go', do: 'muc' }) + field('Tên món', 'ten', ten, 'chu', { max: 255, ph: 'Ví dụ: Khẩu trang y tế' }))
                + sec('Ảnh minh họa', `<div class="luoi"><button type="button" class="o4 nut" data-do="chup">${ic('cam', 24)}Chụp</button><button type="button" class="o4 nut phu" data-do="chonanh">${ic('img', 22)}Chọn ảnh</button>${url ? `<div class="o4"><button type="button" class="anh" data-do="xem" aria-label="Xem ảnh"><img src="${e(url)}" alt=""></button><button type="button" class="bo" data-do="boanh" aria-label="Bỏ ảnh"><i>${ic('x', 14)}</i></button></div>` : ''}</div>`)
                + '<p class="hint">Ảnh không bắt buộc. Có ảnh thì nhân viên dễ nhận ra đúng món cần mua.</p>',
            foot: () => foot((m ? btn('Xóa món', 'red', 'bin', 'xoa') : btn('Thôi', 'out', '', '_dong')) + btn(m ? 'Lưu' : 'Thêm', 'pri', m ? 'ok' : 'plus', 'luu')),
            input: (t, x) => { ten = x.value; },
            on: {
                muc: async (id, L) => { const v = await chonMuc(muc); if (v && v !== 'xoa') muc = v; L.refresh(); },
                chup: (id, L) => lay(true, L),
                chonanh: (id, L) => lay(false, L),
                xem: () => { N.viewer({ src: url, title: ten || 'Ảnh minh họa' }); },
                boanh: (id, L) => { boUrl(); anh = null; url = ''; L.refresh(); },
                luu: async (id, L) => {
                    if (!muc) { N.toast('Chọn mục chi trước đã.', 'r'); return; }
                    if (!ten.trim()) { N.toast('Nhập tên món trước đã.', 'r'); L.$('[data-f="ten"]').focus(); return; }
                    const fd = new FormData();
                    Object.entries({ id: m ? m.id : 0, category_id: muc, name: ten.trim() }).forEach(([k, v]) => fd.append(k, v));
                    if (o.phieu) fd.append('source_cash_id', o.phieu.id);
                    if (anh) fd.append('image', anh, 'photo.jpg'); else if (m && m.image_url && !url) fd.append('remove_image', '1');
                    const r = await lenhMuc('pr_item_save', fd);
                    if (!m) R.lastCategoryId = Number(r.item.category_id);              // lần thêm sau chọn sẵn mục vừa dùng
                    if (o.phieu) window.CtHistory.setPrItem(o.phieu.id, r.item.id);
                    xongMon(m ? 'Đã lưu món.' : 'Đã thêm vào danh sách đề nghị.');
                },
                xoa: async () => {
                    if (await N.ask({ title: 'Xóa món này khỏi danh sách?', text: `<b>${e(m.name)}</b><br>Các đề nghị đang chờ vẫn giữ nguyên.`, ok: 'Xóa món', kind: 'dan', icon: 'bin', run: () => lenhMuc('pr_item_delete', { id: m.id }) })) xongMon('Đã xóa món.');
                }
            }
        });
        function xongMon(cau) {
            L0.close();
            if (o.xong) o.xong();
            N.refresh();
            N.toast(cau);
        }
    }

    /* =================================================================
     *  NHÀ CUNG CẤP CHI PHÍ
     * ================================================================= */
    function moNcc() {
        let ds = null, hong = false, kw = '';
        const dat = r => { if (!r.ok) throw new Error(r.message); ds = r.suppliers; };
        const lay = L => { hong = false; return C.suppliers().then(dat).catch(() => { hong = true; }).then(() => { if (con(L)) L.refresh(); }); };
        const L0 = N.open({
            title: 'Nhà cung cấp chi phí',
            search: { ph: 'Tìm trong sổ…', input: (v, L) => { kw = v; L.refresh(); } },
            body: () => {
                if (!ds) return hong ? P.chuaTai('Chưa tải được sổ') : loading();
                const k = norm(kw), x = ds.filter(s => !k || norm(s.short + ' ' + s.name).indexOf(k) >= 0);
                return (x.length ? sec(`${x.length} nhà cung cấp`, x.map(s => line(e(s.short), s.name && s.name !== s.short ? e(s.name) : 'Chưa ghi tên đầy đủ', (s.used ? `<small>${s.used} phiếu ảnh</small>` : '') + (suaDuoc ? goIc : ''), suaDuoc ? { do: 'sua', id: s.id } : null)).join(''))
                    : k ? empty('find', 'Không có nhà cung cấp khớp', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`) : empty('user', 'Sổ còn trống', suaDuoc ? 'Bấm Thêm nhà cung cấp để bắt đầu.' : ''))
                    + '<p class="hint">Sổ này chỉ dùng cho chi phí, không lẫn với nhà cung cấp mua hàng. Dùng để xếp ảnh ở màn Hình ảnh mua hàng.</p>';
            },
            foot: () => (suaDuoc && ds ? foot(btn('Thêm nhà cung cấp', 'pri', 'plus', 'them')) : ''),
            on: { lai: (id, L) => { const p = lay(L); L.refresh(); return p; }, them: () => moMot(), sua: id => { const s = ds.find(x => Number(x.id) === Number(id)); if (s) moMot(s); } }
        });
        lay(L0);

        function moMot(s) {
            const xong = (L, cau) => { L.close(); if (con(L0)) L0.refresh(); N.toast(cau); };
            N.sheet({
                title: s ? 'Sửa nhà cung cấp chi phí' : 'Thêm nhà cung cấp chi phí', focus: s ? '' : 'ten',
                dirty: L => L.val('ten') !== (s ? s.name : '') || L.val('tat') !== (s ? s.short : ''),
                body: () => field('Tên nhà cung cấp', 'ten', s ? s.name : '', 'chu', { max: 255 }) + field('Tên viết tắt, để tìm nhanh', 'tat', s ? s.short : '', 'chu', { max: 100 })
                    + (s && s.used ? `<p class="hint">Đang có ${s.used} phiếu ảnh dùng tên này nên chưa xóa được.</p>` : ''),
                foot: () => (s ? btn('Xóa', 'red', 'bin', { do: 'xoa', off: s.used > 0 }) : btn('Thôi', 'out', '', '_dong')) + btn(s ? 'Lưu' : 'Thêm', 'pri', s ? 'ok' : 'plus', 'luu'),
                on: {
                    luu: async (id, L) => {
                        const ten = L.val('ten'), tat = L.val('tat');
                        if (!ten && (s || !tat)) { N.toast('Nhập tên nhà cung cấp trước đã.', 'r'); L.$('[data-f="ten"]').focus(); return; }
                        if (s && ten === s.name && tat === s.short) { L.close(); return; }
                        const r = await C.saveSupplier(s ? s.id : 0, ten, tat);
                        dat(r);
                        xong(L, r.existed ? `“${r.supplier.short}” đã có trong sổ, máy không thêm nữa.` : s ? 'Đã lưu nhà cung cấp.' : 'Đã thêm vào sổ.');
                    },
                    xoa: async (id, L) => {
                        if (await N.ask({ title: 'Xóa nhà cung cấp này?', text: `<b>${e(s.short)}</b><br>Chỉ xóa khỏi sổ chi phí.`, ok: 'Xóa', kind: 'dan', icon: 'bin', run: () => C.removeSupplier(s.id).then(dat) })) xong(L, 'Đã xóa khỏi sổ.');
                    }
                }
            });
        }
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    /** Xoay máy từ khổ máy tính về khổ điện thoại lúc đang nhập phiếu mới: nhận luôn phiếu đó làm phiếu nhập dở. */
    function nhanPhieu() {
        if (S || nhap || !suaDuoc || !window.JE || C.editing()) return;
        const f = C.form(), tep = C.takePhotos();
        if (!f.description && !f.amount && !tep.length) return;
        const s = S = phien();
        if (f.created_at.slice(0, 10) !== homNay()) s.ngay = f.created_at.replace(' ', 'T');
        s.btTay = true;
        datTheo(s);
        doi();
        Promise.all(tep.map(x => N.shrink(x).catch(() => x))).then(ds => {
            if (S !== s || !ds.length) return;
            s.anh.ds.push(...ds.map(x => ({ file: x, url: URL.createObjectURL(x), name: x.name })));
            kho.anh.ghi(s.anh.files());
            doi();
        });
    }
    N.start(manDau, { an: '.pr-backdrop,.pr-toast,.pt-mask,.pt-toast,.pt-gal,.ct-nv-dropdown', vao: nhanPhieu });
    if (suaDuoc) hang.nap();
    P.lamMoi(() => C.reload().then(N.refresh, () => {}));
})();
