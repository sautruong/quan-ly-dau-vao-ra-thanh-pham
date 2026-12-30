/* =====================================================================
 *  NÓI THAY GÕ — nút mic trong mọi ô gõ chữ, CHỈ TRÊN ĐIỆN THOẠI
 *  ---------------------------------------------------------------------
 *  Nạp 1 lần ở cuối layout/sidebar-app.php. Cách nghe chép từ MindOs: noiThayGo (ai.js) cho ô
 *  nhập, btnEditorMic (editor.js) cho ô soạn thảo contenteditable.
 *
 *  Mic KHÔNG phải thẻ riêng: nó là ảnh nền ở mép phải ô (noi_thay_go.css), nhận chạm theo tọa
 *  độ, nên không đụng tới CSS/JS của từng màn. Ba kiểu hiện (tt.kieu):
 *    san  : mic nằm sẵn trong ô
 *    cham : chạm vào ô mới hiện (ô đã có chữ mà mic sẽ che đuôi chữ, ô trong bảng)
 *    hep  : ô hẹp / chữ sửa tại chỗ: chạm vào thì hiện nút tròn cạnh ô
 *
 *  Ép theo ý riêng: thêm data-nmic="off" (không gắn) hoặc data-nmic="on" (luôn gắn) vào ô.
 * ===================================================================== */
