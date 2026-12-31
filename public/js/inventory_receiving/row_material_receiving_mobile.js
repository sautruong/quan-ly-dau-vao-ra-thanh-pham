/* =====================================================================
 *  NHẬP MUA HÀNG HÓA — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, lịch, khung trượt: NVM      (public/js/shared/mobile_app.js)
 *    · Mọi phép tính và mọi lần ghi:       RMR_CORE (row_material_receiving.js) — đúng những hàm bản máy tính đang dùng.
 *    · Bút toán: JEM · giá nhập biến động: NVGia · giữ phiếu nhập dở trên điện thoại: NVNhap · chọn ngày giờ, bộ lọc, gửi ảnh phiếu, in: NVPhieu
 *  Phiếu đang nhập nằm ngay trong bảng của bản máy tính (đang ẩn). Đổi chỗ nào thì gọi doi(): cất thêm một bản trên điện thoại rồi vẽ lại.
 *
 *  Màn đầu → Phiếu nhập → Chọn hàng → Một mặt hàng → Kiểm lại trước khi ghi → Kết quả
 *          → Lịch sử nhập mua → Phiếu đã ghi → Phân tích một mặt hàng · Sửa · Xóa · Gửi ảnh phiếu · In
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.RMR_CORE, G = window.NVGia, J = window.JEM, P = window.NVPhieu;
    if (!N || !C || !G || !J || !P || !window.NVNhap) return;

    const D = window.INVENTORY_DATA || {};
    const { e, nf, tien, so, oSo, norm, ngayVN, homNay, ic, goIc, btn, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, fld, field, step, tick, paging } = N;
    const { thu, ngayGon, luong, nr, con } = P;
    const suaDuoc = D.canEdit !== false;      // chỉ có quyền xem thì ẩn hết nút ghi
    const SL_TOI_DA = 99999999.99;            // số lượng lớn nhất ghi được

    N.icon({ xoay: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20.5 3v5h-5"/>' });
    N.css(`.o4:has(em) .bo{display:none}.row:has(+[data-p=lydo]:empty){border-bottom:0}
.thue{display:flex;gap:7px;padding:12px 0;border-bottom:1px solid var(--vien)}.thue button{flex:1;min-width:0;height:44px;border:1px solid var(--vien2);border-radius:10px;background:var(--the);font-weight:600;font-size:14px;text-align:center;overflow:hidden}.thue .on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}
.bon{display:grid;grid-template-columns:repeat(4,1fr);text-align:center;padding:12px 0}.bon span+span{border-left:1px solid var(--vien)}.bon b{display:block;font-size:15.5px}.bon small{display:block;margin-top:2px}`);

    /* ---------- Chữ và số ---------- */
    const donGia = n => nf(n, 2) + '&nbsp;₫';
    /** '109_1798541247_2eb90e_hoa-don.pdf' → 'hoa-don.pdf' (máy chủ thêm phần đầu để khỏi trùng tên). */
    const tenTep = url => String(url).split('/').pop().replace(/^\d+_\d{10}_[0-9a-f]+_/, '');
    const laAnh = ten => /\.(jpe?g|png|webp|gif|hei[cf])$/i.test(ten || '');

    /* ---------- Một dòng hàng: { key, type, id, name, unit, qty, price, vat, other, note, incl, amount, vatAmount, total } ---------- */
    const khoa = v => (v.type === 'product' ? 'p' : 'm') + v.id;
    const khoCua = v => (v.type === 'product' ? 'Kho TP' : 'Kho NVL');
    const nhapTai = ds => [...new Set(ds.map(khoCua))].sort().join(' và ');
    const moiDv = v => (v.qty > 0 ? Math.round(v.total) / v.qty : 0);                        // giá nhập mỗi đơn vị, đã gồm thuế và chi phí khác
    const tenDv = v => e(v.unit) || 'đơn vị';
    /** Món hàng của phiếu đã ghi, viết theo cùng dạng với dòng đang nhập. */
    const tuPhieu = it => ({
        type: it.item_type === 'product' ? 'product' : 'material', id: Number(it.item_type === 'product' ? it.product_id : it.material_id), name: it.material_name, unit: it.unit,
        qty: Number(it.quantity), price: Number(it.unit_price), vat: Number(it.vat_rate) || 0, other: Number(it.other_cost) || 0, amount: Number(it.amount), vatAmount: Number(it.vat_amount), total: Number(it.total)
    });

    const info = new Map();         // giá trong danh mục của hàng đang nhập: khoa(v) → get_item_info
    const ton = new Map();          // mã và tồn kho: khoa(v) → { code, stock }, null = không tra được
    const nhoTon = m => ton.set(khoa(m), m);
    const quen = () => { info.clear(); ton.clear(); };         // vừa ghi, sửa hoặc xóa phiếu: giá và tồn đã đổi

    /** Mốc so giá của một dòng, đúng mốc máy chủ dùng lúc ghi: { gia: đơn giá lần trước, gom: giá nhập mỗi đơn vị lần trước }. 0 = chưa có. */
    function truoc(v) {
        const sua = C.editing(), cu = C.prevImport(v.type, v.id, sua || ''), d = sua ? null : info.get(khoa(v));
        if (!d) return { gia: cu ? Number(cu.item.unit_price) : 0, gom: cu ? cu.price : 0 };
        return { gia: Number(d.purchase_price) || 0, gom: v.type === 'product' ? (cu ? Number(d.price_effective) || 0 : 0) : G.gom(d) };
    }
    /** Nhãn "Giá tăng 6,8%" của một dòng; chưa có giá cũ hoặc không đổi thì ''. */
    function bien(v, chu) {
        const d = C.priceChange(v, truoc(v).gom);
        return d ? G.chip(d.old, d.now, chu) : '';
    }
    const oTon = (k, dv) => (ton.has(k) ? (ton.get(k) ? `<small>Tồn</small><b style="font-size:14.5px"${ton.get(k).stock > 0 ? '' : ' class="hetton"'}>${luong(ton.get(k).stock, dv)}</b>` : '') : '<small>Tồn</small><b style="font-size:14.5px">…</b>');
    const phaiTon = v => `<span class="nr" data-p="ton${khoa(v)}">${oTon(khoa(v), v.unit)}</span>`;
    /** Hỏi mã và tồn kho của các hàng ds, từng món một; song(v) gọi sau mỗi món, trả false thì dừng. */
    async function napTon(ds, song) {
        for (const v of ds) {
            const k = khoa(v);
            if (ton.has(k)) continue;
            try { (await C.findItems(v.name)).forEach(nhoTon); } catch (err) { return; }
            if (!ton.has(k)) ton.set(k, null);
            if (song(v) === false) return;
        }
    }

    const dongPhi = v => [v.vat > 0 ? `VAT ${nf(v.vat, 2)}% ${tien(v.vatAmount)}` : 'Không VAT', v.other > 0 ? `chi phí khác ${tien(v.other)}` : ''].filter(Boolean).join(' · ');
    function theHang(v) {
        const dau = nhan => `<button type="button" class="sec sp" data-do="hang" data-id="${v.key}"><div class="sph"><b>${e(v.name)}</b>${nhan}</div>`;
        if (!(v.qty > 0)) return dau(chip('Chưa nhập số lượng', 'y')) + `<div class="spq">${v.price > 0 ? (v.price === truoc(v).gia ? 'Đơn giá lần trước ' : 'Đơn giá ') + donGia(v.price) : 'Chưa có đơn giá'}</div></button>`;
        return dau(v.price > 0 ? bien(v, 'Giá') : chip('Chưa có đơn giá', 'y')) + `<div class="spq"><b>${luong(v.qty, v.unit)}</b> × ${donGia(v.price)}</div><div class="spq">${dongPhi(v)}</div>
<div class="two"><span><small>Tổng nhập kho</small><b class="money">${tien(v.total)}</b></span><span><small>Giá nhập mỗi ${tenDv(v)}</small><b>${G.gia(moiDv(v))}</b></span></div></button>`;
    }
    const dongGon = (v, o) => line(e(v.name), `${luong(v.qty, v.unit)} × ${donGia(v.price)}`, nr(tien(v.total), `${G.gia(moiDv(v))}/${tenDv(v)}`) + (o ? goIc : ''), o);
    const secTien = t => sec('Tiền', row('Tiền hàng', tien(t.goods)) + row('Thuế VAT', tien(t.vat)) + row('Chi phí khác', tien(t.other)) + row('<b class="dam">Tổng giá trị đơn hàng</b>', tien(t.total), { m: 1 }));

    /* ---------- Phiếu trong lịch sử ---------- */
    const ngayCua = b => String(b.created_at || b.group_key).slice(0, 10);
    const gioCua = b => String(b.created_at || b.group_key).slice(11, 16);
    const timPhieu = k => C.history().find(b => b.group_key === k);
    const chuTim = new WeakMap();   // phiếu → tên nhà cung cấp và tên hàng đã bỏ dấu
    const chuCua = b => { if (!chuTim.has(b)) chuTim.set(b, norm([b.supplier_name].concat(b.items.map(i => i.material_name)).join(' | '))); return chuTim.get(b); };

    /* =================================================================
     *  PHIẾU ĐANG NHẬP: giữ trên điện thoại tới khi ghi xong
     * ================================================================= */
    const kho = window.NVNhap.mo('nhap-mua-hang', D.userId);
    let nhap = suaDuoc ? kho.doc() : null;      // bản cất gần nhất của phiếu chưa ghi
    /** Phiếu đang nằm trong bảng: { sua: phiếu cũ đang sửa hoặc null · ngay: 'YYYY-MM-DDTHH:MM:SS', '' = lấy giờ lúc bấm Ghi · anh: cụm ảnh
     *  · treo: lần bấm Ghi bị mất kết nối { khoa, ncc, tong, chup } · bt: bút toán cần dựng lại, null = đã dựng xong · goc: nội dung lúc mở (khi sửa) } */
    let S = null;
    let tam = null;                             // phiếu mới đang nhập dở, tạm nhường bảng cho phiếu cũ mở ra sửa
    let daNhacCat = false;

    // Khối bút toán của trang tự nạp mẫu lúc mở trang: chờ nó xong rồi mới dựng bút toán của phiếu, kẻo bị ghi đè.
    const mauXong = new Promise(xong => { document.addEventListener('je:blocks-ready', xong, { once: true }); setTimeout(xong, 4000); });

    function cumAnh() {
        const k = N.attach({
            max: 30, accept: 'image/*,.pdf', title: 'Hóa đơn',
            changed: () => {
                if (S && S.anh === k && !S.sua && !k.busy) { kho.anh.ghi(k.files()).then(ok => { if (!ok) nhacCat(); }); luu(); }
                N.refresh();
            },
            remove: async m => {
                if (!m.file) { N.toast('Ảnh đã lưu thì chỉ xem, không gỡ ở đây.'); return false; }
                return N.ask({ title: m.tep ? 'Bỏ tệp này?' : 'Bỏ ảnh này?', text: m.tep ? e(m.name) : '', html: m.tep ? '' : `<img class="xemnho" src="${m.url}" alt="">`, ok: 'Bỏ', kind: 'dan', icon: 'bin' });
            }
        });
        return k;
    }
    const phien = sua => ({ sua: sua || null, ngay: '', anh: cumAnh(), treo: null, bt: null, goc: '' });
    /** Ảnh đã có trên máy chủ (của phiếu, hoặc chụp sẵn ở màn Hình ảnh mua hàng) đứng trước ảnh vừa chụp. */
    function dongBoAnh() {
        if (!S || S.dangGhi) return;             // vừa ghi xong, bảng đã dọn trống: chờ sang màn Kết quả, đừng vẽ lại phiếu
        S.anh.ds = C.savedPhotos().map(p => ({ url: p.file_url, name: tenTep(p.file_url), nhan: p.source === 'photos' ? 'Chụp sẵn' : 'Đã lưu', tep: !laAnh(p.file_url) })).concat(S.anh.ds.filter(m => m.file));
        N.refresh();
    }

    const dongLuu = v => ({ type: v.type, id: v.id, name: v.name, unit: v.unit, qty: v.qty, price: v.price, vat: v.vat, other: v.other, note: v.note, incl: v.incl });
    /** Nội dung phiếu (trừ ảnh) viết thành một chuỗi: so hai lúc xem có gì đổi không. */
    const chup = () => JSON.stringify([C.supplier() && C.supplier().id, S.sua ? C.stamp() : S.ngay, C.lines().map(dongLuu), window.JE.collectEntries()]);
    const trong = () => !C.supplier() && !C.lines().length && !S.anh.files().length && !S.anh.busy;
    function nhacCat() {
        if (daNhacCat) return;
        daNhacCat = true;
        N.toast('Điện thoại này không cho giữ phiếu nhập dở. Ghi xong rồi hãy đóng trang.', 'r');
    }
    /** Cất phiếu mới đang nhập. Đang sửa phiếu cũ thì không cất. */
    function luu() {
        if (!S || S.sua) return;
        nhap = trong() ? null : {
            ncc: C.supplier(), ngay: S.ngay, ds: C.lines().map(dongLuu), anh: S.anh.files().length, treo: S.treo, luc: homNay(),
            je: S.bt ? S.bt.je : window.JE.collectEntries(), theo: S.bt ? S.bt.theo : C.journalFollows()
        };
        if (!kho.ghi(nhap) && nhap) nhacCat();
    }
    const doi = () => { luu(); N.refresh(); };
    function xoaKho() {
        nhap = null;
        kho.ghi(null);
        kho.anh.ghi([]);
        if (tam) { tam.anh.close(); tam = null; }
    }
    /** Trả bảng về trống, bỏ phiếu đang nằm trong đó. */
    function dongPhieu() {
        const s = S;
        S = null;
        C.closeBatch();
        if (s) s.anh.close();
        if (s && !s.sua) xoaKho();
        N.refresh();
    }

    /** Bảng trống ngay, các mẫu bút toán về sau; có bút toán cất kèm phiếu thì dựng lại đúng bút toán đó. */
    function dungBang(s, bt) {
        s.bt = bt || {};
        s.btXong = Promise.all([mauXong, C.newReceipt()]).then(() => {
            if (S !== s || !s.bt) return;
            if (s.bt.je && s.bt.je.length) C.setJournal(s.bt.je, s.bt.theo); else C.followTotal();
            s.bt = null;
            doi();
        });
    }
    function phieuMoi() {
        S = phien();
        dungBang(S);
        moForm();
    }
    /** Mở lại phiếu đang nhập dở. */
    async function phieuDo() {
        if (S && !S.sua) { moForm(); return; }          // vẫn còn nguyên trong bảng
        const d = nhap, tep = tam ? tam.anh.files() : d.anh ? await kho.anh.doc() : [];
        if (tam) { tam.anh.close(); tam = null; }
        const s = S = phien();
        s.ngay = d.ngay || '';
        s.treo = d.treo || null;
        s.anh.ds = tep.map(f => ({ file: f, url: URL.createObjectURL(f), name: f.name, tep: !/^image\//.test(f.type) }));
        dungBang(s, { je: d.je, theo: d.theo });
        if (s.ngay) C.setDateTime(s.ngay);
        if (d.ncc) C.setSupplier(d.ncc);
        d.ds.forEach(v => C.putLine(v));
        moForm();
        if (d.anh > tep.length) N.toast('Điện thoại không giữ được ảnh hóa đơn của phiếu này, chụp lại giúp.', 'r');
        if (s.treo) {                                   // lần bấm Ghi trước mất câu trả lời: hỏi luôn máy chủ xem đã vào sổ chưa
            try {
                await s.btXong;
                const b = await C.findBatch(s.treo.khoa);
                if (S !== s) return;
                if (b && cuaToi(b, s.treo)) { await xongPhieu(s, { cu: b, khac: s.treo.chup !== chup() }); return; }
            } catch (err) { /* vẫn chưa có mạng: bấm Ghi thì hỏi lại */ }
        }
        for (const v of C.lines()) {                    // giá trong danh mục có thể đã đổi từ lúc cất
            try { const x = await C.itemInfo(v.type, v.id); if (x) info.set(khoa(v), x); } catch (err) { return; }
            if (S !== s) return;
            N.refresh();
        }
    }
    async function nhapPhieu() {
        if (!nhap) { phieuMoi(); return; }
        const v = await P.hoiDo(moTaNhap());
        if (v === 'tiep') await phieuDo();
        if (v === 'bo') { if (S && !S.sua) dongPhieu(); else xoaKho(); phieuMoi(); }
    }
    const moTaNhap = () => [nhap.ncc ? e(nhap.ncc.supplier_name) : 'Chưa chọn nhà cung cấp', nhap.ds.length ? nhap.ds.length + ' mặt hàng' : '', nhap.anh ? nhap.anh + ' ảnh' : '', nhap.luc && nhap.luc !== homNay() ? 'để từ ' + ngayGon(nhap.luc) : ''].filter(Boolean).join(' · ');

    /* ---------- Ảnh hóa đơn chờ gửi: phiếu ghi xong mới gửi, từng tấm một ---------- */
    const hang = P.anhCho({ man: 'nhap-mua-hang-anh', nguoi: D.userId, ten: 'Ảnh hóa đơn', gui: C.uploadPhoto });

    /* ---------- Xem ảnh, có nút xoay (ảnh chụp ngang hay nằm nghiêng). Chỉ xoay khi xem, không đổi ảnh đã lưu ---------- */
    function xemAnh(ds, i) {
        if (ds[i].tep) { window.open(ds[i].url, '_blank'); return; }
        const anh = ds.filter(m => !m.tep).map(m => ({ src: m.url })), tao = [];
        const xoay = L => {
            const m = anh.find(a => a.src === L.$('.vung img').getAttribute('src'));
            return new Promise((ok, bad) => { const a = new Image(); a.onload = () => ok(a); a.onerror = () => bad(new Error('Chưa tải được ảnh.')); a.src = m.src; }).then(a => {
                const c = document.createElement('canvas'), g = c.getContext('2d');
                c.width = a.naturalHeight; c.height = a.naturalWidth;
                g.translate(c.width, 0);
                g.rotate(Math.PI / 2);
                g.drawImage(a, 0, 0);
                return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
            }).then(b => { if (!con(L)) return; m.src = URL.createObjectURL(b); tao.push(m.src); L.o.on.lai(); });
        };
        const L = N.viewer({ title: 'Hóa đơn', ds: anh, i: ds.filter(m => !m.tep).indexOf(ds[i]), nut: [{ t: 'Xoay', i: 'xoay', run: xoay }] }), ra = L.o.leave;
        L.o.leave = l => { ra(l); tao.forEach(u => URL.revokeObjectURL(u)); };
    }
    /** Chạm vào ảnh trong lưới của cụm k(): dùng bộ xem có nút xoay. */
    const chamAnh = k => id => xemAnh(k().ds, Number(id.split('.')[1]));

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    const manDau = {
        title: 'Nhập mua hàng hóa',
        live: true,
        body: () => (suaDuoc ? sec('Nhập liệu',
                menu('plus', 'Nhập phiếu mới', 'Nhà cung cấp, hàng, ảnh hóa đơn', { do: 'moi', c: 'cg' })
                + (nhap ? menu('clock', 'Phiếu đang nhập dở', moTaNhap(), { do: 'do', n: 1, red: 1, c: 'co' }) : '')
                + hang.menu('anhcho')
                + (D.canPhotos ? menu('cam', 'Chụp hóa đơn trước', 'Mở màn Hình ảnh mua hàng', { do: 'chup' }) : '')) : '')
            + sec('Xem', searchIn('Tìm nhà cung cấp, hàng…', 'tim') + menu('hist', 'Lịch sử nhập mua', suaDuoc ? 'Xem, sửa, xóa, gửi ảnh phiếu' : 'Xem, gửi ảnh phiếu', { do: 'lichsu', n: C.history().length, c: 'cb' }))
            + (suaDuoc ? '' : box('g', 'Bạn có quyền xem màn này, chưa có quyền ghi hoặc sửa.')),
        foot: () => foot(suaDuoc ? btn('Nhập phiếu mới', 'pri', 'plus', 'moi') : btn('Lịch sử nhập mua', 'pri', 'hist', 'lichsu')),
        on: {
            moi: () => nhapPhieu(),
            do: () => phieuDo(),
            anhcho: () => hang.mo(),
            chup: () => N.di('?mod=purchase_photos&controllers=purchase_photos&action=purchase_photos'),
            tim: id => moLichSu({ noi: id === 'noi', focus: true }),
            lichsu: () => moLichSu()
        }
    };

    /* =================================================================
     *  PHIẾU NHẬP (nhập mới và sửa phiếu cũ dùng chung)
     * ================================================================= */
    function hoiThoat() {
        const n = C.lines().length, a = S.anh.ds.length;
        return P.hoiGiu({
            dong: row('Nhà cung cấp', C.supplier() ? e(C.supplier().supplier_name) : 'Chưa chọn') + row('Đã nhập', `${n} mặt hàng${a ? `, ${a} ảnh` : ''}`) + row('Tổng', tien(C.totals().total), { m: 1 }),
            chua: 'chưa vào sổ và chưa cộng tồn kho', giu: !daNhacCat, luu, bo: dongPhieu
        });
    }

    function moForm() {
        const s = S, sua = s.sua;
        const doiSua = () => chup() !== s.goc || s.anh.files().length > 0;
        N.open({
            title: sua ? 'Sửa phiếu ' + ngayVN(ngayCua(sua)) : 'Nhập phiếu mới', x: !!sua, live: true,
            dirty: () => (S !== s ? false : !sua ? (trong() ? false : { hoi: hoiThoat })
                : doiSua() && { title: 'Hủy sửa phiếu?', text: 'Những chỗ vừa sửa chưa lưu vào phiếu này sẽ mất.', ok: 'Hủy sửa', cancel: 'Sửa tiếp' }),
            leave: () => { if (S === s && (sua || trong())) dongPhieu(); },
            body: () => {
                if (S !== s) return '';
                const ds = C.lines(), ncc = C.supplier(), luc = s.ngay || C.now(), a = s.anh.ds;
                return (sua ? box('y', `<b>Đang sửa phiếu cũ.</b> ${e(sua.supplier_name)}, ghi ${ngayVN(ngayCua(sua))} ${gioCua(sua)}.`) : '')
                    + (s.treo ? box('y', `Lần bấm ${sua ? 'Lưu' : 'Ghi'} trước bị mất kết nối, chưa rõ đã vào sổ chưa. Cứ bấm lại: máy tự kiểm tra, không ghi trùng.`) : '')
                    + sec('', row('Nhà cung cấp', ncc ? e(ncc.supplier_name) : '<span class="or">Chưa chọn</span>', { i: 'go', do: 'ncc' })
                        + row('Ngày giờ ghi', `${thu(luc)}, ${ngayVN(luc)}<small>${s.ngay ? luc.slice(11, 16) : 'Lấy giờ lúc bấm Ghi'}</small>`, { i: 'cal', do: 'ngay' }))
                    + sec('Hóa đơn mua hàng' + (a.length ? ' · ' + a.length : ''), s.anh.html() + (a.some(m => m.nhan) ? `<p class="hint" style="padding:0 2px 11px">${sua ? 'Ảnh đã lưu thì chỉ xem, không gỡ ở đây.' : 'Ảnh “Chụp sẵn” lấy từ màn Hình ảnh mua hàng.'}</p>` : ''))
                    + `<div class="gt"><h2>Hàng hóa · ${ds.length}</h2>${ds.length ? '<small>Chạm để sửa</small>' : ''}</div>` + ds.map(theHang).join('')
                    + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm hàng hóa</button>` + (sua ? J.khoi('buttoan') : '');
            },
            foot: () => {
                if (S !== s) return '';
                const t = C.totals();
                return foot(sua ? btn('Hủy sửa', 'out', '', '_dong') + btn('Lưu thay đổi', 'pri', 'ok', 'luu') : btn('Kiểm lại và ghi', 'pri', 'ok', 'kiem'),
                    C.lines().length ? tong('Tổng giá trị đơn hàng', t.total, `Tiền hàng ${tien(t.goods)} · thuế, phí ${tien(t.fees)}`) : '');
            },
            on: {
                ncc: () => chonNcc(),
                ngay: () => chonNgay(),
                them: () => moChonHang(),
                hang: key => moMotHang([key]),
                buttoan: () => moButToan(),
                _dkxem: chamAnh(() => s.anh),
                kiem: () => { const ds = thieu(); if (ds.length) { moThieu(ds); return null; } return Promise.resolve(s.btXong).then(moKiemLai); },
                luu: (id, L) => { const ds = thieu(); if (ds.length) { moThieu(ds); return null; } return luuSua(L); }
            }
        });
    }

    async function chonNcc() {
        const cuoi = new Map();         // nhà cung cấp → phiếu gần nhất
        C.history().forEach(b => { if (Number(b.supplier_id) > 0 && !cuoi.has(Number(b.supplier_id))) cuoi.set(Number(b.supplier_id), b); });
        const m = await N.choose({
            title: 'Chọn nhà cung cấp', ph: 'Gõ hoặc nói tên nhà cung cấp…', focus: !cuoi.size, nhom: 'Mua gần đây',
            items: [...cuoi].map(([id, b]) => ({ id, supplier_name: b.supplier_name })), load: C.findSuppliers,
            line: (x, o) => { const b = cuoi.get(Number(x.id)); return line(e(x.supplier_name), b ? `Lần cuối ${ngayGon(ngayCua(b))} · ${tien(b.inventory_value)}` : 'Chưa nhập lần nào', goIc, o); },
            hint: 'Gõ tên nhà cung cấp để tìm.', empty: 'Không tìm thấy nhà cung cấp',
            note: 'Gõ tên để tìm trong toàn bộ danh mục. Nhà cung cấp mới thì thêm ở màn Quản lý nhà cung cấp.'
        });
        if (!m) return;
        C.setSupplier({ id: Number(m.id), supplier_name: m.supplier_name });
        doi();
    }

    async function chonNgay() {
        const s = S, r = await P.ngayGio({
            luc: s.ngay || C.now(), nay: C.now, sua: !!s.sua, dots: [...new Set(C.history().map(ngayCua))],
            note: 'Ngày đã có phiếu nhập mua.<br>Ghi bù ngày cũ thì máy tính lại giá vốn các lần sản xuất từ ngày đó.'
        });
        if (!r || S !== s) return;
        s.ngay = r.ngay;
        C.setDateTime(r.v);
        doi();
    }

    const moButToan = () => J.mo({ nhac: 'Giá trị tự chạy theo tổng giá trị đơn hàng cho tới khi bạn sửa tay.', tuDong: C.followTotal, xong: doi });

    /** Những chỗ còn thiếu nên chưa ghi được: [{ t, s, toi: 'ncc' | 'them' | khóa dòng }]. */
    function thieu() {
        const ds = C.lines(), ra = [];
        if (!C.supplier()) ra.push({ t: 'Chưa chọn nhà cung cấp', s: 'Mỗi phiếu nhập một nhà cung cấp', toi: 'ncc' });
        if (!ds.length) ra.push({ t: 'Chưa có hàng hóa nào', s: 'Thêm ít nhất một mặt hàng', toi: 'them' });
        return ra.concat(ds.filter(v => C.missing(v)).map(v => ({ t: e(v.name), s: v.id ? 'Số lượng phải lớn hơn 0' : 'Hàng này không có trong danh mục, gỡ rồi chọn lại', toi: v.key })));
    }
    const moThieu = ds => P.chuaGhi(ds, i => {
        const x = ds[i].toi;
        if (x === 'ncc') chonNcc(); else if (x === 'them') moChonHang(); else moMotHang(ds.slice(i).map(m => m.toi), 'còn thiếu');
    });

    /* =================================================================
     *  CHỌN HÀNG
     * ================================================================= */
    /** Hàng đã nhập, mới nhất trước: của nhà cung cấp đang chọn; họ chưa có phiếu nào thì lấy chung mọi nhà cung cấp. */
    function hayMua() {
        const ncc = C.supplier(), gom = ds => {
            const co = new Map();
            ds.forEach(b => b.items.forEach(it => { const v = tuPhieu(it); if (v.id && !co.has(khoa(v))) co.set(khoa(v), Object.assign(v, { ngay: ngayCua(b) })); }));
            return [...co.values()];
        };
        const rieng = ncc ? gom(C.history().filter(b => Number(b.supplier_id) === Number(ncc.id))) : [];
        return rieng.length ? ['Hay mua của nhà cung cấp này', rieng] : ['Mới mua gần đây', gom(C.history())];
    }

    function moChonHang() {
        const [nhom, hay] = hayMua(), chon = new Map(), vuaThem = [];       // chon: khoa → hàng đang tích
        let co = new Set(C.lines().map(khoa)), kw = '', ds = [], dang = false, hong = false, lan = 0, dangTon = '';
        const dong = (v, phu) => {
            const k = khoa(v), roi = co.has(k), on = roi || chon.has(k);
            return `<button type="button" class="nl${roi ? ' dis' : ''}" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-do="tich" data-id="${k}"${roi ? ' disabled' : ''}><span class="tick${on ? ' on' : ''}">${ic('ok', 16)}</span><span class="mt"><b>${e(v.name)}</b><small>${roi ? 'Đã có trong phiếu' : phu}</small></span>${phaiTon(v)}</button>`;
        };
        const themMoi = () => (D.canQuickAdd ? add('Thêm nguyên vật liệu mới', 'plus', 'moi') : '');
        /** Tìm theo chữ đang gõ; câu trả lời của lần gõ trước về trễ thì bỏ. */
        const tim = l => {
            const n = ++lan;
            ds = []; hong = false; dang = !!kw;
            l.refresh();
            return !kw ? null : C.findItems(kw).then(r => { if (n !== lan) return; ds = r; ds.forEach(nhoTon); dang = false; l.refresh(); },
                err => { if (n !== lan) return; dang = false; hong = true; l.refresh(); N.fail(err); });
        };
        const L = N.open({
            title: 'Chọn hàng hóa', x: true,
            dirty: () => chon.size > 0 && { title: 'Bỏ các món vừa tích?', text: `${chon.size} mặt hàng đã tích chưa thêm vào phiếu.`, ok: 'Bỏ', cancel: 'Chọn tiếp' },
            leave: () => { lan++; },
            search: {
                ph: 'Gõ hoặc nói tên hàng…', focus: !hay.length,
                input: (v, l) => { kw = v; dangTon = ''; tim(l); }
            },
            body: l => {
                if (kw) {
                    if (dang) return loading('Đang tìm…');
                    if (hong) return empty('warn', 'Chưa tìm được', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'timlai')}</div>`;
                    if (!ds.length) return empty('find', 'Không tìm thấy hàng hóa', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`) + (D.canQuickAdd ? sec('', themMoi()) : '');
                    return sec(`Tìm thấy · ${ds.length}`, ds.map(v => dong(v, [e(v.code), khoCua(v)].filter(Boolean).join(' · '))).join('') + themMoi())
                        + (ds.length >= 15 ? '<p class="hint">Chỉ hiện 15 hàng đầu. Gõ thêm chữ để ra đúng món.</p>' : '');
                }
                if (!hay.length) return '<p class="hint">Gõ tên hàng để tìm.</p>' + (D.canQuickAdd ? sec('', themMoi()) : '');
                const p = paging(l, hay, 20, 'mặt hàng'), k = p.ds.map(khoa).join();
                if (k !== dangTon) { dangTon = k; const n = lan; setTimeout(() => napTon(p.ds, v => { if (n !== lan || dangTon !== k) return false; L.set('ton' + khoa(v), oTon(khoa(v), v.unit)); return true; }), 0); }
                return sec(nhom, p.ds.map(v => dong(v, `${ngayGon(v.ngay)}: ${luong(v.qty, v.unit)} × ${donGia(v.price)}`)).join('')) + p.html + '<p class="hint">Hàng khác thì gõ tên ở ô tìm. Tích nhiều món rồi thêm một lượt.</p>';
            },
            foot: () => foot(btn(chon.size ? `Thêm ${chon.size} mặt hàng` : 'Tích món cần thêm', 'pri', chon.size ? 'plus' : '', { do: 'them', off: !chon.size })),
            on: {
                tich: (k, l) => { if (!chon.delete(k)) chon.set(k, ds.concat(hay).find(v => khoa(v) === k)); l.refresh(); },
                them: (id, l) => them(l),
                timlai: (id, l) => tim(l),
                moi: () => moThemNvl(kw, v => { chon.set(khoa(v), v); return them(L); })
            }
        });
        async function them(l) {
            for (const [k, v] of [...chon]) {
                const r = await C.addLine(v.type, v.id);        // mất mạng giữa chừng: món nào vào rồi thì thôi, còn lại vẫn tích
                if (!r.ok) throw new Error(`${v.name}: ${r.message}`);
                info.set(k, r.data);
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

    /** Thêm nhanh nguyên vật liệu vào danh mục (quản trị và người được giao sửa màn này). xong(hàng) → Promise: đưa luôn vào phiếu. */
    function moThemNvl(ten, xong) {
        const lay = q => [...document.querySelectorAll(q)].map(o => o.value).filter(Boolean);
        const loai = lay('#qam-form select[name=classification] option'), dv = P.donVi(lay('#qam-units option').slice(0, 4)), ncc = C.supplier();
        let loaiChon = '';
        N.open({
            title: 'Thêm nguyên vật liệu', x: true, focus: ten ? '' : 'ten',
            dirty: L => L.val('ten') !== ten || !!dv.dv || !!loaiChon,
            body: L => sec('', field('Tên nguyên vật liệu *', 'ten', L.el && L.$('[data-f="ten"]') ? L.val('ten') : ten, 'chu', { max: 255 }) + dv.html())
                + (loai.length ? sec('Phân loại', `<div class="g2">${loai.map((t, i) => `<button type="button"${loaiChon === t ? ' class="on" aria-pressed="true"' : ''} data-do="loai" data-id="${i}">${e(t)}</button>`).join('')}</div>`) : '')
                + sec('', row('Nhà cung cấp', ncc ? e(ncc.supplier_name) : 'Chưa chọn'))
                + box('g', 'Nguyên vật liệu mới có tồn 0 và chưa có giá. Thêm xong máy đưa luôn vào phiếu, bạn nhập số lượng và đơn giá.')
                + '<p class="hint">Trùng tên với nguyên vật liệu đã có thì máy báo mã cũ, không tạo thêm.</p>',
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Thêm vào phiếu', 'pri', 'ok', 'them')),
            input: dv.input,
            on: Object.assign({
                loai: (i, L) => { loaiChon = loaiChon === loai[i] ? '' : loai[i]; L.refresh(); },
                them: async (id, L) => {
                    const t = L.val('ten').replace(/\s+/g, ' ');
                    if (!t) { N.toast('Nhập tên nguyên vật liệu.', 'r'); L.$('[data-f="ten"]').focus(); return; }
                    let r;
                    try { r = await C.quickAdd(t, dv.dv, loaiChon); } catch (err) { throw new Error('Mất kết nối, chưa rõ đã thêm hay chưa. Bấm lại; máy báo trùng tên là đã thêm rồi.'); }
                    if (!r || !r.success) throw new Error((r && r.message) || 'Chưa thêm được nguyên vật liệu.');
                    L.close();
                    try { await xong({ type: 'material', id: Number(r.id), name: r.name, unit: dv.dv }); } catch (err) { throw new Error(`Đã thêm “${r.name}” vào danh mục nhưng chưa đưa vào phiếu được. Bấm Thêm lần nữa.`); }
                    N.toast(`Đã thêm “${r.name}” (${r.code}) vào danh mục.`);
                }
            }, dv.on)
        });
    }

    /* =================================================================
     *  MỘT MẶT HÀNG
     * ================================================================= */
    const VAT = [0, 5, 8, 10];
    /** Nhập số lượng, giá, thuế của một hoặc nhiều dòng nối tiếp nhau. Gõ tới đâu ghi vào phiếu tới đó. nhom: 'vừa chọn', 'còn thiếu'. */
    function moMotHang(ks, nhom) {
        let i = 0, vatKhac = false;
        const doc = () => C.line(ks[i]);
        const dat = (o, L) => { C.setLine(ks[i], o); luu(); tinhLai(L); };
        const dongKho = v => { const m = ton.get(khoa(v)); return line(khoCua(v), [m && m.code ? e(m.code) : '', nhom && ks.length > 1 ? `món ${i + 1} trong ${ks.length} món ${nhom}` : ''].filter(Boolean).join(' · '), phaiTon(v), { i: 'box' }); };
        const napKho = L => { const v = doc(); if (v) napTon([v], () => { const x = doc(); if (con(L) && x && khoa(x) === khoa(v)) L.set('kho', dongKho(x)); }); };
        const thuePhu = v => (v.vat > 0 ? tick('incl', v.incl, 'Tính thuế trên cả chi phí khác') : '') + row('Tiền thuế', tien(v.vatAmount));
        const lyDo = v => (v.other > 0 ? field('Lý do', 'lydo', v.note, 'chu', { max: 500, ph: 'Không bắt buộc…' }) : '');
        const lanNay = v => (v.qty > 0 ? G.gia(moiDv(v)) : '…');
        /** Tính lại các con số trên màn, không vẽ lại ô đang gõ. */
        function tinhLai(L) {
            const v = doc();
            L.set('tt', tien(v.amount));
            L.set('thuephu', thuePhu(v));
            L.set('moi', lanNay(v));
            L.set('chip', bien(v));
            L.set('tong', tong('Tổng nhập kho', v.total));
            if (!!L.$('[data-f="lydo"]') !== v.other > 0) L.set('lydo', lyDo(v));
        }
        const L0 = N.open({
            title: () => (doc() || { name: 'Hàng hóa' }).name,
            focus: doc().qty > 0 ? '' : 'sl',
            leave: doi,
            body: () => {
                const v = doc(), cu = truoc(v), khac = vatKhac || VAT.indexOf(v.vat) < 0;
                return sec('', `<div data-p="kho">${dongKho(v)}</div>`)
                    + sec('Số lượng và giá', `<div class="row"><span class="l">Số lượng${v.unit ? ` (${e(v.unit)})` : ''}</span>${step('sl', v.qty || '', { b: N.buoc(v.qty), nhan: 'Số lượng' })}</div>`
                        + `<div class="row"><span class="l">Đơn giá<br><small>${cu.gia > 0 ? 'Lần trước ' + donGia(cu.gia) : 'Chưa mua lần nào'}</small></span>${fld('gia', v.price || '', 'gia', { nhan: 'Đơn giá' })}</div>`
                        + row('Thành tiền', `<span data-p="tt">${tien(v.amount)}</span>`) + row('Đơn vị', e(v.unit) || 'chưa có', v.type === 'product' ? null : { i: 'pen', do: 'dv' }))
                    + sec('Thuế VAT', `<div class="thue">${VAT.map(k => `<button type="button"${!khac && v.vat === k ? ' class="on" aria-pressed="true"' : ''} data-do="vat" data-id="${k}">${k}%</button>`).join('')}<button type="button"${khac ? ' class="on" aria-pressed="true"' : ''} data-do="vatkhac">Khác</button></div>`
                        + (khac ? `<div class="row"><span class="l">Thuế suất (%)</span>${fld('vat', v.vat || '', 'so', { nhan: 'Thuế suất' })}</div>` : '') + `<div data-p="thuephu">${thuePhu(v)}</div>`)
                    + sec('Chi phí khác', `<div class="row"><span class="l">Số tiền</span>${fld('cp', v.other || '', 'tien', { nhan: 'Chi phí khác' })}</div><div data-p="lydo">${lyDo(v)}</div>`)
                    + sec(`Giá nhập mỗi ${tenDv(v)}`, row('Lần trước', cu.gom > 0 ? G.gia(cu.gom) : 'chưa có') + row('Lần này', `<span data-p="moi">${lanNay(v)}</span>`), `<span data-p="chip">${bien(v)}</span>`)
                    + '<p class="hint">Giá nhập đã gồm thuế và chi phí khác.</p>';
            },
            foot: () => { const het = i >= ks.length - 1; return foot(btn('Gỡ', 'red', 'bin', 'go') + btn(het ? 'Xong' : 'Xong, món kế', 'pri', het ? 'ok' : 'go', 'xong'), `<div data-p="tong">${tong('Tổng nhập kho', doc().total)}</div>`); },
            input: (f, x, L) => {
                const n = so(x.value), trongO = x.value.trim() === '';
                if (f === 'sl' && (trongO || (n >= 0 && n <= SL_TOI_DA))) dat({ qty: trongO ? 0 : n }, L);
                if (f === 'gia' && (trongO || n >= 0)) dat({ price: trongO ? 0 : n }, L);
                if (f === 'vat' && (trongO || (n >= 0 && n <= 100))) dat({ vat: trongO ? 0 : n }, L);
                if (f === 'cp') dat({ other: Number(x.value.replace(/\D/g, '')) || 0 }, L);
                if (f === 'lydo') dat({ note: x.value.replace(/\s+/g, ' ') }, L);
            },
            change: (f, x, L) => {
                if (f === 'incl') { dat({ incl: x.checked }, L); return; }
                if (f !== 'sl' && f !== 'vat') return;
                const n = so(x.value), v = doc(), dung = f === 'sl' ? v.qty : v.vat, tron = Math.round(dung * 100) / 100;
                if (x.value.trim() !== '' && n !== dung) {               // gõ sai: trả về số đúng gần nhất
                    N.toast(f === 'sl' ? (n > SL_TOI_DA ? 'Số lượng lớn quá.' : 'Số lượng chưa đúng. Gõ số, ví dụ 12,5.') : 'Thuế suất chưa đúng. Gõ số từ 0 tới 100.', 'r');
                    x.value = oSo(dung || '');
                } else if (tron !== dung) {
                    dat(f === 'sl' ? { qty: tron } : { vat: tron }, L);
                    x.value = oSo(tron);
                    N.toast(`${f === 'sl' ? 'Số lượng' : 'Thuế suất'} ghi được tối đa 2 số lẻ, máy làm tròn thành ${nf(tron, 2)}.`);
                }
            },
            on: {
                vat: (k, L) => { vatKhac = false; dat({ vat: Number(k) }, L); L.refresh(); },
                vatkhac: (id, L) => { vatKhac = true; L.refresh(); L.$('[data-f="vat"]').focus(); },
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
            vatKhac = false;
            doi();
            L.refresh();
            L.$('main').scrollTop = 0;
            if (!(doc().qty > 0)) L.$('[data-f="sl"]').focus({ preventScroll: true });
            napKho(L);
        }
        napKho(L0);
    }

    function moDonVi(key, L) {
        const v = C.line(key);
        P.doiDonVi({
            ten: v.name, dv: v.unit, ds: [...document.querySelectorAll('#qam-units option')].map(o => o.value).filter(Boolean).slice(0, 8),
            note: 'Đơn vị nằm trong danh mục nguyên vật liệu: đổi ở đây thì mọi màn đều đổi theo. Số lượng và giá giữ nguyên.',
            doi: u => C.setUnit(key, u).then(r => { if (!r.ok) throw new Error(r.message); doi(); L.refresh(); })
        });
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
                const ds = C.lines(), t = C.totals(), n = s.anh.ds.length, luc = s.ngay || C.now();
                const xem = ds.map(v => [v, C.priceChange(v, truoc(v).gom)]).filter(([v, d]) => d || !(v.price > 0));
                return sec('Phiếu nhập', row('Nhà cung cấp', e(C.supplier().supplier_name)) + row('Ngày giờ ghi', `${ngayVN(luc)} ${s.ngay ? luc.slice(11, 16) : '<small>Lấy giờ lúc bấm Ghi</small>'}`) + row('Nhập tại', nhapTai(ds)) + row('Ảnh hóa đơn', n ? n + ' ảnh' : '<span class="or">Chưa có</span>'))
                    + (n ? '' : box('y', 'Chưa có ảnh hóa đơn. Vẫn ghi được; muốn thêm ảnh sau thì mở phiếu, bấm Sửa phiếu.'))
                    + sec(`Hàng hóa · ${ds.length}`, ds.map(v => dongGon(v)).join(''))
                    + (xem.length ? sec(`Nên xem lại · ${xem.length}`, xem.map(([v, d]) => line(e(v.name), d ? `Giá nhập ${G.cuMoi(d.old, d.now)}` : 'Đơn giá đang là 0 ₫', (d ? G.chip(d.old, d.now) : chip('Chưa có giá', 'y')) + goIc, { do: 'hang', id: v.key })).join('')) : '')
                    + secTien(t) + J.khoi('buttoan');
            },
            foot: () => (S === s ? foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Ghi', 'pri', 'ok', 'ghi'), tong('Tổng giá trị đơn hàng', C.totals().total)) : ''),
            on: { hang: key => moMotHang([key]), buttoan: () => moButToan(), ghi: () => { const ds = thieu(); if (ds.length) { moThieu(ds); return null; } return ghiMoi(); } }
        });
    }

    /** Phiếu b đọc từ máy chủ có đúng là phiếu mình vừa gửi không (người khác có thể ghi cùng giây). */
    const cuaToi = (b, t) => Number(b.supplier_id) === t.ncc && Math.round(Number(b.inventory_value)) === t.tong;
    /** Gửi phiếu trong bảng. Mất kết nối thì giữ lại dấu vết (s.treo) để lần bấm sau hỏi máy chủ trước, không ghi trùng. */
    async function gui(s) {
        if (s.anh.busy) throw new Error('Đang thu nhỏ ảnh, chờ một chút rồi bấm lại.');
        if (s.treo && !(s.sua && s.treo.khoa === s.sua.group_key)) {
            const b = await C.findBatch(s.treo.khoa);
            if (b && cuaToi(b, s.treo)) return { cu: b, khac: s.treo.chup !== chup() };
        }
        if (!s.sua && (!s.ngay || s.ngay > C.now())) C.setDateTime(C.now());
        while (C.history().some(b => b.group_key === C.stamp() && !(s.sua && b.group_key === s.sua.group_key))) C.setDateTime(P.them1Giay(C.stamp()));      // hai phiếu cùng giây sẽ dính làm một
        const kq = { khoa: C.stamp(), tong: C.totals().total, ncc: C.supplier().supplier_name, ds: C.lines() };
        s.treo = { khoa: kq.khoa, ncc: Number(C.supplier().id), tong: Math.round(kq.tong), chup: chup() };
        luu();
        let r;
        s.dangGhi = true;
        try { r = await C.record(); } catch (err) { s.dangGhi = false; doi(); throw err; }
        if (!r.ok) { s.dangGhi = false; s.treo = null; doi(); throw new Error(r.message); }
        return Object.assign(kq, { phieu: r.res.invoice_id, don: r.res.order_matches || [], caPhe: r.res.coffee_match || null, gia: r.res.price_changes || [] });
    }
    /** Đã vào sổ: dọn phiếu khỏi bảng và điện thoại, gửi ảnh, mở màn Kết quả. */
    async function xongPhieu(s, r) {
        const anh = s.anh.files(), sua = !!s.sua;
        if (r.cu) {
            r = { khoa: r.cu.group_key, tong: r.cu.inventory_value, ncc: r.cu.supplier_name, phieu: r.cu.invoice_id, ds: r.cu.items.map(tuPhieu), don: [], gia: [], truoc: true, khac: r.khac };
            await C.reloadHistory().catch(() => {});
        }
        hang.xep(r.phieu, r.ncc, anh);
        dongPhieu();
        quen();
        N.root();
        moKetQua(Object.assign(r, { anh: anh.length, sua }));
        hang.gui();
    }
    async function ghiMoi() { const s = S; await s.btXong; await xongPhieu(s, await gui(s)); }
    async function luuSua(L) {
        const s = S, anh = s.anh.files();
        if (chup() !== s.goc) { await xongPhieu(s, await gui(s)); return; }
        if (s.anh.busy) throw new Error('Đang thu nhỏ ảnh, chờ một chút rồi bấm lại.');
        const id = s.sua.invoice_id, ten = s.sua.supplier_name;
        dongPhieu();
        L.close();
        if (!anh.length) { N.toast('Phiếu không có gì thay đổi.'); return; }
        hang.xep(id, ten, anh);                     // chỉ thêm ảnh thì không ghi lại phiếu
        hang.gui();
    }

    function moKetQua(k) {
        const dvCua = g => (k.ds.find(v => v.type === 'material' && v.id === Number(g.material_id)) || {}).unit;
        const lech = n => (n ? `<span class="or">${n > 0 ? 'Cao' : 'Thấp'} hơn ${tien(Math.abs(n))}</span>` : 'Khớp');
        const don = (ten, phu, o) => line(ten, phu, chip('Đã nhận', 'g'), { i: 'truck' }) + row('Dự kiến', tien(o.expected_value)) + row('Thực nhập', tien(o.actual_value)) + row('Chênh lệch', lech(Math.round(Number(o.diff) || 0)));
        const nhom = k.don.length > 1 ? k.don[0] : null;
        const khungAnh = () => {
            const cho = hang.ds(k.phieu);
            if (!k.anh) return '';
            if (!cho.length) return box('g', `Đã lưu ${k.anh} ảnh hóa đơn, xem được cả ở màn Hình ảnh mua hàng.`);
            if (hang.dang()) return box('g', `Đang gửi ảnh hóa đơn ${k.anh - cho.length + 1}/${k.anh}…`);
            return box('r', `Còn ${cho.length} ảnh hóa đơn chưa gửi được${cho[0].loi ? `: ${e(cho[0].loi)}` : ''}. Phiếu vẫn đã ghi.`) + `<div class="fb">${btn('Gửi lại ảnh', 'out', 'share', 'guianh')}</div>`;
        };
        N.open({
            title: 'Kết quả', done: true, live: true,
            body: () => `<div class="done"><span>${ic('ok', 38)}</span><h2>${k.sua ? 'Đã lưu phiếu' : 'Đã nhập kho'}</h2><b class="big money">${tien(k.tong)}</b><small>${e(k.ncc)} · ${ngayVN(k.khoa)} ${k.khoa.slice(11, 16)}</small></div>`
                + (k.truoc ? box(k.khac ? 'y' : 'g', k.khac ? 'Phiếu đã vào sổ từ lần bấm trước. <b>Những chỗ sửa sau lần đó chưa được ghi</b>: bấm Xem phiếu rồi Sửa phiếu.' : 'Phiếu đã vào sổ từ lần bấm trước, chỉ mất câu trả lời của máy chủ. Máy không ghi trùng.') : '')
                + (k.don.length ? sec(`Đơn đặt hàng đã về · ${k.don.length}`, k.don.map(o => don('Đơn số ' + e(o.order_id), `${o.item_count} mặt hàng, máy tự xác nhận`, o)).join('')
                    + (nhom ? row('<b class="dam">Tổng dự kiến</b>', tien(nhom.group_expected_total)) + row('<b class="dam">Tổng thực nhập</b>', tien(nhom.group_actual_total)) : '')) : '')
                + (k.caPhe ? sec('Đơn đặt cà phê đã về', don('Đơn số ' + e(k.caPhe.order_id), 'Máy tự xác nhận', k.caPhe)) : '')
                + (k.gia.length ? sec(`Giá nhập biến động · ${k.gia.length}`, k.gia.map((g, i) => line(e(g.name), G.cuMoi(Number(g.old_price), Number(g.new_price)), G.chip(Number(g.old_price), Number(g.new_price)) + (g.material_id ? goIc : ''), g.material_id ? { do: 'gia', id: i } : null)).join(''))
                    + (k.gia.some(g => g.material_id) ? '<p class="hint">Chạm vào nguyên vật liệu để xem sản phẩm nào đổi giá vốn.</p>' : '') : '')
                + khungAnh(),
            foot: () => foot(btn('Xem phiếu', 'out', '', 'phieu') + (k.sua ? btn('Về lịch sử', 'pri', 'hist', 'lichsu') : btn('Nhập phiếu nữa', 'pri', 'plus', 'nua'))),
            on: {
                gia: i => { const g = k.gia[i]; G.anhHuong({ id: g.material_id, ten: g.name, dv: dvCua(g), cu: Number(g.old_price), moi: Number(g.new_price) }); },
                guianh: () => { hang.gui(); },
                phieu: () => { const b = timPhieu(k.khoa); N.root(); if (b) moPhieu(b); else moLichSu(); },
                lichsu: () => { N.root(); moLichSu(); },
                nua: () => { N.root(); return nhapPhieu(); }
            }
        });
    }

    /* =================================================================
     *  LỊCH SỬ NHẬP MUA
     * ================================================================= */
    /** "A, B, C" hoặc "A, B và 4 món khác"; đang tìm thì món khớp đứng trước. */
    function gonTen(b, k) {
        const ds = b.items.map(i => i.material_name);
        if (k) ds.sort((x, y) => (norm(y).indexOf(k) >= 0) - (norm(x).indexOf(k) >= 0));
        return e(ds.length > 3 ? `${ds.slice(0, 2).join(', ')} và ${ds.length - 2} món khác` : ds.join(', '));
    }
    function moLichSu(tim) {
        const nay = homNay(), loc = { kw: '', tu: '', den: '' };
        const TAB = [['tat', 'Tất cả', '', ''], ['thang', 'Tháng này', nay.slice(0, 8) + '01', nay], ['tuan', '7 ngày', homNay(-6), nay]];
        const hop = (tu, den) => { const k = norm(loc.kw); return C.history().filter(b => { const d = ngayCua(b); return !(tu && d < tu) && !(den && d > den) && (!k || chuCua(b).indexOf(k) >= 0); }); };
        N.open({
            title: 'Lịch sử nhập mua', live: true,
            search: { ph: 'Tìm nhà cung cấp, hàng…', focus: !!(tim && tim.focus), noi: !!(tim && tim.noi), input: (v, L) => { loc.kw = v; L.refresh(); } },
            body: L => {
                const p = paging(L, hop(loc.tu, loc.den), 10, 'phiếu'), on = TAB.find(t => t[2] === loc.tu && t[3] === loc.den), k = norm(loc.kw);
                return tabs(TAB.map(t => [t[0], `${t[1]} ${hop(t[2], t[3]).length}`]), on && on[0], 'tab')
                    + (p.ds.length ? p.ds.map(b => {
                        const nhan = String(b.date_display || '').split(':')[0], mau = { fresh: 'g', recent: 'y' }[b.date_color];
                        return `<button type="button" class="sec sp" data-do="phieu" data-id="${e(b.group_key)}"><div class="sph"><b class="gr">${ngayVN(ngayCua(b))} <small>${gioCua(b)}</small></b>${mau ? chip(e(nhan), mau) : `<small>${e(nhan)}</small>`}</div><div class="lst">${e(b.supplier_name) || 'Không có nhà cung cấp'}</div><div class="spq">${gonTen(b, k)}</div>
<div class="two"><span><small>Tổng giá trị</small><b class="money">${tien(b.inventory_value)}</b></span><span><small>Trong đó thuế, phí</small><b>${tien(b.purchase_cost)}</b></span></div></button>`;
                    }).join('') : empty('hist', C.history().length ? 'Không có phiếu nào khớp' : 'Chưa có phiếu nào', C.history().length ? 'Thử chữ khác hoặc nới khoảng ngày.' : '')) + p.html;
            },
            foot: () => foot(btn(P.nhanLoc(loc), 'pri', 'filt', 'loc')),
            on: {
                tab: (id, L) => { const t = TAB.find(x => x[0] === id); loc.tu = t[2]; loc.den = t[3]; L.page = 1; L.refresh(); },
                phieu: k => { const b = timPhieu(k); if (b) moPhieu(b); },
                loc: (id, L) => P.boLoc(loc, () => hop(loc.tu, loc.den).length, () => { L.page = 1; L.refresh(); })
            }
        });
    }

    /* =================================================================
     *  PHIẾU ĐÃ GHI
     * ================================================================= */
    function moPhieu(b) {
        const ds = b.items.map(tuPhieu), ngay = ngayVN(ngayCua(b)), cum = N.attach({ xem: true });
        const cong = k => ds.reduce((a, v) => a + v[k], 0);
        let tai = 'dang';               // ảnh: 'dang' đang tải · 'loi' · '' xong
        const layAnh = L => { tai = 'dang'; return C.photosOf(b.invoice_id).then(r => { cum.ds = r.map(p => ({ url: p.file_url, name: tenTep(p.file_url), tep: !laAnh(p.file_url) })); tai = ''; }, () => { tai = 'loi'; }).then(() => { if (con(L)) L.refresh(); }); };
        const coAnh = id => { if (id === Number(b.invoice_id)) layAnh(L0); };
        const L0 = N.open({
            title: 'Phiếu nhập ' + ngay, live: true,
            more: () => moThem(b),
            leave: () => { hang.nghe.delete(coAnh); cum.close(); },
            body: () => {
                const cho = hang.ds(b.invoice_id).length;
                return `<section class="sec sum"><small>${e(b.supplier_name) || 'Không có nhà cung cấp'}</small><b class="big money">${tien(b.inventory_value)}</b><small>Nhập ${nhapTai(ds)} · ghi lúc ${gioCua(b)}</small></section>`
                    + sec(`Hàng hóa · ${ds.length}`, ds.map((v, i) => dongGon(v, { do: 'hang', id: i })).join(''))
                    + secTien({ goods: b.inventory_value - b.purchase_cost, vat: cong('vatAmount'), other: cong('other'), total: b.inventory_value })
                    + sec('Hóa đơn mua hàng' + (cum.ds.length ? ' · ' + cum.ds.length : ''), tai === 'loi' ? `<p class="hint">Chưa tải được ảnh hóa đơn.</p>${add('Tải lại ảnh', 'hist', 'taianh')}` : tai && !cum.ds.length ? '<p class="hint">Đang tải ảnh…</p>' : cum.ds.length ? cum.html() : cho ? '' : '<p class="hint">Phiếu này chưa có ảnh hóa đơn.</p>')
                    + (cho ? box(hang.dang() ? 'g' : 'y', hang.dang() ? `Đang gửi ${cho} ảnh…` : `Còn ${cho} ảnh trên điện thoại này chưa gửi được. Mở “Ảnh hóa đơn chưa gửi” ở màn đầu để gửi lại.`) : '');
            },
            foot: () => (suaDuoc ? foot(btn('Xóa', 'red', 'bin', 'xoa') + btn('Sửa phiếu', 'pri', 'pen', 'sua')) : ''),
            on: {
                hang: i => moPhanTich(ds[i]),
                _dkxem: chamAnh(() => cum),
                taianh: (id, L) => layAnh(L),
                sua: () => moSua(b),
                xoa: (id, L) => xoaPhieu(b, L, cum.ds.length)
            }
        });
        hang.nghe.add(coAnh);
        layAnh(L0);
    }

    async function moThem(b) {
        const v = await N.options({
            title: 'Phiếu nhập ' + ngayVN(ngayCua(b)),
            items: [{ id: 'gui', i: 'share', t: 'Gửi ảnh phiếu nhập kho', s: 'Qua Zalo, Messenger hoặc lưu vào máy' }, { id: 'plain', i: 'in', t: 'In phiếu nhập kho', s: 'Khổ A4' }, { id: 'analysis', i: 'chart', t: 'In kèm phân tích hàng hóa', s: 'Thêm tồn, lần nhập gần nhất, lượng dùng' }]
        });
        if (v === 'gui') moGuiAnh(b); else if (v) await inPhieu(b, v);
    }

    /** Mở phiếu cũ ra sửa. Phiếu mới đang nhập dở (nếu có) đã cất trên điện thoại, sửa xong mở lại được. */
    async function moSua(b) {
        if (S && !S.sua) { luu(); tam = S; S = null; }
        const s = S = phien(b);
        let r;
        try { await mauXong; r = await C.openBatch(b.group_key); } catch (err) { dongPhieu(); throw err; }
        if (!r.ok) {
            dongPhieu();
            if (await N.ask({ title: 'Phiếu này không còn', text: 'Có thể vừa bị xóa hoặc đổi ngày ở máy khác.', ok: 'Tải lại lịch sử', cancel: 'Đóng' })) N.di(location.href, true);
            return;
        }
        s.sua = r.batch;
        s.ngay = C.stamp().replace(' ', 'T');
        s.goc = chup();
        dongBoAnh();
        moForm();
    }

    async function xoaPhieu(b, L, soAnh) {
        let taiLai = false;
        const xong = await N.ask({
            title: `Xóa phiếu ${ngayVN(ngayCua(b))}?`, text: `<b>${e(b.supplier_name)}</b><br>${b.items.length} mặt hàng, ${tien(b.inventory_value)}`,
            warn: `Máy trừ lại tồn kho, xóa bút toán của phiếu và tính lại giá vốn các lần sản xuất từ ngày ${ngayGon(ngayCua(b))}. Giá mua về giá của lần nhập trước, đơn đặt hàng đã khớp phiếu này về chưa nhận. <b>Không lấy lại được.</b>`,
            html: soAnh ? `<p class="hint">Phiếu có ${soAnh} ảnh hóa đơn, xóa phiếu rồi có thể không xem lại được. Cần giữ thì lưu về máy trước.</p>` : '', ok: 'Xóa phiếu', kind: 'dan', icon: 'bin',
            run: async () => {
                const r = await C.deleteBatch(b.group_key);
                if (r.ok) return;
                if (await C.findBatch(b.group_key)) throw new Error(r.message);
                taiLai = true;              // phiếu đã mất từ trước (lần xóa trước rớt mạng, hoặc người khác xóa): lấy lại cả lịch sử
            }
        });
        if (!xong) return;
        quen();
        hang.bo(b.invoice_id);
        if (taiLai) { N.di(location.href, true); return; }
        L.close();
        N.refresh();
        N.toast(`Đã xóa phiếu ${ngayVN(ngayCua(b))}, tồn kho đã trừ lại.`);
    }

    /* ---------- Phân tích một mặt hàng ---------- */
    function moPhanTich(v) {
        let d = null, hong = false;
        const lay = L => C.analysis([{ type: v.type, id: v.id }]).then(r => { d = r[khoa(v)] || null; hong = !d; }, err => { hong = true; if (con(L)) N.fail(err); }).then(() => { if (con(L)) L.refresh(); });
        const bon = q => `<div class="bon">${[['m1', '1 tháng'], ['m3', '3 tháng'], ['m6', '6 tháng'], ['y1', '1 năm']].map(([k, t]) => `<span><b>${nf(q[k])}</b><small>${t}</small></span>`).join('')}</div>`;
        const dong = (r, phu, tienDong) => line(ngayVN(r.date), phu, nr(tien(tienDong), Number(r.quantity) > 0 ? `${G.gia(tienDong / r.quantity)}/${tenDv(v)}` : ''));
        const L0 = N.open({
            title: v.name,
            body: () => {
                if (hong) return empty('warn', 'Chưa tải được', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>`;
                if (!d) return loading('Đang xem lịch sử mặt hàng…');
                const nhap5 = d.recent || [], sp = d.products || [], xuat = d.exports || [];
                return `<section class="sec sum"><small>Tồn hiện tại</small><b class="big${Number(d.stock) > 0 ? '' : ' hetton'}">${luong(d.stock, v.unit)}</b><small>${khoCua(v)}</small></section>`
                    + sec(v.type === 'product' ? 'Lượng xuất kho' : 'Lượng dùng cho sản xuất', bon((v.type === 'product' ? d.export_qty : d.usage) || {}))
                    + sec(nhap5.length ? `${nhap5.length} lần nhập gần nhất` : 'Lần nhập gần nhất', nhap5.map(r => dong(r, `${luong(r.quantity)} × ${donGia(r.unit_price)}${r.invoices > 0 ? ' · có hóa đơn' : ''}`, r.total)).join('') || '<p class="hint">Chưa nhập lần nào.</p>')
                    + (v.type === 'product' ? sec('Xuất kho gần đây', xuat.map(r => dong(r, `${luong(r.quantity)} × ${donGia(r.unit_price)}${r.customer ? ' · ' + e(r.customer) : ''}`, r.amount)).join('') || '<p class="hint">Chưa xuất lần nào.</p>')
                        : sec(`Sản phẩm dùng · ${sp.length}`, sp.map(p => line(e(p.product_name), `Định mức ${nf(p.norm, 6)}${v.unit ? ' ' + e(v.unit) : ''} · lần gần nhất làm ${luong(p.finished)}`)).join('') || '<p class="hint">Không có sản phẩm nào dùng nguyên liệu này.</p>'));
            },
            on: { lai: (id, L) => { hong = false; L.refresh(); return lay(L); } }
        });
        lay(L0);
    }

    /* ---------- Gửi ảnh phiếu, in ---------- */
    const inPhieu = (b, kieu) => P.in(() => C.openPrint(b, kieu), C.closePrint);
    const moGuiAnh = b => P.guiAnh({ title: 'Phiếu nhập kho', tep: `phieu-nhap-kho-${ngayCua(b)}.png`, anh: () => C.receiptPng(b), in: () => inPhieu(b, 'plain') });

    /* =================================================================
     *  BẬT
     * ================================================================= */
    /** Xoay máy từ khổ máy tính về khổ điện thoại lúc đang nhập phiếu mới: nhận luôn phiếu đó làm phiếu nhập dở. */
    function nhanPhieu() {
        if (S || nhap || C.editing() || !suaDuoc || (!C.supplier() && !C.lines().length)) return;
        S = phien();
        if (C.date() !== homNay()) S.ngay = C.stamp().replace(' ', 'T');
        dongBoAnh();
        doi();
    }
    N.start(manDau, { an: '.mdd,.ppc-modal-overlay,.rmr-toast,#print-modal', vao: nhanPhieu });
    document.addEventListener('rmr:photos', dongBoAnh);
    document.addEventListener('je:blocks-ready', N.refresh);

    if (suaDuoc) hang.nap();

    P.lamMoi(() => C.reloadHistory().then(ok => { if (!ok && N.layers.length === 1) N.di(location.href, true); else { quen(); N.refresh(); } }, () => {}));
})();
