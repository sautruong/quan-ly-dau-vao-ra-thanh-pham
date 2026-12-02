<?php
/* =====================================================================
 *  CHẶN "CẢNH TRUNG GIAN" KHI CHUYỂN TRANG (điện thoại)  —  1/12/2026
 *  ---------------------------------------------------------------------
 *  Triệu chứng user báo: bấm sang view khác thì thấy layout nhảy lộn xộn vài khung hình rồi mới ra view đúng,
 *  dù tải rất nhanh. Đo thật (xem ghi chú dự án nvsxvat-chuyen-trang-khong-nhay): mỗi lần chuyển trang CLS 0,3–0,5 vì
 *   1) trình duyệt vẽ lần đầu khi MỚI NHẬN MỘT PHẦN trang (thanh bên + tiêu đề), phần còn lại tới sau đẩy mọi thứ;
 *   2) JS khởi tạo (DOMContentLoaded) còn đổi layout SAU lần vẽ đầu: ẩn/hiện ô, chèn nút lên header, dựng danh sách…
 *
 *  Cách chặn: ẩn <body> (opacity 0, KHÔNG đổi layout/đo đạc của JS) từ lúc phần thân bắt đầu cho tới khi
 *  DOMContentLoaded + mọi handler khởi tạo chạy xong + font icon đã tải + 2 khung hình, rồi hiện ra bằng một
 *  nhịp mờ->rõ 0,16s. Chỉ áp ở màn điện thoại (≤768px) — desktop không đổi.
 *
 *  AN TOÀN: có chốt giờ 1,8s (kẹt mạng / script ngoài treo / JS lỗi thì trang vẫn hiện như trước, không bao giờ trắng mãi);
 *  bấm Quay lại (bfcache) thì hiện ngay; in ấn không bị ẩn. Nhúng 1 lần / request từ sidebar-app.php (đầu phần thân).
 * ===================================================================== */
if (!empty($GLOBALS['__app_boot_rendered'])) { return; }
$GLOBALS['__app_boot_rendered'] = true;
?>
<style id="app-boot-css">
@media (max-width: 768px) {
    html.app-booting body { opacity: 0 !important; }
    /* Nền khung chờ = trắng (giao diện sáng). global.css để html màu ĐEN; luật nền trắng của app_shell.css có trang (trang chủ) nạp nó
       muộn trong thân trang nên nếu không tự đặt ở đây thì lộ vài khung ĐEN giữa hai trang. */
    html.app-booting { background: #fff !important; }
    /* Giao diện tối: khung chờ + cả nhịp mờ->rõ cũng nền tối, khỏi nháy trắng. Dùng lớp trên <html> do script bên dưới đặt ngay
       (đọc localStorage) — không dựa vào body.app-view-dark vì lớp đó mãi cuối sidebar-app.php mới được gắn, và :has() máy cũ không hiểu. */
    html.app-boot-dark.app-booting, html.app-boot-dark.app-booted { background: #181818 !important; }
    html.app-booted body { animation: appBootIn .16s ease-out; }
}
@keyframes appBootIn { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { html.app-booted body { animation: none; } }
@media print { html.app-booting body { opacity: 1 !important; } }
</style>
<script>
(function () {
    var h = document.documentElement, started = false, revealed = false;
    h.classList.add('app-booting');
    try { if (localStorage.getItem('app_view_theme') === 'dark') h.classList.add('app-boot-dark'); } catch (e) {}
    // reveal() chỉ chạy ĐÚNG MỘT LẦN (chốt giờ + luồng thường cùng gọi, lần sau là không làm gì — nếu không, chốt giờ chạy muộn
    // sẽ bật lại hiệu ứng mờ->rõ trên trang đã hiện).
    function reveal() {
        if (revealed) return;
        revealed = true;
        h.classList.remove('app-booting');
        h.classList.add('app-booted');
        try { performance.mark('app-booted'); } catch (e) {}
        setTimeout(function () { h.classList.remove('app-booted', 'app-boot-dark'); }, 400);
    }
    function release() {
        if (started) return;
        started = true;
        // Ép tính layout để trình duyệt BẮT ĐẦU tải font icon (nếu chưa), rồi chờ font tối đa 0,9s.
        try { void document.body.offsetHeight; } catch (e) {}
        var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 900); })]).then(function () {
            requestAnimationFrame(function () { requestAnimationFrame(reveal); });
        });
    }
    // setTimeout 0: chạy SAU mọi handler DOMContentLoaded (app_shell.js + script của view) vì chúng cùng một lượt phát sự kiện.
    if (document.readyState !== 'loading') setTimeout(release, 0);
    else document.addEventListener('DOMContentLoaded', function () { setTimeout(release, 0); });
    setTimeout(reveal, 1800);                                                        // chốt an toàn: tối đa 1,8s (trang quá nặng thì hiện dở còn hơn trắng lâu)
    window.addEventListener('pageshow', function (e) {
        if (e.persisted) { revealed = true; h.classList.remove('app-booting', 'app-booted', 'app-boot-dark'); }   // quay lại từ bộ nhớ đệm trang: hiện ngay
    });
})();
</script>
