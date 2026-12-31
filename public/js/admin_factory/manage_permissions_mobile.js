/* =====================================================================
 *  PHÂN QUYỀN NGƯỜI DÙNG — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, khung trượt:              NVM       (public/js/shared/mobile_app.js)
 *    · Gọi máy chủ, đọc quyền, gộp hai bản sửa:   PM_CORE   (trong manage_permissions.php, bản máy tính dùng chung)
 *    · Danh sách người, nhóm màn, admin phó:      PM_CONFIG (cuối manage_permissions.php)
 *    · Tìm không dấu, chữ cái đầu tên, hỏi bỏ:    NVDM      (catalog_mobile.js)
 *
 *  Màn đầu → Chọn người → Quyền của một người → Các màn trong một nhóm → Mức quyền · Đặt cả nhóm
 *                                             → Tìm màn
 *                                             → Kiểm lại → Máy khác vừa đổi · Đã lưu
 *          → Quyền của từng người (chỉ xem)
 *          → Admin phó → Bổ nhiệm: chọn người → phạm vi → kiểm lại · Sửa phạm vi · Gỡ
 *          → Nhắc nhập sản lượng · Chuyển quyền admin trưởng: chọn người → hỏi lại → nhập mã → đã chuyển
 *  Admin phó mở màn này thì chỉ thấy người và nhóm màn được giao, không có ba mục cuối.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.PM_CORE, D = window.NVDM;
    if (!N || !C || !D || !window.PM_CONFIG) return;

    const { e, ic, goIc, btn, foot, sec, row, line, menu, chip, box, empty, loading } = N;
    const { tim, nguoi, chon, tron, tich } = D;

    N.icon({
        khoa: '<circle cx="8" cy="14.500" r="4.500"/><path d="M11.300 11.300L20 3M16 7l3 3M13.500 9.500l2 2"/>',
        chuong: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2.500h-15z"/><path d="M10 21h4"/>',
        haing: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19.500c.8-3.500 3.200-5.500 6.500-5.500s5.700 2 6.500 5.500"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c1.900.9 3 2.600 3.500 5"/>',
        mat: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
        thu: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7.500l8.500 6 8.500-6"/>',
        gui: '<path d="M21 3L10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>'
    });
    N.css(`.nr.sm{min-width:38px}.nr.sm b{font-size:17px;color:var(--lachu)}.dem{flex:none;font-weight:700;color:var(--mo)}.dem.c1{color:var(--lachu)}
.mq{padding-top:0;padding-bottom:0;gap:0}.ov{width:46px;flex:none;align-self:stretch;display:flex;align-items:center}.mm{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:58px;padding:9px 0}.lkn{min-height:44px;margin:-12px 0 -10px;padding:0 2px;color:var(--lachu);font-weight:700;font-size:14px;white-space:nowrap}
.hep{margin:0 0 8px 34px;padding:0 10px;border:1px solid var(--g2);border-radius:10px;background:var(--moi)}.hep .nl:last-child,.hep .gt1:last-child{border-bottom:0}.hep .kh{display:block;padding:9px 2px 10px}.nl:has(+.hep){border-bottom:0;padding-bottom:8px}.sec>.hep:last-child{border-bottom:1px solid var(--g2);margin:0 0 12px 36px}
.an{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;padding:0 4px;color:var(--chu3);font-size:13px}.an .lkn{margin:0;min-width:44px}
.xep{display:grid;gap:8px}
.gm{text-align:center;padding:26px 18px}.gm h2{margin:12px 0 4px}.gm p{color:var(--chu3);line-height:1.5;text-wrap:pretty}.vong{display:inline-flex;width:64px;height:64px;border-radius:99px;background:var(--g1);color:var(--lachu);align-items:center;justify-content:center}
.ph1{flex:none;max-width:46%;text-align:right;font-weight:600;font-size:13.5px;overflow-wrap:anywhere}.ph1.dt{font-weight:500}
.ma6{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:8px;padding:8px 0 6px}.ma6 i{height:56px;line-height:53px;border:1.5px solid var(--vien2);border-radius:10px;text-align:center;font-style:normal;font-size:24px;font-weight:800;background:var(--o)}.ma6 .c1{border-color:var(--xanh);background:var(--the)}.ma6:focus-within .ke{border-color:var(--xanh);box-shadow:0 0 0 1px var(--xanh)}.ma6.hong i{border-color:var(--r2);background:var(--r1)}
.ma6 input{position:absolute;inset:0;width:100%;height:100%;border:0;padding:0;background:none;color:transparent;caret-color:transparent;font-size:16px;text-align:center}.ma6 input::selection{background:none}
.demma{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:48px;font-weight:600}.demma>span{display:inline-flex;align-items:center;gap:6px}.demma .lkn{margin:0}.demma .lkn:disabled{opacity:.5}.sec>.hint{padding:11px 2px 8px}`);

    /* =================================================================
     *  SỐ LIỆU
     *  S      = PM_CONFIG: { me, users: [{ id, name, username, role, status, class_id, count }], groups, classes, deputies, remind }
     *  NHOM   = nhóm màn theo thứ tự menu: { ma: nhãn trong dữ liệu, ten: tên hiện ra, man: [màn…] }
     *  MAN    = id → màn { id, label, key, view_only: có mức Chỉ xem, edit_today, delete_today, nhom }
     *  Quyền của một người = { id màn: mức }, cách viết mức xem PM_CORE.toLevels.
     * ================================================================= */
    let S, NHOM, MAN;
    const ME = window.PM_CONFIG.me;
    /** Menu viết HOA cả chữ ("DỮ LIỆU NHÀ MÁY"): đổi về chữ thường cho dễ đọc, giữ chữ viết tắt. */
    const tenNhom = t => (t === 'TIỆN ÍCH HEADER' ? 'Tiện ích trên đầu trang' : t !== t.toUpperCase() ? t
        : t.split(' ').map((c, i) => (/^(QL|VSATTP|NVL|NCC|KHSX)$/.test(c) ? c : i ? c.toLowerCase() : c[0] + c.slice(1).toLowerCase())).join(' '));
    /** Tên màn có chữ viết tắt: thêm chữ đầy đủ vào chỗ tìm, để gõ "kế hoạch" cũng ra "KHSX dự kiến". */
    const DU = { KHSX: 'kế hoạch sản xuất', BC: 'báo cáo', QL: 'quản lý', DL: 'dữ liệu', NVL: 'nguyên vật liệu', NCC: 'nhà cung cấp' };
    function nap(moi) {
        S = moi;
        MAN = new Map();
        NHOM = S.groups.map(g => {
            const n = { ma: g.label, ten: tenNhom(g.menu), man: g.views };
            n.man.forEach(v => { v.nhom = n; v.label = v.label.replace(/ \(trên header\)$/, ''); v.tim = v.label.replace(/[A-Z]{2,}/g, t => (DU[t] ? t + ' ' + DU[t] : t)) + ' ' + n.ten; MAN.set(v.id, v); });
            return n;
        });
    }
    nap(window.PM_CONFIG);

    const laAdmin = p => p.role === 'admin', daRoi = p => /^(left|inactive|blocked)$/.test(p.status);
    const nguoiCua = id => S.users.find(p => p.id === Number(id)), phoCua = p => S.deputies.find(d => d.user_id === p.id);
    const tenLop = id => { const c = S.classes.find(x => x.id === id); return c ? e(c.name) : ''; };
    const phu = p => '@' + e(p.username) + (tenLop(p.class_id) ? ' · ' + tenLop(p.class_id) : '');
    const khopNguoi = (k, p) => k.co(p.name + ' ' + p.username);

    const dem = q => Object.keys(q).length, trong = (n, q) => n.man.filter(v => q[v.id]);
    const chuMuc = (v, m) => {
        if (!m) return 'Chưa cấp';
        const s = m.indexOf('s') > 0, d = m.indexOf('d') > 0;
        return (!v.view_only ? 'Được dùng' : m[0] === 'S' ? 'Xem và sửa' : 'Chỉ xem' + (s && d ? ', sửa và xóa trong ngày' : s ? ', sửa trong ngày' : d ? ', xóa trong ngày' : '')) + (m.indexOf('+') > 0 ? ' · Database' : '');
    };
    /** Quyền máy chủ trả về, chỉ giữ các màn đang bày. Màn không chia mức thì coi là dùng được hết, giống bản máy tính. */
    const docQuyen = r => { const q = C.toLevels(r), kq = {}; MAN.forEach(v => { const m = q[v.id]; if (m) kq[v.id] = v.view_only ? m : 'S' + (m.indexOf('+') > 0 ? '+' : ''); }); return kq; };
    /** Các màn khác nhau giữa hai bản quyền: { them, bo, doi: [màn…], n }. */
    function soSanh(cu, moi) {
        const r = { them: [], bo: [], doi: [] };
        MAN.forEach(v => { const a = cu[v.id], b = moi[v.id]; if (a !== b) r[!a ? 'them' : !b ? 'bo' : 'doi'].push(v); });
        r.n = r.them.length + r.bo.length + r.doi.length;
        return r;
    }

    /* ---------- Mảnh dùng lại ---------- */
    const dong = (p, b, s, r, o) => line(b, s, r, o).replace('<span class="mt">', () => nguoi(p.name) + '<span class="mt">');
    const soMan = n => `<span class="nr sm"><b${n ? '' : ' class="or"'}>${n}</b><small>màn</small></span>`;
    const dangDung = (p, q) => dong(p, `Đang dùng ${dem(q)} màn${ME.admin ? '' : ' trong phạm vi của bạn'}`, phu(p));
    const luaChon = (on, t, s, id) => `<button type="button" class="nl" role="radio" aria-checked="${on ? 'true' : 'false'}" data-do="dat" data-id="${id}">${tron(on)}<span class="mt"><b>${t}</b><small>${s}</small></span></button>`;
    const oTim = nhan => ({ ph: 'Tìm tên, tài khoản', wait: 0, input: (v, L) => { nhan(v); L.refresh(); } });
    const khongCo = kw => empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`);
    const bang = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

    /* =================================================================
     *  CHỌN NGƯỜI
     * ================================================================= */
    /** mo(p): mở quyền của người vừa chọn, để sửa hoặc chỉ để xem. */
    function chonNguoi(mo) {
        let kw = '', hien = false;
        N.open({
            title: 'Chọn người', live: true, chonDe: mo,
            search: oTim(v => { kw = v; }),
            body: () => {
                const k = tim(kw), an = S.users.filter(p => daRoi(p) && khopNguoi(k, p)), ds = S.users.filter(p => (hien || !daRoi(p)) && khopNguoi(k, p)), chua = p => !laAdmin(p) && !p.count;
                const ghi = p => {
                    const d = phoCua(p);
                    return [p.id === ME.id && 'tài khoản của bạn', d && (d.status === 'accepted' ? 'admin phó' : 'đang mời làm admin phó'), { pending: 'chờ kích hoạt', inactive: 'ngưng hoạt động', left: 'đã rời', blocked: 'đã khóa' }[p.status]].filter(Boolean).map(t => ' · ' + t).join('');
                };
                const khoi = (t, ds) => (ds.length ? sec(`${t} · ${ds.length}`, ds.map(p => dong(p, k.to(p.name), '@' + k.to(p.username) + ghi(p), (laAdmin(p) ? chip('Admin trưởng', 'g') : soMan(p.count)) + goIc, { do: 'mo', id: p.id })).join('')) : '');
                const co = ds.filter(p => !chua(p));
                return (khoi('Chưa cấp màn nào', ds.filter(chua)) + S.classes.map(c => khoi(e(c.name), co.filter(p => p.class_id === c.id))).join('') + khoi('Chưa xếp nhóm', co.filter(p => !tenLop(p.class_id))) || (an.length ? '' : kw ? khongCo(kw) : empty('user', 'Chưa có ai trong phạm vi của bạn')))
                    + (an.length ? `<div class="an"><span>${hien ? 'Đang hiện cả' : 'Đang ẩn'} ${an.length} tài khoản đã rời hoặc ngưng hoạt động</span><button type="button" class="lkn" data-do="hien">${hien ? 'Ẩn' : 'Hiện'}</button></div>` : '');
            },
            on: { mo: id => mo(nguoiCua(id)), hien: (id, L) => { hien = !hien; L.refresh(); } }
        });
    }

    /* =================================================================
     *  QUYỀN CỦA MỘT NGƯỜI
     *  P = { p, cu: bản trên máy chủ (null = chưa tải xong), q: bản đang sửa, dau: dấu của bản trên máy chủ, gửi lại lúc lưu để biết máy khác có vừa đổi không }
     * ================================================================= */
    function moPhien(p) {
        const P = { p, cu: null, q: null, dau: '', loi: '' };
        P.dat = r => { P.cu = docQuyen(r); P.q = Object.assign({}, P.cu); P.dau = r.sig; p.count = dem(P.cu); };
        P.tai = () => { P.loi = ''; C.views(p.id).then(P.dat).catch(err => { P.loi = D.cauLoi(err); }).then(N.refresh); N.refresh(); };
        P.khac = () => soSanh(P.cu, P.q);
        P.cho = () => (P.cu ? '' : P.loi ? empty('warn', 'Chưa tải được quyền', e(P.loi[0].toUpperCase() + P.loi.slice(1)) + '.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>` : loading('Đang tải quyền…'));
        return P;
    }
    let dangSua = null;
    // Tải lại trang, đóng thẻ: khung không hỏi được, nhờ trình duyệt hỏi
    window.addEventListener('beforeunload', ev => { if (dangSua && dangSua.cu && dangSua.khac().n) ev.preventDefault(); });

    const bangDoi = k => `<div class="lop2">${[['Cấp thêm', k.them], ['Bỏ', k.bo], ['Đổi mức', k.doi]].map(([t, ds]) => (ds.length ? `<div><span>${t}</span><span>${ds.length} màn</span></div>` : '')).join('')}</div>`;
    const chanSua = (P, nut) => { const n = P.khac().n; return foot((nut || '') + btn('Kiểm lại', 'pri', 'ok', { do: 'kiem', off: !n }), `<div class="ft2${n ? ' or' : ''}">${n ? `<b>Đã đổi ${n} chỗ</b>, chưa lưu` : 'Chưa đổi gì'}</div>`); };
    const viecSua = P => ({
        kiem: () => kiemLai(P),
        muc: id => khungMuc(P, MAN.get(Number(id))),
        cap: id => { if (P.q[id]) delete P.q[id]; else P.q[id] = P.cu[id] || 'S'; N.refresh(); }        // lỡ bỏ rồi cấp lại: trở về đúng mức cũ
    });

    function suaQuyen(p, xong) {
        if (laAdmin(p)) { xemAdmin(p); return; }
        if (p.id === ME.id) { xemQuyen(p); return; }
        const P = moPhien(p);
        const dongNhom = n => {
            const co = trong(n, P.q), d = n.man.filter(v => P.q[v.id] !== P.cu[v.id]).length, ten = co.map(v => e(v.label));
            return line(e(n.ten), ten.length > 4 ? `${ten.slice(0, 3).join(', ')} và ${ten.length - 3} màn khác` : ten.join(', '), `<span class="dem${co.length ? ' c1' : ''}">${co.length}/${n.man.length}</span>${goIc}`,
                { do: 'nhom', id: NHOM.indexOf(n), them: d ? `<span class="gd">${chip('Đã đổi ' + d, 'y')}</span>` : '' });
        };
        dangSua = P;
        P.man = N.open({
            title: p.name, live: true,
            search: { ph: `Tìm trong ${MAN.size} màn`, go: 'tim' },
            body: () => {
                if (!P.cu) return P.cho();
                const pho = phoCua(p), co = NHOM.filter(n => trong(n, P.q).length || trong(n, P.cu).length), chua = NHOM.filter(n => co.indexOf(n) < 0), khoi = (t, ds) => (ds.length ? sec(`${t} · ${ds.length} nhóm`, ds.map(dongNhom).join('')) : '');
                return sec('', dangDung(p, P.q) + (pho ? line(pho.status === 'accepted' ? 'Đang là admin phó' : 'Đang mời làm admin phó', `${pho.status === 'accepted' ? 'Vào được Phân quyền và Quản lý người dùng. ' : ''}Phạm vi: ${chuPhamVi(pho)}.`, goIc, { i: 'haing', do: 'pho' }) : ''))
                    + (p.status === 'pending' ? box('y', 'Tài khoản chưa kích hoạt. Cấp trước được, quyền có tác dụng từ lúc kích hoạt ở Quản lý người dùng.') : '')
                    + khoi('Đang dùng', co) + khoi('Chưa cấp', chua);
            },
            foot: () => (P.cu ? chanSua(P) : ''),
            dirty: () => { const k = P.cu && P.khac(); return !!k && k.n > 0 && { hoi: () => D.hoiBo({ title: `Bỏ ${k.n} chỗ đã đổi?`, text: `Quyền của ${e(p.name)} chưa lưu. Rời màn này thì mất chỗ vừa đổi.`, html: bangDoi(k) }) }; },
            leave: () => { dangSua = null; if (xong) xong(); },
            on: Object.assign(viecSua(P), { lai: P.tai, tim: noi => timMan(P, noi === 'noi'), nhom: i => moNhom(P, NHOM[i]), pho: () => suaPho(phoCua(p)) })
        });
        P.tai();
    }

    /** Dòng một màn: ô vuông để cấp hoặc bỏ, phần còn lại mở khung chọn mức. k: đang tìm thì tô chỗ khớp và ghi thêm tên nhóm. */
    function dongMan(P, v, k) {
        const a = P.cu[v.id], b = P.q[v.id];
        return `<div class="nl mq${a === b ? '' : ' moi'}"><button type="button" class="ov" role="checkbox" aria-checked="${b ? 'true' : 'false'}" aria-label="Cấp màn ${e(v.label)}" data-do="cap" data-id="${v.id}"><span class="tick${b ? ' on' : ''}">${ic('ok', 16)}</span></button>`
            + `<button type="button" class="mm" data-do="muc" data-id="${v.id}"><span class="mt"><b>${k ? k.to(v.label) : e(v.label)}</b><small>${k ? k.to(v.nhom.ten) + ' · ' : ''}${chuMuc(v, b)}</small>${a === b ? '' : `<small class="or">Trước: ${chuMuc(v, a)}</small>`}</span>${goIc}</button></div>`;
    }
    function moNhom(P, n) {
        N.open({
            title: n.ten, live: true,
            body: () => sec('', dong(P.p, e(P.p.name), phu(P.p), soMan(dem(P.q)))) + '<p class="hint">Chạm ô vuông để cấp hoặc bỏ. Chạm tên màn để chọn mức.</p>'
                + sec(`${trong(n, P.q).length} trong ${n.man.length} màn`, n.man.map(v => dongMan(P, v)).join(''), n.man.length > 1 ? '<button type="button" class="lkn" data-do="ca">Đặt cả nhóm</button>' : ''),
            foot: () => chanSua(P, btn('Nhóm khác', 'out', '', '_dong')),
            on: Object.assign(viecSua(P), { ca: () => khungNhom(P, n) })
        });
    }
    function timMan(P, noi) {
        let kw = '';
        N.open({
            title: P.p.name, live: true,
            search: { ph: 'Tìm màn', focus: true, noi, wait: 0, input: (v, L) => { kw = v; L.refresh(); } },
            body: () => {
                const k = tim(kw), ds = [...MAN.values()].filter(v => k.co(v.tim));
                return (ds.length ? sec(kw ? `${ds.length} màn khớp` : `Tất cả · ${ds.length} màn`, ds.map(v => dongMan(P, v, k)).join('')) : khongCo(kw)) + '<p class="hint">Tìm trong tên màn và tên nhóm, gõ có dấu hay không dấu đều được.</p>';
            },
            foot: () => chanSua(P, btn('Xóa tìm', 'out', 'x', { do: '_xoatim', off: !kw })),
            on: viecSua(P)
        });
    }

    /* ---------- Mức quyền ---------- */
    const TRONG_NGAY = {        // màn → [sửa trong ngày là gì, xóa trong ngày là gì]
        'purchase_photos/purchase_photos': ['Tạo phiếu mới, sửa phiếu lập hôm nay', 'Xóa phiếu lập hôm nay'],
        'inventory_management/dashboard': ['Nhập và sửa số của hôm nay', '']
    };
    const GHI_CHU = {
        'admin_factory/manage_user_list': 'Màn này chỉ admin trưởng và admin phó mở được. Cấp cho người khác họ cũng không vào được.',
        'payroll/my_payslip': 'Không cần cấp tay: gửi bảng lương lên app thì máy tự cấp cho người nhận.'
    };
    function khungMuc(P, v) {
        // Cửa hẹp trong ngày và Database: nhớ trong lúc khung mở, lỡ chạm mức khác rồi chạm lại thì không mất
        const dau = P.q[v.id] || P.cu[v.id] || '', ngay = TRONG_NGAY[v.key] || ['Thêm và sửa số của hôm nay', 'Xóa số của hôm nay'];
        let hep = ['s', 'd'].filter(c => dau.indexOf(c) > 0), db = dau.indexOf('+') > 0;
        const dat = m => { if (m) P.q[v.id] = m + (m === 'X' ? hep.join('') : '') + (db ? '+' : ''); else delete P.q[v.id]; };
        N.sheet({
            title: v.label,
            body: () => {
                const m = P.q[v.id] || '';
                const cua = m[0] === 'X' && (v.edit_today || v.delete_today) ? `<div class="hep">${v.edit_today ? N.tick('s', hep.indexOf('s') >= 0, 'Cho sửa trong ngày', ngay[0]) : ''}${v.delete_today ? N.tick('d', hep.indexOf('d') >= 0, 'Cho xóa trong ngày', ngay[1]) : ''}<small class="kh">Qua ngày là khóa, chỉ còn xem.</small></div>` : '';
                return `<p class="hint">${e(P.p.name)} · nhóm ${e(v.nhom.ten)}</p>`
                    + (v.view_only ? luaChon(m[0] === 'S', 'Xem và sửa', 'Thêm, sửa, xóa ở mọi ngày', 'S') + luaChon(m[0] === 'X', 'Chỉ xem', 'Không thêm, sửa, xóa', 'X') + cua : luaChon(!!m, 'Được dùng', 'Màn này chưa chia mức Chỉ xem: cấp là dùng được hết', 'S'))
                    + luaChon(!m, 'Không cấp', 'Màn này không hiện trong menu', '')
                    + (m ? N.tick('+', db, 'Xem bảng dữ liệu (Database)', 'Hiện nút Database của màn này trên máy tính') : N.tick('+', false, 'Xem bảng dữ liệu (Database)', 'Phải cấp màn này trước').replace('class="nl"', 'class="nl dis" disabled'))
                    + (GHI_CHU[v.key] ? box('y', GHI_CHU[v.key]) : '');
            },
            foot: () => btn('Xong', 'pri', 'ok', '_dong'),
            on: { dat: (m, L) => { dat(m); L.refresh(); } },
            change: (ten, x, L) => {
                if (ten === '+') db = x.checked; else hep = ['s', 'd'].filter(c => (c === ten ? x.checked : hep.indexOf(c) >= 0));
                dat(P.q[v.id][0]);
                L.refresh();
            },
            leave: () => N.refresh()
        });
    }
    function khungNhom(P, n) {
        const co = trong(n, P.q).length, k = n.man.length, chiXem = n.man.filter(v => v.view_only), khong = n.man.filter(v => !v.view_only).map(v => e(v.label)), dangXem = n.man.filter(v => (P.q[v.id] || '')[0] === 'X').length;
        let m = 'S';
        N.sheet({
            title: 'Đặt cả nhóm ' + n.ten,
            body: () => `<p class="hint">${e(P.p.name)} · ${k} màn trong nhóm</p>`
                + luaChon(m === 'S', chiXem.length ? `Cấp cả ${k} màn, xem và sửa` : `Cấp cả ${k} màn`, dangXem ? `${dangXem} màn đang chỉ xem cũng thành xem và sửa` : chiXem.length ? 'Thêm, sửa, xóa ở mọi ngày' : 'Nhóm này chưa chia mức Chỉ xem: cấp là dùng được hết', 'S')
                + (chiXem.length ? luaChon(m === 'X', `Cấp cả ${k} màn, chỉ xem`, khong.length ? `${chiXem.length} màn chỉ xem. ${khong.length > 4 ? khong.slice(0, 3).join(', ') + ` và ${khong.length - 3} màn khác` : khong.join(', ')} chưa chia mức này nên dùng được hết` : 'Không thêm, sửa, xóa', 'X') : '')
                + (co ? luaChon(m === '', 'Bỏ cả nhóm', `Bỏ ${co} màn đang cấp`, '') : '')
                + '<p class="hint">Chưa lưu ngay. Bạn vẫn chỉnh lại được từng màn.</p>',
            foot: () => btn('Không đổi', 'out', '', '_dong') + btn('Đặt', 'pri', 'ok', 'lam'),
            on: {
                dat: (id, L) => { m = id; L.refresh(); },
                lam: (id, L) => {
                    n.man.forEach(v => { const cu = P.q[v.id] || ''; if (m) P.q[v.id] = (v.view_only ? m : 'S') + (cu.indexOf('+') > 0 ? '+' : ''); else delete P.q[v.id]; });
                    L.close();
                }
            },
            leave: () => N.refresh()
        });
    }

    /* ---------- Kiểm lại, lưu ---------- */
    const dongDoi = (v, cu, moi) => (cu && moi ? line(e(v.label), e(v.nhom.ten), '', { them: `<span class="cmo"><s>${chuMuc(v, cu)}</s>${ic('dich', 17, 'var(--mo)')}<b>${chuMuc(v, moi)}</b></span>` })
        : line(e(v.label), e(v.nhom.ten), moi ? `<span class="ph1">${chuMuc(v, moi)}</span>` : '<span class="ph1 dt">Hết dùng được</span>'));
    const khoiDoi = (cu, moi) => {
        const k = soSanh(cu, moi), khoi = (t, ds, i) => (ds.length ? sec(`${t} · ${ds.length}`, ds.map(v => dongDoi(v, cu[v.id], moi[v.id])).join(''), i) : '');
        return khoi('Cấp thêm', k.them, ic('plus', 20, 'var(--lachu)')) + khoi('Bỏ', k.bo, ic('minus', 20, 'var(--dochu)')) + khoi('Đổi mức', k.doi, ic('swap', 20, 'var(--cam)'));
    };
    function kiemLai(P) {
        const p = P.p;
        const L = N.open({
            title: 'Kiểm lại', live: true,
            body: () => `<section class="sec sum"><small>${e(p.name)} sẽ dùng được</small><b class="big">${dem(P.q)} màn</b><small>hiện giờ ${dem(P.cu)} màn${ME.admin ? '' : ', tính trong phạm vi của bạn'}</small></section>` + khoiDoi(P.cu, P.q)
                + (dem(P.q) ? '' : box('y', `<b>${e(p.name)} không còn dùng được màn nào${ME.admin ? '' : ' trong phạm vi của bạn'}.</b> Đăng nhập vẫn được nhưng không thấy màn nào trong menu.`))
                + box('g', 'Lưu là áp dụng ngay, người này không cần đăng nhập lại.' + (ME.admin ? '' : ' Admin trưởng nhận chuông báo.')),
            foot: () => foot(btn('Sửa tiếp', 'out', 'pen', '_dong') + btn('Lưu', 'pri', 'ok', { do: 'luu', off: !P.khac().n })),
            on: {
                luu: async () => {
                    const k = P.khac(), r = await C.save(p.id, C.toLists(P.q), P.dau);
                    if (r.changed) { mayKhac(P, r, L); return; }
                    p.count = dem(P.q);
                    P.man.close();              // màn quyền và mọi lớp nằm trên nó
                    daLuu(p, k);
                }
            }
        });
    }
    /** Trong lúc sửa, quyền người này đã được lưu ở máy khác. r: bản máy khác vừa lưu. Chưa ghi gì, cho chọn gộp hay bỏ. */
    function mayKhac(P, r, LKiem) {
        const kia = docQuyen(r), g = C.merge(P.cu, P.q, kia), n = P.khac().n, trung = g.clash.map(id => MAN.get(Number(id))).filter(Boolean);
        N.sheet({
            title: 'Máy khác vừa đổi quyền',
            body: () => `<p class="p">Trong lúc bạn sửa, quyền của ${e(P.p.name)} đã được lưu ở máy khác. Chỗ bạn đổi <b>chưa lưu</b>.</p>`
                + (soSanh(P.cu, kia).n ? `<p class="hint">Máy khác đã đổi:</p><div class="xep">${khoiDoi(P.cu, kia)}</div>` : '')
                + `<p class="hint">Bạn đổi ${n} chỗ, ${trung.length ? `trùng ${trung.length} chỗ: ${trung.map(v => e(v.label)).join(', ')}. Gộp lại thì chỗ trùng lấy theo bạn.` : 'không trùng chỗ nào. Gộp lại thì giữ được cả hai.'}</p>`,
            foot: () => btn('Bỏ của tôi', 'red', '', 'bo') + btn('Gộp cả hai', 'pri', 'ok', 'gop'),
            on: {
                bo: (id, L) => { P.dat(r); L.close(); LKiem.close(); N.refresh(); N.toast('Đã lấy bản máy khác vừa lưu. Chỗ bạn đổi đã bỏ.'); },
                gop: (id, L) => {
                    P.dat(r);
                    MAN.forEach(v => { if (g.levels[v.id]) P.q[v.id] = g.levels[v.id]; else delete P.q[v.id]; });
                    L.close();
                    if (!P.khac().n) LKiem.close();
                    N.refresh();
                    N.toast(P.khac().n ? 'Đã gộp. Xem lại rồi bấm Lưu.' : 'Máy khác đã đổi đúng như bạn, không còn gì để lưu.');
                }
            }
        });
    }
    function daLuu(p, k) {
        const con = S.users.filter(x => !laAdmin(x) && !daRoi(x) && !x.count).length;
        N.open({
            title: 'Đã lưu', done: true,
            body: () => sec('', `<div class="done"><span>${ic('ok', 34)}</span><h2>Đã lưu quyền của ${e(p.name)}</h2><small>Đang dùng được ${p.count} màn</small></div>` + [['Cấp thêm', k.them], ['Bỏ', k.bo], ['Đổi mức', k.doi]].map(([t, ds]) => (ds.length ? row(t, ds.length + ' màn') : '')).join(''))
                + sec('', menu('mat', 'Xem quyền vừa lưu', `${p.count} màn của ${e(p.name)}`, { c: 'cb', do: 'xem' }) + menu('khoa', 'Phân quyền người khác', con ? `Còn ${con} người chưa cấp màn nào` : 'Ai cũng đã được cấp màn', { c: 'cg', do: 'khac' })),
            foot: () => foot(btn('Về màn đầu', 'pri', 'home', 've')),
            leave: () => N.refresh(),               // các màn nằm dưới vẽ lại theo quyền vừa lưu
            on: {
                // Lớp ngay dưới là màn chọn người, hoặc màn xem quyền của chính người này: về đúng lớp đó thay vì mở chồng thêm
                xem: (id, L) => { const duoi = N.layers[N.layers.indexOf(L) - 1]; L.close(); if (duoi.o.xemCua !== p.id) xemQuyen(p); },
                khac: (id, L) => { if (N.layers[N.layers.indexOf(L) - 1].o.chonDe === suaQuyen) L.close(); else { N.root(); chonNguoi(suaQuyen); } },
                ve: () => { N.root(); }
            }
        });
    }

    /* ---------- Chỉ xem ---------- */
    function xemQuyen(p) {
        if (laAdmin(p)) { xemAdmin(p); return; }
        const P = moPhien(p), toi = p.id === ME.id;
        N.open({
            title: p.name, live: true, xemCua: p.id,
            body: () => P.cho() || sec('', dangDung(p, P.cu)) + (toi ? box('y', 'Bạn chỉ xem, không tự đổi quyền của mình. Cần thêm màn nào thì nhờ admin trưởng.') : '')
                + (NHOM.map(n => { const ds = trong(n, P.cu); return ds.length ? sec(e(n.ten), ds.map(v => line(e(v.label), chuMuc(v, P.cu[v.id]))).join(''), `<small>${ds.length}/${n.man.length}</small>`) : ''; }).join('') || empty('khoa', 'Chưa cấp màn nào', 'Người này đăng nhập được nhưng không thấy màn nào trong menu.')),
            foot: () => foot(btn(toi ? 'Chọn người khác' : 'Người khác', 'out', '', '_dong') + (toi ? '' : btn('Sửa quyền', 'pri', 'pen', 'sua'))),
            on: { lai: P.tai, sua: () => suaQuyen(p, P.tai) }
        });
        P.tai();
    }
    function xemAdmin(p) {
        N.open({
            title: p.name,
            body: () => `<section class="sec gm"><span class="vong">${ic('lock', 30)}</span><h2>Admin trưởng dùng được mọi màn</h2><p>Không cần cấp từng màn, nên ở đây không có gì để sửa.</p></section>`
                + (p.id === ME.id ? sec('', menu('swap', 'Chuyển quyền admin trưởng', 'Giao vai này cho người khác', { c: 'co', do: 'chuyen' })) : ''),
            foot: () => foot(btn('Chọn người khác', 'out', '', '_dong')),
            on: { chuyen: () => moChuyen() }
        });
    }

    /* =================================================================
     *  ADMIN PHÓ
     *  Một phạm vi = { groups: Set nhãn nhóm màn, classes: Set id nhóm người }
     * ================================================================= */
    const phamVi = d => ({ groups: new Set(NHOM.filter(n => d.groups.indexOf(n.ma) >= 0).map(n => n.ma)), classes: new Set(S.classes.filter(c => d.class_ids.indexOf(c.id) >= 0).map(c => c.id)) });
    const chuPhamVi = d => { const v = phamVi(d); return `${v.groups.size} nhóm màn, quản lý nhóm ${S.classes.filter(c => v.classes.has(c.id)).map(c => e(c.name)).join(', ') || 'chưa rõ'}`; };
    const soNguoi = id => S.users.filter(p => p.class_id === id && !daRoi(p)).length;
    const soManCua = v => NHOM.filter(n => v.groups.has(n.ma)).reduce((t, n) => t + n.man.length, 0);
    const chipPho = d => (d.status === 'accepted' ? chip('Đã nhận', 'g') : chip('Chờ nhận', 'y'));
    const duPhamVi = v => { if (v.groups.size && v.classes.size) return true; N.toast(v.classes.size ? 'Chọn ít nhất một nhóm màn.' : 'Chọn ít nhất một nhóm người.', 'r'); return false; };
    const oPhamVi = v => (S.classes.length ? sec(`Nhóm người được quản lý · ${v.classes.size}/${S.classes.length}`, S.classes.map(c => tich('c' + c.id, v.classes.has(c.id), e(c.name), '', soNguoi(c.id) + ' người')).join(''))
        : box('y', 'Chưa có nhóm người nào. Đặt nhóm cho từng người ở màn Quản lý người dùng rồi quay lại đây.'))
        + sec(`Nhóm màn được phân quyền · ${v.groups.size}/${NHOM.length}`, NHOM.map((n, i) => tich('g' + i, v.groups.has(n.ma), e(n.ten), '', n.man.length + ' màn')).join(''));
    const doiPhamVi = v => (ten, x) => {
        const i = Number(ten.slice(1)), tap = ten[0] === 'c' ? v.classes : v.groups, k = ten[0] === 'c' ? i : NHOM[i].ma;
        if (x.checked) tap.add(k); else tap.delete(k);
        N.refresh();
    };
    /** Máy chủ vừa lưu phạm vi v cho các người này: sửa luôn danh sách đang giữ. */
    function ghiPho(kq, v) {
        kq.forEach(r => {
            S.deputies = S.deputies.filter(d => d.user_id !== r.user_id).concat({ user_id: r.user_id, status: r.status, groups: [...v.groups], class_ids: [...v.classes] });
        });
    }

    function moPho() {
        N.open({
            title: 'Admin phó', live: true,
            body: () => {
                const khoi = (t, tt) => { const ds = S.deputies.filter(d => (d.status === 'accepted') === tt && nguoiCua(d.user_id)); return ds.length ? sec(`${t} · ${ds.length}`, ds.map(d => { const p = nguoiCua(d.user_id); return dong(p, e(p.name), chuPhamVi(d), chipPho(d) + goIc, { do: 'sua', id: p.id }); }).join('')) : ''; };
                return box('g', 'Admin phó phân quyền giúp bạn, chỉ trong nhóm màn và nhóm người bạn giao. Mỗi lần họ lưu, bạn nhận chuông.')
                    + (khoi('Đang làm', true) + khoi('Đã mời', false) || empty('haing', 'Chưa có admin phó'));
            },
            foot: () => foot(btn('Bổ nhiệm thêm người', 'pri', 'plus', 'them')),
            on: { sua: id => suaPho(phoCua(nguoiCua(id))), them: () => boNhiem() }
        });
    }

    /** Danh sách tích nhiều người. da: Set id đang chọn · khoa(p): người không chọn được, trả HTML nhãn ghi lý do. */
    function chonNhieu(o) {
        let kw = '';
        return N.open({
            title: o.title, live: true, dirty: o.dirty, leave: o.leave,
            search: oTim(v => { kw = v; }),
            body: () => {
                const k = tim(kw), ds = o.ds.filter(p => khopNguoi(k, p));
                return ds.length ? sec(`${kw ? 'Tìm thấy' : 'Tất cả'} · ${ds.length}`, ds.map(p => {
                    const khoa = o.khoa && o.khoa(p), on = o.da.has(p.id), ruot = dong(p, k.to(p.name), '@' + k.to(p.username) + (tenLop(p.class_id) ? ' · ' + tenLop(p.class_id) : ''), khoa || '', khoa ? { c: 'dis' } : { do: 'tich', id: p.id });
                    return khoa ? ruot : ruot.replace('class="nl"', `class="nl" role="checkbox" aria-checked="${on ? 'true' : 'false'}"`).replace('<span class="av"', () => `<span class="tick${on ? ' on' : ''}">${ic('ok', 16)}</span><span class="av"`);
                }).join('')) : khongCo(kw);
            },
            foot: () => foot(btn(o.nut, 'pri', o.i, { do: 'xong', off: !o.da.size && !o.trong }), `<div class="ft2">${o.da.size ? `Đã chọn ${o.da.size} người: ${o.ds.filter(p => o.da.has(p.id)).map(p => e(p.name)).join(', ')}` : 'Chưa chọn ai'}</div>`),
            on: { tich: id => { const k = Number(id); if (!o.da.delete(k)) o.da.add(k); N.refresh(); }, xong: (id, L) => o.xong(L) }
        });
    }
    function boNhiem() {
        const da = new Set(), v = { groups: new Set(), classes: new Set() }, ds = S.users.filter(p => !laAdmin(p) && !daRoi(p)).sort((a, b) => !!phoCua(a) - !!phoCua(b)), duocMoi = () => ds.filter(p => da.has(p.id));
        const LChon = chonNhieu({
            title: 'Chọn người', ds, da, nut: 'Chọn phạm vi',
            khoa: p => { const d = phoCua(p); return d ? chip(d.status === 'accepted' ? 'Admin phó' : 'Chờ nhận') : ''; },
            dirty: () => da.size > 0 && { title: 'Bỏ lời mời đang soạn?', text: `Bạn đã chọn ${da.size} người, chưa gửi lời mời.`, ok: 'Bỏ' },
            xong: () => chonPhamVi()
        });
        function chonPhamVi() {
            N.open({
                title: 'Phạm vi được giao', live: true,
                body: () => (da.size > 1 ? `<p class="hint">${da.size} người chung một phạm vi. Muốn khác nhau thì bổ nhiệm từng người.</p>` : '') + oPhamVi(v),
                foot: () => foot(btn('Kiểm lại', 'pri', 'ok', 'kiem'), `<div class="ft2">${da.size} người · ${v.classes.size} nhóm người · ${v.groups.size} nhóm màn</div>`),
                change: doiPhamVi(v),
                on: { kiem: () => { if (duPhamVi(v)) kiemMoi(); } }
            });
        }
        function kiemMoi() {
            N.open({
                title: 'Kiểm lại',
                body: () => sec(`Người được mời · ${da.size}`, duocMoi().map(p => dong(p, e(p.name), phu(p))).join(''))
                    + sec(`Được phân quyền cho ${v.classes.size} nhóm người`, S.classes.filter(c => v.classes.has(c.id)).map(c => row(e(c.name), soNguoi(c.id) + ' người')).join(''))
                    + sec(`Trong ${v.groups.size} nhóm màn`, NHOM.filter(n => v.groups.has(n.ma)).map(n => row(e(n.ten), n.man.length + ' màn')).join(''))
                    + box('g', 'Mỗi người nhận một lời mời ở chuông thông báo. Bấm <b>Nhận</b> thì mới phân quyền được. Từ chối thì bạn nhận chuông báo.'),
                foot: () => foot(btn('Sửa', 'out', 'pen', '_dong') + btn('Gửi lời mời', 'pri r2', 'gui', 'gui')),
                on: {
                    gui: async () => {
                        const r = await C.appoint([...da], [...v.groups], [...v.classes]);
                        ghiPho(r.results, v);
                        LChon.close();
                        N.refresh();
                        N.toast(`Đã gửi lời mời cho ${duocMoi().map(p => p.name).join(', ')}.`);
                    }
                }
            });
        }
    }
    function suaPho(d) {
        const p = nguoiCua(d.user_id), cu = phamVi(d), v = phamVi(d), khac = () => !bang(cu.groups, v.groups) || !bang(cu.classes, v.classes);
        const L = N.open({
            title: 'Phạm vi của admin phó', live: true,
            body: () => sec('', dong(p, e(p.name), phu(p), chipPho(d))) + (d.status === 'accepted' ? '' : box('y', 'Người này chưa bấm Nhận ở chuông thông báo nên chưa phân quyền được.')) + oPhamVi(v),
            foot: () => foot(btn('Gỡ', 'red', 'bin', 'go') + btn('Lưu phạm vi', 'pri r2', 'ok', { do: 'luu', off: !khac() }), `<div class="ft2">${v.classes.size} nhóm người · ${v.groups.size} nhóm màn, gồm ${soManCua(v)} màn</div>`),
            change: doiPhamVi(v),
            dirty: () => khac() && { title: 'Bỏ chỗ vừa đổi?', text: `Phạm vi mới của ${e(p.name)} chưa lưu.`, ok: 'Bỏ' },
            on: {
                luu: async () => {
                    if (!duPhamVi(v)) return;
                    const r = await C.appoint([p.id], [...v.groups], [...v.classes]);
                    ghiPho(r.results, v);
                    L.close();
                    N.refresh();
                    N.toast(`Đã lưu phạm vi của ${p.name}.`);
                },
                go: () => {
                    N.ask({
                        title: `Gỡ admin phó của ${p.name}?`, ok: 'Gỡ', kind: 'dan', icon: 'bin', cancel: 'Không gỡ', run: () => C.dismiss(p.id),
                        html: `<ul class="gach"><li>${d.status === 'accepted' ? 'Người này không phân quyền được cho ai nữa.' : 'Lời mời bị hủy, bấm Nhận cũng không được nữa.'}</li><li>Các quyền đã cấp cho người khác giữ nguyên.</li><li>Muốn làm lại thì phải mời lại từ đầu.</li></ul>`
                    }).then(ok => {
                        if (!ok) return;
                        S.deputies = S.deputies.filter(x => x.user_id !== p.id);
                        L.close();
                        N.refresh();
                        N.toast(`Đã gỡ admin phó của ${p.name}.`);
                    });
                }
            }
        });
    }

    /* =================================================================
     *  NHẮC NHẬP SẢN LƯỢNG
     * ================================================================= */
    const chuNhac = r => (r.on ? `Đang bật, ${r.time}${r.skip_sunday ? ', trừ chủ nhật' : ', mọi ngày'}` : 'Đang tắt');
    function moNhac() {
        let f = null, dau = '', loi = '', d = null, M = null;
        const chup = () => JSON.stringify([f, M.gt.cau]);
        const tai = () => {
            loi = '';
            C.reminder().then(r => {
                const c = r.config || { is_active: 0, remind_time: '17:00', skip_sunday: 1, notify_bell: 1, notify_chat: 0, chat_recipient_type: 'users' };
                d = r;
                f = {
                    bat: Number(c.is_active) === 1, gio: String(c.remind_time).slice(0, 5), cn: Number(c.skip_sunday) === 1, chuong: Number(c.notify_bell) === 1, chat: Number(c.notify_chat) === 1,
                    loai: c.chat_recipient_type, ng: (JSON.parse(c.chat_recipient_user_ids || '[]') || []).map(Number).filter(id => r.users.some(u => u.id === id)), nhom: Number(c.chat_recipient_conversation_id) || 0
                };
                M = D.mau({ o: { cau: { nhan: 'Câu nhắc', k: 'chu', max: 480, ph: 'Để trống thì dùng câu có sẵn', nhac: 'Sau câu này, máy tự ghi tên hàng thiếu và hàng thừa.' } }, gt: { cau: c.message || '' } });
                dau = chup();
            }).catch(err => { loi = D.cauLoi(err); }).then(N.refresh);
            N.refresh();
        };
        const tenNguoi = id => { const u = d.users.find(x => x.id === id); return u ? e(u.name) : ''; };
        const chuNhom = () => { const g = d.groups.find(x => x.id === f.nhom); return g ? `${e(g.name)}, ${g.member_count} người` : f.nhom ? 'Nhóm chat bạn không tham gia' : '<span class="or">Chưa chọn</span>'; };
        const L = N.open({
            title: 'Nhắc nhập sản lượng', live: true,
            body: () => {
                if (!f) return loi ? empty('warn', 'Chưa tải được cài đặt', e(loi[0].toUpperCase() + loi.slice(1)) + '.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>` : loading();
                return box('g', 'Đến giờ, máy so hàng đã nhập sản lượng với <b>Kế hoạch sản xuất hằng ngày</b>. Khớp thì thôi. Lệch thì nhắc, nêu rõ hàng thiếu, hàng thừa. Mỗi ngày một lần.')
                    + sec('', N.tick('bat', f.bat, 'Bật nhắc', 'Tắt thì không nhắc ai') + row('Sản lượng hôm nay', d.has_today ? 'Đã có người nhập' : 'Chưa ai nhập')
                        + `<label class="row gio"><span class="l">Giờ nhắc</span><span class="v">${f.gio}</span>${ic('clock', 19, 'var(--lachu)')}<input type="time" data-f="gio" value="${f.gio}" aria-label="Giờ nhắc"></label>`
                        + N.tick('cn', f.cn, 'Không nhắc chủ nhật', 'Các ngày khác vẫn nhắc'))
                    + sec('Nhắc bằng cách nào', N.tick('chuong', f.chuong, 'Đẩy chuông cho admin', 'Hiện ở chuông thông báo') + N.tick('chat', f.chat, 'Nhắn vào chat', 'Tài khoản hệ thống nhắn')
                        + (f.chat ? `<div class="hep">${chon([['users', 'Từng người'], ['group', 'Nhóm chat']], f.loai, 'loai')}${f.loai === 'group' ? line('Nhóm chat nhận', chuNhom(), goIc, { do: 'nhom', c: 'gt1' }) : line('Người nhận', f.ng.map(tenNguoi).join(', ') || '<span class="or">Chưa chọn ai</span>', goIc, { do: 'ng', c: 'gt1' })}</div>` : ''))
                    + sec('', M.o('cau'));
            },
            foot: () => (f ? foot(btn('Lưu', 'pri', 'ok', { do: 'luu', off: chup() === dau })) : ''),
            input: (ten, x) => { if (ten === 'cau') { M.gan.input(ten, x, L); N.refresh(); } },
            change: (ten, x) => {
                if (ten === 'cau') { M.gan.change(ten, x, L); return; }
                if (ten === 'gio') { if (/^\d\d:\d\d/.test(x.value)) f.gio = x.value.slice(0, 5); } else f[ten] = x.checked;
                N.refresh();
            },
            dirty: () => !!f && chup() !== dau && { title: 'Bỏ chỗ vừa đổi?', text: 'Cài đặt nhắc chưa lưu.', ok: 'Bỏ' },
            on: {
                lai: tai, loai: id => { f.loai = id; N.refresh(); },
                ng: () => {
                    const da = new Set(f.ng), nguoiNhan = d.users.map(u => nguoiCua(u.id) || { id: u.id, name: u.name, username: '…', class_id: 0 });
                    chonNhieu({
                        title: 'Người nhận lời nhắc', ds: nguoiNhan.sort((a, b) => da.has(b.id) - da.has(a.id)), da, nut: 'Xong', i: 'ok', trong: true,
                        dirty: () => !bang(da, new Set(f.ng)) && { title: 'Bỏ chỗ vừa chọn?', text: 'Người nhận vừa chọn chưa được giữ lại.', ok: 'Bỏ', cancel: 'Chọn tiếp' },
                        xong: LNguoi => { f.ng = [...da]; LNguoi.close(); N.refresh(); }
                    });
                },
                nhom: () => {
                    if (!d.groups.length) { N.toast('Bạn chưa tham gia nhóm chat nào.'); return; }
                    N.options({ title: 'Nhóm chat nhận lời nhắc', text: 'Chỉ hiện nhóm chat bạn đang tham gia.', items: d.groups.map(g => ({ id: g.id, t: e(g.name), s: g.member_count + ' người', r: g.id === f.nhom ? 'Đang chọn' : '' })) })
                        .then(id => { if (id) { f.nhom = id; N.refresh(); } });
                },
                luu: async () => {
                    const thieu = !f.chuong && !f.chat ? 'Chọn ít nhất một cách nhắc: đẩy chuông hoặc nhắn vào chat.' : f.chat && f.loai === 'group' && !f.nhom ? 'Chưa chọn nhóm chat nhận lời nhắc.' : f.chat && f.loai !== 'group' && !f.ng.length ? 'Chưa chọn người nhận lời nhắc.' : '';
                    if (thieu) { N.toast(thieu, 'r'); return; }
                    await C.saveReminder({
                        is_active: f.bat ? 1 : '', remind_time: f.gio, skip_sunday: f.cn ? 1 : '', notify_bell: f.chuong ? 1 : '', notify_chat: f.chat ? 1 : '',
                        chat_recipient_type: f.loai, chat_recipient_user_ids: JSON.stringify(f.ng), chat_recipient_conversation_id: f.nhom, message: M.gt.cau
                    });
                    S.remind = { on: f.bat, time: f.gio, skip_sunday: f.cn };
                    L.close();
                    N.refresh();
                    N.toast(f.bat ? `Đã lưu. Nhắc lúc ${f.gio} mỗi ngày${f.cn ? ', trừ chủ nhật' : ''}.` : 'Đã lưu. Đang tắt nhắc.');
                }
            }
        });
        tai();
    }

    /* =================================================================
     *  CHUYỂN QUYỀN ADMIN TRƯỞNG
     * ================================================================= */
    function moChuyen() {
        let kw = '', ai = 0;
        const toi = nguoiCua(ME.id), ds = S.users.filter(p => p.status === 'active' && !laAdmin(p));
        N.open({
            title: 'Chuyển quyền admin trưởng', live: true,
            search: oTim(v => { kw = v; }),
            body: () => {
                const k = tim(kw), hop = ds.filter(p => khopNguoi(k, p));
                return (ME.email ? '' : box('r', '<b>Tài khoản của bạn chưa có email</b> nên không nhận được mã xác nhận. Thêm email rồi hãy chuyển quyền.'))
                    + sec('Admin trưởng hiện tại', dong(toi, e(toi.name), '@' + e(toi.username), chip('Bạn', 'g')))
                    + (hop.length ? sec(`Admin trưởng mới · ${hop.length} tài khoản`, hop.map(p => dong(p, k.to(p.name), '@' + k.to(p.username) + (tenLop(p.class_id) ? ' · ' + tenLop(p.class_id) : ''), '', { do: 'chon', id: p.id }).replace('class="nl"', `class="nl" role="radio" aria-checked="${p.id === ai ? 'true' : 'false'}"`).replace('<span class="av"', () => tron(p.id === ai) + '<span class="av"')).join(''))
                        : kw ? khongCo(kw) : empty('user', 'Chưa có tài khoản nào khác đang hoạt động'));
            },
            foot: () => foot(btn('Tiếp', 'pri', '', { do: 'tiep', off: !ai || !ME.email }), ai ? `<div class="ft2">Đang chọn: <b>${e(nguoiCua(ai).name)}</b></div>` : ''),
            on: {
                chon: (id, L) => { ai = Number(id); L.refresh(); },
                tiep: () => {
                    const p = nguoiCua(ai);
                    let r = null;
                    N.ask({
                        title: `Chuyển quyền cho ${p.name}?`, ok: 'Gửi mã', kind: 'red', icon: 'thu', cancel: 'Không chuyển', run: () => C.sendCode(p.id).then(x => { r = x; }),
                        html: box('r', '<b>Bạn không tự lấy lại được.</b> Chỉ admin trưởng mới chuyển trả lại cho bạn.')
                            + `<ul class="gach"><li>Bạn thành người dùng thường ngay khi chuyển xong.</li><li>${toi.count ? `Bạn chỉ còn vào được ${toi.count} màn đã cấp riêng cho bạn từ trước. Cần thêm thì nhờ admin mới cấp.` : 'Tài khoản của bạn chưa được cấp riêng màn nào, nên sẽ không vào được màn nào cho tới khi admin mới cấp.'}</li></ul>`
                            + line('Mã xác nhận gửi tới', `${e(ME.email)}, dùng trong 60 giây`, '', { i: 'thu' })
                    }).then(ok => { if (ok) nhapMa(p, r); });
                }
            }
        });
    }
    function nhapMa(p, r) {
        let ma = '', loi = '', het = 0;          // het: lúc mã hết hạn, 0 = đã hết
        const con = () => Math.ceil((het - Date.now()) / 1000);
        const moi = x => { het = Date.now() + x.expires_in * 1000; ma = ''; loi = ''; };
        const oMa = () => [0, 1, 2, 3, 4, 5].map(i => `<i class="${ma[i] ? 'c1' : i === ma.length ? 'ke' : ''}">${ma[i] || ''}</i>`).join('');
        moi(r);
        const L = N.open({
            title: 'Nhập mã xác nhận', x: true, focus: 'ma',
            body: () => sec('', `<p class="hint">Mã 6 ký tự đã gửi tới <b>${e(r.masked)}</b>. Nhập mã để chuyển quyền admin trưởng cho <b>${e(p.name)}</b>.</p>`
                + `<label class="ma6${het && !loi ? '' : ' hong'}"><span data-p="ma" style="display:contents">${oMa()}</span>${het ? `<input data-f="ma" data-k="MA" value="${ma}" inputmode="text" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Mã xác nhận 6 ký tự">` : ''}</label>`
                + `<div class="demma"><span class="${het ? '' : 'dt'}">${ic('clock', 18, het ? 'var(--lachu)' : 'var(--dochu)')}<span data-p="con">${het ? `Còn ${con()} giây` : 'Mã đã hết hạn'}</span></span>${het ? '<button type="button" class="lkn" disabled>Gửi lại mã</button>' : ''}</div>`)
                + (loi ? box('r', e(loi)) : het ? '' : box('r', 'Quá 60 giây nên mã không dùng được nữa. Quyền chưa chuyển, bạn vẫn là admin trưởng.')),
            foot: () => foot(btn('Hủy', 'out', '', '_dong') + (het ? btn('Chuyển quyền', 'dan r2', 'swap', 'chuyen') : btn('Gửi lại mã', 'pri r2', 'thu', 'lai'))),
            input: (ten, x) => {
                if (x.value.length > 6) x.value = x.value.slice(0, 6);
                ma = x.value;
                L.set('ma', oMa());
            },
            leave: () => clearInterval(nhip),
            on: {
                lai: () => C.sendCode(p.id).then(x => { moi(x); L.refresh(); L.$('[data-f="ma"]').focus(); N.toast('Đã gửi mã mới.'); }),
                chuyen: async () => {
                    if (ma.length < 6) { N.toast('Nhập đủ 6 ký tự.', 'r'); return; }
                    let x;
                    try { x = await C.transfer(ma); } catch (err) {
                        if (err instanceof TypeError || err instanceof SyntaxError) throw err;          // mất mạng: giữ mã đã gõ để bấm lại
                        loi = err.message; ma = ''; L.refresh();
                        const o = L.$('[data-f="ma"]');
                        if (o) { o.value = ''; o.focus(); }
                        return;
                    }
                    daChuyen(p, x);
                }
            }
        });
        const nhip = setInterval(() => {
            if (!het) return;
            if (con() > 0) { L.set('con', `Còn ${con()} giây`); return; }
            het = 0; ma = ''; loi = '';
            L.refresh();
        }, 500);
    }
    /** Từ đây tài khoản này không còn là admin: đóng kiểu nào cũng về Trang chủ, không để lại trang này trong lịch sử. */
    function daChuyen(p, r) {
        const toi = nguoiCua(ME.id);
        let di = false;
        const ve = () => { if (!di) { di = true; N.di(r.redirect, true); } };
        N.open({
            title: 'Đã chuyển quyền', done: true,
            body: () => sec('', `<div class="done"><span>${ic('ok', 34)}</span><h2>${e(p.name)} là admin trưởng</h2><small>Bạn không còn là admin.</small></div>`)
                + sec('', line(`Đã báo cho ${e(p.name)}`, r.email_sent ? 'Chuông trong app và email' : 'Chuông trong app. Email chưa gửi được, bạn nhắn giúp.', '', { i: 'chuong' })
                    + line('Tài khoản của bạn', toi.count ? `Còn vào được ${toi.count} màn đã cấp riêng. Cần thêm thì nhờ admin mới cấp.` : 'Cần màn nào thì nhờ admin mới cấp', '', { i: 'khoa' })),
            foot: () => foot(btn('Về trang chủ', 'pri', 'home', 've')),
            on: { ve }, leave: ve
        });
    }

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    N.start({
        title: 'Phân quyền người dùng', live: true,
        body: () => {
            const ds = S.users.filter(p => !daRoi(p)), chua = ds.filter(p => !laAdmin(p) && !p.count).length, lam = S.deputies.filter(d => d.status === 'accepted').length, moi = S.deputies.length - lam;
            const cap = ME.admin ? `${ds.length} tài khoản, ${chua ? chua + ' người chưa cấp màn nào' : 'ai cũng đã được cấp màn'}` : `${ds.length} người, ${MAN.size} màn trong phạm vi`;
            const xem = sec('Xem', menu('mat', 'Quyền của từng người', 'Ai đang dùng được màn nào', { c: 'cb', do: 'xem' })), nhapLieu = r => sec('Nhập liệu', menu('khoa', 'Phân quyền cho một người', cap, { c: 'cg', n: chua, red: true, do: 'cap' }) + r);
            if (!ME.admin) {
                return sec('Phạm vi được giao', row('Nhóm người', S.classes.map(c => e(c.name)).join(', ') || 'Chưa có') + row('Nhóm màn', NHOM.map(n => e(n.ten)).join(', ') || 'Chưa có')) + nhapLieu('') + xem
                    + box('g', 'Bạn là <b>admin phó</b>. Mỗi lần bạn lưu, admin trưởng nhận chuông. Quyền ngoài phạm vi của bạn giữ nguyên.');
            }
            return nhapLieu(menu('haing', 'Admin phó', S.deputies.length ? [lam && lam + ' người đang làm', moi && moi + ' người chờ nhận'].filter(Boolean).join(', ') : 'Chưa có ai. Nhờ người phân quyền giúp bạn', { c: 'cg', do: 'pho' })) + xem
                + sec('Cài đặt', menu('chuong', 'Nhắc nhập sản lượng', chuNhac(S.remind), { c: 'co', do: 'nhac' }) + menu('swap', 'Chuyển quyền admin trưởng', 'Xác nhận bằng mã gửi qua email', { c: 'co', do: 'chuyen' }));
        },
        on: { cap: () => chonNguoi(suaQuyen), xem: () => chonNguoi(xemQuyen), pho: () => moPho(), nhac: () => moNhac(), chuyen: () => moChuyen() }
    });
    D.lamMoi(() => { C.overview().then(r => { nap(r); N.refresh(); }, () => { /* mất mạng: giữ số đang có */ }); });
})();
