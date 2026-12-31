/* =====================================================================
 *  QUẢN LÝ SẢN PHẨM — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, khung trượt:         NVM      (public/js/shared/mobile_app.js)
 *    · Số liệu, lệnh ghi:                    MPL_CORE (cuối manage_product_list.php) — đọc từ bảng của bản máy tính, ghi xong thì sửa luôn bảng đó.
 *    · Thẻ có ảnh, tìm không dấu, mẫu điền:  NVDM     (catalog_mobile.js) — chung với các màn danh mục khác.
 *    · Giữ sản phẩm đang điền dở:            NVNhap   (public/js/shared/mobile_draft.js)
 *
 *  Màn đầu → Danh sách, tìm → Bộ lọc
 *          → Một sản phẩm → Xem ảnh → Thay ảnh · Sửa giá · Sửa → Kiểm lại chỗ đã sửa · Ngưng bán, Bán lại · Gộp → Kiểm lại → Kết quả · Xóa
 *          → Thêm sản phẩm → Kiểm lại → Trùng tên → Kết quả
 *          → Chụp ảnh còn thiếu · Điền giá còn thiếu → Kiểm lại
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.MPL_CORE, CF = window.MPL_CONFIG, D = window.NVDM;
    if (!N || !C || !D || !window.NVNhap) return;

    const { e, nf, tien, pt, so, norm, ic, goIc, btn, mini, foot, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, paging } = N;
    const { tim, hinh, cuMoi, chon, tron, tich, cauLoi } = D;

    N.css(`.anhto{position:relative;margin-top:12px;height:212px;border-radius:12px;overflow:hidden;background:var(--xam)}.anhto.ngung .ra{opacity:.55}.chupto{position:absolute;right:10px;bottom:10px;display:flex;gap:8px}
.trong{height:100%;border:1.5px dashed var(--tat);border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--chu3);font-weight:600;background:var(--o)}.trong:not(:last-child){padding-bottom:44px}
.che{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px 14px;background:rgba(17,24,39,.72);color:#fff;font-weight:600;text-align:center}.che .quay{color:#fff}.che.hong{padding-bottom:60px}
.tenl{padding:12px 2px;border-bottom:1px solid var(--vien)}.tenl>b{display:block;font-size:17px;line-height:1.35;overflow-wrap:anywhere}.cs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.gial{padding:11px 2px}.gial b{font-size:23px;font-weight:800;line-height:1.2}.gial .or{font-size:18px}.gial small{display:block}
.anhf{display:flex;align-items:center;gap:14px;padding:12px 2px}.anhf .nut{flex:1;display:grid;gap:8px}.anhf .nut .mini{width:100%}.anhm{margin:-4px 2px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.doianh{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px 0}.doianh figure{margin:0;text-align:center}.ko{height:150px;border-radius:12px;overflow:hidden;border:1px solid var(--vien);background:var(--xam);display:flex;align-items:center;justify-content:center}.ko.m{border:2.5px solid var(--xanh)}.ko img{width:100%;height:100%;object-fit:contain;display:block}.doianh figcaption{margin-top:7px;font-size:13.5px;font-weight:600}
.hang2{display:flex;gap:8px;padding:0 2px 12px}.hang2 .mini{flex:1}.sec>.mon:not(:last-child){border-bottom:0}.kep{gap:6px;display:flex}`);

    const SX = 'Sản xuất', TM = 'Thương mại', SUA = CF.canEdit;
    const NOI_DUNG_GIA = 'Giá mới dùng ngay ở Nhập giá vốn sản xuất, Định mức, Xuất kho bán hàng, Đơn hàng từ chi nhánh.';
    const CHUA = '<span class="or">Chưa điền</span>';

    /* ---------- Một sản phẩm viết ra chữ ----------
     * p = một dòng của bảng: { id, product_name, common_product_name ('' = theo tên sản phẩm), unit, image_url, category_id, category_name, inner_packaging_spec,
     *     outer_packaging_spec, weight_kg, selling_price (0 = chưa có), has_nutrition_fact, is_new_product, type, supplier_id, supplier_name, discontinued } */
    const ten = p => p.product_name || 'Chưa có tên #' + p.id;
    const goi = p => p.common_product_name || ten(p);
    const donVi = p => e(p.unit || 'sản phẩm');
    const cach = ds => ds.filter(Boolean).map(e).join(' · ');
    const maSo = p => cach(['#' + p.id, p.category_name || 'chưa xếp danh mục']);
    const hoa = s => s.charAt(0).toUpperCase() + s.slice(1);
    const noi = ds => (ds.length < 2 ? ds.join('') : ds.slice(0, -1).join(', ') + ' và ' + ds[ds.length - 1]);
    const tenDm = id => { const c = C.categories.find(x => x.id === id); return c ? c.name : ''; };
    const tenNcc = id => { const s = C.suppliers.find(x => x.id === id); return s ? s.supplier_name : ''; };
    const moiTruoc = () => C.products().sort((a, b) => b.id - a.id);
    /** Giá, số kg lạ so với hàng của xưởng: thường là gõ thiếu hoặc thừa số 0, hay gõ gam vào ô kg. */
    const giaLa = g => g > 0 && (g < 1000 || g > 10000000), kgLa = k => k > 50;

    const theSp = (p, to = e) => D.the({
        id: p.id, hinh: anh(p), ten: to(ten(p)), mo: p.discontinued,
        phu: (p.common_product_name ? `Thường gọi: ${to(p.common_product_name)}<br>` : '') + cach([p.unit, p.category_name, p.supplier_name]),
        duoi: (p.selling_price ? `<b class="money">${tien(p.selling_price)}</b>` : '<span class="or">Chưa có giá</span>') + (p.is_new_product ? chip('Mới', 'g') : '') + (p.discontinued ? chip('Ngưng bán') : '')
    });
    const monSp = (p, phu, r, o) => D.mon({ hinh: anh(p), ten: e(ten(p)), phu }, r, o);
    const dongGia = p => row('Giá xuất xưởng', p.selling_price ? tien(p.selling_price) : '<span class="or">Chưa có giá</span>', { m: p.selling_price > 0 });

    /* =================================================================
     *  ẢNH
     *  dia: ảnh vừa lưu trong lần mở trang này, dùng luôn bản nằm trên điện thoại, khỏi tải về.
     *  gui: ảnh đang gửi hoặc gửi hỏng, id sản phẩm → { tep, url, loi }. Còn nằm ở đây là máy chủ chưa có.
     * ================================================================= */
    const dia = new Map(), gui = new Map();
    const anh = p => (p.image_url ? dia.get(p.image_url) || C.imageUrl(p.image_url) : '');
    const layAnh = (chup, nhan) => N.takeFiles({ chup }, ds => nhan(ds[0]));
    const luuAnh = (id, tep, url) => C.upload(id, tep).then(duong => { dia.set(duong, url); });

    async function guiLai(id) {
        const a = gui.get(id);
        a.loi = '';
        N.refresh();
        try { await luuAnh(id, a.tep, a.url); if (gui.get(id) === a) gui.delete(id); } catch (err) { a.loi = cauLoi(err); }
        N.refresh();
    }
    /** Món chưa có ảnh: chụp xong là gửi ngay, người dùng làm tiếp việc khác được. */
    async function guiAnh(id, tep) {
        const a = { tep, url: '', loi: '' };
        gui.set(id, a);
        N.refresh();
        try { a.tep = await N.shrink(tep); a.url = URL.createObjectURL(a.tep); } catch (err) { gui.delete(id); N.fail(err); N.refresh(); return; }
        await guiLai(id);
    }
    // Mất mạng lúc gửi: có mạng lại thì tự gửi nốt (món đã có ảnh rồi thì thôi, kẻo đè mất ảnh người khác vừa chụp)
    window.addEventListener('online', () => { gui.forEach((a, id) => { const p = C.product(id); if (a.loi && p && !p.image_url) guiLai(id); }); });
    // Nút Quay lại của máy ở màn đầu đi thẳng ra khỏi trang, không qua khung: nhờ trình duyệt hỏi
    window.addEventListener('beforeunload', ev => { if (gui.size) ev.preventDefault(); });

    /** Món đã có ảnh: đặt hai ảnh cạnh nhau cho xem rồi mới thay, vì máy chủ xóa hẳn ảnh cũ. LXem: màn xem ảnh lớn đang mở, thay xong thì đóng luôn. */
    function thayAnh(id, tepGoc, chup, LXem) {
        const p = C.product(id);
        let tep = null, url = '';
        const L = N.open({
            title: 'Thay ảnh', x: true,
            body: () => sec(e(goi(p)), `<div class="doianh"><figure><div class="ko"><img src="${e(anh(p))}" alt=""></div><figcaption>Đang dùng</figcaption></figure><figure><div class="ko m">${tep ? `<img src="${url}" alt="">` : '<i class="quay"></i>'}</div><figcaption class="gr">Ảnh vừa ${chup ? 'chụp' : 'chọn'}</figcaption></figure></div>`)
                + box('y', '<b>Ảnh đang dùng sẽ bị xóa hẳn.</b><br>Lưu ảnh mới rồi thì không lấy lại ảnh cũ được.'),
            foot: () => foot(btn(chup ? 'Chụp lại' : 'Chọn lại', 'out', chup ? 'cam' : 'clip', 'lai') + btn('Dùng ảnh này', 'pri', 'ok', { do: 'luu', off: !tep })),
            on: {
                lai: () => layAnh(chup, nap),
                luu: async () => { await luuAnh(id, tep, url); (LXem || L).close(); N.refresh(); N.toast('Đã thay ảnh.'); }
            }
        });
        async function nap(f) {
            tep = null; L.refresh();
            try { tep = await N.shrink(f); url = URL.createObjectURL(tep); } catch (err) { L.close(); N.fail(err); return; }
            L.refresh();
        }
        nap(tepGoc);
    }
    const nhanAnh = (id, chup, LXem) => layAnh(chup, f => { const p = C.product(id); if (p && p.image_url) thayAnh(id, f, chup, LXem); else guiAnh(id, f); });
    const nutAnh = (id, lai) => mini(lai ? 'Chụp lại' : 'Chụp', 'cam', { do: 'chup', id }) + mini('Chọn tệp', 'clip', { do: 'chontep', id });
    const viecAnh = { chup: id => nhanAnh(Number(id), true), chontep: id => nhanAnh(Number(id), false), thulai: id => { guiLai(Number(id)); } };

    /* =================================================================
     *  DANH SÁCH, TÌM, LỌC
     * ================================================================= */
    const TT = { ban: p => !p.discontinued, ngung: p => p.discontinued, het: () => true };
    const CHI = {       // các ô tích "chỉ hiện sản phẩm…"
        anh: ['Chưa có ảnh', p => !p.image_url], gia: ['Chưa có giá xuất xưởng', p => !p.selling_price],
        kg: ['Chưa có khối lượng', p => !p.weight_kg], moi: ['Sản phẩm mới', p => p.is_new_product]
    };
    const locRa = (ds, l, tt) => ds.filter(p => TT[tt || l.tt](p) && (!l.loai || p.type === l.loai) && (!l.dm || p.category_id === l.dm) && Object.keys(CHI).every(k => !l[k] || CHI[k][1](p)));
    /** Tên các bộ lọc đang bật, không kể tab Đang bán / Ngưng bán. */
    const tenLoc = l => [l.loai && 'Hàng ' + l.loai.toLowerCase(), l.dm && tenDm(l.dm), ...Object.keys(CHI).map(k => l[k] && CHI[k][0])].filter(Boolean);

    /** Chọn một danh mục. Trả id, 0 = dòng "khong", null = đóng, không chọn. */
    const chonDm = (dang, khong) => N.options({ title: 'Chọn danh mục', items: C.categories.map(c => ({ id: c.id, t: e(c.name), r: c.id === dang ? 'Đang chọn' : '' })).concat({ id: 0, t: khong, r: dang ? '' : 'Đang chọn' }) });

    /** o = { tt, loai, focus, noi } */
    function moDs(o) {
        const l = { tt: o.tt || 'ban', loai: o.loai || '' };
        let k = null, kw = '';
        N.open({
            title: () => (k || !l.loai ? 'Sản phẩm' : 'Hàng ' + l.loai.toLowerCase()), live: true,
            search: { ph: 'Tìm tên, tên thường gọi…', focus: o.focus, noi: o.noi, input: (v, L) => { kw = v; k = v ? tim(v) : null; L.refresh(); L.$('main').scrollTop = 0; } },
            body: L => {
                const het = moiTruoc(), ds = k ? het.filter(p => k.co(`${p.product_name} ${p.common_product_name} #${p.id}`)) : locRa(het, l), p = paging(L, ds, 10, 'sản phẩm');
                const the = p.ds.map(x => theSp(x, k ? k.to : e)).join('') + p.html;
                if (k) return (ds.length ? `<div class="gt"><h2>Tìm thấy · ${ds.length}</h2>${ds.some(x => x.discontinued) ? '<small>Có cả hàng ngưng bán</small>' : ''}</div>${the}` : empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`))
                    + (SUA ? sec('', add('Không có? Thêm sản phẩm mới', 'plus', 'them')) : '') + '<p class="hint">Gõ không dấu cũng ra. Máy tìm cả tên thường gọi.</p>';
                const dang = tenLoc(l);
                return tabs([['ban', 'Đang bán'], ['ngung', 'Ngưng bán'], ['het', 'Tất cả']].map(([id, t]) => [id, `${t} ${locRa(het, l, id).length}`]), l.tt, 'tt')
                    + (dang.length ? `<div class="gt"><small>Đang lọc: ${dang.map(e).join(', ')}</small>${mini('Bỏ lọc', '', 'bo')}</div>` : '')
                    + (ds.length ? the : empty('box', 'Không có sản phẩm nào', dang.length ? 'Bỏ bớt bộ lọc để thấy nhiều hơn.' : ''));
            },
            foot: () => { const n = tenLoc(l).length; return k ? '' : foot(btn('Lọc' + (n ? ' · ' + n : ''), 'out', 'filt', 'loc') + (SUA ? btn('Thêm sản phẩm', 'pri', 'plus', 'them') : '')); },
            on: {
                xem: id => { moSp(Number(id)); },
                tt: (id, L) => { l.tt = id; L.page = 1; L.refresh(); L.$('main').scrollTop = 0; },
                bo: (id, L) => { Object.keys(l).forEach(x => { if (x !== 'tt') l[x] = ''; }); L.page = 1; L.refresh(); },
                loc: (id, L) => moLoc(l, () => { L.page = 1; L.refresh(); L.$('main').scrollTop = 0; }),
                them: () => { themSp(norm(kw) !== kw.toLowerCase() ? kw : ''); }      // chữ tìm có dấu thì lấy làm tên; gõ không dấu thì để trống
            }
        });
    }

    function moLoc(goc, xong) {
        const l = Object.assign({}, goc), doi = ten => (v, L) => { l[ten] = v; L.refresh(); };
        N.open({
            title: 'Bộ lọc', x: true,
            body: () => {
                const nen = locRa(C.products(), { tt: l.tt, loai: l.loai, dm: l.dm });
                return sec('Trạng thái', chon([['ban', 'Đang bán'], ['ngung', 'Ngưng bán'], ['het', 'Tất cả']], l.tt, 'tt')) + sec('Loại', chon([['', 'Mọi loại'], [SX, SX], [TM, TM]], l.loai, 'loai'))
                    + sec('', row('Danh mục', l.dm ? e(tenDm(l.dm)) : 'Mọi danh mục', { i: 'go', do: 'dm' }))
                    + sec('Chỉ hiện sản phẩm', Object.keys(CHI).map(k => tich(k, l[k], CHI[k][0], '', nen.filter(CHI[k][1]).length)).join(''));
            },
            foot: () => foot(btn('Đặt lại', 'out', '', 'lai') + btn(`Xem ${locRa(C.products(), l).length} sản phẩm`, 'pri', '', 'xem')),
            change: (ten, x, L) => { l[ten] = x.checked; L.refresh(); },
            on: {
                tt: doi('tt'), loai: doi('loai'),
                dm: async (id, L) => { const v = await chonDm(l.dm || 0, 'Mọi danh mục'); if (v !== null) { l.dm = v; L.refresh(); } },
                lai: (id, L) => { Object.keys(l).forEach(k => { l[k] = ''; }); l.tt = 'ban'; L.refresh(); },
                xem: (id, L) => { Object.assign(goc, l); L.close(); xong(); }
            }
        });
    }

    /* =================================================================
     *  MỘT SẢN PHẨM
     * ================================================================= */
    function moSp(id) {
        const P = () => C.product(id);
        return N.open({
            title: () => { const p = P(); return p ? goi(p) : 'Sản phẩm'; }, live: true,
            more: SUA && (L => { const p = P(); return p && viecKhac(p, L); }),
            body: () => {
                const p = P(), a = gui.get(id), url = p && (a ? a.url : anh(p));
                if (!p) return empty('warn', 'Sản phẩm này không còn nữa', 'Có người vừa xóa, hoặc gộp vào sản phẩm khác.');
                return (p.discontinued ? box('y', '<b>Đang ngưng bán.</b> Lịch sử và tồn kho vẫn còn. Sản phẩm không hiện ở màn Định mức.') : '')
                    + `<section class="sec"><div class="anhto${p.discontinued ? ' ngung' : ''}">${url ? D.anhLon(url, 'anh') : `<div class="trong">${ic('img', 40)}Chưa có ảnh</div>`}${
                        a ? (a.loi ? `<span class="che hong">Chưa lưu được ảnh: ${e(a.loi)}.</span>` : '<span class="che"><i class="quay"></i>Đang lưu ảnh…</span>') : ''}${
                        !SUA || (a && !a.loi) ? '' : `<span class="chupto">${a ? mini('Thử lại', 'hist', { do: 'thulai', id }) + mini('Chụp lại', 'cam', { do: 'chup', id }) : url ? mini('Chụp lại', 'cam', { do: 'chup', id }) : nutAnh(id)}</span>`}</div>`
                    + `<div class="tenl"><b>${e(ten(p))}</b><div class="cs">${p.discontinued ? chip('Ngưng bán') : chip('Đang bán', 'g')}${chip('Hàng ' + p.type.toLowerCase())}${p.is_new_product ? chip('Mới', 'g') : ''}</div></div>`
                    + `<div class="gial">${p.selling_price ? `<b class="money">${tien(p.selling_price)}</b>` : '<b class="or">Chưa có giá</b>'}<small>Giá xuất xưởng mỗi ${donVi(p)}</small></div></section>`
                    + sec('Thông tin', row('Tên thường gọi', e(p.common_product_name) || 'Theo tên sản phẩm') + row('Đơn vị', e(p.unit) || CHUA) + row('Danh mục', e(p.category_name) || CHUA) + (p.type === TM ? row('Nhà cung cấp', e(p.supplier_name) || CHUA) : '')
                        + row('Dinh dưỡng', p.has_nutrition_fact ? 'Có' : 'Không') + row('Sản phẩm mới', p.is_new_product ? 'Có' : 'Không'))
                    + sec('Đóng gói', row('Quy cách bao bì trong', e(p.inner_packaging_spec) || CHUA) + row('Quy cách bao bì ngoài', e(p.outer_packaging_spec) || CHUA) + row('Khối lượng', p.weight_kg ? nf(p.weight_kg) + '&nbsp;kg' : CHUA));
            },
            foot: () => {
                const p = SUA && P();
                return !p ? '' : foot(p.discontinued ? btn('Sửa', 'out', 'pen', 'sua') + btn('Bán lại', 'pri', 'lai', 'banlai') : btn(p.selling_price ? 'Sửa giá' : 'Điền giá', 'out', 'coin', 'gia') + btn('Sửa', 'pri', 'pen', 'sua'));
            },
            on: Object.assign({
                anh: () => {
                    const p = P(), a = gui.get(id), nut = (t, i, chup) => ({ t, i, run: L => nhanAnh(id, chup, L) });
                    N.viewer({ src: a ? a.url : anh(p), title: goi(p), nut: SUA && !a ? [nut('Chụp lại', 'cam', true), nut('Chọn tệp', 'clip', false)] : [] });
                },
                gia: () => { suaSo(id, 'selling_price'); },
                sua: () => { suaSp(id); },
                banlai: () => banLai(P())
            }, viecAnh)
        });
    }

    async function viecKhac(p, LSp) {
        const v = await N.options({
            title: goi(p), items: [
                p.discontinued ? { id: 'ban', t: 'Bán lại', s: 'Bỏ thẻ Ngưng bán', i: 'lai' } : { id: 'ngung', t: 'Ngưng bán', s: 'Giữ nguyên lịch sử và tồn kho', i: 'ngung' },
                { id: 'gop', t: 'Gộp vào sản phẩm khác', s: 'Dùng khi một món bị tạo hai lần', i: 'gop' },
                { id: 'xoa', t: 'Xóa sản phẩm', s: 'Chỉ xóa được khi chưa có phiếu nào', i: 'bin', red: true }]
        });
        if (v === 'ban') await banLai(p);
        if (v === 'ngung') await ngungBan(p);
        if (v === 'gop') gopSp(p.id, LSp);
        if (v === 'xoa') await xoaSp(p, LSp);
    }
    const banLai = p => C.stop(p.id, false).then(() => { N.refresh(); N.toast(`Đã bán lại ${goi(p)}.`); });
    async function ngungBan(p) {
        if (!await N.ask({
            title: 'Ngưng bán sản phẩm này?', ok: 'Ngưng bán', icon: 'ngung', run: () => C.stop(p.id, true),
            html: `<p class="p"><b>${e(goi(p))}</b></p><ul class="gach"><li>Gắn thẻ “Ngưng bán”, dùng chung với Báo cáo tồn kho thành phẩm.</li><li>Sản phẩm không hiện ở màn Định mức nữa.</li><li>Lịch sử và tồn kho giữ nguyên.</li><li>Muốn bán tiếp thì bấm “Bán lại”.</li></ul>`
        })) return;
        N.refresh();
        N.toast(`Đã ngưng bán ${goi(p)}.`);
    }

    /* ---------- Xóa ---------- */
    async function xoaSp(p, LSp) {
        let kq = null;
        if (!await N.ask({
            title: 'Xóa sản phẩm?', html: monSp(p, maSo(p)), ok: 'Xóa', kind: 'dan', icon: 'bin', run: () => C.remove(p.id).then(r => { kq = r; }),
            warn: '<b>Không lấy lại được.</b> Máy xóa cả giá, quy cách, định mức và ảnh của sản phẩm này. Món đã có phiếu hoặc còn tồn kho thì máy không cho xóa.'
        })) return;
        if (kq.blocked) { khongXoa(p, kq, LSp); return; }
        LSp.close();
        N.refresh();
        N.toast(`Đã xóa ${goi(p)}.` + (kq.kept && kq.kept.length ? ` ${kq.kept.join(', ')} vẫn giữ tên cũ.` : ''));
    }
    /** kq: { usage: { 'phiếu xuất kho': 25 }, message: '…; tồn kho còn 36.', same_name: [{ id }] } */
    function khongXoa(p, kq, LSp) {
        const ton = /tồn kho còn (-?\d+)/.exec(kq.message), trung = (kq.same_name || [])[0];
        N.sheet({
            title: 'Không xóa được',
            body: () => `<p class="p"><b>${e(goi(p))}</b> đã có phát sinh. Dữ liệu vẫn giữ nguyên.</p>${Object.entries(kq.usage || {}).map(([t, n]) => row(e(hoa(t)), nf(n))).join('')}${ton ? row('Tồn kho', `còn ${nf(ton[1])} ${e(p.unit)}`) : ''}`
                + '<p class="p cach"><b>Bạn có thể:</b></p>' + (p.discontinued ? '' : line('Ngưng bán', 'Khi không bán món này nữa', goIc, { i: 'ngung', do: 'ngung' }))
                + line('Gộp vào sản phẩm khác', trung ? `Đang có món cùng tên, mã #${trung.id}` : 'Khi đây là bản bị tạo trùng', goIc, { i: 'gop', do: 'gop' }),
            foot: () => btn('Đóng', 'out', '', '_dong'),
            on: { ngung: (x, L) => { L.close(); return ngungBan(p); }, gop: (x, L) => { L.close(); gopSp(p.id, LSp, trung && Number(trung.id)); } }
        });
    }

    /* ---------- Gộp hai sản phẩm trùng ---------- */
    /** san: mã sản phẩm chọn sẵn làm bản giữ lại */
    function gopSp(id, LSp, san) {
        const nguon = C.product(id), khoa = norm(nguon.product_name), trung = p => norm(p.product_name) === khoa;
        let giu = san || 0, k = null;
        N.open({
            title: 'Gộp sản phẩm', x: true,
            search: { ph: 'Tìm sản phẩm được giữ lại…', input: (v, L) => { k = v ? tim(v) : null; L.refresh(); } },
            body: L => {
                const ds = C.products().filter(p => p.id !== id && (!k || k.co(`${p.product_name} ${p.common_product_name} #${p.id}`))).sort((a, b) => trung(b) - trung(a) || ten(a).localeCompare(ten(b), 'vi')), p = paging(L, ds, 10, 'sản phẩm');
                return sec('Bản sẽ bỏ', monSp(nguon, maSo(nguon)))
                    + (ds.length ? sec('Chọn bản được giữ lại', p.ds.map(x => monSp(x, maSo(x) + (trung(x) ? `<br>${chip('Trùng tên', 'y')}` : ''), tron(x.id === giu), { do: 'chon', id: x.id })).join('')) + p.html : empty('find', 'Không tìm thấy', 'Thử gõ ngắn hơn.'));
            },
            foot: () => foot(btn('Xem lại rồi gộp', 'pri', 'gop', { do: 'xem', off: !giu })),
            on: { chon: (x, L) => { giu = Number(x); L.refresh(); }, xem: () => { kiemGop(nguon, C.product(giu), LSp); } }
        });
    }
    function kiemGop(bo, giu, LSp) {
        N.open({
            title: 'Kiểm lại trước khi gộp',
            body: () => sec('', monSp(bo, maSo(bo), chip('Bỏ', 'r')) + monSp(giu, maSo(giu), chip('Giữ lại', 'g')))
                + sec('Gộp xong thì', '<ul class="gach cach"><li>Mọi phiếu xuất, nhập kho, sản xuất, bán hàng, phiếu soạn, đơn đặt hàng của bản bỏ chuyển sang bản giữ.</li><li>Tồn kho cộng dồn.</li><li>Giá, quy cách, khối lượng, định mức theo bản giữ. Chỗ nào bản giữ còn trống thì lấy của bản bỏ, kể cả ảnh.</li></ul>')
                + box('r', `<b>Không lấy lại được.</b> Sản phẩm #${bo.id} bị xóa khỏi danh mục.`),
            foot: () => foot(btn('Quay lại', 'out', '', '_dong') + btn('Gộp', 'dan', 'gop', 'gop')),
            on: { gop: async () => { const kq = await C.merge(bo.id, giu.id); LSp.close(); N.refresh(); daGop(bo, giu.id, kq.moved || {}); } }
        });
    }
    const TEN_BANG = {      // tên bảng máy chủ trả về → chữ người dùng đọc được. Bảng không có ở đây thì gộp vào "Dữ liệu khác"
        'tồn kho cộng sang (số lượng)': 'Tồn kho cộng thêm', stock_exports: 'Phiếu xuất kho', stock_imports: 'Phiếu nhập kho', sales_returns: 'Phiếu trả hàng', production_receipts: 'Phiếu giá vốn sản xuất',
        production_plans: 'Kế hoạch sản xuất', long_term_production_plans: 'Kế hoạch sản xuất dài ngày', finished_product_production_data: 'Lần nhập thành phẩm sản xuất', purchased_finished_product_data: 'Lần nhập thành phẩm mua ngoài',
        raw_material_production_issue_data: 'Lần xuất nguyên vật liệu cho sản xuất', sales_inventory_issue_data: 'Dòng bán hàng', wh_picking_items: 'Dòng phiếu soạn hàng', factory_order_sales_history: 'Đơn đặt hàng nhà máy',
        pre_production_notes: 'Ghi chú trước sản xuất', product_files: 'Tệp của sản phẩm', cp_packaging_ledger: 'Dòng sổ bao bì khách hàng', tsg_ledger: 'Dòng sổ nhóm hương trà', de_items: 'Mục trong Thảo luận'
    };
    function daGop(bo, giu, moved) {
        const khac = Object.keys(moved).filter(k => !TEN_BANG[k]).reduce((s, k) => s + Number(moved[k]), 0), P = () => C.product(giu);
        N.open({
            title: 'Kết quả', done: true, live: true,
            body: () => {
                const p = P();
                return `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã gộp sản phẩm</h2><small>#${bo.id} vào #${giu}</small></div>` + (p ? sec('', monSp(p, maSo(p) + (p.discontinued ? ' · đang ngưng bán' : ''), goIc, { do: 'xem' })) : '')
                    + sec('Đã chuyển sang', Object.keys(TEN_BANG).filter(k => k in moved).map(k => row(TEN_BANG[k], nf(moved[k]))).join('') + (khac ? row('Dữ liệu khác', nf(khac)) : ''));
            },
            foot: () => foot(btn('Xem sản phẩm', 'pri', '', 'xem')),
            on: { xem: (x, L) => { L.close(); return moSpMoi(giu); } }
        });
    }
    /** Mở một sản phẩm; bảng trên trang chưa có dòng đó (người khác vừa thêm, lần lấy mới trước bị mất mạng) thì lấy bảng mới trước. */
    async function moSpMoi(id) { if (!C.product(id)) { await C.reload(); N.refresh(); } moSp(id); }

    /* ---------- Sửa nhanh một số: giá xuất xưởng, khối lượng ---------- */
    function suaSo(id, o) {
        const p = C.product(id), cu = p[o], gia = o === 'selling_price', k = D.KIEU[gia ? 'tien' : 'kg'];
        let v = 0, chu = '';
        const chenh = () => (!v || !cu || v === cu || v !== v ? '' : gia ? `${v > cu ? 'Tăng' : 'Giảm'} ${tien(Math.abs(v - cu))}, tức ${pt(Math.abs(v - cu) / cu)}` : '');
        N.sheet({
            title: `${cu ? 'Sửa' : 'Điền'} ${gia ? 'giá xuất xưởng' : 'khối lượng'}`, focus: o,
            body: () => (cu ? row(gia ? 'Giá đang dùng' : 'Đang ghi', k.hien(cu)) : '')
                + D.o(o, gia ? { nhan: `${cu ? 'Giá mới' : 'Giá'} mỗi ${donVi(p)}`, k: 'tien', dv: '₫', ph: 'Nhập giá' } : { nhan: `Mỗi ${donVi(p)} nặng`, k: 'kg', dv: 'kg', ph: 'Ví dụ 0,5' }, chu, { duoi: `<small data-p="chenh">${chenh()}</small>` })
                + `<div class="cach">${box('g', gia ? NOI_DUNG_GIA : 'Số này dùng để tính số kg của đơn hàng. 500 g thì gõ 0,5.')}</div>`,
            foot: () => btn('Thôi', 'out', '', '_dong') + btn(gia ? 'Lưu giá' : 'Lưu', 'pri', 'ok', 'luu'),
            input: (t, x, L) => { chu = x.value; v = k.doc(chu); L.set('chenh', chenh()); },
            change: () => {},
            on: {
                luu: async (x, L) => {
                    if (!(v > 0)) throw new Error(gia ? 'Chưa nhập giá.' : 'Chưa nhập khối lượng, hoặc số chưa đúng. Ví dụ 0,5.');
                    if ((gia ? giaLa(v) : kgLa(v)) && !await N.ask({ title: 'Số này đúng không?', text: `<b>${k.hien(v)}</b> mỗi ${donVi(p)} khác hẳn các món khác.`, ok: 'Đúng, lưu', cancel: 'Sửa lại' })) return;
                    if (v === cu) { L.close(); N.toast(`${gia ? 'Giá' : 'Khối lượng'} vẫn như cũ, không có gì để lưu.`); return; }
                    await C.save(id, o, v);
                    L.close();
                    N.refresh();
                    N.toast(`Đã lưu ${gia ? 'giá' : 'khối lượng'}.`);
                }
            }
        });
    }

    /* =================================================================
     *  MẪU ĐIỀN: THÊM, SỬA
     * ================================================================= */
    /** Các ô của mẫu, theo đúng thứ tự gửi lên lúc lưu: loại đi trước nhà cung cấp (đổi về Sản xuất thì máy chủ tự bỏ nhà cung cấp), ảnh sau cùng. */
    const khai = () => {
        const dem = {};
        C.products().forEach(p => { if (p.unit) dem[p.unit] = (dem[p.unit] || 0) + 1; });
        return {
            product_name: { nhan: 'Tên sản phẩm', k: 'chu', bb: 1, max: 255 },
            common_product_name: { nhan: 'Tên thường gọi', k: 'chu', max: 255, ph: 'Để trống thì dùng tên sản phẩm' },
            selling_price: { nhan: 'Giá xuất xưởng', k: 'tien', dv: '₫' },
            unit: { nhan: 'Đơn vị', k: 'chu', max: 50, nhanh: Object.keys(dem).sort((a, b) => dem[b] - dem[a]).slice(0, 4) },
            type: { nhan: 'Loại', hien: e },
            supplier_id: { nhan: 'Nhà cung cấp', hien: v => e(tenNcc(v)) },
            category_id: { nhan: 'Danh mục', hien: v => e(tenDm(v)) },
            inner_packaging_spec: { nhan: 'Quy cách bao bì trong', k: 'chu', max: 100 },
            outer_packaging_spec: { nhan: 'Quy cách bao bì ngoài', k: 'chu', max: 100, nhac: 'Ghi kiểu “20 gói/thùng” hoặc “10 gói/bao” thì màn Soạn hàng tự quy ra thùng, bao.' },
            weight_kg: { nhan: 'Khối lượng', k: 'kg', dv: 'kg', nhac: 'Dùng để tính số kg của đơn hàng' },
            is_new_product: { nhan: 'Sản phẩm mới', hien: v => (v ? 'Có' : 'Không') },
            has_nutrition_fact: { nhan: 'Dinh dưỡng', hien: v => (v ? 'Có' : 'Không') },
            image: { nhan: 'Ảnh', hien: () => '' }          // null hoặc { tep, url }: ảnh mới, chưa lưu
        };
    };
    const thanMau = (M, dau = '') => {
        const g = M.gt, moi = g.image, danh = (o, t, s) => tich(o, g[o], t, s + (M.goc.id && M.khac(o) ? `<br><b class="gr">Trước khi sửa: ${M.hien(o, M.goc[o])}</b>` : ''));
        return dau + sec('Ảnh', `<div class="anhf">${M.cho ? '<span class="hinh trg" style="width:96px;height:96px"><i class="quay"></i></span>' : hinh(moi ? moi.url : M.anhCu, 96)}<span class="nut">${mini(moi || M.anhCu ? 'Chụp lại' : 'Chụp', 'cam', 'chup')}${mini('Chọn tệp', 'clip', 'chontep')}</span></div>`
                + (moi ? `<div class="anhm"><small class="gr"><b>Ảnh mới, chưa lưu</b></small>${mini('Bỏ ảnh này', 'x', 'boanh')}</div>` : ''))
            + sec('Tên và giá', M.o('product_name') + M.o('common_product_name') + M.o('selling_price') + M.o('unit'))
            + sec('Phân loại', chon([[SX, SX], [TM, TM]], g.type, 'loai') + (g.type === TM ? M.dong('supplier_id') : '<p class="hint vach">Hàng nhà máy tự làm nên không chọn nhà cung cấp.</p>') + M.dong('category_id'))
            + sec('Đóng gói', M.o('inner_packaging_spec') + M.o('outer_packaging_spec') + M.o('weight_kg'))
            + sec('Đánh dấu', danh('is_new_product', 'Sản phẩm mới', 'Bảng lương tính riêng sản lượng hàng mới') + danh('has_nutrition_fact', 'Dinh dưỡng', 'Đã có bảng thành phần dinh dưỡng'));
    };
    /** Việc của các nút trong mẫu. sangNcc(): chữ hỏi lại trước khi sang màn Quản lý nhà cung cấp */
    const viecMau = (M, sangNcc) => {
        const nap = L => async f => {
            M.cho = true; L.refresh();
            let t = null;
            try { t = await N.shrink(f); } catch (err) { N.fail(err); }
            M.cho = false;
            M.dat('image', t ? { tep: t, url: URL.createObjectURL(t) } : M.gt.image, L);
        };
        return Object.assign({
            chup: (x, L) => layAnh(true, nap(L)), chontep: (x, L) => layAnh(false, nap(L)), boanh: (x, L) => M.dat('image', null, L),
            loai: (v, L) => { M.dat('supplier_id', v === TM ? M.goc.supplier_id : 0); M.dat('type', v, L); },
            category_id: async (x, L) => { const v = await chonDm(M.gt.category_id, 'Không xếp danh mục'); if (v !== null) M.dat('category_id', v, L); },
            supplier_id: async (x, L) => {
                const s = await D.chonDs({
                    title: 'Chọn nhà cung cấp', ph: 'Tìm nhà cung cấp…', nhom: 'Nhà cung cấp', dang: M.gt.supplier_id, ds: C.suppliers.map(n => ({ id: n.id, t: n.supplier_name })),
                    duoi: CF.canSuppliers ? sec('', line('Quản lý nhà cung cấp', 'Chưa có trong danh sách thì thêm ở màn này', goIc, { i: 'truck', do: 'sang' })) : '',
                    on: { sang: async () => { if (await N.ask(Object.assign({ title: 'Sang màn Quản lý nhà cung cấp?', ok: 'Sang màn đó', cancel: 'Ở lại' }, sangNcc()))) N.di('?mod=admin_factory&controllers=admin&action=manage_supplier_list'); } }
                });
                if (s) M.dat('supplier_id', s.id, L);
            }
        }, M.nhanh);
    };
    /** Lời nhắc ở màn kiểm lại, trước khi ghi. xet(tên ô): có cần xem ô này không */
    function nhacLa(g, id, xet) {
        const ra = [], trung = s => s && C.products().find(p => p.id !== id && [p.product_name, p.common_product_name].some(t => norm(t) === norm(s)));
        const t = xet('product_name') && trung(g.product_name), t2 = xet('common_product_name') && trung(g.common_product_name), m = t || t2;
        if (m) ra.push(`<b>Đã có món mang ${t ? 'tên' : 'tên thường gọi'} này: #${m.id} ${e(ten(m))}.</b> Nên đặt tên khác, hoặc gộp hai món làm một.`);
        if (xet('selling_price') && giaLa(g.selling_price)) ra.push(`<b>Giá ${tien(g.selling_price)} mỗi ${donVi(g)}, có đúng không?</b>`);
        if (xet('weight_kg') && kgLa(g.weight_kg)) ra.push(`<b>Mỗi ${donVi(g)} nặng ${nf(g.weight_kg)} kg, có đúng không?</b> Ô này tính bằng kg, 500 g thì gõ 0,5.`);
        return ra.map(x => box('y', x)).join('');
    }

    /* ---------- Thêm sản phẩm ---------- */
    const TRONG = { product_name: '', common_product_name: '', selling_price: 0, unit: '', type: SX, supplier_id: 0, category_id: 0, inner_packaging_spec: '', outer_packaging_spec: '', weight_kg: 0, is_new_product: false, has_nutrition_fact: false, image: null };
    /** Phần đang điền dở nằm trên điện thoại này: mở máy ảnh, điện thoại yếu hay đóng luôn trang; chưa bấm Thêm hay Bỏ thì mở lại vẫn còn. */
    const nhap = window.NVNhap.mo('them-san-pham', CF.userId);
    const boNhap = () => { nhap.ghi(null); nhap.anh.ghi([]); };

    function themSp(san) {
        const cu = nhap.doc();
        let anhDaCat = null;
        const M = D.mau({
            o: khai(), gt: TRONG,
            moi: () => {
                nhap.ghi(M.doi().length ? Object.assign({}, M.gt, { image: null }) : null);
                if (M.gt.image !== anhDaCat) { anhDaCat = M.gt.image; nhap.anh.ghi(anhDaCat ? [anhDaCat.tep] : []); }
            }
        });
        if (cu) Object.keys(TRONG).forEach(k => { if (k !== 'image' && typeof cu[k] === typeof TRONG[k]) M.dat(k, cu[k]); });
        else if (san) M.dat('product_name', san);
        if (!tenDm(M.gt.category_id)) M.dat('category_id', 0);
        if (!tenNcc(M.gt.supplier_id)) M.dat('supplier_id', 0);
        let lai = !!cu;
        const LM = N.open({
            title: 'Thêm sản phẩm', x: true,
            body: () => thanMau(M, lai ? `<div class="note g"><span style="flex:1">Máy lấy lại phần đang điền dở lần trước.</span>${mini('Điền lại từ đầu', '', 'tudau')}</div>` : ''),
            foot: () => foot(btn('Kiểm lại và thêm', 'pri', 'ok', 'kiem')),
            input: M.gan.input, change: M.gan.change,
            dirty: () => !!M.doi().length && {
                hoi: () => D.hoiBo({ title: 'Bỏ sản phẩm đang thêm?', text: `<b>${e(M.gt.product_name || 'Sản phẩm này')}</b> chưa được thêm vào danh mục.`, tiep: 'Điền tiếp' }).then(bo => { if (bo) boNhap(); return bo; })
            },
            leave: () => N.refresh(),       // dòng "Đang điền dở" ở màn đầu theo nháp mới nhất
            on: Object.assign(viecMau(M, () => ({ text: 'Phần đang điền được giữ lại trên điện thoại này. Quay lại màn Quản lý sản phẩm, bấm Thêm sản phẩm là điền tiếp.' })), {
                kiem: (x, L) => { if (M.kiem(L)) kiemThem(M, L); },
                tudau: (x, L) => { boNhap(); L.close(); themSp(''); }
            })
        });
        if (cu) nhap.anh.doc().then(([f]) => { if (f && !M.gt.image && N.layers.indexOf(LM) >= 0) { anhDaCat = { tep: f, url: URL.createObjectURL(f) }; M.dat('image', anhDaCat); LM.refresh(); } });
    }

    function kiemThem(M, LM) {
        const g = M.gt, moc = Math.max(0, ...C.products().map(p => p.id));      // món có mã lớn hơn mốc này là món vừa thêm sau khi mở màn kiểm lại
        const thieu = [!g.selling_price && 'giá xuất xưởng', !g.weight_kg && 'khối lượng'].filter(Boolean);
        N.open({
            title: 'Kiểm lại trước khi thêm',
            body: () => sec('', D.mon({ hinh: g.image && g.image.url, ten: e(g.product_name), phu: cach([g.unit, tenDm(g.category_id)]) }) + dongGia(g))
                + sec('Thông tin', row('Tên thường gọi', e(g.common_product_name) || 'Theo tên sản phẩm') + row('Đơn vị', e(g.unit) || CHUA) + row('Danh mục', e(tenDm(g.category_id)) || CHUA) + row('Loại', g.type) + (g.type === TM ? row('Nhà cung cấp', e(tenNcc(g.supplier_id)) || CHUA) : '')
                    + row('Quy cách bao bì trong', e(g.inner_packaging_spec) || CHUA) + row('Quy cách bao bì ngoài', e(g.outer_packaging_spec) || CHUA) + row('Khối lượng', M.hien('weight_kg', g.weight_kg) || CHUA)
                    + row('Sản phẩm mới', M.hien('is_new_product', g.is_new_product)) + row('Dinh dưỡng', M.hien('has_nutrition_fact', g.has_nutrition_fact)))
                + nhacLa(g, 0, k => k !== 'product_name')
                + (thieu.length ? box('y', `<b>Chưa điền ${noi(thieu)}.</b><br>${g.weight_kg ? '' : 'Đơn hàng có món này sẽ thiếu số kg. '}Thêm xong bổ sung sau cũng được.`) : ''),
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'them')),
            on: { them: () => guiThem(M, LM, moc, false) }
        });
    }
    /** du: vẫn thêm dù đã có món cùng tên. Trả false nếu máy báo trùng tên. */
    async function guiThem(M, LM, moc, du) {
        const g = M.gt, fd = new FormData();
        ['product_name', 'unit', 'category_id', 'inner_packaging_spec', 'outer_packaging_spec', 'weight_kg', 'selling_price', 'type', 'supplier_id'].forEach(k => fd.append(k, g[k] || ''));       // trống thì gửi trống như bản máy tính, không ghi số 0
        ['has_nutrition_fact', 'is_new_product'].forEach(k => fd.append(k, g[k] ? '1' : '0'));
        if (g.image) fd.append('image', g.image.tep);
        if (du) fd.append('force', '1');
        let r;
        try { r = await C.create(fd); } catch (err) {
            if (err instanceof TypeError || err instanceof SyntaxError) throw new Error('Mất kết nối, chưa rõ đã thêm hay chưa. Có mạng thì bấm Thêm lại: máy báo trùng tên nghĩa là lần trước đã thêm rồi.');
            throw err;
        }
        if (r.duplicate) { trungTen(r.existing || [], M, LM, moc); return; }
        let treo = '';          // tên thường gọi chưa lưu được: lệnh thêm của máy chủ không nhận tên này nên phải ghi riêng
        if (g.common_product_name) await C.save(r.id, 'common_product_name', g.common_product_name).catch(() => { treo = g.common_product_name; });
        const p = C.product(r.id);
        if (p && p.image_url && g.image) dia.set(p.image_url, g.image.url);
        boNhap();
        LM.close();
        N.refresh();
        daThem(Object.assign({}, g, { id: r.id, image_url: '', category_name: tenDm(g.category_id), supplier_name: tenNcc(g.supplier_id) }), treo, g.image && p && !p.image_url);
    }
    /** ds: [{ id, product_name, category_name, stock }] các món cùng tên đang có */
    function trungTen(ds, M, LM, moc) {
        const vua = ds.some(m => m.id > moc);
        N.sheet({
            title: 'Đã có sản phẩm cùng tên',
            body: () => ds.map(m => { const p = C.product(Number(m.id)); return D.mon({ hinh: p && anh(p), ten: e(p ? ten(p) : m.product_name), phu: (p && p.common_product_name ? `Thường gọi: ${e(p.common_product_name)}<br>` : '') + cach(['#' + m.id, m.category_name, 'tồn ' + nf(m.stock)]) + (m.id > moc ? `<br>${chip('Mới thêm', 'g')}` : '') }, goIc, { do: 'xem', id: m.id }); }).join('')
                + `<div class="cach">${box('y', vua ? 'Món ghi “Mới thêm” có thể chính là lần bấm Thêm trước, lúc mất kết nối. Mở ra xem trước đã.' : 'Nên dùng sản phẩm đã có. Thêm bản nữa thì tồn kho và lịch sử của một món bị chia làm hai nơi.')}</div>`,
            foot: () => btn('Vẫn thêm', 'out', '', 'van') + btn('Xem món đã có', 'pri', '', { do: 'xem', id: (ds.find(m => m.id > moc) || ds[0]).id }),
            on: {
                xem: (id, L) => { L.close(); return moSpMoi(Number(id)); },
                // hỏng giữa chừng thì đóng khung này: bấm Thêm lại từ màn kiểm lại, máy soát tên lần nữa, không tạo hai bản
                van: (id, L) => guiThem(M, LM, moc, true).catch(err => { L.close(); throw err; })
            }
        });
    }
    /** tam: thông tin vừa điền, dùng khi bảng chưa lấy lại được · treo: tên thường gọi chưa lưu được · hongAnh: máy chủ không nhận ảnh gửi kèm */
    function daThem(tam, treo, hongAnh) {
        const id = tam.id, P = () => C.product(id) || tam, bo = o => mini('Bổ sung', '', { do: 'bo', id: o });
        N.open({
            title: 'Kết quả', done: true, live: true,
            body: () => {
                const p = P(), a = gui.get(id);
                const thieu = [
                    treo && line('Tên thường gọi', `Chưa lưu được “${e(treo)}” vì mất kết nối`, mini('Lưu lại', '', { do: 'bo', id: 'goi' })),
                    !p.selling_price && line('Giá xuất xưởng', 'Màn Nhập giá vốn sản xuất cần giá này', bo('selling_price')),
                    !p.weight_kg && line('Khối lượng', 'Đơn hàng cần số này để tính kg', bo('weight_kg')),
                    !p.category_id && line('Danh mục', 'Chưa xếp vào danh mục nào', bo('category_id')),
                    !p.image_url && line('Ảnh', a ? (a.loi ? `Chưa lưu được: ${e(a.loi)}` : 'Đang lưu ảnh…') : hongAnh ? 'Máy chủ chưa nhận ảnh vừa rồi' : 'Chưa có', a && !a.loi ? '<i class="quay"></i>' : `<span class="kep">${a ? mini('Thử lại', 'hist', { do: 'thulai', id }) : nutAnh(id)}</span>`)
                ].filter(Boolean);
                return `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã thêm sản phẩm</h2></div>` + sec('', monSp(p, cach(['#' + id, p.category_name, p.supplier_name])) + dongGia(p))
                    + (thieu.length ? sec(`Còn thiếu · ${thieu.length}`, thieu.join('')) : '');
            },
            foot: () => foot(btn('Thêm món nữa', 'out', 'plus', 'nua') + btn('Xem sản phẩm', 'pri', '', 'xem')),
            on: Object.assign({
                nua: (x, L) => { L.close(); themSp(''); },
                xem: (x, L) => { L.close(); return moSpMoi(id); },
                bo: async (o, L) => {
                    if (!C.product(id)) await C.reload();
                    if (o === 'goi') { await C.save(id, 'common_product_name', treo); treo = ''; }
                    else if (o === 'category_id') { const v = await chonDm(0, 'Để sau'); if (v) await C.save(id, o, v); }
                    else suaSo(id, o);
                    N.refresh();
                }
            }, viecAnh)
        });
    }

    /* ---------- Sửa sản phẩm ---------- */
    function suaSp(id) {
        const p = C.product(id), dem = n => (n ? `Đã sửa ${n} chỗ, chưa lưu` : 'Chưa sửa chỗ nào');
        const M = D.mau({ o: khai(), gt: Object.assign({}, p, { image: null }), sua: true, moi: L => { const n = M.doi().length; L.set('dem', dem(n)); L.$('[data-do="kiem"]').disabled = !n; } });
        M.anhCu = anh(p);
        N.open({
            title: 'Sửa sản phẩm', x: true, body: () => thanMau(M),
            foot: () => { const n = M.doi().length; return foot(btn('Kiểm lại và lưu', 'pri', 'ok', { do: 'kiem', off: !n }), `<div class="ft2" data-p="dem">${dem(n)}</div>`); },
            input: M.gan.input, change: M.gan.change,
            dirty: () => !!M.doi().length && { hoi: () => D.hoiBo({ title: 'Bỏ chỗ vừa sửa?', text: `Bạn đã sửa ${noi(M.doi().map(k => `<b>${khaiTen(k)}</b>`))} nhưng chưa lưu.` }) },
            on: Object.assign(viecMau(M, () => (M.doi().length ? { text: 'Chỗ vừa sửa ở đây chưa lưu, sang màn khác là mất.', kind: 'dan' } : {})), { kiem: (x, L) => { if (M.kiem(L)) kiemSua(M, p, L); } })
        });
    }
    const TEN_O = khai(), khaiTen = k => TEN_O[k].nhan.toLowerCase();

    function kiemSua(M, p, LM) {
        const g = M.gt;
        N.open({
            title: 'Kiểm lại chỗ đã sửa',
            body: () => {
                const ds = M.doi();
                return sec('', monSp(p, maSo(p))) + sec(`Đã sửa · ${ds.length} chỗ`, ds.map(k => (k === 'image'
                    ? `<div class="doianh">${M.anhCu ? `<figure><div class="ko"><img src="${e(M.anhCu)}" alt=""></div><figcaption>Đang dùng</figcaption></figure>` : ''}<figure><div class="ko m"><img src="${g.image.url}" alt=""></div><figcaption class="gr">Ảnh mới</figcaption></figure></div>`
                    : cuMoi(TEN_O[k].nhan, M.hien(k, M.goc[k]), M.hien(k, g[k])))).join(''))
                    + nhacLa(g, p.id, M.khac)
                    + (g.image && M.anhCu ? box('y', '<b>Ảnh đang dùng sẽ bị xóa hẳn.</b> Lưu rồi thì không lấy lại ảnh cũ được.') : '')
                    + (M.khac('selling_price') ? box('g', NOI_DUNG_GIA) : '');
            },
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu')),
            on: {
                luu: async (x, L) => {
                    const ds = M.doi();
                    let xong = 0;
                    try {
                        for (const k of ds) {
                            if (k === 'image') await luuAnh(p.id, g.image.tep, g.image.url);
                            else if (k !== 'supplier_id' || g.type === TM) await C.save(p.id, k, typeof g[k] === 'boolean' ? (g[k] ? '1' : '0') : g[k] || '');
                            M.xong(k);
                            xong++;
                        }
                    } catch (err) {
                        // chỗ nào lưu rồi thì thôi, chỗ còn lại nằm nguyên trên màn để bấm Lưu lần nữa
                        LM.refresh(); L.refresh(); N.refresh();
                        throw new Error(`${xong ? `Đã lưu ${xong} / ${ds.length} chỗ. ` : ''}Chưa lưu được ${khaiTen(ds[xong])}: ${cauLoi(err)}. Bấm Lưu để thử lại.`);
                    }
                    LM.close();
                    N.refresh();
                    N.toast(`Đã lưu ${ds.length} chỗ.`);
                }
            }
        });
    }

    /* =================================================================
     *  LÀM DẦN CHỖ CÒN THIẾU (chỉ tính món đang bán)
     * ================================================================= */
    const conThieu = o => moiTruoc().filter(p => !p.discontinued && !p[o]);
    const timTrong = nhan => ({ ph: 'Tìm trong danh sách này…', input: (v, L) => { nhan(v ? tim(v) : null); L.refresh(); L.$('main').scrollTop = 0; } });

    /** Danh sách lấy lúc mở màn: chụp xong món đó nằm yên một chỗ, đổi thành "Đã lưu ảnh", không nhảy dòng dưới tay. */
    function chupThieu() {
        const ma = conThieu('image_url').map(p => p.id);
        let k = null;
        N.open({
            title: 'Chụp ảnh còn thiếu', live: true, search: timTrong(x => { k = x; }),
            body: L => {
                const co = new Map(C.products().map(p => [p.id, p])), ds = ma.map(id => co.get(id)).filter(Boolean), hien = k ? ds.filter(p => k.co(`${p.product_name} ${p.common_product_name}`)) : ds, p = paging(L, hien, 10, 'sản phẩm');
                if (!ds.length) return empty('ok', 'Món đang bán nào cũng có ảnh');
                return `<div class="gt"><h2>Còn ${ds.filter(x => !x.image_url).length} / ${ds.length} sản phẩm</h2><small>Chụp xong là lưu</small></div>`
                    + (hien.length ? p.ds.map(x => {
                        const a = gui.get(x.id), phu = cach([x.unit, x.category_name]);
                        return sec('', D.mon({ hinh: a ? a.url : anh(x), ten: k ? k.to(ten(x)) : e(ten(x)), phu: phu + (a && a.loi ? `${phu ? '<br>' : ''}<b class="dt">Chưa lưu được: ${e(a.loi)}</b>` : '') }, x.image_url ? chip('Đã lưu ảnh', 'g') : a && !a.loi ? '<i class="quay"></i>' : '')
                            + (x.image_url || (a && !a.loi) ? '' : `<div class="hang2">${a ? mini('Thử lại', 'hist', { do: 'thulai', id: x.id }) + mini('Chụp lại', 'cam', { do: 'chup', id: x.id }) : nutAnh(x.id)}</div>`));
                    }).join('') + p.html : empty('find', 'Không tìm thấy', 'Món này đã có ảnh, hoặc thử gõ ngắn hơn.'));
            },
            on: viecAnh
        });
    }

    function dienGia() {
        const gia = new Map();      // id → giá vừa gõ, chưa lưu
        let k = null;
        const dem = () => `Đã điền ${gia.size} / ${conThieu('selling_price').length} sản phẩm`;
        N.open({
            title: 'Điền giá còn thiếu', live: true, search: timTrong(x => { k = x; }),
            body: L => {
                const ds = conThieu('selling_price'), hien = k ? ds.filter(p => k.co(`${p.product_name} ${p.common_product_name}`)) : ds, p = paging(L, hien, 10, 'sản phẩm');
                if (!ds.length) return empty('ok', 'Món đang bán nào cũng có giá');
                return `<div class="gt"><h2>${ds.length} sản phẩm</h2><small>Để trống thì bỏ qua</small></div>`
                    + (hien.length ? p.ds.map(x => sec('', monSp(x, cach([x.unit, x.category_name])) + D.o('g' + x.id, { nhan: 'Giá xuất xưởng', k: 'tien', dv: `₫ mỗi ${donVi(x)}`, ph: 'Nhập giá' }, gia.has(x.id) ? nf(gia.get(x.id), 0) : ''))).join('') + p.html : empty('find', 'Không tìm thấy', 'Món này đã có giá, hoặc thử gõ ngắn hơn.'))
                    + box('y', 'Chưa có giá thì màn Nhập giá vốn sản xuất không tính được giá trị hàng và mức lãi của món đó.');
            },
            foot: () => (conThieu('selling_price').length ? foot(btn('Kiểm lại và lưu', 'pri', 'ok', { do: 'kiem', off: !gia.size }), `<div class="ft2" data-p="dem">${dem()}</div>`) : ''),
            input: (o, x, L) => {
                const id = Number(o.slice(1)), v = so(x.value) || 0;
                if (v) gia.set(id, v); else gia.delete(id);
                L.set('dem', dem());
                L.$('[data-do="kiem"]').disabled = !gia.size;
            },
            change: () => {},
            dirty: () => gia.size > 0 && { hoi: () => D.hoiBo({ title: 'Bỏ giá vừa điền?', text: `Giá của ${gia.size} sản phẩm chưa được lưu.`, tiep: 'Điền tiếp' }) },
            on: { kiem: () => { kiemGia(gia); } }
        });
    }
    function kiemGia(gia) {
        N.open({
            title: 'Kiểm lại giá vừa điền',
            body: () => {
                const ds = [...gia].map(([id, g]) => [C.product(id), g]).filter(([p]) => p), la = ds.filter(([, g]) => giaLa(g));
                return sec(`Đã điền · ${ds.length} sản phẩm`, ds.map(([p, g]) => monSp(p, 'mỗi ' + donVi(p), `<b class="money">${tien(g)}</b>`)).join(''))
                    + (la.length ? box('y', `<b>Xem lại giá của ${noi(la.map(([p]) => e(goi(p))))}.</b> Khác hẳn các món khác, có gõ thiếu hay thừa số 0 không?`) : '') + box('g', NOI_DUNG_GIA);
            },
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu')),
            on: {
                luu: async (x, L) => {
                    const n = gia.size;
                    let xong = 0;
                    try { for (const [id, g] of [...gia]) { if (C.product(id)) await C.save(id, 'selling_price', g); gia.delete(id); xong++; } } catch (err) {
                        L.refresh(); N.refresh();
                        throw new Error(`${xong ? `Đã lưu ${xong} / ${n} giá. ` : ''}Chưa lưu được phần còn lại: ${cauLoi(err)}. Bấm Lưu để thử lại.`);
                    }
                    L.close();
                    N.refresh();
                    N.toast(`Đã lưu giá của ${n} sản phẩm.`);
                }
            }
        });
    }

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    N.start({
        title: 'Quản lý sản phẩm', live: true,
        body: () => {
            const ds = C.products(), ban = ds.filter(TT.ban), dem = f => ban.filter(f).length, thieuAnh = dem(CHI.anh[1]), thieuGia = dem(CHI.gia[1]), d = SUA && nhap.doc();
            return (SUA ? sec('Nhập liệu', menu('plus', 'Thêm sản phẩm', d ? `Đang điền dở: ${e(d.product_name || 'chưa có tên')}` : 'Tên, giá, quy cách, ảnh', { c: 'cg', do: 'them' })
                    + menu('cam', 'Chụp ảnh còn thiếu', thieuAnh ? 'Sản phẩm chưa có ảnh' : 'Món nào cũng có ảnh', { n: thieuAnh, red: 1, c: 'co', do: 'chup' })
                    + menu('coin', 'Điền giá còn thiếu', thieuGia ? 'Sản phẩm chưa có giá xuất xưởng' : 'Món nào cũng có giá', { n: thieuGia, red: 1, c: 'co', do: 'gia' })) : '')
                + sec('Xem', searchIn('Tìm tên, tên thường gọi…', 'tim') + menu('box', 'Hàng sản xuất', 'Nhà máy tự làm', { n: dem(p => p.type === SX), c: 'cb', do: 'ds', id: SX })
                    + menu('truck', 'Hàng thương mại', 'Mua về bán, có nhà cung cấp', { n: dem(p => p.type === TM), c: 'cb', do: 'ds', id: TM }) + menu('ngung', 'Đã ngưng bán', 'Còn giữ lịch sử và tồn kho', { n: ds.length - ban.length, do: 'ngung' }));
        },
        on: {
            them: () => { themSp(''); }, chup: () => { chupThieu(); }, gia: () => { dienGia(); }, ngung: () => { moDs({ tt: 'ngung' }); },
            ds: loai => { moDs({ loai }); }, tim: id => { moDs({ focus: true, noi: id === 'noi' }); }
        }
    }, {
        an: '.modal-backdrop,#toast',
        roi: () => !gui.size || N.ask({ title: 'Rời màn này?', text: `Còn ${gui.size} ảnh chưa lưu lên máy chủ. Rời màn là mất ảnh đó.`, ok: 'Rời màn', kind: 'dan', cancel: 'Ở lại' }).then(ok => { if (ok) gui.clear(); return ok; })
    });
    D.lamMoi(() => { C.reload().then(() => N.refresh(), () => {}); });
})();
