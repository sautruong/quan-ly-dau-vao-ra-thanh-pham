/* =====================================================================
 *  KHUNG ĐIỆN THOẠI DÙNG CHUNG (≤ 768px)  —  window.NVM
 *  ---------------------------------------------------------------------
 *  Dựng một màn kiểu app phủ kín trang: tiêu đề đứng yên, thân cuộn, nút chính đứng yên ở chân màn, mở theo từng lớp,
 *  khung trượt từ dưới lên, lịch, danh sách chọn, ô tìm có micro. Bản máy tính (#wrapper) vẫn nằm bên dưới, chỉ bị ẩn;
 *  xoay ngang hoặc kéo rộng quá 768px là hiện lại. Script lỗi / máy quá cũ thì trang tự về bố cục cũ.
 *
 *  Vẽ trong shadow root của #nvm: CSS của trang không lọt vào, CSS ở đây không lọt ra. Thêm kiểu riêng cho một màn: NVM.css('…').
 *  Chụp ảnh bằng html2canvas: tờ cần chụp phải nằm NGOÀI #nvm, khung mang dấu data-html2canvas-ignore nên không có trong ảnh.
 *
 *  MỞ MÀN
 *    NVM.start(gốc, { vao, ra, an, roi }) màn đầu. Tuỳ chọn: vao/ra gọi khi chuyển sang khổ điện thoại / máy tính · an = bộ chọn CSS của các khối
 *                                         bản máy tính nằm NGOÀI #wrapper cần ẩn · roi() → Promise<bool> hỏi trước khi rời trang bằng ‹ hoặc 🏠
 *    NVM.di(url, thay)                    đóng hết lớp rồi sang trang khác (thay: không để lại trang này trong lịch sử). url có thể là hàm
 *    NVM.open(màn) → L                    mở thêm một màn         NVM.sheet(màn) → L     khung trượt từ dưới lên
 *    NVM.ask({ title, text, html, warn, ok, kind, icon, cancel, run }) → Promise<true|false>     hỏi lại (kind 'dan' = nút đỏ)
 *                                         run() → Promise: việc làm ngay khi đồng ý. Nút quay tới khi xong; hỏng thì báo lỗi và khung ở lại
 *    NVM.options({ title, text, items: [{ id, t, s, r, i, red, off }], cancel }) → Promise<id|null>     t chữ đậm · s dòng phụ · r chữ bên phải
 *    NVM.choose({ title, ph, items | load(từ khoá), line(món, nút), hint, empty, run }) → Promise<món|null>   chọn từ danh sách dài
 *                                         run(món) → Promise: ghi ngay khi bấm, dòng quay tới khi xong; trả false thì ở lại danh sách
 *                                         items + load: chưa gõ thì hiện items (mảng hoặc Promise<mảng>, tên nhóm: nhom), gõ thì hỏi load
 *                                         noi: mở ra là nghe luôn · live: vẽ lại khi NVM.refresh() · note: chữ, hoặc hàm(kết quả) → chữ
 *    NVM.chooseMany({ title, ph, items, id(món), text(món), sub(món), picked, ok(số) }) → Promise<[id…]|null>   tích nhiều món
 *    NVM.pickDate({ title, value, max, min, dots, note, quick, time, ok }) → Promise<{ date, time }|null>
 *                                         load('YYYY-MM') → Promise<[ngày…]>: chỉ những ngày đó bấm được · now: true = bấm ngày là xong · jump: [chữ, ngày]
 *                                         nhanGio: chữ của hàng giờ (mặc định "Giờ ghi") · phu(ngày, giờ) → HTML dưới hàng giờ, vẽ lại khi đổi ngày hoặc giờ
 *    NVM.pickMonth({ title, value, max, min, dots, note }) → Promise<'YYYY-MM'|null>       mặc định không cho chọn tháng sau tháng này
 *    NVM.viewer({ src, title, desc, nut } | { ds: [{ src, desc }], i, title })             xem hình nền đen: chụm, kéo, chạm hai lần
 *                                         xoay: true = có nút Xoay (chỉ xoay lúc xem, hình gốc không đổi) · nut: [{ t, i, run(L, { i, src, xoay }) }] các nút
 *                                         riêng, nằm trên hàng Trước / Sau. Lúc bấm: i = hình thứ mấy, src = địa chỉ hình, xoay = đã xoay mấy lần 90° (0–3)
 *    NVM.attach({ ds, max, accept, xem, changed, remove }) → cụm ảnh đính kèm: ô Chụp, ô Chọn ảnh, các ảnh đã có. Bấm × thì khung hỏi lại;
 *                                         có remove(món) thì khung không hỏi nữa, màn tự hỏi
 *    NVM.takeFiles({ chup, nhieu, accept }, tệp => …) · NVM.shrink(tệp) → Promise<File>    chụp hoặc chọn một ảnh · thu nhỏ trước khi gửi
 *    NVM.nghe(nút, ô)                     nghe tiếng nói rồi ghi chữ vào ô, bấm lần nữa thì dừng. Nút mang lớp "mic" thì đỏ lên lúc đang nghe. ô là input, hoặc
 *                                         { set value(chữ), dispatchEvent() } để màn tự đặt chữ vào ô soạn. Mỗi lần nghe thêm được chữ thì cả câu gửi lại từ đầu
 *    NVM.duKieu                           đặt làm onclone của html2canvas: rớt mạng đúng lúc dựng ảnh thì báo mất kết nối, không ra tấm ảnh trơ chữ, mất hình
 *    NVM.toast(câu, 'r'?)                 NVM.fail(lỗi)           NVM.post(url, dữ liệu) → Promise<json>
 *                                         Câu báo của lần bấm trước tự tắt khi mở lớp mới, hoặc khi một nút bắt đầu chạy việc mới (trả về Promise)
 *
 *  MỘT MÀN = {
 *    title,                     chuỗi hoặc hàm; khung tự escape
 *    x: true / done: true       nút × thay ‹  /  màn Kết quả, không có nút lùi
 *    more(L)                    có thì hiện nút ⋮
 *    search: { ph, value, focus, noi, input(chữ, L) }   ô tìm đứng yên dưới tiêu đề (noi: vào là nghe luôn)
 *            hoặc { ph, go: 'ten' }                     ô tìm chỉ là nút: bấm thì chạy on.ten, bấm micro thì chạy on.ten('noi')
 *    cls: 'ten'                 lớp CSS riêng của màn / khung này
 *    body(L), foot(L)           trả HTML. Chữ lấy từ dữ liệu PHẢI qua NVM.e(…)
 *    on: { ten(id, L, nút) }    nút có data-do="ten" data-id="…". Trả về Promise thì nút tự quay và khoá bấm lặp tới khi xong
 *    input(ten, ô, L)           đang gõ ô data-f="ten"        change(ten, ô, L)   gõ xong
 *    dirty(L)                   trả true (hoặc { title, text, ok }) nếu còn việc dở: khung hỏi lại trước khi đóng. Cần hỏi kiểu khác (giữ nháp / bỏ /
 *                               ở lại) thì trả { hoi: () => Promise<true|false> }: tự mở khung hỏi, true = đóng được
 *    leave(L)                   lớp vừa đóng (kể cả bấm Quay lại của máy)
 *    veTruoc: true              lớp mở thẳng từ trang khác (địa chỉ có ?pid=…): bấm Quay lại ở lớp này là về trang đó, không dừng ở màn đầu
 *    live: true                 vẽ lại khi gọi NVM.refresh() (chỉ khi nội dung đổi; đang chạm màn hình thì đợi nhấc tay). Ô nhập trong màn live phải
 *                               lấy giá trị từ số liệu: trừ ô đang gõ, ô nào khác số liệu sẽ bị vẽ lại. Ô nhập chưa lưu thì đừng dùng live
 *  }
 *  L = { refresh(), set(phần, html) thay ruột [data-p="phần"], val(ô), num(ô), $(chọn), close(), page }
 *
 *  Nút Quay lại của máy đóng lớp trên cùng (History API). Mở / đóng liên tiếp trong một lượt đều được, khung tự gộp.
 *
 *  Chạm nhanh hai lần: lớp vừa mở hay đóng thì khung tự bỏ cú chạm liền sau (đặt tay trong 300 ms đầu, kể cả khi máy đứng nên xét trễ), không cần
 *  tự chắn. Việc XÓA MỘT DÒNG NGAY TRÊN DANH SÁCH (không mở lớp nào, dòng dưới dồn lên đúng chỗ ngón tay) thì gọi thêm NVM.motCham() trong hàm xử lý.
 *
 *  Đang gõ dở mà màn vẽ lại: khung trả lại chữ đang gõ, con trỏ và phần đang bôi đen của ô đó (tìm theo data-f), cứ vẽ lại khi cần.
 *
 *  Gõ xong chạm luôn nút: ô vừa gõ báo input / change ngay lúc ngón tay chạm xuống, màn vẽ lại thì nút đang chạm bị gỡ. Khung tự làm tiếp cú chạm nếu
 *  ngay dưới tay vẫn là nút đó (cùng data-do, data-id) hay ô đó (cùng data-f), nên cứ vẽ lại chân màn, thân màn lúc gõ; chỉ đừng đổi data-do, data-id của nút.
 * ===================================================================== */
