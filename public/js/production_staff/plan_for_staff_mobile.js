/* =====================================================================
 *  KẾ HOẠCH SẢN XUẤT HẰNG NGÀY — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, nút, lịch, khung trượt, xem hình, chụp ảnh: NVM   (public/js/shared/mobile_app.js)
 *    · Mọi lần đọc và ghi:                                PF_CORE (plan_for_staff.js) — đúng những hàm bản máy tính đang dùng.
 *  Danh sách đổi ở PF_CORE thì document phát 'pf:changed' và màn tự vẽ lại.
 *
 *  Kế hoạch đang chạy → Một sản phẩm → (đối chiếu nguyên vật liệu · bao bì · đổi tên · công thức)
 *                     → Thêm sản phẩm · Thêm việc khác · Gửi cho nhân viên · Các công thức chưa duyệt
 *                     → Kế hoạch ngày cũ (trang riêng, chỉ xem)
 *
 *  Quản trị: đủ mọi nút · Người được sửa: 3 ô kiểm tra, số lượng, bao bì, thêm món, thêm việc, chỉ bỏ được món mình vừa thêm
 *  · Người chỉ xem: xem, đối chiếu, xem công thức đã duyệt. Máy chủ cũng chặn y như vậy.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.PF_CORE;
    if (!N || !C) return;

    const { e, nf, ngayVN, ic, goIc, btn, foot, sec, row, line, chip, box, add, empty, loading, fld, field, step } = N;
    const D = () => C.data();                                     // đọc lại mỗi lần: nạp lại kế hoạch là có dữ liệu mới
    const ngayCu = () => D().hist;                                // đang xem một ngày cũ
    const suaDuoc = () => !!D().canEdit && !ngayCu();
    const quanTri = () => !!D().isAdmin && suaDuoc();

    N.icon({
        chuong: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
        gui: '<path d="M20.5 3.5L3 10.5l6.5 3 3 6.5z"/><path d="M20.5 3.5l-11 10"/>',
        gach: '<path d="M9.5 6H20M9.5 12H20M9.5 18H20"/><circle cx="4.8" cy="6" r="1.1"/><circle cx="4.8" cy="12" r="1.1"/><circle cx="4.8" cy="18" r="1.1"/>'
    });

    /* Lời nhắc có chữ màu do quản trị chọn trên nền trắng, nên khối .rich và ô soạn luôn là "giấy" sáng, kể cả giao diện tối. */
    N.css(`.tn{width:46px;height:46px;border-radius:10px;background:var(--xam);color:var(--mo);display:flex;align-items:center;justify-content:center;flex:none;overflow:hidden}.tn img{width:100%;height:100%;object-fit:cover}.tn.to{width:60px;height:60px}
.q{font-size:18px;font-weight:700;flex:none}.qs{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.qs i{font-style:normal;font-size:12px;font-weight:600;color:var(--chu2);background:var(--xam);border-radius:6px;padding:2px 7px}
.cs{display:flex;flex-wrap:wrap;gap:6px;padding:10px 2px;border-bottom:1px solid var(--vien)}.mo{color:var(--mo);font-weight:400}
.q3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 0}.q3 .o{height:48px;border:1px solid var(--vien2);border-radius:10px;display:flex;align-items:center;justify-content:center;gap:7px;font-weight:600;font-size:13px;white-space:nowrap}.q3 .tick{width:22px;height:22px;border-radius:6px}.q3 .bat{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}.q3.khoa .o{border-color:transparent;background:none;color:inherit;justify-content:flex-start}
.so{width:26px;height:26px;border-radius:99px;background:var(--xam);color:var(--chu2);font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;flex:none}.xx{width:44px;height:44px;margin:-8px -10px -8px 0;display:flex;align-items:center;justify-content:center;color:var(--mo);flex:none}.thuong .mt>b{font-weight:500}
.nutnho{width:100%;align-items:center}.nutnho>span{flex:1}.luuy{padding:11px 2px;line-height:1.6;font-size:14.5px;overflow-wrap:anywhere;white-space:pre-line}
.trong{height:200px;width:100%;border:1.5px dashed var(--tat);border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:0 16px;text-align:center;color:var(--chu3);font-weight:600;background:var(--o)}.sec .trong,.anhct{margin-top:12px}
.anhct{display:flex;align-items:center;justify-content:center;width:100%;height:260px;border-radius:12px;overflow:hidden;background:var(--xam);color:var(--chu3)}.anhct img{max-width:100%;max-height:100%;display:block}
.dk{display:flex;gap:8px;padding:12px 0}.dk .mini{flex:1 1 auto;padding:0 8px}.dk .goh{border-color:var(--dochu);color:var(--dochu)}.but{margin:-12px -10px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:var(--lachu);align-self:center}
.hai{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-bottom:10px}.hai div{text-align:center}.hai img{display:block;width:100%;height:150px;object-fit:contain;background:var(--xam);border-radius:10px;margin-bottom:5px}
.rich,.os{background:#FFFDF5;border:1px solid #F3D2A6;color:#1F2937;border-radius:10px}.sb>.rich{border-bottom:1px solid #F3D2A6}.rich{margin:10px 0;padding:10px 13px;line-height:1.6;font-size:14.5px;text-align:left;overflow-wrap:anywhere}.rich ul{margin:3px 0 0;padding-left:20px}
.rt{display:flex;gap:8px;padding-top:10px}.rt button{flex:1;height:46px;border:1px solid var(--vien2);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:17px;background:var(--the)}.rt .bat{background:var(--chon);border-color:var(--xanh);color:var(--lachu)}.rt i.m{width:24px;height:24px;border-radius:99px;border:1px solid rgba(255,255,255,.55)}
.os{margin:10px 0;min-height:230px;padding:12px 14px}.dem{display:flex;justify-content:space-between;gap:10px;padding:0 2px 11px;font-size:12.5px;color:var(--chu3)}.dem .qua{color:var(--dochu)}
.nhac .grab,.nhac .sh{display:none}.nhac .sheet{inset:0 20px;margin:auto;height:fit-content;max-width:440px;max-height:86%;border-radius:18px;padding:20px 18px 14px;text-align:center}.nhac .sheet.vao{animation:nvm-mo .25s ease-out}.nhac .sheet,.nhac .dim{transition:opacity var(--tan,.9s)}.nhac.tan .sheet,.nhac.tan .dim{opacity:0}
.nhac .ch{width:58px;height:58px;border-radius:99px;background:#FFF3E0;color:#B45309;display:inline-flex;align-items:center;justify-content:center}.nhac h3{margin:6px 0 0;font-size:19px;font-weight:700}.nhac .rich{font-size:16px;margin:12px 0}.nhac .fb{flex-wrap:wrap;gap:4px}.nhac .fb .btn{flex:1 0 100%}.nhac .fb .hint{flex:1 0 100%}
.thanh{height:5px;border-radius:9px;background:var(--vien);overflow:hidden}.thanh i{display:block;height:100%;background:var(--xanh);transform-origin:left;animation:pf-can linear forwards}@keyframes pf-can{to{transform:scaleX(0)}}
.den .empty b,.den .empty small{color:#fff}.den .empty{height:100%;justify-content:center}`);

    /* ---------- Chữ ---------- */
    const THU = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const thu = k => { const p = k.split('-').map(Number); return THU[new Date(p[0], p[1] - 1, p[2]).getDay()]; };
    const dm = k => k.slice(8, 10) + '/' + k.slice(5, 7);                       // '2026-12-29' → '29/12'
    const sl = n => nf(n, 0);
    const chuCua = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.trim(); };
    /** Kết quả { ok, message } của PF_CORE: hỏng thì báo đỏ. Trả về ok. */
    const bao = r => { if (r && !r.ok && r.message) N.toast(r.message, 'r'); return !!(r && r.ok); };
    /** Như trên, dùng cho run của khung hỏi lại: hỏng thì ném lỗi để khung ở lại. */
    const phaiDuoc = r => { if (!r || !r.ok) throw new Error(r && r.message || 'Có lỗi, thử lại.'); return r; };

    const QC = [['sample', 'Lấy mẫu'], ['test', 'Test'], ['check_inventory', 'Kiểm tồn']];
    const BAO_BI = { inner: 'trong', outer: 'ngoài' };

    /* ---------- Hình đại diện sản phẩm. Hình nào tải hỏng thì thôi, dùng biểu tượng ---------- */
    const hinhHong = new Set();
    const hinh = (p, co, cls) => `<span class="tn${cls ? ' ' + cls : ''}">${p.img && !hinhHong.has(p.img) ? `<img src="${e(p.img)}" alt="" loading="lazy">` : ic('box', co)}</span>`;
    N.el.addEventListener('error', ev => {
        const x = ev.target, o = x.tagName === 'IMG' && x.closest('.tn,.anhct');
        if (!o) return;
        if (o.matches('.tn')) hinhHong.add(x.getAttribute('src'));
        o.innerHTML = o.matches('.tn') ? ic('box', 24) : 'Không tải được hình';
    }, true);

    /* ---------- Công thức chưa duyệt ---------- */
    const ct = p => (D().formula || {})[p.id] || {};
    /** Các món đã có hình mà chưa duyệt cho nhân viên xem (cùng cách đếm với máy chủ). */
    const choDuyet = () => (quanTri() ? C.plans().filter(p => ct(p).image && !ct(p).approved) : []);
    const canGui = () => C.dirty() || !!D().unsent;

    /* ---------- Số lượng: bấm − + liền nhau thì gom lại ghi một lần; đang ghi dở thì số mới chờ số cũ xong ---------- */
    const slCho = new Map();          // mã sản phẩm → số chưa ghi
    let slHen = 0, slDang = null;
    const slCua = p => (slCho.has(p.id) ? slCho.get(p.id) : p.qty);
    /** n = null: ô đang để trống, coi như không đổi. */
    function datSl(pid, n, cho) {
        clearTimeout(slHen);
        if (n === null) slCho.delete(pid); else slCho.set(pid, n);
        slHen = setTimeout(ghiSl, cho);
    }
    /** Ghi hết những số lượng còn chờ. Gọi trước khi mở màn khác, gửi kế hoạch, rời trang. */
    function ghiSl() {
        clearTimeout(slHen);
        slDang = slDang || (async () => {
            while (slCho.size) {
                const [pid, n] = slCho.entries().next().value, p = C.plan(pid);
                if (p && p.qty !== n && bao(await C.setQty(pid, n)) && quanTri()) C.formula.get(pid).catch(() => {});      // số khác thì hình công thức cũng khác
                if (slCho.get(pid) === n) slCho.delete(pid);
            }
        })().then(() => { slDang = null; N.refresh(); });
        return slDang;
    }

    /* =================================================================
     *  MÀN ĐẦU: KẾ HOẠCH ĐANG CHẠY / KẾ HOẠCH NGÀY CŨ
     * ================================================================= */
    /** "Thiếu / đủ nguyên vật liệu". Người thường chỉ cần biết khi thiếu. */
    function tinhNvl(p) {
        if (ngayCu()) return null;
        if (suaDuoc() && !slCua(p)) return ['y', 'Chưa có số lượng'];
        if (p.mc && p.mc.short) return ['r', `Thiếu ${p.mc.short} nguyên vật liệu`];
        if (!quanTri()) return null;
        return !p.mc ? ['x', 'Đang đối chiếu tồn…'] : p.mc.ok ? ['g', 'Đủ nguyên vật liệu'] : ['x', p.mc.lost ? 'Chưa đối chiếu được tồn' : 'Chưa có định mức để đối chiếu'];
    }
    function tinhCt(p) {
        if (ngayCu()) return null;
        if (!quanTri()) return p.formulaView ? ['g', 'Có công thức'] : null;
        return !ct(p).image ? ['x', 'Chưa có hình công thức'] : ct(p).approved ? null : ['y', 'Công thức chưa duyệt'];
    }
    const phu = t => (!t ? '' : t[0] === 'x' ? `<small>${t[1]}</small>` : `<small class="${t[0] === 'g' ? 'gr' : 'or'}"><b>${t[1]}</b></small>`);
    const dongSp = p => {
        const dau = QC.filter(q => p.qc[q[0]]);
        return `<button type="button" class="nl" data-do="sp" data-id="${p.id}">${hinh(p, 22)}<span class="mt"><b>${e(p.name)}</b>${phu(tinhNvl(p))}${phu(tinhCt(p))}`
            + `${dau.length ? `<span class="qs">${dau.map(q => `<i>${q[1]}</i>`).join('')}</span>` : ''}</span><span class="q">${sl(slCua(p))}</span>${goIc}</button>`;
    };
    function viecKhac(coMon) {
        const ds = C.tasks(), sua = suaDuoc(), them = sua && coMon ? add('Thêm việc khác', 'plus', 'themviec') : '';
        if (!ds.length && !them) return '';
        return sec(`Việc khác${ds.length ? ' · ' + ds.length : ''}`, ds.map((v, i) => `<div class="nl thuong"><span class="so">${i + 1}</span><span class="mt"><b>${e(v.text)}</b></span>${
            sua ? `<button type="button" class="xx" data-do="goviec" data-id="${v.id}" aria-label="Gỡ việc ${i + 1}">${ic('x', 18)}</button>` : ''}</div>`).join('') + them);
    }
    function luuLuc() {
        const h = ngayCu();
        if (!h.found) return box('y', '<b>Ngày này chưa có kế hoạch nào được lưu.</b>');
        const ai = [h.saved_by, h.source].filter(Boolean).map(e).join(' · ');
        return box('y', `<b>Đang xem lại, không sửa được.</b><br>Lưu lần cuối ${String(h.saved_at).slice(11, 16)} ngày ${ngayVN(h.saved_at)}${ai ? '<br>' + ai : ''}`);
    }
    const trong = () => `<div class="trong">${ic('cal', 40)}<span>${ngayCu() ? 'Không có sản phẩm nào' : 'Chưa có kế hoạch sản xuất'}</span></div>`
        + (ngayCu() ? '' : `<p class="hint">${suaDuoc() ? 'Xuất kế hoạch từ màn Kế hoạch dài ngày sang, hoặc tìm sản phẩm ở ô trên để thêm món đầu tiên. Có món rồi mới thêm được Việc khác.'
            : 'Quản trị gửi kế hoạch xuống thì sản phẩm hiện ở đây.'}</p>`);

    const manDau = {
        title: () => (ngayCu() ? 'Kế hoạch ' + ngayVN(D().date) : 'Kế hoạch hằng ngày'),
        live: true,
        more: quanTri() ? moMenu : null,
        search: suaDuoc() ? { ph: 'Tìm sản phẩm để thêm…', go: 'them' } : null,
        body: () => {
            const ds = C.plans(), cho = choDuyet().length;
            return sec('', row('Kế hoạch ngày', `${thu(D().date)}, ${ngayVN(D().date)}<small>${ngayCu() ? 'Ngày cũ' : 'Đang chạy'}</small>`, { i: 'cal', do: 'ngay' }))
                + (ngayCu() ? luuLuc() : '')
                + (cho ? `<button type="button" class="note y nutnho" data-do="choduyet">${ic('warn')}<span><b>${cho} công thức chưa duyệt</b><br>Nhân viên chưa xem được</span>${goIc}</button>` : '')
                + (ds.length ? sec(`Sản phẩm · ${ds.length}`, ds.map(dongSp).join('')) : trong())
                + viecKhac(ds.length > 0);
        },
        foot: () => (ngayCu() ? foot(btn('Về kế hoạch đang chạy', 'pri', 'back', 'vedang'))
            : !quanTri() || (!C.plans().length && !canGui()) ? ''
                : foot(btn('Lưu &amp; Gửi kế hoạch', 'pri', 'gui', { do: 'gui', off: !canGui() }), `<div class="ft2">${canGui() ? 'Có thay đổi chưa báo cho nhân viên' : 'Chưa có thay đổi nào cần gửi'}</div>`)),
        on: {
            ngay: () => { chonNgay(); },
            vedang: veDangChay,
            sp: id => moSp(Number(id)),
            them: id => moThem(id === 'noi'),
            choduyet: moChoDuyet,
            themviec: moThemViec,
            goviec: goViec,
            gui: moGui
        }
    };

    function moMenu() {
        const n = C.plans().length, v = C.tasks().length;
        N.options({
            title: 'Kế hoạch ' + dm(D().date),
            items: [{ id: 'tai', t: 'Tải lại kế hoạch', s: 'Lấy bản mới nhất từ máy chủ', i: 'hist' }, { id: 'xoa', t: 'Xóa toàn bộ kế hoạch', s: 'Cả sản phẩm và việc khác', i: 'bin', red: true, off: !n && !v }]
        }).then(chon => {
            if (chon === 'tai') ghiSl().then(C.reload).then(() => N.toast('Đã tải bản mới nhất.'), N.fail);
            if (chon === 'xoa') N.ask({
                title: 'Xóa toàn bộ kế hoạch?', text: 'Kế hoạch ' + ngayVN(D().date), ok: 'Xóa toàn bộ', kind: 'dan', icon: 'bin',
                warn: `Xóa cả <b>${n} sản phẩm</b>${v ? ` và <b>${v} việc khác</b>` : ''}. Nhân viên cũng không còn thấy. Không lấy lại được.`,
                run: () => { slCho.clear(); return C.reset().then(phaiDuoc); }
            }).then(ok => { if (ok) N.toast('Đã xóa toàn bộ kế hoạch.'); });
        });
    }

    /* ---------- Xem kế hoạch ngày khác ---------- */
    const url = k => { const d = document.getElementById('pf-date-btn').dataset; return k === D().live ? d.urlLive : d.urlTpl.replace('__DATE__', k); };
    async function chonNgay() {
        const r = await N.pickDate({
            title: 'Xem kế hoạch ngày khác', value: D().date, now: true, jump: ['Về ngày đang chạy', D().live], none: 'Tháng này không có kế hoạch nào được lưu.',
            note: 'Ngày mờ là ngày không có kế hoạch. Ngày cũ chỉ xem, không sửa được.',
            load: thang => C.days(thang).then(x => { phaiDuoc(x); return Object.keys(x.days).concat(x.live_date || []); })
        });
        if (!r || r.date === D().date) return;
        if (r.date === D().live) { veDangChay(); return; }
        if (await roi()) N.di(url(r.date), !!ngayCu());      // từ ngày cũ này sang ngày cũ khác: thay luôn trang, nút Quay lại vẫn về kế hoạch đang chạy
    }
    /** Từ ngày cũ về kế hoạch đang chạy. Nếu vừa từ đó sang thì lùi lại, khỏi chồng thêm trang vào lịch sử. */
    function veDangChay() {
        const ve = url(D().live);
        let truoc = false;
        try { const a = new URL(document.referrer), b = new URL(ve, document.baseURI); truoc = a.origin === b.origin && a.pathname === b.pathname && a.searchParams.get('action') === b.searchParams.get('action') && history.length > 1; } catch (err) { /* mở thẳng bằng đường dẫn */ }
        N.di(() => {
            if (!truoc) { location.replace(ve); return; }
            history.back();
            setTimeout(() => location.replace(ve), 1200);      // không lùi được thì đi thẳng
        });
    }

    /** Hỏi trước khi rời màn: còn thay đổi chưa báo cho nhân viên. Trả false = ở lại. */
    async function roi() {
        await ghiSl();
        const di = !quanTri() || !C.dirty() || !C.plans().length || await new Promise(xong => {
            let kq = false;
            const L = N.sheet({
                title: 'Chưa gửi cho nhân viên',
                body: () => '<p class="p">Các chỗ vừa sửa đã lưu, nhưng nhân viên chưa nhận được chuông báo.</p>',
                foot: () => btn('Rời màn', 'out', '', 'roi') + btn('Gửi rồi rời', 'pri', 'gui', 'gui'),
                on: { roi: () => { kq = true; L.close(); }, gui: () => C.send().then(phaiDuoc).then(() => { kq = true; L.close(); }) },
                leave: () => xong(kq)
            });
        });
        if (di) C.leave();
        return di;
    }

    /* =================================================================
     *  THÊM SẢN PHẨM · VIỆC KHÁC · GỬI
     * ================================================================= */
    function moThem(noi) {
        N.choose({
            title: 'Thêm sản phẩm', ph: 'Tìm sản phẩm…', noi, live: true, load: C.searchProduct, empty: 'Không tìm thấy sản phẩm', hint: 'Gõ tên sản phẩm để tìm.',
            note: ds => (ds.length >= 15 ? 'Chỉ hiện 15 món đầu. Gõ thêm chữ để thu hẹp. ' : '') + 'Chọn xong, món vào cuối danh sách. Số lượng lấy theo lần sản xuất gần nhất, bạn sửa lại được.',
            line: (m, o) => { const co = !!C.plan(m.id); return line(e(m.product_name), co ? 'Đã có trong kế hoạch' : '', co ? ic('ok', 20) : ic('plus', 21, 'var(--lachu)'), Object.assign({ off: co, c: co ? 'dis' : '' }, o)); },
            run: async m => {
                if (!bao(await C.addProduct(m.id))) return false;
                const p = C.plan(m.id);
                N.refresh();
                N.toast(p.qty ? `Đã thêm “${p.name}”, số lượng ${sl(p.qty)}.` : `Đã thêm “${p.name}”. Món này chưa có số lượng, mở ra để nhập.`);
                return false;      // ở lại danh sách để thêm món nữa
            }
        });
    }

    function moThemViec() {
        N.sheet({
            title: 'Thêm việc khác', focus: 'viec',
            body: () => field('Việc cần làm', 'viec', '', 'vanban', { dong: 3 }) + '<p class="hint">Thêm xong ô trống lại để ghi việc tiếp theo.</p>',
            foot: () => btn('Đóng', 'out', '', '_dong') + btn('Thêm', 'pri', 'plus', 'them'),
            dirty: L => !!L.val('viec') && { title: 'Bỏ việc đang ghi?', text: 'Việc này chưa được thêm vào kế hoạch.' },
            on: {
                them: async (id, L) => {
                    const o = L.$('[data-f="viec"]'), t = o.value.replace(/\s+/g, ' ').trim();
                    if (!t) { N.toast('Ghi việc cần làm trước đã.'); return; }
                    if (!bao(await C.addTask(t))) return;
                    o.value = '';
                    o.focus();
                    N.toast(`Đã thêm. Kế hoạch có ${C.tasks().length} việc khác.`);
                }
            }
        });
    }
    function goViec(id) {
        const v = C.tasks().find(x => x.id === Number(id));
        if (v) N.ask({ title: 'Gỡ việc này?', text: e(v.text), ok: 'Gỡ', kind: 'dan', icon: 'bin', run: () => C.removeTask(v.id).then(phaiDuoc) }).then(ok => { if (ok) N.toast('Đã gỡ việc khác.'); });
    }

    async function moGui() {
        await ghiSl();
        const L = N.sheet({
            title: `Gửi kế hoạch ${dm(D().date)}?`, live: true,
            body: () => row('Sản phẩm', C.plans().length) + row('Việc khác', C.tasks().length)
                + (choDuyet().length ? row('Công thức chưa duyệt', `<span class="or">${choDuyet().length}</span>`, { i: 'go', do: 'choduyet' }) : '')
                + box('g', 'Máy đẩy chuông “Kế hoạch sản xuất vừa được cập nhật” cho quản trị và mọi người xem được màn này.'),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Gửi', 'pri', 'gui', 'gui'),
            on: {
                choduyet: () => { L.close(); moChoDuyet(); },
                gui: () => C.send().then(phaiDuoc).then(r => { const n = Number(r.res.notified) || 0; L.close(); N.toast(n ? `Đã gửi kế hoạch. Chuông báo tới ${n} người.` : 'Đã gửi. Không có ai khác để báo chuông.'); })
            }
        });
    }

    /* =================================================================
     *  MỘT SẢN PHẨM
     * ================================================================= */
    const chipCua = t => (t ? chip(t[1], t[0]) : '');
    const baO = (p, khoa) => `<div class="q3${khoa ? ' khoa' : ''}">${QC.map(([k, t]) => {
        const ruot = `<span class="tick${p.qc[k] ? ' on' : ''}">${ic('ok', 16)}</span>${t}`;
        return khoa ? `<span class="o">${ruot}</span>` : `<button type="button" class="o${p.qc[k] ? ' bat' : ''}" role="checkbox" aria-checked="${p.qc[k] ? 'true' : 'false'}" data-do="qc" data-id="${k}">${ruot}</button>`;
    }).join('')}</div>`;
    const thongTin = (p, sua) => sec('Thông tin', row('Tồn kho đầu ngày', e(p.stock || '—')) + Object.keys(BAO_BI).map(ben => {
        const b = p[ben], t = BAO_BI[ben];
        return row('Bao bì ' + t, b.name ? e(b.name) : `<span class="mo">${sua ? 'Chưa chọn' : '—'}</span>`, sua ? { i: 'go', do: 'baobi', id: ben } : null)
            + (sua ? `<label class="row"><span class="l">Quy cách ${t}</span>${fld(ben, b.spec, 'chu', { ph: 'Nhập quy cách', nhan: 'Quy cách ' + t, max: 100 })}</label>` : row('Quy cách ' + t, b.spec ? e(b.spec) : '<span class="mo">—</span>'));
    }).join(''));
    const luuY = p => (p.note ? sec('Lưu ý', `<p class="luuy">${e(p.note)}</p>`) : '');

    function moSp(pid) {
        const dau = C.plan(pid);
        if (!dau) return;
        const sua = suaDuoc();
        N.open({
            title: () => (C.plan(pid) || dau).name, live: true,
            more: sua ? () => moBaCham(pid) : null,
            body: () => {
                const p = C.plan(pid);
                if (!p) return empty('box', 'Sản phẩm không còn trong kế hoạch', 'Có thể vừa bị xóa ở máy khác.');
                if (!sua) return `<section class="sec sum"><small>Số lượng ngày ${dm(D().date)}</small><b class="big">${sl(p.qty)}</b>${p.mc && p.mc.short ? chip(`Thiếu ${p.mc.short} nguyên vật liệu`, 'r') : ''}</section>`
                    + sec('Kiểm tra', baO(p, true)) + luuY(p) + thongTin(p);
                const nhan = chipCua(tinhNvl(p)) + chipCua(tinhCt(p));
                return sec('', `<div class="nl">${hinh(p, 28, 'to')}<span class="mt"><small>Tên trong hệ thống</small><b>${e(p.systemName || p.name)}</b></span></div>${nhan ? `<div class="cs">${nhan}</div>` : ''}`
                    + `<div class="row"><span class="l">Số lượng</span>${step('sl', slCua(p), { nguyen: true, nhan: 'Số lượng' })}</div>`)
                    + sec('Kiểm tra', baO(p)) + thongTin(p, true) + luuY(p);
            },
            foot: () => {
                const p = C.plan(pid);
                if (!p || ngayCu()) return '';
                return foot(btn('Đối chiếu', 'out', 'swap', 'doichieu') + (quanTri() ? btn('Công thức', 'pri', 'img', 'congthuc') : p.formulaView ? btn('Xem công thức', 'pri', 'img', 'xemct') : ''),
                    sua ? '<div class="ft2">Sửa tới đâu máy lưu tới đó</div>' : '');
            },
            on: {
                // Không khoá nút trong lúc ghi: tích liền ba ô vẫn ăn cả ba. Hỏng thì ô tự trở lại như cũ.
                qc: (k, L) => { C.setQc(pid, k, !C.plan(pid).qc[k]).then(r => { bao(r); N.refresh(); }); L.refresh(); },
                baobi: ben => moBaoBi(pid, ben),
                doichieu: () => moDoiChieu(pid),
                congthuc: () => moCongThuc(pid),
                xemct: () => xemCongThuc(pid)
            },
            input: (ten, o) => { if (ten === 'sl') datSl(pid, o.value === '' ? null : Number(o.value), 1200); },
            change: (ten, o, L) => {
                if (ten !== 'sl') { C.setSpec(pid, ten, o.value.trim()).then(bao); return; }
                if (o.value === '') { slCho.delete(pid); L.refresh(); return; }      // để trống = không đổi
                datSl(pid, Number(o.value), 700);
            },
            leave: ghiSl
        });
    }

    function moBaCham(pid) {
        const p = C.plan(pid);
        if (!p) return;
        N.options({
            title: p.name,
            items: [{ id: 'ten', t: 'Đổi tên gọi', s: 'Tên hiện trên kế hoạch', i: 'pen' }]
                .concat(quanTri() || p.isNew ? { id: 'xoa', t: 'Xóa khỏi kế hoạch', s: 'Chỉ bỏ khỏi ngày ' + dm(D().date), i: 'bin', red: true } : [])
        }).then(chon => {
            if (chon === 'ten') doiTen({
                cu: p.name, goc: p.systemName, trongDuoc: true, ghi: t => C.setName(pid, t),
                nhac: 'Các màn khác đang dùng tên gọi này cũng đổi theo. Để trống thì hiện tên trong hệ thống.'
            });
            if (chon === 'xoa') xoaSp(p);
        });
    }
    function xoaSp(p) {
        const het = C.plans().length === 1 && C.tasks().length;
        N.ask({
            title: `Xóa khỏi kế hoạch ${dm(D().date)}?`, text: `<b>${e(p.name)}</b><br>Số lượng ${sl(slCua(p))}`, ok: 'Xóa', kind: 'dan', icon: 'bin',
            html: box('y', `Nhân viên sẽ không còn thấy sản phẩm này. Công thức, lời nhắc vẫn giữ.${het ? '' : ' Việc khác giữ nguyên.'}`),
            warn: het ? `Đây là sản phẩm cuối cùng. Xóa thì <b>${het} việc khác</b> cũng bị xóa theo.` : '',
            run: () => { slCho.delete(p.id); return C.removeProduct(p.id).then(phaiDuoc); }
        }).then(ok => { if (ok) { N.root(); N.toast(`Đã xóa “${p.name}” khỏi kế hoạch.`); } });
    }
    /** o = { cu: tên đang gọi, goc: tên trong hệ thống, nhac, trongDuoc: được để trống, ghi(tên) → Promise<{ ok, message }> } */
    function doiTen(o) {
        const chu = L => L.val('ten').replace(/\s+/g, ' ');
        N.sheet({
            title: 'Đổi tên gọi', focus: 'ten',
            body: () => field('Tên gọi', 'ten', o.cu, 'vanban', { dong: 2, max: 255 }) + (o.goc ? row('Tên trong hệ thống', e(o.goc)) : '') + box('g', o.nhac),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            dirty: L => chu(L) !== o.cu && { title: 'Bỏ tên vừa gõ?', text: '' },
            on: {
                luu: async (id, L) => {
                    const t = chu(L);
                    if (!t && !o.trongDuoc) { N.toast('Gõ tên gọi trước đã.'); return; }
                    if (t !== o.cu && !bao(await o.ghi(t))) return;
                    L.close();
                    if (t !== o.cu) N.toast('Đã đổi tên gọi.');
                }
            }
        });
    }

    /* ---------- Đối chiếu nguyên vật liệu ---------- */
    function moDoiChieu(pid) {
        let g = null, loi = '';
        const so3 = (n, dv) => nf(n, 3) + (dv ? ' ' + e(dv) : '');
        const tai = () => { g = null; loi = ''; L.refresh(); return ghiSl().then(() => C.check(pid)).then(r => { g = r || {}; }, err => { loi = err instanceof TypeError ? 'Mất kết nối' : 'Không tải được'; }).then(() => { L.refresh(); }); };
        const L = N.open({
            title: 'Đối chiếu nguyên vật liệu',
            body: () => {
                const p = C.plan(pid);
                if (loi) return empty('warn', loi, 'Kiểm tra mạng rồi bấm Thử lại.');
                if (!g || !p) return loading('Đang đối chiếu tồn…');
                if (!g.ok) return empty('swap', 'Chưa đối chiếu được', e(g.reason || 'Chưa có dữ liệu đối chiếu.'));
                const ds = (g.rows || []).slice().sort((a, b) => !!b.short - !!a.short);      // món thiếu lên đầu
                return box(g.short_count ? 'r' : 'g', `<b>${g.short_count ? `Thiếu ${g.short_count} nguyên vật liệu` : 'Đủ nguyên vật liệu'}</b><br>${e(p.name)}, số lượng ${sl(p.qty)}`)
                    + sec(`Nguyên vật liệu · ${ds.length}`, ds.map(m => line(e(m.name), `Cần ${so3(m.need, m.unit)} · tồn ${so3(m.stock, m.unit)}`, m.short ? chip('Thiếu ' + so3(-m.diff, m.unit), 'r') : chip('Đủ', 'g'))).join(''))
                    + (g.last_date ? `<p class="hint">Lượng cần tính theo định mức của lần sản xuất gần nhất (${ngayVN(g.last_date) || e(g.last_date)}).</p>` : '');
            },
            foot: () => (loi ? foot(btn('Thử lại', 'pri', '', 'tai')) : ''),
            on: { tai }
        });
        tai();
    }

    /* ---------- Bao bì trong, bao bì ngoài ---------- */
    function moBaoBi(pid, ben) {
        const t = BAO_BI[ben], cua = () => (C.plan(pid) || {})[ben] || { id: 0, name: '' };
        let kw = '', ds = [], cho = false, lan = 0;
        N.open({
            title: 'Chọn bao bì ' + t, x: true, live: true,
            search: {
                ph: 'Tìm bao bì…', focus: !cua().id, wait: 260,
                input: (v, L) => {
                    const n = ++lan;
                    kw = v; ds = []; cho = !!v;
                    L.refresh();
                    if (v) C.searchMaterial(v).then(r => { if (n === lan) ds = r; }, err => { if (n === lan) N.fail(err); }).then(() => { if (n === lan) { cho = false; L.refresh(); } });
                }
            },
            body: () => {
                const g = cua();
                return (g.id ? sec('Đang dùng', line(e(g.name), '', ic('ok', 21, 'var(--lachu)'), { i: 'box' }) + line('Đổi tên gọi của bao bì này', '', goIc, { i: 'pen', do: 'ten' })
                    + line(`<span class="dt">Bỏ bao bì ${t}</span>`, '', goIc, { i: 'x', ic: 'var(--dochu)', do: 'bo' })) : '')
                    + (cho ? loading('Đang tìm…') : !kw ? `<p class="hint">Gõ tên để tìm ${g.id ? 'bao bì khác' : 'bao bì'}.</p>` : !ds.length ? empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`)
                        : sec(`Tìm thấy · ${ds.length}`, ds.map((m, i) => { const dang = Number(m.id) === g.id; return line(e(m.material_name), e(m.supplier_name || 'Không có nhà cung cấp'), dang ? chip('Đang dùng', 'g') : goIc, { do: 'chon', id: i, off: dang, c: dang ? 'dis' : '' }); }).join(''))
                            + (ds.length >= 20 ? '<p class="hint">Chỉ hiện 20 món đầu. Gõ thêm chữ để thu hẹp.</p>' : ''));
            },
            on: {
                chon: (i, L) => { const m = ds[i]; return C.setPack(pid, ben, m).then(r => { if (bao(r)) { L.close(); N.toast(`Đã chọn bao bì ${t}: ${m.material_name}.`); } }); },
                ten: () => doiTen({ cu: cua().name, ghi: v => C.renamePack(pid, ben, v), nhac: 'Mọi sản phẩm đang dùng bao bì này, và các màn khác, cũng đổi theo.' }),
                bo: (id, L) => { N.ask({ title: `Bỏ bao bì ${t}?`, text: `<b>${e(cua().name)}</b><br>Chỉ gỡ khỏi sản phẩm này, bao bì vẫn còn trong danh mục.`, ok: 'Bỏ', kind: 'dan', run: () => C.setPack(pid, ben, null).then(phaiDuoc) }).then(ok => { if (ok) { L.close(); N.toast(`Đã bỏ bao bì ${t}.`); } }); }
            }
        });
    }

    /* =================================================================
     *  CÔNG THỨC (QUẢN TRỊ)
     * ================================================================= */
    /** xongDuyet(): gọi sau khi duyệt và trả lời câu hỏi đẩy chuông (đang duyệt nối tiếp nhiều món). */
    function moCongThuc(pid, xongDuyet) {
        let g = null, loi = false, dangLuu = false;
        const ten = () => (C.plan(pid) || { name: '' }).name, qty = () => (C.plan(pid) || { qty: 0 }).qty;
        const nap = () => ghiSl().then(() => C.formula.get(pid)).then(phaiDuoc).then(r => { g = r; });
        const tai = () => { loi = false; L.refresh(); return nap().catch(err => { loi = true; N.fail(err); }).then(() => { L.refresh(); }); };
        const cungHinh = () => { const b = Number(g.source_quantity); return [Math.floor(b * 0.97), Math.ceil(b * 1.03)]; };      // y như fmi_find_image() ở máy chủ

        const L = N.open({
            title: 'Công thức',
            body: () => {
                if (!g) return loi ? empty('warn', 'Chưa tải được công thức', 'Kiểm tra mạng rồi bấm Thử lại.') : loading();
                const co = g.has_image, tat = dangLuu || !qty();
                const nut = (t, i, d, c) => `<button type="button" class="mini${c || ''}" data-do="${d}"${tat ? ' disabled' : ''}>${ic(i, 18)}${t}</button>`;
                const but = (d, t) => `<button type="button" class="but" data-do="${d}" aria-label="${t}">${ic('pen', 19)}</button>`;
                return sec('', `<div class="nl"><span class="mt"><b>${e(ten())}</b><small>Số lượng ${sl(qty())}</small></span>${g.approved ? chip('Đã duyệt', 'g') : chip('Chưa duyệt', 'y')}</div>`
                    + (dangLuu ? '<div class="trong"><i class="quay"></i>Đang lưu hình…</div>' : co ? `<button type="button" class="anhct" data-do="xem" aria-label="Xem hình công thức"><img src="${e(g.image_url)}" alt="Hình công thức"></button>`
                        : `<div class="trong">${ic('img', 40)}Chưa có hình công thức</div>`)
                    + `<p class="hint">${!qty() ? 'Nhập số lượng cho sản phẩm trước, rồi mới gắn hình được.' : co ? `Hình của sản lượng ${sl(g.source_quantity)}${g.exact ? '' : ', lệch không quá 3%'}.` : `Chụp hoặc chọn hình cho sản lượng ${sl(qty())}.`}</p>`
                    + `<div class="dk">${nut('Chụp', 'cam', 'chup')}${nut('Chọn tệp', 'clip', 'tep')}${co ? nut('Gỡ hình', 'bin', 'gohinh', ' goh') : ''}</div>`)
                    + sec('Lời nhắc', g.note ? `<div class="rich">${g.note}</div><p class="hint">Nhân viên đọc phần này trước, rồi mới thấy hình.</p>` : add('Thêm lời nhắc', 'plus', 'loinhac'), g.note ? but('loinhac', 'Sửa lời nhắc') : '')
                    + sec('Mô tả dưới hình', g.description ? `<p class="luuy">${e(g.description)}</p>` : add('Thêm mô tả', 'plus', 'mota'), g.description ? but('mota', 'Sửa mô tả') : '')
                    + (co ? '' : box('y', g.approved ? 'Chưa có hình nên nhân viên chỉ đọc được lời nhắc.' : 'Duyệt khi chưa có hình thì nhân viên chỉ đọc được lời nhắc.'));
            },
            foot: () => (g ? foot(g.approved ? btn('Bỏ duyệt', 'red', 'x', 'duyet') : btn('Duyệt cho nhân viên xem', 'pri', 'ok', 'duyet')) : loi ? foot(btn('Thử lại', 'pri', '', 'tai')) : ''),
            on: {
                tai,
                xem: () => { xemHinh(ten(), g); },
                chup: () => N.takeFiles({ chup: true }, ds => { nhanHinh(ds[0]); }),
                tep: () => N.takeFiles({}, ds => { nhanHinh(ds[0]); }),
                gohinh: () => { goHinh(); },
                loinhac: () => { soanNhac(pid, g.note, html => { g.note = html; L.refresh(); }); },
                mota: () => {
                    if (!qty()) { N.toast('Nhập số lượng cho sản phẩm trước, rồi mới ghi mô tả được.'); return; }      // máy chủ gắn mô tả theo sản lượng
                    soanMoTa(pid, g, chu => { g.description = chu; L.refresh(); });
                },
                duyet: async () => {
                    const bat = !g.approved;
                    if (!bao(await C.formula.approve(pid, bat))) return;
                    await nap().catch(() => { g.approved = bat; });
                    L.refresh();
                    if (!bat) { N.toast('Đã bỏ duyệt. Nhân viên không xem được công thức này nữa.'); return; }
                    hoiChuong(pid);
                }
            }
        });

        async function nhanHinh(f) {
            dangLuu = true; L.refresh();
            try {
                const tep = await N.shrink(f);
                if (!/\.(jpe?g|png|webp|gif)$/i.test(tep.name)) throw new Error('Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF.');
                if (g.has_image && g.exact && !await hoiThay(tep)) return;
                phaiDuoc(await C.formula.upload(pid, tep));
                await nap();      // mô tả đi theo hình: hình mới thì mô tả có thể khác
                N.toast('Đã lưu hình công thức.');
            } catch (err) { N.fail(err); } finally { dangLuu = false; L.refresh(); }
        }
        /** Hình đúng sản lượng này sẽ bị thay và xóa hẳn khỏi máy chủ: cho xem cũ, mới cạnh nhau rồi mới làm. */
        function hoiThay(tep) {
            const moi = URL.createObjectURL(tep);
            return N.ask({
                title: 'Thay hình công thức?', ok: 'Thay hình', kind: 'dan', icon: 'img',
                html: `<div class="hai"><div><img src="${e(g.image_url)}" alt="">Đang dùng</div><div><img src="${moi}" alt="">Hình mới</div></div>`, warn: 'Hình đang dùng bị xóa hẳn, không lấy lại được.'
            }).then(ok => { URL.revokeObjectURL(moi); return ok; });
        }
        function goHinh() {
            const [tu, den] = cungHinh();
            N.ask({
                title: 'Gỡ hình công thức?', text: `Đang dùng hình của sản lượng ${sl(g.source_quantity)}.`, ok: 'Gỡ hình', kind: 'dan', icon: 'bin',
                warn: `Các số lượng từ ${sl(tu)} đến ${sl(den)} dùng chung hình này cũng mất hình. ${g.exact ? 'Lời nhắc, mô tả và duyệt giữ nguyên.' : 'Lời nhắc và duyệt giữ nguyên.'}`,
                run: () => C.formula.remove(pid).then(phaiDuoc).then(nap)
            }).then(ok => { if (ok) { L.refresh(); N.toast('Đã gỡ hình công thức.'); } });
        }
        function hoiChuong() {
            let n = 0;
            N.ask({
                title: 'Đã duyệt công thức', text: `<b>${e(ten())} (${sl(qty())})</b><br>Có đẩy chuông cho nhân viên hay không?`, ok: 'Đẩy chuông', icon: 'chuong', cancel: 'Để sau',
                run: () => C.formula.notify(pid).then(phaiDuoc).then(r => { n = Number(r.notified) || 0; })
            }).then(ok => {
                if (xongDuyet) { L.close(); xongDuyet(); }
                if (ok) N.toast(n ? `Đã đẩy chuông cho ${n} người.` : 'Không có ai khác để đẩy chuông.');
            });
        }
        tai();
    }

    function moChoDuyet() {
        N.sheet({
            title: 'Duyệt công thức cho nhân viên', live: true,
            body: () => {
                const ds = choDuyet();
                return !ds.length ? empty('ok', 'Đã duyệt hết công thức') : `<p class="p">Kế hoạch có ${ds.length} sản phẩm có công thức chưa duyệt. Mở từng món, xem hình rồi bấm duyệt.</p>`
                    + ds.map(p => `<button type="button" class="nl" data-do="mo" data-id="${p.id}"><span class="mt"><b>${e(p.name)}</b><small>Số lượng ${sl(p.qty)}</small></span><span class="mini">Xem &amp; duyệt</span></button>`).join('');
            },
            foot: () => btn(choDuyet().length ? 'Để sau' : 'Đóng', 'out', '', '_dong'),
            on: { mo: (id, L) => moCongThuc(Number(id), () => { if (!choDuyet().length) { L.close(); N.toast('Đã duyệt hết công thức cho nhân viên xem.'); } }) }
        });
    }

    /* ---------- Soạn lời nhắc ----------
     * Ô soạn là con trực tiếp của #nvm (hiện trong khung nhờ <slot>), không nằm trong shadow root: vùng chọn và
     * document.execCommand của Safari không chạm tới chữ nằm trong shadow root. */
    const NHAC_DAI = 500, MO_TA_DAI = 300;      // khớp fmi_note_max(), fmi_desc_max() ở máy chủ
    const KIEU = [['bold', '<b>B</b>', 'In đậm'], ['italic', '<i>I</i>', 'In nghiêng'], ['underline', '<u>U</u>', 'Gạch chân'], ['insertUnorderedList', ic('gach', 22), 'Gạch đầu dòng']];
    const MAU = [['#111111', 'đen'], ['#dc2626', 'đỏ'], ['#ea580c', 'cam'], ['#16a34a', 'xanh lá'], ['#2563eb', 'xanh dương']];
    const kieuSoan = document.createElement('style');
    kieuSoan.textContent = `#nvm>.nvm-soan{display:block;min-height:206px;outline:none;font-family:inherit;font-size:16px;line-height:1.65;color:#1F2937;text-align:left;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}
#nvm>.nvm-soan:empty::before{content:attr(data-ph);color:#6B7280}#nvm>.nvm-soan ul{list-style:disc;margin:3px 0 0;padding:0 0 0 20px}#nvm>.nvm-soan li{display:list-item;list-style:inherit}#nvm>.nvm-soan b{font-weight:700}#nvm>.nvm-soan i{font-style:italic}`;
    document.head.appendChild(kieuSoan);

    function soanNhac(pid, cu, xong) {
        const o = document.createElement('div');
        o.className = 'nvm-soan';
        o.slot = 'soan';
        o.contentEditable = 'true';
        o.setAttribute('role', 'textbox');
        o.setAttribute('aria-multiline', 'true');
        o.setAttribute('aria-label', 'Lời nhắc');
        o.dataset.ph = 'Nhân viên đọc phần này trước, rồi mới thấy hình công thức…';
        o.innerHTML = cu;
        const dau = o.innerHTML;
        const chu = () => o.textContent.replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '');

        const L = N.open({
            title: 'Lời nhắc', x: true,
            body: () => sec(e((C.plan(pid) || {}).name), `<div class="rt" role="toolbar" aria-label="Kiểu chữ">${KIEU.map(([k, t, nhan]) => `<button type="button" data-do="kieu" data-id="${k}" aria-label="${nhan}">${t}</button>`).join('')}</div>`
                + `<div class="rt" role="toolbar" aria-label="Màu chữ">${MAU.map(([m, t]) => `<button type="button" data-do="mau" data-id="${m}" aria-label="Màu ${t}"><i class="m" style="background:${m}"></i></button>`).join('')}</div>`
                + '<div class="os"><slot name="soan"></slot></div><div class="dem"><span>Bôi chữ rồi chọn kiểu hoặc màu</span><b data-p="dem"></b></div>')
                + '<p class="hint">Lời nhắc theo sản phẩm, dùng cho cả các kế hoạch sau tới khi bạn sửa hoặc xóa.</p>',
            foot: () => foot((cu ? btn('Xóa', 'red', 'bin', 'xoa') : '') + btn('Lưu', 'pri', 'ok', 'luu')),
            dirty: () => o.innerHTML !== dau && { title: 'Bỏ lời nhắc đang soạn?' },
            on: {
                kieu: k => { lam(k); },
                mau: m => { lam('foreColor', m); },
                xoa: () => { hoiXoa(); },
                luu: () => { if (chu()) return ghi(o.innerHTML); if (cu) hoiXoa(); else L.close(); return null; }
            },
            leave: () => { document.removeEventListener('selectionchange', dongBo); o.remove(); }
        });
        N.el.host.appendChild(o);
        L.el.addEventListener('mousedown', ev => { if (ev.target.closest('.rt button')) ev.preventDefault(); });      // bấm nút kiểu chữ mà ô soạn không mất vùng đang bôi

        const ghi = html => C.formula.saveNote(pid, html).then(phaiDuoc).then(r => { L.close(); xong(String(r.note || '')); N.toast(r.note ? 'Đã lưu lời nhắc.' : 'Đã xóa lời nhắc.'); });
        const hoiXoa = () => N.ask({ title: 'Xóa lời nhắc?', text: 'Nhân viên mở công thức sẽ thấy hình ngay, không có lời nhắc trước.', ok: 'Xóa', kind: 'dan', icon: 'bin' }).then(ok => (ok ? ghi('') : null)).catch(N.fail);
        function dem() {
            const n = chu().length, b = L.$('[data-p="dem"]');
            b.textContent = `${n}/${NHAC_DAI}`;
            b.className = n > NHAC_DAI ? 'qua' : '';
            L.$('[data-do="luu"]').disabled = n > NHAC_DAI;
        }
        /** Sáng nút kiểu chữ và chấm màu theo chỗ con trỏ đang đứng. */
        function dongBo() {
            const s = window.getSelection();
            if (!s || !s.anchorNode || !o.contains(s.anchorNode)) return;
            const mau = /rgba?\((\d+), *(\d+), *(\d+)/.exec(String(document.queryCommandValue('foreColor')) || '');
            const ma = mau ? '#' + mau.slice(1, 4).map(v => Number(v).toString(16).padStart(2, '0')).join('') : '';
            KIEU.forEach(([k]) => L.$(`[data-id="${k}"]`).classList.toggle('bat', document.queryCommandState(k)));
            MAU.forEach(([m]) => L.$(`[data-id="${m}"]`).classList.toggle('bat', m === ma));
        }
        function lam(lenh, gt) {
            o.focus();
            document.execCommand('styleWithCSS', false, lenh === 'foreColor');      // chỉ màu dùng CSS; đậm, nghiêng, gạch chân ra <b> <i> <u> cho máy chủ giữ lại
            document.execCommand(lenh, false, gt || null);
            document.execCommand('styleWithCSS', false, false);
            dem();
            dongBo();
        }
        o.addEventListener('input', () => { if (!o.textContent && !o.querySelector('li')) o.innerHTML = ''; dem(); });
        o.addEventListener('paste', ev => { ev.preventDefault(); document.execCommand('insertText', false, ev.clipboardData.getData('text/plain')); });      // dán: chỉ lấy chữ
        document.addEventListener('selectionchange', dongBo);
        dem();
        if (!cu) o.focus();
    }

    function soanMoTa(pid, g, xong) {
        const cu = g.description;
        const ghi = t => C.formula.saveDesc(pid, t).then(phaiDuoc).then(r => { L.close(); xong(String(r.description || '')); N.toast(r.description ? 'Đã lưu mô tả.' : 'Đã xóa mô tả.'); });
        const hoiXoa = () => N.ask({ title: 'Xóa mô tả dưới hình?', ok: 'Xóa', kind: 'dan', icon: 'bin' }).then(ok => (ok ? ghi('') : null)).catch(N.fail);
        const L = N.sheet({
            title: 'Mô tả dưới hình', focus: 'mota',
            body: () => `${field('Mô tả', 'mota', cu, 'vanban', { dong: 4, max: MO_TA_DAI })}<div class="dem" style="padding-top:8px"><span>${g.has_image ? 'Hiện ở chân hình 5 giây rồi ẩn' : 'Có hình công thức rồi mới hiện'}</span><b data-p="dem">${cu.length}/${MO_TA_DAI}</b></div>`,
            foot: () => (cu ? btn('Xóa', 'red', 'bin', 'xoa') : btn('Thôi', 'out', '', '_dong')) + btn('Lưu', 'pri', 'ok', 'luu'),
            input: (ten, x) => L.set('dem', `${x.value.trim().length}/${MO_TA_DAI}`),
            dirty: () => L.val('mota') !== cu && { title: 'Bỏ mô tả đang ghi?' },
            on: { xoa: () => { hoiXoa(); }, luu: () => { const t = L.val('mota'); if (t && t !== cu) return ghi(t); if (!t && cu) hoiXoa(); else L.close(); return null; } }
        });
    }

    /* =================================================================
     *  XEM CÔNG THỨC (NHÂN VIÊN): LỜI NHẮC TRƯỚC, HÌNH SAU
     * ================================================================= */
    const xemLaiNhac = (ten, note) => N.sheet({ title: 'Lời nhắc', body: () => `<p class="p"><b>${e(ten)}</b></p><div class="rich">${note}</div>`, foot: () => btn('Đóng', 'out', '', '_dong') });

    function xemHinh(ten, g) {
        if (g.has_image) {
            N.viewer({ src: g.image_url, title: ten, desc: g.description, nut: g.note ? [{ t: 'Xem lại lời nhắc', i: 'chuong', run: () => { xemLaiNhac(ten, g.note); } }] : [] });
            return;
        }
        N.open({
            title: ten, x: true, cls: 'den', nohome: true,
            body: () => empty('img', 'Chưa có hình công thức được duyệt', 'Quản trị nạp hình xong thì mở lại để xem.'),
            foot: () => (g.note ? foot(btn('Xem lại lời nhắc', 'out', 'chuong', 'nhac')) : ''),
            on: { nhac: () => { xemLaiNhac(ten, g.note); } }
        });
    }
    async function xemCongThuc(pid) {
        const ten = C.plan(pid).name, g = phaiDuoc(await C.formula.get(pid));
        if (!g.allowed) { N.toast('Công thức này chưa được duyệt.'); return; }
        if (g.note) hienNhac(ten, g.note, () => xemHinh(ten, g)); else xemHinh(ten, g);
    }
    /** Lời nhắc hiện trước, đủ thời gian đọc rồi mờ dần, sau đó mới tới hình. Bấm "Đã hiểu" thì qua ngay; bấm nền chỉ qua sau 1 giây, phòng lỡ tay. */
    function hienNhac(ten, note, tiep) {
        const luc = Date.now(), giu = Math.min(12000, Math.max(3500, 2500 + 60 * chuCua(note).length));
        let hen = 0;
        const qua = nhanh => {
            clearTimeout(hen);
            if (N.layers.indexOf(L) < 0 || L.el.classList.contains('tan')) return;
            L.el.style.setProperty('--tan', nhanh ? '.18s' : '.9s');
            L.el.classList.add('tan');
            hen = setTimeout(() => { L.close(); tiep(); }, nhanh ? 180 : 900);
        };
        const L = N.sheet({
            title: 'Lời nhắc', cls: 'nhac',
            body: () => `<span class="ch">${ic('chuong', 32)}</span><h3>Lời nhắc</h3><small>${e(ten)}</small><div class="rich">${note}</div><div class="thanh"><i style="animation-duration:${giu}ms"></i></div>`,
            foot: () => btn('Đã hiểu, xem công thức', 'pri', '', 'hieu') + '<p class="hint">Không bấm thì vài giây sau hình tự mở.</p>',
            on: { hieu: () => { qua(true); }, _dong: () => { if (Date.now() - luc >= 1000) qua(true); } },
            leave: () => clearTimeout(hen)
        });
        hen = setTimeout(() => qua(false), giu);
    }

    /* =================================================================
     *  BẬT
     * ================================================================= */
    let daNhac = false;
    N.start(manDau, {
        roi,
        an: '.khsx-backdrop,.print-modal,.pf-savebar,.pf-fx-backdrop,.pf-rm-backdrop,.pf-note-ov,.pf-zoom,.pf-nm-backdrop,.pf-mc-backdrop,.khsx-toast',
        // Vừa "Xuất KH" từ Kế hoạch dài ngày sang: nhắc duyệt các công thức còn chờ, một lần.
        vao: () => setTimeout(() => { if (!daNhac && (D().remind || []).length && choDuyet().length && N.layers.length === 1) moChoDuyet(); daNhac = true; }, 0)
    });

    let ve = 0;      // đối chiếu tồn trả về lần lượt từng món: gom lại, khỏi vẽ danh sách liên tục
    document.addEventListener('pf:changed', () => { ve = ve || setTimeout(() => { ve = 0; N.refresh(); }, 120); });

    // Rời trang hay khoá máy khi số lượng vừa bấm còn chờ thì ghi luôn. Mở lại sau hơn 3 phút mà đang ở màn đầu thì lấy bản mới.
    let anLuc = Date.now();
    window.addEventListener('pagehide', ghiSl);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { anLuc = Date.now(); ghiSl(); return; }
        if (Date.now() - anLuc < 180000 || !N.onPhone() || N.layers.length > 1 || ngayCu() || C.busy() || slCho.size) return;
        C.reload().catch(err => { if (!(err instanceof TypeError)) N.fail(err); });      // chưa có mạng thì thôi, giữ danh sách đang có
    });
})();
