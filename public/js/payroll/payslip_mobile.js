/* =====================================================================
 *  BẢNG LƯƠNG — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, khung trượt:       NVM      (public/js/shared/mobile_app.js)
 *    · Tính lương, lưu, gửi, cài đặt:      PS_CORE  (cuối payslip.js), đúng những lệnh của bản máy tính
 *    · Thanh tháng, hàng số, chữ đầu tên:  NVLG     (payroll_mobile.js), chung với Bảng chấm công
 *    · Tìm không dấu, ô nhập, cũ → mới:    NVDM     (public/js/admin_factory/catalog_mobile.js)
 *
 *  Màn đầu → Nhập số của tháng → Nhập cho một người → Kiểm lại trước khi lưu → Đã lưu
 *          → Điều chỉnh sản lượng · Gửi cho nhân viên → Một người, Chọn tài khoản, Gửi cả nhóm
 *          → Lương từng người → Bảng lương một người → Cách tính KPI, Từng ngày · Tổng từng khoản → Một khoản
 *          → Sản lượng, thành tích → Theo sản phẩm · Lịch sử lương → Một tháng đã lưu · Số tính lương · Phụ cấp chức vụ
 *
 *  ĐANG TÍNH và BẢN ĐÃ LƯU: tháng đang làm lương thì tính theo chấm công, sản lượng, cài đặt bây giờ. Tháng cũ đã lưu thì hiện đúng bản đã lưu,
 *  muốn sửa phải bấm "Sửa lương tháng này". Gửi cho nhân viên luôn là gửi bản đã lưu.
 *  Số vừa nhập nằm ở `nhap`, chỉ lên máy chủ khi bấm Lưu; rời trang mà còn thì hỏi.
 *
 *  Trong tệp: tháng là chuỗi 'YYYY-MM'. Tham số g của các màn xem: trống = tháng đang chọn, có = bản đã lưu của tháng đó (mở từ Lịch sử).
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.PS_CORE, CF = window.PY_CONFIG, D = window.NVDM, G = window.NVLG;
    if (!N || !C || !D || !G) return;

    const { e, nf, tien, ic, goIc, btn, mini, foot, tong, sec, row, line, menu, chip, box, add, tabs, empty, loading, paging, hai } = N;
    const { homNay, congThang, thangChu } = G, SUA = !CF.readOnly;

    N.icon({
        gui: '<path d="M21 3L10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>',
        thu: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7.500l8.500 6 8.500-6"/>'
    });
    N.css(`.canh{display:block;margin-top:3px;color:var(--cam);font-size:12.5px;font-weight:600;line-height:1.4}.nhomt{padding:9px 2px 2px;font-size:13px;color:var(--chu3);line-height:1.5}.nhomt b{color:var(--chu)}
.kh .mt>b{font-weight:500}.kh>.money,.cng>.money,.ngs>.money{font-size:15px}.cng{border-top:1px solid var(--vien2)}.cng .mt>b{font-weight:700}.lanh{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 14px}.lanh .money{font-size:20px;font-weight:800}
.bon .money{font-size:16.5px}.sol{flex:none;font-weight:700;font-size:15.5px;white-space:nowrap}.lon{font-size:18px}.cgt{color:var(--lachu)}.tru{color:var(--rchu)}button.lk{width:100%}
.ghi{border-top:1px solid var(--vien)}.ghi>.o,.o:has(+.ghi){border-bottom:0}.kqua{background:var(--moi);border-radius:10px;margin-top:6px;padding:12px}.kqua .money{font-size:18px;font-weight:800}
.bac{display:flex;width:calc(100% + 8px);align-items:center;justify-content:space-between;gap:10px;min-height:46px;padding:9px 10px;margin:0 -4px;border-bottom:1px solid var(--vien)}.bac.on{background:var(--chon);border-radius:10px;border:1.5px solid var(--xanh)!important;margin:5px -4px;font-weight:700;color:var(--lachu)}
.cot{display:block;height:6px;border-radius:9px;background:var(--chon);margin-top:7px}.cot i{display:block;height:6px;border-radius:9px;background:var(--xanh)}.quay.be{width:20px;height:20px}.sb>.p:first-child{margin-bottom:4px}`);

    /* ---------- Chữ, ngày ---------- */
    const nt = t => [Number(t.slice(0, 4)), Number(t.slice(5))];                                      // 'YYYY-MM' → năm, tháng để gọi máy chủ
    const thN = t => thangChu(t).toLowerCase();                                                       // "tháng 12/2026", đứng giữa câu
    const ngayNgan = s => s.slice(8, 10) + '/' + s.slice(5, 7) + (s.slice(0, 4) === homNay().slice(0, 4) ? '' : '/' + s.slice(0, 4));       // khác năm nay thì ghi cả năm
    const gio = s => s.slice(11, 16) + ' ' + ngayNgan(s);
    const hoaDau = s => s.replace(/^./, c => c.toUpperCase());
    const dong = n => nf(Math.round(n), 0) + ' ₫';                                                    // chữ trơn, cho câu báo và tiêu đề
    /** Kê tên, dài quá thì đếm phần còn lại. */
    const keTen = (ds, n = 3) => ds.slice(0, n).map(t => `<b>${e(t)}</b>`).join(', ') + (ds.length > n ? ` và ${ds.length - n} người nữa` : '');

    /* ---------- Cài đặt, kỳ lương ---------- */
    const CN = { headquarters: 'Trụ sở chính', HCM: 'Hồ Chí Minh', HN: 'Hà Nội', DN: 'Đà Nẵng', CT: 'Cần Thơ' };
    const cd = k => CF.settings['payroll.' + k], cdSo = k => Number(cd(k)) || 0, chiNhanh = () => e(CN[cd('branch_filter')] || cd('branch_filter'));
    /** Tháng đang làm lương: ngày 1 đến 15 là tháng trước, vì lúc đó mới chốt lương. */
    const ky = () => { const d = homNay(), t = d.slice(0, 7); return Number(d.slice(8)) <= 15 ? congThang(t, -1) : t; };
    let th = /[?&]month=/.test(location.search) ? CF.year + '-' + hai(CF.month) : ky();              // tháng đang chọn, chung cho mọi màn

    /* ---------- Số liệu ----------
     * kho: khoá → số liệu máy chủ trả. Khoá: 'tinh 2026-12' lương đang tính { tom: số chung của tháng, ds: từng người } · 'luu …' bản đã lưu { tom, ds, luc }, chưa lưu
     * thì tom là null · 'gui …' tình trạng gửi · 'dc …' các lần điều chỉnh sản lượng · 'sp …' 'spm …' sản lượng từng sản phẩm, riêng hàng mới · 'thang' các tháng đã lưu · 'pc' phụ cấp chức vụ */
    const kho = new Map(), hong = new Map(), dang = new Set(), luot = {};
    const CHU = new Set(['full_name', 'email', 'job_title', 'hire_date', 'other_bonus_note', 'created_at', 'updated_at']);
    const thanhSo = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === null || CHU.has(k) ? v : Number(v)]));       // cơ sở dữ liệu trả số dạng chữ "5400000.00"
    const banTinh = r => ({ tom: r.summary, ds: r.employees });
    function banLuu(r) {
        const s = r.summary && thanhSo(r.summary), ds = r.employees.map(p => Object.assign(thanhSo(p), { supported: true }));
        return {
            ds, luc: s ? ds.map(p => p.updated_at).concat(s.updated_at).sort().pop() : '',
            tom: s && { b: s.workdays_in_month, total_congs: s.total_production_congs, he_so_cong: s.cong_coefficient, output_qty: s.output_qty, i: s.output_per_cong_i, u: s.achievement_value_u, new_product_qty: s.new_product_qty }
        };
    }
    const banDc = ds => ds.map(x => ({ id: Number(x.id), amount: Number(x.amount), note: x.note || '' }));
    const banPc = ds => ds.map(x => ({ id: Number(x.employee_id), ten: x.full_name || '', muc: Number(x.position_allowance) }));
    const HOI = {
        tinh: (y, m) => C.month(y, m).then(banTinh), luu: (y, m) => C.saved(y, m).then(banLuu), gui: C.status, dc: (y, m) => C.adjustments(y, m).then(banDc),
        sp: (y, m) => C.products(y, m, false), spm: (y, m) => C.products(y, m, true), pc: () => C.allowances().then(banPc),
        thang: () => C.months().then(ds => ds.map(x => ({ th: x.year + '-' + hai(x.month), luc: x.saved_at, nguoi: Number(x.people), tong: Number(x.net_total) })))
    };
    /** Hỏi máy chủ, xong thì các màn đang mở tự vẽ lại. cu: vừa ghi xong nên số đang giữ đã sai, hỏi không được thì báo lỗi chứ đừng hiện số cũ. */
    function hoi(k, cu) {
        const n = luot[k] = (luot[k] || 0) + 1, [loai, t] = k.split(' ');
        dang.add(k);
        hong.delete(k);
        return HOI[loai](...(t ? nt(t) : [])).then(r => { if (luot[k] === n) { kho.set(k, r); if (loai === 'tinh') tia(t); } }, err => {
            if (luot[k] !== n) return;
            if (cu) kho.delete(k);
            if (!kho.has(k)) hong.set(k, hoaDau(D.cauLoi(err)) + '.');
        }).then(() => { if (luot[k] === n) { dang.delete(k); N.refresh(); } });
    }
    const lay = k => { if (!kho.has(k) && !hong.has(k) && !dang.has(k)) hoi(k); return kho.get(k); };
    /** Có rồi thì thôi, chưa có thì hỏi và đợi; hỏi không được thì ném câu lỗi. */
    const co = k => (kho.has(k) ? Promise.resolve() : hoi(k).then(() => { if (!kho.has(k)) throw new Error(hong.get(k)); }));
    /** Hỏi lại mọi tháng của các loại này. */
    const hoiMoi = (...loai) => Promise.all([...new Set([...kho.keys(), ...dang, ...hong.keys()])].filter(k => loai.includes(k.split(' ')[0])).map(k => hoi(k, true)));
    /** '' khi đã có đủ; còn thiếu thì là khối "Đang tải" hoặc "Chưa tải được". */
    function cho(...ks) {
        ks.forEach(lay);
        const h = ks.find(k => hong.has(k));
        return ks.every(k => kho.has(k)) ? '' : h ? empty('warn', 'Chưa tải được số liệu', e(hong.get(h))) + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>` : loading();
    }
    const lai = (id, L) => { [...hong.keys()].forEach(k => hoi(k)); L.refresh(); };
    window.addEventListener('online', () => { [...hong.keys()].forEach(k => hoi(k)); });

    /* ---------- Số vừa nhập, chưa lưu ----------
     * nhap: tháng → mã người → { ô: giá trị }, chỉ giữ ô khác số máy chủ đang có. Tên ô là tên máy chủ nhận; COT_O là cột tương ứng trong bảng lương. */
    const nhap = {}, COT_O = { ot_hours: 'ot_hours', violation_count: 'violation_count_t', advance_amount: 'advance_amount', other_bonus: 'other_bonus', other_bonus_note: 'other_bonus_note' };
    const cuaMay = (p, o) => p[COT_O[o]] || (o === 'other_bonus_note' ? '' : 0);
    function ghiNhap(t, p, o, v) {
        const n = nhap[t] = nhap[t] || {}, q = n[p.employee_id] = n[p.employee_id] || {};
        if (v === cuaMay(p, o)) delete q[o]; else q[o] = v;
        if (!Object.keys(q).length) delete n[p.employee_id];
        if (!Object.keys(n).length) delete nhap[t];
    }
    /** Số máy chủ vừa về: ô nào đã giống thì hết là "chưa lưu", người không còn tính lương thì bỏ. */
    function tia(t) {
        Object.entries(nhap[t] || {}).forEach(([id, q]) => {
            const p = kho.get('tinh ' + t).ds.find(x => x.supported && x.employee_id === Number(id));
            if (p) Object.keys(q).forEach(o => ghiNhap(t, p, o, q[o])); else delete nhap[t][id];
        });
        if (nhap[t] && !Object.keys(nhap[t]).length) delete nhap[t];
    }
    const nguoiCua = (t, id) => ['tinh ', 'luu '].flatMap(k => (kho.has(k + t) ? kho.get(k + t).ds : [])).find(p => p.employee_id === Number(id));
    const tenNhap = t => Object.keys(nhap[t] || {}).map(id => (nguoiCua(t, id) || { full_name: 'một người' }).full_name);
    /** Bảng lương của p khi thay các ô vừa nhập q. Chỉ tính lại phần đuôi; công thức PHẢI giống py_calc_employee_month() trong payrollModel.php. */
    function thay(p, q) {
        if (!q || !p.supported) return p;
        const r = Object.assign({}, p);
        Object.keys(q).forEach(o => { r[COT_O[o]] = q[o]; });
        r.ot_total = p.workdays_in_month_b > 0 ? p.base_salary_a / p.workdays_in_month_b / 8 * r.ot_hours : 0;
        r.violation_deduct_t = r.violation_count_t * cdSo('violation_rate');
        r.kpi_total = p.flat_allow_y1 + p.kpi_o - r.violation_deduct_t;
        r.total_with_bhxh = p.base_total_r + p.total_allow_l + r.kpi_total + r.ot_total + p.bhxh_company - p.bhxh_employee;
        r.total_after_bhxh = r.total_with_bhxh - p.bhxh_company;
        r.net_pay = r.total_after_bhxh - r.advance_amount + r.other_bonus;
        return r;
    }

    /* ---------- So số đang tính với bản đã lưu ---------- */
    const COT = [['job_title', 'Chức vụ', e], ['days_worked_c', 'Ngày đi làm', nf], ['holiday_days_d', 'Ngày lễ, Tết', nf], ['annual_leave_f', 'Phép năm', nf], ['off_days_g', 'Ngày nghỉ', nf],
        ['base_total_r', 'Lương theo ngày công', tien], ['total_allow_l', 'Tổng phụ cấp', tien], ['flat_allow_y1', 'Bốc hàng, dọn dẹp, hư hỏng', tien], ['kpi_o', 'Thưởng KPI sản lượng', tien],
        ['violation_count_t', 'Số lần vi phạm', nf], ['ot_hours', 'Giờ tăng ca', nf], ['ot_total', 'Tiền tăng ca', tien], ['bhxh_company', 'Công ty đóng BHXH', tien], ['bhxh_employee', 'Nhân viên đóng BHXH', tien],
        ['advance_amount', 'Tiền ứng', tien], ['other_bonus', 'Thưởng khác', tien], ['other_bonus_note', 'Thưởng vì việc gì', e], ['net_pay', 'Thực lãnh', tien]];
    const CHUNG = [['output_qty', 'Sản lượng tính lương', nf], ['i', 'Sản phẩm / nhân viên', nf], ['u', 'Thành tích, mỗi sản phẩm', tien], ['new_product_qty', 'Sản lượng hàng mới', nf], ['total_congs', 'Tổng công sản xuất', nf], ['b', 'Ngày làm trong tháng', nf]];
    const KHONG_SO = new Set(['id', 'employee_id', 'year', 'month', 'created_at', 'updated_at', 'full_name', 'email', 'hire_date', 'supported']);
    const lech = (a, b) => (typeof a === 'string' || typeof b === 'string' ? String(a || '').trim() !== String(b || '').trim() : Math.abs((a || 0) - (b || 0)) > 0.006);       // cơ sở dữ liệu giữ 2 số lẻ
    const doi = (ds, a, b) => ds.filter(([k]) => lech(a[k], b[k])).map(([k, t, viet]) => [t, viet(a[k]), viet(b[k])]);
    /** → { nguoi: [{ p, moi: chưa có trong bản đã lưu, dong: [[nhãn, cũ, mới]] }], chung: [[nhãn, cũ, mới]], roi: người có trong bản đã lưu mà nay không tính nữa } */
    function soSanh(L, tom, ds) {
        const cu = new Map(L.ds.map(p => [p.employee_id, p])), nguoi = [];
        ds.filter(p => p.supported).forEach(p => {
            const c = cu.get(p.employee_id);
            if (!cu.delete(p.employee_id)) nguoi.push({ p, moi: true, dong: [] });
            else if (Object.keys(c).some(k => !KHONG_SO.has(k) && k in p && (c[k] !== null || CHU.has(k)) && lech(c[k], p[k]))) nguoi.push({ p, dong: doi(COT, c, p) });       // null: cột thêm sau lần lưu đó
        });
        return { nguoi, chung: doi(CHUNG, L.tom, tom), roi: [...cu.values()] };
    }

    /* ---------- Bảng lương để hiện ---------- */
    const moLai = new Set();       // tháng cũ đã lưu mà vừa bấm "Sửa lương tháng này"
    const khoa = t => t < ky() && !moLai.has(t) && kho.has('luu ' + t) && !!kho.get('luu ' + t).tom;
    /** → { th, luu: đang xem bản đã lưu, tom, ds, luc: giờ lưu ('' nếu chưa lưu), s: chỗ khác bản đã lưu }, hoặc { th, cho: khối đang tải }. */
    function bang(g) {
        const t = g || th, kT = 'tinh ' + t, kL = 'luu ' + t;
        if (!g && (t >= ky() || moLai.has(t))) lay(kT);       // chắc chắn cần cả hai thì hỏi một lượt
        const c = cho(kL);
        if (c) return { th: t, cho: c };
        const L = kho.get(kL);
        if (g || khoa(t)) return { th: t, luu: true, tom: L.tom, ds: L.ds, luc: L.luc };
        const c2 = cho(kT);
        if (c2) return { th: t, cho: c2 };
        const T = kho.get(kT), ds = T.ds.map(p => thay(p, nhap[t] && nhap[t][p.employee_id]));
        return { th: t, tom: T.tom, ds, luc: L.luc, s: L.tom ? soSanh(L, T.tom, ds) : null };
    }
    const tinhLuong = ds => ds.filter(p => p.supported), tongCot = (ds, k) => ds.reduce((s, p) => s + (p[k] || 0), 0);
    /** Các chủ nhật có chấm đi làm: máy không tự cộng công, giờ tăng ca phải điền tay. */
    const chuNhat = p => Object.keys(p.marks || {}).filter(d => p.marks[d].mark === 'x' && G.laCn(d)).sort().map(d => Number(d.slice(8)) + '/' + Number(d.slice(5, 7)));

    /* ---------- Mảnh giao diện của màn này ---------- */
    const the = (nhan, so, phu) => `<section class="sec sum"><small>${nhan}</small><b class="big money">${tien(so)}</b>${phu ? `<small>${phu}</small>` : ''}</section>`;
    /** Dòng một người. o = { r: phần bên phải, canh: lời nhắc màu cam, d: việc khi bấm }. */
    function hang(p, phu, o = {}) {
        const ruot = `${G.nguoi(p.full_name)}<span class="mt"><b>${e(p.full_name)}</b>${phu ? `<small>${phu}</small>` : ''}${o.canh ? `<span class="canh">${o.canh}</span>` : ''}</span>${o.r || ''}`;
        return o.d ? `<button type="button" class="nl ngs" data-do="${o.d}" data-id="${p.employee_id}">${ruot}</button>` : `<div class="nl ngs">${ruot}</div>`;
    }
    /** Dòng một khoản tiền. o = { phu, c: 'cng' là dòng cộng, dau: '−', do, id }. */
    const khoan = (t, so, o = {}) => line(t, o.phu, `<b class="money">${so ? o.dau || '' : ''}${tien(so)}</b>${o.do ? goIc : ''}`, { c: o.c || 'kh', do: o.do, id: o.id });
    const cuMoi = ds => ds.map(([t, a, b]) => D.cuMoi(t, a, b)).join('');
    const dauSo = n => (n ? `<b class="${n < 0 ? 'tru' : 'cgt'}">${n < 0 ? '−' : '+'}${nf(Math.abs(n))}</b>` : '0');
    const laTp = p => N.norm(p.job_title).includes('truong phong');
    const congNghi = p => `${laTp(p) ? e(p.job_title) + ' · ' : ''}${nf(p.days_worked_c)}&nbsp;công&nbsp;· nghỉ&nbsp;${nf(p.off_days_g)}`;
    const soGo = p => [p.ot_hours && `Tăng ca ${nf(p.ot_hours)} giờ`, p.violation_count_t && `Vi phạm ${p.violation_count_t} lần`, p.advance_amount && `Ứng ${tien(p.advance_amount)}`, p.other_bonus && `Thưởng ${tien(p.other_bonus)}`].filter(Boolean).map(t => t.replace(/ /g, '&nbsp;')).join(' · ');
    const theLuong = p => hang(p, congNghi(p), { r: `<b class="money">${tien(p.net_pay)}</b>${goIc}`, d: 'nguoi' });
    function chuaCoMuc(ds) {
        const k = ds.filter(p => !p.supported);
        return k.length ? box('y', `${keTen(k.map(p => p.full_name))} chưa tính được lương: chức vụ ${[...new Set(k.map(p => e(p.job_title || 'để trống')))].join(', ')} chưa có mức lương. Hiện chỉ tính cho Trưởng phòng và Nhân viên.`) : '';
    }
    const khongCoAi = () => empty('user', `Chưa có nhân viên nào ở ${chiNhanh()}`, 'Nhân viên thêm ở màn Nhân sự. Chi nhánh tính lương đổi ở Số tính lương.');
    const banCu = B => box('g', `<b>Bản đã lưu ${gio(B.luc)}.</b> Không tính lại theo chấm công hay cài đặt bây giờ.`);

    /* ---------- Thanh tháng ---------- */
    const thanh = () => G.thanh(thangChu(th), 'Tháng');
    const sangTh = (t, L) => { th = t; L.page = 1; L.refresh(); N.refresh(); };
    /** Các việc dùng chung của màn có thanh tháng: gắn vào `on`. */
    const TH = {
        lai, buoc: (n, L) => sangTh(congThang(th, Number(n)), L), ve: (id, L) => sangTh(ky(), L), sua: () => { suaLai(); },
        chon: (id, L) => { N.pickMonth({ title: 'Chọn tháng', value: th, max: '', dots: (kho.get('thang') || []).map(x => x.th), note: 'Tháng đã lưu bảng lương' }).then(t => { if (t) sangTh(t, L); }); }
    };
    const veThang = () => 'Về tháng ' + Number(ky().slice(5));
    /** Từ một màn đang mở: đóng hết rồi mở màn khác ở tháng đang làm lương. */
    const veKy = () => { N.root(); th = ky(); N.refresh(); };
    function suaLai() {
        N.ask({
            title: `Sửa lương ${thN(th)}?`, text: 'Máy tính lại theo chấm công, sản lượng và cài đặt bây giờ, nên có thể khác bản đã lưu.',
            html: box('g', 'Bản đã lưu chỉ đổi khi bạn bấm Lưu.'), ok: 'Sửa', icon: 'pen'
        }).then(ok => { if (ok) { moLai.add(th); N.refresh(); } });
    }
    /** Thay cho phần nhập khi tháng đang chọn là tháng cũ đã lưu. */
    const dangKhoa = B => banCu(B) + `<div class="fb">${btn('Sửa lương tháng này', 'out', 'pen', 'sua')}</div>`;

    /** Còn số vừa nhập chưa lưu thì hỏi, nói rõ của ai, tháng nào. ds: các tháng xét. true = bỏ được (đã bỏ). */
    function hoiBoSo(ds) {
        const con = ds.filter(t => nhap[t]).sort();
        if (!con.length) return Promise.resolve(true);
        return D.hoiBo({ title: 'Bỏ số vừa nhập?', text: `Bạn vừa nhập số cho ${con.map(t => `${keTen(tenNhap(t))} (${thN(t)})`).join('; ')} nhưng chưa lưu. Đi tiếp thì mất các số này.`, tiep: 'Ở lại' })
            .then(bo => { if (bo) con.forEach(t => { delete nhap[t]; }); return bo; });
    }
    const roiTrang = () => hoiBoSo(Object.keys(nhap));
    window.addEventListener('beforeunload', ev => { if (Object.keys(nhap).length && N.onPhone()) { ev.preventDefault(); ev.returnValue = ''; } });

    /* =================================================================
     *  NHẬP SỐ CỦA THÁNG
     * ================================================================= */
    function moNhap() {
        N.open({
            title: 'Nhập số của tháng', live: true,
            body: () => {
                const B = bang(''), dau = thanh();
                if (B.cho || B.luu || !B.ds.length) return dau + (B.cho || (B.luu ? dangKhoa(B) : khongCoAi()));
                const ds = tinhLuong(B.ds), moi = nhap[th] || {};
                return dau + '<p class="hint">Chỉ chạm vào người có tăng ca, vi phạm, ứng tiền hoặc được thưởng. Lương, phụ cấp, KPI máy tự tính.</p>'
                    + sec(`Nhân viên · ${ds.length}`, ds.map(p => {
                        const cn = p.ot_hours ? [] : chuNhat(p);
                        return hang(p, soGo(p) || 'Chưa có số nào', { r: (moi[p.employee_id] ? chip('Chưa lưu', 'y') : '') + goIc, canh: cn.length ? `Đi làm chủ nhật ${cn.join(', ')}, chưa điền giờ tăng ca` : '', d: 'nguoi' });
                    }).join('')) + chuaCoMuc(B.ds);
            },
            foot: () => { const B = bang(''); return B.cho || B.luu || !B.ds.length ? '' : foot(btn('Kiểm lại và lưu', 'pri', 'ok', 'kiem'), tong('Tổng thực lãnh tạm tính', tongCot(tinhLuong(B.ds), 'net_pay'))); },
            on: Object.assign({}, TH, { nguoi: id => { nhapMot(Number(id)); }, kiem: moKiem })
        });
    }

    function nhapMot(id) {
        const t = th, ds = () => tinhLuong((giu = kho.get('tinh ' + t) || giu).ds);
        let giu, p, M;       // p: số máy chủ đang có của người này
        const nay = () => thay(p, nhap[t] && nhap[t][id]);
        const am = r => (r.net_pay < 0 ? box('r', '<b>Thực lãnh đang âm.</b> Xem lại tiền ứng.') : '');
        function dung() {
            p = ds().find(x => x.employee_id === id);
            const r = nay(), cn = chuNhat(p);
            M = D.mau({
                o: {
                    ot_hours: { nhan: 'Số giờ tăng ca', k: 'so', ph: '0', dv: 'giờ', nhac: cn.length ? `Bảng chấm công có ${cn.length} chủ nhật đi làm (${cn.join(', ')}). Máy chưa tự cộng, bạn điền giờ ở đây.` : '' },
                    advance_amount: { nhan: 'Tiền ứng tháng này', k: 'tien', ph: '0', dv: '₫' }, other_bonus: { nhan: 'Thưởng khác', k: 'tien', ph: '0', dv: '₫' },
                    other_bonus_note: { nhan: 'Thưởng vì việc gì', k: 'chu', ph: 'Ví dụ: Đủ công cả tháng', max: 255, nhac: 'Nhân viên đọc được dòng này trong bảng lương.' }
                },
                gt: { ot_hours: r.ot_hours, advance_amount: r.advance_amount, other_bonus: r.other_bonus, other_bonus_note: r.other_bonus_note || '' }
            });
        }
        function ghi(o, v, L) {
            ghiNhap(t, p, o, v);
            const r = nay();
            L.set('tc', tien(r.ot_total)); L.set('lanh', tien(r.net_pay)); L.set('am', am(r));
        }
        dung();
        N.open({
            title: () => p.full_name,
            body: () => {
                const r = nay();
                return sec('Tăng ca', M.o('ot_hours'), `<b class="money" data-p="tc">${tien(r.ot_total)}</b>`)
                    + sec('Vi phạm, ứng, thưởng', `<div class="nl"><span class="mt"><b>Vi phạm nội quy</b><small>Trừ ${tien(cdSo('violation_rate'))} mỗi lần</small></span>${N.step('violation_count', r.violation_count_t, { nguyen: true, nhan: 'Số lần vi phạm nội quy' })}</div>`
                        + M.o('advance_amount') + M.o('other_bonus') + `<div class="ghi"${r.other_bonus ? '' : ' hidden'}>${M.o('other_bonus_note')}</div>`)
                    + `<div data-p="am">${am(r)}</div>`;
            },
            foot: () => {
                const r = nay(), cuoi = ds()[ds().length - 1].employee_id === id;
                return foot(btn('Xong', 'out', '', 'xong') + (cuoi ? btn('Kiểm lại', 'pri', 'ok', 'ke') : `<button type="button" class="btn pri" data-do="ke"><span>Người kế</span>${ic('go')}</button>`),
                    `<div class="ft2">Đi làm ${nf(p.days_worked_c)} / ${nf(p.workdays_in_month_b)} ngày · nghỉ ${nf(p.off_days_g)} ngày</div><div class="ft"><span>Thực lãnh tạm tính</span><b class="money" data-p="lanh">${tien(r.net_pay)}</b></div>`);
            },
            input: (o, x, L) => {
                if (o === 'violation_count') { ghi(o, Math.min(99, N.so(x.value) || 0), L); return; }
                M.gan.input(o, x, L);
                const v = M.gt[o];
                ghi(o, v !== v ? M.goc[o] : o === 'ot_hours' ? Math.round(v * 100) / 100 : v, L);       // gõ dở, chưa đọc được: giữ số lúc mở
                if (o === 'other_bonus') L.$('.ghi').hidden = !v;
            },
            change: (o, x, L) => {
                if (o === 'violation_count') { x.value = nay().violation_count_t; return; }
                M.gan.change(o, x, L);
                if (o === 'other_bonus' && !M.gt[o] && M.gt.other_bonus_note) { ghi('other_bonus_note', '', L); M.dat('other_bonus_note', '', L); }       // hết thưởng thì bỏ luôn lý do
            },
            dirty: () => (M.gt.ot_hours !== M.gt.ot_hours ? { title: 'Số giờ tăng ca chưa đúng', text: 'Máy không đọc được số vừa gõ nên chưa ghi nhận.', ok: 'Bỏ số gõ sai', cancel: 'Sửa lại' } : false),
            leave: () => N.refresh(),
            on: {
                xong: (i, L) => { if (M.kiem(L)) L.close(); },
                ke: (i, L) => {
                    if (!M.kiem(L)) return;
                    const a = ds(), sau = a[a.findIndex(x => x.employee_id === id) + 1];
                    if (!sau) { L.close(); moKiem(); return; }
                    id = sau.employee_id;
                    dung();
                    L.refresh();
                    L.$('main').scrollTop = 0;
                }
            }
        });
    }

    /* =================================================================
     *  KIỂM LẠI, LƯU
     * ================================================================= */
    function moKiem() {
        const t = th;
        let K = null, loi = '';       // K: số máy chủ vừa tính, đúng cái sẽ được lưu { L: bản đã lưu, tom, ds, s }
        const tinh = () => {
            K = null; loi = '';
            Promise.all([C.check(...nt(t), nhap[t]).then(banTinh), C.saved(...nt(t)).then(banLuu)]).then(([T, L]) => {
                kho.set('luu ' + t, L);
                K = { L, tom: T.tom, ds: T.ds, s: L.tom ? soSanh(L, T.tom, T.ds) : null };
            }, err => { loi = hoaDau(D.cauLoi(err)) + '.'; }).then(() => N.refresh());
        };
        const khop = () => !!K.s && !K.s.nguoi.length && !K.s.chung.length;
        function luu() {
            return C.save(...nt(t), nhap[t]).catch(err => { throw err instanceof TypeError ? new Error('Mất kết nối, chưa rõ đã lưu hay chưa. Có mạng lại thì bấm Lưu lần nữa, không sợ lưu trùng.') : err; }).then(r => {
                delete nhap[t];
                moLai.delete(t);
                ['tinh ' + t, 'gui ' + t, 'thang'].forEach(k => hoi(k, true));
                return hoi('luu ' + t, true).then(() => { N.root(); moDaLuu(t, r, K.ds); });
            });
        }
        tinh();
        N.open({
            title: 'Kiểm lại trước khi lưu', live: true,
            body: () => {
                if (!K) return loi ? empty('warn', 'Chưa tính được lương', e(loi)) + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'tinh')}</div>` : loading('Đang tính lại…');
                const ds = tinhLuong(K.ds), s = K.s || { nguoi: [], chung: [], roi: [] }, daGui = nguoiGui(t).some(x => x.s.sent_at), nay = homNay().slice(0, 7);
                const cn = ds.filter(p => !p.ot_hours && chuNhat(p).length), am = ds.filter(p => p.net_pay < 0);
                const cuTong = K.L.tom && tongCot(K.L.ds, 'net_pay'), moiTong = tongCot(ds, 'net_pay');
                return the(`Tổng thực lãnh ${thN(t)}`, moiTong, `${ds.length} người` + (cuTong && lech(Math.round(cuTong), Math.round(moiTong)) ? ` · bản đã lưu ${tien(cuTong)}` : ''))
                    + (am.length ? box('r', `<b>Thực lãnh âm:</b> ${keTen(am.map(p => p.full_name))}. Xem lại tiền ứng.`) : '')
                    + (s.nguoi.length ? sec(`Khác bản đã lưu · ${s.nguoi.length}`, s.nguoi.map(x => `<div class="nhomt"><b>${e(x.p.full_name)}</b>${x.moi ? ' · chưa có trong bản đã lưu' : x.dong.length ? '' : ' · chỉ khác chi tiết, số tiền không đổi'}</div>`
                        + (x.moi ? D.cuMoi('Thực lãnh', '', tien(x.p.net_pay)) : cuMoi(x.dong))).join('')) : '')
                    + (s.chung.length ? sec('Số chung của tháng', cuMoi(s.chung)) : '')
                    + (!K.L.tom ? '' : khop() ? box('g', `Đang khớp bản đã lưu lúc <b>${gio(K.L.luc)}</b>, không có gì mới để lưu.`)
                        : box('y', `Lưu thì thay bản đã lưu lúc <b>${gio(K.L.luc)}</b>.${daGui ? ' Phiếu đã gửi cho nhân viên không tự đổi theo.' : ''}`))
                    + (t < nay ? '' : box('y', `<b>${thangChu(t)} ${t > nay ? 'chưa tới' : 'chưa hết'}.</b> Ngày chưa tới đang tính là đủ công.`))
                    + (cn.length ? box('y', `${keTen(cn.map(p => p.full_name))} đi làm chủ nhật nhưng chưa điền giờ tăng ca.`) : '')
                    + (s.roi.length ? box('y', `${keTen(s.roi.map(p => p.full_name))} không còn trong danh sách tính lương. Số đã lưu của người này giữ nguyên.`) : '')
                    + sec(`Thực lãnh từng người · ${ds.length}`, ds.map(p => hang(p, congNghi(p), { r: `<b class="money">${tien(p.net_pay)}</b>` })).join('')) + chuaCoMuc(K.ds);
            },
            foot: () => foot(btn('Sửa số', 'out', 'pen', 'sua') + btn('Lưu', 'pri', 'ok', { do: 'luu', off: !K || khop() || !tinhLuong(K.ds).length })),
            on: { tinh: (i, L) => { tinh(); L.refresh(); }, luu, sua: (i, L) => { const duoi = N.layers[N.layers.indexOf(L) - 1]; L.close(); if (duoi === N.layers[0]) moNhap(); } }
        });
    }
    /** r: máy chủ trả sau khi lưu · ds: số lúc kiểm lại. */
    function moDaLuu(t, r, ds) {
        N.open({
            title: 'Đã lưu', done: true, live: true,
            body: () => {
                const c = cho('luu ' + t), L = kho.get('luu ' + t), dau = `<div class="done"><span>${ic('ok', 34)}</span><h2>Đã lưu lương ${thN(t)}</h2>${c ? '' : `<small>${gio(L.luc)}</small>`}</div>`;
                if (c) return sec('', dau + row('Số người', `${r.saved} người`)) + c;
                const khac = tinhLuong(ds).filter(p => { const x = L.ds.find(y => y.employee_id === p.employee_id); return x && Math.abs(x.net_pay - p.net_pay) > 0.6; });
                const c2 = cho('gui ' + t), g = nguoiGui(t), chua = g.filter(x => !x.s.sent_at).length, dc = g.filter(x => x.s.sent_at && x.s.changed);
                return sec('', dau + row('Số người', `${r.saved} người`) + row('Tổng thực lãnh', tien(tongCot(L.ds, 'net_pay')), { m: 1 }) + (r.skipped.length ? row('Bỏ qua', r.skipped.map(x => e(x.full_name)).join(', ')) : ''))
                    + (khac.length ? box('y', `Số lúc lưu khác lúc kiểm lại, vì chấm công hoặc cài đặt vừa đổi: ${keTen(khac.map(p => p.full_name))}.`) : '')
                    + (c2 || (chua || dc.length ? sec('Việc kế tiếp', (chua ? menu('gui', 'Gửi cho nhân viên', `${chua} người chưa gửi`, { c: 'cg', n: chua, red: 1, do: 'gui' }) : '')
                        + (dc.length ? menu('swap', dc.every(x => x.s.can_recall) ? 'Gửi lại số mới' : 'Gửi bản điều chỉnh', `${keTen(dc.map(x => x.p.full_name))}: phiếu đã gửi khác bản vừa lưu`, { c: 'co', n: dc.length, do: 'gui' }) : '')) : box('g', 'Mọi người đã nhận đúng bản vừa lưu.')));
            },
            foot: () => { const co = nguoiGui(t).some(x => !x.s.sent_at || x.s.changed); return foot(btn('Về Bảng lương', co ? 'out' : 'pri', '', 've') + (co ? btn('Gửi ngay', 'pri', 'gui', 'gui') : '')); },
            on: { lai, ve: () => { N.root(); }, gui: () => { N.root(); moGui(); } }
        });
    }

    /* =================================================================
     *  ĐIỀU CHỈNH SẢN LƯỢNG
     * ================================================================= */
    /** Bậc 1, 2, 3 theo số sản phẩm / nhân viên. PHẢI giống py_calc_u(). c: cài đặt đang sửa thử. */
    const bacCua = (i, c = {}) => { const m = k => (k in c ? c[k] : cdSo(k)); return i < m('kpi_tier1_max') ? 1 : i < m('kpi_tier2_max') ? 2 : 3; };
    /** Sản lượng đổi thành sl thì số nào đổi theo. */
    function neuDoi(tom, sl) {
        const i = tom.he_so_cong > 0 ? Math.round(sl / tom.he_so_cong) : 0, u = cdSo(`kpi_tier${bacCua(i)}_value`);
        return cuMoi(doi(CHUNG, tom, Object.assign({}, tom, { output_qty: sl, i, u })));
    }
    const doiSo = x => `${x.amount < 0 ? 'Trừ' : 'Cộng'} ${nf(Math.abs(x.amount))} sản phẩm`;
    function moDc() {
        N.open({
            title: 'Điều chỉnh sản lượng', live: true,
            body: () => {
                const B = bang(''), dau = thanh();
                if (B.cho || B.luu) return dau + (B.cho || dangKhoa(B));
                const c = cho('dc ' + th);
                if (c) return dau + c;
                const ds = kho.get('dc ' + th), s = B.tom;
                return dau + sec('', row('Từ nhập kho thành phẩm', nf(s.output_qty_raw), { i: 'go', do: 'sp' }) + row('Tổng điều chỉnh', dauSo(s.output_adjustment)) + row('<b class="dam">Sản lượng tính lương</b>', `<b class="lon">${nf(s.output_qty)}</b>`))
                    + (ds.length ? sec(`Các lần điều chỉnh · ${ds.length}`, ds.map(x => `<div class="nl"><span class="mt">${dauSo(x.amount)}<small>${e(x.note) || 'Không ghi lý do'}</small></span>${SUA ? G.nutNho('pen', 'var(--lachu)', 'suaDc', x.id, 'Sửa ' + doiSo(x)) + G.nutNho('bin', 'var(--dochu)', 'xoaDc', x.id, 'Xóa ' + doiSo(x)) : ''}</div>`).join('')) : '<p class="hint">Tháng này chưa điều chỉnh lần nào.</p>')
                    + '<p class="hint">Dùng để bù tạm khi số nhập kho sản xuất bị lệch. Đổi ở đây là đổi thưởng KPI của cả nhóm.</p>' + (SUA ? '' : G.chiXem);
            },
            foot: () => (SUA && kho.has('dc ' + th) && !khoa(th) ? foot(btn('Thêm điều chỉnh', 'pri', 'plus', 'them')) : ''),
            on: Object.assign({}, TH, { sp: () => { moSp(''); }, them: () => { suaDc(null); }, suaDc: id => { suaDc(kho.get('dc ' + th).find(x => x.id === Number(id))); }, xoaDc: id => { xoaDc(kho.get('dc ' + th).find(x => x.id === Number(id))); } })
        });
    }
    /** Máy chủ trả danh sách mới: giữ lại, rồi đợi lương tính lại xong mới coi là xong việc. */
    const nhanDc = t => ds => { kho.set('dc ' + t, banDc(ds)); return hoiMoi('tinh'); };
    /** x: lần điều chỉnh đang sửa, null = thêm. */
    function suaDc(x) {
        const t = th, tom = bang('').tom;
        let cong = !x || x.amount > 0, daCo = null;       // daCo: lần gửi trước rớt mạng, các lần điều chỉnh đã có trước lúc đó
        const truoc = () => { const ds = M.gt.sl > 0 ? neuDoi(tom, tom.output_qty - (x ? x.amount : 0) + so()) : ''; return ds && `<div class="nhomt">Sau khi ${x ? 'sửa' : 'thêm'}</div>${ds}`; };
        const M = D.mau({
            o: { sl: { nhan: 'Số lượng', k: 'so', bb: true, ph: 'Ví dụ: 60', dv: 'sản phẩm' }, ly: { nhan: 'Lý do', k: 'chu', ph: 'Ví dụ: Còn 1 phiếu chưa nhập kho', max: 255 } },
            gt: { sl: x ? Math.abs(x.amount) : 0, ly: x ? x.note : '' }, moi: L => L.set('truoc', truoc())
        });
        const so = () => (cong ? 1 : -1) * M.gt.sl;
        N.sheet({
            title: x ? 'Sửa điều chỉnh' : 'Thêm điều chỉnh',
            body: () => D.chon([['cong', 'Cộng thêm'], ['tru', 'Trừ bớt']], cong ? 'cong' : 'tru', 'dau') + M.o('sl') + M.o('ly') + `<div data-p="truoc">${truoc()}</div>`,
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            input: M.gan.input, change: M.gan.change, dirty: () => M.doi().length > 0,
            on: {
                dau: (v, L) => { cong = v === 'cong'; L.refresh(); },
                luu: (i, L) => {
                    if (!M.kiem(L)) return null;
                    if (x && so() === x.amount && !M.khac('ly')) { L.close(); return null; }
                    const gui = () => C.saveAdjustment(x ? x.id : 0, ...nt(t), so(), M.gt.ly).catch(err => { if (!x && !daCo) daCo = new Set(kho.get('dc ' + t).map(y => y.id)); throw err; });
                    const daNhan = ds => banDc(ds).some(y => !daCo.has(y.id) && y.amount === so() && y.note === M.gt.ly);       // máy chủ nhận rồi, chỉ câu trả lời bị rớt
                    return (daCo ? C.adjustments(...nt(t)).then(ds => (daNhan(ds) ? ds : gui())) : gui()).then(nhanDc(t)).then(() => {
                        L.close();
                        N.toast(`Đã ${x ? 'sửa' : 'thêm'}: ${doiSo({ amount: so() }).toLowerCase()}.`);
                    });
                }
            }
        });
    }
    function xoaDc(x) {
        const t = th, tom = bang('').tom;
        N.ask({
            title: 'Xóa điều chỉnh này?', text: doiSo(x) + (x.note ? ' · ' + e(x.note) : ''), html: neuDoi(tom, tom.output_qty - x.amount), ok: 'Xóa', kind: 'dan', icon: 'bin',
            run: () => C.deleteAdjustment(x.id, ...nt(t)).then(nhanDc(t)).then(() => N.toast(`Đã xóa: ${doiSo(x).toLowerCase()}.`))
        });
    }

    /* =================================================================
     *  GỬI CHO NHÂN VIÊN
     * ================================================================= */
    /** Người có trong bản đã lưu và còn ở chi nhánh: [{ p: số đã lưu, s: tình trạng gửi như pyw_status() trả }]. */
    function nguoiGui(t) {
        const L = kho.get('luu ' + t), S = kho.get('gui ' + t);
        return L && L.tom && S ? L.ds.map(p => ({ p, s: S.employees[p.employee_id] })).filter(x => x.s) : [];
    }
    const tkCua = (t, id) => (kho.get('gui ' + t) || { accounts: [] }).accounts.find(a => a.id === id);
    /** Đang xem bản đã lưu của tháng cũ: khác số đang tính là chuyện đương nhiên, khỏi hỏi lại. */
    const xemLuu = t => t !== th || khoa(t);
    /** Ai có số đang tính khác bản đã lưu, hoặc chưa có trong bản đã lưu. */
    const khacLuu = t => { const B = xemLuu(t) ? {} : bang(''); return B.s ? B.s.nguoi : []; };
    const mat = (err, cau) => (err instanceof TypeError ? new Error(cau) : err);

    function moGui(g) {
        N.open({
            title: SUA ? 'Gửi cho nhân viên' : 'Tình trạng gửi', live: true,
            body: () => {
                const t = g || th, dau = g ? '' : thanh(), c = cho('luu ' + t, 'gui ' + t);
                if (c) return dau + c;
                const L = kho.get('luu ' + t);
                if (!L.tom) return dau + empty('coin', `${thangChu(t)} chưa lưu`, 'Gửi cho nhân viên là gửi bản đã lưu, nên phải kiểm lại và lưu trước.') + (SUA ? `<div class="fb">${btn('Kiểm lại và lưu', 'pri', 'ok', 'kiem')}</div>` : '');
                const ds = nguoiGui(t), roi = ds.filter(x => x.s.sent_at), chua = ds.filter(x => !x.s.sent_at), khac = khacLuu(t), lechSo = new Set(khac.map(x => x.p.employee_id)), moi = khac.filter(x => x.moi);
                const d = SUA ? 'mot' : '', di = SUA ? goIc : '', tk = x => { const a = tkCua(t, x.s.user_id); return a ? '@' + e(a.username) : x.s.user_id ? 'Tài khoản nhận đã khóa' : 'Chưa chọn tài khoản nhận'; };
                return dau + (g ? box('g', `${thangChu(t)}, bản đã lưu ${gio(L.luc)}.`) : '')
                    + G.baSo([[roi.length, 'Đã gửi', 'gr'], [roi.filter(x => x.s.viewed_at).length, 'Đã xem', 'gr'], [chua.length, 'Chưa gửi', chua.length ? 'or' : '']])
                    + (chua.length ? sec(`Chưa gửi · ${chua.length}`, chua.map(x => hang(x.p, tk(x), {
                        d, r: (x.s.recalled_at ? chip('Đã thu hồi', 'y') : tkCua(t, x.s.user_id) ? chip('Chưa gửi') : chip('Cần chọn', 'y')) + di,
                        canh: x.s.recalled_at ? `Thu hồi ${gio(x.s.recalled_at)}, chưa gửi lại` : lechSo.has(x.p.employee_id) ? 'Số đang tính khác bản đã lưu' : ''
                    })).join('')) : '')
                    + (roi.length ? sec(`Đã gửi · ${roi.length}`, roi.slice().sort((a, b) => b.s.changed - a.s.changed).map(x => hang(x.p, `Gửi ${gio(x.s.sent_at)}${x.s.adjust_no ? ' · bản điều chỉnh' : ''}${x.s.changed ? ` · ${x.s.viewed_at ? 'đã xem' : 'chưa xem'}` : ''}`, {
                        d, r: (x.s.changed ? chip(x.s.can_recall ? 'Cần gửi lại' : 'Cần điều chỉnh', 'y') : x.s.viewed_at ? chip('Đã xem', 'g') : chip('Chưa xem')) + di, canh: x.s.changed ? 'Bản đã lưu khác phiếu đã gửi' : ''
                    })).join('')) : '')
                    + (moi.length ? box('y', `${keTen(moi.map(x => x.p.full_name))} chưa có trong bản đã lưu. Lưu lại thì mới gửi được.`) : '') + (SUA ? '' : G.chiXem);
            },
            foot: () => {
                const ds = nguoiGui(g || th);
                return SUA && ds.length ? foot(btn('Qua email', 'out', 'thu', 'email') + btn('Lên app', 'pri', 'gui', { do: 'nhom', off: ds.every(x => x.s.sent_at) }), '<div class="ft2">Gửi một lần cho cả nhóm. Muốn gửi riêng thì chạm vào tên.</div>') : '';
            },
            on: Object.assign({}, TH, { mot: id => { moMot(Number(id), g || th); }, nhom: () => { hoiNhom(g || th); }, email: () => { hoiEmail(g || th); }, kiem: (i, L) => { L.close(); moKiem(); } })
        });
    }

    /** Máy chủ hỏi lại trước khi gửi (r.adjust: đã quá 24 giờ, gửi bản điều chỉnh · r.diff: bản đã lưu khác số đang tính). true = gửi. */
    function hoiLai(p, t, r) {
        const vnd = s => e(s).replace(/ đ$/, '&nbsp;₫'), dongs = (ds, duoi) => ds.map(c => D.cuMoi(e(c.label) + duoi, vnd(c.old), vnd(c.new))).join(''), s = (nguoiGui(t).find(x => x.p.employee_id === p.employee_id) || {}).s;
        const khac = r.diff.length && !xemLuu(t) ? `<div class="nhomt">Bản đã lưu lúc ${gio(p.updated_at)} khác số đang tính</div>${dongs(r.diff, ': đã lưu, đang tính')}` : '';
        return new Promise(xong => {
            let dongY = false;
            N.sheet({
                title: r.adjust ? 'Gửi bản điều chỉnh?' : 'Số khác bản đã lưu',
                body: () => (r.adjust
                    ? `<p class="p"><b>${e(p.full_name)}</b> · phiếu gửi ${s && s.sent_at ? gio(s.sent_at) : ''} đã quá 24 giờ, không thu hồi được nữa.</p>${r.changes.length ? dongs(r.changes, '') : '<p class="p">Số tiền không đổi, chỉ khác chi tiết chấm công hoặc ghi chú.</p>'}<p class="hint">Nhân viên thấy cả số cũ và số mới. Phiếu trước vẫn được giữ lại.</p>${khac}`
                    : `<p class="p"><b>${e(p.full_name)}</b></p>${khac}<p class="hint">Gửi thì gửi đúng bản đã lưu. Muốn gửi số mới thì lưu trước.</p>`),
                foot: () => (r.adjust ? btn('Thôi', 'out', '', '_dong') + btn('Gửi điều chỉnh', 'pri', 'gui', 'gui') : btn('Gửi bản đã lưu', 'out', '', 'gui') + btn('Lưu số mới', 'pri', 'ok', 'luu')),
                on: { gui: (i, L) => { dongY = true; L.close(); }, luu: () => { N.root(); moKiem(); } }, leave: () => xong(dongY)
            });
        });
    }
    /** Gửi lên app cho một người, hỏi lại khi máy chủ cần. Trả null nếu người dùng thôi, còn lại là câu trả lời của máy chủ (need_account: phải chọn tài khoản nhận). */
    async function guiApp(p, t, tk) {
        const goi = dongY => C.send(p.employee_id, ...nt(t), tk || 0, dongY).catch(err => { hoi('gui ' + t, true); throw mat(err, 'Mất kết nối, chưa rõ đã gửi hay chưa. Có mạng lại thì xem tình trạng gửi rồi hãy bấm lại.'); });
        let r = await goi(false);
        if (r.need_confirm) {
            if ((r.adjust || !xemLuu(t)) && !await hoiLai(p, t, r)) return null;
            r = await goi(true);
        }
        await hoi('gui ' + t, true);
        return r;
    }

    /** Một người: gửi, thu hồi, gửi điều chỉnh, đổi tài khoản nhận, gửi email. */
    function moMot(id, t) {
        let giu = null;
        const x = () => (giu = nguoiGui(t).find(m => m.p.employee_id === id) || giu), nut = (chu, d, off) => mini(chu, '', { do: d, off });
        const gui = L => {
            const { p, s } = x();
            if (!tkCua(t, s.user_id)) { chonTk(p, t); return null; }
            return guiApp(p, t).then(r => { if (r && r.need_account) chonTk(p, t, r.message); else if (r) { L.close(); N.toast(r.message); } });
        };
        N.sheet({
            title: x().p.full_name, live: true,
            body: () => {
                const { p, s } = x(), a = kho.has('gui ' + t) && tkCua(t, s.user_id);
                return `<p class="p">Lương ${thN(t)} · <b class="money">${tien(p.net_pay)}</b></p>`
                    + (s.sent_at ? line(`Đã gửi${s.adjust_no ? ' bản điều chỉnh' : ''} lên app ${gio(s.sent_at)}`, s.viewed_at ? `Đã xem lúc ${gio(s.viewed_at)}` : 'Chưa mở ra xem', s.viewed_at ? chip('Đã xem', 'g') : chip('Chưa xem'), { i: 'gui' })
                        : line('Chưa gửi lên app', s.recalled_at ? `Đã thu hồi ${gio(s.recalled_at)}, chưa gửi lại` : '', s.recalled_at ? chip('Đã thu hồi', 'y') : chip('Chưa gửi'), { i: 'gui' }))
                    + line('Tài khoản nhận', a ? `@${e(a.username)}${s.sent_at ? '<br>Đổi thì tài khoản cũ hết xem được' : ''}` : 'Chưa chọn', nut(a ? 'Đổi' : 'Chọn', 'tk'), { i: 'user' })
                    + line('Gửi qua email', e(p.email) || 'Hồ sơ chưa có email', nut('Gửi', 'thu', !p.email), { i: 'thu' })
                    + line('Xem bảng lương', 'Mở bảng lương đã lưu của người này', goIc, { i: 'note', do: 'xem' })
                    + (s.changed ? box('y', `<b>Bản đã lưu khác phiếu đã gửi.</b> ${s.can_recall ? 'Gửi lại để người này thấy số mới.' : 'Gửi bản điều chỉnh để người này thấy cả số cũ và số mới.'}`) : '')
                    + (!s.sent_at ? '' : `<p class="hint">${s.can_recall ? `Thu hồi được tới ${gio(s.recall_until)}. Quá giờ đó chỉ gửi được bản điều chỉnh.` : 'Đã quá 24 giờ, không thu hồi được nữa. Sửa số rồi lưu lại thì gửi được bản điều chỉnh.'}</p>`);
            },
            foot: () => {
                const { s } = x(), dong = k => btn('Đóng', k, '', '_dong');
                return !s.sent_at ? dong('out') + btn(s.recalled_at ? 'Gửi lại' : 'Gửi lên app', 'pri', 'gui', 'gui') : s.can_recall ? btn('Thu hồi', 'red', 'lai', 'rut') + (s.changed ? btn('Gửi lại số mới', 'pri', 'gui', 'guiLai') : dong('pri'))
                    : s.changed ? dong('out') + btn('Gửi điều chỉnh', 'pri', 'gui', 'gui') : dong('pri');
            },
            on: {
                gui: (i, L) => gui(L), tk: () => { chonTk(x().p, t); }, xem: () => { moNguoi(id, t, true); }, thu: () => { guiThu(x().p, t); }, rut: () => { thuHoi(x(), t); },
                guiLai: (i, L) => {
                    const { p } = x();
                    N.ask({
                        title: 'Gửi lại số mới?', text: `Phiếu cũ của <b>${e(p.full_name)}</b> được thu hồi, rồi máy gửi phiếu mới theo bản đã lưu lúc ${gio(p.updated_at)}. Nhân viên nhận hai thông báo.`, ok: 'Gửi lại', icon: 'gui',
                        run: () => C.recall(id, ...nt(t)).then(() => hoi('gui ' + t, true), err => { throw mat(err, 'Mất kết nối, chưa gửi lại được.'); })
                    }).then(ok => { if (ok) guiApp(p, t).then(r => { if (r && r.success) { L.close(); N.toast(r.message); } else N.toast('Đã thu hồi, chưa gửi lại.', 'r'); }).catch(N.fail); });
                }
            }
        });
    }
    function thuHoi({ p, s }, t) {
        N.ask({
            title: 'Thu hồi bảng lương?',
            text: (s.adjust_no ? `<b>${e(p.full_name)}</b> sẽ xem lại bản gửi trước đó của ${thN(t)}.` : `<b>${e(p.full_name)}</b> sẽ không còn thấy bảng lương ${thN(t)}.`) + (s.viewed_at ? ` Người này <b>đã xem lúc ${gio(s.viewed_at)}</b>.` : ' Người này chưa xem.'),
            html: box('y', 'Thu hồi xong thì sửa số, lưu lại rồi gửi lại. Nhân viên có nhận thông báo thu hồi.'), ok: 'Thu hồi', kind: 'dan', icon: 'lai',
            run: () => C.recall(p.employee_id, ...nt(t)).catch(err => { hoi('gui ' + t, true); throw mat(err, 'Mất kết nối, chưa rõ đã thu hồi hay chưa. Có mạng lại thì xem tình trạng gửi.'); })
                .then(() => hoi('gui ' + t, true)).then(() => N.toast(`Đã thu hồi bảng lương ${thN(t)} của ${p.full_name}.`))
        });
    }
    function guiThu(p, t) {
        N.ask({
            title: 'Gửi qua email?', text: `Bảng lương ${thN(t)} của <b>${e(p.full_name)}</b>, gửi tới <b>${e(p.email)}</b>.`, html: box('y', 'Email đã gửi thì không thu hồi được.'), ok: 'Gửi email', icon: 'thu',
            run: async () => {
                const goi = dongY => C.mail(p.employee_id, ...nt(t), dongY).catch(err => { throw mat(err, 'Mất kết nối, chưa rõ email đã đi hay chưa. Hỏi lại người nhận trước khi gửi lần nữa.'); });
                let r = await goi(false);
                if (r.need_confirm && (xemLuu(t) || await hoiLai(p, t, r))) r = await goi(true);
                N.toast(r.success ? `Đã gửi email cho ${p.full_name}.` : 'Chưa gửi email.', r.success ? '' : 'r');
            }
        });
    }

    /** loi: máy chủ vừa từ chối tài khoản đang chọn vì sao. xong chạy sau khi gửi hoặc chuyển được. */
    function chonTk(p, t, loi, xong) {
        const S = kho.get('gui ' + t);
        if (!S) { hoi('gui ' + t); N.toast('Chưa tải được danh sách tài khoản. Có mạng lại thì bấm lần nữa.', 'r'); return; }
        const s = S.employees[p.employee_id], cua = id => S.accounts.find(a => a.id === id), chu = {};       // chu: tài khoản → người khác đang nhận lương qua nó
        Object.entries(S.employees).forEach(([id, x]) => { if (x.user_id && Number(id) !== p.employee_id) chu[x.user_id] = (nguoiCua(t, id) || { full_name: 'người khác' }).full_name; });
        let tk = s.user_id || s.suggested_user_id || 0, kw = '';
        if (chu[tk] || !cua(tk)) tk = 0;
        N.open({
            title: 'Chọn tài khoản nhận', x: true, search: { ph: 'Tìm tên, tài khoản, email…', wait: 0, input: (v, L) => { kw = v; L.refresh(); } },
            body: L => {
                const k = D.tim(kw), ds = S.accounts.filter(a => k.co(a.fullname + ' ' + a.username + ' ' + a.email)), goi = ds.filter(a => a.id === s.suggested_user_id);
                const con = ds.filter(a => a.id !== s.suggested_user_id).sort((a, b) => !!chu[a.id] - !!chu[b.id] || (b.id === s.user_id) - (a.id === s.user_id)), P = paging(L, con, 20);
                const dongTk = a => `<button type="button" class="nl${chu[a.id] ? ' dis' : ''}" role="radio" aria-checked="${a.id === tk}" data-do="chon" data-id="${a.id}"${chu[a.id] ? ' disabled' : ''}>${D.tron(a.id === tk)}<span class="mt"><b>${k.to(a.fullname || a.username)}</b><small>@${k.to(a.username)}${a.email ? ' · ' + k.to(a.email) : ''}</small>`
                    + `<small>${chu[a.id] ? `Đang nhận lương của ${e(chu[a.id])}` : a.last_seen ? `Vào app gần nhất ${gio(a.last_seen)}` : 'Chưa vào app lần nào'}</small></span></button>`;
                return (loi ? box('r', e(loi)) : '') + box('g', `Chỉ tài khoản này xem được lương của <b>${e(p.full_name)}</b>. Máy nhớ cho các tháng sau.`)
                    + (goi.length ? sec('Gợi ý: trùng email trong hồ sơ', goi.map(dongTk).join('')) : '') + (con.length ? sec(`${goi.length ? 'Tài khoản khác' : 'Tài khoản'} · ${con.length}`, P.ds.map(dongTk).join('')) + P.html : '')
                    + (ds.length ? '' : empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`));
            },
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn(s.sent_at ? 'Chuyển' : 'Gửi lên app', 'pri', s.sent_at ? 'swap' : 'gui', { do: 'gui', off: !tk || (!!s.sent_at && tk === s.user_id) }), `<div class="ft2">${tk ? `Đang chọn <b>@${e(cua(tk).username)}</b>.` : 'Chưa chọn tài khoản nào.'}${s.sent_at ? ' Phiếu đã gửi giữ nguyên nội dung, chỉ đổi người xem.' : ''}</div>`),
            on: {
                chon: (id, L) => { tk = Number(id); L.refresh(); },
                gui: (id, L) => guiApp(p, t, tk).then(r => {
                    if (!r) return;
                    if (r.need_account) { loi = r.message; L.refresh(); L.$('main').scrollTop = 0; return; }
                    L.close();
                    N.toast(r.message.split('\n')[0]);
                    if (xong) xong();
                })
            }
        });
    }

    /* ---------- Gửi cả nhóm ---------- */
    function hoiNhom(t) {
        const ds = nguoiGui(t), chua = ds.filter(x => !x.s.sent_at), co = chua.filter(x => tkCua(t, x.s.user_id)), thieu = chua.filter(x => !co.includes(x)), roi = ds.length - chua.length, lechSo = new Set(khacLuu(t).map(x => x.p.employee_id));
        N.sheet({
            title: co.length ? `Gửi lên app cho ${co.length} người?` : 'Chưa gửi được cho ai',
            body: () => (co.length ? `<div class="nhomt"><b>Sẽ gửi · ${co.length}</b></div>` + co.map(x => hang(x.p, '@' + e(tkCua(t, x.s.user_id).username) + (x.s.recalled_at ? ' · gửi lại sau khi thu hồi' : ''), { canh: lechSo.has(x.p.employee_id) ? 'Số khác bản đã lưu, máy sẽ hỏi lại riêng' : '' })).join('') : '')
                + (roi || thieu.length ? `<div class="nhomt"><b>Bỏ qua · ${roi + thieu.length}</b><br>${roi ? `${roi} người đã nhận rồi. ` : ''}${thieu.length ? `${keTen(thieu.map(x => x.p.full_name), 9)} chưa chọn tài khoản nhận.` : ''}</div>` : '')
                + (co.length ? box('g', `Gửi đúng bản đã lưu lúc ${gio(kho.get('luu ' + t).luc)}. Thu hồi được trong 24 giờ.`) : box('y', 'Chạm vào từng tên để chọn tài khoản nhận. Chọn một lần, máy nhớ cho các tháng sau.')),
            foot: () => (co.length ? btn('Thôi', 'out', '', '_dong') + btn(`Gửi ${co.length} người`, 'pri', 'gui', 'gui') : btn('Đóng', 'pri', '', '_dong')),
            on: { gui: (i, L) => { L.close(); guiLoat('app', co.map(x => x.p), thieu.map(x => x.p), t); } }
        });
    }
    function hoiEmail(t) {
        const ds = nguoiGui(t).map(x => x.p), co = ds.filter(p => p.email), thieu = ds.filter(p => !p.email);
        N.sheet({
            title: co.length ? `Gửi email cho ${co.length} người?` : 'Chưa gửi được cho ai',
            body: () => (co.length ? `<p class="p">Mỗi người nhận một email riêng, chỉ có bảng lương của mình.</p><div class="nhomt"><b>Sẽ gửi · ${co.length}</b><br>${co.map(p => e(p.full_name)).join(', ')}.</div>` : '')
                + (thieu.length ? `<div class="nhomt"><b>Bỏ qua · ${thieu.length}</b><br>${thieu.map(p => e(p.full_name)).join(', ')}: hồ sơ chưa có email.</div>` : '') + (co.length ? box('y', 'Email đã gửi thì không thu hồi được.') : ''),
            foot: () => (co.length ? btn('Thôi', 'out', '', '_dong') + btn(`Gửi ${co.length} email`, 'pri', 'thu', 'gui') : btn('Đóng', 'pri', '', '_dong')),
            on: { gui: (i, L) => { L.close(); guiLoat('thu', co, [], t); } }
        });
    }
    /** Gửi lần lượt từng người và cho thấy tới đâu. kieu: 'app' | 'thu' · thieu: người chưa có tài khoản nhận.
     *  Mỗi việc: cho = chờ tới lượt · dang · xong · hoi = số khác bản đã lưu, đợi trả lời · tk = máy chủ đòi chọn tài khoản · loi · ro = rớt mạng nên chưa rõ. */
    function guiLoat(kieu, ds, thieu, t) {
        const app = kieu === 'app', viec = ds.map(p => ({ p, tt: 'cho' })), dem = (...k) => viec.filter(v => k.includes(v.tt)).length, gCua = p => (nguoiGui(t).find(x => x.p.employee_id === p.employee_id) || { s: {} }).s;
        let chay = false, thoi = false;
        async function gui(v, dongY) {
            v.tt = 'dang'; v.cau = '';
            N.refresh();
            try {
                const r = await (app ? C.send(v.p.employee_id, ...nt(t), 0, dongY) : C.mail(v.p.employee_id, ...nt(t), dongY));
                if (r.need_confirm && !r.adjust && xemLuu(t)) { await gui(v, true); return; }
                v.r = r;
                v.tt = r.need_confirm ? 'hoi' : r.need_account ? 'tk' : 'xong';
            } catch (err) {
                v.tt = err instanceof TypeError || err instanceof SyntaxError ? 'ro' : 'loi';
                v.cau = v.tt === 'ro' ? hoaDau(D.cauLoi(err)) + ', chưa rõ đã gửi hay chưa' : err.message;
            }
            N.refresh();
        }
        /** Người nào chưa rõ thì xem lại tình trạng gửi: có phiếu rồi là đã gửi. */
        async function doiChieu() {
            if (!app) return;
            await hoi('gui ' + t, true);
            if (kho.has('gui ' + t)) viec.filter(v => v.tt === 'ro').forEach(v => { v.tt = gCua(v.p).sent_at ? 'xong' : 'cho'; });
        }
        async function chayHet() {
            chay = true; thoi = false;
            N.refresh();
            if (dem('ro')) await doiChieu();
            for (const v of viec) {
                if (thoi) break;
                if (v.tt === 'cho') await gui(v, false);
                if (v.tt === 'ro' && app) break;       // rớt mạng thì dừng, kẻo người nào cũng thành chưa rõ
                if (v.tt === 'ro' && !navigator.onLine) break;
            }
            await doiChieu();
            chay = false;
            N.refresh();
        }
        const mot = (v, dongY) => gui(v, dongY).then(() => (app ? hoi('gui ' + t, true) : null));
        const nut = (v, k) => mini({ hoi: 'Xem', tk: 'Chọn', loi: 'Gửi lại', ro: 'Gửi lại' }[v.tt], '', { do: 'viec', id: k });
        const R = { cho: () => '<small>Chờ</small>', dang: () => '<i class="quay be"></i>', xong: () => chip('Đã gửi', 'g') };
        N.open({
            title: () => (chay ? 'Đang gửi' : app ? 'Gửi lên app' : 'Gửi qua email'), done: true, live: true,
            body: () => {
                const n = dem('xong'), het = !chay && n === viec.length, han = app && !chay ? viec.filter(v => v.tt === 'xong').map(v => gCua(v.p).recall_until || '').sort()[0] : '', con = thieu.filter(p => !gCua(p).sent_at);
                return sec('', `<div class="done"><span>${chay ? '<i class="quay"></i>' : ic(het ? 'ok' : 'gui', 34)}</span><h2>${chay ? `Đã gửi ${n}/${viec.length} người` : het ? `Đã gửi cho ${n} người` : `Đã gửi ${n}/${viec.length} người`}</h2>${han ? `<small>Thu hồi được tới ${gio(han)}</small>` : ''}</div>`
                    + viec.map((v, k) => hang(v.p, app ? '@' + e((kho.has('gui ' + t) && tkCua(t, gCua(v.p).user_id) || {}).username || '…') : e(v.p.email), { r: (R[v.tt] || nut)(v, k), canh: v.tt === 'hoi' ? 'Số khác bản đã lưu, chưa gửi' : v.tt === 'tk' ? 'Chưa gửi được, chọn lại tài khoản nhận' : e(v.cau) })).join(''))
                    + (con.length ? sec(`Chưa gửi · ${con.length}`, con.map(p => hang(p, 'Chưa chọn tài khoản nhận', { r: mini('Chọn', '', { do: 'tk', id: p.employee_id, off: chay }) })).join('')) : '')
                    + `<p class="hint">${app ? 'Nhân viên nhận chuông và thông báo điện thoại. Thông báo không ghi số tiền.' : 'Email đã gửi thì không thu hồi được.'}</p>`;
            },
            foot: () => { const n = dem('cho', app ? 'ro' : ''); return foot(chay ? btn('Dừng gửi', 'red', 'x', { do: 'dung', off: thoi }) : btn('Về danh sách gửi', n ? 'out' : 'pri', '', '_dong') + (n ? btn(`Gửi nốt ${n} người`, 'pri', 'gui', 'not') : '')); },
            dirty: () => chay && { title: 'Dừng gửi?', text: `Còn ${dem('cho')} người chưa tới lượt. Người đã gửi thì giữ nguyên.`, ok: 'Dừng gửi', cancel: 'Gửi tiếp' },
            leave: () => { thoi = true; },
            on: {
                dung: (i, L) => { thoi = true; L.refresh(); }, not: () => { chayHet(); }, tk: id => { chonTk(thieu.find(p => p.employee_id === Number(id)), t); },
                viec: k => {
                    const v = viec[k];
                    if (v.tt === 'hoi') { hoiLai(v.p, t, v.r).then(ok => { if (ok) mot(v, true); }); return null; }
                    if (v.tt === 'tk') { hoi('gui ' + t, true).then(() => { if (kho.has('gui ' + t)) chonTk(v.p, t, v.r.message, () => { v.tt = 'xong'; N.refresh(); }); }); return null; }
                    return mot(v, false);
                }
            }
        });
        chayHet();
    }

    /* =================================================================
     *  XEM LƯƠNG
     * ================================================================= */
    /** Lương từng người của tháng đang chọn; có g thì là một tháng đã lưu mở từ Lịch sử. */
    function moDs(g) {
        N.open({
            title: g ? `Lương ${thN(g)}` : 'Lương từng người', live: true,
            body: () => {
                const B = bang(g), dau = g ? '' : thanh();
                if (B.cho || !B.ds.length) return dau + (B.cho || khongCoAi());
                const ds = tinhLuong(B.ds), tinh = B.luu ? '' : nhap[th] ? 'Có số vừa nhập, chưa lưu' : `Đang tính theo chấm công hiện tại<br>${!B.luc ? 'Chưa lưu' : (B.s.nguoi.length ? 'Khác bản đã lưu ' : 'Đã lưu ') + gio(B.luc)}`;
                return dau + (B.luu ? banCu(B) : '') + the(`Tổng thực lãnh · ${ds.length} người`, tongCot(ds, 'net_pay'), tinh)
                    + sec('', line('Tổng từng khoản', 'Lương, phụ cấp, KPI, BHXH của cả nhóm', goIc, { i: 'coin', do: 'khoan' }) + (g ? line('Sản lượng, thành tích', `${nf(B.tom.output_qty)} sản phẩm · ${nf(B.tom.i)} mỗi nhân viên`, goIc, { i: 'chart', do: 'sl' }) : ''))
                    + sec(`Nhân viên · ${ds.length}`, ds.map(theLuong).join('')) + chuaCoMuc(B.ds);
            },
            foot: () => {
                const B = bang(g);
                if (B.cho || !B.ds.length) return '';
                return g ? foot(btn('Tình trạng gửi', 'out', 'gui', 'gui') + btn(veThang(), 'pri', '', 'veKy')) : !SUA ? '' : foot(B.luu ? btn('Gửi cho nhân viên', 'out', 'gui', 'gui') : btn('Nhập số', 'out', 'pen', 'nhap') + btn('Gửi', 'pri', 'gui', 'gui'));
            },
            on: Object.assign({}, TH, { nguoi: id => { moNguoi(Number(id), g); }, khoan: () => { moTong(g); }, sl: () => { moSl(g); }, gui: () => { moGui(g); }, nhap: moNhap, veKy })
        });
    }

    /** Các khoản của cả nhóm: [cột, tên, 1 = dòng cộng, dấu]. */
    const KHOAN = [
        ['Lương và phụ cấp', [['base_total_r', 'Lương theo ngày công'], ['discipline_allow_j', 'Phụ cấp kỷ luật'], ['position_allow_k', 'Phụ cấp chức vụ'], ['total_allow_l', 'Tổng phụ cấp', 1]]],
        ['Thưởng KPI', [['allow_boc_hang', 'Phụ cấp bốc hàng'], ['allow_don_dep', 'Phụ cấp dọn dẹp'], ['allow_hu_hong', 'Hư hỏng, sản phẩm lỗi'], ['kpi_o', 'Thưởng KPI sản lượng'], ['violation_deduct_t', 'Trừ vi phạm nội quy', 0, '−'], ['kpi_total', 'Tổng thưởng KPI', 1]]],
        ['Tăng ca, BHXH', [['ot_total', 'Tiền tăng ca'], ['bhxh_company', 'Công ty đóng BHXH'], ['bhxh_employee', 'Nhân viên đóng BHXH'], ['total_with_bhxh', 'Tổng lương gồm BHXH', 1], ['total_after_bhxh', 'Tổng lương sau BHXH', 1]]],
        ['Ứng, thưởng khác', [['advance_amount', 'Tiền ứng tháng này'], ['other_bonus', 'Thưởng khác']]]
    ];
    /** Dòng phụ khi xem một khoản của từng người. */
    const PHU = {
        base_total_r: p => `${nf(p.total_days_h)} / ${nf(p.workdays_in_month_b)} ngày`, ot_total: p => `${nf(p.ot_hours)} giờ`, violation_deduct_t: p => `${nf(p.violation_count_t)} lần`, other_bonus: p => e(p.other_bonus_note),
        kpi_o: p => `Thâm niên ×&nbsp;${nf(p.seniority_coefficient)}${p.off_days_g > 1 ? `&nbsp;· nghỉ&nbsp;${nf(p.off_days_g)}` : ''}${p.new_product_bonus ? `&nbsp;· hàng mới ${tien(p.new_product_bonus)}` : ''}`
    };
    /** Một màn xem gắn với tháng: đang tải, trống thì khung này lo; xong(B, danh sách người có lương) vẽ phần còn lại. */
    const thanXem = (g, xong) => { const B = bang(g), dau = g ? '' : thanh(); return dau + (B.cho || (B.ds.length ? xong(B, tinhLuong(B.ds)) : khongCoAi())); };
    const chanXem = (g, xong) => { const B = bang(g); return B.cho || !B.ds.length ? '' : xong(B, tinhLuong(B.ds)); };
    const nhanLuu = B => (B.luu ? `<p class="hint">${thangChu(B.th)}, bản đã lưu ${gio(B.luc)}.</p>` : '');
    function moTong(g) {
        N.open({
            title: 'Tổng từng khoản', live: true,
            body: () => thanXem(g, (B, ds) => nhanLuu(B) + `<p class="hint">Cộng ${ds.length} người. Chạm một khoản để xem số của từng người.</p>`
                + KHOAN.map(([t, cot]) => sec(t, cot.filter(([k]) => ds.some(p => p[k] !== null)).map(([k, ten, c, dau]) => khoan(ten, tongCot(ds, k), { c: c ? 'cng' : '', dau, do: 'mot', id: k })).join(''))).join('')),
            foot: () => chanXem(g, (B, ds) => foot(btn('Về lương từng người', 'out', '', '_dong'), tong('Thực lãnh cả nhóm', tongCot(ds, 'net_pay')))),
            on: Object.assign({}, TH, { mot: k => { moKhoan(k, g); } })
        });
    }
    function moKhoan(k, g) {
        N.open({
            title: KHOAN.flatMap(x => x[1]).find(x => x[0] === k)[1], live: true,
            body: () => thanXem(g, (B, ds) => nhanLuu(B) + sec(`Từng người · ${ds.length}`, ds.map(p => hang(p, (PHU[k] || congNghi)(p), { r: `<b class="money">${tien(p[k])}</b>${goIc}`, d: 'nguoi' })).join(''))),
            foot: () => chanXem(g, (B, ds) => foot(btn('Khoản khác', 'out', '', '_dong'), tong('Cộng', tongCot(ds, k)))),
            on: Object.assign({}, TH, { nguoi: id => { moNguoi(Number(id), g); } })
        });
    }

    /** tuGui: mở từ khung gửi của chính người này nên không lặp lại nút Gửi. */
    function moNguoi(id, g, tuGui) {
        let ten = '';
        const lay1 = B => tinhLuong(B.ds).find(p => p.employee_id === id);
        const sang = (n, L) => { const ds = tinhLuong(bang(g).ds), i = ds.findIndex(p => p.employee_id === id); id = ds[(i + n + ds.length) % ds.length].employee_id; L.refresh(); L.$('main').scrollTop = 0; };
        /** Dòng chữ dưới số thực lãnh: số này là số nào, đã tới tay nhân viên chưa. */
        function tinhTrang(B) {
            const s = (nguoiGui(B.th).find(x => x.p.employee_id === id) || {}).s, khac = B.s && B.s.nguoi.some(x => x.p.employee_id === id);
            return (B.luu ? 'Bản đã lưu ' + gio(B.luc) : nhap[th] && nhap[th][id] ? 'Có số vừa nhập, chưa lưu' : !B.luc ? 'Đang tính, chưa lưu' : (khac ? 'Khác bản đã lưu ' : 'Đã lưu ') + gio(B.luc)) + (s && s.sent_at ? ` · đã gửi, ${s.viewed_at ? 'đã xem' : 'chưa xem'}` : '');
        }
        N.open({
            title: () => { const B = bang(g), p = !B.cho && lay1(B); return (ten = p ? p.full_name : ten) || 'Bảng lương'; }, live: true,
            body: () => {
                const B = bang(g);
                if (B.cho) return B.cho;
                const ds = tinhLuong(B.ds), p = lay1(B), i = ds.indexOf(p);
                if (!p) return empty('user', 'Không có trong bảng lương', `${e(ten) || 'Người này'} không có trong bảng lương ${thN(B.th)}.`);
                lay('gui ' + B.th);
                const cong = p.base_total_r + p.total_allow_l + p.flat_allow_y1 + p.kpi_o + p.ot_total + p.other_bonus, tru = p.bhxh_employee + p.violation_deduct_t + p.advance_amount;
                return (ds.length > 1 ? G.thanh(`${i + 1} / ${ds.length} · ${e(p.job_title)}`, 'Người', 'user') : '') + the(`Thực lãnh ${thN(B.th)}`, p.net_pay, tinhTrang(B))
                    + sec('', G.bon([['Ngày tính lương', nf(p.total_days_h)], ['Ngày nghỉ', nf(p.off_days_g), p.off_days_g ? 'do' : ''], ['Thưởng KPI', tien(p.kpi_o), 'money'], ['Đã ứng', tien(p.advance_amount), 'money']]))
                    + sec('Khoản được nhận', khoan('Lương theo ngày công', p.base_total_r, { phu: `${nf(p.total_days_h)} / ${nf(p.workdays_in_month_b)} ngày × ${tien(p.base_salary_a)}` }) + khoan('Phụ cấp kỷ luật', p.discipline_allow_j) + (p.position_allow_k ? khoan('Phụ cấp chức vụ', p.position_allow_k) : '')
                        + (p.allow_boc_hang === null ? khoan('Bốc hàng, dọn dẹp, hư hỏng', p.flat_allow_y1) : khoan('Phụ cấp bốc hàng', p.allow_boc_hang) + khoan('Phụ cấp dọn dẹp', p.allow_don_dep) + khoan('Hư hỏng, sản phẩm lỗi', p.allow_hu_hong))
                        + khoan('Thưởng KPI sản lượng', p.kpi_o, { phu: 'Chạm để xem cách tính', do: 'kpi' }) + (p.ot_total ? khoan('Tiền tăng ca', p.ot_total, { phu: `${nf(p.ot_hours)} giờ` }) : '') + (p.other_bonus ? khoan('Thưởng khác', p.other_bonus, { phu: e(p.other_bonus_note) }) : '') + khoan('Cộng', cong, { c: 'cng' }))
                    + sec('Khoản trừ', khoan('Nhân viên đóng BHXH', p.bhxh_employee) + (p.violation_deduct_t ? khoan('Vi phạm nội quy', p.violation_deduct_t, { phu: `${nf(p.violation_count_t)} lần` }) : '') + (p.advance_amount ? khoan('Tiền đã ứng', p.advance_amount) : '') + khoan('Trừ', tru, { c: 'cng' }))
                    + `<section class="sec lanh"><b>Thực lãnh</b><b class="money">${tien(p.net_pay)}</b></section>`
                    + sec('Chấm công', row('Ngày làm trong tháng', nf(p.workdays_in_month_b)) + row('Đi làm', nf(p.days_worked_c)) + row('Lễ, Tết', nf(p.holiday_days_d)) + row('Phép năm', nf(p.annual_leave_f)) + row('Nghỉ', nf(p.off_days_g)) + row('Tổng ngày tính lương', nf(p.total_days_h))
                        + (B.luu ? '' : `<button type="button" class="lk" data-do="ngay"><span>Xem từng ngày</span>${ic('go', 17)}</button>`))
                    + sec('BHXH', khoan('Công ty đóng', p.bhxh_company) + khoan('Tổng lương gồm BHXH', p.total_with_bhxh) + khoan('Tổng lương sau BHXH', p.total_after_bhxh))
                    + sec('Thâm niên', row('Ngày vào làm', p.hire_date ? N.ngayVN(p.hire_date) : 'Chưa ghi trong hồ sơ') + row('Số tháng làm việc', nf(p.months_worked_p)) + row('Hệ số thâm niên', nf(p.seniority_coefficient)));
            },
            foot: () => { const B = bang(g); return !SUA || tuGui || B.cho || !lay1(B) ? '' : foot((B.luu ? '' : btn('Nhập số', 'out', 'pen', 'nhap')) + btn('Gửi', B.luu ? 'out' : 'pri', 'gui', 'gui')); },
            on: {
                lai, buoc: (n, L) => sang(Number(n), L), nhap: () => { nhapMot(id); }, ngay: () => { moNgay(lay1(bang(g)), g || th); }, kpi: () => { const B = bang(g); moKpi(lay1(B), B); },
                chon: (i, L) => {
                    const B = bang(g);
                    D.chonDs({ title: 'Chọn nhân viên', ph: 'Tìm tên…', nhom: 'Nhân viên', dang: id, ds: tinhLuong(B.ds).map(p => ({ id: p.employee_id, t: p.full_name, s: `${e(p.job_title)} · <span class="money">${tien(p.net_pay)}</span>` })) }).then(m => { if (m) { id = m.id; L.refresh(); L.$('main').scrollTop = 0; } });
                },
                gui: () => {
                    const t = g || th;
                    return Promise.all([co('luu ' + t), co('gui ' + t)]).then(() => {
                        if (nguoiGui(t).some(x => x.p.employee_id === id)) moMot(id, t);
                        else N.toast(kho.get('luu ' + t).tom ? `${ten} chưa có trong bản đã lưu, hoặc không còn ở chi nhánh này.` : `${thangChu(t)} chưa lưu. Kiểm lại và lưu rồi mới gửi được.`, 'r');
                    });
                }
            }
        });
    }
    /** Những ngày khác thường trong tháng; ngày thường để trống là đủ công. */
    function moNgay(p, t) {
        const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'], CHIP = { half: ['Nửa công', 'y'], off: ['Nghỉ', 'r'], holiday: ['Lễ, Tết', 'g'], dash: ['Không tính'], x: ['Đi làm', 'y'] };
        const ds = Object.keys(p.marks || {}).filter(d => { const k = p.marks[d].mark; return k && k !== (G.laCn(d) ? 'dash' : 'x'); }).sort();
        N.sheet({
            title: p.full_name,
            body: () => `<p class="p">${thangChu(t)} · đi làm ${nf(p.days_worked_c)} / ${nf(p.workdays_in_month_b)} ngày, nghỉ ${nf(p.off_days_g)} ngày</p>`
                + (ds.map(d => { const m = p.marks[d]; return line(`${THU[new Date(d + 'T12:00:00').getDay()]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`, m.mark === 'x' ? (p.ot_hours ? `Tính theo giờ tăng ca: tháng này ${nf(p.ot_hours)} giờ` : 'Chưa điền giờ tăng ca ở Nhập số') : /^(half|off)$/.test(m.mark) ? e(m.reason) || 'Không ghi lý do' : '', chip(...CHIP[m.mark])); }).join('') || box('g', 'Không nghỉ ngày nào, đi làm đủ các ngày trong tháng.'))
                + (ds.length ? '<p class="hint">Ngày không kê ở đây là đi làm đủ công.</p>' : ''),
            foot: () => btn('Đóng', CF.canTimesheet ? 'out' : 'pri', '', '_dong') + (CF.canTimesheet ? btn('Bảng chấm công', 'pri r2', 'cal', 'cong') : ''),
            on: { cong: () => { moCong(t); } }
        });
    }
    const moCong = t => { roiTrang().then(ok => { if (ok) N.di(`?mod=payroll&controllers=payroll&action=timesheet&year=${t.slice(0, 4)}&month=${Number(t.slice(5))}`); }); };

    /** Từ bảng lương tháng 10/2026: nghỉ tới 1 ngày thì KPI giữ nguyên. PHẢI giống py_kpi_attendance_rule_v2() và openKpiExplain() của bản máy tính. */
    const luatMoi = t => t >= '2026-10';
    function moKpi(p, B) {
        const m = B.tom, i = p.kpi_i === null ? m.i : p.kpi_i, u = p.kpi_u === null ? m.u : p.kpi_u, goc = p.kpi_o_base === null ? Math.round(i * u * p.seniority_coefficient) : p.kpi_o_base, g = p.off_days_g, b = p.workdays_in_month_b, moi = luatMoi(B.th);
        const giu = moi && g <= 1, heSo = moi && laTp(p) ? b - 1 : p.days_worked_c, thuongMoi = p.new_product_bonus || 0;
        const buoc = (t, s, so) => `<div class="nl"><span class="mt"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><span class="sol">${so}</span></div>`;
        N.sheet({
            title: 'Thưởng KPI tính thế nào',
            body: () => buoc('Sản phẩm / nhân viên', `${nf(m.output_qty)} sản phẩm ÷ hệ số công ${nf(m.he_so_cong)}`, nf(i)) + buoc('× Thành tích', B.luu ? 'Mỗi sản phẩm' : `Bậc ${bacCua(i)}, mỗi sản phẩm`, tien(u))
                + buoc('× Hệ số thâm niên', `${nf(p.months_worked_p)} tháng, mỗi 6 tháng thêm 0,05`, nf(p.seniority_coefficient)) + buoc('= KPI sản lượng', '', tien(goc))
                + (giu ? buoc('Giữ nguyên', `Nghỉ ${nf(g)} ngày. Nghỉ tới 1 ngày thì không giảm`, tien(goc))
                    : buoc(`× ${nf(heSo)} / ${nf(b)} ngày`, moi ? `Nghỉ ${nf(g)} ngày. Nghỉ tới 1 ngày thì giữ nguyên, trên 1 ngày thì ${laTp(p) ? 'trưởng phòng trừ 1 ngày' : 'tính theo ngày đi làm'}` : 'Tính theo ngày đi làm', tien(p.kpi_o - thuongMoi)))
                + (thuongMoi ? buoc('+ Thưởng hàng mới', `${nf(m.new_product_qty)} sản phẩm × ${tien(thuongMoi / (m.new_product_qty || 1))}`, tien(thuongMoi)) : '')
                + `<div class="nl kqua"><span class="mt"><b>Thưởng KPI sản lượng</b></span><b class="money">${tien(p.kpi_o)}</b></div>`,
            foot: () => btn('Đóng', 'pri', '', '_dong')
        });
    }

    /* =================================================================
     *  SẢN LƯỢNG, LỊCH SỬ
     * ================================================================= */
    function moSl(g) {
        N.open({
            title: 'Sản lượng, thành tích', live: true,
            body: () => thanXem(g, B => {
                const s = B.tom, on = B.luu ? 0 : bacCua(s.i), m1 = nf(cdSo('kpi_tier1_max')), m2 = nf(cdSo('kpi_tier2_max'));
                const bac = (n, t) => `<div class="bac${n === on ? ' on' : ''}"><span>${t}</span><span><b class="money">${tien(cdSo(`kpi_tier${n}_value`))}</b>${n === on ? ' · đang&nbsp;ở&nbsp;đây' : ''}</span></div>`;
                return nhanLuu(B) + G.baSo([[nf(s.output_qty), 'Sản lượng tính lương'], [nf(s.i), 'Sản phẩm / nhân viên'], [tien(s.u), 'Thành tích, mỗi sản phẩm', 'money']])
                    + sec('Sản lượng', B.luu ? row('Tính lương', nf(s.output_qty)) + row('Trong đó hàng mới', nf(s.new_product_qty)) + row('Theo từng sản phẩm', 'Xem', { i: 'go', do: 'sp' })
                        : row('Từ nhập kho thành phẩm', nf(s.output_qty_raw), { i: 'go', do: 'sp' }) + row('Điều chỉnh', dauSo(s.output_adjustment), { i: 'go', do: 'dc' }) + row('Trong đó hàng mới', nf(s.new_product_qty), { i: 'go', do: 'spm' }))
                    + sec('Công của nhóm', row('Tổng công sản xuất', nf(s.total_congs)) + row('Ngày làm trong tháng', nf(s.b)) + row('Hệ số công', `${nf(s.total_congs)} ÷&nbsp;${nf(s.b)} =&nbsp;${nf(s.he_so_cong)}`) + row('Sản phẩm / nhân viên', `${nf(s.output_qty)} ÷&nbsp;${nf(s.he_so_cong)} =&nbsp;${nf(s.i)}`))
                    + (B.luu ? '' : sec('Bậc thành tích', bac(1, `Dưới ${m1}`) + bac(2, `${m1} đến dưới ${m2}`) + bac(3, `Từ ${m2}`), '<small>theo sản phẩm / nhân viên</small>'));
            }),
            foot: () => chanXem(g, B => (SUA && !B.luu ? foot(btn('Điều chỉnh sản lượng', 'out', 'swap', 'dc')) : '')),
            on: Object.assign({}, TH, { sp: () => { moSp('', g); }, spm: () => { moSp('1', g); }, dc: moDc })
        });
    }
    /** moi = '1': chỉ hàng mới. Số nhập kho lúc này, kể cả khi xem tháng đã lưu. */
    function moSp(moi, g) {
        const ds = () => kho.get((moi ? 'spm ' : 'sp ') + (g || th));
        N.open({
            title: 'Sản lượng theo sản phẩm', live: true,
            body: L => {
                const t = g || th, dau = g ? `<p class="hint">${thangChu(t)}, theo số nhập kho bây giờ, có thể khác lúc lưu.</p>` : thanh(), c = cho('sp ' + t, 'spm ' + t);
                if (c) return dau + c;
                const la = new Set(kho.get('spm ' + t).map(x => x.product_id)), P = paging(L, ds(), 20, 'sản phẩm'), max = Math.max(1, ...ds().map(x => x.qty));
                return dau + tabs([['', `Tất cả ${kho.get('sp ' + t).length}`], ['1', `Chỉ hàng mới ${la.size}`]], moi, 'loai')
                    + (ds().length ? sec('', P.ds.map(x => `<div class="nl"><span class="mt"><b>${e(x.product_name)}${la.has(x.product_id) ? ' ' + chip('Mới', 'g') : ''}</b><span class="cot"><i style="width:${Math.max(0, x.qty / max * 100).toFixed(1)}%"></i></span></span><span class="sol">${nf(x.qty)}</span></div>`).join('')) + P.html
                        : empty('box', moi ? 'Chưa có sản lượng hàng mới' : 'Chưa có sản lượng', `${thangChu(t)} chưa nhập kho ${moi ? 'hàng mới nào' : 'thành phẩm nào'}.`))
                    + '<p class="hint">Chưa gồm số điều chỉnh. Hàng mẫu không tính vào sản lượng.</p>';
            },
            foot: () => (ds() && ds().length ? `<div class="ft" style="padding-bottom:0"><span>Cộng ${ds().length} sản phẩm</span><b>${nf(ds().reduce((s, x) => s + x.qty, 0))}</b></div>` : ''),
            on: Object.assign({}, TH, { loai: (v, L) => { moi = v; L.page = 1; L.refresh(); } })
        });
    }
    function moLs() {
        N.open({
            title: 'Lịch sử lương', live: true,
            body: () => {
                const c = cho('thang'), ds = kho.get('thang');
                if (c || !ds.length) return c || empty('hist', 'Chưa lưu tháng nào', 'Kiểm lại và lưu ở màn đầu thì tháng đó mới có trong lịch sử.');
                return [...new Set(ds.map(x => x.th.slice(0, 4)))].map(y => sec('Năm ' + y, ds.filter(x => x.th.slice(0, 4) === y).map(x => line(thangChu(x.th), `${x.nguoi} người · lưu ${N.ngayVN(x.luc)}`, `<b class="money">${tien(x.tong)}</b>${goIc}`, { c: 'ngs', do: 'mo', id: x.th })).join(''))).join('')
                    + '<p class="hint">Chỉ có các tháng đã bấm Lưu.</p>';
            },
            on: { lai, mo: t => { moDs(t); } }
        });
    }

    /* =================================================================
     *  CÀI ĐẶT
     * ================================================================= */
    const CAI = [       // [khoá, chữ ở danh sách, kiểu, nhãn trong khung sửa]
        ['Lương cơ bản', [['base_salary.truong_phong', 'Trưởng phòng', 'tien', 'Lương cơ bản trưởng phòng'], ['base_salary.nhan_vien', 'Nhân viên', 'tien', 'Lương cơ bản nhân viên'], ['annual_leave_f', 'Phép năm mỗi tháng', 'ngay', 'Phép năm mỗi tháng']]],
        ['Phụ cấp, vi phạm', [['discipline_allowance_base', 'Kỷ luật', 'tien', 'Phụ cấp kỷ luật'], ['allow_boc_hang', 'Bốc hàng', 'tien', 'Phụ cấp bốc hàng'], ['allow_don_dep', 'Dọn dẹp', 'tien', 'Phụ cấp dọn dẹp'], ['allow_hu_hong', 'Hư hỏng, sản phẩm lỗi', 'tien', 'Phụ cấp hư hỏng, sản phẩm lỗi'], ['violation_rate', 'Trừ mỗi lần vi phạm', 'tien', 'Trừ mỗi lần vi phạm']]],
        ['Thành tích theo sản phẩm / nhân viên', [['kpi_tier1_value', 1], ['kpi_tier2_value', 2], ['kpi_tier3_value', 3], ['new_product_bonus_rate', 'Thưởng hàng mới, mỗi sản phẩm', 'tien', 'Thưởng hàng mới, mỗi sản phẩm (chỉ trưởng phòng)']]],
        ['BHXH', [['bhxh_base.truong_phong', 'Mức đóng, trưởng phòng', 'tien', 'Mức lương đóng BHXH, trưởng phòng'], ['bhxh_base.nhan_vien', 'Mức đóng, nhân viên', 'tien', 'Mức lương đóng BHXH, nhân viên'], ['bhxh_rate_company', 'Công ty đóng', 'pt', 'Tỷ lệ công ty đóng'], ['bhxh_rate_employee', 'Nhân viên đóng', 'pt', 'Tỷ lệ nhân viên đóng']]],
        ['Ghi trong email và phiếu', [['company_name', 'Tên công ty', 'chu', 'Tên công ty'], ['signer_title', 'Người ký', 'chu', 'Chức danh người ký'], ['branch_filter', 'Chi nhánh tính lương', 'cn']]]
    ];
    const bacChu = n => { const m1 = nf(cdSo('kpi_tier1_max')), m2 = nf(cdSo('kpi_tier2_max')); return `Bậc ${n}: ${n === 1 ? 'dưới ' + m1 : n === 2 ? `${m1} đến dưới ${m2}` : 'từ ' + m2}`; };
    const cdChu = (k, kieu) => ({ tien: () => tien(cdSo(k)), ngay: () => nf(cdSo(k), 4) + ' ngày', pt: () => nf(cdSo(k), 4) + '%', chu: () => e(cd(k)) || 'Chưa điền', cn: chiNhanh })[kieu]();
    function moCai() {
        N.open({
            title: 'Số tính lương', live: true,
            body: () => (SUA ? '<p class="hint">Chạm một dòng để sửa. Tháng đang tính đổi theo ngay, bản đã lưu giữ nguyên.</p>' : G.chiXem)
                + CAI.map(([t, ds]) => sec(t, ds.map(([k, chu, kieu]) => row(typeof chu === 'number' ? bacChu(chu) : chu, cdChu(k, kieu || 'tien'), Object.assign({ m: !kieu || kieu === 'tien' }, SUA ? { i: 'pen', do: 'sua', id: k } : {}))).join(''))).join(''),
            on: { sua: k => { const m = CAI.flatMap(x => x[1]).find(x => x[0] === k); if (m[2] === 'cn') doiChiNhanh(); else if (!m[2]) suaBac(m[1]); else suaCd(...m); } }
        });
    }
    /** Lưu lần lượt các số đã đổi trong mẫu M rồi tính lại lương. ma(ô) → khoá cài đặt. */
    async function luuCd(M, ma) {
        for (const o of M.doi()) { await C.saveSetting('payroll.' + ma(o), M.gt[o]); M.xong(o); }
        await hoiMoi('tinh');
    }
    const DOI_NGAY = 'Lương tháng đang tính đổi theo ngay, bản đã lưu giữ nguyên.';
    function suaCd(k, chu, kieu, nhan) {
        const laChu = kieu === 'chu';
        const M = D.mau({ o: { v: { nhan, k: laChu ? 'chu' : kieu === 'tien' ? 'tien' : 'so', ph: laChu ? 'Chưa điền' : '0', dv: { tien: '₫', ngay: 'ngày', pt: '%' }[kieu], max: laChu ? 255 : 0 } }, gt: { v: laChu ? cd(k) : cdSo(k) }, sua: true });
        N.sheet({
            title: 'Sửa cài đặt', focus: 'v', body: () => M.o('v') + box('y', laChu ? 'Dùng cho email và phiếu gửi từ bây giờ.' : DOI_NGAY),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'), input: M.gan.input, change: M.gan.change, dirty: () => M.khac('v'),
            on: {
                luu: (i, L) => {
                    if (!M.kiem(L)) return null;
                    if (kieu === 'pt' && M.gt.v > 100) { N.toast('Tỷ lệ từ 0 đến 100, ví dụ 21,5.', 'r'); return null; }
                    if (!M.khac('v')) { L.close(); return null; }
                    return luuCd(M, () => k).then(() => { L.close(); N.toast(`Đã lưu: ${nhan.toLowerCase()}.`); });
                }
            }
        });
    }
    function suaBac(n) {
        const tu = n > 1 && `kpi_tier${n - 1}_max`, den = n < 3 && `kpi_tier${n}_max`, gia = `kpi_tier${n}_value`, o = {}, ten = 'sản phẩm / nhân viên', T = kho.get('tinh ' + th) || kho.get('tinh ' + ky());
        if (tu) o[tu] = { nhan: `Từ bao nhiêu ${ten}`, k: 'so', bb: true, nhac: `Là mốc hết bậc ${n - 1}. Đổi số này thì bậc ${n - 1} đổi theo.` };
        if (den) o[den] = { nhan: tu ? 'Dưới bao nhiêu' : `Dưới bao nhiêu ${ten}`, k: 'so', bb: true, nhac: `Là mốc vào bậc ${n + 1}. Đổi số này thì bậc ${n + 1} đổi theo.` };
        o[gia] = { nhan: 'Thành tích, mỗi sản phẩm', k: 'tien', ph: '0', dv: '₫' };
        /** Tháng đang tính rơi vào bậc nào nếu lưu các số đang gõ. */
        const thu = () => { const b = T && bacCua(T.tom.i, M.gt); return T ? `Tháng đang tính có ${nf(T.tom.i)} ${ten}: bậc ${b}, mỗi sản phẩm ${tien(b === n ? M.gt[gia] : cdSo(`kpi_tier${b}_value`))}.` : ''; };
        const M = D.mau({ o, gt: Object.fromEntries(Object.keys(o).map(k => [k, cdSo(k)])), sua: true, moi: L => L.set('thu', thu()) });
        const moc = k => (k in M.gt ? M.gt[k] : cdSo(k));
        N.sheet({
            title: 'Bậc ' + n, body: () => Object.keys(o).map(M.o).join('') + `<p class="hint" data-p="thu">${thu()}</p>` + box('y', 'Thưởng KPI cả nhóm của tháng đang tính đổi theo ngay.'),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'), input: M.gan.input, change: M.gan.change, dirty: () => M.doi().length > 0,
            on: {
                luu: (i, L) => {
                    if (!M.kiem(L)) return null;
                    if (moc('kpi_tier1_max') >= moc('kpi_tier2_max')) { N.toast('Mốc hết bậc 1 phải nhỏ hơn mốc hết bậc 2.', 'r'); return null; }
                    if (!M.doi().length) { L.close(); return null; }
                    return luuCd(M, k => k).then(() => { L.close(); N.toast(`Đã lưu bậc ${n}.`); });
                }
            }
        });
    }
    function doiChiNhanh() {
        const dangO = cd('branch_filter');
        N.options({ title: 'Chi nhánh tính lương', text: 'Bảng lương và Bảng chấm công lấy nhân viên của chi nhánh này.', items: Object.keys(CN).map(id => ({ id, t: CN[id], s: id === dangO ? 'Đang dùng' : '' })) }).then(id => {
            if (!id || id === dangO) return;
            const con = Object.keys(nhap);
            N.ask({
                title: `Chuyển sang ${CN[id]}?`, text: `Bảng lương và Bảng chấm công chuyển sang nhân viên ${CN[id]}, với mọi người đang dùng hai màn này. Các tháng đã lưu giữ nguyên.`, warn: con.length ? `Số vừa nhập chưa lưu của ${con.map(thN).join(', ')} sẽ mất.` : '', ok: 'Chuyển', icon: 'swap',
                run: () => C.saveSetting('payroll.branch_filter', id)
            }).then(ok => { if (ok) { con.forEach(t => { delete nhap[t]; }); N.di(() => location.reload()); } });
        });
    }

    function moPhuCap() {
        N.open({
            title: 'Phụ cấp chức vụ', live: true,
            body: () => {
                const c = cho('tinh ' + ky(), 'pc');
                if (c) return c;
                const muc = new Map(kho.get('pc').map(x => [x.id, x])), ds = kho.get('tinh ' + ky()).ds, ngoai = kho.get('pc').filter(x => !ds.some(p => p.employee_id === x.id));
                const dongPc = (id, ten, phu) => { const m = muc.get(id), p = { employee_id: id, full_name: ten }; return hang(p, phu, { r: (m ? `<b class="money">${tien(m.muc)}</b>` : '<small>Không có</small>') + (SUA ? ic('pen', 19, 'var(--lachu)') : ''), d: SUA ? 'sua' : '' }); };
                return '<p class="hint">Cộng mỗi tháng. Nghỉ trên 1 ngày thì tính theo số ngày đi làm.</p>' + (ds.length ? sec(`Nhân viên · ${ds.length}`, ds.map(p => dongPc(p.employee_id, p.full_name, e(p.job_title || 'Chưa có chức vụ') + (p.supported ? '' : ' · chưa có mức lương'))).join('')) : khongCoAi())
                    + (ngoai.length ? sec(`Không còn tính lương ở ${chiNhanh()} · ${ngoai.length}`, ngoai.map(x => dongPc(x.id, x.ten, 'Còn ghi phụ cấp')).join('')) : '') + (SUA ? '' : G.chiXem);
            },
            on: { lai, sua: id => { suaPc(Number(id)); } }
        });
    }
    function suaPc(id) {
        const cu = kho.get('pc').find(x => x.id === id), p = nguoiCua(ky(), id), ten = p ? p.full_name : cu.ten, t = ky(), L0 = kho.get('luu ' + t);
        const M = D.mau({ o: { v: { nhan: 'Phụ cấp chức vụ mỗi tháng', k: 'tien', ph: '0', dv: '₫', nhac: 'Để trống hoặc 0 là bỏ phụ cấp.' } }, gt: { v: cu ? cu.muc : 0 }, sua: true });
        N.sheet({
            title: ten, focus: 'v', body: () => M.o('v') + box('y', `Lương ${thN(t)} đổi theo ngay.${L0 && L0.tom ? ' Tháng này đã lưu rồi thì nhớ lưu lại.' : ''}`),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'), input: M.gan.input, change: M.gan.change, dirty: () => M.khac('v'),
            on: {
                luu: (i, L) => {
                    if (!M.khac('v')) { L.close(); return null; }
                    return C.saveAllowance(id, M.gt.v).then(ds => { kho.set('pc', banPc(ds)); return hoiMoi('tinh'); }).then(() => { L.close(); N.refresh(); N.toast(M.gt.v ? `Đã lưu phụ cấp ${dong(M.gt.v)} cho ${ten}.` : `Đã bỏ phụ cấp chức vụ của ${ten}.`); });
                }
            }
        });
    }

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    function tinhHinh(B) {
        const ds = tinhLuong(B.ds), g = nguoiGui(th), roi = g.filter(x => x.s.sent_at).length;
        lay('gui ' + th);
        return the(`Tổng thực lãnh · ${ds.length} người`, tongCot(ds, 'net_pay')) + G.baSo([[ds.filter(soGo).length, 'Người có số nhập tay'], B.luc ? [B.luc.slice(11, 16), `Đã lưu ${ngayNgan(B.luc)}`, 'gr'] : ['–', 'Chưa lưu'],
            [kho.has('gui ' + th) ? `${roi}/${g.length || ds.length}` : '…', 'Đã gửi lên app', g.length && roi === g.length ? 'gr' : 'or']]);
    }
    /** Lời nhắc ở màn đầu: số chưa lưu, số khác bản đã lưu, tháng khác còn số chưa lưu. */
    function nhacViec(B) {
        const chua = tenNhap(th), khac = B.s ? B.s.nguoi.map(x => x.p.full_name) : [];
        return (chua.length ? box('y', `Số vừa nhập cho ${keTen(chua)} <b>chưa lưu.</b>`) : khac.length ? box('y', `${keTen(khac)} có số đang tính khác bản đã lưu.${SUA ? ' Lưu lại để chốt số mới.' : ''}`) : '')
            + Object.keys(nhap).filter(t => t !== th).sort().map(t => box('y', `${thangChu(t)} còn số vừa nhập cho ${keTen(tenNhap(t))} chưa lưu.`)).join('');
    }
    function khoiNhap(B) {
        const g = nguoiGui(th), chua = g.filter(x => !x.s.sent_at).length, dc = g.filter(x => x.s.sent_at && x.s.changed).length, s = B.s, a = B.tom.output_adjustment;
        const gui = menu('gui', 'Gửi cho nhân viên', [chua && `${chua} người chưa gửi`, dc && `${dc} người cần gửi lại số mới`].filter(Boolean).join(', ') || 'Lên app hoặc qua email', { c: 'cg', n: chua + dc, red: 1, do: 'gui' });
        if (B.luu) return sec('Nhập liệu', gui + menu('pen', 'Sửa lương tháng này', 'Tính lại theo chấm công, cài đặt bây giờ', { c: 'co', do: 'sua' }));
        return sec('Nhập liệu', menu('pen', 'Nhập số của tháng', 'Tăng ca, vi phạm, tiền ứng, thưởng khác', { c: 'cg', do: 'nhap' })
            + menu('swap', 'Điều chỉnh sản lượng', a ? `Đang ${a > 0 ? 'cộng thêm' : 'trừ bớt'} ${nf(Math.abs(a))} sản phẩm` : 'Bù khi số nhập kho bị lệch', { c: 'co', do: 'dc' })
            + menu('ok', 'Kiểm lại và lưu', !s ? 'Tháng này chưa lưu lần nào' : s.nguoi.length ? `${s.nguoi.length} người khác bản đã lưu` : s.chung.length ? 'Số chung của tháng khác bản đã lưu' : 'Đang khớp bản đã lưu', { c: 'co', n: s ? s.nguoi.length : 0, do: 'kiem' })
            + gui + (moLai.has(th) ? menu('lai', 'Thôi sửa, xem bản đã lưu', `Bản lưu ${gio(B.luc)}`, { do: 'thoiSua' }) : ''));
    }
    const khoiXem = B => sec('Xem', (B.ds.length ? menu('user', 'Lương từng người', `${tinhLuong(B.ds).length} người, có tổng từng khoản`, { c: 'cb', do: 'ds' })
        + menu('chart', 'Sản lượng, thành tích', `${nf(B.tom.output_qty)} sản phẩm, ${B.luu ? `mỗi sản phẩm ${tien(B.tom.u)}` : 'thành tích bậc ' + bacCua(B.tom.i)}`, { c: 'cb', do: 'sl' }) + (SUA ? '' : menu('gui', 'Tình trạng gửi', 'Ai đã nhận, đã xem', { c: 'cb', do: 'gui' })) : '')
        + menu('hist', 'Lịch sử lương', kho.has('thang') ? `${kho.get('thang').length} tháng đã lưu` : 'Các tháng đã lưu', { c: 'cb', do: 'ls' }) + (CF.canTimesheet ? menu('cal', 'Bảng chấm công', `Mở công ${thN(th)}`, { c: 'cb', do: 'cong' }) : ''));
    const khoiCai = () => sec(SUA ? 'Cài đặt' : 'Cài đặt (chỉ xem)', menu('gear', 'Số tính lương', 'Lương cơ bản, phụ cấp, KPI, BHXH', { do: 'cai' }) + menu('coin', 'Phụ cấp chức vụ', 'Cộng mỗi tháng, theo từng người', { do: 'pc' }));

    N.start({
        title: 'Bảng lương', live: true,
        body: () => {
            const B = bang('');
            lay('thang');
            return thanh() + (B.cho || (B.luu ? banCu(B) : '') + (B.ds.length ? tinhHinh(B) + nhacViec(B) + (SUA ? khoiNhap(B) : G.chiXem) : khongCoAi()) + khoiXem(B) + khoiCai());
        },
        foot: () => {
            const B = bang(''), coNhap = SUA && !B.cho && !B.luu && B.ds.length, ve = th === ky() ? '' : btn(veThang(), 'out', coNhap ? '' : 'cal', 've');
            return coNhap ? foot(ve + btn(`Nhập số tháng ${Number(th.slice(5))}`, ve ? 'pri r2' : 'pri', 'pen', 'nhap')) : ve && foot(ve);
        },
        on: Object.assign({}, TH, {
            nhap: moNhap, dc: moDc, kiem: moKiem, gui: () => { moGui(); }, ds: () => { moDs(); }, sl: () => { moSl(); }, ls: moLs, cong: () => { moCong(th); }, cai: moCai, pc: moPhuCap,
            thoiSua: () => { hoiBoSo([th]).then(ok => { if (ok) { moLai.delete(th); N.refresh(); } }); }
        })
    }, { ra: () => C.reload(), vao: () => { [...kho.keys()].forEach(k => hoi(k)); }, roi: roiTrang });       // đổi số ở bản này thì bản kia lấy lại số liệu

    D.lamMoi(() => { [...new Set([...kho.keys(), ...hong.keys()])].forEach(k => hoi(k)); }, true);
})();
