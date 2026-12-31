/* =====================================================================
 *  BẢNG CHẤM CÔNG — BẢN ĐIỆN THOẠI (≤ 768px)
 *  ---------------------------------------------------------------------
 *  Tệp này chỉ VẼ MÀN và HỎI LẠI người dùng.
 *    · Khung, màu, nút, khung trượt:      NVM      (public/js/shared/mobile_app.js)
 *    · Lấy bảng công, lệnh ghi:           TS_CORE  (cuối timesheet.js), đúng những lệnh của bản máy tính
 *    · Thanh ngày, hàng số, chữ đầu tên:  NVLG     (payroll_mobile.js), chung với Bảng lương
 *    · Tìm không dấu, ô nhập lý do:       NVDM     (public/js/admin_factory/catalog_mobile.js)
 *
 *  Màn đầu → Chấm công một ngày → Chấm một người · Chọn ngày · Bỏ Lễ, Tết
 *          → Chấm Lễ, Tết cho cả nhóm → ngày vừa chấm
 *          → Tìm nhân viên, Công cả tháng → Tháng của một người → Sửa một ngày
 *          → Lý do nghỉ → Thêm, sửa, xóa
 *
 *  Trong tệp: ngày là chuỗi 'YYYY-MM-DD', tháng là chuỗi 'YYYY-MM'.
 * ===================================================================== */
