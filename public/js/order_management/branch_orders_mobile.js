/* =====================================================================
 *  ĐƠN HÀNG TỪ CHI NHÁNH — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, lịch, khung trượt:         NVM     (public/js/shared/mobile_app.js)
 *    · Cách tính, lệnh máy chủ, tờ ảnh gửi khách:  BO_CORE (branch_orders.js) — đúng những hàm bản máy tính đang dùng.
 *    · Ngày, số lượng kèm đơn vị, gửi ảnh:         NVPhieu (public/js/shared/mobile_receipt.js)
 *    · Ô số lượng, ô tích, khung thiếu số lượng:   NVDon   (public/js/shared/mobile_order.js)
 *    · Giữ đơn nhập dở trên điện thoại:            NVNhap  (public/js/shared/mobile_draft.js)
 *  Đơn lấy từ máy chủ theo từng trang. Trước mỗi lần ghi máy đọc lại đơn: chi nhánh hay người khác vừa sửa thì báo, không đè;
 *  lần bấm trước đã ghi mà mất câu trả lời thì không ghi lần nữa (chi nhánh khỏi nhận hai thông báo).
 *
 *  Màn đầu → Danh sách đơn → Đơn → Ghi chú và phản hồi · Gửi ảnh đơn · Hàng thiếu → Một món thiếu
 *                                → Sửa đơn → Chọn hàng · Kiểm lại chỗ đã sửa
 *                                → Phiếu soạn của kho · Hẹn giờ bốc · Xuất kho
 *          → Thêm đơn hàng → Chọn khách → Thêm khách con · Chọn hàng → Kiểm lại trước khi tạo → Kết quả
 *          → Tự xóa đơn đã bốc
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.BO_CORE, P = window.NVPhieu, D = window.NVDon;
    if (!N || !C || !P || !D || !window.NVNhap) return;

    const { e, nf, tien, norm, ngayVN, ymd, homNay, ic, goIc, btn, mini, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, field, paging } = N;
    const { thu, ngayGon, luong, nr, con, veLai, chuaTai, yen } = P;
    const KHACH = window.OM_BC_PARENTS || [], CON = window.BO_CONFIG.subs;       // khách mẹ [{ id, name, short, color }] · khách con theo mã khách mẹ

    N.icon({ xoay: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20.5 3v5h-5"/>' });
    N.css(`.mau{display:inline-block;width:10px;height:10px;border-radius:99px;margin-right:7px;flex:none;box-shadow:0 0 0 1px var(--vien2)}.nl>.mau{margin:0 0 0 2px}.tt{display:flex;align-items:center;gap:6px;margin-top:7px;font-size:13.5px;font-weight:600}
.chip.b{background:var(--b1);border-color:var(--b1);color:var(--bchu)}.hang{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-bottom:8px}.cu{font-weight:400;color:var(--chu3)}
.bc{width:26px;height:26px;border-radius:99px;flex:none;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;background:var(--xam);color:var(--chu3)}.bc.xg{background:var(--xanh);color:#fff}.bc.ke{background:var(--the);border:2px solid var(--xanh);color:var(--lachu)}
.emo{display:flex;gap:7px;padding:4px 0 12px}.emo+.nl{border-top:1px solid var(--vien)}.emo button{flex:1;height:44px;border:1px solid var(--vien2);border-radius:99px;display:flex;align-items:center;justify-content:center;gap:5px;font-size:18px;background:var(--the)}.emo .on{background:var(--chon);border-color:var(--xanh)}.emo b{font-size:13px;color:var(--lachu)}
.loi{padding:11px 2px;font-size:15px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere}.tin{align-self:flex-start;max-width:86%;border:1px solid var(--vien);border-radius:14px;padding:10px 13px;line-height:1.5;background:var(--the);white-space:pre-line;overflow-wrap:anywhere}.tin small{display:block;margin-bottom:2px}.tin.ta2{align-self:flex-end;background:var(--chon);border-color:var(--g2)}footer .fld.tx{margin:0 0 10px;min-height:50px}
.ca{display:block;width:100%}.sph>.ca{flex:1;min-width:0;width:auto;margin:-12px 0;padding:12px 0;overflow-wrap:anywhere}.ft .sk{font-size:15.5px;text-align:right}.ft span{flex:none}.note b+small{display:block}.note small+b{display:block;margin-top:6px}.quy{flex:none;width:86px;font-size:13px;line-height:1.3;color:var(--chu3)}.nhs{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}
.hinh{width:44px;height:44px;flex:none;border-radius:9px;object-fit:cover;background:var(--xam)}.nl.con{padding-left:28px}.nl.con::before{content:'';width:12px;height:12px;border-left:1.5px solid var(--tat);border-bottom:1.5px solid var(--tat);border-radius:0 0 0 4px;margin:-8px -2px 0 -14px;flex:none}`);

    /* ---------- Chữ và số ---------- */
    const kg = n => luong(Math.round(n * 100) / 100, 'kg');
    const gia = n => nf(n, 2) + '&nbsp;₫';
    const soMon = n => n + ' mặt hàng';
    const mau = m => `<i class="mau" style="background:${/^#[0-9a-f]{3,8}$/i.test(m) ? m : '#16a34a'}"></i>`;
    const cuMoi = (a, b) => (a === b ? b : `<span class="cu">${a}</span> → ${b}`);
    /** "09:12 hôm nay" · "14:00 ngày mai" · "15:20 28/12". */
    const gioNgay = t => `${t.slice(11, 16)} ${{ [homNay(-1)]: 'hôm qua', [homNay()]: 'hôm nay', [homNay(1)]: 'ngày mai' }[t.slice(0, 10)] || ngayGon(t)}`;
    /** "35 phút trước" · "2 giờ trước" · "Hôm qua 15:20" · "28/12 09:15". */
    function cach(t) {
        const ngay = t.slice(0, 10), p = Math.floor((Date.now() - new Date(t.replace(' ', 'T'))) / 60000);
        if (ngay === homNay()) return p < 1 ? 'Vừa xong' : p < 60 ? p + ' phút trước' : Math.floor(p / 60) + ' giờ trước';
        return (ngay === homNay(-1) ? 'Hôm qua' : ngayGon(t)) + ' ' + t.slice(11, 16);
    }
    const themNgay = (t, n) => { const [y, m, d] = t.slice(0, 10).split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
    const bayGio = () => { const d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(N.hai).join(':'); };
    const chuNgay = n => (n === 30 ? '1 tháng' : n + ' ngày');

    /* ---------- Hàng hóa ----------
     * Một dòng hàng: { key, type: 'product'|'material', pid, name, unit, price, weight, qty, co: tồn nhà máy (null = không rõ), stock: tồn để so thiếu
     * (null = không so: nguyên vật liệu), ops: mấy đơn vị một kiện, pack: tên kiện } */
    let soDong = 0;
    const khoa = v => v.type + ':' + v.pid;
    const tuDon = i => ({ type: i.type, pid: i.pid, name: i.name, unit: i.unit, price: i.price, weight: i.weight_kg, qty: i.qty, co: i.on_hand, stock: i.is_material || !i.pid ? null : i.stock, ops: i.ops, pack: i.pack });
    const tuKho = i => ({ type: i.item_type, pid: i.item_id, name: i.product_name, unit: i.unit, price: i.system_price, weight: i.weight_kg, ops: i.ops_qty, pack: i.short_name });
    const tuInfo = (type, pid, r) => ({ type, pid, name: r.product_name, unit: r.unit || '', price: Number(r.system_price), weight: Number(r.weight_kg), co: Number(r.stock), stock: type === 'material' ? null : Number(r.stock), ops: Number(r.ops_qty), pack: r.short_name || '' });
    const coKien = v => v.ops > 0 && !!v.pack;
    /** Số lượng đổi ra kiện: "1 thùng 10 gói". Hàng không có quy cách thì giữ nguyên đơn vị. */
    function kien(n, v) {
        if (!coKien(v)) return luong(n, v.unit);
        const k = C.packs(n, v.ops);
        return [k.whole ? luong(k.whole, v.pack.toLowerCase()) : '', k.rem || !k.whole ? luong(k.rem, v.unit) : ''].filter(Boolean).join(' ');
    }
    const quyCach = v => (coKien(v) ? `${luong(v.ops, v.unit)} một ${e(v.pack.toLowerCase())}` : '');
    const duKien = v => (v.qty >= v.ops ? kien(v.qty, v) : `Chưa đủ 1 ${e(v.pack.toLowerCase())}`);
    const CHU_KIEN = { B: 'bao', T: 'thùng', K: 'kiện' };
    /** ['4B', '1T'], 2 → "4 bao, 1 thùng, 2 món lẻ". */
    const kienChu = (parts, le) => parts.map(x => luong(parseInt(x, 10), CHU_KIEN[x.slice(-1)])).concat(le ? luong(le, 'món lẻ') : []).join(', ');
    /** Tồn n viết ra chữ, null = không rõ. f: cách viết số, ví dụ đổi ra kiện. */
    const tonChu = (n, f) => (n === null ? 'chưa rõ tồn' : n > 0 ? 'tồn ' + f(n) : n < 0 ? 'tồn âm ' + f(-n) : 'đang hết');
    const tonLe = v => tonChu(v.co, n => luong(n, v.unit)), tonKien = v => tonChu(v.co, n => kien(n, v));
    const hoa = t => t.charAt(0).toUpperCase() + t.slice(1);
    /** Hàng vượt tồn trong các dòng ds; một hàng nằm nhiều dòng thì cộng dồn. */
    const thieu = ds => C.shorts(ds.map(v => ({ key: khoa(v), name: v.name, unit: v.unit, qty: v.qty, stock: v.stock }))).map(s => Object.assign(s, { pid: Number(s.key.slice(8)) }));
    const nutGoc = (i, viec, id, nhan) => `<button type="button" class="bo" data-do="${viec}" data-id="${id}" aria-label="${e(nhan)}">${ic(i, 20)}</button>`;
    const quyRa = v => (v.qty > 0 ? (v.qty >= v.ops ? '= ' : '') + duKien(v) : ''), cumNhan = nhan => (nhan ? `<div class="nhs">${nhan}</div>` : '');
    const theHang = (v, nut, phu, nhan) => `<section class="sec sp"><div class="sph"><b>${e(v.name)}</b>${nut}</div>${phu.map(t => `<div class="spq">${t}</div>`).join('')}`
        + `<div class="dat">${coKien(v) ? `<span class="quy" data-p="quy${v.key}">${quyRa(v)}</span>` : ''}${D.buocSl(v.key, v.qty, v.name)}</div><div data-p="nhan${v.key}">${cumNhan(nhan)}</div></section>`;
    /** Đang gõ số lượng: thay chữ quanh các ô, không đụng tới ô (vẽ lại cả màn sau mỗi chữ số thì con trỏ nhảy). nhan(v): nhãn dưới dòng v. */
    const thayChu = (L, ds, nhan) => ds.forEach(v => { L.set('quy' + v.key, quyRa(v)); L.set('nhan' + v.key, cumNhan(nhan(v))); });

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    let dem = null, ngayXoa = null, demHong = false;       // số đơn từng nhóm (xem om_orders_list) · đơn đã bốc giữ mấy ngày, 0 = giữ mãi · chưa tải được
    const nhoDem = r => { dem = r.dem; ngayXoa = r.ngay; demHong = false; N.refresh(); };
    const taiDem = () => C.list({ nhom: 'chua', page: 1 }).then(nhoDem, () => { demHong = true; N.refresh(); });

    const manDau = {
        title: 'Đơn hàng từ chi nhánh',
        live: true,
        body: () => {
            const d = dem || {}, chu = (n, co, khong) => (dem ? (n ? co : khong) : demHong ? 'Chưa tải được số đơn' : 'Đang tải…');
            return sec('Nhập liệu', menu('plus', 'Thêm đơn hàng', 'Nhà máy tự nhập đơn cho chi nhánh', { do: 'them', c: 'cg' }) + (T ? menu('clock', 'Đơn đang nhập dở', moTaNhap(), { do: 'do', n: 1 }) : ''))
                + sec('Xem', searchIn('Tìm chi nhánh, sản phẩm…', 'tim')
                    + menu('note', 'Đơn mới, chưa xác nhận', chu(d.moi, 'Chi nhánh đang chờ trả lời', 'Không có đơn nào'), { do: 'nhom', id: 'moi', n: d.moi, red: 1, c: 'co' })
                    + menu('box', 'Kho đã soạn xong', chu(d.soan, 'Xem lại rồi cập nhật đơn', 'Chưa có phiếu nào soạn xong'), { do: 'nhom', id: 'soan', n: d.soan, red: 1, c: 'co' })
                    + menu('truck', 'Mọi đơn chưa bốc', chu(d.thieu, d.thieu + ' đơn đang thiếu hàng', d.chua ? 'Không đơn nào thiếu hàng' : 'Không có đơn nào'), { do: 'nhom', id: 'chua', n: d.chua, c: 'cb' })
                    + menu('hist', 'Đơn đã bốc', chu(ngayXoa, `Tự xóa sau ${chuNgay(ngayXoa)}`, 'Không tự xóa'), { do: 'nhom', id: 'da', n: d.da }))
                + sec('Cài đặt', menu('gear', 'Tự xóa đơn đã bốc', chu(ngayXoa, `Đang đặt: sau ${chuNgay(ngayXoa)}`, 'Đang đặt: không tự xóa'), { do: 'tuxoa' }));
        },
        foot: () => foot(btn('Thêm đơn', 'out', 'plus', 'them') + btn('Đơn chưa bốc', 'pri', 'truck', { do: 'nhom', id: 'chua' })),
        on: {
            them: () => themDon(),
            do: () => moNhap(),
            tim: id => moDanhSach('tat', { focus: true, noi: id === 'noi' }),
            nhom: id => moDanhSach(id),
            tuxoa: () => moTuXoa()
        }
    };

    /* =================================================================
     *  DANH SÁCH ĐƠN
     *  Một đơn là một hàng của C.list (xem om_order_json ở order_managementModel.php).
     * ================================================================= */
    const tenDon = o => o.customer + (o.sub ? ' › ' + o.sub : '');
    function nhan(o) {
        const s = o.slip;
        if (o.picked) return chip('Đã bốc', 'g');
        if (s && !s.synced) return s.status === 'done' ? chip('Kho soạn xong', 'g') : chip('Kho đang soạn', 'b');
        if (s) return chip('Chờ bốc', 'y');
        return o.confirmed ? chip('Đã xác nhận', 'g') : o.admin_made ? chip('Nhà máy tự nhập', 'x') : chip('Chưa xác nhận', 'y');
    }
    const quaHen = o => !o.picked && o.pickup_time !== '' && new Date(o.pickup_time.replace(' ', 'T')) < new Date();
    const dong = (i, mauChu, chu) => `<div class="tt ${mauChu}">${ic(i, 17)}${chu}</div>`;
    /** k: chữ đang tìm, đã bỏ dấu. */
    function theDon(o, k) {
        const khop = k ? o.items.filter(i => norm(i.name).indexOf(k) >= 0) : [];
        return `<button type="button" class="sec sp" data-do="don" data-id="${o.id}"><div class="sph"><b>${mau(o.color)}${e(o.customer)}</b>${nhan(o)}</div>`
            + (o.to ? `<div class="spq"><b>${e(o.to.name)}</b>${o.to.address ? ' · ' + e(o.to.address) : ''}</div>` : '')
            + `<div class="spq">${[cach(o.created_at), soMon(o.items.length), o.note ? 'có ghi chú' : '', o.locked ? 'đã khóa' : ''].filter(Boolean).join(' · ')}</div>`
            + (khop.length ? `<div class="spq">${khop.slice(0, 2).map(i => `${e(i.name)}: <b>${luong(i.qty, i.unit)}</b>`).join('<br>')}${khop.length > 2 ? `<br>và ${khop.length - 2} món khớp nữa` : ''}</div>` : '')
            + (o.picked ? (o.picked_at ? dong('truck', '', 'Bốc lúc ' + gioNgay(o.picked_at)) : '')
                : (o.shorts.length ? dong('warn', 'dt', `Thiếu tồn ${o.shorts.length} sản phẩm`) : dong('ok', 'gr', 'Đủ tồn toàn bộ'))
                    + (o.pickup_time ? dong('clock', quaHen(o) ? 'or' : '', (quaHen(o) ? 'Quá giờ hẹn bốc ' : 'Hẹn bốc ') + gioNgay(o.pickup_time)) : ''))
            + `<div class="two"><span><small>Giá trị</small><b class="money">${tien(o.value)}</b></span><span><small>Khối lượng</small><b>${kg(o.weight)}</b></span></div></button>`;
    }

    const NHOM = {      // nhóm mở riêng từ màn đầu thì không có hàng tab
        moi: ['Đơn mới, chưa xác nhận', 'Không có đơn mới nào đang chờ'], soan: ['Kho đã soạn xong', 'Chưa có phiếu nào soạn xong'],
        chua: ['', 'Không có đơn nào chưa bốc'], da: ['', 'Không có đơn nào đã bốc'], tat: ['', 'Chưa có đơn hàng nào']
    };
    let dsMo = null;                // danh sách đang mở: hàm lấy lại ngầm trang đang xem
    let coGhi = false;              // đã ghi gì từ lúc mở trang: chuyển sang khổ máy tính thì phải tải lại trang
    const daGhi = () => { coGhi = true; taiDem(); if (dsMo) dsMo(); };

    /** nhom: nhóm mở sẵn. tim: { focus, noi } khi vào bằng ô tìm ở màn đầu. */
    function moDanhSach(nhom, tim) {
        const [rieng] = NHOM[nhom];
        let kw = '', r = null, dang = true, hong = false, lan = 0;
        const tai = (trang, ngam) => {
            const n = ++lan;
            if (!ngam) { dang = true; hong = false; L.refresh(); }
            C.list({ nhom, q: kw, page: trang }).then(x => {
                if (n !== lan) return;
                const moi = dang;
                r = x; dang = hong = false; L.page = x.page;
                if (!kw) nhoDem(x);
                N.refresh();
                if (moi) L.$('main').scrollTop = 0;
            }, () => { if (n === lan && dang) { dang = false; hong = true; L.refresh(); } });
        };
        const L = N.open({
            title: rieng || 'Đơn hàng từ chi nhánh', live: true,
            leave: () => { lan++; dsMo = null; },
            search: Object.assign({ ph: 'Tìm chi nhánh, sản phẩm…', input: v => { kw = v; tai(1); } }, tim),
            body: l => {
                const d = r ? r.dem : dem, so = k => (d ? ' ' + d[k] : '');
                return (rieng ? '' : tabs([['chua', 'Chưa bốc' + so('chua')], ['da', 'Đã bốc' + so('da')], ['tat', 'Tất cả' + so('tat')]], nhom, 'tab'))
                    + (dang ? loading(kw ? 'Đang tìm…' : '') : hong ? chuaTai('Chưa tải được danh sách đơn')
                        : r.rows.length ? r.rows.map(o => theDon(o, norm(kw))).join('') + paging(l, new Array(r.total), 10, 'đơn').html
                            : kw ? empty('find', 'Không tìm thấy đơn nào', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`) : empty('truck', NHOM[nhom][1]));
            },
            on: {
                tab: id => { nhom = id; tai(1); },
                _trang: n => { tai(L.page + Number(n)); },
                lai: () => { tai(L.page); },
                don: id => { moDon(r.rows.find(o => o.id === Number(id))); }
            }
        });
        dsMo = () => tai(L.page, true);
        tai(1);
    }

    /* =================================================================
     *  MỘT ĐƠN
     *  d = { o: đơn, L: màn sẽ đóng khi đơn không còn }. Màn con nào cũng nhận d và đọc d.o, nên đọc lại một lần là mọi màn có số mới.
     * ================================================================= */
    /** Đọc lại đơn từ máy chủ. Đơn vừa bị xóa ở nơi khác thì đóng các màn của nó. */
    async function docLai(d) {
        const o = await C.one(d.o.id);
        if (!o) { d.L.close(); daGhi(); throw new Error('Đơn này vừa bị xóa ở nơi khác.'); }
        d.o = o;
        N.refresh();
        return o;
    }
    /** Đổi vài trường của đơn (moi) bằng lệnh viec(mã đơn). Máy chủ đã đúng như vậy rồi thì không ghi nữa. */
    async function doi(d, moi, viec) {
        await docLai(d);
        if (Object.keys(moi).every(k => String(d.o[k]) === String(moi[k]))) return;
        await viec(d.o.id);
        Object.assign(d.o, moi);
        daGhi();
        veLai();
        await docLai(d).catch(() => {});
    }

    /** Bước nên làm kế tiếp: 1 xác nhận · 2 phiếu soạn · 3 hẹn giờ · 4 xuất kho · 0 đơn đã bốc. Bước nào cũng bấm được, không bắt theo thứ tự. */
    const buocToi = o => (o.picked ? 0 : !o.confirmed && !o.admin_made ? 1 : !o.slip || !o.slip.synced ? 2 : !o.pickup_time ? 3 : 4);
    function cacBuoc(o) {
        const s = o.slip, ai = !o.admin_made, toi = buocToi(o);
        const ds = [
            [o.confirmed, 'xacnhan', ...(o.confirmed ? ['Đã xác nhận đơn', ai ? 'Chi nhánh đã nhận thông báo' : 'Đơn nhà máy tự nhập'] : ['Xác nhận đơn', ai ? 'Chi nhánh nhận thông báo' : 'Đơn nhà máy tự nhập, không báo ai'])],
            [s && s.synced, 'kho', ...(!s ? ['Gửi phiếu soạn xuống kho', 'Kho soạn xong sẽ báo lại'] : s.synced ? ['Kho đã soạn, đơn lấy theo số kho', 'Bấm để gửi kho soạn thêm phiếu nữa']
                : s.status === 'done' ? ['Kho đã soạn xong', 'Bấm để xem lại rồi lấy số của kho'] : ['Kho đang soạn', 'Bấm để xem kho soạn tới đâu'])],
            [o.pickup_time, 'hen', ...(o.pickup_time ? ['Hẹn bốc ' + gioNgay(o.pickup_time), ai ? 'Bấm để đổi giờ và báo lại' : 'Bấm để đổi giờ'] : ['Hẹn giờ bốc', ai ? 'Chi nhánh nhận thông báo' : 'Đặt ngày giờ xe tới lấy hàng'])],
            [o.picked, 'xuat', ...(o.picked ? ['Đã bốc' + (o.picked_at ? ' ' + gioNgay(o.picked_at) : ''), 'Chưa lập phiếu xuất kho thì bấm vào đây'] : ['Xuất kho', 'Đánh dấu đã bốc, mở phiếu xuất kho'])]
        ];
        return sec('Bốn bước của đơn', ds.map(([xong, viec, t, s2], i) => `<button type="button" class="nl${i + 1 === toi ? ' moi' : ''}" data-do="${viec}"><span class="bc${xong ? ' xg' : i + 1 === toi ? ' ke' : ''}">${xong ? ic('ok', 16) : i + 1}</span><span class="mt"><b>${t}</b><small>${s2}</small></span>${goIc}</button>`).join(''));
    }
    function nutToi(o) {
        const s = o.slip;
        return [null, ['Xác nhận đơn', 'ok', 'xacnhan'], !s || s.synced ? ['Gửi kho soạn', 'go', 'kho'] : s.status === 'done' ? ['Lấy số của kho', 'swap', 'kho'] : ['Xem kho soạn', 'box', 'kho'],
            ['Hẹn giờ bốc', 'cal', 'hen'], ['Xuất kho', 'truck', 'xuat']][buocToi(o)];
    }

    const hangEmo = o => `<div class="emo">${o.fb.emojis.map(x => `<button type="button"${x.mine ? ' class="on"' : ''} aria-pressed="${x.mine}" data-do="emo" data-id="${x.e}" aria-label="${x.e}${x.n ? `, ${x.n} người` : ''}">${x.e}${x.n ? `<b>${x.n}</b>` : ''}</button>`).join('')}</div>`;
    const loi = o => (o.note ? `<div class="loi">${e(o.note)}</div>` : '');
    function khoiGhiChu(o) {
        if (o.admin_made) return sec('Ghi chú của nhà máy', loi(o) + line(o.note ? 'Sửa ghi chú' : 'Thêm ghi chú', '', goIc, { i: 'pen', do: 'ghichu' }));
        if (!o.fb) return '';
        const ds = o.fb.replies, m = ds[ds.length - 1];
        return sec('Ghi chú của chi nhánh', loi(o) + hangEmo(o) + line(m ? `Phản hồi · ${ds.length}` : 'Viết phản hồi', m ? `${m.mine ? 'Bạn' : e(m.name)}: ${e(m.text)}` : 'Chi nhánh nhận thông báo', goIc, { i: 'chat', do: 'phanhoi' }));
    }
    function dongMon(o, i) {
        const s = o.shorts.find(x => i.type === 'product' && x.pid === i.pid), v = tuDon(i);
        return line(e(i.name), o.picked ? gia(i.price) : i.is_material ? 'Nguyên vật liệu · ' + tonKien(v) : hoa(tonKien(v)),
            nr(luong(i.qty, i.unit), !o.picked ? (s ? `<span class="dt">Thiếu ${nf(s.lack)}</span>` : '') : coKien(v) ? duKien(v) : ''), { do: 'mon', id: i.idx });
    }
    function moMon(o, i) {
        const v = tuDon(i), s = o.shorts.find(x => i.type === 'product' && x.pid === i.pid);
        N.sheet({
            title: i.name,
            body: () => row('Số lượng', luong(i.qty, i.unit)) + (coKien(v) ? row('Đổi ra kiện', `${kien(i.qty, v)}<small>${quyCach(v)}</small>`) : '')
                + row('Ở nhà máy', hoa(tonKien(v))) + (s ? row('Đang thiếu', `<span class="dt">${luong(s.lack, i.unit)}</span>${s.qty !== i.qty ? `<small>Món này nằm nhiều dòng, cả đơn đặt ${luong(s.qty, i.unit)}</small>` : ''}`) : '')
                + row('Khối lượng', kg(i.qty * i.weight_kg)) + row('Giá bán', gia(i.price)) + row('Giá trị', tien(i.value), { m: 1 }),
            foot: () => btn('Đóng', 'out', '', '_dong')
        });
    }

    function moDon(o) {
        const d = { o, L: null };
        d.L = N.open({
            title: () => tenDon(d.o), live: true,
            more: () => viecKhac(d),
            body: () => {
                const o = d.o, nguoi = (o.to ? row('Giao tới', e(o.to.address) || 'Chưa ghi địa chỉ') : '') + (o.receiver ? row('Người nhận', e(o.receiver)) : '');
                return `<section class="sec sum"><div class="hang">${nhan(o)}${o.locked ? chip('Đã khóa', 'x') : ''}</div><b class="big money">${tien(o.value)}</b><small>${soMon(o.items.length)} · ${kg(o.weight)}<br>Đặt lúc ${gioNgay(o.created_at)}</small></section>`
                    + (o.picked && o.picked_at && ngayXoa ? box('g', `Đơn tự rời danh sách sau ${chuNgay(ngayXoa)}, vào ${ngayVN(themNgay(o.picked_at, ngayXoa))}. Muốn giữ lâu hơn thì đổi ở Cài đặt.`) : '')
                    + (!o.picked && o.shorts.length ? sec('', line(`<span class="dt">Thiếu tồn ${o.shorts.length} sản phẩm</span>`, o.shorts.slice(0, 5).map(s => `${e(s.name)}: thiếu ${luong(s.lack, s.unit)}`).join('<br>') + (o.shorts.length > 5 ? `<br>và ${o.shorts.length - 5} món nữa` : ''), goIc, { i: 'warn', ic: 'var(--dochu)', do: 'thieu' })) : '')
                    + (nguoi ? sec('', nguoi) : '') + khoiGhiChu(o) + cacBuoc(o) + sec(`Hàng trong đơn · ${o.items.length}`, o.items.map(i => dongMon(o, i)).join(''));
            },
            foot: () => {
                if (d.o.picked) return foot(btn('Gửi ảnh đơn', 'out', 'share', 'anh'));
                const [t, i, viec] = nutToi(d.o);
                return foot(btn('Sửa đơn', 'out', 'pen', 'sua') + btn(t, 'pri', i, viec));
            },
            on: {
                xacnhan: () => (d.o.confirmed ? hoiBoXacNhan(d) : xacNhan(d, 1)),
                kho: () => guiKho(d),
                hen: () => henBoc(d),
                xuat: () => xuatKho(d),
                sua: () => moSua(d),
                anh: () => guiAnhDon(d),
                thieu: () => moThieu(tenDon(d.o), d.o.shorts),
                mon: id => moMon(d.o, d.o.items.find(i => i.idx === Number(id))),
                emo: id => thaHinh(d, id),
                phanhoi: () => moPhanHoi(d),
                ghichu: () => moGhiChu(d)
            }
        });
        docLai(d).catch(err => { if (!con(d.L)) N.fail(err); });      // đơn lấy từ danh sách có thể đã cũ; chưa có mạng thì vẫn xem được
    }

    /* ---------- Xác nhận, khóa, đánh dấu đã bốc, xóa ---------- */
    async function xacNhan(d, on) {
        await doi(d, { confirmed: on }, id => C.setConfirmed(id, on));
        N.toast(!on ? 'Đã bỏ xác nhận đơn.' : d.o.admin_made ? 'Đã xác nhận đơn.' : 'Đã xác nhận đơn, chi nhánh nhận được thông báo.');
    }
    const hoiBoXacNhan = d => N.ask({
        title: 'Bỏ xác nhận đơn này?', text: d.o.admin_made ? 'Đơn về lại lúc chưa xác nhận.' : 'Đơn về lại nhóm chưa xác nhận. Chi nhánh không nhận thông báo; xác nhận lại thì họ nhận thêm một lần.',
        ok: 'Bỏ xác nhận', icon: 'x'
    }).then(ok => (ok ? xacNhan(d, 0) : null));

    async function viecKhac(d) {
        const o = d.o;
        const v = await N.options({
            title: tenDon(o),
            items: [
                { id: 'anh', i: 'share', t: 'Gửi ảnh đơn', s: 'Qua Zalo, Messenger hoặc lưu vào máy' },
                o.picked && { id: 'sua', i: 'pen', t: 'Sửa đơn', s: 'Đơn đã bốc: chỉ sửa khi ghi nhầm' },
                { id: 'khoa', i: 'lock', t: o.locked ? 'Mở khóa đơn' : 'Khóa đơn', s: o.locked ? 'Chi nhánh sửa lại được' : 'Chi nhánh không sửa được nữa' },
                { id: 'boc', i: 'truck', t: o.picked ? 'Bỏ đánh dấu đã bốc' : 'Đánh dấu đã bốc', s: o.picked ? 'Đơn về lại nhóm chưa bốc' : 'Không lập phiếu xuất kho' },
                o.confirmed && { id: 'boxn', i: 'x', t: 'Bỏ xác nhận đơn', s: 'Hỏi lại trước khi bỏ' },
                { id: 'xoa', i: 'bin', red: 1, t: 'Xóa đơn', s: 'Hỏi lại trước khi xóa' }
            ].filter(Boolean)
        });
        if (v === 'anh') guiAnhDon(d);
        if (v === 'sua') await moSua(d);
        if (v === 'boxn') await hoiBoXacNhan(d);
        if (v === 'xoa') await xoaDon(d);
        if (v === 'khoa') {
            const on = o.locked ? 0 : 1;
            await doi(d, { locked: on }, id => C.setLock(id, on));
            N.toast(on ? 'Đã khóa đơn. Chi nhánh không sửa được nữa.' : 'Đã mở khóa đơn.');
        }
        if (v === 'boc') {
            const on = o.picked ? 0 : 1;
            await doi(d, { picked: on }, id => C.setPicked(id, on));
            N.toast(on ? 'Đã đánh dấu đã bốc. Phiếu xuất kho chưa lập.' : 'Đơn về lại nhóm chưa bốc.');
        }
    }

    async function xoaDon(d) {
        const o = d.o, s = o.slip, kho = s && !s.synced && !o.picked;
        const ok = await N.ask({
            title: 'Xóa đơn này?', text: `<b>${e(tenDon(o))}</b><br>${soMon(o.items.length)}, ${tien(o.value)}`,
            html: box('r', 'Đơn biến khỏi danh sách của nhà máy. <b>Không lấy lại được.</b>')
                + (kho ? '<p></p>' + box('y', s.status === 'done' ? 'Kho đã soạn xong phiếu của đơn này, <b>nhớ báo kho cất hàng lại</b>.' : 'Kho đang soạn phiếu của đơn này. Xóa đơn thì <b>phiếu ở kho cũng bị hủy</b>.') : '')
                + (o.picked || o.admin_made ? '' : '<p class="hint">Đơn chưa bốc nên chi nhánh nhận thông báo “Nhà máy đã bỏ qua đơn hàng”. Họ vẫn còn đơn trong lịch sử của mình.</p>'),
            ok: 'Xóa đơn', kind: 'dan', icon: 'bin', run: async () => { if (await C.one(o.id)) await C.remove(o.id); }
        });
        if (!ok) return;
        d.L.close();
        daGhi();
        N.toast(`Đã xóa đơn của ${tenDon(o)}.`);
    }

    const guiAnhDon = d => P.guiAnh({
        title: 'Gửi ảnh đơn', tep: D.tenTep('don-hang', tenDon(d.o), d.o.created_at), luu: true,
        tick: d.o.shorts.length ? { t: 'Kèm phần báo vượt tồn', s: 'Bỏ tích thì khách không thấy số tồn của nhà máy', on: true } : null,
        anh: co => yen().then(() => C.orderPng(d.o, co))
    });

    /* ---------- Ghi chú và phản hồi ---------- */
    async function thaHinh(d, hinh) {
        d.o.fb = await C.react(d.o.id, hinh);
        veLai();
    }
    function moPhanHoi(d) {
        const gon = t => t.replace(/\s+/g, ' ').trim(), giong = t => d.o.fb.replies.filter(r => r.mine && gon(r.text) === gon(t)).length;
        let chu = '', treo = null;            // treo: phản hồi gửi rồi mà mất câu trả lời: { chu, co: số tin giống hệt có từ trước }
        const tin = r => `<div class="tin${r.side === 'factory' ? ' ta2' : ''}"><small><b>${r.mine ? 'Bạn' : (r.side === 'factory' ? '' : 'Chi nhánh · ') + e(r.name)}</b> · ${e(r.at.replace(' ' + ngayVN(homNay()), ''))}</small>${e(r.text)}</div>`;
        N.open({
            title: 'Ghi chú và phản hồi', x: true, live: true,
            dirty: () => chu.trim() !== '' && { title: 'Bỏ phản hồi đang viết?', text: 'Phản hồi này chưa gửi cho chi nhánh.', ok: 'Bỏ', cancel: 'Viết tiếp' },
            body: () => {
                const fb = d.o.fb, ai = fb.emojis.filter(x => x.n).map(x => `${x.e} ${e(x.who.join(', '))}`);
                return sec(`Ghi chú của ${e(d.o.customer)}`, loi(d.o) + hangEmo(d.o)) + (ai.length ? `<p class="hint">${ai.join(' · ')}</p>` : '') + fb.replies.map(tin).join('')
                    + '<p class="hint">Bấm lại hình đã chọn thì bỏ. Mỗi người một hình cho mỗi đơn.</p>';
            },
            foot: () => `<textarea class="fld tx" data-f="chu" rows="2" maxlength="1000" placeholder="Viết phản hồi gửi chi nhánh…" aria-label="Phản hồi">${e(chu)}</textarea>` + foot(btn('Gửi phản hồi', 'pri', 'chat', 'gui')),
            input: (f, x) => { chu = x.value; },
            on: {
                emo: id => thaHinh(d, id),
                gui: async (id, L) => {
                    const t = chu.trim(), x = L.$('[data-f="chu"]');
                    if (!t) { N.toast('Viết phản hồi trước đã.', 'r'); x.focus(); return; }
                    if (treo && treo.chu === t) await docLai(d); else treo = { chu: t, co: giong(t) };
                    if (giong(t) <= treo.co) d.o.fb = await C.reply(d.o.id, t);
                    treo = null;
                    chu = x.value = '';
                    L.refresh();            // vẽ ngay để cuộn được tới tin vừa gửi
                    veLai();
                    const m = L.$('main');
                    m.scrollTop = m.scrollHeight;
                    N.toast('Đã gửi phản hồi cho chi nhánh.');
                }
            }
        });
    }
    /** Ghi chú của đơn nhà máy tự nhập. Lời của chi nhánh thì chỉ xem. */
    function moGhiChu(d) {
        let chu = d.o.note;
        N.sheet({
            title: 'Ghi chú của đơn', focus: 'ghi',
            dirty: () => chu.trim() !== d.o.note && { title: 'Bỏ chỗ vừa sửa?', text: 'Ghi chú chưa được lưu.', ok: 'Bỏ', cancel: 'Sửa tiếp' },
            body: () => field('Ghi chú', 'ghi', chu, 'vanban', { dong: 4, max: 1000, ph: 'Ví dụ: có VAT, giao buổi sáng' }),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            input: (f, x) => { chu = x.value; },
            on: {
                luu: async (id, L) => {
                    const t = chu.trim();
                    if (t !== (await docLai(d)).note) { await C.save({ id: d.o.id, quantities: {}, additions: [], removed: [], note: t }); d.o.note = t; daGhi(); }
                    L.close();
                    N.refresh();
                    N.toast('Đã lưu ghi chú.');
                }
            }
        });
    }

    /* ---------- Hẹn giờ bốc ---------- */
    async function henBoc(d) {
        const ai = !d.o.admin_made, qua = (ngay, gio) => `${ngay} ${gio}` <= `${homNay()} ${bayGio().slice(0, 5)}`;
        let ngay = d.o.pickup_time.slice(0, 10), gio = d.o.pickup_time.slice(11, 16) || '08:00', r = null;
        if (!ngay || qua(ngay, gio)) ngay = homNay(qua(homNay(), gio) ? 1 : 0);
        do {
            const cho = N.pickDate({
                title: 'Hẹn giờ bốc', value: ngay, time: gio, min: homNay(), nhanGio: 'Giờ bốc', quick: [['Hôm nay', homNay()], ['Ngày mai', homNay(1)], ['Ngày kia', homNay(2)]],
                ok: () => (ai ? 'Hẹn và báo' : 'Hẹn giờ'),
                phu: (k, g) => `<p class="hint">${qua(k, g) ? '<span class="dt">Giờ này đã qua, chọn giờ khác.</span>' : ai ? `Chi nhánh nhận thông báo: đơn sẽ được bốc lúc ${g} ${ngayVN(k)}.` : 'Đơn nhà máy tự nhập nên không có ai nhận thông báo.'}</p>`
            });
            if (r) N.toast('Giờ này đã qua, chọn giờ khác.', 'r');
            r = await cho;
            if (!r) return;
            ngay = r.date; gio = r.time;
        } while (qua(ngay, gio));
        const t = `${ngay} ${gio}`;
        await doi(d, { pickup_time: t + ':00' }, id => C.setPickup(id, t.replace(' ', 'T')));
        N.toast(`Đã hẹn bốc ${gioNgay(t)}${ai ? ' và báo cho chi nhánh' : ''}.`);
    }

    /* ---------- Xuất kho ---------- */
    async function xuatKho(d) {
        const o = await docLai(d), s = o.slip, nhac = [
            o.picked ? 'Đơn này đã đánh dấu Đã bốc. Phiếu xuất kho đã ghi rồi thì <b>đừng ghi lần nữa</b>, tồn sẽ bị trừ hai lần.' : '',
            o.picked || !s || s.synced ? '' : s.status === 'done' ? 'Kho soạn xong rồi nhưng <b>chưa lấy số của kho vào đơn</b>. Phiếu xuất kho sẽ theo số đang ghi trong đơn.' : 'Kho <b>chưa soạn xong</b> phiếu của đơn này.',
            !o.picked && o.shorts.length ? `Đơn đang <b>thiếu tồn ${o.shorts.length} món</b>. Bấm Ghi ở phiếu xuất kho thì máy báo thiếu.` : ''
        ].filter(Boolean).map(t => box('y', t) + '<p></p>').join('');
        let url = '';
        const ok = await N.ask({
            title: o.picked ? 'Mở phiếu xuất kho?' : 'Xuất kho đơn này?',
            html: (o.reminders.length ? box('y', o.reminders.map(r => `<b>${e(r.note)}</b><small>${r.customer_id ? 'Nhắc riêng cho chi nhánh này' : 'Nhắc chung cho mọi khách'}</small>`).join('')) + '<p></p>' : '') + nhac
                + `<p class="p">${o.picked ? 'Máy mở' : 'Máy đánh dấu <b>Đã bốc</b> rồi mở'} phiếu Xuất kho bán hàng, khách và hàng đã điền sẵn. Bạn xem lại rồi bấm Ghi ở đó thì mới trừ tồn.</p>${o.picked || o.admin_made ? '' : '<p class="hint">Chi nhánh nhận thông báo đơn đã được xuất kho.</p>'}`,
            ok: o.picked ? 'Mở phiếu' : 'Xuất kho', icon: 'truck', run: async () => { url = await C.outbound(o.id); }
        });
        if (ok) N.di(url);
    }

    /* =================================================================
     *  HÀNG THIẾU
     *  Ngày dự kiến có lại và món bỏ khỏi ảnh chỉ nhớ tới khi đóng trang, như bản máy tính.
     * ================================================================= */
    const coLai = new Map();            // mã sản phẩm → 'YYYY-MM-DD'
    function khiCo(m) {
        const k = coLai.get(m.pid), n = k ? Math.round((new Date(k) - new Date(homNay())) / 86400000) : 0;
        return k ? `${ngayVN(k)} · ${n ? n + '\u00a0ngày\u00a0nữa' : 'hôm\u00a0nay'}` : 'Chưa xác định';
    }
    /** ds: [{ pid, name, unit, qty, stock, lack }] */
    function moThieu(ten, ds) {
        const bo = new Set(), ct = new Map();           // bo: mã bỏ khỏi ảnh · ct: mã → đối chiếu công thức, Error = chưa hỏi được
        const hoi = m => { ct.delete(m.pid); N.refresh(); return C.recipe(m.pid, m.lack).catch(err => (err instanceof Error ? err : new Error())).then(r => { ct.set(m.pid, r); N.refresh(); }); };
        const thieuNvl = r => r.components.filter(c => !c.enough), tim = id => ds.find(m => m.pid === Number(id));
        const lamBu = m => {
            const r = ct.get(m.pid);
            return !r ? dong('clock', '', 'Đang xem nguyên liệu…') : r instanceof Error ? dong('warn', '', 'Chưa xem được nguyên liệu') : !r.has_recipe ? dong('info', '', 'Chưa có công thức để tính')
                : r.enough ? dong('ok', 'gr', 'Đủ nguyên liệu làm bù') : dong('warn', 'or', `Làm bù thì thiếu ${thieuNvl(r).length} nguyên liệu`);
        };
        const the = m => `<section class="sec sp"><div class="sph"><button type="button" class="ca" data-do="mon" data-id="${m.pid}"><b>${e(m.name)}</b></button>${nutGoc('x', 'bo', m.pid, 'Bỏ khỏi ảnh gửi khách')}</div>`
            + `<button type="button" class="ca" data-do="mon" data-id="${m.pid}"><div class="spq">Đặt ${luong(m.qty, m.unit)} · tồn ${luong(m.stock, m.unit)}</div>${lamBu(m)}`
            + `<div class="two"><span><small>Thiếu</small><b class="dt">${luong(m.lack, m.unit)}</b></span><span><small>Dự kiến có lại</small><b>${khiCo(m)}</b></span></div></button></section>`;
        const chup = () => ds.filter(m => !bo.has(m.pid)).map(m => Object.assign({ when: { label: khiCo(m).replace(' · ', ', '), unset: !coLai.has(m.pid) } }, m));
        N.open({
            title: 'Hàng thiếu', live: true,
            body: () => sec('', row('Đơn của', e(ten))) + ds.filter(m => !bo.has(m.pid)).map(the).join('') + (bo.size ? sec('', add(`Hiện lại ${bo.size} món đã bỏ`, 'hist', 'hien')) : '')
                + '<p class="hint">Bấm một món để đặt ngày có lại, xem nguyên liệu, đưa vào lịch sản xuất. Bấm × để bỏ món đó khỏi ảnh gửi khách, đơn không đổi.</p>',
            foot: () => foot(btn('Gửi ảnh báo khách', 'pri', 'share', { do: 'gui', off: bo.size === ds.length })),
            on: {
                bo: id => { bo.add(Number(id)); veLai(); },
                hien: () => { bo.clear(); veLai(); },
                mon: id => moMot(tim(id)),
                gui: () => P.guiAnh({ title: 'Gửi ảnh hàng thiếu', tep: D.tenTep('hang-thieu', ten, homNay()), luu: true, anh: () => yen().then(() => C.shortagePng(ten, chup())) })
            }
        });
        ds.forEach(hoi);

        function moMot(m) {
            const nl = () => {
                const r = ct.get(m.pid), sl = luong(m.lack, m.unit);
                if (!r) return loading('Đang xem nguyên liệu…');
                if (r instanceof Error) return chuaTai('Chưa xem được nguyên liệu');
                if (!r.has_recipe) return box('y', 'Sản phẩm này chưa có công thức nên máy không tính được nguyên liệu làm bù.');
                return (r.enough ? box('g', `Đủ nguyên liệu để làm bù ${sl}.`) : box('y', `Làm bù ${sl} thì <b>chưa đủ nguyên liệu</b>: ${thieuNvl(r).map(c => `${e(c.name)} thiếu ${luong(c.short, c.unit)}`).join(', ')}.`))
                    + sec(`Nguyên liệu cho ${sl} · ${r.components.length}`, r.components.map(c => line(e(c.name), `Cần ${luong(c.required, c.unit)} · ${tonChu(c.stock, n => luong(n, c.unit))}`, c.enough ? chip('Đủ', 'g') : chip(`Thiếu ${nf(c.short)}`, 'r'))).join(''));
            };
            N.open({
                title: m.name, live: true,
                body: () => `<section class="sec sum"><small>Đơn đặt ${luong(m.qty, m.unit)}, tồn ${luong(m.stock, m.unit)}</small><b class="big dt">Thiếu ${luong(m.lack, m.unit)}</b></section>`
                    + sec('', row('Dự kiến có lại', khiCo(m), { i: 'cal', do: 'ngay' }) + (coLai.has(m.pid) ? add('Bỏ ngày dự kiến', 'x', 'bongay') : '')) + nl(),
                foot: () => foot(btn('Đưa vào lịch sản xuất', 'pri', 'cal', 'lich')),
                on: {
                    ngay: async () => { const r = await N.pickDate({ title: 'Dự kiến có lại', value: coLai.get(m.pid) || homNay(1), min: homNay() }); if (r) { coLai.set(m.pid, r.date); N.refresh(); } },
                    bongay: () => { coLai.delete(m.pid); veLai(); },
                    lai: () => hoi(m),
                    lich: () => moLich(m)
                }
            });
        }
    }
    function moLich(m) {
        const MOC = [['tomorrow', 'Ngày mai', 1], ['2d', '2 ngày tới', 2], ['3d', '3 ngày tới', 3], ['nextweek', 'Tuần sau', 7]];
        let chon = 'tomorrow';
        N.sheet({
            title: 'Làm vào ngày nào?',
            body: () => MOC.map(([id, t, n]) => D.nutTron(id === chon, 'chon', id, t, `${thu(homNay(n))}, ${ngayVN(homNay(n))}`)).join('')
                + '<p class="hint">Món này vào Kế hoạch sản xuất dài ngày. Số lượng lấy theo lần sản xuất gần nhất, không phải số đang thiếu. Vào màn đó để sửa lại.</p>',
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Đưa vào lịch', 'pri', 'ok', 'dua'),
            on: {
                chon: (id, L) => { chon = id; L.refresh(); },
                dua: async (id, L) => {
                    const ngay = await C.plan(m.pid, chon).catch(err => { throw err instanceof TypeError ? new Error('Mất kết nối, chưa rõ đã vào lịch hay chưa. Mở màn Kế hoạch sản xuất dài ngày xem trước khi bấm lại.') : err; });
                    L.close();
                    N.toast(`Đã đưa ${m.name} vào lịch sản xuất ${thu(ngay)}, ${ngayVN(ngay)}.`);
                }
            }
        });
    }

    /* =================================================================
     *  SỬA ĐƠN
     *  Mỗi dòng thêm: idx (vị trí trong đơn, null = món mới thêm) · goc: số lượng lúc mở · bo: đã bỏ khỏi đơn · tu: món cũ mà dòng này thay chỗ
     * ================================================================= */
    /** Những gì trong đơn mà lần lưu này có thể đè lên. */
    const dau = ds => JSON.stringify(ds.map(v => [v.type, v.pid, v.qty, v.price]));
    async function moSua(d) {
        const o = await docLai(d), ai = !o.admin_made, truoc = thieu(o.items.map(tuDon)).length;
        const ds = o.items.map(i => Object.assign(tuDon(i), { key: ++soDong, idx: i.idx, goc: i.qty, bo: false, tu: null }));
        const dang = () => ds.filter(v => !v.bo), daBo = () => ds.filter(v => v.bo);
        const daDoi = v => v.bo || v.idx === null || v.qty !== v.goc, doiRoi = () => ds.some(daDoi);
        const tim = id => ds.find(v => v.key === Number(id)), go = v => ds.splice(ds.indexOf(v), 1);
        const bo = v => { if (v.idx === null) go(v); else v.bo = true; };
        const cong = () => C.sums(dang());
        const oSl = D.oSl((ma, n, L) => { tim(ma).qty = n; const het = thieu(dang()); thayChu(L, dang(), v => nhanDong(v, het)); L.set('dau', dauTrang(het)); L.set('tong', dongTong(het)); });
        const cuGhi = v => `Đơn đang ghi ${luong(v.goc, v.unit)}`;

        function nhanDong(v, het) {
            const h = het.find(s => s.key === khoa(v));
            return (v.idx === null && !v.tu ? chip('Thêm vào đơn', 'g') : v.idx !== null && v.qty !== v.goc ? chip(cuGhi(v), 'y') : '') + (h ? chip(`Thiếu ${luong(h.lack, h.unit)}`, 'r') : '') + (dang().filter(x => khoa(x) === khoa(v)).length > 1 ? chip('Nằm nhiều dòng', 'x') : '');
        }
        const the = (v, het) => theHang(v, nutGoc('dots', 'mon', v.key, 'Đổi hoặc bỏ ' + v.name),
            [hoa([v.type === 'material' ? 'nguyên vật liệu' : '', tonLe(v), quyCach(v)].filter(Boolean).join(' · ')), v.tu ? `Đổi từ ${e(v.tu.name)}` : ''].filter(Boolean), nhanDong(v, het));
        const dauTrang = het => sec('', row('Đơn của', e(tenDon(o))) + (het.length ? line(`<span class="dt">Thiếu tồn ${het.length} sản phẩm</span>`, 'Xem nguyên liệu, báo khách', goIc, { i: 'warn', ic: 'var(--dochu)', do: 'thieu' }) : ''));
        const dongTong = het => { const t = cong(); return tong('Giá trị đơn', t.value, `${soMon(dang().length)} · ${kg(t.weight)} · ${het.length ? `thiếu tồn ${het.length} món` : truoc ? 'không còn thiếu tồn' : 'đủ tồn'}`); };
        const L = N.open({
            title: 'Sửa đơn', x: true, live: true,
            dirty: () => doiRoi() && { title: 'Bỏ chỗ đang sửa?', text: 'Đơn giữ nguyên như trước khi sửa.', ok: 'Bỏ', cancel: 'Sửa tiếp' },
            body: () => {
                const con = dang(), het = thieu(con), s = o.slip;
                return `<div data-p="dau">${dauTrang(het)}</div>`
                    + (s && !s.synced && !o.picked ? box('y', `Kho ${s.status === 'done' ? 'đã soạn xong' : 'đang soạn'} phiếu của đơn này. Phiếu ở kho <b>không đổi theo</b> chỗ bạn sửa, và lúc lấy số của kho thì số sửa ở đây bị thay.`) : '')
                    + con.map(v => the(v, het)).join('') + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm hàng vào đơn</button>`
                    + (daBo().length ? sec(`Đã bỏ khỏi đơn · ${daBo().length}`, daBo().map(v => line(e(v.name), cuGhi(v), mini('Lấy lại', 'hist', { do: 'lai', id: v.key }))).join('')) : '');
            },
            foot: () => foot(btn('Kiểm lại', 'pri', 'go', 'kiem'), `<div data-p="tong">${dongTong(thieu(dang()))}</div>`),
            input: oSl.input, change: oSl.change,
            on: {
                thieu: () => moThieu(tenDon(o), thieu(dang())),
                them: () => chonHang({ co: new Set(dang().map(khoa)), xong: r => { ds.push(...r.map(moiVao)); N.refresh(); } }),
                lai: id => { const v = tim(id); v.bo = false; ds.filter(x => x.tu === v).forEach(go); veLai(); },
                mon: id => motMon(tim(id)),
                kiem: () => kiem()
            }
        });
        const moiVao = v => Object.assign(v, { key: ++soDong, idx: null, qty: v.qty || 0, goc: 0, bo: false, tu: v.tu || null });

        async function motMon(v) {
            const r = await N.options({
                title: v.name,
                items: [{ id: 'doi', i: 'swap', t: 'Đổi sang hàng khác', s: 'Giữ số lượng, lấy giá và tồn của hàng mới' }, { id: 'bo', i: 'bin', red: 1, t: 'Bỏ khỏi đơn', s: 'Chỉ mất khi bấm Lưu ở bước sau' }]
            });
            if (r === 'bo') { bo(v); veLai(); }
            if (r === 'doi') chonHang({ title: 'Đổi sang hàng khác', mot: true, co: new Set(dang().map(khoa)), xong: ([m]) => { ds.splice(ds.indexOf(v) + 1, 0, moiVao(Object.assign(m, { qty: v.qty, tu: v.idx === null ? v.tu : v }))); bo(v); N.refresh(); } });
        }
        function kiem() {
            const trong = dang().filter(v => !(v.qty > 0) && !(v.idx !== null && !(v.goc > 0)));       // dòng số 0 có sẵn trong đơn thì để yên
            if (!dang().length) { N.toast('Đơn phải còn ít nhất một món. Muốn bỏ cả đơn thì dùng Xóa đơn.', 'r'); return; }
            if (trong.length) {
                D.thieuSl({ vat: 'món', ds: trong.map(v => [e(v.name), v.idx === null ? 'Món mới thêm' : cuGhi(v)]), L, o: 'sl' + trong[0].key, nhac: 'Nhập số lượng, hoặc bỏ những món này khỏi đơn.', bo: () => { trong.forEach(bo); N.refresh(); kiem(); } });
                return;
            }
            if (!doiRoi()) { N.toast('Chưa sửa chỗ nào.'); return; }
            const t = cong(), sau = thieu(dang()).length, doiDs = ds.filter(daDoi);
            N.open({
                title: 'Kiểm lại chỗ đã sửa',
                body: () => sec(`Chỗ đã sửa · ${doiDs.length}`, doiDs.map(v => line(e(v.name), v.idx !== null ? cuGhi(v) : v.tu ? `Đổi từ ${e(v.tu.name)}` : ai ? 'Nhà máy thêm' : 'Thêm vào đơn',
                    v.bo ? chip(ds.some(x => x.tu === v) ? 'Đổi món khác' : 'Bỏ khỏi đơn', 'r') : nr(luong(v.qty, v.unit), coKien(v) ? duKien(v) : ''))).join(''))
                    + sec('', row('Giá trị', cuMoi(tien(o.value), tien(t.value)), { m: 1 }) + row('Khối lượng', cuMoi(kg(o.weight), kg(t.weight))) + (truoc || sau ? row('Hàng thiếu', cuMoi(truoc ? truoc + ' món' : 'không có', sau ? sau + ' món' : truoc ? 'không còn' : 'không có')) : ''))
                    + box('g', (ai ? 'Lưu xong, chi nhánh nhận thông báo nhà máy đã chỉnh đơn.' : 'Đơn nhà máy tự nhập nên không có chi nhánh nào nhận thông báo.') + (o.slip ? ' Phiếu đã gửi kho trước đó <b>không tự đổi theo</b>.' : '')),
                foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn(ai ? 'Lưu và báo' : 'Lưu', 'pri', 'ok', 'luu')),
                on: { luu: () => luu() }
            });
        }
        async function luu() {
            const con = dang().filter(v => v.idx !== null).sort((a, b) => a.idx - b.idx), moi = dang().filter(v => v.idx === null);
            const nay = dau((await docLai(d)).items.map(tuDon)), cu = dau(o.items.map(tuDon));
            if (nay !== cu && nay !== dau(con.concat(moi))) {                       // khớp số đang lưu: lần bấm trước đã ghi, chỉ mất câu trả lời
                if (await N.ask({ title: 'Đơn vừa đổi ở nơi khác', text: 'Chi nhánh hoặc người khác ở nhà máy vừa sửa đơn này. Lưu tiếp là đè mất chỗ họ sửa nên máy chưa lưu.', html: box('y', 'Mở số mới nhất thì <b>chỗ bạn vừa sửa phải làm lại</b>.'), ok: 'Mở số mới', cancel: 'Để tôi xem lại' })) { L.close(); await moSua(d); }
                return;
            }
            if (nay === cu) {
                await C.save({
                    id: o.id, removed: daBo().map(v => v.idx), quantities: con.reduce((r, v) => { if (v.qty !== v.goc) r[v.idx] = v.qty; return r; }, {}),
                    additions: moi.map(v => ({ type: v.type, product_id: v.pid, product_name: v.name, unit: v.unit, system_price: v.price, weight_kg: v.weight, qty: v.qty }))
                });
            }
            daGhi();
            if (await docLai(d).then(() => true, () => false)) L.close(); else d.L.close();      // chưa đọc lại được thì đóng cả đơn, kẻo còn hiện số cũ
            N.toast(ai ? 'Đã lưu đơn, chi nhánh nhận được thông báo.' : 'Đã lưu đơn.');
        }
    }

    /* =================================================================
     *  PHIẾU SOẠN CỦA KHO
     * ================================================================= */
    async function guiKho(d) {
        const o = await docLai(d), cu = o.slip, trong = o.items.filter(i => !(i.qty > 0)).length, nenSua = o.shorts.length || trong;
        if (cu && !cu.synced) { moPhieu(d); return; }
        N.sheet({
            title: cu ? 'Gửi thêm một phiếu soạn?' : 'Gửi phiếu soạn xuống kho?',
            body: () => row('Đơn của', e(tenDon(o))) + row('Số hàng', `${soMon(o.items.length)}, ${kg(o.weight)}`) + row('Số kiện', kienChu(o.kien.parts, o.kien.loose) || 'Chưa có quy cách')
                + (cu ? box('y', 'Đơn này đã lấy số theo phiếu trước. Phiếu mới gồm <b>cả đơn</b>, kho soạn lại từ đầu.') : '')
                + (o.shorts.length ? box('y', `Đơn đang thiếu ${o.shorts.length} món. Nên sửa số lượng trước, kho đỡ phải soạn thiếu.`) : '') + (trong ? box('y', `Đơn có ${trong} món số lượng 0, phiếu soạn vẫn có dòng đó.`) : '')
                + `<p class="hint">Nhân viên kho nhận thông báo.${o.admin_made ? '' : ' Chi nhánh xem được kho soạn tới đâu.'}</p>`,
            foot: () => (nenSua ? btn('Sửa đơn trước', 'out', '', 'sua') : btn('Thôi', 'out', '', '_dong')) + btn('Gửi kho', 'pri', 'go', 'gui'),
            on: {
                sua: async (id, L) => { L.close(); await moSua(d); },
                gui: async (id, L) => {
                    const s = (await docLai(d)).slip;
                    if (!s || s.synced) { await C.sendSlip(o.id); daGhi(); await docLai(d).catch(() => {}); }      // đã có phiếu đang soạn: lần bấm trước gửi được rồi
                    L.close();
                    N.toast('Đã gửi phiếu soạn xuống kho. Kho soạn xong sẽ báo lại.');
                }
            }
        });
    }

    /** So phiếu kho với đơn đang ghi, mỗi mặt hàng một dòng: dòng hàng + { dat: số trong đơn · soan: số sẽ vào đơn · nhom: đóng chung kiện số mấy · phieu: có trong phiếu }. */
    function soSanh(s, o) {
        const m = new Map(), lay = v => m.get(khoa(v)) || m.set(khoa(v), Object.assign(v, { dat: 0, soan: 0, nhom: [], phieu: false })).get(khoa(v));
        hangKho(s).forEach(i => { const v = lay(tuKho(i)); v.phieu = true; v.soan += Math.max(0, i.qty_actual); if (i.kien_group) v.nhom.push(i.kien_group); });
        o.items.forEach(i => { lay(tuDon(i)).dat += i.qty; });
        return [...m.values()];
    }
    const hangKho = s => s.items.filter(i => !i.removed && !i.off_flow);
    const dauPhieu = s => JSON.stringify([s.status, s.items.map(i => [i.id, i.removed, i.qty_actual])]);

    function moPhieu(d) {
        let s = null, hong = false;
        const tai = async L => {
            hong = false;
            try { const o = await docLai(d); s = await C.slip(o.slip.id); } catch (err) { if (s || !con(L)) throw err; hong = true; }
            if (con(L)) L.refresh();
        };
        const chung = i => (i.kien_group ? ` · đóng chung kiện ${i.kien_group}` : '');
        const dongSo = v => {
            const lech = Math.round((v.soan - v.dat) * 1000) / 1000;
            return line(e(v.name), (v.dat ? 'Đơn đặt ' + kien(v.dat, v) : 'Đơn không có') + (v.nhom.length ? ' · đóng chung kiện ' + [...new Set(v.nhom)].join(', ') : ''),
                nr(kien(v.soan, v), !v.dat ? '<span class="or">Kho thêm</span>' : lech ? `<span class="dt">${lech < 0 ? 'Ít hơn' : 'Nhiều hơn'} ${luong(Math.abs(lech), v.unit)}</span>` : 'Đúng số đặt'));
        };
        const L0 = N.open({
            title: 'Phiếu soạn', live: true,
            body: () => {
                if (!s) return hong ? chuaTai('Chưa tải được phiếu soạn') : loading();
                const o = d.o, xong = s.status === 'done', hang = hangKho(s), go = s.items.filter(i => i.removed), kem = s.items.filter(i => i.off_flow && !i.removed), so = soSanh(s, o);
                const lech = so.filter(v => v.dat !== v.soan).length, ngoai = so.filter(v => !v.phieu && !go.some(i => i.item_type === v.type && i.item_id === v.pid));
                return `<section class="sec sum"><div class="hang">${xong ? chip('Kho soạn xong', 'g') : chip('Kho đang soạn', 'b')}</div><small>${mau(o.color)}${e(tenDon(o))}</small>`
                        + (xong ? `<b class="big">${lech ? `Khác đơn ở ${lech} món` : 'Khớp với đơn'}</b><small>Xem lại rồi lấy số của kho vào đơn</small>` : `<b class="big">${hang.filter(i => i.picked).length} / ${hang.length} món đã soạn</b><small>Gửi kho lúc ${gioNgay(s.sent_at)}</small>`) + '</section>'
                    + (xong ? sec(`Kho đã soạn · ${so.filter(v => v.phieu).length}`, so.filter(v => v.phieu).map(dongSo).join('') || '<p class="hint">Phiếu không còn món nào.</p>')
                        : sec('Từng món', hang.map(i => { const v = tuKho(i); return `<div class="nl"><span class="tick${i.picked ? ' on' : ''}">${ic('ok', 16)}</span><span class="mt"><b>${e(i.product_name)}</b><small>${i.added_by_staff ? 'Kho thêm' : 'Đặt ' + kien(i.qty_order, v)}${chung(i)}</small></span><span class="nr"><small>Soạn</small><b style="font-size:14.5px">${kien(i.qty_actual, v)}</b></span></div>`; }).join('')))
                    + (ngoai.length ? sec(`Đơn có, phiếu không có · ${ngoai.length}`, ngoai.map(v => line(e(v.name), 'Đơn đặt ' + kien(v.dat, v), chip('Không có', 'r'))).join('')) : '')
                    + (go.length ? sec(`Kho gỡ khỏi phiếu · ${go.length}`, go.map(i => line(e(i.product_name), 'Đặt ' + kien(i.qty_order, tuKho(i)), mini('Cho vào lại', '', { do: 'tra', id: i.id }))).join('')) : '')
                    + (kem.length ? sec(`Hàng gửi kèm, không vào đơn · ${kem.length}`, kem.map(i => {
                        const a = i.photos, chu = `<span class="mt"><b>${e(i.product_name)}</b><small>${(i.weight_kg > 0 ? kg(i.weight_kg) : 'Chưa ghi khối lượng') + chung(i)}${a.length ? ` · ${a.length > 1 ? a.length + ' ảnh, ' : ''}bấm để xem ảnh` : ' · chưa có hình'}</small></span>`;
                        return a.length ? `<button type="button" class="nl" data-do="hinh" data-id="${i.id}"><img class="hinh" src="${e(a[0].url)}" alt="">${chu}</button>` : `<div class="nl">${chu}</div>`;
                    }).join('')) : '')
                    + (s.summary.groups.length ? sec('Đóng chung', s.summary.groups.slice().sort((a, b) => a - b).map(g => row('Kiện ' + g, kienChu(s.summary.invalid.indexOf(g) < 0 ? [String(s.kien_map[g]).trim().toUpperCase()] : []) || 'Kho chưa ghi mấy kiện')).join('')) : '')
                    + (xong ? '' : '<p class="hint">Kho bấm “Soạn xong” thì máy báo, lúc đó mới lấy số của kho vào đơn được.</p>');
            },
            foot: () => {
                if (!s) return '';
                const t = s.summary, k = (t.weight ? `<div class="ft2">Khối lượng ${kg(t.weight)}</div>` : '') + `<div class="ft"><span>Số kiện dự kiến</span><b class="sk">${kienChu(t.parts, t.loose) || 'Chưa có'}</b></div>`;
                return s.status === 'done' ? foot(btn('Cập nhật đơn theo kho', 'pri', 'swap', 'lay'), k) : foot(btn('Xem số mới nhất', 'out', 'xoay', 'lai'), k);
            },
            on: {
                lai: (id, L) => tai(L),
                lay: () => laySo(d, s, L0, () => tai(L0)),
                hinh: id => { const i = s.items.find(x => x.id === Number(id)); N.viewer({ title: i.product_name, ds: i.photos.map(p => ({ src: p.url })) }); },
                tra: async (id, L) => {
                    const i = s.items.find(x => x.id === Number(id));
                    if (!await N.ask({
                        title: 'Cho món này vào lại phiếu?', text: `<b>${e(i.product_name)}</b>, đặt ${kien(i.qty_order, tuKho(i))}`,
                        html: s.status === 'done' ? box('y', 'Phiếu trở về “Kho đang soạn”. Kho phải bấm “Soạn xong” <b>lần nữa</b> thì mới lấy số vào đơn được.') : '',
                        ok: 'Cho vào lại', icon: 'plus', run: async () => { s = await C.restoreLine(i.id); }
                    })) return;
                    L.refresh();
                    daGhi();
                    docLai(d).catch(() => {});
                }
            }
        });
        tai(L0).catch(N.fail);
    }

    function laySo(d, s, L0, tai) {
        const o = d.o, khac = soSanh(s, o).filter(v => v.dat !== v.soan), gt = C.sums(hangKho(s).map(i => ({ qty: Math.max(0, i.qty_actual), price: i.system_price, weight: i.weight_kg }))).value;
        N.sheet({
            title: 'Lấy số của kho vào đơn?',
            body: () => (khac.length ? khac.map(v => row(e(v.name), !v.dat ? 'Thêm ' + luong(v.soan, v.unit) : v.soan ? `${nf(v.dat)} → ${luong(v.soan, v.unit)}` : '<span class="dt">Bỏ khỏi đơn</span>')).join('') : '<p class="p">Kho soạn đúng số trong đơn.</p>')
                + row('Giá trị đơn', cuMoi(tien(o.value), tien(gt)), { m: 1 })
                + box('y', (khac.length ? 'Số cũ của đơn mất, <b>không lấy lại được</b>.' : 'Phiếu này khép lại, kho không sửa được nữa.') + (o.admin_made ? '' : ' Chi nhánh nhận thông báo.')),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Cập nhật đơn', 'pri', 'ok', 'ghi'),
            on: {
                ghi: async (id, L) => {
                    const cu = dau(o.items.map(tuDon)), nay = await C.slip(s.id), moi = await docLai(d);
                    let r = null;
                    if (!Number(nay.synced)) {              // đã lấy rồi: lần bấm trước ghi được mà mất câu trả lời
                        if (dauPhieu(nay) !== dauPhieu(s) || dau(moi.items.map(tuDon)) !== cu) { L.close(); await tai(); throw new Error('Phiếu hoặc đơn vừa đổi ở nơi khác. Xem lại số mới rồi hãy cập nhật.'); }
                        r = await C.syncSlip(s.id);
                        daGhi();
                        await docLai(d).catch(() => {});
                    }
                    L0.close();
                    N.toast(r ? `Đã lấy số của kho vào đơn: ${soMon(r.lines)}, ${nf(r.weight, 2)} kg.` : 'Đơn đã lấy số của kho.');
                }
            }
        });
    }

    /* =================================================================
     *  NHÀ MÁY TỰ THÊM ĐƠN
     *  T = { kh: { id, con: mã khách con, 0 = không } | null, ngay: '' = hôm nay, ghi, ds: [dòng hàng], treo: lần bấm Tạo mất câu trả lời { ngay, luc, dau, cu: mã những đơn giống hệt đã có từ trước } }
     * ================================================================= */
    const kho = window.NVNhap.mo('don-hang-chi-nhanh', window.BO_CONFIG.userId);
    let T = kho.doc();
    let catDuoc = true;             // điện thoại cho cất đơn nhập dở
    if (T) T.ds.forEach(v => { v.key = ++soDong; });
    const trong = t => !t.kh && !t.ds.length && !t.ghi.trim();
    const cat = () => { catDuoc = kho.ghi(T && !trong(T) ? T : null); };
    const doiNhap = () => { cat(); N.refresh(); };
    const boNhap = () => { T = null; cat(); N.refresh(); };

    const tenKh = m => m.short || m.name;
    /** { m: khách mẹ, c: khách con hoặc null }; null = chưa chọn, hay khách đó không còn trong danh mục. */
    function timKh(kh) {
        const m = kh && KHACH.find(x => x.id === kh.id), c = m && kh.con ? (CON[m.id] || []).find(x => x.id === kh.con) : null;
        return m && (c || !kh.con) ? { m, c } : null;
    }
    const chuKh = k => (k.c ? `${e(k.c.name)}<small>Khách con của ${e(tenKh(k.m))}</small>` : e(tenKh(k.m)) + (k.m.short && k.m.short !== k.m.name ? `<small>${e(k.m.name)}</small>` : ''));
    const moTaNhap = () => { const k = timKh(T.kh); return [k ? e(k.c ? k.c.label : tenKh(k.m)) : 'Chưa chọn khách', T.ds.length ? soMon(T.ds.length) : ''].filter(Boolean).join(' · '); };
    /** Nội dung đơn viết thành một chuỗi, để nhận ra đơn mà lần bấm Tạo trước đã ghi. */
    const dauMoi = (t, ngay) => { const k = timKh(t.kh); return JSON.stringify([tenKh(k.m), t.kh.con, ngay, t.ghi.trim(), t.ds.map(v => [v.type, v.pid, v.qty])]); };
    const dauCu = o => JSON.stringify([o.customer, o.to ? o.to.id : 0, o.created_at.slice(0, 10), o.note, o.items.map(i => [i.type, i.pid, i.qty])]);

    async function themDon() {
        if (T) {
            const v = await N.options({
                title: 'Còn đơn đang nhập dở', text: moTaNhap(),
                items: [{ id: 'tiep', i: 'clock', t: 'Nhập tiếp đơn đang dở' }, { id: 'bo', i: 'bin', red: 1, t: 'Bỏ đơn dở, nhập đơn mới', s: 'Đơn dở chưa tạo, bỏ là mất' }]
            });
            if (!v) return;
            if (v === 'bo') boNhap();
        }
        moNhap();
    }
    function moNhap() {
        const t = T = T || { kh: null, ngay: '', ghi: '', ds: [], treo: null };
        const tim = id => t.ds.find(v => v.key === Number(id)), oSl = D.oSl((ma, n, L) => { tim(ma).qty = n; cat(); const het = thieu(t.ds); thayChu(L, t.ds, v => nhanDong(v, het)); L.set('tong', dongTong()); });
        const chonKh = () => chonKhach(kh => { t.kh = kh; doiNhap(); }), them = () => chonHang({ co: new Set(t.ds.map(khoa)), xong: r => { t.ds.push(...r.map(v => Object.assign(v, { key: ++soDong, qty: 0 }))); doiNhap(); } });
        const nhanDong = (v, het) => { const h = het.find(s => s.key === khoa(v)); return h ? chip(`Thiếu ${luong(h.lack, h.unit)}`, 'r') : ''; };
        const the = (v, het) => theHang(v, nutGoc('x', 'bo', v.key, 'Bỏ ' + v.name), [`${gia(v.price)} · ${tonLe(v)}`], nhanDong(v, het));
        const dongTong = () => { const s = C.sums(t.ds); return tong('Giá trị hàng hóa', s.value, `${soMon(t.ds.length)} · ${kg(s.weight)}`); };
        const L = N.open({
            title: 'Thêm đơn hàng', x: true, live: true,
            leave: () => {
                if (T !== t) return;
                if (trong(t)) boNhap(); else N.toast(catDuoc ? 'Đơn còn ở dòng “Đơn đang nhập dở”.' : 'Điện thoại này không cho cất đơn: đóng trang là mất đơn đang nhập.');
            },
            body: () => {
                const k = timKh(t.kh), het = thieu(t.ds);
                return sec('', row('Khách', k ? chuKh(k) : '<span class="or">Chưa chọn</span>', { i: 'go', do: 'khach' }) + row('Ngày đặt', t.ngay ? `${thu(t.ngay)}, ${ngayVN(t.ngay)}` : 'Hôm nay, ' + ngayVN(homNay()), { i: 'cal', do: 'ngay' })
                        + field('Ghi chú', 'ghi', t.ghi, 'vanban', { dong: 2, max: 1000, ph: 'Không bắt buộc…' }))
                    + (t.ds.length ? `<div class="gt"><h2>Hàng hóa · ${t.ds.length}</h2></div>` : '') + t.ds.map(v => the(v, het)).join('') + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm hàng</button>`;
            },
            foot: () => foot(btn('Kiểm lại', 'pri', 'go', 'kiem'), `<div data-p="tong">${dongTong()}</div>`),
            input: (f, x, l) => { if (f === 'ghi') { t.ghi = x.value; cat(); } else oSl.input(f, x, l); },
            change: (f, x, l) => { if (f !== 'ghi') oSl.change(f, x, l); },
            on: {
                khach: () => chonKh(),
                them: () => them(),
                ngay: async () => {
                    const r = await N.pickDate({ title: 'Ngày đặt', value: t.ngay || homNay(), quick: [['Hôm qua', homNay(-1)], ['Hôm nay', homNay()], ['Ngày mai', homNay(1)]] });
                    if (r) { t.ngay = r.date === homNay() ? '' : r.date; doiNhap(); }
                },
                bo: id => { t.ds.splice(t.ds.indexOf(tim(id)), 1); cat(); veLai(); },
                kiem: () => kiem()
            }
        });
        const kiem = () => {
            const chua = [timKh(t.kh) ? null : { t: 'Chưa chọn khách', s: 'Đơn này giao cho chi nhánh nào', f: chonKh }, t.ds.length ? null : { t: 'Chưa có hàng nào', s: 'Thêm ít nhất một món', f: them }].filter(Boolean), trong0 = t.ds.filter(v => !(v.qty > 0));
            if (chua.length) P.chuaGhi(chua, i => chua[i].f());
            else if (trong0.length) D.thieuSl({ vat: 'món', ds: trong0.map(v => [e(v.name), gia(v.price)]), L, o: 'sl' + trong0[0].key, nhac: 'Nhập số lượng, hoặc bỏ những món này khỏi đơn.', bo: () => { t.ds = t.ds.filter(v => v.qty > 0); doiNhap(); kiem(); } });
            else kiemDon(t);
        };
        // Đơn để dở từ trước: tồn, giá, khối lượng lấy lại cho mới. Lần bấm Tạo trước mất câu trả lời thì hỏi luôn máy chủ xem đã có đơn chưa.
        t.ds.forEach(v => { C.info(v.type, v.pid).then(r => { Object.assign(v, tuInfo(v.type, v.pid, r)); if (T === t) doiNhap(); }, () => {}); });
        if (t.treo) timTreo(t).then(o => { if (o && T === t && con(L) && dauCu(o) === dauMoi(t, t.ngay || homNay())) ketQua(t, o.id, true); }, () => {});
    }

    function kiemDon(t) {
        const k = timKh(t.kh), s = C.sums(t.ds), het = thieu(t.ds);
        N.open({
            title: 'Kiểm lại trước khi tạo',
            body: () => sec('', row('Khách', chuKh(k)) + (k.c ? row('Giao tới', e(k.c.address) || 'Chưa ghi địa chỉ') + (k.c.receiver || k.c.phone ? row('Người nhận', e([k.c.receiver, k.c.phone].filter(Boolean).join(' · '))) : '') : '')
                    + row('Ngày đặt', ngayVN(t.ngay || homNay())) + (t.ghi.trim() ? row('Ghi chú', e(t.ghi.trim())) : ''))
                + sec(`Hàng hóa · ${t.ds.length}`, t.ds.map(v => { const h = het.find(x => x.key === khoa(v)); return line(e(v.name), `${luong(v.qty, v.unit)} × ${gia(v.price)}`, nr(tien(v.qty * v.price), h ? `<span class="dt">Thiếu ${luong(h.lack, h.unit)}</span>` : '')); }).join(''))
                + (het.length ? box('y', `${het.length > 1 ? `Thiếu tồn ${het.length} món` : `${e(het[0].name)} ${het[0].stock > 0 ? 'chỉ còn ' + luong(het[0].stock, het[0].unit) : 'đang hết'}`}. Đơn vẫn tạo được, sẽ nằm trong nhóm thiếu hàng.`) : ''),
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Tạo đơn', 'pri', 'ok', 'tao'), tong('Giá trị hàng hóa', s.value, 'Khối lượng ' + kg(s.weight))),
            on: { tao: () => tao(t) }
        });
    }
    /** Các đơn nhà máy tự nhập, chưa bốc, có đúng nội dung này. */
    async function giongHet(noiDung) {
        const ra = [];
        for (let trang = 1, het = 1; trang <= het; trang++) {
            const r = await C.list({ nhom: 'chua', page: trang });
            het = r.pages;
            ra.push(...r.rows.filter(o => o.admin_made && dauCu(o) === noiDung));
        }
        return ra;
    }
    /** Đơn mà lần bấm Tạo trước đã ghi (mất câu trả lời): giống hệt, tạo quanh đúng lúc đó, trước lần bấm ấy chưa có. */
    async function timTreo(t) {
        const giay = s => s.split(':').reduce((a, x) => a * 60 + Number(x), 0);
        return (await giongHet(t.treo.dau)).find(o => !t.treo.cu.includes(o.id) && Math.abs(giay(o.created_at.slice(11)) - giay(t.treo.luc)) <= 600);
    }
    async function tao(t) {
        const ngay = t.ngay || homNay(), nd = dauMoi(t, ngay);
        if (t.treo) {
            const o = await timTreo(t);
            if (o && t.treo.dau === nd) { ketQua(t, o.id, true); return; }
            if (o) {
                const v = await N.options({
                    title: 'Lần bấm trước đã tạo đơn rồi', text: 'Đơn đó chưa có chỗ bạn vừa sửa.',
                    items: [{ id: 'mo', i: 'pen', t: 'Mở đơn đó để sửa', s: 'Đơn đang nhập ở đây bỏ đi' }, { id: 'tao', i: 'plus', t: 'Vẫn tạo thêm đơn này', s: 'Khách sẽ có hai đơn' }]
                });
                if (v === 'mo') { boNhap(); N.root(); moDon(o); }
                if (v !== 'tao') return;
            }
            t.treo = null;
        }
        const cu = (await giongHet(nd)).map(o => o.id);
        let id;
        try {
            id = await C.create({
                customer_id: t.kh.id, branch_customer_id: t.kh.con, order_date: ngay, note: t.ghi.trim(),
                items: t.ds.map(v => ({ type: v.type, product_id: v.pid, product_name: v.name, unit: v.unit, system_price: v.price, weight_kg: v.weight, qty: v.qty }))
            });
        } catch (err) {
            if (!(err instanceof TypeError || err instanceof SyntaxError)) throw err;          // máy chủ từ chối, câu trả lời đã nói rõ
            t.treo = { ngay, luc: bayGio(), dau: nd, cu };
            cat();
            throw new Error('Mất kết nối, chưa rõ đơn đã tạo chưa. Có mạng lại thì bấm Tạo đơn lần nữa, máy xem trước nên không tạo trùng.');
        }
        ketQua(t, id, false);
    }

    /** truoc: đơn đã tạo từ lần bấm trước. */
    function ketQua(t, id, truoc) {
        const k = timKh(t.kh), s = C.sums(t.ds), n = t.ds.length;
        const d = { o: { id, admin_made: 1, customer: tenKh(k.m), sub: k.c ? k.c.label : '', slip: null, pickup_time: '' }, L: null };       // tạm đủ cho màn này, đọc lại là có đủ đơn
        boNhap();
        daGhi();
        N.root();
        d.L = N.open({
            title: 'Kết quả', done: true, live: true,
            body: () => `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã tạo đơn hàng</h2><b class="big money">${tien(s.value)}</b><small>${e(tenDon(d.o))} · ${soMon(n)} · ${kg(s.weight)}</small></div>`
                + (truoc ? box('g', 'Đơn đã tạo từ lần bấm trước, chỉ mất câu trả lời của máy chủ. Máy không tạo trùng.') : '')
                + sec('Làm tiếp', line(d.o.slip ? 'Đã gửi phiếu soạn xuống kho' : 'Gửi phiếu soạn xuống kho', d.o.slip ? 'Bấm để xem kho soạn tới đâu' : k.c ? 'Phiếu ghi tên và địa chỉ của khách con' : 'Kho soạn xong sẽ báo lại', goIc, { i: d.o.slip ? 'ok' : 'box', do: 'kho' })
                    + line(d.o.pickup_time ? 'Hẹn bốc ' + gioNgay(d.o.pickup_time) : 'Hẹn giờ bốc', d.o.pickup_time ? 'Bấm để đổi giờ' : 'Đặt ngày giờ xe tới lấy hàng', goIc, { i: d.o.pickup_time ? 'ok' : 'cal', do: 'hen' })
                    + line('Thêm đơn nữa', '', goIc, { i: 'plus', do: 'nua' }))
                + '<p class="hint">Đơn nhà máy tự nhập nên không có chi nhánh nào nhận thông báo.</p>',
            foot: () => foot(btn('Về danh sách', 'out', '', 've') + btn('Xem đơn', 'pri', 'go', 'xem')),
            on: {
                kho: () => guiKho(d),
                hen: () => henBoc(d),
                nua: () => { N.root(); moNhap(); },
                ve: () => { N.root(); moDanhSach('chua'); },
                xem: async () => { const o = await docLai(d); N.root(); moDon(o); }
            }
        });
    }

    /* ---------- Chọn khách, thêm khách con ---------- */
    /** xong({ id, con }) */
    function chonKhach(xong) {
        let kw = '';
        const hop = (...chu) => !kw || norm(chu.join(' | ')).indexOf(kw) >= 0;
        const nut = (id, cls, dauDong, t, s) => `<button type="button" class="nl${cls}" data-do="chon" data-id="${id}">${dauDong}<span class="mt"><b>${e(t)}</b>${s ? `<small>${s}</small>` : ''}</span>${goIc}</button>`;
        N.open({
            title: 'Chọn khách', x: true,
            search: { ph: 'Tìm chi nhánh, khách con…', wait: 0, input: (v, L) => { kw = norm(v); L.refresh(); } },
            body: L => {
                const ds = KHACH.map(m => { const c = CON[m.id] || [], ca = hop(m.short, m.name); return { m, ca, n: c.length, c: ca ? c : c.filter(x => hop(x.name, x.short, x.address, x.receiver, x.phone)) }; }).filter(x => x.ca || x.c.length), p = paging(L, ds, 20, 'khách');
                return ds.length ? p.ds.map(({ m, n, c }) => sec('', nut('c' + m.id, '', mau(m.color), tenKh(m), [m.short && m.short !== m.name ? e(m.name) : '', n ? n + '&nbsp;khách&nbsp;con' : ''].filter(Boolean).join(' · '))
                    + c.map(x => nut('s' + x.id, ' con', '', x.name, e(x.address))).join(''))).join('') + p.html : empty('find', 'Không tìm thấy khách', 'Thử gõ ngắn hơn hoặc chữ khác.');
            },
            foot: () => foot(btn('Thêm khách con', 'out', 'plus', 'them')),
            on: {
                chon: (id, L) => { const n = Number(id.slice(1)); L.close(); xong(id[0] === 'c' ? { id: n, con: 0 } : { id: KHACH.find(m => (CON[m.id] || []).some(x => x.id === n)).id, con: n }); },
                them: (id, L) => themCon(kh => { L.close(); xong(kh); })
            }
        });
    }
    const MAU = [['#16a34a', 'Xanh lá'], ['#0d9488', 'Xanh ngọc'], ['#2563eb', 'Xanh dương'], ['#7c3aed', 'Tím'], ['#db2777', 'Hồng'], ['#dc2626', 'Đỏ'], ['#ea580c', 'Cam'], ['#ca8a04', 'Vàng'], ['#92400e', 'Nâu'], ['#475569', 'Xám']];
    function themCon(xong) {
        const x = { me: T && T.kh ? T.kh.id : 0, name: '', short_name: '', address: '', receiver: '', phone: '', mau: '' }, me = () => KHACH.find(m => m.id === x.me);
        let treo = '';              // tên vừa bấm Lưu mà mất câu trả lời
        const O = (nhan, k, loai, max) => field(nhan, k, x[k], loai, { max, dong: 2 });
        N.open({
            title: 'Thêm khách con', x: true,
            dirty: () => ['name', 'short_name', 'address', 'receiver', 'phone'].some(k => x[k].trim()) && { title: 'Bỏ khách con đang nhập?', text: 'Khách con này chưa được lưu.', ok: 'Bỏ', cancel: 'Nhập tiếp' },
            body: () => sec('', row('Khách mẹ', me() ? e(tenKh(me())) : '<span class="or">Chưa chọn</span>', { i: 'go', do: 'me' }) + O('Tên khách con', 'name', 'chu', 255) + O('Tên viết tắt', 'short_name', 'chu', 100) + O('Địa chỉ giao hàng', 'address', 'vanban', 1000))
                + sec('', O('Người nhận', 'receiver', 'chu', 255) + O('Số điện thoại', 'phone', 'dt', 100) + row('Màu trên đơn', `${mau(x.mau || (me() || {}).color)}${x.mau ? MAU.find(m => m[0] === x.mau)[1] : 'Theo khách mẹ'}`, { i: 'go', do: 'mau' }))
                + '<p class="hint">Khách con để giao đúng nơi. Doanh số và xuất kho vẫn tính cho khách mẹ.</p>',
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu')),
            input: (f, o) => { x[f] = o.value; },
            on: {
                me: async (id, L) => {
                    const m = await N.choose({ title: 'Chọn khách mẹ', ph: 'Tìm chi nhánh…', items: KHACH, focus: false, text: k => k.short + ' | ' + k.name, line: (k, at) => line(e(tenKh(k)), k.short && k.short !== k.name ? e(k.name) : '', goIc, at) });
                    if (m) { x.me = m.id; L.refresh(); }
                },
                mau: async (id, L) => {
                    const m = await N.options({ title: 'Màu trên đơn', items: [{ id: '', t: mau((me() || {}).color) + 'Theo khách mẹ' }].concat(MAU.map(([k, t]) => ({ id: k, t: mau(k) + t }))) });
                    if (m !== null) { x.mau = m; L.refresh(); }
                },
                luu: async (id, L) => {
                    const ten = x.name.trim();
                    if (!x.me) { N.toast('Chọn khách mẹ trước đã.', 'r'); return; }
                    if (!ten) { N.toast('Nhập tên khách con.', 'r'); L.$('[data-f="name"]').focus(); return; }
                    let r;
                    try {
                        r = await C.addSubCustomer({ parent_customer_id: x.me, name: ten, short_name: x.short_name.trim(), address: x.address.trim(), receiver: x.receiver.trim(), phone: x.phone.trim(), secondary_color: x.mau });
                    } catch (err) {
                        const mat = err instanceof TypeError || err instanceof SyntaxError;
                        if (mat || treo !== ten) { treo = mat ? ten : ''; throw err; }
                        if (await N.ask({ title: 'Khách con này đã lưu rồi?', text: `${e(err.message)} Có thể lần bấm trước đã lưu được mà mất câu trả lời. Tải lại màn thì thấy trong danh sách, đơn đang nhập vẫn còn.`, ok: 'Tải lại màn' })) N.di(location.href, true);
                        return;
                    }
                    (CON[x.me] = CON[x.me] || []).push(r);
                    coGhi = true;
                    L.close();
                    xong({ id: x.me, con: r.id });
                    N.toast(`Đã thêm khách con ${r.name}.`);
                }
            }
        });
    }

    /* =================================================================
     *  CHỌN HÀNG
     * ================================================================= */
    let tonKho = null;              // hàng còn tồn theo danh mục, lần tải gần nhất
    const TIM_TOI_DA = 20;          // số hàng nhiều nhất máy chủ trả mỗi lần tìm
    /** "63B 20" → "63 bao 20 gói". */
    function kienTon(p) {
        const m = /^(\d+)([BTK])(?: ([\d.]+))?$/.exec(p.inv);
        return m ? luong(Number(m[1]), CHU_KIEN[m[2]]) + (m[3] ? ' ' + luong(Number(m[3]), p.unit) : '') : luong(p.qty, p.unit);
    }
    /** co: khóa những hàng đã có trong đơn · mot: chọn đúng một món · xong([dòng hàng, chưa có số lượng]) */
    function chonHang(o) {
        const chon = new Set(), tonNvl = new Map();
        let kw = '', hong = false, r = null, hongTim = false, lan = 0;          // r: { het: hàng đang hết, nvl, day: máy chủ còn hàng khớp chưa trả } của chữ đang gõ
        const tai = L => { hong = false; return C.stock().then(g => { tonKho = g; }, () => { hong = !tonKho; }).then(() => { if (con(L)) L.refresh(); }); };
        const tim = L => {
            const n = ++lan;
            r = null; hongTim = false;
            L.refresh();
            return !kw ? null : Promise.all([C.stockOut(kw), C.search(kw)]).then(([het, ds]) => {
                if (n !== lan) return;
                r = { het, nvl: ds.filter(m => m.type === 'material'), day: het.length >= TIM_TOI_DA || ds.length >= TIM_TOI_DA };
                L.refresh();
                r.nvl.forEach(m => { if (!tonNvl.has(m.product_id)) C.info('material', m.product_id).then(x => { tonNvl.set(m.product_id, x); L.set('nvl' + m.product_id, tonSo(x)); }, () => {}); });
            }, () => { if (n === lan) { hongTim = true; L.refresh(); } });
        };
        const tonSo = x => `<small>Tồn</small><b style="font-size:14px">${luong(x.stock, x.unit)}</b>`;
        const nut = (type, id, ten, phu, phai) => {
            const k = type + ':' + id, roi = o.co.has(k), ruot = `<span class="mt"><b>${e(ten)}</b><small>${roi ? 'Đã có trong đơn' : phu}</small></span>${phai}`;
            return o.mot ? `<button type="button" class="nl${roi ? ' dis' : ''}" data-do="tich" data-id="${k}"${roi ? ' disabled' : ''}>${ruot}</button>` : D.nutTich(roi || chon.has(k), 'tich', k, ruot, roi);
        };
        const conTon = p => nut('product', p.product_id, p.name, kienTon(p) === luong(p.qty, p.unit) ? '' : luong(p.qty, p.unit), `<span class="nr"><small>Tồn</small><b style="font-size:14px">${kienTon(p)}</b></span>`);
        const hetHang = p => nut('product', p.product_id, p.product_name, 'Vẫn thêm vào đơn được', p.qt_fgi < 0 ? chip(`Âm ${luong(-p.qt_fgi, p.unit)}`, 'r') : chip('Đang hết', 'y'));
        const nvl = m => nut('material', m.product_id, m.name, m.unit ? 'Đơn vị: ' + e(m.unit) : '', `<span class="nr" data-p="nvl${m.product_id}">${tonNvl.has(m.product_id) ? tonSo(tonNvl.get(m.product_id)) : ''}</span>`);
        const nhom = (t, ds, ve) => (ds.length ? sec(`${t} · ${ds.length}`, ds.map(ve).join('')) : '');
        const lay = ks => Promise.all(ks.map(k => { const [type, id] = k.split(':'); return C.info(type, Number(id)).then(x => tuInfo(type, Number(id), x)); }));
        const xong = (ks, L) => lay(ks).then(ds => { L.close(); o.xong(ds); });
        const L0 = N.open({
            title: o.title || 'Chọn hàng', x: true,
            dirty: () => chon.size > 0 && { title: 'Bỏ các món vừa tích?', text: `${chon.size} món đã tích chưa thêm vào đơn.`, ok: 'Bỏ', cancel: 'Chọn tiếp' },
            leave: () => { lan++; },
            search: { ph: 'Tìm hàng trong kho…', input: (v, L) => { kw = v; tim(L); } },
            body: () => {
                if (!tonKho) return hong ? chuaTai('Chưa tải được tồn kho') : loading('Đang tải tồn kho…');
                if (!kw) return tonKho.map(g => sec(e(g.category_name), g.products.map(conTon).join(''))).join('') + '<p class="hint">Danh sách này chỉ có hàng còn tồn. Hàng đang hết, nguyên vật liệu thì gõ tên ở ô tìm.</p>';
                const k = norm(kw), co = [].concat(...tonKho.map(g => g.products)).filter(p => norm(p.name).indexOf(k) >= 0);
                const them = r ? nhom('Đang hết, tồn âm', r.het, hetHang) + nhom('Nguyên vật liệu, bao bì', r.nvl, nvl) : '';
                if (r && !co.length && !them) return empty('find', 'Không tìm thấy hàng nào', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`);
                return nhom('Còn tồn', co, conTon) + them + (r ? '' : hongTim ? chuaTai('Chưa tìm được hàng đang hết và nguyên vật liệu').replace('data-do="lai"', 'data-do="timlai"') : loading('Đang tìm hàng đang hết và nguyên vật liệu…'))
                    + (r && r.day ? '<p class="hint">Còn hàng khớp chưa hiện hết. Gõ thêm chữ để ra đúng món.</p>' : '');
            },
            foot: () => (o.mot ? '' : foot(btn(chon.size ? `Thêm ${chon.size} món` : 'Tích món cần thêm', 'pri', chon.size ? 'plus' : '', { do: 'them', off: !chon.size }))),
            on: {
                tich: (k, L) => { if (o.mot) return xong([k], L); if (!chon.delete(k)) chon.add(k); L.refresh(); return null; },
                them: (id, L) => xong([...chon], L),
                lai: (id, L) => tai(L),
                timlai: (id, L) => { tim(L); }
            }
        });
        tai(L0);
    }

    /* =================================================================
     *  CÀI ĐẶT
     * ================================================================= */
    function moTuXoa() {
        const MOC = [[0, 'Không tự xóa', 'Đơn ở lại tới khi xóa tay'], [1, '1 ngày'], [3, '3 ngày'], [7, '7 ngày'], [30, '1 tháng']];
        let cu = ngayXoa, chon = cu;
        const L0 = N.open({
            title: 'Tự xóa đơn đã bốc',
            dirty: () => chon !== cu && { title: 'Bỏ chỗ vừa đổi?', text: 'Cài đặt chưa được lưu.', ok: 'Bỏ', cancel: 'Ở lại' },
            body: () => (cu === null ? (demHong ? chuaTai('Chưa tải được cài đặt') : loading()) : sec('Rời danh sách sau bao lâu', MOC.map(([n, t, s]) => D.nutTron(n === chon, 'chon', n, t, s)).join(''))
                + (chon && chon !== cu && (!cu || chon < cu) ? box('y', `Đơn đã bốc quá ${chuNgay(chon)} <b>rời danh sách ngay</b>, không lấy lại được.`) : '')
                + '<p class="hint">Tính từ lúc đánh dấu “Đã bốc”. Chi nhánh vẫn còn đơn trong lịch sử của họ. Cài đặt này dùng chung cho mọi người.</p>'),
            foot: () => (cu === null ? '' : foot(btn('Lưu', 'pri', 'ok', { do: 'luu', off: chon === cu }))),
            on: {
                chon: (n, L) => { chon = Number(n); L.refresh(); },
                lai: () => tai(),
                luu: async (id, L) => {
                    await C.setAutoDelete(chon);
                    cu = ngayXoa = chon;
                    daGhi();
                    L.close();
                    N.toast(chon ? `Đơn đã bốc tự rời danh sách sau ${chuNgay(chon)}.` : 'Đơn đã bốc ở lại tới khi xóa tay.');
                }
            }
        });
        const tai = () => taiDem().then(() => { if (con(L0)) { cu = chon = ngayXoa; L0.refresh(); } });
        if (cu === null) tai();
    }

    N.start(manDau, {
        an: '#om-order-view,#om-new-order-view,.om-modal-mask,.bcd-mask,.bcd-drawer', vao: taiDem,
        ra: () => { if (coGhi && !N.layers.some(L => L.o.dirty && L.o.dirty(L))) location.reload(); },
        roi: () => catDuoc || !T || N.ask({ title: 'Rời màn này?', text: `Đơn đang nhập chưa tạo: ${moTaNhap()}. Điện thoại này không cho cất đơn, rời màn là mất.`, ok: 'Rời màn', kind: 'dan', cancel: 'Ở lại' })
    });
    P.lamMoi(() => { taiDem(); if (dsMo) dsMo(); }, () => N.layers.length === (dsMo ? 2 : 1));
    window.addEventListener('pageshow', ev => { if (ev.persisted) taiDem(); });      // quay lại từ phiếu xuất kho: trình duyệt dùng lại trang cũ
})();
