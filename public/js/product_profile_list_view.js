/* ============================================================
   product_profile_list_view.js — màn Danh sách hồ sơ sản phẩm
   - Chuyển "Dạng lưới" / "Dạng danh sách" (nhớ theo máy đang dùng).
   - "Xuất Excel": dựng bảng ẩn #pp-export-table từ các thẻ ĐANG HIỆN theo
     ô tìm + bộ lọc; việc ghi tệp do data_export_excel.js dùng chung lo.
   ============================================================ */
(function () {
    'use strict';

    var KEY = 'pp_list_view';
    var box = document.getElementById('pp-product-list');
    var exportBtn = document.getElementById('btn-export-list');
    if (!box) return;

    /* ---------- Chế độ xem ---------- */
    var buttons = document.querySelectorAll('.pp-view-btn');

    function setView(view) {
        var isList = view === 'list';
        box.classList.toggle('is-list', isList);
        buttons.forEach(function (b) {
            b.setAttribute('aria-pressed', String((b.dataset.view === 'list') === isList));
        });
    }

    buttons.forEach(function (b) {
        b.addEventListener('click', function () {
            setView(b.dataset.view);
            try { localStorage.setItem(KEY, b.dataset.view); } catch (e) {}
        });
    });
    setView(box.classList.contains('is-list') ? 'list' : 'grid');

    /* ---------- Xuất Excel theo bộ lọc ---------- */
    function text(el) {
        return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
    }

    function buildRows() {
        var rows = [];
        box.querySelectorAll('.wp-title-category').forEach(function (head) {
            var category = text(head.querySelector('h3'));
            var group = head.nextElementSibling;
            if (!group) return;
            group.querySelectorAll('.container-product').forEach(function (card) {
                if (card.style.display === 'none' || !card.dataset.productId) return;
                var has = card.getAttribute('data-has-nutrition') === '1';
                var files = Array.prototype.map.call(card.querySelectorAll('.main-file .title-file'), text);
                rows.push([
                    rows.length + 1,
                    category,
                    text(card.querySelector('.title-product')),
                    card.getAttribute('data-is-standard') === '1' ? 'Có' : 'Không',
                    has ? 'Có' : 'Không',
                    has && card.getAttribute('data-nutrition-confirmed') === '1' ? 'Có' : 'Không',
                    files.length,
                    files.join('; ')
                ]);
            });
        });
        return rows;
    }

    if (exportBtn) {
        exportBtn.addEventListener('click', function (e) {
            // Lọc lại trước khi xuất: vừa tích/bỏ tích xong thì thẻ có thể không còn khớp bộ lọc
            document.getElementById('nutrition-filter-select').dispatchEvent(new Event('change'));

            var rows = buildRows();
            if (!rows.length) {
                e.stopPropagation(); // không cho data_export_excel.js ghi tệp rỗng
                alert('Không có sản phẩm nào theo bộ lọc hiện tại để xuất.');
                return;
            }
            var body = document.querySelector('#pp-export-table tbody');
            body.textContent = '';
            rows.forEach(function (cells) {
                var tr = body.insertRow();
                cells.forEach(function (v) { tr.insertCell().textContent = v; });
            });
        });
    }
})();
