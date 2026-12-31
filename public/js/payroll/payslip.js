(function () {
    'use strict';

    var CFG = window.PY_CONFIG || { baseUrl: '?mod=payroll&controllers=payroll&action=', year: 0, month: 0, readOnly: false };
    var state = {
        year: CFG.year,
        month: CFG.month,
        employees: [],
        summary: null,      // monthly_stats (live) hoặc payroll_monthly_summary (lịch sử) — dùng cho modal giải thích KPI
        overrides: {},     // employee_id -> { ot_hours, violation_count, advance_amount, other_bonus, other_bonus_note, bhxh_company, bhxh_employee }
        historyMode: false,
        web: null          // gửi bảng lương qua app: { year, month, accounts: [], employees: { id: { user_id, sent_at, can_recall, … } } } (pyw_status)
    };

    /** i/u dùng chung: live trả 'i'/'u', lịch sử trả 'output_per_cong_i'/'achievement_value_u'. */
    function summaryI() { return state.summary ? Number(state.summary.i != null ? state.summary.i : state.summary.output_per_cong_i) : null; }
    function summaryU() { return state.summary ? Number(state.summary.u != null ? state.summary.u : state.summary.achievement_value_u) : null; }
    function summaryOutputQty() { return state.summary ? Number(state.summary.output_qty) : null; }
    function summaryNewProductQty() { return state.summary ? Number(state.summary.new_product_qty) : null; }
    function summaryCongCoeff() { return state.summary ? Number(state.summary.he_so_cong != null ? state.summary.he_so_cong : state.summary.cong_coefficient) : null; }

    function post(action, params) {
        return fetch(CFG.baseUrl + action, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            credentials: 'same-origin',
            body: new URLSearchParams(params || {}).toString()
        }).then(function (r) { return r.json(); });
    }

    /* Các lệnh gọi máy chủ: bản máy tính và bản điện thoại (cuối tệp) cùng dùng. overrides: { mã nhân viên: { ot_hours, … } } số nhập tay chưa lưu. */
    function getMonth(y, m, overrides) { return post('payslip_data', { year: y, month: m, overrides: JSON.stringify(overrides || {}) }); }
    function getSaved(y, m) { return post('load_history_month', { year: y, month: m }); }
    function saveMonth(y, m, overrides) { return post('save_month', { year: y, month: m, overrides: JSON.stringify(overrides || {}) }); }
    function getAdjustments(y, m) { return post('output_adjustments_list', { year: y, month: m }); }
    function saveAdjustment(id, y, m, amount, note) { return post('output_adjustment_save', { id: id, year: y, month: m, amount: amount, note: note }); }
    function deleteAdjustment(id, y, m) { return post('output_adjustment_delete', { id: id, year: y, month: m }); }
    function getProducts(y, m, onlyNew) { return post('output_by_product', { year: y, month: m, only_new: onlyNew ? 1 : 0 }); }
    function getWebStatus(y, m) { return post('web_status', { year: y, month: m }); }
    /** Gửi lên app, gửi mail: luôn gửi bản ĐÃ LƯU. confirmed = đã hỏi người gửi khi bản đó khác số đang tính (máy chủ trả need_confirm). */
    function sendWeb(empId, y, m, userId, confirmed) {
        var params = { employee_id: empId, year: y, month: m };
        if (userId) params.user_id = userId;
        if (confirmed) params.confirm_saved = 1;
        return post('send_payslip_web', params);
    }
    function sendMail(empId, y, m, confirmed) {
        var params = { employee_id: empId, year: y, month: m };
        if (confirmed) params.confirm_saved = 1;
        return post('send_payslip_email', params);
    }
    function recallSent(empId, y, m) { return post('recall_payslip_web', { employee_id: empId, year: y, month: m }); }
    function saveSetting(key, value) {
        return post('save_setting', { key: key, value: value }).then(function (res) {
            if (res && res.success) {
                CFG.settings[key] = value;
                if (key === 'payroll.new_product_bonus_rate') CFG.newProductBonusRate = Number(value);
            }
            return res;
        });
    }
    function saveAllowance(empId, value) {
        return post('save_position_allowance', { employee_id: empId, value: value }).then(function (res) {
            if (res && res.success) renderPosAllowList(res.data);
            return res;
        });
    }

    function esc(s) {
        var d = document.createElement('div');
        d.textContent = s == null ? '' : String(s);
        return d.innerHTML;
    }

    function money(v) {
        if (v === undefined || v === null || v === '') return '—';
        var n = Number(v);
        return n.toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' đ';
    }

    function num(v, digits) {
        if (v === undefined || v === null || v === '') return '—';
        return Number(v).toFixed(digits == null ? 0 : digits).replace(/\.0+$/, digits ? '' : '');
    }

    function formatDateVN(isoDate) {
        var s = String(isoDate || '');
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
        return m ? (m[3] + '/' + m[2] + '/' + m[1]) : '—';
    }

    /** Input tiền: hiển thị có dấu chấm ngăn cách nghìn, không có bước nhảy (type=text). */
    function moneyInputFormat(v) {
        return (Number(v) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 0 });
    }
    function moneyInputParse(v) {
        var digits = String(v == null ? '' : v).replace(/[^\d]/g, '');
        return digits === '' ? 0 : parseInt(digits, 10);
    }
    /** Đọc số kiểu Việt: "2.500" là hai nghìn năm trăm, "21,5" (hoặc "21.5") là hai mươi mốt phẩy năm. Không đọc được → NaN. */
    function numParse(v) {
        var s = String(v == null ? '' : v).replace(/[\s\u00a0]/g, '');
        if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
        s = s.replace(',', '.');
        return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
    }

    function ov(empId, field, def) {
        var o = state.overrides[empId] || {};
        return o[field] !== undefined ? o[field] : def;
    }

    function setOv(empId, field, value) {
        if (!state.overrides[empId]) state.overrides[empId] = {};
        state.overrides[empId][field] = value;
    }

    /* ============================================================
     *  Định nghĩa các dòng của bảng lương (transposed)
     * ============================================================ */
    var ROWS = [
        { key: 'full_name', label: 'Tên nhân viên', kind: 'text', headerRow: true },
        { key: 'job_title', label: 'Chức vụ', kind: 'jobtitle' },
        { key: 'hire_date', label: 'Ngày vào làm', kind: 'hiredate_ro' },
        { key: 'months_worked_p', label: 'Số tháng làm việc', kind: 'num0' },
        { key: 'seniority_coefficient', label: 'Thâm niên (hệ số)', kind: 'num2' },
        { key: '_employment_form', label: 'Hình thức', kind: 'fixed', value: 'NV chính thức' },
        { key: '_bhxh_status', label: 'BHXH', kind: 'fixed', value: 'Đã tham gia' },
        { key: 'base_salary_a', label: 'Lương cơ bản', kind: 'money' },
        { key: 'workdays_in_month_b', label: 'Số ngày làm việc trong tháng', kind: 'num1' },
        { key: 'days_worked_c', label: 'Số ngày đi làm', kind: 'num1' },
        { key: 'holiday_days_d', label: 'Số ngày lễ/tết', kind: 'num1' },
        { key: 'annual_leave_f', label: 'Phép năm', kind: 'num1' },
        { key: 'off_days_g', label: 'Số ngày off', kind: 'num1' },
        { key: 'total_days_h', label: 'Tổng số ngày tính lương', kind: 'num1', boldOnly: true },
        { key: 'base_total_r', label: 'Tổng lương cơ bản', kind: 'money', bold: true, sep: true },

        { key: 'discipline_allow_j', label: 'Phụ cấp kỉ luật', kind: 'money', sep: true },
        { key: 'position_allow_k', label: 'Phụ cấp chức vụ', kind: 'money' },
        { key: 'total_allow_l', label: 'Tổng phụ cấp', kind: 'money', bold: true },

        { key: 'allow_boc_hang', label: 'Phụ cấp bốc hàng', kind: 'money', sep: true },
        { key: 'allow_don_dep', label: 'Phụ cấp dọn dẹp', kind: 'money' },
        { key: 'kpi_o', label: 'Thưởng KPI sản lượng', kind: 'kpi_explain' },
        { key: 'allow_hu_hong', label: 'Hư hỏng/SP lỗi', kind: 'money' },
        { key: 'violation_count_t', label: 'VPNQ (-50K/lần)', kind: 'edit_int', field: 'violation_count' },
        { key: 'kpi_total', label: 'Tổng thưởng KPI', kind: 'money', bold: true },

        { key: 'ot_hours', label: 'Số giờ tăng ca', kind: 'edit_num', field: 'ot_hours', sep: true },
        { key: 'ot_total', label: 'Tổng tiền tăng ca', kind: 'money' },

        { key: 'bhxh_company', label: 'Tiền DN nộp BHXH cho NLĐ', kind: 'money_formula', sep: true },
        { key: 'bhxh_employee', label: 'Tiền NLĐ nộp BHXH', kind: 'money_formula' },
        { key: 'total_with_bhxh', label: 'Tổng lương gồm BHXH', kind: 'money', boldOnly: true },
        { key: 'total_after_bhxh', label: 'Tổng lương sau BHXH', kind: 'money', boldOnly: true },
        { key: 'advance_amount', label: 'Tiền ứng tháng này', kind: 'edit_money', field: 'advance_amount' },
        { key: 'other_bonus', label: 'Thưởng khác', kind: 'edit_bonus', field: 'other_bonus' },
        { key: 'net_pay', label: 'Thực lãnh', kind: 'money', bold: true, highlight: true },
        { key: '_email', label: 'Gửi bảng lương', kind: 'email' }
    ];

    /* ============================================================
     *  Tải dữ liệu (live hoặc lịch sử)
     * ============================================================ */
    var first = null;       // lần hỏi lúc mở trang: bản điện thoại cần đúng tháng đó thì dùng luôn, khỏi hỏi lại
    var turn = 0;           // lần hỏi mới nhất: câu trả lời của lần trước về trễ thì bỏ, kẻo bảng hiện số của tháng khác

    function loadLive() {
        state.historyMode = false;
        document.getElementById('pyHistoryBanner').style.display = 'none';
        renderTitle();
        var mine = ++turn, asked = getMonth(state.year, state.month, state.overrides);
        if (!first) first = { year: state.year, month: state.month, asked: asked };
        return asked.then(function (res) {
            if (!res || !res.success || mine !== turn) return;
            state.employees = res.employees || [];
            state.summary = res.summary || null;
            render();
        });
    }

    function loadHistory(y, m) {
        var mine = ++turn;
        return getSaved(y, m).then(function (res) {
            if (mine !== turn) return;
            if (!res || !res.success || !res.summary) {
                alert('Chưa có lịch sử lương cho tháng ' + m + '/' + y + '.');
                return;
            }
            state.year = y; state.month = m;
            state.historyMode = true;
            state.summary = res.summary;
            state.employees = (res.employees || []).map(function (e) { return Object.assign({}, e, { supported: true }); });
            document.getElementById('pyHistoryBanner').style.display = 'block';
            document.getElementById('pyHistoryModal').classList.remove('show');
            renderTitle();
            render();
        });
    }

    function renderTitle() {
        document.getElementById('pyTitle').textContent = 'Bảng lương tháng ' + state.month + ' năm ' + state.year;
        var link = document.getElementById('pyTimesheetLink');
        if (link) link.href = '?mod=payroll&controllers=payroll&action=timesheet&year=' + state.year + '&month=' + state.month;
        // Đang xem bản đã lưu thì không có nút Lưu: bấm vào là tính lại theo số liệu bây giờ rồi ghi đè bản đang xem.
        var save = document.getElementById('pyBtnSave');
        if (save) save.style.display = state.historyMode ? 'none' : '';
    }

    /* ============================================================
     *  Render bảng
     * ============================================================ */
    function render() {
        var tbody = document.getElementById('pyPayslipBody');
        tbody.innerHTML = '';
        if (!state.employees.length) {
            tbody.innerHTML = '<tr><td class="py-grid-loading">Chưa có nhân viên nào ở Trụ sở chính.</td></tr>';
            return;
        }
        ROWS.forEach(function (row) {
            var tr = document.createElement('tr');
            var cls = [];
            if (row.sep) cls.push('py-row-sep');
            if (row.bold) cls.push('py-row-bold');
            if (row.boldOnly) cls.push('py-row-bold-text');
            if (row.highlight) cls.push('py-row-highlight');
            if (row.headerRow) cls.push('py-row-header');
            tr.className = cls.join(' ');

            var th = document.createElement('td');
            th.className = 'py-row-label';
            th.textContent = row.label;
            if (row.kind === 'email' && !CFG.readOnly) {
                var bulkBtn = document.createElement('button');
                bulkBtn.type = 'button';
                bulkBtn.className = 'py-email-btn py-email-bulk-btn';
                bulkBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Mail tất cả';
                bulkBtn.addEventListener('click', function () { sendAllPayslipEmails(bulkBtn); });
                var bulkWebBtn = document.createElement('button');
                bulkWebBtn.type = 'button';
                bulkWebBtn.className = 'py-email-btn py-web-btn py-email-bulk-btn';
                bulkWebBtn.innerHTML = '<i class="fa-solid fa-mobile-screen"></i> Web tất cả';
                bulkWebBtn.addEventListener('click', function () { sendAllPayslipWeb(bulkWebBtn); });
                var bulkWrap = document.createElement('div');
                bulkWrap.className = 'py-send-btns';
                bulkWrap.appendChild(bulkBtn);
                bulkWrap.appendChild(bulkWebBtn);
                th.appendChild(bulkWrap);
            }
            tr.appendChild(th);

            state.employees.forEach(function (emp) {
                tr.appendChild(renderCell(row, emp));
            });
            tr.appendChild(renderTotalCell(row));
            tbody.appendChild(tr);
        });
        paintWebStatus();
        loadWebStatus();
    }

    /** Cột "Tổng cộng" ngoài cùng bên phải — chỉ cộng các dòng tiền (money), các dòng khác để trống. */
    var MONEY_KINDS = ['money', 'kpi_explain', 'money_formula', 'edit_money', 'edit_bonus'];

    function renderTotalCell(row) {
        var td = document.createElement('td');
        td.className = 'py-emp-col py-total-col';
        if (row.headerRow) {
            td.textContent = 'TỔNG CỘNG';
            return td;
        }
        if (MONEY_KINDS.indexOf(row.kind) === -1) {
            td.textContent = '';
            return td;
        }
        var sum = 0;
        var any = false;
        state.employees.forEach(function (emp) {
            if (!emp.supported) return;
            var v = Number(emp[row.key]);
            if (!isNaN(v)) { sum += v; any = true; }
        });
        td.textContent = any ? money(sum) : '—';
        return td;
    }

    function renderCell(row, emp) {
        var td = document.createElement('td');
        td.className = 'py-emp-col';

        if (!emp.supported && row.key !== 'full_name' && row.key !== 'job_title') {
            td.textContent = '—';
            return td;
        }

        var readOnly = state.historyMode || CFG.readOnly;

        switch (row.kind) {
            case 'text':
                td.textContent = emp[row.key] || '';
                break;
            case 'jobtitle':
                if (!emp.supported) {
                    td.innerHTML = esc(emp.job_title || '(trống)') + '<br><span class="py-badge-warning">' + esc(emp.warning || 'Chưa cấu hình lương') + '</span>';
                    td.className += ' py-warning-col';
                } else {
                    td.textContent = emp.job_title || '';
                }
                break;
            case 'fixed':
                td.textContent = row.value;
                break;
            case 'num0': td.textContent = num(emp[row.key], 0); break;
            case 'num1': td.textContent = num(emp[row.key], 1); break;
            case 'num2': td.textContent = num(emp[row.key], 2); break;
            case 'money': td.textContent = money(emp[row.key]); break;

            case 'kpi_explain':
                td.classList.add('py-kpi-cell');
                var kpiWrap = document.createElement('div');
                kpiWrap.className = 'py-kpi-wrap';
                var kpiVal = document.createElement('span');
                kpiVal.textContent = money(emp[row.key]);
                var kpiBtn = document.createElement('button');
                kpiBtn.type = 'button';
                kpiBtn.className = 'py-kpi-explain-btn';
                kpiBtn.title = 'Xem giải thích cách tính';
                kpiBtn.innerHTML = '<i class="fa-solid fa-circle-question"></i>';
                kpiBtn.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    openKpiExplain(emp);
                });
                kpiWrap.appendChild(kpiVal);
                kpiWrap.appendChild(kpiBtn);
                td.appendChild(kpiWrap);
                break;

            case 'hiredate_ro':
                td.className += ' py-fixed-cell';
                td.textContent = formatDateVN(emp.hire_date);
                break;

            case 'money_formula':
                td.textContent = money(emp[row.key]);
                td.classList.add('py-has-tooltip');
                td.setAttribute('data-tooltip', 'Lương đóng BHXH ' + money(emp.bhxh_base) + ' × tỷ lệ (xem ở Cài đặt) = ' + money(emp[row.key]));
                break;

            case 'edit_int':
            case 'edit_num':
            case 'edit_money':
            case 'edit_bonus':
                if (readOnly) {
                    if (row.kind === 'edit_money' || row.kind === 'edit_bonus') {
                        var t = money(emp[row.key]);
                        if (row.kind === 'edit_bonus' && emp.other_bonus_note) t += ' (' + emp.other_bonus_note + ')';
                        td.textContent = t;
                    } else {
                        td.textContent = num(emp[row.key], row.kind === 'edit_int' ? 0 : 1);
                    }
                } else {
                    td.className += ' py-input-cell';
                    if (row.kind === 'edit_bonus') {
                        td.classList.add('py-bonus-cell');
                        var curNote = ov(emp.employee_id, 'other_bonus_note', emp.other_bonus_note || '');

                        var amtInput = document.createElement('input');
                        amtInput.type = 'text';
                        amtInput.inputMode = 'decimal';
                        amtInput.value = moneyInputFormat(ov(emp.employee_id, row.field, emp[row.key] || 0));

                        var noteBtn = document.createElement('button');
                        noteBtn.type = 'button';
                        noteBtn.className = 'py-bonus-note-btn' + (curNote ? ' has-note' : '');
                        noteBtn.title = curNote ? ('Ghi chú: ' + curNote) : 'Thêm ghi chú';
                        noteBtn.innerHTML = '<i class="fa-solid fa-note-sticky"></i>';
                        noteBtn.style.display = (moneyInputParse(amtInput.value) > 0) ? '' : 'none';

                        var noteInput = document.createElement('input');
                        noteInput.type = 'text';
                        noteInput.className = 'py-input-note py-bonus-note-input';
                        noteInput.placeholder = 'Ghi chú...';
                        noteInput.value = curNote;
                        noteInput.style.display = 'none';

                        var commit = function () {
                            setOv(emp.employee_id, row.field, moneyInputParse(amtInput.value));
                            setOv(emp.employee_id, 'other_bonus_note', noteInput.value);
                            loadLive();
                        };
                        amtInput.addEventListener('change', function () {
                            var parsed = moneyInputParse(amtInput.value);
                            amtInput.value = moneyInputFormat(parsed);
                            noteBtn.style.display = parsed > 0 ? '' : 'none';
                            commit();
                        });
                        noteBtn.addEventListener('click', function (ev) {
                            ev.stopPropagation();
                            var show = noteInput.style.display === 'none';
                            noteInput.style.display = show ? 'block' : 'none';
                            if (show) noteInput.focus();
                        });
                        noteInput.addEventListener('change', commit);

                        var row1 = document.createElement('div');
                        row1.className = 'py-bonus-row1';
                        row1.appendChild(amtInput);
                        row1.appendChild(noteBtn);
                        td.appendChild(row1);
                        td.appendChild(noteInput);
                    } else if (row.kind === 'edit_money') {
                        var moneyInput = document.createElement('input');
                        moneyInput.type = 'text';
                        moneyInput.inputMode = 'decimal';
                        moneyInput.value = moneyInputFormat(ov(emp.employee_id, row.field, emp[row.key] || 0));
                        moneyInput.addEventListener('change', function () {
                            var parsed = moneyInputParse(moneyInput.value);
                            moneyInput.value = moneyInputFormat(parsed);
                            setOv(emp.employee_id, row.field, parsed);
                            loadLive();
                        });
                        td.appendChild(moneyInput);
                    } else {
                        var input = document.createElement('input');
                        input.type = 'number';
                        input.step = row.kind === 'edit_int' ? '1' : '0.5';
                        if (row.kind === 'edit_int') input.className = 'py-input-int';
                        var defVal = row.autoKey ? (emp[row.key] != null ? emp[row.key] : emp[row.autoKey]) : (emp[row.key] || 0);
                        input.value = ov(emp.employee_id, row.field, defVal);
                        if (row.autoKey) input.title = 'Tự động = ' + money(emp[row.autoKey]) + '. Sửa để ghi đè.';
                        input.addEventListener('change', function () {
                            setOv(emp.employee_id, row.field, input.value);
                            loadLive();
                        });
                        td.appendChild(input);
                    }
                }
                break;

            case 'email':
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'py-email-btn';
                btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Gửi mail';
                if (!emp.email) { btn.disabled = true; btn.title = 'Nhân viên chưa có email.'; }
                if (CFG.readOnly) { btn.disabled = true; btn.title = 'Chỉ xem — không thể gửi.'; }
                btn.addEventListener('click', function () {
                    btn.disabled = true;
                    postMail(emp.employee_id, false).then(function (res) {
                        btn.disabled = false;
                        if (!res.cancelled) alert(res.message || (res.success ? 'Đã gửi.' : 'Gửi thất bại.'));
                    });
                });
                var webBtn = document.createElement('button');
                webBtn.type = 'button';
                webBtn.setAttribute('data-web-btn', emp.employee_id);
                paintWebButton(webBtn, null);   // nhãn đổi theo trạng thái phiếu, xem paintWebStatus()
                if (CFG.readOnly) webBtn.disabled = true;
                webBtn.addEventListener('click', function () { onWebButton(emp, webBtn); });
                var btns = document.createElement('div');
                btns.className = 'py-send-btns';
                btns.appendChild(btn);
                btns.appendChild(webBtn);
                td.appendChild(btns);
                var webState = document.createElement('div');
                webState.className = 'py-web-state';
                webState.setAttribute('data-web-emp', emp.employee_id);
                td.appendChild(webState);
                break;

            default:
                td.textContent = '';
        }
        return td;
    }

    /** Gửi mail cho 1 người; máy chủ cần hỏi lại (bản đã lưu khác số đang tính) thì hiện hộp xác nhận. */
    function postMail(empId, confirmed) {
        return sendMail(empId, state.year, state.month, confirmed).then(function (res) {
            if (res && res.need_confirm) return confirm(res.message) ? postMail(empId, true) : { success: false, cancelled: true };
            return res || { success: false };
        }).catch(function () { return { success: false, message: 'Mất kết nối, chưa rõ đã gửi hay chưa.' }; });
    }

    /** Gửi bảng lương lần lượt cho toàn bộ nhân viên hợp lệ (tuần tự, tránh dồn tải mail server). */
    function sendAllPayslipEmails(btn) {
        var targets = state.employees.filter(function (e) { return e.supported && e.email; });
        if (!targets.length) { alert('Không có nhân viên nào có email hợp lệ.'); return; }
        if (!confirm('Gửi bảng lương cho ' + targets.length + ' nhân viên?')) return;

        btn.disabled = true;
        var okCount = 0, failed = [];
        var chain = Promise.resolve();
        targets.forEach(function (emp) {
            chain = chain.then(function () {
                return postMail(emp.employee_id, false).then(function (res) {
                    if (res.success) okCount++;
                    else failed.push(emp.full_name + (res.cancelled ? ' (đã hủy)' : ': ' + (res.message || 'lỗi')));
                });
            });
        });
        chain.then(function () {
            btn.disabled = false;
            alert('Đã gửi: ' + okCount + ' thành công.' + (failed.length ? '\nChưa gửi:\n- ' + failed.join('\n- ') : ''));
        });
    }

    /* ============================================================
     *  Gửi bảng lương qua web (nhân viên xem trong app)
     * ============================================================ */
    var webModal = document.getElementById('pyWebModal');
    var webModalEmp = null;

    function loadWebStatus() {
        var y = state.year, m = state.month;
        return getWebStatus(y, m).then(function (res) {
            if (!res || !res.success || y !== state.year || m !== state.month) return;
            state.web = res;
            paintWebStatus();
        });
    }

    function webInfo(empId) {
        var w = state.web;
        if (!w || w.year !== state.year || w.month !== state.month) return null;
        return w.employees[empId] || null;
    }

    function webAccount(userId) {
        var list = (state.web && state.web.accounts) || [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === userId) return list[i];
        }
        return null;
    }

    function shortDateTime(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s || ''));
        return m ? (m[4] + ':' + m[5] + ' ' + m[3] + '/' + m[2]) : '';
    }

    /** Chưa gửi (hoặc đã thu hồi) → gửi; gửi chưa quá 24 giờ → thu hồi; quá 24 giờ → gửi điều chỉnh. */
    function webMode(info) {
        if (!info || !info.sent_at) return 'send';
        return info.can_recall ? 'recall' : 'adjust';
    }

    function paintWebButton(btn, info) {
        var look = {
            send:   ['py-web-btn', 'fa-mobile-screen', 'Gửi web', 'Gửi để nhân viên xem trong app'],
            recall: ['py-web-recall', 'fa-rotate-left', 'Thu hồi', 'Rút phiếu đã gửi để sửa (chỉ trong 24 giờ)'],
            adjust: ['py-web-adjust', 'fa-pen-to-square', 'Gửi điều chỉnh', 'Đã quá 24 giờ: sửa số, Lưu rồi gửi bản điều chỉnh']
        }[webMode(info)];
        btn.className = 'py-email-btn ' + look[0];
        btn.innerHTML = '<i class="fa-solid ' + look[1] + '"></i> ' + look[2];
        btn.title = CFG.readOnly ? 'Chỉ xem — không thể gửi.' : look[3];
    }

    function paintWebStatus() {
        [].forEach.call(document.querySelectorAll('[data-web-btn]'), function (btn) {
            paintWebButton(btn, webInfo(Number(btn.getAttribute('data-web-btn'))));
        });
        [].forEach.call(document.querySelectorAll('.py-web-state'), function (box) {
            var empId = Number(box.getAttribute('data-web-emp'));
            var info = webInfo(empId);
            box.innerHTML = '';
            if (!info) return;

            function addLine(text, className) {
                var line = document.createElement('div');
                line.textContent = text;
                if (className) line.className = className;
                box.appendChild(line);
            }
            if (info.sent_at) {
                addLine((info.adjust_no > 0 ? 'Đã gửi điều chỉnh ' : 'Đã gửi web ') + shortDateTime(info.sent_at)
                    + (info.viewed_at ? ' · đã xem' : ' · chưa xem'), info.viewed_at ? 'is-seen' : 'is-sent');
                if (info.can_recall) addLine('Thu hồi được tới ' + shortDateTime(info.recall_until));
                if (info.changed) addLine('Bản đã lưu khác phiếu đã gửi', 'is-warn');
            } else if (info.recalled_at) {
                addLine('Đã thu hồi ' + shortDateTime(info.recalled_at) + ' · chưa gửi lại', 'is-warn');
            } else {
                addLine('Chưa gửi web');
            }

            var acc = info.user_id ? webAccount(info.user_id) : null;
            if (acc) {
                var who = document.createElement('div');
                who.textContent = '@' + acc.username + ' ';
                if (!CFG.readOnly) {
                    var change = document.createElement('button');
                    change.type = 'button';
                    change.className = 'py-link-btn';
                    change.textContent = 'đổi';
                    change.addEventListener('click', function () {
                        var emp = state.employees.filter(function (e) { return Number(e.employee_id) === empId; })[0];
                        if (emp) openWebPicker(emp, '');
                    });
                    who.appendChild(change);
                }
                box.appendChild(who);
            }
        });
    }

    function openWebPicker(emp, message) {
        var info = webInfo(Number(emp.employee_id)) || {};
        var preselect = info.user_id || info.suggested_user_id || 0;
        webModalEmp = emp;
        // Phiếu đang gửi mà mở hộp này = đổi người nhận (nội dung giữ nguyên), không phải gửi lần mới.
        var moving = !!info.sent_at;
        document.getElementById('pyWebModalTitle').textContent = (moving ? 'Đổi tài khoản nhận' : 'Gửi bảng lương tháng ' + state.month + '/' + state.year)
            + ' — ' + emp.full_name;
        document.getElementById('pyWebModalNote').textContent = moving
            ? 'Tài khoản mới xem đúng phiếu đã gửi; tài khoản cũ không còn xem được.'
            : 'Nội dung gửi là bản đã Lưu của tháng này.';
        document.getElementById('pyWebModalSendBtn').innerHTML = moving
            ? '<i class="fa-solid fa-right-left"></i> Chuyển'
            : '<i class="fa-solid fa-mobile-screen"></i> Gửi web';
        var warn = document.getElementById('pyWebModalWarn');
        warn.textContent = message || '';
        warn.style.display = message ? 'block' : 'none';

        var owners = {};
        Object.keys((state.web && state.web.employees) || {}).forEach(function (eid) {
            var uid = state.web.employees[eid].user_id;
            if (uid && Number(eid) !== Number(emp.employee_id)) {
                var other = state.employees.filter(function (e) { return Number(e.employee_id) === Number(eid); })[0];
                owners[uid] = other ? other.full_name : 'người khác';
            }
        });

        var sel = document.getElementById('pyWebModalUser');
        sel.innerHTML = '';
        var first = document.createElement('option');
        first.value = '';
        first.textContent = '— Chọn tài khoản —';
        sel.appendChild(first);
        ((state.web && state.web.accounts) || []).forEach(function (a) {
            var o = document.createElement('option');
            o.value = String(a.id);
            var text = (a.fullname || a.username) + ' (@' + a.username + ')';
            if (a.id === info.suggested_user_id) text += ' — trùng email hồ sơ';
            if (owners[a.id]) { text += ' — đang nhận lương của ' + owners[a.id]; o.disabled = true; }
            if (a.last_seen) text += ' · vào app ' + shortDateTime(a.last_seen);
            text += ' · ' + a.email;
            o.textContent = text;
            sel.appendChild(o);
        });
        sel.value = preselect ? String(preselect) : '';
        webModal.classList.add('show');
    }

    function closeWebPicker() {
        webModal.classList.remove('show');
        webModalEmp = null;
    }

    /** Gọi máy chủ gửi cho 1 người; máy chủ cần hỏi lại (số lệch, gửi điều chỉnh) thì hiện hộp xác nhận. */
    function postSendWeb(empId, userId, confirmSaved) {
        return sendWeb(empId, state.year, state.month, userId, confirmSaved).then(function (res) {
            if (res && res.need_confirm) {
                if (!confirm(res.message)) return { success: false, cancelled: true };
                return postSendWeb(empId, userId, true);
            }
            return res || { success: false };
        }).catch(function () { return { success: false, message: 'Lỗi mạng, chưa gửi được.' }; });
    }

    function sendWebOne(emp, userId, btn) {
        if (btn) btn.disabled = true;
        postSendWeb(emp.employee_id, userId, false).then(function (res) {
            if (btn) btn.disabled = false;
            if (res.cancelled) return;
            if (res.need_account) { loadWebStatus().then(function () { openWebPicker(emp, res.message); }); return; }
            alert(res.message || (res.success ? 'Đã gửi.' : 'Gửi thất bại.'));
            loadWebStatus();
        });
    }

    function onWebButton(emp, btn) {
        var ready = webInfo(Number(emp.employee_id)) ? Promise.resolve() : loadWebStatus();
        ready.then(function () {
            var info = webInfo(Number(emp.employee_id));
            if (!info) { alert('Chưa tải được trạng thái gửi, thử lại.'); return; }
            var mode = webMode(info);
            if (mode === 'recall') recallWeb(emp, info, btn);
            else if (mode === 'adjust') sendWebOne(emp, 0, btn);   // máy chủ liệt kê chỗ thay đổi rồi hỏi lại
            else startSendWeb(emp, info, btn);
        });
    }

    function startSendWeb(emp, info, btn) {
        var acc = info.user_id ? webAccount(info.user_id) : null;
        if (!acc) { openWebPicker(emp, ''); return; }
        if (!confirm((info.recalled_at ? 'Gửi LẠI' : 'Gửi') + ' bảng lương tháng ' + state.month + '/' + state.year + ' của ' + emp.full_name
            + ' lên app cho tài khoản @' + acc.username + '?\n(Gửi đúng bản đã Lưu. Thu hồi được trong 24 giờ.)')) return;
        sendWebOne(emp, 0, btn);
    }

    function recallWeb(emp, info, btn) {
        if (!confirm('THU HỒI bảng lương tháng ' + state.month + '/' + state.year + ' của ' + emp.full_name + '?\n'
            + (info.adjust_no > 0 ? 'Bản điều chỉnh bị rút, nhân viên xem lại bản gửi trước đó.' : 'Nhân viên sẽ không còn thấy bảng lương tháng này.')
            + '\n' + (info.viewed_at ? 'Nhân viên ĐÃ XEM lúc ' + shortDateTime(info.viewed_at) + '.' : 'Nhân viên chưa xem.'))) return;
        btn.disabled = true;
        recallSent(emp.employee_id, state.year, state.month)
            .catch(function () { return { success: false, message: 'Lỗi mạng, chưa thu hồi được.' }; })
            .then(function (res) {
                btn.disabled = false;
                alert((res && res.message) || 'Thu hồi thất bại.');
                loadWebStatus();
            });
    }

    function sendAllPayslipWeb(btn) {
        loadWebStatus().then(function () {
            // Chỉ gửi người CHƯA có phiếu tháng này; thu hồi / điều chỉnh là việc làm riêng từng người.
            var ready = [], missing = [], already = [];
            state.employees.forEach(function (e) {
                if (!e.supported) return;
                var info = webInfo(Number(e.employee_id));
                if (info && info.sent_at) already.push(e.full_name);
                else if (info && info.user_id && webAccount(info.user_id)) ready.push(e);
                else missing.push(e.full_name);
            });
            var notes = '';
            if (missing.length) notes += '\nBỏ qua (chưa chọn tài khoản): ' + missing.join(', ');
            if (already.length) notes += '\nBỏ qua (đã gửi rồi): ' + already.join(', ');
            if (!ready.length) {
                alert((missing.length
                    ? 'Chưa gửi được cho ai.\nBấm "Gửi web" ở từng người một lần để chọn tài khoản.'
                    : 'Mọi người đã được gửi bảng lương tháng này.') + notes);
                return;
            }
            var ask = 'Gửi bảng lương tháng ' + state.month + '/' + state.year + ' lên app cho ' + ready.length + ' người: '
                + ready.map(function (e) { return e.full_name; }).join(', ') + '?' + notes;
            if (!confirm(ask)) return;

            btn.disabled = true;
            var ok = 0, failed = [];
            var chain = Promise.resolve();
            ready.forEach(function (emp) {
                chain = chain.then(function () {
                    return postSendWeb(emp.employee_id, 0, false).then(function (res) {
                        if (res.success) ok++;
                        else failed.push(emp.full_name + (res.cancelled ? ' (đã hủy)' : ': ' + (res.message || 'lỗi')));
                    });
                });
            });
            chain.then(function () {
                btn.disabled = false;
                alert('Đã gửi web: ' + ok + ' người.' + (failed.length ? '\nChưa gửi:\n- ' + failed.join('\n- ') : ''));
                loadWebStatus();
            });
        });
    }

    document.getElementById('pyWebModalCancelBtn').addEventListener('click', closeWebPicker);
    webModal.addEventListener('click', function (ev) { if (ev.target === webModal) closeWebPicker(); });
    document.getElementById('pyWebModalSendBtn').addEventListener('click', function () {
        var userId = Number(document.getElementById('pyWebModalUser').value);
        if (!userId) { alert('Chọn tài khoản nhận trước khi gửi.'); return; }
        var emp = webModalEmp;
        closeWebPicker();
        if (emp) sendWebOne(emp, userId, null);
    });

    /* ============================================================
     *  Điều hướng tháng
     * ============================================================ */
    function goToMonth(y, m) {
        if (m < 1) { m = 12; y -= 1; }
        if (m > 12) { m = 1; y += 1; }
        state.year = y; state.month = m;
        state.overrides = {};
        document.getElementById('pyJumpMonth').value = String(m);
        var yearSel = document.getElementById('pyJumpYear');
        if (![].some.call(yearSel.options, function (o) { return Number(o.value) === y; })) {
            var opt = document.createElement('option');
            opt.value = String(y); opt.textContent = 'Năm ' + y;
            yearSel.appendChild(opt);
        }
        yearSel.value = String(y);
        loadLive();
    }

    document.getElementById('pyPrevMonth').addEventListener('click', function () { goToMonth(state.year, state.month - 1); });
    document.getElementById('pyNextMonth').addEventListener('click', function () { goToMonth(state.year, state.month + 1); });
    document.getElementById('pyTodayBtn').addEventListener('click', function () {
        var now = new Date();
        goToMonth(now.getFullYear(), now.getMonth() + 1);
    });
    document.getElementById('pyJumpGo').addEventListener('click', function () {
        var m = parseInt(document.getElementById('pyJumpMonth').value, 10);
        var y = parseInt(document.getElementById('pyJumpYear').value, 10);
        goToMonth(y, m);
    });

    /* ============================================================
     *  Thông tin sản lượng & thành tích tháng + danh sách theo sản phẩm
     * ============================================================ */
    function num2(v) { return v == null ? '-' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }
    function num0(v) { return v == null ? '-' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 0 }); }

    function refreshInfoModal() {
        document.getElementById('pyInfoMonthLabel').textContent = state.month + '/' + state.year;
        return post('monthly_info', { year: state.year, month: state.month }).then(function (res) {
            if (!res || !res.success) return null;
            var s = res.stats;
            document.getElementById('pyInfoCongs').textContent = num2(s.total_congs);
            document.getElementById('pyInfoCoeff').textContent = num2(s.he_so_cong);
            document.getElementById('pyInfoOutputBtn').textContent = num2(s.output_qty);
            document.getElementById('pyInfoNewProductQty').textContent = num2(s.new_product_qty);
            document.getElementById('pyInfoI').textContent = num0(s.i);
            document.getElementById('pyInfoU').textContent = money(s.u);
            return s;
        });
    }

    document.getElementById('pyBtnInfo').addEventListener('click', function () {
        refreshInfoModal().then(function () {
            document.getElementById('pyInfoModal').classList.add('show');
        });
    });
    document.getElementById('pyInfoCloseBtn').addEventListener('click', function () {
        document.getElementById('pyInfoModal').classList.remove('show');
    });
    document.getElementById('pyInfoModal').addEventListener('click', function (ev) {
        if (ev.target === document.getElementById('pyInfoModal')) document.getElementById('pyInfoModal').classList.remove('show');
    });

    /* ============================================================
     *  Giải thích cách tính Thưởng KPI sản lượng
     * ============================================================ */
    // Luật quy đổi KPI theo chuyên cần bản 2 — áp dụng từ bảng lương tháng 10/2026.
    // PHẢI đồng bộ với py_kpi_attendance_rule_v2() trong modules/payroll/models/payrollModel.php.
    function kpiAttendanceRuleV2(year, month) {
        return (Number(year) * 12 + Number(month)) >= (2026 * 12 + 10);
    }

    function openKpiExplain(emp) {
        var a = emp.kpi_i != null ? Number(emp.kpi_i) : summaryI();          // SP/NVSX
        var b = emp.kpi_u != null ? Number(emp.kpi_u) : summaryU();          // Thành tích
        var coeff = Number(emp.seniority_coefficient);                       // hệ số thâm niên
        var c = Number(emp.days_worked_c);                                   // số ngày đi làm
        var d = Number(emp.workdays_in_month_b);                             // số ngày làm việc trong tháng
        var g = Number(emp.off_days_g || 0);                                 // số ngày off
        var oBase = emp.kpi_o_base != null ? Number(emp.kpi_o_base) : (a != null && b != null ? Math.round(a * b * coeff) : null);
        var ruleV2 = kpiAttendanceRuleV2(state.year, state.month);
        var isManager = String(emp.job_title || '').toLowerCase().indexOf('trưởng phòng') !== -1;
        // Off > 1 ngày: Nhân viên sản xuất nhân theo số ngày đi làm (c), Trưởng phòng nhân (d - 1).
        // PHẢI đồng bộ với py_calc_employee_month() trong payrollModel.php.
        var factor = (ruleV2 && isManager) ? d - 1 : c;
        var prorated = null;
        if (oBase != null && d > 0) {
            prorated = (ruleV2 && g <= 1) ? oBase : Math.round(oBase * factor / d);
        }
        var newProductBonus = Number(emp.new_product_bonus || 0);
        var finalO = Number(emp.kpi_o);

        var outputQty = summaryOutputQty();
        var congCoeff = summaryCongCoeff();
        var p = Number(emp.months_worked_p);
        var y2 = Math.floor(p / 6);

        var lines = [];
        if (a == null || b == null || oBase == null) {
            lines.push('<p class="py-kpi-explain-note">Không đủ dữ liệu để hiển thị chi tiết (SP/NVSX, thành tích) ở chế độ lịch sử — chỉ hiển thị các bước còn lưu được.</p>');
        } else {
            var aTooltip = (outputQty != null && congCoeff != null)
                ? 'Tổng số sản phẩm / hệ số công = ' + num2(outputQty) + '/' + num2(congCoeff)
                : '';
            var coeffTooltip = 'Số tháng làm việc = ' + p + ' → floor(' + p + '/6) = ' + y2 + ' → 1 + ' + y2 + '×0.05 = ' + num2(coeff);
            lines.push(rowExplain('SP/NVSX', num2(a), { tooltip: aTooltip }));
            lines.push(rowExplain('Thành tích', money(b)));
            lines.push(rowExplain('Hệ số thâm niên', num2(coeff), { tooltip: coeffTooltip }));
            lines.push(rowExplain('KPI sản lượng', num2(a) + ' × ' + money(b) + ' × ' + num2(coeff) + ' = ' + money(oBase)));
        }
        lines.push(rowExplain('Số ngày đi làm', num2(c)));
        lines.push(rowExplain('Số ngày làm việc trong tháng', num2(d)));
        if (ruleV2) lines.push(rowExplain('Số ngày off', num2(g)));
        if (oBase != null && prorated != null) {
            var prorateText;
            if (!ruleV2) {
                prorateText = money(oBase) + ' × ' + num2(factor) + ' / ' + num2(d) + ' = ' + money(prorated);
            } else if (g > 1) {
                prorateText = 'Off > 1 ngày: ' + money(oBase) + ' × ' + num2(factor) + ' / ' + num2(d) + ' = ' + money(prorated);
            } else {
                prorateText = 'Off ≤ 1 ngày: giữ nguyên = ' + money(prorated);
            }
            lines.push(rowExplain('Quy đổi theo chuyên cần', prorateText));
        }
        if (isManager && newProductBonus > 0) {
            var newProductQty = summaryNewProductQty();
            var rate = Number(CFG.newProductBonusRate || 500);
            var npTooltip = newProductQty != null ? (num2(newProductQty) + ' × ' + money(rate) + ' = ' + money(newProductBonus)) : '';
            lines.push(rowExplain('+ Thưởng sản phẩm mới (Trưởng phòng)', money(newProductBonus), { tooltip: npTooltip }));
        }
        lines.push(rowExplain('<b>Thưởng KPI sản lượng</b>', '<b>' + money(finalO) + '</b>', { highlight: true }));

        document.getElementById('pyKpiExplainTitle').textContent = 'Giải thích Thưởng KPI sản lượng — ' + emp.full_name;
        document.getElementById('pyKpiExplainBody').innerHTML = lines.join('');
        document.getElementById('pyKpiExplainModal').classList.add('show');
    }

    function rowExplain(label, value, opts) {
        opts = opts || {};
        var valueClass = 'py-kpi-explain-value';
        var tooltipAttr = '';
        if (opts.tooltip) {
            valueClass += ' py-has-tooltip';
            tooltipAttr = ' data-tooltip="' + opts.tooltip.replace(/"/g, '&quot;') + '"';
        }
        return '<div class="py-kpi-explain-row' + (opts.highlight ? ' highlight' : '') + '">'
            + '<span class="py-kpi-explain-label">' + label + '</span>'
            + '<span class="' + valueClass + '"' + tooltipAttr + '>' + value + '</span>'
            + '</div>';
    }

    document.getElementById('pyKpiExplainCloseBtn').addEventListener('click', function () {
        document.getElementById('pyKpiExplainModal').classList.remove('show');
    });
    document.getElementById('pyKpiExplainModal').addEventListener('click', function (ev) {
        if (ev.target === document.getElementById('pyKpiExplainModal')) document.getElementById('pyKpiExplainModal').classList.remove('show');
    });

    function openProductListModal(onlyNew) {
        document.querySelector('#pyProductListModal .py-modal-header').textContent = (onlyNew ? 'Sản phẩm mới — sản lượng tháng ' : 'Sản lượng theo sản phẩm — tháng ')
            + state.month + '/' + state.year;
        var body = document.getElementById('pyProductListBody');
        body.innerHTML = '<tr><td colspan="2" class="py-grid-loading">Đang tải...</td></tr>';
        document.getElementById('pyProductListModal').classList.add('show');
        getProducts(state.year, state.month, onlyNew).then(function (res) {
            var list = (res && res.success) ? (res.data || []) : [];
            if (!list.length) {
                body.innerHTML = '<tr><td colspan="2" class="py-grid-loading">' + (onlyNew ? 'Chưa có sản lượng sản phẩm mới trong tháng này.' : 'Chưa có sản lượng trong tháng này.') + '</td></tr>';
                return;
            }
            body.innerHTML = '';
            list.forEach(function (row) {
                var tr = document.createElement('tr');
                tr.innerHTML = '<td>' + esc(row.product_name) + '</td><td>' + num2(row.qty) + '</td>';
                body.appendChild(tr);
            });
        });
    }

    document.getElementById('pyInfoOutputBtn').addEventListener('click', function () { openProductListModal(false); });
    document.getElementById('pyInfoNewProductQty').addEventListener('click', function () { openProductListModal(true); });
    document.getElementById('pyProductListCloseBtn').addEventListener('click', function () {
        document.getElementById('pyProductListModal').classList.remove('show');
    });
    document.getElementById('pyProductListModal').addEventListener('click', function (ev) {
        if (ev.target === document.getElementById('pyProductListModal')) document.getElementById('pyProductListModal').classList.remove('show');
    });

    /* ============================================================
     *  Điều chỉnh sản lượng tháng (cộng/trừ tạm)
     * ============================================================ */
    var adjustEditingId = 0;

    function resetAdjustForm() {
        adjustEditingId = 0;
        document.getElementById('pyAdjustAmount').value = '';
        document.getElementById('pyAdjustNote').value = '';
        document.getElementById('pyAdjustAddBtn').textContent = 'Thêm';
    }

    function renderAdjustList(list) {
        var ul = document.getElementById('pyAdjustList');
        ul.innerHTML = '';
        if (!list.length) {
            ul.innerHTML = '<li class="py-adjust-empty">Chưa có điều chỉnh nào.</li>';
            return;
        }
        list.forEach(function (a) {
            var amt = Number(a.amount);
            var sign = amt >= 0 ? '+' : '';
            var li = document.createElement('li');
            li.innerHTML = '<span class="py-adjust-amt' + (amt < 0 ? ' neg' : '') + '">' + sign + num2(amt) + '</span>'
                + '<span class="py-adjust-note">' + esc(a.note || '') + '</span>'
                + (CFG.readOnly ? '' :
                    '<button type="button" class="py-adjust-edit" title="Sửa"><i class="fa-solid fa-pen"></i></button>'
                    + '<button type="button" class="py-adjust-del" title="Xóa"><i class="fa-solid fa-trash"></i></button>');
            if (!CFG.readOnly) {
                li.querySelector('.py-adjust-edit').addEventListener('click', function () {
                    adjustEditingId = a.id;
                    document.getElementById('pyAdjustAmount').value = num2(a.amount);
                    document.getElementById('pyAdjustNote').value = a.note || '';
                    document.getElementById('pyAdjustAddBtn').textContent = 'Cập nhật';
                });
                li.querySelector('.py-adjust-del').addEventListener('click', function () {
                    if (!confirm('Xóa điều chỉnh này?')) return;
                    deleteAdjustment(a.id, state.year, state.month).then(function (res) {
                        renderAdjustList((res && res.data) || []);
                        if (adjustEditingId === a.id) resetAdjustForm();
                        refreshInfoModal();
                        loadLive();
                    });
                });
            }
            ul.appendChild(li);
        });
    }

    function refreshAdjustModal() {
        document.getElementById('pyAdjustMonthLabel').textContent = state.month + '/' + state.year;
        post('monthly_info', { year: state.year, month: state.month }).then(function (res) {
            if (!res || !res.success) return;
            var s = res.stats;
            document.getElementById('pyAdjustRaw').textContent = num2(s.output_qty_raw);
            document.getElementById('pyAdjustSum').textContent = (s.output_adjustment >= 0 ? '+' : '') + num2(s.output_adjustment);
            document.getElementById('pyAdjustFinal').textContent = num2(s.output_qty);
        });
        getAdjustments(state.year, state.month).then(function (res) {
            renderAdjustList((res && res.data) || []);
        });
    }

    document.getElementById('pyInfoAdjustBtn').addEventListener('click', function () {
        resetAdjustForm();
        refreshAdjustModal();
        document.getElementById('pyAdjustModal').classList.add('show');
    });
    document.getElementById('pyAdjustCloseBtn').addEventListener('click', function () {
        document.getElementById('pyAdjustModal').classList.remove('show');
    });
    document.getElementById('pyAdjustModal').addEventListener('click', function (ev) {
        if (ev.target === document.getElementById('pyAdjustModal')) document.getElementById('pyAdjustModal').classList.remove('show');
    });
    document.getElementById('pyAdjustAddBtn').addEventListener('click', function () {
        var amount = numParse(document.getElementById('pyAdjustAmount').value);
        var note = document.getElementById('pyAdjustNote').value;
        if (!amount) {
            alert('Nhập số lượng cộng/trừ khác 0 (số âm để trừ).');
            return;
        }
        saveAdjustment(adjustEditingId, state.year, state.month, amount, note).then(function (res) {
            if (!res || !res.success) { alert((res && res.message) || 'Không thể lưu.'); return; }
            resetAdjustForm();
            renderAdjustList(res.data || []);
            refreshAdjustModal();
            refreshInfoModal();
            loadLive();
        });
    });

    /* ============================================================
     *  Lưu tháng
     * ============================================================ */
    /** Hỏi trước khi ghi đè tháng đã lưu: nói rõ ai đổi thực lãnh. saved: bản đang lưu · live: số máy chủ vừa tính, đúng cái sẽ được lưu. */
    function overwriteText(y, m, saved, live) {
        var old = {}, lines = [], now = new Date();
        saved.forEach(function (e) { old[e.employee_id] = Math.round(Number(e.net_pay)); });
        live.forEach(function (e) {
            if (!e.supported || old[e.employee_id] === Math.round(e.net_pay)) return;
            lines.push('- ' + e.full_name + ': ' + (old[e.employee_id] === undefined ? 'chưa có trong bản đã lưu' : money(old[e.employee_id])) + ' → ' + money(e.net_pay));
        });
        return 'Bảng lương tháng ' + m + '/' + y + ' đã được lưu trước đó. Ghi đè?\n\n'
            + (lines.length ? 'Thực lãnh sẽ đổi:\n' + lines.join('\n') : 'Thực lãnh của mọi người giống bản đã lưu.')
            + (lines.length && y * 12 + m < now.getFullYear() * 12 + now.getMonth() + 1 ? '\n\nTháng này đã qua, số mới tính theo chấm công và cài đặt bây giờ.' : '');
    }

    var pyBtnSaveEl = document.getElementById('pyBtnSave');
    if (pyBtnSaveEl) {
        pyBtnSaveEl.addEventListener('click', function () {
            var y = state.year, m = state.month;
            Promise.all([getSaved(y, m), getMonth(y, m, state.overrides)]).then(function (got) {
                var old = got[0], live = got[1];
                if (!old || !old.success || !live || !live.success) { alert('Chưa so được với bản đã lưu, thử lại.'); return; }
                if (old.summary && !confirm(overwriteText(y, m, old.employees || [], live.employees || []))) return;
                saveMonth(y, m, state.overrides).then(function (r) {
                    if (!r || !r.success) { alert('Lưu thất bại.'); return; }
                    var msg = 'Đã lưu ' + r.saved + ' nhân viên.';
                    if (r.skipped && r.skipped.length) {
                        msg += '\nBỏ qua (chưa cấu hình lương): ' + r.skipped.map(function (s) { return s.full_name; }).join(', ');
                    }
                    alert(msg);
                    loadLive();
                });
            });
        });
    }

    /* ============================================================
     *  Lịch sử lương
     * ============================================================ */
    document.getElementById('pyBtnHistory').addEventListener('click', function () {
        document.getElementById('pyHistoryModal').classList.add('show');
    });
    document.getElementById('pyHistoryCloseBtn').addEventListener('click', function () {
        document.getElementById('pyHistoryModal').classList.remove('show');
    });
    document.getElementById('pyHistoryModal').addEventListener('click', function (ev) {
        if (ev.target === document.getElementById('pyHistoryModal')) document.getElementById('pyHistoryModal').classList.remove('show');
    });
    document.getElementById('pyHistoryViewBtn').addEventListener('click', function () {
        var m = parseInt(document.getElementById('pyHistMonth').value, 10);
        var y = parseInt(document.getElementById('pyHistYear').value, 10);
        loadHistory(y, m);
    });
    document.getElementById('pyBtnLiveMode').addEventListener('click', function () {
        state.overrides = {};
        loadLive();
    });

    /* ============================================================
     *  Cài đặt
     * ============================================================ */
    document.getElementById('pyBtnSettings').addEventListener('click', function () {
        document.getElementById('pySettingsModal').classList.add('show');
    });
    document.getElementById('pySettingsCloseBtn').addEventListener('click', function () {
        document.getElementById('pySettingsModal').classList.remove('show');
    });
    document.getElementById('pySettingsModal').addEventListener('click', function (ev) {
        if (ev.target === document.getElementById('pySettingsModal')) document.getElementById('pySettingsModal').classList.remove('show');
    });
    function saveSettingInput(input) {
        var tr = input.closest('tr');
        var type = tr.getAttribute('data-type');
        var value = type === 'currency' ? moneyInputParse(input.value) : type === 'text' ? input.value.trim() : numParse(input.value);
        if (value !== value || value < 0 || (type === 'percent' && value > 100)) {
            return Promise.resolve({ success: false, message: tr.cells[0].textContent.trim() + ': ' + (type === 'percent' ? 'nhập số từ 0 đến 100, ví dụ 21,5.' : 'nhập số, ví dụ 2.500.') });
        }
        return saveSetting(tr.getAttribute('data-key'), String(value)).then(function (res) {
            if (res && res.success) input.value = settingText(value);
            return res;
        });
    }
    /** Chữ trong ô Cài đặt, viết như lúc mở trang. */
    function settingText(v) { return typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 4 }) : v; }

    document.querySelectorAll('#pySettingsTable input.py-settings-input').forEach(function (input) {
        input.addEventListener('change', function () {
            saveSettingInput(input).then(function (res) {
                if (res && res.success) loadLive();
                else alert((res && res.message) || 'Không thể lưu cài đặt.');
            });
        });
    });

    document.getElementById('pySettingsApplyBtn').addEventListener('click', function (ev) {
        var btn = ev.currentTarget;
        btn.disabled = true;
        var inputs = document.querySelectorAll('#pySettingsTable input.py-settings-input');
        Promise.all([].map.call(inputs, saveSettingInput)).then(function (results) {
            btn.disabled = false;
            var failed = results.filter(function (r) { return !r || !r.success; });
            if (failed.length) {
                alert('Có ' + failed.length + ' cài đặt không lưu được.' + failed.map(function (r) { return r && r.message ? '\n- ' + r.message : ''; }).join(''));
            } else {
                loadLive();
                alert('Đã áp dụng cài đặt vào bảng lương.');
            }
        });
    });

    /* ============================================================
     *  Phụ cấp chức vụ theo nhân viên (trong Cài đặt)
     * ============================================================ */
    function renderPosAllowList(list) {
        var ul = document.getElementById('pyPosAllowList');
        ul.innerHTML = '';
        if (!list || !list.length) {
            ul.innerHTML = '<li class="py-posallow-empty">Chưa thiết lập phụ cấp chức vụ cho nhân viên nào.</li>';
            return;
        }
        list.forEach(function (pa) {
            var li = document.createElement('li');
            li.setAttribute('data-emp', pa.employee_id);
            li.innerHTML = esc(pa.full_name) + ': <b>' + money(pa.position_allowance) + '</b>';
            ul.appendChild(li);
        });
    }

    document.getElementById('pyPosAllowSaveBtn').addEventListener('click', function () {
        var input = document.getElementById('pyPosAllowValue');
        if (!/\d/.test(input.value)) { alert('Nhập số tiền phụ cấp, 0 là bỏ phụ cấp.'); return; }
        var value = moneyInputParse(input.value);
        saveAllowance(document.getElementById('pyPosAllowEmp').value, value).then(function (res) {
            if (res && res.success) {
                input.value = moneyInputFormat(value);
                loadLive();
            } else {
                alert((res && res.message) || 'Không thể lưu.');
            }
        });
    });

    /* ============================================================
     *  "Chỉ xem" — khóa các điều khiển ghi/sửa tĩnh (render 1 lần từ PHP)
     * ============================================================ */
    function applyReadOnlyLockdown() {
        if (!CFG.readOnly) return;
        document.querySelectorAll('#pySettingsTable input.py-settings-input').forEach(function (el) { el.disabled = true; });
        var applyBtn = document.getElementById('pySettingsApplyBtn'); if (applyBtn) applyBtn.style.display = 'none';

        var posEmp = document.getElementById('pyPosAllowEmp'); if (posEmp) posEmp.disabled = true;
        var posVal = document.getElementById('pyPosAllowValue'); if (posVal) posVal.disabled = true;
        var posBtn = document.getElementById('pyPosAllowSaveBtn'); if (posBtn) posBtn.style.display = 'none';

        var adjAmt = document.getElementById('pyAdjustAmount'); if (adjAmt) adjAmt.disabled = true;
        var adjNote = document.getElementById('pyAdjustNote'); if (adjNote) adjNote.disabled = true;
        var adjBtn = document.getElementById('pyAdjustAddBtn'); if (adjBtn) adjBtn.style.display = 'none';
    }
    applyReadOnlyLockdown();

    /* ============================================================
     *  Khởi động
     * ============================================================ */
    loadLive();

    /* ============================================================
     *  Cho bản điện thoại (payslip_mobile.js): đúng những lệnh ở trên, hỏng thì Promise báo lỗi kèm câu của máy chủ
     * ============================================================ */
    function must(asked, msg) {
        return asked.then(function (res) {
            if (res && res.success) return res;
            throw new Error((res && res.message) || msg);
        });
    }
    /** Lệnh gửi: máy chủ hỏi lại (need_account, need_confirm) là câu trả lời bình thường, không phải lỗi. */
    function mustSend(asked) {
        return asked.then(function (res) {
            if (res && (res.success || res.need_account || res.need_confirm)) return res;
            throw new Error((res && res.message) || 'Gửi thất bại.');
        });
    }
    var list = function (res) { return res.data || []; };
    window.PS_CORE = {
        month: function (y, m) {                                    // { summary, employees }: tính theo chấm công, cài đặt bây giờ và số nhập tay ĐÃ LƯU
            var asked = first && first.year === y && first.month === m ? first.asked : getMonth(y, m);
            first = {};
            return must(asked, 'Chưa tải được bảng lương.');
        },
        check: function (y, m, overrides) { return must(getMonth(y, m, overrides), 'Chưa tính được lương.'); },      // như month, thêm số vừa nhập chưa lưu
        saved: function (y, m) { return must(getSaved(y, m), 'Chưa tải được bản đã lưu.'); },                         // { summary, employees }, chưa lưu thì summary là null
        months: function () { return must(post('saved_months'), 'Chưa tải được các tháng đã lưu.').then(list); },     // [{ year, month, saved_at, people, net_total }]
        save: function (y, m, overrides) { return must(saveMonth(y, m, overrides), 'Lưu thất bại.'); },               // { saved, skipped }
        adjustments: function (y, m) { return must(getAdjustments(y, m), 'Chưa tải được các lần điều chỉnh.').then(list); },
        saveAdjustment: function (id, y, m, amount, note) { return must(saveAdjustment(id, y, m, amount, note), 'Không thể lưu.').then(list); },      // id = 0: thêm
        deleteAdjustment: function (id, y, m) { return must(deleteAdjustment(id, y, m), 'Không thể xóa.').then(list); },
        products: function (y, m, onlyNew) { return must(getProducts(y, m, onlyNew), 'Chưa tải được sản lượng.').then(list); },
        status: function (y, m) { return must(getWebStatus(y, m), 'Chưa tải được tình trạng gửi.'); },                // { accounts, employees }
        send: function (empId, y, m, userId, confirmed) { return mustSend(sendWeb(empId, y, m, userId, confirmed)); },
        mail: function (empId, y, m, confirmed) { return mustSend(sendMail(empId, y, m, confirmed)); },
        recall: function (empId, y, m) { return must(recallSent(empId, y, m), 'Thu hồi thất bại.'); },
        saveSetting: function (key, value) {                        // value đã đọc thành số; ô ở khung Cài đặt của máy tính đổi theo
            return must(saveSetting(key, String(value)), 'Không thể lưu cài đặt.').then(function () {
                var input = document.querySelector('#pySettingsTable tr[data-key="' + key + '"] input');
                if (input) input.value = settingText(value);
            });
        },
        allowances: function () { return must(post('list_position_allowances'), 'Chưa tải được phụ cấp chức vụ.').then(list); },     // [{ employee_id, full_name, position_allowance }], chỉ người đang có
        saveAllowance: function (empId, value) { return must(saveAllowance(empId, value), 'Không thể lưu.').then(list); },
        reload: function () { return state.historyMode ? loadHistory(state.year, state.month) : loadLive(); }           // vẽ lại bảng máy tính theo số liệu mới
    };
})();
