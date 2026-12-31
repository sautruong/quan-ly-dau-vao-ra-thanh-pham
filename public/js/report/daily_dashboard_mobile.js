/* =====================================================================
 *  BÁO CÁO SẢN XUẤT TRONG NGÀY — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng. Số liệu do máy chủ tính (reportModel.php, các hàm rp_dd_*), đúng những số bản máy tính đang hiện.
 *    · Khung, nút, khung trượt, lịch:        NVM      (public/js/shared/mobile_app.js)
 *    · Chữ ngày, chia sẻ ảnh, tải hỏng:      NVPhieu  (public/js/shared/mobile_receipt.js)
 *    · Tìm không dấu:                        NVDM     (public/js/admin_factory/catalog_mobile.js)
 *    · Giá vốn ảnh hưởng, nhãn tăng giảm:    NVGia    (public/js/inventory_receiving/price_impact_mobile.js)
 *    · Chụp tờ ngang:                        DD_CORE  (cuối daily_dashboard.js), đúng cách của nút "Chụp báo cáo"
 *
 *  Màn đầu → Cần để ý · Vắng hôm nay · nút ⋮ (lấy số mới, các mục cài đặt)
 *          → Sản xuất trong ngày → Một món → Giá vốn của món
 *          → Sản lượng → Từng ngày trong tháng · Hiệu quả và điều tiết → Cài đặt chỉ số
 *          → Nhập kho → Theo nhà cung cấp · Một hóa đơn nhập
 *          → Xuất kho → Phiếu xuất kho → Một phiếu xuất
 *          → Quỹ · Đặt hàng nguyên liệu → Một đơn đặt · Chi nhánh đặt hàng → Một đơn chi nhánh
 *          → Theo dõi tồn kho → Một sản phẩm, một nguyên liệu · Cài đặt theo dõi
 *          → Biến động giá nhập → Giá vốn ảnh hưởng
 *          → Gửi báo cáo: tờ gọn (dọc) hoặc tờ ngang như máy tính
 *
 *  Người chỉ xem: xem mọi số, gửi báo cáo. Máy chủ cũng chặn y như vậy.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, P = window.NVPhieu, D = window.NVDM, G = window.NVGia, C = window.DD_CORE;
    let S = window.DD2_PHONE;       // số liệu của màn đầu, xem rp_dd_phone_state
    if (!N || !P || !D || !G || !C || !S) return;

    const { e, nf, tien, pt, so, fld, ngayVN, ic, goIc, btn, mini, foot, tong, sec, row, line, chip, box, add, tabs, empty, loading, step, tick, paging } = N;
    const { thu, dm, ngayGon, luong, con, chuaTai } = P;
    const { tim } = D;
    const BASE = window.REPORT_CFG.baseUrl;

    N.icon({
        xuong: '<path d="M3 20V9.500l6 4v-4l6 4V5h3.500v15z"/><path d="M2.500 20h19"/>',
        vao: '<path d="M12 3.500v10M8 10l4 4 4-4"/><path d="M4 14v6h16v-6"/>',
        ra: '<path d="M12 14V4M8 7.500l4-4 4 4"/><path d="M4 14v6h16v-6"/>',
        vi: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M15.500 14.800h2.500"/>',
        gio: '<path d="M3 4h2.500l2.200 10.500h9.600L19.500 7H6.200"/><circle cx="9" cy="18.700" r="1.500"/><circle cx="16" cy="18.700" r="1.500"/>',
        tiem: '<path d="M4.500 11v9h15v-9"/><path d="M3 9.500L5 4h14l2 5.500a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M10 20v-5h4v5"/>',
        pinn: '<rect x="3" y="7.500" width="15.500" height="9" rx="2"/><path d="M21.500 11v2M6.500 10.800v2.400M9.800 10.800v2.400"/>',
        gia: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
        gui: '<path d="M20.5 3.5L3 10.5l6.5 3 3 6.5z"/><path d="M20.5 3.5l-11 10"/>',
        binh: '<path d="M10 3.5v6L5 18a1.7 1.7 0 0 0 1.5 2.5h11A1.7 1.7 0 0 0 19 18l-5-8.500v-6"/><path d="M8.500 3.500h7M7.500 15h9"/>'
    });

    N.css(`.os{display:grid;grid-template-columns:1fr 1fr;gap:8px}.os button{min-width:0;background:var(--the);border:1px solid var(--vien);border-radius:12px;padding:10px 11px 11px;display:flex;flex-direction:column}.os button:active,.nutsec:active{background:var(--xam)}.od{display:flex;align-items:center;gap:8px;width:100%;font-size:13px;font-weight:600;color:var(--chu2);line-height:1.25;min-height:32px}.od em{flex:1;font-style:normal;min-width:0;text-wrap:balance}.od .mi{width:30px;height:30px;border-radius:8px}.os b{margin-top:9px;font-size:22px;font-weight:800;line-height:1.15;white-space:nowrap}.os b i{font-style:normal;font-size:14px;font-weight:600;color:var(--chu3)}.os small{margin-top:3px;line-height:1.35}
.xt{flex:none;padding:13px 2px 13px 14px;margin:-13px 0;color:var(--lachu);font-weight:700;font-size:13.5px}.xx{width:44px;height:44px;margin:-6px -10px -6px -6px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--mo)}.m2{display:flex;align-items:center;gap:10px;min-height:40px;padding:6px 2px;border-bottom:1px solid var(--vien);font-size:14.5px}.m2 span{flex:1;min-width:0;overflow-wrap:anywhere}.m2 b{font-size:16px}.m2.cg2{color:var(--chu3);font-size:13.5px}.m2.cg2 b{color:var(--chu)}
.canh{background:var(--ny);border-color:var(--y2)}.canh .nl{min-height:54px;color:var(--nychu)}.canh .mt small{color:var(--nychu)}.canh button.nl:active{background:var(--y1)}.nr.nr15 b{font-size:15px}.nr.nr18 b{font-size:18px}.nr.rb{min-width:58px}.nr.rb2{min-width:74px}.ft b:not(.money){color:var(--chu)}.cong{color:var(--lachu)}.mt>.chip{margin-top:6px}.mt small,.hint,.ct1,.empty small{text-wrap:pretty}.gon{white-space:nowrap}.sp .two span b{font-size:16px;font-weight:700}
.dsc{padding:11px 2px 0}.dsc b{display:block;font-size:24px;font-weight:800;line-height:1.2}.bd{position:relative;height:150px;margin:18px 4px 34px 42px}.bd>i{position:absolute;left:0;right:0;height:1px;background:var(--vien)}.bd>i em{position:absolute;right:100%;margin-right:8px;top:-8px;font-style:normal;font-size:11.5px;line-height:16px;color:var(--chu3)}.bc{position:absolute;inset:0;display:flex}.bc button{flex:1;min-width:0;position:relative;display:flex;align-items:flex-end;justify-content:center}.bc u{display:block;width:20px;max-width:74%;min-height:2px;border-radius:4px 4px 0 0;background:var(--lachu);opacity:.4}.bc .on u{opacity:1}.bc em{position:absolute;top:100%;left:0;right:0;padding-top:7px;text-align:center;font-style:normal;font-size:12px;color:var(--chu3)}.bc .on em{font-weight:700;color:var(--chu)}.nho1{padding:0 2px 11px;font-size:12.5px;color:var(--chu3);text-align:center}
.pin,.th1{display:block;height:8px;border-radius:99px;overflow:hidden;margin-top:8px;background:var(--g1)}.pin i,.th1 i{display:block;height:100%;border-radius:99px;background:var(--xanh)}.pin.y{background:var(--y1)}.pin.y i{background:#C77700}.pin.r{background:var(--r1)}.pin.r i{background:var(--do)}.th1{height:6px;background:var(--xam)}.nutsec{display:block}.nutsec>.muc{display:block;padding:9px 2px 12px;font-size:13.5px}.nutsec>.muc small{display:block;margin-top:8px;line-height:1.45;font-size:13px;overflow-wrap:anywhere}
.co-tw main{padding-top:0;scroll-padding-top:76px}.tw{position:sticky;top:0;z-index:2;align-self:stretch;margin:0 calc(50% - 50vw);padding:8px calc(50vw - 50%);background:var(--the);border-bottom:1px solid var(--vien)}.tw .pg{padding:0}.tw .pg .giua{flex:1;width:auto;border:0;background:none;gap:7px;font-size:15px;font-weight:700}.kh{display:flex;gap:8px}.kh button{flex:1;min-width:0;height:44px;display:flex;align-items:center;gap:7px;padding:0 11px;border:1px solid var(--vien2);border-radius:10px;background:var(--o);font-weight:600}.kh span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.seg{display:flex;padding:3px;border-radius:11px;background:var(--g1)}.sec>.seg{margin-top:12px}.seg button{flex:1;min-width:0;height:44px;border-radius:9px;text-align:center;font-weight:600;color:var(--chu2);white-space:nowrap}.seg .on{background:var(--the);color:var(--lachu);font-weight:700;box-shadow:0 1px 2px rgba(0,0,0,.18)}.qk.bon{gap:6px;padding:11px 0;border-bottom:1px solid var(--vien)}.qk.bon button{min-width:0;padding:0;font-size:12.5px}
.diem{display:flex;align-items:baseline;gap:5px;padding:11px 2px 2px}.diem b{font-size:32px;font-weight:800;line-height:1.1}.diem b.chu1{font-size:24px}.diem i{font-style:normal;color:var(--chu3);font-weight:600}.ct1{padding:10px 2px 12px;font-size:13px;line-height:1.5;color:var(--chu2)}
.on1{flex:none}.on1 .fld{width:96px;margin:0;font-weight:700;font-size:16px}.on1.to1 .fld{width:142px}.on1:not(.to1) .fld{color:var(--chu)}.on1.dx .fld{border-color:var(--xanh);background:var(--moi)}.on1 .fld::placeholder{font-size:13.5px}.lon1 .fld{width:100%;height:58px;margin:2px 0 6px;border-color:var(--xanh);background:var(--the);font-size:24px;font-weight:800}
.anhs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 0}.anhs button{height:112px;border-radius:10px;overflow:hidden;background:var(--xam);color:var(--mo);display:flex;align-items:center;justify-content:center}.anhs img{width:100%;height:100%;object-fit:cover;display:block}.anh1{display:block;width:100%;background:#fff;border:1px solid var(--vien2)}`);

    /* ---------- Số ---------- */
    const cong = (ds, k) => ds.reduce((a, x) => a + (Number(x[k]) || 0), 0);
    /** Số gọn ở ô số liệu: 486,4 tr. Dưới một triệu thì viết đủ. */
    const tr = n => (Math.abs(n) < 1e6 ? tien(n) : nf(n / 1e6, 1) + '&nbsp;tr');
    /** Lượng cần cho một món: dưới 0,1 kg thì đổi ra gam. */
    const can = (n, dv) => (/^kg$/i.test(dv.trim()) && n > 0 && n < 0.1 ? luong(n * 1000, 'g') : luong(n, dv));
    const soChu = s => e(s).replace(/^-?\d+(\.\d+)?/, n => nf(n));             // máy chủ trả "1910 gói"
    const ke = (ds, n, them) => ds.slice(0, n).join(', ') + (ds.length > n ? ` và ${ds.length - n} ${them}` : '');

    /* ---------- Ngày: 'hôm nay' là ngày của máy chủ ---------- */
    const hom = () => S.now.slice(0, 10), thangNay = () => S.now.slice(0, 7);
    const soNgay = k => Date.parse(k.slice(0, 10) + 'T00:00:00Z') / 864e5;
    const cachNgay = (k, n) => new Date((soNgay(k) + n) * 864e5).toISOString().slice(0, 10);
    const tenNgay = k => `${k === hom() ? 'Hôm nay' : thu(k)}, ${ngayGon(k)}`;
    const lau = n => (n < 1 ? 'Hôm nay' : n === 1 ? 'Hôm qua' : n + ' ngày trước');
    const soThang = ym => Number(ym.slice(5, 7)), tenThang = ym => `Tháng ${soThang(ym)}/${ym.slice(0, 4)}`;
    /** '2026-12-29 14:00:00' → "35 phút trước" · "3 giờ trước" · "Hôm qua" */
    function truoc(luc) {
        const n = soNgay(hom()) - soNgay(luc), phut = Math.round((Date.parse(S.now.replace(' ', 'T')) - Date.parse(luc.slice(0, 16).replace(' ', 'T'))) / 6e4);
        return n > 0 ? lau(n) : phut < 1 ? 'Vừa xong' : phut < 60 ? `${phut} phút trước` : `${Math.floor(phut / 60)} giờ trước`;
    }
    /** Cả tháng cách tháng này n tháng. */
    const cuaThang = n => { const [y, m] = hom().split('-').map(Number), k = (t, d) => new Date(Date.UTC(y, m - 1 + t, d)).toISOString().slice(0, 10); return { from: k(n, 1), to: k(n + 1, 0) }; };
    const KY = {
        nay: ['Tháng này', () => cuaThang(0)], truoc: ['Tháng trước', () => cuaThang(-1)], nam: ['Từ đầu năm', () => ({ from: hom().slice(0, 4) + '-01-01', to: hom() })],
        het: ['Tất cả', () => ({ from: '', to: '' })]
    };

    /* ---------- Mảnh nhỏ ---------- */
    const xt = (t, viec, id) => `<button type="button" class="xt" data-do="${viec}"${id === undefined ? '' : ` data-id="${id}"`}>${t} ›</button>`;
    const nr = (t, phu, c) => `<span class="nr ${c || 'nr15'}"><b>${t}</b>${phu ? `<small>${phu}</small>` : ''}</span>`;
    const so2 = (ten, n) => `<div class="m2"><span>${e(ten)}</span><b>${nf(n)}</b></div>`;
    /** Hàng nút chọn một trong vài. ds = [[mã, chữ]…] */
    const hangNut = (cls, ds, on, viec) => `<div class="${cls}">${ds.map(([id, t]) => `<button type="button"${id === on ? ' class="on" aria-pressed="true"' : ''} data-do="${viec}" data-id="${id}">${t}</button>`).join('')}</div>`;
    const seg = (ds, on, viec) => hangNut('seg', ds, on, viec), thanh = ruot => `<div class="tw">${ruot}</div>`;
    /** Ô số liệu: biểu tượng, tên, số to, dòng nhỏ; bấm để mở màn đó. */
    const o1 = (i, c, t, n, phu, viec) => `<button type="button" data-do="${viec}"><span class="od"><span class="mi ${c}">${ic(i, 18)}</span><em>${t}</em>${ic('go', 17, 'var(--mo)')}</span><b>${n}</b><small>${phu}</small></button>`;
    const os = (...ds) => `<div class="os">${ds.join('')}</div>`;
    const pin = (p, muc) => `<span class="pin ${muc}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`;
    const khongThay = kw => empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`);
    /** Biên độ: dưới 15% đỏ, dưới 25% vàng, trên 100% xanh, còn lại không tô (như rp_dd_margin_dot_class). */
    const bien = m => (!(m.value > 0) ? chip('Chưa có giá bán', 'y') : m.margin === null ? chip('Chưa có giá vốn', 'y')
        : m.margin < 0.25 || m.margin > 1 ? chip('Biên độ ' + pt(m.margin), m.margin < 0.15 ? 'r' : m.margin < 0.25 ? 'y' : 'g') : '');

    /** Mốc tròn của trục, vạch trên cùng không thấp hơn cột cao nhất. */
    function moc(dinh) {
        if (!(dinh > 0)) return [0, 1];
        const p = Math.pow(10, Math.floor(Math.log10(dinh / 3))), b = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => dinh / k <= 4);
        return Array.from({ length: Math.ceil(dinh / b - 1e-9) + 1 }, (x, i) => i * b);
    }
    /** Biểu đồ cột theo tháng: một màu, tháng đang xem đậm, số của tháng đó viết phía trên. ds = [{ ym, value }] · chia: 1e6 thì trục ghi triệu đồng. */
    function cot(ds, on, chu, chia) {
        const m = moc(Math.max(...ds.map(x => x.value)) / chia), tren = m[m.length - 1], x = ds[on];
        return `<div class="dsc"><small>${tenThang(x.ym)}${x.ym === thangNay() ? ', tới hôm nay' : ''}</small><b>${chu(x.value)}</b></div><div class="bd">${m.map(v => `<i style="bottom:${v / tren * 100}%"><em>${nf(v)}</em></i>`).join('')}<div class="bc">${ds.map((t, i) =>
            `<button type="button"${i === on ? ' class="on" aria-pressed="true"' : ''} data-do="cot" data-id="${i}" aria-label="${tenThang(t.ym)}: ${chu(t.value)}"><u style="height:${t.value / chia / tren * 100}%"></u><em>T${soThang(t.ym)}</em></button>`).join('')}</div></div>`;
    }

    /* ---------- Máy chủ ---------- */
    const hoi = (viec, d) => N.post(BASE + viec, d).then(r => { if (!r || !(r.success || r.ok)) throw new Error((r && r.message) || 'Chưa lấy được số liệu. Thử lại.'); return r; });
    let daGhi = false;              // đã đổi cài đặt: kéo rộng ra khổ máy tính thì phải tải lại trang
    const ghi = (viec, d) => hoi(viec, d).then(r => { daGhi = true; return r; });
    const ngayCo = new Map();       // ngày → câu trả lời của daily_dashboard_production_full
    const napMoi = () => hoi('daily_dashboard_data').then(r => { S = r.data; ngayCo.clear(); N.refresh(); });
    /** Lấy lại số của màn đầu rồi mọi màn đang mở. Màn đang nhập dở giữ nguyên. */
    const lamLai = () => napMoi().then(() => { N.layers.forEach(L => { if (L.o.moiLai) L.o.moiLai(); }); });

    /** Mở một màn lấy số từ máy chủ. Thêm vào một màn của khung: nap() → Promise<số liệu> · dau(số liệu | null) phần hiện ngay · ve(số liệu, L) phần chờ số liệu · nut(số liệu) chân màn. */
    function moTai(o) {
        let d = null, hong = false, lan = 0;
        const nap = () => {
            const n = ++lan;
            hong = false;
            o.nap().then(r => { if (n === lan) d = r; }, err => { if (n === lan && con(L)) { hong = !d; N.fail(err); } }).then(() => { if (con(L)) L.refresh(); });
        };
        const L = N.open(Object.assign({ live: true }, o, {
            body: l => (o.dau ? o.dau(d) : '') + (d ? o.ve(d, l) : hong ? chuaTai('Chưa tải được') : loading()),
            foot: () => (o.nut && d ? o.nut(d) : ''),
            on: Object.assign({ lai: () => { nap(); L.refresh(); } }, o.on),
            moiLai: nap
        }));
        nap();
        return L;
    }
    /** Danh sách máy chủ trả từng trang. hoiGi() → [lệnh, tham số] · moi: số dòng một trang. Câu trả lời của lần hỏi trước về trễ thì bỏ. */
    function tungTrang(hoiGi, moi, donVi) {
        let hong = false, lan = 0;
        const x = {
            d: null,
            tai(L, trang, ngam) {
                const n = ++lan, [viec, q] = hoiGi();
                hong = false;
                if (!ngam) { x.d = null; L.refresh(); }
                hoi(viec, Object.assign({ page: trang, per_page: moi }, q)).then(r => {
                    if (n !== lan || !con(L)) return;
                    x.d = r.data;
                    L.page = trang;
                    L.refresh();
                    if (!ngam) L.$('main').scrollTop = 0;
                }, err => { if (n === lan && con(L)) { hong = !x.d; N.fail(err); L.refresh(); } });
            },
            ve: (L, f) => (x.d ? f(x.d) + paging(L, new Array(x.d.total), moi, donVi).html : hong ? chuaTai('Chưa tải được') : loading()),
            on: { _trang: (n, L) => { x.tai(L, L.page + Number(n)); }, lai: (id, L) => { x.tai(L, L.page || 1); } }
        };
        return x;
    }

    /* ---------- Sang màn khác rồi bấm Quay lại: mở đúng chỗ vừa đứng ---------- */
    const NHO = 'dd_cho_vua_dung';
    function sang(url, cho) {
        try { sessionStorage.setItem(NHO, JSON.stringify(cho)); } catch (err) { /* máy không cho cất: quay lại thì về màn đầu */ }
        N.di(url);
    }
    function veCho() {
        let c = null;
        try { c = JSON.parse(sessionStorage.getItem(NHO)); sessionStorage.removeItem(NHO); } catch (err) { /* như trên */ }
        if (!c || !N.onPhone()) return;
        if (c.ton) { const m = theoTon().find(x => x.kind === c.ton && x.id === c.id); moTonKho(); if (m) moTon(m); }
        if (c.don) { const o = S.branch.find(x => x.id === c.don); moChiNhanh(); if (o) moDonCn(o); }
    }

    /* =================================================================
     *  MÀN ĐẦU, CẦN ĐỂ Ý, VẮNG, NÚT ⋮
     * ================================================================= */
    const choVe = () => S.orders.filter(o => !o.received);
    /** Hàng đang theo dõi, sắp hết đứng trước. ngay: còn đủ dùng mấy ngày. */
    const theoTon = kind => (kind ? [kind] : ['product', 'material']).reduce((a, k) => a.concat((k === 'product' ? S.watch.products : S.watch.materials)
        .map(m => Object.assign({ kind: k, ngay: m.avg_day > 0 ? Math.floor(m.stock / m.avg_day + 1e-6) : 0, muc: { warn: 'y', low: 'r' }[m.level] || '' }, m)).sort((x, y) => x.percent - y.percent)), []);
    const conLai = m => (m.stock > 0 ? `Còn ${luong(m.stock, m.unit)}, ${m.ngay < 1 ? 'chưa đủ một ngày' : m.ngay > 365 ? 'đủ hơn một năm' : `đủ khoảng ${m.ngay} ngày`}` : 'Trong kho đã hết');
    const tenCn = o => e([o.sub, o.name].filter(Boolean).join(', '));

    /** Những chỗ máy tính đang tô đỏ, tô vàng, gom lại: { gap: [đỏ], xem: [vàng] }, mỗi việc { t, s, mo() }. */
    function canXem() {
        const gap = [], xem = [], them = (ds, t, s, mo) => { ds.push({ t, s, mo }); };
        S.day.rows.forEach(m => {
            const ten = e(m.raw_name), mo = () => moMon(m, hom());
            if (!(m.value > 0)) them(xem, ten + ' chưa có giá bán', 'Nên chưa tính được biên độ', mo);
            else if (m.margin !== null && m.margin < 0.15) them(gap, ten + (m.margin < 0 ? ' bán dưới giá vốn' : ' lãi thấp'), `Biên độ ${pt(m.margin)}, dưới mốc 15%`, mo);
        });
        const ton = theoTon(), nua = ton.filter(m => m.muc === 'y'), thieu = S.branch.filter(o => o.percent < 90);
        ton.filter(m => m.muc === 'r').forEach(m => them(gap, e(m.name) + (m.stock > 0 ? ' sắp hết' : ' đã hết'), conLai(m), () => moTon(m)));
        if (thieu.length) them(gap, `${thieu.length} đơn chi nhánh chưa đủ hàng`, ke(thieu.map(o => `${e(o.sub || o.name)} có ${nf(o.percent)}%`), 3, 'đơn khác'), () => moChiNhanh());
        choVe().filter(o => o.days_old >= 27).forEach(o => them(o.days_old >= 29 ? gap : xem, `${e(o.supplier_name)} ${o.days_old} ngày chưa về`, `Đơn ${dm(o.created_at)}, ${tien(o.expected_value)}`, () => moDonDat(o)));
        if (S.rises.count) them(xem, `${S.rises.count} món tăng giá nhập`, `Trong 7 ngày qua, nhiều nhất ${e(S.rises.top)}`, () => moGia());
        if (nua.length) them(xem, `${nua.length} món còn dưới nửa mức cần có`, ke(nua.map(m => e(m.name)), 3, 'món khác'), () => moTonKho());
        return { gap, xem };
    }

    function khoiSx() {
        const x = S.day.rows, c = S.day.last;
        return sec('Sản xuất hôm nay', x.length ? x.slice(0, 6).map(m => so2(m.raw_name, m.quantity)).join('') + (x.length > 6 ? `<div class="m2 cg2"><span>Còn ${x.length - 6} món nữa</span></div>` : '')
            + `<div class="m2 cg2"><span>Cộng ${x.length} món, vốn ${tien(cong(x, 'cost'))}</span><b>${nf(cong(x, 'quantity'))}</b></div>`
            : line('Chưa ghi món nào', c ? `Ngày gần nhất ${ngayGon(c.date)}: ${c.rows.length} món, ${nf(cong(c.rows, 'quantity'))} sản phẩm` : ''), xt('Chi tiết', 'ngay'));
    }

    const manDau = {
        title: 'Báo cáo sản xuất', live: true,
        body: () => {
            const v = S.absent, { gap, xem } = canXem(), viec = gap.length + xem.length, t = soThang(thangNay()), cho = choVe(), f = S.fund, x = S.exports, sap = theoTon().filter(m => m.muc === 'r').length;
            return sec('', line(`${thu(hom())}, ${ngayVN(hom())}`, v.length ? `Vắng ${v.length} người: ${ke(v.map(p => e(p.full_name.trim().split(/\s+/).pop())), 4, 'người khác')}` : 'Chưa ghi ai vắng', v.length ? goIc : '', { i: 'cal', do: v.length ? 'vang' : '' }))
                + (viec ? `<section class="sec canh">${line(`${viec} việc cần để ý`, gap.length ? `${gap.length} việc nên xử lý ngay` : 'Không có việc gấp', ic('go', 18), { i: 'warn', ic: 'var(--cham)', do: 'can' })}</section>`
                    : sec('', line('Không có chỗ nào cần để ý', '', '', { i: 'ok' })))
                + khoiSx()
                + os(o1('chart', 'cg', 'Sản lượng tháng ' + t, nf(S.output.current), `Hiệu quả ${nf(S.output.efficiency.value)}/10`, 'sanluong'),
                    o1('ra', 'cb', 'Xuất kho tháng ' + t, tr(x.summary.value), `${nf(x.summary.count)} phiếu, hôm nay ${x.today_by_customer.length ? tr(cong(x.today_by_customer, 'value')) : 'chưa xuất'}`, 'xuat'),
                    o1('vao', 'co', 'Nhập kho tháng ' + t, tr(S.imports.inventory_value), nf(S.imports.count) + ' hóa đơn', 'nhap'),
                    o1('vi', 'cg', 'Quỹ', tr(f.balance), !f.today_count ? 'Hôm nay chưa thu chi' : `Hôm nay ${f.today < 0 ? 'giảm' : 'tăng'} ${tr(Math.abs(f.today))}`, 'quy'),
                    o1('gio', 'co', 'Đặt hàng nguyên liệu', cho.length + ' đơn', cho.length ? `Chưa về, ${tr(cong(cho, 'expected_value'))}` : 'Không có đơn chờ về', 'dat'),
                    o1('tiem', 'cb', 'Chi nhánh đặt hàng', S.branch.length + ' đơn', S.branch.length ? `Chưa bốc, ${tr(cong(S.branch, 'value'))}` : 'Không có đơn chờ bốc', 'chinhanh'),
                    o1('pinn', 'co', 'Theo dõi tồn kho', sap + ' món', 'Sắp hết', 'ton'), o1('gia', 'cb', 'Biến động giá nhập', S.rises.count + ' món', 'Tăng giá 7 ngày qua', 'gia'));
        },
        foot: () => foot(btn('Gửi báo cáo', 'pri', 'gui', 'gui')),
        more: () => { baCham(); },
        on: {
            vang: () => { moVang(); }, can: () => { moCan(); }, ngay: () => { moNgay(); }, sanluong: () => { moSanLuong(); }, xuat: () => { moXuat(); }, nhap: () => { moNhap(); }, quy: () => { moQuy(); },
            dat: () => { moDatHang(); }, chinhanh: () => { moChiNhanh(); }, ton: () => { moTonKho(); }, gia: () => { moGia(); }, gui: () => { moGui(); }
        }
    };

    function moCan() {
        const ve = (ds, dau, mau) => ds.map((v, i) => line(v.t, v.s, goIc, { i: 'warn', ic: `var(--${mau})`, do: 'mo', id: dau + i })).join('');
        N.open({
            title: 'Cần để ý', live: true,
            body: () => {
                const { gap, xem } = canXem();
                return (gap.length ? sec(`Nên xử lý ngay · ${gap.length}`, ve(gap, 0, 'dochu')) : '') + (xem.length ? sec(`Nên xem · ${xem.length}`, ve(xem, gap.length, 'cham')) : '')
                    + (gap.length + xem.length ? '<p class="hint">Mốc lấy y như chỗ tô đỏ, tô vàng trên bản máy tính. Bấm một dòng để mở đúng chỗ đó.</p>' : empty('ok', 'Không có chỗ nào cần để ý'));
            },
            on: { mo: i => { const { gap, xem } = canXem(); gap.concat(xem)[i].mo(); } }
        });
    }
    function moVang() {
        const lyDo = p => (['Nghỉ', 'Nửa công'].includes(p.reason) ? 'Không ghi lý do' : e(p.reason));      // không ghi lý do thì máy chủ trả tên loại vắng
        N.sheet({
            title: 'Vắng hôm nay · ' + S.absent.length,
            body: () => S.absent.map(p => line(e(p.full_name), lyDo(p), p.mark === 'half' ? chip('Nửa ngày', 'y') : chip('Nghỉ', 'r'), { i: 'user' })).join('') + `<p class="hint">Lấy từ Bảng chấm công ngày ${ngayVN(hom())}.</p>`,
            foot: () => btn('Đóng', 'out', '', '_dong')
        });
    }
    async function baCham() {
        const sua = [{ id: 'chiso', i: 'gear', t: 'Cài đặt chỉ số', s: 'Mức tối đa một công, hàng chủ lực' }, { id: 'tam', i: 'pen', t: 'Nhập số tạm theo tháng', s: 'Sản lượng, doanh thu của tháng cũ' },
            { id: 'ton', i: 'pinn', t: 'Cài đặt theo dõi tồn kho', s: 'Đủ hàng cho mấy tuần, món đang ẩn' }, { id: 'quy', i: 'vi', t: 'Cập nhật tồn đầu quỹ' }];
        const k = await N.options({ title: 'Báo cáo sản xuất', items: [{ id: 'moi', i: 'xoay', t: 'Lấy số mới nhất', s: `Đang xem số lúc ${S.now.slice(11)}` }].concat(S.edit ? sua : []) });
        if (k === 'moi') { N.toast('Đang lấy số mới…'); lamLai().then(() => { N.toast(`Đã lấy số mới, lúc ${S.now.slice(11)}.`); }, N.fail); }
        if (k === 'chiso') moCaiDat();
        if (k === 'tam') moSoTam();
        if (k === 'ton') moCaiTon();
        if (k === 'quy') moTonDau();
    }

    /* =================================================================
     *  SẢN XUẤT TRONG NGÀY
     * ================================================================= */
    /** Một dòng m = { product_id, raw_name, unit, quantity, cost, value, margin }. */
    const dongSx = (m, i) => { const n = bien(m); return line(e(m.raw_name), (m.cost > 0 ? `Vốn ${tien(m.cost)}` : 'Chưa có giá vốn') + (n ? '' : `, biên độ ${pt(m.margin)}`), nr(nf(m.quantity), '', 'nr18') + goIc, { them: n, do: 'mon', id: i }); };

    function moNgay() {
        let ngay = hom(), hong = false, lan = 0;
        const lay = () => (ngay === hom() ? S.day : ngayCo.get(ngay));
        const nap = () => {
            const k = ngay, n = ++lan;
            hong = false;
            if (lay()) return;
            hoi('daily_dashboard_production_full', { date: k }).then(r => { ngayCo.set(k, r); }, err => { if (n === lan && con(L)) { hong = true; N.fail(err); } }).then(() => { if (n === lan && con(L)) L.refresh(); });
        };
        const doi = k => { ngay = k; nap(); L.refresh(); L.$('main').scrollTop = 0; };
        const L = N.open({
            title: 'Sản xuất trong ngày', live: true, cls: 'co-tw', moiLai: nap,
            body: () => {
                const d = lay(), nay = ngay === hom(), nut = (i, n, t, off) => `<button type="button" data-do="nhay" data-id="${n}" aria-label="${t}"${off ? ' disabled' : ''}>${ic(i)}</button>`;
                const dau = thanh(`<div class="pg">${nut('back', -1, 'Ngày trước')}<button type="button" class="giua" data-do="lich">${ic('cal', 19, 'var(--lachu)')}${nay ? 'Hôm nay' : thu(ngay)}, ${ngayVN(ngay)}</button>${nut('go', 1, 'Ngày sau', nay)}</div>`);
                if (!d) return dau + (hong ? chuaTai('Chưa tải được ngày này') : loading());
                const x = d.rows, c = d.last;
                if (!x.length) {
                    return dau + sec('', empty('xuong', nay ? 'Hôm nay chưa ghi món nào' : 'Ngày này không ghi món nào', nay ? 'Ghi giá vốn sản xuất xong là số hiện ở đây ngay.' : ''))
                        + (c ? sec(`Ngày gần nhất, ${ngayGon(c.date)}`, c.rows.slice(0, 3).map(m => so2(m.name, m.quantity)).join('') + (c.rows.length > 3 ? `<div class="m2 cg2"><span>Còn ${c.rows.length - 3} món nữa</span></div>` : ''), xt('Xem cả ngày', 'gan')) : '');
                }
                return dau + `<section class="sec sp"><div class="sph"><span>${x.length} món</span><b style="font-size:20px">${nf(cong(x, 'quantity'))} sản phẩm</b></div><div class="two"><span><small>Giá vốn</small><b>${tien(cong(x, 'cost'))}</b></span><span><small>Giá trị theo giá bán</small><b>${tien(cong(x, 'value'))}</b></span></div></section>`
                    + sec('Sản phẩm', x.map(dongSx).join('')) + '<p class="hint">Biên độ = (giá trị − giá vốn) ÷ giá vốn. Dưới 15% tô đỏ, dưới 25% tô vàng, trên 100% tô xanh.</p>';
            },
            on: {
                nhay: n => { doi(cachNgay(ngay, Number(n))); },
                lich: async () => { const r = await N.pickDate({ title: 'Xem ngày nào?', value: ngay, max: hom(), now: true }); if (r && r.date !== ngay) doi(r.date); },
                gan: () => { doi(lay().last.date); },
                mon: i => { moMon(lay().rows[i], ngay); },
                lai: () => { nap(); L.refresh(); }
            }
        });
        nap();
    }

    function moMon(m, k) {
        const moi = n => (m.quantity > 0 ? `<small>${G.gia(n / m.quantity)} mỗi ${e(m.unit) || 'đơn vị'}</small>` : '');
        const dong = (t, n, goi) => row(t, soChu(n) + (goi && goi !== n ? `<small>${soChu(goi)}</small>` : ''));
        moTai({
            title: m.raw_name,
            nap: () => hoi('daily_dashboard_product_detail', { product_id: m.product_id, date: k }).then(r => r.data),
            dau: () => `<section class="sec sum"><small>${k === hom() ? 'Sản xuất hôm nay' : 'Sản xuất ' + thu(k)}, ${ngayVN(k)}</small><b class="big">${luong(m.quantity, m.unit)}</b></section>`
                + sec('Vốn và giá trị', row('Giá vốn sản xuất', m.cost > 0 ? tien(m.cost) + moi(m.cost) : 'Chưa có', { i: 'go', do: 'von' }) + row('Giá trị', m.value > 0 ? tien(m.value) + moi(m.value) : 'Chưa có giá bán')
                    + row('Biên độ', m.value > 0 && m.margin !== null ? pt(m.margin) : '—')),
            ve: d => sec('Tồn kho và sức bán', dong('Đang có trong kho', d.stock_text_raw, d.stock_text) + dong('Xuất 1 tháng qua', d.issue_1m, d.issue_1m_pack) + dong('Xuất 3 tháng qua', d.issue_3m, d.issue_3m_pack) + dong('Xuất 6 tháng qua', d.issue_6m, d.issue_6m_pack)),
            on: { von: () => { moVon(m, k); } }
        });
    }
    function moVon(m, k) {
        moTai({
            title: 'Giá vốn sản xuất',
            nap: () => hoi('daily_dashboard_product_cost_breakdown', { product_id: m.product_id, date: k }).then(r => r.data),
            dau: () => `<section class="sec sum"><small>${e(m.raw_name)}, ${luong(m.quantity, m.unit)}</small><b class="big money">${tien(m.cost)}</b>${m.quantity > 0 ? `<small>${G.gia(m.cost / m.quantity)} mỗi ${e(m.unit) || 'đơn vị'}</small>` : ''}</section>`,
            ve: d => {
                const nl = d.materials.filter(x => x.material_id), sx = d.materials.filter(x => !x.material_id), dong = x => line(e(x.name), `${luong(x.quantity, x.unit || m.unit)} × ${G.gia(x.unit_price)}`, nr(tien(x.amount)));
                return (nl.length ? sec(`Nguyên vật liệu · ${nl.length}`, nl.map(dong).join('')) : sec('', empty('box', 'Chưa ghi nguyên vật liệu nào'))) + (sx.length ? sec('', sx.map(dong).join('')) : '')
                    + '<p class="hint">Một nguyên vật liệu lấy từ nhiều lần nhập thì đơn giá ở đây là giá bình quân.</p>';
            }
        });
    }

    /* =================================================================
     *  SẢN LƯỢNG, HIỆU QUẢ, ĐIỀU TIẾT, SỐ TẠM
     * ================================================================= */
    function moSanLuong() {
        let on = '';        // tháng đang xem, '' = tháng này
        N.open({
            title: 'Sản lượng', live: true,
            body: () => {
                const x = S.output, h = x.efficiency, t = x.regulation, ds = x.months.concat({ ym: thangNay(), value: x.current }), tam = new Set(x.override_months.filter(m => m.has_override).map(m => m.ym));
                return sec('Sản phẩm làm ra mỗi tháng', cot(ds, Math.max(ds.findIndex(m => m.ym === (on || thangNay())), 0), v => nf(v) + ' sản phẩm', 1) + '<p class="nho1">Chạm vào cột để xem tháng đó</p>')
                    + os(o1('user', 'cg', 'Hiệu quả', `${nf(h.value)}<i>/10</i>`, `${nf(h.avg_per_cong)} sản phẩm mỗi công`, 'chiso'), o1('swap', 'cb', 'Điều tiết', e(t.label), t.export_qty > 0 ? `Làm ra ${pt(t.output / t.export_qty)} lượng xuất` : 'Chưa xuất kho', 'chiso'))
                    + sec('Từng tháng', ds.slice().reverse().map((m, i) => line(tenThang(m.ym), i ? '' : 'Tới hôm nay', (tam.has(m.ym) ? chip('Số tạm', 'y') : '') + nr(nf(m.value)))).join(''));
            },
            foot: () => foot(btn(`Xem từng ngày của tháng ${soThang(thangNay())}`, 'pri', 'cal', 'ngay')),
            on: { cot: (i, L) => { on = S.output.months.concat({ ym: '' })[i].ym; L.refresh(); }, chiso: () => { moChiSo(); }, ngay: () => { moTungNgay(); } }
        });
    }

    function moTungNgay() {
        let kw = '', k = null;
        const loc = d => (k ? d.rows.filter(r => k.co(`${r.common_name} ${r.product_name}`)) : d.rows);
        const L = moTai({
            title: `Sản lượng tháng ${soThang(thangNay())}`,
            search: { ph: 'Tìm sản phẩm', input: v => { kw = v; k = v ? tim(v) : null; L.refresh(); L.$('main').scrollTop = 0; } },
            nap: () => hoi('daily_dashboard_output_full', { all: 1 }).then(r => r.data),
            ve: (d, l) => {
                const theo = new Map(), viet = k ? k.to : e;
                loc(d).forEach(r => { theo.set(r.date_iso, (theo.get(r.date_iso) || []).concat(r)); });
                if (!theo.size) return k ? khongThay(kw) : empty('xuong', 'Tháng này chưa ghi món nào');
                const p = paging(l, [...theo], 5, 'ngày');
                return p.ds.map(([n, x]) => sec(tenNgay(n), x.map(r => line(viet(r.common_name || r.product_name), `Vốn ${tien(r.cost)}<br>${r.value > 0 ? `Giá trị ${tien(r.value)}` : 'Chưa có giá bán'}`, nr(nf(r.quantity)))).join(''), `<b>${nf(cong(x, 'quantity'))}</b>`)).join('') + p.html;
            },
            nut: d => { const x = loc(d); return x.length ? foot('', `<div class="ft2">Vốn ${tien(cong(x, 'cost'))}, giá trị ${tien(cong(x, 'value'))}</div><div class="ft"><span>${k ? 'Các dòng tìm thấy' : `Cả tháng ${soThang(thangNay())}`}</span><b>${nf(cong(x, 'quantity'))} sản phẩm</b></div>`) : ''; }
        });
    }

    const KYTINH = [['month', 'Tháng này'], ['30', '30 ngày'], ['60', '60 ngày'], ['90', '90 ngày']];
    function moChiSo() {
        /** Người được sửa: đổi kỳ là đổi cho mọi người. Người chỉ xem: chỉ xem thử, tải lại trang là về kỳ chung. */
        const doiKy = (khoi, viec) => k => (S.output[khoi].period === k ? null : (S.edit ? ghi : hoi)(viec, { period: k, save: S.edit ? 1 : 0 }).then(r => { S.output[khoi] = r.data; N.refresh(); }));
        N.open({
            title: 'Hiệu quả và điều tiết', live: true,
            more: S.edit ? async () => {
                const k = await N.options({ title: 'Hiệu quả và điều tiết', items: [{ id: 'chiso', i: 'gear', t: 'Cài đặt chỉ số', s: 'Mức tối đa một công, hàng chủ lực' }, { id: 'tam', i: 'pen', t: 'Nhập số tạm theo tháng', s: 'Sản lượng, doanh thu của tháng cũ' }] });
                if (k === 'chiso') moCaiDat();
                if (k === 'tam') moSoTam();
            } : null,
            body: () => {
                const h = S.output.efficiency, t = S.output.regulation;
                return sec('Hiệu quả', `<div class="diem"><b>${nf(h.value)}</b><i>/ 10</i></div>${hangNut('qk bon', KYTINH, h.period, 'kyhq')}` + row('Sản lượng', nf(h.output) + ' sản phẩm') + row('Tổng công', nf(h.total_cong)) + row('Mỗi công làm được', nf(h.avg_per_cong) + ' sản phẩm')
                        + row('Mức tối đa một công', nf(h.max_setting) + ' sản phẩm') + `<p class="ct1">${nf(h.avg_per_cong)} ÷ ${nf(h.max_setting)} × 10 = ${nf(h.value)}</p>`)
                    + sec('Điều tiết', `<div class="diem"><b class="chu1">${e(t.label)}</b></div>${hangNut('qk bon', KYTINH, t.period, 'kydt')}` + row('Sản lượng ÷ xuất kho × 10', nf(t.a)) + row('Làm ra, xuất kho', `${nf(t.output)} và ${nf(t.export_qty)}`)
                        + row('Hàng chủ lực đủ tồn', `${t.key_enough} / ${t.key_total} món`, { i: 'go', do: 'chuluc' })
                        + '<p class="ct1"><b>Cung yếu:</b> chỉ số dưới 9, hoặc chưa tới nửa số hàng chủ lực đủ tồn.<br><b>Vượt cầu:</b> chỉ số trên 9 và hơn nửa số hàng chủ lực đủ tồn.<br><b>Ổn định:</b> các trường hợp còn lại.</p>')
                    + `<p class="hint">${S.edit ? 'Đổi kỳ tính là đổi cho mọi người và cho cả ảnh báo cáo.' : 'Đổi kỳ tính ở đây chỉ để xem trên máy này, không đổi cho người khác.'}</p>`;
            },
            on: {
                kyhq: doiKy('efficiency', 'daily_dashboard_efficiency'), kydt: doiKy('regulation', 'daily_dashboard_regulation'),
                chuluc: () => {
                    N.sheet({
                        title: 'Hàng chủ lực · ' + S.output.key_products.length,
                        body: () => S.output.key_products.map(p => line(e(p.name), `Đang có ${nf(p.stock_qty)}, cần ít nhất ${nf(p.min_quantity)}`, p.is_below ? chip('Chưa đủ', 'r') : chip('Đủ', 'g'))).join('') || '<p class="p">Chưa chọn món nào.</p>',
                        foot: () => btn('Đóng', 'out', '', '_dong') + (S.edit ? btn('Sửa danh sách', 'pri', 'pen', 'sua') : ''),
                        on: { sua: (id, L) => { L.close(); moCaiDat(); } }
                    });
                }
            }
        });
    }

    function moCaiDat() {
        const goc = S.output.key_products, dau = JSON.stringify([S.output.efficiency.max_setting, goc.map(p => [p.product_id, p.min_quantity])]);
        let toiDa = S.output.efficiency.max_setting, ds = goc.map(p => Object.assign({}, p));
        const nay = () => JSON.stringify([toiDa, ds.map(p => [p.product_id, p.min_quantity])]);
        const nho = p => (p.stock_qty === null ? 'Mới thêm' : `Đang có ${nf(p.stock_qty)}${p.min_quantity > 0 && p.stock_qty < p.min_quantity ? ', <b class="or">chưa đủ</b>' : ''}`);
        N.open({
            title: 'Cài đặt chỉ số', x: true,
            body: () => sec('', `<div class="nl"><span class="mt"><b>Mức tối đa một công</b></span>${step('toida', toiDa, { min: 1, nhan: 'Mức tối đa một công' })}</div><p class="hint" style="padding:9px 2px 11px">Số sản phẩm nhiều nhất một người làm được trong một ngày.</p>`)
                + sec(`Hàng chủ lực · ${ds.length}`, ds.map(p => `<div class="nl"><span class="mt"><b>${e(p.name)}</b><small data-p="n${p.product_id}">${nho(p)}</small></span><span class="on1">${fld('m' + p.product_id, p.min_quantity || '', 'so', { nhan: 'Tồn ít nhất của ' + p.name })}</span><button type="button" class="xx" data-do="bo" data-id="${p.product_id}" aria-label="Bỏ ${e(p.name)}">${ic('x', 19)}</button></div>`).join('')
                    + add('Thêm món', '', 'them'), ds.length ? '<small>Tồn ít nhất</small>' : ''),
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu')),
            dirty: () => nay() !== dau,
            input: (f, x, L) => {
                if (f === 'toida') { toiDa = so(x.value) || 0; return; }
                const p = ds.find(q => 'm' + q.product_id === f);
                p.min_quantity = so(x.value) || 0;
                L.set('n' + p.product_id, nho(p));
            },
            on: {
                bo: (id, L) => { ds = ds.filter(p => p.product_id !== Number(id)); L.refresh(); N.motCham(); },
                them: async (id, L) => {
                    const chua = m => !ds.some(p => p.product_id === m.id), goiY = S.watch.products.filter(chua).map(m => ({ id: m.id, label: m.name, ton: m.stock }));
                    const m = await N.choose({ title: 'Thêm hàng chủ lực', ph: 'Tìm sản phẩm', items: goiY, nhom: 'Bán nhiều nhất', load: v => hoi('fev_search_products', { keyword: v }).then(r => r.data.filter(chua)), line: (x, nut) => line(e(x.label), '', ic('plus', 19, 'var(--lachu)'), nut) });
                    if (!m) return;
                    ds.push({ product_id: m.id, name: m.label, min_quantity: 0, stock_qty: m.ton === undefined ? null : m.ton });
                    L.refresh();
                    L.$(`[data-f="m${m.id}"]`).focus();
                },
                luu: async (id, L) => {
                    const thieu = ds.find(p => !(p.min_quantity > 0));
                    if (!(toiDa > 0)) { N.toast('Mức tối đa một công phải lớn hơn 0.', 'r'); L.$('[data-f="toida"]').focus(); return; }
                    if (thieu) { N.toast(`Ghi số tồn ít nhất của ${thieu.name}.`, 'r'); L.$(`[data-f="m${thieu.product_id}"]`).focus(); return; }
                    if (nay() === dau) { L.close(); return; }
                    if (!ds.length && goc.length && !await N.ask({ title: 'Bỏ hết hàng chủ lực?', text: 'Không còn món nào thì chỉ số Điều tiết luôn ra “Cung yếu”.', ok: 'Bỏ hết', kind: 'dan' })) return;
                    const r = await ghi('daily_dashboard_save_settings', { max_output: toiDa, items: JSON.stringify(ds.map(p => ({ product_id: p.product_id, min_quantity: p.min_quantity }))) });
                    S.output = r.data;
                    L.close();
                    N.refresh();
                    N.toast('Đã lưu cài đặt chỉ số.');
                }
            }
        });
    }

    /** Số tạm: tháng cũ có số ghi tay thì báo cáo lấy số đó, để trống thì lấy số máy cộng. Chỉ gửi tháng vừa sửa. */
    function moSoTam() {
        const MUC = [['output', 'Sản lượng', 'Sản phẩm làm ra'], ['export', 'Doanh thu', 'Tiền hàng xuất kho'], ['export_qty', 'Số xuất', 'Sản phẩm xuất kho']];
        let muc = 'output', d = null, hong = false;
        const moi = {};         // 'output|2026-11' → số vừa gõ, '' = để trống
        const khac = k => Object.keys(moi).filter(x => !k || x.startsWith(k + '|'));
        const gui = k => JSON.stringify(khac(k).map(x => ({ ym: x.slice(k.length + 1), value: moi[x] })));
        const nap = () => { hong = false; hoi('daily_dashboard_months').then(r => { d = r.data; }, err => { hong = true; N.fail(err); }).then(() => { if (con(L)) L.refresh(); }); };
        const chan = () => foot(btn('Thôi', 'out', '', '_dong') + btn(khac().length ? `Lưu ${khac().length} tháng` : 'Lưu', 'pri', 'ok', { do: 'luu', off: !khac().length }));
        const L = N.open({
            title: 'Nhập số tạm theo tháng', x: true, cls: 'co-tw',
            body: () => {
                if (!d) return hong ? chuaTai('Chưa tải được') : loading();
                const tienTe = muc === 'export', viet = tienTe ? tien : nf;
                return thanh(seg(MUC, muc, 'muc')) + sec(MUC.find(m => m[0] === muc)[2], d[muc].map(t => {
                    const k = `${muc}|${t.ym}`, v = k in moi ? moi[k] : t.tam === null ? '' : t.tam;
                    return `<div class="nl"><span class="mt"><b>${tenThang(t.ym)}</b><small>Máy cộng được ${viet(t.may)}</small></span><span class="on1${tienTe ? ' to1' : ''}${k in moi ? ' dx' : ''}" data-o="${k}">${fld(k, v, tienTe ? 'tien' : 'gia', { nhan: 'Số tạm ' + tenThang(t.ym), ph: 'Theo máy' })}</span></div>`;
                }).join('')) + `<p class="hint">Để trống thì báo cáo lấy số máy cộng. Tháng ${soThang(thangNay())} đang chạy nên luôn lấy số máy.</p>`;
            },
            foot: () => chan(),
            dirty: () => (khac().length ? { title: 'Bỏ các số vừa nhập?', text: `${khac().length} tháng vừa sửa chưa lưu.`, ok: 'Bỏ' } : false),
            input: (f, x) => {
                const [m, ym] = f.split('|'), cu = d[m].find(t => t.ym === ym).tam, v = x.value.trim() === '' ? '' : so(x.value);
                if (v === (cu === null ? '' : cu)) delete moi[f]; else moi[f] = v;
                L.$(`[data-o="${f}"]`).classList.toggle('dx', f in moi);
                L.$('footer').innerHTML = chan();
            },
            on: {
                muc: k => { muc = k; L.refresh(); L.$('main').scrollTop = 0; },
                lai: () => { nap(); L.refresh(); },
                luu: async () => {
                    const hu = khac().find(k => moi[k] !== '' && !(moi[k] >= 0));
                    if (hu) { muc = hu.split('|')[0]; L.refresh(); N.toast(`${tenThang(hu.split('|')[1])}: số vừa gõ không đọc được.`, 'r'); L.$(`[data-f="${hu}"]`).focus(); return; }
                    const n = khac().length, xong = k => { khac(k).forEach(x => { d[k].find(t => t.ym === x.slice(k.length + 1)).tam = moi[x] === '' ? null : moi[x]; delete moi[x]; }); };
                    if (khac('output').length) { S.output = (await ghi('daily_dashboard_save_month_overrides', { items: gui('output') })).data; xong('output'); }
                    if (khac().length) {
                        const r = await ghi('daily_dashboard_save_export_month_overrides', { items: gui('export'), items_qty: gui('export_qty') });
                        Object.assign(S.exports, { summary: r.summary, series: r.series, series_qty: r.series_qty });
                        xong('export');
                        xong('export_qty');
                    }
                    L.close();
                    N.refresh();
                    N.toast(`Đã lưu số tạm của ${n} tháng.`);
                }
            }
        });
        nap();
    }

    /* =================================================================
     *  NHẬP KHO, ĐẶT HÀNG NGUYÊN LIỆU
     * ================================================================= */
    /** Tìm theo tên hàng thì chỉ ra món nào khớp, kẻo không hiểu vì sao phiếu đó hiện ra. */
    const monKhop = (r, k) => { const x = k ? r.items.filter(m => k.co(m.name)) : []; return x.length ? `<br>Có ${ke(x.map(m => k.to(m.name)), 2, 'món khác')}` : ''; };

    /** o = { ncc, ten, ky }: chỉ một nhà cung cấp. */
    function moNhap(o = {}) {
        let ky = o.ky || 'nay', kw = '', k = null;
        const ds = tungTrang(() => ['daily_dashboard_imports_full', Object.assign({ supplier_id: o.ncc || 0, keyword: kw, items: 1 }, KY[ky][1]())], 10, 'hóa đơn');
        const L = N.open({
            title: o.ten || 'Nhập kho', live: true, moiLai: () => ds.tai(L, L.page || 1, true),
            search: { ph: o.ncc ? 'Tìm nguyên vật liệu' : 'Tìm nhà cung cấp, nguyên vật liệu', input: v => { kw = v; k = v ? tim(v) : null; ds.tai(L, 1); } },
            body: l => tabs(['nay', 'truoc', 'het'].map(x => [x, KY[x][0]]), ky, 'ky') + ds.ve(l, d => {
                if (!d.total) return kw ? khongThay(kw) : empty('vao', ky === 'het' ? 'Chưa có hóa đơn nào' : `${KY[ky][0]} chưa nhập hóa đơn nào`);
                return `<section class="sec sp"><div class="sph"><span>${nf(d.total)} hóa đơn</span><b class="money" style="font-size:20px">${tien(d.totals.inventory_value)}</b></div><div class="spq">Trong đó CPMH <b>${tien(d.totals.purchase_cost)}</b></div></section>`
                    + (o.ncc || kw ? '' : sec('', line('Xem theo nhà cung cấp', `${d.totals.suppliers} nhà cung cấp`, goIc, { i: 'user', do: 'ncc' })))
                    + sec('Hóa đơn, mới trước', d.rows.map((r, i) => line(o.ncc ? `Ngày ${ngayGon(r.date_iso)}` : (k || { to: e }).to(r.supplier_label),
                        `${o.ncc ? '' : ngayGon(r.date_iso) + ', '}${r.items.length} món${r.purchase_cost > 0 ? `<br>CPMH ${tien(r.purchase_cost)}` : ''}${monKhop(r, k)}`, nr(tien(r.inventory_value)) + goIc, { do: 'hd', id: i })).join(''));
            }) + (ds.d && ds.d.total ? '<p class="hint">CPMH là chi phí mua hàng: thuế VAT và chi phí khác. Giá trị đã gồm CPMH.</p>' : ''),
            on: Object.assign({ ky: x => { ky = x; ds.tai(L, 1); }, ncc: () => { moNcc(ky); }, hd: i => { moHoaDon(ds.d.rows[i]); } }, ds.on)
        });
        ds.tai(L, 1);
    }
    function moNcc(ky) {
        let theo = 'value';
        const L = moTai({
            title: 'Nhập theo nhà cung cấp', cls: 'co-tw',
            nap: () => hoi('daily_dashboard_imports_group_modal', Object.assign({ field: 'value' }, KY[ky][1]())).then(r => r.data),
            dau: () => thanh(seg([['value', 'Giá trị'], ['cost', 'CPMH'], ['count', 'Số hóa đơn']], theo, 'theo')),
            ve: d => {
                const x = d.slice().sort((a, b) => b[theo] - a[theo]), dinh = Math.max(x.length ? x[0][theo] : 0, 1), viet = theo === 'count' ? nf : tien;
                return sec(ky === 'het' ? 'Mọi thời gian' : tenThang(KY[ky][1]().from), x.map(r => `<button type="button" class="nl" data-do="ncc" data-id="${r.supplier_id}"><span class="mt"><b>${e(r.supplier_label)}</b><small>${r.count} hóa đơn${theo === 'cost' ? `, giá trị ${tien(r.value)}` : r.cost > 0 ? `, CPMH ${tien(r.cost)}` : ''}</small><span class="th1"><i style="width:${r[theo] / dinh * 100}%"></i></span></span>${nr(theo === 'count' ? nf(r.count) : tr(r[theo]), '', 'nr15 rb2')}${goIc}</button>`).join(''),
                    `<b${theo === 'count' ? '' : ' class="money"'}>${viet(cong(x, theo))}</b>`) + '<p class="hint">Bấm một nhà cung cấp để xem các hóa đơn của họ.</p>';
            },
            on: { theo: k => { theo = k; L.refresh(); }, ncc: (id, l, nut) => { moNhap({ ncc: Number(id), ten: nut.querySelector('b').textContent, ky }); } }
        });
    }

    /** Khối ảnh của một phiếu. d: ảnh từ máy chủ, null = đang tải. */
    const khoiAnh = (ten, d) => sec(d.length ? `${ten} · ${d.length}` : '', d.length ? `<div class="anhs">${d.map((a, i) => `<button type="button" data-do="anh" data-id="${i}" aria-label="Xem ảnh ${i + 1}"><img src="${e(a.file_url)}" alt="" loading="lazy"></button>`).join('')}</div>` : line(`Chưa có ${ten.toLowerCase()}`, '', '', { i: 'img', ic: 'var(--mo)' }));
    /** Màn một phiếu: phần đầu có sẵn, ảnh tải sau. o = { title, dau, hoi: [lệnh, tham số], ten: tên khối ảnh } */
    function moPhieu(o) {
        let anh = [];
        moTai({
            title: o.title, dau: () => o.dau, nap: () => hoi(o.hoi[0], o.hoi[1]).then(r => { anh = r.data; return anh; }), ve: d => khoiAnh(o.ten, d),
            on: { anh: i => { N.viewer({ ds: anh.map(a => ({ src: a.file_url })), i: Number(i), title: o.ten }); } }
        });
    }
    const moHoaDon = r => moPhieu({
        title: `Hóa đơn nhập ${ngayGon(r.date_iso)}`, ten: 'Ảnh hóa đơn', hoi: ['fev_invoices_by_supplier_date', { supplier_id: r.supplier_id, date: r.date_iso }],
        dau: `<section class="sec sum"><small>${e(r.supplier_label)}</small><b class="big money">${tien(r.inventory_value)}</b>${r.purchase_cost > 0 ? `<small>Trong đó CPMH ${tien(r.purchase_cost)}</small>` : ''}</section>`
            + (r.items.length ? sec(`Hàng nhập · ${r.items.length}`, r.items.map(m => line(e(m.name), `${luong(m.qty, m.unit)} × ${G.gia(m.price)}${m.cpmh > 0 ? `<br>CPMH ${tien(m.cpmh)}` : ''}`, nr(tien(m.value)))).join('')) : sec('', line('Không có danh sách hàng', 'Hóa đơn cũ, máy chỉ còn tổng tiền', '')))
    });

    const hangDat = o => (o.price_breakdown.length ? o.price_breakdown.map(m => `<span class="gon">${e(m.name)}</span>`).join(', ') : e(o.items_description));
    /** Một đơn đặt hàng. Đơn đã về: so tiền thực nhập với tiền dự kiến. */
    function dongDat(o, i) {
        const n = o.days_old, lech = o.received && o.actual_value !== null ? o.actual_value - o.expected_value : 0;
        if (o.received) {
            return line(e(o.supplier_name), `Đặt ${ngayGon(o.created_at)}, dự kiến ${tien(o.expected_value)}`, nr(tien(o.actual_value === null ? o.expected_value : o.actual_value), o.actual_value === null ? '' : 'thực nhập') + goIc,
                { do: 'don', id: i, them: o.actual_value === null ? chip('Đã nhận', 'g') : o.value_match || !Math.round(lech) ? chip('Khớp dự kiến', 'g') : chip(`${lech > 0 ? 'Cao' : 'Thấp'} hơn ${tien(Math.abs(lech))}`, 'y') });
        }
        return line(e(o.supplier_name), hangDat(o), nr(tien(o.expected_value), n < 27 ? lau(n) : `Ngày ${ngayGon(o.created_at)}`) + goIc, { do: 'don', id: i, them: n >= 27 ? chip(`${n} ngày chưa về`, n >= 29 ? 'r' : 'y') : '' });
    }
    function moDatHang() {
        let tab = 'cho';
        const ds = tungTrang(() => ['daily_dashboard_material_orders_full', {}], 10, 'đơn'), dem = (x, f) => S.orders.reduce((a, o, i) => a + (!o.received === x ? f(o, i) : ''), '');
        const L = N.open({
            title: 'Đặt hàng nguyên liệu', live: true, moiLai: () => { if (tab === 'het') ds.tai(L, L.page || 1, true); },
            body: l => {
                const cho = choVe(), dau = tabs([['cho', 'Đang theo dõi'], ['het', 'Tất cả đơn']], tab, 'tab');
                if (tab === 'het') return dau + ds.ve(l, d => (d.total ? sec('', d.rows.map(dongDat).join('')) : empty('gio', 'Chưa có đơn nào')));
                return dau + (cho.length ? sec('Chưa về', dem(true, dongDat), `<b class="money">${tien(cong(cho, 'expected_value'))}</b>`) : sec('', line('Không có đơn nào đang chờ về', '', '', { i: 'ok' })))
                    + (cho.length < S.orders.length ? sec('Vừa về', dem(false, dongDat), chip('Đã nhận', 'g')) : '') + '<p class="hint">Gồm cả đơn cà phê. Đơn quá 30 ngày chưa về chỉ còn ở Tất cả đơn.</p>';
            },
            on: Object.assign({}, ds.on, { tab: k => { tab = k; if (k === 'het') ds.tai(L, 1); else { L.refresh(); L.$('main').scrollTop = 0; } }, don: i => { moDonDat((tab === 'het' ? ds.d.rows : S.orders)[i]); } })
        });
    }
    function moDonDat(o) {
        const dat = `đặt ${lau(o.days_old).toLowerCase()}`, chot = o.received && o.actual_value !== null;     // đã về: tổng là số lúc đặt, đừng ghi giá hôm nay bên cạnh
        N.open({
            title: `Đơn đặt ${ngayGon(o.created_at)}`,
            body: () => `<section class="sec sum"><small>${e(o.supplier_name)}</small><b class="big money">${tien(chot ? o.actual_value : o.expected_value)}</b><small>${chot ? `Thực nhập, lúc đặt dự kiến ${tien(o.expected_value)}` : o.received ? `Đã về, ${dat}` : `Dự kiến, ${dat}, chưa về`}</small></section>`
                + (o.price_breakdown.length ? sec(`Hàng đặt · ${o.price_breakdown.length}`, o.price_breakdown.map(m => (chot ? line(e(m.name), '', nr(luong(m.qty, m.unit))) : line(e(m.name), `${luong(m.qty, m.unit)} × ${m.price > 0 ? G.gia(m.price) : 'chưa có giá'}`, nr(m.price > 0 ? tien(m.qty * m.price) : '—')))).join('')) : sec('', line(e(o.items_description), '', '')))
                + `<p class="hint">${chot ? 'Tiền dự kiến tính theo giá mua gần nhất lúc đặt.' : 'Tính theo giá mua gần nhất của từng món. Khi hàng về, máy so với hóa đơn nhập.'}</p>`
        });
    }

    /* =================================================================
     *  XUẤT KHO
     * ================================================================= */
    const nutKhach = (kh, tatCa) => `<button type="button" data-do="khach">${ic('user', 18, 'var(--lachu)')}<span>${kh ? e(kh.label) : tatCa}</span>${ic('down', 18, 'var(--mo)')}</button>`;
    /** → khách, 0 = mọi khách, null = không đổi. */
    async function chonKhach(dang) {
        const m = await N.choose({ title: 'Khách hàng nào?', ph: 'Tìm khách hàng', focus: false, items: [{ id: 0, label: 'Tất cả khách hàng' }].concat(S.customers), text: x => x.label, line: (x, nut) => line(e(x.label), '', x.id === (dang ? dang.id : 0) ? ic('ok', 20, 'var(--lachu)') : '', nut) });
        return m && (m.id ? m : 0);
    }
    const dongXuat = (r, i, k) => line((k || { to: e }).to(r.customer_label), `${ngayGon(r.date_iso)}, ${nf(r.quantity)} sản phẩm${monKhop(r, k)}`, nr(tien(r.value)) + goIc, { do: 'phieu', id: i });

    function moXuat() {
        let kh = null, theo = 'value', on = '', rieng = null, gan = null, hong = false, lan = 0;
        const so1 = () => (kh ? rieng : S.exports);
        const nap = () => {
            const n = ++lan;
            hong = false;
            const viec = [hoi('daily_dashboard_exports_full', { page: 1, per_page: 10, customer_id: kh ? kh.id : 0, to: cachNgay(hom(), -1), items: 1 }).then(r => { if (n === lan) gan = r.data.rows.slice(0, 3); })];
            if (kh) viec.push(hoi('daily_dashboard_exports', { page: 1, customer_id: kh.id }).then(r => { if (n === lan) rieng = r; }));
            Promise.all(viec).catch(err => { if (n === lan && con(L)) { hong = true; N.fail(err); } }).then(() => { if (n === lan && con(L)) L.refresh(); });
        };
        const L = N.open({
            title: 'Xuất kho', live: true, cls: 'co-tw', moiLai: nap,
            body: () => {
                const d = so1(), dau = thanh(`<div class="kh">${nutKhach(kh, 'Tất cả khách hàng')}</div>`);
                if (!d) return dau + (hong ? chuaTai('Chưa tải được') : loading());
                const nay = S.exports.today_by_customer.filter(x => !kh || x.customer_id === kh.id), t = d[theo === 'value' ? 'series' : 'series_qty'], ds = t.months.concat({ ym: thangNay(), value: t.current });
                return dau + sec('', seg([['value', 'Doanh thu'], ['quantity', 'Số lượng']], theo, 'theo') + cot(ds, Math.max(ds.findIndex(x => x.ym === (on || thangNay())), 0), theo === 'value' ? tien : v => nf(v) + ' sản phẩm', theo === 'value' ? 1e6 : 1)
                    + `<p class="nho1">${theo === 'value' ? 'Tính bằng triệu đồng. ' : ''}Chạm vào cột để xem tháng đó</p>`)
                    + sec('Hôm nay', nay.map(x => line(e(x.customer_label), `${x.count} phiếu, ${nf(x.quantity)} sản phẩm`, nr(tien(x.value)) + goIc, { do: 'nay', id: x.customer_id })).join('') || line('Chưa xuất phiếu nào', '', ''), nay.length ? `<b class="money">${tien(cong(nay, 'value'))}</b>` : '')
                    + (gan ? (gan.length ? sec('Phiếu gần đây', gan.map((r, i) => dongXuat(r, i)).join('')) : '') : hong ? chuaTai('Chưa tải được phiếu gần đây') : loading());
            },
            foot: () => { const d = so1(); return d ? foot(btn(d.summary.count ? `Xem tất cả ${nf(d.summary.count)} phiếu tháng ${soThang(thangNay())}` : 'Xem các phiếu xuất', 'pri', '', 'het')) : ''; },
            on: {
                khach: async () => { const m = await chonKhach(kh); if (m === null) return; kh = m || null; rieng = gan = null; on = ''; nap(); L.refresh(); },
                theo: k => { theo = k; L.refresh(); },
                cot: i => { on = so1().series.months.concat({ ym: '' })[i].ym; L.refresh(); },
                phieu: i => { moPhieuXuat(gan[i]); },
                /** Hôm nay khách này chỉ có một phiếu thì mở luôn phiếu đó. */
                nay: id => hoi('daily_dashboard_exports_full', { page: 1, per_page: 10, customer_id: id, from: hom(), to: hom(), items: 1 }).then(r => { if (r.data.total === 1) moPhieuXuat(r.data.rows[0]); else moDsXuat({ kh: S.customers.find(x => x.id === Number(id)), ky: 'tu', tu: hom(), den: hom() }); }),
                het: () => { moDsXuat({ kh, ky: S.exports.summary.count ? 'nay' : 'het' }); },
                lai: () => { nap(); L.refresh(); }
            }
        });
        nap();
    }

    /** o = { kh: khách, ky, tu, den } mở sẵn. */
    function moDsXuat(o) {
        let { kh, ky } = o, tu = o.tu || '', den = o.den || '', kw = '', k = null;
        const ds = tungTrang(() => ['daily_dashboard_exports_full', Object.assign({ customer_id: kh ? kh.id : 0, keyword: kw, items: 1 }, ky === 'tu' ? { from: tu, to: den } : KY[ky][1]())], 10, 'phiếu');
        const tenKy = () => (ky !== 'tu' ? KY[ky][0] : tu === den ? (tu === hom() ? 'Hôm nay' : dm(tu)) : `${dm(tu)} – ${dm(den)}`);
        const L = N.open({
            title: 'Phiếu xuất kho', live: true, cls: 'co-tw', moiLai: () => ds.tai(L, L.page || 1, true),
            search: { ph: 'Tìm khách hàng, sản phẩm', input: v => { kw = v; k = v ? tim(v) : null; ds.tai(L, 1); } },
            body: l => thanh(`<div class="kh"><button type="button" data-do="ky">${ic('cal', 18, 'var(--lachu)')}<span>${tenKy()}</span>${ic('down', 18, 'var(--mo)')}</button>${nutKhach(kh, 'Mọi khách')}</div>`)
                + ds.ve(l, d => (d.total ? sec('', d.rows.map((r, i) => line((k || { to: e }).to(r.customer_label), `${ngayGon(r.date_iso)}${r.time_label ? ` lúc ${e(r.time_label)}` : ''}<br>${nf(r.quantity)} sản phẩm, ${nf(r.weight, 1)} kg${monKhop(r, k)}`, nr(tien(r.value)) + goIc, { do: 'phieu', id: i })).join(''))
                    : kw ? khongThay(kw) : empty('ra', 'Không có phiếu xuất nào', 'Đổi khoảng ngày hoặc khách hàng ở hàng trên.'))),
            foot: () => { const t = ds.d && ds.d.total && ds.d.totals; return t ? foot('', tong('Cộng', t.value, `${nf(t.count)} phiếu, ${nf(t.quantity)} sản phẩm, ${nf(t.weight, 1)} kg`)) : ''; },
            on: Object.assign({
                khach: async () => { const m = await chonKhach(kh); if (m === null) return; kh = m || null; ds.tai(L, 1); },
                ky: async () => {
                    const x = await N.options({ title: 'Xem phiếu của', items: ['nay', 'truoc', 'nam', 'het'].map(i => ({ id: i, t: KY[i][0], r: i === ky ? ic('ok', 19, 'var(--lachu)') : '' })).concat({ id: 'tu', t: 'Tự chọn ngày', s: ky === 'tu' ? tenKy() : 'Từ ngày nào tới ngày nào' }) });
                    if (!x) return;
                    if (x === 'tu') {
                        const a = await N.pickDate({ title: 'Từ ngày', value: tu || hom(), max: hom(), now: true });
                        const b = a && await N.pickDate({ title: `Từ ${dm(a.date)} đến ngày`, value: den > a.date ? den : hom(), min: a.date, max: hom(), now: true });
                        if (!b) return;
                        tu = a.date;
                        den = b.date;
                    }
                    ky = x;
                    ds.tai(L, 1);
                },
                phieu: i => { moPhieuXuat(ds.d.rows[i]); }
            }, ds.on)
        });
        ds.tai(L, 1);
    }
    const moPhieuXuat = r => moPhieu({
        title: `Phiếu xuất ${ngayGon(r.date_iso)}${r.time_label ? ', ' + r.time_label : ''}`, ten: r.same_day_count > 1 ? `Ảnh ${r.same_day_count} phiếu trong ngày` : 'Ảnh phiếu', hoi: ['fev_invoices_by_customer_date', { customer_id: r.customer_id, date: r.date_iso }],
        dau: `<section class="sec sum"><small>${e(r.customer_label)}</small><b class="big money">${tien(r.value)}</b><small>${nf(r.quantity)} sản phẩm, ${nf(r.weight, 1)} kg</small></section>`
            + (r.items.length ? sec(`Sản phẩm · ${r.items.length}`, r.items.map(m => line(e(m.name), `${luong(m.qty, m.unit)} × ${tien(m.price)}`, nr(tien(m.value)))).join('')) : '')
    });

    /* =================================================================
     *  CHI NHÁNH ĐẶT HÀNG, QUỸ
     * ================================================================= */
    /** Phần kho đang đáp ứng được: từ 95% xanh, từ 90% vàng, dưới nữa đỏ. Đơn đã bốc thì không so với kho nữa. */
    const mucCo = p => (p >= 95 ? '' : p >= 90 ? 'y' : 'r');
    const chuCo = o => (o.lacks.length ? `Kho đang có ${nf(o.percent)}% số hàng` : 'Kho đủ hàng');
    const theCn = (o, i) => `<button type="button" class="sec nutsec" data-do="don" data-id="${i}"><span class="nl"><span class="mt"><b>${tenCn(o)}</b><small>${truoc(o.at)}, ${nf(o.weight, 1)} kg</small>${o.picked ? chip('Đã bốc', 'g') : ''}</span>${nr(tien(o.value))}${goIc}</span>${o.picked ? '' : `<span class="muc">${chuCo(o)}${pin(o.lacks.length ? o.percent : 100, o.lacks.length ? mucCo(o.percent) : '')}${o.lacks.length ? `<small>Thiếu ${ke(o.lacks.map(m => e(m.name)), 4, 'món khác')}</small>` : ''}</span>`}</button>`;

    function moChiNhanh() {
        let nhom = 'chua';
        const ds = tungTrang(() => ['daily_dashboard_branch_full', { nhom: nhom === 'tat' ? '' : nhom, phone: 1 }], 10, 'đơn');
        const L = N.open({
            title: 'Chi nhánh đặt hàng', live: true, moiLai: () => { if (nhom !== 'chua') ds.tai(L, L.page || 1, true); },
            body: l => {
                const dau = tabs([['chua', `Chưa bốc ${S.branch.length}`], ['da', 'Đã bốc'], ['tat', 'Tất cả']], nhom, 'nhom');
                if (nhom !== 'chua') return dau + ds.ve(l, d => d.rows.map(theCn).join('') || empty('tiem', nhom === 'da' ? 'Chưa có đơn nào đã bốc' : 'Chưa có đơn nào'));
                const p = paging(l, S.branch.map((o, i) => theCn(o, i)), 10, 'đơn');
                return dau + (p.ds.join('') || empty('tiem', 'Không có đơn nào chờ bốc')) + p.html;
            },
            on: Object.assign({}, ds.on, {
                nhom: k => { nhom = k; if (k === 'chua') { L.page = 1; L.refresh(); L.$('main').scrollTop = 0; } else ds.tai(L, 1); },
                _trang: n => { if (nhom !== 'chua') { ds.tai(L, L.page + Number(n)); return; } L.page += Number(n); L.refresh(); L.$('main').scrollTop = 0; },
                don: i => { moDonCn((nhom === 'chua' ? S.branch : ds.d.rows)[i]); }
            })
        });
    }
    function moDonCn(o) {
        const lam = m => (!m.recipe ? 'Món này chưa có định mức, chưa biết đủ nguyên liệu không' : m.materials.length ? `<b class="or">Làm thêm thì thiếu ${ke(m.materials.map(e), 3, 'thứ khác')}</b>` : 'Đủ nguyên liệu để làm thêm');
        N.open({
            title: 'Đơn ' + [o.sub, o.name].filter(Boolean).join(', '),
            body: () => `<section class="sec sum"><small>${truoc(o.at)}, ${nf(o.weight, 1)} kg</small><b class="big money">${tien(o.value)}</b><small>${o.picked ? 'Đã bốc hàng' : chuCo(o)}</small></section>`
                + (o.lacks.length ? sec(`Thiếu ${o.lacks.length} món`, o.lacks.map(m => line(e(m.name), `Đặt ${nf(m.qty)}, kho có ${nf(m.stock)}<br>${lam(m)}`, chip(`Thiếu ${luong(m.lack, m.unit)}`, 'r'))).join('')) : '')
                + sec(`Cả đơn · ${o.items.length} món`, o.items.map(m => line(e(m.name), `${luong(m.qty, m.unit)} × ${tien(m.price)}`, nr(tien(m.value)))).join('')),
            foot: () => (S.open.branch ? foot(btn('Mở ở Đơn hàng từ chi nhánh', 'out', 'tiem', 'mo')) : ''),
            on: { mo: () => { sang('?mod=order_management&controllers=order_management&action=branch_orders', { don: o.id }); } }
        });
    }

    function moQuy() {
        let loai = '';
        const ds = tungTrang(() => ['daily_dashboard_fund_full', { type: loai }], 20, 'khoản');
        const L = N.open({
            title: 'Quỹ', live: true, moiLai: () => ds.tai(L, L.page || 1, true),
            body: l => {
                const f = S.fund;
                return `<section class="sec sum"><small>Đang có trong quỹ</small><b class="big money">${tien(f.balance)}</b></section>`
                    + sec('', row('Tồn đầu quỹ', tien(f.opening), S.edit ? { i: 'pen', do: 'dau' } : null) + row('Tổng thu', '+' + tien(f.in)) + row('Tổng chi', '−' + tien(f.out)))
                    + tabs([['', 'Tất cả'], ['Thu', 'Thu'], ['Chi', 'Chi']], loai, 'loai') + ds.ve(l, d => {
                        const theo = new Map();
                        d.rows.forEach(r => { theo.set(r.date_iso, (theo.get(r.date_iso) || []).concat(r)); });
                        return [...theo].map(([n, x]) => sec(tenNgay(n), x.map(r => line(e(r.description) || 'Không ghi nội dung', r.time === '00:00' ? '' : e(r.time), nr(`${r.is_income ? '+' : '−'}${tien(r.amount)}`, '', 'nr15 ' + (r.is_income ? 'cong' : 'money')))).join(''))).join('') || empty('vi', 'Chưa có khoản nào');
                    });
            },
            on: Object.assign({ loai: k => { loai = k; ds.tai(L, 1); }, dau: () => { moTonDau(); } }, ds.on)
        });
        ds.tai(L, 1);
    }
    function moTonDau() {
        const cu = S.fund.opening;
        let am = cu < 0, v = Math.abs(cu);
        const tinh = () => row('Tồn đầu trước khi sửa', tien(cu)) + row('Quỹ sẽ thành', `<span class="money">${tien(S.fund.balance - cu + (am ? -v : v))}</span><small>đang là ${tien(S.fund.balance)}</small>`);
        N.sheet({
            title: 'Cập nhật tồn đầu quỹ',
            body: () => `<p class="hint" style="padding:0 0 6px">Số tiền có sẵn trước khi bắt đầu ghi thu chi trên máy.</p><div class="lon1">${fld('dau', v, 'tien', { nhan: 'Tồn đầu quỹ' })}</div>${tick('am', am, 'Số âm', 'Lúc bắt đầu ghi sổ, quỹ đang thiếu tiền')}<div data-p="tinh">${tinh()}</div>`,
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            input: (f, x, L) => { v = so(x.value) || 0; L.set('tinh', tinh()); },
            change: (f, x, L) => { if (f === 'am') { am = x.checked; L.set('tinh', tinh()); } },
            on: {
                luu: (id, L) => {
                    const moi = am ? -v : v;
                    if (L.val('dau') === '') { N.toast('Ghi số tiền trước đã. Quỹ bắt đầu từ 0 thì ghi 0.', 'r'); return null; }
                    if (moi === cu) { L.close(); return null; }
                    return ghi('daily_dashboard_save_fund_opening_balance', { value: moi }).then(r => { S.fund.opening = moi; S.fund.balance = r.balance; L.close(); N.refresh(); N.toast(`Đã lưu. Quỹ đang có ${nf(r.balance, 0)} ₫.`); });
                }
            }
        });
    }

    /* =================================================================
     *  THEO DÕI TỒN KHO, BIẾN ĐỘNG GIÁ NHẬP
     * ================================================================= */
    const dongTon = m => `<button type="button" class="nl" data-do="mon" data-id="${m.kind}:${m.id}"><span class="mt"><b>${e(m.name)}</b><small>${conLai(m)}</small>${pin(m.percent, m.muc)}</span>${nr(nf(m.percent, 0) + '%', '', 'nr15 rb')}${goIc}</button>`;
    function moTonKho() {
        N.open({
            title: 'Theo dõi tồn kho', live: true,
            body: () => {
                const w = S.watch, sp = theoTon('product'), nl = theoTon('material'), phu = `Theo ${w.window} ngày qua${w.hidden ? `, đang ẩn ${w.hidden} món` : ''}`;
                return sec('', line(`100% là đủ dùng trong ${e(w.cover_label)}`, phu, S.edit ? '<span class="xt">Đổi ›</span>' : '', { i: 'pinn', do: S.edit ? 'doi' : '' }))
                    + (sp.length ? sec(`Sản phẩm bán nhiều nhất · ${sp.length}`, sp.map(dongTon).join('')) : '') + (nl.length ? sec(`Nguyên liệu dùng nhiều nhất · ${nl.length}`, nl.map(dongTon).join('')) : '')
                    + (sp.length + nl.length ? '<p class="hint">Món sắp hết nằm trên cùng. Từ 50% trở xuống tô vàng, dưới 25% tô đỏ.</p>' : empty('pinn', 'Chưa có món nào để theo dõi'));
            },
            on: { doi: () => { moCaiTon(); }, mon: ma => { const [k, id] = ma.split(':'); moTon(theoTon(k).find(m => m.id === Number(id))); } }
        });
    }
    const nhanAn = (r, moi) => { S.watch = Object.assign(r.data, { hidden: r.hidden_list.length }); if (moi) moi(r.hidden_list); N.refresh(); };

    function moTon(m) {
        const sp = m.kind === 'product', L = moTai({
            title: m.name,
            nap: () => hoi('daily_dashboard_sw_detail', { kind: m.kind, id: m.id }).then(r => r.data),
            dau: () => `<section class="sec sum"><small>Đang có trong kho</small><b class="big">${luong(m.stock, m.unit)}</b><small>${m.stock > 0 ? conLai(m).replace(/^.*?&nbsp;.*?, /, '').replace(/^./, c => c.toUpperCase()) : 'Đã hết'}, bằng ${nf(m.percent, 0)}% mức cần có</small>${pin(m.percent, m.muc)}</section>`,
            ve: (d, l) => {
                const ds = d.items, dung = ds.filter(x => x.need > 0).map(x => [Math.max(0, Math.floor(x.stock / x.need + 1e-9)), x.name]).sort((a, b) => a[0] - b[0])[0], p = paging(l, ds, 20, sp ? 'thứ' : 'sản phẩm');
                return sec('', row(`${sp ? 'Xuất' : 'Dùng'} ${S.watch.window} ngày qua`, luong(m.used, m.unit)) + row('Trung bình mỗi ngày', nf(m.avg_day, m.avg_day < 1 ? 2 : 1) + '&nbsp;' + e(m.unit))
                        + (sp ? row('Đủ nguyên liệu làm thêm', dung ? `${luong(dung[0], m.unit)}<small>hết ${e(dung[1])} trước</small>` : 'Chưa có định mức') : ''))
                    + (ds.length ? sec(sp ? `Nguyên vật liệu trong công thức · ${ds.length}` : `Sản phẩm dùng nguyên liệu này · ${ds.length}`, p.ds.map(x => line(e(x.name),
                        (x.need > 0 ? `Cần ${can(x.need, x.need_unit)} cho 1 ${e(sp ? m.unit : x.unit) || 'đơn vị'}` : 'Định mức chưa ghi số lượng') + (sp ? '' : `<br>${x.batch_text ? `Mẻ đã lưu dùng ${soChu(x.batch_text)}` : 'Chưa lưu mẻ nào'}`), nr(luong(x.stock, x.unit), 'đang có'))).join('')) + p.html
                        : sp ? '' : sec('', line('Chưa có sản phẩm nào dùng nguyên liệu này', '', '')));
            },
            nut: () => {
                const an = S.edit ? btn('Ẩn món này', 'out', '', 'an') : '', mo = sp ? S.open.formula && btn('Mở công thức', 'pri', 'binh', 'ct') : S.open.order && btn('Đặt hàng', 'pri', 'gio', 'dat');
                return an || mo ? foot(an + (mo || '')) : '';
            },
            on: {
                an: async () => {
                    if (!await N.ask({ title: 'Ẩn món này?', text: `<b>${e(m.name)}</b> không còn trong danh sách theo dõi của mọi người, món dùng nhiều kế tiếp lên thay. Cho hiện lại ở Cài đặt theo dõi tồn kho.`, ok: 'Ẩn', run: () => ghi('daily_dashboard_sw_hide', { kind: m.kind, id: m.id, hidden: 1 }).then(r => nhanAn(r)) })) return;
                    L.close();
                    N.toast(`Đã ẩn ${m.name}.`);
                },
                ct: () => { sang('?mod=production_formula&controllers=production_formula&action=production_formula&pid=' + m.id, { ton: m.kind, id: m.id }); },
                dat: () => { sang('?mod=order_material&controllers=order_material&action=order_material', { ton: m.kind, id: m.id }); }
            }
        });
    }

    function moCaiTon() {
        let ngay = S.watch.cover, ds = null, hong = false;
        const nap = () => { hong = false; hoi('daily_dashboard_sw_hidden_list').then(r => { ds = r.items; }, err => { hong = true; N.fail(err); }).then(() => { if (con(L)) L.refresh(); }); };
        const L = N.open({
            title: 'Cài đặt theo dõi tồn kho', x: true,
            body: l => {
                const p = ds && paging(l, ds, 10, 'món');
                return sec('Đủ hàng cho', hangNut('g2', S.watch.cover_options.map(o => [String(o.days), e(o.label)]), String(ngay), 'ngay') + '<p class="hint" style="padding:9px 2px 11px">Mức này là 100% của thanh tồn kho, áp dụng cho mọi người.</p>')
                    + (!ds ? (hong ? chuaTai('Chưa tải được món đang ẩn') : loading()) : ds.length ? sec(`Món đang ẩn · ${ds.length}`, p.ds.map(m => line(e(m.name), m.kind === 'product' ? 'Sản phẩm' : 'Nguyên liệu', mini('Hiện lại', '', { do: 'hien', id: `${m.kind}:${m.id}` }))).join('')) + p.html : sec('', line('Không có món nào đang ẩn', '', '')));
            },
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu')),
            dirty: () => ngay !== S.watch.cover,
            on: {
                ngay: (id, l) => { ngay = Number(id); l.refresh(); },
                hien: (ma, l) => { const [k, id] = ma.split(':'), ten = ds.find(m => m.kind === k && m.id === Number(id)).name; return ghi('daily_dashboard_sw_hide', { kind: k, id, hidden: 0 }).then(r => { nhanAn(r, x => { ds = x; }); l.refresh(); N.motCham(); N.toast(`${ten} hiện lại rồi.`); }); },
                lai: () => { nap(); L.refresh(); },
                luu: (id, l) => {
                    if (ngay === S.watch.cover) { l.close(); return null; }
                    return ghi('daily_dashboard_sw_save_cover', { days: ngay }).then(r => { S.watch = Object.assign(r.data, { hidden: S.watch.hidden }); l.close(); N.refresh(); N.toast(`Đã lưu: 100% là đủ dùng trong ${S.watch.cover_label}.`); });
                }
            }
        });
        nap();
    }

    function moGia() {
        let kw = '', k = null;
        const ds = tungTrang(() => ['daily_dashboard_price_changes', { keyword: kw }], 10, 'lần đổi giá');
        const L = N.open({
            title: 'Biến động giá nhập', live: true, moiLai: () => ds.tai(L, L.page || 1, true),
            search: { ph: 'Tìm nguyên vật liệu', input: v => { kw = v; k = v ? tim(v) : null; ds.tai(L, 1); } },
            body: l => ds.ve(l, d => (d.total ? sec(kw ? `Tìm thấy · ${d.total}` : 'Mới nhất', d.rows.map((r, i) => line((k || { to: e }).to(r.name) + (r.unit ? ` (${e(r.unit)})` : ''), `${ngayGon(r.date_iso)}<br>${G.cuMoi(r.old_price, r.new_price)}`, G.chip(r.old_price, r.new_price) + (r.kind === 'material' ? goIc : ''),
                { do: r.kind === 'material' ? 'xem' : '', id: i })).join('')) : kw ? khongThay(kw) : empty('gia', 'Chưa có lần đổi giá nào')))
                + (ds.d && ds.d.total ? '<p class="hint">Giá đã gồm thuế và chi phí mua hàng. Bấm một nguyên vật liệu để xem giá vốn các món bị ảnh hưởng.</p>' : ''),
            on: Object.assign({ xem: i => { const r = ds.d.rows[i]; G.anhHuong({ id: r.item_id, ten: r.name, dv: r.unit, cu: r.old_price, moi: r.new_price }); } }, ds.on)
        });
        ds.tai(L, 1);
    }

    /* =================================================================
     *  GỬI BÁO CÁO
     * ================================================================= */
    /** Tờ gọn: dọc, chữ to, xem trên điện thoại không phải phóng. Kiểu dáng .dd2-tall nằm ở daily_dashboard.css, vì tờ phải nằm ngoài khung thì mới chụp được. */
    function toGon() {
        const x = S.day.rows, v = S.absent, { gap } = canXem(), ten = document.getElementById('dd2-hdr-brand-text'), t = soThang(thangNay()), f = S.fund;
        const o = (nhan, n, phu) => `<div><small>${nhan}</small><b>${n}</b><small>${phu}</small></div>`;
        return `<div class="dd2-tall"><div class="dd2-t-head"><img src="public/images/logo/logo_vat_png.png" alt=""><b>${e((ten ? ten.textContent : '').trim() || 'VUA AN TOÀN')}</b></div>
