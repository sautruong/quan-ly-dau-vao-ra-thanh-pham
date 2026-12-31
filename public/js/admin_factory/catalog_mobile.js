/* =====================================================================
 *  MẢNH CHUNG CỦA CÁC MÀN DANH MỤC TRÊN ĐIỆN THOẠI  —  window.NVDM
 *  ---------------------------------------------------------------------
 *  Dùng cho Quản lý sản phẩm, rồi Quản lý nguyên vật liệu, Quản lý nhà cung cấp, Quản lý khách hàng; Bảng chấm công, Bảng lương, Phân quyền người dùng mượn ô tìm, ô nhập. Nạp sau mobile_app.js.
 *
 *    tim(từ khoá)                       tìm không dấu theo từng chữ: .co(chuỗi) → có khớp không · .to(chữ) → HTML, tô vàng chỗ khớp
 *    hinh(địa chỉ, cạnh)                ảnh vuông của một món; chưa có, hoặc tệp ảnh không tải được thì là ô trống
 *    anhLon(địa chỉ, d)                 ảnh lớn phủ khung cha, bấm thì chạy on.d
 *    the({ id, hinh, ten, phu, duoi, mo })      thẻ một món ở danh sách, bấm thì chạy on.xem(id). ten, phu, duoi là HTML
 *    nguoi(họ tên)                      vòng tròn có chữ cái đầu của TÊN
 *    mon({ hinh, ten, phu }, r, o)      một món nằm trong khối: ảnh nhỏ, tên, dòng phụ, phần bên phải r. o như N.line
 *    cuMoi(nhãn, cũ, mới)               dòng "cũ → mới"
 *    chon([[id, chữ]…], đang chọn, d)   hàng nút chọn một trong 2–4        tron(on)    nút tròn chọn một trong danh sách
 *    tich(tên, on, t, s, r)             dòng ô tích có phần bên phải; bấm thì khung gọi change(tên, { checked })
 *    chonDs({ title, ph, ds: [{ id, t, s }], dang, nhom, duoi, on }) → Promise<món | null>       chọn một trong danh sách dài, có ô tìm
 *    hoiBo({ title, text, html, tiep }) → Promise<bool> hỏi trước khi bỏ chỗ chưa lưu: true = bỏ. html: phần nằm dưới câu hỏi
 *    cauLoi(lỗi)                        câu báo lỗi để ghép vào câu khác ("mất kết nối")
 *    lamMoi(f, true?)                   để nền hơn 3 phút rồi mở lại, hoặc bấm Quay lại từ trang khác về đây: vẽ lại các màn live (sang ngày mới thì chữ
 *                                       "Hôm nay" đổi ngay) rồi chạy f() để lấy bản mới. Mặc định chỉ chạy khi đang ở màn đầu, true = màn nào cũng chạy
 *    o(tên, khai báo, chữ, { cu })      một ô nhập: nhãn trên, ô dưới       mau({…})    cả mẫu điền Thêm / Sửa, xem chỗ viết
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM;
    if (!N) return;

    const { e, nf, tien, so, oSo, norm, ic, goIc, btn, sec, row, line, empty, paging } = N;

    N.icon({
        gop: '<path d="M5 4c0 6 7 5 7 11v5M19 4c0 6-7 5-7 11"/><path d="M8.500 16.500L12 20l3.500-3.500"/>',       // hai đường nhập làm một
        ngung: '<circle cx="12" cy="12" r="8.500"/><path d="M6 18L18 6"/>',
        lai: '<path d="M4 12a8 8 0 1 0 2.500-5.800"/><path d="M4 4v4.500h4.500"/>',
        dich: '<path d="M4 12h15M13 6l6 6-6 6"/>'
    });

    N.css(`:host{--danh:#FFF1B8}mark{background:var(--danh);color:inherit;border-radius:3px;padding:0}s{color:var(--mo);font-weight:500}.note span,.mt small,.p,.hint{text-wrap:pretty}
.o{padding:10px 2px 12px;border-bottom:1px solid var(--vien)}.sec>.o:last-child{border-bottom:0}.o label{display:block}.lb{display:block;font-size:13px;color:var(--chu3);margin-bottom:6px}.lb em{font-style:normal;font-weight:600;color:var(--cam)}
.bx{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 12px;border:1px solid var(--vien2);border-radius:10px;background:var(--o);font-size:16px;font-weight:600;line-height:1.35}.bx:focus-within{border-color:var(--xanh);background:var(--the)}.bx input{flex:1;min-width:0;width:100%;height:46px;border:0;padding:0;background:none}.bx input::placeholder,.bx textarea::placeholder{font-weight:400}.bx [data-k=tien]{color:var(--tien)}
.gian{flex:1;min-width:0;display:grid}.gian::after{content:attr(data-v) ' ';visibility:hidden;white-space:pre-wrap}.gian>textarea,.gian::after{grid-area:1/1;min-width:0;min-height:46px;padding:12px 0;overflow-wrap:anywhere}.gian>textarea{width:100%;height:100%;border:0;background:none;resize:none;overflow:hidden}
.dv{color:var(--chu3);font-weight:500;font-size:14px;white-space:nowrap}.o small{display:block;margin-top:6px;line-height:1.45}.o small b{font-weight:600}.o .qk{padding-top:8px}.cu{display:none!important}.doi .cu{display:block!important}.doi .bx{background:var(--moi);border:1.5px solid var(--xanh)}.v .gr{margin-top:3px}
.sec>.qk{padding:12px 0}.vach{padding:0 2px 12px;border-bottom:1px solid var(--vien)}
.av{width:38px;height:38px;border-radius:99px;background:var(--b1);color:var(--bchu);font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center;flex:none}
.hinh{flex:none;display:block;border-radius:10px;overflow:hidden;background:var(--xam)}.hinh img{width:100%;height:100%;object-fit:cover;display:block}.hinh.trg{display:flex;align-items:center;justify-content:center;border:1.5px dashed var(--tat);background:var(--nen);color:var(--mo)}
.the{display:flex;align-items:center;gap:12px;padding:10px;color:var(--chu)}button.the:active{background:var(--xam)}.the .mt b{font-size:15px;line-height:1.35}.the .mt small,.the .mt>b{text-wrap:balance}.gd{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:6px}.gd .money{font-size:16.5px!important;font-weight:800!important}.gd .or{font-weight:600;font-size:14px}.the.mo .hinh{opacity:.55}.mon .mt b{font-size:15px;line-height:1.35}
.cum .mt small{margin:0}.cmo{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:3px;font-size:15px}.cmo b{font-size:15.5px;color:var(--lachu)}.cmo s,.cmo b{overflow-wrap:anywhere}
.tron{width:24px;height:24px;border-radius:99px;border:2px solid var(--tat);flex:none;background:var(--the)}.tron.on{border:7px solid var(--xanh)}
.gach{margin:0;padding:4px 0 10px 18px;color:var(--chu2);line-height:1.55}.gach li{margin-top:5px;text-wrap:pretty}.cach{margin-top:12px}
.ra{display:block;position:relative;width:100%;height:100%}.ra img{position:relative;display:block;width:100%;height:100%;object-fit:contain}.ra span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--chu3)}`);
    const $toi = document.createElement('style');
    $toi.textContent = 'body.app-view-dark>#nvm{--danh:#5C4B14}';
    document.head.appendChild($toi);

    /* ---------- Tìm ---------- */
    function tim(kw) {
        const tu = norm(kw).split(/\s+/).filter(Boolean);
        return {
            co: s => { const t = norm(s); return tu.every(x => t.indexOf(x) >= 0); },
            to: s => {
                const ky = [...String(s == null ? '' : s).normalize('NFC')], cho = [], ngan = ky.map((c, i) => { const t = /\s/.test(c) ? ' ' : norm(c); for (let k = 0; k < t.length; k++) cho.push(i); return t; }).join('');
                const sang = new Set();
                tu.forEach(x => { for (let i = ngan.indexOf(x); i >= 0; i = ngan.indexOf(x, i + 1)) for (let k = 0; k < x.length; k++) sang.add(cho[i + k]); });
                // dấu cách nằm giữa hai chữ cùng khớp thì tô liền
                return ky.map((c, i) => (sang.has(i) || (c === ' ' && sang.has(i - 1) && sang.has(i + 1)) ? `<mark>${e(c)}</mark>` : e(c))).join('').replace(/<\/mark><mark>/g, '');
            }
        };
    }

    /* ---------- Ảnh, thẻ, dòng ---------- */
    const vuong = (px, c, ruot) => `<span class="hinh${c}" style="width:${px}px;height:${px}px">${ruot}</span>`;
    const trong = px => ic('img', Math.round(px * 0.36));
    const hinh = (url, px = 72) => (url ? vuong(px, '', `<img src="${e(url)}" alt="" loading="lazy" decoding="async">`) : vuong(px, ' trg', trong(px)));
    /** Ảnh lớn, bấm để xem cả màn hình. Trong lúc tải thì hiện chữ "Đang tải ảnh". */
    const anhLon = (url, d) => `<button type="button" class="ra" data-do="${d}" aria-label="Xem ảnh lớn"><span>Đang tải ảnh…</span><img src="${e(url)}" alt=""></button>`;
    const nguoi = ten => { const c = String(ten || '').normalize('NFC').replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).pop(); return `<span class="av" aria-hidden="true">${e((c[0] || '?').toUpperCase())}</span>`; };
    const anhTai = xong => ev => {
        const h = ev.target.tagName === 'IMG' && ev.target.parentNode, c = h && h.classList;
        if (c && c.contains('ra')) h.firstChild.textContent = xong ? '' : 'Không tải được ảnh';
        else if (c && c.contains('hinh') && !xong) { c.add('trg'); h.innerHTML = trong(h.offsetWidth); }      // tệp ảnh không còn trên máy chủ
        if (!xong && c && c.contains('ra')) ev.target.remove();
    };
    N.el.addEventListener('load', anhTai(true), true);
    N.el.addEventListener('error', anhTai(false), true);
    const the = o => `<button type="button" class="sec the${o.mo ? ' mo' : ''}" data-do="xem" data-id="${o.id}">${hinh(o.hinh)}<span class="mt"><b>${o.ten}</b>${o.phu ? `<small>${o.phu}</small>` : ''}${o.duoi ? `<span class="gd">${o.duoi}</span>` : ''}</span>${goIc}</button>`;
    const mon = (m, r, o) => line(m.ten, m.phu, r, Object.assign({ c: 'mon' }, o)).replace('<span class="mt">', () => hinh(m.hinh, 60) + '<span class="mt">');
    const cuMoi = (nhan, cu, moi) => `<div class="nl cum"><span class="mt"><small>${nhan}</small><span class="cmo"><s>${cu || 'trống'}</s>${ic('dich', 17, 'var(--mo)')}<b>${moi || 'trống'}</b></span></span></div>`;
    const chon = (ds, dang, d) => `<div class="qk" role="group">${ds.map(([id, t]) => `<button type="button"${id === dang ? ' class="on" aria-pressed="true"' : ''} data-do="${d}" data-id="${e(id)}">${t}</button>`).join('')}</div>`;
    const tron = on => `<span class="tron${on ? ' on' : ''}"></span>`;
    const tich = (ten, on, t, s, r) => N.tick(ten, on, t, s).replace(/<\/button>$/, () => (r === undefined ? '' : `<small>${r}</small>`) + '</button>');

    /* ---------- Chọn, hỏi, báo ---------- */
    function chonDs(o) {
        return new Promise(xong => {
            let kq = null, kw = '';
            N.open({
                title: o.title, x: true,
                search: { ph: o.ph, wait: 0, input: (v, L) => { kw = v; L.refresh(); } },
                body: L => {
                    const k = tim(kw), ds = o.ds.filter(m => k.co(m.t)), p = paging(L, ds, 20);
                    L.trang = p.ds;
                    return (ds.length ? sec(`${kw ? 'Tìm thấy' : o.nhom} · ${ds.length}`, p.ds.map((m, i) => line(k.to(m.t), m.s, m.id === o.dang ? ic('ok', 21, 'var(--lachu)') : goIc, { do: 'chon', id: i })).join('')) + p.html
                        : empty('find', 'Không tìm thấy', kw ? `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.` : '')) + (o.duoi || '');
                },
                on: Object.assign({ chon: (i, L) => { kq = L.trang[i]; L.close(); } }, o.on),
                leave: () => xong(kq)
            });
        });
    }
    function hoiBo(o) {
        return new Promise(xong => {
            let bo = false;
            N.sheet({
                title: o.title, body: () => `<p class="p">${o.text}</p>${o.html || ''}`,
                foot: () => btn('Bỏ, không lưu', 'red', '', 'bo') + btn(o.tiep || 'Sửa tiếp', 'pri', 'pen', '_dong'),
                on: { bo: (id, L) => { bo = true; L.close(); } }, leave: () => xong(bo)
            });
        });
    }
    const cauLoi = err => (err instanceof TypeError ? 'mất kết nối' : err instanceof SyntaxError ? 'máy chủ trả lời không đúng' : String(err && err.message || 'có lỗi').replace(/\.$/, ''));
    function lamMoi(f, moiMan) {
        let luc = Date.now();
        const moi = () => { if (N.onPhone() && (moiMan || N.layers.length === 1)) { N.refresh(); f(); } };
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) luc = Date.now();
            else if (Date.now() - luc >= 180000) moi();
        });
        window.addEventListener('pageshow', ev => { if (ev.persisted) moi(); });       // trình duyệt giữ nguyên trang cũ, không tải lại
    }

    /* ---------- Ô nhập ----------
     * Khai báo một ô: { nhan, k, bb: bắt buộc, ph: chữ mờ lúc trống, dv: đơn vị cuối ô, nhac: dòng giải thích, max, nhanh: [chữ…] nút điền nhanh, hien(giá trị) }
     * k: 'chu' chữ, ô tự cao theo nội dung · 'tien' · 'kg' · 'so' số từ 0 trở lên, có thể lẻ · 'dt' điện thoại · 'thu' email · 'web'; không có k = không phải ô gõ (chọn từ danh sách, tích, ảnh) */
    /** Số kg: dấu chấm hay dấu phẩy đều là phần lẻ, vì không món nào nặng hàng nghìn kg ("1.250" là 1,25). */
    const docKg = s => { const t = s.replace(/[\s\u00a0]|kg/gi, '').replace(',', '.'); return t === '' ? 0 : /^(\d+\.?\d*|\.\d+)$/.test(t) ? Math.round(Number(t) * 1000) / 1000 : NaN; };
    const docSo = s => { const n = s.trim() === '' ? 0 : so(s); return n < 0 ? NaN : n; }, vietSo = v => (v ? nf(v, 4) : '');
    const CHU = { doc: s => s.trim(), viet: v => v, hien: e };
    const KIEU = {
        chu: CHU, dt: CHU, thu: CHU, web: CHU,
        tien: { doc: s => so(s) || 0, viet: v => (v ? nf(v, 0) : ''), hien: v => (v ? tien(v) : '') },
        kg: { doc: docKg, viet: v => (v ? oSo(v) : ''), hien: v => (v ? nf(v) + '&nbsp;kg' : '') },
        so: { doc: docSo, viet: vietSo, hien: vietSo }
    };
    const PHIM = { tien: 'numeric', kg: 'decimal', so: 'decimal', dt: 'tel', thu: 'email', web: 'url' };
    /** p.cu: giá trị trước khi sửa (HTML), hiện ra khi ô mang lớp "doi" · p.doi: đang khác giá trị cũ · p.duoi: HTML dưới ô */
    function o(ten, d, chu, p = {}) {
        const at = `data-f="${ten}" data-k="${d.k}" placeholder="${e(d.ph || 'Chưa điền')}" autocomplete="off" enterkeyhint="done"${d.max ? ` maxlength="${d.max}"` : ''}${/^(dt|thu|web)$/.test(d.k) ? ' autocapitalize="none" autocorrect="off" spellcheck="false"' : ''}`;
        return `<div class="o${p.doi ? ' doi' : ''}" data-o="${ten}"><label><span class="lb">${d.nhan}${d.bb ? ' <em>· bắt buộc</em>' : ''}</span><span class="bx">${d.k === 'chu'
            ? `<span class="gian" data-v="${e(chu)}"><textarea rows="1" ${at}>${e(chu)}</textarea></span>` : `<input value="${e(chu)}" inputmode="${PHIM[d.k]}" ${at}>`}${d.dv ? `<span class="dv">${d.dv}</span>` : ''}</span></label>`
            + (p.cu === undefined ? '' : `<small class="gr cu"><b>Trước khi sửa: ${p.cu || 'trống'}</b></small>`)
            + (d.nhanh ? chon(d.nhanh.map(t => [t, e(t)]), chu, '_nhanh.' + ten) : '') + (p.duoi || '') + (d.nhac ? `<small>${d.nhac}</small>` : '') + '</div>';
    }
    /** Ô chữ cao theo nội dung, không cho xuống dòng (tên hàng dán từ nơi khác hay dính dấu xuống dòng). Trả true: vừa bấm Enter, gõ xong rồi. */
    function gian(x) {
        if (x.dataset.k !== 'chu') return false;
        const xuong = /\n/.test(x.value);
        if (xuong) x.value = x.value.replace(/\s*\n\s*/g, ' ');
        x.parentNode.dataset.v = x.value;
        return xuong && / $/.test(x.value);
    }

    /* ---------- Mẫu điền Thêm / Sửa ----------
     * const M = NVDM.mau({ o: { tên: khai báo }, gt: { tên: giá trị lúc mở }, sua: true nếu là sửa món đã có, moi(L): gọi sau mỗi thay đổi (chân màn, cất nháp) })
     *   M.gt.tên       giá trị đang điền · M.goc.tên giá trị lúc mở
     *   M.o(tên)       HTML của ô gõ                       M.dong(tên, chữ khi trống)   HTML dòng bấm để chọn, chạy on.tên
     *   M.dat(tên, v, L)   đặt giá trị; có L thì vẽ lại màn  M.khac(tên) · M.doi()       ô này đã đổi chưa · tên các ô đã đổi
     *   M.hien(tên, v) giá trị viết ra HTML                M.xong(tên)                  ô này vừa lưu xong, thành giá trị gốc
     *   M.kiem(L)      true nếu điền đúng; sai thì báo và đưa con trỏ tới ô đó
     *   M.gan          { input, change } gắn vào màn · M.nhanh các việc của nút điền nhanh, gộp vào `on` của màn */
    function mau(k) {
        const goc = Object.assign({}, k.gt), gt = Object.assign({}, k.gt), tho = {};       // tho: chữ trong ô còn gõ dở hoặc gõ sai, giữ nguyên như người dùng gõ
        const kieu = ten => KIEU[k.o[ten].k], moi = L => { if (k.moi) k.moi(L); };
        const chu = ten => (tho[ten] === undefined ? kieu(ten).viet(gt[ten]) : tho[ten]);
        const M = {
            gt, goc,
            khac: ten => gt[ten] !== goc[ten],
            doi: () => Object.keys(k.o).filter(M.khac),
            hien: (ten, v) => (k.o[ten].hien || kieu(ten).hien)(v),
            o: ten => o(ten, k.o[ten], chu(ten), k.sua ? { cu: M.hien(ten, goc[ten]), doi: M.khac(ten) } : {}),
            dong: (ten, tr) => row(k.o[ten].nhan, (M.hien(ten, gt[ten]) || `<span class="or">${tr || 'Chưa chọn'}</span>`) + (k.sua && M.khac(ten) ? `<small class="gr">Trước khi sửa: ${M.hien(ten, goc[ten]) || 'trống'}</small>` : ''), { i: 'go', do: ten }),
            dat: (ten, v, L) => { gt[ten] = v; delete tho[ten]; if (L) { moi(L); L.refresh(); } },
            xong: ten => { goc[ten] = gt[ten]; },
            kiem: L => {
                const sai = Object.keys(k.o).map(ten => [ten, k.o[ten]]).find(([ten, d]) => (d.bb && !gt[ten]) || gt[ten] !== gt[ten]);        // khác chính nó: số không đọc được
                if (!sai) return true;
                N.toast(sai[1].bb && !gt[sai[0]] ? `Chưa điền ${sai[1].nhan.toLowerCase()}.` : `${sai[1].nhan} chưa đúng. Gõ số, ví dụ 0,5.`, 'r');
                const x = L.$(`[data-f="${sai[0]}"]`);
                if (x) { x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); }
                return false;
            },
            gan: {
                input: (ten, x, L) => {
                    const xong = gian(x);
                    tho[ten] = x.value;
                    gt[ten] = kieu(ten).doc(x.value);
                    const h = L.$(`[data-o="${ten}"]`);
                    h.classList.toggle('doi', !!k.sua && M.khac(ten));
                    h.querySelectorAll('.qk button').forEach(b => b.classList.toggle('on', b.dataset.id === gt[ten]));
                    moi(L);
                    if (xong) x.blur();
                },
                change: (ten, x, L) => {
                    if (!x.dataset) { gt[ten] = x.checked; moi(L); L.refresh(); return; }      // ô tích
                    if (gt[ten] !== gt[ten]) return;
                    delete tho[ten];
                    x.value = chu(ten);                 // "1.250" viết lại thành "1,25": cho thấy máy hiểu là bao nhiêu
                    gian(x);
                }
            },
            nhanh: {}
        };
        Object.keys(k.o).forEach(ten => { if (k.o[ten].nhanh) M.nhanh['_nhanh.' + ten] = (v, L) => M.dat(ten, v, L); });
        return M;
    }

    window.NVDM = { tim, hinh, anhLon, nguoi, the, mon, cuMoi, chon, tron, tich, chonDs, hoiBo, cauLoi, lamMoi, o, mau, KIEU };
})();
