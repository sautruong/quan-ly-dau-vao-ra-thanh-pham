/* =====================================================================
   DRAWER "THÊM KHÁCH CON CỦA CHI NHÁNH" (2/12/2026) — JS thuần, không cần jQuery.
   Dùng chung: màn "Thêm đơn hàng thủ công" (nút "+ Thêm" cạnh ô chọn khách) và tab "Danh sách khách của chi nhánh"
   ở Quản lý khách hàng. CSS: public/css/shared/branch_customer_drawer.css (tiền tố bcd-).

   BranchCustomerDrawer.open({
       url:      địa chỉ AJAX lưu (POST: parent_customer_id, name, short_name, address, receiver, phone, secondary_color)
                 -> JSON { ok:true, row:{...} } | { ok:false, msg|message }
       parents:  [{ id, name, color }]  danh sách khách mẹ để chọn
       parentId: khách mẹ chọn sẵn (tuỳ chọn)
       onSaved:  function (row) {}  gọi sau khi lưu xong
   })
   Màu thứ cấp: chưa chạm vào ô màu thì gửi '' (= theo màu khách mẹ); chọn màu thì khách con có màu riêng.
   ===================================================================== */
(function () {
    'use strict';

    var dr = null, mask = null, els = {};
    var cfg = null, colorTouched = false, busy = false, openFlag = false;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function build() {
        if (dr) return;
        mask = document.createElement('div');
        mask.className = 'bcd-mask';
        mask.hidden = true;

        dr = document.createElement('aside');
        dr.className = 'bcd-drawer';
        dr.setAttribute('role', 'dialog');
        dr.setAttribute('aria-modal', 'true');
        dr.setAttribute('aria-hidden', 'true');
        dr.setAttribute('aria-labelledby', 'bcd-title');
        dr.innerHTML =
            '<div class="bcd-head">' +
                '<div>' +
                    '<h3 class="bcd-title" id="bcd-title"><i class="fa-solid fa-user-plus"></i>Thêm khách con của chi nhánh</h3>' +
                    '<small class="bcd-sub">Khách con dùng để tạo đơn &amp; soạn hàng đúng điểm đến. Doanh số, khối lượng, xuất kho bán hàng vẫn tính cho khách mẹ.</small>' +
                '</div>' +
                '<button type="button" class="bcd-close" id="bcd-close" title="Đóng (Esc)" aria-label="Đóng">&times;</button>' +
            '</div>' +
            '<form class="bcd-form" id="bcd-form" autocomplete="off" novalidate>' +
                '<div class="bcd-body">' +
                    '<div class="bcd-err" id="bcd-err" role="alert"></div>' +
                    '<div class="bcd-field"><label for="bcd-parent">Tên khách mẹ<em>*</em></label><select id="bcd-parent" name="parent_customer_id"></select></div>' +
                    '<div class="bcd-field"><label for="bcd-name">Tên khách con<em>*</em></label><input type="text" id="bcd-name" name="name" maxlength="255" placeholder="VD: Khách A"></div>' +
                    '<div class="bcd-field"><label for="bcd-short">Tên viết tắt</label><input type="text" id="bcd-short" name="short_name" maxlength="100"></div>' +
                    '<div class="bcd-field"><label for="bcd-address">Địa chỉ (điểm đến)</label><textarea id="bcd-address" name="address" rows="2" maxlength="1000" placeholder="VD: Cà Mau"></textarea></div>' +
                    '<div class="bcd-field"><label for="bcd-receiver">Người nhận</label><input type="text" id="bcd-receiver" name="receiver" maxlength="255"></div>' +
                    '<div class="bcd-field"><label for="bcd-phone">Số điện thoại</label><input type="tel" id="bcd-phone" name="phone" maxlength="100" inputmode="tel"></div>' +
                    '<div class="bcd-field"><label>Màu thứ cấp</label>' +
                        '<div class="bcd-color">' +
                            '<label class="bcd-color-pick" title="Chọn màu nhận diện của khách con"><span class="bcd-color-sw" id="bcd-color-sw"></span>' +
                                '<span id="bcd-color-text"></span><input type="color" id="bcd-color" value="#16a34a"></label>' +
                            '<button type="button" class="bcd-color-reset" id="bcd-color-reset" hidden>Dùng màu khách mẹ</button>' +
                        '</div>' +
                        '<span class="bcd-hint">Màu hiện trên đơn hàng và phiếu soạn của khách con. Không chọn thì theo màu khách mẹ.</span>' +
                    '</div>' +
                '</div>' +
                '<div class="bcd-foot">' +
                    '<button type="button" class="bcd-btn" id="bcd-cancel">Hủy</button>' +
                    '<button type="submit" class="bcd-btn bcd-btn-primary" id="bcd-save"><i class="fa-solid fa-floppy-disk"></i> Lưu</button>' +
                '</div>' +
            '</form>';

        document.body.appendChild(mask);
        document.body.appendChild(dr);

        ['form', 'err', 'parent', 'name', 'short', 'address', 'receiver', 'phone', 'color', 'save'].forEach(function (k) {
            els[k] = dr.querySelector('#bcd-' + k);
        });
        els.sw = dr.querySelector('#bcd-color-sw');
        els.colorText = dr.querySelector('#bcd-color-text');
        els.colorReset = dr.querySelector('#bcd-color-reset');

        mask.addEventListener('click', close);
        dr.querySelector('#bcd-close').addEventListener('click', close);
        dr.querySelector('#bcd-cancel').addEventListener('click', close);
        els.form.addEventListener('submit', submit);
        els.parent.addEventListener('change', syncColor);
        els.color.addEventListener('input', function () { colorTouched = true; syncColor(); });
        els.color.addEventListener('change', function () { colorTouched = true; syncColor(); });
        els.colorReset.addEventListener('click', function () { colorTouched = false; syncColor(); });
        // Esc đóng drawer — chặn ở pha capture để không lọt xuống Esc của view bên dưới (Esc của "Thêm đơn hàng" sẽ đóng cả view).
        window.addEventListener('keydown', function (e) {
            if (!openFlag || e.key !== 'Escape') return;
            e.stopPropagation(); e.preventDefault();
            close();
        }, true);
    }

    function parentColor() {
        var id = String(els.parent.value || '');
        var list = (cfg && cfg.parents) || [];
        for (var i = 0; i < list.length; i++) {
            if (String(list[i].id) === id) {
                return /^#[0-9a-fA-F]{6}$/.test(String(list[i].color || '')) ? String(list[i].color).toLowerCase() : '';
            }
        }
        return '';
    }

    /** Ô màu: chưa chọn riêng thì hiện màu khách mẹ (đổi theo khách mẹ đang chọn). */
    function syncColor() {
        var val = colorTouched ? els.color.value : (parentColor() || '#16a34a');
        if (!colorTouched) els.color.value = val;
        els.sw.style.background = val;
        els.colorText.textContent = colorTouched ? ('Màu riêng ' + val) : 'Theo màu khách mẹ';
        els.colorReset.hidden = !colorTouched;
    }

    function showErr(msg) {
        els.err.textContent = msg || '';
        els.err.classList.toggle('is-show', !!msg);
    }

    function open(opts) {
        cfg = opts || {};
        build();
        var parents = cfg.parents || [];
        els.parent.innerHTML = '<option value="">— Chọn khách mẹ —</option>' + parents.map(function (p) {
            // Tên viết tắt trước (PLHCM — CÔNG TY…) để nhận ra khách mẹ ngay.
            var sh = String(p.short || '').trim(), label = (sh && sh !== p.name) ? (sh + ' — ' + p.name) : p.name;
            return '<option value="' + esc(p.id) + '">' + esc(label) + '</option>';
        }).join('');
        els.form.reset();
        els.parent.value = cfg.parentId ? String(cfg.parentId) : '';
        if (els.parent.value !== (cfg.parentId ? String(cfg.parentId) : '')) els.parent.value = '';
        colorTouched = false;
        syncColor();
        showErr('');
        busy = false;
        dr.classList.remove('is-busy');

        mask.hidden = false;
        document.body.classList.add('bcd-open');
        dr.setAttribute('aria-hidden', 'false');
        // 2 nhịp để transition trượt chạy (phần tử vừa hiện).
        void dr.offsetWidth;
        dr.classList.add('is-open');
        openFlag = true;
        setTimeout(function () { (els.parent.value ? els.name : els.parent).focus(); }, 80);
    }

    function close() {
        if (!dr || !openFlag) return;
        openFlag = false;
        dr.classList.remove('is-open');
        dr.setAttribute('aria-hidden', 'true');
        mask.hidden = true;
        document.body.classList.remove('bcd-open');
    }

    function submit(e) {
        e.preventDefault();
        if (busy) return;
        var parentId = String(els.parent.value || '');
        var name = els.name.value.trim();
        if (!parentId) { showErr('Chọn khách mẹ.'); els.parent.focus(); return; }
        if (!name) { showErr('Nhập tên khách con.'); els.name.focus(); return; }
        showErr('');

        var fd = new FormData();
        fd.append('parent_customer_id', parentId);
        fd.append('name', name);
        fd.append('short_name', els.short.value.trim());
        fd.append('address', els.address.value.trim());
        fd.append('receiver', els.receiver.value.trim());
        fd.append('phone', els.phone.value.trim());
        fd.append('secondary_color', colorTouched ? els.color.value : '');

        busy = true;
        dr.classList.add('is-busy');
        fetch(cfg.url, { method: 'POST', body: fd, credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (res) {
                if (res && res.ok) {
                    var row = res.row || null;
                    close();
                    if (typeof cfg.onSaved === 'function') cfg.onSaved(row);
                } else {
                    showErr((res && (res.msg || res.message)) || 'Không lưu được.');
                }
            })
            .catch(function () { showErr('Lỗi mạng / máy chủ. Thử lại.'); })
            .then(function () { busy = false; if (dr) dr.classList.remove('is-busy'); });
    }

    window.BranchCustomerDrawer = { open: open, close: close };
})();
