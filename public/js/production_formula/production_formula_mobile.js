/* =====================================================================
 *  CÔNG THỨC SẢN XUẤT — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, nút, khung trượt, xem hình, chụp ảnh: NVM       (public/js/shared/mobile_app.js)
 *    · Gửi ảnh cho người khác:                      NVPhieu   (public/js/shared/mobile_receipt.js)
 *    · Lệnh máy chủ, tên nguyên liệu, tờ ảnh:       CTSX_CORE (production_formula.js) — đúng những thứ bản máy tính đang dùng.
 *
 *  Màn đầu → Chọn món → Công thức của món (tính cho N · mẻ đã lưu) → Một nguyên liệu → Ảnh của nguyên liệu đó
 *                                         → Đang cân · Gửi ảnh · Ảnh nguyên liệu của món
 *                                         → Lưu thành mẻ → Kết quả → Một mẻ → (nhân thử · sửa mẻ)
 *                                         → Sửa công thức → Kiểm lại trước khi lưu
 *          → Tồn kho
 *
 *  Công thức gốc luôn là của 1 đơn vị, "Tính cho N" chỉ nhân lên để xem. Muốn giữ thì lưu thành mẻ: một bản chép riêng, sau này sửa công thức thì mẻ không đổi.
 *  Máy tính gõ số là ghi ngay. Điện thoại gom mọi chỗ sửa, bấm Lưu mới ghi, một lần (save_recipe, save_batch_edit): rớt mạng giữa chừng thì còn nguyên như cũ.
 *  Người chỉ xem: tìm món, tính số lượng, đánh dấu khi cân, xem ảnh, gửi ảnh. Máy chủ cũng chặn y như vậy.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.CTSX_CORE, P = window.NVPhieu;
    if (!N || !C || !P) return;

    const { e, nf, so, oSo, norm, ngayVN, homNay, ic, goIc, btn, mini, foot, sec, row, line, menu, chip, box, add, tabs, empty, loading, field, fld, step, tick, paging } = N;
    const suaDuoc = C.canEdit;      // chỉ có quyền xem thì ẩn hết nút ghi

    N.icon({
        gui: '<path d="M20.5 3.5L3 10.5l6.5 3 3 6.5z"/><path d="M20.5 3.5l-11 10"/>',
        binh: '<path d="M10 3.5v6L5 18a1.7 1.7 0 0 0 1.5 2.5h11A1.7 1.7 0 0 0 19 18l-5-8.500v-6"/><path d="M8.500 3.500h7M7.500 15h9"/>',
        chep: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
        len: '<path d="M6 15l6-6 6 6"/>', luu: '<path d="M12 4v11M7 10.500l5 5 5-5"/><path d="M5 20h14"/>', ten: '<path d="M5 6h14M12 6v13"/>'
    });

    // .giay = tờ sẽ gửi đi: luôn là giấy trắng, kể cả giao diện tối.
    N.css(`.ct main{padding-top:0;scroll-padding-top:130px}.dau{position:sticky;top:0;z-index:2;align-self:stretch;margin:0 calc(50% - 50vw);padding:11px calc(50vw - 50%) 12px;background:var(--the);border-bottom:1px solid var(--vien)}.dau>b{display:block;font-size:17px;line-height:1.3;overflow-wrap:anywhere}.dau>small{display:block;margin-top:2px;line-height:1.45;overflow-wrap:anywhere}
.seg{display:flex;margin-top:10px;padding:3px;border-radius:11px;background:var(--g1)}.seg button{flex:1;height:44px;border-radius:9px;text-align:center;font-weight:600;color:var(--chu2);white-space:nowrap}.seg .on{background:var(--the);color:var(--lachu);font-weight:700;box-shadow:0 1px 2px rgba(0,0,0,.18)}
.dau+.tc .row{border:0;padding:10px 2px 8px}.dau+.tc .l{color:var(--chu);font-weight:600;font-size:15px}.dv{flex:none;max-width:40%;font-weight:600;overflow-wrap:anywhere}.tc .step input{width:66px}.tc .l{flex:0 1 auto}.tc .qk{gap:6px;padding:0 0 12px}.tc .qk button{padding:0}
.st{align-items:center}.so{flex:none;width:19px;font-size:13px;font-weight:600;color:var(--mo);text-align:center}.q{flex:none;max-width:52%;text-align:right;font-size:19px;font-weight:700;line-height:1.2;overflow-wrap:anywhere}.q small{font-size:13.5px;font-weight:600;color:var(--chu2);margin-left:3px}.q.nho{font-size:16px}
.loc{display:flex;align-items:center;gap:8px;height:44px;margin:-10px 0;font-size:13px;font-weight:600;color:var(--chu2)}.loc .tick{width:22px;height:22px;border-radius:6px}.xh{height:44px;margin:-10px 0;color:var(--lachu);font-weight:700;font-size:13.5px}
.ghi{display:flex;width:100%;gap:9px;align-items:flex-start;padding:11px 12px;border:1px solid var(--y2);border-radius:12px;background:var(--ny);color:var(--nychu);font-size:14px;line-height:1.45}.ghi>span{flex:1;min-width:0;overflow-wrap:anywhere;white-space:pre-line}.ghi svg{margin-top:1px}
.can{display:flex;width:100%;align-items:center;gap:13px;padding:13px 2px;border-bottom:1px solid var(--vien);min-height:66px}.can .tick{width:34px;height:34px;border-radius:9px}.can .mt>b{font-size:16px}.can .q{font-size:23px}.can.roi .mt>b,.can.roi .q,.can.roi .q small{color:var(--mo);font-weight:500}.can.roi .mt>b{text-decoration:line-through}.tdo{height:9px;border-radius:9px;background:var(--vien);overflow:hidden;margin-top:9px}.tdo i{display:block;height:100%;background:var(--xanh);border-radius:9px}
.dai{display:flex;gap:9px;padding:12px 0}.dai button{position:relative;width:92px;height:92px;flex:none;border-radius:11px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:var(--xam);color:var(--mo);font-size:12.5px;font-weight:700;text-align:center}.dai .them{border:1.5px dashed var(--xanh);background:none;color:var(--lachu)}.dai em{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(17,24,39,.55);color:#fff;font-style:normal;font-size:18px}.dai img,.ga img{width:100%;height:100%;object-fit:cover;display:block}
.ba{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;padding:12px 0}.ba span+span{border-left:1px solid var(--vien)}.ba b{display:block;font-size:17px;margin-top:3px;overflow-wrap:anywhere}
.ga{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;width:100%}.ga figure{margin:0;min-width:0;display:flex;flex-direction:column;background:var(--the);border:1px solid var(--vien);border-radius:12px;overflow:hidden}.ga .im{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;width:100%;height:138px;background:var(--xam);color:var(--chu3);font-size:13px;font-weight:600;text-align:center;position:relative;overflow:hidden}.ga .ch{color:var(--lachu);background:var(--o);font-weight:700}
.ga figcaption{flex:1;display:flex;align-items:center;min-height:46px;border-top:1px solid var(--vien);font-size:13.5px;font-weight:600;line-height:1.3}.cap{flex:1;min-width:0;min-height:46px;display:flex;align-items:center;padding:6px 6px 6px 11px;overflow-wrap:anywhere}.xoa1{width:44px;height:46px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--dochu)}.phu1{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:rgba(17,24,39,.62);color:#fff;font-weight:700}.phu1 .quay{color:#fff}
.giay{width:100%;background:#fff;color:#111827;border:1px solid #D1D5DB;border-top:7px solid #1E6B34;border-bottom:7px solid #1E6B34;padding:10px 13px 13px}.giay small{color:#4B5563}.tod{display:flex;align-items:center;gap:10px;width:100%;padding-bottom:9px;border-bottom:2px solid #2E7D32;color:#1B5E20}.tod img{width:42px;height:42px;object-fit:contain;flex:none}.tod span{flex:1;min-width:0}.tod b{display:block;font-size:14px;font-weight:800;overflow-wrap:anywhere}.tod small{display:block;font-size:11px;line-height:1.35;white-space:pre-line}.tot{text-align:center;padding:10px 0 9px}.tot small{letter-spacing:.8px;font-weight:700;font-size:11.5px}.tot b{display:block;font-size:17px;font-weight:800;margin-top:2px;overflow-wrap:anywhere}
.giay table{width:100%;border-collapse:collapse;font-size:13.5px}.giay th{background:#E3F1E3;color:#1B5E20;font-size:12px;padding:7px 5px;text-align:left}.giay td{padding:0 5px;height:45px;border-bottom:1px solid #E5E7EB;overflow-wrap:anywhere}.giay th:first-child,.giay td:first-child{width:32px;text-align:center}.giay th:last-child{text-align:right}.giay td:last-child{width:88px}.oq{width:100%;height:44px;border:0;border-bottom:1.5px dashed #2E7D32;border-radius:0;padding:0 4px;background:none;color:#111827;font-size:16px;font-weight:700;text-align:right}.oq:focus{background:#E8F5EC}.tos{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:11px 4px 4px;font-weight:700}.tos b{font-size:19px;font-weight:800;color:#C62828}.giay p{margin-top:6px;padding:8px 10px;border-radius:8px;background:#FFF8EC;color:#8A3F06;font-size:12.5px;line-height:1.45;white-space:pre-line;overflow-wrap:anywhere}
.khoi{display:flex;flex-direction:column;gap:8px}.the2{padding:12px 13px}.the2 .h{display:flex;align-items:center;gap:8px}.the2 .h b{flex:1;min-width:0;font-size:15.5px;overflow-wrap:anywhere}.the2 small{display:block;margin-top:4px;line-height:1.45;overflow-wrap:anywhere}button.the2:active{background:var(--xam)}.nx{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:9px;padding:0 0 0 12px;border-radius:10px;background:var(--ny);color:var(--nychu);font-weight:600}.nx button{height:44px;padding:0 14px;font-weight:700;color:var(--lachu)}
.nhl{display:flex;align-items:center;gap:9px;padding:4px 0 10px}.nhl .step{margin:0;flex:1}.nhl .step input{flex:1;width:60px;font-size:20px}.nhl .qk{flex:none}.nhl .qk button{min-width:52px;padding:0 8px}.luoi5{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;padding:4px 0 8px}.luoi5 button{height:46px;border:1px solid var(--vien2);border-radius:10px;text-align:center;font-weight:700;font-size:15px}.luoi5 .on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}
.ds{padding:0 2px}.ds.vua{background:var(--moi);margin:0 -12px;padding:0 14px;width:auto}.sx{flex:none;display:flex;flex-direction:column;margin-left:-6px}.sx button{width:44px;height:44px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;color:var(--chu2)}.sx button+button{align-items:flex-start;padding:5px 0 0}.sx button:disabled{opacity:.28}.tx{flex:1;min-width:0;align-self:stretch;display:flex;align-items:center;gap:10px;padding:8px 0}.vs{flex:none;min-width:88px;max-width:50%;min-height:46px;border:1px solid var(--vien2);border-radius:10px;background:var(--o);display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:0 11px;font-size:17px;font-weight:700;text-align:right;overflow-wrap:anywhere}.vs small{font-size:13px;font-weight:600;color:var(--chu2)}.vs.dx{border-color:var(--xanh);background:var(--chon)}.mt b i{font-style:normal;font-weight:400;color:var(--chu3)}
.cum{display:flex;align-items:center;gap:8px;padding:11px 2px;border-bottom:1px solid var(--vien)}.cum>span{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}.cum s{color:var(--mo);flex:none}.cum b{color:var(--lachu);font-size:15.5px;flex:none}.gop{display:flex;gap:10px;align-items:center}.rong{text-align:center;padding:52px 24px 40px;color:var(--chu3)}.rong svg{color:var(--mo)}.rong b{display:block;font-size:17px;color:var(--chu);margin:12px 0 5px}.rong p{line-height:1.5}.cho-go{flex:none;width:18px}`);

    /* ---------- Số lượng ---------- */
    const lam = (n, d) => { const k = Math.pow(10, d); return Math.round(n * k) / k || 0; };
    /** [số, đơn vị] để đọc. Dưới 1 kg thì theo gam như bản máy tính, làm tròn vừa đủ để cân. */
    function doc(n, dv) {
        const a = Math.abs(lam(n, 6));
        if (a && a < 1 && C.isKg(dv)) return [lam(n * 1000, a < 0.001 ? 3 : 2), 'g'];
        return [lam(n, a && a < 0.01 ? 6 : 3), dv || ''];
    }
    const sl = (n, dv) => { const [a, b] = doc(n, dv); return nf(a, 6) + (b ? ' ' + e(b) : ''); };
    const soTo = (n, dv) => { const [a, b] = doc(n, dv); return `${nf(a, 6)}<small>${e(b)}</small>`; };
    const q = (n, dv, nho) => `<span class="q${nho ? ' nho' : ''}">${soTo(n, dv)}</span>`;
    const DON_VI = { kg: ['kl', 1000], g: ['kl', 1], gr: ['kl', 1], gram: ['kl', 1], gam: ['kl', 1], l: ['tt', 1000], 'lít': ['tt', 1000], ml: ['tt', 1] };
    /** 1 đơn vị a bằng mấy đơn vị b. null: không quy ra nhau được, đừng so. */
    function bang(a, b) {
        const x = String(a || '').trim().toLowerCase(), y = String(b || '').trim().toLowerCase(), m = DON_VI[x], n = DON_VI[y];
        return x === y ? 1 : m && n && m[0] === n[0] ? m[1] / n[1] : null;
    }
    /** Một thành phần để đọc, đã nhân n lần. r = dòng của công thức hoặc của mẻ: mẻ có thể ghi theo bao, có tên tự ghi, và đơn vị lúc lưu có khi khác đơn vị kho bây giờ. */
    function muc(r, n) {
        const can = lam(r.quantity * n, 6), goc = r.unit || '', quy = !!r.conv_unit && r.conv_ratio > 0;
        const kho = r.material_unit === undefined ? goc : r.material_unit || '', k = r.is_custom ? null : bang(goc, kho);
        return {
            k: String(r.pm_id || r.item_id), id: r.material_id, ten: r.is_custom ? r.display_name : C.nameOf(r), tuGhi: !!r.is_custom, nl: !!r.is_custom || C.isRaw(r.classification),
            can, goc, quy, sl: quy ? can / r.conv_ratio : can, dv: quy ? r.conv_unit : goc, ton: r.stock, kho, thieu: k === null ? 0 : Math.max(0, lam(can * k - r.stock, 6))
        };
    }
    /** Dòng nhỏ dưới tên: tồn kho; không đủ thì ghi rõ thiếu bao nhiêu. */
    function phuTon(m) {
        if (m.tuGhi) return '<small>Tên tự ghi, không có trong kho</small>';
        const la = m.quy ? `Là ${sl(m.can, m.goc)} · ` : '', ton = sl(m.ton, m.kho);
        if (!m.can) return `<small><b class="or">Chưa có số lượng</b> · tồn ${ton}</small>`;
        return m.thieu ? `<small class="dt">${la}<b>${la ? 'thiếu' : 'Thiếu'} ${sl(m.thieu, m.kho)}</b> · tồn ${ton}</small>` : `<small>${la}${la ? 'tồn' : 'Tồn'} ${ton}</small>`;
    }
    const dongNl = (m, i) => {
        const ruot = `<span class="so">${i + 1}</span><span class="mt"><b>${e(m.ten)}</b>${phuTon(m)}</span>${q(m.sl, m.dv)}`;
        return m.tuGhi ? `<div class="nl">${ruot}<i class="cho-go"></i></div>` : `<button type="button" class="nl" data-do="nl" data-id="${m.id}">${ruot}${goIc}</button>`;
    };

    /* ---------- Mảnh dùng chung ---------- */
    /** Tên món đứng yên dưới tiêu đề khi cuộn. them = phần nằm thêm bên dưới. */
    const dauMon = (ten, phu, them) => `<div class="dau"><b>${e(ten)}</b>${phu ? `<small>${phu}</small>` : ''}${them || ''}</div>`;
    const ghiChu = (t, sua) => (!t.trim() ? '' : sua ? `<button type="button" class="ghi" data-do="ghichu" aria-label="Sửa ghi chú">${ic('note', 19)}<span>${e(t)}</span>${ic('pen', 18, 'var(--lachu)')}</button>` : `<div class="ghi">${ic('note', 19)}<span>${e(t)}</span></div>`);
    const thuongGoi = (ten, goi) => (goi && norm(goi) !== norm(ten) ? 'Thường gọi: ' + e(goi) : '');
    const xN = n => 'x' + nf(n, 2);
    const tenMe = b => (b.label || '').trim() || 'Mẻ ' + xN(b.multiplier);
    const tenTep = (dau, ten) => `${dau}-${norm(ten).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}.png`;

    /** Đang gõ số: chỉ vẽ lại chân màn và các phần data-p ăn theo, không đụng ô đang gõ. */
    const veChan = L => { L.$(L.khung ? '.sheet>.fb' : 'footer').innerHTML = L.chan = L.o.foot(L); };

    const mucKieuTen = () => { const goi = C.nameMode() === 'common'; return { id: 'kieu', i: 'swap', t: goi ? 'Hiện tên hệ thống' : 'Hiện tên thường gọi', s: goi ? 'Đang hiện tên thường gọi' : 'Đang hiện tên hệ thống' }; };
    const doiKieuTen = () => { C.setNameMode(C.nameMode() === 'common' ? 'standard' : 'common'); N.refresh(); };

    // Ảnh hỏng, ảnh đã mất trên máy chủ: thay bằng biểu tượng, không để ô vỡ.
    N.el.addEventListener('error', ev => {
        const x = ev.target, o = x.tagName === 'IMG' && x.closest('.dai button,.ga .im');
        if (o) x.replaceWith(Object.assign(document.createElement('span'), { innerHTML: ic('img', 26), title: 'Không tải được ảnh' }));
    }, true);

    /* ---------- Số liệu đã tải: các lớp đang mở cùng đọc ở đây, sửa một chỗ thì mọi lớp thấy số mới ---------- */
    const mon = new Map();        // mã món → { id, sp, ct: thành phần, ghi, me: các mẻ đã lưu, v: dấu vân tay để biết người khác vừa sửa }
    const cacMe = new Map();      // mã mẻ → mẻ kèm từng dòng
    const nl = new Map();         // mã nguyên liệu → thông tin
    const anh = new Map();        // mã nguyên liệu → [{ id, file_path }]
    let nha = null;               // màn đầu: { products, plan }
    let kho = null, khoLuc = 0;   // danh mục nguyên vật liệu, thành phẩm kèm tồn
    let dangSua = () => [];       // các dòng đang nằm trong màn sửa
    let cuoi = 0, moMayTinh = 0, daGhi = false;      // món xem sau cùng · món đã mở sẵn ở bản máy tính · điện thoại vừa ghi gì đó

    const monCua = id => nha && nha.products.find(p => p.id === id);
    /** Số thành phần, số mẻ ghi ở danh sách món. */
    const demLai = x => { const p = monCua(x.id); if (p) { p.n = x.ct.length; p.batches = x.me.length; } };
    function nhanMon(r) {
        const x = { id: Number(r.product.id), sp: r.product, ct: r.recipe, ghi: r.note || '', me: r.batches, v: r.version };
        mon.set(x.id, x);
        demLai(x);
        return x;
    }
    const napMon = id => C.call('get_recipe', { product_id: id }).then(nhanMon);
    const napMe = bid => C.call('get_batch', { batch_id: bid }).then(r => { cacMe.set(bid, r.data); return r.data; });
    function nhanDsMe(pid, ds) { const x = mon.get(pid); if (x) { x.me = ds; demLai(x); } daGhi = true; }
    /** Một nguyên liệu nằm ở nhiều món, nhiều mẻ: đổi ở mọi chỗ đang giữ. */
    function moiDong(mid, f) {
        const g = r => { if (r.material_id === mid) f(r); };
        mon.forEach(x => x.ct.forEach(g));
        cacMe.forEach(b => b.items.forEach(g));
        dangSua().forEach(r => g(r.m));
    }
    function nhanAnh(mid, ds) { anh.set(mid, ds); moiDong(mid, r => { r.image_count = ds.length; }); }
    const napAnh = mid => C.call('list_material_images', { material_id: mid }).then(r => nhanAnh(mid, r.data));
    const napNl = mid => Promise.all([C.call('get_material_info', { material_id: mid }), napAnh(mid)]).then(([r]) => { nl.set(mid, r.data); });
    function layKho(moi) {
        if (kho && !moi && Date.now() - khoLuc < 180000) return Promise.resolve(kho);
        return C.call('phone_stock').then(r => {
            [r.materials, r.products].forEach(ds => ds.forEach(m => { m.tim = norm(m.name + ' ' + m.common); }));
            kho = r; khoLuc = Date.now();
            return kho;
        });
    }
    const tenKho = m => C.nameOf({ material_name: m.name, common_material_name: m.common });

    /* =================================================================
     *  MÀN ĐẦU, TÌM MÓN, TỒN KHO
     * ================================================================= */
    let loiNha = false;
    /** Tải lại thì ghi đè lên từng món đang có: danh sách chọn món đang mở cũng thấy số mới. */
    const napNha = im => C.call('phone_home').then(r => { r.products = r.products.map(p => Object.assign(monCua(p.id) || {}, p)); nha = r; loiNha = false; }, err => { loiNha = !nha; if (!im || loiNha) N.fail(err); }).then(N.refresh);
    const CHUA_CO = '<b class="or">Chưa có công thức</b>';

    const manDau = {
        title: 'Công thức sản xuất', live: true,
        search: { ph: 'Tìm món cần xem công thức…', go: 'tim' },
        body: () => {
            if (!nha) return loiNha ? P.chuaTai('Chưa tải được danh sách món') : loading();
            const kh = nha.plan, nay = kh && kh.date === homNay(), gan = C.recent().map(r => monCua(Number(r.id))).filter(Boolean).slice(0, 6);
            return (kh ? sec(nay ? 'Làm hôm nay' : 'Kế hoạch sản xuất', kh.items.map((p, i) => line(e(p.name), (monCua(p.id) || {}).n ? '' : CHUA_CO, `<span class="q nho">${nf(p.qty)}<small>${e(p.unit)}</small></span>${goIc}`, { do: 'kehoach', id: i })).join('')
                    || '<p class="hint">Chưa có món nào trong kế hoạch.</p>', kh.date ? `<small>${nay ? 'Kế hoạch' : 'Ngày'} ${P.ngayGon(kh.date)}</small>` : '') : '')
                + (gan.length ? sec('Đã xem gần đây', gan.map(p => line(e(p.name), '', goIc, { i: 'hist', ic: 'var(--mo)', do: 'mon', id: p.id })).join('')) : '')
                + sec('', menu('box', 'Tồn kho', 'Nguyên vật liệu, thành phẩm', { do: 'ton', c: 'cg' }));
        },
        on: {
            lai: () => napNha(),
            tim: id => { timMon(id === 'noi'); },
            kehoach: i => { const p = nha.plan.items[i]; moMon(p.id, p.qty); },
            mon: id => { moMon(Number(id)); },
            ton: () => { moTon(); }
        }
    };

    function timMon(noi) {
        if (!nha) { N.toast('Đang tải danh sách món, chờ một chút.'); return; }
        N.choose({
            title: 'Chọn món', ph: 'Tên món hoặc mã…', noi, live: true, items: nha.products, text: p => `${p.name} ${p.common} ${p.code}`, note: 'Chưa thấy thì gõ thêm chữ. Gõ không dấu cũng tìm được.',
            line: (p, o) => line(e(p.name), [thuongGoi(p.name, p.common), p.n ? `${p.n} thành phần${p.batches ? ` · ${p.batches} mẻ đã lưu` : ''}` : CHUA_CO].filter(Boolean).join('<br>'), goIc, o),
            run: p => { moMon(p.id); return false; }      // ở lại danh sách: xem xong bấm Quay lại là về đúng chỗ đang tìm
        });
    }

    function moTon() {
        let loai = 'materials', kw = '', loi = false;
        const loc = k => kho[k].filter(m => !kw || m.tim.indexOf(kw) >= 0);
        const tai = () => layKho(true).then(() => { loi = false; }, err => { loi = !kho; N.fail(err); }).then(N.refresh);
        N.open({
            title: 'Tồn kho', live: true, moiLai: () => layKho(true).then(N.refresh, () => {}),
            search: { ph: 'Tìm nguyên liệu, thành phẩm…', input: (v, L) => { kw = norm(v); L.refresh(); } },
            body: L => {
                if (!kho) return loi ? P.chuaTai('Chưa tải được tồn kho') : loading();
                const ds = loc(loai), p = paging(L, ds, 20), dem = k => (kw ? ` · ${loc(k).length}` : '');
                return tabs([['materials', 'Nguyên vật liệu' + dem('materials')], ['products', 'Thành phẩm' + dem('products')]], loai, 'loai')
                    + (ds.length ? sec(`${kw ? 'Tìm thấy' : 'Tất cả'} · ${ds.length}`, p.ds.map(m => line(e(loai === 'materials' ? tenKho(m) : m.name), loai === 'materials' ? e(m.cls) || 'Chưa phân loại' : thuongGoi(m.name, m.common),
                        `<span class="q nho${m.stock > 0 ? '' : ' dt'}">${soTo(m.stock, m.unit)}</span>${goIc}`, { do: 'mo', id: m.id })).join('')) + p.html : empty('find', 'Không tìm thấy', 'Thử gõ ngắn hơn hoặc xem bên kia.'));
            },
            on: {
                lai: tai,
                loai: (k, L) => { loai = k; L.page = 1; L.refresh(); },
                mo: id => { if (loai === 'materials') moNl(Number(id)); else moMon(Number(id)); }
            }
        });
        tai();
    }

    /* =================================================================
     *  CÔNG THỨC CỦA MỘT MÓN
     * ================================================================= */
    const NHANH = [1, 10, 20, 50, 100, 200], N_MAX = 9999999;

    /** n0: mở ra là tính sẵn cho chừng ấy (số theo kế hoạch). tuNgoai: mở thẳng từ trang khác, bấm Quay lại là về trang đó. */
    function moMon(id, n0, tuNgoai) {
        let n = n0 > 0 ? n0 : 1, tab = 'ct', chi = false, loi = false, nho = false;
        const d = () => mon.get(id), dv = () => e(d().sp.unit || '');
        const coLoc = () => d().ct.some(r => C.isRaw(r.classification)) && d().ct.some(r => !C.isRaw(r.classification));
        const ds = () => d().ct.filter(r => !chi || C.isRaw(r.classification)).map(r => muc(r, n));
        const tai = im => napMon(id).then(x => { loi = false; if (!nho) { nho = true; C.remember(x.sp); } }, err => { loi = !d(); if (!im || loi) N.fail(err); }).then(N.refresh);

        const nhanh = () => NHANH.map(k => `<button type="button"${k === n ? ' class="on" aria-pressed="true"' : ''} data-do="n" data-id="${k}">${k}</button>`).join('');
        const tinhCho = () => `<section class="sec tc"><div class="row"><span class="l">Tính cho</span>${step('n', n, { min: 1, nhan: 'Tính cho bao nhiêu ' + (d().sp.unit || 'sản phẩm') })}<span class="dv">${dv()}</span></div><div class="qk" data-p="nhanh">${nhanh()}</div></section>`;
        const nutLoc = () => (coLoc() ? `<button type="button" class="loc" role="checkbox" aria-checked="${chi}" data-do="chi">Chỉ nguyên liệu<span class="tick${chi ? ' on' : ''}">${ic('ok', 14)}</span></button>` : '');
        const thanhPhan = () => { const r = ds(); return sec(`Thành phần · ${r.length}`, r.map(dongNl).join('') + (n !== 1 ? add('Cân tới đâu đánh dấu tới đó', 'ok', 'can') : ''), nutLoc()); };
        const congThuc = () => {
            if (!d().ct.length) {
                return `<section class="sec rong">${ic('binh', 46)}<b>Chưa có công thức</b><p>${suaDuoc ? `Nhập thành phần cho 1 ${dv() || 'sản phẩm'}. Sau đó cần bao nhiêu máy tự nhân lên.` : 'Người được sửa màn này nhập xong thì mở lại để xem.'}</p></section>` + ghiChu(d().ghi, suaDuoc);
            }
            return tinhCho() + ghiChu(d().ghi, suaDuoc) + `<div data-p="ds">${thanhPhan()}</div>`;
        };
        const dsMe = () => (d().me.length ? d().me.map(b => `<button type="button" class="sec the2" data-do="me" data-id="${b.id}"><span class="h"><b>${e(tenMe(b))}</b>${chip(xN(b.multiplier), 'g')}${goIc}</span><small>Lưu ${ngayVN(b.created_at)} · ${b.item_count} thành phần</small>${(b.note || '').trim() ? `<small>${e(b.note)}</small>` : ''}</button>`).join('')
            + (suaDuoc ? '<p class="hint">Muốn thêm mẻ: sang Công thức, đổi số ở ô “Tính cho” rồi bấm Lưu thành mẻ.</p>' : '')
            : empty('binh', 'Chưa có mẻ nào được lưu', suaDuoc ? 'Sang Công thức, đổi số ở ô “Tính cho” rồi bấm Lưu thành mẻ.' : ''));

        const suaGhi = () => suaGhiChu({
            cu: d().ghi, nhac: 'Ghi chú đi theo món: lần nào tính cũng hiện, ảnh gửi đi cũng có.',
            luu: t => C.call('save_note', { product_id: id, note: t }).then(() => { d().ghi = t; daGhi = true; })
        });
        async function tuyChon() {
            const x = d(), co = x.ct.filter(r => r.image_count > 0);
            const v = await N.options({ title: 'Công thức', items: [
                x.ct.length && { id: 'anh', i: 'img', t: 'Xem ảnh nguyên liệu', s: co.length ? `${co.reduce((t, r) => t + r.image_count, 0)} ảnh của ${co.length} nguyên liệu` : 'Chưa có ảnh nào' },
                mucKieuTen(),
                suaDuoc && { id: 'ghi', i: 'note', t: x.ghi.trim() ? 'Sửa ghi chú' : 'Thêm ghi chú' },
                suaDuoc && { id: 'sua', i: 'pen', t: `Sửa công thức 1 ${dv() || 'sản phẩm'}`, s: 'Đổi số lượng, thêm, bỏ, xếp thứ tự' }
            ].filter(Boolean) });
            if (v === 'anh') moAnhMon({ pid: id, ten: x.sp.product_name, rows: x.ct });
            if (v === 'kieu') doiKieuTen();
            if (v === 'ghi') suaGhi();
            if (v === 'sua') suaCongThuc(id);
        }

        const L = N.open({
            title: 'Công thức', cls: 'ct', live: true, moiLai: () => tai(true), veTruoc: tuNgoai,
            more: () => { if (d()) tuyChon(); },
            body: () => {
                const x = d(), kh = nha && nha.plan && nha.plan.date === homNay() && nha.plan.items.find(p => p.id === id);
                if (!x) return loi ? P.chuaTai('Chưa tải được công thức') : loading();
                const nut = (k, t) => `<button type="button"${tab === k ? ' class="on" aria-pressed="true"' : ''} data-do="tab" data-id="${k}">${t}</button>`;
                return dauMon(x.sp.product_name, [thuongGoi(x.sp.product_name, x.sp.common_product_name), !x.ct.length && kh ? `Kế hoạch hôm nay: ${nf(kh.qty)} ${dv()}` : ''].filter(Boolean).join('<br>'),
                    x.ct.length || x.me.length ? `<div class="seg">${nut('ct', 'Công thức')}${nut('me', 'Mẻ đã lưu' + (x.me.length ? ' · ' + x.me.length : ''))}</div>` : '') + (tab === 'ct' ? congThuc() : dsMe());
            },
            foot: () => {
                if (!d() || tab === 'me') return '';
                if (!d().ct.length) return suaDuoc ? foot(btn('Nhập công thức', 'pri', 'plus', 'sua')) : '';
                return n === 1 ? foot(btn('Gửi ảnh', 'pri', 'gui', 'gui'))
                    : foot((suaDuoc ? btn('Lưu thành mẻ', 'out', 'luu', 'luume') : '') + btn('Gửi ảnh', 'pri', 'gui', 'gui'), `<div class="ft"><span>Tổng thành phẩm</span><b>${nf(n, 2)} ${dv()}</b></div>`);
            },
            input: (f, x) => { const v = lam(so(x.value), 2); if (v > 0) { n = Math.min(N_MAX, v); L.set('nhanh', nhanh()); L.set('ds', thanhPhan()); veChan(L); } },
            change: (f, x) => { x.value = oSo(n); L.refresh(); },      // gõ chữ, để trống: trả về số đang tính
            on: {
                lai: () => tai(),
                tab: k => { tab = k; L.refresh(); L.$('main').scrollTop = 0; },
                n: k => { n = Number(k); L.refresh(); },
                chi: () => { chi = !chi; L.refresh(); },
                nl: mid => { moNl(Number(mid), id); },
                me: bid => { moMe(Number(bid), id); },
                ghichu: () => { suaGhi(); },
                sua: () => { suaCongThuc(id); },
                can: () => { moCan({ khoa: `m${id}:${n}`, bao: `${nf(n, 2)} ${d().sp.unit || ''}`.trim(), ten: d().sp.product_name, ghi: d().ghi, ds: ds() }); },
                gui: () => { moGui({ ten: d().sp.product_name, ds: d().ct.map(r => muc(r, n)), chi, tong: n, dv: d().sp.unit, ghi: d().ghi, goc: 'công thức' }); },
                luume: () => { luuMe(id, n, chi, L); }
            }
        });
        cuoi = id;
        tai(!!d());
    }

    /** o = { cu, nhac, luu(chữ) → Promise } */
    function suaGhiChu(o) {
        const cu = o.cu.trim(), ghi = (t, L) => o.luu(t).then(() => { L.close(); N.refresh(); N.toast(t ? 'Đã lưu ghi chú.' : 'Đã xóa ghi chú.'); });
        const L = N.sheet({
            title: cu ? 'Sửa ghi chú' : 'Thêm ghi chú', focus: 'ghi',
            body: () => field('Ghi chú', 'ghi', cu, 'vanban', { dong: 5, max: 2000 }) + `<p class="hint">${o.nhac}</p>`,
            foot: () => (cu ? btn('Xóa', 'red', 'bin', 'xoa') : btn('Thôi', 'out', '', '_dong')) + btn('Lưu', 'pri', 'ok', 'luu'),
            dirty: () => L.val('ghi') !== cu && { title: 'Bỏ ghi chú đang gõ?' },
            on: {
                xoa: () => { N.ask({ title: 'Xóa ghi chú?', text: e(cu), ok: 'Xóa', kind: 'dan', icon: 'bin', run: () => o.luu('') }).then(ok => { if (ok) { L.close(); N.refresh(); N.toast('Đã xóa ghi chú.'); } }); },
                luu: () => { const t = L.val('ghi'); if (t !== cu) return ghi(t, L); L.close(); return null; }
            }
        });
    }

    /* ---------- Đang cân: cân tới đâu đánh dấu tới đó ----------
     * Dấu tích nhớ trong điện thoại này, theo món và số đang tính (hoặc theo mẻ). Công thức vừa đổi số thì dòng đó phải cân lại: dấu chỉ còn giá trị khi số lượng y như lúc tích. */
    const KHO_CAN = 'pf_can_v1', HAN_CAN = 2 * 86400000;
    const docCan = () => { try { return JSON.parse(localStorage.getItem(KHO_CAN)) || {}; } catch (err) { return {}; } };
    function ghiCan(khoa, dau) {
        const k = docCan();
        Object.keys(k).forEach(x => { if (!(Date.now() - k[x].luc < HAN_CAN)) delete k[x]; });
        if (dau && Object.keys(dau).length) k[khoa] = { luc: Date.now(), dau }; else delete k[khoa];
        try { localStorage.setItem(KHO_CAN, JSON.stringify(k)); } catch (err) { /* máy không cho cất: dấu còn tới khi đóng màn */ }
    }
    /** o = { khoa, bao: '144 gói', ten, ghi, ds: [mục] } */
    function moCan(o) {
        const cu = docCan()[o.khoa], con = cu && Date.now() - cu.luc < HAN_CAN ? cu.dau : {}, dau = {};
        o.ds.forEach(m => { if (con[m.k] === m.can) dau[m.k] = m.can; });
        const xong = () => Object.keys(dau).length;
        let khoaMan = null, dangMo = true, vua = '', luc = 0;
        function giuSang() {
            if (!navigator.wakeLock || document.hidden || !dangMo) return;
            navigator.wakeLock.request('screen').then(k => {
                if (!dangMo) { k.release(); return; }
                khoaMan = k;
                k.addEventListener('release', () => { khoaMan = null; if (dangMo) L.refresh(); });
                L.refresh();
            }).catch(() => {});      // máy đang tiết kiệm pin, trang không phải https: thôi, màn không hứa nữa
        }
        const L = N.open({
            title: 'Đang cân, ' + o.bao, x: true, cls: 'ct',
            body: () => dauMon(o.ten, `Đã cân ${xong()} / ${o.ds.length}`, `<div class="tdo"><i style="width:${xong() / o.ds.length * 100}%"></i></div>`) + ghiChu(o.ghi)
                + sec('', o.ds.map(m => { const r = m.k in dau; return `<button type="button" class="can${r ? ' roi' : ''}" role="checkbox" aria-checked="${r}" data-do="roi" data-id="${m.k}"><span class="tick${r ? ' on' : ''}">${ic('ok', 22)}</span><span class="mt"><b>${e(m.ten)}</b>${r || !(m.thieu || m.quy || !m.can) ? '' : phuTon(m)}</span>${q(m.sl, m.dv)}</button>`; }).join(''))
                + `<p class="hint">${khoaMan ? 'Màn hình không tự tắt khi đang mở màn này. ' : ''}Dấu tích chỉ nhớ trong điện thoại này, không trừ kho.</p>`,
            foot: () => foot(btn('Bỏ hết dấu', 'out', '', { do: 'bo', off: !xong() }) + btn('Xong', 'pri', 'ok', 'xong')),
            on: {
                roi: k => {
                    if (k === vua && Date.now() - luc < 350) return;      // chạm nhanh hai lần vào một dòng: vẫn là một lần tích
                    vua = k; luc = Date.now();
                    if (k in dau) delete dau[k]; else dau[k] = o.ds.find(m => m.k === k).can;
                    ghiCan(o.khoa, dau);
                    L.refresh();
                },
                bo: () => { N.ask({ title: 'Bỏ hết dấu?', text: `${xong()} dòng đã đánh dấu sẽ thành chưa cân.`, ok: 'Bỏ hết dấu' }).then(ok => { if (ok) { Object.keys(dau).forEach(k => delete dau[k]); ghiCan(o.khoa); L.refresh(); } }); },
                xong: () => {
                    const het = xong() === o.ds.length;
                    if (het) ghiCan(o.khoa);
                    L.close();
                    if (xong()) N.toast(het ? `Đã cân đủ ${o.ds.length} thành phần.` : `Mới cân ${xong()} / ${o.ds.length}. Mở lại vẫn còn dấu tích.`);
                }
            },
            leave: () => { dangMo = false; document.removeEventListener('visibilitychange', giuSang); if (khoaMan) khoaMan.release().catch(() => {}); }
        });
        document.addEventListener('visibilitychange', giuSang);
        giuSang();
    }

    /* =================================================================
     *  GỬI ẢNH CÔNG THỨC
     * ================================================================= */
    function taiVe(tep) {
        const url = URL.createObjectURL(tep);
        Object.assign(document.createElement('a'), { href: url, download: tep.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        N.toast('Ảnh nằm trong mục Tải xuống của điện thoại.');
    }
    /** Xem trước tờ sẽ gửi, sửa số ngay trên tờ (chỉ đổi trên ảnh). o = { ten, ds: [mục], chi, tong, dv, ghi, goc: 'công thức' | 'mẻ' } */
    function moGui(o) {
        const dong = o.ds.map(m => { const [a, b] = doc(m.sl, m.dv); return { ten: m.ten, dv: b, sl: oSo(a), nl: m.nl }; });
        const coLoc = dong.some(r => r.nl) && dong.some(r => !r.nl), tong = oSo(lam(o.tong, 2));
        let chi = coLoc && !!o.chi, tep = null, lan = 0, dung = null;
        const hien = r => !chi || r.nl;
        /** Dựng ảnh sẵn trong lúc người dùng xem tờ: điện thoại chỉ cho mở bảng chia sẻ ngay trong cú bấm, chờ dựng xong mới mở thì bị chặn. */
        function dungAnh() {
            const n = ++lan;
            tep = null;
            dung = P.yen().then(() => (n === lan ? C.sheetPng({ name: o.ten, rows: dong.filter(hien).map(r => ({ name: r.ten, unit: r.dv, qty: r.sl })), total: tong, unit: o.dv || '', note: o.ghi }) : null))
                .then(b => (n === lan ? (tep = new File([b], tenTep('cong-thuc', o.ten), { type: 'image/png' })) : layAnh()));
            dung.catch(() => { if (n === lan) dung = null; });
        }
        const layAnh = () => { if (!dung) dungAnh(); return dung; };
        const giay = () => {
            const c = C.company(), dau = `<img src="public/images/logo/logo_vat_png.png" alt=""><span><b>${e(c.company_name)}</b><small>${e(c.company_address)}</small></span>`;
            let stt = 0;
            return `<div class="giay">${suaDuoc ? `<button type="button" class="tod" data-do="cty" aria-label="Sửa tên công ty trên ảnh">${dau}${ic('pen', 18)}</button>` : `<div class="tod">${dau}</div>`}
<div class="tot"><small>CÔNG THỨC SẢN XUẤT</small><b>${e(o.ten)}</b></div>
<table><thead><tr><th>STT</th><th>Thành phần</th><th>Đơn vị</th><th>Số lượng</th></tr></thead><tbody>${dong.map((r, i) => (hien(r) ? `<tr><td>${++stt}</td><td>${e(r.ten)}</td><td>${e(r.dv)}</td><td><input class="oq" data-f="q${i}" value="${e(r.sl)}" inputmode="decimal" autocomplete="off" enterkeyhint="done" maxlength="14" aria-label="Số lượng ${e(r.ten)} trên ảnh"></td></tr>` : '')).join('')}</tbody></table>
<div class="tos"><span>TỔNG SẢN PHẨM</span><b>${tong} ${e(o.dv || '')}</b></div>${(o.ghi || '').trim() ? `<p><b>Ghi chú:</b> ${e(o.ghi)}</p>` : ''}</div>`;
        };
        const L = N.open({
            title: 'Gửi ảnh công thức', x: true,
            body: () => (coLoc ? sec('', tick('chi', chi, 'Chỉ nguyên liệu', 'Bỏ túi, nhãn khỏi ảnh')) : '') + giay()
                + `<p class="hint">Chạm vào số để sửa riêng trên ảnh này, ${o.goc} không đổi. Bấm Gửi đi để chọn Zalo hoặc ứng dụng khác trong máy.</p>`,
            foot: () => foot(btn('Lưu về máy', 'out', 'luu', 'luu') + btn('Gửi đi', 'pri', 'gui', 'gui')),
            change: (f, x) => { if (f === 'chi') { chi = x.checked; L.refresh(); } else dong[f.slice(1)].sl = x.value.trim(); dungAnh(); },
            on: {
                cty: () => { suaCongTy(() => { L.refresh(); dungAnh(); }); },
                luu: () => layAnh().then(taiVe),
                gui: () => {
                    if (tep && navigator.canShare && navigator.canShare({ files: [tep] })) { P.chiaSe(tep, o.ten); return null; }
                    return layAnh().then(t => { if (P.con(L)) P.guiAnh({ title: 'Ảnh công thức', tep: t.name, luu: true, anh: () => Promise.resolve(t) }); });      // ảnh vừa dựng xong: cho xem rồi bấm gửi thêm một lần
                }
            }
        });
        dungAnh();
    }
    function suaCongTy(xong) {
        const L = N.sheet({
            title: 'Tên công ty trên ảnh',
            body: () => { const c = C.company(); return field('Tên công ty', 'ten', c.company_name, 'chu', { max: 120 }) + field('Địa chỉ', 'dc', c.company_address, 'vanban', { dong: 2, max: 300 }) + '<p class="hint">Sửa một lần, các ảnh gửi sau tự dùng lại, cả ở máy tính.</p>'; },
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            dirty: () => { const c = C.company(); return (L.val('ten') !== c.company_name.trim() || L.val('dc') !== c.company_address.trim()) && { title: 'Bỏ tên đang sửa?' }; },
            on: {
                luu: async () => {
                    const c = C.company(), ten = L.val('ten'), dc = L.val('dc');
                    if (!ten || !dc) { N.toast(ten ? 'Gõ địa chỉ trước đã.' : 'Gõ tên công ty trước đã.', 'r'); return; }
                    if (ten !== c.company_name.trim()) await C.setCompany('company_name', ten);
                    if (dc !== c.company_address.trim()) await C.setCompany('company_address', dc);
                    L.close();
                    xong();
                }
            }
        });
    }

    /* =================================================================
     *  MỘT NGUYÊN LIỆU VÀ HÌNH ẢNH
     * ================================================================= */
    /** tuMon: đang xem từ công thức của món nào. */
    function moNl(mid, tuMon) {
        let loi = false;
        const d = () => nl.get(mid), dong = () => ({ material_name: d().system_name, common_material_name: d().common_name }), tai = im => napNl(mid).then(() => { loi = false; }, err => { loi = !d(); if (!im || loi) N.fail(err); }).then(N.refresh);
        const oHinh = ds => {
            const n = suaDuoc ? 2 : 3, du = ds.length - n;
            return `<div class="dai">${ds.slice(0, n).map((a, i) => `<button type="button" data-do="xem" data-id="${i}" aria-label="Xem ảnh ${i + 1}"><img src="${e(a.file_path)}" alt="" loading="lazy">${du > 0 && i === n - 1 ? `<em>+${du}</em>` : ''}</button>`).join('')}${suaDuoc ? `<button type="button" class="them" data-do="anh">${ic('cam', 22)}Thêm ảnh</button>` : ''}</div>`;
        };
        async function tuyChon() {
            const v = await N.options({ title: C.nameOf(dong()), items: [mucKieuTen(), suaDuoc && { id: 'ten', i: 'ten', t: 'Đổi tên thường gọi' }].filter(Boolean) });
            if (v === 'kieu') doiKieuTen();
            if (v === 'ten') doiTen(mid, dong());
        }
        const L = N.open({
            title: 'Nguyên liệu', cls: 'ct', live: true, moiLai: () => tai(true),
            more: () => { if (d()) tuyChon(); },
            body: l => {
                if (!d()) return loi ? P.chuaTai('Chưa tải được nguyên liệu') : loading();
                const x = d(), ds = anh.get(mid) || [], goi = C.nameMode() === 'common', ten = C.nameOf(dong()), kia = (goi ? x.system_name : x.common_name) || '', p = paging(l, x.products, 10);
                return dauMon(ten, kia && kia !== ten ? (goi ? 'Tên hệ thống: ' : 'Tên thường gọi: ') + e(kia) : '')
                    + sec('Hình ảnh' + (ds.length ? ` · ${ds.length}` : ''), ds.length || suaDuoc ? oHinh(ds) : '<p class="hint">Chưa có ảnh.</p>', ds.length ? '<button type="button" class="xh" data-do="anh">Xem hết ›</button>' : '')
                    + sec('', row('Tồn kho', `<span${x.stock > 0 ? '' : ' class="dt"'}>${sl(x.stock, x.unit)}</span>`) + row('Đơn vị', e(x.unit) || 'Chưa ghi') + row('Phân loại', e(x.classification) || 'Chưa phân loại'))
                    + sec('Đã dùng cho sản xuất', `<div class="ba">${[['30 ngày', x.use_1m], ['90 ngày', x.use_3m], ['180 ngày', x.use_6m]].map(([t, n]) => `<span><small>${t}</small><b>${sl(n, x.unit)}</b></span>`).join('')}</div>`)
                    + sec(`Món đang dùng · ${x.products.length}`, p.ds.map(m => line(e(m.name), m.id === tuMon ? 'Đang xem món này' : '', m.id === tuMon ? '' : goIc, { do: 'mon', id: m.id })).join('') || '<p class="hint">Chưa có món nào dùng nguyên liệu này.</p>') + p.html;
            },
            on: {
                lai: () => tai(),
                xem: i => { xemAnh((anh.get(mid) || []).map(a => ({ src: a.file_path, ten: C.nameOf(dong()) })), Number(i)); },
                anh: () => { moAnhNl(mid, dong); },
                mon: id => { if (Number(id) === tuMon) L.close(); else moMon(Number(id)); }
            }
        });
        tai(!!d());
    }

    /** m = { material_name, common_material_name } */
    function doiTen(mid, m, xong) {
        const cu = String(m.common_material_name || '').trim(), he = String(m.material_name || '').trim();
        const L = N.sheet({
            title: 'Đổi tên thường gọi', focus: 'ten',
            body: () => field('Tên thường gọi', 'ten', cu || he, 'chu', { max: 255 }) + `<p class="hint">Tên hệ thống: ${e(he) || 'chưa có'} (giữ nguyên)</p>` + box('y', 'Đổi ở đây là đổi cho mọi món, mọi màn có nguyên liệu này.'),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Đổi tên', 'pri', 'ok', 'luu'),
            dirty: () => L.val('ten') !== (cu || he) && { title: 'Bỏ tên đang gõ?' },
            on: {
                luu: () => {
                    const t = L.val('ten');
                    if (!t) { N.toast('Gõ tên trước đã.', 'r'); return null; }
                    if (t === (cu || he)) { L.close(); return null; }
                    return C.call('rename_material_common', { material_id: mid, common_material_name: t }).then(() => {
                        moiDong(mid, r => { r.common_material_name = t; });
                        if (nl.has(mid)) nl.get(mid).common_name = t;
                        const k = kho && kho.materials.find(x => x.id === mid);
                        if (k) { k.common = t; k.tim = norm(k.name + ' ' + t); }
                        daGhi = true;
                        L.close();
                        N.refresh();
                        if (xong) xong();
                        N.toast(`Đã đổi tên thường gọi thành ${t}.`);
                    });
                }
            }
        });
    }

    /* ---------- Gửi ảnh nguyên liệu lên máy chủ: từng tấm một, tấm hỏng nằm lại để gửi lại (ảnh vừa chụp có khi không lưu trong máy) ---------- */
    let cho = [], hangGui = Promise.resolve();      // cho: { mid, f, url, loi }
    const choCua = mid => cho.filter(x => x.mid === mid);
    const boCho = ds => { ds.forEach(x => URL.revokeObjectURL(x.url)); cho = cho.filter(x => ds.indexOf(x) < 0); };
    function guiLen(x) {
        x.loi = false;
        N.refresh();
        hangGui = hangGui.then(async () => {
            if (cho.indexOf(x) < 0) return;
            try {
                const f = await N.shrink(x.f), fd = new FormData();
                fd.append('material_id', x.mid);
                fd.append('files[]', f, f.name);
                const r = await C.call('upload_material_image', fd);
                boCho([x]);
                nhanAnh(x.mid, r.data);
                daGhi = true;
            } catch (err) {
                x.loi = true;
                N.fail(err.res && err.res.errors && err.res.errors[0] ? new Error(err.res.errors[0]) : err);
            }
            N.refresh();
        });
    }
    const themAnh = (mid, tep) => tep.forEach(f => { const x = { mid, f, url: URL.createObjectURL(f), loi: false }; cho.push(x); guiLen(x); });
    const oCho = x => `<button type="button" class="im" data-do="guilai" data-id="${cho.indexOf(x)}"${x.loi ? '' : ' disabled'}><img src="${x.url}" alt=""><span class="phu1">${x.loi ? ic('hist', 24) + 'Gửi lại' : '<i class="quay"></i>Đang gửi…'}</span></button>`;
    /** Rời màn khi còn ảnh chưa gửi được thì hỏi; ảnh đang gửi vẫn gửi tiếp. */
    const conHong = f => { const n = cho.filter(x => x.loi && f(x.mid)).length; return n > 0 && { title: 'Bỏ ảnh chưa gửi được?', text: `${n} ảnh chưa lên máy chủ. Rời màn này là bỏ.`, ok: 'Bỏ ảnh', cancel: 'Ở lại' }; };

    /** ds = [{ src, ten }] */
    function xemAnh(ds, i) {
        N.viewer({
            title: 'Ảnh nguyên liệu', ds: ds.map(a => ({ src: a.src, desc: a.ten })), i, xoay: true,
            nut: [{ t: 'Gửi ảnh', i: 'gui', run: (L, v) => { P.guiAnh({ title: 'Ảnh nguyên liệu', tep: tenTep('nguyen-lieu', ds[v.i].ten), luu: true, anh: () => anhXoay(v.src, v.xoay) }); } }]
        });
    }
    /** Vẽ lại hình đã xoay thành PNG, cạnh dài tối đa 1600 cho nhẹ. */
    const anhXoay = (src, xoay) => new Promise((ok, bad) => { const a = new Image(); a.onload = () => ok(a); a.onerror = () => bad(new Error('Không tải được ảnh. Kiểm tra mạng rồi thử lại.')); a.src = src; }).then(a => {
        const k = Math.min(1, 1600 / Math.max(a.naturalWidth, a.naturalHeight)), w = Math.round(a.naturalWidth * k), h = Math.round(a.naturalHeight * k), c = document.createElement('canvas'), g = c.getContext('2d');
        c.width = xoay % 2 ? h : w; c.height = xoay % 2 ? w : h;
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.translate(c.width / 2, c.height / 2); g.rotate(xoay * Math.PI / 2); g.drawImage(a, -w / 2, -h / 2, w, h);
        return new Promise((ok, bad) => c.toBlob(b => (b ? ok(b) : bad(new Error('Không tạo được ảnh. Thử lại.'))), 'image/png'));
    });

    /** Ảnh của một nguyên liệu. dong() → { material_name, common_material_name } */
    function moAnhNl(mid, dong) {
        let loi = false;
        const ds = () => anh.get(mid), ten = () => C.nameOf(dong()), tai = im => napAnh(mid).then(() => { loi = false; }, err => { loi = !ds(); if (!im || loi) N.fail(err); }).then(N.refresh);
        N.open({
            title: () => 'Hình ảnh' + (ds() && ds().length ? ` · ${ds().length}` : ''), cls: 'ct', live: true, moiLai: () => tai(true),
            body: () => {
                const c = choCua(mid);
                if (!ds()) return loi ? P.chuaTai('Chưa tải được ảnh') : loading();
                return dauMon(ten(), 'Dùng chung cho mọi món có nguyên liệu này')
                    + (ds().length || c.length ? `<div class="ga">${ds().map((a, i) => `<figure><button type="button" class="im" data-do="xem" data-id="${i}" aria-label="Xem ảnh ${i + 1}"><img src="${e(a.file_path)}" alt="" loading="lazy"></button><figcaption><span class="cap">Ảnh ${i + 1}</span>${suaDuoc ? `<button type="button" class="xoa1" data-do="xoa" data-id="${a.id}" aria-label="Xóa ảnh ${i + 1}">${ic('bin', 20)}</button>` : ''}</figcaption></figure>`).join('')}${
                        c.map(x => `<figure>${oCho(x)}<figcaption><span class="cap">${x.loi ? 'Chưa gửi được' : 'Ảnh mới'}</span></figcaption></figure>`).join('')}</div>` : empty('img', 'Chưa có ảnh', suaDuoc ? 'Chụp bao bì, nhãn để người cân không lấy nhầm.' : ''));
            },
            foot: () => (suaDuoc && ds() ? foot(btn('Chọn từ máy', 'out', 'img', 'tep') + btn('Chụp', 'pri', 'cam', 'chup')) : ''),
            dirty: () => conHong(m => m === mid),
            leave: () => boCho(choCua(mid).filter(x => x.loi)),
            on: {
                lai: () => tai(),
                xem: i => { xemAnh(ds().map(a => ({ src: a.file_path, ten: ten() })), Number(i)); },
                chup: () => { N.takeFiles({ chup: true }, t => themAnh(mid, t)); },
                tep: () => { N.takeFiles({ nhieu: true }, t => themAnh(mid, t)); },
                guilai: i => { guiLen(cho[i]); },
                xoa: id => {
                    const a = ds().find(x => x.id === Number(id));
                    N.ask({
                        title: 'Xóa ảnh này?', html: `<img class="xemnho" src="${e(a.file_path)}" alt="">`, warn: 'Xóa hẳn, không lấy lại được. Ảnh dùng chung cho mọi món có nguyên liệu này.', ok: 'Xóa ảnh', kind: 'dan', icon: 'bin',
                        run: () => C.call('delete_material_image', { image_id: a.id, material_id: mid }).then(r => { nhanAnh(mid, r.data); daGhi = true; })
                    }).then(ok => { if (ok) { N.refresh(); N.toast('Đã xóa ảnh.'); } });
                }
            }
        });
        tai(!!ds());
    }

    /** Ảnh các nguyên liệu của một món hoặc một mẻ. o = { pid, ten, rows: các dòng } */
    function moAnhMon(o) {
        const theo = new Map(o.rows.filter(r => r.material_id).map(r => [r.material_id, r])), ma = [...theo.keys()], ten = m => C.nameOf(theo.get(m));
        let xong = false, loi = false;
        /** Mẻ có thể dùng nguyên liệu không nằm trong công thức của món: hỏi riêng từng cái. */
        const tai = im => C.call('list_recipe_images_gallery', { product_id: o.pid }).then(r => {
            const ct = new Set((mon.get(o.pid) || { ct: [] }).ct.map(x => x.material_id));
            ma.filter(m => ct.has(m)).forEach(m => nhanAnh(m, r.data.filter(a => a.material_id === m)));
            return Promise.all(ma.filter(m => !ct.has(m)).map(napAnh));
        }).then(() => { xong = true; loi = false; }, err => { loi = !xong; if (!im || loi) N.fail(err); }).then(N.refresh);
        const het = () => ma.reduce((a, m) => a.concat((anh.get(m) || []).map(x => ({ src: x.file_path, ten: ten(m), mid: m }))), []);
        N.open({
            title: 'Ảnh nguyên liệu', cls: 'ct', live: true, moiLai: () => tai(true),
            body: () => {
                if (!xong) return loi ? P.chuaTai('Chưa tải được ảnh') : loading();
                return dauMon(o.ten, 'Chạm ảnh để xem lớn, xoay, phóng to') + `<div class="ga">${ma.map(m => {
                    const ds = anh.get(m) || [], c = choCua(m)[0], nut = `<button type="button" class="cap" data-do="nl" data-id="${m}">${e(ten(m))}${ds.length > 1 ? ` · ${ds.length} ảnh` : ''}</button>`;
                    return `<figure>${c ? oCho(c) : ds.length ? `<button type="button" class="im" data-do="xem" data-id="${m}" aria-label="Xem ảnh ${e(ten(m))}"><img src="${e(ds[0].file_path)}" alt="" loading="lazy"></button>`
                        : suaDuoc ? `<button type="button" class="im ch" data-do="chup" data-id="${m}">${ic('cam', 24)}Chụp ảnh</button>` : `<div class="im">${ic('img', 24)}Chưa có ảnh</div>`}<figcaption>${nut}</figcaption></figure>`;
                }).join('')}</div>`;
            },
            foot: () => (xong && het().length ? foot(btn('Gửi cả bảng ảnh', 'pri', 'gui', 'gui')) : ''),
            dirty: () => conHong(m => theo.has(m)),
            leave: () => boCho(cho.filter(x => x.loi && theo.has(x.mid))),
            on: {
                lai: () => tai(),
                xem: m => { const ds = het(); xemAnh(ds, ds.findIndex(a => a.mid === Number(m))); },
                chup: m => { N.takeFiles({ chup: true }, t => themAnh(Number(m), t)); },
                guilai: i => { guiLen(cho[i]); },
                nl: m => { moAnhNl(Number(m), () => theo.get(Number(m))); },
                gui: () => { P.guiAnh({ title: 'Ảnh nguyên liệu', tep: tenTep('anh-nguyen-lieu', o.ten), luu: true, anh: () => C.galleryPng(o.ten, het().map(a => ({ file_path: a.src, display_name: a.ten }))) }); }
            }
        });
        tai();
    }

    /* =================================================================
     *  MẺ ĐÃ LƯU
     * ================================================================= */
    const ME_LE = 3;      // mẻ chỉ giữ 3 số lẻ (1 g)

    function luuMe(id, n, chi0, manMon) {
        const x = mon.get(id), biet = new Set(x.me.map(b => b.id)), coLoc = x.ct.some(r => C.isRaw(r.classification)) && x.ct.some(r => !C.isRaw(r.classification));
        let chi = chi0 && coLoc, chuaRo = false, ten = '';
        const ds = () => x.ct.filter(r => !chi || C.isRaw(r.classification));
        /** Mất mạng lúc chờ trả lời thì không biết máy chủ đã ghi chưa: tìm mẻ y hệt vừa xuất hiện, có rồi thì thôi, khỏi lưu hai lần. */
        const daCo = () => C.call('list_batches', { product_id: id }).then(r => { const b = r.data.find(m => !biet.has(m.id) && (m.label || '') === ten && m.multiplier === n && m.item_count === ds().length); return b ? { batch_id: b.id, batches: r.data } : null; });
        const gui = () => C.call('save_batch', { product_id: id, multiplier: n, label: ten, note: x.ghi, items: JSON.stringify(ds().map((r, i) => ({ material_id: r.material_id, quantity: lam(r.quantity * n, 6), unit: r.unit, sort_order: i + 1 }))) });
        N.sheet({
            title: 'Lưu thành mẻ ' + xN(n), focus: 'ten',
            body: () => {
                const hut = ds().map(r => ({ r, that: r.quantity * n })).filter(m => Math.abs(lam(m.that, ME_LE) - m.that) > m.that * 0.005);
                return field('Tên mẻ', 'ten', ten, 'chu', { max: 255, ph: 'Trà sữa sáng thứ Ba…' }) + `<p class="hint">Bỏ trống thì mẻ mang tên ${xN(n)}.</p>` + (coLoc ? tick('chi', chi, 'Chỉ lưu nguyên liệu', `Bỏ túi, nhãn${chi ? `, còn ${ds().length} thành phần` : ''}`) : '')
                    + hut.map(m => box('y', `Mẻ chỉ giữ 3 số lẻ: <b>${e(C.nameOf(m.r))}</b> ${sl(m.that, m.r.unit)} sẽ thành ${sl(lam(m.that, ME_LE), m.r.unit)}.`)).join('') + box('g', 'Lưu số lượng và ghi chú lúc này. Sau này sửa công thức thì mẻ đã lưu không đổi theo.');
            },
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu mẻ', 'pri', 'ok', 'luu'),
            input: (f, o) => { ten = o.value.trim(); },
            change: (f, o, L) => { if (f === 'chi') { chi = o.checked; L.refresh(); } },
            on: {
                luu: async (k, L) => {
                    let r = chuaRo ? await daCo() : null;
                    if (!r) {
                        try { r = await gui(); } catch (err) {
                            if (err.res) throw err;
                            chuaRo = true;
                            r = await daCo().catch(() => null);
                            if (!r) throw err;
                        }
                    }
                    nhanDsMe(id, r.batches);
                    L.close();
                    N.refresh();
                    daLuuMe(id, r.batch_id, ten, n, ds().length, manMon);
                }
            }
        });
    }
    function daLuuMe(id, bid, ten, n, dem, manMon) {
        const doc1 = f => napMe(bid).then(f);
        N.open({
            title: 'Kết quả', done: true,
            body: () => `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã lưu mẻ</h2><small>${ten ? e(ten) + ' · ' : ''}${xN(n)}</small></div>` + sec('', line('Gửi ảnh mẻ này', 'Qua Zalo hoặc lưu về máy', goIc, { i: 'gui', do: 'gui' }) + line('Cân tới đâu đánh dấu tới đó', `${dem} thành phần`, goIc, { i: 'ok', do: 'can' })),
            foot: () => foot(btn('Về công thức', 'out', '', 've') + btn('Mở mẻ vừa lưu', 'pri', '', 'mo')),
            on: {
                gui: () => doc1(b => { guiMe(b, 1); }), can: () => doc1(b => { canMe(b, 1); }),
                ve: (k, L) => { L.close(); },
                mo: (k, L) => { L.close(); if (P.con(manMon)) manMon.o.on.tab('me'); moMe(bid, id); }
            }
        });
    }

    /** Số thành phẩm của mẻ: số thực tế ra được, chưa ghi thì lấy số tính ra. */
    const tongMe = b => (b.output_qty === null ? b.multiplier : b.output_qty);
    const guiMe = (b, k) => moGui({ ten: b.product_name, ds: b.items.map(r => muc(r, k)), tong: tongMe(b) * k, dv: b.product_unit, ghi: b.note || '', goc: 'mẻ đã lưu' });
    const canMe = (b, k) => moCan({ khoa: `b${b.id}:${k}`, bao: `${nf(tongMe(b) * k, 2)} ${b.product_unit || ''}`.trim(), ten: `${tenMe(b)}${k === 1 ? '' : ' · ' + xN(k)}`, ghi: b.note || '', ds: b.items.map(r => muc(r, k)) });

    function moMe(bid, pid) {
        let k = 1, loi = '';
        const b = () => cacMe.get(bid), con = () => loi !== 'mat' && b(), dv = () => e(b().product_unit || '');
        const mat = () => { loi = 'mat'; napMon(pid).then(N.refresh, N.refresh); return new Error('Mẻ này vừa bị xóa ở nơi khác.'); };
        const tai = im => napMe(bid).then(() => { loi = ''; }, err => {
            if (err.res) { N.fail(mat()); return; }
            if (!b()) loi = 'mang';
            if (!im || loi) N.fail(err);
        }).then(N.refresh);
        /** Ghi chú, số thực tế ghi riêng từng ô: ghi xong đọc lại cả mẻ để có dấu vân tay mới. */
        const ghiO = (lenh, gui, dat) => C.call(lenh, Object.assign({ batch_id: bid }, gui)).then(() => napMe(bid).catch(err => { if (err.res) throw mat(); dat(b()); })).then(() => { daGhi = true; return napMon(pid).catch(() => {}); }).then(N.refresh);
        const suaGhi = () => suaGhiChu({ cu: b().note || '', nhac: 'Ghi chú riêng của mẻ này, công thức của món không đổi.', luu: t => ghiO('update_batch_note', { note: t }, x => { x.note = t; }) });

        async function tuyChon() {
            const v = await N.options({ title: tenMe(b()), items: [
                suaDuoc && { id: 'sua', i: 'pen', t: 'Sửa mẻ này', s: 'Số lượng, thành phần, thứ tự, ghi chú' },
                suaDuoc && { id: 'ten', i: 'ten', t: 'Đổi tên mẻ' },
                suaDuoc && { id: 'chep', i: 'chep', t: 'Nhân bản', s: 'Thêm một mẻ giống hệt để sửa riêng' },
                b().items.some(r => r.material_id) && { id: 'anh', i: 'img', t: 'Xem ảnh nguyên liệu' },
                mucKieuTen(),
                suaDuoc && { id: 'xoa', i: 'bin', red: 1, t: 'Xóa mẻ này' }
            ].filter(Boolean) });
            if (v === 'sua') suaMe(bid, pid);
            if (v === 'ten') doiTenMe();
            if (v === 'chep') nhanBan();
            if (v === 'anh') moAnhMon({ pid, ten: b().product_name, rows: b().items });
            if (v === 'kieu') doiKieuTen();
            if (v === 'xoa') xoaMe();
        }
        function doiTenMe() {
            const cu = (b().label || '').trim();
            const S = N.sheet({
                title: 'Đổi tên mẻ', focus: 'ten',
                body: () => field('Tên mẻ', 'ten', cu, 'chu', { max: 255 }) + `<p class="hint">Bỏ trống thì mẻ mang tên ${xN(b().multiplier)}.</p>`,
                foot: () => btn('Thôi', 'out', '', '_dong') + btn('Đổi tên', 'pri', 'ok', 'luu'),
                dirty: () => S.val('ten') !== cu && { title: 'Bỏ tên đang gõ?' },
                on: {
                    luu: () => {
                        const t = S.val('ten');
                        if (t === cu) { S.close(); return null; }
                        return C.call('update_batch_label', { batch_id: bid, product_id: pid, label: t }).then(r => {
                            if (!r.batches.some(m => m.id === bid)) throw mat();
                            b().label = t; nhanDsMe(pid, r.batches); S.close(); N.refresh(); N.toast('Đã đổi tên mẻ.');
                        });
                    }
                }
            });
        }
        function nhanBan() {
            N.ask({
                title: 'Nhân bản mẻ này?', text: `<b>${e(tenMe(b()))}</b><br>Thêm một mẻ giống hệt. Sửa mẻ mới thì mẻ này không đổi.`, ok: 'Nhân bản', icon: 'chep',
                run: () => C.call('duplicate_batch', { batch_id: bid }).then(r => { cacMe.set(r.batch_id, r.data); nhanDsMe(pid, r.batches); moi = r.batch_id; })
            }).then(ok => { if (ok) { L.close(); moMe(moi, pid); N.toast('Đã thêm mẻ mới giống hệt. Đang xem mẻ mới.'); } });
        }
        let moi = 0;
        function xoaMe() {
            N.ask({
                title: 'Xóa mẻ này?', text: `<b>${e(tenMe(b()))}</b> · ${xN(b().multiplier)}<br>${e(b().product_name)}`, warn: 'Xóa hẳn, không lấy lại được. Công thức của món và các mẻ khác giữ nguyên.', ok: 'Xóa mẻ', kind: 'dan', icon: 'bin',
                run: () => C.call('delete_batch', { batch_id: bid, product_id: pid }).then(r => { nhanDsMe(pid, r.batches); })
            }).then(ok => { if (ok) { L.close(); cacMe.delete(bid); N.refresh(); N.toast('Đã xóa mẻ.'); } });
        }
        function suaThucTe() {
            const cu = b().output_qty;
            const S = N.sheet({
                title: 'Thực tế ra được', focus: 'ra',
                body: () => `<div class="nhl">${step('ra', cu === null ? '' : cu, { nhan: 'Thực tế ra được' })}<span class="dv">${dv()}</span></div><p class="hint">Để trống thì lấy số tính ra: ${nf(b().multiplier, 2)} ${dv()}.</p>`,
                foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
                on: {
                    luu: () => {
                        const t = S.val('ra'), n = t === '' ? null : lam(so(t), 2);
                        if (n !== null && !(n > 0)) { N.toast('Gõ số lớn hơn 0, hoặc để trống.', 'r'); return null; }
                        if (n === cu) { S.close(); return null; }
                        return ghiO('update_batch_output_qty', { qty: n === null ? '' : n }, x => { x.output_qty = n; }).then(() => { S.close(); N.toast('Đã lưu số thực tế ra được.'); });
                    }
                }
            });
        }
        function nhanThu() {
            let m = k;
            const o10 = () => [1, 2, 3, 4, 5, 10, 20, 50, 100, 200].map(x => `<button type="button"${x === m ? ' class="on" aria-pressed="true"' : ''} data-do="m" data-id="${x}">x${x}</button>`).join('');
            const loiNoi = () => box('g', `Ra khoảng <b>${nf(tongMe(b()) * m, 2)} ${dv()}</b>. Chỉ để xem, cân và gửi ảnh, mẻ đã lưu không đổi.`);
            N.sheet({
                title: 'Nhân mẻ này lên mấy lần?',
                body: () => `<div class="nhl">${step('m', m, { min: 1, nhan: 'Nhân lên mấy lần' })}</div><div class="luoi5" data-p="o10">${o10()}</div><div class="khoi" data-p="noi">${loiNoi()}</div>`,
                foot: () => btn('Thôi', 'out', '', '_dong') + btn(m === 1 ? 'Về x1' : 'Xem ' + xN(m), 'pri', 'ok', 'xem'),
                input: (f, x, S) => { const v = lam(so(x.value), 2); if (v > 0) { m = Math.min(N_MAX, v); S.set('o10', o10()); S.set('noi', loiNoi()); veChan(S); } },
                change: (f, x, S) => { x.value = oSo(m); S.refresh(); },
                on: { m: (x, S) => { m = Number(x); S.refresh(); }, xem: (x, S) => { k = m; S.close(); L.refresh(); L.$('main').scrollTop = 0; } }
            });
        }

        const L = N.open({
            title: 'Mẻ đã lưu', cls: 'ct', live: true, moiLai: () => tai(true),
            more: () => { if (con()) tuyChon(); },
            body: () => {
                if (!con()) return loi === 'mat' ? empty('warn', 'Mẻ này không còn', 'Có thể vừa bị xóa ở nơi khác.') : loi ? P.chuaTai('Chưa tải được mẻ') : loading();
                const x = b(), ds = x.items.map(r => muc(r, k)), ra = x.output_qty === null ? 'Chưa ghi' : `${nf(x.output_qty * k, 2)} ${dv()}`;
                return dauMon(tenMe(x), `${e(x.product_name)} · ${xN(x.multiplier)} · lưu ${ngayVN(x.created_at)}`, k === 1 ? '' : `<div class="nx"><span>Đang nhân ${xN(k)}, chỉ để xem</span><button type="button" data-do="ve1">Về x1</button></div>`)
                    + ghiChu(x.note || '', suaDuoc) + sec(`Thành phần · ${ds.length}`, ds.map(dongNl).join('') + (ds.length ? add('Cân tới đâu đánh dấu tới đó', 'ok', 'can') : ''))
                    + sec('Thành phẩm', row('Tính ra', `${nf(x.multiplier * k, 2)} ${dv()}`) + (suaDuoc && k === 1 ? row('Thực tế ra được', ra, { i: 'pen', do: 'ra' }) : row('Thực tế ra được', ra)));
            },
            foot: () => (con() ? foot(btn('Nhân thử', 'out', 'swap', 'nhan') + btn('Gửi ảnh', 'pri', 'gui', 'gui')) : ''),
            on: {
                lai: () => tai(),
                nl: mid => { moNl(Number(mid), pid); },
                ghichu: () => { suaGhi(); },
                ra: () => { suaThucTe(); }, ve1: () => { k = 1; L.refresh(); },
                can: () => { canMe(b(), k); }, nhan: () => { nhanThu(); }, gui: () => { guiMe(b(), k); }
            }
        });
        tai(!!b());
    }

    /* =================================================================
     *  SỬA DANH SÁCH THÀNH PHẦN (công thức 1 đơn vị · mẻ đã lưu)
     * =================================================================
     * Một dòng đang sửa: { k: khóa trên màn, id: mã dòng đã lưu (0 = mới), mid: mã nguyên liệu (0 = tên tự ghi), m: thông tin nguyên liệu, tuGhi: tên tự ghi,
     * dv: đơn vị của sl, sl: số lượng, quy: { dv, tl } đọc theo đơn vị khác, 1 dv = tl đơn vị gốc }. */
    let soK = 0;
    const tuCt = r => ({ k: 'd' + r.pm_id, id: r.pm_id, mid: r.material_id, m: r, tuGhi: '', dv: r.unit || '', sl: r.quantity, quy: null });
    const tuMe = r => ({ k: 'd' + r.item_id, id: r.item_id, mid: r.material_id || 0, m: r, tuGhi: r.is_custom ? r.display_name : '', dv: r.unit || '', sl: r.quantity, quy: r.conv_unit && r.conv_ratio > 0 ? { dv: r.conv_unit, tl: r.conv_ratio } : null });
    const tuKho = m => ({ k: 'm' + (++soK), id: 0, mid: m.id, m: { material_id: m.id, material_name: m.name, common_material_name: m.common, unit: m.unit, stock: m.stock, classification: m.cls }, tuGhi: '', dv: m.unit, sl: null, quy: null });
    const chep = r => Object.assign({}, r, { quy: r.quy && Object.assign({}, r.quy) });
    const tenDong = r => r.tuGhi || C.nameOf(r.m);
    const soDong = (r, f) => (r.quy ? f(r.sl / r.quy.tl, r.quy.dv) : f(r.sl, r.dv));
    const chuQuy = x => (x ? x.dv + '|' + lam(x.tl, 6) : '');

    /** Những chỗ khác bản đã lưu: [{ kieu: 'them' | 'bo' | 'doi' (nguyên liệu khác) | 'sua' (số, cách ghi) | 'xep', r, cu }] */
    function khac(ds, goc) {
        const cu = new Map(goc.map(r => [r.id, r])), con = new Set(ds.map(r => r.id)), kq = [];
        ds.forEach(r => {
            const c = r.id && cu.get(r.id);
            if (!c) kq.push({ kieu: 'them', r });
            else if (c.mid !== r.mid) kq.push({ kieu: 'doi', r, cu: c });
            else if (lam(c.sl, 6) !== lam(r.sl, 6) || chuQuy(c.quy) !== chuQuy(r.quy)) kq.push({ kieu: 'sua', r, cu: c });
        });
        goc.forEach(c => { if (!con.has(c.id)) kq.push({ kieu: 'bo', r: c }); });
        if (ds.filter(r => r.id).map(r => r.id).join() !== goc.filter(c => con.has(c.id)).map(c => c.id).join()) kq.push({ kieu: 'xep' });
        return kq;
    }
    /** Người khác vừa sửa: đặt các chỗ sửa của người này lên bản mới. Dòng đã bị bỏ ở nơi khác thì thôi. Trả { ds, mat: tên các dòng không đặt lại được }. */
    function ghepLai(ds, goc, moi) {
        const kq = moi.map(chep), mat = [], doi = khac(ds, goc);
        doi.forEach(({ kieu, r }) => {
            const co = kieu === 'xep' ? null : r.id ? kq.find(x => x.id === r.id) : kq.find(x => (r.mid ? x.mid === r.mid : x.tuGhi === r.tuGhi && !goc.some(c => c.id === x.id)));
            if (kieu === 'bo') { if (co) kq.splice(kq.indexOf(co), 1); }
            else if (kieu === 'them') { if (co) Object.assign(co, { sl: r.sl, quy: r.quy }); else kq.push(r); }
            else if (co) Object.assign(co, { mid: r.mid, m: r.m, dv: r.dv, sl: r.sl, quy: r.quy });
            else if (r) mat.push(tenDong(r));
        });
        if (doi.some(x => x.kieu === 'xep')) {
            const cho1 = x => { const i = ds.findIndex(r => (r.id ? r.id === x.id : r === x)); return i < 0 ? ds.length : i; };
            kq.sort((a, b) => cho1(a) - cho1(b));
        }
        return { ds: kq, mat };
    }

    /** o = { title, ten, phu, dv, me: là mẻ, doc() → { ds, v, ghi, ra, tinh }, gui(ds, v, ghi, ra) → Promise<trả lời>, nhan(trả lời): cất số mới, xong: câu báo } */
    function moSua(o) {
        let goc = o.doc(), ds = goc.ds.map(chep), ghi = goc.ghi || '', ra = goc.ra === undefined ? null : goc.ra, nhac = '', vua = '', kq = '';
        const LE = o.me ? ME_LE : 6, noi = o.me ? 'mẻ' : 'công thức';
        dangSua = () => ds.concat(goc.ds);
        const doi = () => khac(ds, goc.ds).concat(o.me && ghi.trim() !== (goc.ghi || '').trim() ? { kieu: 'ghi' } : [], o.me && ra !== goc.ra ? { kieu: 'ra' } : []);
        /** Công thức cũ có món ghi một nguyên liệu hai lần: máy chủ không nhận. Có món bị nhập cả công thức hai lần, nên để người dùng chọn bỏ dòng thừa hay gộp. Mẻ thì được ghi hai lần. */
        const trung = () => { const dem = {}; if (!o.me) ds.forEach(r => { dem[r.mid] = (dem[r.mid] || 0) + 1; }); return Object.keys(dem).filter(k => dem[k] > 1).map(Number); };

        const dongSua = (r, i, x, hai) => `<div class="nl ds${r.k === vua ? ' vua' : ''}"><span class="sx">${[['len', 'len', 'lên', i > 0], ['xuong', 'down', 'xuống', i < ds.length - 1]].map(([v, h, t, co]) => `<button type="button" data-do="${v}" data-id="${r.k}" aria-label="Đưa ${e(tenDong(r))} ${t}"${co ? '' : ' disabled'}>${ic(h, 20)}</button>`).join('')}</span>
<button type="button" class="tx" data-do="dong" data-id="${r.k}"><span class="mt"><b>${e(tenDong(r))}</b>${r.quy ? `<small>1 ${e(r.quy.dv)} = ${sl(r.quy.tl, r.dv)}</small>` : r.tuGhi ? '<small>Tên tự ghi</small>' : ''}${hai ? '<small><b class="or">Đang ghi hai lần</b></small>' : ''}${
            !x ? (r.sl ? '' : '<small><b class="or">Chưa có số lượng</b></small>') : `<small class="gr"><b>${x.kieu === 'them' ? 'Mới thêm' : x.kieu === 'doi' ? 'Thay cho ' + e(tenDong(x.cu)) : 'Trước là ' + soDong(x.cu, sl)}</b></small>`}</span><span class="vs${x ? ' dx' : ''}">${soDong(r, soTo)}</span></button></div>`;

        const L = N.open({
            title: o.title, x: true, cls: 'ct',
            body: () => {
                const k = khac(ds, goc.ds), theo = new Map(k.filter(x => x.r && x.kieu !== 'bo').map(x => [x.r.k, x])), mat = k.filter(x => x.kieu === 'bo'), t = trung();
                return dauMon(o.ten, o.phu) + (nhac ? box('y', nhac) : '')
                    + (t.length ? sec('', `<div class="gop nl">${ic('warn', 21, 'var(--cam)')}<span class="mt"><b>${t.length} nguyên liệu đang ghi hai lần</b><small>Nhập nhầm thì chạm dòng thừa, bấm Bỏ khỏi món. Cố ý thì bấm Gộp lại, số lượng cộng vào nhau.</small></span>${mini('Gộp lại', '', 'gop')}</div>`) : '')
                    + sec(`Thành phần · ${ds.length}`, ds.map((r, i) => dongSua(r, i, theo.get(r.k), t.indexOf(r.mid) >= 0)).join('') + add('Thêm thành phần', 'plus', 'them'))
                    + (mat.length ? sec('Đã bỏ, bấm Lưu mới mất', mat.map(x => line(`<s>${e(tenDong(x.r))}</s>`, soDong(x.r, sl), mini('Lấy lại', '', { do: 'laylai', id: x.r.k }))).join('')) : '')
                    + (o.me ? `<section class="sec tc"><div class="row"><span class="l">Thực tế ra được</span>${step('ra', ra === null ? '' : ra, { nhan: 'Thực tế ra được' })}<span class="dv">${e(o.dv)}</span></div>${field('Ghi chú', 'ghi', ghi, 'vanban', { dong: 3, max: 2000 })}</section><p class="hint">Số thực tế để trống thì lấy số tính ra: ${nf(goc.tinh, 2)} ${e(o.dv)}.</p>` : '');
            },
            foot: () => { const n = doi().length; return foot(btn('Thôi', 'out', '', '_dong') + btn(n ? `Lưu ${n} chỗ sửa` : 'Chưa sửa gì', 'pri', n ? 'ok' : '', { do: 'luu', off: !n })); },
            dirty: () => { const n = doi().length; return n > 0 && { title: 'Bỏ các chỗ vừa sửa?', text: `${n} chỗ sửa chưa lưu sẽ mất.` }; },
            leave: () => { dangSua = () => []; },
            input: (f, x) => {
                if (f === 'ghi') ghi = x.value;
                if (f === 'ra') { const n = lam(so(x.value), 2); ra = x.value.trim() === '' ? null : n > 0 ? n : ra; }
                veChan(L);
            },
            change: (f, x) => { if (f === 'ra') x.value = ra === null ? '' : oSo(ra); },
            on: {
                len: k => doiCho(k, -1), xuong: k => doiCho(k, 1),
                dong: k => { const r = ds.find(x => x.k === k); suaDong(r).then(() => { L.refresh(); }); },
                them: () => layKho().then(() => { themDong(); }),
                laylai: k => { const r = goc.ds.find(x => x.k === k); ds.splice(Math.min(goc.ds.indexOf(r), ds.length), 0, chep(r)); L.refresh(); N.motCham(); },
                gop: () => {
                    trung().forEach(mid => { const c = ds.filter(r => r.mid === mid); c[0].sl = lam(c.reduce((t, r) => t + r.sl, 0), LE); ds = ds.filter(r => r.mid !== mid || r === c[0]); });
                    L.refresh();
                    N.toast('Đã gộp. Xem lại rồi bấm Lưu.');
                },
                luu: () => { const p = luu(); return o.me ? p : null; }
            }
        });
        /** Dòng vừa dời vẫn nằm dưới ngón tay: bấm tiếp là dời tiếp, không trúng dòng khác. */
        function doiCho(k, b) {
            const i = ds.findIndex(r => r.k === k), nut = () => L.$(`[data-do="${b < 0 ? 'len' : 'xuong'}"][data-id="${k}"]`).getBoundingClientRect().top, y = nut();
            if (!ds[i + b]) return;
            ds.splice(i + b, 0, ds.splice(i, 1)[0]);
            vua = k;
            L.refresh();
            L.$('main').scrollTop += nut() - y;
        }

        /* ---------- Thêm một dòng ---------- */
        const chonNl = (title, run) => {
            const co = new Set(ds.map(r => r.mid));
            return N.choose({
                title, ph: 'Tên nguyên vật liệu…', items: kho.materials, text: m => m.name + ' ' + m.common, note: `Chọn xong máy hỏi luôn số lượng${o.me ? '' : ` cho 1 ${e(o.dv)}`}.`,
                line: (m, at) => line(`${e(tenKho(m))}${m.unit ? ` <i>(${e(m.unit)})</i>` : ''}`, co.has(m.id) ? `Đã có trong ${noi}` : e(m.cls) || 'Chưa phân loại', co.has(m.id) ? ic('ok', 20) : ic('plus', 21, 'var(--lachu)'), Object.assign({ off: co.has(m.id), c: co.has(m.id) ? 'dis' : '' }, at)),
                run, foot: o.me && title === THEM ? () => foot(btn('Không có trong kho? Tự ghi tên', 'out', 'pen', 'xong')) : null,
                done: () => ({ tuGhi: true, chu: N.layers[N.layers.length - 1].val('_tim') })
            });
        };
        const THEM = 'Thêm thành phần';
        async function themDong() {
            let r = null;
            const m = await chonNl(THEM, x => { const y = tuKho(x); return suaDong(y, true).then(ok => { if (ok) r = y; return ok; }); });
            if (m && m.tuGhi) r = await tuGhiTen(m.chu);
            if (!r) return;
            ds.push(r);
            vua = r.k;
            L.refresh();
            const n = L.$(`.tx[data-id="${r.k}"]`);
            if (n) n.scrollIntoView({ block: 'center' });
        }
        /** Thành phần không có trong kho (nước lọc, đường nấu sẵn…): chỉ nằm trong mẻ này. */
        const tuGhiTen = chu => new Promise(xong => {
            let r = null;
            const S = N.sheet({
                title: 'Tự ghi thành phần', focus: chu ? 'sl' : 'ten',
                body: () => field('Tên', 'ten', chu || '', 'chu', { max: 255 }) + `<div class="row"><span class="l">Đơn vị</span>${fld('dv', 'kg', 'chu', { nhan: 'Đơn vị', max: 50 })}</div><div class="row"><span class="l">Số lượng</span>${fld('sl', '', 'so', { nhan: 'Số lượng' })}</div>` + box('g', 'Chỉ nằm trong mẻ này. Không có trong kho nên máy không so tồn.'),
                foot: () => btn('Thôi', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'them'),
                on: {
                    them: () => {
                        const ten = S.val('ten'), n = lam(S.num('sl'), LE);
                        if (!ten) { N.toast('Gõ tên thành phần trước đã.', 'r'); return; }
                        if (!(n > 0)) { N.toast('Gõ số lượng lớn hơn 0, ví dụ 2,5.', 'r'); return; }
                        r = { k: 'm' + (++soK), id: 0, mid: 0, m: {}, tuGhi: ten, dv: S.val('dv'), sl: n, quy: null };
                        S.close();
                    }
                },
                leave: () => xong(r)
            });
        });

        /* ---------- Sửa một dòng. moi: dòng vừa chọn, chưa nằm trong danh sách. Trả Promise<true: đã nhận> ---------- */
        function suaDong(r, moi) {
            return new Promise(xong => {
                let x = { mid: r.mid, m: r.m, dv: r.dv }, n = r.sl, gam = n ? n < 1 : !o.me, coQuy = !!r.quy, quy = r.quy ? Object.assign({}, r.quy) : { dv: '', tl: 0 }, theo = false, nhan = false;
                const cu = moi ? null : goc.ds.find(c => c.id && c.id === r.id), kg = () => C.isKg(x.dv), dungQuy = () => coQuy && !!quy.dv && quy.tl > 0;
                const tl = () => (dungQuy() ? quy.tl : kg() && gam ? 0.001 : 1), donVi = () => (dungQuy() ? quy.dv : kg() && gam ? 'g' : x.dv);
                const lanTl = () => (n > 0 && r.sl > 0 ? n / r.sl : 1);
                const cauTl = () => `Bật thì các thành phần khác cũng nhân ${nf(lanTl(), 3)}`;
                const cauQuy = () => (dungQuy() && n > 0 ? box('g', `${nf(lam(n / quy.tl, 3))} ${e(quy.dv)} là <b>${sl(n, x.dv)}</b>${x.mid ? `, tồn đang có ${sl(x.m.stock, x.m.material_unit === undefined ? x.dv : x.m.material_unit)}` : ''}.`) : '');
                const S = N.sheet({
                    title: () => tenDong(Object.assign({ tuGhi: r.tuGhi }, x)), focus: moi ? 'sl' : '',
                    body: () => `<div class="nhl">${step('sl', n === null ? '' : lam(n / tl(), 6), { b: N.buoc(n === null ? 1 : n / tl()), nhan: 'Số lượng' })}${kg() && !dungQuy() ? `<span class="qk">${['g', 'kg'].map(u => `<button type="button"${(u === 'g') === gam ? ' class="on" aria-pressed="true"' : ''} data-do="dv" data-id="${u}">${u}</button>`).join('')}</span>` : `<span class="dv">${e(donVi())}</span>`}</div>`
                        + (cu ? `<p class="hint">Trước là ${soDong(cu, sl)}${o.me ? '' : ` cho 1 ${e(o.dv)}`}.</p>` : moi && !o.me ? `<p class="hint">Số lượng cho 1 ${e(o.dv)}.</p>` : '')
                        + (o.me ? tick('quy', coQuy, 'Ghi theo đơn vị khác', `Riêng dòng này${x.mid ? `. Kho vẫn tính bằng ${e(x.m.material_unit === undefined ? x.dv : x.m.material_unit)}` : ''}`)
                            + (coQuy ? `<div class="row"><span class="l">Gọi là</span>${fld('qdv', quy.dv, 'chu', { nhan: 'Gọi là', max: 50, ph: 'bao, thùng…' })}</div><div class="row"><span class="l">1 <span data-p="ten">${e(quy.dv || 'đơn vị đó')}</span> bằng</span>${fld('qtl', quy.tl || '', 'so', { nhan: 'Bằng bao nhiêu ' + x.dv })}<b>${e(x.dv)}</b></div>` : '') + `<div data-p="quy">${cauQuy()}</div>`
                            : (!moi && ds.length > 1 && r.sl > 0 ? tick('theo', theo, 'Đổi cả công thức theo tỷ lệ này', `<span data-p="tl">${cauTl()}</span>`) : '')
                                + (moi ? '' : line('Đổi sang nguyên liệu khác', '', goIc, { i: 'swap', do: 'doi' }) + line('Đổi tên thường gọi', '', goIc, { i: 'ten', do: 'ten' }))),
                    foot: () => (moi ? btn('Thôi', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'xong') : btn(o.me ? 'Bỏ dòng này' : 'Bỏ khỏi món', 'red', 'bin', 'bo') + btn('Xong', 'pri', 'ok', 'xong')),
                    input: (f, el) => {
                        const v = so(el.value);
                        if (f === 'sl') { n = v >= 0 ? v * tl() : null; S.set('tl', cauTl()); S.set('quy', cauQuy()); }
                        if (f === 'qdv') { quy.dv = el.value.trim(); S.set('ten', e(quy.dv || 'đơn vị đó')); S.set('quy', cauQuy()); }
                        if (f === 'qtl') { quy.tl = v > 0 ? lam(v, 6) : 0; S.set('quy', cauQuy()); }
                    },
                    change: (f, el) => {
                        if (f === 'quy') coQuy = el.checked;
                        if (f === 'theo') theo = el.checked;
                        if (f !== 'sl') S.refresh();
                    },
                    on: {
                        dv: u => { gam = u === 'g'; S.refresh(); },
                        doi: () => layKho().then(() => { chonNl('Đổi nguyên liệu', () => true).then(m => { if (!m) return; const y = tuKho(m); if (y.dv !== x.dv) n = null; x = { mid: y.mid, m: y.m, dv: y.dv }; S.refresh(); if (n === null) N.toast(`Đơn vị đổi sang ${y.dv || 'khác'}, gõ lại số lượng.`); }); }),
                        ten: () => { doiTen(x.mid, x.m, () => { S.refresh(); L.refresh(); }); },
                        bo: () => { ds = ds.filter(y => y !== r); nhan = true; S.close(); },
                        xong: () => {
                            const chu = S.val('sl'), v = so(chu);
                            if (!(v >= 0) || (moi && !v)) { N.toast(!chu || v === 0 ? 'Gõ số lượng trước đã.' : 'Số lượng chưa đúng. Gõ số, ví dụ 28,8.', 'r'); return; }
                            if (coQuy && !dungQuy()) { N.toast(quy.dv ? `Gõ 1 ${quy.dv} bằng bao nhiêu ${x.dv}.` : 'Gõ tên đơn vị, ví dụ bao.', 'r'); return; }
                            const moiSl = lam(v * tl(), LE), k = theo && r.sl > 0 && moiSl > 0 ? moiSl / r.sl : 1;
                            if (v > 0 && !moiSl) { N.toast(`Số này quá nhỏ, ${noi} chỉ giữ ${LE} số lẻ.`, 'r'); return; }
                            if (moiSl > 99999999) { N.toast('Số này quá lớn, xem lại.', 'r'); return; }
                            ds.forEach(y => { if (y !== r) y.sl = lam(y.sl * k, LE); });
                            Object.assign(r, x, { sl: moiSl, quy: dungQuy() ? { dv: quy.dv, tl: quy.tl } : null });
                            nhan = true;
                            S.close();
                        }
                    },
                    leave: () => xong(nhan)
                });
            });
        }

        /* ---------- Lưu ---------- */
        /** Ghi một lần. Người khác vừa sửa trước thì máy chủ trả bản mới: đặt lại các chỗ sửa lên đó cho người dùng xem lại. Mất mạng lúc chờ rồi bấm Lưu lại cũng
         *  đi đường này: bản mới chính là bản mình vừa ghi, không còn chỗ nào khác, coi như đã lưu. */
        const ghiDi = () => o.gui(ds, goc.v, ghi.trim(), ra).then(r => { o.nhan(r); kq = 'xong'; }, err => {
            if (!err.res || !err.res.conflict) throw err;
            o.nhan(err.res);
            const cu = goc, ghiSua = ghi.trim() !== (cu.ghi || '').trim(), raSua = o.me && ra !== cu.ra;
            goc = o.doc();
            const g = ghepLai(ds, cu.ds, goc.ds);
            ds = g.ds;
            if (!ghiSua) ghi = goc.ghi || '';
            if (!raSua) ra = goc.ra === undefined ? null : goc.ra;
            const n = doi().length;
            nhac = `${o.me ? 'Mẻ này' : 'Công thức này'} vừa được sửa ở nơi khác. Máy đã lấy bản mới${n ? ` và đặt lại ${n} chỗ vừa sửa lên đó` : ''}. Xem lại rồi bấm Lưu.${g.mat.length ? ` Không đặt lại được: ${e(g.mat.join(', '))} (đã bị bỏ ở nơi khác).` : ''}`;
            kq = n || g.mat.length ? 'moi' : 'xong';
        });
        const cum = (t, giua, moi) => `<div class="cum"><span>${t}</span>${giua}${moi ? `<b>${moi}</b>` : ''}</div>`;
        const dongKiem = x => {
            if (x.kieu === 'xep') return cum('Thứ tự thành phần', '<small>xếp lại</small>');
            const t = e(tenDong(x.r)), so1 = soDong(x.r, sl);
            return x.kieu === 'them' ? cum(t, '<small>thêm mới</small>', so1) : x.kieu === 'bo' ? cum(t, `<small class="dt">bỏ</small><s>${so1}</s>`)
                : cum(x.kieu === 'doi' ? `${t}<br><small>thay cho ${e(tenDong(x.cu))}</small>` : t, `<s>${soDong(x.cu, sl)}</s>${ic('go', 16, 'var(--mo)')}`, so1);
        };
        async function luu() {
            if (trung().length) { N.toast('Còn nguyên liệu ghi hai lần. Bỏ dòng thừa, hoặc bấm Gộp lại.', 'r'); L.$('main').scrollTop = 0; return; }
            if (o.me && !ds.length) { N.toast('Mẻ phải còn ít nhất một thành phần. Muốn bỏ hẳn thì xóa mẻ.', 'r'); return; }
            if (o.me) await ghiDi();
            else if (!await N.ask({
                title: 'Lưu công thức mới?', text: `<b>${e(o.ten)}</b>, cho 1 ${e(o.dv)}`, ok: 'Lưu', icon: 'ok', cancel: 'Xem lại', kind: ds.length ? 'pri' : 'dan',
                html: doi().map(dongKiem).join('') + (ds.length ? box('y', 'Màn Định mức, giá vốn, cảnh báo thiếu nguyên liệu và đặt hàng nguyên liệu sẽ tính theo công thức mới. Mẻ đã lưu không đổi.') : ''),
                warn: ds.length ? '' : 'Bỏ hết thành phần thì món này không còn công thức: không tính được giá vốn, không cảnh báo được thiếu nguyên liệu.', run: ghiDi
            })) return;
            if (kq === 'xong') { L.close(); N.refresh(); N.toast(o.xong); return; }
            L.refresh();
            L.$('main').scrollTop = 0;
        }
    }

    function suaCongThuc(id) {
        const x = mon.get(id), dv = x.sp.unit || 'sản phẩm';
        moSua({
            title: `${x.ct.length ? 'Sửa' : 'Nhập'} công thức 1 ${dv}`, ten: x.sp.product_name, phu: 'Chưa bấm Lưu thì chưa có gì thay đổi', dv, xong: 'Đã lưu công thức.',
            doc: () => { const d = mon.get(id); return { ds: d.ct.map(tuCt), v: d.v }; },
            gui: (ds, v) => C.call('save_recipe', { product_id: id, version: v, items: JSON.stringify(ds.map(r => ({ id: r.id, material_id: r.mid, quantity: r.sl }))) }),
            nhan: r => { const d = mon.get(id); d.ct = r.recipe; d.v = r.version; demLai(d); daGhi = true; }
        });
    }
    function suaMe(bid, pid) {
        const b = cacMe.get(bid);
        moSua({
            title: 'Sửa mẻ', me: true, ten: tenMe(b), phu: `${e(b.product_name)} · ${xN(b.multiplier)}`, dv: b.product_unit || '', xong: 'Đã lưu mẻ.',
            doc: () => { const x = cacMe.get(bid); return { ds: x.items.map(tuMe), v: x.version, ghi: x.note || '', ra: x.output_qty, tinh: x.multiplier }; },
            gui: (ds, v, ghi, ra) => C.call('save_batch_edit', {
                batch_id: bid, version: v, note: ghi, output_qty: ra === null ? '' : ra,
                items: JSON.stringify(ds.map(r => ({ id: r.id, material_id: r.mid, custom_name: r.tuGhi, unit: r.dv, quantity: r.sl, conv_unit: r.quy ? r.quy.dv : '', conv_ratio: r.quy ? r.quy.tl : 0 })))
            }),
            nhan: r => { cacMe.set(bid, r.data); nhanDsMe(pid, r.batches); }
        });
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    N.start(manDau, {
        an: '.pf-modal,.pf-img-modal,.pf-unit-conv-modal,.pf-matinfo-modal,.pf-gallery-modal,.pf-lightbox',
        vao: () => { if (!nha) napNha(); },
        // Kéo rộng ra: bản máy tính mở đúng món đang xem, số vừa sửa trên điện thoại cũng có.
        ra: () => { if (cuoi && (daGhi || cuoi !== moMayTinh)) { C.open(cuoi); moMayTinh = cuoi; daGhi = false; } }
    });
    // Màn hay để mở cả ngày: mở lại sau hơn 3 phút thì mọi lớp đang xem lấy số mới. Màn sửa và màn cân giữ nguyên số lúc mở.
    P.lamMoi(() => { napNha(true); N.layers.forEach(L => { if (L.o.moiLai) L.o.moiLai(); }); }, () => true);
    const muon = Number(new URLSearchParams(window.location.search).get('pid'));      // từ Định mức sang
    if (muon > 0 && N.onPhone()) moMon(muon, 0, true);
})();
