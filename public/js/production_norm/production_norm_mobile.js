/* =====================================================================
 *  ĐỊNH MỨC — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, nút, khung trượt, xem hình:    NVM      (public/js/shared/mobile_app.js)
 *    · Thẻ có ảnh, tìm không dấu:            NVDM     (public/js/admin_factory/catalog_mobile.js)
 *    · Chia sẻ ảnh, tờ in, tải hỏng:         NVPhieu  (public/js/shared/mobile_receipt.js)
 *    · Danh sách, lệnh máy chủ, phiếu A4:    PN_CORE  (cuối production_norm.js) — đúng những thứ bản máy tính đang dùng.
 *
 *  Màn đầu → Danh sách, tìm → Bộ lọc
 *          → Lãi thấp
 *          → Định mức của một món → Một thành phần → Hình
 *                                 → Sửa → một dòng · thêm · đổi thành phần → Kiểm lại trước khi lưu
 *                                 → Gửi ảnh · In phiếu A4 · Hình nguyên liệu · Xóa hết · sang Công thức sản xuất
 *                                 → (chưa có định mức) Nhập mới · Chép từ món khác
 *
 *  Giá vốn ở danh sách và ở màn xem là số máy chủ tính (pn_cost_summary). Chỉ lúc đang sửa mới tự cộng trên điện thoại, và luôn ghi "tạm tính".
 *  Người chỉ xem: tìm, xem, gửi ảnh, in. Máy chủ cũng chặn y như vậy.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.PN_CORE, D = window.NVDM, P = window.NVPhieu;
    if (!N || !C || !D || !P) return;

    const { e, nf, tien, pt, so, norm, homNay, ngayVN, ic, goIc, btn, mini, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, step, tick, paging } = N;
    const { tim, hinh, the, chon, tron } = D;
    const SUA = C.canEdit;      // chỉ có quyền xem thì ẩn hết nút ghi
    const SX = 'Sản xuất', TM = 'Thương mại', LAI_THAP = 0.15;

    N.icon({
        gui: '<path d="M20.5 3.5L3 10.5l6.5 3 3 6.5z"/><path d="M20.5 3.5l-11 10"/>',
        binh: '<path d="M10 3.5v6L5 18a1.7 1.7 0 0 0 1.5 2.5h11A1.7 1.7 0 0 0 19 18l-5-8.500v-6"/><path d="M8.500 3.500h7M7.500 15h9"/>',
        len: '<path d="M6 15l6-6 6 6"/>', luu: '<path d="M12 4v11M7 10.500l5 5 5-5"/><path d="M5 20h14"/>'
    });

    N.css(`.tabs{gap:6px}.bon .tabs button{flex:1 0 auto;padding:0 8px;font-size:12.5px}.the .gd small{margin:0}
.dau2{display:flex;align-items:center;gap:13px;padding:13px 2px;border-bottom:1px solid var(--vien)}.dau2 .mt>b{font-size:17px;line-height:1.35;font-weight:700}.hs{display:grid;grid-template-columns:1fr 1fr;text-align:center;padding:11px 0 12px}.hs span+span{border-left:1px solid var(--vien)}.hs b{display:block;font-size:18px;margin:3px 0 1px}
.co1{display:flex;flex-wrap:wrap;align-items:center;gap:5px 7px;margin-top:6px}.co1 small{margin:0!important}.trong header [data-do=_them]{display:none}
.dai{display:flex;gap:9px;padding:2px 0 10px}.dai button{position:relative;width:84px;height:84px;flex:none;border-radius:11px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:var(--xam);color:var(--mo)}.dai img{width:100%;height:100%;object-fit:cover;display:block}.dai em{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(17,24,39,.55);color:#fff;font-style:normal;font-size:18px;font-weight:700}
.rong{text-align:center;padding:44px 24px 36px;color:var(--chu3)}.rong svg{color:var(--mo)}.rong b{display:block;font-size:17px;color:var(--chu);margin:12px 0 5px}.rong p{line-height:1.5}
.sua main{padding-top:0;scroll-padding-top:90px}.dau{position:sticky;top:0;z-index:2;align-self:stretch;margin:0 calc(50% - 50vw);padding:11px calc(50vw - 50%) 12px;background:var(--the);border-bottom:1px solid var(--vien)}.dau>b{display:block;font-size:17px;line-height:1.3;overflow-wrap:anywhere}.dau>small{display:block;margin-top:2px;line-height:1.45}
.ds{padding:0 2px}.ds.vua{background:var(--moi);margin:0 -12px;padding:0 14px;width:auto}.sx{flex:none;display:flex;flex-direction:column;margin-left:-6px}.sx button{width:44px;height:44px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;color:var(--chu2)}.sx button+button{align-items:flex-start;padding:5px 0 0}.sx button:disabled{opacity:.28}
.tx{flex:1;min-width:0;align-self:stretch;display:flex;align-items:center;gap:10px;padding:9px 0}.vs{flex:none;min-width:88px;max-width:50%;min-height:46px;border:1px solid var(--vien2);border-radius:10px;background:var(--o);display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:0 11px;font-size:17px;font-weight:700;text-align:right;overflow-wrap:anywhere}.vs small{font-size:13px;font-weight:600;color:var(--chu2)}.vs.dx{border-color:var(--xanh);background:var(--chon)}.gop{display:flex;gap:10px;align-items:center}
.nhl{display:flex;align-items:center;gap:9px;padding:4px 0 10px}.nhl .step{margin:0;flex:1}.nhl .step input{flex:1;width:60px;font-size:20px}.nhl .qk{flex:none}.nhl .qk button{min-width:52px;padding:0 8px}.dv1{flex:none;max-width:40%;font-weight:600;overflow-wrap:anywhere}
.cum{display:flex;align-items:center;gap:8px;padding:11px 2px;border-bottom:1px solid var(--vien)}.cum>span{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}.cum>small,.cum s{flex:none;max-width:38%;overflow-wrap:anywhere}.cum>b{color:var(--lachu);font-size:15.5px;flex:none;max-width:42%;text-align:right;overflow-wrap:anywhere}
.gat .nl{flex-direction:row-reverse}.gat .tick{width:52px;height:31px;border-radius:99px;border:0;background:var(--tat);justify-content:flex-start;padding:3px}.gat .tick svg{display:none}.gat .tick::before{content:'';width:25px;height:25px;border-radius:99px;background:#fff}.gat .tick.on{background:var(--xanh);justify-content:flex-end}
.anh1{display:block;width:100%;background:#fff;border:1px solid var(--vien2)}`);

    /* ---------- Số ---------- */
    const lam = (n, d) => { const k = Math.pow(10, d); return Math.round(n * k) / k || 0; };
    const luong = (n, dv) => nf(n, 6) + (dv ? '&nbsp;' + e(dv) : '');
    /** Đơn giá, thành tiền: dưới 100 đồng thì giữ 2 số lẻ như bản máy tính. */
    const gia = n => nf(n, Math.abs(n) < 100 ? 2 : 0) + '&nbsp;₫';
    const heSo = (von, ban) => 'x' + nf(ban / von, 2);
    const laKg = dv => String(dv || '').trim().toLowerCase() === 'kg';

    /* ---------- Một món viết ra chữ ----------
     * p = một dòng của danh sách: { id, product_code, product_name, common_product_name, unit, type, category_id, category_name, image_url, item_count, zero_count, dup_count,
     *     cost: { status: 'none' | 'partial' | 'full', total, no_price, zero, dup, sell_price } } */
    const sp = id => C.products().find(p => p.id === id);
    const ten = p => p.product_name || 'Chưa có tên #' + p.id;
    const goi = p => (p.common_product_name && norm(p.common_product_name) !== norm(ten(p)) ? p.common_product_name : '');
    const dvi = p => p.unit || 'đơn vị';
    const loi = p => (p.cost.sell_price - p.cost.total) / p.cost.total;
    const chuThieu = c => (c.zero || c.dup ? chip('Cần kiểm tra', 'y') : c.status === 'partial' ? chip('Thiếu giá mua', 'y') : '');
    const giaVon = p => (C.stateOf(p) === 'none' ? '<span class="or">Chưa có định mức</span>' : `<small>Giá vốn</small><b class="money">${tien(p.cost.total)}</b>${chuThieu(p.cost)}`);
    /** to: tô vàng chữ khớp lúc tìm. duoi: phần dưới thẻ, mặc định là giá vốn. */
    const theSp = (p, to = e, duoi) => the({
        id: p.id, hinh: C.productImage(p), ten: to(ten(p)), duoi: duoi || giaVon(p),
        phu: (goi(p) ? `Thường gọi: ${to(goi(p))}<br>` : '') + [p.unit, p.item_count ? p.item_count + ' thành phần' : p.category_name].filter(Boolean).map(e).join(' · ')
    });
    const timSp = (k, ds) => ds.filter(p => k.co(`${p.product_name} ${p.common_product_name} ${p.product_code}`));
    /** Đủ giá vốn, có giá xuất xưởng, mà bán dưới giá vốn hoặc lãi dưới 15%. Kém nhất đứng trước. */
    const laiThap = () => C.products().filter(p => p.cost && p.cost.status === 'full' && p.cost.total > 0 && p.cost.sell_price > 0 && loi(p) < LAI_THAP).sort((a, b) => loi(a) - loi(b));

    /* ---------- Số liệu đã tải: các lớp đang mở cùng đọc ở đây ---------- */
    const chiTiet = new Map();      // mã món → câu trả lời của get_norm: { product, items, cpsx, cost, sell_price, version }
    let dangXem = 0;                // món đang mở, để kéo rộng ra thì bản máy tính mở đúng món đó
    const nap = id => C.call('get_norm', { product_id: id }).then(r => { chiTiet.set(id, r.data); });
    /** Lấy lại cả danh sách, rồi mọi lớp đang xem lấy số mới. Màn đang sửa giữ nguyên. */
    const lamLai = () => { C.reload().then(N.refresh, () => {}); N.layers.forEach(L => { if (L.o.moiLai) L.o.moiLai(); }); };

    // Hình đã mất trên máy chủ: thay bằng biểu tượng, không để ô vỡ.
    N.el.addEventListener('error', ev => {
        const x = ev.target;
        if (x.tagName === 'IMG' && x.closest('.dai button')) x.replaceWith(Object.assign(document.createElement('span'), { innerHTML: ic('img', 26), title: 'Không tải được hình' }));
    }, true);

    /* =================================================================
     *  MÀN ĐẦU, DANH SÁCH, BỘ LỌC, LÃI THẤP
     * ================================================================= */
    const TT = { het: ['Tất cả', () => true], co: ['Đã có', p => C.stateOf(p) !== 'none'], chua: ['Chưa có', p => C.stateOf(p) === 'none'], kiem: ['Cần kiểm', p => C.stateOf(p) === 'check'] };
    /** l = { loai, pl: mã phân loại, tt }. */
    const locRa = (l, tt) => C.products().filter(p => (!l.loai || p.type === l.loai) && (!l.pl || p.category_id === l.pl) && TT[tt || l.tt][1](p));
    const dem = (loai, tt) => locRa({ loai }, tt).length;
    const tenPl = id => (C.products().find(p => p.category_id === id) || {}).category_name || '';

    const manDau = {
        title: 'Định mức', live: true,
        body: () => {
            const viec = [['warn', 'Cần kiểm tra', 'Có thành phần số lượng 0 hoặc bị trùng', dem('', 'kiem'), 'kiem'], ['plus', 'Chưa có định mức', 'Hàng sản xuất chưa tính được giá vốn', dem(SX, 'chua'), 'chua'],
                ['coin', 'Lãi thấp', 'Bán dưới giá vốn, hoặc lãi dưới 15%', laiThap().length, 'lai']].filter(v => v[3]);
            return sec('Cần xử lý', viec.map(([i, t, s, n, d]) => menu(i, t, s, { n, red: 1, c: 'co', do: d })).join('') || line('Không có món nào cần xử lý', '', '', { i: 'ok' }))
                + sec('Xem', searchIn('Tìm tên, tên thường gọi, mã…', 'tim') + menu('box', 'Hàng sản xuất', 'Nhà máy tự làm', { n: dem(SX, 'het'), c: 'cb', do: 'ds', id: SX })
                    + menu('truck', 'Hàng thương mại', 'Mua về bán, có nhà cung cấp', { n: dem(TM, 'het'), c: 'cb', do: 'ds', id: TM }));
        },
        on: {
            kiem: () => { moDs({ tt: 'kiem' }); }, chua: () => { moDs({ loai: SX, tt: 'chua' }); }, lai: () => { moLai(); },
            tim: id => { moDs({ focus: id !== 'noi', noi: id === 'noi' }); }, ds: loai => { moDs({ loai }); }
        }
    };

    /** o = { loai, tt, focus, noi } */
    function moDs(o) {
        const l = { loai: o.loai || '', pl: 0, tt: o.tt || 'het' };
        let k = null, kw = '';
        const dauTrang = L => { L.page = 1; L.refresh(); L.$('main').scrollTop = 0; };
        N.open({
            title: () => (k || !l.loai ? 'Định mức' : 'Hàng ' + l.loai.toLowerCase()), live: true, cls: 'bon',
            search: { ph: 'Tìm tên, tên thường gọi, mã…', focus: o.focus, noi: o.noi, input: (v, L) => { kw = v; k = v ? tim(v) : null; dauTrang(L); } },
            body: L => {
                // Đang tìm thì tìm trong mọi món, không kể bộ lọc: món cần tìm không thể "mất tích" vì lọc.
                const ds = k ? timSp(k, C.products()) : locRa(l), p = paging(L, ds, 10, 'sản phẩm'), ra = p.ds.map(x => theSp(x, k ? k.to : e)).join('') + p.html;
                if (k) return (ds.length ? `<div class="gt"><h2>Tìm thấy · ${ds.length}</h2>${ds.some(x => x.type === TM) ? '<small>Có cả hàng thương mại</small>' : ''}</div>${ra}` : empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`))
                    + '<p class="hint">Gõ không dấu cũng ra. Máy tìm cả tên thường gọi và mã.</p>';
                return tabs(Object.keys(TT).map(t => [t, `${TT[t][0]} ${locRa(l, t).length}`]), l.tt, 'tt')
                    + (l.pl ? `<div class="gt"><small>Đang lọc: ${e(tenPl(l.pl))}</small>${mini('Bỏ lọc', '', 'bo')}</div>` : '') + (ds.length ? ra : empty('box', 'Không có sản phẩm nào', l.pl || l.tt !== 'het' ? 'Bỏ bớt bộ lọc để thấy nhiều hơn.' : ''));
            },
            foot: () => (k ? '' : foot(btn('Lọc', 'out', 'filt', 'loc'))),
            on: {
                xem: id => { moMon(Number(id)); },
                tt: (id, L) => { l.tt = id; dauTrang(L); },
                bo: (id, L) => { l.pl = 0; dauTrang(L); },
                loc: (id, L) => { moLoc(l, () => dauTrang(L)); }
            }
        });
    }

    function moLoc(goc, xong) {
        const l = Object.assign({}, goc);
        N.open({
            title: 'Bộ lọc', x: true,
            body: () => {
                const nen = locRa({ loai: l.loai, tt: l.tt }), pl = new Map();
                C.products().forEach(p => { if (p.category_id && (!l.loai || p.type === l.loai)) pl.set(p.category_id, p.category_name || 'Chưa đặt tên'); });
                const nut = Object.keys(TT).map(t => `<button type="button"${t === l.tt ? ' class="on" aria-pressed="true"' : ''} data-do="tt" data-id="${t}">${{ het: 'Tất cả', co: 'Đã có định mức', chua: 'Chưa có định mức', kiem: 'Cần kiểm tra' }[t]}</button>`).join('');
                const dong = (id, t, n) => `<button type="button" class="nl" role="radio" aria-checked="${id === l.pl}" data-do="pl" data-id="${id}"><span class="mt"><b>${e(t)}</b></span><small>${n}</small>${tron(id === l.pl)}</button>`;
                return sec('Loại', chon([[SX, SX], [TM, TM], ['', 'Mọi loại']], l.loai, 'loai')) + sec('Định mức', `<div class="g2">${nut}</div>`)
                    + sec('Phân loại', dong(0, 'Mọi phân loại', nen.length) + [...pl].sort((a, b) => a[1].localeCompare(b[1], 'vi')).map(([id, t]) => dong(id, t, nen.filter(p => p.category_id === id).length)).join(''));
            },
            foot: () => foot(btn('Đặt lại', 'out', '', 'lai') + btn(`Xem ${locRa(l).length} sản phẩm`, 'pri', '', 'xem')),
            on: {
                loai: (v, L) => { l.loai = v; if (l.pl && !locRa({ loai: v, pl: l.pl, tt: 'het' }).length) l.pl = 0; L.refresh(); },
                tt: (v, L) => { l.tt = v; L.refresh(); }, pl: (v, L) => { l.pl = Number(v); L.refresh(); },
                lai: (id, L) => { Object.assign(l, { loai: SX, pl: 0, tt: 'het' }); L.refresh(); },
                xem: (id, L) => { Object.assign(goc, l); L.close(); xong(); }
            }
        });
    }

    function moLai() {
        const the1 = p => the({
            id: p.id, hinh: C.productImage(p), ten: e(ten(p)), phu: `Giá vốn ${tien(p.cost.total)}<br>Xuất xưởng ${tien(p.cost.sell_price)}`,
            duoi: loi(p) < 0 ? chip(`Lỗ ${tien(p.cost.total - p.cost.sell_price)} mỗi ${e(dvi(p))}`, 'r') : chip(`Lãi ${pt(Math.floor(loi(p) * 1000) / 1000)}`, 'y')
        });
        const nhom = (t, ds) => (ds.length ? `<div class="gt"><h2>${t} · ${ds.length}</h2></div>${ds.map(the1).join('')}` : '');
        N.open({
            title: 'Lãi thấp', live: true,
            body: L => {
                const ds = laiThap(), lo = ds.filter(p => loi(p) < 0), p = paging(L, ds, 20, 'sản phẩm');
                if (!ds.length) return empty('ok', 'Không có món nào lãi thấp', 'Món nào cũng lãi từ 15% trở lên.');
                return nhom('Bán dưới giá vốn', p.ds.filter(x => loi(x) < 0)).replace(/· \d+/, '· ' + lo.length) + nhom('Lãi dưới 15%', p.ds.filter(x => loi(x) >= 0)).replace(/· \d+/, '· ' + (ds.length - lo.length)) + p.html
                    + '<p class="hint">Lãi so giá xuất xưởng với giá vốn. Món chưa đủ giá vốn thì nằm ở mục Cần kiểm tra, không tính ở đây.</p>';
            },
            on: { xem: id => { moMon(Number(id)); } }
        });
    }

    /* =================================================================
     *  ĐỊNH MỨC CỦA MỘT MÓN
     * ================================================================= */
    const dauSp = (p, them) => `<section class="sec"><div class="dau2">${p.image_url ? `<button type="button" data-do="anhsp" aria-label="Xem ảnh lớn">${hinh(C.productImage(p), 60)}</button>` : hinh('', 60)}<span class="mt"><b>${e(ten(p))}</b><small>${goi(p) ? `Thường gọi: ${e(goi(p))}<br>` : ''}Cho 1 ${e(dvi(p))}${p.category_name ? ' · ' + e(p.category_name) : ''}</small></span></div>${them || ''}</section>`;
    /** Giá xuất xưởng, hệ số biên độ. d = câu trả lời của get_norm. */
    function haiSo(d) {
        const c = d.cost, ban = Number(d.sell_price) || 0, du = c.total > 0 && ban > 0, l = du ? (ban - c.total) / c.total : 0;
        return `<div class="hs"><span><small>Giá xuất xưởng</small><b>${ban ? tien(ban) : 'Chưa nhập'}</b><small>${ban ? 'theo' : 'nhập ở'} Quản lý sản phẩm</small></span>
<span><small>Hệ số biên độ</small><b${l < 0 ? ' class="dt"' : ''}>${du ? heSo(c.total, ban) : '—'}</b><small>${!du ? 'xuất xưởng chia giá vốn' : c.status === 'partial' ? 'tạm tính' : `${l < 0 ? 'thấp' : 'cao'} hơn giá vốn ${pt(Math.abs(l))}`}</small></span></div>`;
    }
    const hinhCua = r => r.images.map(x => ({ src: C.encodePath(x), desc: C.shortName(r) }));

    /** tuNgoai: mở thẳng từ trang khác (?pid=), bấm Quay lại là về trang đó. */
    function moMon(id, tuNgoai) {
        let hong = false;
        const d = () => chiTiet.get(id), p = () => (d() ? d().product : sp(id));
        const tai = im => nap(id).then(() => { hong = false; }, err => { hong = !d(); if (!im || hong) N.fail(err); }).then(N.refresh);
        const dong = trung => r => line(e(C.shortName(r)), `${luong(r.quantity, r.unit)}${r.price ? ' × ' + gia(r.price.price) : ''}`, `<span class="nr"><b>${r.price ? gia(r.quantity * r.price.price) : '—'}</b></span>${goIc}`, {
            do: 'tp', id: r.id,
            them: [r.quantity > 0 ? '' : chip('Số lượng 0', 'r'), trung[r.material_id] ? chip('Bị trùng', 'r') : '', !r.price ? chip('Chưa có giá', 'y') : r.price.list_price ? `<small class="or">Bảng giá đang ghi ${gia(r.price.list_price)}</small>` : ''].filter(Boolean).join('').replace(/^(.+)$/s, '<span class="co1">$1</span>')
        });

        async function tuyChon() {
            const x = d(), co = x.items.filter(r => r.images.length), hc = [].concat(...co.map(hinhCua));
            const v = await N.options({ title: 'Định mức', items: [
                { id: 'in', i: 'in', t: 'In phiếu định mức', s: 'Khổ A4, kèm giá hoặc không' },
                { id: 'hinh', i: 'img', t: 'Xem ảnh nguyên liệu', s: hc.length ? `${hc.length} ảnh của ${co.length} nguyên liệu` : 'Chưa có ảnh nào', off: !hc.length },
                C.formulaUrl && { id: 'nhan', i: 'binh', t: 'Nhân số lượng, lưu mẻ', s: 'Sang màn Công thức sản xuất của món này' },
                SUA && { id: 'xoa', i: 'bin', red: 1, t: 'Xóa hết định mức' }
            ].filter(Boolean) });
            if (v === 'in') inPhieu(x);
            if (v === 'hinh') N.viewer({ ds: hc, i: 0, title: ten(x.product), xoay: true });
            if (v === 'nhan') { nhoMon(id); N.di(C.formulaUrl + id); }
            if (v === 'xoa') xoaHet(id);
        }

        const L = N.open({
            title: 'Định mức', live: true, moiLai: () => tai(true), veTruoc: tuNgoai,
            leave: () => { dangXem = 0; },
            more: () => { if (d()) tuyChon(); },
            body: M => {
                const x = d();
                M.el.classList.toggle('trong', !x || !x.items.length);      // chưa có định mức thì không có gì để in, để xóa
                if (!x) return hong ? P.chuaTai('Chưa tải được định mức') : (p() ? dauSp(p()) : '') + loading();
                if (!x.items.length) {
                    return dauSp(x.product) + `<section class="sec rong">${ic('binh', 46)}<b>Chưa có định mức</b><p>${x.product.type === TM ? 'Hàng mua về bán thường không cần định mức. Cần tính giá vốn thì nhập như hàng sản xuất.'
                        : SUA ? `Nên chưa tính được giá vốn. Nhập từng thành phần cho 1 ${e(dvi(x.product))}, hoặc chép từ món gần giống rồi sửa lại.` : 'Nên chưa tính được giá vốn. Người được sửa màn này nhập xong thì mở lại để xem.'}</p></section>`;
                }
                const c = x.cost, sai = c.zero || c.dup, trung = C.duplicatedIds(x.items);
                return (c.status === 'partial' ? box('y', `<b>Giá vốn chưa ${sai ? 'đúng' : 'đủ'}.</b> ${e(C.costNotes(c).join(', '))}. ${sai ? (SUA ? 'Bấm Sửa để chỉnh lại.' : 'Nhờ người được sửa màn này chỉnh lại.') : 'Nhập mua xong máy tự tính lại.'}`) : '')
                    + dauSp(x.product, haiSo(x)) + C.grouped(x.items).map(g => sec(`${e(g.label)} · ${g.items.length}`, g.items.map(dong(trung)).join(''))).join('')
                    + sec('Chi phí sản xuất', row('Mỗi ' + e(dvi(x.product)), `${gia(x.cpsx.value)}<small>${x.cpsx.excluded ? 'Món này không tính chi phí sản xuất' : 'Dùng chung, sửa ở Nhập giá vốn sản xuất'}</small>`));
            },
            foot: () => {
                const x = d();
                if (!x) return '';
                if (!x.items.length) return SUA ? foot(btn('Chép từ món khác', 'out', '', 'chep') + btn('Nhập mới', 'pri', 'plus', 'sua')) : '';
                return foot(SUA ? btn('Gửi ảnh', 'out', 'gui', 'gui') + btn('Sửa', 'pri', 'pen', 'sua') : btn('Gửi ảnh', 'pri', 'gui', 'gui'), tong(`Giá vốn 1 ${e(dvi(x.product))}${x.cost.status === 'partial' ? ', chưa đủ' : ''}`, x.cost.total));
            },
            on: {
                lai: () => tai(),
                anhsp: () => { N.viewer({ src: C.productImage(p()), title: ten(p()) }); },
                tp: iid => { moTp(id, Number(iid)); },
                sua: () => { moSua(id); }, gui: () => { moGui(d()); }, chep: () => { chepTu(id); }
            }
        });
        dangXem = id;
        tai(!!d());
        return L;
    }

    /** Một thành phần. iid: mã dòng định mức. */
    function moTp(id, iid) {
        const d = chiTiet.get(id), r = d.items.find(x => x.id === iid), g = r.price, t = g ? r.quantity * g.price : 0, hc = hinhCua(r);
        const oHinh = hc.slice(0, 3).map((h, i) => `<button type="button" data-do="hinh" data-id="${i}" aria-label="Xem hình ${i + 1}"><img src="${e(h.src)}" alt="" loading="lazy">${hc.length > 3 && i === 2 ? `<em>+${hc.length - 3}</em>` : ''}</button>`).join('');
        N.sheet({
            title: C.shortName(r),
            body: () => (hc.length ? `<div class="dai">${oHinh}</div>` : '') + (C.fullName(r) ? row('Tên hệ thống', e(C.fullName(r))) : '') + row(`Cho 1 ${e(dvi(d.product))}`, r.quantity > 0 ? luong(r.quantity, r.unit) : '<span class="dt">Số lượng 0</span>')
                + row(g && g.source === 'list' ? 'Giá theo bảng giá' : 'Giá mua gần nhất', g ? `${gia(g.price)}${r.unit ? '/' + e(r.unit) : ''}<small>${ngayVN(g.date)}${g.suppliers ? ' · ' + e(g.suppliers) : ''}</small>` : '<span class="or">Chưa có</span>')
                + row('Thành tiền', g ? `<span class="money">${gia(t)}</span>${d.cost.total > 0 ? `<small>${pt(t / d.cost.total)} giá vốn</small>` : ''}` : '—')
                + (C.duplicatedIds(d.items)[r.material_id] ? box('y', `Nguyên liệu này đang ghi hai lần trong món.${SUA ? ' Bấm Sửa số lượng để bỏ dòng thừa hoặc gộp lại.' : ''}`) : '')
                + (!g ? box('y', 'Chưa nhập mua lần nào, bảng giá cũng chưa có. Nhập mua xong máy tự tính lại giá vốn.') : g.source === 'list' ? box('y', 'Chưa nhập mua lần nào nên máy lấy giá trong bảng giá nguyên vật liệu.')
                    : g.list_price ? box('y', `Bảng giá đang ghi <b>${gia(g.list_price)}</b>, khác giá mua. Giá vốn tính theo giá mua gần nhất.`) : ''),
            foot: () => btn('Đóng', 'out', '', '_dong') + (SUA ? btn('Sửa số lượng', 'pri', 'pen', 'sua') : ''),
            on: {
                hinh: i => { N.viewer({ ds: hc, i: Number(i), title: C.shortName(r), xoay: true }); },
                sua: (x, S) => { S.close(); moSua(id, { dong: iid }); }
            }
        });
    }

    async function inPhieu(d) {
        const v = await N.options({ title: 'In phiếu định mức', items: [{ id: 'khong', i: 'in', t: 'Chỉ số lượng', s: 'Đưa xuống xưởng, đưa người ngoài' }, { id: 'gia', i: 'coin', t: 'Kèm giá mua và giá vốn', s: 'Chỉ để xem trong công ty' }] });
        if (!v) return;
        let to = document.getElementById('print-modal');        // NVPhieu.in đưa đúng phần tử này ra trang in
        if (!to) { to = Object.assign(document.createElement('div'), { id: 'print-modal', hidden: true }); document.body.appendChild(to); }
        P.in(() => { to.innerHTML = C.sheetHtml(d, v === 'gia'); to.hidden = false; return choHinh(to); }, () => { to.hidden = true; to.textContent = ''; }).catch(N.fail);
    }

    function xoaHet(id) {
        const d = chiTiet.get(id);
        N.ask({
            title: 'Xóa hết định mức?', text: `<b>${e(ten(d.product))}</b><br>${d.items.length} thành phần`, ok: 'Xóa hết', kind: 'dan', icon: 'bin',
            warn: 'Xóa hẳn, không lấy lại được. Món này sẽ không còn giá vốn, và màn Công thức sản xuất của món cũng trống. Mẻ đã lưu vẫn còn.',
            run: () => C.call('save_norm', { product_id: id, version: d.version, items: '[]' }).then(r => nhan(id, r))
        }).then(ok => { if (ok) { N.refresh(); N.toast('Đã xóa hết định mức.'); } });
    }
    /** Cất số máy chủ vừa trả sau khi lưu. */
    function nhan(id, r) { chiTiet.set(id, r.data); C.takeRow(r.row); }

    /** Chép danh sách thành phần của một món khác, sửa lại rồi mới lưu. */
    function chepTu(id) {
        const p0 = chiTiet.get(id).product, cung = p => (p.category_id === (sp(id) || {}).category_id ? 0 : 1);
        const co = C.products().filter(p => p.item_count && p.id !== id).sort((a, b) => cung(a) - cung(b));     // cùng phân loại đứng trước
        let k = null, kw = '';
        N.open({
            title: 'Chép từ món nào?', x: true,
            search: { ph: 'Tìm tên, tên thường gọi, mã…', input: (v, L) => { kw = v; k = v ? tim(v) : null; L.page = 1; L.refresh(); } },
            body: L => {
                const ds = k ? timSp(k, co) : co, p = paging(L, ds, 10, 'sản phẩm');
                return (ds.length ? `<div class="gt"><h2>Món đã có định mức</h2></div>${p.ds.map(x => theSp(x, k ? k.to : e)).join('')}${p.html}` : empty('find', 'Không tìm thấy', kw ? `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.` : 'Chưa món nào có định mức để chép.'))
                    + '<p class="hint">Chỉ chép danh sách thành phần và số lượng. Món gốc không đổi.</p>';
            },
            on: {
                xem: (x, L) => nap(Number(x)).then(() => {
                    const tu = chiTiet.get(Number(x));
                    if (!tu.items.length) throw new Error(`${ten(tu.product)} vừa bị xóa hết định mức. Chọn món khác.`);
                    L.close();
                    moSua(p0.id, { chep: { ten: ten(tu.product), ds: tu.items.map(r => Object.assign(tuDong(r), { k: 'm' + (++soK), id: 0 })) } });
                })
            }
        });
    }

    /* =================================================================
     *  SỬA ĐỊNH MỨC
     * =================================================================
     * Một dòng đang sửa: { k: khóa trên màn, id: mã dòng đã lưu (0 = mới), mid: mã nguyên liệu, m: thông tin nguyên liệu (tên, đơn vị, phân loại, giá, hình), sl } */
    let soK = 0, theoG = false;         // theoG: vừa gõ theo gam thì dòng sau mở ra cũng theo gam
    const tuDong = r => ({ k: 'd' + r.id, id: r.id, mid: r.material_id, m: r, sl: r.quantity });
    const tuKho = m => ({ k: 'm' + (++soK), id: 0, mid: m.id, m, sl: null });
    const chep = r => Object.assign({}, r);
    const tenDong = r => C.shortName(r.m);
    const nhom = ds => C.grouped(ds.map(r => ({ classification: r.m.classification, r }))).map(g => ({ ten: g.label, ds: g.items.map(x => x.r) }));
    /** Đúng thứ tự sẽ lưu: gom theo nhóm như bản máy tính. */
    const xep = ds => [].concat(...nhom(ds).map(g => g.ds));
    const tienDong = (r, n) => (r.m.price ? n * r.m.price.price : 0);

    /** Những chỗ khác bản đã lưu: [{ kieu: 'them' | 'bo' | 'doi' (thành phần khác) | 'sua' (số lượng) | 'xep', r, cu }] */
    function khac(ds, goc) {
        const a = xep(ds), b = xep(goc), cu = new Map(goc.map(r => [r.id, r])), con = new Set(ds.map(r => r.id)), kq = [];
        a.forEach(r => {
            const c = r.id && cu.get(r.id);
            if (!c) kq.push({ kieu: 'them', r });
            else if (c.mid !== r.mid) kq.push({ kieu: 'doi', r, cu: c });
            else if (lam(c.sl, 6) !== lam(r.sl, 6)) kq.push({ kieu: 'sua', r, cu: c });
        });
        b.forEach(c => { if (!con.has(c.id)) kq.push({ kieu: 'bo', r: c }); });
        const y = new Set(kq.filter(x => x.kieu === 'doi').map(x => x.r.id)), ma = x => x.filter(r => r.id && con.has(r.id) && cu.has(r.id) && !y.has(r.id)).map(r => r.id).join();
        if (ma(a) !== ma(b)) kq.push({ kieu: 'xep' });
        return kq;
    }
    /** Người khác vừa lưu: đặt các chỗ sửa của người này lên bản mới. Trả { ds, mat: tên các dòng không đặt lại được vì đã bị bỏ ở nơi khác }. */
    function ghepLai(ds, goc, moi) {
        const kq = moi.map(chep), mat = [], doi = khac(ds, goc);
        doi.forEach(({ kieu, r }) => {
            const co = kieu === 'xep' ? null : kq.find(x => (r.id ? x.id === r.id : x.mid === r.mid));
            if (kieu === 'bo') { if (co) kq.splice(kq.indexOf(co), 1); }
            else if (kieu === 'them') { if (co) co.sl = r.sl; else kq.push(r); }
            else if (co) Object.assign(co, { mid: r.mid, m: r.m, sl: r.sl });
            else if (r) mat.push(tenDong(r));
        });
        if (doi.some(x => x.kieu === 'xep')) {
            const cho1 = x => { const i = ds.findIndex(r => (r.id ? r.id === x.id : r === x)); return i < 0 ? ds.length : i; };
            kq.sort((a, b) => cho1(a) - cho1(b));
        }
        return { ds: kq, mat };
    }

    /** o = { dong: mở ra là sửa luôn dòng này, chep: { ten, ds } các dòng chép từ món khác } */
    function moSua(id, o = {}) {
        const d = () => chiTiet.get(id), doc = () => ({ ds: d().items.map(tuDong), v: d().version }), p = d().product, moi = !d().items.length, dv = dvi(p);
        let goc = doc(), ds = o.chep ? o.chep.ds : goc.ds.map(chep), nhac = o.chep ? ['g', `Đã chép ${ds.length} thành phần từ <b>${e(o.chep.ten)}</b>. Đổi lại cho đúng món này rồi mới lưu.`] : null, vua = '', kq = '';
        const doi = () => khac(ds, goc.ds);
        /** Định mức cũ có món ghi một nguyên liệu hai lần: máy chủ không nhận. Để người dùng chọn bỏ dòng thừa hay gộp. */
        const trung = () => { const n = {}; ds.forEach(r => { n[r.mid] = (n[r.mid] || 0) + 1; }); return Object.keys(n).filter(k => n[k] > 1).map(Number); };
        /** Cùng phép tính với máy chủ, số chính thức có sau khi lưu. */
        const tamTinh = () => ds.reduce((t, r) => t + tienDong(r, r.sl || 0), d().cpsx.value);
        const thieu = () => ds.some(r => !r.sl || !r.m.price);

        const dongSua = (r, i, n, x, hai) => `<div class="nl ds${r.k === vua ? ' vua' : ''}">${n > 1 ? `<span class="sx">${[['len', 'len', 'lên', i > 0], ['xuong', 'down', 'xuống', i < n - 1]].map(([v, h, t, co]) => `<button type="button" data-do="${v}" data-id="${r.k}" aria-label="Đưa ${e(tenDong(r))} ${t}"${co ? '' : ' disabled'}>${ic(h, 20)}</button>`).join('')}</span>` : ''}
<button type="button" class="tx" data-do="dong" data-id="${r.k}"><span class="mt"><b>${e(tenDong(r))}</b>${hai ? '<small><b class="or">Đang ghi hai lần</b></small>' : ''}${
            x ? `<small class="gr"><b>${x.kieu === 'them' ? 'Mới thêm' : x.kieu === 'doi' ? 'Thay cho ' + e(tenDong(x.cu)) : 'Trước là ' + luong(x.cu.sl, x.cu.m.unit)}</b></small>` : r.sl ? `<small>${r.m.price ? gia(r.m.price.price) + (r.m.unit ? '/' + e(r.m.unit) : '') : 'Chưa có giá mua'}</small>` : '<small><b class="or">Chưa có số lượng</b></small>'
        }</span><span class="vs${x ? ' dx' : ''}">${nf(r.sl, 6)}<small>${e(r.m.unit || '')}</small></span></button></div>`;

        const L = N.open({
            title: moi ? 'Thêm định mức' : 'Sửa định mức', x: true, cls: 'sua',
            body: () => {
                const k = doi(), theo = new Map(o.chep && moi ? [] : k.filter(x => x.r && x.kieu !== 'bo').map(x => [x.r.k, x])), mat = k.filter(x => x.kieu === 'bo'), t = trung(), nh = nhom(ds);
                return `<div class="dau"><b>${e(goi(p) || ten(p))}</b><small>Cho 1 ${e(dv)}. Chưa bấm Lưu thì chưa có gì thay đổi</small></div>${nhac ? box(...nhac) : ''}`
                    + (t.length ? sec('', `<div class="gop nl">${ic('warn', 21, 'var(--cam)')}<span class="mt"><b>${t.length} thành phần đang ghi hai lần</b><small>Nhập nhầm thì chạm dòng thừa, bấm Bỏ dòng này. Cố ý thì bấm Gộp lại, số lượng cộng vào nhau.</small></span>${mini('Gộp lại', '', 'gop')}</div>`) : '')
                    + nh.map(g => sec(`${e(g.ten)} · ${g.ds.length}`, g.ds.map((r, i) => dongSua(r, i, g.ds.length, theo.get(r.k), t.indexOf(r.mid) >= 0)).join(''))).join('')
                    + sec('', add('Thêm thành phần', 'plus', 'them')) + (ds.length ? '' : `<p class="hint">Thêm từng thành phần cho 1 ${e(dv)}: nguyên liệu, túi, hộp, nhãn. Chi phí sản xuất máy tự cộng.</p>`)
                    + (mat.length ? sec('Đã bỏ, bấm Lưu mới mất', mat.map(x => line(`<s>${e(tenDong(x.r))}</s>`, luong(x.r.sl, x.r.m.unit), mini('Lấy lại', '', { do: 'laylai', id: x.r.k }))).join('')) : '');
            },
            foot: () => {
                const n = doi().length;
                return foot(btn('Thôi', 'out', '', '_dong') + btn(!n ? 'Chưa sửa gì' : moi ? 'Lưu định mức' : `Lưu ${n} chỗ sửa`, 'pri', n ? 'ok' : '', { do: 'luu', off: !n }),
                    ds.length ? tong(`${moi ? 'Giá vốn' : 'Giá vốn mới'}, tạm tính`, tamTinh(), thieu() ? 'Còn thành phần chưa có giá hoặc chưa có số lượng' : '') : '');
            },
            dirty: () => { const n = doi().length; return n > 0 && { title: moi ? 'Bỏ định mức đang nhập?' : 'Bỏ các chỗ vừa sửa?', text: moi ? `${ds.length} thành phần chưa lưu sẽ mất.` : `${n} chỗ sửa chưa lưu sẽ mất.` }; },
            on: {
                len: k => doiCho(k, -1), xuong: k => doiCho(k, 1),
                dong: k => { suaDong(ds.find(x => x.k === k)).then(() => { L.refresh(); }); },
                them: () => C.materials().then(() => { themDong(); }),
                laylai: k => { const r = goc.ds.find(x => x.k === k); ds.splice(Math.min(goc.ds.indexOf(r), ds.length), 0, chep(r)); L.refresh(); N.motCham(); },
                gop: () => {
                    trung().forEach(mid => { const c = ds.filter(r => r.mid === mid); c[0].sl = lam(c.reduce((t, r) => t + r.sl, 0), 6); ds = ds.filter(r => r.mid !== mid || r === c[0]); });
                    L.refresh();
                    N.toast('Đã gộp. Xem lại rồi bấm Lưu.');
                },
                luu: () => { luu(); }
            }
        });
        if (o.dong) { const r = ds.find(x => x.id === o.dong); if (r) suaDong(r).then(() => { L.refresh(); }); }

        /** Đổi chỗ trong cùng nhóm. Dòng vừa dời vẫn nằm dưới ngón tay: bấm tiếp là dời tiếp, không trúng dòng khác. */
        function doiCho(k, b) {
            const r = ds.find(x => x.k === k), g = nhom(ds).find(x => x.ds.indexOf(r) >= 0).ds, kia = g[g.indexOf(r) + b], nut = () => L.$(`[data-do="${b < 0 ? 'len' : 'xuong'}"][data-id="${k}"]`).getBoundingClientRect().top, y = nut();
            if (!kia) return;
            const i = ds.indexOf(r), j = ds.indexOf(kia);
            ds[i] = kia;
            ds[j] = r;
            vua = k;
            L.refresh();
            L.$('main').scrollTop += nut() - y;
        }

        /* ---------- Chọn thành phần từ danh mục ---------- */
        const chonNl = (title, kho, run) => {
            const co = new Set(ds.map(r => r.mid));
            return N.choose({
                title, ph: 'Tên nguyên liệu, bao bì, nhãn…', items: kho, text: m => `${m.material_name} ${m.common_material_name} ${m.material_code}`, nhom: 'Tất cả',
                note: `Chọn xong máy hỏi luôn số lượng cho 1 ${e(dv)}. Thành phần đã có trong định mức thì hiện mờ.`, run,
                line: (m, at) => {
                    const roi = co.has(m.id), g = m.price;
                    return line(`${e(C.shortName(m))}`, roi ? 'Đã có trong định mức' : e(m.classification || 'Khác') + (!g ? '' : g.source === 'list' ? ' · giá theo bảng giá, chưa nhập mua' : ''),
                        `<span class="nr"><b style="font-size:14.5px">${g ? gia(g.price) : 'chưa có giá'}</b>${m.unit ? `<small>mỗi ${e(m.unit)}</small>` : ''}</span>${roi ? ic('ok', 20) : ic('plus', 21, 'var(--lachu)')}`, Object.assign({ off: roi, c: roi ? 'dis' : '' }, at));
                }
            });
        };
        async function themDong() {
            let r = null;
            await chonNl('Thêm thành phần', await C.materials(), m => { const y = tuKho(m); return suaDong(y, true).then(ok => { if (ok) r = y; return ok; }); });
            if (!r) return;
            ds.push(r);
            vua = r.k;
            L.refresh();
            const n = L.$(`.tx[data-id="${r.k}"]`);
            if (n) n.scrollIntoView({ block: 'center' });
        }

        /* ---------- Sửa một dòng. moi1: dòng vừa chọn, chưa nằm trong danh sách. Trả Promise<true: đã nhận> ---------- */
        function suaDong(r, moi1) {
            return new Promise(xong => {
                let x = { mid: r.mid, m: r.m }, n = r.sl, nhanVe = false;
                const cu = goc.ds.find(c => c.id && c.id === r.id), kg = () => laKg(x.m.unit), tl = () => (kg() && theoG ? 0.001 : 1);
                const phanGia = () => {
                    const g = x.m.price, cuT = cu && cu.m.price && cu.mid === x.mid && lam(cu.sl, 6) !== lam(n || 0, 6) ? tienDong(cu, cu.sl) : null;
                    return row(g && g.source === 'list' ? 'Giá theo bảng giá' : 'Giá mua gần nhất', g ? `${gia(g.price)}${x.m.unit ? '/' + e(x.m.unit) : ''}<small>${ngayVN(g.date)}</small>` : '<span class="or">Chưa có</span>')
                        + (g ? row('Thành tiền', `<span class="money">${gia((n || 0) * g.price)}</span>${cuT === null ? '' : `<small>trước là ${gia(cuT)}</small>`}`) : '');
                };
                const S = N.sheet({
                    title: () => C.shortName(x.m), focus: moi1 ? 'sl' : '',
                    body: () => `<div class="nhl">${step('sl', n === null ? '' : lam(n / tl(), 6), { b: N.buoc(n === null ? 1 : n / tl()), nhan: 'Số lượng' })}${kg() ? `<span class="qk">${['g', 'kg'].map(u => `<button type="button"${(u === 'g') === theoG ? ' class="on" aria-pressed="true"' : ''} data-do="dv" data-id="${u}">${u}</button>`).join('')}</span>` : `<span class="dv1">${e(x.m.unit || '')}</span>`}</div>`
                        + `<p class="hint">${cu && cu.mid === x.mid ? `Trước là ${luong(cu.sl, cu.m.unit)} cho 1 ${e(dv)}.` : `Số lượng cho 1 ${e(dv)}.`}</p><div data-p="gia">${phanGia()}</div>`
                        + (moi1 ? '' : line('Đổi sang thành phần khác', '', goIc, { i: 'swap', do: 'doi' })),
                    foot: () => (moi1 ? btn('Thôi', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'xong') : btn('Bỏ dòng này', 'red', 'bin', 'bo') + btn('Xong', 'pri', 'ok', 'xong')),
                    input: (f, el) => { const v = so(el.value); n = v >= 0 ? v * tl() : null; S.set('gia', phanGia()); },
                    on: {
                        dv: u => { theoG = u === 'g'; S.refresh(); },
                        doi: () => C.materials().then(kho => {
                            chonNl('Đổi sang thành phần khác', kho, () => true).then(m => {
                                if (!m) return;
                                const khacDv = (m.unit || '') !== (x.m.unit || '');
                                if (khacDv) n = null;
                                x = { mid: m.id, m };
                                S.refresh();
                                if (khacDv) N.toast(`Đơn vị đổi sang ${m.unit || 'khác'}, gõ lại số lượng.`);
                            });
                        }),
                        bo: () => { ds = ds.filter(y => y !== r); nhanVe = true; S.close(); },
                        xong: () => {
                            const chu = S.val('sl'), v = so(chu), s = lam(v * tl(), 6);
                            if (!(v >= 0) || (moi1 && !v)) { N.toast(!chu || v === 0 ? 'Gõ số lượng trước đã.' : 'Số lượng chưa đúng. Gõ số, ví dụ 0,25.', 'r'); return; }
                            if (v > 0 && !s) { N.toast('Số này quá nhỏ, định mức chỉ giữ 6 số lẻ.', 'r'); return; }
                            if (s > 99999999) { N.toast('Số này quá lớn, xem lại.', 'r'); return; }
                            Object.assign(r, x, { sl: s });
                            nhanVe = true;
                            S.close();
                        }
                    },
                    leave: () => xong(nhanVe)
                });
            });
        }

        /* ---------- Lưu ---------- */
        const cum = (t, giua, moiSo) => `<div class="cum"><span>${t}</span>${giua}${moiSo ? `<b>${moiSo}</b>` : ''}</div>`;
        const cuMoi = (t, cu, m) => cum(t, cu ? `<s>${cu}</s>${ic('go', 16, 'var(--mo)')}` : '', m);
        const dongKiem = x => {
            if (x.kieu === 'xep') return cum('Thứ tự thành phần', '<small>xếp lại</small>');
            const t = e(tenDong(x.r)), so1 = luong(x.r.sl, x.r.m.unit);
            return x.kieu === 'them' ? cum(t, '<small>thêm mới</small>', so1) : x.kieu === 'bo' ? cum(t, `<small class="dt">bỏ</small><s>${so1}</s>`)
                : cuMoi(x.kieu === 'doi' ? `${t}<br><small>thay cho ${e(tenDong(x.cu))}</small>` : t, luong(x.cu.sl, x.cu.m.unit), so1);
        };
        /** Ghi một lần. Người khác vừa lưu trước thì máy chủ không nhận: lấy bản mới về so. Mất mạng lúc chờ rồi bấm Lưu lại cũng đi đường này: bản mới chính là bản mình
         *  vừa ghi, không còn chỗ nào khác, coi như đã lưu. */
        const ghiDi = () => C.call('save_norm', { product_id: id, version: goc.v, items: JSON.stringify(xep(ds).map(r => ({ id: r.id, material_id: r.mid, quantity: r.sl }))) }).then(r => { nhan(id, r); kq = 'xong'; }, err => {
            if (!err.res || !err.res.conflict) throw err;
            return nap(id).then(() => { const x = doc(), g = ghepLai(ds, goc.ds, x.ds); kq = khac(g.ds, x.ds).length || g.mat.length ? 'dung' : 'xong'; });
        });
        async function luu() {
            if (trung().length) { N.toast('Còn thành phần ghi hai lần. Bỏ dòng thừa, hoặc bấm Gộp lại.', 'r'); L.$('main').scrollTop = 0; return; }
            const c = d().cost, ban = Number(d().sell_price) || 0, von = tamTinh(), khong = ds.filter(r => !r.sl).length;
            if (!await N.ask({
                title: moi ? 'Lưu định mức này?' : 'Lưu định mức mới?', text: `<b>${e(goi(p) || ten(p))}</b>, cho 1 ${e(dv)}`, ok: 'Lưu', icon: 'ok', cancel: 'Xem lại', kind: ds.length ? 'pri' : 'dan', run: ghiDi,
                html: (moi ? row('Số thành phần', ds.length) : doi().map(dongKiem).join(''))
                    + (!ds.length ? '' : cuMoi('Giá vốn', moi || !c.total ? '' : tien(c.total), tien(von)) + (ban && von > 0 ? cuMoi('Hệ số biên độ', moi || !c.total ? '' : heSo(c.total, ban), heSo(von, ban)) : '')
                        + box('y', `${khong ? `<b>${khong} thành phần chưa có số lượng</b>, giá vốn sẽ chưa đúng.<br>` : ''}Công thức sản xuất, giá vốn, cảnh báo thiếu và đặt hàng nguyên liệu sẽ tính theo số mới.`)),
                warn: ds.length ? '' : 'Bỏ hết thành phần thì món này không còn giá vốn, và màn Công thức sản xuất của món cũng trống. Mẻ đã lưu vẫn còn.'
            })) return;
            if (kq === 'dung') { dungNhau(); return; }
            L.close();
            N.refresh();
            N.toast('Đã lưu định mức.');
        }
        /** Vừa có người khác lưu. Vuốt đóng khung cũng là lấy số mới: chỗ vừa sửa không bao giờ mất vì lỡ tay. */
        function dungNhau() {
            let bo = false;
            const n = doi().length;
            N.sheet({
                title: 'Vừa có người khác lưu',
                body: () => `<p class="p">Trong lúc bạn sửa, định mức món này đã được lưu ở máy khác. Phần của bạn <b>chưa lưu</b>.</p>${box('g', `Lấy số mới xong, ${n} chỗ bạn vừa sửa vẫn còn nguyên để bạn xem lại rồi lưu.`)}`,
                foot: () => btn('Bỏ phần tôi sửa', 'out', '', 'bo') + btn('Lấy số mới', 'pri', 'ok', '_dong'),
                on: { bo: (x, S) => { bo = true; S.close(); } },
                leave: () => {
                    if (bo) { L.close(); N.refresh(); N.toast('Đang xem số người khác vừa lưu.'); return; }
                    const x = doc(), g = ghepLai(ds, goc.ds, x.ds), con = khac(g.ds, x.ds).length;
                    goc = x;
                    ds = g.ds;
                    nhac = ['y', `Đã lấy số mới${con ? ` và đặt lại ${con} chỗ bạn sửa lên đó` : ''}. Xem lại rồi bấm Lưu.${g.mat.length ? ` Không đặt lại được: ${e(g.mat.join(', '))} (đã bị bỏ ở nơi khác).` : ''}`];
                    L.refresh();
                    L.$('main').scrollTop = 0;
                }
            });
        }
    }

    /* =================================================================
     *  GỬI ẢNH
     * ================================================================= */
    /** Hình trong tờ tải xong thì mới chụp, mới in. Hình hỏng hoặc quá 15 giây thì thôi, không chờ nữa. */
    const choHinh = to => Promise.all([...to.querySelectorAll('img')].map(x => (x.complete ? null : new Promise(ok => { x.onload = x.onerror = ok; setTimeout(ok, 15000); }))));
    /** Tờ gửi đi: dọc, chữ to, xem trên điện thoại không phải phóng. Kiểu dáng .pn-tall nằm ở production_norm.css, vì tờ phải nằm ngoài khung thì mới chụp được. */
    function toGui(d, coGia) {
        let stt = 0;
        const p = d.product, dv = e(dvi(p)), c = d.cost, ban = Number(d.sell_price) || 0, cot = coGia ? 3 : 4, nhomTd = t => `<tr class="pn-t-group"><td colspan="${cot}">${t}</td></tr>`, oSo3 = (t, v) => `<div><small>${t}</small><b>${v}</b></div>`;
        const dong = r => (coGia ? `<tr><td>${++stt}</td><td>${e(C.shortName(r))}<small>${luong(r.quantity, r.unit)}${r.price ? ' × ' + gia(r.price.price) : ' · chưa có giá'}</small></td><td>${r.price ? gia(r.quantity * r.price.price) : '—'}</td></tr>`
            : `<tr><td>${++stt}</td><td>${e(C.shortName(r))}</td><td>${e(r.unit || '')}</td><td>${nf(r.quantity, 6)}</td></tr>`);
        return `<div class="pn-tall"><div class="pn-t-head"><img src="public/images/logo/logo_vat_png.png" alt=""><span><b>${e(C.company.company_name)}</b><small>${e(C.company.company_address)}</small></span></div>
<div class="pn-t-title"><span>ĐỊNH MỨC SẢN PHẨM</span><b>${e(ten(p))}</b><small>Định mức cho 1 ${dv} sản phẩm</small></div>
<table><thead><tr><th>STT</th><th>Thành phần</th>${coGia ? '<th>Thành tiền</th>' : '<th>Đơn vị</th><th>Định mức</th>'}</tr></thead><tbody>${C.grouped(d.items).map(g => nhomTd(e(g.label)) + g.items.map(dong).join('')).join('')}${coGia ? nhomTd('Chi phí sản xuất') + `<tr><td>${++stt}</td><td>Mỗi ${dv}</td><td>${gia(d.cpsx.value)}</td></tr>` : ''}</tbody></table>
${coGia ? `<div class="pn-t-sum">${oSo3('Tổng giá vốn', tien(c.total))}${oSo3('Giá xuất xưởng', ban ? tien(ban) : '—')}${oSo3('Hệ số biên độ', ban && c.total > 0 ? heSo(c.total, ban) : '—')}</div>${c.status === 'partial' ? `<p class="pn-t-note">Giá vốn chưa đủ: ${e(C.costNotes(c).join(', '))}.</p>` : ''}` : ''}
<p class="pn-t-date">Ngày lập phiếu: ${ngayVN(homNay())}</p></div>`;
    }
    let dangChup = Promise.resolve();       // mỗi lúc chỉ dựng một tờ
    function chupTo(d, coGia) {
        const chup = async () => {
            if (typeof window.html2canvas !== 'function') throw new Error('Không nạp được công cụ chụp ảnh. Kiểm tra mạng rồi mở lại màn này.');
            const san = Object.assign(document.createElement('div'), { className: 'pn-tall-stage', innerHTML: toGui(d, coGia) }), to = san.firstChild;
            document.body.appendChild(san);
            try {
                await choHinh(to);
                // iPhone không vẽ được ảnh trên 16,7 triệu điểm: tờ quá dài thì phóng ít hơn 3 lần.
                const cv = await window.html2canvas(to, { backgroundColor: '#fff', scale: Math.min(3, Math.sqrt(16000000 / (to.offsetWidth * to.offsetHeight))), scrollX: 0, scrollY: 0, onclone: N.duKieu });
                const b = await new Promise(ok => { cv.toBlob(ok, 'image/png'); });
                if (!b) throw new Error('Không tạo được ảnh. Thử lại.');
                return b;
            } finally { san.remove(); }
        };
        dangChup = dangChup.then(chup, chup);
        return dangChup;
    }

    function moGui(d) {
        const tep = `dinh-muc-${norm(ten(d.product)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}.png`;
        let coGia = false, anh = null, url = '', hong = false, lan = 0;
        const bo = () => { if (url) URL.revokeObjectURL(url); url = ''; anh = null; };
        /** Gạt nút là bỏ ngay ảnh cũ: không thể gửi nhầm tờ có giá. Ảnh dựng dở của lần trước về trễ thì bỏ. */
        const dung = () => {
            const n = ++lan;
            bo();
            hong = false;
            L.refresh();
            return P.yen().then(() => (n === lan ? chupTo(d, coGia) : null)).then(b => { if (b && n === lan) { anh = new File([b], tep, { type: 'image/png' }); url = URL.createObjectURL(b); } }, err => { if (n === lan) { hong = true; N.fail(err); } })
                .then(() => { if (n === lan) L.refresh(); });
        };
        const L = N.open({
            title: 'Gửi ảnh định mức', x: true, leave: () => { lan++; bo(); },
            body: () => `<div class="gat">${sec('', tick('gia', coGia, 'Kèm giá mua và giá vốn', coGia ? 'Ảnh đang có giá, cẩn thận khi gửi ra ngoài' : 'Đang tắt, ảnh chỉ có số lượng'))}</div>`
                + (url ? `<img class="anh1" src="${url}" alt="Ảnh định mức sẽ gửi" data-do="to"><p class="hint">Bấm Gửi đi để chọn Zalo hoặc ứng dụng khác trong máy.</p>` : hong ? P.chuaTai('Chưa dựng được ảnh') : loading('Đang dựng ảnh…')),
            foot: () => foot(btn('Lưu về máy', 'out', 'luu', { do: 'luu', off: !url }) + btn('Gửi đi', 'pri', 'gui', { do: 'gui', off: !url })),
            change: (f, x) => { coGia = x.checked; dung(); },
            on: {
                lai: () => dung(),
                to: () => { N.viewer({ src: url, title: 'Ảnh định mức' }); },
                luu: () => { Object.assign(document.createElement('a'), { href: url, download: tep }).click(); N.toast('Ảnh nằm trong mục Tải xuống của điện thoại.'); },
                gui: () => { P.chiaSe(anh, ten(d.product)); }
            }
        });
        dung();
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    // Sang màn Công thức sản xuất rồi bấm Quay lại: mở đúng món vừa xem.
    const NHO = 'pn_mon_vua_xem';
    function nhoMon(id) { try { sessionStorage.setItem(NHO, id); } catch (err) { /* máy không cho cất: quay lại thì về màn đầu */ } }
    function layMon() { try { const id = Number(sessionStorage.getItem(NHO)); sessionStorage.removeItem(NHO); return id; } catch (err) { return 0; } }

    N.start(manDau, {
        an: '.pn-modal',
        ra: () => { if (dangXem) C.open(dangXem); }        // kéo rộng ra: bản máy tính mở đúng món đang xem
    });
    // Mở lại sau hơn 3 phút, hay bấm Quay lại từ màn khác: lấy số mới.
    P.lamMoi(lamLai, () => true);
    window.addEventListener('pageshow', ev => {
        if (!ev.persisted) return;
        const cu = layMon();
        if (N.onPhone()) { lamLai(); if (cu) moMon(cu); }
    });
    const vuaXem = layMon(), muon = Number(new URLSearchParams(window.location.search).get('pid')), lui = (performance.getEntriesByType('navigation')[0] || {}).type === 'back_forward';
    if (N.onPhone()) { if (lui && vuaXem) moMon(vuaXem); else if (muon > 0) moMon(muon, true); }
})();
