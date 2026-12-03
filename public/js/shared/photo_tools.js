/*
 * photo_tools.js — công cụ ẢNH dùng chung cho "Hình ảnh mua hàng" (purchase_photos) và "Nhập thu chi" (cash_transactions).
 *
 *   PhotoTools.esc(s)                      thoát HTML
 *   PhotoTools.toast(msg, kind, ms)        thông báo nổi ở đáy màn ('ok' | 'warn' | 'err')
 *   PhotoTools.modal({title, html, foot, wide, onClose}) -> {root, body, foot, close}   hộp thoại (điện thoại: trượt từ đáy lên)
 *   PhotoTools.gallery(files, startIdx)    xem ảnh toàn màn: vuốt/mũi tên/phím ←→, Esc đóng. files = [{url, is_image, name}]
 *                                          MÁY TÍNH (chuột): lăn = phóng/thu quanh con trỏ, nhấn giữ + kéo = xê dịch, nháy đúp = phóng/về vừa khung,
 *                                          nút xoay trái/phải + tải xuống (tệp gốc) ở thanh trên. Điện thoại giữ nguyên: vuốt ngang, chạm để phóng.
 *   PhotoTools.isDesk()                    true khi con trỏ chính là chuột (hover + pointer mịn) — nơi gọi dùng để quyết bật công cụ xem ảnh
 *   PhotoTools.copyImages(urls)            sao chép ảnh vào bộ nhớ tạm (xem ghi chú bên dưới) -> Promise<{mode, count}>
 *   PhotoTools.share({urls, text, openZalo}) "Share": điện thoại = khay chia sẻ (ảnh + mô tả, mô tả còn chép sẵn vào bộ nhớ tạm);
 *                                          máy tính = sao chép ảnh + mô tả rồi (tuỳ chọn) MỞ ZALO MÁY TÍNH
 *                                          -> Promise<{mode, count, withText, textCopied, zalo}>
 *   PhotoTools.copyText(text)              sao chép chữ -> Promise
 *   PhotoTools.downscale(file)             thu nhỏ ảnh chụp từ điện thoại trước khi tải lên -> Promise<File>
 *   PhotoTools.pasteImages(e)              lấy ảnh từ sự kiện paste -> File[]
 *
 * VÌ SAO "SAO CHÉP NHIỀU ẢNH" KHÔNG DÁN RA N ẢNH RỜI: Clipboard API của trình duyệt (Chrome/Edge/Safari) chỉ cho ghi MỘT
 * ClipboardItem mỗi lần ("Support for multiple ClipboardItems is not implemented"), nên không có cách web nào để Ctrl+V ra
 * nhiều ảnh riêng biệt. Cách làm ở đây:
 *   · 1 ảnh                          -> sao chép đúng ảnh đó.
 *   · nhiều ảnh, điện thoại          -> mở khay chia sẻ của máy (navigator.share với nhiều tệp) -> chọn Zalo gửi được TỪNG ảnh.
 *   · nhiều ảnh, máy tính / không có khay chia sẻ -> GHÉP các ảnh thành 1 ảnh dài (xếp dọc) rồi sao chép; Ctrl+V dán ra 1 ảnh.
 */
