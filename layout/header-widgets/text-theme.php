<?php
/* Nút sáng/tối ở hàng dưới của header trang chủ — HAI nghĩa tuỳ khổ màn hình:
 *  - DESKTOP: đổi màu CHỮ + ICON của header (không phải theme toàn hệ thống) — vì header trong suốt, nền có
 *    thể là ảnh tối/sáng bất kỳ nên cần chỉnh riêng để chữ menu luôn đọc được. Lưu localStorage
 *    key 'home_header_text_mode' ('light'|'dark'). Giữ nguyên như trước.
 *  - MOBILE (≤768px): không có hình nền (nền 1 màu) -> đổi SÁNG / TỐI CỦA CẢ GIAO DIỆN: ghi khoá chung
 *    'app_view_theme' ('dark'|'light', cùng khoá nút Sáng/Tối của các màn chi tiết) rồi gọi
 *    window.__homeApplyTheme() (định nghĩa trong script khởi tạo ở header-home.php) để gắn/gỡ
 *    body.app-view-dark — sidebar, popup, modal… tự đổi theo bằng CSS.
 * Script khởi tạo trong header-home.php áp trạng thái đã lưu ngay lúc tải trang để tránh nháy màu.
 * Có 3 icon trong nút: bán nguyệt (desktop), mặt trăng / mặt trời (mobile, hiện icon của chế độ SẼ chuyển sang). */
?>
<button type="button" class="home-icon-btn" id="home-text-theme-btn" aria-label="Sáng / Tối chữ menu" title="Sáng / Tối chữ menu">
    <i class="fa-solid fa-circle-half-stroke gdt-ic gdt-ic-desk"></i>
    <i class="fa-solid fa-moon gdt-ic gdt-ic-moon"></i>
    <i class="fa-solid fa-sun gdt-ic gdt-ic-sun"></i>
</button>
<script>
(function () {
    var btn = document.getElementById('home-text-theme-btn');
    var header = document.getElementById('home-header');
    if (!btn || !header) return;
    var mq = window.matchMedia ? window.matchMedia('(max-width: 768px)') : { matches: false };
    btn.addEventListener('click', function () {
        if (mq.matches) {
            // Mobile: sáng/tối của cả giao diện.
            var dark = !document.body.classList.contains('app-view-dark');
            try { localStorage.setItem('app_view_theme', dark ? 'dark' : 'light'); } catch (e) {}
            if (window.__homeApplyTheme) window.__homeApplyTheme();
            else document.body.classList.toggle('app-view-dark', dark);
            return;
        }
        // Desktop: chỉ đổi màu chữ header (+ khối nút) như cũ.
        var light = header.classList.toggle('is-light-text');
        document.body.classList.toggle('home-light-text', light);
        try { localStorage.setItem('home_header_text_mode', light ? 'light' : 'dark'); } catch (e) {}
    });
})();
</script>
