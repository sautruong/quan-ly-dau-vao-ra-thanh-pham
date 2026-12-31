/* =====================================================================
 *  CHECK BIẾN ĐỘNG GIÁ — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Chỉ xem trước, không ghi gì vào sổ. Giá lần trước và giá vốn đều do máy chủ tính, qua đúng các đường bản máy tính đang gọi;
 *  tệp này chỉ hỏi giá nhà cung cấp báo, cộng thuế nếu người dùng bảo, rồi hiện kết quả.
 *    · Khung: NVM  · Hiện giá và giá vốn ảnh hưởng: NVGia  · Nhớ các lần vừa kiểm trên điện thoại này: NVNhap
 *
 *  Màn đầu → Chọn hàng → Giá báo → Kết quả → Giải thích giá vốn · Lịch sử biến động giá
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, G = window.NVGia, CFG = window.PCC_CONFIG;
    if (!N || !G || !CFG || !window.NVNhap) return;

    const { e, nf, ngayVN, homNay, goIc, btn, mini, foot, sec, row, line, menu, chip, box, empty, fld, paging } = N;
    const hoi = (viec, du) => N.post(CFG.baseUrl + viec, du).then(r => { if (!r || r.success === false) throw new Error((r && r.message) || 'Kiểm tra thất bại.'); return r; });

    N.css(`.sec>.gia{border:1.5px solid var(--xanh)}.gia{display:flex;align-items:center;gap:8px;height:60px;margin:12px 0;border-radius:12px;padding:0 14px;background:var(--the)}.gia span{color:var(--chu3);white-space:nowrap}.gia b{color:var(--tien);font-size:20px}
.gia .fld{flex:1;width:auto;min-width:0;height:56px;margin:0;border:0;background:none;padding:0;font-size:25px;font-weight:800}.gia .fld::placeholder{font-size:17px;font-weight:600}
.ta .thue{display:flex;gap:7px;margin-top:8px}.thue button{flex:1;min-width:0;height:44px;border:1px solid var(--vien2);border-radius:10px;background:var(--the);font-weight:600;text-align:center}.thue button:first-child{flex:1.5}.thue .on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}
.mt b small{display:inline;margin-left:4px;font-weight:400}`);

    /* ---------- Một mặt hàng: { type, id, name, unit, code, stock, cu: giá lần trước (0 = chưa có), ngay: lần nhập đó } ---------- */
    const laTp = h => h.type === 'product';
    const dv = h => e(h.unit) || 'đơn vị';
    const ngayGio = s => `${ngayVN(s)} ${String(s).slice(11, 16)}`;

    /** Giá lần trước, đúng mốc máy chủ so: nguyên vật liệu là giá đã gồm thuế, phí; thành phẩm là đơn giá chưa thuế của lần nhập mua gần nhất. */
    async function layGiaCu(h) {
        if (laTp(h)) { const r = await hoi('pcc_check_product', { product_id: h.id, new_price: 0 }); h.cu = Number(r.old_price) || 0; h.ngay = r.old_date || ''; } else h.cu = G.gom((await hoi('get_item_info', { item_type: h.type, item_id: h.id })).data);
    }
    const chonHang = noi => N.choose({
        title: 'Chọn hàng cần kiểm', ph: 'Gõ hoặc nói tên hàng…', noi,
        load: kw => hoi('search_items', { keyword: kw }).then(r => r.data || []),
        line: (h, o) => line(e(h.name), [e(h.code), `tồn ${nf(h.stock)}${h.unit ? ' ' + e(h.unit) : ''}`].filter(Boolean).join(' · '), chip(laTp(h) ? 'Thành phẩm' : 'NVL', laTp(h) ? 'y' : 'g') + goIc, o),
        hint: 'Gõ tên nguyên vật liệu hoặc thành phẩm để tìm.', empty: 'Không tìm thấy hàng',
        note: ds => (ds.length >= 15 ? 'Mỗi lần tìm hiện tối đa 15 mặt hàng. Chưa thấy thì gõ tên rõ hơn.' : ''),
        run: layGiaCu
    });

    /* ---------- Các lần vừa kiểm, nằm trên điện thoại này ---------- */
    const kho = window.NVNhap.mo('check-bien-dong-gia', CFG.userId);
    let gan = kho.doc() || [];           // mỗi lần: mặt hàng + { bao: giá báo gõ vào, thue: % cộng thêm, moi: giá đem so, luc: ngày }
    function nho(k) {
        gan = [k].concat(gan.filter(x => !(x.type === k.type && x.id === k.id && x.moi === k.moi))).slice(0, 10);
        kho.ghi(gan);
        N.refresh();
    }
    const lucNao = d => (d === homNay() ? 'hôm nay' : d === homNay(-1) ? 'hôm qua' : ngayVN(d).slice(0, 5));

    const manDau = {
        title: 'Check biến động giá',
        live: true,
        body: () => sec('Nhập liệu', menu('find', 'Chọn hàng cần kiểm', 'Nguyên vật liệu hoặc thành phẩm', { do: 'chon', c: 'cg' }))
            + (gan.length ? sec('Vừa kiểm trên máy này', gan.map((k, i) => line(e(k.name), `Báo ${G.gia(k.bao)}/${dv(k)}${k.thue ? ` +${k.thue}%` : ''} · ${lucNao(k.luc)}`, G.chip(k.cu, k.moi) + goIc, { do: 'gan', id: i })).join('')) : '')
            + box('g', 'Xem trước giá vốn đổi ra sao rồi mới quyết định đặt hàng. Màn này không ghi gì vào sổ.'),
        foot: () => foot(btn('Chọn hàng cần kiểm', 'pri', 'find', 'chon')),
        on: {
            chon: async () => { const h = await chonHang(); if (h) moGia(h); },
            gan: i => ketQua(Object.assign({}, gan[i]))
        }
    };

    /* ---------- Giá nhà cung cấp báo ---------- */
    let thueCuoi = 0;                   // nhiều món cùng một báo giá thường cùng kiểu thuế: nhớ tới khi đóng trang
    function moGia(h, bao, thue) {
        let gia = bao || 0, them = laTp(h) ? 0 : thue === undefined ? thueCuoi : thue;
        const nut = () => foot(btn('Kiểm tra', 'pri', 'find', { do: 'kiem', off: !(gia > 0) }));
        const moi = () => Number((gia * (1 + them / 100)).toFixed(6));
        const dem = () => (gia > 0 ? G.gia(moi()) : '…');
        N.open({
            title: h.name, focus: 'gia',
            body: () => sec('', line(laTp(h) ? 'Thành phẩm mua về' : 'Nguyên vật liệu', [e(h.code), `tồn ${nf(h.stock)}${h.unit ? ' ' + e(h.unit) : ''}`].filter(Boolean).join(' · '), mini('Đổi hàng', '', 'doi'), { i: 'box' })
                    + row(laTp(h) ? 'Đơn giá lần trước' : 'Giá nhập lần trước', h.cu > 0 ? G.gia(h.cu) + (h.ngay ? `<small>Nhập ${ngayGio(h.ngay)}</small>` : '') : 'Chưa có')
                    + row('Giá này gồm', laTp(h) ? 'Chưa có thuế, phí' : 'Thuế và phí mua'))
                + sec('Giá nhà cung cấp báo', `<label class="gia"><span>Mỗi ${dv(h)}</span>${fld('gia', gia || '', 'gia', { nhan: 'Giá nhà cung cấp báo', ph: 'Nhập giá' })}<b>₫</b></label>`
                    + (laTp(h) ? '' : `<div class="ta"><span class="l">Giá báo đã có thuế chưa?</span><div class="thue">${[[0, 'Đã gồm'], [5, '+5%'], [8, '+8%'], [10, '+10%']].map(([k, t]) => `<button type="button"${them === k ? ' class="on" aria-pressed="true"' : ''} data-do="thue" data-id="${k}">${t}</button>`).join('')}</div></div>`
                        + row('<b class="dam">Giá đem so</b>', `<span data-p="dem">${dem()}</span>`, { m: 1 })))
                + `<p class="hint">${laTp(h) ? 'Thành phẩm so theo đơn giá chưa thuế của lần nhập mua gần nhất. Nhập giá báo cũng chưa thuế.' : 'Giá lần trước đã gồm thuế và phí, nên giá báo cũng phải cộng thuế thì so mới đúng.'}</p>`,
            foot: () => `<div data-p="nut">${nut()}</div>`,
            input: (f, x, L) => {
                const co = gia > 0;
                gia = N.so(x.value) || 0;
                L.set('dem', dem());
                // Chỉ vẽ lại nút khi nó đổi khóa/mở: gõ "19.000" rồi chạm Kiểm tra thì ô giá tự sửa số ngay giữa cú chạm, thay nút lúc đó là mất cú chạm.
                if (co !== gia > 0) L.set('nut', nut());
            },
            on: {
                doi: async () => { const m = await chonHang(); if (m) { N.root(); moGia(m); } },
                thue: (k, L) => { them = thueCuoi = Number(k); L.refresh(); },
                kiem: () => ketQua(Object.assign({}, h, { bao: gia, thue: them, moi: moi() }))
            }
        });
    }

    /* ---------- Kết quả ---------- */
    function ketQua(k) {
        k.luc = homNay();
        const chan = {
            html: foot(btn('Lịch sử giá', 'out', 'hist', 'lichsu') + btn('Thử giá khác', 'pri', 'pen', 'khac')),
            on: { lichsu: () => lichSu(k), khac: () => { N.root(); moGia(k, k.bao, k.thue); } }
        };
        const co = r => { k.cu = Number(r.old_price) || 0; k.ngay = r.old_date || ''; nho(Object.assign({}, k)); };
        if (!laTp(k)) {
            const o = {
                id: k.id, ten: k.name, dv: k.unit, cu: k.cu, moi: k.moi, tieuDe: k.name, nhan: `Giá báo mỗi ${dv(k)}, ${k.thue ? `đã cộng thuế ${k.thue}%` : 'đã gồm thuế'}`,
                hoi: ['pcc_check_material', { material_id: k.id, new_price: k.moi }], co: r => { co(r); o.cu = k.cu; }, chan,
                trong: 'Khai nguyên liệu vào công thức ở màn Công thức sản xuất thì máy mới tính được giá vốn.'
            };
            G.anhHuong(o);
            return;
        }
        const dau = () => G.dau(`Giá báo mỗi ${dv(k)}, chưa thuế`, k.cu, k.moi, 'Lần trước');
        G.tai({ title: k.name, dau, co, foot: () => chan.html, on: chan.on }, ['pcc_check_product', { product_id: k.id, new_price: k.moi }], () => {
            const lech = k.moi - k.cu;
            return dau() + (k.cu > 0 ? sec('So với lần nhập trước', row('Ngày nhập lần trước', ngayGio(k.ngay)) + row(`Chênh mỗi ${dv(k)}`, Math.abs(lech) < 0.005 ? 'Không đổi' : `<span class="${lech > 0 ? 'or' : 'gr'}">${lech > 0 ? 'Cao' : 'Thấp'} hơn ${G.gia(Math.abs(lech))}</span>`))
                : box('y', 'Chưa có lịch sử nhập mua sản phẩm này nên không tính được tỉ lệ biến động.'));
        });
    }

    function lichSu(k) {
        G.tai({ title: 'Lịch sử biến động giá' }, ['pcc_price_history', { type: k.type, id: k.id }], (r, L) => {
            const ds = r.items || [], cuKy = ds.some(x => !(x.old_price > 0)), nay = laTp(k) ? (ds.length ? ds[0].new_price : 0) : k.cu, p = paging(L, ds, 20, 'lần');
            return (nay > 0 ? `<section class="sec sum"><small>${e(k.name)}, giá nhập mỗi ${dv(k)}</small><b class="big money">${G.gia(nay)}</b><small>Đã gồm thuế và phí mua</small></section>` : '')
                + (ds.length ? sec(`Các lần đổi giá · ${ds.length}`, p.ds.map(x => { const gio = String(x.created_at).slice(11, 16); return line(ngayVN(x.created_at) + (gio === '00:00' ? '' : `<small>${gio}</small>`), x.old_price > 0 ? G.cuMoi(x.old_price, x.new_price) : `Giá <b>${G.gia(x.new_price)}</b>`, G.chip(x.old_price, x.new_price)); }).join('')) + p.html
                    + `<p class="hint">Mỗi dòng là một phiếu nhập có giá khác lần trước.${cuKy ? ' Dòng chỉ có một giá là số liệu cũ, không ghi giá trước đó.' : ''}</p>`
                    : empty('hist', 'Chưa có biến động nào được ghi nhận'));
        });
    }

    N.start(manDau, { an: '.ppc-modal-overlay' });
})();