<div class="dd2-t-title"><span>BÁO CÁO SẢN XUẤT</span><b>${thu(hom())}, ${ngayVN(hom())}</b></div>
${x.length ? `<table><thead><tr><th>STT</th><th>Sản phẩm</th><th>Số lượng</th></tr></thead><tbody>${x.map((m, i) => `<tr><td>${i + 1}</td><td>${e(m.raw_name)}</td><td>${nf(m.quantity)}</td></tr>`).join('')}<tr class="dd2-t-sum"><td></td><td>Cộng, vốn ${tien(cong(x, 'cost'))}</td><td>${nf(cong(x, 'quantity'))}</td></tr></tbody></table>` : '<p class="dd2-t-none">Hôm nay chưa ghi món nào.</p>'}
<div class="dd2-t-grid">${o('Sản lượng tháng ' + t, nf(S.output.current), `Hiệu quả ${nf(S.output.efficiency.value)}/10`)}${o('Xuất kho tháng ' + t, tr(S.exports.summary.value), nf(S.exports.summary.count) + ' phiếu')}${o('Nhập kho tháng ' + t, tr(S.imports.inventory_value), nf(S.imports.count) + ' hóa đơn')}${o('Quỹ', tr(f.balance), !f.today_count ? 'Hôm nay chưa thu chi' : `Hôm nay ${f.today < 0 ? 'giảm' : 'tăng'} ${tr(Math.abs(f.today))}`)}</div>
${gap.length ? `<p><b>Cần để ý:</b> ${gap.map(g => g.t).join('; ')}.</p>` : ''}${v.length ? `<p><b>Vắng ${v.length} người:</b> ${v.map(p => e(p.full_name) + (p.mark === 'half' ? ' (nửa ngày)' : '')).join(', ')}.</p>` : ''}<p class="dd2-t-date">Lập lúc ${S.now.slice(11)}, ${ngayVN(hom())}</p></div>`;
    }
    async function chupGon() {
        if (typeof window.html2canvas !== 'function') throw new Error('Không nạp được công cụ chụp ảnh. Kiểm tra mạng rồi mở lại màn này.');
        const san = Object.assign(document.createElement('div'), { className: 'dd2-tall-stage', innerHTML: toGon() }), to = san.firstChild, hinh = to.querySelector('img');
        document.body.appendChild(san);
        try {
            if (!hinh.complete) await new Promise(ok => { hinh.onload = hinh.onerror = ok; setTimeout(ok, 15000); });
            // iPhone không vẽ được ảnh trên 16,7 triệu điểm: tờ quá dài thì phóng ít hơn 3 lần.
            const cv = await window.html2canvas(to, { backgroundColor: '#fff', scale: Math.min(3, Math.sqrt(16000000 / (to.offsetWidth * to.offsetHeight))), scrollX: 0, scrollY: 0, onclone: N.duKieu });
            return await new Promise(ok => { cv.toBlob(ok, 'image/png'); });
        } finally { san.remove(); }
    }

    let hangChup = Promise.resolve();       // mỗi lúc chỉ dựng một tờ
    function moGui() {
        const co = {};                      // kiểu tờ → { tep, url }: đổi qua đổi lại không phải dựng lại
        let kieu = 'gon', hong = false, dang = '', lan = 0, soMoi = null;
        /** Số trong ảnh gửi đi phải là số mới nhất, nên lấy lại trước khi dựng tờ đầu tiên. */
        const layAnh = async (k, n) => {
            if (n !== lan || co[k]) return null;
            await (soMoi = soMoi || napMoi());
            await P.yen();
            if (n !== lan) return null;
            bao('Đang dựng ảnh…');
            return k === 'gon' ? chupGon() : C.captureViaFrame(t => { if (n === lan) bao(t); }, true);
        };
        const bao = t => { dang = t; if (con(L)) L.refresh(); };
        const dung = () => {
            const k = kieu, n = ++lan;
            hong = false;
            if (co[k]) { L.refresh(); return; }
            bao('Đang lấy số mới…');
            const viec = () => layAnh(k, n);
            hangChup = hangChup.then(viec, viec);
            hangChup.then(b => {
                if (!b || !con(L)) return;
                co[k] = { tep: new File([b], (k === 'gon' ? 'bao-cao-gon-' : 'bao-cao-') + hom() + '.png', { type: 'image/png' }), url: URL.createObjectURL(b) };
            }, err => { if (n === lan && con(L)) { hong = true; if (!co.gon && !co.ngang) soMoi = null; N.fail(err); } }).then(() => { if (con(L)) L.refresh(); });
        };
        const L = N.open({
            title: 'Gửi báo cáo', x: true, cls: 'co-tw', leave: () => { lan++; Object.values(co).forEach(a => URL.revokeObjectURL(a.url)); },
            body: () => {
                const a = co[kieu], ngang = kieu === 'ngang';
                return thanh(seg([['gon', 'Tờ gọn'], ['ngang', 'Như máy tính']], kieu, 'kieu')) + (a ? `<img class="anh1" src="${a.url}" alt="Ảnh báo cáo sẽ gửi" data-do="to">${ngang ? '<p class="hint" style="text-align:center">Chạm vào ảnh để phóng to</p>'
                    + box('g', 'Ảnh ngang có các khối của màn máy tính, riêng biểu đồ Sản lượng gọn lại thành một dòng. Người nhận mở bằng điện thoại phải phóng to mới đọc được.') : `<p class="hint">Số liệu lúc ${S.now.slice(11)}, ${ngayVN(hom())}. Bấm Gửi đi để chọn Zalo hoặc ứng dụng khác trong máy.</p>`}`
                    : hong ? chuaTai('Chưa dựng được ảnh') : loading(dang));
            },
            foot: () => { const off = !co[kieu]; return foot(btn('Lưu về máy', 'out', 'tai', { do: 'luu', off }) + btn('Gửi đi', 'pri', 'gui', { do: 'gui', off })); },
            on: {
                kieu: k => { if (k !== kieu) { kieu = k; dung(); } },
                lai: () => { dung(); },
                to: () => { N.viewer({ src: co[kieu].url, title: 'Ảnh báo cáo', xoay: kieu === 'ngang' }); },
                luu: () => { Object.assign(document.createElement('a'), { href: co[kieu].url, download: co[kieu].tep.name }).click(); N.toast('Ảnh nằm trong mục Tải xuống của điện thoại.'); },
                gui: () => { P.chiaSe(co[kieu].tep, `Báo cáo sản xuất ${ngayVN(hom())}`); }
            }
        });
        dung();
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    // Hình đã mất trên máy chủ: thay bằng biểu tượng, không để ô vỡ.
    N.el.addEventListener('error', ev => {
        const x = ev.target;
        if (x.tagName === 'IMG' && x.closest('.anhs')) x.replaceWith(Object.assign(document.createElement('span'), { innerHTML: ic('img', 28), title: 'Không tải được ảnh' }));
    }, true);

    N.start(manDau, { ra: () => { if (daGhi) window.location.reload(); } });       // kéo rộng ra khổ máy tính: bản máy tính phải có số vừa đổi
    // Mở lại sau hơn 3 phút, hay bấm Quay lại từ màn khác: lấy số mới.
    P.lamMoi(() => { lamLai().catch(N.fail); }, () => true);
    window.addEventListener('pageshow', ev => { if (ev.persisted) { veCho(); if (N.onPhone()) lamLai().catch(N.fail); } });
    if ((performance.getEntriesByType('navigation')[0] || {}).type === 'back_forward') veCho();
})();