(function () {
    'use strict';

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /* ------------------------------------------------------------ toast */
    var toastEl = null, toastTimer = 0;
    function toast(msg, kind, ms) {
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.className = 'pt-toast';
            toastEl.setAttribute('role', 'status');
            toastEl.setAttribute('aria-live', 'polite');
            document.body.appendChild(toastEl);
        }
        toastEl.className = 'pt-toast pt-toast-' + (kind || 'ok');
        toastEl.textContent = String(msg == null ? '' : msg);
        // ép reflow để hiệu ứng chạy lại khi bấm liên tiếp
        void toastEl.offsetWidth;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 3200);
    }

    /* ------------------------------------------------------------ modal */
    var modalStack = [];
    function modal(opts) {
        opts = opts || {};
        var mask = document.createElement('div');
        mask.className = 'pt-mask';
        mask.innerHTML =
            '<div class="pt-modal' + (opts.wide ? ' pt-modal-wide' : '') + '" role="dialog" aria-modal="true">'
          +   '<div class="pt-modal-head"><h3>' + esc(opts.title || '') + '</h3>'
          +   '<button type="button" class="pt-modal-x" aria-label="Đóng">&times;</button></div>'
          +   '<div class="pt-modal-body"></div>'
          +   '<div class="pt-modal-foot"' + (opts.foot ? '' : ' hidden') + '></div>'
          + '</div>';
        document.body.appendChild(mask);
        var box  = mask.querySelector('.pt-modal');
        var body = mask.querySelector('.pt-modal-body');
        var foot = mask.querySelector('.pt-modal-foot');
        if (opts.html != null) body.innerHTML = opts.html;
        if (opts.foot) foot.innerHTML = opts.foot;
        document.body.classList.add('pt-lock');

        var closed = false;
        var api = {
            root: mask, box: box, body: body, foot: foot,
            close: function () {
                if (closed) return;
                closed = true;
                document.removeEventListener('keydown', onKey, true);
                mask.remove();
                modalStack = modalStack.filter(function (m) { return m !== api; });
                if (!modalStack.length) document.body.classList.remove('pt-lock');
                if (typeof opts.onClose === 'function') opts.onClose();
            }
        };
        function onKey(e) {
            if (e.key === 'Escape' && modalStack[modalStack.length - 1] === api) { e.stopPropagation(); api.close(); }
        }
        document.addEventListener('keydown', onKey, true);
        mask.addEventListener('mousedown', function (e) { if (e.target === mask) api.close(); });
        mask.querySelector('.pt-modal-x').addEventListener('click', api.close);
        modalStack.push(api);
        return api;
    }

    /* ------------------------------------------------------------ gallery */
    var galEl = null;
    // MÁY TÍNH = con trỏ chính là chuột (hover + pointer mịn). Điện thoại / máy bảng cảm ứng KHÔNG đổi: vuốt ngang, chạm để phóng.
    function isDesk() {
        return !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    }
    function closeGallery() {
        if (!galEl) return;
        document.removeEventListener('keydown', galKey, true);
        if (galEl._off) galEl._off();
        galEl.remove();
        galEl = null;
        if (!modalStack.length) document.body.classList.remove('pt-lock');
    }
    function galKey(e) {
        if (!galEl) return;
        if (e.key === 'Escape') { e.stopPropagation(); closeGallery(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); galEl._go(1); }
        else if (e.key === 'ArrowLeft')  { e.preventDefault(); galEl._go(-1); }
    }
    function gallery(files, start) {
        files = (files || []).filter(function (f) { return f && f.url; });
        if (!files.length) return;
        closeGallery();
        var desk = isDesk();
        var ov = document.createElement('div');
        ov.className = 'pt-gal' + (desk ? ' pt-gal-desk' : '');
        ov.innerHTML =
            '<div class="pt-gal-bar">'
          +   '<span class="pt-gal-count"></span>'
          +   (desk
              ? '<button type="button" class="pt-gal-tool pt-gal-rl" title="Xoay trái" aria-label="Xoay trái"><i class="fa-solid fa-rotate-left"></i></button>'
              + '<button type="button" class="pt-gal-tool pt-gal-rr" title="Xoay phải" aria-label="Xoay phải"><i class="fa-solid fa-rotate-right"></i></button>'
              + '<button type="button" class="pt-gal-tool pt-gal-dl" title="Tải xuống" aria-label="Tải xuống"><i class="fa-solid fa-download"></i></button>'
              : '')
          +   '<a class="pt-gal-open" target="_blank" rel="noopener" title="Mở ảnh gốc"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>'
          +   '<button type="button" class="pt-gal-x" aria-label="Đóng">&times;</button>'
          + '</div>'
          + '<div class="pt-gal-strip"></div>'
          + (files.length > 1
              ? '<button type="button" class="pt-gal-nav pt-gal-prev" aria-label="Ảnh trước"><i class="fa-solid fa-chevron-left"></i></button>'
              + '<button type="button" class="pt-gal-nav pt-gal-next" aria-label="Ảnh sau"><i class="fa-solid fa-chevron-right"></i></button>'
              : '');
        var strip = ov.querySelector('.pt-gal-strip');
        files.forEach(function (f) {
            var s = document.createElement('div');
            s.className = 'pt-gal-slide';
            if (f.is_image === false) {
                s.innerHTML = '<a class="pt-gal-file" href="' + esc(f.url) + '" target="_blank" rel="noopener">'
                            + '<i class="fa-solid fa-file-pdf"></i><span>' + esc(f.name || 'Mở tệp') + '</span></a>';
            } else {
                var im = document.createElement('img');
                im.src = f.url; im.alt = f.name || ''; im.draggable = false;
                if (desk) {
                    s._im = im; s._st = { zoom: 1, rot: 0, tx: 0, ty: 0 };   // trạng thái xem của RIÊNG ảnh này
                    im.addEventListener('load', function () { render(s); });
                } else {
                    im.addEventListener('click', function () { s.classList.toggle('zoom'); });   // điện thoại: chạm để phóng to/thu nhỏ
                }
                s.appendChild(im);
            }
            strip.appendChild(s);
        });
        document.body.appendChild(ov);
        document.body.classList.add('pt-lock');
        galEl = ov;

        var cnt = ov.querySelector('.pt-gal-count');
        var open = ov.querySelector('.pt-gal-open');
        var rl = ov.querySelector('.pt-gal-rl'), rr = ov.querySelector('.pt-gal-rr'), dl = ov.querySelector('.pt-gal-dl');
        var slides = [].slice.call(strip.children);
        var idx = Math.max(0, Math.min(files.length - 1, start | 0));

        /* ---- MÁY TÍNH: lăn chuột phóng/thu quanh con trỏ · nhấn giữ + kéo để xê dịch · xoay trái/phải · tải xuống ---- */
        var ZMAX = 8;            // phóng tối đa (so với mức vừa khung)
        function padBottom(s) { return parseFloat(getComputedStyle(s).paddingBottom) || 0; }
        // Vẽ trạng thái {zoom, rot, tx, ty} của 1 ảnh. Mức phóng = vừa-khung x zoom; xoay 90° thì thu lại cho vừa hộp đã xoay;
        // vị trí bị kẹp để ảnh không trôi khỏi khung (chiều nào ảnh nhỏ hơn khung thì luôn nằm giữa chiều đó).
        function render(s) {
            var im = s && s._im;
            if (!im) return;
            var st = s._st, w0 = im.offsetWidth, h0 = im.offsetHeight;
            var W = s.clientWidth, H = s.clientHeight - padBottom(s);
            var odd = ((Math.round(st.rot / 90) % 2) + 2) % 2 === 1;
            var bw = odd ? h0 : w0, bh = odd ? w0 : h0;
            var fit = (odd && bw > 0 && bh > 0) ? Math.min(1, W / bw, H / bh) : 1;
            var sc = fit * st.zoom;
            var mx = Math.max(0, (bw * sc - W) / 2), my = Math.max(0, (bh * sc - H) / 2);
            st.tx = Math.max(-mx, Math.min(mx, st.tx));
            st.ty = Math.max(-my, Math.min(my, st.ty));
            im.style.transform = 'translate(' + st.tx + 'px,' + st.ty + 'px) rotate(' + st.rot + 'deg) scale(' + sc + ')';
            s.classList.toggle('can-pan', mx > 0.5 || my > 0.5);
        }
        function resetView(s) {          // rời ảnh nào thì ảnh đó về lại vừa khung (không có hiệu ứng chuyển)
            var im = s && s._im;
            if (!im) return;
            s._st.zoom = 1; s._st.rot = 0; s._st.tx = 0; s._st.ty = 0;
            im.style.transition = 'none'; render(s); void im.offsetWidth; im.style.transition = '';
        }
        function zoomAt(s, z, cx, cy) {   // đổi mức phóng sao cho điểm đang nằm dưới con trỏ đứng yên
            var st = s._st, r = s.getBoundingClientRect();
            var ox = cx - (r.left + s.clientWidth / 2), oy = cy - (r.top + (s.clientHeight - padBottom(s)) / 2);
            var k = z / st.zoom;
            st.zoom = z;
            if (z <= 1.0001) { st.zoom = 1; st.tx = 0; st.ty = 0; }
            else { st.tx = ox + (st.tx - ox) * k; st.ty = oy + (st.ty - oy) * k; }
            render(s);
        }
        function onWheel(e) {
            var s = e.currentTarget;
            if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;     // vuốt ngang trên bàn di chuột: vẫn chuyển ảnh như cũ
            e.preventDefault();
            var d = e.deltaY * (e.deltaMode === 1 ? 33 : (e.deltaMode === 2 ? 400 : 1));
            d = Math.max(-300, Math.min(300, d));
            zoomAt(s, Math.max(1, Math.min(ZMAX, s._st.zoom * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0016)))), e.clientX, e.clientY);
        }
        function onDbl(e) {              // nháy đúp: đang phóng thì về vừa khung, chưa thì phóng 2,5 lần quanh chỗ trỏ
            var s = e.currentTarget, st = s._st;
            e.preventDefault();
            if (st.zoom > 1.05) { st.zoom = 1; st.tx = 0; st.ty = 0; render(s); }
            else zoomAt(s, 2.5, e.clientX, e.clientY);
        }
        // Một cú kéo KHÔNG được coi là "bấm ra ngoài để đóng": cờ này được bật khi nhấn xuống ảnh/nút hoặc khi vừa kéo xong,
        // và được dùng (rồi xoá) ở lần click kế tiếp.
        var noClose = false, drag = null;
        function onDown(e) {
            if (e.pointerType === 'touch' || e.button !== 0) return;
            var s = e.currentTarget;
            if (!s.classList.contains('can-pan')) return;     // ảnh đang vừa khung: không có gì để kéo
            drag = { s: s, id: e.pointerId, x: e.clientX, y: e.clientY, tx: s._st.tx, ty: s._st.ty, moved: false };
            try { s.setPointerCapture(e.pointerId); } catch (x) {}
            e.preventDefault();
        }
        function onMove(e) {
            if (!drag || e.pointerId !== drag.id) return;
            var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (!drag.moved) {
                if (Math.abs(dx) + Math.abs(dy) < 4) return;   // chưa đủ xa: vẫn là một cú bấm
                drag.moved = true;
                drag.s.classList.add('is-dragging');
            }
            drag.s._st.tx = drag.tx + dx;
            drag.s._st.ty = drag.ty + dy;
            render(drag.s);
        }
        function onUp(e) {
            if (!drag || e.pointerId !== drag.id) return;
            if (drag.moved) noClose = true;
            drag.s.classList.remove('is-dragging');
            try { drag.s.releasePointerCapture(drag.id); } catch (x) {}
            drag = null;
        }
        function rotate(d) {
            var s = slides[idx];
            if (s && s._im) { s._st.rot += d; render(s); }
        }
        function fileName(f, i) {
            var n = String(f.name || '').trim();
            if (!n) { try { n = decodeURIComponent(String(f.url).split('#')[0].split('?')[0].split('/').pop()); } catch (x) { n = ''; } }
            return n || ('tep-' + (i + 1));
        }
        function download() {            // tải TỆP GỐC của ảnh đang xem (không áp góc xoay/mức phóng)
            var f = files[idx];
            if (!f) return;
            var a = document.createElement('a');
            a.href = f.url; a.download = fileName(f, idx); a.target = '_blank'; a.rel = 'noopener';
            a.style.display = 'none';
            document.body.appendChild(a); a.click(); a.remove();
        }
        if (desk) {
            slides.forEach(function (s) {
                if (!s._im) return;
                s.addEventListener('wheel', onWheel, { passive: false });
                s.addEventListener('pointerdown', onDown);
                s.addEventListener('dblclick', onDbl);
            });
            ov.addEventListener('pointermove', onMove);
            ov.addEventListener('pointerup', onUp);
            ov.addEventListener('pointercancel', onUp);
            rl.addEventListener('click', function () { rotate(-90); });
            rr.addEventListener('click', function () { rotate(90); });
            dl.addEventListener('click', download);
            var onResize = function () { slides.forEach(render); };
            window.addEventListener('resize', onResize);
            ov._off = function () { window.removeEventListener('resize', onResize); };
        }

        function paint() {
            cnt.textContent = (idx + 1) + ' / ' + files.length;
            open.href = files[idx].url;
            if (rl) rl.hidden = rr.hidden = !slides[idx]._im;   // tệp không phải ảnh (PDF…) thì không có nút xoay
        }
        function go(d) {
            var n = Math.max(0, Math.min(files.length - 1, idx + d));
            strip.scrollTo({ left: n * strip.clientWidth, behavior: 'smooth' });
        }
        ov._go = go;
        strip.addEventListener('scroll', function () {
            var n = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth));
            if (n !== idx && n >= 0 && n < files.length) {
                var old = slides[idx];
                idx = n; paint();
                if (desk) resetView(old);
            }
        }, { passive: true });
        ov.querySelector('.pt-gal-x').addEventListener('click', closeGallery);
        var pv = ov.querySelector('.pt-gal-prev'), nx = ov.querySelector('.pt-gal-next');
        if (pv) pv.addEventListener('click', function () { go(-1); });
        if (nx) nx.addEventListener('click', function () { go(1); });
        function isBg(t) { return t === strip || t.classList.contains('pt-gal-slide'); }
        strip.addEventListener('pointerdown', function (e) { noClose = !isBg(e.target); }, true);
        strip.addEventListener('click', function (e) {
            var keep = noClose;
            noClose = false;
            if (!keep && isBg(e.target)) closeGallery();
        });
        document.addEventListener('keydown', galKey, true);
        paint();
        strip.scrollLeft = idx * strip.clientWidth;
    }

    /* ------------------------------------------------------------ ảnh -> blob */
    function loadImage(url) {
        return new Promise(function (resolve, reject) {
            var im = new Image();
            im.onload = function () { resolve(im); };
            im.onerror = function () { reject(new Error('Không tải được ảnh: ' + url)); };
            im.src = url;
        });
    }
    function canvasBlob(canvas, type, q) {
        return new Promise(function (resolve, reject) {
            canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('Không tạo được ảnh.')); }, type, q);
        });
    }
    /** 1 ảnh -> PNG (Clipboard chỉ nhận image/png). Ảnh quá lớn được thu về cạnh dài ≤ 2600px cho nhẹ. */
    function pngFromUrl(url) {
        return loadImage(url).then(function (im) {
            var k = Math.min(1, 2600 / Math.max(im.naturalWidth, im.naturalHeight));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.naturalWidth * k));
            c.height = Math.max(1, Math.round(im.naturalHeight * k));
            var g = c.getContext('2d');
            g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
            g.drawImage(im, 0, 0, c.width, c.height);
            return canvasBlob(c, 'image/png');
        });
    }
    /** Nhiều ảnh -> 1 ảnh dài xếp dọc (cùng bề rộng, cách nhau 12px, nền trắng). */
    function stitchFromUrls(urls) {
        return Promise.all(urls.map(loadImage)).then(function (ims) {
            var W = Math.min(1400, Math.max.apply(null, ims.map(function (i) { return i.naturalWidth; })));
            var gap = 12;
            var hs = ims.map(function (i) { return Math.round(i.naturalHeight * (W / i.naturalWidth)); });
            var total = hs.reduce(function (a, b) { return a + b; }, 0) + gap * (ims.length - 1);
            var k = total > 15000 ? 15000 / total : 1;          // giới hạn kích thước canvas của trình duyệt
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(W * k));
            c.height = Math.max(1, Math.round(total * k));
            var g = c.getContext('2d');
            g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
            var y = 0;
            ims.forEach(function (im, i) {
                var h = Math.round(hs[i] * k);
                g.drawImage(im, 0, y, c.width, h);
                y += h + Math.round(gap * k);
            });
            return canvasBlob(c, 'image/png');
        });
    }

    function canClipImage() {
        return !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
    }
    function isTouch() {
        return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    }
    function fetchFiles(urls) {
        return Promise.all(urls.map(function (u, i) {
            return fetch(u, { credentials: 'same-origin' }).then(function (r) {
                if (!r.ok) throw new Error('Không tải được ảnh.');
                return r.blob();
            }).then(function (b) {
                var ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
                return new File([b], 'anh_' + (i + 1) + '.' + ext, { type: b.type || 'image/jpeg' });
            });
        }));
    }

    /**
     * CHỈ đường bộ nhớ tạm: 1 ảnh -> chính ảnh đó; nhiều ảnh -> ghép 1 ảnh dài. $text (tuỳ chọn) được đặt CÙNG LÚC, trong
     * chính ClipboardItem đó dưới dạng text/plain — ứng dụng nào dán chữ (Notepad, ô nhập…) sẽ lấy chữ, ứng dụng nào dán ảnh
     * (Word, ô chat…) lấy ảnh; ứng dụng nhận cả hai thì được cả hai. Resolve {mode:'single'|'stitched', count, withText}.
     */
    function clipboardImages(urls, text) {
        urls = (urls || []).filter(Boolean);
        text = String(text == null ? '' : text).trim();
        if (!urls.length) return Promise.reject(new Error('Phiếu này chưa có ảnh nào để sao chép.'));
        if (!canClipImage()) {
            return Promise.reject(new Error('Trình duyệt không cho sao chép ảnh ở đây (cần mở bằng https). Hãy bấm vào ảnh để xem rồi lưu/chia sẻ.'));
        }
        var mode = urls.length === 1 ? 'single' : 'stitched';
        var blobPromise = urls.length === 1 ? pngFromUrl(urls[0]) : stitchFromUrls(urls);
        var item = { 'image/png': blobPromise };
        if (text) item['text/plain'] = new Blob([text], { type: 'text/plain' });
        // Truyền Promise vào ClipboardItem để Safari vẫn coi là còn "cú bấm" trong lúc ảnh đang được dựng.
        return navigator.clipboard.write([new ClipboardItem(item)]).then(function () {
            return { mode: mode, count: urls.length, withText: !!text };
        }, function (err) {
            throw new Error('Không sao chép được ảnh' + (err && err.name === 'NotAllowedError' ? ' (trình duyệt chưa cho phép — hãy thử bấm lại).' : '.'));
        });
    }

    /**
     * Sao chép ẢNH vào bộ nhớ tạm. Gọi TRỰC TIẾP trong sự kiện bấm nút (Safari/Chrome chỉ cho ghi clipboard khi còn "cú bấm").
     * Resolve {mode:'single'|'stitched'|'shared'|'cancel', count}; reject Error có thông báo tiếng Việt.
     */
    function copyImages(urls) {
        urls = (urls || []).filter(Boolean);
        if (!urls.length) return Promise.reject(new Error('Phiếu này chưa có ảnh nào để sao chép.'));
        if (urls.length === 1) return clipboardImages(urls);

        // Nhiều ảnh trên điện thoại: khay chia sẻ của máy -> gửi Zalo TỪNG ảnh.
        if (isTouch() && navigator.share && navigator.canShare) {
            return fetchFiles(urls).then(function (files) {
                if (!navigator.canShare({ files: files })) throw new Error('noshare');
                return navigator.share({ files: files }).then(function () {
                    return { mode: 'shared', count: files.length };
                }, function (err) {
                    if (err && err.name === 'AbortError') return { mode: 'cancel', count: 0 };
                    throw err;
                });
            }).catch(function (err) {
                if (err && (err.message === 'noshare' || err.name === 'NotAllowedError')) return clipboardImages(urls);
                throw err;
            });
        }
        return clipboardImages(urls);
    }

    /**
     * Mở ZALO MÁY TÍNH: trình cài đặt Zalo đăng ký giao thức `zalo://` trong Windows (trỏ tới Zalo.exe), nên bấm 1 liên kết
     * zalo:// là gọi Zalo lên — nếu Zalo đang chạy thì đưa cửa sổ đó ra trước. Lần đầu trình duyệt hỏi "Mở Zalo?" — chọn
     * "Luôn cho phép" là những lần sau mở thẳng. Chỉ gọi SAU KHI đã ghi xong ảnh vào bộ nhớ tạm: Zalo bật lên sẽ cướp tiêu điểm
     * của trang, mà Clipboard API chỉ ghi được khi trang còn tiêu điểm.
     * Trả Promise<boolean>: true = có dấu hiệu đã mở được (cửa sổ trình duyệt mất tiêu điểm / hộp hỏi hiện ra); false = không rõ
     * (chưa cài Zalo, hoặc bị chặn) — người gọi chỉ dùng để chọn câu thông báo, không coi là lỗi.
     */
    function openZaloApp() {
        return new Promise(function (resolve) {
            var launched = false, finished = false;
            function onBlur() { launched = true; }
            function onVis() { if (document.hidden) launched = true; }
            function finish() {
                if (finished) return;
                finished = true;
                window.removeEventListener('blur', onBlur);
                document.removeEventListener('visibilitychange', onVis);
                resolve(launched);
            }
            window.addEventListener('blur', onBlur);
            document.addEventListener('visibilitychange', onVis);
            try {
                var a = document.createElement('a');
                a.href = 'zalo://';
                a.rel = 'noopener';
                a.style.display = 'none';
                document.body.appendChild(a);
                a.click();
                a.remove();
            } catch (e) {
                finish();
                return;
            }
            setTimeout(finish, 1500);
        });
    }

    /**
     * "SHARE": đưa ảnh + mô tả sang ứng dụng khác trong MỘT lần bấm. opts: {urls, text, openZalo}.
     *   · Điện thoại (có khay chia sẻ): mở khay chia sẻ của máy với MỌI ảnh là tệp riêng + chữ mô tả -> chọn Zalo hoặc bất
     *     kỳ ứng dụng nào. VÌ ZALO (và vài ứng dụng) BỎ CHỮ khi nhận kèm ảnh — chuyện nằm ở phía ứng dụng nhận, trang web không
     *     ép được — mô tả còn được CHÉP SẴN vào bộ nhớ tạm ngay trong cú bấm này: trong Zalo chỉ cần giữ ô soạn tin -> Dán.
     *   · Máy tính: sao chép ảnh + mô tả CÙNG MỘT ClipboardItem (image/png + text/plain; nhiều ảnh thì ghép 1 ảnh dài — xem ghi
     *     chú đầu tệp), rồi nếu openZalo thì MỞ ZALO MÁY TÍNH; người dùng chọn cuộc trò chuyện rồi bấm Ctrl+V.
     * Resolve {mode:'shared'|'single'|'stitched'|'cancel', count, withText, textCopied, zalo:'opened'|'hint'|''}; reject Error tiếng Việt.
     */
    function share(opts) {
        opts = opts || {};
        var urls = (opts.urls || []).filter(Boolean);
        var text = String(opts.text == null ? '' : opts.text).trim();
        if (!urls.length) return Promise.reject(new Error('Phiếu này chưa có ảnh nào để chia sẻ.'));

        function viaClipboard() {
            return clipboardImages(urls, text).then(function (r) {
                r.zalo = '';
                if (!opts.openZalo) return r;
                return openZaloApp().then(function (launched) {
                    r.zalo = launched ? 'opened' : 'hint';
                    return r;
                });
            });
        }

        if (isTouch() && navigator.share && navigator.canShare) {
            // Chép sẵn mô tả vào bộ nhớ tạm NGAY trong cú bấm (trước khi tải ảnh), để ứng dụng bỏ chữ như Zalo vẫn dán được 1 chạm.
            var copied = text ? copyText(text).then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
            return Promise.all([fetchFiles(urls), copied]).then(function (res) {
                var files = res[0], textCopied = res[1];
                var data = { files: files };
                if (text) data.text = text;
                if (!navigator.canShare(data)) {
                    data = { files: files };                       // máy không nhận kèm chữ -> chỉ chia sẻ ảnh (chữ vẫn nằm trong bộ nhớ tạm)
                    if (!navigator.canShare(data)) throw new Error('noshare');
                }
                return navigator.share(data).then(function () {
                    return { mode: 'shared', count: files.length, withText: !!data.text, textCopied: textCopied, zalo: '' };
                }, function (err) {
                    if (err && err.name === 'AbortError') return { mode: 'cancel', count: 0, withText: false, textCopied: false, zalo: '' };
                    throw err;
                });
            }).catch(function (err) {
                if (err && (err.message === 'noshare' || err.name === 'NotAllowedError')) return viaClipboard();
                throw err;
            });
        }
        return viaClipboard();
    }

    function copyText(text) {
        text = String(text == null ? '' : text);
        function legacy() {
            return new Promise(function (resolve, reject) {
                var ta = document.createElement('textarea');
                ta.value = text; ta.setAttribute('readonly', '');
                ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
                document.body.appendChild(ta);
                ta.focus(); ta.select();
                var ok = false;
                try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
                ta.remove();
                ok ? resolve() : reject(new Error('Không sao chép được.'));
            });
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(legacy);
        }
        return legacy();
    }

    /* ------------------------------------------------------------ tải lên */
    /**
     * Thu nhỏ ảnh chụp từ điện thoại (thường 3–8 MB) về cạnh dài ≤ 2200px, JPEG chất lượng 0.86 — đủ rõ chữ hóa đơn,
     * nhẹ hơn nhiều khi tải lên bằng 4G. Ảnh nhỏ (< 900 KB) và GIF/WEBP giữ nguyên. Lỗi gì cũng trả lại file gốc.
     */
    function downscale(file) {
        try {
            if (!file || !/^image\/(jpeg|png)$/i.test(file.type || '')) return Promise.resolve(file);
            if (file.size < 900 * 1024) return Promise.resolve(file);
            if (/png/i.test(file.type) && file.size < 2.5 * 1024 * 1024) return Promise.resolve(file);   // ảnh chụp màn hình: giữ nét
            var url = URL.createObjectURL(file);
            return loadImage(url).then(function (im) {
                var k = Math.min(1, 2200 / Math.max(im.naturalWidth, im.naturalHeight));
                var c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(im.naturalWidth * k));
                c.height = Math.max(1, Math.round(im.naturalHeight * k));
                var g = c.getContext('2d');
                g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
                g.drawImage(im, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                return canvasBlob(c, 'image/jpeg', 0.86);
            }).then(function (blob) {
                if (blob.size >= file.size) return file;
                var name = String(file.name || 'anh').replace(/\.[^.]+$/, '') + '.jpg';
                return new File([blob], name, { type: 'image/jpeg' });
            }).catch(function () { return file; });
        } catch (e) {
            return Promise.resolve(file);
        }
    }

    function pasteImages(e) {
        var out = [];
        var cd = e && (e.clipboardData || window.clipboardData);
        if (!cd) return out;
        var items = cd.items || [];
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (it.kind === 'file' && it.type && it.type.indexOf('image/') === 0) {
                var b = it.getAsFile();
                if (b) {
                    var ext = (b.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
                    try { out.push(new File([b], 'paste_' + Date.now() + '_' + i + '.' + ext, { type: b.type })); } catch (err) { out.push(b); }
                }
            }
        }
        return out;
    }

    window.PhotoTools = {
        esc: esc, toast: toast, modal: modal, gallery: gallery, closeGallery: closeGallery, isDesk: isDesk,
        copyImages: copyImages, share: share, openZaloApp: openZaloApp,
        // Tên cũ (trước 30/11/2026 chiều) — giữ để trang đang mở bằng JS cũ không vỡ trong lúc cập nhật.
        shareZalo: function (urls) { return share({ urls: urls, openZalo: true }); },
        copyText: copyText, downscale: downscale, pasteImages: pasteImages
    };
})();
