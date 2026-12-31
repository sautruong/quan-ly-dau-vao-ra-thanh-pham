/* =====================================================================
 *  PHIẾU TRÊN ĐIỆN THOẠI (≤ 768px): phần các màn có phiếu đều cần  —  window.NVPhieu
 *  ---------------------------------------------------------------------
 *  Nạp sau mobile_app.js, trước tệp …_mobile.js của màn. Ở đây chỉ vẽ màn và hỏi lại; tiền, tồn kho, việc ghi là của từng màn.
 *  Ngày viết 'YYYY-MM-DD', có giờ thì 'YYYY-MM-DDTHH:MM:SS' (dấu cách thay chữ T cũng được).
 *
 *    thu(ngày) 'Thứ Ba' · dm(ngày) '29/12' · ngayGon(ngày) '29/12', khác năm nay thì '29/12/2025' · them1Giay(lúc) → lúc đó cộng 1 giây
 *    luong(n, đơn vị) '12,5 kg' · nr(trên, dưới) hai dòng chữ ở cuối một dòng danh sách · con(L) lớp L còn đang mở
 *    veLai()                                        NVM.refresh() khi dòng dưới dồn lên, hay nút dưới ngón tay thành nút khác: bỏ cú chạm liền sau
 *    chuaTai(câu)                                   thân màn lúc tải hỏng, có nút Thử lại (data-do="lai")
 *    yen()                                          → Promise: đợi qua cú chạm thứ hai rồi mới làm việc nặng (dựng ảnh). Máy yếu mà đứng ngay lúc vừa mở màn
 *                                                   thì cú đó xử lý trễ, trúng nút của màn mới
 *    ngayGio({ luc, nay(), sua, dots, note })       chọn ngày giờ ghi → Promise<{ v, ngay }|null>. v: lúc vừa chọn · ngay: như v, '' = lấy giờ lúc bấm Ghi
 *    boLoc(loc, dem(), xong(), nhac) · nhanLoc(loc) màn Bộ lọc theo ngày ghi, sửa thẳng loc = { tu, den }, nhac: lời nhắc cuối màn · chữ trên nút mở bộ lọc
 *    chuaGhi(ds, toi(i))                            khung "Chưa ghi được": ds = [{ t, s }] những chỗ còn thiếu, chạm dòng nào thì toi(dòng đó)
 *    hoiDo(moTa)                                    → Promise<'tiep'|'bo'|null>: đang có phiếu dở mà bấm lập phiếu mới
 *    hoiGiu({ dong, chua, giu, luu(), bo() })       → Promise<bool>: rời phiếu đang nhập, giữ lại hay bỏ. giu: máy cất được phiếu
 *    donVi(ds, dang)                                cụm nút chọn đơn vị, có ô gõ đơn vị khác: { dv, html(), on, input(f, ô) }
 *    doiDonVi({ ten, dv, ds, note, doi(u) })        khung đổi đơn vị trong danh mục. doi(u) → Promise, hỏng thì ném lỗi
 *    guiAnh({ title, tep, anh(co), in(), luu, tick, note })   xem trước rồi gửi ảnh phiếu. anh(co) → Promise<Blob PNG> · nút bên trái: in → In, luu: true → Lưu
 *                                                   vào máy, còn lại → Đóng · tick: { t, s, on } một ô tích dưới ảnh, tích hay bỏ thì dựng lại ảnh (co = đang tích)
 *    chiaSe(File, title)                            mở bảng chia sẻ của điện thoại với ảnh đã dựng sẵn. Phải gọi ngay trong cú bấm
 *    anhCho({ man, nguoi, ten, gui(id, tệp) })      hàng ảnh của các phiếu đã ghi, gửi từng tấm; chưa gửi được thì nằm lại trên điện thoại này (xem chỗ viết)
 *    in(mo(), dong())                               in bằng đúng tờ in của bản máy tính (#print-modal). mo, dong: mở và đóng tờ in đó
 *    lamMoi(f, duoc())                              mở lại màn đầu sau hơn 3 phút thì chạy f() để lấy phiếu người khác vừa ghi. duoc: màn khác cũng cần thì tự
 *                                                   định lúc nào được chạy
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM;
    if (!N) return;

    const { e, nf, hai, ngayVN, homNay, ic, goIc, btn, foot, sec, row, line, menu, chip, box, empty, loading, fld, field } = N;

    N.icon({ in: '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>', tai: '<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500"/><path d="M4.500 19.500h15"/>' });
    N.css(`.sph{align-items:flex-start}.sph .chip{margin-top:-1px}.hetton{color:var(--dochu)}
.dvs{display:flex;gap:7px;margin-top:7px}.dvs button{flex:1;min-width:0;height:44px;border:1px solid var(--vien2);border-radius:10px;background:var(--the);font-weight:600;font-size:13.5px;text-align:center;overflow:hidden}.dvs .on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}
[data-p]>.row:last-child,[data-p]>.nl:last-child,[data-p]>.ta:last-child{border-bottom:0}
.to{width:100%;display:block;background:#fff;border:1px solid var(--vien2);box-shadow:0 6px 18px rgba(31,42,34,.16)}`);

    /* ---------- Ngày và chữ ---------- */
    const THU = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const thu = k => { const p = k.slice(0, 10).split('-').map(Number); return THU[new Date(p[0], p[1] - 1, p[2]).getDay()]; };
    const dm = k => k.slice(8, 10) + '/' + k.slice(5, 7);
    const ngayGon = k => (k.slice(0, 4) === homNay().slice(0, 4) ? dm(k) : ngayVN(k));
    const them1Giay = t => { const d = new Date(t.replace(' ', 'T')); d.setSeconds(d.getSeconds() + 1); return N.ymd(d) + 'T' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(hai).join(':'); };
    const luong = (n, dv) => nf(n) + (dv ? '&nbsp;' + e(dv) : '');
    const nr = (tren, duoi) => `<span class="nr"><b style="font-size:14.5px">${tren}</b>${duoi ? `<small>${duoi}</small>` : ''}</span>`;
    const con = L => N.layers.indexOf(L) >= 0;
    const veLai = () => { N.refresh(); N.motCham(); };
    const chuaTai = cau => empty('warn', cau, 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>`;
    const yen = () => new Promise(ok => { (function cho() { if (N.choCham()) setTimeout(cho, 50); else ok(); })(); });
    const nutChon = (on, viec, id, t) => `<button type="button"${on ? ' class="on" aria-pressed="true"' : ''} data-do="${viec}" data-id="${e(id)}">${e(t)}</button>`;

    /* ---------- Ngày giờ ghi ---------- */
    async function ngayGio(o) {
        const r = await N.pickDate({
            title: 'Chọn ngày giờ ghi', value: o.luc.slice(0, 10), time: o.luc.slice(11, 16), max: homNay(), dots: o.dots, note: o.note,
            quick: [['Hôm nay', homNay()], ['Hôm qua', homNay(-1)], ['Hôm kia', homNay(-2)]], ok: k => 'Chọn ' + dm(k)
        });
        if (!r || `${r.date}T${r.time}` === o.luc.slice(0, 16)) return null;            // không đổi gì
        const nay = o.nay();
        let v = `${r.date}T${r.time}:${(o.sua ? o.luc : nay).slice(17)}`;
        if (v > nay) { v = nay; N.toast('Giờ ghi không được sau lúc này, máy lấy giờ hiện tại.'); }
        return { v, ngay: !o.sua && v.slice(0, 16) === nay.slice(0, 16) ? '' : v };
    }

    /* ---------- Bộ lọc theo ngày ghi ---------- */
    const nhanLoc = loc => (loc.tu || loc.den ? `Ngày: ${loc.tu ? ngayGon(loc.tu) : '…'} – ${loc.den ? ngayGon(loc.den) : 'nay'}` : 'Lọc theo ngày');
    function boLoc(loc, dem, xong, nhac) {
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
            body: () => sec('Ngày ghi', `<div class="g2">${nhanh.map(([t, a, b], i) => nutChon(loc.tu === a && loc.den === b, 'nhanh', i, t)).join('')}</div>`
                + row('Từ ngày', loc.tu ? ngayVN(loc.tu) : 'Chưa chọn', { i: 'cal', do: 'tu' }) + row('Đến ngày', loc.den ? ngayVN(loc.den) : 'Chưa chọn', { i: 'cal', do: 'den' })) + (nhac ? `<p class="hint">${nhac}</p>` : ''),
            foot: () => foot(btn('Đặt lại', 'out', '', { do: 'nhanh', id: 0 }) + btn(`Xem ${dem()} phiếu`, 'pri', '', 'xem')),
            on: {
                nhanh: (i, L) => { loc.tu = nhanh[i][1]; loc.den = nhanh[i][2]; L.refresh(); },
                tu: (id, L) => chon('tu', L), den: (id, L) => chon('den', L),
                xem: (id, L) => { chot = true; L.close(); }
            },
            leave: () => { if (!chot) Object.assign(loc, cu); xong(); }
        });
    }

    /* ---------- Hỏi lại ---------- */
    function chuaGhi(ds, toi) {
        N.sheet({
            title: 'Chưa ghi được',
            body: () => ds.map((m, i) => line(m.t, m.s, goIc, { i: 'warn', ic: 'var(--cam)', do: 'toi', id: i })).join('') + '<p class="hint">Chạm vào dòng để tới đúng chỗ còn thiếu.</p>',
            foot: () => btn('Đóng', 'out', '', '_dong') + btn('Sửa từng chỗ', 'pri', 'go', { do: 'toi', id: 0 }),
            on: { toi: (i, L) => { L.close(); toi(Number(i)); } }
        });
    }
    const hoiDo = moTa => N.options({
        title: 'Còn phiếu đang nhập dở', text: moTa,
        items: [{ id: 'tiep', i: 'clock', t: 'Nhập tiếp phiếu đang dở' }, { id: 'bo', i: 'bin', red: 1, t: 'Bỏ phiếu dở, nhập phiếu mới', s: 'Phiếu dở chưa vào sổ, bỏ là mất' }]
    });
    function hoiGiu(o) {
        let kq = false;
        return new Promise(xong => N.sheet({
            title: 'Để phiếu lại, nhập sau?',
            body: () => o.dong + box('y', o.giu ? `Phiếu nằm trên điện thoại này, <b>${o.chua}</b>. Mở lại ở dòng “Phiếu đang nhập dở”.` : 'Phiếu <b>chưa vào sổ</b>. Điện thoại này không cho cất phiếu nên đóng trang là mất.'),
            foot: () => btn('Bỏ phiếu', 'red', 'bin', 'bo') + btn('Giữ lại', 'pri', 'ok', 'giu'),
            on: { bo: (id, L) => { kq = true; o.bo(); L.close(); }, giu: (id, L) => { kq = true; o.luu(); L.close(); } },
            leave: () => xong(kq)
        }));
    }

    /* ---------- Đơn vị ---------- */
    function donVi(ds, dang) {
        const x = { dv: dang || '' };
        let khac = !ds.length || (!!x.dv && ds.indexOf(x.dv) < 0);
        x.html = () => `<div class="ta"><span class="l">Đơn vị</span>${ds.length ? `<div class="dvs">${ds.map(u => nutChon(!khac && x.dv === u, 'dv', u, u)).join('')}${nutChon(khac, 'dvkhac', '', 'Khác')}</div>` : ''}${khac ? fld('dv', x.dv, 'chu', { trai: 1, max: 50, nhan: 'Đơn vị', ph: 'Gõ đơn vị…' }) : ''}</div>`;
        x.input = (f, o) => { if (f === 'dv') x.dv = o.value.trim(); };
        x.on = {
            dv: (u, L) => { x.dv = u; khac = false; L.refresh(); },
            dvkhac: (id, L) => { if (!khac) { khac = true; x.dv = ''; L.refresh(); } L.$('[data-f="dv"]').focus(); }
        };
        return x;
    }
    function doiDonVi(o) {
        const doi = (u, L) => {
            if (!u) { N.toast('Gõ đơn vị trước đã.', 'r'); return null; }
            if (u === o.dv) { L.close(); return null; }
            return o.doi(u).then(() => { L.close(); N.refresh(); N.toast(`Đã đổi đơn vị của ${o.ten} thành ${u}.`); });
        };
        N.sheet({
            title: 'Đơn vị của ' + o.ten,
            body: () => (o.ds.length ? `<div class="g2">${o.ds.map(u => nutChon(u === o.dv, 'chon', u, u)).join('')}</div>` : '') + field('Hoặc gõ đơn vị khác', 'dv', '', 'chu', { max: 50 }) + box('y', o.note),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Đổi đơn vị', 'pri', 'ok', 'doi'),
            on: { chon: doi, doi: (id, L) => doi(L.val('dv'), L) }
        });
    }

    /* ---------- Ảnh chờ gửi ---------- */
    /** man: tên kho trên điện thoại (cần mobile_draft.js) · nguoi: mã người dùng · ten: 'Ảnh hóa đơn' · gui(mã phiếu, tệp) → Promise<{ ok, message }>. Trả về:
     *    nap()              đọc ảnh lần trước chưa gửi được rồi gửi tiếp (gọi lúc mở màn)
     *    xep(id, tên, tệp)  thêm ảnh của phiếu id vào hàng        gui()      gửi hết hàng, từng tấm một
     *    ds(id)             ảnh còn chờ [{ id, ten, f, loi }]     dang()     đang gửi
     *    bo(id, tệp)        bỏ một ảnh chờ của phiếu id; không có tệp: bỏ mọi ảnh của phiếu; không có id: bỏ hết
     *    nghe               Set các hàm f(id, trả lời), gọi khi một ảnh vừa lên
     *    menu(viec)         dòng ở màn đầu, '' khi không còn ảnh  mo()       màn xem hàng chờ */
    function anhCho(o) {
        const kho = window.NVNhap.mo(o.man, o.nguoi), thuong = o.ten.toLowerCase(), nghe = new Set();
        let hang = [], dangGui = false;
        const cat = () => kho.anh.ghi(hang.map(a => new File([a.f], JSON.stringify([a.id, a.ten, a.f.name]), { type: a.f.type })));
        const ds = id => (id === undefined ? hang.slice() : hang.filter(a => a.id === Number(id)));
        const them = (id, ten, tep) => tep.map(f => ({ id: Number(id), ten, f, loi: '' }));
        function xep(id, ten, tep) {
            if (!tep.length) return;
            hang.push(...them(id, ten, tep));
            cat();
        }
        async function gui() {
            if (dangGui || !hang.length) return;
            dangGui = true;
            hang.forEach(a => { a.loi = ''; });
            N.refresh();
            for (let a; (a = hang.find(x => !x.loi));) {        // ảnh xếp thêm trong lúc đang gửi cũng được gửi luôn
                let r;
                try { r = await o.gui(a.id, a.f); } catch (err) { hang.forEach(x => { x.loi = x.loi || (err instanceof TypeError ? 'Mất kết nối' : 'Máy chủ trả lời không đúng'); }); break; }
                if (r.ok) { hang = hang.filter(x => x !== a); await cat(); nghe.forEach(f => f(a.id, r)); } else a.loi = r.message || 'Máy chủ không nhận ảnh';
                N.refresh();
            }
            dangGui = false;
            N.refresh();
        }
        function bo(id, tep) {
            hang = id === undefined ? [] : hang.filter(a => a.id !== Number(id) || (tep && a.f !== tep));
            cat();
            N.refresh();
        }
        function moHang() {
            const theo = () => { const m = new Map(); hang.forEach(a => m.set(a.id, (m.get(a.id) || []).concat(a))); return [...m]; };
            N.open({
                title: o.ten + ' chưa gửi', live: true,
                body: () => (hang.length ? sec(`${hang.length} ảnh`, theo().map(([id, x]) => line(e(x[0].ten) || 'Phiếu số ' + id, `${x.length} ảnh${x[0].loi ? ` · <span class="dt">${e(x[0].loi)}</span>` : ''}`, dangGui ? chip('Đang gửi', 'g') : '')).join('')) + box('g', 'Phiếu đã vào sổ, chỉ còn thiếu ảnh. Ảnh nằm trên điện thoại này tới khi gửi xong.')
                    : empty('ok', 'Đã gửi hết ' + thuong)),
                foot: () => (hang.length ? foot(btn('Bỏ các ảnh này', 'red', 'bin', { do: 'bo', off: dangGui }) + btn(dangGui ? 'Đang gửi…' : 'Gửi lại', 'pri', 'share', { do: 'gui', off: dangGui })) : foot(btn('Xong', 'pri', 'ok', '_dong'))),
                on: {
                    gui: () => { gui(); },
                    bo: async (id, L) => { if (await N.ask({ title: 'Bỏ các ảnh này?', text: `${hang.length} ${thuong} chưa gửi sẽ mất khỏi điện thoại này. Phiếu đã ghi không đổi.`, ok: 'Bỏ ảnh', kind: 'dan', icon: 'bin' })) { bo(); L.close(); } }
                }
            });
        }
        return {
            nghe, ds, xep, gui, bo, mo: moHang, dang: () => dangGui,
            nap: () => kho.anh.doc().then(cu => { hang = cu.map(f => { const [id, ten, goc] = JSON.parse(f.name); return them(id, ten, [new File([f], goc, { type: f.type })])[0]; }).concat(hang); return gui(); }).catch(() => {}),
            menu: viec => (hang.length ? menu('clip', o.ten + ' chưa gửi', dangGui ? 'Đang gửi…' : 'Phiếu đã ghi, còn thiếu ảnh', { do: viec, n: hang.length, red: 1, c: 'co' }) : '')
        };
    }

    /* ---------- Gửi ảnh phiếu, in ---------- */
    function chiaSe(tep, title) {
        const goi = { files: [tep], title };
        if (!navigator.canShare || !navigator.canShare(goi)) { N.toast('Trình duyệt này không mở được bảng chia sẻ. Giữ ngón tay lên ảnh rồi chọn lưu hoặc gửi.'); return; }
        navigator.share(goi).catch(err => { if (!err || err.name !== 'AbortError') N.toast('Chưa gửi được ảnh. Giữ ngón tay lên ảnh rồi chọn lưu hoặc gửi.', 'r'); });
    }
    function guiAnh(o) {
        let tep = null, url = '', hong = false, co = !!(o.tick && o.tick.on), lan = 0;
        const bo = () => { if (url) URL.revokeObjectURL(url); url = ''; };
        /** Đổi ô tích là bỏ ngay ảnh cũ, không để gửi nhầm ảnh chưa đúng ý. Ảnh dựng dở của lần trước về trễ thì bỏ. */
        const dung = L => {
            const n = ++lan;
            bo();
            hong = false;
            L.refresh();
            return o.anh(co).then(x => { if (n === lan) { tep = new File([x], o.tep, { type: 'image/png' }); url = URL.createObjectURL(x); } }, err => { if (n === lan) { hong = true; N.fail(err); } })
                .then(() => { if (n === lan) L.refresh(); });
        };
        const trai = o.in ? btn('In', 'out', 'in', 'in') : o.luu ? btn('Lưu vào máy', 'out', 'tai', 'luu') : btn('Đóng', 'out', '', '_dong');
        dung(N.open({
            title: o.title, x: true,
            leave: () => { lan++; bo(); },
            body: () => (url ? `<img class="to" src="${url}" alt="${e(o.title)}" data-do="to">`
                : hong ? empty('warn', 'Chưa dựng được ảnh') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>` : loading('Đang dựng ảnh…'))
                + (o.tick ? sec('', N.tick('co', co, o.tick.t, o.tick.s)) : '')
                + (url ? `<p class="hint">${o.note ? o.note + ' ' : ''}Bấm Gửi ảnh thì điện thoại mở bảng chia sẻ: Zalo, Messenger${o.luu ? '' : ', lưu vào máy'}.</p>` : ''),
            foot: () => (url ? foot(trai + btn('Gửi ảnh', 'pri', 'share', 'gui')) : ''),
            change: (f, x, L) => { co = x.checked; dung(L); },
            on: {
                lai: (id, L) => dung(L),
                to: () => { N.viewer({ src: url, title: o.title }); },
                in: () => o.in(),
                luu: () => { Object.assign(document.createElement('a'), { href: url, download: o.tep }).click(); N.toast('Ảnh nằm trong mục Tải xuống của điện thoại.'); },
                gui: () => chiaSe(tep, o.title)
            }
        }));
    }
    const kieuIn = document.createElement('style');
    kieuIn.textContent = '@media print{html,body.nvp-in{height:auto!important;overflow:visible!important}body.nvp-in>:not(#print-modal){display:none!important}body.nvp-in>#print-modal{position:static!important}}';
    document.head.appendChild(kieuIn);
    let donIn = null;               // dọn tờ in đang mở
    /** Lúc in đưa tờ in ra thẳng body, giấu hết phần còn lại: tờ dài tự sang trang, không cụt theo chiều cao trang bên dưới.
     *  Có máy báo "in xong" khi khung in vừa mở, nên đợi lần chạm kế tiếp mới dọn. */
    async function inTo(mo, dong) {
        if (donIn) donIn();
        await mo();
        const to = document.getElementById('print-modal'), cho = document.createComment('');
        to.replaceWith(cho);
        document.body.appendChild(to);
        document.body.classList.add('nvp-in');
        donIn = () => { donIn = null; dong(); cho.replaceWith(to); document.body.classList.remove('nvp-in'); };
        window.print();
        setTimeout(() => N.el.addEventListener('pointerdown', () => { if (donIn) donIn(); }, { once: true }), 1500);
    }

    /* ---------- Điện thoại hay để màn mở cả ngày ---------- */
    function lamMoi(f, duoc = () => N.layers.length === 1) {
        let luc = Date.now();
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { luc = Date.now(); return; }
            if (Date.now() - luc >= 180000 && N.onPhone() && duoc()) f();
        });
    }

    window.NVPhieu = { thu, dm, ngayGon, them1Giay, luong, nr, con, veLai, chuaTai, yen, ngayGio, nhanLoc, boLoc, chuaGhi, hoiDo, hoiGiu, donVi, doiDonVi, anhCho, guiAnh, chiaSe, in: inTo, lamMoi };
})();
