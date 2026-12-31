/* =====================================================================
 *  GIÁ NHẬP BIẾN ĐỘNG — BẢN ĐIỆN THOẠI (≤ 768px)  —  window.NVGia
 *  Dùng chung cho Nhập mua hàng hóa và Check biến động giá. Giá vốn do máy chủ tính (inventory_receiving), ở đây chỉ hiện.
 *
 *    NVGia.gia(n)                 "126.000 ₫"; dưới 1.000 ₫ thì hiện 2 số lẻ ("1,45 ₫")
 *    NVGia.chip(cũ, mới, trước)   nhãn đỏ "Tăng 6,8%" / xanh "Giảm 2,1%"; trước = 'Giá' → "Giá tăng 6,8%". Không đổi thì ''
 *    NVGia.cuMoi(cũ, mới)         "118.000 ₫ → 126.000 ₫"
 *    NVGia.gom(d)                 giá nhập lần trước đã gồm thuế và chi phí của nguyên vật liệu, d = kết quả get_item_info. 0 = chưa có
 *    NVGia.anhHuong({ id, ten, dv, cu, moi, tieuDe, nhan, chan, hoi, co, trong })     mở màn "Giá vốn ảnh hưởng" của một nguyên vật liệu:
 *                                 tieuDe, nhan: đổi tiêu đề, dòng chữ trên số tiền · chan: { html, on } nút chân màn
 *                                 hoi: [việc, dữ liệu] hỏi máy chủ kiểu khác · co(kết quả): vừa có kết quả, đổi được cu · trong: chữ nhỏ khi không sản phẩm nào dùng
 *    NVGia.tai(màn, [việc, dữ liệu], thân(kết quả, L))                mở một màn chỉ xem lấy từ máy chủ, có chỗ thử lại. màn thêm: dau() phần hiện ngay, co(kết quả)
 *    NVGia.dau(chữ trên, cũ, mới, chữ trước giá cũ)                   khối đầu màn: giá mới to, giá cũ, nhãn tăng giảm
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM;
    if (!N) return;

    const { e, nf, tien, goIc, btn, sec, line, box, chip: nhan, empty, loading } = N;
    const URL_ = '?mod=inventory_receiving&controllers=inventory_receiving&action=';
    const gia = n => nf(n, Math.abs(Number(n) || 0) < 1000 ? 2 : 0) + '&nbsp;₫';
    const chuTiLe = r => (r < 0.01 ? 'dưới 0,01' : nf(r, r < 0.1 ? 2 : 1)) + '%';
    /** Lệch từ 0,005 ₫ trở xuống, hoặc chưa có giá cũ, thì coi như không đổi (như máy chủ lúc ghi biến động giá). */
    function chip(cu, moi, truoc) {
        if (!(cu > 0) || Math.abs(moi - cu) <= 0.005) return '';
        const tang = moi > cu, t = tang ? 'tăng' : 'giảm';
        return nhan(`${truoc ? truoc + ' ' + t : t[0].toUpperCase() + t.slice(1)} ${chuTiLe(Math.abs(moi - cu) / cu * 100)}`, tang ? 'r' : 'g');
    }
    const cuMoi = (cu, moi) => `${gia(cu)} → <b>${gia(moi)}</b>`;
    const gom = d => Number(d.purchase_price_includes_purchase_cost === null ? d.purchase_price : d.purchase_price_includes_purchase_cost) || 0;
    const HINT = '<p class="hint">Giá vốn ở đây là tiền nguyên liệu theo định mức, chưa gồm chi phí sản xuất.</p>';
    const dau = (nho, cu, moi, truoc) => `<section class="sec sum"><small>${nho}</small><b class="big money">${gia(moi)}</b><small>${cu > 0 ? `${truoc} ${gia(cu)}` : 'Chưa có giá lần trước'}</small>${chip(cu, moi) ? `<div style="padding-top:8px">${chip(cu, moi)}</div>` : ''}</section>`;

    /** Một màn chỉ hiện dữ liệu hỏi máy chủ: đang tải, hỏng thì cho thử lại. */
    function tai(o, hoi, than) {
        let r = null, hong = false;
        const lay = L => N.post(URL_ + hoi[0], hoi[1]).then(x => { if (!x || !x.success) throw new Error((x && x.message) || 'Chưa tải được.'); r = x; hong = false; if (o.co) o.co(r); })
            .catch(err => { hong = true; if (N.layers.indexOf(L) >= 0) N.fail(err); }).then(() => { if (N.layers.indexOf(L) >= 0) L.refresh(); });
        const L = N.open(Object.assign({}, o, {
            body: l => (r ? than(r, l) : (o.dau ? o.dau() : '') + (hong ? empty('warn', 'Chưa tải được', 'Kiểm tra mạng rồi thử lại.') + `<div class="fb">${btn('Thử lại', 'out', 'hist', 'lai')}</div>` : loading('Đang tính…'))),
            on: Object.assign({ lai: (id, l) => { hong = false; l.refresh(); return lay(l); } }, o.on)
        }));
        lay(L);
    }

    function anhHuong(o) {
        let ds = [];
        const tren = () => dau(o.nhan || `${e(o.ten)}, giá nhập mỗi ${e(o.dv) || 'đơn vị'}`, o.cu, o.moi, 'Lần trước');
        tai({
            title: o.tieuDe || 'Giá vốn ảnh hưởng', dau: tren, co: o.co, foot: () => (o.chan ? o.chan.html : ''),
            on: Object.assign({ sp: i => giaiThich(ds[i], o) }, o.chan && o.chan.on)
        }, o.hoi || ['ajax_material_cost_impact', { material_id: o.id, old_price: o.cu, new_price: o.moi }], r => {
            ds = r.items || [];
            return tren() + (ds.length ? (o.cu > 0 ? '' : box('y', 'Nguyên liệu này chưa có giá nhập trước đó. Giá vốn cũ tạm tính với đơn giá 0 nên phần trăm tăng lớn hơn thật.')) + sec(`Sản phẩm dùng nguyên liệu này · ${ds.length}`, ds.map((x, i) => line(e(x.product_name), cuMoi(x.old_cost, x.new_cost), chip(x.old_cost, x.new_cost) + goIc, { do: 'sp', id: i })).join('')) + HINT
                : empty('box', 'Chưa có sản phẩm nào dùng nguyên liệu này', o.trong));
        });
    }

    function giaiThich(sp, o) {
        const tren = () => dau('Giá vốn mới của một sản phẩm', sp.old_cost, sp.new_cost, 'Trước đó');
        tai({ title: sp.product_name, dau: tren }, ['ajax_product_cost_breakdown', { product_id: sp.product_id, material_id: o.id, old_price: o.cu, new_price: o.moi }], r =>
            dau('Giá vốn mới của một sản phẩm', r.total_old, r.total_new, 'Trước đó') + sec(`Thành phần · ${r.rows.length}`, r.rows.map(x => line(e(x.material_name),
                `${nf(x.quantity_required, 6)} × ${x.is_changed ? cuMoi(x.price_old, x.price_new) : gia(x.price_new)}`,
                `<span class="nr"><b style="font-size:14.5px">${tien(x.line_new)}</b>${x.is_changed ? `<small>trước ${tien(x.line_old)}</small>` : ''}</span>`,
                x.is_changed ? { c: 'moi', them: nhan('Biến động', 'y') } : null)).join('')) + HINT);
    }

    window.NVGia = { gia, chip, cuMoi, gom, dau, tai, anhHuong };
})();
