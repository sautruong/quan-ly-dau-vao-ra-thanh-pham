/* =====================================================================
 *  ĐƠN ĐẶT HÀNG TRÊN ĐIỆN THOẠI (≤ 768px): phần chung của Đặt hàng nguyên vật liệu và Đặt hàng cà phê  —  window.NVDon
 *  ---------------------------------------------------------------------
 *  Nạp sau mobile_receipt.js, trước tệp …_mobile.js của màn. Ở đây chỉ vẽ màn và hỏi lại; số liệu, lệnh ghi, tờ phiếu là của lõi màn
 *  (OM_CORE, OC_CORE). Các mảnh đánh dấu * không cần lõi, gọi thẳng NVDon.buocSl(…): màn Đơn hàng từ chi nhánh chỉ dùng những mảnh này.
 *
 *    const D = NVDon(C, { ncc, taiNcc, soan })  C: lõi của màn, cần có supplier, info, saveInfo · orders, reloadOrders, removeOrder ·
 *                                               header, saveHeader, roles, signs, saveSigns
 *        ncc(id)       dòng nhà cung cấp trong danh mục · null: đã xóa khỏi danh mục · undefined: chưa tải
 *        taiNcc(id)    → Promise<dòng|null>. Màn nào hiện D.secGoi(id) thì tự gọi trước để có số điện thoại
 *        soan()        đơn đang soạn có gì: '3 mặt hàng', '' = đơn trống
 *
 *   Nhà cung cấp
 *    D.ganDay() các nơi đặt gần đây nhất · D.dongNcc(n) một nơi trong danh sách chọn (data-do="chon")
 *    D.secGoi(id) khối "Gọi nhà cung cấp" (data-do="goi") · D.goi(id) gọi: nhiều số thì hỏi, chưa có số thì mở chỗ ghi
 *    D.moTtNcc(id)                             màn Thông tin nhà cung cấp
 *   Đơn đang soạn
 *    D.moTaSoan()                              'Tên nhà cung cấp · 3 mặt hàng'
 *    D.hoiBoSoan(o) · hoiDatLai() · hoiXoaHet()  → Promise<bool>: hỏi trước khi bỏ đơn đang soạn (o như NVM.ask) · để đặt lại đơn cũ · để xóa hết
 *  * D.buocSl(mã, số, tên) ô số lượng của một dòng · D.oSl(ghi(mã, số, L))  { input, change } của màn có các ô đó
 *  * D.thieuSl({ vat, ds, bo(), L, o, nhac })  khung "… chưa có số lượng". ds: [[tên, dòng phụ]] · vat: 'món' hoặc 'sản phẩm' · L, o: màn đơn, ô cần gõ
 *                                              nhac: câu cuối khung, không có thì nói chuyện lưu và in đơn
 *    D.xemPhieu({ anh(), duoi(hong), luu() })  màn Xem phiếu trước khi lưu. anh → Promise<Blob> · duoi: phần dưới ảnh, hong = chưa dựng được ảnh
 *    D.ketQua({ don, cau, tien, dem, hang, truoc, nhac, nua(), gui() })   màn Kết quả. truoc: đơn lưu từ lần bấm trước, chỉ mất câu trả lời · nhac: hàng về thì làm gì
 *   Đơn đã lưu: { id, supplier_id, supplier_name, received, created_at, … }
 *    D.ngay(đơn) '29/12/2026' · D.gio(đơn) '09:15' · D.nhan(đơn) nhãn Chờ nhận, Đã nhận · D.giaTri(n) số tiền lớn, chưa có giá thì nói rõ
 *    D.moDaLuu({ tab, tim, ph, ten(đơn), hang(đơn, từ khóa), tien(đơn), dem, mo(id) })   màn Đơn đã lưu. tab: 'tat' 'cho' 'da' · tim: { focus, noi }
 *                                              ten → [tên hàng] để tìm · hang: phần giữa thẻ · dem: [nhãn, đơn → số]
 *    D.vaiMon(ds, tên(món), từ khóa)           → { ds, khac }: vài món hiện trên thẻ, khac = còn mấy món không hiện
 *    D.xoaDon(đơn, 'mô tả', giá trị, L)        hỏi rồi xóa, xong thì đóng màn L
 *   Khác
 *    D.moTtDon()                               màn Thông tin in trên đơn → Chữ ký trên đơn
 *    D.anh(khoa, dung())                       ảnh phiếu dựng gần nhất: khoa và phần in chung không đổi thì dùng lại, khỏi dựng lần nữa
 *  * D.tenTep(đầu, tên, ngày)                  'don-dat-hang-nguyen-trang-2026-12-29.png'
 *  * D.nutTich(on, việc, id, ruột, khóa) ô tích cả dòng · D.nutTron(on, việc, id, chữ, dòng phụ) chọn một · D.nutPhu(biểu tượng, việc, id, nhãn)
 *  * D.SL_TOI_DA                               số lượng lớn nhất nhận vào
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, P = window.NVPhieu;
    if (!N || !P) return;

    const { e, tien, so, norm, ngayVN, ic, goIc, btn, mini, foot, sec, line, chip, box, add, tabs, empty, loading, field, step, paging } = N;
    const { con, ngayGon, veLai, chuaTai, yen } = P;
    const SL_TOI_DA = 99999999;

    N.css(`.hh{display:flex;align-items:center;border-bottom:1px solid var(--vien)}.hh:last-child{border-bottom:0}.hh>.nl{flex:1;width:auto;min-width:0;border-bottom:0}
.hoi,.sph .bo{width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:10px}.hoi{margin-right:-8px;color:var(--lachu)}.sph .bo{margin:-12px -14px -12px 0;color:var(--mo)}.hoi:active,.sph .bo:active{background:var(--xam)}
.dat{display:flex;align-items:center;gap:8px;margin-top:10px}.dat .step{flex:1;min-width:0;margin:0}.dat .step button{flex:none}.dat .step input{flex:1;min-width:0}
.hai2{display:flex;gap:8px;margin-top:10px}.hai2 .mini{flex:1;min-width:0}.ft b:not(.money){color:var(--chu)}
.tron{width:24px;height:24px;border-radius:99px;border:1.5px solid var(--tat);flex:none}.tron.on{border:7px solid var(--xanh)}`);

    const nutTich = (on, viec, id, ruot, khoa) => `<button type="button" class="nl${khoa ? ' dis' : ''}" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-do="${viec}" data-id="${e(id)}"${khoa ? ' disabled' : ''}><span class="tick${on ? ' on' : ''}">${ic('ok', 16)}</span>${ruot}</button>`;
    const nutTron = (on, viec, id, t, s) => `<button type="button" class="nl" role="radio" aria-checked="${on ? 'true' : 'false'}" data-do="${viec}" data-id="${e(id)}"><span class="tron${on ? ' on' : ''}"></span><span class="mt"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span></button>`;
    const nutPhu = (i, viec, id, nhan) => `<button type="button" class="hoi" data-do="${viec}" data-id="${e(id)}" aria-label="${e(nhan)}">${ic(i, 20)}</button>`;
    const tenTep = (dau, ten, ngay) => `${dau}-${norm(ten).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${ngay.slice(0, 10)}.png`;

    const O_NCC = [['supplier_name', 'Tên nhà cung cấp', 'chu', 255], ['phone_number', 'Điện thoại', 'dt', 50], ['email', 'Email', 'thu', 255], ['website', 'Website', 'web', 255], ['address', 'Địa chỉ', 'vanban', 255]];
    const O_CTY = [['company_name', 'Tên công ty', 'chu'], ['company_enname', 'Tên tiếng Anh', 'chu'], ['company_address', 'Địa chỉ', 'vanban'], ['company_phone', 'Điện thoại', 'dt'], ['company_email', 'Email', 'thu']];
    /** Những ô người dùng vừa đổi: { ô: chữ mới }. O = [[ô, nhãn, loại]], cu(ô) = chữ đang lưu. */
    const oDoi = (L, O, cu) => O.reduce((r, [k]) => { const v = L.val(k); if (v !== String(cu(k) || '').trim()) r[k] = v; return r; }, {});
    const cacO = (O, cu) => sec('', O.map(([k, nhan, loai, max]) => field(nhan, k, cu(k) || '', loai, { dong: 2, max })).join(''));

    /** Các số gọi được trong ô Điện thoại (có nơi ghi hai số, kèm mã vùng, mất số 0 ở đầu): [{ so: số để gọi, t: chữ đang ghi }]. */
    function soGoi(dt) {
        return String(dt || '').split(/\s-\s|\s{2,}|[/,;\n]/).map(t => {
            const s = t.replace(/\D/g, '');
            return { t: t.trim(), so: /^84\d{9,}$/.test(s) ? '+' + s : /^[1-9]\d{8,9}$/.test(s) ? '0' + s : s };
        }).filter(x => x.so.length >= 8);
    }
    /** Mở bàn phím gọi điện. Trả false nếu ô Điện thoại không có số nào gọi được. */
    async function goiSo(dt) {
        const ds = soGoi(dt);
        if (!ds.length) return false;
        const s = ds.length > 1 ? await N.options({ title: 'Gọi số nào?', items: ds.map(x => ({ id: x.so, i: 'phone', t: e(x.t) })) }) : ds[0].so;
        if (s) Object.assign(document.createElement('a'), { href: 'tel:' + s }).click();
        return true;
    }

    /* ---------- Ô số lượng của từng dòng đơn: data-f = 'sl' + mã ---------- */
    const buocSl = (ma, n, ten) => step('sl' + ma, n || '', { nhan: 'Số lượng ' + ten }).replace('<input ', '<input placeholder="Nhập" ');
    const docSl = x => (x.value.trim() === '' ? 0 : so(x.value));
    const oSl = ghi => ({
        input: (f, x, L) => { const n = docSl(x); if (n >= 0 && n <= SL_TOI_DA) ghi(Number(f.slice(2)), Math.round(n * 1000) / 1000, L); },
        change: (f, x, L) => {
            const n = docSl(x), sai = !(n >= 0) ? 'Số lượng chưa đúng. Gõ số, ví dụ 12,5.' : n > SL_TOI_DA ? 'Số lượng lớn quá.' : '';
            if (sai) ghi(Number(f.slice(2)), so(x.defaultValue) || 0, L);       // ô trở về số lúc chưa gõ
            N.refresh();
            if (sai) N.toast(sai, 'r');
        }
    });

    function thieuSl(o) {
        const n = o.ds.length;
        N.sheet({
            title: `${n} ${o.vat} chưa có số lượng`,
            body: () => o.ds.map(([t, s]) => line(t, s, chip('Trống', 'y'), { i: 'warn', ic: 'var(--cam)' })).join('')
                + `<p class="hint">${o.nhac || o.vat.charAt(0).toUpperCase() + o.vat.slice(1) + ' không có số lượng sẽ không được lưu và không in lên đơn.'}</p>`,
            foot: () => btn('Bỏ khỏi đơn', 'out', 'bin', 'bo') + btn('Nhập số lượng', 'pri', 'pen', 'nhap'),
            on: {
                bo: (id, L) => { L.close(); o.bo(); },
                nhap: (id, L) => { L.close(); const x = o.L.$(`[data-f="${o.o}"]`); if (x) { x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); } }
            }
        });
    }

    function xemPhieu(o) {
        let url = '', hong = false;
        const dung = L => o.anh().then(b => { if (con(L)) url = URL.createObjectURL(b); }, err => { hong = true; if (con(L)) N.fail(err); }).then(() => { if (con(L)) L.refresh(); });
        const L0 = N.open({
            title: 'Xem phiếu trước khi lưu',
            leave: () => { if (url) URL.revokeObjectURL(url); },
            body: () => (url ? `<img class="to" src="${url}" alt="Đơn đặt hàng" data-do="to">` : hong ? box('y', 'Chưa dựng được ảnh phiếu. Đơn vẫn lưu được, gửi ảnh sau cũng được.') + sec('', add('Dựng lại ảnh', 'hist', 'lai')) : loading('Đang dựng phiếu…'))
                + o.duoi(hong) + '<p class="hint">Sửa tên công ty, liên hệ, chữ ký ở màn đầu, mục Thông tin in trên đơn.</p>',
            foot: () => foot(btn('Quay lại sửa', 'out', '', '_dong') + btn('Lưu đơn', 'pri', 'ok', 'luu')),
            on: {
                to: () => { N.viewer({ src: url, title: 'Đơn đặt hàng' }); },
                lai: (id, L) => { hong = false; L.refresh(); return dung(L); },
                luu: () => o.luu()
            }
        });
        yen().then(() => { if (con(L0)) dung(L0); });
    }

    /* ---------- Đơn đã lưu ---------- */
    const ngay = d => ngayVN(d.created_at), gio = d => d.created_at.slice(11, 16);
    const nhan = d => (d.received ? chip('Đã nhận', 'g') : chip('Chờ nhận', 'y'));
    const giaTri = n => (n > 0 ? `<b class="big money">${tien(n)}</b>` : '<b class="big">Chưa có giá mua</b>');
    /** Quá 4 món thì hiện 3. Đang tìm thì món khớp đứng trước. */
    function vaiMon(ds, ten, k) {
        ds = ds.slice();
        if (k) ds.sort((a, b) => (norm(ten(b)).indexOf(k) >= 0) - (norm(ten(a)).indexOf(k) >= 0));
        const n = ds.length > 4 ? 3 : ds.length;
        return { ds: ds.slice(0, n), khac: ds.length - n };
    }

    const MANH = { buocSl, oSl, thieuSl, tenTep, nutTich, nutTron, nutPhu, SL_TOI_DA };       // không cần lõi

    window.NVDon = (C, { ncc, taiNcc, soan }) => {
        /* ---------- Chọn nhà cung cấp ---------- */
        /** [{ id, supplier_name, phone_number, luc: lần đặt cuối }], nơi đã xóa khỏi danh mục thì bỏ qua. */
        function ganDay() {
            const m = new Map();
            C.orders().forEach(d => { const id = Number(d.supplier_id); if (id && !m.has(id) && ncc(id) !== null) m.set(id, Object.assign({ id, supplier_name: d.supplier_name }, ncc(id), { luc: d.created_at })); });
            return [...m.values()].slice(0, 5);
        }
        /** phone_number undefined: chưa tải. */
        const dongNcc = n => line(e(n.supplier_name), [n.phone_number === undefined ? '' : e(n.phone_number) || 'Chưa có số điện thoại', n.luc ? 'đặt lần cuối ' + ngayGon(n.luc) : ''].filter(Boolean).join(' · '), goIc, { do: 'chon', id: n.id });

        /* ---------- Đơn đang soạn ---------- */
        const tenNcc = () => e((C.supplier() || {}).supplier_name);
        const moTaSoan = () => [tenNcc(), soan()].filter(Boolean).join(' · ');
        const hoiBoSoan = o => N.ask(Object.assign({ text: `Đơn đang soạn cho <b>${tenNcc()}</b> có ${soan()}, chưa lưu.`, kind: 'dan' }, o));
        const hoiDatLai = async () => !soan() || hoiBoSoan({
            title: 'Bỏ đơn đang soạn dở?', html: box('y', 'Mỗi lúc chỉ soạn được một đơn. Đặt lại đơn này thì <b>danh sách đang soạn bị bỏ</b>.'),
            ok: 'Bỏ đơn, đặt lại', icon: 'plus', cancel: 'Giữ đơn dở'
        });
        const hoiXoaHet = () => hoiBoSoan({ title: 'Xóa nội dung đơn?', warn: 'Danh sách hàng đang soạn bị xóa hết. <b>Không lấy lại được.</b>', ok: 'Xóa', icon: 'bin' });

        function ketQua(o) {
            const d = o.don;
            N.root();
            N.refresh();
            N.open({
                title: 'Kết quả', done: true, live: true,
                body: () => `<div class="done"><span>${ic('ok', 38)}</span><h2>${o.cau}</h2>${giaTri(o.tien)}<small>Giá trị dự kiến, tính theo giá mua gần nhất</small></div>`
                    + (o.truoc ? box('g', 'Đơn đã lưu từ lần bấm trước, chỉ mất câu trả lời của máy chủ. Máy không lưu trùng.') : '')
                    + sec(`${e(d.supplier_name)} · ${o.dem}`, o.hang) + secGoi(d.supplier_id)
                    + `<p class="hint">${o.nhac || 'Hàng về thì nhập ở màn Nhập mua hàng hóa. Phiếu nhập khớp đơn thì máy tự ghi “Đã nhận”.'}</p>`,
                foot: () => foot(btn('Lập đơn nữa', 'out', 'plus', 'nua') + btn('Gửi ảnh đơn', 'pri', 'share', 'gui')),
                on: { goi, nua: () => { N.root(); o.nua(); }, gui: () => o.gui() }
            });
        }

        /* ---------- Đơn đã lưu ---------- */
        function moDaLuu(o) {
            let tab = o.tab, kw = '';
            const hop = t => { const k = norm(kw); return C.orders().filter(d => (t === 'tat' || !!d.received === (t === 'da')) && (!k || norm([d.supplier_name].concat(o.ten(d)).join(' | ')).indexOf(k) >= 0)); };
            const the = d => `<button type="button" class="sec sp" data-do="don" data-id="${d.id}"><div class="sph"><b>${e(d.supplier_name)}</b>${nhan(d)}</div><div class="spq">${ngay(d)} ${gio(d)}</div>${o.hang(d, norm(kw))}`
                + `<div class="two"><span><small>Giá trị dự kiến</small>${o.tien(d) > 0 ? `<b class="money">${tien(o.tien(d))}</b>` : '<b>Chưa có giá mua</b>'}</span><span><small>${o.dem[0]}</small><b>${o.dem[1](d)}</b></span></div></button>`;
            N.open({
                title: 'Đơn đã lưu', live: true,
                search: Object.assign({ ph: o.ph, input: (v, L) => { kw = v; L.refresh(); } }, o.tim),
                body: L => {
                    const p = paging(L, hop(tab), 10, 'đơn'), n = C.orders().length;
                    return tabs([['tat', 'Tất cả'], ['cho', 'Chờ nhận'], ['da', 'Đã nhận']].map(([id, t]) => [id, `${t} ${hop(id).length}`]), tab, 'tab')
                        + (p.ds.length ? p.ds.map(the).join('') : kw ? empty('find', 'Không có đơn nào khớp', 'Thử gõ ngắn hơn hoặc chữ khác.')
                            : tab === 'cho' ? empty('ok', 'Không có đơn nào đang chờ nhận') : empty('hist', n ? 'Chưa có đơn nào đã nhận' : 'Chưa có đơn nào được lưu')) + p.html
                        + (n >= 50 ? '<p class="hint">Màn này giữ 50 đơn gần nhất.</p>' : '');
                },
                on: { tab: (id, L) => { tab = id; L.page = 1; L.refresh(); L.$('main').scrollTop = 0; }, don: id => o.mo(Number(id)) }
            });
            C.reloadOrders().then(() => N.refresh(), N.fail);           // lấy cả đơn người khác vừa lưu, vừa nhận
        }
        async function xoaDon(d, moTa, gt, L) {
            if (!await N.ask({
                title: `Xóa đơn ${ngay(d)}?`, text: `<b>${e(d.supplier_name)}</b><br>${moTa}${gt > 0 ? ', dự kiến ' + tien(gt) : ''}`,
                warn: (d.received ? 'Đơn biến khỏi danh sách. Phiếu nhập và tồn kho giữ nguyên. ' : 'Đơn biến khỏi danh sách. Hàng về thì máy không còn đơn để đối chiếu. ') + '<b>Không lấy lại được.</b>',
                ok: 'Xóa đơn', kind: 'dan', icon: 'bin', run: () => C.removeOrder(d.id)
            })) return;
            L.close();
            N.refresh();
            N.toast(`Đã xóa đơn ${ngay(d)}.`);
        }

        /* ---------- Gọi, sửa thông tin nhà cung cấp ---------- */
        async function goi(id) {
            const n = await taiNcc(Number(id));
            if (await goiSo(n && n.phone_number)) return;
            moTtNcc(Number(id));
            N.toast('Nhà cung cấp này chưa có số gọi được. Ghi số vào đây rồi bấm Gọi.');
        }
        /** Nơi đã xóa khỏi danh mục thì không hiện. */
        function secGoi(id) {
            const n = ncc(Number(id));
            return n === null ? '' : sec('', line('Gọi nhà cung cấp', n ? e(n.phone_number) || 'Chưa có số điện thoại, chạm để ghi' : '…', goIc, { i: 'phone', do: 'goi', id }));
        }
        function moTtNcc(id) {
            let d = null, loi = false;
            const cu = k => d[k], doi = L => (d ? oDoi(L, O_NCC, cu) : {});
            const tai = L => { loi = false; return C.info(id).then(r => { d = r; }, err => { loi = true; if (con(L)) N.fail(err); }).then(() => { if (con(L)) L.refresh(); }); };
            const L0 = N.open({
                title: 'Thông tin nhà cung cấp',
                dirty: L => Object.keys(doi(L)).length > 0,
                body: () => (d ? cacO(O_NCC, cu) : loi ? chuaTai('Chưa tải được thông tin') : loading()),
                foot: () => (d ? foot(btn('Gọi', 'out', 'phone', 'goi') + btn('Lưu', 'pri', 'ok', 'luu')) : ''),
                on: {
                    lai: (x, L) => { loi = false; L.refresh(); return tai(L); },
                    goi: (x, L) => goiSo(L.val('phone_number')).then(ok => { if (!ok) { L.$('[data-f="phone_number"]').focus(); N.toast('Ghi số điện thoại vào ô này trước đã.', 'r'); } }),
                    luu: (x, L) => {
                        const m = doi(L);
                        if (m.supplier_name === '') { L.$('[data-f="supplier_name"]').focus(); throw new Error('Tên nhà cung cấp không được để trống.'); }
                        if (m.address) m.address = m.address.replace(/\s*\n\s*/g, ' ');
                        if (!Object.keys(m).length) { L.close(); return null; }
                        return C.saveInfo(id, m).then(() => {
                            if (ncc(id)) Object.assign(ncc(id), m);
                            L.close();
                            N.refresh();
                            N.toast('Đã lưu thông tin nhà cung cấp.');
                        });
                    }
                }
            });
            tai(L0);
        }

        /* ---------- Thông tin in trên đơn ---------- */
        function moTtDon() {
            const ky = () => line('Chữ ký trên đơn', e(C.signs().map(s => s.role).join(', ')) || 'Chưa chọn chức danh nào', goIc, { i: 'pen', do: 'ky' }), doi = L => oDoi(L, O_CTY, C.header);
            N.open({
                title: 'Thông tin in trên đơn',
                dirty: L => Object.keys(doi(L)).length > 0,
                body: () => cacO(O_CTY, C.header) + `<section class="sec" data-p="ky">${ky()}</section><p class="hint">Dùng chung cho mọi người đặt hàng.</p>`,
                foot: () => foot(btn('Lưu', 'pri', 'ok', 'luu')),
                on: {
                    ky: (id, L) => moChuKy(() => L.set('ky', ky())),
                    luu: async (id, L) => {
                        const m = doi(L);
                        if (m.company_name === '') { L.$('[data-f="company_name"]').focus(); throw new Error('Tên công ty không được để trống.'); }
                        for (const k of Object.keys(m)) await C.saveHeader(k, m[k]);
                        L.close();
                        N.toast(Object.keys(m).length ? 'Đã lưu. Ảnh đơn in theo thông tin mới.' : 'Không có gì thay đổi.');
                    }
                }
            });
        }

        /* ---------- Chữ ký trên đơn ---------- */
        const nhoTen = {};              // chức danh vừa bỏ tích → tên người ký, tích lại thì có sẵn
        const coVai = (t, tru) => C.roles().concat(C.signs().map(s => s.role)).some(r => r !== tru && norm(r) === norm(t));
        const chuVai = L => L.val('vai').replace(/\s+/g, ' ');
        /** Lưu chức danh và chữ ký rồi đóng khung L. */
        const luuKy = (roles, signs, L) => C.saveSigns(roles, signs).then(() => { if (L) L.close(); veLai(); });
        function kiemVai(L, tru) {
            const t = chuVai(L);
            if (t && !coVai(t, tru)) return t;
            L.$('[data-f="vai"]').focus();
            throw new Error(t ? `Đã có chức danh “${t}”.` : 'Gõ tên chức danh.');
        }
        function moChuKy(xong) {
            const dong = (vai, ten, on) => '<div class="hh">' + nutTich(on, 'in', vai, `<span class="mt"><b>${e(vai)}</b><small>${e(ten) || 'Chưa ghi tên'}</small></span>`) + nutPhu('pen', 'sua', vai, 'Sửa ' + vai) + '</div>';
            N.open({
                title: 'Chữ ký trên đơn', live: true, leave: xong,
                body: () => {
                    const ky = C.signs();
                    return sec('Đang in trên đơn', ky.map(s => dong(s.role, s.name, true)).join('') || '<p class="hint">Chưa chọn chức danh nào, đơn không có chỗ ký.</p>')
                        + sec('Chưa in', C.roles().filter(r => !ky.some(s => s.role === r)).map(r => dong(r, nhoTen[r], false)).join('') + add('Thêm chức danh', 'plus', 'them')) + '<p class="hint">Thứ tự từ trên xuống là thứ tự từ trái sang trên đơn.</p>';
                },
                on: {
                    in: vai => {
                        const ky = C.signs(), s = ky.find(x => x.role === vai);
                        if (s) nhoTen[vai] = s.name;
                        return luuKy(C.roles(), s ? ky.filter(x => x !== s) : ky.concat({ role: vai, name: nhoTen[vai] || '' }));
                    },
                    sua: vai => moSuaKy(vai),
                    them: () => {
                        N.sheet({
                            title: 'Thêm chức danh', focus: 'vai',
                            body: () => field('Tên chức danh', 'vai', '', 'chu', { max: 60, ph: 'Ví dụ: Quản đốc' }) + '<p class="hint">Thêm xong thì tích vào để in lên đơn.</p>',
                            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'chot'),
                            on: { chot: (id, L) => luuKy(C.roles().concat(kiemVai(L)), C.signs(), L) }
                        });
                    }
                }
            });
        }
        function moSuaKy(vai) {
            const ky = C.signs(), i = ky.findIndex(s => s.role === vai), dangIn = i >= 0;
            /** Lưu những gì vừa gõ. buoc: -1 đưa lên trước, 1 đưa ra sau, 0 giữ chỗ. */
            const chot = (L, buoc) => {
                const t = kiemVai(L, vai), ds = ky.slice();
                if (dangIn) { ds.splice(i, 1); ds.splice(i + buoc, 0, { role: t, name: L.val('ten') }); }
                if (t !== vai) nhoTen[t] = nhoTen[vai];
                return luuKy(C.roles().map(r => (r === vai ? t : r)), ds, L);
            };
            N.sheet({
                title: vai,
                dirty: L => chuVai(L) !== vai || (dangIn && L.val('ten') !== ky[i].name),
                body: () => field('Tên chức danh', 'vai', vai, 'chu', { max: 60 }) + (dangIn ? field('Người ký', 'ten', ky[i].name, 'chu', { max: 80, ph: 'Để trống thì ký tay' })
                    + `<div class="hai2">${mini('Đưa lên trước', 'back', { do: 'dua', id: -1, off: i === 0 })}${mini('Đưa ra sau', 'go', { do: 'dua', id: 1, off: i === ky.length - 1 })}</div>` : '<p class="hint">Tích vào chức danh này để in lên đơn rồi mới ghi tên người ký.</p>'),
                foot: () => btn('Xóa chức danh', 'red', 'bin', 'xoa') + btn('Lưu', 'pri', 'ok', 'luu'),
                on: {
                    dua: (n, L) => chot(L, Number(n)),
                    luu: (id, L) => chot(L, 0),
                    xoa: (id, L) => N.ask({
                        title: `Xóa chức danh “${vai}”?`, text: dangIn ? 'Đơn in ra không còn chỗ ký này. Đơn đã gửi trước đó không đổi.' : 'Chức danh này đang không in trên đơn.', ok: 'Xóa', kind: 'dan', icon: 'bin',
                        run: () => luuKy(C.roles().filter(r => r !== vai), ky.filter(s => s.role !== vai))
                    }).then(ok => { if (ok) L.close(); })
                }
            });
        }

        /* ---------- Ảnh phiếu dựng gần nhất: xem trước rồi gửi thì khỏi dựng lại ---------- */
        let giu = null;
        function anh(khoa, dung) {
            const k = JSON.stringify([khoa, O_CTY.map(x => C.header(x[0])), C.signs()]);
            if (!giu || giu.k !== k) {
                const a = giu = { k, hua: dung() };
                a.hua.catch(() => { if (giu === a) giu = null; });
            }
            return giu.hua;
        }

        return Object.assign({
            ganDay, dongNcc, goi, secGoi, moTtNcc, moTaSoan, hoiBoSoan, hoiDatLai, hoiXoaHet, xemPhieu, ketQua,
            ngay, gio, nhan, giaTri, vaiMon, moDaLuu, xoaDon, moTtDon, anh
        }, MANH);
    };
    Object.assign(window.NVDon, MANH);
})();
