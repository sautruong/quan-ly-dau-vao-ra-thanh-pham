/**
 * activity_log.js — "Nhật ký chi tiết" của view Nhập sản lượng sản xuất.
 * Nút "Nhật ký" ở hàng tiêu đề "Lịch sử" → mở TOÀN MÀN HÌNH (thiết kế cho điện thoại), nút ✕ ở góc trên trái
 * (và phím Back của điện thoại / Esc) để đóng, trở lại trang nhập. Mỗi hoạt động là 1 thẻ:
 *   hàng 1: ai làm + lúc nào bấm (giờ hệ thống tự ghi)
 *   hàng 2: hành động (Thêm/Sửa/...) trái — "Phiếu <ngày giờ ghi trên phiếu>" phải
 *   hàng 3: sản phẩm trái — số lượng phải
 * PHÂN TRANG theo số trang (20 dòng/trang) ở thanh chân màn hình. Dữ liệu từ action activity_log
 * (chỉ người xem được view này).
 */
(function () {
    'use strict';

    var openBtn = document.getElementById('act-log-open');
    var root = document.getElementById('actlog');
    if (!openBtn || !root) return;

    var listEl = document.getElementById('actlog-list');
    var closeBtn = document.getElementById('actlog-close');
    var refreshBtn = document.getElementById('actlog-refresh');
    var chips = root.querySelectorAll('.actlog-chip');
    var bodyEl = root.querySelector('.actlog-body');
    var subEl = root.querySelector('.actlog-title small');
    var pagerEl = document.getElementById('actlog-pager');
    var pgInfo = document.getElementById('actlog-pg-info');
    var pgBtns = document.getElementById('actlog-pg-btns');
    var base = (window.INVENTORY_CONFIG && window.INVENTORY_CONFIG.baseUrl) || '?mod=inventory_management&controllers=inventory_management&action=';
    var subBase = subEl ? subEl.textContent : '';
    var PER = 20;

    var state = { act: '', items: [], page: 1, want: 1, pages: 1, total: 0, loading: false, today: '', pushed: false, seq: 0 };

    /* nhãn + kiểu cho từng loại hoạt động */
    var ACT = {
        create:     { label: 'Thêm',   cls: 'create' },
        overwrite:  { label: 'Ghi đè', cls: 'overwrite' },
        edit:       { label: 'Sửa',    cls: 'edit' },
        'delete':   { label: 'Xoá',    cls: 'delete' },
        remove_day: { label: 'Gỡ',     cls: 'remove' }
    };
    var WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /* "2026-12-15 08:30:05" → các phần, không qua Date() để khỏi lệch múi giờ */
    function parts(dt) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(dt || ''));
        return m ? { y: m[1], mo: m[2], d: m[3], h: m[4] || '00', mi: m[5] || '00' } : null;
    }
    function hm(dt) { var p = parts(dt); return p ? p.h + ':' + p.mi : ''; }
    function dmHm(dt) { var p = parts(dt); return p ? p.d + '/' + p.mo + ' ' + p.h + ':' + p.mi : ''; }
    function dateKey(dt) { var p = parts(dt); return p ? p.y + '-' + p.mo + '-' + p.d : ''; }

    function addDays(key, n) {
        var p = parts(key);
        if (!p) return '';
        var t = new Date(Date.UTC(+p.y, +p.mo - 1, +p.d + n));
        var z = function (x) { return (x < 10 ? '0' : '') + x; };
        return t.getUTCFullYear() + '-' + z(t.getUTCMonth() + 1) + '-' + z(t.getUTCDate());
    }
    function dayLabel(key) {
        var p = parts(key);
        if (!p) return '';
        if (key === state.today) return 'Hôm nay · ' + p.d + '/' + p.mo + '/' + p.y;
        if (key === addDays(state.today, -1)) return 'Hôm qua · ' + p.d + '/' + p.mo + '/' + p.y;
        var wd = WEEKDAY[new Date(Date.UTC(+p.y, +p.mo - 1, +p.d)).getUTCDay()];
        return wd + ' · ' + p.d + '/' + p.mo + '/' + p.y;
    }

    function fmtQty(n) {
        var v = parseFloat(n);
        if (isNaN(v)) return '';
        return (Math.round(v * 100) / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
    }

    function colorFor(name) {
        var h = 0, s = String(name || '?');
        for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
        return 'hsl(' + h + ',48%,42%)';
    }
    function avatar(it) {
        var name = it.user_name || 'Không rõ';
        if (it.avatar) {
            return '<span class="al-av has-img"><img src="' + esc(it.avatar) + '" alt="" loading="lazy"></span>';
        }
        var ch = name.trim().charAt(0).toUpperCase() || '?';
        return '<span class="al-av" style="background:' + colorFor(name) + '">' + esc(ch) + '</span>';
    }

    /* khối số lượng (canh phải ở hàng sản phẩm) theo từng loại hoạt động */
    function qtyBlock(it) {
        var u = it.unit ? ' <small>' + esc(it.unit) + '</small>' : '';
        var b = it.qty_before, a = it.qty_after;
        if (it.action === 'create') {
            return '<div class="al-qty is-up">+' + fmtQty(a) + u + '</div>';
        }
        if (it.action === 'delete' || it.action === 'remove_day') {
            if (!b) return '';              // gỡ sản phẩm chưa có số nào → không hiện "−0"
            return '<div class="al-qty is-down">−' + fmtQty(b) + u + '</div>';
        }
        /* edit / overwrite: trước → sau (+ chênh lệch) */
        if (b == null || a == null) return '';
        var d = Math.round((a - b) * 100) / 100;
        if (d === 0) {                      // chỉ đổi diễn giải / giờ ghi, số lượng giữ nguyên
            return '<div class="al-qty"><span>' + fmtQty(a) + '</span>' + u + ' <span class="al-same">không đổi</span></div>';
        }
        var delta = '<span class="al-delta ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '−') + fmtQty(Math.abs(d)) + '</span>';
        return '<div class="al-qty"><span class="al-old">' + fmtQty(b) + '</span> <span class="al-arrow">→</span> ' +
            '<span>' + fmtQty(a) + '</span>' + u + ' ' + delta + '</div>';
    }

    /* "Phiếu <ngày giờ ghi>" ở hàng hành động. Sửa mà đổi giờ ghi → "Phiếu 15/12 14:34 → 13:34". */
    function slipText(it) {
        if (!it.record_at) return '';
        var t = dmHm(it.record_at);
        if (it.action === 'edit' && it.record_at_before) {
            var same = dateKey(it.record_at_before) === dateKey(it.record_at);
            t = dmHm(it.record_at_before) + ' → ' + (same ? hm(it.record_at) : dmHm(it.record_at));
        }
        return '<span class="al-slip" title="Ngày giờ ghi trên phiếu"><span class="al-k">Phiếu</span> ' + esc(t) + '</span>';
    }

    function subLines(it) {
        var out = [];
        if (it.action === 'create' || it.action === 'overwrite') {
            if (it.note_after) out.push('<span class="al-k">Diễn giải</span> ' + esc(it.note_after));
        } else if (it.action === 'edit') {
            if (it.note_before != null || it.note_after != null) {
                out.push('<span class="al-k">Diễn giải</span> ' + esc(it.note_before || '(trống)') + ' → ' + esc(it.note_after || '(trống)'));
            }
        } else if (it.action === 'delete') {
            if (it.note_before) out.push('<span class="al-k">Diễn giải</span> ' + esc(it.note_before));
        }
        if (it.detail) out.push(esc(it.detail));
        return out.length ? '<div class="al-sub">' + out.join('<br>') + '</div>' : '';
    }

    function card(it) {
        var meta = ACT[it.action] || { label: it.action, cls: 'other' };
        return '<article class="actlog-card">' +
            '<div class="al-head">' + avatar(it) +
            '<span class="al-who">' + esc(it.user_name || 'Không rõ') + '</span>' +
            '<time class="al-time" title="Lúc người dùng bấm thao tác">lúc ' + esc(hm(it.logged_at)) + '</time></div>' +
            '<div class="al-row al-row-meta"><span class="al-chip ' + meta.cls + '">' + esc(meta.label) + '</span>' + slipText(it) + '</div>' +
            '<div class="al-row al-row-main"><div class="al-prod">' + esc(it.product_name || 'Sản phẩm đã xoá') + '</div>' + qtyBlock(it) + '</div>' +
            subLines(it) + '</article>';
    }

    /* ---------- phân trang ---------- */
    function pageNumbers(p, n) {
        var want = {}, nums = [], i;
        [1, p - 1, p, p + 1, n].forEach(function (x) { if (x >= 1 && x <= n) want[x] = 1; });
        for (i in want) nums.push(+i);
        nums.sort(function (a, b) { return a - b; });
        var out = [];
        nums.forEach(function (x, k) {
            if (k) {
                var gap = x - nums[k - 1];
                if (gap === 2) out.push(x - 1);          // chỉ thiếu đúng 1 số → hiện luôn, khỏi dấu …
                else if (gap > 2) out.push(0);           // 0 = dấu …
            }
            out.push(x);
        });
        return out;
    }

    function renderPager() {
        if (state.pages <= 1) { pagerEl.hidden = true; return; }
        var p = state.page, n = state.pages;
        var from = (p - 1) * PER + 1, to = Math.min(state.total, p * PER);
        pgInfo.textContent = from + '–' + to + ' / ' + state.total + ' hoạt động';
        var html = '<button type="button" class="pg-btn pg-nav" data-p="' + (p - 1) + '" aria-label="Trang trước"' + (p <= 1 ? ' disabled' : '') + '>' +
            '<i class="fa-solid fa-chevron-left"></i></button>';
        pageNumbers(p, n).forEach(function (x) {
            if (!x) { html += '<span class="pg-dots" aria-hidden="true">…</span>'; return; }
            html += '<button type="button" class="pg-btn' + (x === p ? ' is-on' : '') + '" data-p="' + x + '" aria-label="Trang ' + x + '"' +
                (x === p ? ' aria-current="page"' : '') + '>' + x + '</button>';
        });
        html += '<button type="button" class="pg-btn pg-nav" data-p="' + (p + 1) + '" aria-label="Trang sau"' + (p >= n ? ' disabled' : '') + '>' +
            '<i class="fa-solid fa-chevron-right"></i></button>';
        pgBtns.innerHTML = html;
        pagerEl.hidden = false;
    }

    function render() {
        listEl.classList.remove('is-loading');
        if (subEl) subEl.textContent = state.total > 0 ? subBase + ' · ' + state.total + ' hoạt động' : subBase;
        if (!state.items.length) {
            listEl.innerHTML = '<div class="actlog-empty"><i class="fa-regular fa-clipboard"></i>' +
                '<p>Chưa có hoạt động nào' + (state.act ? ' thuộc loại này' : '') + '.</p>' +
                '<small>Nhật ký ghi lại từ lúc bật tính năng; các thao tác trước đó không có.</small></div>';
            pagerEl.hidden = true;
            return;
        }
        var html = '', lastDay = '';
        state.items.forEach(function (it) {
            var k = dateKey(it.logged_at);
            if (k !== lastDay) {
                lastDay = k;
                html += '<h3 class="actlog-day">' + esc(dayLabel(k)) + '</h3>';
            }
            html += card(it);
        });
        listEl.innerHTML = html;
        renderPager();
    }

    function showError(msg) {
        listEl.classList.remove('is-loading');
        listEl.innerHTML = '<div class="actlog-error"><p>' + esc(msg || 'Không tải được nhật ký.') + '</p>' +
            '<button type="button" class="actlog-retry" id="actlog-retry">Thử lại</button></div>';
        pagerEl.hidden = true;
        var r = document.getElementById('actlog-retry');
        if (r) r.addEventListener('click', function () { load(state.want || 1); });
    }

    /* page: số trang cần tải. Đang có nội dung → mờ đi chờ tải (khỏi nháy trống); chưa có → "Đang tải…". */
    function load(page) {
        var seq = ++state.seq;
        state.loading = true;
        state.want = page || 1;
        if (state.items.length) {
            listEl.classList.add('is-loading');
        } else {
            listEl.innerHTML = '<div class="actlog-empty"><p>Đang tải…</p></div>';
            pagerEl.hidden = true;
        }
        var qs = '&act=' + encodeURIComponent(state.act) + '&page=' + (page || 1) + '&limit=' + PER;
        fetch(base + 'activity_log' + qs, { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (seq !== state.seq) return;            // đã đổi bộ lọc/trang/đóng mở lại → bỏ kết quả cũ
                state.loading = false;
                if (!res || !res.ok) { state.items = []; showError(res && res.message); return; }
                state.today = res.today || state.today;
                state.items = res.items || [];
                state.page = res.page || 1;
                state.pages = res.pages || 1;
                state.total = res.total || 0;
                render();
                bodyEl.scrollTop = 0;
            })
            .catch(function () {
                if (seq !== state.seq) return;
                state.loading = false;
                state.items = [];
                showError('Không tải được nhật ký. Kiểm tra kết nối rồi thử lại.');
            });
    }

    /* ---------- mở / đóng ---------- */
    function show() {
        root.hidden = false;
        document.documentElement.classList.add('actlog-lock');
        if (!state.pushed) {            // để phím Back của điện thoại đóng nhật ký thay vì rời trang
            try { history.pushState({ actlog: 1 }, ''); state.pushed = true; } catch (e) { state.pushed = false; }
        }
        bodyEl.scrollTop = 0;
        state.items = [];
        load(1);
        try { root.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }   // vào khung, không vào nút ✕
    }
    function hide() {
        if (root.hidden) return;
        root.hidden = true;
        state.seq++;                    // huỷ phản hồi đang chờ
        document.documentElement.classList.remove('actlog-lock');
        try { openBtn.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
    }
    function requestClose() {
        if (state.pushed) { history.back(); }   // popstate sẽ gọi hide()
        else { hide(); }
    }

    openBtn.addEventListener('click', show);
    closeBtn.addEventListener('click', requestClose);
    refreshBtn.addEventListener('click', function () { load(state.page || 1); });
    pgBtns.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.pg-btn') : null;
        if (!b || b.disabled || b.classList.contains('is-on')) return;
        var p = parseInt(b.getAttribute('data-p'), 10);
        if (p >= 1 && p <= state.pages) load(p);
    });
    window.addEventListener('popstate', function () { state.pushed = false; hide(); });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !root.hidden) { e.preventDefault(); requestClose(); }
    });
    Array.prototype.forEach.call(chips, function (c) {
        c.addEventListener('click', function () {
            state.act = c.getAttribute('data-act') || '';
            Array.prototype.forEach.call(chips, function (x) {
                x.setAttribute('aria-pressed', x === c ? 'true' : 'false');
            });
            state.items = [];
            load(1);
        });
    });
})();
