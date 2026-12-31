/*
 * pph_cash.js — "Hình ảnh đính kèm" cho view Nhập thu chi + sổ "Nhà cung cấp chi phí".
 *
 *  · Ô tải ảnh trong form (kéo thả · Ctrl+V · Chọn tệp · Chụp trên điện thoại) -> ảnh gắn vào khoản thu chi vừa ghi/sửa.
 *  · Cột "Hình ảnh" trong Lịch sử (cạnh trái cột Thao tác): bấm để xem / thêm / gỡ ảnh của khoản đó.
 *  · Nút "NCC chi phí": thêm / sửa / xóa nhà cung cấp trong SỔ RIÊNG của chi phí (không lẫn với nhà cung cấp mua hàng).
 *
 * Ảnh ở đây chính là "phiếu ảnh" tab Chi phí của view Hình ảnh mua hàng (nối bằng cash_id) — nghiệp vụ ở libraries/purchase_photos.php.
 * cash_transactions.js gọi sang window.CtPhotos (hasStaged / upload / clear / cellHtml); thiếu file này thì thu chi vẫn chạy như cũ.
 */
(function () {
    'use strict';

    var T = window.PhotoTools;
    if (!T) return;
    var CFG = window.CT_CONFIG || {};
    var esc = T.esc;
    var CAN_EDIT = CFG.canEdit !== false;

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
            return { ok: false, offline: true, message: 'Mất kết nối hoặc phiên đăng nhập đã hết — hãy tải lại trang.' };
        });
    }

    /* ------------------------------------------------------------ ô tải ảnh trong form */
    var dzRoot = document.getElementById('ct-photo-drop');
    var dz = (window.InvoiceDropzone && dzRoot) ? window.InvoiceDropzone.create(dzRoot) : null;
    var camBtn = document.getElementById('ct-photo-cam-btn');
    var camInput = document.getElementById('ct-photo-cam-input');
    if (camBtn && camInput) {
        camBtn.addEventListener('click', function () { camInput.click(); });
        camInput.addEventListener('change', function () {
            if (camInput.files && camInput.files.length && dzRoot && dzRoot.__iuAddFiles) dzRoot.__iuAddFiles(camInput.files);
            camInput.value = '';
        });
    }

    function filesToFormData(cashId, files) {
        var fd = new FormData();
        fd.append('cash_id', cashId);
        files.forEach(function (f) { fd.append('files[]', f, f.name); });
        return fd;
    }

    /** Tải các ảnh đang chờ trong form lên cho khoản thu chi cashId. KHÔNG bao giờ reject. Chưa lên được thì trả { ok: false, message }, ảnh vẫn nằm trong ô để gửi lại. */
    function upload(cashId) {
        if (!dz || !dz.count() || !cashId) return Promise.resolve(null);
        return Promise.all(dz.getFiles().map(T.downscale)).then(function (files) {
            return post('photos_upload', filesToFormData(cashId, files), true);
        }).catch(function () { return null; }).then(function (res) {
            if (res && res.ok) dz.clear();
            if (res && res.offline) res.message = 'mất kết nối, hoặc phiên đăng nhập đã hết.';      // tải lại trang lúc này là mất ảnh đang chờ
            return res || { ok: false, message: 'không đọc được ảnh.' };
        });
    }

    /* ------------------------------------------------------------ cột "Hình ảnh" ở Lịch sử */
    function cellHtml(b) {
        var n = Number(b.photo_count) || 0;
        var inner;
        if (n > 0) {
            inner = '<button type="button" class="ct-photo-open has" data-id="' + b.id + '" title="Xem / thêm ảnh đính kèm">'
                  + '<i class="fa-regular fa-image"></i> ' + n + '</button>';
        } else if (CAN_EDIT) {
            inner = '<button type="button" class="ct-photo-open" data-id="' + b.id + '" title="Thêm ảnh đính kèm">'
                  + '<i class="fa-solid fa-plus"></i> ảnh</button>';
        } else {
            inner = '<span class="ct-photo-none">—</span>';
        }
        return '<td class="ct-photos">' + inner + '</td>';
    }

    var tbody = document.getElementById('history-tbody');
    if (tbody) {
        tbody.addEventListener('click', function (e) {
            var b = e.target.closest('.ct-photo-open');
            if (!b) return;
            e.preventDefault();
            var id = parseInt(b.getAttribute('data-id'), 10);
            var row = window.CtHistory && window.CtHistory.getRow(id);
            openViewer(id, row ? row.description : '');
        });
    }

    function refreshHistory(list) {
        if (Array.isArray(list) && window.CtHistory && window.CtHistory.replace) window.CtHistory.replace(list);
    }

    /** Hộp xem ảnh của 1 khoản thu chi: lưới ảnh (bấm = xem toàn màn) + thêm ảnh + gỡ ảnh. */
    function openViewer(cashId, title) {
        var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        var onPaste = null;
        var m = T.modal({
            title: 'Ảnh đính kèm',
            wide: true,
            onClose: function () { if (onPaste) document.removeEventListener('paste', onPaste); },
            html: '<p class="ct-ph-sub">' + esc(title || '') + '</p><div class="ct-ph-grid" id="ct-ph-grid"><p class="ct-ph-muted">Đang tải…</p></div>',
            foot: CAN_EDIT
                ? '<input type="file" id="ct-ph-file" accept="image/*" multiple hidden>'
                + '<input type="file" id="ct-ph-cam" accept="image/*" capture="environment" hidden>'
                + (touch ? '<button type="button" class="pph-btn" id="ct-ph-camb"><i class="fa-solid fa-camera"></i> Chụp</button>' : '')
                + '<button type="button" class="pph-btn pph-btn-primary" id="ct-ph-add"><i class="fa-solid fa-plus"></i> Thêm ảnh</button>'
                + '<span class="ct-ph-tip">hoặc Ctrl+V để dán</span>'
                : ''
        });
        var grid = m.body.querySelector('#ct-ph-grid');
        var files = [];

        function paint() {
            if (!files.length) { grid.innerHTML = '<p class="ct-ph-muted">Khoản này chưa có ảnh đính kèm.</p>'; return; }
            grid.innerHTML = files.map(function (f, i) {
                return '<div class="ct-ph-item">'
                     + (f.is_image
                        ? '<button type="button" class="ct-ph-th" data-i="' + i + '"><img src="' + esc(f.url) + '" alt="" loading="lazy"></button>'
                        : '<a class="ct-ph-th ct-ph-file" href="' + esc(f.url) + '" target="_blank" rel="noopener"><i class="fa-solid fa-file-pdf"></i></a>')
                     + (CAN_EDIT ? '<button type="button" class="ct-ph-x" data-i="' + i + '" aria-label="Gỡ ảnh">&times;</button>' : '')
                     + '</div>';
            }).join('');
        }
        function load() {
            post('photos_list', { cash_id: cashId }).then(function (res) {
                files = (res && res.files) || [];
                paint();
            });
        }
        grid.addEventListener('click', function (e) {
            var x = e.target.closest('.ct-ph-x');
            if (x) {
                var f = files[parseInt(x.getAttribute('data-i'), 10)];
                if (!f || !window.confirm('Gỡ ảnh này khỏi khoản thu chi?')) return;
                post('photos_delete', { cash_id: cashId, src: f.src, id: f.id }).then(function (res) {
                    if (!res || !res.ok) { T.toast((res && res.message) || 'Không gỡ được ảnh.', 'err'); return; }
                    files = res.files || []; paint(); refreshHistory(res.history);
                });
                return;
            }
            var th = e.target.closest('.ct-ph-th[data-i]');
            if (th) T.gallery(files, parseInt(th.getAttribute('data-i'), 10));
        });

        var busy = false;
        function addFiles(list) {
            list = Array.prototype.slice.call(list || []);
            if (!list.length || busy) return;
            busy = true;
            T.toast('Đang tải ảnh lên…', 'ok', 1500);
            Promise.all(list.map(T.downscale)).then(function (fs) {
                return post('photos_upload', filesToFormData(cashId, fs), true);
            }).then(function (res) {
                busy = false;
                if (!res || !res.ok) { T.toast((res && res.message) || 'Không tải được ảnh.', 'err', 5000); return; }
                files = res.files || []; paint(); refreshHistory(res.history);
                T.toast(res.errors && res.errors.length ? 'Đã thêm, có ảnh bị bỏ qua: ' + res.errors.join('; ') : 'Đã thêm ảnh.', res.errors && res.errors.length ? 'warn' : 'ok', 2600);
            });
        }
        if (CAN_EDIT) {
            var fi = m.foot.querySelector('#ct-ph-file'), ci = m.foot.querySelector('#ct-ph-cam');
            m.foot.querySelector('#ct-ph-add').addEventListener('click', function () { fi.click(); });
            var cb = m.foot.querySelector('#ct-ph-camb');
            if (cb) cb.addEventListener('click', function () { ci.click(); });
            fi.addEventListener('change', function () { addFiles(fi.files); fi.value = ''; });
            ci.addEventListener('change', function () { addFiles(ci.files); ci.value = ''; });
            onPaste = function (e) {
                var fs = T.pasteImages(e);
                if (fs.length) { e.preventDefault(); addFiles(fs); }
            };
            document.addEventListener('paste', onPaste);
        }
        load();
    }

    /* ------------------------------------------------------------ sổ NHÀ CUNG CẤP CHI PHÍ */
    function openSupplierBook() {
        var list = [];
        var m = T.modal({
            title: 'Nhà cung cấp chi phí',
            wide: true,
            html: '<p class="ct-ph-sub">Sổ riêng cho chi phí — <b>không lẫn</b> với nhà cung cấp mua hàng. Dùng ở view Hình ảnh mua hàng › tab Chi phí.</p>'
                + (CAN_EDIT
                    ? '<div class="ct-sb-add">'
                    +   '<input type="text" id="ct-sb-name" class="pph-input" placeholder="Tên nhà cung cấp (tên hệ thống)" autocomplete="off">'
                    +   '<input type="text" id="ct-sb-short" class="pph-input" placeholder="Tên viết tắt (để tìm nhanh)" autocomplete="off">'
                    +   '<button type="button" class="pph-btn pph-btn-primary" id="ct-sb-addbtn"><i class="fa-solid fa-plus"></i> Thêm</button>'
                    + '</div><div class="pph-warn" id="ct-sb-err" hidden></div>'
                    : '')
                + '<input type="text" id="ct-sb-q" class="pph-input" placeholder="Tìm trong sổ…" autocomplete="off">'
                + '<div class="ct-sb-list" id="ct-sb-list"><p class="ct-ph-muted">Đang tải…</p></div>'
        });
        var box = m.body.querySelector('#ct-sb-list'), q = m.body.querySelector('#ct-sb-q'), err = m.body.querySelector('#ct-sb-err');
        var editing = 0;

        function showErr(msg) { if (err) { err.textContent = msg || ''; err.hidden = !msg; } }
        function paint() {
            var k = q.value.trim().toLowerCase();
            var rows = list.filter(function (s) { return !k || (s.short + ' ' + s.name).toLowerCase().indexOf(k) !== -1; });
            if (!rows.length) { box.innerHTML = '<p class="ct-ph-muted">' + (list.length ? 'Không có nhà cung cấp khớp.' : 'Sổ còn trống — hãy thêm nhà cung cấp đầu tiên.') + '</p>'; return; }
            box.innerHTML = rows.map(function (s) {
                if (editing === s.id) {
                    return '<div class="ct-sb-row is-edit" data-id="' + s.id + '">'
                         + '<input type="text" class="pph-input" data-f="name" value="' + esc(s.name) + '">'
                         + '<input type="text" class="pph-input" data-f="short" value="' + esc(s.short) + '">'
                         + '<button type="button" class="pph-btn pph-btn-primary pph-btn-sm" data-a="save">Lưu</button>'
                         + '<button type="button" class="pph-btn pph-btn-ghost pph-btn-sm" data-a="cancel">Hủy</button></div>';
                }
                return '<div class="ct-sb-row" data-id="' + s.id + '">'
                     + '<span class="ct-sb-main"><b>' + esc(s.short) + '</b>' + (s.name && s.name !== s.short ? '<small>' + esc(s.name) + '</small>' : '') + '</span>'
                     + '<span class="ct-sb-used">' + (s.used ? s.used + ' phiếu ảnh' : '') + '</span>'
                     + (CAN_EDIT ? '<button type="button" class="pph-btn pph-btn-ghost pph-btn-sm" data-a="edit">Sửa</button>'
                         + '<button type="button" class="pph-btn pph-btn-ghost pph-btn-sm ct-sb-del" data-a="del"' + (s.used ? ' disabled title="Đang có phiếu ảnh dùng — không xóa được"' : '') + '>Xóa</button>' : '')
                     + '</div>';
            }).join('');
        }
        function apply(res) {
            if (!res || !res.ok) { showErr((res && res.message) || 'Không thực hiện được.'); return false; }
            showErr(''); list = res.suppliers || list; editing = 0; paint(); return true;
        }
        post('exp_suppliers', {}).then(function (res) { list = (res && res.suppliers) || []; paint(); });
        q.addEventListener('input', paint);

        if (CAN_EDIT) {
            var nm = m.body.querySelector('#ct-sb-name'), sh = m.body.querySelector('#ct-sb-short');
            var add = function () {
                if (!nm.value.trim() && !sh.value.trim()) { showErr('Hãy nhập tên nhà cung cấp.'); nm.focus(); return; }
                post('exp_supplier_save', { id: 0, name: nm.value.trim(), short_name: sh.value.trim() }).then(function (res) {
                    if (apply(res)) {
                        T.toast(res.existed ? 'Nhà cung cấp này đã có trong sổ.' : 'Đã thêm vào sổ.', res.existed ? 'warn' : 'ok', 2200);
                        nm.value = ''; sh.value = ''; nm.focus();
                    }
                });
            };
            m.body.querySelector('#ct-sb-addbtn').addEventListener('click', add);
            [nm, sh].forEach(function (i) { i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } }); });
        }
        box.addEventListener('click', function (e) {
            var a = e.target.closest('[data-a]');
            var row = e.target.closest('.ct-sb-row');
            if (!a || !row) return;
            var id = parseInt(row.getAttribute('data-id'), 10);
            var act = a.getAttribute('data-a');
            if (act === 'edit') { editing = id; paint(); }
            else if (act === 'cancel') { editing = 0; paint(); }
            else if (act === 'save') {
                post('exp_supplier_save', {
                    id: id,
                    name: row.querySelector('[data-f="name"]').value.trim(),
                    short_name: row.querySelector('[data-f="short"]').value.trim()
                }).then(apply);
            } else if (act === 'del') {
                var s = list.filter(function (x) { return x.id === id; })[0];
                if (!s || !window.confirm('Xóa nhà cung cấp “' + s.short + '” khỏi sổ chi phí?')) return;
                post('exp_supplier_delete', { id: id }).then(apply);
            }
        });
    }
    var sbBtn = document.getElementById('ct-supplier-book-btn');
    if (sbBtn) sbBtn.addEventListener('click', openSupplierBook);

    /* ------------------------------------------------------------ API cho cash_transactions.js */
    window.CtPhotos = {
        hasStaged: function () { return !!(dz && dz.count() > 0); },
        upload: upload,
        clear: function () { if (dz) dz.clear(); },
        /** Lấy các ảnh đang chờ ra khỏi ô tải (bản điện thoại nhận phiếu đang nhập khi xoay máy). */
        take: function () { var ds = dz ? dz.getFiles() : []; if (dz) dz.clear(); return ds; },
        cellHtml: cellHtml
    };
})();
