/* =====================================================================
 *  MẢNH CHUNG CỦA HAI MÀN LƯƠNG TRÊN ĐIỆN THOẠI  —  window.NVLG
 *  ---------------------------------------------------------------------
 *  Dùng cho Bảng chấm công và Bảng lương. Nạp sau catalog_mobile.js. Mọi tham số chữ là HTML, riêng họ tên thì tệp này tự escape.
 *
 *    nguoi(họ tên)                    vòng tròn có chữ cái đầu của TÊN (của NVDM)
 *    thanh(chữ, 'Ngày', biểu tượng?)  thanh chuyển ngày, tháng, người: mũi tên hai bên chạy on.buoc('-1' | '1'), chạm giữa chạy on.chon
 *    baSo([[số, chữ dưới, màu], …])   hàng ô số, mỗi hàng ba ô (hai ô thì chia đôi). màu: gr xanh, or cam, do đỏ, tim tím
 *    bon([[nhãn, số, màu], …])        các số nằm trong một khối, hai cột
 *    nutNho(biểu tượng, màu, d, id, nhãn)     nút biểu tượng cuối một dòng (sửa, xóa)       chiXem     dòng "Bạn chỉ có quyền xem."
 *    homNay()                         'YYYY-MM-DD' theo giờ Việt Nam của máy chủ (PY_CONFIG.now), đồng hồ điện thoại sai cũng không nhầm ngày
 *    laCn(ngày) · congThang('YYYY-MM', n) · thangChu('YYYY-MM') → "Tháng 12/2026"
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM;
    if (!N || !window.NVDM) return;

    const { e, ic } = N, { nguoi } = window.NVDM, lechGio = window.PY_CONFIG.now * 1000 - Date.now();

    N.css(`:host{--tim:#6A2BA8;--tim1:#F3EAFB;--tim2:#D9C3EE}.do{color:var(--rchu)!important}.tim{color:var(--tim)!important}
.tng{display:flex;align-items:center;padding:4px}.tng button{min-height:46px;display:flex;align-items:center;justify-content:center;border-radius:9px}.tng button:active{background:var(--xam)}.tng svg{color:var(--lachu)}.mui{width:46px;flex:none}.giua{flex:1;min-width:0;gap:8px;font-size:clamp(14px,4vw,15.5px);line-height:1.3;text-align:center}.giua b{text-wrap:balance}
.ba{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ba.hai{grid-template-columns:1fr 1fr}.ba>span{background:var(--the);border:1px solid var(--vien);border-radius:12px;padding:9px 6px 10px;text-align:center}.ba b{display:block;font-size:21px;font-weight:800;line-height:1.25}.ba small{display:block;line-height:1.35;text-wrap:balance}
.bon{display:grid;grid-template-columns:1fr 1fr}.bon span{padding:10px 2px;border-bottom:1px solid var(--vien)}.bon span:nth-last-child(-n+2){border-bottom:0}.bon small{display:block}.bon b{display:block;font-size:18px;font-weight:800}
.nho2{width:44px;height:44px;margin:-6px -4px -6px 0;display:flex;align-items:center;justify-content:center;flex:none}.khoa{display:flex;align-items:center;gap:6px}`);
    const $toi = document.createElement('style');
    $toi.textContent = 'body.app-view-dark>#nvm{--tim:#D9B8F7;--tim1:#35244A;--tim2:#5B3F7C}';
    document.head.appendChild($toi);

    const thanh = (t, loai, i = 'cal') => `<section class="sec tng"><button type="button" class="mui" data-do="buoc" data-id="-1" aria-label="${loai} trước">${ic('back', 22)}</button>`
        + `<button type="button" class="giua" data-do="chon">${ic(i, 20)}<b>${t}</b></button><button type="button" class="mui" data-do="buoc" data-id="1" aria-label="${loai} sau">${ic('go', 22)}</button></section>`;
    const o = ([so, t, mau]) => `<span><b class="${mau || ''}">${so}</b><small>${t}</small></span>`;
    const baSo = ds => `<div class="ba${ds.length === 2 ? ' hai' : ''}">${ds.map(o).join('')}</div>`;
    const bon = ds => `<div class="bon">${ds.map(([t, so, mau]) => `<span><small>${t}</small><b class="${mau || ''}">${so}</b></span>`).join('')}</div>`;

    const nutNho = (i, mau, d, id, nhan) => `<button type="button" class="nho2" data-do="${d}" data-id="${e(id)}" aria-label="${e(nhan)}">${ic(i, 19, mau)}</button>`;
    const chiXem = `<p class="hint khoa">${ic('lock', 15)}Bạn chỉ có quyền xem.</p>`;

    const homNay = () => new Date(Date.now() + lechGio + 7 * 3600000).toISOString().slice(0, 10);
    const laCn = d => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8))).getDay() === 0;
    const congThang = (th, n) => N.ymd(new Date(Number(th.slice(0, 4)), Number(th.slice(5)) - 1 + n, 1)).slice(0, 7);
    const thangChu = th => 'Tháng ' + Number(th.slice(5)) + '/' + th.slice(0, 4);

    window.NVLG = { nguoi, thanh, baSo, bon, nutNho, chiXem, homNay, laCn, congThang, thangChu };
})();
