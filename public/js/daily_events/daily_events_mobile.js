/* =====================================================================
 *  THẢO LUẬN — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, nút, khung trượt, chụp và xem ảnh:   NVM      (public/js/shared/mobile_app.js)
 *    · Gọi máy chủ, cách tìm #chủ đề, "… trước":   DEW_CORE (daily_events.js) — đúng những hàm bản máy tính đang dùng.
 *    · Ảnh chờ gửi, màn tải hỏng:                  NVPhieu  (public/js/shared/mobile_receipt.js)
 *    · Giữ bài, bình luận viết dở:                 NVNhap   (public/js/shared/mobile_draft.js)
 *  Quyền (sửa trong 60 phút, xóa bình luận trong 15 phút, ai xem được bài) do máy chủ quyết, xem libraries/daily_events_wall.php.
 *  Bài và bình luận gửi đúng một lần: mất câu trả lời thì đọc lại xem đã có chưa rồi mới gửi nữa. Ảnh gửi sau, từng tấm một; tấm nào hỏng thì nằm
 *  lại trong máy, có nút gửi lại.
 *
 *  Màn đầu (Tường của bạn · Gắn thẻ bạn) → Tìm bài
 *                                        → Đăng bài → Gắn thẻ người
 *                                        → Bài viết → Xem ảnh → Gửi ảnh qua chat
 *                                                   → ba chấm: cảm xúc · Sửa bài · Chia sẻ · Gắn vào tường · Xóa
 *  Mở từ chuông (?post=mã): màn đầu là chính bài đó. Người chưa được cấp màn này (only_post) chỉ có đúng màn đó: xem, thả cảm xúc, bình luận.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.DEW_CORE, P = window.NVPhieu;
    if (!N || !C || !P || !window.NVNhap) return;

    const { e, ic, goIc, btn, mini, foot, sec, line, box, empty, loading, paging } = N, { con, chuaTai } = P;
    const TOI = C.me, MOT_BAI = !!C.boot.only_post, MO = Number(new URLSearchParams(location.search).get('post')) || 0;
    const MAN = '?mod=daily_events&controllers=daily_events&action=daily_events', MOI_TRANG = C.boot.feed.per_page || 10;

    N.icon({
        gui: '<path d="M4 4l17 8-17 8 3-8z"/><path d="M7 12h14"/>', traloi: '<path d="M10 8V4l-7 7 7 7v-4c5 0 8 1.500 10 5 0-6-3-11-10-11z"/>',
        thich: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.500 0 2.500 1 2.500 2.500L13 10h5.500a1.800 1.800 0 0 1 1.800 2.200l-1.300 6A2.200 2.200 0 0 1 16.800 20H7"/>',
        ghim: '<path d="M9 4h6l-1 6 3.500 3.500H6.500L10 10z"/><path d="M12 13.500V21"/>', chep: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
        thang: '<path d="M9 4L7 20M17 4l-2 16M4.500 9H20M4 15h15.500"/>', chu: '<path d="M6.500 16L12 4l5.500 12M8.500 11.800h7"/><path d="M5 20.500h14"/>',
        chuong: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>', ngang: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
        mat: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
        matgach: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20L20 4"/>'
    });
    N.css(`[data-do]{cursor:pointer}.av{width:38px;height:38px;border-radius:99px;flex:none;display:flex;align-items:center;justify-content:center;object-fit:cover;background:var(--g1);color:var(--lachu);font-weight:700;font-size:16px}.av.b{background:var(--b1);color:var(--bchu)}.av.c{background:var(--y1);color:var(--cam)}.av.t{background:var(--tim1);color:var(--timchu)}.av.nho{width:30px;height:30px;font-size:13px}
.sec.bai{padding:12px 12px 0}.dbai{display:flex;align-items:center;gap:10px}.goc{width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--chu3)}.dbai .goc{margin:-10px -12px -10px 0}.chu{margin-top:9px;font-size:15px;line-height:1.55;overflow-wrap:anywhere}.tg{color:var(--lachu);font-weight:600}mark{background:#FFE9A8;color:#111827;border-radius:3px;padding:0 1px}${Object.keys(C.colors).map(k => `.m-${k}{color:var(--m-${k})}`).join('')}
.tuong .chu,.bai.nho .chu,.moinhat p{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;overflow:hidden}.tuong .moinhat p{-webkit-line-clamp:2}.bai.nho .chu{-webkit-line-clamp:4}
.ha{display:grid;gap:4px;margin-top:10px;height:168px;border-radius:10px;overflow:hidden}.ha button{position:relative;min-width:0;min-height:0;overflow:hidden;background:var(--xam)}.ha img,.hbl img,.anhnho img{width:100%;height:100%;object-fit:cover;display:block}.ha.m2{grid-template-columns:1fr 1fr;height:132px}.ha.m3{grid-template-columns:2fr 1fr;grid-template-rows:1fr 1fr}.ha.m3 button:first-child{grid-row:1/3}.ha.lon{height:196px}.ha.m2.lon{height:140px}.ha em{position:absolute;right:6px;bottom:6px;height:26px;line-height:26px;padding:0 9px;border-radius:99px;background:#1F2937;color:#fff;font-style:normal;font-weight:700;font-size:13px}
.tepd{display:flex;align-items:center;gap:8px;min-height:44px;margin-top:8px;padding:6px 11px;border:1px solid var(--vien2);border-radius:10px;color:var(--lachu);font-weight:600;text-decoration:none;overflow-wrap:anywhere}
.cxs{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}.cxc{position:relative;height:34px;padding:0 11px;border:1px solid var(--vien2);border-radius:99px;background:var(--the);display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700}.cxc::after{content:'';position:absolute;inset:-6px -4px}.cxc.on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}.cxc i,.cx i,.ait i{font-style:normal;font-size:17px;line-height:1}
.vs{display:flex;margin:10px -12px 0;border-top:1px solid var(--vien)}.cx{height:46px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:13.5px;font-weight:600;color:var(--chu2);white-space:nowrap}.vs .cx{flex:1}.cx.on{color:var(--lachu)}.cx.cho{opacity:.45}.vs.cho{gap:8px;padding:10px 12px;border-top:0;margin-top:2px}.vs.cho .mini{flex:1}
.moinhat{display:flex;align-items:center;gap:9px;margin:0 -12px;padding:9px 12px;border-top:1px solid var(--vien);background:var(--o);border-radius:0 0 12px 12px}.moinhat .mt b{display:inline;font-size:13.5px}.moinhat .mt small{display:inline;margin:0}.moinhat p{font-size:13.5px;line-height:1.45;margin-top:2px;color:var(--chu2)}.anhnho{width:52px;height:52px;border-radius:9px;overflow:hidden;flex:none;background:var(--xam)}
.qk.hai button{height:46px;font-size:14px}.qk.hai i{display:inline-block;min-width:21px;height:21px;line-height:21px;border-radius:99px;background:var(--do);color:#fff;font-style:normal;font-size:12px;font-weight:700;margin-left:4px;padding:0 6px}
.tgs{display:flex;flex-wrap:wrap;gap:8px;padding:12px 0}.tgs button{height:44px;padding:0 14px;border:1px solid var(--vien2);border-radius:99px;font-weight:600;color:var(--lachu);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bai.nho{padding-bottom:12px}.bai.nho .dbai .mt b{display:inline}.bai.nho .dbai .mt small{display:inline}.chuanh{display:flex;gap:12px;align-items:flex-start}.chuanh .chu{flex:1;min-width:0;font-size:14.5px}.chuanh .anhnho{width:64px;height:64px;margin:10px 0 0 auto}.duoi{display:block;margin-top:9px}.gt small{text-align:right}
.sec.bl{display:flex;gap:10px;padding:12px 12px 4px}.bn{flex:1;min-width:0}.ten{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.ten b{font-size:14.5px}.bl .chu{margin-top:3px;font-size:14.5px}.hbl{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.hbl button{width:104px;height:84px;border-radius:10px;overflow:hidden;background:var(--xam)}.bh{display:flex;align-items:center;gap:20px}.bh .cx{height:44px}.bh .goc{margin:0 -10px 0 auto}.con{display:flex;gap:8px;border-left:2px solid var(--vien);margin-left:-26px;padding:4px 0 0 14px}
.dtl{display:flex;align-items:center;gap:9px;min-height:42px;padding:0 0 0 12px;margin-bottom:8px;border-radius:10px;background:var(--nen);color:var(--chu3)}.dtl span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dtl b{color:var(--chu)}.kem{max-height:160px;overflow-y:auto}.kem .luoi{display:flex;flex-wrap:wrap;gap:10px;padding:5px 8px 9px 0}.kem .o4{width:66px;height:66px}.kem .o4.nut{display:none}
.vb{border:1px solid var(--vien2);border-radius:12px;background:var(--o)}.vb:focus-within{border-color:var(--xanh)}.vn{display:flex;gap:7px;margin-top:9px}.vo{width:46px;height:44px;border:1px solid var(--vien2);border-radius:10px;background:var(--the);color:var(--chu2);display:flex;align-items:center;justify-content:center;gap:5px;flex:none;font-weight:700;font-size:13.5px}.vo.dai{width:auto;padding:0 12px;border:1.5px solid var(--xanh);color:var(--lachu)}.vo.xanh{color:var(--lachu)}.vo.on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}.vo.nghe,.mini.nghe{background:var(--do);border-color:var(--do);color:#fff}
.vg{margin-left:auto;height:44px;padding:0 14px;border-radius:10px;background:var(--xanh);color:#fff;font-weight:700;display:flex;align-items:center;gap:7px;font-size:15px}.vg:disabled{background:var(--xam);color:var(--chu3)}.vg.cho svg{display:none}.vg.cho::before{content:'';width:18px;height:18px;border:2.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:nvm-quay .7s linear infinite}
.em{display:flex;gap:8px;padding:2px 0 12px;border-bottom:1px solid var(--vien)}.em button{flex:1;height:52px;border-radius:14px;background:var(--nen);display:flex;align-items:center;justify-content:center;font-size:26px}.em .on{background:var(--chon);box-shadow:inset 0 0 0 1.5px var(--xanh)}.em .cho{opacity:.4}.ait{display:flex;align-items:center;gap:9px;padding:9px 2px;border-bottom:1px solid var(--vien);color:var(--chu2);overflow-wrap:anywhere}.ait i{width:24px;text-align:center;flex:none}
.sec.moc,.hongbox{display:flex;gap:11px;padding:12px;background:var(--chon);border:1px solid var(--g2);color:var(--lachu)}.moc small{color:inherit}.moc .mini,.hongbox .mini{margin-top:10px}.hongbox{margin-top:10px;border-radius:12px;background:var(--r1);border-color:var(--r2);color:var(--nrchu)}.sec.hongbox{margin-top:0}.hongbox small{color:inherit}.hongbox.gui{align-items:center;background:var(--chon);border-color:var(--g2);color:var(--lachu)}.hongbox .quay{width:20px;height:20px}.haim{display:flex;gap:8px}.haim .mini{flex:1}.mini.nhat{border-color:var(--tat);color:var(--chu2)}
.oviet{padding-top:12px}.cong{display:flex;gap:8px;padding:10px 0 12px;border-top:1px solid var(--vien)}.cong .mini{flex:1;border:1px solid var(--vien2);color:var(--chu2)}.cong .mini.on{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}.cong .mini.nghe{color:#fff}
.kc{display:flex;align-items:center;gap:5px;padding:8px 0}.oviet .kc{border-top:1px solid var(--vien)}footer .kc{padding:9px 0 0}.kc button{flex:1;height:44px;border-radius:10px;font-size:17px;font-weight:600;text-align:center}.kc .b,.kc .mau{font-weight:800}.kc .i{font-style:italic}.kc .u{text-decoration:underline}.kc .on{background:var(--chon);box-shadow:inset 0 0 0 1.5px var(--xanh)}.kc em{width:1px;height:26px;background:var(--vien2);flex:none}
.nl.daco .tick.on{background:var(--tat);border-color:var(--tat)}.nl.daco b{color:var(--chu3)}.hint,.mt small,.moinhat p,.p{text-wrap:pretty}.aithay{display:flex;gap:8px}.aithay svg{margin-top:1px}.giu:empty,.kem:empty{display:none}`);

    /* ---------- Chữ có kiểu ----------
     * Lưu trên máy chủ kèm mã [b] [i] [u] [color=red|yellow|blue|green], cùng quy ước với bản máy tính và chat. */
    const SANG = { red: '#b91c1c', yellow: '#b45309', blue: '#1d4ed8', green: '#14652f' }, DEM = { red: '#ff9c96', yellow: '#f2b66f', blue: '#9cc7f0', green: '#9bd8a6' };      // đậm hơn màu gốc cho dễ đọc
    const TAG = /#([\p{L}\p{N}_]{2,100})/u, MA = /(\[\/?[biu]\]|\[color=(?:red|yellow|blue|green)\]|\[\/color\])/;
    const boMa = t => t.replace(new RegExp(MA.source, 'g'), '').trim();
    const rutGon = (t, n) => (t.length > n ? t.slice(0, n).trim() + '…' : t);
    const doiMa = (h, mau) => ['b', 'i', 'u'].reduce((t, k) => t.replace(new RegExp(`\\[${k}\\]([\\s\\S]*?)\\[/${k}\\]`, 'g'), `<${k}>$1</${k}>`),
        h.replace(/\[color=(red|yellow|blue|green)\]([\s\S]*?)\[\/color\]/g, (x, m, t) => mau(m, t))).replace(/\n/g, '<br>');
    /** Chữ của bài, bình luận → HTML; #chủ đề bấm được. tim: chữ đang tìm thì tô vàng. */
    function chuBai(t, tim) {
        const re = tim && C.searchRe(tim);
        const sang = s => (re ? e(s.replace(re, '\u0001$&\u0002')).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>') : e(s));
        const the = s => (MOT_BAI ? `<b class="tg">#${e(s)}</b>` : `<a role="button" tabindex="0" class="tg" data-do="chude" data-id="${e(s.toLowerCase())}">#${sang(s)}</a>`);
        return doiMa(t.split(TAG).map((s, i) => (i % 2 ? the(s) : s.split(MA).map((x, k) => (k % 2 ? x : sang(x))).join(''))).join(''), (m, h) => `<span class="m-${m}">${h}</span>`);
    }
    /** "12 phút trước": chữ do dienGio() điền, nên giờ trôi qua không làm cả thẻ bài phải vẽ lại. */
    const gio = t => `<span data-gio="${e(t)}"></span>`;
    const dienGio = () => N.el.querySelectorAll('[data-gio]').forEach(x => { const t = C.timeAgo(x.dataset.gio); if (x.textContent !== t) x.textContent = t; });
    new MutationObserver(dienGio).observe(N.el, { childList: true, subtree: true });
    const conPhut = (giay, luc) => Math.ceil((giay - (Date.now() - luc) / 1000) / 60);

    /* ---------- Ô viết có kiểu chữ ----------
     * Là con trực tiếp của #nvm, hiện trong màn nhờ <slot>: vùng chọn và document.execCommand của Safari không chạm tới chữ nằm trong shadow root. */
    const bien = m => Object.keys(m).map(k => `--m-${k}:${m[k]}`).join(';'), kieuO = document.createElement('style');
    kieuO.textContent = `#nvm{--tim1:#EEE5F8;--timchu:#5B2A91;${bien(SANG)}}body.app-view-dark>#nvm{--tim1:#33264A;--timchu:#CDB6F0;${bien(DEM)}}
#nvm>.dew-o{display:block;outline:none;overflow-y:auto;font-family:inherit;font-size:16px;line-height:1.5;color:var(--chu);text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text;scrollbar-width:none}#nvm>.dew-o::-webkit-scrollbar{display:none}#nvm>.dew-o:empty::before{content:attr(data-ph);color:var(--mo)}
#nvm>.dew-o.bl{min-height:46px;max-height:132px;padding:11px 13px}#nvm>.dew-o.dang{min-height:128px;line-height:1.6;padding-bottom:12px}#nvm>.dew-o b{font-weight:700}#nvm>.dew-o i{font-style:italic}#nvm>.dew-o u{text-decoration:underline}
#nvm>.dew-o font{color:var(--chu)}${Object.keys(C.colors).map(k => `#nvm>.dew-o font[color="${C.colors[k]}"]{color:var(--m-${k})}`).join('')}`;
    document.head.appendChild(kieuO);

    /** 'rgb(239, 68, 68)' hay '#ef4444' → 'red'; màu khác → ''. Nhận cả màu gốc lẫn màu đang hiện. */
    function tenMau(c) {
        const m = /^rgba?\((\d+), *(\d+), *(\d+)/.exec(c || ''), h = m ? '#' + m.slice(1, 4).map(v => Number(v).toString(16).padStart(2, '0')).join('') : String(c || '').toLowerCase();
        return Object.keys(C.colors).find(k => [C.colors[k].toLowerCase(), SANG[k], DEM[k]].indexOf(h) >= 0) || '';
    }
    /** Ruột ô viết → chữ kèm mã. Gom theo đoạn cùng kiểu nên mã luôn đóng mở đúng cặp. */
    function docO(goc) {
        const doan = [], cuoi = () => doan[doan.length - 1];
        const them = (t, s) => { const k = JSON.stringify(s); if (cuoi() && cuoi().k === k) cuoi().t += t; else doan.push({ t, s, k }); };
        (function di(n, cha) {
            n.childNodes.forEach(x => {
                if (x.nodeType === 3) them(x.nodeValue.replace(/\u00a0/g, ' '), cha);
                if (x.nodeType !== 1) return;
                if (x.tagName === 'BR') { them('\n', cha); return; }
                if (/^(DIV|P)$/.test(x.tagName) && cuoi() && !/\n$/.test(cuoi().t)) them('\n', cha);
                const c = x.style, mau = x.color || c.color;
                di(x, {
                    m: mau ? tenMau(mau) : cha.m, b: c.fontWeight ? /bold|[6-9]00/.test(c.fontWeight) : cha.b || /^(B|STRONG)$/.test(x.tagName),
                    i: c.fontStyle ? c.fontStyle === 'italic' : cha.i || /^(I|EM)$/.test(x.tagName), u: cha.u || x.tagName === 'U' || /underline/.test(c.textDecoration)
                });
            });
        })(goc, { m: '', b: false, i: false, u: false });
        return doan.map(({ t, s }) => t.replace(/^(\s*)([\s\S]*?)(\s*)$/, (x, dau, giua, sau) => {
            if (!giua) return x;
            ['u', 'i', 'b'].forEach(k => { if (s[k]) giua = `[${k}]${giua}[/${k}]`; });
            return dau + (s.m ? `[color=${s.m}]${giua}[/color]` : giua) + sau;
        })).join('').trim();
    }
    /** o = { slot, cls, ph, chu: chữ ban đầu, doi(): vừa gõ, chon(): con trỏ vừa đổi chỗ } */
    function oViet(o) {
        const x = document.createElement('div'), lenh = (ten, gt) => document.execCommand(ten, false, gt === undefined ? null : gt);
        x.className = 'dew-o ' + o.cls;
        x.slot = o.slot;
        x.contentEditable = 'true';
        Object.entries({ role: 'textbox', 'aria-multiline': 'true', 'aria-label': o.ph, 'data-ph': o.ph, spellcheck: 'false' }).forEach(([k, v]) => x.setAttribute(k, v));
        const dat = t => { x.innerHTML = doiMa(e(t), (m, h) => `<font color="${C.colors[m]}">${h}</font>`); };
        const trong = () => { const s = window.getSelection(); return !!s.rangeCount && x.contains(s.focusNode); };
        /** Đưa con trỏ vào ô; chưa ở trong ô thì đặt ở cuối. */
        function tro() {
            const co = trong(), s = window.getSelection();
            x.focus({ preventScroll: true });
            if (!co) { s.selectAllChildren(x); s.collapseToEnd(); }
        }
        function truoc() {          // chữ đứng trước con trỏ
            if (!trong()) return x.textContent;
            const s = window.getSelection(), r = document.createRange();
            r.selectNodeContents(x);
            r.setEnd(s.focusNode, s.focusOffset);
            const c = r.cloneContents();
            c.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
            return c.textContent;
        }
        const dang = () => ({ b: document.queryCommandState('bold'), i: document.queryCommandState('italic'), u: document.queryCommandState('underline'), mau: tenMau(document.queryCommandValue('foreColor')) });
        const chon = () => { if (trong()) o.chon(); };
        const xuongDong = ev => { ev.preventDefault(); if (!lenh('insertLineBreak')) lenh('insertText', '\n'); };
        x.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing) xuongDong(ev); });
        x.addEventListener('beforeinput', ev => { if (ev.inputType === 'insertParagraph') xuongDong(ev); });      // bàn phím Android không báo phím Enter
        x.addEventListener('paste', ev => { ev.preventDefault(); lenh('insertText', ev.clipboardData.getData('text/plain')); });      // dán: chỉ lấy chữ
        x.addEventListener('input', () => { if (!x.textContent && x.innerHTML) x.innerHTML = ''; o.doi(); });
        document.addEventListener('selectionchange', chon);
        dat(o.chu || '');
        N.el.host.appendChild(x);
        return {
            el: x, dat, tro, truoc, dang, chu: () => docO(x), rong: () => !x.textContent.trim(),
            chen: t => { tro(); lenh('insertText', t); },
            /** Thay n ký tự ngay trước con trỏ bằng chữ t. */
            thayLui(n, t) {
                tro();
                const s = window.getSelection(), nut = s.focusNode, cuoi = s.focusOffset;
                if (nut.nodeType === 3 && cuoi >= n) s.setBaseAndExtent(nut, cuoi - n, nut, cuoi); else while (n-- > 0) lenh('delete');
                lenh('insertText', t);
            },
            /** k: 'b' 'i' 'u' hoặc tên màu. Đang bật mà bấm lại là tắt. */
            kieu(k) {
                tro();
                lenh('styleWithCSS', false);
                if (C.colors[k]) lenh('foreColor', dang().mau === k ? '#000000' : C.colors[k]); else lenh({ b: 'bold', i: 'italic', u: 'underline' }[k]);
                o.chon();
            },
            /** Nói: chữ nghe được nằm ngay chỗ con trỏ, nghe tới đâu thay tới đó. */
            noi(nut) {
                const cho = document.createTextNode(''), s = window.getSelection();
                if (!nut.classList.contains('nghe')) {
                    tro();
                    const r = s.getRangeAt(0);
                    r.deleteContents();
                    r.insertNode(cho);
                }
                const cach = /\S$/.test(truoc()) ? ' ' : '';
                N.nghe(nut, { set value(t) { cho.nodeValue = cach + t; if (cho.isConnected) s.collapse(cho, cho.length); }, dispatchEvent: () => o.doi() });
            },
            bo: () => { document.removeEventListener('selectionchange', chon); x.remove(); }
        };
    }
    /** Bấm Gửi lúc máy còn đang nghe: thôi nghe, kẻo câu nói sau rơi mất mà micro vẫn đỏ. */
    const thoiNghe = L => { const m = L.$('.nghe[data-do="noi"]'); if (m) N.nghe(m); };
    const thanhKieu = d => `<div class="kc" role="toolbar" aria-label="Kiểu chữ">${[['b', 'B', 'Chữ đậm'], ['i', 'I', 'Chữ nghiêng'], ['u', 'U', 'Gạch chân'], null, ['red', 'A', 'Chữ đỏ'], ['yellow', 'A', 'Chữ vàng đậm'], ['blue', 'A', 'Chữ xanh dương'], ['green', 'A', 'Chữ xanh lá']]
        .map(m => { if (!m) return '<em></em>'; const [k, t, nhan] = m, on = d[k] || d.mau === k; return `<button type="button" class="${C.colors[k] ? 'mau m-' : ''}${k}${on ? ' on' : ''}" data-do="kieu" data-id="${k}" aria-label="${nhan}" aria-pressed="${!!on}">${t}</button>`; }).join('')}</div>`;
    /** Bấm các nút quanh ô viết mà bàn phím không sập, vùng chữ đang bôi không mất. */
    const giuBanPhim = L => L.el.addEventListener('mousedown', ev => { if (ev.target.closest('.giu')) ev.preventDefault(); });

    /* ---------- Số liệu ---------- */
    const bai = new Map();              // mã bài → bản mới nhất máy này biết; luc: lúc nhận
    const nhan = p => { p.luc = Date.now(); bai.set(p.id, p); return p; };
    /** Bấm gửi lại: câu báo lỗi của lần trước không còn đúng nữa. */
    const tatBao = () => N.el.querySelector('.toast').classList.remove('hien');
    const matMang = err => err instanceof SyntaxError || (err instanceof TypeError && /fetch|network|load/i.test(err.message));
    async function goi(lenh, du) {
        const r = await C.call(lenh, du);
        if (!r.success) throw new Error(r.message || 'Máy chủ không nhận, thử lại.');
        return r;
    }
    /** Đọc lại một bài → bài, hoặc null khi không còn xem được. Mất mạng thì ném lỗi. */
    async function docLai(id) {
        const r = await C.call('wall_post_get', { id });
        if (r.data) nhan(r.data); else bai.delete(id);
        ve();
        return r.data || null;
    }
    const tatBl = p => p.comments.reduce((ds, c) => ds.concat(c, c.replies), []);
    const timBl = (p, id) => tatBl(p).find(c => c.id === id);
    const duocViet = p => p.is_mine || !!p.my_tag;          // như dew_can_view_post(): quản trị xem được bài của người khác nhưng không bình luận được
    const laHinh = x => x.attachments.filter(a => a.is_image);
    const demTep = x => { const h = laHinh(x).length, t = x.attachments.length - h; return [h ? h + ' ảnh' : '', t ? t + ' tệp' : ''].filter(Boolean).join(', '); };

    /** Gửi một lần, không nhân đôi. moc: mã lớn nhất đã có trước khi gửi · tim(moc) → Promise<mã của mình vừa vào, 0 = chưa có>. */
    const ngoVuc = new Map();           // lần gửi chưa rõ kết quả → moc của nó
    async function guiChac(lenh, du, moc, tim) {
        const khoa = lenh + JSON.stringify(du);
        tatBao();
        if (ngoVuc.has(khoa)) {         // lần trước mất câu trả lời
            const id = await tim(ngoVuc.get(khoa));
            ngoVuc.delete(khoa);
            if (id) return id;
        }
        try { return (await goi(lenh, du)).id; } catch (err) {
            if (!matMang(err)) throw err;
            const id = await tim(moc).catch(() => null);
            if (id) return id;
            if (id === null) { ngoVuc.set(khoa, moc); throw new Error('Mất kết nối, chưa rõ đã gửi hay chưa. Chữ và ảnh còn nguyên. Có mạng thì bấm lại, máy xem đã có chưa rồi mới gửi.'); }
            throw err;
        }
    }

    /* ---------- Vẽ lại ----------
     * Màn đầu, màn tìm là màn live của khung. Màn Bài viết tự thay đúng khối vừa đổi (hàm ve của nó), để ô đang viết và ảnh đứng yên.
     * Đang đặt tay trên màn hình thì đợi nhấc tay, kẻo nút dưới tay bị thay mất. */
    let tay = false, choVe = false;
    N.el.addEventListener('pointerdown', () => { tay = true; });
    ['pointerup', 'pointercancel'].forEach(k => window.addEventListener(k, () => setTimeout(() => { tay = false; if (choVe) ve(); }, 90), true));
    function ve() {
        choVe = tay;
        if (tay) return;
        N.refresh();
        N.layers.forEach(L => { if (L.o.ve) L.o.ve(L); });
    }
    /** Cho khung k gồm đúng các khối ds = [[khóa, html]]: khối nào y như cũ thì để yên. */
    const khuon = document.createElement('template');
    function thay(k, ds) {
        const cu = new Map([...k.children].map(x => [x.khoa, x]));
        let sau = k.firstElementChild;
        ds.forEach(([khoa, html]) => {
            let x = cu.get(khoa);
            cu.delete(khoa);
            if (x && x.ruot === html) {
                if (x === sau) { sau = x.nextElementSibling; return; }
            } else {
                if (x) { if (x === sau) sau = x.nextElementSibling; x.remove(); }
                khuon.innerHTML = html;
                x = khuon.content.firstElementChild;
                x.khoa = khoa; x.ruot = html;
            }
            k.insertBefore(x, sau);
        });
        cu.forEach(x => x.remove());
    }

    /* ---------- Ảnh gửi sau khi bài, bình luận đã vào ---------- */
    const hang = {}, lanDau = new Set();        // lanDau: tên những tệp vừa xếp, chưa gửi lần nào
    ['post', 'comment'].forEach(loai => {
        hang[loai] = P.anhCho({ man: 'thao-luan-anh-' + loai, nguoi: TOI.id, ten: 'Ảnh', gui: (id, f) => guiTep(loai, id, f) });
        hang[loai].nghe.add(() => ve());
    });
    const guiHang = loai => { const x = hang[loai].gui(); tatBao(); ve(); return x.then(ve); };
    /** Bình luận ghi kèm mã bài ở chỗ tên, để lần sau mở máy còn biết đọc lại bài nào. */
    async function guiTep(loai, id, f) {
        const pid = loai === 'post' ? id : Number(hang.comment.ds(id)[0].ten), noi = p => p && (loai === 'post' ? p : timBl(p, id));
        if (!lanDau.delete(f.name)) {           // từng gửi mà mất câu trả lời, hoặc tệp của lần mở trước: máy chủ có rồi thì thôi
            const x = noi(await docLai(pid));
            if (!x || x.attachments.some(a => a.name === f.name)) return { ok: true };
        }
        const fd = new FormData();
        fd.append('owner_type', loai);
        fd.append('owner_id', id);
        fd.append('files[]', f, f.name);
        const r = await C.call('wall_upload_add', fd, true);
        if (!r.saved || !r.saved.length) return { ok: false, message: (r.errors || []).join(' ') };
        const x = noi(bai.get(pid));
        if (x) x.attachments = x.attachments.concat(r.saved);
        return { ok: true };
    }
    /** Ảnh mang tên theo giờ gửi nên không tấm nào trùng tên: nhìn tên là biết máy chủ đã nhận chưa. Tệp khác giữ tên gốc. */
    let soTep = 0;
    function datTen(f, daCo) {
        const d = new Date(), duoi = (/\.[a-z0-9]{1,8}$/i.exec(f.name) || [''])[0], anh = /^image\//.test(f.type);
        const luc = N.ymd(d).replace(/-/g, '') + '-' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(N.hai).join('') + '-' + (++soTep);
        const ten = f.name.slice(0, f.name.length - duoi.length).slice(0, 180);
        return new File([f], (anh ? 'anh-' + luc : daCo.has(ten + duoi) ? `${ten}-${luc}` : ten) + duoi, { type: f.type });
    }
    function xepTep(loai, id, pid, tep, daCo) {
        const ds = tep.map(f => datTen(f, new Set((daCo || []).map(a => a.name))));
        ds.forEach(f => lanDau.add(f.name));
        hang[loai].xep(id, String(pid), ds);
        if (ds.length) guiHang(loai);
    }
    /** Dải báo: ảnh của bài / bình luận này đang gửi, hoặc chưa gửi được. */
    function daiAnh(loai, id, cls) {
        const ds = hang[loai].ds(id), loi = ds.find(a => a.loi), ten = ds.every(a => /^image\//.test(a.f.type)) ? 'ảnh' : 'tệp';
        if (!ds.length) return '';
        if (!loi) return `<div class="hongbox gui ${cls || ''}"><i class="quay"></i><b>Đang gửi ${ds.length} ${ten}…</b></div>`;
        const mang = loi.loi === 'Mất kết nối';
        return `<div class="hongbox ${cls || ''}">${ic('warn', 22)}<span class="mt"><b>${ds.length} ${ten} chưa gửi được${mang ? ' vì mất mạng' : ''}</b><small>${mang ? '' : e(loi.loi) + '. '}${loai === 'post' ? 'Bài đã đăng' : 'Bình luận đã gửi'}, ${ten} còn trong máy này.</small>`
            + `<span class="haim">${mini('Gửi lại', 'xoay', { do: 'guilai', id: loai })}<button type="button" class="mini nhat" data-do="botep" data-id="${loai}.${id}">Bỏ ${ten}</button></span></span></div>`;
    }
    /** Ở màn đầu: ảnh trong bình luận chưa gửi được, mỗi bài một dòng, chạm là tới bài. */
    function nhacAnh() {
        const dem = new Map();
        hang.comment.ds().filter(a => a.loi).forEach(a => dem.set(a.ten, (dem.get(a.ten) || 0) + 1));
        return dem.size ? sec('', [...dem].map(([pid, n]) => {
            const p = bai.get(Number(pid)), t = p && boMa(p.content);
            return line(`${n} ảnh trong bình luận chưa gửi được`, t ? `Bài “${e(rutGon(t, 50))}”` : '', goIc, { i: 'warn', ic: 'var(--dochu)', do: 'toianh', id: pid });
        }).join('')) : '';
    }
    async function boTep(loai, id) {
        const ds = hang[loai].ds(id), pid = loai === 'post' ? id : Number(ds[0].ten), p = bai.get(pid), x = p && (loai === 'post' ? p : timBl(p, id));
        const trong = !!x && !x.content && !x.attachments.length, vat = loai === 'post' ? 'Bài' : 'Bình luận';          // không chữ, không ảnh: để lại chỉ là một ô trống
        const ok = await N.ask({
            title: `Bỏ ${ds.length} ảnh chưa gửi?`, text: trong ? `${vat} này không có chữ nên máy xóa luôn.` : `Ảnh mất khỏi máy này. ${vat} đã gửi không đổi.`, ok: 'Bỏ ảnh', kind: 'dan', icon: 'bin',
            run: async () => { if (trong) await goi(loai === 'post' ? 'wall_post_delete' : 'wall_comment_delete', { id }); }
        });
        if (!ok) return;
        hang[loai].bo(id);
        if (trong && loai === 'post') { matBai(id); return; }
        await docLai(pid).catch(() => {});
        ve();
    }

    /* =================================================================
     *  MẢNH CHUNG
     * ================================================================= */
    const av = (u, nho) => {
        const mau = ['', 'b', 'c', 't'][u.id % 4], cls = `av ${mau} ${nho || ''}`;
        return u.avatar ? `<img class="${cls}" src="${e(u.avatar)}" alt="" data-chu="${e(u.fullname)}">` : `<span class="${cls}" aria-hidden="true">${e((u.fullname.trim().split(/\s+/).pop() || '?').charAt(0).toUpperCase())}</span>`;
    };
    N.el.addEventListener('error', ev => {      // ảnh đại diện không còn tệp: về chữ cái đầu của tên
        const x = ev.target;
        if (x.dataset && x.dataset.chu !== undefined) x.replaceWith(Object.assign(document.createElement('span'), { className: x.className, textContent: (x.dataset.chu.trim().split(/\s+/).pop() || '?').charAt(0).toUpperCase() }));
    }, true);
    const nutGoc = (i, viec, id, nhanNut) => `<button type="button" class="goc" data-do="${viec}" data-id="${id}" aria-label="${nhanNut}">${ic(i, 20)}</button>`;
    const nut = (i, t, viec, id) => `<button type="button" class="cx" data-do="${viec}" data-id="${id}">${ic(i, 19)}${t}</button>`;
    const cuaToi = x => (x.reactions.find(r => r.mine) || { emoji: '' }).emoji;
    /** Nút Thích hiện đúng hình cảm xúc bạn đã thả. */
    const nutThich = (x, viec, id) => { const m = cuaToi(x); return `<button type="button" class="cx${m ? ' on' : ''}" data-do="${viec}" data-id="${id}" aria-pressed="${!!m}">${m ? `<i>${e(m)}</i>` : ic('thich', 19)}Thích</button>`; };
    const camXuc = (x, viec, id) => (x.reactions.length ? `<div class="cxs">${x.reactions.map(r => `<button type="button" class="cxc${r.mine ? ' on' : ''}" data-do="${viec}" data-id="${id}" aria-label="${e(r.emoji)} ${r.count} người"><i>${e(r.emoji)}</i>${r.count}</button>`).join('')}</div>` : '');
    const hinh = a => `<img src="${e(a.file_url)}" alt="" loading="lazy">`;
    /** Cụm ảnh của bài: 1 ảnh to · 2 ảnh chia đôi · từ 3 ảnh: một to, hai nhỏ, còn dư thì ghi +N. */
    function cumAnh(p, lon) {
        const ds = laHinh(p), hien = ds.slice(0, 3);
        return ds.length ? `<div class="ha m${hien.length}${lon ? ' lon' : ''}">${hien.map((a, i) => `<button type="button" data-do="anh" data-id="${p.id}.${i}" aria-label="Xem ảnh ${i + 1}">${hinh(a)}${i === 2 && ds.length > 3 ? `<em>+${ds.length - 3}</em>` : ''}</button>`).join('')}</div>` : '';
    }
    const tepRoi = x => x.attachments.filter(a => !a.is_image).map(a => `<a class="tepd" data-do="_tep" href="${e(a.file_url)}" target="_blank" rel="noopener">${ic('clip', 19)}<span>${e(a.name || 'Tệp đính kèm')}</span></a>`).join('');
    /** Ai xem được bài. gon: bản ngắn trên tường. */
    function aiXem(p, gon) {
        const khac = p.tags.filter(t => t.user_id !== TOI.id).map(t => e(t.fullname)), ds = (p.my_tag ? ['bạn'] : []).concat(khac);
        if (!ds.length) return p.is_mine ? 'chỉ mình bạn thấy' : 'chỉ người đăng thấy';
        return 'gắn thẻ ' + (!gon || ds.length === 1 ? ds.join(', ') : p.my_tag ? `bạn và ${khac.length} người` : `${khac.length} người`);
    }
    const dauBai = (p, gon) => `<div class="dbai">${av(p.user)}<span class="mt"><b>${e(p.user.fullname)}</b><small>${gio(p.created_at)} · ${aiXem(p, gon)}</small></span>${gon ? nutGoc('dots', 'bacham', p.id, 'Việc khác với bài này') : ''}</div>`;
    const soBl = p => 'Bình luận' + (p.comment_count ? ' ' + p.comment_count : '');
    const daGui = x => (x.attachments.length ? 'Đã gửi ' + demTep(x) : 'Ảnh chưa tới');
    /** Thẻ bài ở tường: chạm vào chữ là mở riêng bài; dưới cùng là bình luận mới nhất. cho: bài gắn thẻ bạn mà chưa nằm trên tường. */
    function theBai(p, cho) {
        const m = tatBl(p).reduce((a, c) => (a && a.id > c.id ? a : c), null), h = m && laHinh(m)[0];
        return `<section class="sec bai" data-do="mo" data-id="${p.id}">${dauBai(p, true)}${p.content ? `<div class="chu">${chuBai(p.content)}</div>` : ''}${cumAnh(p)}${tepRoi(p)}${daiAnh('post', p.id)}${camXuc(p, 'bacham', p.id)}`
            + (cho ? `<div class="vs cho">${mini('Gắn vào tường', 'ghim', { do: 'ghim', id: p.id })}${mini(soBl(p), 'chat', { do: 'viet', id: p.id })}</div>` : `<div class="vs">${nutThich(p, 'thich', p.id)}${nut('chat', soBl(p), 'viet', p.id)}${nut('share', 'Chia sẻ', 'chiase', p.id)}</div>`)
            + (m ? `<div class="moinhat" data-do="cuoi" data-id="${p.id}">${av(m.user, 'nho')}<span class="mt"><b>${e(m.user.fullname)}</b> <small>${gio(m.created_at)}</small><p>${m.content ? e(boMa(m.content)) : daGui(m)}</p></span>${h ? `<span class="anhnho">${hinh(h)}</span>` : ''}</div>` : '') + '</section>';
    }
    const vietDo = o => [o.chu ? `“${e(rutGon(boMa(o.chu), 60))}”` : '', o.anh ? o.anh + ' ảnh, tệp' : ''].filter(Boolean).join(' · ');

    /* ---------- Việc với một bài ---------- */
    /** Thả, đổi hoặc gỡ cảm xúc (thả lại đúng hình đang có là gỡ). loai: 'post' | 'comment'. */
    async function tha(loai, id, pid, em) {
        const x = () => { const p = bai.get(pid); return p && (loai === 'post' ? p : timBl(p, id)); }, muon = cuaToi(x()) === em ? '' : em;
        let r;
        try { r = await goi('wall_react', { target_type: loai, target_id: id, emoji: em }); } catch (err) {
            if (!matMang(err)) throw err;
            await docLai(pid);          // mất câu trả lời: đọc lại, đã đúng ý thì thôi
            if (!x() || cuaToi(x()) !== muon) throw err;
            return;
        }
        if (x()) x().reactions = r.reactions;
        ve();
    }
    const thich = (loai, id, pid) => { const p = bai.get(pid), x = loai === 'post' ? p : timBl(p, id); return tha(loai, id, pid, cuaToi(x) || C.emojis[0]); };
    async function ghim(id) {
        const muon = !bai.get(id).my_tag.pinned;
        for (let i = 0; i < 2 && (await goi('wall_pin_toggle', { post_id: id })).pinned !== muon; i++);          // máy khác vừa đổi trước: lần đầu thành ngược ý, làm lại lần nữa
        await docLai(id).catch(() => { const p = bai.get(id); if (p && p.my_tag) p.my_tag.pinned = muon; });
        await taiLai();
        N.motCham();
        N.toast(muon ? 'Đã gắn vào tường của bạn.' : 'Đã gỡ khỏi tường. Bài vẫn còn ở mục Gắn thẻ bạn.');
    }
    async function chep(t) {
        try { await navigator.clipboard.writeText(t); } catch (err) {           // trang mở bằng http, hoặc máy không cho
            const o = Object.assign(document.createElement('textarea'), { value: t, readOnly: true });
            o.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
            document.body.appendChild(o);
            o.select();
            const ok = document.execCommand('copy');
            o.remove();
            if (!ok) throw new Error('Máy không cho chép. Giữ ngón tay lên chữ để chọn rồi chép.');
        }
        N.toast('Đã chép nội dung.');
    }
    function chiaSeBai(id) {
        const p = bai.get(id), co = new Map(p.tags.map(t => [t.user_id, { ten: t.fullname, phu: 'Đã được gắn thẻ' }]));
        if (!p.is_mine) co.set(p.user.id, { ten: p.user.fullname, phu: 'Người đăng bài' });
        chonNguoi({
            title: 'Chia sẻ bài viết', dau: '<p class="hint">Người được chọn nhận thông báo, vào xem và bình luận được bài này.</p>', co, can: true, nut: n => (n ? `Chia sẻ cho ${n} người` : 'Chọn người để chia sẻ'), i: 'gui',
            xong: async ids => { const r = await goi('wall_share_add', { post_id: id, user_ids: ids }); await docLai(id).catch(() => {}); return r.message; }
        });
    }
    /** Bài không còn: đóng mọi lớp đang mở bài đó, lấy lại danh sách. Mở từ chuông thì về tường. */
    function matBai(id) {
        bai.delete(id);
        hang.post.bo(id);
        const L = N.layers.find(x => x.o.baiId === id);
        if (L && L === N.layers[0]) { N.di(MAN, true); return; }
        if (L) L.close();
        ve();
        taiLai().catch(() => {});
    }
    function xoaBai(id) {
        const p = bai.get(id), mat = [demTep(p), p.comment_count ? p.comment_count + ' bình luận' : ''].filter(Boolean).map(t => `<b>${t}</b>`).join(' và ');
        N.ask({
            title: 'Xóa bài viết này?', text: `${mat ? `Mất luôn ${mat}, không` : 'Không'} lấy lại được.${p.tags.length ? ` ${p.tags.map(t => (t.user_id === TOI.id ? 'Bạn' : e(t.fullname))).join(', ')} cũng không xem được nữa.` : ''}`, ok: 'Xóa bài', kind: 'dan', icon: 'bin',
            run: async () => { try { await goi('wall_post_delete', { id }); } catch (err) { if (await docLai(id)) throw err; } }          // đọc lại không còn: lần trước xóa được rồi, chỉ mất câu trả lời
        }).then(ok => { if (ok) { matBai(id); N.toast('Đã xóa bài viết.'); } });
    }
    const hangTha = x => `<div class="em">${C.emojis.map(em => `<button type="button"${em === cuaToi(x) ? ' class="on"' : ''} data-do="tha" data-id="${em}" aria-label="${em}" aria-pressed="${em === cuaToi(x)}">${em}</button>`).join('')}</div>`
        + x.reactions.map(r => `<div class="ait"><i>${e(r.emoji)}</i><span>${r.users.map(e).join(', ')}</span></div>`).join('');
    const dongDo = (t, s, viec) => line(`<span class="dt">${t}</span>`, s, goIc, { i: 'bin', ic: 'var(--dochu)', do: viec });
    function baCham(id) {
        const p = bai.get(id), phut = p && p.can_edit ? conPhut(p.edit_seconds_left, p.luc) : 0;
        if (!p) return;
        const roi = viec => (x, L) => { L.close(); return viec(id); };
        N.sheet({
            title: p.is_mine ? 'Bài của bạn' : 'Bài của ' + p.user.fullname,
            body: () => hangTha(p) + (phut > 0 ? line('Sửa bài', `Còn ${phut} phút để sửa`, goIc, { i: 'pen', do: 'sua' }) : '')
                + (MOT_BAI ? '' : line('Chia sẻ cho người khác', p.tags.length ? 'Đang ' + aiXem(p) : 'Chưa gắn thẻ ai', goIc, { i: 'share', do: 'chiase' }))
                + (boMa(p.content) ? line('Chép nội dung', '', goIc, { i: 'chep', do: 'chep' }) : '')
                + (!p.my_tag || MOT_BAI ? '' : p.my_tag.pinned ? line('Gỡ khỏi tường', 'Bài vẫn còn ở mục Gắn thẻ bạn', goIc, { i: 'ghim', do: 'ghim' }) : line('Gắn vào tường của bạn', 'Lần sau mở Thảo luận là thấy', goIc, { i: 'ghim', do: 'ghim' }))
                + (p.can_delete ? dongDo('Xóa bài', 'Mất luôn ảnh và bình luận', 'xoa') : ''),
            foot: () => btn('Đóng', 'out', '', '_dong'),
            on: {
                tha: (em, L) => tha('post', id, id, em).then(() => L.close()), chiase: roi(chiaSeBai), xoa: roi(xoaBai), sua: roi(x => { moSoan({ sua: x }); }),
                chep: (x, L) => { L.close(); return chep(boMa(p.content)); },
                ghim: (x, L) => ghim(id).then(() => L.close())
            }
        });
    }

    /* ---------- Xem ảnh, gửi ảnh qua chat ---------- */
    /** x: bài hoặc bình luận chứa ảnh · cua: "bài của bạn" */
    function xemAnh(x, i, cua) {
        const ds = laHinh(x);
        N.viewer({
            title: 'Xem ảnh', ds: ds.map(a => ({ src: a.file_url })), i, xoay: true,
            nut: [{ t: 'Lưu ảnh', i: 'tai', run: (L, v) => { Object.assign(document.createElement('a'), { href: v.src, download: ds[v.i].name || 'anh.jpg' }).click(); N.toast('Ảnh nằm trong mục Tải xuống của điện thoại.'); } }]
                .concat(MOT_BAI ? [] : { t: 'Gửi chat', i: 'chat', run: (L, v) => { guiChat(ds[v.i], `Ảnh ${v.i + 1} trong ${cua}`); } })
        });
    }
    const cuaAi = (vat, u) => `${vat} của ${u.id === TOI.id ? 'bạn' : e(u.fullname)}`;
    const guiChat = (a, moTa) => chonNguoi({
        title: 'Gửi ảnh qua chat', dau: `<section class="sec nl" style="border-bottom:1px solid var(--vien)"><span class="anhnho">${hinh(a)}</span><span class="mt"><b>${moTa}</b><small>Người nhận thấy ảnh này như một tin nhắn</small></span></section>`,
        can: true, nut: n => (n ? `Gửi cho ${n} người` : 'Chọn người để gửi'), i: 'gui',
        xong: ids => goi('wall_share_to_chat', { attachment_id: a.id, user_ids: ids }).then(r => r.message, err => { throw matMang(err) ? new Error('Mất kết nối, chưa rõ ảnh đã gửi hay chưa. Mở Chat xem trước khi bấm lại.') : err; })
    });

    /** Chọn nhiều người, tìm ở máy chủ (mỗi lần tối đa 10 người). da: Map mã → tên đang chọn sẵn · co: Map mã → { ten, phu } người đã có, không bấm được ·
     *  can: phải chọn ít nhất một · nut(số) chữ trên nút · xong([mã], Map) → câu báo, hoặc Promise */
    function chonNguoi(o) {
        const chon = new Map(o.da || []), co = o.co || new Map(), dau = [...chon.keys()].sort().join();
        let ds = null, san10 = [], kw = '', hong = false, lan = 0;
        const dong = u => {
            const san = co.get(u.id), on = !!san || chon.has(u.id);
            return `<button type="button" class="nl${san ? ' daco' : ''}" role="checkbox" aria-checked="${on}" data-do="nguoi" data-id="${u.id}"${san ? ' disabled' : ''}><span class="tick${on ? ' on' : ''}">${ic('ok', 16)}</span>${av(u, 'nho')}<span class="mt"><b>${e(u.fullname)}</b>${san ? `<small>${san.phu}</small>` : ''}</span></button>`;
        };
        const tim = () => {
            const n = ++lan;
            hong = false;
            C.call('search_users', { keyword: kw }).then(r => {
                if (n !== lan) return;
                ds = r.data || [];
                if (!kw) san10 = ds;
                // Máy chủ chỉ tìm theo tên thật; tên đang hiện có khi là tên gợi nhớ bạn đặt, nên dò thêm trong 10 người đã có
                else ds = ds.concat(san10.filter(u => N.norm(u.fullname).includes(N.norm(kw)) && !ds.some(m => m.id === u.id)));
                L.refresh();
            }, err => { if (n === lan) { hong = true; L.refresh(); N.fail(err); } });
        };
        const L = N.open({
            title: o.title, x: true,
            search: { ph: 'Tìm người…', wait: 260, input: v => { kw = v; tim(); } },
            dirty: () => [...chon.keys()].sort().join() !== dau && { title: 'Bỏ những người vừa chọn?', text: '', ok: 'Bỏ', cancel: 'Chọn tiếp' },
            body: () => {
                if (hong) return (o.dau || '') + chuaTai('Chưa tìm được người');
                if (!ds) return (o.dau || '') + loading();
                const san = kw ? [] : [...chon].map(([id, fullname]) => ({ id, fullname })), hien = san.concat(ds.filter(u => kw || !chon.has(u.id)).sort((a, b) => co.has(a.id) - co.has(b.id)));
                return (o.dau || '') + (hien.length ? sec('', hien.map(dong).join('')) : empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn, hoặc gõ đủ dấu tên “${e(kw)}”.`))
                    + (ds.length >= 10 ? `<p class="hint">${kw ? 'Mới hiện 10 người khớp đầu tiên, gõ thêm để tìm đúng người.' : 'Mới hiện 10 người đầu. Gõ tên để tìm người khác.'}</p>` : '');
            },
            foot: () => foot(btn(o.nut(chon.size), 'pri', o.i, { do: 'xong', off: o.can && !chon.size })),
            on: {
                nguoi: id => { const u = Number(id); if (!chon.delete(u)) chon.set(u, ds.find(m => m.id === u).fullname); L.refresh(); },
                lai: () => { ds = null; L.refresh(); tim(); },
                xong: () => Promise.resolve(o.xong([...chon.keys()], chon)).then(cau => { L.close(); if (cau) N.toast(cau); })
            }
        });
        tim();
    }

    /* =================================================================
     *  MÀN ĐẦU: TƯỜNG CỦA BẠN · GẮN THẺ BẠN
     *  Danh sách lấy từ máy chủ theo từng trang.
     * ================================================================= */
    const LENH = { tuong: 'wall_post_list', the: 'wall_tagged_list' };
    const ds = { tuong: { ids: C.boot.feed.rows.map(p => nhan(p).id), tong: C.boot.feed.total, trang: 1, lan: 0 }, the: { ids: null, tong: 0, trang: 1, lan: 0 } };
    let tab = 'tuong';
    async function tai(k, trang) {
        const d = ds[k], n = ++d.lan;
        d.hong = false;
        try {
            let r = await goi(LENH[k], { page: trang });
            if (!r.rows.length && r.total) r = await goi(LENH[k], { page: Math.ceil(r.total / r.per_page) });          // trang cuối vừa hết bài
            if (n === d.lan) Object.assign(d, { ids: r.rows.map(p => nhan(p).id), tong: r.total, trang: r.page });
        } catch (err) { if (n === d.lan) d.hong = true; ve(); throw err; }
        ve();
    }
    const taiLai = () => (MO ? Promise.resolve() : Promise.all(['tuong', 'the'].map(k => tai(k, ds[k].trang))));
    const lenDau = () => { N.layers[0].$('main').scrollTop = 0; };

    const viecThe = {
        _tep: () => {},         // tệp mở bằng chính liên kết của nó, đừng mở bài
        mo: id => { moBai(Number(id)); }, cuoi: id => { moBai(Number(id), { cuoi: true }); }, viet: id => { moBai(Number(id), { viet: true }); },
        bacham: id => baCham(Number(id)), thich: id => thich('post', Number(id), Number(id)), chiase: id => chiaSeBai(Number(id)), ghim: id => ghim(Number(id)),
        anh: s => { const [id, i] = s.split('.').map(Number), p = bai.get(id); xemAnh(p, i, cuaAi('bài', p.user)); },
        chude: t => { moTim({ chu: `#${t} ` }); },
        guilai: loai => { guiHang(loai); }, botep: s => { const [loai, id] = s.split('.'); return boTep(loai, Number(id)); }
    };
    const manDau = {
        title: 'Thảo luận', cls: 'tuong', live: true,
        search: { ph: 'Tìm bài viết, #chủ đề…', go: 'tim' },
        body: () => {
            const d = ds[tab], hien = (d.ids || []).filter(id => bai.has(id)).map(id => theBai(bai.get(id), tab === 'the')).join(''), n = ds.the.tong;
            const dau = `<div class="qk hai">${[['tuong', 'Tường của bạn'], ['the', `Gắn thẻ bạn${n ? ` <i>${n}</i>` : ''}`]].map(([k, t]) => `<button type="button"${k === tab ? ' class="on" aria-pressed="true"' : ''} data-do="tab" data-id="${k}">${t}</button>`).join('')}</div>`
                + nhacAnh() + (nhap && tab === 'tuong' ? sec('', line('Bài chưa đăng', vietDo(nhap), goIc, { i: 'pen', ic: 'var(--cam)', do: 'dang' })) : '');
            if (hien) return dau + (tab === 'the' ? '<p class="hint">Bài có gắn thẻ bạn mà chưa nằm trên tường.</p>' : '') + hien + paging({ page: d.trang }, new Array(d.tong), MOI_TRANG).html;
            if (d.hong) return dau + chuaTai('Chưa tải được bài');
            if (!d.ids) return dau + loading();
            if (tab === 'the') return dau + empty('user', 'Không có bài nào chờ bạn', 'Ai gắn thẻ bạn trong một bài thì bài đó hiện ở đây, tới khi bạn gắn nó vào tường.');
            return dau + empty('chat', 'Chưa có bài nào trên tường của bạn', 'Bài bạn đăng và bài bạn đã gắn vào tường sẽ hiện ở đây.')
                + (n ? sec('', line(n + ' bài có gắn thẻ bạn', 'Mở ra xem, thích thì gắn vào tường', goIc, { i: 'user', do: 'tab', id: 'the' })) : '');
        },
        foot: () => foot(btn('Chụp', 'out', 'cam', 'chup') + btn('Đăng bài', 'pri', 'pen', 'dang')),
        on: Object.assign({}, viecThe, {
            tab: k => { const trang = k === tab ? 1 : ds[k].trang; tab = k; N.layers[0].refresh(); lenDau(); tai(k, trang).catch(N.fail); },
            _trang: n => tai(tab, ds[tab].trang + Number(n)).then(lenDau),
            lai: () => tai(tab, ds[tab].trang),
            tim: id => { moTim({ noi: id === 'noi' }); },
            dang: () => { moSoan({}); },
            toianh: async id => {
                const pid = Number(id);
                if (bai.has(pid) || await docLai(pid)) { moBai(pid, { cuoi: true }); return; }
                hang.comment.ds().filter(a => a.ten === id).forEach(a => hang.comment.bo(a.id));
                throw new Error('Bài này không xem được nữa, máy bỏ luôn ảnh đang chờ gửi.');
            },
            chup: () => N.takeFiles({ chup: true }, tep => { moSoan({ tep }); })
        })
    };

    /* =================================================================
     *  TÌM BÀI
     *  Một ô tìm cho cả #chủ đề và chữ trong bài: "#thumau vải" = bài của chủ đề thumau có chữ "vải".
     * ================================================================= */
    function theNho(p, tim) {
        const h = laHinh(p)[0], duoi = [p.reactions.map(r => `${e(r.emoji)} ${r.count}`).join('  '), p.comment_count ? p.comment_count + ' bình luận' : ''].filter(Boolean).join(' · ');
        return `<section class="sec bai nho" data-do="mo" data-id="${p.id}"><div class="dbai">${av(p.user, 'nho')}<span class="mt"><b>${e(p.user.fullname)}</b> <small>${gio(p.created_at)}</small></span></div>`
            + `<div class="chuanh">${p.content ? `<div class="chu">${chuBai(p.content, tim)}</div>` : ''}${h ? `<span class="anhnho">${hinh(h)}</span>` : ''}</div>${duoi ? `<small class="duoi">${duoi}</small>` : ''}</section>`;
    }
    function moTim(o) {
        let kw = (o.chu || '').trim(), kq = null, hong = false, lan = 0, chuDe = null;          // kq: { ids, tong, trang }
        const nutDe = () => `<div class="tgs">${chuDe.map(t => `<button type="button" data-do="goi" data-id="${e(t)}">#${e(t)}</button>`).join('')}</div>`;
        const tim = async trang => {
            const n = ++lan, q = C.parseSearch(kw), dangGo = !kw || (q.hashtag && !q.keyword);          // chưa gõ gì, hoặc đang gõ dở tên chủ đề: gợi ý chủ đề
            hong = false;
            if (!kw) kq = null;
            L.refresh();
            try {
                const [de, r] = await Promise.all([dangGo ? C.call('wall_hashtag_suggest', { keyword: q.hashtag }) : { data: [] }, kw ? goi('wall_post_list', { page: trang, hashtag: q.hashtag, keyword: q.keyword }) : null]);
                if (n !== lan) return;
                chuDe = (de.data || []).filter(t => t !== q.hashtag);
                kq = r && { ids: r.rows.map(p => nhan(p).id), tong: r.total, trang: r.page };
            } catch (err) { if (n !== lan) return; hong = true; N.fail(err); }
            L.refresh();
        };
        const L = N.open({
            title: 'Tìm bài', live: true,
            search: { ph: 'Tìm bài viết, #chủ đề…', value: o.chu, focus: !kw, noi: o.noi, wait: 300, input: v => { if (v !== kw) { kw = v; tim(1); } } },
            body: () => {
                if (hong) return chuaTai('Chưa tìm được');
                const q = C.parseSearch(kw), l = { page: kq ? kq.trang : 1 };
                if (!kw) {
                    return !chuDe ? loading() : (chuDe.length ? sec('Chủ đề hay dùng', nutDe()) : '')
                        + '<p class="hint">Bấm một chủ đề để xem các bài của chủ đề đó. Muốn tìm tiếp trong chủ đề thì gõ thêm chữ phía sau, ví dụ <b>#thumau vải</b>.</p>';
                }
                if (!kq) return loading('Đang tìm…');
                const goc = [q.hashtag ? 'Chủ đề #' + e(q.hashtag) : '', q.keyword ? `${q.hashtag ? 'có' : 'Có'} chữ “${e(q.keyword)}”` : ''].filter(Boolean).join(', ');
                return (chuDe && chuDe.length ? sec('Chủ đề', nutDe()) : '')
                    + (kq.tong ? `<div class="gt"><h2>${kq.tong} bài</h2><small>${goc}</small></div>` + kq.ids.filter(id => bai.has(id)).map(id => theNho(bai.get(id), q.keyword)).join('') + paging(l, new Array(kq.tong), MOI_TRANG).html
                        + '<p class="hint">Tìm trong nội dung bài trên tường của bạn, chưa tìm trong bình luận.</p>'
                        : chuDe && chuDe.length ? `<p class="hint">Chưa có chủ đề tên #${e(q.hashtag)}. Bấm chủ đề muốn xem ở trên.</p>`
                            : empty('find', 'Không có bài nào', `${goc}. Thử gõ ít chữ hơn, hoặc gõ không dấu.`));
            },
            on: Object.assign({}, viecThe, {
                goi: t => { const x = L.$('[data-f="_tim"]'); x.value = `#${t} `; x.dispatchEvent(new Event('input', { bubbles: true })); L.$('main').scrollTop = 0; },
                chude: t => L.o.on.goi(t),
                _trang: n => tim(kq.trang + Number(n)).then(() => { L.$('main').scrollTop = 0; }),
                lai: () => tim(kq ? kq.trang : 1)
            })
        });
        tim(1);
    }

    /* =================================================================
     *  BÀI VIẾT
     * ================================================================= */
    let soO = 0;        // mỗi màn Bài viết một ô viết, tên slot không được trùng
    const chanViet = slot => `<div data-p="dtl"></div><div class="kem" data-p="kem"></div><div class="vb"><slot name="${slot}"></slot></div><div class="giu" data-p="kc"></div>`
        + `<div class="vn giu"><button type="button" class="vo" data-do="tep" aria-label="Chọn ảnh, tệp">${ic('clip', 21)}</button><button type="button" class="vo dai" data-do="chup">${ic('cam', 20)}Chụp</button><button type="button" class="vo" data-do="chu" aria-label="Kiểu chữ">${ic('chu', 21)}</button>`
        + `${N.nghe ? `<button type="button" class="vo xanh" data-do="noi" aria-label="Nói để viết">${ic('mic', 21)}</button>` : ''}<button type="button" class="vg" data-do="gui" disabled>${ic('gui', 19)}Gửi</button></div>`;

    /** Một bình luận, các câu trả lời nằm trong thẻ của nó. */
    function ruotBl(p, c, laCon) {
        const h = laHinh(c);
        return `${av(c.user, laCon ? 'nho' : '')}<div class="bn"><div class="ten"><b>${e(c.user.fullname)}</b><small>${gio(c.created_at)}</small></div>${c.content ? `<div class="chu">${chuBai(c.content)}</div>` : ''}`
            + (h.length ? `<div class="hbl">${h.map((a, i) => `<button type="button" data-do="anhbl" data-id="${c.id}.${i}" aria-label="Xem ảnh ${i + 1}">${hinh(a)}</button>`).join('')}</div>` : '') + tepRoi(c) + daiAnh('comment', c.id)
            + (!c.content && !c.attachments.length && !hang.comment.ds(c.id).length ? '<p class="hint">Ảnh chưa tới.</p>' : '') + camXuc(c, 'bachambl', c.id)
            + `<div class="bh">${nutThich(c, 'thichbl', c.id)}${laCon || !duocViet(p) ? '' : nut('traloi', 'Trả lời', 'traloi', c.id)}${nutGoc('ngang', 'bachambl', c.id, 'Việc khác với bình luận này')}</div>`
            + `${(c.replies || []).map(r => `<div class="con">${ruotBl(p, r, true)}</div>`).join('')}</div>`;
    }
    function veBai(L, id) {
        const p = bai.get(id), m = L.$('main');
        if (!p) {
            if (L.viet) L.viet.bo();
            L.viet = null;
            const nutThem = L.$('[data-do="_them"]');
            if (nutThem) nutThem.remove();
            thay(m, [['het', empty('matgach', 'Bài này không xem được nữa', 'Người đăng đã xóa bài, hoặc đã bỏ gắn thẻ bạn.')]]);
            L.$('footer').innerHTML = MOT_BAI ? '' : foot(btn('Về Thảo luận', 'pri', 'back', 've'));
            return;
        }
        thay(m, [
            ['moc', p.my_tag && !p.my_tag.pinned && !MOT_BAI && `<section class="sec moc">${ic('chuong', 22)}<span class="mt"><b>Bạn được gắn thẻ trong bài này</b><small>Gắn vào tường thì lần sau mở Thảo luận là thấy.</small>${mini('Gắn vào tường của bạn', 'ghim', { do: 'ghim', id })}</span></section>`],
            ['dai', daiAnh('post', id, 'sec')],
            ['bai', `<section class="sec bai">${dauBai(p)}${p.content ? `<div class="chu">${chuBai(p.content)}</div>` : ''}${cumAnh(p, true)}${tepRoi(p)}${camXuc(p, 'bacham', id)}<div class="vs">${nutThich(p, 'thich', id)}${MOT_BAI ? '' : nut('share', 'Chia sẻ', 'chiase', id)}</div></section>`],
            ['tieu', `<div class="gt"><h2>Bình luận${p.comment_count ? ' · ' + p.comment_count : ''}</h2></div>`],
            ['trong', !p.comments.length && '<p class="hint">Chưa có bình luận nào.</p>']
        ].concat(p.comments.map(c => ['c' + c.id, `<section class="sec bl">${ruotBl(p, c)}</section>`])).filter(k => k[1]));
        if (L.viet) L.viet.soat(p);
        if (L.cuoi) m.scrollTop = m.scrollHeight;
    }
    function manBai(id) {
        const p = bai.get(id), slot = 'bl' + (++soO), blCua = s => { const [c, i] = s.split('.').map(Number); return [timBl(bai.get(id), c), i]; };
        return {
            title: 'Bài viết', baiId: id, slot, ve: L => veBai(L, id),
            more: p && (() => baCham(id)),
            foot: () => (!p ? '' : duocViet(p) ? chanViet(slot) : '<p class="hint">Bạn đang xem bằng quyền quản trị. Người đăng gắn thẻ bạn thì bạn mới bình luận được.</p>'),
            leave: L => { if (L.viet) L.viet.bo(); if (L.xemCo) L.xemCo.disconnect(); },
            on: Object.assign({}, viecThe, {
                ve: (x, L) => { if (L === N.layers[0]) N.di(MAN, true); else L.close(); },
                thichbl: c => thich('comment', Number(c), id), bachambl: c => baChamBl(id, Number(c)), anhbl: s => { const [c, i] = blCua(s); xemAnh(c, i, cuaAi('bình luận', c.user)); },
                traloi: (c, L) => { L.viet.traLoi(Number(c)); }, botl: (x, L) => { L.viet.traLoi(0); },
                tep: (x, L) => { L.viet.k.lay(false); }, chup: (x, L) => { L.viet.k.lay(true); }, chu: (x, L) => { L.viet.moKieu(); }, kieu: (k, L) => { L.viet.o.kieu(k); }, noi: (x, L, el) => { L.viet.o.noi(el); }, gui: (x, L) => L.viet.gui()
            })
        };
    }
    /** Cuộn m vừa đủ để thấy phần cuối của khối x. */
    function hienCuoi(m, x) {
        const r = x.getBoundingClientRect(), c = m.getBoundingClientRect();
        if (r.bottom > c.bottom || r.bottom < c.top + 60) m.scrollTop += r.bottom - c.bottom + 8;
    }
    /** Vừa mở màn L của bài id. o = { viet: con trỏ vào ô viết, cuoi: xuống bình luận mới nhất } */
    function vaoBai(L, id, o) {
        const m = L.$('main');
        if (bai.has(id) && duocViet(bai.get(id))) L.viet = vietBl(L, id);
        L.cuoi = !!(o.viet || o.cuoi);
        veBai(L, id);
        // Bàn phím hiện, ô viết cao thêm hay có bình luận mới: đang ở cuối thì ở lại cuối, đang trả lời ai thì vẫn thấy câu của người đó.
        m.addEventListener('scroll', () => { L.cuoi = m.scrollHeight - m.scrollTop - m.clientHeight < 30; }, { passive: true });
        m.addEventListener('pointerdown', () => { L.neo = null; });
        if (window.ResizeObserver) { L.xemCo = new ResizeObserver(() => { if (L.neo && L.neo.isConnected) hienCuoi(m, L.neo); else if (L.cuoi) m.scrollTop = m.scrollHeight; }); L.xemCo.observe(m); }
        if (o.viet && L.viet) L.viet.o.tro();
    }
    function moBai(id, o) {
        vaoBai(N.open(manBai(id)), id, o || {});
        docLai(id).catch(() => {});         // có mạng thì lấy bản mới nhất, chưa có thì xem bản đang có
    }

    /** Ô viết bình luận ở chân màn L: chữ có kiểu, ảnh kèm, đang trả lời ai. Viết dở thì nằm lại trên điện thoại này theo từng bài. */
    function vietBl(L, id) {
        const kho = window.NVNhap.mo('thao-luan-bl-' + id, TOI.id), cu = kho.doc() || {};
        let tl = cu.tl || null, moKc = false, hen = 0, kcCu = '', xong = false;          // tl: { id, ten } bình luận đang trả lời
        const k = N.attach({ accept: '*/*', max: 20, title: 'Ảnh kèm bình luận', changed: () => { if (xong) return; veKem(); if (!k.busy) catAnh(); } });
        const cat = () => { clearTimeout(hen); if (!xong) kho.ghi(o.rong() && !tl ? null : { chu: o.chu(), tl }); }, catAnh = () => kho.anh.ghi(k.files());
        const nutGui = () => { L.$('[data-do="gui"]').disabled = k.busy > 0 || (o.rong() && !k.ds.length); };
        const veKem = () => { L.set('kem', k.ds.length || k.busy ? k.html() : ''); nutGui(); };
        const veTl = () => L.set('dtl', tl ? `<div class="dtl">${ic('traloi', 19)}<span>Đang trả lời <b>${e(tl.ten)}</b></span>${nutGoc('x', 'botl', '', 'Thôi trả lời')}</div>` : '');
        const veKieu = () => { const h = moKc ? thanhKieu(o.dang()) : ''; if (h !== kcCu) L.set('kc', kcCu = h); };
        const o = oViet({ slot: L.o.slot, cls: 'bl', ph: 'Viết bình luận…', chu: cu.chu, doi: () => { nutGui(); clearTimeout(hen); hen = setTimeout(cat, 300); }, chon: veKieu });
        L.cat = cat;
        giuBanPhim(L);
        veTl();
        nutGui();
        kho.anh.doc().then(ds => { if (ds.length && !xong) { k.ds = ds.map(tuTep).concat(k.ds); veKem(); catAnh(); } });

        function moKieu() {
            moKc = !moKc;
            L.$('[data-do="chu"]').classList.toggle('on', moKc);
            if (moKc) o.tro();
            veKieu();
        }
        const khoi = c => [...L.$('main').children].find(x => x.khoa === 'c' + c);
        /** c: mã bình luận gốc, 0 = thôi trả lời. */
        function traLoi(c) {
            const x = c && timBl(bai.get(id), c);
            tl = x ? { id: x.id, ten: x.user.fullname } : null;
            veTl();
            cat();
            if (!x) return;
            L.neo = khoi(c);
            o.tro();
        }
        async function gui() {
            const chu = o.chu(), tep = k.files(), cha = tl ? tl.id : 0;
            if (!chu && !tep.length) return;
            thoiNghe(L);
            const moc = tatBl(bai.get(id)).reduce((a, c) => Math.max(a, c.id), 0);
            const cid = await guiChac('wall_comment_add', { post_id: id, content: chu, parent_id: cha, has_attachments: tep.length ? 1 : 0 }, moc,
                m => docLai(id).then(p => { const c = p && tatBl(p).find(x => x.user.id === TOI.id && x.id > m && x.content === chu && x.parent_id === cha); return c ? c.id : 0; }));
            const nay = o.chu();            // gõ thêm trong lúc chờ máy chủ thì giữ lại phần gõ thêm
            o.dat(nay !== chu && nay.startsWith(chu) ? nay.slice(chu.length).trim() : '');
            k.ds.filter(m => tep.indexOf(m.file) >= 0).forEach(m => URL.revokeObjectURL(m.url));
            k.ds = k.ds.filter(m => tep.indexOf(m.file) < 0);
            tl = null;
            if (moKc) moKieu();
            veTl(); veKem(); cat(); catAnh();
            xepTep('comment', cid, id, tep);
            await docLai(id).catch(() => {});           // bình luận đã vào; chưa đọc lại được thì lượt tự cập nhật sau sẽ hiện
            const m = L.$('main');
            L.neo = cha ? khoi(cha) : null;
            if (L.neo) hienCuoi(m, L.neo); else m.scrollTop = m.scrollHeight;
        }
        return {
            o, k, gui, traLoi,
            moKieu,
            /** Bài vừa có bản mới: bình luận đang trả lời bị xóa rồi thì thôi trả lời. */
            soat: p => { if (tl && !p.comments.some(c => c.id === tl.id)) traLoi(0); },
            bo: () => { cat(); xong = true; o.bo(); k.close(); }
        };
    }
    const tuTep = f => ({ file: f, url: URL.createObjectURL(f), name: f.name, tep: !/^image\//.test(f.type) });

    function baChamBl(pid, cid) {
        const p = bai.get(pid), c = p && timBl(p, cid), phut = c && c.can_delete ? conPhut(c.recall_seconds_left, p.luc) : 0;
        if (!c) return;
        N.sheet({
            title: c.user.id === TOI.id ? 'Bình luận của bạn' : 'Bình luận của ' + c.user.fullname,
            body: () => hangTha(c) + (c.parent_id || !duocViet(p) ? '' : line('Trả lời', '', goIc, { i: 'traloi', do: 'traloi' })) + (boMa(c.content) ? line('Chép nội dung', '', goIc, { i: 'chep', do: 'chep' }) : '')
                + (phut > 0 ? dongDo('Xóa bình luận', `Còn ${phut} phút. Quá 15 phút thì hết xóa được`, 'xoa') : ''),
            foot: () => btn('Đóng', 'out', '', '_dong'),
            on: {
                tha: (em, L) => tha('comment', cid, pid, em).then(() => L.close()),
                traloi: (x, L) => { L.close(); N.layers[N.layers.length - 1].viet.traLoi(cid); },
                chep: (x, L) => { L.close(); return chep(boMa(c.content)); },
                /** Chủ chốt 13/8/2026: xóa bình luận không hỏi lại. Chỉ hỏi khi mất lây câu trả lời của người khác. */
                xoa: async (x, L) => {
                    const lam = async () => {
                        try { await goi('wall_comment_delete', { id: cid }); } catch (err) { const q = await docLai(pid); if (q && timBl(q, cid)) throw err; }
                        hang.comment.bo(cid);
                        await docLai(pid).catch(() => {});
                    };
                    if (!c.replies.length) await lam();
                    else if (!await N.ask({ title: 'Xóa bình luận này?', text: `Mất luôn <b>${c.replies.length} câu trả lời</b>, không lấy lại được.`, ok: 'Xóa', kind: 'dan', icon: 'bin', run: lam })) return;
                    L.close();
                    N.toast('Đã xóa bình luận.');
                }
            }
        });
    }

    /* =================================================================
     *  ĐĂNG BÀI · SỬA BÀI
     * ================================================================= */
    const khoBai = window.NVNhap.mo('thao-luan-bai', TOI.id);
    let nhap = khoBai.doc();            // bài viết dở { chu, the: [{ id, ten }], anh: số ảnh kèm }

    /** o = { sua: mã bài đang sửa, tep: ảnh vừa chụp ở màn đầu } */
    function moSoan(o) {
        const p = o.sua && bai.get(o.sua), cu = p ? { chu: p.content, the: p.tags.map(t => ({ id: t.user_id, ten: t.fullname })) } : nhap || { chu: '', the: [] };
        const maThe = ds => ds.map(t => t.id).sort().join(), theDau = maThe(cu.the);
        let the = cu.the.slice(), moKc = false, kcCu = '', goiY = [], dai = 0, lan = 0, hen = 0, henGoi = 0, xong = false, catDuoc = true;
        const k = N.attach({
            accept: '*/*', max: 30, title: 'Ảnh của bài', ds: p ? p.attachments.map(a => ({ id: a.id, url: a.file_url, name: a.name, tep: !a.is_image })) : [],
            changed: () => { if (xong) return; L.set('anh', k.html()); if (!k.busy) { catAnh(); cat(); } }
        });
        const cat = () => { clearTimeout(hen); if (p || xong) return; nhap = v.rong() && !k.ds.length && !the.length ? null : { chu: v.chu(), the, anh: k.ds.length }; catDuoc = khoBai.ghi(nhap); };
        const catAnh = () => { if (!p) khoBai.anh.ghi(k.files()).then(ok => { if (!ok) catDuoc = false; }); };
        const xoaNhap = () => { xong = true; clearTimeout(hen); nhap = null; khoBai.ghi(null); khoBai.anh.ghi([]); };
        const conLai = () => { const n = conPhut(p.edit_seconds_left, p.luc); return n > 0 ? box('y', `Còn <b>${n} phút</b> để sửa. Quá 60 phút từ lúc đăng thì không sửa được nữa.`) : box('r', 'Đã quá 60 phút từ lúc đăng nên không lưu được nữa.'); };
        const phanThe = () => sec('', line('Gắn thẻ người', the.length ? the.map(t => e(t.ten)).join(', ') : 'Chưa gắn thẻ ai', goIc, { i: 'user', do: 'the' }))
            + `<p class="hint aithay" style="margin-top:4px">${ic('mat', 18)}<span>${p ? 'Gắn thẻ thêm ai thì người đó nhận thông báo. Bỏ thẻ ai thì người đó không xem được bài nữa.' : the.length ? `Bạn và ${the.length} người được gắn thẻ xem được bài này.` : 'Chỉ mình bạn thấy bài này. Gắn thẻ ai thì người đó nhận thông báo và xem được.'}</span></p>`;
        const boAnh = () => (p ? p.attachments.filter(a => !k.ds.some(m => m.id === a.id)) : []);
        const chu = () => { const t = v.chu(); return p && t === dau ? p.content : t; };           // không đụng tới chữ thì gửi lại y nguyên
        const doiRoi = () => v.chu() !== dau || maThe(the) !== theDau || !!k.files().length || !!boAnh().length;

        const L = N.open({
            title: p ? 'Sửa bài' : 'Đăng bài', x: true,
            body: () => (p ? `<div data-p="con">${conLai()}</div>` : '')
                + `<section class="sec oviet"><slot name="bai"></slot><div class="giu" data-p="kc"></div><div class="cong giu"><button type="button" class="mini" data-do="chu">${ic('chu', 18)}Kiểu chữ</button><button type="button" class="mini" data-do="chude">${ic('thang', 18)}Chủ đề</button>${N.nghe ? `<button type="button" class="mini" data-do="noi">${ic('mic', 18)}Nói</button>` : ''}</div></section>`
                + `<div class="giu" data-p="goi"></div>${sec('Ảnh, tệp', `<div data-p="anh">${k.html()}</div>`)}<div data-p="the">${phanThe()}</div>`,
            foot: () => foot(p ? btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu') : btn('Đăng bài', 'pri', 'gui', 'dang')),
            dirty: () => (p ? doiRoi() && { title: 'Bỏ chỗ đang sửa?', text: 'Bài giữ nguyên như trước khi sửa.', ok: 'Bỏ', cancel: 'Sửa tiếp' } : (!v.rong() || !!k.ds.length) && { hoi: hoiGiu }),
            leave: () => { cat(); xong = true; clearInterval(demGio); clearTimeout(henGoi); v.bo(); k.close(); N.refresh(); },
            on: {
                chu: (x, l, el) => { moKc = !moKc; el.classList.toggle('on', moKc); if (moKc) v.tro(); veKieu(); },
                kieu: x => { v.kieu(x); }, noi: (x, l, el) => { v.noi(el); },
                chude: () => { v.chen((/\S$/.test(v.truoc()) ? ' ' : '') + '#'); },
                goi: t => { v.thayLui(dai, `#${t} `); },
                the: () => {
                    chonNguoi({
                        title: 'Gắn thẻ người', dau: '<p class="hint">Người được gắn thẻ nhận thông báo và xem được bài.</p>', da: new Map(the.map(t => [t.id, t.ten])), nut: n => (n ? `Xong, ${n} người` : 'Xong, không gắn thẻ ai'), i: 'ok',
                        xong: (ids, m) => { the = [...m].map(([id, ten]) => ({ id, ten })); L.set('the', phanThe()); cat(); }
                    });
                },
                dang: () => dang(), luu: () => luu()
            }
        });
        const veKieu = () => { const h = moKc ? thanhKieu(v.dang()) : ''; if (h !== kcCu) L.set('kc', kcCu = h); };
        const v = oViet({ slot: 'bai', cls: 'dang', ph: 'Viết gì đó… Gõ # để gắn chủ đề', chu: cu.chu, doi: () => { clearTimeout(hen); hen = setTimeout(cat, 300); timGoi(); }, chon: () => { veKieu(); timGoi(); } });
        const dau = v.chu(), demGio = p ? setInterval(() => L.set('con', conLai()), 20000) : 0;
        L.cat = cat;
        giuBanPhim(L);
        if (!p) khoBai.anh.doc().then(ds => { if (!xong && ds.length) { k.ds = ds.map(tuTep).concat(k.ds); L.set('anh', k.html()); } }).then(() => { if (!xong && o.tep) themAnh(o.tep); });
        if (!cu.chu && !o.tep) v.tro();

        async function themAnh(tep) {
            k.busy += tep.length;
            L.set('anh', k.html());
            for (const f of tep) {
                try { k.ds.push(tuTep(await N.shrink(f))); } catch (err) { N.fail(err); }
                k.busy--;
                if (xong) return;
                L.set('anh', k.html());
            }
            catAnh();
            cat();
        }
        /** Đang gõ dở "#th": hiện các chủ đề đã dùng bắt đầu như vậy. */
        function timGoi() {
            clearTimeout(henGoi);
            henGoi = setTimeout(async () => {
                const m = v.el.contains(document.activeElement) && /#([\p{L}\p{N}_]{0,100})$/u.exec(v.truoc()), n = ++lan;
                const r = m ? await C.call('wall_hashtag_suggest', { keyword: m[1] }).catch(() => null) : null;
                if (n !== lan || xong) return;
                const moi = (r && r.data || []).filter(t => t !== m[1].toLowerCase()).slice(0, 5);
                dai = m ? m[0].length : 0;
                if (moi.join() === goiY.join()) return;
                goiY = moi;
                L.set('goi', moi.length ? sec('Chủ đề đã dùng', moi.map(t => line('#' + e(t), '', goIc, { i: 'thang', do: 'goi', id: t })).join('')) : '');
            }, 200);
        }
        function hoiGiu() {
            let kq = false;
            cat();
            return new Promise(tra => N.sheet({
                title: 'Bài chưa đăng',
                body: () => `<p class="p">${catDuoc ? 'Giữ lại thì lần sau mở Thảo luận, máy nhắc bạn viết tiếp. Ảnh cũng được giữ trong máy này.' : 'Điện thoại này không cho cất bài viết dở. Rời màn này là mất.'}</p>`
                    + dongDo('Bỏ bài này', 'Mất ' + [v.rong() ? '' : 'chữ', k.ds.length ? k.ds.length + ' ảnh, tệp đang kèm' : ''].filter(Boolean).join(' và '), 'bo'),
                foot: () => (catDuoc ? btn('Giữ lại', 'out', '', 'giu') : '') + btn('Viết tiếp', 'pri', 'pen', '_dong'),
                on: { bo: (x, S) => { kq = true; xoaNhap(); S.close(); }, giu: (x, S) => { kq = true; S.close(); } },
                leave: () => tra(kq)
            }));
        }
        const choAnh = () => { if (k.busy) throw new Error('Ảnh đang thu nhỏ, chờ một chút rồi bấm lại.'); };
        async function dang() {
            const t = v.chu(), tep = k.files(), n = the.length;
            choAnh();
            if (!t && !tep.length) { N.toast('Viết vài chữ hoặc kèm một ảnh trước đã.', 'r'); return; }
            const moc = [...bai.values()].reduce((a, x) => (x.is_mine ? Math.max(a, x.id) : a), 0);
            const id = await guiChac('wall_post_add', { content: t, tagged: the.map(x => x.id), has_attachments: tep.length ? 1 : 0 }, moc,
                m => goi('wall_post_list', { page: 1 }).then(r => { const x = r.rows.find(q => q.is_mine && q.id > m && q.content === t); return x ? x.id : 0; }));
            xoaNhap();
            xepTep('post', id, id, tep);
            tab = 'tuong';
            await tai('tuong', 1).catch(() => {});          // bài đã vào; chưa đọc lại được danh sách thì thôi
            L.close();
            lenDau();
            N.toast(n ? `Đã đăng bài, ${n} người được gắn thẻ nhận thông báo.` : 'Đã đăng bài.');
        }
        async function luu() {
            const t = chu(), bo = boAnh();
            choAnh();
            if (!t && !k.ds.length) { N.toast('Bài phải có chữ hoặc ảnh.', 'r'); return; }
            if (!doiRoi()) { L.close(); return; }
            tatBao();
            if (!t && !p.attachments.length) {          // bài chỉ có chữ, nay bỏ hết chữ và kèm ảnh: máy chủ đòi có ảnh sẵn, nên gửi ảnh trước
                for (const m of k.ds.filter(x => x.file)) {
                    const f = datTen(m.file, new Set());
                    lanDau.add(f.name);
                    const r = await guiTep('post', p.id, f);
                    if (!r.ok) throw new Error(r.message);
                    m.file = null;          // xong tấm này: lỡ hỏng tấm sau, bấm Lưu lại không gửi nữa
                }
            }
            await goi('wall_post_update', { id: p.id, content: t, tagged: the.length ? the.map(x => x.id) : '' });          // '' = bỏ hết thẻ; không gửi gì thì máy chủ giữ thẻ cũ
            for (const a of bo) await C.call('wall_attachment_delete', { id: a.id });
            xepTep('post', p.id, p.id, k.files(), p.attachments);
            const q = await docLai(p.id).catch(() => null);
            xong = true;
            L.close();
            if (q && q.attachments.some(a => bo.some(b => b.id === a.id))) N.toast('Đã lưu bài, nhưng có ảnh chưa bỏ được. Mở Sửa bài làm lại.', 'r'); else N.toast('Đã lưu bài.');
        }
    }

    /* =================================================================
     *  TỰ CẬP NHẬT · BẬT
     * ================================================================= */
    /** So hai bản của một bài, bỏ những số tự trôi theo giờ. */
    const dauHieu = p => JSON.stringify(p, (k, v) => (/^(luc|can_edit|edit_seconds_left|can_delete|recall_seconds_left|is_tagged_not_pinned)$/.test(k) ? undefined : v));
    /** Hỏi máy chủ cảm xúc, bình luận mới của bài đang mở, hoặc của các bài đang hiện ở màn đầu. → Promise<có gì mới không> */
    async function hoi() {
        const L = N.layers.slice().reverse().find(x => x.o.baiId), ids = L ? [L.o.baiId] : N.layers[0].o.baiId ? [] : ds[tab].ids || [], luc = Date.now();
        dienGio();
        if (!ids.length) return false;
        const r = await C.call('wall_poll', { ids }).catch(() => null);
        if (!r || !r.success) return false;
        const moi = new Map(r.rows.map(p => [p.id, p]));
        const doi = ids.filter(id => bai.has(id) && bai.get(id).luc <= luc && (!moi.has(id) || dauHieu(moi.get(id)) !== dauHieu(bai.get(id))));          // máy này vừa có bản mới hơn thì bỏ qua
        doi.forEach(id => { if (moi.has(id)) nhan(moi.get(id)); else bai.delete(id); });
        if (doi.length) ve();
        return doi.length > 0;
    }
    let viecHoi = null;
    const catHet = () => N.layers.forEach(L => { if (L.cat) L.cat(); });

    if (C.boot.permalink) nhan(C.boot.permalink);
    const L0 = N.start(MO ? manBai(MO) : manDau, {
        an: '.dew-modal,.dew-viewer,.dew-toast',
        vao: () => { C.ngu(); if (!viecHoi && window.AppPoll) viecHoi = window.AppPoll.every('dew-dien-thoai', hoi, { interval: 15000, maxInterval: 45000 }); },
        ra: () => { catHet(); if (viecHoi) viecHoi.stop(); viecHoi = null; C.thuc(); }
    });
    if (MO) vaoBai(L0, MO, {}); else if (N.onPhone()) tai('the', 1).catch(() => {});
    ['post', 'comment'].forEach(loai => hang[loai].nap().then(ve));         // ảnh lần trước chưa gửi được
    P.lamMoi(() => { taiLai().catch(() => {}); }, () => !MO && N.layers.length === 1);
    window.addEventListener('pageshow', ev => { if (ev.persisted) taiLai().catch(() => {}); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) catHet(); });
    window.addEventListener('pagehide', catHet);
})();
