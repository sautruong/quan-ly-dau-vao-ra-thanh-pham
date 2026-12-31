/* =====================================================================
 *  NHẬP GIÁ VỐN SẢN XUẤT — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, lịch, khung trượt: NVM   (public/js/shared/mobile_app.js)
 *    · Mọi phép tính và mọi lần ghi:       IP_CORE (investment_products.js) — đúng những hàm bản máy tính đang dùng.
 *  Số đổi ở IP_CORE thì document phát 'ip:changed' và màn tự vẽ lại.
 *
 *  Màn đầu → Sản phẩm trong ngày → Một sản phẩm → (nguyên liệu · chi phí sản xuất · bao bì khách)
 *                                → Kiểm lại trước khi ghi → Kết quả
 *          → Lịch sử giá vốn → Phiếu đã ghi → Sửa phiếu
 *          → Ghi giá vốn tự động (quản trị)
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.IP_CORE;
    if (!N || !C) return;

    const D = window.INVENTORY_DATA || {};
    const { e, nf, tien, pt, so, ngayVN, homNay, ic, goIc, btn, mini, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, fld, field, step, tick, paging } = N;
    const suaDuoc = D.canEdit !== false;      // chỉ có quyền xem thì ẩn hết nút ghi
    const LICH_SU_TOI_DA = 100;               // máy chủ chỉ trả chừng này phiếu gần nhất

    /* ---------- Chữ và số ---------- */
    const THU = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const thu = k => { const p = k.split('-').map(Number); return THU[new Date(p[0], p[1] - 1, p[2]).getDay()]; };
    const dm = k => k.slice(8, 10) + '/' + k.slice(5, 7);                       // '2026-12-29' → '29/12'
    const sl = n => nf(n, n !== 0 && Math.abs(n) < 0.01 ? 6 : 3);
    const goi = n => sl(n) + ' gói';
    const dv = u => (u ? ' ' + e(u) : '');
    const ten = m => e(m.name || m.material_name) + (m.unit ? ` (${e(m.unit)})` : '');
    const noi = ds => (ds.length < 2 ? ds.join('') : ds.slice(0, -1).join(', ') + ' và ' + ds[ds.length - 1]);
    const loi = p => (p.price > 0 && p.cost > 0 ? (p.value - p.cost) / p.cost : null);
    // Ngưỡng y như chấm màu bản máy tính: dưới 15% đỏ · dưới 25% vàng · trên 100% xanh.
    function bien(p) {
        const k = loi(p);
        if (k === null) return '';
        if (k < 0) return chip('Lỗ ' + pt(-k), 'r');
        if (k < 0.15) return chip('Lãi thấp ' + pt(k), 'r');
        if (k < 0.25) return chip('Lãi vừa ' + pt(k), 'y');
        return k > 1 ? chip('Lãi cao ' + pt(k), 'g') : '';
    }
    /** Kết quả { ok, message } của IP_CORE: hỏng thì báo đỏ. Trả về ok. */
    const bao = r => { if (r && !r.ok && r.message) N.toast(r.message, 'r'); return !!(r && r.ok); };

    /* ---------- Phiếu trong lịch sử ---------- */
    const ngayCua = b => String(b.created_at || b.group_key).slice(0, 10);
    const gioCua = b => String(b.created_at || b.group_key).slice(11, 16);
    const daGhi = () => C.history().filter(b => !b.needs_investment);
    /** Ngày đã có sản lượng mà chưa ghi giá vốn: mỗi ngày một mục (bấm vào là làm cả ngày), mới nhất trước.
     *  bu = ngày đó đã ghi giá vốn một phần, chỉ còn thiếu vài sản phẩm. */
    function conThieu() {
        const theo = new Map(), coPhieu = new Set(daGhi().map(ngayCua));
        C.history().filter(b => b.needs_investment).forEach(b => {
            const k = ngayCua(b), c = theo.get(k);
            if (!c) { theo.set(k, Object.assign({}, b, { items: (b.items || []).slice(), bu: b.is_supplement || coPhieu.has(k) })); return; }
            (b.items || []).forEach(i => { if (!c.items.some(x => x.product_id === i.product_id)) c.items.push(i); });
        });
        return [...theo.values()].sort((a, b) => (ngayCua(a) < ngayCua(b) ? 1 : -1));
    }
    const tenHang = i => i.product_name || '#' + i.product_id;
    /** "A, B" hoặc "A và 4 sản phẩm khác"; đang tìm thì món khớp đứng trước. */
    function gonTen(b, kw) {
        const ds = (b.items || []).map(tenHang), k = N.norm(kw);
        if (k) ds.sort((x, y) => (N.norm(y).indexOf(k) >= 0) - (N.norm(x).indexOf(k) >= 0));
        return e(ds.length > 2 ? `${ds[0]} và ${ds.length - 1} sản phẩm khác` : ds.join(', '));
    }

    /* ---------- Danh sách đang soạn ---------- */
    let tai = '';              // '' đã nạp xong · 'dang' đang nạp · 'loi' nạp hỏng
    let daSua = false;         // có chỗ vừa sửa mà chưa ghi: nạp lại danh sách là mất
    let napLuc = Date.now();   // lúc nạp danh sách gần nhất; 0 = lần mở tới phải nạp lại
    let hom = { ngay: homNay(), n: (D.items || []).length };   // hôm nay có bao nhiêu sản phẩm đã nhập sản lượng

    /** Nạp sản phẩm của một ngày. v = 'YYYY-MM-DDTHH:MM:SS' là ngày giờ ghi. */
    function nap(v) {
        C.setDateTime(v);
        tai = 'dang';
        daSua = false;
        N.refresh();
        return C.reload().then(ds => {
            if (C.date() !== v.slice(0, 10)) return;
            tai = '';
            napLuc = Date.now();
            if (C.date() === homNay()) hom = { ngay: homNay(), n: ds.length };
        }, err => { tai = 'loi'; N.fail(err); }).then(N.refresh);
    }
    /** Chờ máy chủ trả hết giá vốn đang tính. */
    const choTinh = () => new Promise(xong => {
        const xem = () => { if (C.waiting()) return; document.removeEventListener('ip:changed', xem); xong(); };
        document.addEventListener('ip:changed', xem);
        xem();
    });
    const boPhanDangSoan = () => (!daSua ? Promise.resolve(true) : N.ask({
        title: 'Bỏ phần đang soạn?', text: `Ngày ${ngayVN(C.date())} có chỗ vừa sửa mà chưa ghi giá vốn. Mở ngày hoặc phiếu khác thì những chỗ đó mất.`,
        ok: 'Bỏ, mở cái khác', kind: 'dan', cancel: 'Thôi'
    }));

    /** Mở màn "Sản phẩm trong ngày". v bỏ trống = hôm nay, giờ hiện tại. */
    async function moNgay(v) {
        const moi = v || C.now();
        const dungLai = C.date() === moi.slice(0, 10) && tai === '' && (daSua || (!v && Date.now() - napLuc < 120000));
        if (!dungLai) {
            if (!await boPhanDangSoan()) return;
            nap(moi);
        }
        N.open(manNgay);
    }
    const moThieu = b => moNgay(String(b.created_at).replace(' ', 'T'));

    async function chonNgay(value, time) {
        const r = await N.pickDate({
            title: 'Chọn ngày giờ ghi', value, time, max: homNay(), dots: conThieu().map(ngayCua), note: 'Ngày đã có sản lượng nhưng chưa ghi giá vốn',
            quick: [['Hôm nay', homNay()], ['Hôm qua', homNay(-1)], ['Hôm kia', homNay(-2)]], ok: k => 'Chọn ' + dm(k)
        });
        return r && `${r.date}T${r.time}:${C.now().slice(17)}`;
    }

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    const manDau = {
        title: 'Nhập giá vốn sản xuất',
        live: true,
        body: () => {
            const nay = homNay(), ds = conThieu(), homNayThieu = ds.find(b => ngayCua(b) === nay), cu = ds.filter(b => ngayCua(b) !== nay);
            const nhieu = C.history().length >= LICH_SU_TOI_DA;
            const phuHomNay = hom.ngay !== nay ? 'Bấm để xem sản lượng hôm nay' : !hom.n ? 'Chưa có sản lượng'
                : homNayThieu ? `${hom.n} sản phẩm đã có sản lượng` : `${hom.n} sản phẩm, đã ghi đủ giá vốn`;
            return sec('Nhập liệu',
                menu('coin', suaDuoc ? 'Ghi giá vốn hôm nay' : 'Giá vốn hôm nay', `${dm(nay)} · ${phuHomNay}`, { do: 'homnay', n: homNayThieu ? homNayThieu.items.length : 0, red: 1, c: 'cg' })
                + menu('clock', 'Ngày còn thiếu giá vốn', cu.length ? 'Đã nhập sản lượng, chưa ghi giá vốn' : 'Không thiếu ngày nào', { do: 'thieu', n: cu.length, red: 1, c: 'co' })
                + menu('cal', 'Chọn ngày khác', suaDuoc ? 'Mở lịch, ghi bù ngày cũ' : 'Mở lịch, xem ngày cũ', { do: 'ngay' }))
                + sec('Xem', searchIn('Tìm sản phẩm đã ghi…', 'tim')
                    + menu('hist', 'Lịch sử giá vốn', suaDuoc ? 'Xem, sửa, xóa phiếu đã ghi' : 'Xem phiếu đã ghi', { do: 'lichsu', n: daGhi().length + (nhieu ? '+' : ''), c: 'cb' }))
                + (D.isAdmin ? sec('Cài đặt', menu('gear', 'Ghi giá vốn tự động', `${D.autoCost ? 'Đang bật' : 'Đang tắt'} · chỉ quản trị thấy mục này`, { do: 'caidat' })) : '')
                + (suaDuoc ? '' : box('g', 'Bạn có quyền xem màn này, chưa có quyền ghi hoặc sửa.'));
        },
        foot: () => foot(btn(suaDuoc ? 'Ghi giá vốn hôm nay' : 'Xem giá vốn hôm nay', 'pri', 'coin', 'homnay')),
        on: {
            homnay: () => moNgay(),
            thieu: () => moLichSu('thieu'),
            ngay: () => { chonNgay(homNay(), C.now().slice(11, 16)).then(v => v && moNgay(v)); },
            tim: id => moLichSu('tat', { noi: id === 'noi', focus: true }),
            lichsu: () => moLichSu('tat'),
            caidat: () => moCaiDat()
        }
    };

    /* =================================================================
     *  SẢN PHẨM TRONG NGÀY
     * ================================================================= */
    const hong = p => p.rows.filter(r => r.failed).length;
    const spn = (i, t, c) => `<div class="spn ${c || ''}">${ic(i, 17)}<span>${t}</span></div>`;
    const theSp = p => `<button type="button" class="sec sp" data-do="sp" data-id="${p.id}"><div class="sph"><b>${e(p.name)}</b>${bien(p)}</div>
<div class="spq">Sản lượng <b>${sl(p.qty)}</b> gói · ${p.rows.length ? p.rows.length + ' nguyên liệu' : '<b class="or">chưa có công thức</b>'}</div>
<div class="two"><span><small>Tổng vốn</small><b class="money">${tien(p.cost)}</b></span><span><small>Giá trị</small><b>${p.price > 0 ? tien(p.value) : 'chưa có giá bán'}</b></span></div>${
        p.note ? spn('note', 'Ghi chú: ' + e(p.note)) : ''}${
        p.pkg.length ? spn('box', 'Khách có bao bì riêng, nhớ trừ', 'or') : ''}${
        p.rows.length ? '' : spn('warn', p.overhead === null ? 'Chưa có chi phí nào' : 'Chỉ tính chi phí sản xuất', 'or')}${
        p.dirty ? spn('pen', 'Thành phần đã đổi, chưa lưu vào định mức', 'or') : ''}${
        hong(p) ? spn('warn', `Chưa tính được giá vốn ${hong(p)} nguyên liệu`, 'dt') : ''}</button>`;

    const dauDs = (n, phu) => `<div class="gt"><h2>Sản phẩm · ${n}</h2><small>${phu}</small></div>`;
    const tinhLai = ds => (ds.some(hong) ? box('r', 'Mất kết nối nên chưa tính xong giá vốn. Tính lại rồi mới ghi được.') + `<div class="fb">${btn('Tính lại', 'out', 'hist', 'tinhlai')}</div>` : '');
    const chanTong = ds => {
        const t = C.totals();
        return tong('Tổng vốn sản xuất', t.cost_price, C.waiting() ? 'Đang tính giá vốn…' : `${ds.length} sản phẩm · giá trị ${tien(t.goods_value)}`);
    };

    const manNgay = {
        title: () => (suaDuoc ? 'Ghi giá vốn' : 'Giá vốn trong ngày'),
        live: true,
        body: () => {
            const ngay = C.date(), dau = sec('', row('Ngày giờ ghi', `${thu(ngay)}, ${ngayVN(ngay)}<small>${C.stamp().slice(11, 16)}</small>`, { i: 'cal', do: 'ngay' }));
            if (tai === 'dang') return dau + loading('Đang lấy sản lượng và giá nguyên liệu…');
            if (tai === 'loi') return dau + empty('warn', 'Chưa lấy được sản lượng', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'naplai')}</div>`;
            const ds = C.products();
            if (!ds.length) return dau + empty('box', `Ngày ${dm(ngay)} chưa có sản lượng`, 'Nhập sản lượng của ngày này trước, rồi quay lại ghi giá vốn.');
            const co = new Set();
            daGhi().filter(b => ngayCua(b) === ngay).forEach(b => (b.items || []).forEach(i => co.add(i.product_id)));
            const n = ds.filter(p => co.has(p.id)).length;
            return dau + tinhLai(ds)
                + (n && suaDuoc ? box('g', `${n === ds.length ? 'Ngày này đã ghi giá vốn đủ' : `Ngày này đã ghi giá vốn ${n} trong`} ${ds.length} sản phẩm. Ghi nữa thì phiếu mới thay phiếu cũ, máy hỏi lại trước.`) : '')
                + dauDs(ds.length, 'Theo sản lượng đã nhập') + ds.map(theSp).join('');
        },
        foot: () => {
            const ds = tai ? [] : C.products();
            return !ds.length ? '' : suaDuoc ? foot(btn('Kiểm lại và ghi', 'pri', 'ok', 'kiem'), chanTong(ds)) : chanTong(ds);
        },
        on: {
            ngay: async () => { const v = await chonNgay(C.date(), C.stamp().slice(11, 16)); if (v && v.slice(0, 16) !== C.stamp().replace(' ', 'T').slice(0, 16) && await boPhanDangSoan()) nap(v); },
            naplai: () => nap(C.stamp().replace(' ', 'T')),
            tinhlai: () => C.retryFailedCosts(),
            sp: id => moSp(Number(id)),
            kiem: () => choTinh().then(() => { if (C.products().some(hong)) N.toast('Còn nguyên liệu chưa tính được giá vốn. Bấm Tính lại.', 'r'); else moKiemLai(); })
        }
    };

    /* =================================================================
     *  MỘT SẢN PHẨM
     * ================================================================= */
    function dongNl(r, p) {
        const cu = C.editing(), moi = !r.saved && !cu;
        const giua = `<span class="mt"><b>${ten(r)}</b><small>${cu ? 'Mỗi gói' : 'Định mức'} ${nf(r.norm, 6)} × ${sl(p.qty)}</small>${r.split ? '<small class="or"><b>Gồm 2 giá nhập</b></small>' : ''}${
            r.failed ? '<small class="dt"><b>Chưa tính được giá vốn</b></small>' : r.total > 0 && !(r.cost > 0) && !C.waiting() ? '<small class="or"><b>Chưa có giá mua</b></small>' : ''}${moi ? chip('Mới thêm', 'g') : ''}</span>`;
        const phai = `<span class="nr"><b>${sl(r.total)}</b><small>${tien(r.cost)}</small></span>`;
        return suaDuoc ? `<button type="button" class="nl${moi ? ' moi' : ''}" data-do="nl" data-id="${r.key}">${giua}${phai}${goIc}</button>` : `<div class="nl">${giua}${phai}</div>`;
    }
    /** Thành phần đã thêm / bỏ gì so với định mức đang lưu (đang sửa phiếu cũ: so với phiếu lúc mở ra). */
    function doiGi(p) {
        const co = p.rows.map(r => r.id), cu = p.norm.map(m => m.id);
        const them = p.rows.filter(r => cu.indexOf(r.id) < 0).map(r => e(r.name)), bo = p.norm.filter(m => co.indexOf(m.id) < 0).map(m => e(m.name));
        return (them.length ? `Mới thêm ${noi(them)}. ` : '') + (bo.length ? `Đã gỡ ${noi(bo)}. ` : '');
    }

    function moSp(pid) {
        const doc = () => C.product(pid);
        N.open({
            title: () => (doc() || { name: 'Sản phẩm' }).name,
            live: true,
            more: suaDuoc ? L => menuSp(pid, L) : null,
            body: () => {
                const p = doc();
                if (!p) return empty('box', 'Sản phẩm này không còn trong danh sách');
                const k = loi(p), nvl = p.rows.reduce((a, r) => a + r.cost, 0), s = p.similar, doiCu = C.editing() ? doiGi(p) : '';
                const noiDung = (p.note ? line(e(p.note), 'Ghi chú trước khi nhập', suaDuoc ? ic('pen', 19, 'var(--lachu)') : '', { i: 'note', do: suaDuoc && 'ghichu' }) : '')
                    + (p.pkg.length ? line('Trừ bao bì khách', p.pkg.map(c => `${e(c.customer_name)}, ${e(c.packaging_name)}`).join(' · '), suaDuoc ? goIc : '', { i: 'box', ic: 'var(--cam)', do: suaDuoc && 'baobi' }) : '');
                return (p.dirty ? box('y', `<b>Thành phần đã đổi, chưa lưu vào định mức.</b><br>${doiGi(p)}Không lưu thì chỉ áp cho lần ghi này.`) : '')
                    + (doiCu ? box('g', `${doiCu}Chỉ đổi phiếu này, định mức giữ nguyên.`) : '')
                    + tinhLai([p])
                    + `<section class="sec sum"><small>Tổng vốn · sản lượng ${goi(p.qty)}</small><b class="big money">${tien(p.cost)}</b>${
                        p.price > 0 ? `<small>Giá trị ${tien(p.value)}${k === null ? '' : ` · ${k < 0 ? 'thấp' : 'cao'} hơn vốn ${pt(Math.abs(k))}`}</small>` : '<small class="or">Chưa có giá bán</small>'}${
                        p.qty > 0 ? `<small>Vốn mỗi gói ${tien(p.cost / p.qty)}</small>` : ''}</section>`
                    + (noiDung ? sec('', noiDung) : '')
                    + sec(`Nguyên liệu · ${p.rows.length}`, (s ? `<div class="gy">Lượng dùng lấy theo lần sản xuất ${s.date ? dm(s.date) : 'trước'}<br>(${goi(s.qty)}${s.off ? `, lệch ${nf(Math.abs(s.off), 1)}%` : ''})</div>` : '')
                        + p.rows.map(r => dongNl(r, p)).join('') + (p.rows.length ? '' : '<p class="hint">Sản phẩm này chưa có công thức.</p>') + (suaDuoc ? add('Thêm thành phần', 'plus', 'them') : ''))
                    + sec('Chi phí', row('Nguyên liệu', tien(nvl))
                        + (p.overhead === null
                            ? `<div class="row"><span class="l">Chi phí sản xuất<br><small>Đang không tính cho sản phẩm này</small></span><span class="v"></span>${suaDuoc ? mini('Tính lại', 'hist', 'tinhcp') : ''}</div>`
                            : row(`Chi phí sản xuất<br><small>${tien(C.rate())} × ${goi(p.qty)}</small>`, tien(p.overhead), { i: suaDuoc && 'pen', do: suaDuoc && 'cpsx' })));
            },
            foot: () => {
                const p = doc();
                return p ? foot((p.dirty && suaDuoc ? btn('Cập nhật định mức', 'out', '', 'dinhmuc') : '') + btn('Xong', 'pri', 'ok', '_dong'), tong('Tổng vốn', p.cost)) : '';
            },
            on: {
                nl: key => suaNl(pid, key),
                them: () => themNl(pid),
                cpsx: () => suaChiPhi(pid),
                tinhcp: () => C.excludeCost(pid, false).then(r => { if (bao(r)) N.toast('Sản phẩm này lại tính chi phí sản xuất.'); }),
                dinhmuc: () => C.saveNorm(pid).then(r => { if (bao(r)) N.toast('Đã cập nhật định mức.'); }),
                tinhlai: () => C.retryFailedCosts(),
                ghichu: () => suaGhiChu(pid),
                baobi: () => moBaoBi(pid)
            }
        });
    }

    async function menuSp(pid, L) {
        const p = C.product(pid), ngay = dm(C.date()), phieu = !!C.editing();
        const v = await N.options({
            title: p.name,
            items: [
                p.pkg.length && { id: 'bb', i: 'box', t: 'Trừ bao bì khách', s: p.pkg.map(c => `${e(c.customer_name)}, ${e(c.packaging_name)}`).join(' · ') },
                phieu ? { id: 'bo', i: 'bin', red: 1, t: 'Bỏ khỏi phiếu', s: 'Lưu phiếu xong mới hoàn lại tồn nguyên liệu' }
                    : { id: 'go', i: 'bin', red: 1, t: `Gỡ khỏi ngày ${ngay}`, s: 'Xóa cả sản lượng đã nhập của sản phẩm này' }
            ].filter(Boolean)
        });
        if (v === 'bb') moBaoBi(pid);
        if (v === 'bo') {
            if (C.products().length < 2) { N.toast('Phiếu phải còn ít nhất 1 sản phẩm. Muốn bỏ cả phiếu thì quay lại, bấm Xóa.', 'r'); return; }
            L.close();
            C.dropProduct(pid);
            daSua = true;
            N.toast(`Đã bỏ ${p.name} khỏi phiếu. Bấm Lưu thay đổi để ghi lại.`);
        }
        if (v === 'go') {
            const xong = await N.ask({
                title: `Gỡ khỏi ngày ${ngay}?`, text: `<b>${e(p.name)}</b><br>Sản lượng ${goi(p.qty)}`,
                warn: `Máy xóa phiếu nhập thành phẩm của sản phẩm này trong ngày và trừ lại ${goi(p.qty)} khỏi tồn kho. Màn “Nhập sản lượng sản xuất” cũng mất sản phẩm này. <b>Không lấy lại được.</b>`,
                ok: 'Gỡ khỏi ngày', kind: 'dan', icon: 'bin',
                run: () => C.removeDayProduct(pid).then(r => { if (!r.ok) throw new Error(r.message); })
            });
            if (!xong) return;
            L.close();
            if (C.date() === homNay()) hom.n = C.products().length;
            C.reloadHistory().catch(() => {});
            N.toast(`Đã gỡ ${p.name} khỏi ngày ${ngay}.`);
        }
    }

    /* ---------- Sửa / thêm một nguyên liệu ---------- */
    const timNl = pid => {
        const co = C.product(pid).rows.map(r => r.id);
        return N.choose({
            title: 'Chọn nguyên liệu', ph: 'Tìm nguyên liệu…', load: C.findMaterials, hint: 'Gõ tên nguyên liệu để tìm.', empty: 'Không tìm thấy nguyên liệu',
            note: 'Chọn xong máy hỏi lượng dùng. ' + (C.editing() ? 'Thành phần mới chỉ vào phiếu này, định mức giữ nguyên.' : 'Thành phần mới chỉ vào định mức khi bấm “Cập nhật định mức”.'),
            line: (m, o) => {
                const roi = co.indexOf(Number(m.id)) >= 0;
                return line(ten(m), roi ? 'Đã có trong sản phẩm' : e(m.classification) || 'Chưa phân loại', `<span class="nr"><small>Giá mua gần nhất</small><b style="font-size:14px">${Number(m.purchase_price) > 0 ? tien(m.purchase_price) : 'chưa có'}</b></span>${roi ? '' : goIc}`,
                    Object.assign({ off: roi, c: roi ? 'dis' : '' }, o));
            }
        });
    };
    async function themNl(pid) { const m = await timNl(pid); if (m) suaNl(pid, null, m); }

    /** Khung sửa lượng dùng, thành tiền, đổi nguyên liệu. key = null: thêm nguyên liệu m vào sản phẩm. */
    function suaNl(pid, key, m) {
        const p = C.product(pid), r = key ? p.rows.find(x => x.key === key) : null;
        if (key && !r) return;
        let doi = m ? Object.assign({ gia: Number(m.purchase_price) || 0 }, m) : null;                 // nguyên liệu vừa chọn (thêm mới hoặc đổi)
        let gt = r ? { cost: r.cost, split: r.split } : { cost: 0, split: null };                       // giá vốn ứng với lượng đang gõ
        let luong = r ? r.total : 0, tay = null, moTien = false, lan = 0, hen = 0, tinh = false;       // tay = thành tiền người dùng tự gõ
        const nay = () => doi || { id: r.id, material_name: r.name, unit: r.unit, gia: r.price };
        const lop = () => (gt.split && tay === null ? `<div class="lop2"><div><span>Giá lần nhập trước</span><span>${sl(gt.split.qOld)} × ${tien(gt.split.priceOld)}</span></div><div><span>Giá lần nhập gần đây</span><span>${sl(gt.split.qNew)} × ${tien(gt.split.priceNew)}</span></div></div>` : '');
        const mot = () => `${nf(p.qty > 0 ? luong / p.qty : 0, 6)}${dv(nay().unit)}`;
        const cot = () => (tinh ? 'Đang tính…' : tien(gt.cost));
        const ve = L => { L.set('mot', mot()); L.set('lop', lop()); L.set('tien', cot()); };
        const hoi = L => {                      // tính lại giá vốn theo lượng đang gõ
            const n = ++lan;
            clearTimeout(hen);
            tay = null;
            if (moTien) { moTien = false; L.refresh(); }
            if (!(luong > 0)) { gt = { cost: 0, split: null }; tinh = false; ve(L); return; }
            tinh = true;
            ve(L);
            hen = setTimeout(() => C.quoteCost(Number(nay().id), luong).then(d => {
                if (n !== lan) return;
                gt = { cost: d.total_cost, split: d.warn ? { qOld: d.q_old, priceOld: d.price_old, qNew: d.q_new, priceNew: d.price_new } : null };
                tinh = false;
                ve(L);
            }, () => { if (n === lan) { tinh = false; gt = { cost: luong * nay().gia, split: null }; ve(L); } }), 260);
        };
        N.sheet({
            title: () => (doi ? (doi.material_name + (doi.unit ? ` (${doi.unit})` : '')) : r.name + (r.unit ? ` (${r.unit})` : '')),
            focus: key ? '' : 'sl',
            body: () => `<div class="row"><span class="l">Tổng lượng dùng</span>${step('sl', luong || (key ? 0 : ''), { b: N.buoc(luong), nhan: 'Tổng lượng dùng' })}</div>`
                + row(C.editing() ? 'Lượng mỗi gói' : 'Định mức mỗi gói', `<span data-p="mot">${mot()}</span>`)
                + `<div data-p="lop">${lop()}</div>`
                + (moTien ? `<div class="row"><span class="l">Thành tiền</span>${fld('tien', tay === null ? Math.round(gt.cost) : tay, 'tien', { nhan: 'Thành tiền' })}</div>`
                    : row('Thành tiền', `<span data-p="tien">${cot()}</span>`, { m: 1, i: 'pen', do: 'suatien' }))
                + (key ? `<button type="button" class="lk" data-do="doi">${ic('swap', 18)}Đổi nguyên liệu</button>` : '')
                + box('y', (C.editing() ? 'Chỉ đổi phiếu này, định mức giữ nguyên.' : r && r.saved && !doi ? 'Bấm Xong là lưu luôn định mức của sản phẩm.' : 'Thành phần mới chỉ vào định mức khi bấm “Cập nhật định mức”.')
                    + ' Sửa Thành tiền thì đổi luôn giá mua của nguyên liệu, máy hỏi lại trước khi đổi.'),
            foot: () => (key ? btn('Gỡ', 'red', 'bin', 'go') + btn('Xong', 'pri', 'ok', 'xong') : btn('Thôi', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'xong')),
            input: (f, x, L) => {
                const n = so(x.value);
                if (f === 'sl') { luong = n > 0 ? n : 0; hoi(L); }
                if (f === 'tien') tay = x.value === '' ? null : N.so(x.value.replace(/\./g, ''));
            },
            on: {
                suatien: (id, L) => { if (tinh) return; moTien = true; L.refresh(); L.$('[data-f="tien"]').focus(); },
                doi: async (id, L) => {
                    const x = await timNl(pid);
                    if (!x) return;
                    doi = Object.assign({ gia: Number(x.purchase_price) || 0 }, x);
                    L.refresh();
                    hoi(L);
                },
                go: (id, L) => { L.close(); C.removeMaterial(key); daSua = true; N.toast(`Đã gỡ ${r.name} khỏi ${C.editing() ? 'phiếu' : 'lần ghi'} này.`); },
                xong: async (id, L) => {
                    const chu = L.val('sl'), n = so(chu);
                    if (!(n >= 0) || (!key && !(n > 0))) { N.toast(chu ? 'Lượng dùng chưa đúng. Gõ số, ví dụ 28,8.' : 'Gõ lượng dùng trước đã.', 'r'); return; }
                    // Thành tiền tự gõ kéo theo giá mua mới: hỏi trước khi làm bất cứ việc gì.
                    const doiTien = tay !== null && Math.round(tay) !== Math.round(gt.cost);
                    if (doiTien) {
                        if (!(n > 0)) { N.toast('Lượng dùng đang là 0 nên không tính được giá mua.', 'r'); return; }
                        const gia = Math.round(tay / n), cu = nay().gia;
                        if (gia !== cu && !await N.ask({
                            title: 'Đổi giá mua?', text: `<b>${e(nay().material_name)}</b><br>Từ ${cu > 0 ? tien(cu) : 'chưa có giá'} thành <b>${tien(gia)}</b>${nay().unit ? ' mỗi' + dv(nay().unit) : ''}`,
                            warn: 'Đây là giá mua chung của nguyên liệu, không riêng sản phẩm này.', ok: 'Đổi giá mua'
                        })) return;
                    }
                    L.close();
                    daSua = true;
                    let k = key, ok = true;
                    if (!k) k = C.addMaterial(pid, doi); else if (doi) C.swapMaterial(k, doi);
                    if (doi || n !== r.total) ok = bao(await C.setTotal(k, n));
                    if (doiTien) ok = bao(await C.setCost(k, tay)) && ok;
                    if (!key) N.toast(`Đã thêm ${doi.material_name}.`);
                    else if (ok && !doi && r.saved && n !== r.total) N.toast(C.editing() ? 'Đã đổi trong phiếu này. Bấm Lưu thay đổi để ghi lại.' : 'Đã lưu định mức.');
                }
            }
        });
    }

    /* ---------- Chi phí sản xuất, ghi chú ---------- */
    function suaChiPhi(pid) {
        const p = C.product(pid);
        let gia = C.rate();
        N.sheet({
            title: 'Chi phí sản xuất',
            body: () => `<div class="row"><span class="l">Đơn giá mỗi gói</span>${fld('gia', gia, 'tien', { nhan: 'Đơn giá mỗi gói' })}</div>` + row('Sản lượng', goi(p.qty)) + row('Thành tiền', `<span data-p="tt">${tien(gia * p.qty)}</span>`, { m: 1 })
                + box('y', '<b>Đổi đơn giá là đổi cho tất cả sản phẩm.</b><br>Bấm Gỡ thì riêng sản phẩm này không tính chi phí sản xuất nữa, các lần sau cũng vậy (dùng cho hàng mẫu).'),
            foot: () => btn('Gỡ', 'red', 'bin', 'go') + btn('Lưu đơn giá', 'pri', 'ok', 'luu'),
            input: (f, x, L) => { gia = Number(x.value.replace(/\D/g, '')) || 0; L.set('tt', tien(gia * p.qty)); },
            on: {
                go: (id, L) => C.excludeCost(pid, true).then(r => { if (bao(r)) { L.close(); N.toast(`${p.name} không tính chi phí sản xuất nữa. Muốn tính lại thì bấm “Tính lại” ở mục Chi phí.`); } }),
                luu: (id, L) => {
                    if (L.val('gia') === '') { N.toast('Gõ đơn giá trước đã.', 'r'); return null; }
                    if (gia === C.rate()) { L.close(); return null; }
                    return C.setRate(gia).then(r => { if (bao(r)) { L.close(); N.toast(`Đã đổi đơn giá chi phí sản xuất thành ${nf(gia, 0)} ₫ mỗi gói, áp cho mọi sản phẩm.`); } });
                }
            }
        });
    }
    function suaGhiChu(pid) {
        const cu = C.product(pid).note;
        const luu = (note, L) => C.saveNote(pid, note).then(r => { if (bao(r)) { L.close(); N.toast(note ? 'Đã lưu ghi chú.' : 'Đã xóa ghi chú.'); } });
        N.sheet({
            title: 'Ghi chú trước khi nhập',
            body: () => field('Ghi chú hiện mỗi lần nhập giá vốn sản phẩm này', 'chu', cu, 'vanban', { dong: 4 }),
            foot: () => btn('Xóa', 'red', 'bin', 'xoa') + btn('Lưu', 'pri', 'ok', 'luu'),
            on: { xoa: (id, L) => luu('', L), luu: (id, L) => (L.val('chu') === cu ? L.close() : luu(L.val('chu').replace(/\s*\n\s*/g, ' '), L)) }
        });
    }

    /* ---------- Trừ bao bì khách ---------- */
    function moBaoBi(pid) {
        const p = C.product(pid);
        let i = 0, ngay = homNay();
        N.open({
            title: 'Trừ bao bì khách',
            body: () => sec(e(p.name), row('Khách, bao bì', `${e(p.pkg[i].customer_name)}<small>${e(p.pkg[i].packaging_name)}</small>`, p.pkg.length > 1 ? { i: 'go', do: 'khach' } : null)
                + `<div class="row"><span class="l">Số lượng trừ</span>${step('sl', p.qty || '', { nhan: 'Số lượng trừ' })}</div>` + row('Ngày', ngayVN(ngay), { i: 'cal', do: 'ngay' }))
                + box('g', `Số lượng điền sẵn theo sản lượng ${goi(p.qty)}. Ghi sổ xong thì quay lại đúng sản phẩm đang làm.`)
                + sec('', line('Quản lý bao bì khách', 'Mở trang đầy đủ', goIc, { i: 'box', do: 'trang' })),
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Ghi sổ', 'pri', 'ok', 'ghi')),
            on: {
                khach: async (id, L) => { const v = await N.options({ title: 'Khách, bao bì', items: p.pkg.map((c, k) => ({ id: k, t: e(c.customer_name), s: e(c.packaging_name) })) }); if (v !== null) { i = v; L.refresh(); } },
                ngay: async (id, L) => { const v = await N.pickDate({ title: 'Ngày trừ bao bì', value: ngay }); if (v) { const s = L.val('sl'); ngay = v.date; L.refresh(); L.$('[data-f="sl"]').value = s; } },
                trang: async () => { if (await boPhanDangSoan()) location.href = '?mod=customer_packaging&controllers=customer_packaging&action=customer_packaging'; },
                ghi: async (id, L) => {
                    const n = L.num('sl'), c = p.pkg[i];
                    if (!(n > 0)) { N.toast('Nhập số lượng trừ hợp lệ.', 'r'); return; }
                    const r = await C.usePackaging({ customer_name: c.customer_name, packaging_name: c.packaging_name, entry_type: 'usage', qty: n, entry_date: ngay, product_id: pid, product_name: p.name });
                    if (!r || !r.success) throw new Error((r && r.message) || 'Trừ bao bì thất bại.');
                    L.close();
                    N.toast(`Đã trừ ${sl(n)} ${c.packaging_name} của ${c.customer_name}.`);
                }
            }
        });
    }

    /* =================================================================
     *  KIỂM LẠI VÀ GHI
     * ================================================================= */
    /** Sản phẩm nên xem lại trước khi ghi: [dòng phụ, nhãn] hoặc null. */
    function canXem(p) {
        if (!p.rows.length) return [p.overhead === null ? 'Tổng vốn đang là 0' : 'Chỉ tính chi phí sản xuất', chip('Thiếu công thức', 'y')];
        const thieu = p.rows.filter(r => r.total > 0 && !(r.cost > 0)).map(r => e(r.name)), k = loi(p);
        if (thieu.length) return ['Chưa có giá mua: ' + noi(thieu), chip('Thiếu giá mua', 'y')];
        return k !== null && k < 0.25 ? [`Vốn ${tien(p.cost)}<br>Giá trị ${tien(p.value)}`, bien(p)] : null;
    }

    function moKiemLai() {
        N.open({
            title: 'Kiểm lại trước khi ghi',
            live: true,
            body: () => {
                const ds = C.products(), t = C.totals(), xem = ds.map(p => [p, canXem(p)]).filter(x => x[1]);
                return sec('Phiếu giá vốn', row('Ngày giờ ghi', `${ngayVN(C.date())} ${C.stamp().slice(11, 16)}`) + row('Sản phẩm', String(ds.length)) + row('Tổng vốn sản xuất', tien(t.cost_price), { m: 1 }) + row('Giá trị hàng hóa', tien(t.goods_value)))
                    + (xem.length ? sec(`Nên xem lại · ${xem.length}`, xem.map(([p, x]) => line(e(p.name), x[0], x[1] + goIc, { do: 'sp', id: p.id })).join('')) : '')
                    + window.JEM.khoi('buttoan');
            },
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Ghi', 'pri', 'ok', 'ghi'), tong('Tổng vốn sản xuất', C.totals().cost_price)),
            on: { sp: id => moSp(Number(id)), buttoan: () => window.JEM.mo({ nhac: 'Giá trị tự chạy theo tổng vốn cho tới khi bạn sửa tay. Xóa trắng thì chạy theo tổng vốn trở lại.', tuDong: C.syncJournal }), ghi }
        });
    }

    async function ghi() {
        await choTinh();
        if (C.products().some(hong)) { N.toast('Còn nguyên liệu chưa tính được giá vốn. Quay lại bấm Tính lại.', 'r'); return; }
        const trung = await C.findDuplicates();
        if (!trung.length) { await ghiThat([]); return; }
        await N.ask({
            title: 'Đã có phiếu trong ngày', text: `${trung.length} sản phẩm đã ghi giá vốn ngày ${e(trung[0].date_vn)}:`, html: trung.map(d => line(e(d.product_name), '')).join(''),
            warn: 'Ghi đè là xóa cả phiếu cũ có những sản phẩm này, hoàn lại tồn nguyên liệu, rồi ghi phiếu mới.', ok: 'Ghi đè', kind: 'dan', run: () => ghiThat(trung)
        });
    }
    async function ghiThat(trung) {
        const khoa = C.stamp(), t = C.totals(), n = C.products().length;
        const r = await C.record(trung);
        if (!r || !r.success) throw new Error((r && r.message) || 'Chưa ghi được phiếu. Thử lại.');
        daSua = false;
        napLuc = 0;                 // tồn và giá vừa đổi: lần mở tới nạp lại
        N.root();
        moKetQua({ khoa, von: t.cost_price, n, ton: r.stock_warnings || [], huong: r.tea_scent_warnings || [] });
    }

    /* ---------- Kết quả ---------- */
    function moKetQua(k) {
        const nhac = {};            // nguyên liệu đã đặt lời nhắc → ngày
        const thieuNgay = () => conThieu();
        N.open({
            title: 'Kết quả', done: true, live: true,
            body: () => {
                const con = thieuNgay(), ngay = con.map(b => dm(ngayCua(b)));
                return `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã ghi giá vốn</h2><b class="big money">${tien(k.von)}</b><small>${k.n} sản phẩm · ${ngayVN(k.khoa)} ${k.khoa.slice(11, 16)}</small></div>`
                    + (k.ton.length ? sec(`Cảnh báo tồn nguyên liệu · ${k.ton.length}`, k.ton.map((w, i) => (w.type === 'insufficient'
                        ? line(e(w.material_name), `Tồn ${sl(w.n1)}${dv(w.unit)} · xuất ${sl(w.q1)}${dv(w.unit)}`, chip(`Thiếu ${sl(Math.abs(w.k))}${dv(w.unit)}`, 'r'))
                        : line(e(w.material_name), `Tồn ${sl(w.n1)}${dv(w.unit)} · xuất ${sl(w.q1)}${dv(w.unit)}`, nhac[i] ? chip('Nhắc ' + nhac[i], 'g') : mini('Nhắc đặt', 'cal', { do: 'nhac', id: i }), { them: `<small class="or"><b>Còn ${sl(w.k)}${dv(w.unit)}, nên đặt thêm</b></small>` }))).join('')) : '')
                    + (k.huong.length ? sec(`Nguyên liệu ủ hương · ${k.huong.length}`, k.huong.map(w => line(e(w.material_name), `Tồn ${sl(w.a)}${dv(w.unit)} · xuất ${sl(w.b)}${dv(w.unit)}`, chip(`Đủ khoảng ${nf(w.times_left, 1)} lần`, 'y'), { them: '<small class="or"><b>Nên ủ thêm</b></small>' })).join('')) : '')
                    + (con.length ? box('y', `Còn ${con.length} ngày thiếu giá vốn: ${noi(ngay.length > 4 ? ngay.slice(0, 3).concat(`${ngay.length - 3} ngày khác`) : ngay)}.`) : box('g', 'Không còn ngày nào thiếu giá vốn.'));
            },
            foot: () => {
                const con = thieuNgay()[0];
                return foot(btn('Xem phiếu', 'out', '', 'phieu') + (con ? btn('Ghi ngày ' + dm(ngayCua(con)), 'pri', '', 'tiep') : btn('Về màn đầu', 'pri', '', '_dong')));
            },
            on: {
                phieu: () => { const b = daGhi().find(x => String(x.created_at) === k.khoa); N.root(); if (b) moPhieu(b); else moLichSu('ghi'); },
                tiep: () => { const b = thieuNgay()[0]; N.root(); if (b) moThieu(b); },
                nhac: async (i, L) => {
                    const w = k.ton[i], ngay = (d, m) => { const x = new Date(); if (m) x.setMonth(x.getMonth() + m); x.setDate(x.getDate() + d); return N.ymd(x); };
                    const v = await N.options({
                        title: 'Nhắc đặt ' + (w.common_name || w.material_name), text: `Máy thêm “Order ${e(w.common_name || w.material_name)}” vào lịch của bạn.`,
                        items: [['Ngày mai', ngay(1)], ['3 ngày sau', ngay(3)], ['Tuần sau', ngay(7)], ['2 tuần sau', ngay(14)], ['Tháng sau', ngay(0, 1)]].map(([t, x]) => ({ id: x, t, r: ngayVN(x) }))
                    });
                    if (!v) return;
                    const r = await C.remindOrder(w.common_name || w.material_name, v);
                    if (!r || !r.ok) throw new Error((r && r.message) || 'Không thêm được lời nhắc.');
                    nhac[i] = dm(v);
                    L.refresh();
                    N.toast(`Đã thêm lời nhắc vào lịch ngày ${ngayVN(v)}.`);
                }
            }
        });
    }

    /* =================================================================
     *  LỊCH SỬ, PHIẾU ĐÃ GHI, SỬA, XÓA
     * ================================================================= */
    function moLichSu(tab, tim) {
        const loc = { kw: '', tab, tu: '', den: '' };
        const hop = () => {
            const k = N.norm(loc.kw), khop = b => {
                const d = ngayCua(b);
                return !(loc.tu && d < loc.tu) && !(loc.den && d > loc.den) && (!k || (b.items || []).some(i => N.norm(tenHang(i)).indexOf(k) >= 0));
            };
            return { thieu: conThieu().filter(khop), ghi: daGhi().filter(khop) };
        };
        N.open({
            title: 'Lịch sử giá vốn',
            live: true,
            search: { ph: 'Tìm sản phẩm đã ghi…', focus: !!(tim && tim.focus), noi: !!(tim && tim.noi), input: (v, L) => { loc.kw = v; L.refresh(); } },
            body: L => {
                const { thieu, ghi: xong } = hop(), het = C.history().length >= LICH_SU_TOI_DA;
                const ds = loc.tab === 'thieu' ? thieu : loc.tab === 'ghi' ? xong : thieu.concat(xong).sort((a, b) => (String(a.created_at) < String(b.created_at) ? 1 : -1));
                const p = paging(L, ds, 10, 'phiếu');
                return tabs([['tat', `Tất cả ${thieu.length + xong.length}`], ['thieu', `Còn thiếu ${thieu.length}`], ['ghi', `Đã ghi ${xong.length}`]], loc.tab, 'tab')
                    + (p.ds.length ? p.ds.map(b => {
                        const chua = b.needs_investment, nhan = chua ? chip(b.bu ? 'Thiếu bổ sung' : 'Chưa ghi', 'y') : chip('Đã ghi', 'g');
                        return `<button type="button" class="sec sp" data-do="${chua ? 'thieu' : 'phieu'}" data-id="${e(b.group_key)}"><div class="sph"><b class="gr">${ngayVN(b.created_at)}${chua ? '' : ` <small>${gioCua(b)}</small>`}</b>${nhan}</div><div class="lst">${gonTen(b, loc.kw)}</div>${
                            chua ? `<div class="spn gr"><b>${!suaDuoc ? 'Xem sản lượng' : b.bu ? 'Nhập bổ sung' : 'Nhập giá vốn'}</b>${ic('go', 17)}</div>` : b.by_name ? `<div class="spq">${e(b.by_name)} ghi</div>` : ''}</button>`;
                    }).join('') : empty('hist', loc.kw || loc.tu || loc.den ? 'Không có phiếu nào khớp' : loc.tab === 'thieu' ? 'Không thiếu ngày nào' : 'Chưa có phiếu nào', loc.kw || loc.tu || loc.den ? 'Thử chữ khác hoặc nới khoảng ngày.' : ''))
                    + p.html + (het && loc.tab !== 'thieu' ? `<p class="hint">Chỉ hiện ${LICH_SU_TOI_DA} phiếu gần nhất.</p>` : '');
            },
            foot: () => foot(btn(loc.tu || loc.den ? `Ngày: ${loc.tu ? dm(loc.tu) : '…'} – ${loc.den ? dm(loc.den) : 'nay'}` : 'Lọc theo ngày', 'pri', 'filt', 'loc')),
            on: {
                tab: (id, L) => { loc.tab = id; L.page = 1; L.refresh(); },
                thieu: id => { const b = conThieu().find(x => x.group_key === id); if (b) return moThieu(b); },
                phieu: id => { const b = daGhi().find(x => x.group_key === id); if (b) moPhieu(b); },
                loc: (id, L) => moLoc(loc, hop, () => { L.page = 1; L.refresh(); })
            }
        });
    }

    function moLoc(loc, hop, xong) {
        const cu = { tu: loc.tu, den: loc.den }, nay = homNay();
        const nhanh = [['Mọi ngày', '', ''], ['Hôm nay', nay, nay], ['7 ngày qua', homNay(-6), nay], ['Tháng này', nay.slice(0, 8) + '01', nay]];
        const chon = async (k, L) => {
            const o = { title: k === 'tu' ? 'Từ ngày' : 'Đến ngày', value: loc[k] || nay, max: nay };
            if (k === 'den' && loc.tu) o.min = loc.tu;
            const v = await N.pickDate(o);
            if (v) { loc[k] = v.date; if (loc.den && loc.tu > loc.den) loc.den = loc.tu; L.refresh(); }
        };
        let chot = false;
        N.open({
            title: 'Bộ lọc', x: true,
            body: () => sec('Ngày ghi', `<div class="g2">${nhanh.map(([t, a, b], i) => `<button type="button"${loc.tu === a && loc.den === b ? ' class="on"' : ''} data-do="nhanh" data-id="${i}">${t}</button>`).join('')}</div>`
                + row('Từ ngày', loc.tu ? ngayVN(loc.tu) : 'Chưa chọn', { i: 'cal', do: 'tu' }) + row('Đến ngày', loc.den ? ngayVN(loc.den) : 'Chưa chọn', { i: 'cal', do: 'den' })),
            foot: () => { const h = hop(); return foot(btn('Đặt lại', 'out', '', { do: 'nhanh', id: 0 }) + btn(`Xem ${h.thieu.length + h.ghi.length} phiếu`, 'pri', '', 'xem')); },
            on: {
                nhanh: (i, L) => { loc.tu = nhanh[i][1]; loc.den = nhanh[i][2]; L.refresh(); },
                tu: (id, L) => chon('tu', L), den: (id, L) => chon('den', L),
                xem: (id, L) => { chot = true; L.close(); }
            },
            leave: () => { if (!chot) Object.assign(loc, cu); xong(); }
        });
    }

    /** Phiếu đã ghi: hiện đúng số lúc ghi (không tính lại theo giá bây giờ). */
    function moPhieu(b) {
        const ngay = ngayCua(b);
        let ds = null, hong2 = false;
        const lay = L => C.batchDetail(b.group_key).then(r => { ds = r; hong2 = false; L.refresh(); }, err => { hong2 = true; L.refresh(); N.fail(err); });
        const von = p => (p.saved ? p.saved.total_cost : p.materials.reduce((a, m) => a + m.saved_cost, 0));
        const luong = p => (p.saved ? p.saved.quantity : p.quantity);
        const L = N.open({
            title: 'Giá vốn ' + ngayVN(ngay),
            body: () => {
                if (hong2) return empty('warn', 'Chưa mở được phiếu', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>`;
                if (!ds) return loading('Đang mở phiếu…');
                if (!ds.length) return empty('hist', 'Phiếu này không còn', 'Có thể vừa bị xóa hoặc ghi đè.');
                return `<section class="sec sum">${chip('Đã ghi', 'g')}<small style="margin-top:8px">Tổng vốn sản xuất</small><b class="big money">${tien(ds.reduce((a, p) => a + von(p), 0))}</b><small>Giá trị hàng hóa ${tien(ds.reduce((a, p) => a + (p.saved ? p.saved.expected_value : 0), 0))}</small><small>${b.by_name ? e(b.by_name) + ' ghi' : 'Ghi'} lúc ${gioCua(b)}</small></section>`
                    + sec(`Sản phẩm · ${ds.length}`, ds.map((p, i) => line(e(p.product_name), goi(luong(p)) + (luong(p) > 0 ? ` · ${tien(von(p) / luong(p))} mỗi gói` : ''), `<span class="nr"><b style="font-size:14.5px">${tien(von(p))}</b></span>${goIc}`, { do: 'sp', id: i })).join(''));
            },
            foot: () => (ds && ds.length && suaDuoc ? foot(btn('Xóa', 'red', 'bin', 'xoa') + btn('Sửa phiếu', 'pri', 'pen', 'sua')) : ''),
            on: {
                lai: (id, l) => lay(l),
                sp: i => {
                    const p = ds[i], nvl = p.materials.reduce((a, m) => a + m.saved_cost, 0), cp = von(p) - nvl;
                    N.sheet({
                        title: p.product_name,
                        body: () => p.materials.map(m => line(ten(m), luong(p) > 0 ? `${nf(m.saved_qty / luong(p), 6)} mỗi gói` : '', `<span class="nr"><b>${sl(m.saved_qty)}</b><small>${tien(m.saved_cost)}</small></span>`)).join('')
                            + (p.materials.length ? '' : '<p class="hint">Không có nguyên liệu nào, chỉ có chi phí sản xuất.</p>')
                            + (Math.round(cp) > 0 ? row('Chi phí sản xuất', tien(cp)) : '') + row('Tổng vốn', tien(von(p)), { m: 1 }),
                        foot: () => btn('Đóng', 'out', '', '_dong')
                    });
                },
                xoa: async (id, l) => {
                    const xong = await N.ask({
                        title: `Xóa phiếu ${ngayVN(ngay)}?`, text: `Phiếu ghi lúc ${gioCua(b)}, có ${ds.length} sản phẩm, tổng vốn ${tien(ds.reduce((a, p) => a + von(p), 0))}.`,
                        warn: 'Tồn nguyên liệu sẽ được hoàn lại. Ngày này trở về trạng thái chưa ghi giá vốn.', ok: 'Xóa phiếu', kind: 'dan', icon: 'bin',
                        run: () => C.deleteBatch(b.group_key).then(r => { if (!r || !r.success) throw new Error((r && r.message) || 'Chưa xóa được phiếu. Thử lại.'); })
                    });
                    if (!xong) return;
                    napLuc = 0;
                    l.close();
                    N.toast(`Đã xóa phiếu ${ngayVN(ngay)}, tồn nguyên liệu đã hoàn lại.`);
                },
                sua: async (id, l) => { if (await boPhanDangSoan()) moSuaPhieu(b, () => { ds = null; l.refresh(); lay(l); }); }
            }
        });
        lay(L);
    }

    function moSuaPhieu(b, xong) {
        const ngay = ngayVN(ngayCua(b));
        let mo = 'dang', luuRoi = false;
        daSua = false;
        const L = N.open({
            title: 'Sửa phiếu ' + ngay, x: true, live: true,
            dirty: () => (daSua && !luuRoi ? { title: 'Hủy sửa phiếu?', text: 'Những chỗ vừa sửa chưa lưu vào phiếu này sẽ mất.', ok: 'Hủy sửa', cancel: 'Sửa tiếp' } : false),
            leave: () => { if (C.editing()) C.closeBatch(); daSua = false; napLuc = 0; if (luuRoi) xong(); },
            body: () => {
                if (mo === 'dang') return loading('Đang mở phiếu…');
                const ds = C.products();
                return box('y', `<b>Đang sửa phiếu cũ.</b> Chỉ đổi phiếu này, định mức giữ nguyên. Ngày giờ ghi vẫn là ${ngay} ${gioCua(b)}, giá vốn tính lại theo giá nhập tới lúc đó.`) + tinhLai(ds) + dauDs(ds.length, 'Chạm để sửa') + ds.map(theSp).join('');
            },
            foot: () => { const ds = mo ? [] : C.products(); return ds.length ? foot(btn('Hủy sửa', 'out', '', '_dong') + btn('Lưu thay đổi', 'pri', 'ok', 'luu'), chanTong(ds)) : ''; },
            on: {
                sp: id => moSp(Number(id)),
                tinhlai: () => C.retryFailedCosts(),
                luu: async (id, l) => {
                    await choTinh();
                    if (C.products().some(hong)) { N.toast('Còn nguyên liệu chưa tính được giá vốn. Bấm Tính lại.', 'r'); return; }
                    const r = await C.saveBatch();
                    if (!r || !r.success) throw new Error((r && r.message) || 'Chưa lưu được phiếu. Thử lại.');
                    luuRoi = true;
                    l.close();
                    const h = (r.tea_scent_warnings || []).map(w => w.material_name);
                    N.toast(`Đã lưu phiếu ${ngay}.` + (h.length ? ` Nên ủ thêm ${noi(h)}.` : ''));
                }
            }
        });
        C.openBatch(b).then(ds => {
            if (!ds.length) throw new Error('Phiếu này không còn, có thể vừa bị xóa.');
            mo = '';
            L.refresh();
        }).catch(err => { L.close(); N.fail(err); });
    }

    /* =================================================================
     *  GHI GIÁ VỐN TỰ ĐỘNG (quản trị)
     * ================================================================= */
    function moCaiDat() {
        const url = '?mod=inventory_management&controllers=inventory_management&action=investment_auto_cost_';
        let c = null, cu = '', thieu = [];
        const khoa = () => c.bat + '|' + c.bao;
        const L = N.open({
            title: 'Ghi giá vốn tự động',
            dirty: () => !!c && khoa() !== cu,
            body: () => (!c ? loading() : sec('Cài đặt', tick('bat', c.bat, 'Bật ghi giá vốn tự động', 'Ghi, sửa hay xóa sản lượng thì máy tự tính lại giá vốn của ngày đó') + tick('bao', c.bao, 'Báo khi thiếu công thức', 'Vẫn ghi giá vốn, kèm thông báo cho quản trị'))
                + (thieu.length ? sec(`Chưa có công thức · ${thieu.length}${thieu.length >= 50 ? '+' : ''}`, thieu.map(t => line(e(t), 'Chỉ tính chi phí sản xuất')).join('')) : '')
                + box('g', 'Bật rồi bấm Lưu thì máy tính lại luôn giá vốn hôm nay. Bạn vẫn vào xem lại và sửa được như thường.')),
            foot: () => (c ? foot(btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu')) : ''),
            change: (k, x) => { c[k] = x.checked; },
            on: {
                luu: (id, l) => N.post(url + 'save', { is_active: c.bat ? 1 : '', warn_no_bom: c.bao ? 1 : '', sync_date: c.bat ? homNay() : '' }).then(r => {
                    if (!r || !r.ok) throw new Error((r && r.message) || 'Lưu thất bại.');
                    D.autoCost = c.bat;
                    cu = khoa();
                    napLuc = 0;
                    l.close();
                    N.toast(c.bat ? `Đã bật. Vừa tính lại giá vốn hôm nay cho ${Number(r.synced) || 0} sản phẩm.` : 'Đã lưu. Ghi giá vốn tự động đang tắt.');
                    return C.reloadHistory();
                })
            }
        });
        N.post(url + 'config').then(r => {
            if (!r || !r.ok) throw new Error((r && r.message) || 'Chưa mở được cài đặt.');
            const g = r.config || {};
            c = { bat: Number(g.is_active) === 1, bao: r.config ? Number(g.warn_no_bom) === 1 : true };
            cu = khoa();
            thieu = r.no_bom || [];
            L.refresh();
        }).catch(err => { L.close(); N.fail(err); });
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    N.start(manDau, { ra: C.relayout });
    document.addEventListener('ip:changed', N.refresh);
    document.addEventListener('je:blocks-ready', N.refresh);

    // Điện thoại hay để màn mở cả ngày: quay lại sau hơn 3 phút mà đang ở màn đầu, không dở việc gì thì lấy số mới.
    let xemLuc = Date.now();
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { xemLuc = Date.now(); return; }
        if (Date.now() - xemLuc < 180000 || !N.onPhone() || N.layers.length > 1 || daSua || C.editing()) return;
        C.reloadHistory().catch(() => {});
        nap(C.now());
    });
})();