(function () {
    'use strict';
    if (window.__nmic) return;
    window.__nmic = true;

    // Nhận điện thoại theo loại máy, không theo bề rộng (cửa sổ máy tính thu nhỏ cũng hẹp).
    var laDienThoai = !!(navigator.userAgentData && navigator.userAgentData.mobile)
        || window.matchMedia('(pointer: coarse)').matches;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!laDienThoai || !SR || !window.IntersectionObserver || !window.WeakMap) return;

    var GOC = document.documentElement;
    GOC.classList.add('nmic-bat');

    var RONG_MIN = 110;     // ô hẹp hơn ngần này thì dùng nút tròn
    var CO_MIC = 20;        // cỡ hình mic trong ô
    var CHO_MIC = 28;       // chỗ chừa cho mic (tính từ mép trong của ô)
    var CHU_NGHE = 'Đang nghe…';

    /* ================================================================
     *  Ô NÀO ĐƯỢC GẮN MIC
     * ================================================================ */
    var CAM = {};
    ('phone tel sdt mobile hotline email mail website url link price amount money cost salary wage qty quantity number '
        + 'weight volume vat percent ratio threshold yield code barcode password pass otp pin digit username login '
        + 'citizen cccd cmnd mst year date time expiry path identifier num batch').split(' ').forEach(function (t) { CAM[t] = 1; });
    // Có một trong các từ này thì chắc chắn là chữ, dù kèm từ ở trên ("price-note", "code-search"…)
    var CHU = {};
    'note notes reason desc description search caption keyword content filter interpretation'.split(' ').forEach(function (t) { CHU[t] = 1; });
    var PH_CAM = /^(0([.,]0+)?|sl|id|dd|mm|yyyy|hh|ss|#+|email|số (điện thoại|đt|lượng|tiền|kg|tài khoản|hiệu)\b.*|nhập (giá|số)\b.*|tên đăng nhập|1t hoặc 1b)(\.{3}|…)?$/i;
    var AC_CAM = /(email|tel|url|username|password|one-time-code|cc-|postal-code|bday)/i;
    var CHI_SO = /^[\d\s.,:%\/+\-]+\s*(đ|₫|%)?$/;

    function tuCua(s) {
        return String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/);
    }
    function laCe(o) { return o.nodeName !== 'INPUT' && o.nodeName !== 'TEXTAREA'; }
    function motDong(o) { return o.nodeName === 'INPUT'; }
    function chuTrong(o) { return laCe(o) ? o.textContent : o.value; }

    /** Ô loại chữ (chưa xét số/tiền/khóa). */
    function loaiChu(o) {
        if (o.nodeName === 'INPUT') return o.type === 'text' || o.type === 'search';
        if (o.nodeName === 'TEXTAREA') return true;
        // Soạn thảo Docs có nút riêng trên thanh công cụ
        return o.isContentEditable && !o.closest('#of-doc-editor');
    }
    /** Xét tên ô: true = ô chữ. Kết quả không đổi theo thời gian nên nhớ lại. */
    var nhoTen = new WeakMap();
    function tenLaChu(o) {
        var im = st(o).khoa ? st(o).im : o.getAttribute('inputmode');
        if (/^(numeric|decimal|tel|email|url|none)$/i.test(im || '')) return false;
        if (nhoTen.has(o)) return nhoTen.get(o);
        var ml = parseInt(o.getAttribute('maxlength'), 10);
        var ph = (o.getAttribute('placeholder') || o.getAttribute('data-placeholder') || '').trim();
        var kq = true;
        if (ml > 0 && ml <= 6) kq = false;
        else if (AC_CAM.test(o.getAttribute('autocomplete') || '')) kq = false;
        else if (PH_CAM.test(ph)) kq = false;
        else {
            var tu = tuCua(o.id).concat(tuCua(o.getAttribute('name')), tuCua(o.getAttribute('data-field')),
                tuCua(typeof o.className === 'string' ? o.className : ''));
            var cam = tu.some(function (t) { return CAM[t]; });
            if (cam && !tu.some(function (t) { return CHU[t]; })) kq = false;
        }
        nhoTen.set(o, kq);
        return kq;
    }
    function duocGan(o) {
        if (!loaiChu(o)) return false;
        var ep = o.getAttribute('data-nmic');
        if (ep === 'off' || o.readOnly || o.disabled) return false;
        if (ep === 'on') return true;
        if (!tenLaChu(o)) return false;
        // Không tên tuổi gì mà đang chứa toàn số: ô số. Đã gắn rồi thì thôi, kẻo đang nói "50" là mất mic.
        if (motDong(o) && !st(o).kieu && !o.getAttribute('placeholder') && CHI_SO.test(o.value)) return false;
        return true;
    }

    /* ================================================================
     *  ĐẶT MIC VÀO Ô
     * ================================================================ */
    var kho = new WeakMap();      // ô -> { kieu, r, khoa, im, ban, viet }
    function st(o) {
        var s = kho.get(o);
        if (!s) { s = { kieu: '', r: 0, khoa: false, im: null, ban: false, viet: null }; kho.set(o, s); }
        return s;
    }
    var dangThay = new Set();     // ô đang nằm trên màn
    var ph = null;                // lượt nghe đang mở: { o, dung }

    /** Trả ô về như chưa gắn. */
    function goMic(o) {
        var s = st(o);
        o.classList.remove('nmic-o', 'nmic-trang', 'nmic-motdong');
        ['--nmic-cho', '--nmic-vt'].forEach(function (k) { o.style.removeProperty(k); });
        if (o.classList.contains('nmic-ep')) {        // hàng do màn nhân bản cũng mang lớp này theo, dù chưa có trong kho
            var cu = s.epCo || [];
            ['box-sizing', 'width', 'max-width'].forEach(function (k, i) {
                if (cu[i]) o.style.setProperty(k, cu[i]); else o.style.removeProperty(k);
            });
            s.epCo = null;
            o.classList.remove('nmic-ep');
        }
        if (o.getAttribute('style') === '') o.removeAttribute('style');
    }

    /** Mép phải nhìn thấy được của ô (ô có thể tràn khỏi màn hoặc khung cuộn). */
    function mepNhin(o, r) {
        var mep = Math.min(r.right, GOC.clientWidth);
        for (var c = o.parentElement; c && c !== document.body; c = c.parentElement) {
            if (c.scrollWidth > c.clientWidth && getComputedStyle(c).overflowX !== 'visible') {
                var k = c.getBoundingClientRect();
                mep = Math.min(mep, k.left + c.clientLeft + c.clientWidth);
            }
        }
        return mep;
    }

    /** Nút khác đang nằm đè lên chỗ mic (nút x, mũi tên xổ…): trả khoảng phải né vào trong. */
    function neNut(o, r, tren, duoi, lui) {
        var cha = o.parentElement;
        for (var cap = 0; cha && cap < 2; cap++, cha = cha.parentElement) {
            if (cap && cha.getBoundingClientRect().width > r.width + 60) break;
            var ds = cha.querySelectorAll('button,a,i,svg,span,div,label');
            if (ds.length > 40) break;
            for (var i = 0; i < ds.length; i++) {
                var n = ds[i];
                if (n.contains(o) || o.contains(n)) continue;
                var k = n.getBoundingClientRect();
                if (!k.width || k.width > 90 || k.bottom <= tren || k.top >= duoi) continue;
                if (k.left < r.left + r.width / 2 || k.left >= r.right - lui || k.right <= r.right - lui - CHO_MIC) continue;
                if (getComputedStyle(n).position === 'static' && !n.closest('button,a,label')) {
                    var p = n.offsetParent;
                    if (!p || p.contains(o)) continue;
                }
                lui = Math.max(lui, r.right - k.left + 2);
            }
        }
        return lui;
    }

    function dat(ds) {
        var viec = [];
        ds = ds.filter(function (o) {
            if (o.isConnected) return true;
            dangThay.delete(o);
            return false;
        });
        // Nhiều màn đặt "transition: all" cho ô: tắt trong lúc đo, kẻo đo phải số đang chạy dở
        ds.forEach(function (o) { o.classList.add('nmic-do'); });
        ds.forEach(function (o) {
            goMic(o);
            var s = st(o);
            if (!duocGan(o)) { s.kieu = ''; if (oTron === o) anTron(); return; }
            viec.push({ o: o, s: s });
        });
        // Đo hết một lượt rồi mới ghi, kẻo bảng nhiều ô bị giật
        viec = viec.filter(function (v) {
            var o = v.o, r = o.getBoundingClientRect(), c = getComputedStyle(o);
            if (!r.width || !r.height) { v.s.kieu = ''; return false; }
            v.r = r; v.w = o.offsetWidth; v.h = o.offsetHeight;
            var vienP = parseFloat(c.borderRightWidth) || 0;
            var lui = Math.max(0, r.right - mepNhin(o, r));
            var ce = laCe(o);
            var giongO = !ce || o.getAttribute('role') === 'textbox' || o.hasAttribute('data-placeholder') || /input/i.test(o.className);
            if (r.width - lui < RONG_MIN || c.backgroundImage !== 'none' || !giongO || /^inline$/.test(c.display)) {
                v.s.kieu = 'hep'; return false;
            }
            v.cao = r.height > 52;                                    // ô nhiều dòng: mic nằm góc dưới
            var tren = v.cao ? r.bottom - 8 - CO_MIC : r.top + (r.height - CO_MIC) / 2;
            lui = neNut(o, r, tren, tren + CO_MIC, lui);
            if (r.width - lui < RONG_MIN - 20) { v.s.kieu = 'hep'; return false; }
            v.lui = Math.max(0, lui - vienP);
            v.dem = parseFloat(c.paddingRight) || 0;
            v.trang = c.borderTopStyle === 'inset';
            v.coChu = chuTrong(o).trim() !== '';
            v.bang = !!o.closest('td,th');
            v.vua = !ce && o.scrollWidth <= o.clientWidth + 1 && o.scrollHeight <= o.clientHeight + 1;
            v.dungNghe = !!(ph && ph.o === o) || document.activeElement === o;
            return true;
        });
        viec.forEach(function (v) {
            var o = v.o;
            v.s.r = v.lui;
            if (v.bang && v.coChu) {
                v.s.kieu = 'cham';
                if (!v.dungNghe) { v.xong = true; return; }
            } else v.s.kieu = 'san';
            o.style.setProperty('--nmic-cho', Math.round(Math.max(v.dem, v.lui + CHO_MIC)) + 'px');
            o.style.setProperty('--nmic-vt', 'right ' + Math.round(v.lui + 5) + 'px ' + (v.cao ? 'bottom 8px' : 'top 50%'));
            if (v.trang) o.classList.add('nmic-trang');
            o.classList.add('nmic-o');
        });
        // Chừa chỗ cho mic không được làm ô phình ra
        viec.forEach(function (v) { if (!v.xong) { v.w1 = v.o.offsetWidth; v.h1 = v.o.offsetHeight; } });
        viec.forEach(function (v) {
            if (v.xong) return;
            var o = v.o;
            if (v.w1 > v.w) {
                v.s.epCo = ['box-sizing', 'width', 'max-width'].map(function (k) { return o.style.getPropertyValue(k); });
                o.style.setProperty('box-sizing', 'border-box');
                o.style.setProperty('width', v.r.width + 'px');
                o.style.setProperty('max-width', v.r.width + 'px');
                o.classList.add('nmic-ep');
                if (theoCha && o.parentElement) theoCha.observe(o.parentElement);
            }
            if (v.h1 > v.h && !v.coChu) o.classList.add('nmic-motdong');      // chữ mờ gợi ý bị rớt dòng
            var phinh = Math.abs(o.offsetWidth - v.w) > 1 || o.offsetHeight > v.h + 1;
            if (phinh && !v.dungNghe) { goMic(o); v.s.kieu = v.coChu ? 'cham' : 'hep'; return; }
            // Có mic thì đuôi chữ bị cắt: để dành, chạm vào mới hiện
            if (v.s.kieu === 'san' && v.coChu && v.vua && !v.dungNghe
                && (o.scrollWidth > o.clientWidth + 1 || o.scrollHeight > o.clientHeight + 1)) {
                goMic(o); v.s.kieu = 'cham';
            }
        });
        if (ds.length) void ds[0].offsetWidth;
        ds.forEach(function (o) { o.classList.remove('nmic-do'); });
    }
    // Ô bị giữ bề rộng cố định: khung chứa đổi bề rộng thì đo lại
    var rongCha = new WeakMap();
    var theoCha = window.ResizeObserver ? new ResizeObserver(function (es) {
        es.forEach(function (e) {
            var w = Math.round(e.contentRect.width), cu = rongCha.get(e.target);
            rongCha.set(e.target, w);
            if (cu === undefined || Math.abs(cu - w) < 2) return;
            Array.prototype.forEach.call(e.target.children, function (o) { if (o.classList.contains('nmic-ep')) henLai(o); });
        });
    }) : null;
    var choDat = new Set(), henDat = 0;
    function henLai(o) {
        choDat.add(o);
        if (henDat) return;
        henDat = requestAnimationFrame(function () {
            henDat = 0;
            var ds = Array.from(choDat);
            choDat.clear();
            dat(ds);
            datTron();
        });
    }

    // Bảng danh mục có hàng nghìn ô: chỉ gắn cho ô đang hiện trên màn
    var io = new IntersectionObserver(function (es) {
        var vao = [];
        es.forEach(function (e) {
            if (e.isIntersecting) { dangThay.add(e.target); vao.push(e.target); } else dangThay.delete(e.target);
        });
        if (vao.length) dat(vao);
    }, { rootMargin: '80px' });

    var CHON = 'input[type="text"],input[type="search"],input:not([type]),textarea,[contenteditable]';
    function quet(n) {
        if (n.nodeType !== 1) return;
        if (n.matches(CHON)) io.observe(n);
        n.querySelectorAll(CHON).forEach(function (o) { io.observe(o); });
    }
    function batDau() {
        quet(document.body);
        new MutationObserver(function (ms) {
            ms.forEach(function (m) {
                if (m.type === 'attributes') {
                    if (m.target.matches(CHON)) { io.observe(m.target); if (dangThay.has(m.target)) henLai(m.target); }
                } else m.addedNodes.forEach(quet);
            });
        }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['readonly', 'disabled', 'contenteditable'] });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', batDau); else batDau();

    var rongCu = window.innerWidth;
    window.addEventListener('resize', function () {
        if (window.innerWidth !== rongCu) { rongCu = window.innerWidth; dangThay.forEach(henLai); }
        datTron();
    });
    // Cuộn NGANG (bảng, trang tràn bề ngang): mép nhìn thấy của ô đã đổi, đặt lại mic khi tay dừng
    var henCuon = 0, trai = new WeakMap();
    document.addEventListener('scroll', function (e) {
        datTron();
        var k = e.target === document ? document.scrollingElement : e.target;
        if (k.scrollLeft === (trai.get(k) || 0)) return;
        trai.set(k, k.scrollLeft);
        clearTimeout(henCuon);
        henCuon = setTimeout(function () { dangThay.forEach(function (o) { if (k.contains(o)) henLai(o); }); }, 160);
    }, { capture: true, passive: true });
    // Màn tự ghi chữ vào ô (nạp xong dữ liệu) không bắn sự kiện nào: dò lại các ô đang hiện
    setInterval(function () {
        if (document.hidden) return;
        dangThay.forEach(function (o) {
            var s = st(o), v = laCe(o) ? '' : o.value;
            if (s.chuCu === v) return;
            s.chuCu = v;
            if (s.kieu && document.activeElement !== o && !(ph && ph.o === o)) henLai(o);
        });
    }, 1500);

    /* ================================================================
     *  NÚT TRÒN (ô hẹp)
     * ================================================================ */
    var tron = null, oTron = null;
    function hienTron(o) {
        if (!tron) {
            tron = document.createElement('button');
            tron.type = 'button';
            tron.className = 'nmic-tron';
            tron.setAttribute('aria-label', 'Nói thay gõ');
            document.body.appendChild(tron);
        }
        oTron = o;
        tron.hidden = false;
        tron.classList.toggle('is-nghe', !!(ph && ph.o === o));
        datTron();
    }
    function anTron() { oTron = null; if (tron) tron.hidden = true; }
    function datTron() {
        if (!oTron) return;
        if (oTron.id === 'of-doc-editor') {       // Docs: đứng yên ở góc, viết tới đâu cũng tắt được
            tron.style.left = (GOC.clientWidth - 50) + 'px';
            tron.style.top = (window.innerHeight - 130) + 'px';
            tron.style.visibility = '';
            return;
        }
        var r = oTron.isConnected ? oTron.getBoundingClientRect() : { width: 0 };
        if (!r.width) { if (!(ph && ph.o === oTron)) anTron(); return; }
        var C = 38, W = GOC.clientWidth, H = window.innerHeight, mep = Math.min(r.right, W), x, y = r.top + r.height / 2 - C / 2;
        if (mep + 4 + C <= W) x = mep + 4;
        else if (r.left - 4 - C >= 0) x = r.left - 4 - C;
        else { x = W - C - 4; y = r.top - C - 4 >= 0 ? r.top - C - 4 : r.bottom + 4; }
        tron.style.left = Math.round(x) + 'px';
        tron.style.top = Math.round(Math.max(4, Math.min(y, H - C - 4))) + 'px';
        tron.style.visibility = r.bottom < 0 || r.top > H ? 'hidden' : '';
    }

    /* ================================================================
     *  BÀN PHÍM, SỰ KIỆN CHANGE
     * ================================================================ */
    // inputmode="none": đưa con trỏ vào ô mà bàn phím không bật lên che màn
    function khoaPhim(o) {
        var s = st(o);
        if (s.khoa) return;
        s.im = o.getAttribute('inputmode');
        s.khoa = true;
        o.setAttribute('inputmode', 'none');
    }
    function traPhim(o) {
        var s = st(o);
        if (!s.khoa) return;
        s.khoa = false;
        if (s.im === null) o.removeAttribute('inputmode'); else o.setAttribute('inputmode', s.im);
    }
    // Chữ do JS ghi không tự bắn change. Bắn hộ đúng một lần; người dùng gõ thêm thì trình duyệt tự bắn.
    function banChange(o) {
        var s = st(o);
        if (!s.ban) return;
        s.ban = false;
        if (o.value === s.viet) o.dispatchEvent(new Event('change', { bubbles: true }));
    }

    /* ================================================================
     *  NGHE
     * ================================================================ */
    var LOI = {
        'not-allowed': 'Micro bị chặn. Vào Cài đặt trình duyệt → Quyền → Micro để bật',
        'service-not-allowed': 'Trình duyệt chặn micro. Thử mở bằng Chrome thay vì app cài sẵn',
        'audio-capture': 'Không tìm thấy micro',
        'network': 'Nhận giọng nói cần có mạng'
    };
    var hopBao = null, henBao = 0;
    function bao(chu) {
        if (!hopBao) {
            hopBao = document.createElement('div');
            hopBao.className = 'nmic-bao';
            hopBao.setAttribute('role', 'status');
            document.body.appendChild(hopBao);
        }
        hopBao.textContent = chu;
        hopBao.hidden = false;
        clearTimeout(henBao);
        henBao = setTimeout(function () { hopBao.hidden = true; }, 5000);
    }
    var XUONG = /\s*xuống\s+(?:dòng|giòng|hàng)(?![\p{L}\p{N}])\s*/iu;
    function soTu(s) { s = s.trim(); return s ? s.split(/\s+/).length : 0; }

    /* ---------- Chỗ viết của ô nhập (input, textarea) ---------- */
    function butO(o) {
        var truoc = '', sau = '', sep = '', giua = false, diemTiep = null, viTriTa = -1, daS = -1, daE = -1, cuoi = null;
        var but = {
            coTieng: false,
            // Đang bôi đen → thay đúng đoạn đó; vừa chèn xong lượt trước → chèn tiếp sau đó; còn lại nối cuối ô.
            chonViTri: function () {
                var v = o.value || '', s = v.length, e = v.length;
                try { s = o.selectionStart; e = o.selectionEnd; } catch (x) { /* giữ cuối ô */ }
                giua = true; daS = s; daE = e; cuoi = v;
                if (e > s) { truoc = v.slice(0, s); sau = v.slice(e); sep = ''; }
                else if (diemTiep !== null && diemTiep <= v.length) {
                    truoc = v.slice(0, diemTiep); sau = v.slice(diemTiep);
                    sep = truoc && !/\s$/.test(truoc) ? ' ' : '';
                } else {
                    giua = false; diemTiep = null;
                    truoc = v.replace(/\s+$/, ''); sau = ''; sep = truoc ? ' ' : '';
                }
            },
            // Màn vừa tự đổi chữ trong ô (bấm Enter thêm thẻ rồi xóa ô…): đừng viết lại chữ cũ
            biDoi: function () { return o.value !== cuoi; },
            quenCho: function () { diemTiep = null; },
            goPhim: function () { try { diemTiep = o.selectionStart; } catch (x) { diemTiep = null; } return true; },
            // Trả true nếu người dùng vừa bôi đen / đặt con trỏ sang chỗ khác
            doiCho: function () {
                var s, e;
                try { s = o.selectionStart; e = o.selectionEnd; } catch (x) { return false; }
                if (!but.coTieng && daS === s && daE === e) return false;
                if (e <= s) {
                    if (s === diemTiep || s === viTriTa) return false;
                    diemTiep = s;
                }
                return true;
            },
            viet: function (chu) {
                for (var m; (m = XUONG.exec(chu));) chu = chu.slice(0, m.index) + (motDong(o) ? ' ' : '\n') + chu.slice(m.index + m[0].length);
                if (motDong(o)) chu = chu.replace(/^\s+/, '');
                if (!chu) return 0;
                if (o.maxLength > 0) {
                    var con = o.maxLength - truoc.length - sep.length - sau.length;
                    if (con <= 0) return 0;
                    chu = chu.slice(0, con);
                }
                o.value = truoc + sep + chu + sau;
                cuoi = o.value;
                viTriTa = truoc.length + sep.length + chu.length;
                if (giua) {
                    diemTiep = viTriTa;
                    try { o.setSelectionRange(diemTiep, diemTiep); } catch (x) { /* ô chưa sẵn sàng thì thôi */ }
                } else if (motDong(o)) o.scrollLeft = o.scrollWidth;
                else o.scrollTop = o.scrollHeight;
                var s = st(o);
                s.ban = true; s.viet = cuoi;
                o.dispatchEvent(new Event('input', { bubbles: true }));
                // Màn tự sửa chữ ngay lúc nhận (viết hoa, cắt khoảng trắng) thì lấy chữ của màn làm gốc
                if (s.viet !== o.value && o.value !== '') s.viet = o.value;
                return 0;
            }
        };
        return but;
    }

    /* ---------- Chỗ viết của ô soạn thảo (contenteditable) ---------- */
    function butCe(o) {
        var live = null, daBoi = null, viTriTa = null, tiep = null, sep = '', xuongDong = false, vuaViet = null;
        var laDocs = o.id === 'of-doc-editor', laOBang = /^(TD|TH)$/.test(o.nodeName);
        function boTrong() {
            var s = document.getSelection();
            return s && s.rangeCount && o.contains(s.anchorNode) && o.contains(s.focusNode) ? s : null;
        }
        function cungCho(a, b) {
            return !!(a && b && a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0);
        }
        function chuTruoc(r) {
            var k = r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer;
            while (k && k !== o && !/^(block|list-item|flex|table-cell)$/.test(getComputedStyle(k).display)) k = k.parentElement;
            var t = document.createRange();
            t.setStart(k || o, 0);
            t.setEnd(r.startContainer, r.startOffset);
            return t.toString();
        }
        /** Ô thật sự gõ được chứa chỗ chèn (Docs có nhiều trang, bảng lồng trong trang). */
        function chuNha(n) {
            var e = n.nodeType === 1 ? n : n.parentElement;
            e = e && e.closest('[contenteditable="true"],[contenteditable=""]');
            return e && o.contains(e) ? e : (laDocs ? o.querySelector('[contenteditable="true"]') : o);
        }
        function cuoiBai() {
            var n = o, c;
            if (laDocs) { c = o.querySelectorAll('.of-doc-page'); n = c[c.length - 1] || o; }
            while (n.lastChild && !(n.lastChild.nodeType === 1 && (n.lastChild.nodeName === 'BR' || n.lastChild.contentEditable === 'false'))) n = n.lastChild;
            var r = document.createRange();
            r.setStart(n, n.nodeType === 3 ? n.nodeValue.length : (n.lastChild && n.lastChild.nodeName !== 'BR' ? n.childNodes.length : 0));
            r.collapse(true);
            return r;
        }
        function sach(s) { return s.replace(/\u00a0/g, ' '); }
        var but = {
            coTieng: false,
            tuChen: false,
            chonViTri: function () {
                var s = boTrong();
                sep = ''; xuongDong = false; vuaViet = null;
                if (s) live = s.getRangeAt(0).cloneRange();
                else if (tiep && tiep.startContainer.isConnected && o.contains(tiep.startContainer)) live = tiep.cloneRange();
                else { live = cuoiBai(); xuongDong = laDocs && chuTruoc(live).trim() !== ''; }
                if (live.collapsed && !xuongDong) {
                    var t = chuTruoc(live);
                    sep = t && !/\s$/.test(t) ? ' ' : '';
                }
                daBoi = live.cloneRange();
            },
            biDoi: function () {
                return !live || !live.startContainer.isConnected || (vuaViet !== null && sach(live.toString()) !== sach(vuaViet));
            },
            quenCho: function () { tiep = null; },
            goPhim: function () { return true; },
            doiCho: function () {
                var s = boTrong();
                if (!s) return false;
                var r = s.getRangeAt(0);
                return !((!but.coTieng && cungCho(r, daBoi)) || (r.collapsed && cungCho(r, viTriTa)));
            },
            chen: function (chu) {
                var nha = chuNha(live.startContainer), a = document.activeElement, s = document.getSelection();
                if (!a || (a !== nha && !nha.contains(a))) nha.focus({ preventScroll: true });
                but.tuChen = true;
                try {
                    s.removeAllRanges(); s.addRange(live.cloneRange());
                    if (xuongDong) {
                        document.execCommand('insertParagraph', false);
                        xuongDong = false;
                        if (s.rangeCount) live = s.getRangeAt(0).cloneRange();
                    }
                    document.execCommand('insertText', false, sep + chu);
                } finally { but.tuChen = false; }
                var e = s.rangeCount ? s.getRangeAt(0) : null;
                if (!e) return;
                live.setEnd(e.endContainer, e.endOffset);
                var dai = (sep + chu).length;
                if (sach(live.toString()) !== sep + chu && e.endContainer.nodeType === 3 && e.endOffset >= dai) {
                    live.setStart(e.endContainer, e.endOffset - dai);     // Chrome dựng lại nút chữ → tính lại đầu đoạn
                }
                vuaViet = live.toString();
                viTriTa = e.cloneRange(); viTriTa.collapse(false);
                tiep = viTriTa.cloneRange();
            },
            // Trả số từ đã chốt hẳn (phần trước chữ "xuống dòng"), lượt sau không viết lại
            viet: function (chu) {
                var chot = 0, m;
                while ((m = XUONG.exec(chu))) {
                    var dau = chu.slice(0, m.index);
                    if (laOBang) { chu = dau + ' ' + chu.slice(m.index + m[0].length); continue; }
                    if (dau || !live.collapsed) but.chen(dau);
                    chot += soTu(dau) + 2;
                    chu = chu.slice(m.index + m[0].length);
                    but.tuChen = true;
                    try {
                        if (laDocs) document.execCommand('insertParagraph', false);
                        else document.execCommand('insertText', false, '\n');
                    } finally { but.tuChen = false; }
                    but.chonViTri();
                    sep = '';
                    viTriTa = live.cloneRange(); tiep = live.cloneRange();
                }
                if (chu) but.chen(chu);
                return chot;
            }
        };
        return but;
    }

    /* ---------- Một lượt mở mic ---------- */
    function moMic(o, nut) {
        if (ph) ph.dung();
        var but = laCe(o) ? butCe(o) : butO(o);
        var rec = null, bat = true, batLuc = 0, hen = 0, canh = 0;
        var lastChu = '', boTu = 0;       // chữ lượt này đã nghe / số từ đã chốt, đừng chèn lại
        var thuocTinh = laCe(o) ? 'data-placeholder' : 'placeholder', phCu = o.getAttribute(thuocTinh);

        function ve(dang) {
            o.classList.toggle('nmic-nghe', dang);
            if (nut) nut.classList.toggle('is-nghe', dang);
            if (tron) tron.classList.toggle('is-nghe', dang && oTron === o);
            if (phCu !== null && o.id !== 'of-doc-editor') o.setAttribute(thuocTinh, dang ? CHU_NGHE : phCu);
        }
        // Tắt là cắt hẳn: gỡ tay nghe rồi abort(), chữ trình duyệt trả về muộn không được chèn nữa
        function dung() {
            if (!bat) return;
            bat = false;
            var r = rec; rec = null;
            if (r) {
                r.onresult = r.onerror = r.onend = null;
                try { r.abort(); } catch (e) { /* đã dừng */ }
            }
            if (ph === toi) ph = null;
            clearTimeout(hen); clearInterval(canh);
            o.removeEventListener('input', khiGo);
            document.removeEventListener('selectionchange', khiDoiCho);
            TEN_CHON.forEach(function (t) { o.removeEventListener(t, khiDoiCho); });
            ve(false);
            traPhim(o);
            if (o.id === 'of-doc-editor') o.querySelectorAll('.of-doc-page,.of-doc-table').forEach(traPhim);
            if (document.activeElement !== o) {
                if (!laCe(o)) banChange(o);
                if (oTron === o) anTron();
            }
            if (dangThay.has(o)) henLai(o);
        }
        var toi = { o: o, dung: dung };
        ph = toi;

        // Đặt lại chỗ chèn mà KHÔNG ngắt lượt nghe (ngắt + mở lại là điện thoại kêu "ting")
        function datLai() { but.chonViTri(); but.coTieng = false; boTu = soTu(lastChu); }
        function khiGo(ev) { if (ev.isTrusted && !but.tuChen && but.goPhim() && rec) datLai(); }
        var TEN_CHON = ['select', 'mouseup', 'touchend', 'keyup'];
        function khiDoiCho() {
            if (!rec || but.tuChen) return;
            clearTimeout(hen);
            hen = setTimeout(function () { if (bat && rec && !but.tuChen && but.doiCho()) datLai(); }, 250);
        }
        o.addEventListener('input', khiGo);
        document.addEventListener('selectionchange', khiDoiCho);
        TEN_CHON.forEach(function (t) { o.addEventListener(t, khiDoiCho); });

        function conDung() {
            return o.isConnected && !o.disabled && !o.readOnly && o.getClientRects().length > 0
                && (!laCe(o) || o.isContentEditable || o.id === 'of-doc-editor');
        }
        canh = setInterval(function () { if (!conDung()) dung(); }, 400);

        function luot() {
            rec = new SR();
            rec.lang = 'vi-VN'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = true;
            but.coTieng = false; lastChu = ''; boTu = 0; batLuc = Date.now();
            but.chonViTri();
            rec.onresult = function (e) {
                if (!bat) return;
                if (!conDung()) { dung(); return; }
                var phan = [];
                for (var i = 0; i < e.results.length; i++) {
                    var t = String(e.results[i][0].transcript || '').replace(/\s+/g, ' ').trim();
                    if (!t) continue;
                    var tr = phan.length ? phan[phan.length - 1] : '';
                    if (tr && t.toLowerCase().indexOf(tr.toLowerCase()) === 0) phan[phan.length - 1] = t;
                    else phan.push(t);
                }
                var chu = phan.join(' ');
                if (!chu) return;
                if (but.biDoi()) { but.quenCho(); datLai(); }
                lastChu = chu;
                if (boTu) chu = chu.split(' ').slice(boTu).join(' ');
                if (!chu) return;
                but.coTieng = true;
                boTu += but.viet(chu);
            };
            rec.onerror = function (ev) {
                var loi = ev && ev.error;
                if (loi === 'no-speech' || loi === 'aborted') return;
                dung();
                bao(LOI[loi] || ('Không nghe được giọng nói' + (loi ? ' (' + loi + ')' : '')));
            };
            // Trình duyệt tự ngắt (im lặng, hết hạn) thì nghe tiếp
            rec.onend = function () {
                rec = null;
                if (!bat) return;
                setTimeout(function () {
                    if (!bat || rec) return;
                    try { luot(); } catch (e) { dung(); }
                }, Date.now() - batLuc < 1500 ? 1000 : 150);
            };
            rec.start();
        }
        ve(true);
        try { luot(); } catch (e) { dung(); bao('Không bật được micro, thử lại nhé'); }
    }

    /** Bấm mic của ô: đang nghe thì tắt, chưa nghe thì đưa con trỏ vào ô rồi nghe. */
    function bamMic(o) {
        if (ph && ph.o === o) { ph.dung(); return; }
        if (ph) ph.dung();
        khoaPhim(o);
        if (document.activeElement !== o) o.focus({ preventScroll: true });
        moMic(o, null);
    }
    /** Nút mic trên thanh công cụ Docs. */
    function bamMicDocs(nut) {
        var o = document.getElementById('of-doc-editor');
        if (!o || nut.disabled) return;
        if (ph && ph.o === o) { ph.dung(); return; }
        if (ph) ph.dung();
        o.querySelectorAll('.of-doc-page,.of-doc-table').forEach(khoaPhim);
        moMic(o, nut);
        if (ph) hienTron(o);
    }

    /* ================================================================
     *  CHẠM
     * ================================================================ */
    function dich(e) { return (e.composedPath && e.composedPath()[0]) || e.target; }
    function oCua(n) {
        if (!n || n.nodeType !== 1) n = n && n.parentElement;
        if (!n) return null;
        if (n.nodeName === 'INPUT' || n.nodeName === 'TEXTAREA') return n;
        for (var e = n.closest('[contenteditable]'), c = null; e; e = e.parentElement && e.parentElement.closest('[contenteditable]')) {
            if (e.isContentEditable) c = e; else break;
        }
        return c || null;
    }
    /** Chạm có trúng hình mic đang hiện trong ô không. */
    function trungMic(o, e) {
        if (!o.classList.contains('nmic-o')) return false;
        var r = o.getBoundingClientRect(), s = st(o), phai = r.right - s.r;
        if (e.clientX < phai - CHO_MIC - 6 || e.clientX > phai + 2) return false;
        return r.height <= 52 || e.clientY > r.bottom - CO_MIC - 20;
    }
    function nutMic(n) {
        n = n && n.closest ? n : n && n.parentElement;
        return n ? n.closest('.nmic-tron,.of-tb-mic') : null;
    }
    function bamDuoc(n) {
        if (!n || n.nodeType !== 1) return false;
        if (n.closest('a,button,input,select,textarea,label,summary,option,[role="button"],[role="option"],[role="menuitem"],[role="tab"],[onclick]')) return true;
        return getComputedStyle(n).cursor === 'pointer';
    }

    var oCham = null;       // ô vừa đặt tay trúng mic
    window.addEventListener('pointerdown', function (e) {
        if (nutMic(dich(e))) { e.stopImmediatePropagation(); return; }
        var o = oCua(dich(e));
        // Xét ngay lúc đặt tay: chạm đuôi chữ để sửa thì mic mới hiện ra dưới ngón tay, không được tính
        oCham = o && e.isPrimary && duocGan(o) && trungMic(o, e) ? o : null;
        if (oCham) khoaPhim(oCham);
        else if (o) traPhim(o);
    }, true);
    window.addEventListener('pointercancel', function () {
        if (oCham && !(ph && ph.o === oCham)) traPhim(oCham);
        oCham = null;
    }, true);
    window.addEventListener('touchstart', function (e) { if (nutMic(dich(e))) e.stopImmediatePropagation(); }, { capture: true, passive: true });
    // mousedown chỉ có khi thật sự chạm (cuộn thì không), và tới trước mọi trình xử lý của màn
    window.addEventListener('mousedown', function (e) {
        var n = dich(e);
        if (nutMic(n)) { e.preventDefault(); e.stopImmediatePropagation(); return; }     // giữ con trỏ ở ô
        if (oCham && oCua(n) === oCham) { e.preventDefault(); return; }
        tatNeuBamKhac(n);
    }, true);
    window.addEventListener('mouseup', function (e) { if (nutMic(dich(e))) e.stopImmediatePropagation(); }, true);
    window.addEventListener('click', function (e) {
        if (!e.isTrusted) return;
        var n = dich(e), nut = nutMic(n);
        if (nut) {
            e.preventDefault(); e.stopImmediatePropagation();
            if (nut !== tron) bamMicDocs(nut); else if (oTron) bamMic(oTron);
            return;
        }
        var o = oCham;
        oCham = null;
        if (o && oCua(n) === o) { bamMic(o); return; }
        if (o && !(ph && ph.o === o)) traPhim(o);
        tatNeuBamKhac(n);
    }, true);
    function tatNeuBamKhac(n) {
        if (!ph) return;
        var o = ph.o, k = n && n.nodeType !== 1 ? n.parentElement : n;
        if (o === k || o.contains(k)) return;
        var nhan = k && k.closest && k.closest('label');
        if (nhan && nhan.control === o && !k.closest('button,a')) return;
        if (bamDuoc(k)) ph.dung();
    }

    document.addEventListener('focusin', function (e) {
        var o = oCua(dich(e));
        if (ph && ph.o !== o && !(o && ph.o.contains(o)) && o) ph.dung();
        if (!o || !loaiChu(o)) { if (!ph) anTron(); return; }
        io.observe(o);
        dat([o]);
        if (st(o).kieu === 'hep') hienTron(o); else if (oTron !== o) anTron();
    }, true);
    document.addEventListener('focusout', function (e) {
        var o = oCua(dich(e));
        if (!o || (ph && ph.o === o)) return;
        traPhim(o);
        if (oTron === o) anTron();
        if (st(o).kieu) henLai(o);
    }, true);
    // blur ở pha capture: change phải tới trước trình xử lý blur của màn, đúng thứ tự trình duyệt vẫn làm
    document.addEventListener('blur', function (e) { if (e.target.nodeType === 1 && 'value' in e.target) banChange(e.target); }, true);
    document.addEventListener('change', function (e) { if (e.isTrusted && kho.has(e.target)) st(e.target).ban = false; }, true);
    window.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing && !e.defaultPrevented && e.target.nodeName === 'INPUT') banChange(e.target);
    });
    document.addEventListener('input', function (e) {
        var o = e.target;
        if (st(o).kieu === 'san' || (ph && ph.o === o && st(o).kieu !== 'hep')) henLai(o);      // nút x hiện ra, ô tự cao thêm
    }, true);
    function tatHet() { if (ph) ph.dung(); }
    window.addEventListener('submit', tatHet, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden) tatHet(); });
    window.addEventListener('pagehide', tatHet);

    /* ================================================================
     *  ẢNH CHỤP PHIẾU: mic không được lọt vào ảnh gửi đi
     * ================================================================ */
    function boc(f) {
        if (typeof f !== 'function' || f.__nmic) return f;
        var g = function (el, opt) {
            opt = Object.assign({}, opt);
            var cu = opt.onclone;
            opt.onclone = function (doc) {
                doc.documentElement.classList.remove('nmic-bat');
                return cu ? cu.apply(this, arguments) : undefined;
            };
            return f.call(this, el, opt);
        };
        Object.assign(g, f);
        g.__nmic = true;
        return g;
    }
    var h2c = boc(window.html2canvas);
    try {
        Object.defineProperty(window, 'html2canvas', {
            configurable: true, enumerable: true,
            get: function () { return h2c; },
            set: function (f) { h2c = boc(f); }
        });
    } catch (e) { /* thư viện khai báo kiểu khác thì để nguyên */ }
})();