(function () {
    'use strict';

    const N = window.NVM, C = window.TS_CORE, CF = window.PY_CONFIG, D = window.NVDM, G = window.NVLG;
    if (!N || !C || !D || !G) return;

    const { e, nf, goIc, btn, foot, sec, row, line, menu, chip, box, searchIn, add, empty, loading, hai } = N;
    const { homNay, laCn, congThang, thangChu } = G, SUA = !CF.readOnly;

    N.icon({ sao: '<path d="M12 4l2.500 5 5.500.800-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.800z"/>' });
    N.css(`:host{--ca:#7A4A00;--ca1:#FFF2D9;--ca2:#E8CB93;--kx:#43A047;--kh:#F5A623;--ko:#D32F2F;--kl:#8E4EC6;--kd:#B6BCC6;--kt:#8A5A00}
.chip.t{background:var(--tim1);border-color:var(--tim2);color:var(--tim)}.chip.c{background:var(--ca1);border-color:var(--ca2);color:var(--ca)}
.lua{min-height:56px}.lua b{font-size:15.5px}.ldo{display:flex;flex-wrap:wrap;gap:8px;padding:10px 0 12px 36px;border-bottom:1px solid var(--vien)}.ldo button{min-height:44px;max-width:100%;padding:6px 13px;border:1px solid var(--vien2);border-radius:22px;font-weight:600;font-size:13px;line-height:1.35;background:var(--the);overflow-wrap:anywhere}.ldo .on{background:var(--r1);border-color:var(--do);color:var(--rchu)}.ldo .them{color:var(--lachu);border-style:dashed;border-color:var(--xanh)}
.vng{display:grid;gap:2px;margin:9px 0 8px}.vng i{height:20px;border-radius:3px;border:1px solid transparent}.k-x{background:var(--kx)}.k-half{background:var(--kh)}.k-off{background:var(--ko)}.k-holiday{background:var(--kl)}.k-dash{background:var(--kd)}.k-tca{background:var(--kt)}.vng .k-trong{background:var(--the);border-color:var(--vien2)}.vng .hn{outline:2px solid var(--lachu);outline-offset:1px}
.chu{display:flex;flex-wrap:wrap;gap:5px 12px;padding:0 4px;font-size:12.5px;color:var(--chu2)}.chu span{display:inline-flex;align-items:center;gap:5px}.chu i{width:12px;height:12px;border-radius:3px;border:1px solid transparent}.chu .k-trong{background:var(--the);border-color:var(--tat)}
.lt{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;padding:10px 0 12px;text-align:center}.lt em{font-style:normal;font-size:12px;font-weight:600;color:var(--chu3);padding-bottom:2px}.lt>button,.lt>i{font-style:normal;height:50px;min-width:0;border-radius:9px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.25;border:1px solid transparent}.lt b{font-size:13.5px;font-weight:600}.lt u{text-decoration:none;font-size:12px;font-weight:700}
.n-x{background:var(--chon)}.n-x u{color:var(--lachu)}.n-half{background:var(--y1)}.n-half u{color:var(--cam)}.n-off{background:var(--r1)}.n-off u{color:var(--rchu)}.n-holiday{background:var(--tim1)}.n-holiday u{color:var(--tim)}.n-dash{background:var(--xam)}.n-dash u{color:var(--chu3)}.n-tca{background:var(--ca1)}.n-tca u{color:var(--ca)}.lt .n-trong{border-color:var(--vien)}.n-trong b{font-weight:500;color:var(--chu3)}.lt .hn{border:2px solid var(--xanh)}`);
    const $toi = document.createElement('style');
    $toi.textContent = 'body.app-view-dark>#nvm{--ca:#F0C987;--ca1:#3A2E14;--ca2:#6B5526;--kx:#43A047;--kh:#E09A24;--ko:#E25450;--kl:#A874DB;--kd:#7B828B;--kt:#B98A3A}';
    document.head.appendChild($toi);

    /* ---------- Ngày, tháng ---------- */
    const ngay = d => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n); };
    const congNgay = (d, n) => { const x = ngay(d); x.setDate(x.getDate() + n); return N.ymd(x); };
    const cua = d => d.slice(0, 7);                   // ngày thuộc tháng nào
    const thu = d => ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][ngay(d).getDay()];
    const dm = d => Number(d.slice(8)) + '/' + Number(d.slice(5, 7));
    const ngayChu = d => thu(d) + ' ' + (d.slice(0, 4) === homNay().slice(0, 4) ? dm(d) : N.ngayVN(d));       // năm khác thì ghi cả năm
    const ngayDai = d => thu(d) + ', ' + N.ngayVN(d);
    const ganDay = d => ({ [homNay()]: ' · Hôm nay', [congNgay(homNay(), -1)]: ' · Hôm qua', [congNgay(homNay(), 1)]: ' · Ngày mai' })[d] || '';

    /* ---------- Bảng công từng tháng ----------
     * kho: tháng → { days, employees: [{ id, full_name, job_title, supported, marks: { ngày: { mark, reason_id, reason } } }], stats } như máy chủ trả về */
    const kho = new Map(), hong = new Map(), dangHoi = new Set(), lanGhi = {};
    function hoi(th) {
        const luc = lanGhi[th];
        dangHoi.add(th);
        hong.delete(th);
        return C.month(Number(th.slice(0, 4)), Number(th.slice(5))).then(r => {
            if (lanGhi[th] === luc) kho.set(th, r);       // trong lúc chờ mà vừa chấm thêm thì bản này cũ rồi, bỏ
        }, err => { if (!kho.has(th)) hong.set(th, D.cauLoi(err).replace(/^./, c => c.toUpperCase()) + '.'); }).then(() => {
            dangHoi.delete(th);
            N.refresh();
            if (kho.has(th) && th === cua(homNay()) && N.onPhone()) bang(congThang(th, -1));      // đầu tháng hay phải xem lại tháng trước
        });
    }
    /** Bảng công của một tháng; chưa có thì đi hỏi, hỏi xong các màn đang mở tự vẽ lại. */
    function bang(th) {
        if (!kho.has(th) && !hong.has(th) && !dangHoi.has(th)) hoi(th);
        return kho.get(th);
    }
    const cho = th => (hong.has(th) ? empty('warn', 'Chưa tải được bảng công', e(hong.get(th))) + `<div class="fb">${btn('Thử lại', 'out', 'hist', { do: 'lai', id: th })}</div>` : loading());
    const lai = th => hoi(th);
    const khongCoAi = () => empty('user', 'Chưa có nhân viên nào ở Trụ sở chính', 'Nhân viên thêm ở màn Nhân sự, chi nhánh Trụ sở chính.');
    window.addEventListener('online', () => { [...hong.keys()].forEach(hoi); });

    /* ---------- Dấu chấm công ----------
     * x đủ công (chủ nhật: tăng ca) · half nửa công · off nghỉ · holiday lễ, tết · dash không tính · '' chưa tới, hoặc chủ nhật không làm */
    const o = (p, d) => p.marks[d] || { mark: '', reason_id: null, reason: '' };
    const dau = (p, d) => o(p, d).mark || (!laCn(d) && d <= homNay() ? 'x' : '');
    const dem = (T, d, k) => T.employees.filter(p => dau(p, d) === k).length;
    const CHIP = { half: ['Nửa công', 'y'], off: ['Nghỉ', 'r'], holiday: ['Lễ, Tết', 't'], dash: ['Không tính'] };
    /** le: ngày này có người nghỉ lễ, nên người để trống là người đi làm. */
    const nhan = (k, d, le) => (k === 'x' ? (laCn(d) ? chip('Tăng ca', 'c') : chip('Đủ công', 'g')) : k ? chip(...CHIP[k]) : le && !laCn(d) ? chip('Đi làm', 'g') : `<small>${laCn(d) ? 'Không làm' : 'Chưa tới'}</small>`);
    const coLyDo = k => k === 'off' || k === 'half';
    const chucVu = p => e(p.job_title || 'Chưa có chức vụ');
    const CHUA_LUONG = '<b class="or">Chưa cấu hình lương</b>';

    /** Sửa một ô trong bản đang giữ. */
    function dat(id, d, mark, ly) {
        const T = kho.get(cua(d)), p = T && T.employees.find(x => x.id === id), r = ly && C.reasons().find(x => Number(x.id) === ly);
        if (p) p.marks[d] = { mark: mark === 'x' && !laCn(d) ? '' : mark, reason_id: ly || null, reason: r ? r.reason : ly === o(p, d).reason_id ? o(p, d).reason : '' };
    }
    /** Ghi một ô: xong thì sửa luôn bản đang giữ, rồi hỏi lại cả tháng để lấy tổng công mới. */
    const ghi = (id, d, mark, ly) => C.setMark(id, d, mark, ly).then(() => { dat(id, d, mark, ly); });
    const ghiXong = th => { lanGhi[th] = (lanGhi[th] || 0) + 1; N.refresh(); hoi(th); };

    /* =================================================================
     *  CHẤM MỘT NGÀY
     * ================================================================= */
    /** Mở lịch. Chấm cam: ngày có người mang dấu thoả dk, chỉ biết ở những tháng đã tải nên nói rõ là tháng nào. */
    const lich = (dk, note, o1) => N.pickDate(Object.assign({
        dots: [...kho.values()].flatMap(T => T.days.map(x => x.date).filter(d => T.employees.some(p => dk(o(p, d).mark)))),
        note: `${note} (tháng&nbsp;${[...kho.keys()].sort().map(th => Number(th.slice(5))).join(', ')})`
    }, o1)).then(r => r && r.date);
    const chonNgay = d => lich(coLyDo, 'Ngày có người nghỉ hoặc làm nửa ngày', { value: d, quick: [['Hôm nay', homNay()], ['Hôm qua', congNgay(homNay(), -1)], ['Ngày mai', congNgay(homNay(), 1)]] });

    const hang = (p, d, le) => {
        const k = dau(p, d), ruot = `${G.nguoi(p.full_name)}<span class="mt"><b>${e(p.full_name)}</b><small>${chucVu(p)}${coLyDo(k) && o(p, d).reason ? ' · ' + e(o(p, d).reason) : ''}</small>${p.supported ? '' : `<small>${CHUA_LUONG}</small>`}</span>${nhan(k, d, le)}`;
        return SUA ? `<button type="button" class="nl" data-do="cham" data-id="${p.id}">${ruot}${goIc}</button>` : `<div class="nl">${ruot}</div>`;
    };
    /** Phần nằm trên danh sách: các con số và lời nhắc của ngày đó. */
    function dauNgay(T, d, le) {
        const n = T.employees.length, so = k => dem(T, d, k), them = [['half', 'Nửa công', 'or'], ['off', 'Nghỉ', 'do'], ['dash', 'Không tính']];
        const coSo = ds => ds.map(([k, t, mau]) => [so(k), t, mau]).filter(([s]) => s);
        const nhac = SUA ? t => `<p class="hint">${t}</p>` : () => G.chiXem;
        if (le) return box('g', le === n ? '<b>Cả nhóm nghỉ Lễ, Tết.</b>' + (SUA ? ' Ai vẫn đi làm thì chạm vào tên để chấm lại.' : '') : `<b>Ngày Lễ, Tết.</b> ${le} người nghỉ lễ, ${n - le} người chấm riêng.`) + (SUA ? '' : nhac());
        if (laCn(d)) return G.baSo([[so('x'), 'Tăng ca', 'or'], [so('') + so('dash'), 'Không làm'], ...coSo(them.slice(0, 2))]) + nhac('Chủ nhật mặc định không tính công. Ai đi làm thì chạm vào để chấm tăng ca.');
        if (d > homNay()) return SUA ? box('g', 'Ngày chưa tới thì để trống. Ai xin nghỉ trước thì chấm trước được, tới ngày đó khỏi chấm lại.') : nhac();
        return G.baSo([[so('x'), 'Đủ công', 'gr'], [so('half'), 'Nửa công', 'or'], [so('off'), 'Nghỉ', 'do'], ...coSo(them.slice(2))]) + nhac('Mặc định ai cũng đủ công. Chỉ chạm vào người nghỉ hoặc làm nửa ngày.');
    }
    function moNgay(d) {
        const sang = (moi, L) => { d = moi; L.refresh(); };
        return N.open({
            title: 'Chấm công', live: true,
            body: () => {
                const T = bang(cua(d)), thanh = G.thanh(ngayChu(d) + ganDay(d), 'Ngày');
                if (!T) return thanh + cho(cua(d));
                if (!T.employees.length) return thanh + khongCoAi();
                const le = dem(T, d, 'holiday');
                return thanh + dauNgay(T, d, le) + sec(`Nhân viên · ${T.employees.length}`, T.employees.map(p => hang(p, d, le)).join(''));
            },
            foot: () => { const T = kho.get(cua(d)); return SUA && T && dem(T, d, 'holiday') ? foot(btn('Bỏ Lễ, Tết ngày này', 'red', 'x', 'boLe')) : d === homNay() ? '' : foot(btn('Về hôm nay', 'out', 'cal', 'nay')); },
            on: {
                buoc: (n, L) => sang(congNgay(d, Number(n)), L), nay: (id, L) => sang(homNay(), L), lai,
                chon: (id, L) => { chonNgay(d).then(moi => { if (moi) sang(moi, L); }); },
                cham: id => chamMot(Number(id), d), boLe: () => boLe(d)
            }
        });
    }

    /* =================================================================
     *  CHẤM MỘT NGƯỜI, MỘT NGÀY
     * ================================================================= */
    function chamMot(id, d) {
        const T = kho.get(cua(d)), p = T.employees.find(x => x.id === id), m = o(p, d), cn = laCn(d);
        const cu = m.mark || (cn ? 'dash' : 'x'), lyCu = m.reason_id || 0;        // chưa chấm gì: ngày thường tính đủ công, chủ nhật không tính
        let k = cu, ly = lyCu;
        const LUA = [
            ['x', cn ? 'Đi làm' : 'Đủ công', cn ? 'Tính là tăng ca chủ nhật, số giờ điền ở Bảng lương' : d > homNay() ? 'Để trống, tới ngày đó tự tính đủ công' : 'Một ngày công'],
            ['half', 'Nửa công', cn ? 'Cộng nửa ngày công và nửa ngày nghỉ' : 'Nửa ngày công, nửa ngày nghỉ'],
            ['off', 'Nghỉ', cn ? 'Cộng một ngày nghỉ. Không đi làm thì để Không tính công' : 'Một ngày nghỉ'],
            ['dash', 'Không tính công', cn ? 'Như mọi chủ nhật không đi làm' : 'Không phải ngày công, cũng không phải ngày nghỉ']
        ].concat(dem(T, d, 'holiday') ? [['holiday', 'Lễ, Tết', 'Nghỉ lễ, vẫn tính lương ngày này']] : []);
        const lyDo = () => {
            const ds = C.reasons().map(r => [Number(r.id), r.reason]);
            if (lyCu && !ds.some(([i]) => i === lyCu)) ds.push([lyCu, m.reason + ' (đã xóa)']);       // lý do cũ không còn trong danh sách: vẫn cho giữ
            return `<div class="ldo" role="group" aria-label="Lý do">${ds.map(([i, t]) => `<button type="button"${i === ly ? ' class="on" aria-pressed="true"' : ''} data-do="ly" data-id="${i}">${e(t)}</button>`).join('')}<button type="button" class="them" data-do="lyMoi">+ Lý do khác</button></div>`;
        };
        N.sheet({
            title: p.full_name,
            body: () => `<p class="p">${ngayDai(d)} · ${chucVu(p)}</p>` + LUA.map(([v, t, s]) => `<button type="button" class="nl lua" role="radio" aria-checked="${v === k}" data-do="dau" data-id="${v}">${D.tron(v === k)}<span class="mt"><b>${t}</b><small>${s}</small></span></button>${v === k && coLyDo(k) ? lyDo() : ''}`).join(''),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn('Lưu', 'pri', 'ok', 'luu'),
            on: {
                dau: (v, L) => { k = v; L.refresh(); },
                ly: (i, L) => { ly = Number(i) === ly ? 0 : Number(i); L.refresh(); },
                lyMoi: (i, L) => { suaLyDo(null, moi => { ly = moi; L.refresh(); }); },
                luu: (i, L) => {
                    const lyGui = coLyDo(k) ? ly : 0;
                    if (k === cu && lyGui === (coLyDo(cu) ? lyCu : 0)) { L.close(); return null; }       // không đổi gì
                    return ghi(id, d, cn && k === 'dash' ? '' : k, lyGui).then(() => {
                        L.close();
                        ghiXong(cua(d));
                        N.toast(`Đã lưu: ${p.full_name}, ${ngayChu(d)}, ${LUA.find(x => x[0] === k)[1].toLowerCase()}.`);
                    });
                }
            }
        });
    }

    /* =================================================================
     *  LỄ, TẾT CHO CẢ NHÓM
     * ================================================================= */
    const truocLe = {};       // ngày → những ô chấm riêng vừa bị Lễ, Tết thay trong lần mở trang này: chấm nhầm ngày thì trả lại được
    /** Ba ngày lễ cố định gần nhất. Tết Nguyên đán, Giỗ Tổ tính theo âm lịch nên chọn trên lịch. */
    const leGan = () => { const nam = Number(homNay().slice(0, 4)); return [nam, nam + 1].flatMap(y => ['01-01', '04-30', '05-01', '09-02'].map(x => y + '-' + x)).filter(d => d >= homNay()).slice(0, 3); };
    const chonLe = d => lich(k => k === 'holiday', 'Ngày đã chấm Lễ, Tết', { title: 'Lễ, Tết ngày nào?', value: d, quick: leGan().map(x => [dm(x), x]) });
    const rieng = (T, d) => T.employees.filter(p => { const k = o(p, d).mark; return k && k !== 'holiday' && k !== (laCn(d) ? 'dash' : 'x'); });

    function moLe(d) {
        N.open({
            title: 'Chấm Lễ, Tết', x: true, live: true,
            body: () => {
                const T = bang(cua(d)), dongNgay = row('Ngày', ngayDai(d), { i: 'cal', do: 'ngay' });
                if (!T) return sec('', dongNgay) + cho(cua(d));
                if (!T.employees.length) return khongCoAi();
                const n = T.employees.length, r = rieng(T, d);
                return sec('', dongNgay + row('Chấm cho', `Cả nhóm · ${n} người`))
                    + (r.length ? sec(`Đã chấm riêng ngày này · ${r.length}`, r.map(p => `<div class="nl">${G.nguoi(p.full_name)}<span class="mt"><b>${e(p.full_name)}</b><small>${laCn(d) && dau(p, d) === 'x' ? 'Tăng ca' : CHIP[dau(p, d)][0]}${o(p, d).reason ? ' · ' + e(o(p, d).reason) : ''}</small></span>${chip('Sẽ bị thay', 'y')}</div>`).join('')) : '')
                    + (dem(T, d, 'holiday') === n ? box('g', 'Cả nhóm đã là Lễ, Tết trong ngày này.') : box('y', '<b>Cả nhóm sẽ thành Lễ, Tết trong ngày này.</b>' + (r.length ? '<br>Công đã chấm riêng của ngày này bị thay.' : '')))
                    + (laCn(d) ? box('y', '<b>Ngày này là Chủ nhật,</b> vốn không tính công. Chấm Lễ, Tết thì mỗi người được cộng thêm một ngày lương.') : '');
            },
            foot: () => { const T = kho.get(cua(d)); return foot(btn('Thôi', 'out', '', '_dong') + btn('Chấm cả nhóm', 'pri', 'sao', { do: 'cham', off: !T || dem(T, d, 'holiday') === T.employees.length })); },
            on: {
                lai, ngay: (id, L) => { chonLe(d).then(moi => { if (moi) { d = moi; L.refresh(); } }); },
                cham: (id, L) => {
                    const ds = kho.get(cua(d)).employees, thay = rieng(kho.get(cua(d)), d).map(p => Object.assign({ id: p.id, ten: p.full_name }, o(p, d)));
                    truocLe[d] = (truocLe[d] || []).filter(m => !thay.some(x => x.id === m.id)).concat(thay);
                    return C.setHoliday(d).then(() => {
                        ds.forEach(p => dat(p.id, d, 'holiday', 0));
                        L.close();
                        moNgay(d);
                        ghiXong(cua(d));
                        N.toast(`Đã chấm Lễ, Tết cho ${ds.length} người, ${ngayDai(d)}.`);
                    });
                }
            }
        });
    }
    function boLe(d) {
        const T = kho.get(cua(d)), ds = T.employees.filter(p => dau(p, d) === 'holiday'), giu = (truocLe[d] || []).filter(m => ds.some(p => p.id === m.id));
        N.ask({
            title: `Bỏ Lễ, Tết ngày ${dm(d)}?`,
            text: `${ds.length} người đang là Lễ, Tết sẽ về như ngày thường: ${laCn(d) ? 'chủ nhật, không tính công' : d > homNay() ? 'để trống, tới ngày đó tự tính đủ công' : 'đủ công'}.${ds.length < T.employees.length ? ' Người chấm riêng thì giữ nguyên.' : ''}`,
            html: giu.length ? `<p class="p">Trả lại như trước khi chấm lễ: ${giu.map(m => `<b>${e(m.ten)}</b> (${laCn(d) && m.mark === 'x' ? 'tăng ca' : CHIP[m.mark][0].toLowerCase()})`).join(', ')}.</p>` : '',
            ok: 'Bỏ Lễ, Tết', kind: 'dan',
            run: async () => {
                let xong = 0;
                try {
                    for (const p of ds) {
                        const m = giu.find(x => x.id === p.id);
                        if (dau(p, d) === 'holiday') await ghi(p.id, d, m ? m.mark : '', m && m.reason_id || 0);       // bấm lại sau khi rớt mạng: người nào xong rồi thì thôi
                        xong++;
                    }
                } catch (err) {
                    if (!xong) throw err;
                    throw new Error(`Mới bỏ được ${xong}/${ds.length} người, ${D.cauLoi(err)}. Bấm lại để bỏ nốt.`);
                } finally { if (xong) ghiXong(cua(d)); }
                delete truocLe[d];
                N.toast(`Đã bỏ Lễ, Tết ${ngayDai(d)}.`);
            }
        });
    }

    /* =================================================================
     *  XEM CẢ THÁNG
     * ================================================================= */
    let thXem = /[?&]month=/.test(location.search) ? CF.year + '-' + hai(CF.month) : cua(homNay());
    const lop = (p, d) => { const k = dau(p, d); return k === 'x' && laCn(d) ? 'tca' : k || 'trong'; };
    /** Cộng như máy chủ (py_calc_attendance) nhưng chỉ tới hôm nay; tháng chưa tới thì đếm những ngày đã chấm trước. */
    function cong(p, T) {
        const r = { cong: 0, nghi: 0, le: 0, tca: 0 }, den = T.days[0].date > homNay() ? '9' : homNay();
        T.days.forEach(({ date: d }) => {
            const k = d <= den ? dau(p, d) : '';
            if (k === 'x') r[laCn(d) ? 'tca' : 'cong'] += 1;
            else if (k === 'half') { r.cong += 0.5; r.nghi += 0.5; } else if (k === 'off') r.nghi += 1; else if (k === 'holiday') r.le += 1;
        });
        return r;
    }
    const tinhToi = th => (th === cua(homNay()) ? 'tính tới hôm nay' : th > homNay() ? 'đã chấm trước' : 'cả tháng');
    const veThangNay = th => (th === cua(homNay()) ? '' : foot(btn('Về tháng này', 'out', 'cal', 'nay')));
    const chonThang = th => N.pickMonth({ title: 'Chọn tháng', value: th, max: '' });
    const CHU = [['x', 'Đủ công'], ['half', 'Nửa công'], ['off', 'Nghỉ'], ['holiday', 'Lễ, Tết'], ['tca', 'Tăng ca chủ nhật'], ['dash', 'Không tính'], ['trong', 'Trống']];

    function theNguoi(p, T) {
        const r = cong(p, T), so = [r.nghi ? `<b class="do">Nghỉ ${nf(r.nghi)}</b>` : 'Nghỉ 0', r.le ? `<b class="tim">Lễ, Tết ${r.le}</b>` : '', r.tca ? `<b class="or">Tăng ca ${r.tca}</b>` : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="sec sp" data-do="nguoi" data-id="${p.id}"><span class="sph"><b>${e(p.full_name)}</b>${T.days[0].date > homNay() ? '<small>Chưa tới</small>' : `<b class="gr" style="flex:none">${nf(r.cong)} công</b>`}</span>`
            + `<span class="vng" style="grid-template-columns:repeat(${T.days.length},1fr)">${T.days.map(x => `<i class="k-${lop(p, x.date)}${x.date === homNay() ? ' hn' : ''}"></i>`).join('')}</span><span class="spq" style="display:block;margin:0">${chucVu(p)} · ${so}${p.supported ? '' : '<br>' + CHUA_LUONG}</span></button>`;
    }
    function moThang() {
        const sang = (th, L) => { thXem = th; L.refresh(); };
        N.open({
            title: 'Công cả tháng', live: true,
            body: () => {
                const T = bang(thXem), thanh = G.thanh(thangChu(thXem), 'Tháng');
                if (!T) return thanh + cho(thXem);
                if (!T.employees.length) return thanh + khongCoAi();
                return thanh + G.baSo([[nf(T.stats.b), 'Ngày làm trong tháng'], [nf(T.stats.total_congs), 'Tổng công sản xuất'], [T.stats.he_so_cong.toFixed(3).replace('.', ','), 'Hệ số công']])
                    + `<div class="chu">${CHU.map(([k, t]) => `<span><i class="k-${k}"></i>${t}</span>`).join('')}</div>`
                    + `<div class="gt"><h2>Nhân viên · ${T.employees.length}</h2><small>${thXem > homNay() ? 'Đã chấm trước' : 'Số công ' + tinhToi(thXem)}</small></div>` + T.employees.map(p => theNguoi(p, T)).join('')
                    + '<p class="hint">Tổng công sản xuất chỉ cộng chức vụ Nhân viên, ngày chưa tới tính là đủ công. Hệ số công là tổng công chia cho ngày làm trong tháng.</p>';
            },
            foot: () => veThangNay(thXem),
            on: {
                lai, buoc: (n, L) => sang(congThang(thXem, Number(n)), L), nay: (id, L) => sang(cua(homNay()), L),
                chon: (id, L) => { chonThang(thXem).then(th => { if (th) sang(th, L); }); }, nguoi: id => moNguoi(Number(id), thXem)
            }
        });
    }

    const KY = { x: '✓', half: '½', off: 'Nghỉ', holiday: 'Lễ', dash: '–', tca: 'Làm', trong: '' };
    function moNguoi(id, th) {
        const ten = kho.get(th).employees.find(x => x.id === id).full_name, sang = (moi, L) => { th = moi; L.refresh(); };
        N.open({
            title: ten, live: true,
            body: () => {
                const T = bang(th), thanh = G.thanh(thangChu(th), 'Tháng'), p = T && T.employees.find(x => x.id === id);
                if (!T) return thanh + cho(th);
                if (!p) return thanh + empty('user', 'Không còn trong bảng chấm công', `${e(ten)} không còn thuộc Trụ sở chính hoặc đã nghỉ việc.`);
                const r = cong(p, T), tren = (ngay(T.days[0].date).getDay() + 6) % 7, ds = T.days.map(x => x.date).filter(d => coLyDo(dau(p, d)) || lop(p, d) === 'tca').reverse();
                const o1 = d => { const ruot = `<b>${Number(d.slice(8))}</b><u>${KY[lop(p, d)]}</u>`, c = `n-${lop(p, d)}${d === homNay() ? ' hn' : ''}`; return SUA ? `<button type="button" class="${c}" data-do="cham" data-id="${d}">${ruot}</button>` : `<i class="${c}">${ruot}</i>`; };
                return thanh + sec('Tổng hợp', G.bon([['Ngày công', th > homNay() ? '–' : nf(r.cong), 'gr'], ['Ngày nghỉ', nf(r.nghi), 'do'], ['Tăng ca chủ nhật', r.tca, 'or'], ['Lễ, Tết', r.le]]) + (p.supported ? '' : `<p class="hint or">Chức vụ ${chucVu(p)} chưa cấu hình lương.</p>`), `<small>${tinhToi(th)}</small>`)
                    + sec('Từng ngày', `<div class="lt">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(t => `<em>${t}</em>`).join('')}${'<span></span>'.repeat(tren)}${T.days.map(x => o1(x.date)).join('')}</div>`, SUA ? '<small>chạm một ngày để sửa</small>' : '')
                    + (ds.length ? sec(`Nghỉ, nửa công, tăng ca · ${ds.length}`, ds.map(d => line(ngayChu(d), (d > homNay() ? 'Chấm trước · ' : '') + (lop(p, d) === 'tca' ? 'Đi làm, tính tăng ca' : e(o(p, d).reason) || 'Không ghi lý do'), nhan(dau(p, d), d) + (SUA ? goIc : ''), SUA ? { do: 'cham', id: d } : null)).join('')) : '')
                    + (SUA ? '' : G.chiXem);
            },
            foot: () => veThangNay(th),
            on: {
                lai, buoc: (n, L) => sang(congThang(th, Number(n)), L), nay: (i, L) => sang(cua(homNay()), L),
                chon: (i, L) => { chonThang(th).then(moi => { if (moi) sang(moi, L); }); }, cham: d => chamMot(id, d)
            }
        });
    }
    function moTim(noi) {
        let kw = '';
        N.open({
            title: 'Tìm nhân viên', live: true, search: { ph: 'Tìm tên, chức vụ…', focus: !noi, noi: !!noi, wait: 0, input: (v, L) => { kw = v; L.refresh(); } },
            body: () => {
                const T = bang(thXem), k = D.tim(kw);
                if (!T) return cho(thXem);
                const ds = T.employees.filter(p => k.co(p.full_name + ' ' + p.job_title));
                return !T.employees.length ? khongCoAi() : !ds.length ? empty('find', 'Không tìm thấy', `Thử gõ ngắn hơn hoặc chữ khác với “${e(kw)}”.`)
                    : sec(`${kw ? 'Tìm thấy' : 'Nhân viên'} · ${ds.length}`, ds.map(p => `<button type="button" class="nl" data-do="nguoi" data-id="${p.id}">${G.nguoi(p.full_name)}<span class="mt"><b>${k.to(p.full_name)}</b><small>${k.to(p.job_title || 'Chưa có chức vụ')}</small></span>${goIc}</button>`).join(''));
            },
            on: { lai, nguoi: id => moNguoi(Number(id), thXem) }
        });
    }

    /* =================================================================
     *  LÝ DO NGHỈ
     * ================================================================= */
    /** r: lý do đang sửa, null = thêm. xong(id) chạy sau khi lưu. */
    function suaLyDo(r, xong) {
        let ngo = false;       // lần gửi trước hỏng: chưa biết máy chủ đã nhận lý do mới hay chưa
        const M = D.mau({ o: { ly: { nhan: 'Lý do', k: 'chu', ph: 'Ví dụ: Đưa con đi khám', max: 255 } }, gt: { ly: r ? r.reason : '' }, sua: !!r });
        N.sheet({
            title: r ? 'Sửa lý do' : 'Thêm lý do', focus: 'ly',
            body: () => M.o('ly') + (r ? box('y', 'Các ngày đã chấm lý do này cũng đổi tên theo.') : '<p class="hint">Lý do này nằm luôn trong danh sách, lần sau chọn được.</p>'),
            foot: () => btn('Thôi', 'out', '', '_dong') + btn(r ? 'Lưu' : 'Thêm', 'pri', r ? 'ok' : 'plus', 'luu'),
            input: M.gan.input, change: M.gan.change, dirty: () => M.khac('ly'),
            on: {
                luu: (i, L) => {
                    const t = M.gt.ly, tim = () => C.reasons().find(x => N.norm(x.reason) === N.norm(t) && x !== r), trung = tim();
                    if (!t) { N.toast('Chưa gõ lý do.', 'r'); return null; }
                    if (r && t === r.reason) { L.close(); return null; }
                    if (trung) {
                        if (r || !xong) { N.toast(`Đã có lý do “${trung.reason}” trong danh sách.`, 'r'); return null; }
                        L.close(); xong(Number(trung.id)); return null;       // đang chấm mà gõ lại lý do có sẵn: chọn luôn lý do đó
                    }
                    const gui = () => C.saveReason(r ? Number(r.id) : 0, t).catch(err => { ngo = !r; throw err; });
                    return (ngo ? C.loadReasons().then(() => (tim() ? { id: Number(tim().id) } : gui())) : gui()).then(kq => {
                        if (r) kho.forEach(T => T.employees.forEach(p => Object.values(p.marks).forEach(m => { if (m.reason_id === kq.id) m.reason = t; })));
                        L.close();
                        N.refresh();
                        if (xong) xong(kq.id);
                        N.toast(r ? 'Đã sửa lý do.' : `Đã thêm lý do “${t}”.`);
                    });
                }
            }
        });
    }
    function moLyDo() {
        N.open({
            title: 'Lý do nghỉ', live: true,
            body: () => {
                const ds = C.reasons(), nut = (i, mau, d, r) => G.nutNho(i, mau, d, r.id, (d === 'xoa' ? 'Xóa ' : 'Sửa ') + r.reason);
                return sec(`Lý do · ${ds.length}`, ds.map(r => `<div class="nl"><span class="mt"><b>${e(r.reason)}</b></span>${nut('pen', 'var(--lachu)', 'sua', r)}${nut('bin', 'var(--dochu)', 'xoa', r)}</div>`).join('') + add('Thêm lý do', 'plus', 'them'))
                    + '<p class="hint">Danh sách này hiện ra khi chấm một người là Nghỉ hoặc Nửa công.</p>';
            },
            on: {
                them: () => { suaLyDo(null); }, sua: id => { suaLyDo(C.reasons().find(r => String(r.id) === id)); },
                xoa: id => {
                    const r = C.reasons().find(x => String(x.id) === id);
                    N.ask({
                        title: `Xóa lý do “${r.reason}”?`, text: 'Lần chấm sau không còn lý do này để chọn. Các ngày đã chấm vẫn giữ nguyên.', ok: 'Xóa', kind: 'dan', icon: 'bin',
                        run: () => C.deleteReason(Number(id)).then(() => { N.refresh(); N.toast(`Đã xóa lý do “${r.reason}”.`); })
                    });
                }
            }
        });
    }

    /* =================================================================
     *  MÀN ĐẦU
     * ================================================================= */
    N.start({
        title: 'Bảng chấm công', live: true,
        body: () => {
            const d = homNay(), T = bang(cua(d)), nay = ngayChu(d) + (T ? ` · ${T.employees.length} người` : ''), ly = C.reasons();
            return (SUA ? sec('Nhập liệu', menu('ok', 'Chấm công hôm nay', nay, { c: 'cg', do: 'nay' }) + menu('cal', 'Chọn ngày khác', 'Chấm bù ngày cũ, chấm trước ngày nghỉ', { c: 'co', do: 'khac' }) + menu('sao', 'Chấm Lễ, Tết', 'Chấm một lần cho cả nhóm', { c: 'co', do: 'le' })) : '')
                + sec('Xem', searchIn('Tìm nhân viên…', 'tim') + (SUA ? '' : menu('cal', 'Công hôm nay', nay, { c: 'cg', do: 'nay' })) + menu('chart', 'Công cả tháng', thangChu(thXem) + ', từng người', { c: 'cb', do: 'thang' })
                    + (CF.canPayslip ? menu('coin', 'Bảng lương', `Mở bảng lương ${thangChu(thXem).toLowerCase()}`, { c: 'cb', do: 'luong' }) : ''))
                + (SUA ? sec('Cài đặt', menu('gear', 'Lý do nghỉ', ly.length ? e(ly.slice(0, 3).map(r => r.reason).join(', ')) + (ly.length > 3 ? '…' : '') : 'Chưa có lý do nào', { n: ly.length, do: 'lyDo' })) : '');
        },
        foot: () => foot(SUA ? btn('Chấm công hôm nay', 'pri', 'ok', 'nay') : btn('Xem công hôm nay', 'pri', 'cal', 'nay')),
        on: {
            nay: () => { moNgay(homNay()); }, khac: () => { chonNgay(homNay()).then(d => { if (d) moNgay(d); }); },
            le: () => { chonLe(leGan()[0]).then(d => { if (d) moLe(d); }); },
            tim: id => moTim(id === 'noi'), thang: moThang, lyDo: moLyDo,
            luong: () => N.di(`?mod=payroll&controllers=payroll&action=payslip&year=${thXem.slice(0, 4)}&month=${Number(thXem.slice(5))}`)
        }
    }, { ra: () => C.reload(), vao: () => { [...kho.keys()].forEach(hoi); } });       // chấm ở bản này thì bản kia lấy lại số liệu

    D.lamMoi(() => { [...new Set([...kho.keys(), ...hong.keys()])].forEach(hoi); }, true);
})();
