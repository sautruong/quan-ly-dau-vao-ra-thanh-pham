/* =====================================================================
 *  KẾ HOẠCH SẢN XUẤT DÀI NGÀY — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, nút, lịch, khung trượt:     NVM       (public/js/shared/mobile_app.js)
 *    · Tìm không dấu:                     NVDM      (public/js/admin_factory/catalog_mobile.js)
 *    · Thứ, ngày, tải hỏng, lấy số mới:   NVPhieu   (public/js/shared/mobile_receipt.js)
 *    · Đọc số lượng gõ tay:               LTP_CORE  (cuối long_term_production_plan.js), cùng một cách với bản máy tính
 *    · Kế hoạch:                          S = ltp_phone_state() ở máy chủ. Lệnh ghi nào cũng trả về bản mới nhất, các lớp đang mở tự vẽ lại.
 *
 *  Màn đầu (tuần này, ngày mai) → Cả tuần → Một ngày → Một món: đủ hay thiếu nguyên vật liệu
 *                                                    → Thêm món · Việc khác · Chuyển ngày · Đổi hai ngày · Xóa hết · Xuất kế hoạch
 *                               → Kế hoạch dự phòng → Xếp vào ngày · Tự xóa sau
 *                               → Tồn kho · Đã hoàn thành
 *
 *  Chuyển ngày, đổi hai ngày ở đây thay cho kéo thả của bản máy tính. Mất mạng giữa chừng thì bấm lại được, máy chủ không làm hai lần.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, D = window.NVDM, P = window.NVPhieu, C = window.LTP_CORE;
    if (!N || !D || !P || !C) return;

    const { e, nf, ngayVN, ic, goIc, btn, mini, foot, sec, row, line, menu, chip, box, add, tabs, empty, loading, step, tick, paging } = N;
    const { thu, dm } = P;                  // '2026-12-30' → 'Thứ Tư' · '30/12'
    const BASE = window.LTP_CONFIG.baseUrl;
    let S = window.LTP_CONFIG.data;

    N.icon({
        gui: '<path d="M20.5 3.5L3 10.5l6.5 3 3 6.5z"/><path d="M20.5 3.5l-11 10"/>',
        lop: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.500l9 5 9-5"/><path d="M3 17l9 5 9-5"/>'
    });

    N.css(`.mt>b i,.m1 i{font-style:normal;font-weight:400;color:var(--chu3)}.q{font-size:18px;font-weight:700;flex:none}.thuong .mt>b{font-weight:500}.chip.b{background:var(--b1);border-color:var(--b1);color:var(--bchu)}
.xt{flex:none;padding:13px 2px 13px 14px;margin:-13px 0;color:var(--lachu);font-weight:700;font-size:13.5px}.xx{width:44px;height:44px;margin:-8px -10px -8px 0;display:flex;align-items:center;justify-content:center;color:var(--mo);flex:none}
.wk{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.wk+.wk{margin-top:7px}.wk button{position:relative;min-width:0;min-height:64px;border:1px solid var(--vien);border-radius:10px;background:var(--the);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:11.5px;font-weight:600;color:var(--chu3);white-space:nowrap}.wk b{font-size:17px;color:var(--chu);line-height:1.2}.wk small{font-size:11px}.wk.nho button{min-height:52px}.wk .dot{position:absolute;top:5px;right:5px}.vien{padding:10px 0 12px}
.wk .nay{background:var(--g1);border-color:var(--xanh)}.wk .nay,.wk .nay b,.wk .nay small{color:var(--lachu)}.wk .tat{background:var(--xam)}.wk .tat b{color:var(--mo)}.wk .on{background:var(--xanh);border-color:var(--xanh)}.wk .on,.wk .on b,.wk .on small{color:#fff}.chu{display:flex;align-items:center;gap:7px;padding:0 2px 11px;font-size:12.5px;color:var(--chu3)}
.co-tw main{padding-top:0;scroll-padding-top:128px}.tw{position:sticky;top:0;z-index:2;align-self:stretch;margin:0 calc(50% - 50vw);padding:8px calc(50vw - 50%);background:var(--the);border-bottom:1px solid var(--vien)}.tw .pg{padding:0}.tw .pg .giua{flex:1;width:auto;border:0;background:none;gap:7px;font-size:15px;color:var(--chu)}.tw .pg small{font-size:13px}.tw .wk{margin-top:8px}
.ng{overflow:hidden}.ngh{display:flex;align-items:center;gap:6px;width:calc(100% + 24px);margin:0 -12px;padding:0 10px 0 14px;min-height:46px;background:var(--o);border-bottom:1px solid var(--vien)}.ngh b{flex:1;min-width:0;font-size:15px;font-weight:600}.ng.nay{border-color:var(--xanh)}.ng.nay .ngh{background:var(--chon)}.ngr{display:block;width:100%;padding:8px 2px 11px}.ngr.tr{display:flex;align-items:center;justify-content:space-between;color:var(--chu3)}
.m1{display:flex;align-items:center;gap:8px;padding:4px 0}.m1 span,.v1 span{flex:1;min-width:0;overflow-wrap:anywhere}.m1 b{font-size:15px}.v1{display:flex;align-items:center;gap:8px;margin-top:5px;padding:7px 10px;border-radius:8px;background:var(--xam);color:var(--chu2);font-size:13.5px}
.cs{display:flex;flex-wrap:wrap;gap:6px;padding:12px 2px 0}.tom{padding:7px 2px 12px;font-size:20px;font-weight:700;border-bottom:1px solid var(--vien)}.cot{display:flex;flex-direction:column;gap:8px}
.hai{display:flex;align-items:center;gap:10px;padding:0 2px 12px;border-bottom:1px solid var(--vien)}.hai .step{margin:0}.hai small{flex:1;min-width:0;line-height:1.4}.lien{border:0!important;padding-bottom:6px}.rong{border-color:var(--cham)}.dis .mt b,.dis .mt small{color:inherit}
.dp{padding:0 12px 12px}.dp .hai{padding:9px 0 0;border:0}.dp .mini{flex:1 0 auto}.dp .step{flex:0 1 174px;min-width:0}.dp .step input{flex:1 1 84px;width:0;min-width:0}.gc{display:flex;align-items:center;gap:7px;width:100%;min-height:44px;padding:0 2px;font-size:13px;color:var(--chu2)}.gc span{flex:1;min-width:0;overflow-wrap:anywhere}.gc b{color:var(--lachu)}
.giao{display:flex;justify-content:center;margin:-2px 0}.giao span{width:40px;height:40px;border-radius:99px;background:var(--g1);color:var(--lachu);display:flex;align-items:center;justify-content:center;transform:rotate(90deg)}`);

    /* ---------- Ngày, chữ, số ---------- */
    const cong = (k, n) => new Date(Date.UTC(k.slice(0, 4), k.slice(5, 7) - 1, Number(k.slice(8)) + n)).toISOString().slice(0, 10);
    const dauTuan = k => cong(k, -((new Date(k + 'T00:00:00Z').getUTCDay() + 6) % 7));
    const bay = k => [0, 1, 2, 3, 4, 5, 6].map(i => cong(k, i));
    const mai = () => cong(S.today, 1);
    const luc = t => `${t.slice(11, 16)} ngày ${dm(t)}`;                       // '2026-12-28 16:50:03' → '16:50 ngày 28/12'
    const sl2 = n => nf(n, 2);
    const lg = n => nf(n, n && Math.abs(n) < 0.01 ? 6 : 3);                     // định mức có số rất nhỏ: 0,000012 kg
    const ten = p => `${e(p.name)}${p.unit ? ` <i>(${e(p.unit)})</i>` : ''}`;
    const ke = (ds, n = 3) => ds.slice(0, n).join(', ') + (ds.length > n ? ` và ${ds.length - n} thứ khác` : '');
    const xt = (t, viec, id) => `<button type="button" class="xt" data-do="${viec}"${id === undefined ? '' : ` data-id="${id}"`}>${t}</button>`;

    /* ---------- Số liệu ---------- */
    const ngay = k => Object.assign({ items: [], tasks: [] }, S.days[k]);
    const soMon = k => ngay(k).items.length;
    const demChu = (m, v) => [m && m + ' món', v && v + ' việc khác'].filter(Boolean).join(' · ');
    const tomLai = k => demChu(ngay(k).items.length, ngay(k).tasks.length) || 'Chưa xếp món';
    /** Mã các dòng của một ngày, cùng cách viết với ltp_day_mark ở máy chủ: đổi, xóa cả ngày thì gửi kèm để không đụng vào thứ vừa bị sửa ở nơi khác. */
    const dau = k => { const d = ngay(k), ma = (c, ds) => ds.map(x => x.id).sort((a, b) => a - b).map(id => c + id); return ma('p', d.items).concat(ma('t', d.tasks)).join(','); };

    /** Các lệnh đi lần lượt, kẻo câu trả lời cũ về sau đè lên số mới. */
    let hang = Promise.resolve(), daGhi = false;        // daGhi: bảng ở bản máy tính đã cũ, xem lamMoiBang
    function goi(viec, dl) {
        const lam = () => N.post(BASE + viec, Object.assign({ state: 1 }, dl)).then(r => { if (r.data) { S = r.data; N.refresh(); } return r; });
        return (hang = hang.then(lam, lam));
    }
    async function ghi(viec, dl) {
        daGhi = true;
        const r = await goi(viec, dl);
        if (!r.ok && !r.success) throw new Error(r.message || 'Chưa lưu được. Xem lại rồi thử lần nữa.');
        return r;
    }
    const lamLai = () => { goi('ltp_data').catch(() => {}); };

    /* ---------- Số lượng tự lưu: bấm − + liền nhau thì gom lại ghi một lần ----------
     * Tên ô = 'p' + mã món trong ngày, hoặc 'b' + mã món dự phòng. */
    const cho = new Map();              // tên ô → số vừa đổi, chưa lưu
    let henGhi = 0, dangGhi = null;
    const sl = (p, o = 'p') => (cho.has(o + p.id) ? cho.get(o + p.id) : p.qty);
    const dongCua = o => (o[0] === 'b' ? S.backup : [].concat(...Object.values(S.days).map(d => d.items || []))).find(p => p.id === Number(o.slice(1)));
    function datSl(o, n, sau) {
        clearTimeout(henGhi);
        if (n === null) cho.delete(o); else cho.set(o, n);
        henGhi = setTimeout(ghiSl, sau);
    }
    /** Lưu hết những số còn chờ → true. Lưu hỏng thì báo, hiện lại số đang có ở máy chủ → false: việc đang định làm (xuất, chuyển) phải dừng. */
    function ghiSl() {
        clearTimeout(henGhi);
        dangGhi = dangGhi || (async () => {
            let duoc = true;
            while (cho.size) {
                const [o, n] = cho.entries().next().value, p = dongCua(o);
                if (p && p.qty !== n) {
                    try { await ghi(o[0] === 'b' ? 'ltp_backup_update' : 'ltp_update_product', { id: p.id, quantity: n }); }
                    catch (err) { duoc = false; N.toast(`Chưa lưu được số lượng ${p.name}. Kiểm tra mạng rồi nhập lại.`, 'r'); lamLai(); }       // có khi máy chủ lưu rồi, chỉ câu trả lời bị rớt
                }
                if (cho.get(o) === n) cho.delete(o);
            }
            return duoc;
        })().then(r => { dangGhi = null; N.refresh(); return r; });
        return dangGhi;
    }
    const docSl = x => { const n = x.value.trim() === '' ? NaN : C.docSo(x.value); return n <= 9999999 ? n : NaN; };
    /** Hai việc chung của mọi ô tự lưu. ve(L): vẽ lại phần phụ thuộc số lượng. */
    const oTuLuu = ve => ({
        input: (o, x, L) => { const n = docSl(x); datSl(o, isNaN(n) ? null : n, 1200); if (ve) ve(L); },
        change: (o, x, L) => {
            const n = docSl(x);
            if (isNaN(n)) { if (x.value.trim() !== '') N.toast('Số lượng không đúng, giữ số cũ.', 'r'); cho.delete(o); L.refresh(); return; }      // để trống = không đổi
            datSl(o, n, 700);
        },
        leave: () => { ghiSl(); }
    });

    /* ---------- Đủ hay thiếu nguyên vật liệu: cùng luật với ltp_mark_material_shortage ở máy chủ ---------- */
    const nvl = p => (S.recipes[p.pid] || []).filter(r => r[1] > 0).map(([id, can1]) => {
        const [t, dv, ton] = S.mats[id], can = can1 * sl(p);
        return { ten: t || 'Nguyên vật liệu #' + id, dv, ton, can, thieu: ton + 0.0001 < can };
    });
    const thieu = p => nvl(p).filter(m => m.thieu);
    const soThieu = k => (k < S.today ? 0 : ngay(k).items.filter(p => thieu(p).length).length);
    function tinhMon(k, p) {
        if (!sl(p)) return '<small class="or"><b>Chưa có số lượng</b></small>';
        if (k < S.today) return '';
        const ds = nvl(p), t = ds.filter(m => m.thieu);
        return !ds.length ? '<small>Chưa có định mức để đối chiếu</small>' : t.length ? `<small class="or"><b>Thiếu ${ke(t.map(m => e(m.ten)))}</b></small>` : '<small class="gr"><b>Đủ nguyên vật liệu</b></small>';
    }

    /* ---------- Mảnh dùng nhiều nơi ---------- */
    const dangChay = k => !!S.running && S.running.date === k;
    const nhanXuat = k => (dangChay(k) ? chip('Đang chạy', 'b') : S.shared[k] ? chip('Đã xuất', 'b') : k === mai() && soMon(k) ? chip('Chưa xuất', 'y') : '');
    const nhanNgay = k => (k === S.today ? chip('Hôm nay', 'g') : k < S.today ? chip('Đã qua') : '');
    const cung = (k, n) => k >= S.start && k <= S.max && (n === undefined || k >= n);
    /** Dải 7 ngày. o.on = ngày đang chọn · o.tat(k) = ngày không bấm được · o.nho = không ghi số món · o.do = tên việc. */
    const dai = (ds, o = {}) => `<div class="wk${o.nho ? ' nho' : ''}">${ds.map((k, i) => {
        const n = soMon(k), t = soThieu(k), tat = o.tat && o.tat(k);
        return `<button type="button" class="${k === o.on ? 'on' : tat || k < S.start ? 'tat' : k === S.today ? 'nay' : ''}" data-do="${o.do || 'ngay'}" data-id="${k}"${tat ? ' disabled' : ''} aria-label="${thu(k)} ${dm(k)}, ${n ? n + ' món' : k < S.start ? 'đã cất' : 'trống'}${t ? `, ${t} món thiếu nguyên vật liệu` : ''}">`
            + `${i === 6 ? 'CN' : 'T' + (i + 2)}<b>${k.slice(8)}</b>${o.nho ? '' : `<small>${n > 9 ? n : n ? n + ' món' : k < S.start ? 'đã cất' : 'trống'}</small>`}${t ? '<u class="dot"></u>' : ''}</button>`;
    }).join('')}</div>`;
    /** Thanh đứng yên dưới tiêu đề: lùi, tới, bấm giữa thì mở lịch. */
    const thanh = (giua, lui, toi, duoi) => `<div class="tw"><div class="pg"><button type="button" data-do="nhay" data-id="-1" aria-label="Lùi"${lui ? '' : ' disabled'}>${ic('back')}</button><button type="button" class="giua" data-do="lich">${ic('cal', 19, 'var(--lachu)')}${giua}</button><button type="button" data-do="nhay" data-id="1" aria-label="Tới"${toi ? '' : ' disabled'}>${ic('go')}</button></div>${duoi || ''}</div>`;
    const dongGon = (k, p) => `<div class="m1">${k >= S.today && thieu(p).length ? ic('warn', 18, 'var(--cam)') : ic('box', 18, 'var(--tat)')}<span>${ten(p)}</span><b>${sl2(sl(p))}</b></div>`;
    const viecGon = t => `<div class="v1">${ic('note', 17)}<span>${e(t.content)}</span></div>`;
    const ruotNgay = (k, d) => d.items.map(p => dongGon(k, p)).join('') + d.tasks.map(viecGon).join('');
    const lich = o => N.pickDate(Object.assign({ min: S.start, max: S.max, dots: Object.keys(S.days).filter(soMon), note: 'Ngày đã có món.' }, o));
    const veDau = L => { L.refresh(); L.$('main').scrollTop = 0; };

    /* =================================================================
     *  MÀN ĐẦU, CẢ TUẦN
     * ================================================================= */
    /** Lời nhắc 17:00 là chuông của máy chủ (ltpn_reminder_sweep); Chủ Nhật không nhắc thì S.remind trống. */
    function nhacXuat() {
        const da = S.shared[mai()], bay_gio = new Date().toTimeString().slice(0, 5);
        return da ? 'Xuất lần cuối ' + luc(da) : !S.remind ? '' : bay_gio < S.remind ? `Chưa xuất thì ${S.remind} máy nhắc quản trị` : `<span class="or">Quá ${S.remind} chưa xuất</span>`;
    }
    const manDau = {
        title: 'Kế hoạch dài ngày', live: true,
        body: () => {
            const tuan = bay(dauTuan(S.today)), m = mai();
            return sec('Tuần này', `<div class="vien">${dai(tuan)}</div>${tuan.some(soThieu) ? '<p class="chu"><u class="dot"></u>Ngày có món thiếu nguyên vật liệu</p>' : ''}`, xt('Xem cả tuần ›', 'tuan'))
                + sec(`Ngày mai, ${thu(m)} ${dm(m)}`, line(tomLai(m), nhacXuat(), goIc, { i: 'cal', do: 'ngay', id: m }), nhanXuat(m))
                + sec('Nhập liệu', menu('cal', 'Xếp món cho ngày khác', 'Chọn ngày trên lịch', { c: 'cb', do: 'xep' }) + menu('lop', 'Kế hoạch dự phòng', 'Món muốn làm, chưa định ngày', { c: 'co', n: S.backup.length, do: 'duphong' }))
                + sec('Xem', menu('box', 'Tồn kho', 'Nguyên vật liệu, thành phẩm', { c: 'cg', do: 'ton' }) + menu('hist', 'Đã hoàn thành', 'Các ngày cũ đã cất khỏi lịch', { do: 'xong' }));
        },
        foot: () => foot(btn(`Mở kế hoạch ngày mai, ${dm(mai())}`, 'pri', 'cal', { do: 'ngay', id: mai() })),
        on: { tuan: () => { moTuan(); }, ngay: k => { moNgay(k); }, xep: () => { xepNgay(); }, duphong: () => { moDuPhong(); }, ton: () => { moTon(); }, xong: () => { moXong(); } }
    };

    async function xepNgay() {
        const m = mai(), r = await lich({ title: 'Xếp món cho ngày nào?', value: m < S.start ? S.start : m, note: `Ngày đã có món. Xếp được tới ${ngayVN(S.max)}, lịch ở máy tính tự dài ra theo.`, ok: k => 'Xếp món ' + dm(k) });
        if (r && moNgay(r.date)) moThem(r.date);
    }

    /** Thẻ một ngày: bấm vào đâu cũng mở ngày đó. */
    function theNgay(k) {
        const d = ngay(k), cu = k < S.start, viec = `data-do="ngay" data-id="${k}"`;
        return `<section class="sec ng${k === S.today ? ' nay' : ''}" data-ngay="${k}"><button type="button" class="ngh" ${viec}><b>${thu(k)}, ${dm(k)}</b>${nhanNgay(k)}${nhanXuat(k)}${goIc}</button>`
            + (cu ? '<div class="ngr tr">Đã cất khỏi lịch, xem ở Đã hoàn thành</div>' : d.items.length || d.tasks.length ? `<button type="button" class="ngr" ${viec}>${ruotNgay(k, d)}</button>`
                : `<div class="ngr tr"><span>Chưa xếp món</span>${k <= S.max ? xt('+ Xếp món', 'them', k) : ''}</div>`) + '</section>';
    }
    function moTuan() {
        let dau1 = dauTuan(S.today);
        const goiTuan = () => { const n = Math.round((new Date(dau1) - new Date(dauTuan(S.today))) / 6048e5); return n === 0 ? 'Tuần này' : n === 1 ? 'Tuần sau' : n === -1 ? 'Tuần trước' : n > 0 ? n + ' tuần nữa' : -n + ' tuần trước'; };
        N.open({
            title: 'Kế hoạch cả tuần', live: true, cls: 'co-tw',
            body: () => {
                const ds = bay(dau1);
                return thanh(`<b>${goiTuan()}</b><small>${dm(ds[0])} – ${dm(ds[6])}</small>`, dau1 > S.start, cong(dau1, 7) <= S.max, dai(ds, { nho: 1, tat: k => k > S.max }))
                    + ds.filter(k => k <= S.max).map(theNgay).join('') + sec('', menu('lop', 'Kế hoạch dự phòng', S.backup.length ? S.backup.length + ' món chưa định ngày' : 'Món muốn làm, chưa định ngày', { c: 'co', do: 'duphong' }));
            },
            on: {
                nhay: (n, L) => { dau1 = cong(dau1, 7 * n); veDau(L); },
                lich: (id, L) => {
                    lich({ title: 'Xem tuần nào?', value: dau1 <= S.today && S.today <= cong(dau1, 6) ? S.today : dau1, now: true }).then(r => {
                        if (!r) return;
                        dau1 = dauTuan(r.date);
                        veDau(L);
                        L.$(`[data-ngay="${r.date}"]`).scrollIntoView();
                    });
                },
                ngay: k => { moNgay(k); }, them: k => { if (moNgay(k)) moThem(k); }, duphong: () => { moDuPhong(); }
            }
        });
    }

    /* =================================================================
     *  MỘT NGÀY
     * ================================================================= */
    let ngayMo = '';        // ngày đang mở: sang Kế hoạch hằng ngày rồi bấm Quay lại thì mở đúng ngày này
    const dongMon = (k, p) => line(ten(p), '', `<span class="q">${sl2(sl(p))}</span>${goIc}`, { them: tinhMon(k, p), do: 'mon', id: p.id });
    const dongViec = t => line(e(t.content), '', goIc, { c: 'thuong', do: 'viec', id: t.id });
    function dongXuat(k) {
        const da = S.shared[k], cuoi = da ? `cập nhật lần cuối ${luc(da)}` : '';
        if (dangChay(k)) return S.canOpen ? line('Mở Kế hoạch hằng ngày', `Đang chạy ngày này${cuoi ? ', ' + cuoi : ''}. Sửa ở đây thì phải Xuất lại, bên đó mới đổi.`, goIc, { i: 'gui', do: 'hangngay' })
            : line('Kế hoạch hằng ngày đang chạy ngày này', `${cuoi ? cuoi[0].toUpperCase() + cuoi.slice(1) + '. ' : ''}Sửa ở đây thì phải Xuất lại, bên đó mới đổi.`, '', { i: 'gui' });
        if (da) return line('Đã xuất ' + luc(da), S.running ? `Kế hoạch hằng ngày giờ đang chạy ngày ${dm(S.running.date)}.` : '', '', { i: 'gui' });
        return k === mai() && soMon(k) && nhacXuat() ? line(nhacXuat(), S.canExport ? 'Bấm Xuất kế hoạch để công bố cho nhân viên.' : '', '', { i: 'clock' }) : '';
    }

    /** Mở một ngày. Ngày đã cất khỏi lịch thì sang Đã hoàn thành → null. */
    function moNgay(k0) {
        if (k0 < S.start) { moXong(k0); return null; }
        let k = ngayMo = k0;
        return N.open({
            title: () => 'Kế hoạch ' + dm(k), live: true, cls: 'co-tw',
            more: L => { baCham(k, L); },
            leave: () => { ngayMo = ''; },
            body: () => {
                const d = ngay(k), nhan = nhanNgay(k) + (k === mai() ? chip('Ngày mai') : '') + nhanXuat(k);
                return thanh(`<b>${thu(k)}, ${ngayVN(k)}</b>`, cung(cong(k, -1)), cung(cong(k, 1)))
                    + `<section class="sec">${nhan ? `<div class="cs">${nhan}</div>` : ''}<div class="tom">${tomLai(k)}</div>${dongXuat(k)}</section>`
                    + (d.items.length ? sec(`Sản phẩm · ${d.items.length}`, d.items.map(p => dongMon(k, p)).join('')) : sec('', empty('box', 'Chưa xếp món nào')))
                    + sec(`Việc khác${d.tasks.length ? ' · ' + d.tasks.length : ''}`, d.tasks.map(dongViec).join('') + add('Thêm việc khác', 'plus', 'themviec'));
            },
            foot: () => (S.canExport && k >= S.today ? foot(btn('Thêm món', 'out', 'plus', 'them') + btn(S.shared[k] ? 'Xuất lại' : 'Xuất kế hoạch', 'pri', 'gui', { do: 'xuat', off: !soMon(k) })) : foot(btn('Thêm món', 'pri', 'plus', 'them'))),
            on: {
                nhay: (n, L) => { k = ngayMo = cong(k, Number(n)); veDau(L); },
                lich: (id, L) => { lich({ title: 'Xem ngày nào?', value: k, now: true, jump: ['Hôm nay', S.today < S.start ? S.start : S.today] }).then(r => { if (r) { k = ngayMo = r.date; veDau(L); } }); },
                mon: id => { moMon(k, Number(id)); }, viec: id => { moViec(k, Number(id)); }, them: () => { moThem(k); }, themviec: () => { themViec(k); },
                hangngay: () => ghiSl().then(duoc => { if (duoc) sangHangNgay(); }), xuat: () => xuat(k)
            }
        });
    }
    function sangHangNgay() {
        try { sessionStorage.setItem(NHO, ngayMo); } catch (err) { /* máy không cho cất: quay lại thì về màn đầu */ }
        N.di(BASE + 'plan_for_staff');
    }

    function baCham(k, L) {
        const d = ngay(k), n = d.items.length, v = d.tasks.length;
        N.options({
            title: 'Kế hoạch ' + dm(k),
            items: [{ id: 'chuyen', t: 'Chuyển món sang ngày khác', s: 'Chọn được nhiều món một lần', i: 'cal', off: !n && !v }, { id: 'doi', t: 'Đổi cả ngày với ngày khác', s: 'Hai ngày đổi món cho nhau', i: 'swap' },
                { id: 'ton', t: 'Xem tồn kho', s: 'Nguyên vật liệu, thành phẩm', i: 'box' }].concat(
                k === S.start && k <= S.today && k < S.end ? { id: 'cat', t: 'Cất ngày này khỏi lịch', s: 'Món giữ nguyên, xem lại ở Đã hoàn thành', i: 'hist' } : [],
                { id: 'xoa', t: 'Xóa hết kế hoạch ngày này', s: demChu(n, v) || 'Ngày này chưa có gì', i: 'bin', red: true, off: !n && !v })
        }).then(chon => {
            const ngayCu = () => { if (k < S.start) L.close(); };       // ngày vừa rời khỏi lịch
            if (chon === 'chuyen') moChuyen(k);
            if (chon === 'doi') moDoi(k);
            if (chon === 'ton') moTon();
            if (chon === 'cat') N.ask({ title: `Cất ngày ${dm(k)} khỏi lịch?`, text: 'Món và việc khác giữ nguyên, xem lại ở Đã hoàn thành. Muốn đưa lại lên lịch thì bấm “+ Thêm đầu” ở máy tính.', ok: 'Cất đi', icon: 'hist', run: () => ghi('ltp_remove_day', { plan_date: k, keep: 1 }) })
                .then(ok => { if (ok) { ngayCu(); N.toast(`Đã cất ngày ${dm(k)} vào Đã hoàn thành.`); } });
            if (chon === 'xoa') {
                const mark = dau(k);
                N.ask({
                    title: `Xóa hết kế hoạch ${dm(k)}?`, text: `${thu(k)}, ${ngayVN(k)}`, ok: 'Xóa hết', kind: 'dan', icon: 'bin',
                    warn: `Xóa cả <b>${demChu(n, v)}</b> của ngày này. Không lấy lại được. Muốn làm ngày khác thì dùng <b>Chuyển món</b> hoặc <b>Đổi cả ngày</b>.`,
                    run: () => ghi('ltp_remove_day', { plan_date: k, mark })
                }).then(ok => { if (ok) { ngayCu(); N.toast(`Đã xóa hết kế hoạch ${dm(k)}.`); } });
            }
        });
    }

    /* ---------- Một món ---------- */
    function khoiNvl(k, p) {
        if (k < S.today) return '<p class="hint">Ngày đã qua, không đối chiếu nguyên vật liệu nữa.</p>';
        const ds = nvl(p).sort((a, b) => b.thieu - a.thieu), t = ds.filter(m => m.thieu).length;
        if (!ds.length) return sec('Nguyên vật liệu', line('Chưa có định mức', 'Nhập ở màn Công thức sản xuất hoặc Định mức thì mới biết đủ hay thiếu.', '', { i: 'info' }));
        return sec(`Nguyên vật liệu · ${ds.length}`, ds.map(m => line(ten({ name: m.ten, unit: m.dv }), `Cần ${lg(m.can)} · tồn ${lg(m.ton)}`, m.thieu ? chip('Thiếu ' + lg(m.can - m.ton), 'r') : chip('Đủ', 'g'))).join(''), t ? `<b class="or">Thiếu ${t}</b>` : '')
            + '<p class="hint">So với tồn lúc này, tính riêng món này, chưa trừ các món và các ngày khác.</p>';
    }
    function moMon(k, id) {
        const lay = () => ngay(k).items.find(p => p.id === id);
        N.open(Object.assign(oTuLuu(L => { const p = lay(); if (p) L.set('nvl', khoiNvl(k, p)); }), {
            title: 'Món trong kế hoạch', live: true,
            body: () => {
                const p = lay();
                return p ? `<section class="sec">${line(ten(p), `${thu(k)}, ${ngayVN(k)}`, xt('Đổi món ›', 'doimon'))}<div class="row"><span class="l">Số lượng</span>${step('p' + id, sl(p), { nhan: 'Số lượng ' + p.name })}</div><p class="hint">Đổi số là máy lưu ngay và tính lại đủ hay thiếu ở dưới.</p></section>`
                    + `<div class="cot" data-p="nvl">${khoiNvl(k, p)}</div>` : empty('box', `Món này không còn ở ngày ${dm(k)}`, 'Vừa được chuyển hoặc bỏ ở máy khác.');
            },
            foot: () => (lay() ? foot(btn('Bỏ món', 'red', 'bin', 'bo') + btn('Chuyển ngày', 'pri', 'cal', 'chuyen')) : ''),
            on: {
                doimon: () => { doiMon(k, lay()); },
                bo: (x, L) => { boMon(k, lay(), L); },
                chuyen: (x, L) => { moChuyen(k, [id]).then(ok => { if (ok) L.close(); }); }
            }
        }));
    }
    function doiMon(k, p) {
        const co = new Set(ngay(k).items.map(x => x.pid));
        chonMon({
            title: 'Đổi thành món nào?', co, daCo: `Đã có trong ngày ${dm(k)}`,
            run: async m => {
                const quantity = m.last || sl(dongCua('p' + p.id) || p);       // p là số lúc mở danh sách, số vừa gõ có thể đã lưu xong
                cho.delete('p' + p.id);
                await ghi('ltp_update_product', { id: p.id, product_id: m.id, quantity });
                N.toast(m.last ? `Đã đổi sang ${m.name}. Số lượng ${sl2(m.last)} là theo lần sản xuất gần nhất.` : `Đã đổi sang ${m.name}, giữ số lượng cũ.`);
            }
        });
    }
    function boMon(k, p, M) {
        const xong = async (viec, dl, bao) => { await ghi(viec, dl); L.close(); M.close(); N.toast(bao); };
        const L = N.sheet({
            title: `Bỏ món khỏi ${dm(k)}?`,
            body: () => `<p class="p"><b>${e(p.name)}</b><br>Số lượng ${sl2(sl(p))} ${e(p.unit)}</p>${line('Cất vào Kế hoạch dự phòng', 'Chưa làm ngày này nhưng vẫn muốn làm', goIc, { i: 'lop', do: 'cat' })}`,
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Bỏ hẳn', 'dan', 'bin', 'bo'),
            on: {
                bo: () => { cho.delete('p' + p.id); return xong('ltp_delete', { type: 'product', id: p.id }, `Đã bỏ ${p.name} khỏi ${dm(k)}.`); },
                cat: () => ghiSl().then(duoc => duoc && xong('ltp_move_items', { from: k, to: '', products: p.id }, `Đã cất ${p.name} vào dự phòng.`))
            }
        });
    }

    /* ---------- Việc khác ---------- */
    const oViec = chu => `<textarea class="fld tx" data-f="viec" rows="4" maxlength="500" placeholder="Ví dụ: vệ sinh máy trộn số 2" aria-label="Nội dung việc">${e(chu)}</textarea>`;
    const motDong = s => s.trim().replace(/\s*\n\s*/g, ' ');        // máy tính hiện mỗi việc trên một dòng
    function themViec(k) {
        N.sheet({
            title: 'Thêm việc khác, ' + dm(k), focus: 'viec',
            body: () => oViec('') + '<p class="hint">Thêm xong ô trống lại để ghi việc tiếp theo.</p>',
            foot: () => btn('Đóng', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'them'),
            dirty: L => !!L.val('viec') && { title: 'Bỏ việc đang ghi?', text: 'Việc này chưa được thêm.' },
            on: {
                them: async (id, L) => {
                    const o = L.$('[data-f=viec]'), content = motDong(o.value);
                    if (!content) { N.toast('Chưa ghi nội dung việc.', 'r'); o.focus(); return; }
                    await ghi('ltp_add_task', { plan_date: k, content, after_id: S.lastTask });
                    o.value = '';
                    o.focus();
                    N.toast(`Đã thêm vào ${dm(k)}.`);
                }
            }
        });
    }
    function moViec(k, id) {
        const cu = ngay(k).tasks.find(t => t.id === id).content;
        N.sheet({
            title: 'Việc khác',
            body: () => oViec(cu) + line('Chuyển sang ngày khác', `Đang ở ${thu(k)}, ${dm(k)}`, goIc, { i: 'cal', do: 'chuyen' }),
            foot: () => btn('Xóa', 'red', 'bin', 'xoa') + btn('Lưu', 'pri', 'ok', 'luu'),
            dirty: L => motDong(L.val('viec')) !== cu && { title: 'Bỏ chỗ vừa sửa?', text: 'Nội dung mới chưa được lưu.' },
            on: {
                luu: async (x, L) => {
                    const content = motDong(L.val('viec'));
                    if (!content) { N.toast('Nội dung đang trống. Muốn bỏ việc này thì bấm Xóa.', 'r'); return; }
                    if (content !== cu) await ghi('ltp_update_task', { id, content });
                    L.close();
                    if (content !== cu) N.toast('Đã lưu.');
                },
                xoa: (x, L) => { N.ask({ title: 'Xóa việc này?', text: e(cu), ok: 'Xóa', kind: 'dan', icon: 'bin', run: () => ghi('ltp_delete', { type: 'task', id }) }).then(ok => { if (ok) { L.close(); N.toast('Đã xóa.'); } }); },
                chuyen: (x, L) => { L.close(); moChuyen(k, [], [id]); }
            }
        });
    }

    /* =================================================================
     *  THÊM MÓN: vào một ngày, hoặc vào dự phòng (k = '')
     * ================================================================= */
    let danhMuc = null;         // Promise<{ products, materials }>: tải một lần, moi = lấy lại tồn mới
    function napDm(moi) {
        if (!danhMuc || moi) {
            const so = new Intl.Collator('vi'), p = N.post(BASE + 'ltp_catalog', {}).then(r => {
                if (!r.ok) throw new Error(r.message || 'Chưa tải được danh mục.');
                [r.products, r.materials].forEach(ds => { ds.sort((a, b) => so.compare(a.name, b.name)); });
                return r;
            });
            danhMuc = p;
            p.catch(() => { if (danhMuc === p) danhMuc = null; });
        }
        return danhMuc;
    }
    const khop = (k, m) => k.co(`${m.name} ${m.full} ${m.code || ''}`);
    /** Dòng phụ: tên trong hệ thống nếu khác tên thường gọi. */
    const tenGoc = (m, to = e) => (m.full && N.norm(m.full) !== N.norm(m.name) ? to(m.full) : '');
    const ganDay = r => r.products.filter(m => m.date).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 40);
    const tenTo = (m, to) => to(m.name) + (m.unit ? ` <i>(${e(m.unit)})</i>` : '');
    const lanCuoi = m => (m.date ? `Lần gần nhất ${ngayVN(m.date)}: ${sl2(m.last)}` : '');

    /** Chọn một sản phẩm. co = Set các mã không chọn được, daCo = lý do. */
    function chonMon(o) {
        let k = null;
        N.choose({
            title: o.title, ph: 'Tìm tên, tên thường gọi, mã…', focus: false, nhom: 'Sản xuất gần đây', items: napDm().then(r => { k = null; return ganDay(r); }),
            load: v => napDm().then(r => { k = D.tim(v); return r.products.filter(m => khop(k, m)); }),
            line: (m, nut) => (o.co.has(m.id) ? line(tenTo(m, e), o.daCo, ic('ok', 20), { c: 'dis' }) : line(tenTo(m, k ? k.to : e), tenGoc(m, k ? k.to : e) || lanCuoi(m), goIc, nut)),
            run: o.run
        });
    }

    function moThem(k) {
        const co = new Set((k ? ngay(k).items : S.backup).map(p => p.pid)), n0 = co.size, chon = [];         // chon: { m, so } — so = NaN: chưa có số
        let ds = null, hong = false, tk = null;
        const nap = L => { ds = null; hong = false; L.refresh(); return napDm().then(r => { ds = r; }, err => { hong = true; N.fail(err); }).then(() => { if (P.con(L)) L.refresh(); }); };
        const thieuSo = c => !(c.so > 0) && !!k;          // dự phòng thì chưa định số cũng được
        const dongChon = c => `${line(tenTo(c.m, e), '', `<button type="button" class="xx" data-do="bo" data-id="${c.m.id}" aria-label="Bỏ ${e(c.m.name)}">${ic('x', 18)}</button>`, { c: 'lien' })}<div class="hai">${step('c' + c.m.id, isNaN(c.so) ? '' : c.so, { nhan: 'Số lượng ' + c.m.name }).replace('class="step"', `class="step${thieuSo(c) ? ' rong' : ''}"`)}`
            + `<small>${c.m.last ? lanCuoi(c.m) : c.m.date || !k ? 'Chưa định số lượng' : '<b class="or">Chưa sản xuất lần nào, nhập số lượng</b>'}</small></div>`;
        const dongTim = m => {
            const to = tk ? tk.to : e, da = chon.some(c => c.m.id === m.id);
            return co.has(m.id) ? line(tenTo(m, to), k ? `Đã có trong ngày ${dm(k)}` : 'Đã có trong dự phòng', ic('ok', 20), { c: 'dis' })
                : line(tenTo(m, to), tenGoc(m, to) || lanCuoi(m), da ? ic('ok', 20, 'var(--lachu)') : ic('plus', 21, 'var(--lachu)'), da ? {} : { do: 'chon', id: m.id });
        };
        const L0 = N.open({
            title: k ? 'Thêm món vào ' + dm(k) : 'Thêm món dự phòng', x: true,
            search: { ph: 'Tìm tên, tên thường gọi, mã…', input: (v, L) => { tk = v ? D.tim(v) : null; veDau(L); } },
            dirty: () => !!chon.length && { title: `Bỏ ${chon.length} món đang chọn?`, text: 'Các món này chưa được thêm.' },
            body: L => {
                const tren = chon.length ? sec(`Đã chọn · ${chon.length}`, chon.map(dongChon).join('')) : '';
                if (hong) return tren + P.chuaTai('Chưa tải được danh mục');
                if (!ds) return tren + loading();
                const tim = tk ? ds.products.filter(m => khop(tk, m)) : ganDay(ds), p = paging(L, tim, 15, 'món');
                return tren + (tim.length ? sec(tk ? `Tìm thấy · ${tim.length}` : 'Sản xuất gần đây', p.ds.map(dongTim).join('')) + p.html : empty('find', 'Không tìm thấy', 'Thử gõ ngắn hơn hoặc chữ khác.'))
                    + (tk ? '' : '<p class="hint">Món lâu chưa làm thì gõ tên ở ô trên, không dấu cũng ra.</p>');
            },
            foot: () => foot(btn(chon.length ? `Thêm ${chon.length} món` : 'Thêm món', 'pri', 'plus', { do: 'ghi', off: !chon.length }), k && chon.length ? `<div class="ft2">${dm(k)} đang có ${n0} món, thêm xong thành ${n0 + chon.length} món</div>` : ''),
            input: (o, x) => { chon.find(c => 'c' + c.m.id === o).so = docSl(x); },
            change: (o, x, L) => { if (x.value.trim() !== '' && isNaN(docSl(x))) N.toast('Số lượng không đúng.', 'r'); L.refresh(); },
            on: {
                lai: (id, L) => nap(L),
                chon: (id, L) => {
                    const m = ds.products.find(x => x.id === Number(id)), than = L.$('main'), cao = than.scrollHeight;
                    chon.push({ m, so: m.last || NaN });
                    L.refresh();
                    if (than.scrollTop) than.scrollTop += than.scrollHeight - cao;        // đang ở giữa danh sách: thẻ "Đã chọn" bên trên dài ra, dòng vừa bấm vẫn đứng yên
                    N.motCham();
                },
                bo: (id, L) => { chon.splice(chon.findIndex(c => c.m.id === Number(id)), 1); L.refresh(); N.motCham(); },
                ghi: async (id, L) => {
                    const chua = chon.filter(thieuSo);
                    if (chua.length) { L.$(`[data-f="c${chua[0].m.id}"]`).focus(); throw new Error(`Chưa có số lượng: ${ke(chua.map(c => c.m.name))}.`); }
                    const r = await ghi('ltp_add_products', { plan_date: k, items: JSON.stringify(chon.map(c => ({ product_id: c.m.id, quantity: c.so || 0 }))) });
                    const trung = r.skipped.map(p => chon.find(c => c.m.id === p).m.name);
                    L.close();
                    N.toast([r.added ? `Đã thêm ${r.added} món vào ${k ? dm(k) : 'dự phòng'}.` : '', trung.length ? `${ke(trung)} đã có sẵn, giữ số cũ.` : ''].filter(Boolean).join(' '));
                }
            }
        });
        nap(L0);
    }

    /* =================================================================
     *  CHUYỂN NGÀY, ĐỔI HAI NGÀY
     * ================================================================= */
    const tuNay = () => (S.start > S.today ? S.start : S.today);
    /** Hai tuần để chọn ngày tới: tuần của ngày đang xem và tuần sau. bo = ngày không chọn được. */
    const haiTuan = (moc, on, bo) => { const a = dauTuan(moc < tuNay() ? tuNay() : moc), o = { on, do: 'den', tat: k => !cung(k, S.today) || k === bo }; return { html: dai(bay(a), o) + dai(bay(cong(a, 7)), o), co: k => k >= a && k <= cong(a, 13) }; };
    const xaHon = (den, luoi) => { const xa = den && !luoi.co(den); return line('Ngày xa hơn', xa ? `Đang chọn ${thu(den)}, ${ngayVN(den)}` : 'Mở lịch để chọn', xa ? ic('ok', 21, 'var(--lachu)') : goIc, { i: 'cal', do: 'xa' }); };
    const chonXa = (den, bo) => { const m = mai() < tuNay() ? tuNay() : mai(); return lich({ title: 'Chuyển tới ngày nào?', value: den || m, min: tuNay() }).then(r => { if (r && r.date === bo) { N.toast(`Món đang ở ngày ${dm(bo)} rồi.`); return null; } return r && r.date; }); };
    /** Ngày tới đã có món đó thì cộng số lượng: báo trước kết quả. */
    const gop = (den, ds, o) => { const co = ngay(den).items; return ds.map(p => { const cu = co.find(x => x.pid === p.pid); return cu ? `${e(p.name)} ở ${dm(den)}: ${sl2(sl(cu))} + ${sl2(sl(p, o))} = <b>${sl2(sl(cu) + sl(p, o))}</b>` : ''; }).filter(Boolean); };

    /** Chuyển nhiều món, nhiều việc của ngày k. Trả Promise<đã chuyển hay chưa>. */
    function moChuyen(k, mon0 = [], viec0 = []) {
        const chon = new Set(mon0.map(id => 'm' + id).concat(viec0.map(id => 'v' + id)));
        let den = '', roi = false;          // den: ngày tới, hoặc 'dp' = dự phòng
        const mon = () => ngay(k).items.filter(p => chon.has('m' + p.id)), viec = () => ngay(k).tasks.filter(t => chon.has('v' + t.id));
        const goiTen = () => { const m = mon().length, v = viec().length; return m && v ? `${m} món, ${v} việc` : m ? m + ' món' : v + ' việc'; };
        return new Promise(xong => {
            N.open({
                title: 'Chuyển sang ngày khác', x: true, live: true, leave: () => xong(roi),
                body: () => {
                    const d = ngay(k), co = viec().length > 0, luoi = haiTuan(k, den, k), tatCa = d.items.length + d.tasks.length, het = mon().length + viec().length === tatCa;
                    if (!tatCa) return empty('box', `Ngày ${dm(k)} không còn món nào`, 'Vừa được chuyển hoặc xóa ở máy khác.');
                    return sec(`Món của ${dm(k)}`, d.items.map(p => tick('m' + p.id, chon.has('m' + p.id), ten(p)).replace(/<\/button>$/, `<span class="q">${sl2(sl(p))}</span></button>`)).join('')
                        + d.tasks.map(t => tick('v' + t.id, chon.has('v' + t.id), `<span style="font-weight:500">${e(t.content)}</span>`, 'Việc khác')).join(''), xt(het ? 'Bỏ chọn' : 'Chọn hết', 'het', het ? 0 : 1))
                        + sec('Chuyển tới', `<div class="vien">${luoi.html}</div>${xaHon(den === 'dp' ? '' : den, luoi)}`
                            + line('Kế hoạch dự phòng', co ? 'Việc khác không cất vào đây được' : 'Cất lại, chưa định ngày', den === 'dp' ? ic('ok', 21, 'var(--lachu)') : goIc, { i: 'lop', do: 'dp', off: co, c: co ? 'dis' : '' }));
                },
                foot: () => {
                    const n = mon().length + viec().length, g = den && den !== 'dp' ? gop(den, mon()) : [];
                    return n || den ? foot(btn(!n ? 'Chưa chọn món nào' : !den ? 'Chưa chọn ngày' : den === 'dp' ? `Cất ${goiTen()} vào dự phòng` : `Chuyển ${goiTen()} sang ${dm(den)}`, 'pri', '', { do: 'ghi', off: !n || !den }), g.length ? `<div class="ft2">${g.slice(0, 3).join('<br>')}${g.length > 3 ? `<br>và ${g.length - 3} món nữa cộng dồn` : ''}</div>` : '')
                        : foot(btn('Chưa chọn món nào', 'pri', '', { do: 'ghi', off: true }));
                },
                change: (o, x, L) => { if (x.checked) chon.add(o); else chon.delete(o); if (den === 'dp' && viec().length) den = ''; L.refresh(); },
                on: {
                    het: (co, L) => { const d = ngay(k); chon.clear(); if (co === '1') { d.items.forEach(p => chon.add('m' + p.id)); d.tasks.forEach(t => chon.add('v' + t.id)); if (den === 'dp' && d.tasks.length) den = ''; } L.refresh(); },
                    den: (x, L) => { den = x; L.refresh(); }, dp: (x, L) => { den = 'dp'; L.refresh(); },
                    xa: (x, L) => { chonXa(den === 'dp' ? '' : den, k).then(r => { if (r) { den = r; L.refresh(); } }); },
                    ghi: async (x, L) => {
                        if (!await ghiSl()) return;
                        const cau = den === 'dp' ? `Đã cất ${goiTen()} vào dự phòng.` : `Đã chuyển ${goiTen()} sang ${dm(den)}.`;
                        const r = await ghi('ltp_move_items', { from: k, to: den === 'dp' ? '' : den, products: mon().map(p => p.id).join(), tasks: viec().map(t => t.id).join() });
                        roi = true;
                        L.close();
                        N.toast(r.moved ? cau : `Các món này không còn ở ngày ${dm(k)}. Xem lại lịch.`);
                    }
                }
            });
        });
    }

    function moDoi(k) {
        let b = cong(k, 1) <= S.max ? cong(k, 1) : cong(k, -1);
        const the = (k1, tu) => { const d = ngay(tu); return `<section class="sec ng"><div class="ngh"><b>${thu(k1)}, ${dm(k1)}</b><small>${d.items.length} món</small></div>${d.items.length || d.tasks.length ? `<div class="ngr">${ruotNgay(k1, d)}</div>` : '<div class="ngr tr">Trống</div>'}</section>`; };
        N.open({
            title: 'Đổi kế hoạch hai ngày', x: true, live: true,
            body: () => sec('', row('Ngày đang xem', `${thu(k)}, ${dm(k)}`) + row('Đổi với', `${thu(b)}, ${dm(b)}`, { i: 'cal', do: 'chon' })) + '<div class="gt"><h2>Sau khi đổi</h2></div>' + the(k, b) + `<div class="giao"><span>${ic('swap')}</span></div>` + the(b, k)
                + (dangChay(k) || dangChay(b) ? box('y', `Kế hoạch hằng ngày đang chạy ngày ${dm(S.running.date)}. Đổi xong thì bấm Xuất lại ở ngày đó, bên kia mới đổi theo.`) : ''),
            foot: () => foot(btn('Thôi', 'out', '', '_dong') + btn('Đổi cho nhau', 'pri', 'swap', { do: 'ghi', off: !dau(k) && !dau(b) })),
            on: {
                chon: (x, L) => { lich({ title: 'Đổi với ngày nào?', value: b, ok: d => 'Đổi với ' + dm(d) }).then(r => { if (!r) return; if (r.date === k) { N.toast('Chọn một ngày khác ngày đang xem.'); return; } b = r.date; L.refresh(); }); },
                ghi: async (x, L) => {
                    if (!await ghiSl()) return;
                    await ghi('ltp_swap_days', { date_a: k, date_b: b, mark_a: dau(k), mark_b: dau(b) });
                    L.close();
                    N.toast(`Đã đổi kế hoạch ${dm(k)} và ${dm(b)} cho nhau.`);
                }
            }
        });
    }

    /* =================================================================
     *  XUẤT SANG KẾ HOẠCH HẰNG NGÀY
     * ================================================================= */
    /** Hỏi máy chủ sẽ xuất những gì (không ghi gì), rồi mới hỏi lại người dùng. */
    async function xuat(k) {
        if (!await ghiSl()) return;
        const x = await goi('export_plan_by_date', { plan_date: k, preview: 1 });
        if (!x.success) throw new Error(x.message || 'Chưa xem trước được. Thử lại.');
        const t = soThieu(k), c = x.running;
        let r = null;
        N.ask({
            title: `${S.shared[k] ? 'Xuất lại' : 'Xuất'} kế hoạch ${dm(k)}?`, ok: S.shared[k] ? 'Xuất lại' : 'Xuất', icon: 'gui',
            html: row('Sản phẩm', x.item_count) + row('Việc khác', x.task_count) + (t ? row('Món thiếu nguyên vật liệu', `<span class="or">${t}</span>`) : '')
                + (x.no_quantity.length ? box('y', `Chưa có số lượng: <b>${x.no_quantity.map(e).join(', ')}</b>.`) : '')
                + (x.rounded.length ? box('y', `Kế hoạch hằng ngày chỉ nhận số nguyên, sẽ làm tròn: ${x.rounded.map(m => `${e(m.name)} ${sl2(m.from)} thành <b>${m.to}</b>`).join('; ')}.`) : '')
                + (!c ? '' : c.same_date ? box('y', `Ngày này đã xuất rồi (${c.item_count} món). Xuất lại thì những chỗ đã sửa, đã đánh dấu bên Kế hoạch hằng ngày sẽ mất.`)
                    : box('y', `Kế hoạch hằng ngày đang chạy là của <b>${c.date === S.today ? 'hôm nay ' : 'ngày '}${dm(c.date)}</b> (${c.item_count} món). Xuất xong thì bên đó đổi ngay sang ${dm(k)}, kế hoạch ${dm(c.date)} chỉ còn xem lại, không sửa được.`))
                + box('g', 'Máy đẩy chuông cho mọi người xem được màn Kế hoạch hằng ngày.'),
            run: () => ghi('export_plan_by_date', { plan_date: k }).then(kq => { r = kq; })
        }).then(ok => { if (ok) daXuat(k, x, r); });
    }
    function daXuat(k, x, r) {
        const gio = new Date().toTimeString().slice(0, 5);
        N.open({
            title: 'Kết quả', done: true,
            body: () => `<div class="done"><span>${ic('ok', 38)}</span><h2>Đã xuất kế hoạch ${dm(k)}</h2><small>${demChu(r.item_count, x.task_count)} · ${gio}</small></div>`
                + sec('', (r.notified ? line('Đã đẩy chuông', `${r.notified} người xem được Kế hoạch hằng ngày`, ic('ok', 21, 'var(--lachu)'), { i: 'gui' }) : line('Không đẩy chuông lần này', 'Vừa báo chưa đầy một phút trước, hoặc chưa có ai khác xem được Kế hoạch hằng ngày', '', { i: 'gui' }))
                    + line('Sửa lịch sau khi xuất', 'Bấm Xuất lại ở ngày đó, bên kia mới đổi theo', '', { i: 'pen' }))
                + (S.isAdmin ? box('y', 'Vào Kế hoạch hằng ngày xem công thức rồi duyệt, nhân viên mới thấy công thức.') : ''),
            foot: () => foot(btn('Về lịch', S.canOpen ? 'out' : 'pri', '', 've') + (S.canOpen ? btn('Xem kế hoạch', 'pri', 'gui', 'xem') : '')),
            on: { ve: () => { N.root(); }, xem: () => { sangHangNgay(); } }
        });
    }

    /* =================================================================
     *  DỰ PHÒNG
     * ================================================================= */
    const HAN = { '1w': '1 tuần', '2w': '2 tuần', '1m': '1 tháng' };
    function hanXoa(p) {
        const con = Math.round((new Date(p.expires) - new Date(S.today)) / 864e5);
        return con <= (S.ttl === '1w' ? 2 : 7) ? `<b class="or">tự xóa ${dm(p.expires)}, còn ${Math.max(0, con)} ngày</b>` : 'tự xóa ' + dm(p.expires);
    }
    const theDp = p => `<section class="sec dp">${line(ten(p), `Tạo ${dm(p.created)} · ${hanXoa(p)}`, `<button type="button" class="xx" data-do="bo" data-id="${p.id}" aria-label="Bỏ ${e(p.name)}">${ic('x', 18)}</button>`, { c: 'lien' })}`
        + `<button type="button" class="gc" data-do="ghichu" data-id="${p.id}">${ic('note', 16, 'var(--mo)')}<span>${p.note ? e(p.note) : 'Chưa có ghi chú'}</span><b>${p.note ? 'Sửa' : 'Ghi chú'}</b></button>`
        + `<div class="hai">${step('b' + p.id, sl(p, 'b'), { nhan: 'Số lượng ' + p.name })}${mini('Xếp vào ngày', 'cal', { do: 'xep', id: p.id })}</div></section>`;
    function moDuPhong() {
        const lay = id => S.backup.find(p => p.id === Number(id));
        N.open(Object.assign(oTuLuu(), {
            title: 'Kế hoạch dự phòng', live: true,
            body: () => sec('', row('Tự xóa sau', HAN[S.ttl], { i: 'go', do: 'han' })) + S.backup.map(theDp).join('')
                + `<button type="button" class="dash" data-do="them">${ic('plus')}Thêm món dự phòng</button><p class="hint">${S.backup.length ? 'Đổi số là máy lưu ngay, không có nút Lưu.' : 'Món muốn làm mà chưa định ngày thì để ở đây, có ngày thì xếp vào lịch.'}</p>`,
            on: {
                han: () => { doiHan(); }, them: () => { moThem(''); }, xep: id => { xepDuPhong(lay(id)); }, ghichu: id => { ghiChu(lay(id)); },
                bo: id => {
                    const p = lay(id);
                    N.ask({ title: 'Bỏ món dự phòng?', text: `<b>${e(p.name)}</b>${p.note ? '<br>' + e(p.note) : ''}`, ok: 'Bỏ', kind: 'dan', icon: 'bin', run: () => { cho.delete('b' + p.id); return ghi('ltp_backup_delete', { id: p.id }); } })
                        .then(ok => { if (ok) N.toast(`Đã bỏ ${p.name}.`); });
                }
            }
        }));
    }
    function ghiChu(p) {
        N.sheet({
            title: 'Ghi chú', focus: 'note',
            body: () => `<p class="p"><b>${e(p.name)}</b></p><div><textarea class="fld tx" data-f="note" rows="3" maxlength="250" placeholder="Ví dụ: chờ hộp giấy mới" aria-label="Ghi chú">${e(p.note)}</textarea></div>`,
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            dirty: L => motDong(L.val('note')) !== p.note.trim() && { title: 'Bỏ chỗ vừa sửa?', text: 'Ghi chú mới chưa được lưu.' },
            on: { luu: async (x, L) => { await ghi('ltp_backup_update_note', { id: p.id, note: motDong(L.val('note')) }); L.close(); N.toast('Đã lưu ghi chú.'); } }
        });
    }
    function xepDuPhong(p0) {
        let den = '';
        const lay = () => dongCua('b' + p0.id) || p0;
        N.sheet({
            title: 'Xếp vào ngày nào?',
            body: () => { const p = lay(), luoi = haiTuan(S.today, den), g = den ? gop(den, [p], 'b') : []; return `<p class="p"><b>${e(p.name)}</b> · ${sl(p, 'b') ? `${sl2(sl(p, 'b'))} ${e(p.unit)}` : 'chưa có số lượng'}</p>${luoi.html}<div style="height:8px"></div>${xaHon(den, luoi)}${g.length ? `<p class="hint">Ngày này đã có món đó. ${g[0]}</p>` : ''}`; },
            foot: () => btn('Thôi', 'out', '', '_dong') + btn(den ? 'Xếp vào ' + dm(den) : 'Chọn ngày', 'pri', '', { do: 'ghi', off: !den }),
            on: {
                den: (k, L) => { den = k; L.refresh(); }, xa: (x, L) => { chonXa(den).then(r => { if (r) { den = r; L.refresh(); } }); },
                ghi: async (x, L) => {
                    if (!await ghiSl()) return;
                    await ghi('ltp_backup_to_day', { id: p0.id, plan_date: den, merge: 1 });
                    L.close();
                    N.toast(`Đã xếp ${p0.name} vào ${dm(den)}.`);
                }
            }
        });
    }
    function doiHan() {
        const L = N.sheet({
            title: 'Tự xóa món dự phòng sau', live: true,
            body: () => '<p class="p">Tính từ ngày tạo.</p>' + Object.keys(HAN).map(h => line(HAN[h], h === S.ttl ? 'Đang dùng' : S.expired[h].length ? `<b class="or">Xóa luôn ${S.expired[h].length} món đã quá hạn này</b>` : '', h === S.ttl ? ic('ok', 21, 'var(--lachu)') : '', { do: 'chon', id: h })).join(''),
            foot: () => btn('Đóng', 'out', '', '_dong'),
            on: {
                chon: h => {
                    const mat = S.expired[h], xong = () => { L.close(); N.toast(`Món dự phòng tự xóa sau ${HAN[h]}.`); };
                    if (h === S.ttl) { L.close(); return null; }
                    if (!mat.length) return ghi('ltp_backup_set_ttl', { ttl: h }).then(xong);
                    N.ask({ title: `Đổi thành ${HAN[h]}?`, ok: 'Đổi và xóa', kind: 'dan', icon: 'bin', warn: `Xóa luôn <b>${mat.length} món</b> đã tạo quá ${HAN[h]}: ${mat.map(e).join(', ')}. Không lấy lại được.`, run: () => ghi('ltp_backup_set_ttl', { ttl: h, confirm: 1 }) })
                        .then(ok => { if (ok) xong(); });
                    return null;
                }
            }
        });
    }

    /* =================================================================
     *  TỒN KHO, ĐÃ HOÀN THÀNH
     * ================================================================= */
    function moTon() {
        let ds = null, hong = false, tab = 'materials', tk = null;
        const nap = L => { hong = false; ds = null; L.refresh(); return napDm(true).then(r => { ds = r; }, err => { hong = true; N.fail(err); }).then(() => { if (P.con(L)) L.refresh(); }); };
        const dong = m => line(tenTo(m, tk ? tk.to : e), tenGoc(m, tk ? tk.to : e), `<span class="q ${m.stock > 0 ? 'gr' : 'or'}">${m.stock ? lg(m.stock) : 'Hết'}</span>`);
        nap(N.open({
            title: 'Tồn kho', search: { ph: 'Tìm tên, tên thường gọi, mã…', input: (v, L) => { tk = v ? D.tim(v) : null; veDau(L); } },
            body: L => {
                const dau2 = tabs([['materials', 'Nguyên vật liệu'], ['products', 'Thành phẩm']], tab, 'tab');
                if (hong) return dau2 + P.chuaTai('Chưa tải được tồn kho');
                if (!ds) return dau2 + loading();
                const tim = tk ? ds[tab].filter(m => khop(tk, m)) : ds[tab], p = paging(L, tim, 20);
                return dau2 + (tim.length ? sec(tk ? `Tìm thấy · ${tim.length}` : `Tất cả · ${tim.length}`, p.ds.map(dong).join('')) + p.html : empty('find', 'Không tìm thấy', tk && ds[tab === 'products' ? 'materials' : 'products'].some(m => khop(tk, m)) ? `Có ở thẻ ${tab === 'products' ? 'Nguyên vật liệu' : 'Thành phẩm'} bên cạnh.` : 'Thử gõ ngắn hơn hoặc chữ khác.'))
                    + '<p class="hint">Tồn lúc mở màn này. Gõ không dấu cũng ra.</p>';
            },
            on: { lai: (id, L) => nap(L), tab: (id, L) => { tab = id; L.page = 1; veDau(L); } }
        }));
    }

    /** k: mở từ một ngày đã cất trên lịch thì kéo tới đúng ngày đó. */
    function moXong(k) {
        let ds = null, hong = false;
        const MOI = 10;
        const nap = L => {
            hong = false; ds = null; L.refresh();
            return goi('ltp_completed').then(r => { if (!r.ok) throw new Error(r.message); ds = r.days; }).catch(err => { hong = true; N.fail(err); }).then(() => {
                if (!P.con(L)) return;
                const i = k && ds ? ds.findIndex(d => d.date === k) : -1;
                if (i >= 0) L.page = Math.floor(i / MOI) + 1;
                L.refresh();
                if (i >= 0) L.$(`[data-ngay="${k}"]`).scrollIntoView();
                else if (k && ds) N.toast(`Ngày ${dm(k)} không có món nào được cất.`);
                k = '';
            });
        };
        nap(N.open({
            title: 'Đã hoàn thành',
            more: L => {
                if (!ds) return;
                N.options({ title: 'Đã hoàn thành', items: [{ id: 'xoa', t: 'Xóa danh sách đã hoàn thành', s: ds.length ? ds.length + ' ngày' : 'Chưa có ngày nào', i: 'bin', red: true, off: !ds.length }] }).then(chon => {
                    if (chon) N.ask({
                        title: 'Xóa danh sách đã hoàn thành?', text: ds.length > 1 ? `${ds.length} ngày, từ ${ngayVN(ds[ds.length - 1].date)} đến ${ngayVN(ds[0].date)}` : ngayVN(ds[0].date), ok: 'Xóa danh sách', kind: 'dan', icon: 'bin',
                        warn: 'Xóa hết món và việc khác của các ngày này. Không lấy lại được. Lịch đang chạy và dự phòng giữ nguyên.', run: () => ghi('ltp_clear_completed', { upto: ds[0].date })
                    }).then(ok => { if (ok) { N.toast('Đã xóa danh sách.'); nap(L); } });
                });
            },
            body: L => {
                if (hong) return P.chuaTai('Chưa tải được danh sách');
                if (!ds) return loading();
                if (!ds.length) return empty('hist', 'Chưa có ngày nào', 'Ngày cũ cất khỏi lịch thì hiện ở đây.');
                const p = paging(L, ds, MOI, 'ngày');
                return p.ds.map(d => `<section class="sec ng" data-ngay="${d.date}"><div class="ngh"><b>${thu(d.date)}, ${ngayVN(d.date)}</b>${ic('ok', 19, 'var(--lachu)')}</div><div class="ngr">${d.items.map(m => `<div class="m1">${ic('box', 18, 'var(--tat)')}<span>${ten(m)}</span><b>${sl2(m.qty)}</b></div>`).join('')}${d.tasks.map(content => viecGon({ content })).join('')}</div></section>`).join('') + p.html;
            },
            on: { lai: (id, L) => nap(L) }
        }));
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    /** Về khổ máy tính sau khi đã ghi ở khổ điện thoại: thay ruột bảng bằng bảng mới, không tải lại trang để xoay về thì các lớp đang mở còn nguyên. */
    async function lamMoiBang() {
        const cu = document.querySelector('#wrapper .content');
        cu.style.cssText = 'opacity:.4;pointer-events:none';
        try {
            await ghiSl();
            const moi = new DOMParser().parseFromString(await (await fetch(location.href, { credentials: 'same-origin' })).text(), 'text/html');
            ['#ltp-board', '#ltp-completed .ltp-completed-body', '#ltp-completed .ltp-completed-count', '#ltp-backup-list'].forEach(s => { cu.querySelector(s).innerHTML = moi.querySelector(s).innerHTML; });
            cu.querySelector('.ltp-backup-empty').hidden = moi.querySelector('.ltp-backup-empty').hidden;
            cu.querySelectorAll('[name="ltp-bk-ttl"]').forEach(x => { x.checked = x.value === S.ttl; });
            daGhi = false;
            cu.style.cssText = '';
        } catch (err) { alert('Chưa lấy được kế hoạch mới. Kiểm tra mạng rồi tải lại trang.'); }
    }
    // Sang Kế hoạch hằng ngày rồi bấm Quay lại: mở đúng ngày vừa xem.
    const NHO = 'ltp_ngay_vua_xem';
    function layNgay() { try { const k = sessionStorage.getItem(NHO); sessionStorage.removeItem(NHO); return k; } catch (err) { return ''; } }

    let vuaTai = true;          // trang vừa tải đã có số mới, khỏi hỏi lại
    N.start(manDau, {
        an: '.ltp-modal-mask,.ltp-inline-suggest,.ltp-hoi,#ltp-day-modal', roi: ghiSl,
        vao: () => { if (!vuaTai) lamLai(); },
        ra: () => { if (daGhi || cho.size) lamMoiBang(); }
    });
    vuaTai = false;
    P.lamMoi(lamLai, () => true);
    document.addEventListener('visibilitychange', () => {
        const o = N.el.activeElement;
        if (!document.hidden) return;
        if (o && o.closest('.step')) o.blur();          // để con trỏ nằm lại thì mở máy ra ô này không vẽ lại, rời ô là đè số cũ lên số người khác vừa sửa
        ghiSl();
    });
    window.addEventListener('pageshow', ev => {
        if (!ev.persisted) return;
        const k = layNgay();
        if (N.onPhone()) { lamLai(); if (k) moNgay(k); }
    });
    const vuaXem = layNgay(), lui = (performance.getEntriesByType('navigation')[0] || {}).type === 'back_forward';
    if (N.onPhone() && lui && vuaXem) moNgay(vuaXem);
})();
