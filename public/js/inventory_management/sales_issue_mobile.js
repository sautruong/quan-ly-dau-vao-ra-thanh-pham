/* =====================================================================
 *  XUẤT KHO BÁN HÀNG — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, lịch, khung trượt: NVM      (public/js/shared/mobile_app.js)
 *    · Mọi phép tính và mọi lần ghi:       SDN_CORE (sales_issue.js) — đúng những hàm bản máy tính đang dùng.
 *    · Bút toán: JEM · giữ phiếu nhập dở trên điện thoại: NVNhap · chọn ngày giờ, bộ lọc, gửi ảnh phiếu, in: NVPhieu
 *  Phiếu đang nhập nằm ngay trong bảng của bản máy tính (đang ẩn). Đổi chỗ nào thì gọi doi(): cất thêm một bản trên điện thoại rồi vẽ lại.
 *
 *  Màn đầu → Phiếu xuất → Chọn khách hàng · Chọn hàng → Một mặt hàng · Quy tắc giá → Kiểm lại trước khi ghi → Kết quả
 *          → Lịch sử xuất kho → Phiếu đã ghi → Sửa · Xóa · Gửi ảnh phiếu · In
 *          → Phiếu thiếu tồn → Phiếu chờ → Ghi lại · Sửa · Xóa
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.SDN_CORE, J = window.JEM, P = window.NVPhieu;
    if (!N || !C || !J || !P || !window.NVNhap) return;

    const D = window.INVENTORY_DATA || {};
    const { e, nf, tien, so, oSo, norm, ngayVN, homNay, ic, goIc, btn, mini, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, fld, field, step, paging } = N;
    const { thu, ngayGon, luong, nr, con } = P;
    const suaDuoc = D.canEdit !== false;      // chỉ có quyền xem thì ẩn hết nút ghi
    const SL_TOI_DA = 99999999.99;            // số lượng lớn nhất ghi được
    const GIA_VON = '632';                    // tài khoản Nợ của bút toán giá vốn
    C.useOnPhone(N.onPhone);

    N.css(`.row:has(+[data-p=giacu]:empty){border-bottom:0}.done.vang>span{background:var(--y1);color:var(--cam)}
.phan{display:flex;align-items:center;gap:6px;height:60px;border:1.5px solid var(--xanh);border-radius:12px;padding:0 16px;margin:4px 0 8px;color:var(--chu3)}.phan .fld{width:112px;border:0;background:none;padding:0;font-size:26px;font-weight:800;color:var(--chu)}.phan b{font-size:26px;font-weight:800;color:var(--chu)}`);

    /* ---------- Khách hàng ---------- */
    const tenKh = c => c.short_name || c.name;
    /** Tên viết tắt, tên đầy đủ nhỏ ở dưới: tên đầy đủ của các điểm kinh doanh gần giống hệt nhau. */
    const haiTen = c => e(tenKh(c)) + (c.name && c.name !== tenKh(c) ? `<small>${e(c.name)}</small>` : '');
    let dsKhach = [], dangTaiKhach = null;
    /** Danh sách khách hàng, tải một lần cho cả màn. */
    const taiKhach = () => dangTaiKhach || (dangTaiKhach = C.customers().then(r => { dsKhach = r; }, err => { dangTaiKhach = null; throw err; }));

    /* ---------- Một dòng hàng: { key, type, id, name, unit, qty, weight, price, amount, totalWeight, listPrice, warn } ---------- */
    const khoa = v => v.type + ':' + v.id;
    const khoCua = v => (v.type === 'material' ? 'Kho NVL' : 'Kho TP');
    const donGia = n => nf(n, 2) + '&nbsp;₫';
    const tenDv = v => e(v.unit) || 'đơn vị';
    const DON_VI = [...document.querySelectorAll('#qap-units option')].map(o => o.value).filter(Boolean);
    const donViSan = DON_VI.length ? DON_VI : ['gói', 'túi', 'chai', 'can', 'hộp'];
    /** Món hàng của phiếu đã ghi, viết theo cùng dạng với dòng đang nhập. */
    const tuPhieu = i => ({ type: i.type, id: Number(i.id), name: i.name, unit: i.unit, qty: Number(i.quantity), price: Number(i.unit_price), amount: Number(i.total_amount) });
    /** Cộng số lượng theo hàng (một hàng có thể nằm nhiều dòng): khoa(v) → tổng. */
    const congSl = ds => ds.reduce((m, v) => m.set(khoa(v), (m.get(khoa(v)) || 0) + v.qty), new Map());

    /* ---------- Tồn kho hiện tại, hỏi máy chủ khi cần ---------- */
    const ton = new Map(), dangHoi = new Set();       // khoa(v) → { n, dv }; null = không tra được
    const nghe = new Set();                           // màn không tự vẽ lại muốn biết khi có tồn vừa về: f(khoa)
    const quen = () => ton.clear();                   // vừa ghi, sửa hoặc xóa phiếu: tồn đã đổi
    const nhoTon = m => ton.set(khoa(m), { n: Number(m.stock) || 0, dv: m.unit || '' });
    /** Hỏi lại tồn của hàng v. Mất mạng thì ném lỗi. */
    async function hoiTon(v) {
        const m = (await C.findItems(v.name)).find(x => khoa(x) === khoa(v));
        if (m) { nhoTon(m); return; }
        const n = v.type === 'material' ? null : await C.stockOf(v.id);
        ton.set(khoa(v), n === null ? null : { n, dv: v.unit || '' });
    }
    const hoiTonMoi = ds => Promise.all([...new Map(ds.map(v => [khoa(v), v])).values()].map(hoiTon));
    /** Hàng nào của ds chưa biết tồn thì hỏi ngầm, về tới đâu màn vẽ lại tới đó. */
    function canTon(ds) {
        ds.forEach(v => {
            const k = khoa(v);
            if (!v.id || ton.has(k) || dangHoi.has(k)) return;
            dangHoi.add(k);
            hoiTon(v).catch(() => ton.set(k, null)).then(() => { dangHoi.delete(k); nghe.forEach(f => f(k)); N.refresh(); });
        });
    }
    /** Tồn nhìn từ phiếu đang nhập: { co: xuất được tối đa, con: còn lại sau phiếu này, âm = thiếu }; null = chưa biết. sl = congSl(các dòng của phiếu). */
    function tonPhieu(v, sl) {
        const t = ton.get(khoa(v));
        if (!t) return null;
        const co = t.n + ((S && S.cu.get(khoa(v))) || 0);
        return { co, con: Math.round((co - sl.get(khoa(v))) * 1000) / 1000 };
    }
    const oTon = (n, dv, nhan) => `<small>${nhan || 'Tồn'}</small><b style="font-size:14.5px"${n > 0 ? '' : ' class="hetton"'}>${luong(n, dv)}</b>`;
    const phaiTon = v => { const k = khoa(v), t = ton.get(k); return `<span class="nr" data-p="ton${k}">${t ? oTon(t.n, t.dv || v.unit) : ton.has(k) ? '' : '<small>Tồn</small><b style="font-size:14.5px">…</b>'}</span>`; };

    function theHang(v, sl) {
        const t = tonPhieu(v, sl), thieu = t && t.con < 0;
        const nhan = !(v.qty > 0) ? chip('Chưa nhập số lượng', 'y') : thieu ? chip(`Thiếu ${luong(-t.con, v.unit)}`, 'r') : v.warn ? chip('Giữ giá cũ', 'y') : v.price > 0 ? '' : chip('Chưa có đơn giá', 'y');
        const o = khoCua(v) + (t ? (thieu ? ` · chỉ còn ${luong(t.co, v.unit)}` : ` · ${v.qty > 0 ? 'xuất xong còn' : 'đang còn'} ${luong(v.qty > 0 ? t.con : t.co, v.unit)}`) : '');
        return `<button type="button" class="sec sp" data-do="hang" data-id="${v.key}"><div class="sph"><b>${e(v.name)}</b>${nhan}</div>`
            + `<div class="spq">${v.qty > 0 ? `<b>${luong(v.qty, v.unit)}</b> × ${donGia(v.price)}` : v.price > 0 ? 'Đơn giá ' + donGia(v.price) : 'Chưa có đơn giá'}</div><div class="spq">${o}</div>`
            + (v.qty > 0 ? `<div class="two"><span><small>Thành tiền</small><b class="money">${tien(v.amount)}</b></span><span><small>Khối lượng</small><b>${nf(v.totalWeight, 2)} kg</b></span></div>` : '') + '</button>';
    }
    const dongGon = v => line(e(v.name), `${luong(v.qty, v.unit)} × ${donGia(v.price)}`, nr(tien(v.amount)));

    /* ---------- Phiếu trong lịch sử ---------- */
    const ngayCua = b => b.group_key.slice(0, 10), gioCua = b => b.group_key.slice(11, 16);
    const ma = b => b.group_key + '|' + b.customer_id;
    const timPhieu = k => C.history().find(b => ma(b) === k);
    let chuTim = new WeakMap();     // phiếu → tên khách và tên hàng đã bỏ dấu
    function chuCua(b) {
        if (!chuTim.has(b)) chuTim.set(b, norm([b.customer_short, (dsKhach.find(c => Number(c.id) === Number(b.customer_id)) || {}).name].concat(b.items.map(i => i.product_name)).join(' | ')));
        return chuTim.get(b);
    }
    /** "A, B và 4 món khác, 2 nguyên vật liệu" (lịch sử không kèm tên nguyên vật liệu). Đang tìm thì món khớp đứng trước. */
    function gonTen(b, k) {
        const ds = b.items.filter(i => Number(i.product_id) > 0).map(i => i.product_name), nvl = b.items.length - ds.length;
        if (k) ds.sort((x, y) => (norm(y).indexOf(k) >= 0) - (norm(x).indexOf(k) >= 0));
        return e([ds.length > 3 ? `${ds.slice(0, 2).join(', ')} và ${ds.length - 2} món khác` : ds.join(', '), nvl ? nvl + ' nguyên vật liệu' : ''].filter(Boolean).join(', '));
    }

    /* =================================================================
     *  PHIẾU ĐANG NHẬP: giữ trên điện thoại tới khi ghi xong
     * ================================================================= */
    const kho = window.NVNhap.mo('xuat-kho-ban-hang', D.userId);
    let nhap = suaDuoc ? kho.doc() : null;      // bản cất gần nhất của phiếu chưa ghi
    /** Phiếu đang nằm trong bảng: { sua: phiếu cũ đang sửa hoặc null · ngay: 'YYYY-MM-DDTHH:MM:SS', '' = lấy giờ lúc bấm Ghi
     *  · treo: lần bấm Ghi bị mất kết nối { khoa, kh, tong, chup } · je: bút toán cất kèm phiếu dở, chờ dựng lại · btXong: Promise bút toán đã dựng xong
     *  · (khi sửa) cho: phiếu cũ đang chờ hàng, chưa trừ kho · cu: hàng phiếu cũ đã trừ kho · goc: nội dung lúc mở
     *  · butToan: 'ghi' đúng bút toán đã ghi, 'chua' | 'sai' vừa dựng lại theo mẫu } */
    let S = null;
    let daNhacCat = false;
    const phien = sua => ({ sua: sua || null, ngay: '', treo: null, je: null, btXong: Promise.resolve(), cho: false, cu: new Map(), goc: '', butToan: '' });

    const dongLuu = v => ({ type: v.type, id: v.id, name: v.name, unit: v.unit, qty: v.qty, weight: v.weight, price: v.price, listPrice: v.listPrice, warn: v.warn });
    /** Nội dung phiếu viết thành một chuỗi: so hai lúc xem có gì đổi không. Giá trị bút toán chạy theo phiếu thì không tính. */
    function chup() {
        const t = C.totals();
        return JSON.stringify([C.customer() && C.customer().id, S.sua ? C.stamp() : S.ngay, C.lines().map(v => [v.type, v.id, v.qty, v.weight, v.price]), t.typedWeight && t.weight,
            C.journal().map(b => Object.assign({}, b, { amount: b.hold ? b.amount : 0, hold: '' }))]);
    }
    const trong = () => !C.customer() && !C.lines().length;
    function nhacCat() {
        if (daNhacCat) return;
        daNhacCat = true;
        N.toast('Điện thoại này không cho giữ phiếu nhập dở. Ghi xong rồi hãy đóng trang.', 'r');
    }
    /** Cất phiếu mới đang nhập. Đang sửa phiếu cũ thì không cất. */
    function luu() {
        if (!S || S.sua) return;
        const t = C.totals();
        nhap = trong() ? null : { kh: C.customer(), ngay: S.ngay, ds: C.lines().map(dongLuu), quyTac: C.rule(), kg: t.typedWeight ? t.weight : null, treo: S.treo, luc: homNay(), je: S.je || C.journal() };
        if (!kho.ghi(nhap) && nhap) nhacCat();
    }
    const doi = () => { luu(); N.refresh(); };
    function xoaKho() { nhap = null; kho.ghi(null); }
    /** Trả bảng về trống, bỏ phiếu đang nằm trong đó. */
    function dongPhieu() {
        const s = S;
        S = null;
        C.closeBatch();
        if (s && !s.sua) xoaKho();
        N.refresh();
    }

    /** Bảng trống ngay, các mẫu bút toán về sau; có bút toán cất kèm phiếu thì dựng lại đúng bút toán đó. */
    function dungBang(s, je) {
        s.je = je && je.length ? je : null;
        s.btXong = C.closeBatch().then(() => (S === s && s.je ? C.setJournal(s.je) : null)).then(() => { if (S === s) { s.je = null; doi(); } });
    }
    function phieuMoi() {
        S = phien();
        dungBang(S);
        moForm();
    }
    /** Mở lại phiếu đang nhập dở. */
    async function phieuDo() {
        if (S && !S.sua) { moForm(); return; }          // vẫn còn nguyên trong bảng
        const d = nhap, s = S = phien();
        s.ngay = d.ngay || '';
        s.treo = d.treo || null;
        dungBang(s, d.je);
        if (s.ngay) C.setDateTime(s.ngay);
        if (d.kh) C.putCustomer(d.kh);
        d.ds.forEach(C.putLine);
        if (d.kg !== null) C.setTotalWeight(d.kg);
        C.putRule(d.quyTac);
        moForm();
        if (!s.treo) return;
        try {                                           // lần bấm Ghi trước mất câu trả lời: hỏi luôn máy chủ xem đã vào sổ chưa
            await s.btXong;
            const b = await C.findBatch(s.treo.khoa, s.treo.kh);
            if (S === s && b && cuaToi(b, s.treo)) xongPhieu(s, { cu: b, khac: s.treo.chup !== chup() });
        } catch (err) { /* vẫn chưa có mạng: bấm Ghi thì hỏi lại */ }
    }
    async function nhapPhieu() {
        if (!nhap) { phieuMoi(); return; }
        const v = await P.hoiDo(moTaNhap());
        if (v === 'tiep') await phieuDo();
        if (v === 'bo') { if (S && !S.sua) dongPhieu(); else xoaKho(); phieuMoi(); }
    }
    const moTaNhap = () => [nhap.kh ? e(tenKh(nhap.kh)) : 'Chưa chọn khách hàng', nhap.ds.length ? nhap.ds.length + ' mặt hàng' : '', nhap.luc !== homNay() ? 'để từ ' + ngayGon(nhap.luc) : ''].filter(Boolean).join(' · ');

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    const manDau = {
        title: 'Xuất kho bán hàng',
        live: true,
        body: () => {
            const cho = C.history().filter(b => b.is_shortage).length;
            return (suaDuoc ? sec('Nhập liệu',
                    menu('plus', 'Lập phiếu xuất', 'Khách hàng, hàng hóa, số lượng', { do: 'moi', c: 'cg' })
                    + (D.canOrders ? menu('truck', 'Lấy từ đơn chi nhánh', 'Mở màn Đơn hàng từ chi nhánh', { do: 'don' }) : '')
                    + (nhap ? menu('clock', 'Phiếu đang nhập dở', moTaNhap(), { do: 'do', n: 1, red: 1, c: 'co' }) : '')) : '')
                + sec('Xem', searchIn('Tìm khách, hàng đã xuất…', 'tim')
                    + menu('hist', 'Lịch sử xuất kho', `${C.history().length} phiếu gần nhất`, { do: 'lichsu', c: 'cb' })
                    + (cho ? menu('warn', 'Phiếu thiếu tồn, chưa ghi', suaDuoc ? 'Bổ sung tồn rồi ghi lại' : 'Chưa trừ tồn, chờ bổ sung hàng', { do: 'thieu', n: cho, red: 1, c: 'co' }) : ''))
                + (suaDuoc ? '' : box('g', 'Bạn có quyền xem màn này, chưa có quyền ghi hoặc sửa.'));
        },
        foot: () => foot(suaDuoc ? btn('Lập phiếu xuất', 'pri', 'plus', 'moi') : btn('Lịch sử xuất kho', 'pri', 'hist', 'lichsu')),
        on: {
            moi: () => nhapPhieu(),
            don: () => N.di('?mod=order_management&controllers=order_management&action=branch_orders'),
            do: () => phieuDo(),
            tim: id => moLichSu({ noi: id === 'noi', focus: true }),
            lichsu: () => moLichSu(),
            thieu: () => moLichSu({ thieu: true })
        }
    };

    /* =================================================================
     *  PHIẾU XUẤT (lập mới và sửa phiếu cũ dùng chung)
     * ================================================================= */
    function hoiThoat() {
        return P.hoiGiu({
            dong: row('Khách hàng', C.customer() ? e(tenKh(C.customer())) : 'Chưa chọn') + row('Đã nhập', C.lines().length + ' mặt hàng') + row('Giá trị', tien(C.totals().value), { m: 1 }),
            chua: 'chưa vào sổ và chưa trừ tồn kho', giu: !daNhacCat, luu, bo: dongPhieu
        });
    }
    const dongKg = t => row('Tổng khối lượng', `${nf(t.weight, 2)} kg${t.typedWeight ? `<small>Sửa tay, cộng theo hàng hóa là ${nf(t.rowsWeight)} kg</small>` : ''}`, { i: 'pen', do: 'kg' });

    function moForm() {
        const s = S, sua = s.sua;
        N.open({
            title: sua ? 'Sửa phiếu ' + ngayVN(ngayCua(sua)) : 'Lập phiếu xuất', x: !!sua, live: true,
            dirty: () => (S !== s ? false : !sua ? (trong() ? false : { hoi: hoiThoat })
                : chup() !== s.goc && { title: 'Hủy sửa phiếu?', text: 'Những chỗ vừa sửa chưa lưu vào phiếu này sẽ mất.', ok: 'Hủy sửa', cancel: 'Sửa tiếp' }),
            leave: () => { if (S === s && (sua || trong())) dongPhieu(); },
            body: () => {
                if (S !== s) return '';
                const ds = C.lines(), kh = C.customer(), luc = s.ngay || C.now(), nhac = sua ? [] : C.reminders(), sl = congSl(ds), quyTac = C.rule();
                canTon(ds);
                return (sua ? box('y', '<b>Đang sửa phiếu cũ.</b> ' + (s.cho ? 'Phiếu này đang chờ hàng, chưa trừ tồn. Lưu mà đủ tồn thì máy ghi luôn.' : 'Đổi số lượng làm thiếu tồn thì cả phiếu chuyển thành phiếu chờ.')) : '')
                    + (s.treo ? box('y', `Lần bấm ${sua ? 'Lưu' : 'Ghi'} trước bị mất kết nối, chưa rõ đã vào sổ chưa. Cứ bấm lại: máy tự kiểm tra, không ghi trùng.`) : '')
                    + sec('', row('Khách hàng', kh ? haiTen(kh) : '<span class="or">Chưa chọn</span>', sua ? { i: 'lock' } : { i: 'go', do: 'khach' })
                        + (kh ? row('Địa chỉ', e(kh.address) || 'Chưa có') + row('Người nhận', e(C.receiver(kh)) || 'Chưa có') : '')
                        + row('Ngày giờ ghi', `${thu(luc)}, ${ngayVN(luc)}<small>${s.ngay ? luc.slice(11, 16) : 'Lấy giờ lúc bấm Ghi'}</small>`, { i: 'cal', do: 'ngay' }))
                    + (sua ? '<p class="hint">Sửa phiếu không đổi được khách hàng. Sai khách thì xóa rồi lập phiếu mới.</p>' : '')
                    + (nhac.length ? sec(`Nhắc trước bốc hàng · ${nhac.length}`, nhac.map(r => line(e(r.note), r.customer_id ? 'Riêng khách này' : 'Dùng cho mọi khách', mini('Đã làm', '', { do: 'dalam', id: r.id }), { i: 'warn', ic: 'var(--cam)' })).join('')) : '')
                    + (quyTac === null ? '' : khoiQuyTac(ds, quyTac))
                    + `<div class="gt"><h2>Hàng hóa · ${ds.length}</h2>${ds.length ? '<small>Chạm để sửa</small>' : ''}</div>` + ds.map(v => theHang(v, sl)).join('')
                    + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm hàng hóa</button>`
                    + (quyTac === null ? sec('', row('Quy tắc giá', 'Đang tắt', { i: 'go', do: 'quytac' })) : '')
                    + (sua ? sec('', dongKg(C.totals())) + (s.cho || s.butToan === 'ghi' ? '' : box('y', s.butToan === 'sai' ? 'Bút toán cũ của phiếu này ghi sai số tiền. Máy đã dựng lại theo mẫu và tính lại, bấm Lưu thay đổi để ghi đúng.' : 'Phiếu này chưa có bút toán. Máy đã dựng theo mẫu, bấm Lưu thay đổi để ghi.')) + khoiButToan() : '');
            },
            foot: () => {
                if (S !== s) return '';
                const t = C.totals(), n = C.lines().length;
                return foot(sua ? btn('Hủy sửa', 'out', '', '_dong') + btn('Lưu thay đổi', 'pri', 'ok', 'luu') : btn('Kiểm lại và ghi', 'pri', 'ok', 'kiem'),
                    n ? tong('Giá trị hàng hóa', t.value, `${n} mặt hàng · khối lượng ${nf(t.weight, 2)} kg`) : '');
            },
            on: Object.assign({
                khach: () => chonKhach(),
                ngay: () => chonNgay(),
                dalam: id => daLam(Number(id)),
                them: () => moChonHang(),
                hang: k => moMotHang([k]),
                quytac: () => moQuyTac(),
                dinhmuc: id => { if (sua || daNhacCat) window.open(C.normUrl(id), '_blank'); else { luu(); N.di(C.normUrl(id)); } },
                kiem: () => { const ds = thieu(); if (ds.length) { moThieu(ds); return null; } return duTon(s).then(du => (du ? C.settle().then(() => moKiemLai()) : null)); },
                luu: (id, L) => { const ds = thieu(); if (ds.length) { moThieu(ds); return null; } return luuSua(L); }
            }, viecButToan)
        });
    }

    /** Bỏ một lời nhắc đã làm xong. Lời nhắc dùng chung thì hỏi lại: bỏ là khách khác cũng hết nhắc. */
    async function daLam(id) {
        const r = C.reminders().find(x => Number(x.id) === id), bo = () => C.removeReminder(id).then(k => { if (!k.ok) throw new Error(k.message); });
        if (!r) return;
        if (r.customer_id) { await bo(); N.refresh(); N.motCham(); return; }
        await N.ask({
            title: 'Bỏ lời nhắc này?', text: `<b>${e(r.note)}</b>`, html: box('y', 'Lời nhắc này dùng cho <b>mọi khách</b>. Bỏ đi thì phiếu của khách khác cũng hết nhắc.') + '<p class="hint">Muốn đặt lại thì vào màn Điểm nhắc.</p>',
            ok: 'Bỏ nhắc', cancel: 'Giữ lại', kind: 'dan', icon: 'bin', run: bo
        });
        N.refresh();
    }

    function chonKhach() {
        const s = S, cuoi = new Map();        // khách hàng → phiếu gần nhất
        C.history().forEach(b => { const id = Number(b.customer_id); if (!cuoi.has(id)) cuoi.set(id, b); });
        const gan = [...cuoi].slice(0, 5).map(([id, b]) => ({ id, short_name: b.customer_short, name: b.customer_short }));
        let kw = '', them = [], xong = dsKhach.length > 0, hong = false, lan = 0;         // them: khách máy chủ tìm được ngoài danh sách
        const cua = id => dsKhach.concat(them).find(c => Number(c.id) === Number(id));
        const dong = c => { const b = cuoi.get(Number(c.id)); return line(e(tenKh(c)), [c.name !== tenKh(c) ? e(c.name) : '', b ? 'Xuất lần cuối ' + ngayGon(ngayCua(b)) : ''].filter(Boolean).join('<br>'), goIc, { do: 'chon', id: c.id }); };
        const tai = L => { hong = false; return taiKhach().then(() => { xong = true; }, () => { hong = true; }).then(() => { if (con(L)) L.refresh(); }); };
        const L0 = N.open({
            title: 'Chọn khách hàng', x: true,
            search: {
                ph: 'Gõ hoặc nói tên khách hàng…',
                input: (v, L) => {
                    kw = v; them = [];
                    const n = ++lan;
                    if (kw && dsKhach.length >= 200) C.findCustomers(kw).then(r => { if (n === lan) { them = r; L.refresh(); } }, () => {});        // danh sách tải về chỉ có 200 khách đầu
                    L.refresh();
                }
            },
            body: L => {
                if (hong) return empty('warn', 'Chưa tải được danh sách khách hàng', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>`;
                if (kw && xong) {
                    const k = norm(kw), ds = dsKhach.filter(c => norm(tenKh(c) + ' | ' + c.name).indexOf(k) >= 0);
                    ds.push(...them.filter(c => !ds.some(x => Number(x.id) === Number(c.id))));
                    const p = paging(L, ds, 20, 'khách hàng');
                    return ds.length ? sec(`Tìm thấy · ${ds.length}`, p.ds.map(dong).join('')) + p.html : empty('find', 'Không tìm thấy khách hàng', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`);
                }
                const khac = dsKhach.filter(c => !gan.some(g => g.id === Number(c.id))), p = paging(L, khac, 20, 'khách hàng');
                return (gan.length ? sec('Vừa xuất gần đây', gan.map(g => dong(cua(g.id) || g)).join('')) : '')
                    + (xong ? (khac.length ? sec(`Khách hàng khác · ${khac.length}`, p.ds.map(dong).join('')) + p.html : '') : loading('Đang tải danh sách khách hàng…'));
            },
            on: {
                lai: (id, L) => tai(L),
                chon: async (id, L) => {
                    const r = await C.setCustomer(id);
                    if (!r.ok) throw new Error(r.message);
                    if (S !== s) return;
                    doi();
                    L.close();
                }
            }
        });
        tai(L0);
    }

    async function chonNgay() {
        const s = S, r = await P.ngayGio({
            luc: s.ngay || C.now(), nay: C.now, sua: !!s.sua, dots: [...new Set(C.history().map(ngayCua))],
            note: 'Ngày đã có phiếu xuất kho bán hàng.'
        });
        if (!r || S !== s) return;
        s.ngay = r.ngay;
        C.setDateTime(r.v);
        doi();
    }

    /** Sửa tay tổng khối lượng, như ô Tổng khối lượng trên máy tính. */
    function moKg() {
        const t = C.totals();
        N.sheet({
            title: 'Tổng khối lượng', focus: 'kg',
            body: () => `<label class="row"><span class="l">Tổng khối lượng (kg)</span>${fld('kg', t.weight || '', 'so', { nhan: 'Tổng khối lượng' })}</label><p class="hint">Cộng theo hàng hóa là ${nf(t.rowsWeight)} kg. Sửa tay thì máy giữ số bạn gõ cho tới khi thêm hoặc gỡ mặt hàng.</p>`,
            foot: () => (t.typedWeight ? btn('Cộng lại theo hàng hóa', 'out', '', 'lai') : btn('Thôi', 'out', '', '_dong')) + btn('Xong', 'pri', 'ok', 'xong'),
            on: {
                lai: (id, L) => { C.setTotalWeight(null); L.close(); doi(); },
                xong: (id, L) => {
                    const n = L.num('kg');
                    if (!(n >= 0)) { N.toast('Khối lượng chưa đúng. Gõ số, ví dụ 86,5.', 'r'); L.$('[data-f="kg"]').focus(); return; }
                    if (n !== t.weight) C.setTotalWeight(n);
                    L.close();
                    doi();
                }
            }
        });
    }

    /** Những chỗ còn thiếu nên chưa ghi được: [{ t, s, toi: 'khach' | 'them' | khóa dòng }]. */
    function thieu() {
        const ds = C.lines(), ra = [];
        if (!C.customer()) ra.push({ t: 'Chưa chọn khách hàng', s: 'Mỗi phiếu xuất cho một khách hàng', toi: 'khach' });
        if (!ds.length) ra.push({ t: 'Chưa có hàng hóa nào', s: 'Thêm ít nhất một mặt hàng', toi: 'them' });
        return ra.concat(ds.filter(v => !v.id || !(v.qty > 0)).map(v => ({ t: e(v.name), s: v.id ? 'Số lượng phải lớn hơn 0' : 'Hàng này không có trong danh mục, gỡ rồi chọn lại', toi: v.key })));
    }
    const moThieu = ds => P.chuaGhi(ds, i => {
        const x = ds[i].toi;
        if (x === 'khach') chonKhach(); else if (x === 'them') moChonHang(); else moMotHang(ds.slice(i).map(m => m.toi), 'còn thiếu');
    });

    /* ---------- Bút toán: dùng chung cho màn Sửa phiếu và màn Kiểm lại ---------- */
    function khoiButToan() {
        const b = C.journal()[0], gt = Math.round(C.totals().value), von = J.doc().some(x => x.no === GIA_VON && x.gt > 0);
        return J.khoi('buttoan')
            + (b && b.hold && b.debit !== GIA_VON && b.amount !== gt ? box('y', `Bút toán đầu đang là ${tien(b.amount)} ${b.hold === 'tay' ? 'do bạn sửa tay' : 'như lần ghi trước'}, khác giá trị hàng hóa ${tien(gt)}.`) + `<div class="fb">${btn('Cho máy tính lại giá trị', 'out', 'hist', 'tinhlai')}</div>` : '')
            + (von ? sec('', line('Vì sao giá vốn là số này?', 'Xem cách tính từng mặt hàng', goIc, { i: 'info', do: 'visao' })) : '');
    }
    const viecButToan = {
        kg: () => moKg(),
        buttoan: () => J.mo({ nhac: 'Bút toán doanh thu chạy theo giá trị hàng hóa. Bút toán Nợ 632 chạy theo giá vốn. Bạn sửa tay thì máy giữ số đã sửa.', xong: doi }),
        tinhlai: () => { C.followJournal(); doi(); },
        visao: () => moViSao()
    };
    function moViSao() {
        const ds = C.lines(), hang = new Map(ds.map(v => [khoa(v), v])), but = J.doc(), von = but.find(b => b.no === GIA_VON), thuB = but.find(b => b.no !== GIA_VON && b.co);
        let xem = 'von', d = null, hong = false;
        const lay = L => C.explain().then(r => { d = r; hong = !r; }, () => { hong = true; }).then(() => { if (con(L)) L.refresh(); });
        const tomTat = (nhan, n, phu) => `<section class="sec sum"><small>${nhan}</small><b class="big money">${tien(n)}</b><small>${phu}</small></section>`;
        const dongVon = r => { const v = hang.get(khoa(r)) || r; return line(e(v.name), `${luong(r.qty, v.unit)} × ${tien(r.unit_cost)}<br>${r.type === 'material' ? 'Giá mua gần nhất' : `Nguyên liệu ${tien(r.material_cost)}<br>Sản xuất ${tien(r.overhead)}`}`, nr(tien(r.line_cost))); };
        const L0 = N.open({
            title: 'Vì sao có số này',
            body: () => tabs([['von', `Giá vốn (${GIA_VON})`], ['thu', 'Doanh thu' + (thuB ? ` (${e(thuB.co)})` : '')]], xem, 'xem') + (xem === 'thu'
                ? tomTat('Tổng giá trị hàng hóa', C.totals().value, `Đơn giá × số lượng, cộng ${ds.length} mặt hàng`) + sec('Từng mặt hàng', ds.map(dongGon).join(''))
                : hong ? empty('warn', 'Chưa tính được giá vốn', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>` : !d ? loading('Đang tính giá vốn…')
                    : tomTat('Tổng giá vốn hàng bán', d.total, `Giá vốn mỗi đơn vị × số lượng, cộng ${d.rows.length} mặt hàng`)
                        + (von && von.gt !== Math.round(d.total) ? box('y', `Bút toán đang là ${tien(von.gt)}. Số ở trên tính theo giá vốn hôm nay.`) : '')
                        + sec('Từng mặt hàng', d.rows.map(dongVon).join(''))
                        + '<p class="hint">Thành phẩm: tiền nguyên liệu theo định mức cộng chi phí sản xuất. Nguyên vật liệu: giá mua gần nhất đã gồm chi phí mua.</p>'),
            on: { xem: (id, L) => { xem = id; L.refresh(); }, lai: (id, L) => { hong = false; L.refresh(); return lay(L); } }
        });
        lay(L0);
    }

    /* =================================================================
     *  QUY TẮC GIÁ: đơn giá = giá vốn cộng thêm phần trăm
     * ================================================================= */
    function khoiQuyTac(ds, pt) {
        const giu = ds.filter(v => v.warn), nvl = ds.filter(v => v.type === 'material').length;
        return sec('', row('Quy tắc giá', `Giá vốn cộng ${nf(pt)}%`, { i: 'go', do: 'quytac' }))
            + (giu.length ? box('y', `<b>${giu.length} sản phẩm đang giữ đơn giá theo danh sách.</b><br>${giu.map(v => `${e(v.name)}: ${e(v.warn)}.`).join('<br>')}<br>${D.canViewNorm ? 'Bổ sung ở màn Định mức' : 'Báo người phụ trách màn Định mức bổ sung'} rồi bấm Áp dụng lại.`)
                + (D.canViewNorm ? sec('', giu.map(v => line('Xem Định mức', e(v.name), goIc, { i: 'box', do: 'dinhmuc', id: v.id })).join('')) : '') : '')
            + (nvl ? `<p class="hint">${nvl} dòng nguyên vật liệu không áp quy tắc, giữ đơn giá theo danh sách.</p>` : '');
    }
    function moQuyTac() {
        const ds = C.lines().filter(v => v.id && v.type !== 'material'), dang = C.rule();
        let von = null, hong = false;
        const truoc = v => (v.listPrice === null ? v.price : v.listPrice);
        const xem = p => (!ds.length ? '<p class="hint">Phiếu chưa có sản phẩm nào. Áp dụng trước cũng được, chọn sản phẩm là đơn giá tự tính theo quy tắc.</p>'
            : hong ? '<p class="hint dt">Chưa lấy được giá vốn để xem trước. Kiểm tra mạng rồi mở lại.</p>' : !von ? '<p class="hint">Đang xem giá vốn…</p>'
                : p === null ? '<p class="hint">Gõ phần trăm để xem trước giá mới.</p>' : ds.map(v => {
                    const moi = C.rulePrice(von[v.id], p);
                    return moi > 0 ? line(e(v.name), `${donGia(v.price)} → <b>${donGia(moi)}</b>`) : line(e(v.name), `Giữ ${donGia(truoc(v))}, ${e(C.costProblem(von[v.id]))}`, ic('warn', 19, 'var(--cam)'));
                }).join(''));
        const phanTram = L => C.parsePercent(L.val('pt'));
        const L0 = N.sheet({
            title: 'Quy tắc giá', focus: 'pt',
            body: L => { const p = L.$('[data-f="pt"]') ? phanTram(L) : dang === null ? C.lastPercent() : dang; return `<label class="phan"><span>Cộng thêm từ giá vốn</span>${fld('pt', p === null ? '' : p, 'so', { nhan: 'Phần trăm cộng thêm từ giá vốn' })}<b>%</b></label><p class="hint">Đơn giá = Giá vốn + phần trăm này, làm tròn đến 1.000&nbsp;₫. Giá vốn lấy theo màn Định mức.</p><div data-p="xem">${xem(p)}</div>`; },
            foot: () => (dang === null ? btn('Thôi', 'out', '', '_dong') : btn('Bỏ quy tắc', 'out', '', 'bo')) + btn('Áp dụng', 'pri', 'ok', 'ap'),
            input: (f, x, L) => L.set('xem', xem(phanTram(L))),
            on: {
                bo: (id, L) => { C.ruleOff(); L.close(); doi(); },
                ap: async (id, L) => {
                    const p = phanTram(L);
                    if (p === null) { N.toast('Gõ phần trăm từ 0 tới 1000, ví dụ 5 hoặc 7,5.', 'r'); L.$('[data-f="pt"]').focus(); return; }
                    const ok = await C.setRule(p);
                    doi();
                    if (!ok) throw new Error('Không lấy được giá vốn nên chưa áp quy tắc giá. Đơn giá giữ theo danh sách.');
                    L.close();
                }
            }
        });
        if (ds.length) C.costs(ds.map(v => v.id)).then(r => { von = r; }, () => { hong = true; }).then(() => { if (con(L0)) L0.set('xem', xem(phanTram(L0))); });
    }

    /* =================================================================
     *  CHỌN HÀNG
     * ================================================================= */
    /** Sản phẩm đã xuất, mới nhất trước: cho khách đang chọn; họ chưa có phiếu nào thì lấy chung mọi khách. Lịch sử không kèm tên nguyên vật liệu nên bỏ qua. */
    function hayXuat() {
        const kh = C.customer(), gom = ds => {
            const co = new Map();
            ds.forEach(b => b.items.forEach(i => { const id = Number(i.product_id); if (id > 0 && !co.has(id)) co.set(id, { type: 'product', id, name: i.product_name, qty: Number(i.quantity), ngay: ngayCua(b) }); }));
            return [...co.values()];
        };
        const rieng = kh ? gom(C.history().filter(b => Number(b.customer_id) === Number(kh.id))) : [];
        return rieng.length ? ['Hay xuất cho khách này', rieng] : ['Mới xuất gần đây', gom(C.history())];
    }

    function moChonHang() {
        const [nhom, hay] = hayXuat(), chon = new Map(), vuaThem = [];       // chon: khoa → hàng đang tích
        let co = new Set(C.lines().map(khoa)), kw = '', ds = [], dang = false, hong = false, lan = 0;
        const dong = (v, phu) => {
            const k = khoa(v), roi = co.has(k), on = roi || chon.has(k);
            return `<button type="button" class="nl${roi ? ' dis' : ''}" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-do="tich" data-id="${k}"${roi ? ' disabled' : ''}><span class="tick${on ? ' on' : ''}">${ic('ok', 16)}</span><span class="mt"><b>${e(v.name)}</b><small>${roi ? 'Đã có trong phiếu' : phu}</small></span>${phaiTon(v)}</button>`;
        };
        const themMoi = () => (D.canQuickAdd ? add('Thêm sản phẩm mới', 'plus', 'moi') : '');
        /** Tìm theo chữ đang gõ; câu trả lời của lần gõ trước về trễ thì bỏ. */
        const tim = l => {
            const n = ++lan;
            ds = []; hong = false; dang = !!kw;
            l.refresh();
            return !kw ? null : C.findItems(kw).then(r => { if (n !== lan) return; ds = r; ds.forEach(nhoTon); dang = false; l.refresh(); },
                err => { if (n !== lan) return; dang = false; hong = true; l.refresh(); N.fail(err); });
        };
        const veTon = k => { const t = ton.get(k); L.set('ton' + k, t ? oTon(t.n, t.dv) : ''); };
        const L = N.open({
            title: 'Chọn hàng hóa', x: true,
            dirty: () => chon.size > 0 && { title: 'Bỏ các món vừa tích?', text: `${chon.size} mặt hàng đã tích chưa thêm vào phiếu.`, ok: 'Bỏ', cancel: 'Chọn tiếp' },
            leave: () => { lan++; nghe.delete(veTon); },
            search: { ph: 'Gõ hoặc nói tên hàng…', focus: !hay.length, input: (v, l) => { kw = v; tim(l); } },
            body: l => {
                if (kw) {
                    if (dang) return loading('Đang tìm…');
                    if (hong) return empty('warn', 'Chưa tìm được', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'timlai')}</div>`;
                    if (!ds.length) return empty('find', 'Không tìm thấy hàng hóa', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`) + (D.canQuickAdd ? sec('', themMoi()) : '');
                    return sec(`Tìm thấy · ${ds.length}`, ds.map(v => dong(v, `${v.type === 'material' ? 'Nguyên vật liệu' : 'Thành phẩm'} · ${khoCua(v)}`)).join('') + themMoi())
                        + `<p class="hint">${ds.length >= 15 ? 'Chỉ hiện 15 hàng đầu, gõ thêm chữ để ra đúng món. ' : ''}Máy tìm thành phẩm trước. Không có thành phẩm nào khớp thì tìm sang nguyên vật liệu ở Kho NVL.</p>`;
                }
                if (!hay.length) return '<p class="hint">Gõ tên hàng để tìm.</p>' + (D.canQuickAdd ? sec('', themMoi()) : '');
                const p = paging(l, hay, 20, 'mặt hàng');
                setTimeout(() => canTon(p.ds), 0);
                return sec(nhom, p.ds.map(v => dong(v, `${ngayGon(v.ngay)} xuất ${luong(v.qty, (ton.get(khoa(v)) || {}).dv)}`)).join('')) + p.html + '<p class="hint">Hàng khác thì gõ tên ở ô tìm. Tích nhiều món rồi thêm một lượt.</p>';
            },
            foot: () => foot(btn(chon.size ? `Thêm ${chon.size} mặt hàng` : 'Tích món cần thêm', 'pri', chon.size ? 'plus' : '', { do: 'them', off: !chon.size })),
            on: {
                tich: (k, l) => { if (!chon.delete(k)) chon.set(k, ds.concat(hay).find(v => khoa(v) === k)); l.refresh(); },
                them: (id, l) => them(l),
                timlai: (id, l) => tim(l),
                moi: () => moThemSp(kw, v => { chon.set(khoa(v), v); return them(L); })
            }
        });
        nghe.add(veTon);
        async function them(l) {
            for (const [k, v] of [...chon]) {
                const r = await C.addLine(v.type, v.id, v.name);        // mất mạng giữa chừng: món nào vào rồi thì thôi, còn lại vẫn tích
                if (!r.ok) throw new Error(`${v.name}: ${r.message}`);
                vuaThem.push(r.key);
                chon.delete(k);
                co = new Set(C.lines().map(khoa));
                doi();
                if (con(l)) l.refresh();
            }
            l.close();
            moMotHang(vuaThem, 'vừa chọn');
        }
    }

    /** Thêm nhanh sản phẩm vào danh mục (quản trị và người được giao sửa màn này). xong(hàng) → Promise: đưa luôn vào phiếu. */
    function moThemSp(ten, xong) {
        const loai = [...document.querySelectorAll('#qap-form select[name=category_id] option')].filter(o => o.value).map(o => ({ id: o.value, t: e(o.textContent.trim()) }));
        const dv = P.donVi(donViSan, 'gói'), x = { ten, loai: null, kg: '', gia: '' };
        const nhacO = (cau, L, o) => { N.toast(cau, 'r'); L.$(`[data-f="${o}"]`).focus(); };
        N.open({
            title: 'Thêm nhanh sản phẩm', x: true, focus: ten ? '' : 'ten',
            dirty: () => x.ten !== ten || !!x.loai || x.kg !== '' || x.gia !== '' || dv.dv !== 'gói',
            body: () => sec('', field('Tên sản phẩm *', 'ten', x.ten, 'chu', { max: 255 }) + row('Danh mục *', x.loai ? x.loai.t : '<span class="or">Chưa chọn</span>', { i: 'go', do: 'loai' }) + dv.html())
                + sec('', `<div class="row"><span class="l">Khối lượng (kg)</span>${fld('kg', x.kg, 'so', { nhan: 'Khối lượng' })}</div><div class="row"><span class="l">Giá xuất xưởng</span>${fld('gia', x.gia, 'tien', { nhan: 'Giá xuất xưởng' })}</div>`)
                + box('y', 'Sản phẩm mới có tồn 0. Hãy nhập kho trước khi bấm Ghi, nếu không cả phiếu sẽ bị báo thiếu tồn.')
                + '<p class="hint">Trùng tên với sản phẩm đã có thì máy không tạo thêm, bạn chọn sản phẩm cũ trong danh sách.</p>',
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Thêm vào phiếu', 'pri', 'ok', 'them')),
            input: (f, o) => {
                dv.input(f, o);
                if (f === 'ten') x.ten = o.value;
                if (f === 'kg') x.kg = o.value.trim() === '' ? '' : so(o.value);
                if (f === 'gia') x.gia = o.value === '' ? '' : Number(o.value.replace(/\D/g, ''));
            },
            on: Object.assign({
                loai: async (id, L) => { const v = await N.options({ title: 'Danh mục sản phẩm', items: loai }); if (v) { x.loai = loai.find(m => m.id === v); L.refresh(); } },
                them: async (id, L) => {
                    const t = x.ten.replace(/\s+/g, ' ').trim();
                    if (!t) { nhacO('Nhập tên sản phẩm.', L, 'ten'); return; }
                    if (!x.loai) { N.toast('Chọn danh mục.', 'r'); return; }
                    if (x.kg !== '' && !(x.kg >= 0)) { nhacO('Khối lượng phải là số, ví dụ 0,5.', L, 'kg'); return; }
                    let r;
                    try { r = await C.quickAdd({ name: t, categoryId: x.loai.id, unit: dv.dv, weight: x.kg, price: x.gia }); } catch (err) { throw new Error('Mất kết nối, chưa rõ đã thêm hay chưa. Tìm lại tên này trong danh sách trước khi thêm lần nữa.'); }
                    if (!r || !r.success) throw new Error((r && r.message) || 'Không thêm được sản phẩm.');
                    L.close();
                    try { await xong({ type: 'product', id: Number(r.id), name: r.name, unit: dv.dv }); } catch (err) { throw new Error(`Đã thêm “${r.name}” vào danh mục nhưng chưa đưa vào phiếu được. Bấm Thêm lần nữa.`); }
                    N.toast(`Đã thêm “${r.name}” vào danh mục. Tồn đang là 0, nhớ nhập kho trước khi Ghi.`);
                }
            }, dv.on)
        });
    }

    /* =================================================================
     *  MỘT MẶT HÀNG
     * ================================================================= */
    /** Nhập số lượng, giá, khối lượng của một hoặc nhiều dòng nối tiếp nhau. Gõ tới đâu ghi vào phiếu tới đó. nhom: 'vừa chọn', 'còn thiếu'. */
    function moMotHang(ks, nhom) {
        let i = 0;
        const doc = () => C.line(ks[i]);
        const dat = (o, L) => { C.setLine(ks[i], o); luu(); tinhLai(L); };
        const cuaKho = v => tonPhieu(v, congSl(C.lines()));
        const dongKho = (v, t) => line(khoCua(v), nhom && ks.length > 1 ? `Món ${i + 1} trong ${ks.length} món ${nhom}` : '', `<span class="nr">${t ? oTon(t.co, v.unit, S.cu.has(khoa(v)) ? 'Xuất được' : 'Tồn') : ''}</span>`, { i: 'box' });
        const conLai = (v, t) => (!t ? (ton.has(khoa(v)) ? 'chưa tra được tồn' : '…') : t.con < 0 ? `<span class="dt">Thiếu ${luong(-t.con, v.unit)}</span>` : luong(t.con, v.unit));
        const giaCu = v => (v.listPrice === null ? '' : v.warn ? `<p class="hint">Đang giữ giá theo danh sách: ${e(v.warn)}.</p>` : row('Giá theo danh sách', donGia(v.listPrice)));
        /** Tính lại các con số trên màn, không vẽ lại ô đang gõ. */
        function tinhLai(L) {
            const v = doc(), t = cuaKho(v);
            L.set('kho', dongKho(v, t));
            L.set('con', conLai(v, t));
            L.set('giacu', giaCu(v));
            L.set('cakg', nf(v.totalWeight, 2) + ' kg');
            L.set('tong', tong('Thành tiền', v.amount));
        }
        const veTon = k => { const v = doc(); if (v && khoa(v) === k) tinhLai(L0); };
        const L0 = N.open({
            title: () => (doc() || { name: 'Hàng hóa' }).name,
            focus: doc().qty > 0 ? '' : 'sl',
            leave: () => { nghe.delete(veTon); doi(); },
            body: () => {
                const v = doc(), t = cuaKho(v);
                return sec('', `<div data-p="kho">${dongKho(v, t)}</div>`)
                    + sec('Số lượng và giá', `<div class="row"><span class="l">Số lượng${v.unit ? ` (${e(v.unit)})` : ''}</span>${step('sl', v.qty || '', { b: N.buoc(v.qty), nhan: 'Số lượng' })}</div>`
                        + row('Xuất xong còn', `<span data-p="con">${conLai(v, t)}</span>`)
                        + `<div class="row"><span class="l">Đơn giá</span>${fld('gia', v.price || '', 'gia', { nhan: 'Đơn giá' })}</div><div data-p="giacu">${giaCu(v)}</div>`)
                    + sec('Khối lượng', `<div class="row"><span class="l">Mỗi ${tenDv(v)} (kg)</span>${fld('kg', v.weight || '', 'so', { nhan: 'Khối lượng mỗi đơn vị' })}</div>`
                        + row('Cả mặt hàng', `<span data-p="cakg">${nf(v.totalWeight, 2)} kg</span>`) + row('Đơn vị', e(v.unit) || 'chưa có', v.id ? { i: 'pen', do: 'dv' } : null));
            },
            foot: () => { const het = i >= ks.length - 1; return foot(btn('Gỡ', 'red', 'bin', 'go') + btn(het ? 'Xong' : 'Xong, món kế', 'pri', het ? 'ok' : 'go', 'xong'), `<div data-p="tong">${tong('Thành tiền', doc().amount)}</div>`); },
            input: (f, x, L) => {
                const trongO = x.value.trim() === '', n = trongO ? 0 : so(x.value);
                if (!(n >= 0) || (f === 'sl' && n > SL_TOI_DA)) return;
                dat(f === 'sl' ? { qty: n } : f === 'gia' ? { price: n } : { weight: n }, L);
            },
            change: (f, x, L) => {
                if (x.value.trim() === '') return;
                const n = so(x.value), v = doc(), dung = f === 'sl' ? v.qty : f === 'gia' ? v.price : v.weight, tron = Math.round(dung * 1000) / 1000;
                if (n === dung && (f !== 'kg' || tron === dung)) return;
                const sai = !(n >= 0) || (f === 'sl' && n > SL_TOI_DA);       // gõ sai: trả về số đúng gần nhất; quá nhiều số lẻ: hiện số máy đã làm tròn
                if (f === 'kg' && !sai) dat({ weight: tron }, L);
                x.value = f === 'gia' ? nf(dung, 2) : oSo((f === 'kg' ? tron : dung) || '');
                N.toast(sai ? (f === 'sl' ? (n > SL_TOI_DA ? 'Số lượng lớn quá.' : 'Số lượng chưa đúng. Gõ số, ví dụ 12,5.') : f === 'gia' ? 'Đơn giá chưa đúng.' : 'Khối lượng chưa đúng. Gõ số, ví dụ 0,5.')
                    : `Ghi được tối đa ${f === 'kg' ? 3 : 2} số lẻ, máy làm tròn thành ${x.value}.`, sai ? 'r' : '');
            },
            on: {
                dv: (id, L) => moDonVi(ks[i], L),
                go: async (id, L) => {
                    const v = doc();
                    if (v.qty > 0 && !await N.ask({ title: 'Gỡ khỏi phiếu?', text: `<b>${e(v.name)}</b><br>${luong(v.qty, v.unit)} × ${donGia(v.price)}`, ok: 'Gỡ', kind: 'dan', icon: 'bin' })) return;
                    C.removeLine(ks[i]);
                    ks = ks.filter((k, n) => n !== i);
                    if (i >= ks.length) L.close(); else sang(L);
                    N.toast(`Đã gỡ ${v.name} khỏi phiếu.`);
                },
                xong: (id, L) => { if (i >= ks.length - 1) L.close(); else { i++; sang(L); } }
            }
        });
        function sang(L) {
            doi();
            L.refresh();
            L.$('main').scrollTop = 0;
            if (!(doc().qty > 0)) L.$('[data-f="sl"]').focus({ preventScroll: true });
            canTon([doc()]);
        }
        nghe.add(veTon);
        canTon([doc()]);
    }

    function moDonVi(key, L) {
        const v = C.line(key);
        P.doiDonVi({
            ten: v.name, dv: v.unit, ds: donViSan,
            note: `Đơn vị nằm trong danh mục ${v.type === 'material' ? 'nguyên vật liệu' : 'sản phẩm'}: đổi ở đây thì mọi màn đều đổi theo. Số lượng và giá giữ nguyên.`,
            doi: u => C.setUnit(key, u).then(r => { if (!r.ok) throw new Error(r.message); doi(); L.refresh(); })
        });
    }

    /* =================================================================
     *  KIỂM LẠI VÀ GHI
     * ================================================================= */
    /** Hàng của phiếu đang thiếu tồn: [{ v: dòng đầu của hàng đó, can: tổng cần, co: kho xuất được }]. */
    function thieuTon() {
        const ds = C.lines(), sl = congSl(ds), dau = new Map(ds.slice().reverse().map(v => [khoa(v), v]));
        return [...sl].map(([k, can]) => ({ v: dau.get(k), can, t: tonPhieu(dau.get(k), sl) })).filter(x => x.t && x.t.con < 0).map(x => ({ v: x.v, can: x.can, co: x.t.co }));
    }
    /** Lấy tồn mới nhất rồi xem phiếu có đủ hàng không. Thiếu thì mở khung hỏi: lưu chờ hay sửa số lượng. Trả true = đủ, ghi được. */
    async function duTon(s) {
        await s.btXong;
        await hoiTonMoi(C.lines());
        if (S !== s) return false;
        N.refresh();
        const ds = thieuTon();
        if (ds.length) moThieuTon(s, ds);
        return !ds.length;
    }
    const dongThieu = (ten, dv, can, co) => line(e(ten), `Cần ${luong(can, dv)}, kho ${co > 0 ? 'còn ' + luong(co, dv) : 'đã hết'}`, chip('Thiếu ' + nf(can - co), 'r'), { i: 'warn', ic: 'var(--dochu)' });
    function moThieuTon(s, ds) {
        N.sheet({
            title: `${ds.length} mặt hàng thiếu tồn`,
            body: () => ds.map(x => dongThieu(x.v.name, x.v.unit, x.can, x.co)).join('')
                + box('y', (s.sua && !s.cho ? 'Lưu chờ thì <b>cả phiếu chuyển thành phiếu chờ</b>: tồn đã trừ được cộng trả lại, bút toán của phiếu bị xóa.' : 'Lưu chờ thì <b>cả phiếu chưa trừ tồn, chưa có bút toán</b>.') + ' Khi đủ hàng, mở mục “Phiếu thiếu tồn” rồi bấm Ghi lại.'),
            foot: () => btn('Lưu chờ bổ sung', 'out', '', 'cho') + btn('Sửa số lượng', 'pri', 'pen', 'sua'),
            on: {
                cho: async () => { xongPhieu(s, await gui(s)); },
                sua: (id, L) => { L.close(); moMotHang(ds.map(x => x.v.key), 'thiếu tồn'); }
            }
        });
    }

    /** ghiLai: mở thẳng từ phiếu chờ, không có màn Phiếu xuất ở dưới. */
    function moKiemLai(ghiLai) {
        const s = S;
        N.open({
            title: 'Kiểm lại trước khi ghi', live: true,
            leave: () => { if (ghiLai && S === s) dongPhieu(); },
            body: () => {
                if (S !== s) return '';
                const ds = C.lines(), kh = C.customer(), luc = s.ngay || C.now(), xem = ds.filter(v => !(v.price > 0));
                return sec('Phiếu xuất', row('Khách hàng', haiTen(kh)) + row('Người nhận', e(C.receiver(kh)) || 'Chưa có') + row('Ngày giờ ghi', `${ngayVN(luc)} ${s.ngay ? luc.slice(11, 16) : '<small>Lấy giờ lúc bấm Ghi</small>'}`))
                    + sec(`Hàng hóa · ${ds.length}`, ds.map(dongGon).join('') + dongKg(C.totals()))
                    + (xem.length ? sec(`Nên xem lại · ${xem.length}`, xem.map(v => line(e(v.name), 'Đơn giá đang là 0 ₫', chip('Chưa có giá', 'y') + goIc, { do: 'hang', id: v.key })).join('')) : '')
                    + khoiButToan();
            },
            foot: () => (S === s ? foot(btn(ghiLai ? 'Thôi' : 'Quay lại sửa', 'out', '', '_dong') + btn('Ghi', 'pri', 'ok', 'ghi'), tong('Giá trị hàng hóa', C.totals().value)) : ''),
            on: Object.assign({
                hang: k => moMotHang([k]),
                ghi: () => { const ds = thieu(); if (ds.length) { moThieu(ds); return null; } return gui(s).then(r => xongPhieu(s, r)); }
            }, viecButToan)
        });
    }

    const tongCua = b => b.items.reduce((a, i) => a + Number(i.total_amount), 0);
    /** Phiếu b đọc từ máy chủ có đúng là phiếu mình vừa gửi không (máy khác có thể ghi cùng khách, cùng giây). */
    const cuaToi = (b, t) => Math.abs(tongCua(b) - t.tong) <= 1;
    /** Gửi phiếu trong bảng. Mất kết nối thì giữ lại dấu vết (s.treo) để lần bấm sau hỏi máy chủ trước, không ghi trùng. */
    async function gui(s) {
        await s.btXong;
        if (s.treo && !(s.sua && s.treo.khoa === s.sua.group_key)) {
            const b = await C.findBatch(s.treo.khoa, s.treo.kh);
            if (b && cuaToi(b, s.treo)) return { cu: b, khac: s.treo.chup !== chup() };
        }
        if (!s.sua && (!s.ngay || s.ngay > C.now())) C.setDateTime(C.now());
        while (C.history().some(b => b.group_key === C.stamp() && !(s.sua && ma(b) === ma(s.sua)))) C.setDateTime(P.them1Giay(C.stamp()));      // hai phiếu cùng giây sẽ dính làm một
        await C.journalReady();
        await C.settle();
        const ds = C.lines(), sl = congSl(ds), kh = C.customer(), kq = { khoa: C.stamp(), kh, tong: C.totals().value, ds, con: [...new Map(ds.map(v => [khoa(v), v])).values()].map(v => ({ v, t: tonPhieu(v, sl) })) };
        s.treo = { khoa: kq.khoa, kh: Number(kh.id), tong: kq.tong, chup: chup() };
        luu();
        let r;
        try { r = await C.save(); } catch (err) { doi(); throw err; }
        if (!r.ok) { s.treo = null; doi(); throw new Error(r.message); }
        return Object.assign(kq, { cho: r.waiting, thieu: r.shortages });
    }
    /** Phiếu tìm lại được sau khi mất kết nối chưa có trong lịch sử đang hiện: tự thêm một dòng, bỏ dòng cu nếu phiếu vừa đổi ngày. */
    function themLichSu(b, cu) {
        const ds = C.history(), kh = b.customer, tong = tongCua(b), nay = b.group_key.slice(0, 10) === homNay();
        const moi = {
            group_key: b.group_key, created_at: b.group_key, date_display: nay ? 'Hôm nay' : '', date_color: nay ? 'fresh' : 'old', customer_id: Number(kh.id), customer_short: tenKh(kh), customer_color: '#000000',
            total: tong, total_fmt: nf(tong, 0) + ' đ', summary: b.invoice ? '' : 'Chưa ghi dữ liệu do có hàng hóa đang thiếu tồn', is_shortage: !b.invoice,
            items: b.items.map(i => ({ export_id: i.export_id, product_id: i.type === 'product' ? i.id : 0, product_name: i.name, quantity: i.quantity, unit_price: i.unit_price, total_amount: i.total_amount }))
        };
        [cu, moi].forEach(x => { const i = x ? ds.findIndex(y => ma(y) === ma(x)) : -1; if (i >= 0) ds.splice(i, 1); });
        ds.push(moi);
        ds.sort((x, y) => (x.group_key < y.group_key ? 1 : -1));
    }
    /** Đã vào sổ: dọn phiếu khỏi bảng và điện thoại, mở màn Kết quả. */
    function xongPhieu(s, r) {
        if (r.cu) {
            themLichSu(r.cu, s.sua);
            r = { khoa: r.cu.group_key, kh: r.cu.customer, tong: tongCua(r.cu), ds: r.cu.items.map(tuPhieu), con: [], cho: !r.cu.invoice, thieu: [], truoc: true, khac: r.khac };
        }
        dongPhieu();
        quen();
        N.root();
        moKetQua(Object.assign(r, { sua: !!s.sua, moi: !s.sua || s.cho }));
    }
    async function luuSua(L) {
        const s = S;
        if (s.butToan === 'ghi' && chup() === s.goc) { dongPhieu(); L.close(); N.toast('Phiếu không có gì thay đổi.'); return; }
        if (await duTon(s)) xongPhieu(s, await gui(s));
    }

    function moKetQua(k) {
        const hang = new Map(k.ds.map(v => [khoa(v), v])), sau = k.con.filter(x => x.t), noi = [...new Set(sau.map(x => khoCua(x.v)))];
        const thieu = [...new Map(k.cho ? k.thieu.map(x => [khoa(x), x]) : []).values()];          // một hàng nằm nhiều dòng: lấy lần báo cuối, số đã cộng dồn
        const lay = giuPhieu(k.khoa, k.kh.id);
        lay().catch(() => {});                  // lấy sẵn, bấm Gửi hoặc In là có ngay
        N.open({
            title: 'Kết quả', done: true, live: true,
            body: () => `<div class="done${k.cho ? ' vang' : ''}"><span>${ic(k.cho ? 'clock' : 'ok', 38)}</span><h2>${k.cho ? 'Đã lưu phiếu chờ' : k.moi ? 'Đã xuất kho' : 'Đã lưu phiếu'}</h2><b class="big money">${tien(k.tong)}</b><small>${e(tenKh(k.kh))} · ${ngayVN(k.khoa)} ${k.khoa.slice(11, 16)}</small></div>`
                + (k.truoc ? box(k.khac ? 'y' : 'g', k.khac ? 'Phiếu đã vào sổ từ lần bấm trước. <b>Những chỗ sửa sau lần đó chưa được ghi</b>: bấm Xem phiếu rồi Sửa phiếu.' : 'Phiếu đã vào sổ từ lần bấm trước, chỉ mất câu trả lời của máy chủ. Máy không ghi trùng.') : '')
                + (k.cho ? (thieu.length ? sec(`Thiếu tồn · ${thieu.length}`, thieu.map(x => { const v = hang.get(khoa(x)); return dongThieu(v.name, v.unit, Number(x.requested), Number(x.available)); }).join('')) : '')
                        + box('y', 'Cả phiếu <b>chưa trừ tồn, chưa có bút toán</b>. Khi đủ hàng, mở mục “Phiếu thiếu tồn” rồi bấm Ghi lại.')
                    : (sau.length ? sec(`${noi.length > 1 ? 'Kho' : noi[0]} sau khi xuất`, sau.map(x => row(e(x.v.name), 'còn ' + luong(x.t.con, x.v.unit))).join('')) : ''))
                + sec('', line('Gửi phiếu xuất kho', 'Gửi ảnh phiếu cho khách hoặc người bốc hàng', goIc, { i: 'share', do: 'gui' }) + line('In phiếu', 'Khổ A4', goIc, { i: 'in', do: 'in' })),
            foot: () => foot(btn('Xem phiếu', 'out', '', 'phieu') + (k.sua ? btn('Về lịch sử', 'pri', 'hist', 'lichsu') : btn('Lập phiếu nữa', 'pri', 'plus', 'nua'))),
            on: {
                gui: () => moGuiAnh(k.khoa, lay),
                in: () => inPhieu(lay),
                phieu: () => { const b = timPhieu(k.khoa + '|' + k.kh.id); N.root(); if (b) moPhieu(b); else moLichSu(); },
                lichsu: () => { N.root(); moLichSu(); },
                nua: () => { N.root(); return nhapPhieu(); }
            }
        });
    }

    /* =================================================================
     *  LỊCH SỬ XUẤT KHO
     * ================================================================= */
    function moLichSu(o) {
        const nay = homNay(), loc = { kw: '', tu: '', den: '', thieu: !!(o && o.thieu) };
        const TAB = [['tat', 'Tất cả', '', '', false], ['thieu', 'Thiếu tồn', '', '', true], ['tuan', '7 ngày', homNay(-6), nay, false]];
        const hop = (tu, den, thieu) => { const k = norm(loc.kw); return C.history().filter(b => { const d = ngayCua(b); return !(tu && d < tu) && !(den && d > den) && (!thieu || b.is_shortage) && (!k || chuCua(b).indexOf(k) >= 0); }); };
        const L0 = N.open({
            title: 'Lịch sử xuất kho', live: true,
            search: { ph: 'Tìm khách, hàng đã xuất…', focus: !!(o && o.focus), noi: !!(o && o.noi), input: (v, L) => { loc.kw = v; L.refresh(); } },
            body: L => {
                const p = paging(L, hop(loc.tu, loc.den, loc.thieu), 10, 'phiếu'), on = TAB.find(t => t[2] === loc.tu && t[3] === loc.den && t[4] === loc.thieu), k = norm(loc.kw), n = C.history().length;
                return tabs(TAB.map(t => [t[0], `${t[1]} ${hop(t[2], t[3], t[4]).length}`]), on && on[0], 'tab')
                    + (p.ds.length ? p.ds.map(b => {
                        const nhan = String(b.date_display || '').split(':')[0], mau = { fresh: 'g', recent: 'y' }[b.date_color];
                        return `<button type="button" class="sec sp" data-do="phieu" data-id="${ma(b)}"><div class="sph"><b class="gr">${ngayVN(ngayCua(b))} <small>${gioCua(b)}</small></b>${b.is_shortage ? chip('Thiếu tồn, chưa ghi', 'r') : mau ? chip(e(nhan), mau) : `<small>${e(nhan)}</small>`}</div><div class="lst">${e(b.customer_short)}</div><div class="spq">${gonTen(b, k)}</div>
<div class="two"><span><small>Giá trị</small><b class="money">${tien(b.total)}</b></span><span><small>Số mặt hàng</small><b>${b.items.length}</b></span></div></button>`;
                    }).join('') : loc.thieu && !loc.kw ? empty('ok', 'Không có phiếu nào thiếu tồn') : empty('hist', n ? 'Không có phiếu nào khớp' : 'Chưa có phiếu nào', n ? 'Thử chữ khác hoặc nới khoảng ngày.' : '')) + p.html
                    + (n >= 100 ? '<p class="hint">Màn này giữ 100 phiếu gần nhất.</p>' : '');
            },
            foot: () => foot(btn(P.nhanLoc(loc), 'pri', 'filt', 'loc')),
            on: {
                tab: (id, L) => { const t = TAB.find(x => x[0] === id); loc.tu = t[2]; loc.den = t[3]; loc.thieu = t[4]; L.page = 1; L.refresh(); },
                phieu: k => { const b = timPhieu(k); if (b) moPhieu(b); },
                loc: (id, L) => P.boLoc(loc, () => hop(loc.tu, loc.den, loc.thieu).length, () => { L.page = 1; L.refresh(); })
            }
        });
        if (!dsKhach.length) taiKhach().then(() => { chuTim = new WeakMap(); if (con(L0)) L0.refresh(); }, () => {});         // để tìm được theo tên đầy đủ của khách
    }

    /* =================================================================
     *  PHIẾU ĐÃ GHI, PHIẾU CHỜ
     * ================================================================= */
    /** Hàm lấy phiếu đầy đủ từ máy chủ, chỉ hỏi một lần; hỏng thì lần gọi sau hỏi lại. */
    function giuPhieu(k, kh) {
        let hoi = null;
        return () => hoi || (hoi = C.findBatch(k, kh).then(p => { if (!p) throw new Error('Phiếu này không còn. Có thể vừa bị xóa hoặc đổi ngày ở máy khác.'); return p; }).catch(err => { hoi = null; throw err; }));
    }
    const taiLai = () => N.di(location.href, true);
    async function phieuMat() {
        if (await N.ask({ title: 'Phiếu này không còn', text: 'Có thể vừa bị xóa hoặc đổi ngày ở máy khác.', ok: 'Tải lại lịch sử', cancel: 'Đóng' })) taiLai();
    }

    function moPhieu(b) {
        const ngay = ngayVN(ngayCua(b));
        let lay = null, p = null, loi = '', ds = [], thieuMon = null;           // thieuMon: số mặt hàng còn thiếu của phiếu chờ; null = đang so với tồn kho, -1 = chưa so được
        const cho = () => b.is_shortage && !(p && p.invoice), ten = () => (cho() ? 'Phiếu chờ ' : 'Phiếu xuất ') + ngay;
        async function tai(L) {
            lay = giuPhieu(b.group_key, b.customer_id);
            loi = ''; thieuMon = null;
            try {
                p = await lay();
                ds = p.items.map(tuPhieu);
                if (con(L)) L.refresh();
                if (cho()) thieuMon = await hoiTonMoi(ds).then(() => [...congSl(ds)].filter(([k, can]) => ton.get(k) && ton.get(k).n < can).length, err => { N.fail(err); return -1; });      // phiếu chờ: so lại với tồn hiện tại mỗi lần mở
            } catch (err) { loi = err instanceof TypeError || err instanceof SyntaxError ? 'Kiểm tra mạng rồi thử lại.' : err.message; }
            if (con(L)) L.refresh();
        }
        const dongCho = (v, sl) => { const t = thieuMon >= 0 && thieuMon !== null && ton.get(khoa(v)); return line(e(v.name), `Cần ${luong(v.qty, v.unit)}${t ? ` · kho đang còn ${luong(t.n, v.unit)}` : ''}`, !t ? '' : t.n < sl.get(khoa(v)) ? ic('warn', 20, 'var(--dochu)') : ic('ok', 20, 'var(--lachu)')); };
        const nhanCho = () => (thieuMon === null ? chip('Đang so với tồn kho…') : thieuMon < 0 ? chip('Chưa so được với tồn kho', 'y') : thieuMon ? chip(`Còn thiếu ${thieuMon} mặt hàng`, 'r') : chip('Đã đủ tồn, ghi được', 'g'));
        const L0 = N.open({
            title: ten,
            more: () => moThem(ten(), b, lay),
            body: () => {
                if (loi) return empty('warn', 'Chưa mở được phiếu', e(loi)) + `<div class="fb">${btn('Tải lại lịch sử', 'out', 'hist', 'tailai')}${btn('Thử lại', 'out', '', 'lai')}</div>`;
                if (!p) return loading('Đang mở phiếu…');
                const kh = p.customer, sl = congSl(ds);
                return (cho() ? `<section class="sec sum">${nhanCho()}<small style="margin-top:8px">${e(tenKh(kh))}</small><b class="big money">${tien(tongCua(p))}</b><small>Chưa trừ tồn, chưa có bút toán</small></section>`
                        + sec(`Hàng hóa · ${ds.length}`, ds.map(v => dongCho(v, sl)).join('') + (thieuMon === -1 ? add('So lại với tồn kho', 'hist', 'lai') : suaDuoc ? add('Sửa phiếu', 'pen', 'sua') : ''))
                        + `<p class="hint">Máy so lại với tồn hiện tại mỗi khi mở phiếu.${suaDuoc ? ' Còn món thiếu thì nút Ghi lại chưa bấm được.' : ''}</p>`
                    : `<section class="sec sum"><small>${e(tenKh(kh))}</small><b class="big money">${tien(tongCua(p))}</b><small>${p.invoice ? `Khối lượng ${nf(p.invoice.weight, 2)} kg · ` : ''}ghi lúc ${gioCua(b)}</small></section>`
                        + sec(`Hàng hóa · ${ds.length}`, ds.map(dongGon).join('')))
                    + sec('Giao tới', row('Khách hàng', haiTen(kh)) + row('Địa chỉ', e(kh.address) || 'Chưa có') + row('Người nhận', e(C.receiver(kh)) || 'Chưa có'));
            },
            foot: () => (!suaDuoc || !p || loi ? '' : foot(btn('Xóa', 'red', 'bin', 'xoa') + (cho() ? btn('Ghi lại', 'pri', 'ok', { do: 'ghilai', off: thieuMon !== 0 }) : btn('Sửa phiếu', 'pri', 'pen', 'sua')))),
            on: {
                lai: (id, L) => tai(L),
                tailai: taiLai,
                sua: () => moSua(b),
                ghilai: (id, L) => ghiLai(b, L, tai),
                xoa: (id, L) => xoaPhieu(b, L, cho())
            }
        });
        tai(L0);
    }

    async function moThem(title, b, lay) {
        const v = await N.options({
            title,
            items: [{ id: 'gui', i: 'share', t: 'Gửi ảnh phiếu xuất kho', s: 'Qua Zalo, Messenger hoặc lưu vào máy' }, { id: 'in', i: 'in', t: 'In phiếu xuất kho', s: 'Khổ A4' }]
        });
        if (v === 'gui') moGuiAnh(b.group_key, lay); else if (v) await inPhieu(lay);
    }

    /** Nạp phiếu cũ vào bảng để sửa hoặc ghi lại. Phiếu mới đang nhập dở (nếu có) đã cất trên điện thoại, sửa xong mở lại được. */
    async function moBang(b) {
        luu();
        const s = S = phien(b);
        let r;
        try { r = await C.openBatch(b.group_key, b.customer_id); } catch (err) { dongPhieu(); throw err; }
        if (!r.ok) { dongPhieu(); await phieuMat(); return null; }
        s.sua = Object.assign(r.batch, { customer_id: Number(b.customer_id) });
        s.ngay = C.stamp().replace(' ', 'T');
        s.butToan = r.journal;
        s.cho = b.is_shortage && !r.batch.invoice;
        if (!s.cho) s.cu = congSl(r.batch.items.map(tuPhieu));
        s.goc = chup();
        return s;
    }
    const moSua = b => moBang(b).then(s => { if (s) moForm(); });
    /** Phiếu chờ đã đủ hàng: xem lại một lượt rồi ghi, ngày ghi giữ nguyên. */
    async function ghiLai(b, L, xemLai) {
        const s = await moBang(b);
        if (!s) return;
        try {
            if (!s.cho) throw new Error('Phiếu này vừa được ghi ở máy khác.');
            await hoiTonMoi(C.lines());
            if (thieuTon().length) throw new Error('Kho vừa thay đổi, phiếu lại thiếu hàng.');
            await C.settle();
        } catch (err) { dongPhieu(); await xemLai(L); throw err; }
        moKiemLai(true);
    }

    async function xoaPhieu(b, L, cho) {
        const xong = await N.ask({
            title: `Xóa phiếu ${ngayVN(ngayCua(b))}?`, text: `<b>${e(b.customer_short)}</b><br>${b.items.length} mặt hàng, ${tien(b.total)}`,
            warn: (cho ? 'Phiếu này chưa trừ tồn nên tồn kho không đổi. ' : 'Tồn kho được cộng trả lại, bút toán của phiếu bị xóa. ') + '<b>Không lấy lại được.</b>', ok: 'Xóa phiếu', kind: 'dan', icon: 'bin',
            run: () => C.deleteBatch(b.group_key, Number(b.customer_id)).then(r => { if (!r.ok) throw new Error(r.message); })
        });
        if (!xong) return;
        quen();
        L.close();
        N.refresh();
        N.toast(`Đã xóa phiếu ${ngayVN(ngayCua(b))}${cho ? '.' : ', tồn kho đã cộng trả lại.'}`);
    }

    /* ---------- Gửi ảnh phiếu, in: lay() → Promise phiếu đầy đủ ---------- */
    const inPhieu = lay => P.in(() => lay().then(C.openPrint), C.closePrint);
    const moGuiAnh = (k, lay) => P.guiAnh({ title: 'Phiếu xuất kho', tep: `phieu-xuat-kho-${k.slice(0, 10)}.png`, anh: () => lay().then(C.receiptPng), in: () => inPhieu(lay), note: 'Ngày trên phiếu là ngày ghi phiếu.' });

    /* =================================================================
     *  BẬT
     * ================================================================= */
    let don = C.prefilled();        // trang mở kèm một đơn chi nhánh (bấm "Xác nhận xuất kho" ở màn Đơn hàng từ chi nhánh): hàng đã nằm sẵn trong bảng
    /** Bảng đang có sẵn hàng mà chưa phải phiếu của điện thoại: nhận làm phiếu mới. */
    function nhanBang() {
        S = phien();
        S.btXong = C.journalReady().then(doi);
        doi();
    }
    /** Xoay máy từ khổ máy tính về khổ điện thoại lúc đang nhập phiếu mới: nhận luôn phiếu đó làm phiếu nhập dở. */
    function nhanPhieu() {
        if (S || nhap || don || C.editing() || !suaDuoc || trong()) return;
        nhanBang();
        if (C.stamp().slice(0, 10) !== homNay()) S.ngay = C.stamp().replace(' ', 'T');
        doi();
    }
    async function nhanDon() {
        const coDon = N.onPhone() && suaDuoc && C.lines().length > 0;
        don = null;
        if (!coDon) return;
        const v = nhap && await N.options({
            title: 'Đang có phiếu nhập dở', text: moTaNhap(),
            items: [{ id: 'don', i: 'truck', t: 'Lập phiếu từ đơn chi nhánh vừa chọn', s: 'Phiếu nhập dở chưa vào sổ, bỏ là mất' }, { id: 'do', i: 'clock', t: 'Nhập tiếp phiếu đang dở', s: 'Đơn vẫn còn ở màn Đơn hàng từ chi nhánh, lấy lại sau' }]
        });
        if (!nhap || v === 'don') { nhanBang(); moForm(); return; }
        C.closeBatch();
        if (v === 'do') await phieuDo(); else N.toast('Đơn chi nhánh vẫn còn ở màn Đơn hàng từ chi nhánh, lấy lại lúc nào cũng được.');
    }

    N.start(manDau, { an: '.wp-shortage-toast,.je-explain-modal,.product-suggest-dropdown,#print-modal', vao: nhanPhieu, ra: C.tidy });
    ['sdn:cogs', 'sdn:reminders', 'je:blocks-ready'].forEach(k => document.addEventListener(k, () => N.refresh()));
    // Đơn nạp xong trước khi trang dựng xong (khách chưa nối mã, mạng chậm) thì chờ: window.JE của bút toán chỉ có từ DOMContentLoaded.
    const dungXong = document.readyState === 'loading' ? new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })) : null;
    if (don) Promise.all([don, dungXong]).then(nhanDon);
    P.lamMoi(() => { if (!S || !daNhacCat) taiLai(); });
})();
