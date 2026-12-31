/* =====================================================================
 *  ĐẶT HÀNG NGUYÊN VẬT LIỆU — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, khung trượt:             NVM     (public/js/shared/mobile_app.js)
 *    · Số liệu, cách tính, lệnh ghi, ảnh phiếu:  OM_CORE (order_material.js) — đúng những hàm bản máy tính đang dùng.
 *    · Ngày, số lượng kèm đơn vị, gửi ảnh:       NVPhieu (public/js/shared/mobile_receipt.js)
 *    · Đơn đã lưu, gọi nhà cung cấp, thông tin in: NVDon (public/js/shared/mobile_order.js) — chung với Đặt hàng cà phê.
 *  Đơn đang soạn chính là đơn đang mở ở bản máy tính (đang ẩn). Máy tự nhớ nên đóng trang rồi mở lại vẫn còn.
 *
 *  Màn đầu → Chọn nhà cung cấp → Hàng của nhà cung cấp → Đơn đặt hàng → Xem phiếu trước khi lưu → Kết quả
 *          → Đơn đã lưu → Một đơn → Sửa đơn · Đã nhận hàng · Đặt lại · Gửi ảnh · Xóa
 *          → Thông tin in trên đơn → Chữ ký trên đơn
 *  Hàng của nhà cung cấp → Phân tích một món (Tính lượng cần · Báo cáo định mức) · Nhắc lịch · Tồn tối thiểu · Thông tin nhà cung cấp
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.OM_CORE, P = window.NVPhieu;
    if (!N || !C || !P || !window.NVDon) return;

    const { e, nf, tien, so, oSo, norm, ngayVN, homNay, ic, goIc, btn, mini, foot, sec, row, line, menu, chip, box, searchIn, tabs, empty, loading, field, step, paging } = N;
    const { thu, dm, luong, nr, con, veLai, chuaTai } = P;

    N.css(`.dvn{height:46px;min-width:88px;max-width:42%;flex:none;padding:0 10px;border:1px solid var(--vien2);border-radius:10px;background:var(--the);color:var(--lachu);font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px}.dvn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dvn:active{background:var(--xam)}
.mini.da{background:var(--chon);border-color:var(--g2);opacity:1}
.dung,.o6{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--vien)}.dung{text-align:center;margin-top:12px;padding-top:10px}.sum .dung small{margin:0}.dung b{display:block;font-size:15.5px;margin-top:2px;overflow-wrap:anywhere}
.o6{gap:10px 0;margin-top:9px;padding-top:9px}.o6 small{display:block}.o6 b{font-size:14px;font-weight:600;overflow-wrap:anywhere}.dung span+span,.o6 span:not(:nth-child(3n+1)){border-left:1px solid var(--vien)}.o6 span:not(:nth-child(3n+1)){padding-left:10px}`);

    /* ---------- Nhà cung cấp ---------- */
    const tenNcc = () => (C.supplier() || {}).supplier_name || '';
    let dsNcc = null, hoiNcc = null;        // dsNcc: danh mục nhà cung cấp, null = chưa tải được
    /** Danh mục nhà cung cấp, tải một lần cho cả màn. moi: hỏi lại máy chủ. */
    function taiNcc(moi) {
        if (!hoiNcc || moi) {
            const h = hoiNcc = C.suppliers().then(ds => { dsNcc = ds; N.refresh(); return ds; });
            h.catch(() => { if (hoiNcc === h) hoiNcc = null; });
        }
        return hoiNcc;
    }
    const ncc = id => (dsNcc || []).find(n => n.id === Number(id));
    const taiNgam = () => { taiNcc().catch(() => {}); };        // chưa có mạng thì bấm Gọi sẽ tải lại

    const D = window.NVDon(C, {
        ncc: id => (dsNcc ? ncc(id) || null : undefined), taiNcc: id => taiNcc().then(() => ncc(id) || null),
        soan: () => (C.items().length ? C.items().length + ' mặt hàng' : '')
    }), { goi, ngay, SL_TOI_DA } = D;

    /* ---------- Hàng hóa ----------
     * Món trong danh sách của nhà cung cấp: { id, display_name, common_name, unit, stock, min_quantity, usage_window, lead_days, warn, last_qty }
     * Dòng của đơn đang soạn:               { material_id, name, unit, qty, origUnit, per } · dòng của đơn đã lưu: { material_id, name, unit, qty, orig_unit, orig_qty } */
    const mon = mid => C.materials().find(m => m.id === mid);
    const trongDon = mid => C.items().some(it => it.material_id === mid);
    const nenDat = m => m.warn && m.min_quantity > 0;       // bỏ cảnh báo là đặt mức về 0; tồn âm thì máy chủ vẫn báo thấp hơn 0
    const chuSl = (n, dv) => nf(n) + (dv ? ' ' + dv : '');  // số lượng trong câu báo, tiêu đề (chữ thường, không phải HTML)
    const lanTruoc = m => (m.last_qty > 0 ? 'lần trước đặt ' + luong(m.last_qty, m.unit) : 'chưa đặt lần nào');
    const dongHang = it => row(e(it.name), luong(it.qty, it.unit) + (it.orig_qty > 0 ? `<small>bằng ${luong(it.orig_qty, it.orig_unit)}</small>` : ''));

    /* ---------- Đơn đang soạn, đơn đã lưu ---------- */
    /** Nội dung đơn đang soạn viết thành một chuỗi: so hai lúc xem có gì đổi không. */
    const chup = () => JSON.stringify(C.items().map(it => [it.material_id, it.unit, it.qty, C.stockQty(it)]));
    const donLuu = id => C.orders().find(o => o.id === id);

    const anhDon = o => D.anh([o.supplier_name, o.created_at.slice(0, 10), o.order_items.map(it => [it.name, it.unit, it.qty])], () => C.orderPng(o));
    const guiAnhDon = o => P.guiAnh({ title: 'Đơn đặt hàng', tep: D.tenTep('don-dat-hang', o.supplier_name, o.created_at), anh: () => anhDon(o) });

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    const manDau = {
        title: 'Đặt hàng nguyên vật liệu',
        live: true,
        body: () => {
            const cho = C.orders().filter(o => !o.received).length;
            return sec('Nhập liệu', menu('plus', 'Lập đơn đặt hàng', 'Chọn nhà cung cấp, chọn hàng', { do: 'moi', c: 'cg' })
                    + (C.items().length ? menu('clock', 'Đơn đang soạn dở', D.moTaSoan(), { do: 'do', n: 1 }) : ''))
                + sec('Xem', searchIn('Tìm nhà cung cấp…', 'tim')
                    + menu('truck', 'Đơn chờ nhận hàng', cho ? 'Đã lưu, hàng chưa về' : 'Không có đơn nào đang chờ', { do: 'cho', n: cho, red: 1, c: 'co' })
                    + menu('hist', 'Đơn đã lưu', `${C.orders().length} đơn gần nhất`, { do: 'luu', c: 'cb' }))
                + sec('Cài đặt', menu('gear', 'Thông tin in trên đơn', 'Tên công ty, liên hệ, chữ ký', { do: 'in' }));
        },
        foot: () => foot(btn('Lập đơn đặt hàng', 'pri', 'plus', 'moi')),
        on: {
            moi: () => moChonNcc(),
            do: () => moDon(),
            tim: id => moChonNcc({ noi: id === 'noi', focus: true }),
            cho: () => moDaLuu('cho'),
            luu: () => moDaLuu('tat'),
            in: () => D.moTtDon()
        }
    };

    /* =================================================================
     *  CHỌN NHÀ CUNG CẤP
     * ================================================================= */
    function moChonNcc(o) {
        let kw = '', hong = false;
        const tai = L => taiNcc(true).then(() => { hong = false; }, err => { hong = true; if (con(L)) { L.refresh(); N.fail(err); } });
        const khop = (n, k) => norm(n.supplier_name).indexOf(k) >= 0 || (/^\d+$/.test(k.replace(/[\s.+-]/g, '')) && String(n.phone_number || '').replace(/\D/g, '').indexOf(k.replace(/\D/g, '')) >= 0);
        const L0 = N.open({
            title: 'Chọn nhà cung cấp', x: true, live: true,
            search: { ph: 'Gõ hoặc nói tên nhà cung cấp…', focus: !!(o && o.focus), noi: !!(o && o.noi), input: (v, L) => { kw = v; L.refresh(); } },
            body: L => {
                const k = norm(kw), gan = k ? [] : D.ganDay();
                const tren = gan.length ? sec('Vừa đặt gần đây', gan.map(D.dongNcc).join('')) : '';
                if (!dsNcc) return tren + (hong ? chuaTai('Chưa tải được danh mục nhà cung cấp') : loading('Đang tải nhà cung cấp…'));
                const ds = k ? dsNcc.filter(n => khop(n, k)) : dsNcc, p = paging(L, ds, 20);
                return (L.page > 1 ? '' : tren)
                    + (ds.length ? sec(`${k ? 'Tìm thấy' : 'Tất cả nhà cung cấp'} · ${ds.length}`, p.ds.map(D.dongNcc).join('')) + p.html
                        : empty('find', 'Không tìm thấy nhà cung cấp', k ? `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.` : ''));
            },
            on: {
                lai: (id, L) => { hong = false; L.refresh(); return tai(L); },
                chon: async (id, L) => {
                    const s = C.supplier(), n = ncc(id) || D.ganDay().find(x => x.id === Number(id)), cung = s && Number(s.id) === n.id;
                    if (cung && N.layers.length > 2) { L.close(); return; }          // bấm "Đổi nhà cung cấp" rồi chọn lại đúng nơi đang đặt
                    if (s && !cung && C.items().length && !await D.hoiBoSoan({
                        title: 'Đổi nhà cung cấp?', html: box('y', 'Mỗi đơn chỉ của một nhà cung cấp. Đổi sang nơi khác thì <b>danh sách hàng này bị bỏ</b>.'),
                        ok: 'Bỏ đơn, đổi', icon: 'swap', cancel: 'Giữ đơn này'
                    })) return;
                    C.pick({ id: n.id, supplier_name: n.supplier_name }).catch(() => {});        // tải hỏng thì màn kế báo
                    N.root();
                    moHang({ vuaTai: true });
                }
            }
        });
        tai(L0);
    }

    /* =================================================================
     *  HÀNG CỦA NHÀ CUNG CẤP
     * ================================================================= */
    /** o.tren: mở từ màn đơn (đang soạn, đang sửa), đóng lại là về màn đó · o.vuaTai: danh sách đang tải sẵn, khỏi hỏi lại. */
    function moHang(o) {
        const tich = new Set();
        let tab = 'tat', kw = '', dang = true, hong = false;
        const tai = (L, san) => {
            dang = true; hong = false;
            return (san ? C.ready() : C.pick(C.supplier())).catch(err => { hong = true; if (con(L)) N.fail(err); }).then(() => { dang = false; N.refresh(); });
        };
        const khop = m => { const k = norm(kw); return !k || norm(m.display_name + ' | ' + m.common_name).indexOf(k) >= 0; };
        const xemDon = L => { L.close(); if (!o.tren) moDon(); };

        const dong = m => {
            const co = trongDon(m.id), nen = nenDat(m), truoc = m.last_qty > 0 ? `Lần trước ${luong(m.last_qty, m.unit)}` : 'Chưa đặt lần nào';
            return '<div class="hh">' + D.nutTich(co || tich.has(m.id), 'tich', m.id, `<span class="mt"><b>${e(m.display_name)}</b><small>${co ? 'Đã trong đơn' : nen ? `<b class="dt">Nên đặt</b> · ${truoc.charAt(0).toLowerCase() + truoc.slice(1)}` : truoc}</small></span>`
                + `<span class="nr"><small>Tồn</small><b style="font-size:14.5px"${m.stock > 0 ? '' : ' class="hetton"'}>${luong(m.stock, m.unit)}</b></span>`, co) + D.nutPhu('info', 'xem', m.id, 'Phân tích ' + m.display_name) + '</div>';
        };
        const theNen = m => `<section class="sec sp"><div class="sph"><b>${e(m.display_name)}</b>${chip('Nên đặt', 'r')}</div><div class="spq">Tồn <b>${luong(m.stock, m.unit)}</b>, dưới mức tối thiểu ${luong(m.min_quantity, m.unit)}</div>`
            + (m.lead_days ? `<div class="spq">Dự kiến về sau ${nf(m.lead_days)} ngày</div>` : '')
            + `<div class="hai2">${mini('Nhắc lịch', 'cal', { do: 'nhac', id: m.id })}${trongDon(m.id) ? mini('Đã trong đơn', 'ok', { do: 'vao', id: m.id, off: true }).replace('"mini"', '"mini da"') : mini('Thêm vào đơn', 'plus', { do: 'vao', id: m.id })}</div></section>`;

        const RUOT = {
            tat: (L, ds) => {
                const p = paging(L, ds, 20);
                return ds.length ? sec('', p.ds.map(dong).join('')) + p.html + `<p class="hint">Bấm ${ic('info', 15, 'var(--lachu)').replace('style="', 'style="vertical-align:-3px;')} để xem đã dùng bao nhiêu, sản phẩm nào cần món này.</p>`
                    : kw ? empty('find', 'Không có món nào khớp', 'Thử gõ ngắn hơn hoặc chữ khác. Món đang ẩn thì xem ở mục Tạm ẩn.') : empty('box', 'Nhà cung cấp này chưa có nguyên vật liệu');
            },
            nen: (L, ds) => {
                const p = paging(L, ds, 20);
                return (ds.length ? p.ds.map(theNen).join('') + p.html : empty('ok', 'Chưa có món nào cần đặt')) + '<p class="hint">Máy báo khi tồn thấp hơn mức tối thiểu bạn đã đặt và nguyên vật liệu còn đang dùng.</p>';
            },
            an: (L, ds) => (ds.length ? sec('', ds.map(m => line(e(m.display_name), 'Kho vẫn giữ nguyên số tồn', mini('Mở lại', 'ok', { do: 'hien', id: m.id }))).join('')) : empty('ok', kw ? 'Không có món ẩn nào khớp' : 'Chưa ẩn món nào'))
                + '<p class="hint">Món tạm ẩn chỉ ẩn trong danh sách của nhà cung cấp này. Muốn ẩn thêm món thì bấm nút (i) của món đó rồi mở nút ⋮.</p>'
        };
        const L0 = N.open({
            title: tenNcc, live: true,
            more: L => themNcc(L),
            dirty: () => tich.size > 0 && { title: 'Bỏ các món vừa tích?', text: `${tich.size} mặt hàng đã tích chưa thêm vào đơn.`, ok: 'Bỏ', cancel: 'Chọn tiếp' },
            search: { ph: 'Tìm nguyên vật liệu…', input: (v, L) => { kw = v; if (v && tab === 'nen') tab = 'tat'; L.refresh(); } },
            body: L => {
                const co = C.materials(), DS = { nen: co.filter(m => nenDat(m) && khop(m)), tat: co.filter(khop), an: C.hidden().filter(m => khop(m)) };
                tich.forEach(id => { if (trongDon(id) || !mon(id)) tich.delete(id); });         // vừa thêm vào đơn hoặc vừa ẩn ở màn khác
                if (!co.length && !C.hidden().length && (dang || hong)) return dang ? loading('Đang tải hàng của nhà cung cấp…') : chuaTai('Chưa tải được danh sách hàng');
                return tabs([['nen', `Nên đặt ${DS.nen.length}`], ['tat', `Tất cả ${DS.tat.length}`], ['an', `Tạm ẩn ${DS.an.length}`]], tab, 'tab') + RUOT[tab](L, DS[tab]);
            },
            foot: () => {
                const n = C.items().length;
                const nut = tich.size ? btn(`Thêm ${tich.size} mặt hàng`, 'pri', 'plus', 'them')
                    : (tab === 'nen' ? btn('Tồn tối thiểu', 'out', 'gear', 'muc') : '') + (n ? btn(`Xem đơn · ${n}`, 'pri', 'go', 'don') : tab === 'tat' && C.materials().length ? btn('Tích món cần thêm', 'pri', '', { do: 'them', off: true }) : '');
                return nut && foot(nut);
            },
            on: {
                lai: (id, L) => { dang = true; L.refresh(); return tai(L); },
                tab: (id, L) => { tab = id; L.page = 1; L.refresh(); L.$('main').scrollTop = 0; },
                tich: (id, L) => { if (!tich.delete(Number(id))) tich.add(Number(id)); L.refresh(); },
                xem: id => moPhanTich(Number(id)),
                them: (id, L) => { C.materials().filter(m => tich.has(m.id)).forEach(m => C.add(m.id)); tich.clear(); xemDon(L); N.refresh(); },
                don: (id, L) => xemDon(L),
                muc: () => moToiThieu(),
                nhac: id => moNhac(mon(Number(id))),
                vao: id => { C.add(Number(id)); N.refresh(); },
                hien: id => { const m = C.hidden().find(x => x.id === Number(id)); return C.unhide(m.id).then(() => { veLai(); N.toast(`Đã mở lại ${m.display_name}.`); }); }
            }
        });
        taiNgam();
        tai(L0, o.vuaTai);
    }

    async function themNcc(L) {
        const s = C.supplier(), n = ncc(s.id);
        const v = await N.options({
            title: tenNcc(),
            items: [{ id: 'goi', i: 'phone', t: 'Gọi nhà cung cấp', s: n ? e(n.phone_number) || 'Chưa có số điện thoại' : '' }, { id: 'tt', i: 'user', t: 'Thông tin nhà cung cấp', s: 'Điện thoại, email, địa chỉ' },
                { id: 'muc', i: 'gear', t: 'Tồn tối thiểu', s: 'Mức để máy báo nên đặt' }].concat(C.editing() ? [] : [{ id: 'doi', i: 'swap', t: 'Đổi nhà cung cấp', s: 'Mở danh sách nhà cung cấp' }])
        });
        if (v === 'goi') await goi(s.id);
        if (v === 'tt') D.moTtNcc(Number(s.id));
        if (v === 'muc') moToiThieu();
        if (v === 'doi') moChonNcc();
    }

    /** Lời nhắc "Order {tên}" vào lịch của người đang dùng. */
    function moNhac(m) {
        N.sheet({
            title: 'Nhắc đặt ' + m.display_name,
            body: () => C.reminders.map(([t, n, dv], i) => { const k = C.reminderDate(n, dv); return line(e(t.charAt(0) + t.slice(1).toLowerCase()), `${thu(k)}, ${ngayVN(k)}`, goIc, { i: 'cal', do: 'dat', id: i }); }).join('')
                + '<p class="hint">Lời nhắc chỉ vào lịch của bạn. Ngày đó đã có lời nhắc giống vậy thì máy không thêm nữa.</p>',
            foot: () => btn('Đóng', 'out', '', '_dong'),
            on: {
                dat: (i, L) => C.remind(m, C.reminders[i][1], C.reminders[i][2]).then(r => {
                    if (!r.dup && !r.ok) throw new Error('Chưa thêm được lời nhắc. Thử lại.');
                    L.close();
                    N.toast(r.dup ? `Lịch ngày ${dm(r.date)} đã có lời nhắc “${r.content}”, máy không thêm nữa.` : `Đã ghi vào lịch ngày ${dm(r.date)}: “${r.content}”.`);
                })
            }
        });
    }

    /* =================================================================
     *  ĐƠN ĐẶT HÀNG: soạn đơn mới, hoặc sửa đơn đã lưu
     * ================================================================= */
    /** o.sua: đơn đã lưu đang sửa · o.dau: chup() lúc vừa mở đơn đó · o.gop: số lượng lấy từ đơn đang soạn, sửa xong thì bỏ đơn đang soạn. */
    function moDon(o) {
        const sua = o && o.sua, cu = new Map((sua ? sua.order_items : []).map(it => [it.material_id, it]));
        const item = mid => C.items().find(it => it.material_id === mid);
        /** Dòng nhỏ dưới ô số lượng: quy ra kho, và (đang sửa) số đơn đang lưu. */
        function phu(it) {
            const kho = it.origUnit && it.unit !== it.origUnit ? C.stockQty(it) : null, c = cu.get(it.material_id), ds = [];
            if (kho > 0) ds.push(`Bằng ${luong(kho, it.origUnit)} trong kho`);
            else if (kho === 0 && it.qty > 0) ds.push(`<span class="or">Chưa ghi bằng bao nhiêu ${e(it.origUnit)} trong kho</span>`);
            if (sua && !c) ds.push('Mới thêm vào đơn');
            else if (c && (c.qty !== it.qty || c.unit !== it.unit)) ds.push('Đơn đang lưu ' + luong(c.qty, c.unit));
            return ds.map(t => `<div class="spq">${t}</div>`).join('');
        }
        const the = it => {
            const m = mon(it.material_id);
            return `<section class="sec sp"><div class="sph"><b>${e(it.name)}</b><button type="button" class="bo" data-do="bo" data-id="${it.material_id}" aria-label="Bỏ ${e(it.name)} khỏi đơn">${ic('x', 20)}</button></div>`
                + (m ? `<div class="spq">Tồn ${luong(m.stock, m.unit)} · ${lanTruoc(m)}</div>` : '')
                + `<div class="dat">${D.buocSl(it.material_id, it.qty, it.name)}<button type="button" class="dvn" data-do="dv" data-id="${it.material_id}" aria-label="Đổi đơn vị của ${e(it.name)}"><span>${e(it.unit) || 'Đơn vị'}</span>${ic('swap', 17)}</button></div>`
                + `<div data-p="phu${it.material_id}">${phu(it)}</div></section>`;
        };
        const thieu = () => C.items().filter(it => !(it.qty > 0));

        async function capNhat(L) {
            if (chup() === o.dau) { L.close(); N.toast('Đơn không có gì thay đổi.'); return; }
            if (thieu().length) { moThieuSl(thieu(), L); return; }
            const r = await C.submit();
            if (!r.success) throw new Error(r.message || 'Máy chủ chưa lưu được. Thử lại.');
            const co = !!donLuu(sua.id);
            C.endEdit();
            if (o.gop && co) C.clear();
            L.close();
            N.toast(co ? `Đã cập nhật đơn ${ngay(sua)}.` : 'Đơn này vừa bị xóa ở máy khác, phần sửa không lưu được.', co ? '' : 'r');
        }
        N.open(Object.assign(D.oSl((mid, n, L) => { C.setQty(mid, n); L.set('phu' + mid, phu(item(mid))); }), {
            sua: !!sua, live: true, x: !!sua,
            title: sua ? 'Sửa đơn ' + ngay(sua) : 'Đơn đặt hàng',
            more: sua ? null : L => xoaNoiDung(L),
            dirty: () => !!sua && chup() !== o.dau && { title: 'Bỏ phần đang sửa?', text: 'Những chỗ vừa sửa trong đơn chưa được lưu.', ok: 'Bỏ phần sửa', cancel: 'Sửa tiếp' },
            leave: () => { if (sua && C.editing()) C.endEdit(); N.refresh(); },
            body: () => {
                const ds = C.items();
                return sec('', row('Nhà cung cấp', e(tenNcc()) || 'Chưa chọn', sua ? { i: 'lock' } : { i: 'go', do: 'ncc' }))
                    + (sua ? '<p class="hint">Đang sửa thì không đổi được nhà cung cấp. Đặt nơi khác thì lập đơn mới.</p>' : '')
                    + (ds.length ? ds.map(the).join('') : empty('box', 'Đơn chưa có mặt hàng nào', sua ? 'Muốn bỏ cả đơn thì thoát ra rồi bấm Xóa đơn ở nút ⋮.' : 'Bấm Thêm hàng để chọn hàng của nhà cung cấp này.'))
                    + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm hàng</button>`;
            },
            foot: () => { const n = C.items().length; return foot(sua ? btn('Hủy sửa', 'out', '', '_dong') + btn('Cập nhật đơn', 'pri', 'ok', { do: 'luu', off: !n }) : btn('Xem phiếu và lưu', 'pri', 'go', { do: 'xem', off: !n }), `<div class="ft"><span>Số mặt hàng</span><b>${n}</b></div>`); },
            on: {
                ncc: () => moChonNcc(),
                them: () => (C.supplier() ? moHang({ tren: true }) : moChonNcc()),
                dv: id => moDoiDv(item(Number(id))),
                bo: async id => {
                    const it = item(Number(id));
                    if (it.qty > 0 && !await N.ask({ title: 'Bỏ khỏi đơn?', text: `<b>${e(it.name)}</b><br>${luong(it.qty, it.unit)}`, ok: 'Bỏ', kind: 'dan', icon: 'bin', cancel: 'Giữ lại' })) return;
                    C.remove(it.material_id);
                    veLai();
                    N.toast(`Đã bỏ ${it.name} khỏi đơn.`);
                },
                xem: (id, L) => { if (!C.supplier()) moChonNcc(); else if (thieu().length) moThieuSl(thieu(), L, moXemPhieu); else moXemPhieu(); },
                luu: (id, L) => capNhat(L)
            }
        }));
        if (C.supplier()) C.ready().then(() => N.refresh(), () => {});          // để có dòng Tồn, lần trước đặt
    }

    async function xoaNoiDung(L) {
        const v = await N.options({ title: 'Đơn đặt hàng', items: [{ id: 'xoa', i: 'bin', red: 1, t: 'Xóa nội dung đơn', s: 'Hỏi lại trước khi xóa', off: !C.items().length }] });
        if (!v || !await D.hoiXoaHet()) return;
        C.clear();
        L.close();
        N.toast('Đã xóa nội dung đơn.');
    }

    /** ds: những dòng chưa có số lượng · LDon: màn đơn ở dưới · tiep: bỏ các món đó xong thì làm tiếp việc này. */
    const moThieuSl = (ds, LDon, tiep) => D.thieuSl({
        vat: 'món',
        ds: ds.map(it => { const m = mon(it.material_id); return [e(it.name), m ? `Tồn ${luong(m.stock, m.unit)} · ${lanTruoc(m)}` : '']; }),
        bo: () => { ds.forEach(it => C.remove(it.material_id)); N.refresh(); if (tiep && C.items().length) tiep(); },
        L: LDon, o: 'sl' + ds[0].material_id
    });

    /** Đổi đơn vị ghi trên đơn (4 bao thay cho 100 kg). Lượng theo đơn vị kho đi kèm để tính tiền và gợi ý lần sau. */
    function moDoiDv(it) {
        const kg = it.origUnit, du = C.stockQty(it);            // du: lượng trong kho đang ứng với dòng này, 0 = chưa rõ
        let dv = it.unit, sl = it.qty || NaN, daGo = false, kho = null;       // kho: chữ người dùng tự ghi ở ô "trong kho", null = máy tự tính
        const cuDv = () => dv === it.unit, laGoc = () => !kg || norm(dv) === norm(kg);
        const may = () => (cuDv() ? Math.round((it.per || 0) * (sl > 0 ? sl : 0) * 1000) / 1000 : du);
        const trongKho = () => (laGoc() ? sl : kho === null ? may() : kho.trim() === '' ? 0 : so(kho));
        const khoiKho = () => (laGoc() ? '' : kho === null && may() > 0 ? row('Bằng trong kho', luong(may(), kg), { i: 'pen', do: 'suakho' })
            : field(`Bằng bao nhiêu ${e(kg)} trong kho`, 'kho', kho === null ? '' : kho, 'so', { ph: 'Chưa rõ thì để trống' }));
        const nhac = () => (laGoc() ? 'Gõ đơn vị nhà cung cấp hay dùng, ví dụ bao, thùng, cuộn.' : trongKho() > 0 ? `Chỉ đổi cách ghi trên đơn này. Lần đặt sau máy vẫn gợi ý ${luong(trongKho(), kg)}.`
            : 'Để trống vẫn lưu được, nhưng giá trị dự kiến chưa đúng và lần sau máy không gợi ý số lượng.');
        N.sheet({
            title: 'Đổi đơn vị trên đơn',
            body: () => `<p class="p"><b>${e(it.name)}</b>${kg ? ` · kho đang tính theo ${e(kg)}` : ''}</p>` + field('Đơn vị ghi trên đơn', 'dv', dv, 'chu', { max: 30 }) + field('Số lượng ghi trên đơn', 'sl', sl || '', 'so')
                + `<div data-p="kho">${khoiKho()}</div><p class="hint" data-p="nhac">${nhac()}</p>`,
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Áp dụng', 'pri', 'ok', 'ap'),
            input: (f, x, L) => {
                if (f === 'kho') kho = x.value;
                if (f === 'sl') { daGo = true; sl = so(x.value); }
                if (f === 'dv') {
                    dv = x.value.trim();
                    if (!daGo) { sl = (cuDv() ? it.qty : laGoc() ? du : 0) || NaN; L.$('[data-f="sl"]').value = oSo(sl); }       // đổi kg thành bao mà để nguyên số 100 thì thành 100 bao: bắt gõ lại
                }
                if (f !== 'kho') L.set('kho', khoiKho());
                L.set('nhac', nhac());
            },
            on: {
                suakho: (id, L) => { kho = oSo(may()); L.set('kho', khoiKho()); L.$('[data-f="kho"]').focus(); },
                ap: (id, L) => {
                    const thieu = (t, f) => { N.toast(t, 'r'); L.$(`[data-f="${f}"]`).focus(); };
                    if (!dv) return thieu('Gõ đơn vị ghi trên đơn.', 'dv');
                    if (!(sl > 0 && sl <= SL_TOI_DA)) return thieu('Gõ số lượng ghi trên đơn, ví dụ 4.', 'sl');
                    if (!(trongKho() >= 0 && trongKho() <= SL_TOI_DA)) return thieu(`Số ${kg} trong kho chưa đúng. Gõ số, ví dụ 100.`, 'kho');
                    C.convert(it.material_id, kg && laGoc() ? kg : dv, Math.round(sl * 1000) / 1000, trongKho());
                    L.close();
                    N.refresh();
                    return null;
                }
            }
        });
    }

    /* =================================================================
     *  XEM PHIẾU, LƯU ĐƠN
     * ================================================================= */
    const raDon = it => { const khac = it.origUnit && it.unit !== it.origUnit; return { material_id: it.material_id, name: it.name, unit: it.unit, qty: it.qty, orig_unit: khac ? it.origUnit : '', orig_qty: khac ? C.stockQty(it) : 0 }; };
    function moXemPhieu() {
        const don = { supplier_name: tenNcc(), order_items: C.items().map(raDon), created_at: homNay() };
        D.xemPhieu({ anh: () => anhDon(don), duoi: hong => (hong ? sec(`${e(don.supplier_name)} · ${don.order_items.length} mặt hàng`, don.order_items.map(dongHang).join('')) : ''), luu: luuDon });
    }

    const noiDung = (sid, ds) => JSON.stringify([Number(sid), ds.map(it => [it.material_id, it.unit, it.qty]).sort((a, b) => a[0] - b[0])]);
    const boHang = ds => [...new Set(ds.map(it => it.material_id))].sort((a, b) => a - b).join();
    let treo = '';          // nội dung đơn của lần bấm Lưu bị mất kết nối: có thể máy chủ đã lưu rồi
    async function luuDon() {
        const nay = noiDung(C.supplier().id, C.items());
        let r;
        try { r = await C.submit(); } catch (err) { treo = nay; throw err; }
        if (r.success) { xongDon(donLuu(r.id)); return; }
        if (!r.duplicate) throw new Error(r.message || 'Máy chủ chưa lưu được đơn. Thử lại.');
        await C.reloadOrders();
        N.refresh();
        const cu = C.orders().find(o => Number(o.supplier_id) === Number(C.supplier().id) && boHang(o.order_items) === boHang(C.items()));
        if (cu && treo === nay && noiDung(cu.supplier_id, cu.order_items) === nay) xongDon(cu, true);
        else moTrung(cu);
    }
    /** Đơn o đã nằm trong Đơn đã lưu: dọn đơn đang soạn, mở màn Kết quả. truoc: lưu từ lần bấm trước, chỉ mất câu trả lời. */
    function xongDon(o, truoc) {
        treo = '';
        C.clear();
        taiNgam();
        D.ketQua({ don: o, cau: 'Đã lưu đơn đặt hàng', tien: o.total_value, dem: o.item_count + ' mặt hàng', hang: o.order_items.map(dongHang).join(''), truoc, nua: () => moChonNcc(), gui: () => guiAnhDon(o) });
    }
    /** Máy chủ không lưu hai đơn cùng nhà cung cấp, cùng bộ mặt hàng trong một ngày. */
    function moTrung(o) {
        N.sheet({
            title: 'Hôm nay đã có đơn giống vậy',
            body: () => (o ? line(e(o.supplier_name), `Lưu lúc ${D.gio(o)} hôm nay · ${o.item_count} mặt hàng`, D.nhan(o), { i: 'truck' }) : '')
                + `<p class="hint">Cùng nhà cung cấp và cùng mặt hàng trong ngày thì máy không lưu đơn thứ hai, kể cả khi khác số lượng. ${o && o.received ? 'Đơn đó đã nhận hàng rồi. Đặt thêm thì thêm hoặc bớt một món, hoặc để sang ngày mai.' : 'Muốn đổi số lượng thì sửa đơn đã lưu.'}</p>`,
            foot: () => btn('Quay lại', 'out', '', '_dong') + (!o ? '' : o.received ? btn('Xem đơn đã lưu', 'pri', 'go', 'xem') : btn('Sửa đơn đã lưu', 'pri', 'pen', 'sua')),
            on: {
                xem: () => { N.root(); moDonLuu(o.id); },
                sua: () => moSua(o.id, C.items().map(it => ({ mid: it.material_id, dv: it.unit, sl: it.qty, kho: C.stockQty(it) })))
            }
        });
    }

    /* =================================================================
     *  ĐƠN ĐÃ LƯU
     * ================================================================= */
    const moDaLuu = tab => D.moDaLuu({
        tab, ph: 'Tìm nhà cung cấp, nguyên vật liệu…', mo: moDonLuu,
        ten: o => o.order_items.map(it => it.name),
        hang: (o, k) => {           // "Trà lài 60 kg, Trà BOP 10 kg và 4 món khác"
            const { ds, khac } = D.vaiMon(o.order_items, it => it.name, k);
            return `<div class="lst" style="font-weight:500">${ds.map(it => `${e(it.name)} ${luong(it.qty, it.unit)}`).join(', ')}${khac ? ` và ${khac} món khác` : ''}</div>`;
        },
        tien: o => o.total_value, dem: ['Số mặt hàng', o => o.item_count]
    });

    function moDonLuu(id) {
        const dau = donLuu(id);
        taiNgam();
        N.open({
            title: 'Đơn ' + ngay(dau), live: true,
            more: L => (donLuu(id) ? themDon(donLuu(id), L) : N.toast('Đơn này không còn.')),
            body: () => {
                const o = donLuu(id);
                if (!o) return empty('warn', 'Đơn này không còn', 'Có thể vừa bị xóa ở máy khác.');
                return `<section class="sec sum">${D.nhan(o)}<small style="margin-top:8px">${e(o.supplier_name)}</small>${D.giaTri(o.total_value)}<small>Giá trị dự kiến · ${o.received && o.received_at ? 'nhận ngày ' + ngayVN(o.received_at) : 'lưu lúc ' + D.gio(o)}</small></section>`
                    + sec(`Mặt hàng · ${o.item_count}`, o.order_items.map(dongHang).join('')) + D.secGoi(o.supplier_id);
            },
            foot: () => { const o = donLuu(id); return !o ? '' : foot(o.received ? btn('Bỏ đã nhận', 'out', 'back', 'bo') + btn('Đặt lại', 'pri', 'plus', 'lai') : btn('Sửa đơn', 'out', 'pen', 'sua') + btn('Đã nhận hàng', 'pri', 'ok', 'nhan')); },
            on: {
                goi,
                sua: () => moSua(id),
                lai: () => datLai(id),
                nhan: () => C.setReceived(id, true).then(() => { veLai(); N.toast('Đã ghi là đã nhận hàng. Tồn kho chỉ tăng khi có phiếu ở màn Nhập mua hàng hóa.'); }),
                bo: () => N.ask({
                    title: 'Bỏ “Đã nhận”?', text: 'Đơn trở về “Chờ nhận”. Đơn đang gắn với phiếu nhập nào thì cũng được gỡ ra; phiếu nhập và tồn kho giữ nguyên.', ok: 'Bỏ đã nhận',
                    run: () => C.setReceived(id, false)
                }).then(ok => { if (ok) { N.refresh(); N.toast(`Đơn ${ngay(dau)} đã về “Chờ nhận”.`); } })
            }
        });
    }

    async function themDon(o, L) {
        const SUA = { id: 'sua', i: 'pen', t: 'Sửa đơn', s: 'Đơn này đã nhận hàng, sửa để chỉnh lại cho đúng' }, LAI = { id: 'lai', i: 'plus', t: 'Đặt lại', s: 'Lập đơn mới cùng mặt hàng, cùng số lượng' };
        const v = await N.options({ title: 'Đơn ' + ngay(o), items: [{ id: 'gui', i: 'share', t: 'Gửi ảnh đơn', s: 'Qua Zalo, Messenger hoặc lưu vào máy' }, o.received ? SUA : LAI, { id: 'xoa', i: 'bin', red: 1, t: 'Xóa đơn', s: 'Hỏi lại trước khi xóa' }] });
        if (v === 'gui') guiAnhDon(o);
        if (v === 'sua') await moSua(o.id);
        if (v === 'lai') await datLai(o.id);
        if (v === 'xoa') await D.xoaDon(o, o.item_count + ' mặt hàng', o.total_value, L);
    }

    async function datLai(id) {
        if (!await D.hoiDatLai()) return;
        await C.reorder(id);
        N.root();
        moDon();
        N.toast('Đã chép sang đơn mới. Xem lại số lượng rồi lưu.');
    }

    /** Sửa đơn đã lưu. nhap: số lượng lấy từ đơn đang soạn (đơn trùng trong ngày) [{ mid, dv, sl, kho }]. */
    async function moSua(id, nhap) {
        await C.edit(id);
        const dau = chup();
        if (nhap) { nhap.forEach(x => C.convert(x.mid, x.dv, x.sl, x.kho)); N.root(); moDonLuu(id); }
        moDon({ sua: donLuu(id), dau, gop: !!nhap });
    }

    /* =================================================================
     *  PHÂN TÍCH MỘT NGUYÊN VẬT LIỆU
     * ================================================================= */
    function moPhanTich(mid) {
        const ten = mon(mid).display_name;
        let d = null, loi = false;
        const tai = L => { loi = false; return C.analysis(mid).then(r => { d = r; }, err => { loi = true; if (con(L)) N.fail(err); }).then(() => { if (con(L)) L.refresh(); }); };
        const sl = n => luong(n, d.unit);
        const theSp = p => {
            const toiDa = C.maxOutput(Math.max(0, d.stock), p.bom_norm), o6 = [['Định mức', p.bom_norm > 0 ? nf(p.bom_norm, 6) + '&nbsp;' + e(d.unit) : 'Chưa có'], ['Mẻ gần nhất', luong(p.produced, p.unit)], ['Đang tồn', luong(p.stock, p.unit)], ['Xuất 1 tháng', nf(p.sale_1m)], ['Xuất 3 tháng', nf(p.sale_3m)], ['Xuất 6 tháng', nf(p.sale_6m)]];
            return `<section class="sec sp"><div class="sph"><b>${e(p.name)}</b></div>${toiDa === null ? '' : `<div class="spq">Tồn ${e(ten)} đủ làm tối đa <b class="gr">${luong(toiDa, p.unit)}</b></div>`}<div class="o6">${o6.map(([t, v]) => `<span><small>${t}</small><b>${v}</b></span>`).join('')}</div></section>`;
        };
        const L0 = N.open({
            title: ten, live: true,
            more: L => (d ? themMon(d, L) : N.toast('Chờ tải xong đã.')),
            body: L => {
                if (!d) return loi ? chuaTai('Chưa tải được phân tích') : loading('Đang xem đã dùng bao nhiêu…');
                const sp = C.sortedProducts(d), p = paging(L, sp, 10, 'sản phẩm'), nhap = d.last_import;
                return `<section class="sec sum"><small>Tồn hiện tại</small><b class="big${d.stock > 0 ? '' : ' hetton'}">${sl(d.stock)}</b><small>${nhap ? `Nhập kho gần đây ${ngayVN(nhap.date)} · ${sl(nhap.qty)}` : 'Chưa có phiếu nhập mua nào'}</small>`
                    + `<div class="dung">${[['1', d.use_1m], ['3', d.use_3m], ['6', d.use_6m]].map(([t, n]) => `<span><small>Dùng ${t} tháng</small><b>${sl(n)}</b></span>`).join('')}</div></section>`
                    + (sp.length ? `<div class="gt"><h2>Sản phẩm đang dùng · ${sp.length}</h2></div>${p.ds.map(theSp).join('')}${p.html}` : '<p class="hint">Chưa có sản phẩm nào dùng nguyên vật liệu này.</p>');
            },
            foot: () => (d ? foot(btn('Tính lượng cần', 'out', 'chart', { do: 'tinh', off: !d.products.some(p => p.bom_norm > 0) }) + (trongDon(mid) ? btn('Đã trong đơn', 'pri', 'ok', { do: 'them', off: true }) : btn('Thêm vào đơn', 'pri', 'plus', 'them'))) : ''),
            on: {
                lai: (id, L) => { loi = false; L.refresh(); return tai(L); },
                tinh: () => moTinhCan(d),
                them: (id, L) => {
                    C.add(mid);
                    const it = C.items().find(x => x.material_id === mid);
                    L.close();
                    N.refresh();
                    N.toast(it.qty > 0 ? `Đã thêm ${it.name} ${chuSl(it.qty, it.unit)} vào đơn.` : `Đã thêm ${it.name} vào đơn, chưa có số lượng.`);
                }
            }
        });
        tai(L0);
    }

    async function themMon(d, L) {
        const m = mon(d.material_id), muc = m && m.min_quantity > 0;
        const v = await N.options({
            title: d.display_name,
            items: [{ id: 'bc', i: 'share', t: 'Gửi báo cáo định mức dùng', s: 'Ảnh có tồn, lượng dùng, sản phẩm' }].concat(m ? [{ id: 'muc', i: 'gear', t: 'Đặt tồn tối thiểu', s: muc ? 'Đang đặt ' + luong(m.min_quantity, m.unit) : 'Chưa đặt mức' },
                { id: 'an', i: 'x', t: 'Tạm ẩn món này', s: `Chỉ ẩn trong danh sách ${e(tenNcc())}` }] : [])
        });
        if (v === 'bc') P.guiAnh({ title: 'Báo cáo định mức dùng', tep: D.tenTep('dinh-muc-dung', d.display_name, homNay()), anh: () => C.reportPng(d) });
        if (v === 'muc') moMuc(m.id);
        if (v !== 'an') return;
        await C.hide(m.id);
        L.close();
        N.refresh();
        N.toast(`Đã ẩn ${m.display_name}. Mở lại ở mục Tạm ẩn.`);
    }

    /** Gõ số sản phẩm định làm, máy tính ra lượng nguyên vật liệu cần. Chỉ để tính, không ghi gì. */
    function moTinhCan(d) {
        const ds = C.sortedProducts(d).filter(p => p.bom_norm > 0), lam = ds.map(() => 0), sl = n => luong(n, d.unit);
        const can = i => ds[i].bom_norm * lam[i], tong = () => lam.reduce((t, n, i) => t + can(i), 0);
        const con1 = () => { const c = Math.round((d.stock - tong()) * 1000) / 1000; return c < 0 ? row('Còn thiếu', `<span class="or">${sl(-c)}</span>`) : row('Làm xong còn', sl(c)); };
        N.open({
            title: 'Tính lượng cần',
            body: () => sec(e(d.display_name), ds.map((p, i) => `<div class="ta"><b>${e(p.name)}</b><div class="spq">Định mức ${nf(p.bom_norm, 6)}&nbsp;${e(d.unit)}/${e(p.unit) || 'sản phẩm'} · cần <b data-p="can${i}">${sl(can(i))}</b></div><div class="dat"><span class="l">Số lượng sẽ làm</span>${step('lam' + i, lam[i] || '', { nhan: 'Số lượng sẽ làm ' + p.name }).replace('<input ', '<input placeholder="0" ')}</div></div>`).join(''))
                + sec('', row('Tồn hiện tại', sl(d.stock)) + `<div data-p="con">${con1()}</div>`) + '<p class="hint">Định mức lấy theo công thức ở màn Định mức. Bảng này chỉ để tính, không ghi gì.</p>',
            foot: () => foot(btn('Xong', 'pri', 'ok', '_dong'), `<div class="ft"><span>Tổng cần</span><b data-p="tong">${sl(tong())}</b></div>`),
            input: (f, x, L) => {
                const i = Number(f.slice(3)), n = so(x.value);
                lam[i] = n > 0 ? n : 0;
                L.set('can' + i, sl(can(i)));
                L.set('con', con1());
                L.set('tong', sl(tong()));
            },
            change: (f, x) => { if (x.value.trim() !== '' && !(so(x.value) >= 0)) N.toast('Số lượng chưa đúng. Gõ số, ví dụ 120.', 'r'); }
        });
    }

    /* =================================================================
     *  TỒN TỐI THIỂU
     * ================================================================= */
    function moToiThieu() {
        let kw = '';
        const tenKhoang = m => (C.windows.find(w => w[0] === m.usage_window) || ['', ''])[1];
        const dong = m => (m.min_quantity > 0
            ? line(e(m.display_name), [m.lead_days ? `Về sau ${nf(m.lead_days)} ngày` : '', (t => (m.lead_days ? '' : t.charAt(0).toUpperCase()) + t.slice(m.lead_days ? 0 : 1))(m.usage_window === 'none' ? 'không xét thời gian' : 'dùng ' + tenKhoang(m).toLowerCase())].filter(Boolean).join(' · '),
                `<span class="nr"><small>Tối thiểu</small><b style="font-size:14.5px">${luong(m.min_quantity, m.unit)}</b></span>${goIc}`, { do: 'mon', id: m.id })
            : line(e(m.display_name), 'Chưa đặt mức, máy không báo', goIc, { do: 'mon', id: m.id }));
        N.open({
            title: 'Tồn tối thiểu', live: true,
            search: { ph: 'Tìm nguyên vật liệu…', input: (v, L) => { kw = v; L.refresh(); } },
            body: L => {
                const k = norm(kw), ds = C.materials().filter(m => !k || norm(m.display_name + ' | ' + m.common_name).indexOf(k) >= 0), p = paging(L, ds, 20);
                return ds.length ? sec(e(tenNcc()), p.ds.map(dong).join('')) + p.html : k ? empty('find', 'Không có món nào khớp', 'Thử gõ ngắn hơn hoặc chữ khác.') : empty('box', 'Nhà cung cấp này chưa có nguyên vật liệu');
            },
            on: { mon: id => moMuc(Number(id)) }
        });
    }

    function moMuc(mid) {
        const m = mon(mid), co = m.min_quantity > 0, dau = [oSo(co ? m.min_quantity : ''), oSo(m.lead_days || ''), m.usage_window];
        let win = m.usage_window;
        const khoang = () => C.windows.map(([id, t]) => D.nutTron(id === win, 'khoang', id, e(t))).join('');
        const xong = (L, cau) => { L.close(); N.refresh(); N.toast(cau); };
        N.open({
            title: m.display_name, x: true,
            dirty: L => [L.val('min'), L.val('ngay'), win].join('|') !== dau.join('|'),
            body: () => sec('Báo nên đặt khi', `<div class="row"><span class="l">Tồn dưới${m.unit ? ` (${e(m.unit)})` : ''}</span>${step('min', co ? m.min_quantity : '', { nhan: 'Tồn tối thiểu' })}</div><div class="row"><span class="l">Về sau (ngày)</span>${step('ngay', m.lead_days || '', { nguyen: true, nhan: 'Hàng về sau mấy ngày' })}</div>`)
                + sec('Và có dùng trong khoảng', `<div data-p="khoang" role="radiogroup" aria-label="Khoảng thời gian">${khoang()}</div>`) + '<p class="hint">“Không xét thời gian” thì chỉ cần tồn thấp là báo.</p>',
            foot: () => foot((co ? btn('Bỏ cảnh báo', 'red', 'bin', 'bo') : '') + btn('Lưu', 'pri', 'ok', 'luu')),
            on: {
                khoang: (id, L) => { win = id; L.set('khoang', khoang()); },
                bo: (id, L) => C.saveMin(mid, null, 0, win).then(() => xong(L, `Máy không báo nên đặt ${m.display_name} nữa.`)),
                luu: (id, L) => {
                    const n = L.num('min');
                    if (!(n > 0 && n <= SL_TOI_DA)) { L.$('[data-f="min"]').focus(); throw new Error(co ? 'Gõ mức tồn, ví dụ 50. Không muốn báo nữa thì bấm Bỏ cảnh báo.' : 'Gõ mức tồn, ví dụ 50.'); }
                    return C.saveMin(mid, n, Math.min(9999, Number(L.val('ngay')) || 0), win).then(() => xong(L, `Tồn ${m.display_name} dưới ${chuSl(n, m.unit)} thì máy báo nên đặt.`));
                }
            }
        });
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    /** Xoay máy từ khổ máy tính về: bên đó đang sửa đơn đã lưu thì mở luôn màn Sửa đơn, vừa sửa xong thì đóng màn Sửa đơn còn để ở đây. */
    function vao() {
        const dangMo = N.layers.some(L => L.o.sua), id = C.editing();
        if (dangMo !== !!id) {
            N.root();
            if (id && donLuu(id)) moDon({ sua: donLuu(id), dau: '' });
        }
        N.refresh();
    }
    N.start(manDau, { an: '.om-modal-mask', vao });
    P.lamMoi(() => { C.reloadOrders().then(() => N.refresh(), () => {}); });
})();
