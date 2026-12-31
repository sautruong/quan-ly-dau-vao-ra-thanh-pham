/* =====================================================================
 *  ĐẶT HÀNG CÀ PHÊ — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, khung trượt:             NVM     (public/js/shared/mobile_app.js)
 *    · Số liệu, cách tính, lệnh ghi, tờ phiếu:   OC_CORE (order_coffee.js) — đúng những hàm bản máy tính đang dùng.
 *    · Ngày, số lượng kèm đơn vị, gửi ảnh:       NVPhieu (public/js/shared/mobile_receipt.js)
 *    · Đơn đã lưu, gọi nhà cung cấp, thông tin in: NVDon (public/js/shared/mobile_order.js) — chung với Đặt hàng nguyên vật liệu.
 *    · Giữ đơn soạn dở trên điện thoại:          NVNhap  (public/js/shared/mobile_draft.js)
 *
 *  Màn đầu → Chọn nhà cung cấp → Chọn sản phẩm → Đơn đặt hàng cà phê → Xem phiếu trước khi lưu → Kết quả
 *          → Đơn đã lưu → Một đơn → Đã nhận hàng · Đặt lại · Gửi ảnh · Xóa
 *          → Bao bì ở nhà cung cấp → Sổ một loại bao bì → Ghi sổ · Ảnh dẫn chứng · Báo cáo → Chốt tồn
 *          → Sản phẩm đã thiết lập → Thiết lập sản phẩm
 *          → Thông tin in trên đơn → Chữ ký trên đơn
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.OC_CORE, P = window.NVPhieu;
    if (!N || !C || !P || !window.NVDon || !window.NVNhap) return;

    const { e, nf, tien, so, norm, ngayVN, homNay, ic, goIc, btn, foot, sec, row, line, menu, box, searchIn, add, empty, loading, fld, field, step, paging } = N;
    const { dm, luong, con, veLai, chuaTai, yen } = P;

    N.css(`.cap{margin-top:10px}.lop2 span:last-child{white-space:nowrap}
.gch{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;margin:4px 0 -8px;padding:8px 0;color:var(--chu2);font-size:13.5px}.gch span{flex:1;min-width:0;overflow-wrap:anywhere}.gch:active{background:var(--xam)}
.sa{display:inline-flex;align-items:center;gap:3px;margin-left:10px;vertical-align:-3px;color:var(--lachu);font-weight:600}`);

    /* ---------- Nhà cung cấp ----------
     * Máy chủ trả tối đa 15 nơi mỗi lần tìm chứ không có cả danh mục, nên thông tin từng nơi hỏi riêng rồi nhớ lại ở tt. */
    const tt = new Map();           // id → dòng trong danh mục · null: đã xóa khỏi danh mục
    const taiTt = id => C.info(id).then(r => { tt.set(id, r.id ? r : null); return tt.get(id); });
    const taiNgam = ds => { new Set(ds).forEach(id => { if (id && !tt.has(id)) taiTt(id).then(() => N.refresh(), () => {}); }); };      // chưa có mạng thì bấm Gọi sẽ hỏi lại
    const coNcc = () => { const s = C.supplier(); return s && s.id ? s : null; };

    const D = window.NVDon(C, {
        ncc: id => (id ? tt.get(id) : null), taiNcc: id => (tt.has(id) ? Promise.resolve(tt.get(id)) : taiTt(id)),
        soan: () => (C.groups().length ? C.groups().length + ' sản phẩm' : '')
    }), { goi, ngay, SL_TOI_DA } = D;

    /** Tìm trên máy chủ. Ở đó "d" và "đ" là hai chữ khác nhau: gõ "duong" thì hỏi thêm một lần, chỗ chữ d để dấu _ (khớp chữ nào cũng được), rồi lọc lại theo tên bỏ dấu. */
    function tim(hoi, kw, ten) {
        const k = norm(kw);
        return k.indexOf('d') < 0 ? hoi(kw) : Promise.all([hoi(kw), hoi(kw.replace(/[dđ]/gi, '_'))])
            .then(([a, b]) => a.concat(b.filter(x => norm(ten(x)).indexOf(k) >= 0 && !a.some(y => y.id === x.id))));
    }
    const TOI_DA = 15;              // số dòng nhiều nhất máy chủ trả mỗi lần tìm
    const nhac15 = (ds, vat) => (ds.length >= TOI_DA ? `Đang hiện ${TOI_DA} ${vat} đầu theo tên. Gõ hoặc nói tên để tìm ${vat} khác.` : '');

    /* ---------- Sản phẩm, đơn ----------
     * Thiết lập một sản phẩm: { id, product_id, product_name, yield_qty, packaging_id, packaging_name, note, materials: [{ material_id, name, unit, qty }] }
     * Sản phẩm trong đơn:     { product_id, product_name, order_qty, kind, note, items: [{ material_id, name, unit, qty }] } — trong đơn đang soạn, mã là số thứ tự. */
    const LOAI = { process: 'Đặt gia công', material: 'Đặt nguyên liệu' };
    const loai = (g, o) => g.kind || (o ? o.order_type : C.orderType()) || 'process';           // đơn cũ chỉ có một loại cho cả đơn
    const cai = n => luong(n, 'cái');
    const gach = (ds, le) => ds.map(m => `${e(m.name)} ${nf(m.qty, le)}${m.unit ? '&nbsp;' + e(m.unit) : ''}`).join(', ');
    const moTaTl = r => `${nf(r.yield_qty)} thành phẩm cần ${gach(r.materials)}`;
    const timTl = kw => { const k = norm(kw); return C.recipes().filter(r => !k || norm(r.product_name).indexOf(k) >= 0); };
    const conLuong = ds => ds.filter(it => it.qty > 0);
    const bangCan = ds => conLuong(ds).map(it => `<div><span>${e(it.name)}</span><span>${luong(it.qty, it.unit)}</span></div>`).join('');
    const donLuu = id => C.orders().find(o => o.id === id);
    const dongSp = (g, o, them) => line(e(g.product_name), LOAI[loai(g, o)] + (them ? '<br>' + gach(conLuong(g.items)) : ''), `<b>${nf(g.order_qty)}</b>`);

    /* ---------- Đơn đang soạn ----------
     * Chính là đơn đang mở ở bản máy tính (đang ẩn). Sau mỗi thay đổi thì cất vào điện thoại, đóng trang rồi mở lại vẫn còn. */
    const kho = window.NVNhap.mo('dat-hang-ca-phe', window.OC_CONFIG.userId);
    let treo = null;                // lần bấm Lưu bị mất kết nối, có thể máy chủ đã lưu rồi: { moc: mã đơn mới nhất lúc bấm, nd: nội dung đơn }
    let catDuoc = true;
    function cat() {
        const ds = C.groups().map(g => Object.assign({}, g, { last: C.recipeOf(g.product_id) || g.last }));       // last: thiết lập đang dùng, lỡ bị xóa thì vẫn tính được
        catDuoc = kho.ghi(ds.length ? { ncc: C.supplier(), loai: C.orderType(), ds, treo } : null);
    }
    const soan = (viec, ...a) => { const r = C[viec](...a); cat(); return r; };
    const boSoan = () => { treo = null; soan('clear'); };
    /** Thiết lập sản phẩm vừa đổi trên máy chủ thì đơn đang soạn tính lại theo. */
    const taiTl = () => C.reloadRecipes().then(() => { cat(); N.refresh(); });

    const anhDon = o => D.anh([o.supplier_name, o.created_at.slice(0, 10), o.groups.map(g => [g.note, g.items.map(it => [it.name, it.unit, it.qty])])], () => C.orderPng(o));
    const guiAnhDon = o => P.guiAnh({ title: 'Đơn đặt hàng cà phê', tep: D.tenTep('don-ca-phe', o.supplier_name, o.created_at), anh: () => anhDon(o) });
    /** Hàng về thì làm gì. Máy chỉ khớp phiếu nhập với đơn khi phiếu có đúng các thành phẩm của đơn. */
    const nhacNhan = o => (o.groups.some(g => loai(g, o) === 'material')
        ? 'Hàng về thì nhập ở màn Nhập mua hàng hóa, rồi bấm Đã nhận hàng ở đơn này. Đơn có phần đặt nguyên liệu nên máy không tự ghi được.'
        : `Hàng về thì nhập ở màn Nhập mua hàng hóa. Phiếu nhập khớp đơn thì máy tự ghi “Đã nhận”${o.groups.some(g => (C.recipeOf(g.product_id) || {}).packaging_id) ? ' và trừ bao bì ở nhà cung cấp' : ''}.`);

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    const manDau = {
        title: 'Đặt hàng cà phê',
        live: true,
        body: () => {
            const cho = C.orders().filter(o => !o.received).length;
            return sec('Nhập liệu', menu('plus', 'Lập đơn cà phê', 'Chọn sản phẩm, tự ra lượng nguyên liệu', { do: 'moi', c: 'cg' })
                    + (C.groups().length ? menu('clock', 'Đơn đang soạn dở', D.moTaSoan(), { do: 'do', n: 1 }) : '')
                    + menu('box', 'Ghi sổ bao bì', 'Gửi thêm, hao hụt, số còn lại', { do: 'ghi', c: 'cg' }))
                + sec('Xem', searchIn('Tìm nhà cung cấp, sản phẩm…', 'tim')
                    + menu('truck', 'Đơn đã lưu', cho ? `${cho} đơn đang chờ nhận hàng` : 'Không có đơn nào đang chờ', { do: 'luu', n: cho, red: 1, c: 'co' })
                    + menu('note', 'Bao bì ở nhà cung cấp', 'Còn bao nhiêu, báo cáo, chốt tồn', { do: 'bi', c: 'cb' }))
                + sec('Cài đặt', menu('gear', 'Sản phẩm đã thiết lập', 'Nguyên liệu, bao bì, ghi chú', { do: 'tl', n: C.recipes().length }) + menu('pen', 'Thông tin in trên đơn', 'Tên công ty, liên hệ, chữ ký', { do: 'in' }));
        },
        foot: () => foot(btn('Lập đơn cà phê', 'pri', 'plus', 'moi')),
        on: {
            moi: () => lapMoi(),
            do: () => moDon(),
            ghi: () => moGhiSo({}),
            tim: id => moDaLuu({ focus: true, noi: id === 'noi' }),
            luu: () => moDaLuu(),
            bi: () => moBaoBi(),
            tl: () => moDsTl(),
            in: () => D.moTtDon()
        }
    };

    /** Còn đơn dở thì hỏi trước; bỏ thì chỉ bỏ sau khi đã chọn xong nhà cung cấp cho đơn mới. */
    async function lapMoi() {
        if (C.groups().length) {
            const v = await N.options({
                title: 'Còn đơn đang soạn dở', text: D.moTaSoan(),
                items: [{ id: 'tiep', i: 'clock', t: 'Soạn tiếp đơn đang dở' }, { id: 'bo', i: 'bin', red: 1, t: 'Bỏ đơn dở, lập đơn mới', s: 'Đơn dở chưa lưu, bỏ là mất' }]
            });
            if (v === 'tiep') moDon();
            if (v !== 'bo') return;
        }
        const n = await chonNcc();
        if (!n) return;
        boSoan();
        C.pick(n);
        moChonSp();
    }

    /* =================================================================
     *  CHỌN NHÀ CUNG CẤP
     * ================================================================= */
    /** → Promise<{ id, supplier_name }|null> */
    function chonNcc() {
        let kw = '', ds = null, hong = false, lan = 0, kq = null;
        const tai = L => {
            const n = ++lan;
            ds = null; hong = false;
            L.refresh();
            return tim(C.suppliers, kw, x => x.supplier_name).then(r => { if (n === lan) { ds = r; r.forEach(x => tt.set(x.id, x)); } }, err => { if (n === lan) { hong = true; if (con(L)) N.fail(err); } })
                .then(() => { if (n === lan && con(L)) L.refresh(); });
        };
        return new Promise(xong => {
            const L0 = N.open({
                title: 'Chọn nhà cung cấp', x: true, live: true, leave: () => xong(kq),
                search: { ph: 'Gõ hoặc nói tên nhà cung cấp…', wait: 260, input: (v, L) => { kw = v; tai(L); } },
                body: () => {
                    const gan = kw ? [] : D.ganDay();
                    return (gan.length ? sec('Vừa đặt gần đây', gan.map(D.dongNcc).join('')) : '')
                        + (hong ? chuaTai('Chưa tải được danh mục nhà cung cấp') : !ds ? loading(kw ? 'Đang tìm…' : 'Đang tải nhà cung cấp…')
                            : ds.length ? sec(kw ? `Tìm thấy · ${ds.length}` : 'Nhà cung cấp theo tên', ds.map(D.dongNcc).join('')) + (ds.length < TOI_DA ? '' : `<p class="hint">${nhac15(ds, 'nơi')}</p>`)
                                : empty('find', 'Không tìm thấy nhà cung cấp', kw ? `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.` : ''));
                },
                on: {
                    lai: (id, L) => tai(L),
                    chon: (id, L) => { kq = tt.get(Number(id)) || D.ganDay().find(n => n.id === Number(id)); L.close(); }
                }
            });
            taiNgam(D.ganDay().map(n => n.id));
            tai(L0);
        });
    }

    /* =================================================================
     *  CHỌN SẢN PHẨM
     * ================================================================= */
    /** tren: mở từ màn đơn, đóng lại là về màn đó. */
    function moChonSp(tren) {
        const tich = new Set(), trongDon = pid => C.groups().some(g => g.product_id === pid);
        let kw = '';
        N.open({
            title: 'Chọn sản phẩm', x: true, live: true,
            dirty: () => tich.size > 0 && { title: 'Bỏ các sản phẩm vừa tích?', text: `${tich.size} sản phẩm đã tích chưa thêm vào đơn.`, ok: 'Bỏ', cancel: 'Chọn tiếp' },
            search: { ph: 'Tìm sản phẩm đã thiết lập…', input: (v, L) => { kw = v; L.refresh(); } },
            body: L => {
                const ds = timTl(kw), p = paging(L, ds, 20);
                tich.forEach(pid => { if (!C.recipeOf(pid)) tich.delete(pid); });
                return (ds.length ? sec(`${kw ? 'Tìm thấy' : 'Sản phẩm đã thiết lập'} · ${ds.length}`, p.ds.map(r => D.nutTich(tich.has(r.product_id), 'tich', r.product_id,
                        `<span class="mt"><b>${e(r.product_name)}</b><small>${trongDon(r.product_id) ? 'Đã trong đơn, tích thì thêm một dòng nữa' : moTaTl(r)}</small></span>`)).join('')) + p.html
                    : kw ? empty('find', 'Không có sản phẩm nào khớp', 'Thử gõ ngắn hơn hoặc chữ khác. Sản phẩm chưa thiết lập thì bấm nút dưới đây.')
                        : empty('box', 'Chưa có sản phẩm nào được thiết lập', 'Thiết lập một lần: nguyên liệu, số thành phẩm làm ra, bao bì. Từ đó mỗi đơn chỉ cần gõ số lượng.'))
                    + `<button type="button" class="dash" data-do="tl">${ic('plus')}Thiết lập sản phẩm mới</button>`;
            },
            foot: () => foot(tich.size ? btn(`Thêm ${tich.size} sản phẩm`, 'pri', 'plus', 'them') : btn('Tích sản phẩm cần đặt', 'pri', '', { do: 'them', off: true })),
            on: {
                tich: (id, L) => { if (!tich.delete(Number(id))) tich.add(Number(id)); L.refresh(); },
                tl: () => moTl(null, { xong: pid => { tich.add(pid); N.refresh(); } }),
                them: (id, L) => { tich.forEach(pid => soan('add', pid)); L.close(); if (!tren) moDon(); N.refresh(); }
            }
        });
        taiTl().catch(() => {});            // chưa có mạng thì dùng danh sách lúc mở trang
    }

    /* =================================================================
     *  ĐƠN ĐẶT HÀNG CÀ PHÊ
     * ================================================================= */
    function moDon() {
        const can = g => (g.order_qty > 0 ? bangCan(g.items) : 'Cứ ' + moTaTl(C.recipeOf(g.product_id) || g.last) + '.');
        const the = (g, i) => `<section class="sec sp"><div class="sph"><b>${e(g.product_name)}</b><button type="button" class="bo" data-do="bo" data-id="${i}" aria-label="Bỏ ${e(g.product_name)} khỏi đơn">${ic('x', 20)}</button></div>`
            + `<div class="dat"><span class="l">Số thành phẩm</span>${D.buocSl(i, g.order_qty, g.product_name)}</div>`
            + `<div class="dvs cap">${Object.keys(LOAI).map(k => `<button type="button"${loai(g) === k ? ' class="on" aria-pressed="true"' : ''} data-do="loai" data-id="${i}:${k}">${LOAI[k]}</button>`).join('')}</div>`
            + `<div class="lop2" data-p="can${i}">${can(g)}</div>`
            + `<button type="button" class="gch" data-do="ghi" data-id="${i}">${ic('note', 17, 'var(--chu3)')}<span>${e(g.note) || 'Thêm ghi chú cho nhà cung cấp'}</span>${ic(g.note ? 'pen' : 'plus', 18, 'var(--lachu)')}</button></section>`;
        const doiNcc = async () => { const n = await chonNcc(); if (n) { soan('pick', n); N.refresh(); } };

        function xem(L) {
            const ds = C.groups(), trong = ds.map((g, i) => [g, i]).filter(x => !(x[0].order_qty > 0)), khong = ds.find(g => !conLuong(g.items).length);
            if (!coNcc()) return doiNcc();
            if (trong.length) {
                D.thieuSl({
                    vat: 'sản phẩm', ds: trong.map(([g]) => [e(g.product_name), LOAI[loai(g)]]), L, o: 'sl' + trong[0][1],
                    bo: () => { trong.reverse().forEach(x => soan('remove', x[1])); N.refresh(); if (C.groups().length) xem(L); }
                });
            } else if (khong) throw new Error(`Thiết lập của ${khong.product_name} chưa có lượng nguyên liệu nào. Sửa ở màn đầu, mục Sản phẩm đã thiết lập.`);
            else moXemPhieu();
            return null;
        }
        N.open(Object.assign(D.oSl((i, n, L) => { soan('setQty', i, n); L.set('can' + i, can(C.groups()[i])); }), {
            title: 'Đơn đặt hàng cà phê', live: true,
            more: L => themDon(L),
            body: () => {
                const s = coNcc(), ds = C.groups();
                return sec('', row('Nhà cung cấp', s ? e(s.supplier_name) : 'Chưa chọn', { i: 'go', do: 'ncc' }))
                    + (ds.length ? ds.map(the).join('') : empty('box', 'Đơn chưa có sản phẩm nào', 'Bấm Thêm sản phẩm để chọn.'))
                    + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm sản phẩm</button>`
                    + (ds.length > 1 ? '<p class="hint">Bấm ⋮ để đổi cả đơn sang gia công hoặc nguyên liệu.</p>' : '');
            },
            foot: () => { const n = C.groups().length; return foot(btn('Xem phiếu và lưu', 'pri', 'go', { do: 'xem', off: !n }), `<div class="ft"><span>Số sản phẩm</span><b>${n}</b></div>`); },
            on: {
                ncc: doiNcc,
                them: () => moChonSp(true),
                loai: (id, L) => { const [i, k] = id.split(':'); soan('setKind', Number(i), k); L.refresh(); },
                ghi: i => moGhiChu(Number(i)),
                bo: async id => {
                    const g = C.groups()[Number(id)];
                    if (g.order_qty > 0 && !await N.ask({ title: 'Bỏ khỏi đơn?', text: `<b>${e(g.product_name)}</b><br>${nf(g.order_qty)} thành phẩm`, ok: 'Bỏ', kind: 'dan', icon: 'bin', cancel: 'Giữ lại' })) return;
                    soan('remove', C.groups().indexOf(g));
                    veLai();
                    N.toast(`Đã bỏ ${g.product_name} khỏi đơn.`);
                },
                xem: (id, L) => xem(L)
            }
        }));
    }

    async function themDon(L) {
        const s = coNcc(), trong = !C.groups().length;
        const v = await N.options({
            title: 'Đơn đặt hàng cà phê',
            items: [{ id: 'process', i: 'swap', t: 'Cả đơn đặt gia công', s: 'Nhà cung cấp làm ra thành phẩm', off: trong }, { id: 'material', i: 'swap', t: 'Cả đơn đặt nguyên liệu', s: 'Chỉ mua nguyên liệu về', off: trong },
                { id: 'tt', i: 'user', t: 'Thông tin nhà cung cấp', s: s ? e(s.supplier_name) : 'Chưa chọn nhà cung cấp', off: !s }, { id: 'xoa', i: 'bin', red: 1, t: 'Xóa nội dung đơn', s: 'Hỏi lại trước khi xóa', off: trong }]
        });
        if (LOAI[v]) { soan('setAllKind', v); N.refresh(); N.toast(`Cả đơn đã chuyển sang ${LOAI[v].toLowerCase()}.`); }
        if (v === 'tt') D.moTtNcc(s.id);
        if (v !== 'xoa' || !await D.hoiXoaHet()) return;
        boSoan();
        L.close();
        N.refresh();
        N.toast('Đã xóa nội dung đơn.');
    }

    function moGhiChu(i) {
        const g = C.groups()[i], motDong = L => L.val('ghi').replace(/\s*\n\s*/g, ' ');
        const chot = (t, L) => soan('setNote', i, t).then(() => '', () => 'Ghi chú đã vào đơn này, nhưng máy chưa nhớ được cho các đơn sau.').then(loi => { L.close(); N.refresh(); if (loi) N.toast(loi, 'r'); });
        N.sheet({
            title: 'Ghi chú cho nhà cung cấp', focus: 'ghi',
            dirty: L => motDong(L) !== g.note.trim() && { title: 'Bỏ ghi chú vừa gõ?', text: 'Ghi chú này chưa vào đơn.', ok: 'Bỏ', cancel: 'Gõ tiếp' },
            body: () => field(`<b class="dam">${e(g.product_name)}</b>`, 'ghi', g.note, 'vanban') + `<p class="hint">Ghi chú in ngay dưới sản phẩm trên đơn.${C.recipeOf(g.product_id) ? ' Máy nhớ sẵn cho các đơn sau của sản phẩm này.' : ''}</p>`,
            foot: () => (g.note ? btn('Xóa ghi chú', 'red', 'bin', 'xoa') : btn('Thôi', 'out', '', '_dong')) + btn('Xong', 'pri', 'ok', 'xong'),
            on: { xoa: (id, L) => chot('', L), xong: (id, L) => chot(motDong(L), L) }
        });
    }

    /* =================================================================
     *  XEM PHIẾU, LƯU ĐƠN
     * ================================================================= */
    function moXemPhieu() {
        const don = { supplier_name: coNcc().supplier_name, order_type: C.orderType(), created_at: homNay(), groups: C.groups().map(g => Object.assign({}, g, { items: conLuong(g.items) })) };
        D.xemPhieu({
            anh: () => anhDon(don), luu: luuDon,
            duoi: hong => sec(`Sản phẩm trong đơn · ${don.groups.length}`, don.groups.map(g => dongSp(g, don, hong)).join('')) + '<p class="hint">Ảnh gửi nhà cung cấp chỉ có nguyên liệu và ghi chú, không có tên sản phẩm.</p>'
        });
    }

    const noiDung = (sid, ds, o) => JSON.stringify([Number(sid), ds.map(g => [g.product_id, g.order_qty, loai(g, o), g.note])]);
    async function luuDon() {
        const sid = coNcc().id, nay = noiDung(sid, C.groups());
        if (treo) {                 // máy chủ không tự chặn đơn trùng: xem lần bấm trước đã vào chưa
            await C.reloadOrders();
            N.refresh();
            const cu = C.orders().find(o => o.id > treo.moc && noiDung(o.supplier_id, o.groups, o) === treo.nd);
            if (cu && treo.nd === nay) { xongDon(cu, true); return; }
            if (cu) { hoiThay(cu); return; }
        }
        const moc = Math.max(0, ...C.orders().map(o => o.id));
        let r;
        try { r = await C.submit(); } catch (err) { treo = { moc, nd: nay }; cat(); throw err; }
        if (!r.success) throw new Error(r.message || 'Máy chủ chưa lưu được đơn. Thử lại.');
        xongDon(donLuu(r.id));
    }
    /** Đơn o đã nằm trong Đơn đã lưu: dọn đơn đang soạn, mở màn Kết quả. truoc: lưu từ lần bấm trước, chỉ mất câu trả lời. */
    function xongDon(o, truoc) {
        boSoan();
        taiNgam([o.supplier_id]);
        D.ketQua({ don: o, cau: 'Đã lưu đơn cà phê', tien: o.expected_import_value, dem: o.group_count + ' sản phẩm', hang: o.groups.map(g => dongSp(g, o)).join(''), truoc, nhac: nhacNhan(o), nua: lapMoi, gui: () => guiAnhDon(o) });
    }
    /** Lần bấm trước đã vào máy chủ (đơn cu), sau đó đơn đang soạn lại bị sửa: lưu nữa thì nhà cung cấp nhận hai đơn. */
    function hoiThay(cu) {
        N.sheet({
            title: 'Lần bấm trước đã lưu rồi',
            body: () => line(e(cu.supplier_name), `Lưu lúc ${D.gio(cu)} · ${cu.group_count} sản phẩm`, D.nhan(cu), { i: 'truck' }) + '<p class="hint">Sau đó bạn có sửa đơn. Thay thì máy xóa đơn trước rồi lưu đơn đang soạn. Giữ đơn trước thì phần vừa sửa bị bỏ.</p>',
            foot: () => btn('Giữ đơn trước', 'out', '', 'giu') + btn('Thay bằng đơn này', 'pri', 'ok', 'thay'),
            on: { giu: () => xongDon(cu, true), thay: () => C.removeOrder(cu.id).then(() => { treo = null; cat(); return luuDon(); }) }
        });
    }

    /* =================================================================
     *  ĐƠN ĐÃ LƯU
     * ================================================================= */
    const moDaLuu = oTim => D.moDaLuu({
        tab: 'tat', tim: oTim, ph: 'Tìm nhà cung cấp, sản phẩm…', mo: moDonLuu,
        ten: o => o.groups.map(g => g.product_name),
        hang: (o, k) => {
            const { ds, khac } = D.vaiMon(o.groups, g => g.product_name, k);
            return ds.map(g => `<div class="lst" style="font-weight:500">${e(g.product_name)} × ${nf(g.order_qty)}<small style="display:block">${LOAI[loai(g, o)]}</small></div>`).join('') + (khac ? `<div class="spq">và ${khac} sản phẩm khác</div>` : '');
        },
        tien: o => o.expected_import_value, dem: ['Số sản phẩm', o => o.group_count]
    });

    function moDonLuu(id) {
        const dau = donLuu(id);
        const thucNhap = o => (o.received ? o.actual_value : null);         // null: đơn không qua phiếu nhập
        const nhanVe = o => {
            const lech = Math.round(thucNhap(o) - o.expected_import_value);
            return row('Ngày nhận', o.received_at ? ngayVN(o.received_at) : 'Không rõ') + (thucNhap(o) === null || !(o.expected_import_value > 0) ? ''
                : row('Chênh so với dự kiến', lech ? `<span class="${lech < 0 ? 'gr' : 'dt'}">${lech < 0 ? '−' : '+'}${tien(Math.abs(lech))}</span>` : 'Khớp'));
        };
        const the = (g, o) => sec(e(g.product_name), row('Đặt', nf(g.order_qty) + ' thành phẩm') + row('Phân loại', LOAI[loai(g, o)])
            + `<div style="padding-bottom:11px"><div class="lop2">${bangCan(g.items)}</div>${g.note ? `<div class="spn">${ic('note', 16)}<span>${e(g.note)}</span></div>` : ''}</div>`);
        taiNgam([dau.supplier_id]);
        N.open({
            title: 'Đơn ' + ngay(dau), live: true,
            more: L => (donLuu(id) ? themDonLuu(donLuu(id), L) : N.toast('Đơn này không còn.')),
            body: () => {
                const o = donLuu(id);
                if (!o) return empty('warn', 'Đơn này không còn', 'Có thể vừa bị xóa ở máy khác.');
                const v = thucNhap(o), duKien = o.expected_import_value;
                return `<section class="sec sum">${D.nhan(o)}<small style="margin-top:8px">${e(o.supplier_name)}</small>${D.giaTri(v === null ? duKien : v)}<small>${v === null ? 'Giá trị dự kiến · lưu lúc ' + D.gio(o) : 'Thực nhập · dự kiến ' + (duKien > 0 ? tien(duKien) : 'chưa có')}</small></section>`
                    + (o.received ? sec('', nhanVe(o)) : '') + o.groups.map(g => the(g, o)).join('')
                    + `<p class="hint">${!o.received ? nhacNhan(o) : v === null ? 'Đơn này được bấm Đã nhận bằng tay nên không có số thực nhập.' : 'Số thực nhập lấy theo phiếu nhập khớp với đơn này.'}</p>`;
            },
            foot: () => { const o = donLuu(id); return !o ? '' : foot(o.received ? btn('Bỏ đã nhận', 'out', 'back', 'bo') + btn('Đặt lại', 'pri', 'plus', 'lai') : btn('Đặt lại', 'out', 'plus', 'lai') + btn('Đã nhận hàng', 'pri', 'ok', 'nhan')); },
            on: {
                lai: () => datLai(id),
                nhan: () => C.setReceived(id, true).then(() => { veLai(); N.toast('Đã ghi là đã nhận hàng. Tồn kho chỉ tăng khi có phiếu ở màn Nhập mua hàng hóa.'); }),
                bo: () => {
                    const v = thucNhap(donLuu(id));
                    return N.ask({
                        title: 'Bỏ “Đã nhận”?', ok: 'Bỏ đã nhận', run: () => C.setReceived(id, false),
                        text: 'Đơn trở về “Chờ nhận”. Phiếu nhập, tồn kho và sổ bao bì giữ nguyên.' + (v === null ? '' : `<br>Máy vẫn nhớ số thực nhập ${tien(v)}, bấm Đã nhận hàng lại là hiện ra.`)
                    }).then(ok => { if (ok) { N.refresh(); N.toast(`Đơn ${ngay(dau)} đã về “Chờ nhận”.`); } });
                }
            }
        });
    }

    async function themDonLuu(o, L) {
        const n = o.supplier_id ? tt.get(o.supplier_id) : null;
        const v = await N.options({
            title: 'Đơn ' + ngay(o),
            items: [{ id: 'gui', i: 'share', t: 'Gửi ảnh đơn', s: 'Qua Zalo, Messenger hoặc lưu vào máy' }]
                .concat(n === null ? [] : { id: 'goi', i: 'phone', t: 'Gọi nhà cung cấp', s: n ? e(n.phone_number) || 'Chưa có số điện thoại' : '' }, { id: 'xoa', i: 'bin', red: 1, t: 'Xóa đơn', s: 'Hỏi lại trước khi xóa' })
        });
        if (v === 'gui') guiAnhDon(o);
        if (v === 'goi') await goi(o.supplier_id);
        if (v === 'xoa') await D.xoaDon(o, o.group_count + ' sản phẩm', o.expected_import_value, L);
    }

    async function datLai(id) {
        if (!await D.hoiDatLai()) return;
        const khac = await C.reorder(id);
        treo = null;
        cat();
        N.root();
        moDon();
        N.toast(khac ? 'Đã chép sang đơn mới. Thiết lập sản phẩm có đổi nên lượng nguyên liệu khác đơn cũ, xem lại rồi lưu.' : 'Đã chép sang đơn mới. Xem lại số lượng rồi lưu.');
    }

    /* =================================================================
     *  BAO BÌ Ở NHÀ CUNG CẤP
     *  Sổ của một nơi: { entries: [{ id, packaging_id, packaging_name, entry_type, content, qty (có dấu), entry_date, evidence: [{ id, file_path }] }], balances, total }.
     *  Mỗi loại bao bì chỉ có các lần ghi từ lần chốt mới nhất trở đi, cũ trước mới sau; lần chốt (nếu có) đứng đầu.
     * ================================================================= */
    const soBi = new Map();         // mã nhà cung cấp → { lan, so }
    let lanHoi = 0;
    /** Lệnh nào về bao bì cũng trả cả sổ mới. Câu trả lời của lần hỏi cũ mà về trễ thì bỏ. */
    function nhanSo(sid, hua) {
        const lan = ++lanHoi;
        return hua.then(q => { if (!soBi.has(sid) || soBi.get(sid).lan < lan) soBi.set(sid, { lan, so: q }); N.refresh(); return q; });
    }
    const taiSo = sid => nhanSo(sid, C.book(sid));
    const soCua = s => (s && soBi.has(s.id) ? soBi.get(s.id).so : null);
    const lanGhi = (q, bid) => q.entries.filter(x => x.packaging_id === bid);
    const laChot = x => !!x && (x.entry_type === 'opening' || x.entry_type === 'confirm');
    const chotCuoi = ds => (laChot(ds[0]) ? ds[0] : null);
    const soDu = (q, bid) => (q.balances.find(b => b.packaging_id === bid) || { balance: 0 }).balance;
    const dau = n => (n < 0 ? '−' : '+') + nf(Math.abs(n));

    let nccXem = null;              // nhà cung cấp đang xem bao bì. Đổi ở đây không được đổi nhà cung cấp của đơn đang soạn
    const nccBi = () => nccXem || coNcc();
    function doiNccBi(n) { nccXem = n; if (!C.groups().length) C.pick(n); }

    /** Chọn loại bao bì → Promise<{ id, name }|null>. q: sổ của nhà cung cấp, để ghi kèm số đang còn · chiSo: chỉ những loại có trong sổ · khong: thêm dòng "Không gửi bao bì" (id 0). */
    function chonLoai(q, { chiSo, khong }) {
        const m = new Map();
        if (khong) m.set(0, { id: 0, name: 'Không gửi bao bì', s: 'Nhập kho thì không trừ bao bì' });
        if (q) q.balances.forEach(b => m.set(b.packaging_id, { id: b.packaging_id, name: b.packaging_name, s: 'Đang còn ' + nf(b.balance) }));
        if (!chiSo) C.recipes().forEach(r => { if (r.packaging_id && !m.has(r.packaging_id)) m.set(r.packaging_id, { id: r.packaging_id, name: r.packaging_name, s: 'Bao bì của ' + r.product_name }); });
        const san = [...m.values()], du = san.length > (khong ? 1 : 0);
        return N.choose(Object.assign({
            title: 'Chọn loại bao bì', ph: 'Tìm bao bì…', focus: false, empty: 'Không tìm thấy bao bì', line: (x, at) => line(e(x.name), e(x.s || x.classification), goIc, at)
        }, chiSo ? { items: san, text: x => x.name } : {
            items: du ? san : C.packagings('').then(ds => san.concat(ds)), nhom: !du ? 'Trong danh mục' : khong ? 'Chọn nhanh' : 'Đang dùng', load: kw => tim(C.packagings, kw, x => x.name),
            note: ds => (ds === san ? 'Loại khác thì gõ hoặc nói tên để tìm trong danh mục.' : nhac15(ds, 'loại'))
        }));
    }

    function moBaoBi() {
        let hong = false;
        const tai = L => {
            const s = nccBi();
            hong = false;
            L.refresh();
            return s ? taiSo(s.id).catch(err => { hong = true; if (con(L)) { L.refresh(); N.fail(err); } }) : null;
        };
        const dong = (q, b) => {
            const ds = lanGhi(q, b.packaging_id), c = chotCuoi(ds), n = ds.length - 1, am = b.balance < 0;
            return line(e(b.packaging_name), c ? `Chốt ${ngayVN(c.entry_date)} · ${n ? n + ' lần ghi sau đó' : 'chưa ghi thêm'}` : `Chưa chốt lần nào · ${ds.length} lần ghi`,
                `<span class="nr"><small>${am ? 'Âm' : 'Còn'}</small><b${am ? ' class="hetton"' : ''}>${nf(b.balance)}</b></span>${goIc}`, { do: 'so', id: b.packaging_id });
        };
        if (!nccBi() && D.ganDay().length) doiNccBi(D.ganDay()[0]);         // chưa chọn nơi nào thì mở sẵn nơi vừa đặt
        const L0 = N.open({
            title: 'Bao bì ở nhà cung cấp', live: true,
            body: () => {
                const s = nccBi(), q = soCua(s);
                return sec('', row('Nhà cung cấp', s ? e(s.supplier_name) : 'Chưa chọn', { i: 'go', do: 'ncc' }))
                    + (!s ? empty('truck', 'Chọn nhà cung cấp để xem bao bì còn bao nhiêu') : !q ? hong ? chuaTai('Chưa tải được sổ bao bì') : loading('Đang tải sổ bao bì…')
                        : !q.balances.length ? empty('box', 'Nơi này chưa có bao bì nào trong sổ', 'Gửi bao bì qua thì bấm Ghi sổ bao bì.')
                            : `<section class="sec sum"><small>Tổng bao bì còn lại</small><b class="big${q.total < 0 ? ' hetton' : ''}">${cai(q.total)}</b><small>${q.balances.length} loại</small></section>` + sec('Từng loại', q.balances.map(b => dong(q, b)).join(''))
                                + (q.balances.some(b => b.balance < 0) ? '<p class="hint">Số âm là hàng về nhiều hơn bao bì đã gửi. Hỏi lại nhà cung cấp rồi ghi số còn thật.</p>' : ''));
            },
            foot: () => foot(btn('Ghi sổ bao bì', 'pri', 'plus', 'ghi')),
            on: {
                lai: (id, L) => tai(L),
                ncc: async (id, L) => { const n = await chonNcc(); if (n) { doiNccBi(n); tai(L); } },
                so: id => { const b = soCua(nccBi()).balances.find(x => x.packaging_id === Number(id)); moSoBi(nccBi(), { id: b.packaging_id, name: b.packaging_name }); },
                ghi: () => moGhiSo({})
            }
        });
        tai(L0);
    }

    /* ---------- Sổ một loại bao bì ---------- */
    const khoaSo = (s, bi) => s.id + '.' + bi.id;
    function moSoBi(s, bi) {
        const dong = x => line(e(x.content), ngayVN(x.entry_date) + (x.evidence.length ? `<span class="sa">${ic('img', 15)}${x.evidence.length} ảnh</span>` : ''),
            `<span class="nr"><b class="${x.qty < 0 ? 'hetton' : 'gr'}">${dau(x.qty)}</b></span>${goIc}`, { do: 'anh', id: x.id });
        N.open({
            title: bi.name, live: true, khoa: khoaSo(s, bi),
            body: L => {
                const q = soCua(s), ds = lanGhi(q, bi.id), c = chotCuoi(ds), du = soDu(q, bi.id), p = paging(L, ds.slice().reverse(), 20, 'lần ghi');
                return `<section class="sec sum"><small>Còn ở ${e(s.supplier_name)}</small><b class="big${du < 0 ? ' hetton' : ''}">${cai(du)}</b><small>${c ? 'Tính từ lần chốt ' + ngayVN(c.entry_date) : 'Chưa chốt lần nào'}</small></section>`
                    + sec(`Các lần ghi · ${ds.length}`, p.ds.map(dong).join('')) + p.html + '<p class="hint">Bấm một lần ghi để xem hoặc thêm ảnh dẫn chứng.</p>';
            },
            foot: () => foot(btn('Báo cáo', 'out', 'note', 'bc') + btn('Ghi sổ', 'pri', 'plus', 'ghi')),
            on: { anh: id => moLanGhi(s, bi, Number(id)), bc: () => moBaoCao(s, bi), ghi: () => moGhiSo({ s, bi }) }
        });
    }
    /** Đóng màn L rồi về sổ của loại bao bì này. Lùi từ đó là Bao bì ở nhà cung cấp, rồi Màn đầu. */
    function veSo(s, bi, L) {
        L.close();
        if (N.layers[N.layers.length - 1].o.khoa === khoaSo(s, bi)) { N.refresh(); return; }
        N.root();
        doiNccBi(s);
        moBaoBi();
        moSoBi(s, bi);
    }

    /* ---------- Ảnh dẫn chứng ---------- */
    /** Cụm ảnh của lần ghi eid: chụp hoặc chọn xong là gửi luôn, lần lượt từng ảnh. ve(): vẽ lại màn đang chứa cụm này. */
    function cumAnh(s, eid, ve) {
        let dang = false, dong = false;
        const daCo = () => (((soCua(s) || { entries: [] }).entries.find(x => x.id === eid) || {}).evidence || []), trongSo = () => daCo().map(a => ({ id: a.id, url: a.file_path }));
        const cho = () => k.ds.filter(m => m.file);         // ảnh chưa vào sổ. m.truoc: các ảnh sổ đang có ngay trước lần gửi m
        const lap = tru => { k.ds = trongSo().concat(cho().filter(m => m !== tru)); if (tru) URL.revokeObjectURL(tru.url); if (!dong) ve(); };
        async function gui() {
            if (dang) return;
            dang = true;
            for (let m; !dong && (m = cho().find(x => !x.hong));) {
                m.nhan = 'Đang gửi';
                m.truoc = daCo().map(a => a.id);
                ve();
                try { await nhanSo(s.id, C.addEvidence(s.id, eid, [m.file])); lap(m); } catch (err) {
                    cho().forEach(x => { x.hong = true; x.nhan = 'Chưa gửi được'; });
                    if (!dong) { ve(); N.fail(err); }
                }
            }
            dang = false;
        }
        async function lai() {
            await taiSo(s.id);
            const vaoRoi = cho().find(m => m.truoc && daCo().some(a => m.truoc.indexOf(a.id) < 0));       // lần trước ảnh đã vào sổ, chỉ mất câu trả lời
            cho().forEach(m => { m.hong = false; m.nhan = 'Chờ gửi'; });
            lap(vaoRoi);
            return gui();
        }
        const k = N.attach({
            ds: trongSo(), title: 'Ảnh dẫn chứng', changed: () => { if (!dong) { ve(); gui(); } },
            remove: async m => {
                if (m.file) { if (m.hong) return true; N.toast('Ảnh đang gửi, chờ một chút.'); return false; }
                if (await N.ask({
                    title: 'Xóa ảnh này?', html: `<img class="xemnho" src="${e(m.url)}" alt="">`, warn: 'Ảnh bị xóa khỏi sổ, người khác cũng không xem được nữa. <b>Không lấy lại được.</b>',
                    ok: 'Xóa ảnh', kind: 'dan', icon: 'bin', run: () => nhanSo(s.id, C.removeEvidence(s.id, m.id))
                })) lap();
                return false;
            }
        });
        return {
            lai,
            html: () => k.html() + (cho().some(m => m.hong) ? `<div class="fb" style="padding-bottom:12px">${btn('Gửi lại ảnh chưa gửi được', 'out', 'hist', 'guilai')}</div>` : ''),
            dirty: () => { const n = cho().length + k.busy; return n > 0 && { title: 'Còn ảnh chưa gửi xong', text: `${n} ảnh chưa vào sổ. Đóng bây giờ thì phải chụp lại.`, ok: 'Đóng, bỏ ảnh', cancel: 'Ở lại' }; },
            close: () => { dong = true; k.close(); }
        };
    }

    function moLanGhi(s, bi, eid) {
        const x = lanGhi(soCua(s), bi.id).find(v => v.id === eid);
        const cum = cumAnh(s, eid, () => L0.refresh());
        const L0 = N.open({
            title: 'Ảnh dẫn chứng', x: true, dirty: cum.dirty, leave: cum.close,
            body: () => sec('', row('Bao bì', e(bi.name)) + row('Lần ghi', `${e(x.content)}, ${ngayVN(x.entry_date)}`) + row('Số lượng', laChot(x) ? cai(x.qty) : dau(x.qty) + '&nbsp;cái')) + sec('Ảnh', cum.html())
                + '<p class="hint">Chụp tin nhắn nhà cung cấp xác nhận số còn lại rồi thêm vào đây. Bấm vào ảnh để xem lớn. Bỏ ảnh thì máy hỏi lại.</p>',
            on: { guilai: () => cum.lai() }
        });
    }

    /* =================================================================
     *  GHI SỔ BAO BÌ
     * ================================================================= */
    const VIEC = {
        send: ['Gửi thêm bao bì', 'Mình gửi qua, cộng vào số còn lại'],
        loss: ['Hao hụt', 'Nhà cung cấp làm hỏng, mất: trừ đi'],
        opening: ['Nhà cung cấp báo còn', 'Đặt lại số còn lại bằng đúng số này']
    };
    let treoSo = null;              // lần ghi bị mất kết nối: { sid, bid, viec, sl, ngay, moc: mã dòng sổ mới nhất lúc đó }. Có thể đã vào sổ rồi

    /** o.s, o.bi, o.viec: nhà cung cấp, loại bao bì { id, name }, việc chọn sẵn. */
    function moGhiSo(o) {
        let s = o.s || nccBi(), bi = o.bi || null, viec = o.viec || 'send', sl = 0, ngayGhi = homNay();
        const ds = () => (bi && soCua(s) ? lanGhi(soCua(s), bi.id) : []), seCon = () => C.balanceAfter(ds(), viec, sl, ngayGhi);         // seCon() = null: ngày trước lần chốt, máy không cộng
        const dongCon = () => (!bi || !soCua(s) ? '' : seCon() === null ? `<span class="or">Ngày ${dm(ngayGhi)} trước lần chốt, máy không cộng</span>`
            : sl > 0 ? `<span>Đang còn ${nf(soDu(soCua(s), bi.id))}, ghi xong còn</span><b>${cai(seCon())}</b>` : `<span>Đang còn</span><b>${cai(soDu(soCua(s), bi.id))}</b>`);
        async function chonNgay(L) {
            const c = chotCuoi(ds());
            const r = await N.pickDate({ title: 'Ngày ghi', value: ngayGhi, max: homNay(), dots: c ? [c.entry_date] : [], note: 'Lần chốt gần nhất', quick: [['Hôm nay', homNay()], ['Hôm qua', homNay(-1)], ['Hôm kia', homNay(-2)]] });
            if (r) { ngayGhi = r.date; L.refresh(); await kiemNgay(L); }
        }
        /** false: ngày đang chọn không ghi được. */
        async function kiemNgay(L) {
            if (!bi || !soCua(s) || seCon() !== null) return true;
            if (await N.ask({
                title: 'Ngày này trước lần chốt', ok: 'Đổi ngày', icon: 'cal',
                html: row('Lần chốt gần nhất', ngayVN(chotCuoi(ds()).entry_date)) + row('Ngày đang ghi', ngayVN(ngayGhi)) + box('y', 'Số còn lại chỉ tính từ lần chốt trở đi. Ghi vào ngày trước đó thì <b>máy không cộng</b> và cũng không hiện trong sổ.')
            })) await chonNgay(L);
            return false;
        }
        /** Sổ của nhà cung cấp vừa chọn. Nơi chỉ có một loại bao bì thì chọn sẵn loại đó. */
        const nap = L => taiSo(s.id).then(q => { if (!bi && q.balances.length === 1) bi = { id: q.balances[0].packaging_id, name: q.balances[0].packaging_name }; if (con(L)) L.refresh(); });
        const chonS = async L => { const n = await chonNcc(); if (!n) return; s = n; L.refresh(); await nap(L); await kiemNgay(L); };
        const chonB = async L => { const b = await chonLoai(soCua(s), {}); if (!b) return; bi = { id: b.id, name: b.name }; L.refresh(); await kiemNgay(L); };

        async function ghi(L) {
            if (!s) return chonS(L);
            if (!bi) return chonB(L);
            if (!(sl > 0)) {
                const khong = viec === 'opening' && L.num('sl') === 0;
                L.$('[data-f="sl"]').focus();
                throw new Error(khong ? 'Máy chưa nhận số 0. Nơi đó hết bao bì thì ghi Hao hụt đúng bằng số đang còn.' : 'Gõ số lượng, ví dụ 500.');
            }
            const q = await taiSo(s.id), giong = t => q.entries.find(x => x.id > t.moc && x.packaging_id === t.bid && x.entry_type === t.viec && Math.abs(x.qty) === t.sl && x.entry_date === t.ngay);
            if (!await kiemNgay(L)) return null;
            const cu = treoSo && treoSo.sid === s.id && giong(treoSo), xong = cau => { treoSo = null; veSo(s, bi, L); N.toast(cau); };
            if (cu && treoSo.bid === bi.id && treoSo.viec === viec && treoSo.sl === sl && treoSo.ngay === ngayGhi) { xong('Lần bấm trước đã vào sổ rồi, máy không ghi trùng.'); return null; }
            if (cu && !await N.ask({
                title: 'Lần bấm trước đã vào sổ', text: `<b>${e(cu.packaging_name)}</b><br>${VIEC[cu.entry_type][0]} ${cai(Math.abs(cu.qty))}, ngày ${ngayVN(cu.entry_date)}. Ghi thêm lần này nữa?`, ok: 'Ghi thêm', cancel: 'Xem lại'
            })) return null;
            treoSo = { sid: s.id, bid: bi.id, viec, sl, ngay: ngayGhi, moc: Math.max(0, ...q.entries.map(x => x.id)) };
            const moi = await nhanSo(s.id, C.addEntry(s.id, bi, viec, sl, ngayGhi));
            xong(`Đã ghi sổ. ${bi.name} còn ${nf(soDu(moi, bi.id))} cái.`);
            return null;
        }
        const L0 = N.open({
            title: 'Ghi sổ bao bì', x: true, live: true,
            dirty: () => sl > 0 && { title: 'Bỏ lần ghi này?', text: 'Số vừa gõ chưa vào sổ.', ok: 'Bỏ', cancel: 'Ghi tiếp' },
            body: () => sec('', row('Nhà cung cấp', s ? e(s.supplier_name) : 'Chưa chọn', { i: 'go', do: 'ncc' }) + row('Loại bao bì', bi ? e(bi.name) : 'Chưa chọn', { i: 'go', do: 'bi' }))
                + sec('Việc cần ghi', `<div role="radiogroup" aria-label="Việc cần ghi" data-p="viec">${Object.keys(VIEC).map(v => D.nutTron(v === viec, 'viec', v, VIEC[v][0], VIEC[v][1])).join('')}</div>`)
                + sec('', `<div class="row"><span class="l">Số lượng (cái)</span>${step('sl', sl || '', { nguyen: true, nhan: 'Số lượng' })}</div>${row('Ngày', ngayVN(ngayGhi), { i: 'cal', do: 'ngay' })}`)
                + '<p class="hint">Đã ghi thì không sửa, không xóa được. Ghi nhầm thì ghi thêm một dòng bù.</p>',
            foot: () => foot(btn('Ghi sổ', 'pri', 'ok', 'ghi'), `<div class="ft" data-p="con">${dongCon()}</div>`),
            input: (f, x, L) => { const n = so(x.value); sl = n > 0 && n <= SL_TOI_DA ? Math.round(n) : 0; L.set('con', dongCon()); },
            on: {
                ncc: (id, L) => chonS(L), bi: (id, L) => chonB(L), ngay: (id, L) => chonNgay(L),
                viec: (v, L) => { viec = v; L.refresh(); return kiemNgay(L); },
                ghi: (id, L) => ghi(L)
            }
        });
        if (s) nap(L0).catch(() => {});          // chưa có mạng thì bấm Ghi sổ sẽ hỏi lại
    }

    /* =================================================================
     *  BÁO CÁO TỒN BAO BÌ, CHỐT TỒN
     * ================================================================= */
    const TEN_BC = 'Báo cáo tồn bao bì';
    function moBaoCao(s, bi) {
        let moc = [], tu = 0, d = null, tep = null, url = '', hong = '', lan = 0;       // moc: các lần chốt, mới trước · tu: tính từ lần chốt nào, 0 = mới nhất · d: { entries, total }
        const boAnh = () => { if (url) URL.revokeObjectURL(url); tep = null; url = ''; };
        async function tai(L) {
            const n = ++lan;
            boAnh();
            d = null; hong = '';
            L.refresh();
            try {
                const [m, r] = await Promise.all([C.milestones(s.id, bi.id), C.report(s.id, bi.id, tu)]);
                if (n !== lan) return;
                moc = m; d = r;
                L.refresh();
                if (r.entries.length) {
                    await yen();
                    const b = await C.reportPng({ name: s.supplier_name }, { name: bi.name }, r);
                    if (n !== lan) return;
                    tep = new File([b], D.tenTep('ton-bao-bi', bi.name, homNay()), { type: 'image/png' });
                    url = URL.createObjectURL(tep);
                }
            } catch (err) { if (n === lan) { hong = d ? 'anh' : 'so'; N.fail(err); } }
            if (n === lan) L.refresh();
        }
        const moiNhat = () => !tu || tu === moc[0].id, tenMoc = m => 'Lần chốt ' + ngayVN(m.entry_date);

        function chonMoc(L) {
            let chon = tu || moc[0].id;
            N.sheet({
                title: 'Tính từ lần chốt nào?',
                body: () => `<div role="radiogroup" aria-label="Lần chốt">${moc.map((m, i) => D.nutTron(m.id === chon, 'moc', m.id, tenMoc(m), `${m.entry_type === 'confirm' ? 'Xác nhận tồn' : 'NCC còn'} ${cai(m.qty)}${i ? '' : ' · mới nhất'}`)).join('')}</div>`
                    + '<p class="hint">Chọn lần cũ hơn thì báo cáo dài hơn. Chỉ chốt tồn được khi đang tính từ lần mới nhất.</p>',
                foot: () => btn('Đóng', 'out', '', '_dong') + btn('Xem', 'pri', 'ok', 'xem'),
                on: { moc: (id, K) => { chon = Number(id); K.refresh(); }, xem: (id, K) => { K.close(); if (chon !== (tu || moc[0].id)) { tu = chon; tai(L); } } }
            });
        }
        async function chot(L) {
            const moi = await C.report(s.id, bi.id, 0);
            if (moi.total !== d.total || moi.entries.length !== d.entries.length) { tai(L); N.toast('Sổ vừa có người ghi thêm. Xem lại báo cáo rồi hãy chốt.', 'r'); return; }
            const ghiThat = () => moGhiSo({ s, bi, viec: 'opening' });
            if (d.total < 0) {
                if (await N.ask({ title: 'Số đang âm, chưa chốt được', text: `Sổ đang ghi <b>${cai(d.total)}</b>: hàng về nhiều hơn bao bì đã gửi. Hỏi nhà cung cấp thật ra còn bao nhiêu rồi ghi số đó.`, ok: 'Ghi số còn thật', icon: 'pen' })) ghiThat();
                return;
            }
            const cuoi = moc.reduce((x, m) => Math.max(x, m.id), 0), anh = tep, bc = d;
            let daBam = false;
            N.sheet({
                title: `Chốt tồn ${nf(d.total)} cái?`,
                body: () => `<p class="p"><b>${e(bi.name)}</b> ở ${e(s.supplier_name)}. Chỉ chốt khi nhà cung cấp cũng đếm ra đúng số này.</p>${line('Nhà cung cấp báo số khác', 'Ghi số còn thật vào sổ', goIc, { i: 'pen', do: 'khac' })}${box('y', 'Từ hôm nay sổ tính lại từ số này. <b>Đã chốt thì không bỏ được.</b>')}`,
                foot: () => btn('Thôi', 'out', '', '_dong') + btn('Chốt tồn', 'pri', 'lock', 'chot'),
                on: {
                    khac: (id, K) => { K.close(); ghiThat(); },
                    chot: async () => {
                        const timChot = ds => ds.find(m => m.id > cuoi && m.entry_type === 'confirm');
                        let m = daBam ? timChot(await C.milestones(s.id, bi.id)) : null;          // bấm lại sau khi mất kết nối: lần trước có thể đã chốt rồi
                        daBam = true;
                        if (!m) m = timChot((await C.confirm(s.id, bi)).milestones);
                        daChot(s, bi, m, bc, anh);
                    }
                }
            });
        }
        const L0 = N.open({
            title: TEN_BC, x: true,
            leave: () => { lan++; boAnh(); },
            body: () => sec('', row('Nhà cung cấp', e(s.supplier_name), { i: 'go', do: 'ncc' }) + row('Loại bao bì', e(bi.name), { i: 'go', do: 'bi' })
                    + (d ? row('Tính từ', moc.length ? tenMoc(moc.find(m => m.id === tu) || moc[0]) : 'Lần ghi đầu tiên', moc.length > 1 ? { i: 'go', do: 'moc' } : null) : ''))
                + (hong === 'so' ? chuaTai('Chưa tải được báo cáo') : !d ? loading('Đang tải báo cáo…') : !d.entries.length ? empty('box', 'Chưa ghi lần nào với loại bao bì này')
                    : url ? `<img class="to" src="${url}" alt="${TEN_BC}" data-do="to">` : hong ? box('y', 'Chưa dựng được ảnh báo cáo.') + sec('', add('Dựng lại ảnh', 'hist', 'lai')) : loading('Đang dựng báo cáo…'))
                + (d && d.entries.length && !moiNhat() ? `<p class="hint">Đang tính từ lần chốt cũ. Muốn chốt tồn thì chọn lần mới nhất, ${ngayVN(moc[0].entry_date)}.</p>` : ''),
            foot: () => foot(btn('Chốt tồn', 'out', 'lock', { do: 'chot', off: !d || !d.entries.length || !moiNhat() }) + btn('Gửi ảnh', 'pri', 'share', { do: 'gui', off: !url })),
            on: {
                lai: (id, L) => tai(L),
                to: () => { N.viewer({ src: url, title: TEN_BC }); },
                moc: (id, L) => chonMoc(L),
                ncc: async (id, L) => {
                    const n = await chonNcc();
                    if (!n || n.id === s.id) return;
                    const q = await taiSo(n.id), b = q.balances.find(x => x.packaging_id === bi.id) || q.balances[0];
                    if (!b) throw new Error(`${n.supplier_name} chưa có bao bì nào trong sổ.`);
                    s = n; bi = { id: b.packaging_id, name: b.packaging_name }; tu = 0;
                    tai(L);
                },
                bi: async (id, L) => { const b = await chonLoai(soCua(s), { chiSo: true }); if (b && b.id !== bi.id) { bi = { id: b.id, name: b.name }; tu = 0; tai(L); } },
                gui: () => P.chiaSe(tep, TEN_BC),
                chot: (id, L) => chot(L)
            }
        });
        tai(L0);
    }

    /** m: lần chốt vừa ghi · bc: { entries, total } của báo cáo lúc bấm chốt · anh: ảnh báo cáo đó, null = chưa dựng xong. */
    function daChot(s, bi, m, bc, anh) {
        N.root();
        doiNccBi(s);
        moBaoBi();
        moSoBi(s, bi);
        const cum = cumAnh(s, m.id, () => L0.refresh());
        const L0 = N.open({
            title: 'Kết quả', done: true, dirty: cum.dirty, leave: cum.close,
            body: () => `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã chốt tồn bao bì</h2><b class="big">${cai(m.qty)}</b><small>${e(bi.name)} ở ${e(s.supplier_name)}, ngày ${ngayVN(m.entry_date)}</small></div>`
                + (m.qty === bc.total ? '' : box('y', `Đúng lúc bạn bấm có người ghi thêm vào sổ, nên máy chốt ${cai(m.qty)} chứ không phải ${cai(bc.total)}.`))
                + sec('Ảnh dẫn chứng', cum.html()) + '<p class="hint">Nên thêm ảnh tin nhắn nhà cung cấp xác nhận, để sau này đối chiếu.</p>',
            foot: () => foot(btn('Về sổ bao bì', 'out', '', '_dong') + btn('Gửi báo cáo', 'pri', 'share', 'gui')),
            on: {
                guilai: () => cum.lai(),
                gui: () => P.guiAnh({ title: TEN_BC, tep: D.tenTep('ton-bao-bi', bi.name, homNay()), anh: () => (anh ? Promise.resolve(anh) : C.reportPng({ name: s.supplier_name }, { name: bi.name }, bc)) })
            }
        });
    }

    /* =================================================================
     *  SẢN PHẨM ĐÃ THIẾT LẬP
     * ================================================================= */
    function moDsTl() {
        let kw = '';
        N.open({
            title: 'Sản phẩm đã thiết lập', live: true,
            search: { ph: 'Tìm sản phẩm…', input: (v, L) => { kw = v; L.refresh(); } },
            body: L => {
                const ds = timTl(kw), p = paging(L, ds, 20);
                return ds.length ? sec(kw ? `Tìm thấy · ${ds.length}` : ds.length + ' sản phẩm', p.ds.map(r => line(e(r.product_name), moTaTl(r), goIc, { do: 'mo', id: r.product_id, them: `<small>${r.packaging_id ? 'Bao bì: ' + e(r.packaging_name) : 'Không gửi bao bì'}</small>` })).join('')) + p.html
                    : kw ? empty('find', 'Không có sản phẩm nào khớp', 'Thử gõ ngắn hơn hoặc chữ khác.') : empty('box', 'Chưa có sản phẩm nào được thiết lập', 'Thiết lập một lần: nguyên liệu, số thành phẩm làm ra, bao bì. Từ đó mỗi đơn chỉ cần gõ số lượng.');
            },
            foot: () => foot(btn('Thiết lập sản phẩm mới', 'pri', 'plus', 'moi')),
            on: { mo: pid => moTl(C.recipeOf(Number(pid))), moi: () => moTl(null) }
        });
        taiTl().catch(N.fail);
    }

    /** r: thiết lập đang sửa, null = sản phẩm mới · o.mau: chép nguyên liệu, bao bì, ghi chú từ thiết lập này · o.xong(mã sản phẩm): lưu xong thì gọi. */
    function moTl(r, o) {
        const mau = r || (o && o.mau) || { yield_qty: 0, packaging_id: 0, packaging_name: '', note: '', materials: [] };
        const t = { product_id: r ? r.product_id : 0, product_name: r ? r.product_name : '', yield_qty: mau.yield_qty, packaging_id: mau.packaging_id, packaging_name: mau.packaging_name, note: mau.note, materials: mau.materials.map(m => Object.assign({}, m)) };
        /** Những gì sẽ lưu, viết thành một chuỗi để so. */
        const chup = x => JSON.stringify([x.yield_qty, x.packaging_id, x.note.trim(), x.materials.map(m => [m.material_id, m.name, m.unit, Number(m.qty)])]);
        const dauVao = chup(t);
        const mot = () => (t.yield_qty > 0 && t.materials.length ? `Một thành phẩm cần ${gach(t.materials.map(m => ({ name: m.name, unit: m.unit, qty: m.qty / t.yield_qty })), 6)}.` : 'Số thành phẩm làm ra từ lượng nguyên liệu ở trên.');

        const chonSp = L => N.choose({
            title: 'Chọn sản phẩm', ph: 'Tìm sản phẩm…', focus: false, items: C.products(''), nhom: 'Theo tên', load: kw => tim(C.products, kw, x => x.name), empty: 'Không tìm thấy sản phẩm', note: ds => nhac15(ds, 'sản phẩm'),
            line: (x, at) => line(e(x.name), C.recipeOf(x.id) ? '<b class="gr">Đã thiết lập</b>' : e(x.unit), goIc, at),
            run: async x => {
                const co = C.recipeOf(x.id);
                if (!co) return true;
                if (await N.ask({
                    title: 'Sản phẩm này đã thiết lập', text: `<b>${e(co.product_name)}</b><br>${moTaTl(co)}`, warn: t.materials.length ? 'Mở thiết lập đó thì phần đang làm ở đây bị bỏ.' : '', ok: 'Mở thiết lập đó', cancel: 'Chọn lại'
                })) { L.close(); moTl(co, o); }
                return false;
            }
        }).then(x => { if (x) { t.product_id = x.id; t.product_name = x.name; L.refresh(); } });

        /** Tìm trong danh mục, không có thì dùng luôn tên vừa gõ (mã 0). */
        function chonNl() {
            let ten = '', cuoi = [];
            return N.choose({
                title: 'Chọn nguyên liệu', ph: 'Tìm nguyên liệu…', items: C.materials(''), nhom: 'Theo tên', load: kw => tim(C.materials, kw, x => x.name).then(ds => (cuoi = ds)), empty: 'Không có trong danh mục', note: ds => nhac15(ds, 'món'),
                line: (x, at) => line(e(x.name), x.unit ? 'Đơn vị ' + e(x.unit) : '', goIc, at),
                foot: L => { ten = L.val('_tim'); return ten ? foot(btn(`Dùng tên “${e(ten)}”`, 'out', 'plus', 'xong')) : ''; },
                done: () => cuoi.find(x => norm(x.name) === norm(ten)) || { id: 0, name: ten, unit: '' }
            });
        }
        /** i: dòng đang sửa, -1 = thêm mới · L: màn thiết lập. */
        function moNl(i, m, L) {
            const x = Object.assign({}, m), sl0 = m.qty || 0, dv0 = m.unit;
            const doc = K => { x.unit = K.val('dv'); x.qty = K.num('sl') || 0; };
            N.sheet({
                title: i < 0 ? 'Thêm nguyên liệu' : 'Nguyên liệu', focus: i < 0 ? 'sl' : '',
                dirty: K => { doc(K); return (x.qty !== sl0 || x.unit !== dv0 || x.name !== m.name) && { title: 'Bỏ phần vừa gõ?', text: `<b>${e(x.name)}</b> chưa vào danh sách nguyên liệu.`, ok: 'Bỏ', cancel: 'Gõ tiếp' }; },
                body: () => row('Tên nguyên liệu', e(x.name), { i: 'swap', do: 'ten' }) + `<div class="row"><span class="l">Đơn vị</span>${fld('dv', x.unit, 'chu', { max: 30, nhan: 'Đơn vị', ph: 'kg' })}</div>`
                    + `<div class="row"><span class="l">Số lượng</span>${step('sl', x.qty || '', { nhan: 'Số lượng ' + x.name })}</div><p class="hint">Tên có trong danh mục thì đơn tính được giá trị dự kiến. Tên ngoài danh mục vẫn đặt được, nhưng không có giá.</p>`,
                foot: () => (i < 0 ? btn('Thôi', 'out', '', '_dong') : btn('Bỏ món này', 'red', 'bin', 'bo')) + btn('Xong', 'pri', 'ok', 'xong'),
                on: {
                    ten: async (id, K) => { doc(K); const n = await chonNl(); if (n) { Object.assign(x, { material_id: n.id, name: n.name, unit: n.unit || x.unit }); K.refresh(); } },
                    bo: (id, K) => { t.materials.splice(i, 1); K.close(); L.refresh(); },
                    xong: (id, K) => {
                        doc(K);
                        if (!(x.qty > 0 && x.qty <= SL_TOI_DA)) { K.$('[data-f="sl"]').focus(); throw new Error('Gõ số lượng, ví dụ 42 hoặc 0,5.'); }
                        if (i < 0) t.materials.push(x); else t.materials[i] = x;
                        K.close();
                        L.refresh();
                    }
                }
            });
        }
        async function luu(L) {
            if (!t.product_id) return chonSp(L);
            if (!t.materials.length) throw new Error('Thêm ít nhất một nguyên liệu.');
            if (!(t.yield_qty > 0)) { L.$('[data-f="me"]').focus(); throw new Error('Gõ số thành phẩm làm ra, ví dụ 100.'); }
            t.note = t.note.replace(/\s*\n\s*/g, ' ').trim();
            if (!r) {
                await taiTl();
                const co = C.recipeOf(t.product_id);
                if (co && chup(co) !== chup(t) && !await N.ask({ title: 'Có người vừa thiết lập sản phẩm này', text: `<b>${e(co.product_name)}</b><br>${moTaTl(co)}`, warn: 'Lưu thì thiết lập đó bị thay bằng thiết lập của bạn.', ok: 'Thay', kind: 'dan' })) return null;
            }
            await C.saveRecipe(t);
            cat();
            L.close();
            N.refresh();
            N.toast(`Đã lưu thiết lập ${t.product_name}.${C.groups().some(g => g.product_id === t.product_id) ? ' Đơn đang soạn đã tính lại theo.' : ''}`);
            if (o && o.xong) o.xong(t.product_id);
            return null;
        }
        async function them(L) {
            const v = await N.options({ title: r.product_name, items: [{ id: 'chep', i: 'swap', t: 'Chép sang sản phẩm khác', s: 'Giữ nguyên liệu, bao bì, ghi chú, chọn sản phẩm mới' }, { id: 'xoa', i: 'bin', red: 1, t: 'Xóa thiết lập', s: 'Hỏi lại trước khi xóa' }] });
            if (v === 'chep') moTl(null, { mau: t });
            if (v !== 'xoa' || !await N.ask({
                title: 'Xóa thiết lập này?', text: `<b>${e(r.product_name)}</b>`, ok: 'Xóa thiết lập', kind: 'dan', icon: 'bin', run: () => C.removeRecipe(r.id),
                warn: `Sản phẩm này không lập đơn được nữa.${r.packaging_id ? ' Nhập kho cũng thôi tự trừ bao bì ở nhà cung cấp.' : ''} Đơn đã lưu không đổi. <b>Không lấy lại được.</b>`
            })) return;
            cat();
            L.close();
            N.refresh();
            N.toast(`Đã xóa thiết lập ${r.product_name}.`);
        }
        N.open({
            title: 'Thiết lập sản phẩm', x: true, more: r ? them : null,
            dirty: () => (chup(t) !== dauVao || (!r && t.product_id > 0)) && { title: 'Bỏ thiết lập đang làm?', text: 'Những chỗ vừa sửa ở đây chưa được lưu.', ok: 'Bỏ', cancel: 'Làm tiếp' },
            body: () => sec('', row('Sản phẩm', t.product_id ? e(t.product_name) : 'Chưa chọn', r ? { i: 'lock' } : { i: 'go', do: 'sp' }))
                + sec(`Nguyên liệu · ${t.materials.length}`, t.materials.map((m, i) => line(e(m.name), m.material_id ? '' : 'Ngoài danh mục, không có giá', `<b style="white-space:nowrap">${luong(m.qty, m.unit)}</b>${ic('pen', 19, 'var(--lachu)')}`, { do: 'nl', id: i })).join('') + add('Thêm nguyên liệu', 'plus', 'themnl'))
                + sec('Làm ra bao nhiêu', `<div class="row"><span class="l">Thành phẩm</span>${step('me', t.yield_qty || '', { nhan: 'Số thành phẩm làm ra' })}</div><div class="spq" style="padding:9px 2px 11px;margin:0;line-height:1.5" data-p="mot">${mot()}</div>`)
                + sec('', row('Bao bì gửi đi', t.packaging_id ? e(t.packaging_name) : 'Không gửi bao bì', { i: 'go', do: 'bi' }) + field('Ghi chú gửi kèm đơn', 'ghi', t.note, 'vanban', { dong: 2, ph: 'Không bắt buộc' })),
            foot: () => foot(btn('Lưu', 'pri', 'ok', 'luu')),
            input: (f, x, L) => {
                if (f === 'ghi') t.note = x.value;
                if (f !== 'me') return;
                const n = x.value.trim() === '' ? 0 : so(x.value);
                if (n >= 0 && n <= SL_TOI_DA) { t.yield_qty = n; L.set('mot', mot()); }
            },
            change: (f, x, L) => { if (f === 'me' && x.value.trim() !== '' && so(x.value) !== t.yield_qty) { L.refresh(); N.toast('Số thành phẩm chưa đúng. Gõ số, ví dụ 100.', 'r'); } },
            on: {
                sp: (id, L) => chonSp(L),
                nl: (i, L) => moNl(Number(i), t.materials[Number(i)], L),
                themnl: async (id, L) => {
                    const n = await chonNl();
                    if (!n) return;
                    if (t.materials.some(m => (n.id ? m.material_id === n.id : norm(m.name) === norm(n.name)))) throw new Error(`${n.name} đã có trong danh sách. Chạm vào dòng đó để sửa lượng.`);
                    moNl(-1, { material_id: n.id, name: n.name, unit: n.unit, qty: 0 }, L);
                },
                bi: async (id, L) => { const b = await chonLoai(null, { khong: true }); if (b) { t.packaging_id = b.id; t.packaging_name = b.id ? b.name : ''; L.refresh(); } },
                luu: (id, L) => luu(L)
            }
        });
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    let lanDau = true;
    /** Vào khổ điện thoại. Lần đầu thì mở lại đơn soạn dở đã cất, trừ khi vừa soạn đơn khác ở khổ máy tính. */
    function vao() {
        const d = lanDau && !C.groups().length ? kho.doc() : null;
        lanDau = false;
        if (d) { treo = d.treo; C.restore({ supplier: d.ncc, type: d.loai, groups: d.ds }); }
        cat();
        N.refresh();
    }
    N.start(manDau, {
        an: '.oc-modal-mask,.oc-evid-lightbox', vao,
        roi: () => catDuoc || !C.groups().length || N.ask({ title: 'Rời màn này?', text: `Đơn đang soạn chưa lưu: ${D.moTaSoan()}. Điện thoại này không cho cất đơn, rời màn là mất.`, ok: 'Rời màn', kind: 'dan', cancel: 'Ở lại' })
    });
    P.lamMoi(() => { C.reloadOrders().then(() => N.refresh(), () => {}); taiTl().catch(() => {}); });
})();