(function () {
    'use strict';

    const mq = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;
    if (!mq || !document.body || !document.body.attachShadow) return;

    /* ---------- Số, tiền, chữ ---------- */
    const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const nf = (n, d) => (Number(n) || 0).toLocaleString('vi-VN', { maximumFractionDigits: d === undefined ? 3 : d });
    const tien = n => nf(Math.round(Number(n) || 0), 0) + '&nbsp;₫';
    const pt = k => nf(k * 100, 1) + '%';
    const hai = n => String(n).padStart(2, '0');
    /** Bỏ dấu, chữ thường — để tìm "ca phe" ra "Cà phê". */
    const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

    /** Đọc số người dùng gõ: "28,8" · "28.8" · "1.440" (một nghìn bốn trăm bốn mươi) · "1.440,5". Không đọc được → NaN. */
    function so(s) {
        let t = String(s == null ? '' : s).replace(/[\s\u00a0₫đ]/g, '');
        const phay = t.lastIndexOf(','), cham = t.lastIndexOf('.');
        if (phay >= 0 && cham >= 0) t = phay > cham ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
        else if (phay >= 0) t = t.indexOf(',') === phay ? t.replace(',', '.') : t.replace(/,/g, '');
        else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
        return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
    }
    /** Số đưa vào ô nhập: dấu phẩy thập phân, không chấm hàng nghìn. */
    const oSo = n => (isFinite(n) && n !== null && n !== '' ? String(Math.round(Number(n) * 1e6) / 1e6).replace('.', ',') : '');
    const LE_GIA = 7;       // số lẻ tối đa của ô giá
    const ngayVN = ymd => { const p = String(ymd || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; };
    const ymd = d => d.getFullYear() + '-' + hai(d.getMonth() + 1) + '-' + hai(d.getDate());
    /** 'YYYY-MM-DD' của hôm nay ± n ngày (giờ của máy). */
    const homNay = n => { const d = new Date(); d.setDate(d.getDate() + (n || 0)); return ymd(d); };

    /* ---------- Biểu tượng nét 24×24 ---------- */
    const P = {
        back: '<path d="M15 18l-6-6 6-6"/>', go: '<path d="M9 6l6 6-6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
        home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
        dots: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
        cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
        find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
        mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
        coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.6-.9-1.6-1.3-2.8-1.3-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2 2.9.9 2.9 2.1-1.3 2.1-2.9 2.1c-1.3 0-2.4-.5-3-1.4M12 6.2v11.6"/>',
        clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
        hist: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
        gear: '<path d="M4 7h8.8M17.2 7H20M4 17h2.8M11.2 17H20"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
        ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
        pen: '<path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
        warn: '<path d="M12 4L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.1"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.1"/>',
        filt: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>', swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
        note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M9 9h6"/>', box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
        cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
        clip: '<path d="M19.5 11.5l-7.8 7.8a4.6 4.6 0 0 1-6.5-6.5L13 5a3.1 3.1 0 0 1 4.400 4.400l-7.700 7.700a1.550 1.550 0 0 1-2.200-2.200L14.500 8"/>',
        img: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4.500 17l4.500-4 4 3 3-2 3.500 3"/>',
        phone: '<path d="M6 3h4l1.500 5L9 9.500a12 12 0 0 0 5.500 5.500l1.500-2.500 5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
        share: '<circle cx="18" cy="5" r="2.500"/><circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="19" r="2.500"/><path d="M8.200 10.800l7.600-4.500M8.200 13.200l7.600 4.500"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>', chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
        xoay: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20.5 3v5h-5"/>',
        truck: '<path d="M2.500 6H14v10H2.500zM14 9.500h4l3.500 3.500v3H14"/><circle cx="7" cy="17.500" r="2"/><circle cx="17.500" cy="17.500" r="2"/>',
        lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
        chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>'
    };
    const ic = (n, s, c) => `<svg viewBox="0 0 24 24" aria-hidden="true" style="width:${s || 20}px;height:${s || 20}px${c ? ';color:' + c : ''}">${P[n] || ''}</svg>`;
    const goIc = ic('go', 18, 'var(--mo)');

    /* ---------- Mảnh giao diện (cùng tên với bộ vẽ bo-ve.js) ----------
     * o.do + o.id → mảnh đó thành nút bấm; o.off → nút mờ. Mọi tham số chữ là HTML: dữ liệu phải qua e(). */
    const at = o => (o && o.do ? ` data-do="${o.do}"${o.id === undefined ? '' : ` data-id="${e(o.id)}"`}${o.off ? ' disabled' : ''}` : '');
    const the = (cls, o, ruot) => (o && o.do ? `<button type="button" class="${cls}"${at(o)}>${ruot}</button>` : `<div class="${cls}">${ruot}</div>`);
    const lam = o => (typeof o === 'string' ? { do: o } : o || {});

    /** Nút: pri xanh đặc · out viền xanh · red viền đỏ · dan đỏ đặc; thêm r2 ('pri r2') = rộng hơn nút bên cạnh. d = tên việc, hoặc { do, id, off }. */
    const btn = (t, k, i, d) => `<button type="button" class="btn ${k || 'pri'}"${at(lam(d))}>${i ? ic(i) : ''}<span>${t}</span></button>`;
    const mini = (t, i, d) => `<button type="button" class="mini"${at(lam(d))}>${i ? ic(i, 17) : ''}${t}</button>`;
    const foot = (nut, tren) => `${tren || ''}<div class="fb">${nut}</div>`;
    const tong = (nhan, n, phu) => `${phu ? `<div class="ft2">${phu}</div>` : ''}<div class="ft"><span>${nhan}</span><b class="money">${tien(n)}</b></div>`;
    const sec = (t, ruot, r) => `<section class="sec">${t ? `<div class="st"><h2>${t}</h2>${r || ''}</div>` : ''}${ruot}</section>`;
    /** Nhãn trái, giá trị phải. o.m = tiền · o.i = biểu tượng cuối dòng ('go', 'pen', 'cal'…). */
    const row = (a, b, o) => the('row', o, `<span class="l">${a}</span><span class="v${o && o.m ? ' money' : ''}">${b}</span>${o && o.i ? ic(o.i, 19, o.i === 'go' ? 'var(--mo)' : 'var(--lachu)') : ''}`);
    /** Dòng danh sách: chữ đậm + dòng phụ + phần bên phải r. o.i = biểu tượng đầu · o.ic = màu · o.c = lớp thêm (dis, moi, do). */
    const line = (b, s, r, o) => the('nl' + (o && o.c ? ' ' + o.c : ''), o, `${o && o.i ? ic(o.i, 21, o.ic || 'var(--lachu)') : ''}<span class="mt"><b>${b}</b>${s ? `<small>${s}</small>` : ''}${o && o.them || ''}</span>${r || ''}`);
    /** Dòng ở màn đầu. o.n = số đếm · o.red = số nền đỏ · o.c = màu ô biểu tượng: cg xanh lá, co cam, cb xanh dương. */
    const menu = (i, t, s, o) => the('menu', o, `<span class="mi ${o && o.c || ''}">${ic(i)}</span><span class="mt"><b>${t}</b><small>${s}</small></span>${o && o.n ? `<span class="cnt${o.red ? ' red' : ''}">${o.n}</span>` : ''}${goIc}`);
    const chip = (t, k) => `<span class="chip ${k || 'x'}">${t}</span>`;                                             // g xanh · y vàng · r đỏ · x xám
    const box = (k, t) => `<div class="note ${k}">${ic(k === 'g' ? 'info' : 'warn')}<span>${t}</span></div>`;        // lời nhắc g / y / r
    /** Ô tìm nằm trong một khối của màn đầu: bấm vào thì chạy việc d, bấm micro thì chạy d với id "noi". */
    const searchBox = (ph, d) => `<div class="sbox in"><button type="button" data-do="${d}">${ic('find', 19)}<span>${ph}</span></button><button type="button" class="mic" data-do="${d}" data-id="noi" aria-label="Nói để tìm">${ic('mic', 19)}</button></div>`;
    const searchIn = (ph, d) => `<div class="sin">${searchBox(ph, d)}</div>`;
    const add = (t, i, d) => `<button type="button" class="add"${at(lam(d))}>${ic(i || 'plus')}${t}</button>`;
    const tabs = (ds, on, d) => `<div class="tabs" role="group">${ds.map(([id, t]) => `<button type="button"${id === on ? ' class="on" aria-pressed="true"' : ''} data-do="${d}" data-id="${e(id)}">${t}</button>`).join('')}</div>`;
    const empty = (i, t, s) => `<div class="empty">${ic(i, 34)}<b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>`;
    const loading = t => `<div class="empty"><i class="quay"></i><small>${t || 'Đang tải…'}</small></div>`;

    /** Ô nhập nằm trong dòng (canh phải). k: 'chu' chữ · 'so' số lẻ · 'nguyen' số nguyên · 'tien' tiền chẵn · 'gia' đơn giá có số lẻ (1.258,3333333)
     *  · 'ma' mã toàn số · 'MA' mã chữ HOA và số · 'dt' điện thoại · 'thu' email · 'web' địa chỉ web. o.max = số ký tự tối đa. Đọc số: L.num(ô). */
    const BAN_PHIM = { so: 'decimal', nguyen: 'numeric', tien: 'numeric', gia: 'decimal', ma: 'numeric', dt: 'tel', thu: 'email', web: 'url' };
    const fld = (ten, gt, k, o) => `<input class="fld${o && o.trai ? ' trai' : ''}" data-f="${ten}" data-k="${k || 'chu'}" value="${e(/^(tien|gia)$/.test(k) && gt !== '' && gt !== null ? nf(gt, k === 'gia' ? LE_GIA : 0) : k === 'so' ? oSo(gt) : gt)}"`
        + ` inputmode="${BAN_PHIM[k] || 'text'}" autocomplete="off" enterkeyhint="done"${k === 'MA' ? ' autocapitalize="characters" spellcheck="false"' : /^(dt|thu|web)$/.test(k) ? ' autocapitalize="none" autocorrect="off" spellcheck="false"' : ''}`
        + ` aria-label="${e(o && o.nhan || '')}"${o && o.ph ? ` placeholder="${e(o.ph)}"` : ''}${o && o.max ? ` maxlength="${o.max}"` : ''}>`;
    /** Nhãn ở trên, ô ở dưới. */
    const field = (nhan, ten, gt, k, o) => `<label class="ta"><span class="l">${nhan}</span>${k === 'vanban'
        ? `<textarea class="fld tx" data-f="${ten}" rows="${o && o.dong || 3}" placeholder="${e(o && o.ph || '')}"${o && o.max ? ` maxlength="${o.max}"` : ''}>${e(gt)}</textarea>`
        : fld(ten, gt, k, Object.assign({ trai: true, nhan: String(nhan).replace(/<[^>]*>/g, '') }, o))}</label>`;
    /** Nút − ô số +. o = { b: bước, min, nhan, nguyen: chỉ số nguyên }. */
    const step = (ten, gt, o) => `<span class="step"><button type="button" data-do="_bot" data-id="${ten}" aria-label="Bớt">${ic('minus', 18)}</button>`
        + `<input data-f="${ten}" data-k="${o && o.nguyen ? 'nguyen' : 'so'}" data-b="${o && o.b || 1}" data-min="${o && o.min || 0}" value="${oSo(gt)}" inputmode="${o && o.nguyen ? 'numeric' : 'decimal'}" autocomplete="off" enterkeyhint="done" aria-label="${e(o && o.nhan || 'Số lượng')}">`
        + `<button type="button" data-do="_them1" data-id="${ten}" aria-label="Thêm">${ic('plus', 18)}</button></span>`;
    /** Bước nhảy hợp với số đang có: 144 → 1 · 28,8 → 0,1 · 0,72 → 0,01. */
    const buoc = n => { const m = /\.(\d+)$/.exec(String(Math.round(Number(n) * 100) / 100)); return m ? (m[1].length > 1 ? 0.01 : 0.1) : 1; };
    /** Ô tích cả dòng. */
    const tick = (ten, on, t, s) => `<button type="button" class="nl" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-do="_tich" data-id="${ten}"><span class="tick${on ? ' on' : ''}" data-tick="${ten}">${ic('ok', 16)}</span><span class="mt"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span></button>`;

    /** Cắt một trang của danh sách theo L.page. Trả { ds, html }: html là hàng nút sang trang (rỗng nếu chỉ có một trang). */
    function paging(L, ds, moi, donVi) {
        const n = moi || 10, het = Math.max(1, Math.ceil(ds.length / n));
        L.page = Math.min(Math.max(1, L.page || 1), het);
        const a = (L.page - 1) * n;
        const nut = (i, d, off, nhan) => `<button type="button" data-do="_trang" data-id="${d}" aria-label="${nhan}"${off ? ' disabled' : ''}>${ic(i)}</button>`;
        return {
            ds: ds.slice(a, a + n),
            html: het < 2 ? '' : `<div class="pg">${nut('back', -1, L.page < 2, 'Trang trước')}<span>${a + 1}–${Math.min(a + n, ds.length)} / ${ds.length}${donVi ? ' ' + donVi : ''}</span>${nut('go', 1, L.page >= het, 'Trang sau')}</div>`
        };
    }

    /* ---------- Kiểu dáng (bảng màu 3A của bản điện thoại POS) ---------- */
    const CSS = `
:host{all:initial;--dau:#1E6B34;--nen:#F4F6F8;--the:#fff;--vien:#E5E7EB;--vien2:#D1D5DB;--chu:#111827;--chu2:#374151;--chu3:#4B5563;--mo:#6B7280;--o:#F9FAFB;
--xanh:#2E7D32;--lachu:#1B5E20;--chon:#E8F5EC;--tien:#B4501A;--cam:#A34A07;--cham:#C2570C;--do:#C62828;--dochu:#C62828;--g1:#E3F1E3;--g2:#C7DFC3;--y1:#FFF3E0;--y2:#F3D2A6;--r1:#FDEAEA;--r2:#F3C1C1;--rchu:#B71C1C;
--ny:#FFF8EC;--nychu:#8A3F06;--nrchu:#A31515;--moi:#F3FAF4;--xam:#EEF1F4;--b1:#E3EEF9;--bchu:#1D5A96;--tat:#9CA3AF;
position:fixed;inset:0;z-index:2900;display:none;font-family:var(--app-font,'Be Vietnam Pro',system-ui,sans-serif);font-size:14px;line-height:1.35;color:var(--chu);-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}
*,*::before,*::after{box-sizing:border-box;scrollbar-width:none}*::-webkit-scrollbar{display:none}
svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}h1,h2,p{margin:0}small{font-size:12.5px;color:var(--chu3);font-weight:400}b{font-weight:700}
button{font:inherit;color:inherit;background:none;border:0;border-radius:0;padding:0;margin:0;text-align:inherit;touch-action:manipulation;cursor:pointer;-webkit-appearance:none;appearance:none}button:disabled{cursor:default}
input,textarea{font:inherit;color:inherit;margin:0;-webkit-appearance:none;appearance:none;outline:none}input::placeholder,textarea::placeholder{color:var(--mo);opacity:1;font-weight:400}
:focus-visible{outline:2px solid var(--xanh);outline-offset:-2px}.lop:focus,input:focus,textarea:focus{outline:none}
.app{position:absolute;inset:0;overflow:hidden;background:var(--nen)}.lop{position:absolute;inset:0;isolation:isolate}
.scr{height:100%;display:flex;flex-direction:column;background:var(--nen)}header{flex:none;height:56px;display:flex;align-items:center;padding:0 6px;background:var(--dau);color:#fff}h1{flex:1;min-width:0;font-size:18px;line-height:1.2;font-weight:700;text-wrap:balance;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}h1.kq{padding-left:12px}h1.dai{font-size:14px;-webkit-line-clamp:3}.hb{width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:10px}.hb:active{background:rgba(255,255,255,.16)}
main{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:10px max(16px,calc((100% - 620px)/2)) 16px;display:flex;flex-direction:column;gap:8px}main>*{flex:none}
.sec{background:var(--the);border:1px solid var(--vien);border-radius:12px;padding:0 12px;width:100%;display:block}.st,.gt{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:10px 2px 8px;border-bottom:1px solid var(--vien)}.gt{border:0;padding:6px 4px 0}h2{font-size:16px;font-weight:600}
.row,.nl,.menu{display:flex;width:100%;align-items:center;gap:10px;padding:11px 2px;border-bottom:1px solid var(--vien);min-height:46px}.sec>:last-child:not(.note),.sb>:last-child:not(.note){border-bottom:0}.l{color:var(--chu3);flex:none;max-width:62%}.v{flex:1;min-width:0;text-align:right;font-weight:600;overflow-wrap:anywhere}.v small{display:block}.dam{color:var(--chu)}
button.row:active,button.nl:active,button.menu:active,button.sp:active,button.add:active{background:var(--xam)}
.mt{flex:1;min-width:0;overflow-wrap:anywhere}.mt>b{display:block;font-size:14.5px;font-weight:600}.mt small{display:block;margin-top:2px;line-height:1.45}.mt small b{font-size:inherit;font-weight:700}.nr{text-align:right;flex:none}.nr b{display:block;font-size:16px;white-space:nowrap}.nr small{display:block;margin-top:2px;white-space:nowrap}
.menu{min-height:62px}.mi{width:36px;height:36px;flex:none;border-radius:9px;display:flex;align-items:center;justify-content:center;background:var(--xam);color:var(--chu3)}.cg{background:var(--g1);color:var(--lachu)}.co{background:var(--y1);color:var(--cam)}.cb{background:var(--b1);color:var(--bchu)}
.cnt{min-width:24px;height:24px;padding:0 7px;border-radius:99px;text-align:center;line-height:24px;font-weight:700;font-size:13px}.red.cnt{background:var(--do);color:#fff}
.money{color:var(--tien)!important;white-space:nowrap}.or{color:var(--cam)!important}.gr{color:var(--lachu)!important}.dt{color:var(--dochu)!important}
.chip{flex:none;display:inline-block;height:23px;line-height:21px;padding:0 9px;border-radius:99px;font-size:12px;font-weight:700;white-space:nowrap;border:1px solid}.chip.g{background:var(--g1);border-color:var(--g2);color:var(--lachu)}.chip.y{background:var(--y1);border-color:var(--y2);color:var(--cam)}.chip.r{background:var(--r1);border-color:var(--r2);color:var(--rchu)}.chip.x{background:var(--xam);border-color:var(--vien2);color:var(--chu2)}
.sp{padding:11px 14px}.sph{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:15px}.sph>b{min-width:0;overflow-wrap:anywhere}.spq{margin-top:4px;font-size:13px;color:var(--chu3)}.spq b{color:var(--chu)}.two{display:flex;justify-content:space-between;gap:10px;margin-top:8px;padding-top:8px;border-top:1px solid var(--vien)}.two small{display:block}.two b{font-size:15.5px;white-space:nowrap}.two span:last-child{text-align:right}.two span:last-child b{font-size:14px;font-weight:600}.spn{display:flex;align-items:center;gap:6px;margin-top:7px;font-size:13px;color:var(--chu2)}.lst{margin-top:5px;font-weight:600;line-height:1.45;overflow-wrap:anywhere}
footer{flex:none;background:var(--the);border-top:1px solid var(--vien);padding:10px max(14px,calc((100% - 620px)/2)) max(14px,env(safe-area-inset-bottom))}footer:empty{display:none}.fb{display:flex;gap:10px}.btn{flex:1;min-width:0;height:50px;padding:0 6px;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;font-weight:700;white-space:nowrap}.btn>span{overflow:hidden;text-overflow:ellipsis}.r2{flex:1.7}.btn:active{filter:brightness(.92)}.btn:disabled{opacity:.5}
.pri{background:var(--xanh);color:#fff}.out{border:1.5px solid var(--xanh);color:var(--lachu);background:var(--the)}.red.btn{border:1.5px solid var(--dochu);color:var(--dochu);background:var(--the)}.dan{background:var(--do);color:#fff}
.quay,.btn.cho::before,.mini.cho::before,.nl.cho::after{content:'';width:18px;height:18px;flex:none;border:2.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:nvm-quay .7s linear infinite}.quay{width:28px;height:28px;color:var(--xanh)}.cho>svg{display:none}
.ft{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:0 2px 9px;color:var(--chu3)}.ft b{font-size:19px;font-weight:800}.ft2{padding:0 2px 3px;font-size:12.5px;color:var(--chu3)}
.sum{text-align:center;padding:14px 12px}.sum small{display:block;margin-top:3px;font-size:13px}.big{display:block;font-size:24px;font-weight:800;margin:3px 0}.gy{padding:9px 2px;border-bottom:1px solid var(--vien);color:var(--lachu);font-size:13px;line-height:1.45}.add,.dash{display:flex;width:100%;align-items:center;justify-content:center;gap:7px;height:48px;color:var(--lachu);font-weight:700}.dash{border:1.5px dashed var(--xanh);border-radius:12px;background:var(--the)}
.sbar{flex:none;background:var(--dau);padding:0 max(14px,calc((100% - 620px)/2)) 12px}.sbox{height:46px;background:var(--the);border-radius:11px;display:flex;align-items:center;gap:9px;padding:0 1px 0 12px}.sbox>svg{color:var(--mo)}.sbox input{flex:1;min-width:0;height:44px;border:0;background:none;padding:0;font-size:16px;font-weight:600}.sbar .sbox.in{border:0;background:var(--the)}.xoa{width:36px;height:44px;flex:none;display:none;align-items:center;justify-content:center;color:var(--mo)}.co-chu .xoa{display:flex}
.sin{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--vien)}.sbox.in{flex:1;border:1px solid var(--vien2);background:var(--o);padding-right:0;overflow:hidden}.sbox.in>button:first-child{flex:1;display:flex;align-items:center;gap:9px;height:44px;color:var(--mo);min-width:0}.mic{width:44px;height:44px;flex:none;border-radius:10px;background:var(--chon);color:var(--lachu);display:flex;align-items:center;justify-content:center}.mic.nghe{background:var(--do);color:#fff}
.dim{position:absolute;inset:0;background:rgba(0,0,0,.45);width:100%}.sheet{position:absolute;left:0;right:0;bottom:0;margin:0 auto;max-width:620px;max-height:90%;display:flex;flex-direction:column;background:var(--the);border-radius:18px 18px 0 0;padding:8px 18px max(16px,env(safe-area-inset-bottom))}.grab{display:block;flex:none;width:40px;height:4px;border-radius:9px;background:var(--vien2);margin:0 auto 8px}.sh{flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 0 4px}.sh h2{font-size:17px;font-weight:700;min-width:0;overflow-wrap:anywhere}.sh button{width:44px;height:44px;flex:none;margin-right:-11px;display:flex;align-items:center;justify-content:center;color:var(--chu3)}.sb{flex:0 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain}.sheet>.fb{flex:none;margin-top:14px}.sheet>.fb:empty{display:none}.sb>.nl{min-height:52px}.p{padding:2px 0 8px;line-height:1.55;color:var(--chu2);overflow-wrap:anywhere}
.step{margin-left:auto;flex:none;display:flex;align-items:center;height:46px;border:1px solid var(--vien2);border-radius:10px;background:var(--o);color:var(--lachu)}.step button{width:44px;height:44px;display:flex;align-items:center;justify-content:center}.step button:active{background:var(--chon)}.step input{width:84px;height:44px;border:0;background:none;padding:0;text-align:center;font-size:16px;font-weight:700;color:var(--chu)}
.fld{margin-left:auto;flex:none;width:164px;height:44px;padding:0 12px;border:1px solid var(--vien2);border-radius:10px;background:var(--o);font-weight:600;font-size:16px;text-align:right}.fld:focus,.step:focus-within{border-color:var(--xanh);background:var(--the)}.fld[data-k=tien],.fld[data-k=gia]{color:var(--tien)}.ta{display:block;padding:11px 2px 13px;border-bottom:1px solid var(--vien)}.ta .l{display:block;max-width:none}.fld.trai,.fld.tx{display:block;width:100%;margin:7px 0 0;text-align:left}.fld.tx{height:auto;min-height:64px;padding:10px 12px;font-weight:400;line-height:1.45;resize:none}
.lop2{margin:10px 0 2px;padding:9px 12px;border-radius:10px;background:var(--nen);font-size:13px;line-height:1.9}.lop2 div{display:flex;justify-content:space-between;gap:10px}.lop2 span:last-child{font-weight:600}.lk{display:flex;align-items:center;gap:6px;min-height:46px;padding:0 2px;color:var(--lachu);font-weight:700}
.note{display:flex;gap:9px;padding:11px 12px;border-radius:12px;font-size:13px;line-height:1.5;border:1px solid;overflow-wrap:anywhere}.note.g{background:var(--chon);border-color:var(--g2);color:var(--lachu)}.note.y{background:var(--ny);border-color:var(--y2);color:var(--nychu)}.note.r{background:var(--r1);border-color:var(--r2);color:var(--nrchu)}.sb>.note{margin-top:10px}.hint{font-size:13px;color:var(--chu3);line-height:1.5;padding:4px}
.dis{opacity:.5}.moi{background:var(--moi);width:auto;margin:0 -12px;padding-left:14px;padding-right:14px}button.moi{width:calc(100% + 24px)}.moi .chip{margin-top:5px}
.done{text-align:center;padding:14px 0 10px}.done>span{display:inline-flex;width:66px;height:66px;border-radius:99px;background:var(--g1);color:var(--lachu);align-items:center;justify-content:center}.done h2{margin-top:8px;font-size:20px;font-weight:700}.mini{flex:none;white-space:nowrap;display:flex;align-items:center;justify-content:center;gap:5px;height:44px;padding:0 11px;border:1.5px solid var(--xanh);border-radius:10px;background:var(--the);color:var(--lachu);font-weight:700;font-size:13px}.mini:disabled{opacity:.6}
.tabs,.qk{display:flex;gap:7px}.tabs{overflow-x:auto;margin:0 -16px;padding:0 16px}.tabs button,.qk button,.g2 button{height:44px;padding:0 13px;border:1px solid var(--vien2);border-radius:99px;background:var(--the);font-weight:600;font-size:13px;white-space:nowrap;text-align:center;flex:none}.qk button,.g2 button{flex:1;border-radius:10px}.tabs .on,.qk .on,.g2 .on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}.g2{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px 0;border-bottom:1px solid var(--vien)}
.pg{display:flex;align-items:center;justify-content:space-between;padding:4px 0;color:var(--chu3)}.pg button,.cm button{width:44px;height:44px;border:1px solid var(--vien2);border-radius:10px;background:var(--the);display:flex;align-items:center;justify-content:center;color:var(--chu)}.pg button:disabled{opacity:.45}
.cm{display:flex;justify-content:space-between;align-items:center;padding:10px 0 4px;font-size:15px}.cm button{border:0;background:none}.cm button:disabled{opacity:.3}.cal{display:grid;grid-template-columns:repeat(7,1fr);text-align:center}.cal em{font-style:normal;font-size:12px;color:var(--mo);padding:4px}.cal em:last-of-type{color:var(--dochu)}.cal button{height:44px;position:relative;font-weight:500;text-align:center;border-radius:10px}.cal button:disabled{color:var(--tat)}.cal .nay{box-shadow:inset 0 0 0 1.5px var(--xanh)}.cal .on{background:var(--xanh);color:#fff;font-weight:700}.cal u{position:absolute;left:50%;bottom:4px;margin-left:-3px}.cal u,.dot{width:6px;height:6px;border-radius:9px;background:var(--cham);display:inline-block;text-decoration:none}.cal .on u{background:#fff}
.th12{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:6px 0 4px}.th12 button{height:50px;position:relative;border:1px solid var(--vien2);border-radius:10px;font-weight:600;text-align:center}.th12 button:disabled{color:var(--tat);border-color:var(--vien)}.th12 .nay{border:1.5px solid var(--xanh)}.th12 .on{background:var(--xanh);border-color:var(--xanh);color:#fff}.th12 u{position:absolute;right:8px;top:8px;width:7px;height:7px;border-radius:9px;background:var(--cham)}.th12 .on u{background:#fff}
.gio{position:relative}.gio input{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;cursor:pointer}
.tick{width:26px;height:26px;border-radius:7px;border:1.5px solid var(--tat);flex:none;display:flex;align-items:center;justify-content:center;color:#fff}.tick svg{opacity:0}.tick.on{background:var(--xanh);border-color:var(--xanh)}.tick.on svg{opacity:1}
.empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:38px 20px;text-align:center;color:var(--mo)}.empty b{color:var(--chu2);font-size:15px;font-weight:600}.empty small{line-height:1.5}
.luoi{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;padding:12px 0}.o4{height:88px;border-radius:10px;position:relative;background:var(--xam);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:12.5px;color:var(--chu3)}.o4 .anh{width:100%;height:100%;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0 4px;text-align:center;overflow:hidden;overflow-wrap:anywhere;font-size:11.5px;line-height:1.25}.o4 img{width:100%;height:100%;object-fit:cover;display:block}.o4 .anh:has(img){padding:0}.o4.nut{background:var(--the);border:1.5px solid var(--xanh);color:var(--lachu);font-weight:700}.o4.phu{border-style:dashed}.o4 .bo{position:absolute;right:-8px;top:-8px;width:44px;height:44px;display:flex;align-items:flex-start;justify-content:flex-end;padding:12px 12px 0 0}.o4 .bo i{width:26px;height:26px;border-radius:99px;background:#1F2937;color:#fff;display:flex;align-items:center;justify-content:center}.o4 em{position:absolute;left:0;right:0;bottom:0;border-radius:0 0 10px 10px;background:#1F2937;color:#fff;font-style:normal;font-size:11px;font-weight:600;text-align:center;padding:3px 0;pointer-events:none}
.xemnho{display:block;max-width:100%;max-height:200px;margin:0 auto 12px;border-radius:10px;border:1px solid var(--vien)}
.den .scr,.den header,.den footer{background:#111;border:0;color:#fff}.den h1{padding-left:12px}.den main{padding:0;overflow:hidden;display:block}.vung{position:relative;height:100%;overflow:hidden;touch-action:none;display:flex;align-items:center;justify-content:center;color:#D1D5DB;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.vung{container-type:size}.vung img{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:100%;max-height:100%;-webkit-user-drag:none}.vung img.ngang{max-width:100cqh;max-height:100cqw}.vung .quay{color:#fff}.mota{position:absolute;left:12px;right:12px;bottom:8px;margin:0 auto;max-width:596px;max-height:60%;overflow:hidden;background:rgba(38,38,38,.94);color:#fff;border-radius:10px;padding:10px 12px;line-height:1.5;text-align:center;white-space:pre-line;overflow-wrap:anywhere;transition:opacity .3s;pointer-events:none}.mota.an{opacity:0}.den .out{border-color:#fff;color:#fff;background:none}.den .nho{color:#D1D5DB;font-size:12.5px;text-align:center;padding-top:10px}.den .nho:first-child{padding:0}.den .fb+.fb{margin-top:10px}
.toast{position:absolute;left:14px;right:14px;bottom:84px;margin:0 auto;max-width:592px;z-index:9;padding:12px 14px;border-radius:12px;background:#263238;color:#fff;font-size:14px;line-height:1.45;font-weight:500;box-shadow:0 6px 20px rgba(0,0,0,.28);opacity:0;transform:translateY(8px);transition:opacity .18s,transform .18s;pointer-events:none;overflow-wrap:anywhere}.toast.hien{opacity:1;transform:none;pointer-events:auto}.toast.r{background:#B71C1C}
@keyframes nvm-quay{to{transform:rotate(360deg)}}@keyframes nvm-vao{from{opacity:.4;transform:translateX(22px)}}@keyframes nvm-len{from{transform:translateY(60%)}}@keyframes nvm-mo{from{opacity:0}}
.scr.vao{animation:nvm-vao .2s ease-out}.sheet.vao{animation:nvm-len .2s ease-out}.dim.vao{animation:nvm-mo .2s ease-out}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;

    // Kiểu nằm NGOÀI shadow root: ẩn bản máy tính ở khổ điện thoại, bảng màu tối, không để bộ lọc đảo màu của app chạm vào khung.
    const NGOAI = `#nvm{display:none}
@media screen and (max-width:768px){body.nvm-on{overflow:hidden!important}body.nvm-on>#nvm{display:block}body.nvm-on>#wrapper,body.nvm-on>.ip-more-panel,body.nvm-on>.gdtp-m-bar{display:none!important}}
body.app-view-dark>#nvm{filter:none!important;--dau:#1B4A29;--nen:#181818;--the:#242424;--vien:#3A3A3A;--vien2:#4A4A4A;--chu:#F1F3F4;--chu2:#D5D9DC;--chu3:#B6BCC2;--mo:#A0A7AE;--o:#1D1D1D;--lachu:#9BD8A6;--chon:#1F3A26;--tien:#F2A871;--cam:#F2B66F;--cham:#F0883E;--dochu:#FF9C96;--g1:#1F3A26;--g2:#2F5A3B;--y1:#3D2C12;--y2:#6B4B1C;--r1:#43201F;--r2:#7A3534;--rchu:#FFB0AB;--ny:#33270F;--nychu:#F5C988;--nrchu:#FFB8B3;--moi:#1E2C21;--xam:#333;--b1:#1D3247;--bchu:#9CC7F0;--tat:#767D84}`;

    /* ---------- Dựng khung ---------- */
    const $ngoai = document.createElement('style');
    $ngoai.textContent = NGOAI;
    document.head.appendChild($ngoai);
    let tuyChon = {};       // tuỳ chọn của NVM.start: roi…
    const $host = document.createElement('div');
    $host.id = 'nvm';
    $host.setAttribute('data-html2canvas-ignore', '');      // html2canvas chép cả ruột shadow root: không bỏ qua thì kiểu ở đây lọt vào ảnh
    const goc = $host.attachShadow({ mode: 'open' });
    goc.innerHTML = `<style>${CSS}</style><div class="app"><div class="toast" role="status" aria-live="polite"></div></div>`;
    const $app = goc.querySelector('.app'), $toast = goc.querySelector('.toast');

    const layers = [];      // layers[0] = màn đầu, phần tử cuối = lớp đang ở trên cùng
    let depth = 0;          // số bậc lịch sử trình duyệt đang nằm trên màn đầu
    let settling = 0;       // đang chờ trình duyệt lùi xong (id hẹn giờ phòng hờ)
    let syncing = 0;
    const top = () => layers[layers.length - 1];

    /* ---------- Lịch sử trình duyệt: nút Quay lại của máy đóng lớp trên cùng ----------
     * Mở / đóng lớp chỉ đổi mảng layers; sync() đưa số bậc lịch sử về khớp sau đó. Lùi là việc bất đồng bộ nên trong lúc
     * chờ (settling) không được đẩy bậc mới — nếu không, lớp vừa mở sẽ bị chính cú lùi đó đóng mất. */
    function later() { if (!syncing) syncing = setTimeout(() => { syncing = 0; sync(); }, 0); }
    function sync() {
        if (settling || !layers.length) return;
        const want = layers.length - 1;
        if (depth > want) {
            const n = depth - want;
            depth = want;
            settling = setTimeout(() => { settling = 0; sync(); }, 700);
            history.go(-n);
        } else {
            try { while (depth < want) { history.pushState({ nvm: depth + 1 }, ''); depth++; } } catch (err) { /* iOS giới hạn số lần đẩy trong 30 giây */ }
        }
    }
    window.addEventListener('popstate', ev => {
        if (!layers.length) return;
        depth = ev.state && ev.state.nvm || 0;
        if (settling) { clearTimeout(settling); settling = 0; sync(); return; }
        if (depth >= layers.length - 1) { later(); return; }     // bấm Tiến tới: lớp cũ không còn, đứng yên chỗ đang ở
        leaveTo(depth + 1);
    });

    /* ---------- Chạm nhanh hai lần ----------
     * Cú đầu mở hay đóng một lớp thì cú sau rơi trúng nút vừa hiện ra ngay dưới ngón tay ("Kiểm lại và ghi" → "Ghi") khi chưa ai kịp nhìn.
     * Nên lớp trên cùng vừa đổi thì khoá: cú nào đặt ngón tay xuống trước khi lớp mới vẽ xong được 300 ms đều bỏ.
     * Máy đang đứng (dựng ảnh, vẽ bảng dài) thì cú chạm nằm chờ, máy chạy lại vài ms sau mới tới lượt nó, có khi đã quá hạn khoá. Vì vậy quá hạn rồi vẫn
     * giữ khoá tới khi máy chạy thông 100 ms liền; trong quãng đó xét theo giờ đặt tay thật (ev.timeStamp) nên người bấm đàng hoàng vẫn được nhận.
     * Chỉ hỏi ev.timeStamp trong quãng đó: đồng hồ ấy có thể lệch performance.now() sau khi máy ngủ, dựa hẳn vào nó thì lệch là khoá luôn màn hình.
     * Bấm bằng bàn phím (detail = 0) và bấm bằng lệnh (không phải isTrusted) thì không tính. */
    const KHOA = 300, dangGiu = new Set();      // mỗi phần tử: một lý do đang khoá, toi = giờ hết hạn (Infinity: lớp mới chưa vẽ xong)
    let datTay = 0, boCu = false, baoCu = 0;    // giờ đặt ngón tay của cú chạm này · cú này đặt tay lúc còn khoá · câu báo thứ mấy đã hiện trước lúc đặt tay
    const hetHan = () => Math.max(0, ...[...dangGiu].map(g => g.toi));
    /** Gọi f sau khi máy chạy thông được ms liền: hẹn giờ tới trễ là máy vừa đứng, đợi lại (nhiều nhất 40 lần). */
    const thong = (ms, f, lan = 40) => { const hen = performance.now() + ms; setTimeout(() => { if (lan && performance.now() - hen > 30) thong(ms, f, lan - 1); else f(); }, ms); };
    const henMo = g => { g.toi = performance.now() + KHOA; setTimeout(() => thong(100, () => dangGiu.delete(g)), KHOA); };
    const motCham = () => { const g = { toi: 0 }; dangGiu.add(g); henMo(g); };
    const doiLop = () => {
        const g = { toi: Infinity };
        dangGiu.add(g);
        requestAnimationFrame(() => setTimeout(() => henMo(g), 0));
        thong(1000, () => { if (g.toi === Infinity) dangGiu.delete(g); });      // trang đang ẩn thì trình duyệt không vẽ: đừng khoá mãi
    };
    const conKhoa = () => {
        if (!dangGiu.size) return false;
        const nay = performance.now(), han = hetHan();
        return nay < han || !(datTay >= han && datTay <= nay);
    };
    goc.addEventListener('pointerdown', ev => { datTay = ev.timeStamp; boCu = conKhoa(); baoCu = soBao; }, true);
    goc.addEventListener('click', ev => {
        if (!ev.isTrusted || !ev.detail || !(boCu || conKhoa())) return;
        boCu = false;
        ev.stopPropagation();
        ev.preventDefault();
    }, true);

    /* ---------- Mở, đóng lớp ---------- */
    function open(o, khung) {
        const L = { o, khung: !!khung, page: 1, busy: null, el: document.createElement('div') };
        L.refresh = () => draw(L);
        L.close = () => { const i = layers.indexOf(L); if (i > 0) drop(i); };
        L.$ = s => L.el.querySelector(s);
        L.set = (k, html) => L.el.querySelectorAll(`[data-p="${k}"]`).forEach(x => { x.innerHTML = html; });
        L.val = k => { const x = L.$(`[data-f="${k}"]`); return x ? x.value.trim() : ''; };
        L.num = k => so(L.val(k));
        L.el.className = 'lop' + (o.cls ? ' ' + o.cls : '');
        L.el.tabIndex = -1;
        L.el.setAttribute('role', 'dialog');
        L.el.setAttribute('aria-modal', 'true');
        tatBao();
        const vao = layers.length ? ' vao' : '';
        const hb = (i, d, t) => `<button type="button" class="hb" data-do="${d}" aria-label="${t}">${ic(i, 22)}</button>`;
        L.el.innerHTML = khung
            ? `<button type="button" class="dim${vao}" data-do="_dong" aria-label="Đóng" tabindex="-1"></button><div class="sheet${vao}"><i class="grab"></i><div class="sh"><h2></h2><button type="button" data-do="_dong" aria-label="Đóng">${ic('x', 22)}</button></div><div class="sb"></div><div class="fb"></div></div>`
            : `<div class="scr${vao}"><header>${o.done ? '' : hb(o.x ? 'x' : 'back', '_dong', o.x ? 'Đóng' : 'Quay lại')}<h1${o.done ? ' class="kq"' : ''}></h1>${o.more ? hb('dots', '_them', 'Việc khác') : ''}${o.nohome ? '' : hb('home', '_home', 'Trang chủ')}</header>${o.search && o.search.go
                ? `<div class="sbar">${searchBox(o.search.ph, o.search.go)}</div>` : o.search
                ? `<div class="sbar"><div class="sbox${o.search.value ? ' co-chu' : ''}">${ic('find', 19)}<input data-f="_tim" value="${e(o.search.value)}" placeholder="${e(o.search.ph)}" aria-label="${e(o.search.ph)}" autocomplete="off" autocapitalize="off" enterkeyhint="search"><button type="button" class="xoa" data-do="_xoatim" aria-label="Xóa chữ">${ic('x', 18)}</button><button type="button" class="mic" data-do="_mic" aria-label="Nói để tìm">${ic('mic', 19)}</button></div></div>` : ''}<main></main><footer></footer></div>`;
        layers.push(L);
        draw(L);
        $app.insertBefore(L.el, $toast);
        mute();
        doiLop();
        const t = o.search && o.search.focus && !o.search.noi ? L.$('[data-f="_tim"]') : o.focus ? L.$(`[data-f="${o.focus}"]`) : null;
        (t || L.el).focus({ preventScroll: true });
        if (t && t.value) try { t.setSelectionRange(t.value.length, t.value.length); } catch (err) { /* ô không cho đặt con trỏ */ }
        later();
        if (o.search && o.search.noi) nghe(L.$('.mic'), L.$('[data-f="_tim"]'));
        return L;
    }

    /** Có ô nào (trừ ô đang gõ) hiện khác số liệu lúc vẽ không: ghi hỏng thì số liệu trở về như cũ mà ô vẫn còn số vừa bấm. */
    const lechO = L => [...L.el.querySelectorAll('main [data-f],.sb [data-f]')].some(x => x !== goc.activeElement && x.value !== x.defaultValue);
    let traO = null, choBoi = null;       // ô đang được trả con trỏ, không phải người dùng vừa chạm · ô số vừa chạm vào, sắp được bôi đen cả ô
    /** nhe: chỉ vẽ khi nội dung thật sự khác lần trước (dùng cho NVM.refresh, để không giật màn và không mất cú bấm). */
    function draw(L, nhe) {
        const o = L.o, ten = typeof o.title === 'function' ? o.title(L) : o.title, than = o.body ? o.body(L) : '', chan = o.foot ? o.foot(L) : '';
        if (nhe && ten === L.ten && than === L.than && chan === L.chan && !lechO(L)) return;
        L.ten = ten; L.than = than; L.chan = chan;
        const a = goc.activeElement;
        const f = a && L.el.contains(a) && a.dataset.f && !a.closest('.sbar') ? { k: a.dataset.f, v: a.value, s: a.selectionStart, t: a.selectionEnd } : null;
        L.el.setAttribute('aria-label', ten);
        const tieu = L.$(L.khung ? '.sh h2' : 'h1');
        tieu.textContent = ten;
        tieu.classList.toggle('dai', String(ten).length > 40);      // tên hàng dài: chữ nhỏ hơn, 3 dòng, kẻo cắt mất đúng phần để phân biệt ("… FES 70" với "… FES 35")
        L.$(L.khung ? '.sb' : 'main').innerHTML = than;
        L.$(L.khung ? '.sheet>.fb' : 'footer').innerHTML = chan;
        const n = f && L.$(`[data-f="${f.k}"]`);
        if (n) {
            n.value = f.v;
            if (choBoi === a) choBoi = n;
            traO = n;
            n.focus({ preventScroll: true });
            traO = null;
            try { n.setSelectionRange(f.s, f.t); } catch (err) { /* ô không cho đặt con trỏ */ }
        }
        if (L.busy) spin(L, true);
        if (L === top()) datBao();
    }

    function mute() { layers.forEach((L, i) => { L.el.inert = i < layers.length - 1; }); }

    /** Đóng từ lớp thứ n trở lên, không hỏi. */
    function drop(n) {
        const ra = layers.splice(Math.max(1, n)).reverse();
        if (!ra.length) return;
        ngungNghe();
        ra.forEach(L => L.el.remove());
        mute();
        doiLop();
        datBao();
        later();
        ra.forEach(L => { if (L.o.leave) L.o.leave(L); });
    }

    /** iPhone không rời ô đang gõ khi bấm một nút: rời giúp nó, để ô kịp báo change trước khi nút chạy hay lớp đóng. */
    function roiO(el) {
        const a = goc.activeElement, L = top();
        if (a && a !== el && a.dataset.f && a.dataset.f !== '_tim' && L && L.o.change && L.el.contains(a)) a.blur();
    }

    /** Người dùng muốn lùi về còn n lớp: việc dở thì hỏi, đang ghi thì giữ lại. */
    function leaveTo(n) {
        roiO();
        for (let i = layers.length - 1; i >= Math.max(1, n); i--) {
            const L = layers[i];
            if (L.busy && Date.now() - L.busy.luc < 15000) { later(); toast('Đang ghi, chờ một chút.'); return; }
            const hoi = L.o.dirty && L.o.dirty(L);
            if (hoi) {
                later();
                (hoi.hoi ? Promise.resolve(hoi.hoi()) : ask(Object.assign({ title: 'Bỏ phần đang làm?', text: 'Những chỗ vừa sửa ở đây chưa được lưu.', ok: 'Bỏ', kind: 'dan', cancel: 'Làm tiếp' }, hoi)))
                    .then(ok => { if (ok) { L.o.dirty = null; leaveTo(n); } }, fail);
                return;
            }
        }
        const cuoi = layers[Math.max(1, n)];
        drop(n);
        if (cuoi && cuoi.o.veTruoc && layers.length === 1 && tuTrangKhac()) goBack();
    }
    /** Trang này được mở từ một trang khác của phần mềm, không phải từ thông báo hay gõ địa chỉ. */
    function tuTrangKhac() { try { return new URL(document.referrer).origin === location.origin; } catch (err) { return false; } }

    async function goHome() {
        const a = document.querySelector('.app-header-home');
        const url = a ? a.href : '?mod=home&controllers=index&action=index';
        let chung = false;      // các lớp hỏi kiểu chung thì gộp một câu, lớp có khung hỏi riêng thì hỏi đúng khung của nó
        for (const h of layers.map(L => L.o.dirty && L.o.dirty(L)).filter(Boolean).reverse()) {
            if (!h.hoi && chung) continue;
            if (!await (h.hoi ? h.hoi() : ask({ title: 'Về Trang chủ?', text: 'Phần đang làm chưa lưu sẽ mất.', ok: 'Về Trang chủ', kind: 'dan', cancel: 'Ở lại' }))) return;
            if (!h.hoi) chung = true;
        }
        roiTrang(() => di(url));
    }
    function goBack() {
        const b = document.getElementById('app-header-back');
        roiTrang(() => khiYen(() => { if (b) b.click(); else history.back(); }));
    }
    /** Màn được hỏi trước khi rời trang (start({ roi })): ví dụ còn việc chưa gửi. */
    function roiTrang(tiep) { Promise.resolve(tuyChon.roi ? tuyChon.roi() : true).then(ok => { if (ok) tiep(); }); }
    /** Đóng hết lớp, chờ lịch sử lùi xong rồi mới làm tiếp. Nhờ vậy bấm Quay lại từ trang kia là về đúng màn đầu. */
    function khiYen(tiep) {
        drop(1);
        const luc = Date.now();
        (function cho() { if ((depth || settling || syncing) && Date.now() - luc < 900) setTimeout(cho, 30); else tiep(); })();
    }
    /** Sang trang khác. */
    const di = (url, thay) => khiYen(() => { if (typeof url === 'function') url(); else if (thay) location.replace(url); else location.href = url; });

    /* ---------- Bấm và gõ ---------- */
    // Đang chạm mà vẽ lại thì cú bấm mất nút của nó, đang gõ dấu mà vẽ lại thì mất chữ: refresh() đợi xong mới vẽ.
    let cham = false, goDau = false, doiVe = false;
    goc.addEventListener('compositionstart', () => { goDau = true; });
    ['compositionend', 'focusout'].forEach(k => goc.addEventListener(k, () => { if (goDau) setTimeout(() => { goDau = false; if (doiVe) refresh(); }, 0); }));
    goc.addEventListener('pointerdown', () => { cham = true; });
    ['pointerup', 'pointercancel'].forEach(k => window.addEventListener(k, () => { if (cham) setTimeout(() => { cham = false; if (doiVe) refresh(); }, 80); }, true));
    function refresh() {
        doiVe = cham || goDau;
        if (!doiVe) layers.slice().forEach(L => { if (L.o.live) draw(L, true); });
    }
    function spin(L, on) {
        const b = L.busy;
        L.el.querySelectorAll(`[data-do="${b.do}"]`).forEach(x => { if ((x.dataset.id || '') === b.id) { x.classList.toggle('cho', on); x.setAttribute('aria-busy', on ? 'true' : 'false'); } });
    }
    /** Chạy một việc: nếu là Promise thì khoá lớp và cho nút quay tới khi xong; lỗi thì báo. */
    function run(L, el, fn) {
        let r;
        try { r = fn(); } catch (err) { fail(err); return; }
        if (!r || typeof r.then !== 'function') return;
        if (soBao === baoCu) tatBao();      // câu báo của lần bấm trước ("Mất kết nối", "Đã lưu") mà còn treo thì tưởng là của việc đang chạy; câu do chính cú bấm này gọi ra thì giữ
        L.busy = { do: el.dataset.do, id: el.dataset.id || '', luc: Date.now() };
        spin(L, true);
        motCham();      // máy chủ trả lời nhanh hơn cú chạm thứ hai thì cú đó cũng không chạy lại việc này
        r.then(null, fail).then(() => { spin(L, false); L.busy = null; });
    }

    const san = {
        _dong: (id, L) => { const i = layers.indexOf(L); if (i > 0) leaveTo(i); else goBack(); },
        _home: goHome,
        _dkchup: (id, L) => cum[id].lay(true),
        _dkchon: (id, L) => cum[id].lay(false),
        _dkxem: id => { const [k, i] = id.split('.'); cum[k].mo(Number(i)); },
        _dkbo: id => { const [k, i] = id.split('.'); return cum[k].bo(Number(i)); },
        _them: (id, L) => L.o.more(L),
        _mic: (id, L, el) => nghe(el, L.$('[data-f="_tim"]')),
        _xoatim: (id, L) => { const x = L.$('[data-f="_tim"]'); x.value = ''; x.focus(); gui(x, 'input'); },
        _trang: (id, L) => { L.page = (L.page || 1) + Number(id); L.refresh(); const m = L.$(L.khung ? '.sb' : 'main'); if (m) m.scrollTop = 0; },
        _bot: (id, L) => nhich(L, id, -1),
        _them1: (id, L) => nhich(L, id, 1),
        _tich: (id, L, el) => {
            const on = el.getAttribute('aria-checked') !== 'true';
            el.setAttribute('aria-checked', on ? 'true' : 'false');
            el.querySelector('.tick').classList.toggle('on', on);
            if (L.o.change) L.o.change(id, { value: on ? '1' : '', checked: on }, L);
        }
    };
    const gui = (x, loai) => x.dispatchEvent(new Event(loai, { bubbles: true }));
    function nhich(L, ten, dau) {
        const x = L.$(`[data-f="${ten}"]`), b = Number(x.dataset.b) || 1;
        const n = Math.max(Number(x.dataset.min) || 0, Math.round(((so(x.value) || 0) + dau * b) * 1e6) / 1e6);
        x.value = oSo(n);
        gui(x, 'input');
        gui(x, 'change');
    }

    const NUT = '[data-do],[data-f]', cungNut = (a, b) => ['do', 'id', 'f'].every(k => a.dataset[k] === b.dataset[k]);
    goc.addEventListener('click', ev => {
        let el = ev.target.closest('[data-do]');
        const L = top();
        if (!el || !L || !L.el.contains(el) || el.disabled || L.busy) return;
        roiO(el);
        if (!el.isConnected) {      // rời ô làm màn vẽ lại (iPhone): chạy trên nút mới; nút đã khoá hay không còn thì thôi
            const cu = el;
            el = L.el.isConnected && [...L.el.querySelectorAll('[data-do]')].find(x => cungNut(cu, x));
            if (!el || el.disabled) return;
        }
        const ten = el.dataset.do, viec = L.o.on && L.o.on[ten] || san[ten];
        if (viec) run(L, el, () => viec(el.dataset.id, L, el));
    });

    /* Android rời ô đang gõ ngay lúc ngón tay chạm xuống: ô báo input / change, màn vẽ lại đúng chỗ đang chạm. Nút cũ bị gỡ (hoặc câu báo vừa nổi lên đè nó)
     * thì trình duyệt không báo click nữa, cú chạm mất. Nhấc tay mà ngay dưới tay vẫn là nút đó, ô đó thì làm tiếp hộ. */
    let dangNhan = null;
    goc.addEventListener('mousedown', ev => { dangNhan = ev.button ? null : ev.target.closest(NUT); }, true);
    goc.addEventListener('mouseup', ev => {
        const cu = dangNhan;
        dangNhan = null;
        if (!cu || boCu || conKhoa() || (cu.isConnected && !$toast.contains(ev.target))) return;
        const el = goc.elementsFromPoint(ev.clientX, ev.clientY).map(x => x.closest(NUT)).find(x => x && cungNut(cu, x));
        if (!el) return;
        if (el.dataset.do) { el.click(); motCham(); return; }       // motCham: máy nào vẫn tự báo click thì cú đó không chạy lại
        el.focus();
        try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) { /* ô không cho đặt con trỏ */ }
    }, true);

    // Ô tiền: chấm hàng nghìn ngay lúc gõ, giữ con trỏ đúng chỗ.
    function chamTien(x) {
        const sau = x.value.slice(x.selectionEnd || 0).replace(/\D/g, '').length;
        const d = x.value.replace(/\D/g, '').slice(0, 13);
        x.value = d ? nf(d, 0) : '';
        let p = x.value.length;
        for (let k = sau; k > 0 && p > 0; p--) if (/\d/.test(x.value[p - 1])) k--;
        try { x.setSelectionRange(p, p); } catch (err) { /* bỏ qua */ }
    }
    /** Ô giá: như trên nhưng giữ phần lẻ sau dấu phẩy. Máy tự chấm hàng nghìn, nên dấu chấm người dùng bấm được hiểu là dấu phẩy. */
    function chamGia(x, ev) {
        let v = x.value, p = x.selectionStart === null ? v.length : x.selectionStart;
        if (ev.inputType === 'insertFromPaste') { const n = so(v); if (isFinite(n)) { x.value = nf(Math.abs(n), LE_GIA); return; } }
        if (ev.data === '.' && v[p - 1] === '.') v = v.slice(0, p - 1) + ',' + v.slice(p);
        const sach = t => { const c = t.replace(/[^\d,]/g, ''), i = c.indexOf(','); return i < 0 ? c : c.slice(0, i + 1) + c.slice(i + 1).replace(/,/g, '').slice(0, LE_GIA); };
        const t = sach(v), i = t.indexOf(','), nguyen = (i < 0 ? t : t.slice(0, i)).slice(0, 13), le = i < 0 ? '' : t.slice(i);
        let k = sach(v.slice(0, p)).length - (nguyen.length - nguyen.replace(/^0+(?=\d)/, '').length) + (le && !nguyen ? 1 : 0);      // số chữ số và dấu phẩy đứng trước con trỏ
        x.value = (nguyen ? nf(nguyen, 0) : le ? '0' : '') + le;
        for (p = 0; k > 0 && p < x.value.length; p++) if (x.value[p] !== '.') k--;
        try { x.setSelectionRange(p, p); } catch (err) { /* bỏ qua */ }
    }
    /** Bỏ ký tự không nhận ngay lúc gõ, con trỏ đứng nguyên chỗ. */
    function loc(x, f) {
        const v = f(x.value);
        if (v === x.value) return;
        const p = f(x.value.slice(0, x.selectionStart || 0)).length;
        x.value = v;
        try { x.setSelectionRange(p, p); } catch (err) { /* bỏ qua */ }
    }
    let hoan = 0;
    goc.addEventListener('input', ev => {
        const x = ev.target, L = top(), ten = x.dataset.f;
        if (!ten || !L || !L.el.contains(x)) return;
        const k = x.dataset.k;
        if (k === 'tien') chamTien(x);
        else if (k === 'gia') chamGia(x, ev);
        else if (k === 'nguyen' || k === 'MA') loc(x, k === 'MA' ? t => t.toUpperCase().replace(/[^A-Z0-9]/g, '') : t => t.replace(/\D/g, '').slice(0, 9));
        if (ten === '_tim') {
            x.parentNode.classList.toggle('co-chu', x.value !== '');
            clearTimeout(hoan);
            hoan = setTimeout(() => { if (layers.indexOf(L) >= 0) { L.page = 1; L.o.search.input(x.value.trim(), L); } }, L.o.search.wait === undefined ? 200 : L.o.search.wait);
            return;
        }
        if (L.o.input) L.o.input(ten, x, L);
    });
    /** Ô giá: người quen tự gõ dấu ngăn hàng nghìn ("150.000", "1.250.000") thì ô thành 150,000. Đúng 3 hoặc 6 số sau dấu phẩy là hàng nghìn. */
    function nghinGia(x) {
        if (!/^[1-9]\d{0,2},(\d{3}){1,2}$|^[1-9][\d.]*,(000){1,2}$/.test(x.value)) return;
        x.value = nf(x.value.replace(/\D/g, ''), 0);
        gui(x, 'input');
        toast(`Máy hiểu là ${x.value} ₫. Phần lẻ thì gõ dấu phẩy, ví dụ 12,5.`);
    }
    goc.addEventListener('change', ev => {
        const x = ev.target, L = top();
        if (!x.dataset.f || x.dataset.f === '_tim' || !L || !L.el.contains(x)) return;
        if (x.dataset.k === 'gia') nghinGia(x);
        if (L.o.change) L.o.change(x.dataset.f, x, L);
    });
    // Chạm vào ô số thì bôi đen cả ô, gõ là thay số cũ. Ô chỉ được trả con trỏ thì không: gõ dở "12", màn vẽ lại hay vừa đóng thanh thông báo, gõ tiếp "5" phải ra 125.
    window.addEventListener('focus', () => { traO = goc.activeElement; setTimeout(() => { traO = null; }, 0); });      // quay lại trang: trình duyệt trả con trỏ về ô cũ
    goc.addEventListener('focusin', ev => {
        const x = ev.target;
        if (x !== traO && /^(so|tien|gia|nguyen)$/.test(x.dataset.k)) {
            choBoi = x;
            setTimeout(() => { const o = choBoi; choBoi = null; if (o) try { o.setSelectionRange(0, o.value.length); } catch (err) { /* bỏ qua */ } }, 0);
        }
        setTimeout(fit, 60);
    });
    goc.addEventListener('focusout', () => setTimeout(fit, 60));
    goc.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); ev.target.blur(); }
        if (ev.key === 'Escape' && layers.length > 1) { ev.preventDefault(); leaveTo(layers.length - 1); }
    });

    /* ---------- Bàn phím ảo: co khung cho vừa phần còn nhìn thấy, kéo ô đang gõ vào tầm mắt ---------- */
    const vv = window.visualViewport;
    function fit() {
        const n = document.activeElement, a = goc.activeElement || (n && n !== $host && $host.contains(n) ? n : null);     // ô soạn chữ có định dạng là con của #nvm, hiện qua <slot>
        const go = !!vv && vv.scale < 1.05 && window.innerHeight - vv.height > 120 && !!a && (/^(INPUT|TEXTAREA)$/.test(a.tagName) || a.isContentEditable);
        $app.style.top = go ? vv.offsetTop + 'px' : '';
        $app.style.bottom = go ? 'auto' : '';
        $app.style.height = go ? vv.height + 'px' : '';
        if (!go) return;
        const cuon = (a.assignedSlot || a).closest('main,.sb');
        if (!cuon) return;
        const r = a.getBoundingClientRect(), c = cuon.getBoundingClientRect();
        if (r.top < c.top + 8 || r.bottom > c.bottom - 8) cuon.scrollTop += r.top - c.top - (c.height - r.height) / 2;
    }
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }

    /* ---------- Báo ngắn ---------- */
    let tat = 0, soBao = 0;
    const tatBao = () => $toast.classList.remove('hien');
    /** Câu báo nằm ngay trên hàng nút của lớp trên cùng; lớp đổi hay chân màn đổi cao thì dời theo. */
    function datBao() {
        const L = top(), c = L && L.$(L.khung ? '.sheet>.fb' : 'footer');
        $toast.style.bottom = (c && c.offsetHeight ? c.offsetHeight + (L.khung ? 28 : 12) : 24) + 'px';
    }
    function toast(t, k) {
        soBao++;
        datBao();
        $toast.textContent = t;
        $toast.className = 'toast hien' + (k ? ' ' + k : '');
        clearTimeout(tat);
        tat = setTimeout(tatBao, Math.max(4500, String(t).length * 65));
    }
    $toast.addEventListener('click', tatBao);      // câu báo che mất dòng cần bấm: chạm vào là tắt
    /** Báo lỗi: mất mạng, hết phiên, hoặc câu máy chủ trả về. */
    function fail(err) {
        const t = err && err.message || String(err || '');
        if (window.console) console.warn('[NVM]', err);
        toast(err instanceof TypeError && /fetch|network|load/i.test(t) ? 'Mất kết nối. Kiểm tra mạng rồi thử lại.'
            : err instanceof SyntaxError ? 'Máy chủ trả lời không đúng. Thử lại; vẫn vậy thì mở lại màn này.' : t || 'Có lỗi, thử lại.', 'r');
    }
    function post(url, data) {
        return fetch(url, { method: 'POST', credentials: 'same-origin', body: data instanceof FormData ? data : new URLSearchParams(data || {}) }).then(r => r.json());
    }

    /* ---------- Nói để nhập ---------- */
    let may = null;
    function ngungNghe() { if (may) { try { may.abort(); } catch (err) { /* đã dừng */ } } }
    function nghe(nut, o) {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (may) { may.stop(); return; }
        if (!window.isSecureContext) { toast('Nói để nhập chỉ chạy khi mở trang bằng địa chỉ https.'); return; }
        if (!SR) { toast('Trình duyệt này chưa hỗ trợ nói để nhập. Dùng nút micro trên bàn phím điện thoại.'); return; }
        may = new SR();
        may.lang = 'vi-VN';
        may.interimResults = true;
        nut.classList.add('nghe');
        may.onresult = ev => {
            let t = '';
            for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
            o.value = t.trim().replace(/[.。]$/, '');
            gui(o, 'input');
        };
        may.onerror = ev => {
            if (ev.error === 'aborted') return;
            toast(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Trình duyệt chưa cho dùng micro. Mở cài đặt trang, cho phép micro rồi thử lại.'
                : ev.error === 'no-speech' ? 'Chưa nghe thấy tiếng nói. Bấm micro rồi nói lại.' : 'Chưa nghe được. Thử lại, hoặc dùng nút micro trên bàn phím điện thoại.');
        };
        may.onend = () => { nut.classList.remove('nghe'); may = null; };
        try { may.start(); } catch (err) { nut.classList.remove('nghe'); may = null; }
    }

    /* ---------- Hỏi lại, chọn một trong vài, chọn từ danh sách dài, chọn ngày ---------- */
    const hoiMo = (mo, o) => new Promise(xong => {          // mở một lớp, trả kết quả khi lớp đóng
        let kq = null;
        const L = mo(Object.assign(o(v => { kq = v; L.close(); }), { leave: () => xong(kq) }));
    });
    function ask(o) {
        return hoiMo(sheet, chot => ({
            title: o.title,
            body: () => (o.text ? `<p class="p">${o.text}</p>` : '') + (o.html || '') + (o.warn ? box('r', o.warn) : ''),
            foot: () => btn(o.cancel || 'Thôi', 'out', '', '_dong') + btn(o.ok || 'Đồng ý', o.kind || 'pri', o.icon, 'co'),
            on: { co: () => (o.run ? Promise.resolve(o.run()).then(() => chot(true)) : chot(true)) }
        })).then(v => v === true);
    }
    function options(o) {
        return hoiMo(sheet, chot => ({
            title: o.title,
            body: () => (o.text ? `<p class="p">${o.text}</p>` : '')
                + o.items.map((m, i) => line(m.red ? `<span class="dt">${m.t}</span>` : m.t, m.s, (m.r ? `<b>${m.r}</b>` : '') + goIc, { do: 'chon', id: i, i: m.i, ic: m.red ? 'var(--dochu)' : '', off: m.off, c: m.off ? 'dis' : '' })).join(''),
            foot: () => btn(o.cancel || 'Đóng', 'out', '', '_dong'),
            on: { chon: i => chot(o.items[i].id) }
        }));
    }
    function choose(o) {
        const hua = o.items && typeof o.items.then === 'function';
        let san0 = hua ? [] : o.items || [], ds = san0, kw = '', cho = hua, hong = false, lan = 0, M = null;
        const co = o.items && !o.load ? o.items.map(m => [norm(o.text ? o.text(m) : m.t), m]) : null;
        if (hua) o.items.then(r => { san0 = r || []; }, fail).then(() => { if (!kw && layers.indexOf(M) >= 0) { ds = san0; cho = false; M.refresh(); } });
        const tim = (v, L) => {
            const n = ++lan;
            hong = false;
            if (!v) { ds = san0; cho = false; L.refresh(); return; }
            cho = true; L.refresh();
            o.load(v).then(r => { if (n === lan) { ds = r; cho = false; L.refresh(); } }, err => { if (n === lan) { ds = []; hong = true; cho = false; L.refresh(); fail(err); } });
        };
        return hoiMo(m => (M = open(m)), chot => ({
            title: o.title, x: true, live: o.live,
            search: {
                ph: o.ph || 'Tìm…', focus: o.focus !== false, noi: o.noi, wait: co ? 0 : 260,
                input: (v, L) => {
                    kw = v;
                    if (co) { const k = norm(v); ds = k ? co.filter(m => m[0].indexOf(k) >= 0).map(m => m[1]) : o.items; L.refresh(); return; }
                    tim(v, L);
                }
            },
            body: L => {
                if (cho) return loading(kw ? 'Đang tìm…' : '');
                if (hong) return empty('warn', 'Chưa tìm được', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', '_timlai')}</div>`;
                if (!ds.length) return kw || co ? empty('find', o.empty || 'Không tìm thấy', kw ? `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.` : '') : `<p class="hint">${o.hint || 'Gõ tên để tìm.'}</p>`;
                const p = paging(L, ds, 20), nhac = typeof o.note === 'function' ? o.note(ds) : o.note;
                L.trang = p.ds;
                return sec(`${kw ? 'Tìm thấy' : o.nhom || 'Tất cả'} · ${ds.length}`, p.ds.map((m, i) => o.line(m, { do: 'chon', id: i })).join('')) + p.html + (nhac ? `<p class="hint">${nhac}</p>` : '');
            },
            foot: o.foot, dirty: o.dirty,
            on: {
                chon: (i, L) => {
                    const m = L.trang[i];
                    if (o.toggle) { o.toggle(m); L.refresh(); return null; }
                    return o.run ? Promise.resolve(o.run(m)).then(ok => { if (ok !== false && layers.indexOf(L) >= 0) chot(m); }) : chot(m);
                },
                xong: () => chot(o.done()),
                _timlai: (id, L) => { tim(kw, L); }
            }
        }));
    }
    function chooseMany(o) {
        const ma = o.id || (m => m.id), dau = (o.picked || []).slice(), chon = new Set(dau);
        return choose({
            title: o.title, ph: o.ph, items: o.items, text: o.text, empty: o.empty, note: o.note, nhom: o.nhom, focus: !!o.focus,
            line: (m, at) => {
                const on = chon.has(ma(m));
                return `<button type="button" class="nl" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-do="${at.do}" data-id="${at.id}"><span class="tick${on ? ' on' : ''}">${ic('ok', 16)}</span><span class="mt"><b>${e(o.text(m))}</b>${o.sub ? `<small>${o.sub(m)}</small>` : ''}</span></button>`;
            },
            toggle: m => { const k = ma(m); if (!chon.delete(k)) chon.add(k); },
            foot: () => foot(btn(o.ok ? o.ok(chon.size) : `Xong · chọn ${chon.size}`, 'pri', 'ok', 'xong')),
            dirty: () => chon.size !== dau.length || dau.some(k => !chon.has(k)),
            done: () => [...chon]
        });
    }
    /** quick: [['Hôm nay', 'YYYY-MM-DD'], …] · dots: mảng ngày có chấm cam · note: giải thích chấm · time: 'HH:MM' (có thì cho chọn giờ). */
    function pickDate(o) {
        let ngay = o.value || homNay(), gio = o.time, th = ngay.slice(0, 7);
        const cham = new Set(o.dots || []), nay = homNay(), nhanGio = e(o.nhanGio || 'Giờ ghi'), phu = () => o.phu(ngay, gio) || '';
        const thang = {};       // (o.load) tháng → undefined chưa hỏi · null đang tải · Set các ngày bấm được · Error
        const tai = () => {
            const k = th;
            if (!o.load || thang[k] === null || thang[k] instanceof Set) return;
            thang[k] = null;
            o.load(k).then(ds => { thang[k] = new Set(ds); }, err => { thang[k] = err instanceof Error ? err : new Error('Không tải được.'); }).then(() => { if (layers.indexOf(M) >= 0) M.refresh(); });
        };
        let M = null;
        const khoa = k => (o.max && k > o.max) || (o.min && k < o.min) || (!!o.load && !(thang[th] instanceof Set && thang[th].has(k)));
        const lech = n => { const [y, m] = th.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + hai(d.getMonth() + 1); };
        const luoi = () => {
            const [y, m] = th.split('-').map(Number), dau = (new Date(y, m - 1, 1).getDay() + 6) % 7, cuoi = new Date(y, m, 0).getDate();
            let h = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(t => `<em>${t}</em>`).join('') + '<span></span>'.repeat(dau);
            for (let d = 1; d <= cuoi; d++) {
                const k = th + '-' + hai(d), c = (k === ngay ? ' on' : '') + (k === nay ? ' nay' : '');
                h += `<button type="button" class="${c.trim()}" data-do="ngay" data-id="${k}"${k === ngay ? ' aria-pressed="true"' : ''}${khoa(k) ? ' disabled' : ''}>${d}${cham.has(k) ? '<u></u>' : ''}</button>`;
            }
            return `<div class="cm"><button type="button" data-do="thang" data-id="-1" aria-label="Tháng trước"${o.min && lech(-1) < o.min.slice(0, 7) ? ' disabled' : ''}>${ic('back')}</button><b>Tháng ${Number(th.slice(5))}/${th.slice(0, 4)}</b><button type="button" data-do="thang" data-id="1" aria-label="Tháng sau"${o.max && lech(1) > o.max.slice(0, 7) ? ' disabled' : ''}>${ic('go')}</button></div><div class="cal">${h}</div>`;
        };
        const tinh = () => (thang[th] === null ? '<p class="hint">Đang xem tháng này có những ngày nào…</p>'
            : thang[th] instanceof Error ? `<p class="hint dt">Chưa tải được danh sách ngày. <button type="button" class="mini" data-do="lai">Thử lại</button></p>` : thang[th] && !thang[th].size && o.none ? `<p class="hint">${o.none}</p>` : '');
        tai();
        return hoiMo(m => (M = sheet(m)), chot => ({
            title: o.title || 'Chọn ngày',
            body: () => (o.quick ? `<div class="qk">${o.quick.map(([t, k]) => `<button type="button"${k === ngay ? ' class="on"' : ''} data-do="ngay" data-id="${k}">${t}</button>`).join('')}</div>` : '')
                + luoi() + tinh() + (o.note && (cham.size || o.load) ? `<p class="hint">${cham.size ? '<u class="dot"></u> ' : ''}${o.note}</p>` : '')
                + (gio ? `<label class="row gio"><span class="l">${nhanGio}</span><span class="v" data-p="gio">${gio}</span>${ic('clock', 19, 'var(--lachu)')}<input type="time" data-f="gio" value="${gio}" aria-label="${nhanGio}"></label>` : '')
                + (o.phu ? `<div data-p="phu">${phu()}</div>` : ''),
            foot: () => (o.now ? btn('Đóng', 'out', '', '_dong') + (o.jump ? btn(o.jump[0], 'pri r2', '', { do: 'nhay' }) : '') : btn('Thôi', 'out', '', '_dong') + btn(o.ok ? o.ok(ngay) : 'Chọn ' + ngay.slice(8) + '/' + ngay.slice(5, 7), 'pri', '', 'chot')),
            on: {
                ngay: (k, L) => { ngay = k; if (o.now) { chot({ date: k, time: gio }); return; } th = k.slice(0, 7); tai(); L.refresh(); },
                thang: (n, L) => { th = lech(Number(n)); tai(); L.refresh(); },
                lai: (id, L) => { tai(); L.refresh(); },
                nhay: () => chot({ date: o.jump[1], time: gio }),
                chot: () => chot({ date: ngay, time: gio })
            },
            input: (t, x, L) => { if (/^\d\d:\d\d/.test(x.value)) { gio = x.value.slice(0, 5); L.set('gio', gio); if (o.phu) L.set('phu', phu()); } }
        }));
    }
    /** Chọn tháng: 12 ô, mũi tên đổi năm. dots: tháng có chấm cam (đã lưu…). max mặc định = tháng này; max: '' = không giới hạn. */
    function pickMonth(o) {
        const nay = homNay().slice(0, 7), max = o.max === undefined ? nay : o.max, cham = new Set(o.dots || []);
        let nam = Number((o.value || nay).slice(0, 4));
        const nut = (n, i, t, tat) => `<button type="button" data-do="nam" data-id="${n}" aria-label="${t}"${tat ? ' disabled' : ''}>${ic(i)}</button>`;
        return hoiMo(sheet, chot => ({
            title: o.title || 'Chọn tháng',
            body: () => `<div class="cm">${nut(-1, 'back', 'Năm trước', o.min && nam <= Number(o.min.slice(0, 4)))}<b>Năm ${nam}</b>${nut(1, 'go', 'Năm sau', max && nam >= Number(max.slice(0, 4)))}</div><div class="th12">${
                Array.from({ length: 12 }, (x, i) => {
                    const k = nam + '-' + hai(i + 1);
                    return `<button type="button" class="${(k === o.value ? 'on' : '') + (k === nay ? ' nay' : '')}" data-do="thang" data-id="${k}"${k === o.value ? ' aria-pressed="true"' : ''}${(max && k > max) || (o.min && k < o.min) ? ' disabled' : ''}>Tháng ${i + 1}${cham.has(k) ? '<u></u>' : ''}</button>`;
                }).join('')}</div>` + (cham.size && o.note ? `<p class="hint"><u class="dot"></u> ${o.note}</p>` : ''),
            foot: () => btn('Đóng', 'out', '', '_dong'),
            on: { nam: (n, L) => { nam += Number(n); L.refresh(); }, thang: k => chot(k) }
        }));
    }
    const sheet = o => open(o, true);

    /* ---------- Xem hình phóng to ---------- */
    /** desc: mô tả ở chân hình, hiện 5 giây rồi ẩn, chạm vào hình thì hiện lại. Tham số khác: xem đầu tệp. */
    function viewer(o) {
        const ds = o.ds || [{ src: o.src, desc: o.desc }], nut = o.nut || [];
        let i = o.i || 0, hen = 0, xoay = 0;
        const L = open({
            title: () => (o.title || 'Xem hình') + (ds.length > 1 ? ` (${i + 1}/${ds.length})` : ''), x: true, cls: 'den', nohome: true,
            body: () => `<div class="vung"><i class="quay"></i><img alt="${e(o.title || 'Hình')}" draggable="false"><p class="mota an"></p></div>`,
            foot: () => [(o.xoay ? btn('Xoay', 'out', 'xoay', 'xoay') : '') + nut.map((n, k) => btn(n.t, 'out', n.i, { do: 'nut', id: k })).join(''),
                ds.length > 1 ? btn('Trước', 'out', 'back', { do: 'sang', id: -1, off: i === 0 }) + btn('Sau', 'out', 'go', { do: 'sang', id: 1, off: i === ds.length - 1 }) : '']
                .map(h => (h ? `<div class="fb">${h}</div>` : '')).join('') + '<p class="nho">Chụm hai ngón hoặc chạm hai lần để phóng to</p>',
            on: {
                sang: n => sang(Number(n)), lai: () => nap(),
                xoay: () => { xoay = (xoay + 1) % 4; z = 1; x = y = 0; dat(); },
                nut: k => nut[k].run(L, { i, src: ds[i].src, xoay })
            },
            leave: () => clearTimeout(hen)
        });
        const v = L.$('.vung'), im = L.$('.vung img'), mt = L.$('.mota'), ng = new Map();      // ng: ngón đang chạm → vị trí tính từ giữa khung
        let z = 1, x = 0, y = 0, dau = null, keo = false, cu = null;
        const hien = () => { clearTimeout(hen); if (!ds[i].desc || !im.naturalWidth) return; mt.textContent = ds[i].desc; mt.classList.remove('an'); hen = setTimeout(() => mt.classList.add('an'), 5000); };
        function dat() {      // hình nhỏ hơn khung thì nằm giữa, lớn hơn thì không kéo trôi khỏi mép
            const ngang = xoay % 2 === 1;      // đang nằm ngang so với hình gốc: rộng và cao đổi chỗ cho nhau
            im.classList.toggle('ngang', ngang);
            const mx = Math.max(0, ((ngang ? im.offsetHeight : im.offsetWidth) * z - v.clientWidth) / 2), my = Math.max(0, ((ngang ? im.offsetWidth : im.offsetHeight) * z - v.clientHeight) / 2);
            x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
            im.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${z}) rotate(${xoay * 90}deg)`;
        }
        function phong(moi, px, py, goc0) {      // đổi mức phóng, điểm (px, py) dưới ngón tay đứng yên
            const g = goc0 || { z, x, y, cx: px, cy: py };
            z = Math.min(6, Math.max(1, moi));
            x = px - (g.cx - g.x) * z / g.z; y = py - (g.cy - g.y) * z / g.z;
            dat();
        }
        function nap() {
            z = 1; x = y = xoay = 0; dat(); mt.classList.add('an'); im.style.visibility = 'hidden';
            v.querySelector('.quay').hidden = false;
            const loi = v.querySelector('.empty'); if (loi) loi.remove();
            im.src = ''; im.src = ds[i].src;
        }
        function sang(n) { if (!ds[i + n]) return; i += n; L.$('h1').textContent = L.o.title(); L.$('footer').innerHTML = L.chan = L.o.foot(L); nap(); }
        im.addEventListener('load', () => { im.style.visibility = ''; v.querySelector('.quay').hidden = true; dat(); hien(); });
        im.addEventListener('error', () => {
            if (!im.getAttribute('src') || v.querySelector('.empty')) return;
            v.querySelector('.quay').hidden = true;
            v.insertAdjacentHTML('beforeend', `<div class="empty" style="color:#fff">${ic('img', 34)}<b style="color:#fff">Không tải được hình</b>${btn('Thử lại', 'out', '', 'lai')}</div>`);
        });
        const cho = ev => { const r = v.getBoundingClientRect(); return { x: ev.clientX - r.left - r.width / 2, y: ev.clientY - r.top - r.height / 2 }; };
        const tam = () => { const p = [...ng.values()].slice(0, 2), a = p[0], b = p[1] || a; return { n: p.length, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
        const moc = () => { dau = ng.size ? Object.assign(tam(), { z, x, y }) : null; };
        v.addEventListener('pointerdown', ev => {
            if (ev.target.closest('button')) return;
            if (!ng.size) keo = false;
            try { v.setPointerCapture(ev.pointerId); } catch (err) { /* bỏ qua */ }
            ng.set(ev.pointerId, cho(ev)); moc();
        });
        v.addEventListener('pointermove', ev => {
            if (!ng.has(ev.pointerId) || !dau) return;
            ng.set(ev.pointerId, cho(ev));
            const t = tam();
            if (t.n > 1 || Math.hypot(t.cx - dau.cx, t.cy - dau.cy) > 8) keo = true;
            if (t.n > 1) phong(dau.z * t.d / dau.d, t.cx, t.cy, dau);
            else if (keo && z > 1) { x = dau.x + t.cx - dau.cx; y = dau.y + t.cy - dau.cy; dat(); }
        });
        const nha = ev => {
            if (!ng.has(ev.pointerId)) return;
            const p = ng.get(ev.pointerId), d = dau, mot = ng.size === 1;
            ng.delete(ev.pointerId); moc();
            if (!mot || ev.type === 'pointercancel') return;
            if (keo) { if (z === 1 && d.n === 1 && Math.abs(p.x - d.cx) > 60 && Math.abs(p.x - d.cx) > 1.5 * Math.abs(p.y - d.cy)) sang(p.x < d.cx ? 1 : -1); return; }
            const nay = Date.now();
            if (cu && nay - cu.luc < 320 && Math.hypot(p.x - cu.x, p.y - cu.y) < 40) { cu = null; phong(z > 1.05 ? 1 : 2.5, p.x, p.y); return; }
            cu = { luc: nay, x: p.x, y: p.y };
            if (mt.classList.contains('an')) hien(); else { clearTimeout(hen); mt.classList.add('an'); }
        };
        v.addEventListener('pointerup', nha);
        v.addEventListener('pointercancel', nha);
        v.addEventListener('wheel', ev => { ev.preventDefault(); const p = cho(ev); phong(z * (ev.deltaY < 0 ? 1.2 : 1 / 1.2), p.x, p.y); }, { passive: false });
        nap();
        return L;
    }

    /* ---------- Chụp, chọn, thu nhỏ ảnh ---------- */
    const CANH_ANH = 2000;      // cạnh dài tối đa của ảnh gửi đi, như bản POS
    const $tep = document.createElement('input');
    $tep.type = 'file'; $tep.style.display = 'none'; $tep.tabIndex = -1;
    goc.appendChild($tep);
    let nhanTep = null;
    $tep.addEventListener('change', () => { const ds = [...$tep.files], f = nhanTep; $tep.value = ''; nhanTep = null; if (ds.length && f) f(ds); });
    /** Mở máy ảnh (chup) hoặc chỗ chọn tệp, có tệp thì gọi nhan([File…]). Phải gọi ngay trong cú bấm. */
    function takeFiles(o, nhan) {
        nhanTep = nhan;
        $tep.accept = o.chup ? 'image/*' : o.accept || 'image/*';
        $tep.multiple = !!o.nhieu && !o.chup;
        if (o.chup) $tep.setAttribute('capture', 'environment'); else $tep.removeAttribute('capture');
        $tep.click();
    }
    const DUOI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
    const coDuoi = f => (/\.(jpe?g|png|webp|gif)$/i.test(f.name || '') || !DUOI[f.type] ? f : new File([f], 'anh.' + DUOI[f.type], { type: f.type }));
    const laAnh = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|hei[cf])$/i.test(f.name || '');
    /** Thu ảnh về cạnh dài tối đa 2000, dạng JPEG. Đọc qua <img> nên ảnh chụp đứng đúng chiều, ảnh HEIC của iPhone cũng đọc được.
     *  Tệp không phải ảnh, ảnh động, ảnh vốn đã nhỏ: trả nguyên. */
    function shrink(f, canh) {
        if (!laAnh(f) || f.type === 'image/gif') return Promise.resolve(coDuoi(f));
        const url = URL.createObjectURL(f), xong = r => { URL.revokeObjectURL(url); return r; }, hong = () => new Error('Không đọc được ảnh này. Chụp lại hoặc chọn ảnh khác.');
        return new Promise((ok, bad) => { const a = new Image(); a.onload = () => ok(a); a.onerror = () => bad(hong()); a.src = url; }).then(a => {
            const k = Math.min(1, (canh || CANH_ANH) / Math.max(a.naturalWidth, a.naturalHeight));
            if (k === 1 && f.size < 1500000 && /^image\/(jpeg|png|webp)$/.test(f.type)) return coDuoi(f);
            const c = document.createElement('canvas'), g = c.getContext('2d');
            c.width = Math.max(1, Math.round(a.naturalWidth * k)); c.height = Math.max(1, Math.round(a.naturalHeight * k));
            g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);      // PNG trong suốt không thành nền đen
            g.drawImage(a, 0, 0, c.width, c.height);
            return new Promise((ok, bad) => c.toBlob(b => (b ? ok(new File([b], (f.name || 'anh').replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' })) : bad(hong())), 'image/jpeg', 0.85));
        }).then(xong, err => { xong(); throw err; });
    }
    const cum = {};
    let soCum = 0;
    /** Cụm ảnh đính kèm: ô Chụp, ô Chọn ảnh, rồi từng ảnh (bấm xem lớn, × để bỏ). Đặt k.html() vào body; khi gửi lấy k.files().
     *  ds: ảnh đã có [{ url, name, id, nhan }] · max · accept (vd 'image/*,.pdf') · xem: true = chỉ xem · changed(k): gọi để vẽ lại màn
     *  · remove(món) → false hoặc Promise<false> thì không bỏ. k.busy: số ảnh đang thu nhỏ (nút gửi nên chờ). k.close(): gọi khi rời màn. */
    function attach(o) {
        const id = 'k' + (++soCum), max = o.max || 20, moi = () => { if (o.changed) o.changed(k); };
        const k = cum[id] = {
            ds: (o.ds || []).slice(), busy: 0,
            files: () => k.ds.filter(m => m.file).map(m => m.file),
            html: () => `<div class="luoi">${o.xem || k.ds.length + k.busy >= max ? '' : `<button type="button" class="o4 nut" data-do="_dkchup" data-id="${id}">${ic('cam', 24)}Chụp</button><button type="button" class="o4 nut phu" data-do="_dkchon" data-id="${id}">${ic(o.accept ? 'clip' : 'img', 22)}${o.accept ? 'Chọn tệp' : 'Chọn ảnh'}</button>`}${
                k.ds.map((m, i) => `<div class="o4"><button type="button" class="anh" data-do="_dkxem" data-id="${id}.${i}" aria-label="Xem ${e(m.name || 'ảnh ' + (i + 1))}">${m.tep ? ic('clip', 24) + e(m.name || 'Tệp') : `<img src="${e(m.url)}" alt="" loading="lazy">`}</button>${o.xem ? '' : `<button type="button" class="bo" data-do="_dkbo" data-id="${id}.${i}" aria-label="Bỏ ${e(m.name || 'ảnh ' + (i + 1))}"><i>${ic('x', 14)}</i></button>`}${m.nhan ? `<em>${e(m.nhan)}</em>` : ''}</div>`).join('')
            }${'<div class="o4"><i class="quay"></i></div>'.repeat(k.busy)}</div>`,
            lay: chup => takeFiles({ chup, nhieu: true, accept: o.accept }, async tep => {
                const con = max - k.ds.length - k.busy;
                if (tep.length > con) toast(`Chỉ đính kèm được ${max} tệp, bỏ bớt ${tep.length - con} tệp vừa chọn.`, 'r');
                tep = tep.slice(0, Math.max(0, con));
                k.busy += tep.length; moi();
                for (const f of tep) {
                    try { const r = await shrink(f); k.ds.push({ file: r, url: URL.createObjectURL(r), name: f.name, tep: !laAnh(r) }); } catch (err) { fail(err); }
                    k.busy--; moi();
                }
            }),
            mo: i => {
                const m = k.ds[i], anh = k.ds.filter(a => !a.tep);
                if (m.tep) window.open(m.url, '_blank'); else viewer({ title: o.title || 'Xem ảnh', ds: anh.map(a => ({ src: a.url, desc: a.desc })), i: anh.indexOf(m) });
            },
            bo: async i => {
                const m = k.ds[i], hoi = () => ask({ title: m.tep ? 'Bỏ tệp này?' : 'Bỏ ảnh này?', text: m.tep ? e(m.name) : '', html: m.tep ? '' : `<img class="xemnho" src="${e(m.url)}" alt="">`, ok: 'Bỏ', kind: 'dan', icon: 'bin' });
                if (await (o.remove ? o.remove(m) : hoi()) === false) return;
                const n = k.ds.indexOf(m);
                if (n < 0) return;
                k.ds.splice(n, 1);
                if (m.file) URL.revokeObjectURL(m.url);
                moi();
            },
            close: () => { k.ds.forEach(m => { if (m.file) URL.revokeObjectURL(m.url); }); delete cum[id]; }
        };
        return k;
    }

    /* ---------- Bật ---------- */
    /** Màn đầu. tuy = { vao, ra, an, roi } — xem đầu tệp. */
    function start(man, tuy) {
        tuyChon = tuy || {};
        if (tuyChon.an) $ngoai.textContent += `\n@media screen and (max-width:768px){${tuyChon.an.split(',').map(x => 'body.nvm-on ' + x.trim()).join(',')}{display:none!important}}`;
        // Tải lại trang lúc đang mở lớp: bậc lịch sử cũ còn đó, lùi hết để nút Quay lại không phải bấm nhiều lần.
        depth = history.state && history.state.nvm || 0;
        document.body.appendChild($host);
        try { open(man); } catch (err) { $host.remove(); throw err; }
        document.body.classList.add('nvm-on');
        const doi = () => { const f = mq.matches ? tuyChon.vao : tuyChon.ra; if (f) f(); };
        if (mq.addEventListener) mq.addEventListener('change', doi); else mq.addListener(doi);
        if (mq.matches) doi();
        return layers[0];
    }

    /** html2canvas chép cả trang sang một khung ẩn rồi mới chụp, tệp kiểu chữ được tải lại ở đó. Tệp nào trang đang có mà bản chép không có thì ảnh sẽ hỏng: dừng luôn. */
    function duKieu(ban) {
        const kieu = d => [...d.querySelectorAll('link[rel~="stylesheet"]')], ten = x => x.getAttribute('href');
        /** Tệp có mấy luật. Tải hỏng thì Chrome cấm đọc, Safari để null: tính là 0. Tệp lấy từ nơi khác (phông chữ) lúc nào cũng cấm đọc: coi như có. */
        const luat = x => { try { return x.sheet ? x.sheet.cssRules.length : 0; } catch (err) { return x.href.indexOf(location.origin) === 0 ? 0 : 1; } };
        const co = kieu(document).filter(luat).map(ten);
        if (!kieu(ban).some(x => !luat(x) && co.indexOf(ten(x)) >= 0)) return;
        ban.defaultView.frameElement.remove();
        throw new Error('Mất kết nối. Kiểm tra mạng rồi thử lại.');
    }

    window.NVM = {
        start, open, sheet, ask, options, choose, chooseMany, pickDate, pickMonth, viewer, attach, takeFiles, shrink, duKieu, nghe, toast, fail, post,
        refresh, di, motCham,
        /** Khác 0 là màn mới chưa nhận chạm, khoảng chừng ấy ms nữa hãy hỏi lại. Việc nặng (dựng ảnh) nên đợi về 0 rồi mới làm. */
        choCham: () => dangGiu.size ? Math.max(1, Math.min(KHOA, Math.ceil(hetHan() - performance.now()))) : 0,
        /** Về màn đầu (đóng hết, không hỏi). */
        root: () => { drop(1); return layers[0]; },
        css: t => { const s = document.createElement('style'); s.textContent = t; goc.appendChild(s); },
        icon: them => Object.assign(P, them),
        onPhone: () => mq.matches && document.body.classList.contains('nvm-on'),
        el: goc, layers,
        e, nf, tien, pt, so, oSo, norm, hai, ngayVN, ymd, homNay, buoc,
        ic, goIc, btn, mini, foot, tong, sec, row, line, menu, chip, box, searchIn, add, tabs, empty, loading, fld, field, step, tick, paging
    };
})();
