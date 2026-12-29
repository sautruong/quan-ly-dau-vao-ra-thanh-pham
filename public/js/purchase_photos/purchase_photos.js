/*
 * purchase_photos.js — view "Hình ảnh mua hàng" (nghiệp vụ MUA HÀNG).
 * Nghiệp vụ & cách đồng bộ với "Nhập mua hàng hóa" / "Nhập thu chi": xem libraries/purchase_photos.php.
 * Thiết kế cho ĐIỆN THOẠI trước (thẻ dọc, nút to, bộ lọc gập, nút Chụp, ngày ghi ẩn lên header); máy tính tự dàn thành bảng.
 */
(function () {
    'use strict';

    var CFG = window.PPH || {};
    var T = window.PhotoTools;
    var esc = T.esc;
    // Thiết bị chạm là chính (điện thoại / máy tính bảng): xem lazyKeyboard() và luật Share.
    var COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var P0 = CFG.paging || {};
    // Tên hiển thị của phiếu CHƯA có nhà cung cấp (để trống lúc lưu, bổ sung sau bằng nút Sửa). Nguồn: hằng PPH_NO_SUPPLIER của máy chủ
    // (truyền qua window.PPH.noSupplier) để khớp từng chữ với mô tả do pph_make_description dựng; chữ dự phòng chỉ dùng khi view chưa truyền.
    var NO_SUP = CFG.noSupplier || 'Không xác định ncc';

    /* ------------------------------------------------------------ trạng thái */
    var S = {
        kind: 'purchase',
        tickets: Array.isArray(CFG.tickets) ? CFG.tickets : [],
        // Phân trang PHÍA MÁY CHỦ: S.tickets luôn chỉ là MỘT trang.
        page: P0.page || 1, pages: P0.pages || 1, total: P0.total || 0, perPage: P0.per_page || 10,
        editing: null,        // payload phiếu đang sửa (null = phiếu mới)
        sup: null,            // NCC đang chọn ở form: {id,name,short}
        remove: {},           // key 'pph:12' | 'wri:5' -> {src,id}  (ảnh sẽ gỡ khi Lưu)
        supByKind: {},        // đang sửa mà đổi tab: NCC đã chọn của từng tab (hai sổ NCC khác nhau)
        saving: false,
        filter: { sup: null, q: '', from: '', to: '' }
    };

    function $(id) { return document.getElementById(id); }
    var el = {
        left: $('pph-left'), move: $('pph-move'), moveText: $('pph-move-text'),
        tabs: $('pph-tabs'), form: $('pph-form'), formTitle: $('pph-form-title'), formCancel: $('pph-form-cancel'),
        date: $('pph-date'), dateNote: $('pph-date-note'), dateNoteText: $('pph-date-note-text'), dateToday: $('pph-date-today'),
        supInput: $('pph-sup-input'), supList: $('pph-sup-list'), supAdd: $('pph-sup-add'),
        combo: $('pph-combo'), chip: $('pph-sup-chip'), chipShort: $('pph-chip-short'), chipName: $('pph-chip-name'), chipClear: $('pph-chip-clear'),
        dupWarn: $('pph-dup-warn'), dupText: $('pph-dup-text'),
        existing: $('pph-existing'), existingList: $('pph-existing-list'),
        drop: $('pph-drop'), cam: $('pph-cam-input'), camBtn: $('pph-cam-btn'),
        save: $('pph-save'), saveText: $('pph-save-text'),
        filterToggle: $('pph-filter-toggle'), filterDot: $('pph-filter-dot'), filter: $('pph-filter'),
        fSup: $('pph-f-sup'), fSupList: $('pph-f-sup-list'), fQ: $('pph-f-q'), fFrom: $('pph-f-from'), fTo: $('pph-f-to'),
        fPer: $('pph-f-per'), fReset: $('pph-f-reset'),
        list: $('pph-list'), pager: $('pph-pager'), count: $('pph-count')
    };
    var dz = window.InvoiceDropzone ? window.InvoiceDropzone.create(el.drop) : null;

    // Ảnh vừa chọn/chụp/dán, CHƯA lưu phiếu (hình thu nhỏ trong khung tải ảnh): ở máy tính mở bằng chính khung xem ảnh của view này
    // (lăn chuột phóng/thu, kéo xê dịch, xoay trái/phải, tải xuống, qua lại giữa các ảnh) thay cho lightbox chung của InvoiceDropzone
    // (chỉ phóng + kéo + xoay phải, 1 ảnh). Móc __iuView do invoice_dropzone.js gọi; điện thoại trả undefined -> vẫn dùng lightbox cũ.
    if (dz && el.drop) {
        el.drop.__iuView = function (im) {
            if (!T.isDesk || !T.isDesk()) return undefined;
            var all = [].slice.call(el.drop.querySelectorAll('.iu-preview img[data-view]'));
            T.gallery(all.map(function (x) {
                var nm = x.parentNode ? x.parentNode.querySelector('.iu-file-name') : null;
                return { url: x.getAttribute('data-view'), is_image: true, name: nm ? nm.textContent : '' };
            }), Math.max(0, all.indexOf(im)));
            return false;
        };
    }

    /* ------------------------------------------------------------ mạng + tiện ích */
    function post(action, data, isForm) {
        var opt = { method: 'POST', credentials: 'same-origin' };
        if (isForm) {
            opt.body = data;
        } else {
            var b = new URLSearchParams();
            Object.keys(data || {}).forEach(function (k) { b.append(k, data[k] == null ? '' : data[k]); });
            opt.body = b.toString();
            opt.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
        }
        return fetch(CFG.baseUrl + action, opt).then(function (r) { return r.json(); }).catch(function () {
            return { ok: false, message: 'Mất kết nối hoặc phiên đăng nhập đã hết — hãy tải lại trang.' };
        });
    }

    function debounce(fn, ms) {
        var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
    }
    function money(n) { return (Number(n) || 0).toLocaleString('vi-VN') + ' đ'; }
    function kindWord() { return S.kind === 'expense' ? 'chi phí' : 'mua hàng'; }
    function vnDate(ymd) { var p = String(ymd).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ymd; }
    function initial(name) {
        var p = String(name || '').trim().split(/\s+/).filter(Boolean);
        return p.length ? p[p.length - 1].charAt(0).toUpperCase() : '?';
    }
    // Ghi nhớ lựa chọn (tick) của người dùng giữa các lần mở.
    function pref(key, def) { try { var v = window.localStorage.getItem(key); return v === null ? def : v === '1'; } catch (e) { return def; } }
    function setPref(key, on) { try { window.localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* bỏ qua */ } }

    /* ------------------------------------------------------------ ngày ghi */
    // Ô ngày là bộ chọn ngày CHUNG của app (chế độ chỉ-ngày): máy tính hiện nút xanh; điện thoại ẨN ô này, đổi ngày bằng icon
    // LỊCH trên header. Giá trị là datetime-local (giờ cố định 00:00:00) nên đọc/ghi chỉ phần ngày.
    function getDate() { return String(el.date.value || '').slice(0, 10); }
    function setDate(ymd) {
        el.date.value = ymd + 'T00:00:00';
        if (typeof el.date._dtpRefresh === 'function') el.date._dtpRefresh();
        updateDateUi();
    }
    // Ngày ẩn nên phải NHẮC khi KHÁC hôm nay (tránh ghi nhầm ngày): chấm cam trên icon header + dòng nhắc ngay trên nút Lưu.
    function updateDateUi() {
        var d = getDate(), changed = !!d && d !== CFG.today;
        var hb = document.getElementById('gdtp-m-hdr-btn');
        if (hb) hb.classList.toggle('pph-date-changed', changed);
        el.dateNote.hidden = !changed;
        if (changed) el.dateNoteText.textContent = vnDate(d);
    }
    el.date.addEventListener('change', function () { updateDateUi(); checkDup(); });
    el.dateToday.addEventListener('click', function () { setDate(CFG.today); checkDup(); });
    // Icon header do bộ chọn ngày dựng lúc DOMContentLoaded (script đó nạp TRƯỚC file này nên đã chạy xong khi tới lượt ta).
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateDateUi);

    /* ------------------------------------------------------------ bàn phím điện thoại "lười" */
    /**
     * Điện thoại: chạm LẦN ĐẦU vào ô tìm nhà cung cấp thì chỉ mở danh sách gợi ý — KHÔNG bung bàn phím (bàn phím che mất danh
     * sách); chạm LẦN HAI vào ô đang focus mới bật bàn phím để gõ. Làm bằng cách để ô ở trạng thái chỉ-đọc (hệ điều hành không
     * bung bàn phím cho ô chỉ-đọc), lần chạm thứ hai bỏ chỉ-đọc rồi focus lại NGAY trong cú chạm (iOS chỉ bung bàn phím khi
     * focus() nằm trong thao tác của người dùng). Rời ô thì khoá lại. Máy tính không đụng gì.
     */
    function lazyKeyboard(input) {
        if (!COARSE) return;
        var locked = true, unlocking = false, focusedAtDown = false;
        input.readOnly = true;
        ['pointerdown', 'touchstart', 'mousedown'].forEach(function (ev) {
            input.addEventListener(ev, function () { focusedAtDown = (document.activeElement === input); }, true);
        });
        input.addEventListener('click', function () {
            // Chỉ khi ô ĐÃ focus từ trước lúc chạm (tức là lần chạm thứ hai) — lần chạm đầu vừa focus xong thì không mở khoá.
            if (!(locked && focusedAtDown)) return;
            locked = false;
            input.readOnly = false;
            unlocking = true;
            input.blur();
            input.focus();
            unlocking = false;
        });
        input.addEventListener('blur', function () {
            if (unlocking) return;
            locked = true;
            input.readOnly = true;
        });
        // Ô bị ẨN (vd đã chọn xong nhà cung cấp) không chắc phát sinh blur -> cho nơi khác khoá lại bằng tay.
        input._lazyRelock = function () { locked = true; input.readOnly = true; };
    }

    /* ------------------------------------------------------------ chọn nhà cung cấp (combobox) */
    /**
     * Combobox tìm NCC theo tên viết tắt. cfg: {input, list, onPick(sup|null), allowAdd, allowAll}
     * Dùng cho cả ô ở form và ô lọc ở lịch sử.
     */
    function makeCombo(cfg) {
        var items = [], active = -1, seq = 0;

        function close() { cfg.list.hidden = true; active = -1; }
        function render(q) {
            var html = '';
            if (cfg.allowAll) html += '<li class="pph-opt pph-opt-all" data-idx="all"><i class="fa-solid fa-layer-group"></i> Tất cả nhà cung cấp</li>';
            html += items.map(function (s, i) {
                return '<li class="pph-opt" data-idx="' + i + '"><b>' + esc(s.short) + '</b>'
                     + (s.name && s.name !== s.short ? '<small>' + esc(s.name) + '</small>' : '') + '</li>';
            }).join('');
            if (!items.length) html += '<li class="pph-opt-empty">Không thấy nhà cung cấp khớp' + (q ? ' “' + esc(q) + '”' : '') + '</li>';
            if (cfg.allowAdd && CFG.canCreate) {
                html += '<li class="pph-opt pph-opt-add" data-idx="add"><i class="fa-solid fa-plus"></i> '
                      + (q ? 'Thêm “' + esc(q) + '” làm nhà cung cấp mới' : 'Thêm nhà cung cấp mới') + '</li>';
            }
            cfg.list.innerHTML = html;
            cfg.list.hidden = false;
        }
        function search() {
            var q = cfg.input.value.trim(), mine = ++seq;
            post('supplier_search', { kind: S.kind, q: q }).then(function (res) {
                if (mine !== seq) return;                  // bỏ kết quả của lần gõ cũ
                items = (res && res.suppliers) || [];
                render(q);
            });
        }
        var searchSoon = debounce(search, 180);

        function pick(idx) {
            if (idx === 'all') { close(); cfg.input.value = ''; cfg.onPick(null); return; }
            if (idx === 'add') { close(); openAddSupplier(cfg.input.value.trim(), cfg.onPick); return; }
            var s = items[parseInt(idx, 10)];
            if (!s) return;
            close();
            cfg.onPick(s);
        }

        lazyKeyboard(cfg.input);
        cfg.input.addEventListener('focus', search);
        cfg.input.addEventListener('input', searchSoon);
        cfg.input.addEventListener('keydown', function (e) {
            var opts = cfg.list.querySelectorAll('.pph-opt');
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                if (cfg.list.hidden || !opts.length) return;
                e.preventDefault();
                active = (active + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
                opts.forEach(function (o, i) { o.classList.toggle('on', i === active); });
                opts[active].scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Enter') {
                if (cfg.list.hidden) return;
                e.preventDefault();
                var o = opts[active >= 0 ? active : 0];
                if (o) pick(o.getAttribute('data-idx'));
            } else if (e.key === 'Escape') { close(); }
        });
        cfg.list.addEventListener('mousedown', function (e) {       // mousedown: chọn trước khi ô nhập mất focus
            var li = e.target.closest('.pph-opt');
            if (!li) return;
            e.preventDefault();
            pick(li.getAttribute('data-idx'));
        });
        document.addEventListener('mousedown', function (e) {
            if (!cfg.list.hidden && !cfg.list.contains(e.target) && e.target !== cfg.input && !(cfg.addBtn && cfg.addBtn.contains(e.target))) close();
        });
        return { close: close, search: search };
    }

    makeCombo({
        input: el.supInput, list: el.supList, allowAdd: true, addBtn: el.supAdd,
        onPick: function (s) { setSupplier(s); }
    });
    makeCombo({
        input: el.fSup, list: el.fSupList, allowAll: true,
        onPick: function (s) {
            S.filter.sup = s;
            el.fSup.value = s ? s.short : '';
            S.page = 1; reload();
        }
    });

    function setSupplier(s) {
        S.sup = s || null;
        el.supInput.value = '';
        if (el.supInput._lazyRelock) el.supInput._lazyRelock();     // lần sau chạm vào ô lại là "lần đầu" (không bung bàn phím)
        el.chip.hidden = !S.sup;
        el.combo.hidden = !!S.sup;
        if (S.sup) {
            el.chipShort.textContent = S.sup.short;
            el.chipName.textContent = S.sup.name && S.sup.name !== S.sup.short ? S.sup.name : '';
        }
        checkDup();
    }
    el.chipClear.addEventListener('click', function () {
        setSupplier(null);
        el.supInput.focus();
    });

    /* ------------------------------------------------------------ thêm nhanh nhà cung cấp */
    function openAddSupplier(prefill, onDone) {
        if (!CFG.canCreate) return;
        var chi = S.kind === 'expense';
        var m = T.modal({
            title: chi ? 'Thêm nhà cung cấp chi phí' : 'Thêm nhanh nhà cung cấp',
            html:
                '<p class="pph-hint">' + (chi
                    ? 'Nhà cung cấp chi phí nằm trong <b>sổ riêng</b>, không lẫn với nhà cung cấp mua hàng.'
                    : 'Nhà cung cấp mới sẽ có luôn ở màn Nhập mua hàng hóa.') + '</p>'
              + '<div class="pph-field"><label for="pph-as-name">Tên nhà cung cấp (tên hệ thống)</label>'
              +   '<input type="text" id="pph-as-name" class="pph-input" placeholder="VD: Công ty TNHH TM - DV Toàn Ký" autocomplete="off"></div>'
              + '<div class="pph-field"><label for="pph-as-short">Tên viết tắt <small>(để tìm nhanh)</small></label>'
              +   '<input type="text" id="pph-as-short" class="pph-input" placeholder="VD: Toàn Ký" autocomplete="off"></div>'
              + '<div class="pph-warn" id="pph-as-err" hidden></div>',
            foot: '<button type="button" class="pph-btn pph-btn-ghost" id="pph-as-cancel">Hủy</button>'
                + '<button type="button" class="pph-btn pph-btn-primary" id="pph-as-ok"><i class="fa-solid fa-check"></i> Thêm</button>'
        });
        var nm = m.body.querySelector('#pph-as-name'), sh = m.body.querySelector('#pph-as-short'), er = m.body.querySelector('#pph-as-err');
        nm.value = prefill || '';
        setTimeout(function () { (nm.value ? sh : nm).focus(); }, 60);
        m.foot.querySelector('#pph-as-cancel').addEventListener('click', m.close);
        var busy = false;
        function submit() {
            if (busy) return;
            if (!nm.value.trim() && !sh.value.trim()) { er.textContent = 'Hãy nhập tên nhà cung cấp.'; er.hidden = false; nm.focus(); return; }
            busy = true; er.hidden = true;
            post('supplier_create', { kind: S.kind, name: nm.value.trim(), short_name: sh.value.trim() }).then(function (res) {
                busy = false;
                if (!res || !res.ok) { er.textContent = (res && res.message) || 'Không thêm được.'; er.hidden = false; return; }
                m.close();
                T.toast(res.existed ? 'Đã có sẵn nhà cung cấp này — đã chọn giúp bạn.' : 'Đã thêm nhà cung cấp “' + res.supplier.short + '”.', res.existed ? 'warn' : 'ok');
                if (onDone) onDone(res.supplier);
            });
        }
        m.foot.querySelector('#pph-as-ok').addEventListener('click', submit);
        [nm, sh].forEach(function (i) { i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } }); });
    }
    el.supAdd.addEventListener('click', function () { openAddSupplier(el.supInput.value.trim(), setSupplier); });

    /* ------------------------------------------------------------ cảnh báo MỀM trùng NCC trong ngày */
    var dupSeq = 0;
    function checkDup() {
        var mine = ++dupSeq;
        if (!S.sup || !getDate()) { el.dupWarn.hidden = true; return; }
        post('dup_check', { kind: S.kind, date: getDate(), supplier_id: S.sup.id, exclude_id: S.editing ? S.editing.id : 0 }).then(function (res) {
            if (mine !== dupSeq || !res || !res.ok) return;
            if (res.count > 0) {
                // Đang SỬA một phiếu có sẵn thì phiếu này không phải "phiếu mới" — chỉ nói còn bao nhiêu phiếu KHÁC.
                el.dupText.textContent = S.editing
                    ? 'Ngày ' + vnDate(getDate()) + ' còn có ' + res.count + ' phiếu ảnh khác của “' + S.sup.short + '”. Vẫn lưu được.'
                    : 'Ngày ' + vnDate(getDate()) + ' đã có ' + res.count + ' phiếu ảnh của “' + S.sup.short
                      + '”. Vẫn lưu được — đây sẽ là phiếu thứ ' + (res.count + 1) + ' trong ngày.';
                el.dupWarn.hidden = false;
            } else {
                el.dupWarn.hidden = true;
            }
        });
    }

    /* ------------------------------------------------------------ chụp / dán ảnh */
    el.camBtn.addEventListener('click', function () { el.cam.click(); });
    el.cam.addEventListener('change', function () {
        if (el.cam.files && el.cam.files.length && el.drop.__iuAddFiles) el.drop.__iuAddFiles(el.cam.files);
        el.cam.value = '';
    });
    // Ctrl+V ở bất cứ đâu trên trang (không cần bấm vào vùng thả trước) — nhưng không cướp thao tác dán chữ vào ô nhập.
    document.addEventListener('paste', function (e) {
        if (e.defaultPrevented || !CFG.canCreate) return;
        var tg = e.target;
        if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) && tg.type !== 'file') return;
        if (document.querySelector('.pt-mask, .pt-gal')) return;
        var files = T.pasteImages(e);
        if (!files.length || !el.drop.__iuAddFiles) return;
        e.preventDefault();
        el.drop.__iuAddFiles(files);
        T.toast('Đã dán ' + files.length + ' ảnh — nhớ bấm Lưu phiếu.', 'ok', 2200);
    });

    /* ------------------------------------------------------------ cảnh báo MỀM: ảnh mới chụp chưa lưu phiếu */
    /**
     * "Ảnh chờ lưu" = ảnh vừa chụp / dán / chọn đang nằm ở khung xem trước mà CHƯA bấm Lưu phiếu (dz.count() > 0) — rời đi lúc đó là
     * MẤT ảnh. Nhắc MỀM (hỏi lại, vẫn cho đi) khi: đóng tab / tải lại / quay lại / sang view khác (beforeunload + bấm liên kết menu),
     * đổi tab Mua hàng ⇄ Chi phí, mở phiếu khác để Sửa, bấm Hủy sửa. CHƯA có ảnh nào thì mọi thao tác đi thẳng, không hỏi gì.
     */
    function pendingCount() { return dz ? dz.getFiles().length : 0; }
    // true = không có ảnh chờ lưu, hoặc người dùng đã bấm OK "vẫn tiếp tục". `doing` = việc sắp làm, viết sẵn để ghép vào câu hỏi.
    function okToDiscard(doing) {
        var n = pendingCount();
        if (!n) return true;
        return window.confirm('Có ' + n + ' ảnh mới chụp chưa lưu vào phiếu.\n\n' + doing + ' sẽ làm mất các ảnh này. Vẫn tiếp tục?\n\n'
            + '(OK = tiếp tục · Hủy = ở lại để bấm Lưu phiếu)');
    }
    var leaveOk = false;          // người dùng đã bấm OK ở câu hỏi bên trên -> đừng hiện thêm hộp xác nhận của trình duyệt
    // Cờ chỉ có nghĩa trong lúc việc rời trang khởi động (beforeunload nổ NGAY khi gán location). Trang vẫn còn sau 2 giây (mất mạng, bị
    // chặn…) tức là chưa đi được -> bật lại lớp bảo vệ, kẻo sau đó đóng tab mất ảnh mà không ai hỏi.
    function allowLeave() { leaveOk = true; setTimeout(function () { leaveOk = false; }, 2000); }
    // Đóng tab / tải lại / nút Quay lại / chuyển trang bằng JS: trình duyệt tự hiện hộp xác nhận (chữ do trình duyệt đặt, không sửa được).
    window.addEventListener('beforeunload', function (e) {
        if (leaveOk || !pendingCount()) return;
        e.preventDefault();
        e.returnValue = '';
        return '';
    });
    // Bấm LIÊN KẾT sang view khác (menu bên trái, Trang chủ…): hỏi bằng câu tiếng Việt rõ ràng — cũng chạy trên iOS Safari, nơi hộp
    // beforeunload không hiện. Bỏ qua: bấm có phím bổ trợ (mở tab mới), liên kết mở tab mới/tải về, neo # cùng trang, javascript:/mailto:/tel:.
    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || !pendingCount()) return;
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        // Nút mũi tên "Quay lại" trên header điện thoại (app_shell: history.back / về trang chủ) không phải thẻ <a> nên cần bắt riêng.
        // Cho phép thì để lượt bấm đi tiếp tới handler của chính nút; không thì chặn lại ở đây.
        if (e.target && e.target.closest && e.target.closest('#app-header-back')) {
            if (okToDiscard('Quay lại')) allowLeave(); else { e.preventDefault(); e.stopPropagation(); }
            return;
        }
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
        var raw = a.getAttribute('href') || '';
        if (!raw || raw.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(raw)) return;
        var to;
        try { to = new URL(a.href, window.location.href); } catch (err) { return; }
        if (to.origin === window.location.origin && to.pathname === window.location.pathname && to.search === window.location.search && to.hash) return;   // chỉ nhảy neo trong trang
        e.preventDefault();
        e.stopPropagation();
        if (okToDiscard('Rời trang này')) { allowLeave(); window.location.href = a.href; }
    }, true);

    /* ------------------------------------------------------------ form: mới / sửa */
    function resetForm() {
        S.editing = null; S.remove = {}; S.supByKind = {};
        el.formTitle.textContent = 'Phiếu ảnh mới';
        el.formCancel.hidden = true;
        renderMove();                                   // không sửa gì -> ẩn dải báo chuyển tab, nút về "Lưu phiếu"
        setDate(CFG.today || new Date().toISOString().slice(0, 10));
        setSupplier(null);
        el.existing.hidden = true; el.existingList.innerHTML = '';
        if (dz) dz.clear();
        el.dupWarn.hidden = true;
        el.form.classList.remove('is-editing');
    }

    function startEdit(t) {
        if (t.kind !== S.kind) showTab(t.kind);         // phiếu đang nằm ở tab kia (vừa đổi tab, hoặc người khác vừa chuyển): mở đúng tab của nó
        S.editing = t; S.remove = {}; S.supByKind = {};
        el.formTitle.textContent = 'Sửa phiếu · ' + t.date_vn;
        el.formCancel.hidden = false;
        setDate(t.date);
        if (dz) dz.clear();
        setSupplier(t.supplier_id ? { id: t.supplier_id, name: t.supplier_name, short: t.supplier_short || t.supplier_name } : null);
        renderExisting();
        renderMove();
        el.form.classList.add('is-editing');
        el.left.scrollIntoView({ behavior: 'smooth', block: 'start' });   // thấy cả 2 tab: đang sửa thì tab là chỗ chuyển phiếu
    }
    el.formCancel.addEventListener('click', function () {
        if (S.saving) return;
        if (!okToDiscard('Hủy sửa')) return;           // "Hủy sửa" bỏ luôn cả ảnh mới đang chờ lưu
        var back = movingTo() ? S.editing.kind : '';
        resetForm();
        if (back) showTab(back);                        // đang định chuyển mà hủy: về lại tab phiếu đang nằm
    });

    /* ------------------------------------------------------------ đang sửa: CHUYỂN phiếu sang tab kia (nhập nhầm) */
    // Đang sửa mà bấm tab kia = chuyển CHÍNH phiếu đó sang tab ấy: giữ nguyên ảnh + ngày đang sửa, CHƯA ghi gì cho tới khi bấm Lưu;
    // bấm lại tab cũ (hoặc "Hủy sửa") là thôi chuyển. movingTo() = '' nghĩa là không chuyển.
    function movingTo() { return S.editing && S.editing.kind !== S.kind ? S.kind : ''; }
    function tabName(kind) { return kind === 'expense' ? 'Chi phí' : 'Mua hàng'; }
    // Ảnh HDMH là hóa đơn của phiếu Nhập mua hàng hóa nên không đi theo sang Chi phí.
    function staysBehind(f) { return movingTo() === 'expense' && !!f.from_receipt; }

    // Dải báo trước khi ghi (nói rõ cái gì KHÔNG đi theo) + nhãn nút Lưu.
    function renderMove() {
        var t = S.editing, to = movingTo();
        el.move.hidden = !to;
        el.saveText.textContent = !t ? 'Lưu phiếu' : (to ? 'Lưu & chuyển sang ' + tabName(to) : 'Lưu thay đổi');
        if (!to) { el.moveText.innerHTML = ''; return; }
        var lines = ['Bấm <b>Lưu</b> để chuyển phiếu từ <b>' + tabName(t.kind) + '</b> sang <b>' + tabName(to) + '</b>.'];
        if (t.supplier_id) lines.push('NCC “' + esc(t.supplier_short || t.supplier_name) + '” không đi theo (mỗi tab một danh sách) — chọn lại hoặc để trống.');
        var stay = t.files.filter(staysBehind).length;
        if (stay) lines.push(stay + ' ảnh HDMH ở lại phiếu Nhập mua hàng hóa.');
        if (t.cash) lines.push('Khoản chi “' + esc(t.cash.description) + '” sẽ được bỏ liên kết.');
        lines.push('Bấm tab <b>' + tabName(t.kind) + '</b> để thôi chuyển.');
        el.moveText.innerHTML = lines.map(function (l) { return '<div>' + l + '</div>'; }).join('');
    }

    function renderExisting() {
        var t = S.editing;
        if (!t || !t.files.length) { el.existing.hidden = true; el.existingList.innerHTML = ''; return; }
        el.existing.hidden = false;
        el.existingList.innerHTML = t.files.map(function (f, i) {
            var key = f.src + ':' + f.id, stay = staysBehind(f), gone = !stay && !!S.remove[key];
            return '<div class="pph-ex' + (gone ? ' is-gone' : '') + (stay ? ' is-stay' : '') + '" data-key="' + esc(key) + '" data-i="' + i + '">'
                 + (f.is_image ? '<img src="' + esc(f.url) + '" alt="" loading="lazy">' : '<i class="fa-solid fa-file-pdf"></i>')
                 + (f.from_receipt ? '<span class="pph-ex-tag" title="Ảnh này cũng nằm ở phiếu Nhập mua hàng hóa">' + (stay ? 'Ở lại' : 'HDMH') + '</span>' : '')
                 + (stay ? '' : '<button type="button" class="pph-ex-x" data-act="toggle" aria-label="' + (gone ? 'Giữ lại ảnh' : 'Gỡ ảnh') + '">' + (gone ? '↺' : '&times;') + '</button>')
                 + '</div>';
        }).join('');
    }
    el.existingList.addEventListener('click', function (e) {
        var box = e.target.closest('.pph-ex');
        if (!box) return;
        var f = S.editing.files[parseInt(box.getAttribute('data-i'), 10)];
        if (!f) return;
        if (e.target.closest('[data-act="toggle"]')) {
            var key = f.src + ':' + f.id;
            if (S.remove[key]) {
                delete S.remove[key];
            } else {
                if (f.from_receipt && !window.confirm('Ảnh này cũng là hóa đơn (HDMH) của phiếu Nhập mua hàng hóa — gỡ ở đây sẽ xóa luôn ở bên đó. Vẫn gỡ?')) return;
                S.remove[key] = { src: f.src, id: f.id };
            }
            renderExisting();
            return;
        }
        T.gallery(S.editing.files, parseInt(box.getAttribute('data-i'), 10));
    });

    el.save.addEventListener('click', function () {
        if (S.saving) return;
        if (!CFG.canCreate) { T.toast('Bạn chỉ có quyền xem.', 'warn'); return; }
        if (!getDate()) { T.toast('Hãy chọn ngày ghi.', 'warn'); return; }
        // Nhà cung cấp KHÔNG bắt buộc (user chốt 3/12/2026): để trống thì phiếu lưu là "Không xác định ncc" (NO_SUP), bổ sung tên sau bằng nút Sửa.
        var staged = dz ? dz.getFiles() : [];
        var keepExisting = S.editing ? S.editing.files.filter(function (f) { return !staysBehind(f) && !S.remove[f.src + ':' + f.id]; }).length : 0;
        if (!staged.length && !keepExisting) {
            T.toast(S.editing && S.editing.files.some(staysBehind)
                ? 'Không có ảnh nào để chuyển — ảnh HDMH ở lại bên Mua hàng.'
                : 'Chưa có ảnh nào — hãy chụp, dán hoặc chọn ảnh.', 'warn', 4200);
            return;
        }

        // Chụp trạng thái form NGAY lúc bấm: thu nhỏ ảnh mất vài giây, thao tác trong lúc đó không được đổi nội dung gửi đi.
        var moveTo = movingTo();
        var fd = new FormData();
        fd.append('id', S.editing ? S.editing.id : 0);
        fd.append('kind', S.kind);
        if (moveTo) fd.append('move_to', moveTo);
        fd.append('date', getDate());
        fd.append('supplier_id', S.sup ? S.sup.id : 0);
        fd.append('remove', JSON.stringify(Object.keys(S.remove).map(function (k) { return S.remove[k]; })));

        S.saving = true;
        el.save.disabled = true;
        var label = el.saveText.textContent;
        el.saveText.textContent = 'Đang xử lý ảnh…';
        Promise.all(staged.map(T.downscale)).then(function (files) {
            el.saveText.textContent = 'Đang tải lên…';
            files.forEach(function (f) { fd.append('files[]', f, f.name); });
            return post('save', fd, true);
        }).then(function (res) {
            S.saving = false; el.save.disabled = false; el.saveText.textContent = label;
            if (!res || !res.ok) { T.toast((res && res.message) || 'Không lưu được phiếu.', 'err', 5000); return; }
            var t = res.ticket;
            if (res.errors && res.errors.length) T.toast('Đã lưu, nhưng có ảnh bị bỏ qua: ' + res.errors.join('; '), 'warn', 6000);
            else if (moveTo) T.toast('Đã chuyển phiếu sang tab ' + tabName(moveTo) + '.'
                + (!t.supplier_id ? ' Nhà cung cấp đang là “' + NO_SUP + '”, bấm Sửa để bổ sung.'
                    : res.dup > 0 ? ' Lưu ý: đây là phiếu thứ ' + (res.dup + 1) + ' của “' + (t.supplier_short || 'nhà cung cấp') + '” trong ngày.' : ''), 'ok', 4500);
            else if (!t.supplier_id) T.toast('Đã lưu phiếu ảnh — nhà cung cấp đang là “' + NO_SUP + '”, bấm Sửa để bổ sung sau.', 'warn', 4800);
            else T.toast(res.dup > 0
                ? 'Đã lưu. Lưu ý: đây là phiếu thứ ' + (res.dup + 1) + ' của “' + (t.supplier_short || 'nhà cung cấp') + '” trong ngày.'
                : 'Đã lưu phiếu ảnh.', res.dup > 0 ? 'warn' : 'ok', res.dup > 0 ? 4500 : 2600);
            resetForm();
            // focus_id: máy chủ trả về ĐÚNG TRANG chứa phiếu vừa lưu (phiếu lập cho ngày cũ không nằm ở trang 1).
            reload(t.id).then(function () {
                var card = el.list.querySelector('[data-id="' + t.id + '"]');
                if (card) { card.classList.add('pph-flash'); card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
            });
        });
    });

    /* ------------------------------------------------------------ lịch sử (phân trang phía máy chủ) */
    // Tải đúng MỘT trang theo bộ lọc + trang + số dòng hiện tại. focusId: nhảy tới trang chứa phiếu đó.
    // Máy tính: danh sách là vùng CUỘN RIÊNG trong thẻ Lịch sử nên đổi trang / bộ lọc phải đưa nó về đầu; keepScroll = true (xóa / liên kết
    // một phiếu giữa danh sách) thì giữ nguyên vị trí cuộn. Điện thoại: danh sách không phải vùng cuộn nên dòng này vô hại.
    var listSeq = 0;
    function reload(focusId, keepScroll) {
        var f = S.filter, mine = ++listSeq;
        el.list.classList.add('is-loading');
        return post('list', {
            kind: S.kind, q: f.q, supplier_id: f.sup ? f.sup.id : 0, from: f.from, to: f.to,
            page: S.page, per_page: S.perPage, focus_id: focusId || 0
        }).then(function (res) {
            if (mine !== listSeq) return;              // bấm qua lại 2 tab nhanh: bỏ phản hồi cũ, đừng vẽ nhầm danh sách tab kia
            el.list.classList.remove('is-loading');
            if (res && res.ok) {
                S.tickets = res.tickets || [];
                S.total   = res.total | 0;
                S.pages   = (res.pages | 0) || 1;
                S.page    = (res.page | 0) || 1;
                S.perPage = (res.per_page | 0) || S.perPage;
            } else if (res && res.message) {
                T.toast(res.message, 'err');
            }
            renderList();
            if (!focusId && !keepScroll) el.list.scrollTop = 0;
        });
    }

    /* ---- MÁY TÍNH: rê chuột vào ảnh nhỏ -> nút sao chép ĐÚNG tấm đó ---- */
    // Không lồng được button trong button nên bọc ô ảnh + nút sao chép chung trong .pph-thw. Điện thoại không có rê chuột -> giữ nguyên ô ảnh.
    function withCopy(thumb, f) {
        if (!T.isDesk || !T.isDesk()) return thumb;
        return '<span class="pph-thw">' + thumb
             + '<button type="button" class="pph-cp" data-copy="' + esc(f.url) + '" title="Sao chép ảnh này" aria-label="Sao chép ảnh này"><i class="fa-regular fa-copy"></i></button></span>';
    }
    // Một chỗ bắt chung cho ảnh ở danh sách, hộp Xem và hộp Share (nút nằm CẠNH ô ảnh nên bấm vào không mở ảnh).
    document.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.pph-cp') : null;
        if (!b || b.disabled) return;
        e.preventDefault();
        var icon = b.querySelector('i');
        b.disabled = true;
        T.copyImages([b.getAttribute('data-copy')]).then(function () {
            T.toast('Đã sao chép ảnh — qua Zalo bấm Ctrl+V để dán.', 'ok', 2600);
            b.classList.add('is-done');
            icon.className = 'fa-solid fa-check';
            clearTimeout(b._done);
            b._done = setTimeout(function () { b.classList.remove('is-done'); icon.className = 'fa-regular fa-copy'; }, 1600);
        }).catch(function (err) {
            T.toast(err && err.message ? err.message : 'Không sao chép được ảnh.', 'err', 5200);
        }).then(function () { b.disabled = false; });
    });

    function thumbsHtml(t) {
        var imgs = t.files.filter(function (f) { return f.is_image; });
        var show = imgs.slice(0, 6);
        var more = t.files.length - show.length;
        var h = show.map(function (f) {
            var i = t.files.indexOf(f);
            return withCopy('<button type="button" class="pph-th" data-act="gal" data-i="' + i + '"><img src="' + esc(f.url) + '" alt="" loading="lazy"></button>', f);
        }).join('');
        if (more > 0) h += '<button type="button" class="pph-th pph-th-more" data-act="gal" data-i="' + show.length + '">+' + more + '</button>';
        if (!t.files.length) h = '<span class="pph-muted">Chưa có ảnh</span>';
        return h;
    }

    function statusHtml(t) {
        var n = '<span class="pph-badge"><i class="fa-regular fa-image"></i> ' + t.file_count + ' ảnh</span>';
        if (t.kind === 'purchase') {
            n += t.has_receipt
                ? '<span class="pph-badge pph-badge-ok" title="Đã có phiếu Nhập mua hàng hóa cùng ngày + nhà cung cấp"><i class="fa-solid fa-link"></i> Đã có phiếu nhập mua</span>'
                : '<span class="pph-badge pph-badge-wait" title="Chưa có phiếu Nhập mua hàng hóa tương ứng (cùng ngày + nhà cung cấp)"><i class="fa-regular fa-clock"></i> Chưa có phiếu nhập mua</span>';
        } else {
            n += t.cash
                ? '<span class="pph-badge pph-badge-ok" title="' + esc(t.cash.description) + '"><i class="fa-solid fa-link"></i> Đã liên kết thu chi · ' + money(t.cash.amount) + '</span>'
                : '<span class="pph-badge pph-badge-wait"><i class="fa-solid fa-link-slash"></i> Chưa liên kết thu chi</span>';
        }
        return n;
    }

    /**
     * BA NÚT giống nhau ở thẻ lịch sử và ở hộp Xem: IMG (sao chép các ảnh) · Share (đưa cả ảnh + mô tả đi) · Desc (sao chép
     * mô tả). Điện thoại: icon + nhãn ngắn, 3 cột đều nhau một hàng; máy tính: nhãn dài (CSS .pph-vl-short / .pph-vl-long).
     * Gửi ĐỘC LẬP thì bấm IMG hoặc Desc; bấm Share thì cả danh sách ảnh và mô tả đi cùng nhau.
     * attrIMG / attrShare / attrDesc: thuộc tính định danh nút (data-act cho thẻ, id cho hộp Xem); extra: lớp bổ sung.
     */
    function actionButtons(attrImg, attrShare, attrDesc, extra) {
        function b(attr, icon, shortL, longL, title, cls) {
            return '<button type="button" class="pph-btn pph-vbtn ' + (extra ? extra + ' ' : '') + cls + '" ' + attr + ' title="' + esc(title) + '" aria-label="' + esc(title) + '">'
                 + '<i class="' + icon + '"></i><span class="pph-vl-short">' + shortL + '</span><span class="pph-vl-long">' + longL + '</span></button>';
        }
        return b(attrImg, 'fa-regular fa-copy', 'IMG', 'Sao chép các ảnh', 'Sao chép các ảnh (gửi riêng ảnh)', '')
             + b(attrShare, 'fa-solid fa-share-nodes', 'Share', 'Share', 'Share — gửi cả ảnh và mô tả cùng lúc', 'pph-btn-share')
             + b(attrDesc, 'fa-regular fa-clipboard', 'Desc', 'Sao chép mô tả', 'Sao chép mô tả (gửi riêng mô tả)', '');
    }

    /**
     * Thẻ một phiếu. Điện thoại (xếp dọc): [Ngày + "lập HH:MM"] … [Tên NCC viết tắt, canh phải] / mô tả / ảnh / 3 nút
     * (IMG · Share · Desc) / [Xem | Sửa | Xóa (| Liên kết)] … [avatar người lập]. Máy tính (bảng): Ngày | NCC | Diễn giải | Thao tác.
     * Tên NCC đầy đủ KHÔNG in ra: máy tính rê chuột -> hiện chú thích, điện thoại bấm vào tên -> hiện popover (xem showNamePop).
     */
    function itemHtml(t) {
        var by = t.by_name
            ? '<span class="pph-by" title="Người lập: ' + esc(t.by_name) + '" aria-label="Người lập: ' + esc(t.by_name) + '"><span class="pph-by-av">'
              + (t.by_avatar ? '<img src="' + esc(t.by_avatar) + '" alt="">' : esc(initial(t.by_name))) + '</span></span>' : '';
        // Hàng chữ ở chân thẻ. Tab Chi phí có thêm "Liên kết" (nối với khoản thu chi) ở cuối hàng — không còn là nút to ở hàng trên.
        // Sửa / Xóa / Liên kết hiện theo QUYỀN TỪNG PHIẾU (t.can_edit / t.can_del, máy chủ tính theo ngày lập phiếu): người chỉ có
        // "Sửa/Xóa trong ngày" thấy nút ở phiếu lập hôm nay, sang ngày hôm sau nút biến mất (máy chủ cũng chặn lại).
        // Icon .pph-act-ic CHỈ hiện ở bảng trên máy tính (4 nút xếp dọc, CSS @container); điện thoại / dạng thẻ vẫn là chữ "Xem | Sửa | Xóa".
        function ic(cls) { return '<i class="' + cls + ' pph-act-ic" aria-hidden="true"></i>'; }
        var acts = '<a href="#" data-act="view">' + ic('fa-regular fa-eye') + 'Xem</a>'
                 + (t.can_edit ? '<span class="sep">|</span><a href="#" data-act="edit">' + ic('fa-regular fa-pen-to-square') + 'Sửa</a>' : '')
                 + (t.can_del ? '<span class="sep">|</span><a href="#" data-act="del" class="del">' + ic('fa-regular fa-trash-can') + 'Xóa</a>' : '')
                 + ((t.kind === 'expense' && t.can_edit)
                    ? '<span class="sep">|</span><a href="#" data-act="link" class="lnk" title="' + (t.cash ? 'Đổi khoản thu chi đã liên kết' : 'Liên kết với khoản thu chi') + '">' + ic('fa-solid fa-link') + 'Liên kết</a>' : '');
        var short = t.supplier_short || t.supplier_name;
        var sup = t.supplier_id
            ? '<button type="button" class="pph-sup-tag" data-act="supname" data-name="' + esc(t.supplier_name || short) + '" aria-label="Nhà cung cấp: ' + esc(t.supplier_name || short) + '">' + esc(short) + '</button>'
            : '<span class="pph-muted pph-sup-none">' + NO_SUP + '</span>';   // pph-sup-none: máy tính vẽ thành viên thuốc xanh (CSS); điện thoại giữ chữ xám
        return '<article class="pph-item" data-id="' + t.id + '">'
             +   '<div class="pph-i-date"><b>' + esc(t.date_vn) + '</b><small title="Lập lúc ' + esc(t.created_text) + '">lập ' + esc(t.created_time || t.created_text) + '</small></div>'
             +   '<div class="pph-i-sup">' + sup + '</div>'
             +   '<div class="pph-i-desc"><span class="pph-desc">' + esc(t.description) + '</span><div class="pph-badges">' + statusHtml(t) + '</div></div>'
             +   '<div class="pph-i-thumbs">' + thumbsHtml(t) + '</div>'
             +   '<div class="pph-i-foot">' + actionButtons('data-act="copyimg"', 'data-act="share"', 'data-act="copydesc"', 'pph-btn-sm') + '</div>'
             +   '<div class="pph-i-bottom"><div class="pph-i-act">' + acts + '</div><div class="pph-i-by">' + by + '</div></div>'
             + '</article>';
    }

    function renderList() {
        hidePop();
        var all = S.tickets;
        el.count.textContent = S.total ? S.total + ' phiếu' + (S.pages > 1 ? ' · trang ' + S.page + '/' + S.pages : '') : '';
        el.filterDot.hidden = !(S.filter.sup || S.filter.q || S.filter.from || S.filter.to);
        el.fPer.value = String(S.perPage);
        if (!all.length) {
            el.list.innerHTML = '<div class="pph-empty"><i class="fa-regular fa-images"></i><p>'
                + (el.filterDot.hidden ? 'Chưa có phiếu ảnh ' + kindWord() + ' nào.' : 'Không có phiếu nào khớp bộ lọc.') + '</p></div>';
        } else {
            el.list.innerHTML = all.map(itemHtml).join('');
        }
        renderPager();
    }

    function renderPager() {
        var pages = S.pages, cur = S.page;
        if (pages <= 1) { el.pager.innerHTML = ''; return; }
        var h = '<button type="button" class="pph-pg" data-p="' + (cur - 1) + '"' + (cur === 1 ? ' disabled' : '') + ' aria-label="Trang trước">«</button>';
        var from = Math.max(1, cur - 2), to = Math.min(pages, cur + 2);
        if (from > 1) h += '<button type="button" class="pph-pg" data-p="1">1</button>' + (from > 2 ? '<span class="pph-pg-gap">…</span>' : '');
        for (var p = from; p <= to; p++) h += '<button type="button" class="pph-pg' + (p === cur ? ' on' : '') + '" data-p="' + p + '">' + p + '</button>';
        if (to < pages) h += (to < pages - 1 ? '<span class="pph-pg-gap">…</span>' : '') + '<button type="button" class="pph-pg" data-p="' + pages + '">' + pages + '</button>';
        h += '<button type="button" class="pph-pg" data-p="' + (cur + 1) + '"' + (cur === pages ? ' disabled' : '') + ' aria-label="Trang sau">»</button>';
        el.pager.innerHTML = h;
    }
    el.pager.addEventListener('click', function (e) {
        var b = e.target.closest('.pph-pg');
        if (!b || b.disabled || b.classList.contains('on')) return;
        S.page = parseInt(b.getAttribute('data-p'), 10) || 1;
        reload().then(function () { el.list.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    });
    el.fPer.addEventListener('change', function () {
        S.perPage = parseInt(el.fPer.value, 10) || 10;
        S.page = 1;
        reload();
    });

    /* ---- popover tên nhà cung cấp đầy đủ: máy tính rê chuột / điện thoại bấm ---- */
    var pop = null, popAnchor = null, popTimer = 0;
    function hidePop() {
        clearTimeout(popTimer);
        if (pop) { pop.remove(); pop = null; popAnchor = null; }
    }
    function showNamePop(anchor, text) {
        hidePop();
        pop = document.createElement('div');
        pop.className = 'pph-pop';
        pop.setAttribute('role', 'tooltip');
        pop.textContent = text;
        document.body.appendChild(pop);
        popAnchor = anchor;
        var r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
        var left = Math.min(Math.max(8, r.right - pw), Math.max(8, window.innerWidth - pw - 8));     // canh phải theo thẻ tên
        var top = r.bottom + 8;
        if (top + ph > window.innerHeight - 8) { top = Math.max(8, r.top - ph - 8); pop.classList.add('is-up'); }
        pop.style.left = left + 'px';
        pop.style.top = top + 'px';
        pop.style.setProperty('--arrow-x', Math.round(Math.min(Math.max(14, r.left + r.width / 2 - left), pw - 14)) + 'px');
    }
    el.list.addEventListener('mouseover', function (e) {
        if (COARSE) return;                                              // điện thoại chỉ dùng bấm
        var tag = e.target.closest('.pph-sup-tag');
        if (!tag || tag === popAnchor) return;
        clearTimeout(popTimer);
        popTimer = setTimeout(function () { showNamePop(tag, tag.getAttribute('data-name')); }, 120);
    });
    el.list.addEventListener('mouseout', function (e) {
        if (COARSE) return;
        var tag = e.target.closest('.pph-sup-tag');
        if (!tag) return;
        if (e.relatedTarget && tag.contains(e.relatedTarget)) return;
        hidePop();
    });
    document.addEventListener('click', function (e) { if (pop && !e.target.closest('.pph-sup-tag')) hidePop(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hidePop(); });
    window.addEventListener('scroll', hidePop, true);
    window.addEventListener('resize', hidePop);

    /* ---- thao tác trên từng phiếu ---- */
    function byId(id) { return S.tickets.filter(function (t) { return t.id === id; })[0] || null; }

    // Lấy phiếu MỚI NHẤT từ máy chủ (mô tả có thể đã đổi vì phiếu Nhập mua hàng hóa vừa được nhập).
    function fresh(id) {
        return post('get', { id: id }).then(function (res) {
            if (!res || !res.ok) { T.toast((res && res.message) || 'Không tải được phiếu.', 'err'); return null; }
            var i = S.tickets.map(function (t) { return t.id; }).indexOf(res.ticket.id);
            if (i >= 0) S.tickets[i] = res.ticket;
            return res.ticket;
        });
    }

    function imageUrls(t) { return t.files.filter(function (f) { return f.is_image; }).map(function (f) { return f.url; }); }

    function doCopyImages(t, btn) {
        var urls = imageUrls(t);
        if (!urls.length) { T.toast('Phiếu này chưa có ảnh nào để sao chép.', 'warn'); return; }
        if (btn) btn.disabled = true;
        T.copyImages(urls).then(function (r) {
            if (r.mode === 'cancel') return;
            T.toast(r.mode === 'single' ? 'Đã sao chép ảnh — qua Zalo bấm Ctrl+V để dán.'
                  : r.mode === 'shared' ? 'Đã mở khay chia sẻ với ' + r.count + ' ảnh.'
                  : 'Đã sao chép ' + r.count + ' ảnh (ghép thành 1 ảnh dài, vì trình duyệt chỉ cho dán 1 ảnh mỗi lần) — qua Zalo bấm Ctrl+V.', 'ok', r.mode === 'stitched' ? 6500 : 3200);
        }).catch(function (err) {
            T.toast(err && err.message ? err.message : 'Không sao chép được ảnh.', 'err', 5200);
        }).then(function () { if (btn) btn.disabled = false; });
    }

    /**
     * "SHARE": hộp XEM TRƯỚC gồm HÌNH + MÔ TẢ (sửa được), bấm Share là CẢ DANH SÁCH ẢNH VÀ MÔ TẢ đi cùng nhau — không còn ô tick
     * "Lấy mô tả" (user chốt 1/12/2026: muốn gửi riêng thì dùng nút IMG hoặc Desc). Điện thoại: mở khay chia sẻ của máy (ảnh + mô tả,
     * mô tả còn chép sẵn vào bộ nhớ tạm vì Zalo bỏ chữ khi nhận kèm ảnh) -> chọn Zalo hoặc ứng dụng nào cũng được.
     * Máy tính: sao chép ảnh + mô tả vào bộ nhớ tạm rồi (nếu tick "Mở Zalo máy tính") gọi Zalo lên để dán (Ctrl+V).
     */
    function doShare(id) {
        fresh(id).then(function (t) {
            if (!t) return;
            renderList();
            var urls = imageUrls(t);
            var imgs = t.files.filter(function (f) { return f.is_image; });
            if (!urls.length) { T.toast('Phiếu này chưa có ảnh nào để chia sẻ.', 'warn'); return; }
            var prefZalo = pref('pph.share.zalo', true);
            var m = T.modal({
                title: 'Xem trước khi chia sẻ',
                wide: true,
                html:
                    '<div class="pph-sh-sec"><div class="pph-sh-h">Hình ảnh <small>(' + imgs.length + ')</small></div>'
                  +   '<div class="pph-sh-grid">' + imgs.map(function (f, i) {
                        return withCopy('<button type="button" class="pph-vg" data-i="' + i + '"><img src="' + esc(f.url) + '" alt="" loading="lazy"></button>', f);
                      }).join('') + '</div></div>'
                  + '<div class="pph-sh-sec">'
                  +   '<div class="pph-sh-h">Mô tả <small>(đi cùng ảnh · sửa được)</small></div>'
                  +   '<div class="pph-sh-descbox" id="pph-sh-descbox">'
                  +     '<textarea class="pph-input pph-ta" id="pph-sh-ta" rows="4"></textarea>'
                  +     '<button type="button" class="pph-btn pph-btn-ghost pph-btn-sm" id="pph-sh-copytext"><i class="fa-regular fa-clipboard"></i> Sao chép mô tả</button>'
                  +   '</div>'
                  + '</div>'
                  + (COARSE ? '' : '<label class="pph-chk pph-sh-zalo"><input type="checkbox" id="pph-sh-zalo"' + (prefZalo ? ' checked' : '') + '><span>Mở Zalo máy tính sau khi sao chép</span></label>')
                  + '<p class="pph-hint pph-sh-hint" id="pph-sh-hint" hidden></p>',
                foot: '<button type="button" class="pph-btn pph-btn-ghost" id="pph-sh-close">Đóng</button>'
                    + '<button type="button" class="pph-btn pph-btn-primary" id="pph-sh-go"><i class="fa-solid fa-share-nodes"></i> Share</button>'
            });
            var ta = m.body.querySelector('#pph-sh-ta'), hint = m.body.querySelector('#pph-sh-hint');
            var zl = m.body.querySelector('#pph-sh-zalo'), go = m.foot.querySelector('#pph-sh-go');
            ta.value = t.description;
            // Zalo bỏ chữ khi nhận kèm ảnh (phía Zalo, trang web không ép được) -> báo TRƯỚC khi bấm để người dùng biết cách dán thêm.
            hint.textContent = COARSE
                ? 'Bấm Share: ảnh và mô tả đi cùng nhau. Mô tả cũng được chép sẵn — nếu Zalo không hiện chữ, giữ ô soạn tin → Dán.'
                : 'Bấm Share: ảnh và mô tả được sao chép cùng lúc. Nếu Zalo chỉ dán ảnh, bấm “Sao chép mô tả” rồi dán thêm vào khung chat.';
            hint.hidden = false;
            if (zl) zl.addEventListener('change', function () { setPref('pph.share.zalo', zl.checked); });
            m.body.querySelector('.pph-sh-grid').addEventListener('click', function (e) {
                var b = e.target.closest('.pph-vg[data-i]');
                if (b) T.gallery(imgs, parseInt(b.getAttribute('data-i'), 10));
            });
            m.body.querySelector('#pph-sh-copytext').addEventListener('click', function () {
                T.copyText(ta.value).then(function () { T.toast('Đã sao chép mô tả.', 'ok', 1800); },
                    function () { T.toast('Không sao chép được — hãy bôi đen và sao chép tay.', 'err'); });
            });
            m.foot.querySelector('#pph-sh-close').addEventListener('click', m.close);

            go.addEventListener('click', function () {
                var text = ta.value.trim();                              // luôn đi cùng ảnh; xoá trống ô thì chỉ có ảnh
                go.disabled = true;
                T.share({ urls: urls, text: text, openZalo: !!(zl && zl.checked) }).then(function (r) {
                    if (r.mode === 'cancel') return;
                    if (r.mode === 'shared') {
                        T.toast('Đã mở khay chia sẻ với ' + r.count + ' ảnh' + (r.withText ? ' và mô tả' : '') + ' — chọn ứng dụng để gửi.'
                              + (r.textCopied ? ' Mô tả cũng đã chép sẵn: nếu Zalo không hiện chữ, giữ ô soạn tin → Dán.' : ''), 'ok', r.textCopied ? 6500 : 4200);
                        m.close();
                        return;
                    }
                    var what = (r.count > 1 ? r.count + ' ảnh' : 'ảnh') + (r.withText ? ' + mô tả' : '');
                    var gop = r.mode === 'stitched' ? ' (ghép thành 1 ảnh dài, vì trình duyệt chỉ cho dán 1 ảnh mỗi lần)' : '';
                    var tip = r.withText ? ' Nếu Zalo chỉ dán ảnh, bấm “Sao chép mô tả” rồi dán thêm.' : '';
                    var msg = r.zalo === 'opened' ? 'Đã sao chép ' + what + gop + ' và mở Zalo — chọn cuộc trò chuyện rồi bấm Ctrl+V.'
                            : r.zalo === 'hint'   ? 'Đã sao chép ' + what + gop + '. Chưa tự mở được Zalo — hãy mở Zalo máy tính rồi bấm Ctrl+V trong khung chat.'
                            :                       'Đã sao chép ' + what + gop + ' — mở ứng dụng cần gửi rồi bấm Ctrl+V.';
                    hint.textContent = msg + tip;
                    hint.hidden = false;
                    T.toast(msg, r.zalo === 'hint' ? 'warn' : 'ok', 7000);
                }).catch(function (err) {
                    T.toast(err && err.message ? err.message : 'Không chia sẻ được ảnh.', 'err', 5200);
                }).then(function () { go.disabled = false; });
            });
        });
    }

    function doCopyDesc(id) {
        fresh(id).then(function (t) {
            if (!t) return;
            renderList();
            var m = T.modal({
                title: 'Xem trước mô tả',
                html: '<p class="pph-hint">Kiểm tra (hoặc sửa) rồi bấm <b>Sao chép</b>.</p>'
                    + '<textarea class="pph-input pph-ta" id="pph-prev-ta" rows="4"></textarea>'
                    + (t.kind === 'purchase' && !t.has_receipt
                        ? '<p class="pph-hint pph-hint-warn"><i class="fa-regular fa-clock"></i> Phiếu ảnh này chưa có phiếu Nhập mua hàng hóa tương ứng — nhập phiếu xong, mô tả sẽ tự có thêm tên hàng và số lượng.</p>' : ''),
                foot: '<button type="button" class="pph-btn pph-btn-ghost" id="pph-prev-close">Đóng</button>'
                    + '<button type="button" class="pph-btn pph-btn-primary" id="pph-prev-copy"><i class="fa-regular fa-copy"></i> Sao chép</button>'
            });
            var ta = m.body.querySelector('#pph-prev-ta');
            ta.value = t.description;
            m.foot.querySelector('#pph-prev-close').addEventListener('click', m.close);
            m.foot.querySelector('#pph-prev-copy').addEventListener('click', function () {
                T.copyText(ta.value).then(function () { T.toast('Đã sao chép mô tả.', 'ok', 2000); m.close(); },
                    function () { T.toast('Không sao chép được — hãy bôi đen và sao chép tay.', 'err'); });
            });
            setTimeout(function () { ta.focus(); ta.select(); }, 60);
        });
    }

    /**
     * Hộp XEM. Chân hộp có 3 nút: sao chép ảnh · Share · sao chép mô tả. Điện thoại: 3 nút ICON + nhãn ngắn xếp MỘT HÀNG
     * ("IMG" · "Share" · "Desc" — Desc = description = mô tả); máy tính: nhãn dài đầy đủ (CSS .pph-vl-short / .pph-vl-long).
     */
    function doView(id) {
        fresh(id).then(function (t) {
            if (!t) return;
            renderList();
            var m = T.modal({
                title: (t.supplier_short || t.supplier_name || NO_SUP) + ' · ' + t.date_vn,
                wide: true,
                html: '<p class="pph-desc pph-desc-big">' + esc(t.description) + '</p>'
                    + '<div class="pph-badges">' + statusHtml(t) + '</div>'
                    + '<div class="pph-view-grid">' + (t.files.map(function (f, i) {
                        return f.is_image
                            ? withCopy('<button type="button" class="pph-vg" data-i="' + i + '"><img src="' + esc(f.url) + '" alt="" loading="lazy">' + (f.from_receipt ? '<span class="pph-ex-tag">HDMH</span>' : '') + '</button>', f)
                            : '<a class="pph-vg pph-vg-file" href="' + esc(f.url) + '" target="_blank" rel="noopener"><i class="fa-solid fa-file-pdf"></i><span>' + esc(f.name) + '</span></a>';
                    }).join('') || '<span class="pph-muted">Chưa có ảnh</span>') + '</div>'
                    + (t.cash ? '<p class="pph-hint"><i class="fa-solid fa-link"></i> Khoản chi: ' + esc(t.cash.description) + ' · ' + money(t.cash.amount) + ' · ' + esc(t.cash.date_vn) + '</p>' : ''),
                foot: '<div class="pph-v-actions">' + actionButtons('id="pph-v-img"', 'id="pph-v-share"', 'id="pph-v-desc"', '') + '</div>'
            });
            m.body.querySelector('.pph-view-grid').addEventListener('click', function (e) {
                var b = e.target.closest('.pph-vg[data-i]');
                if (b) T.gallery(t.files, parseInt(b.getAttribute('data-i'), 10));
            });
            m.foot.querySelector('#pph-v-img').addEventListener('click', function () { doCopyImages(t, this); });
            m.foot.querySelector('#pph-v-share').addEventListener('click', function () { m.close(); doShare(t.id); });
            m.foot.querySelector('#pph-v-desc').addEventListener('click', function () { m.close(); doCopyDesc(t.id); });
        });
    }

    function doEdit(id) {
        if (!okToDiscard('Mở phiếu khác để sửa')) return;   // startEdit dọn sạch khung ảnh xem trước
        fresh(id).then(function (t) { if (t) startEdit(t); });
    }

    function doDelete(id) {
        var t = byId(id);
        if (!t) return;
        if (!window.confirm('Xóa phiếu ảnh ' + (t.supplier_short || t.supplier_name || NO_SUP) + ' ngày ' + t.date_vn + ' (' + t.file_count + ' ảnh)?\n\nẢnh của phiếu sẽ bị xóa. Hóa đơn (HDMH) đã gắn ở phiếu Nhập mua hàng hóa vẫn được giữ.')) return;
        post('delete', { id: id }).then(function (res) {
            if (!res || !res.ok) { T.toast((res && res.message) || 'Không xóa được.', 'err'); return; }
            if (S.editing && S.editing.id === id) resetForm();
            T.toast('Đã xóa phiếu.', 'ok', 2200);
            reload(0, true);
        });
    }

    /* ---- tab Chi phí: LIÊN KẾT với khoản chi ở Nhập thu chi ---- */
    function doLink(id) {
        var t = byId(id);
        if (!t) return;
        var m = T.modal({
            title: 'Liên kết với khoản chi',
            wide: true,
            html: '<p class="pph-hint">Chọn khoản chi ở <b>Nhập thu chi</b> mà phiếu ảnh này thuộc về. Khoản đã có ảnh được đánh dấu.</p>'
                + '<input type="text" class="pph-input" id="pph-lk-q" placeholder="Tìm theo diễn giải khoản chi…" autocomplete="off">'
                + '<div class="pph-lk-list" id="pph-lk-list"><p class="pph-muted">Đang tải…</p></div>',
            foot: (t.cash ? '<button type="button" class="pph-btn pph-btn-ghost" id="pph-lk-unlink"><i class="fa-solid fa-link-slash"></i> Bỏ liên kết hiện tại</button>' : '')
                + '<button type="button" class="pph-btn pph-btn-ghost" id="pph-lk-close">Đóng</button>'
        });
        var list = m.body.querySelector('#pph-lk-list'), q = m.body.querySelector('#pph-lk-q');
        function load() {
            post('link_candidates', { q: q.value.trim() }).then(function (res) {
                var rows = (res && res.items) || [];
                list.innerHTML = rows.length ? rows.map(function (c) {
                    return '<button type="button" class="pph-lk' + (t.cash_id === c.id ? ' is-cur' : '') + '" data-id="' + c.id + '">'
                         + '<span class="pph-lk-main"><b>' + esc(c.description) + '</b><small>' + esc(c.date_vn) + ' · ' + esc(c.account) + '</small></span>'
                         + '<span class="pph-lk-amt">' + money(c.amount) + '</span>'
                         + (t.cash_id === c.id ? '<span class="pph-badge pph-badge-ok">đang nối</span>'
                            : c.linked ? '<span class="pph-badge" title="Đã có phiếu ảnh nối với khoản này">' + c.linked + ' phiếu</span>' : '')
                         + '</button>';
                }).join('') : '<p class="pph-muted">Không thấy khoản chi nào.</p>';
            });
        }
        load();
        q.addEventListener('input', debounce(load, 250));
        m.foot.querySelector('#pph-lk-close').addEventListener('click', m.close);
        var un = m.foot.querySelector('#pph-lk-unlink');
        function apply(cashId) {
            post('link', { id: id, cash_id: cashId }).then(function (res) {
                if (!res || !res.ok) { T.toast((res && res.message) || 'Không liên kết được.', 'err'); return; }
                m.close();
                T.toast(cashId ? 'Đã liên kết với khoản chi.' : 'Đã bỏ liên kết.', 'ok', 2200);
                reload(0, true);
            });
        }
        if (un) un.addEventListener('click', function () { apply(0); });
        list.addEventListener('click', function (e) {
            var b = e.target.closest('.pph-lk');
            if (b) apply(parseInt(b.getAttribute('data-id'), 10));
        });
        setTimeout(function () { q.focus(); }, 80);
    }

    el.list.addEventListener('click', function (e) {
        var a = e.target.closest('[data-act]');
        if (!a) return;
        var card = a.closest('.pph-item');
        if (!card) return;
        e.preventDefault();
        var id = parseInt(card.getAttribute('data-id'), 10);
        var t = byId(id);
        switch (a.getAttribute('data-act')) {
            case 'view':     doView(id); break;
            case 'edit':     doEdit(id); break;
            case 'del':      doDelete(id); break;
            case 'copyimg':  if (t) doCopyImages(t, a); break;
            case 'share':    doShare(id); break;
            case 'copydesc': doCopyDesc(id); break;
            case 'link':     doLink(id); break;
            case 'gal':      if (t) T.gallery(t.files, parseInt(a.getAttribute('data-i'), 10) || 0); break;
            case 'supname':                                            // điện thoại: bấm tên NCC -> popover tên đầy đủ (bấm lại = tắt)
                if (pop && popAnchor === a) hidePop(); else showNamePop(a, a.getAttribute('data-name'));
                break;
        }
    });

    /* ------------------------------------------------------------ bộ lọc */
    el.filterToggle.addEventListener('click', function () { el.filter.classList.toggle('open'); });
    var filterSoon = debounce(function () { S.page = 1; reload(); }, 280);
    el.fQ.addEventListener('input', function () { S.filter.q = el.fQ.value.trim(); filterSoon(); });
    el.fFrom.addEventListener('change', function () { S.filter.from = el.fFrom.value; S.page = 1; reload(); });
    el.fTo.addEventListener('change', function () { S.filter.to = el.fTo.value; S.page = 1; reload(); });
    el.fSup.addEventListener('input', function () { if (!el.fSup.value.trim() && S.filter.sup) { S.filter.sup = null; S.page = 1; reload(); } });
    function resetFilter(noReload) {
        S.filter = { sup: null, q: '', from: '', to: '' };
        el.fSup.value = ''; el.fQ.value = ''; el.fFrom.value = ''; el.fTo.value = '';
        S.page = 1;
        if (!noReload) reload();
    }
    el.fReset.addEventListener('click', function () { resetFilter(); });

    /* ------------------------------------------------------------ 2 tab */
    function applyKindText() {
        var chi = S.kind === 'expense';
        el.supInput.placeholder = chi ? 'Tìm NCC chi phí…' : 'Tìm theo tên viết tắt…';
        el.fSup.placeholder = 'Tất cả nhà cung cấp';
    }
    // Đổi tab đang xem: nút tab + chữ gợi ý + lịch sử. KHÔNG đụng vào form.
    function showTab(kind) {
        S.kind = kind;
        el.tabs.querySelectorAll('.pph-tab').forEach(function (x) {
            var on = x.getAttribute('data-kind') === kind; x.classList.toggle('on', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        document.body.setAttribute('data-pph-kind', S.kind);
        applyKindText();
        resetFilter(true);
        el.list.innerHTML = '<div class="pph-empty"><p>Đang tải…</p></div>';
        el.pager.innerHTML = '';
        reload();
    }
    el.tabs.addEventListener('click', function (e) {
        var b = e.target.closest('.pph-tab');
        if (!b || S.saving || b.getAttribute('data-kind') === S.kind) return;
        var kind = b.getAttribute('data-kind');
        if (S.editing) {
            // Đang sửa: không bỏ gì cả — chuyển (hoặc thôi chuyển) chính phiếu này. Mỗi tab một sổ NCC nên nhớ NCC riêng từng tab.
            S.supByKind[S.kind] = S.sup;
            showTab(kind);
            setSupplier(S.supByKind[kind] || null);
            renderExisting();
            renderMove();
            return;
        }
        if (!okToDiscard('Chuyển tab')) return;         // phiếu MỚI: chuyển tab là bỏ ảnh đang chờ lưu như trước
        showTab(kind);
        resetForm();
    });

    /* ------------------------------------------------------------ khởi động */
    // Người có "Sửa trong ngày" / "Xóa trong ngày" KHÔNG có dòng ghi chú (user 1/12/2026: "tự hiểu ngầm") — chỉ thấy form/nút đúng quyền;
    // nút ẩn theo từng phiếu (t.can_edit / t.can_del) và máy chủ báo lý do khi bị chặn. Ghi chú còn lại duy nhất là cho người CHỈ XEM
    // hoàn toàn (không có cửa hẹp nào), vì với họ form biến mất và cần một câu giải thích.
    if (!CFG.canEdit) {
        var sc = CFG.scope || {};
        if (!sc.edit_today && !sc.delete_today) {
            var note = document.createElement('p');
            note.className = 'pph-note';
            note.innerHTML = 'Bạn đang ở chế độ <b>chỉ xem</b> — xem, sao chép ảnh và mô tả được; không tạo/sửa/xóa phiếu.';
            el.form.parentNode.insertBefore(note, el.form);
        }
        if (!CFG.canCreate) { el.form.hidden = true; document.body.classList.add('pph-readonly'); }   // lớp chỉ để CSS không kéo dãn thẻ trái khi không có form
    }
    document.body.setAttribute('data-pph-kind', S.kind);
    applyKindText();
    resetForm();
    renderList();
})();
