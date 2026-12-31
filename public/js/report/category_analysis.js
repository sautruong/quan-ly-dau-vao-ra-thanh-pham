/* Phân tích danh mục sản phẩm — phần HIỂN THỊ. Phép tính nằm ở category_analysis_calc.js. */
(function () {
    'use strict';

    var K = window.CTA_CALC, page = document.getElementById('cta-page');
    if (!K || !page || !window.CTA_DATA) return;

    var D = K.prepare(window.CTA_DATA);
    var S = { gran: 'month', metric: 'amount', cat: 0, idx: 0, mode: '' };   // mode rỗng = tự chọn theo mốc
    var charts = {};
    var GRAN = { week: 'tuần', month: 'tháng', quarter: 'quý', half: 'nửa năm', day: 'ngày' };

    /* ---------------- Tiện ích ---------------- */
    function $(id) { return document.getElementById(id); }
    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined && text !== null) e.textContent = text;
        return e;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
    function css(name) { return getComputedStyle(page).getPropertyValue(name).trim(); }
    function num(v, dec) { return Number(v).toLocaleString('vi-VN', { maximumFractionDigits: dec || 0 }); }
    function money(v) {
        var a = Math.abs(v);
        if (a >= 1e9) return num(v / 1e9, 2) + ' tỷ';
        if (a >= 1e6) return num(v / 1e6, a >= 1e8 ? 0 : 1) + ' tr';
        if (a >= 1e5) return num(v / 1e6, 2) + ' tr';
        return num(v) + ' đ';
    }
    function fmt(v) { return S.metric === 'amount' ? money(v) : num(v); }
    function pct(v) { if (v > 0 && v < 0.0005) return '<0,1%'; return num(v * 100, Math.abs(v) < 0.1 ? 1 : 0) + '%'; }
    function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + pct(Math.abs(v)); }
    function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

    function catColor(id) {
        for (var i = 0; i < D.categories.length; i++) if (D.categories[i].id === id) return i < 8 ? css('--cta-c' + (i + 1)) : css('--cta-other');
        return css('--cta-other');
    }
    function catName(id) { var c = D.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; }
    function cusColor(k) { return k ? D.customers[k][1] : css('--cta-other'); }
    function cusName(k) { return k ? D.customers[k][0] : 'Khác'; }
    function dot(color) { var d = el('i', 'cta-dot'); d.style.background = color; return d; }
    function delta(v, cls) {
        if (v === null) return el('span', '', '—');
        return el('span', v > 0.0005 ? 'cta-up' : v < -0.0005 ? 'cta-down' : '', (v > 0.0005 ? '▲ ' : v < -0.0005 ? '▼ ' : '') + pct(Math.abs(v)));
    }

    /* ---------------- Ô số ---------------- */
    function renderTiles(p, cur, prev, cmp) {
        var box = clear($('cta-tiles'));
        function tile(label, value, sub) {
            var t = el('div', 'cta-tile');
            t.appendChild(el('span', '', label)); t.appendChild(el('b', '', value));
            var s = el('small'); (Array.isArray(sub) ? sub : [sub]).forEach(function (x) { s.append(x); });
            t.appendChild(s); box.appendChild(t);
        }
        function vs(a, b) {
            if (!cmp.ok) return 'Kỳ trước chưa đủ dữ liệu để so';
            return [delta(K.change(a, b)), ' so với ' + (cmp.partial ? 'cùng số ngày của ' : '') + cmp.label.charAt(0).toLowerCase() + cmp.label.slice(1)];
        }
        tile('Tổng giá trị xuất', money(cur.amount), vs(cur.amount, prev.amount));
        tile('Tổng số lượng xuất', num(cur.qty), vs(cur.qty, prev.qty));
        var nb = Object.keys(cur.buyers).length;
        tile('Khách mua', num(nb), cmp.ok ? 'Kỳ trước ' + Object.keys(prev.buyers).length + ' khách' : ' ');
        var map = S.cat ? cur.prod : cur.cats, best = null;
        Object.keys(map).forEach(function (id) { if (best === null || map[id][S.metric] > map[best][S.metric]) best = id; });
        if (best === null) tile(S.cat ? 'Sản phẩm cao nhất' : 'Nhóm cao nhất', '—', 'Không có hàng xuất');
        else tile(S.cat ? 'Sản phẩm cao nhất' : 'Nhóm cao nhất', S.cat ? D.products[best][0] : catName(+best),
            fmt(map[best][S.metric]) + (cur[S.metric] ? ', chiếm ' + pct(map[best][S.metric] / cur[S.metric]) : ''));
    }

    /* ---------------- Biểu đồ đường ---------------- */
    var crosshair = {
        id: 'ctaCrosshair',
        beforeDatasetsDraw: function (ch) {
            var a = ch.tooltip && ch.tooltip.getActiveElements();
            if (!a || !a.length) return;
            var x = a[0].element.x, c = ch.ctx;
            c.save(); c.strokeStyle = css('--cta-axis'); c.lineWidth = 1; c.beginPath();
            c.moveTo(x, ch.chartArea.top); c.lineTo(x, ch.chartArea.bottom); c.stroke(); c.restore();
        }
    };
    // Khi xem 1 nhóm: đường trung bình nét đứt + nhãn, và nhãn trên đỉnh cao nhất.
    var marks = {
        id: 'ctaMarks',
        beforeDatasetsDraw: function (ch) {
            var o = ch.$cta; if (!o || o.avg === null) return;
            var y = ch.scales.y.getPixelForValue(o.avg), c = ch.ctx;
            c.save(); c.strokeStyle = css('--cta-ink2'); c.lineWidth = 1.5; c.setLineDash([6, 4]);
            c.beginPath(); c.moveTo(ch.chartArea.left, y); c.lineTo(ch.chartArea.right, y); c.stroke(); c.restore();
        },
        afterDatasetsDraw: function (ch) {
            var o = ch.$cta; if (!o) return;
            var c = ch.ctx, area = ch.chartArea;
            c.save(); c.font = '600 12px system-ui, sans-serif';
            function tag(text, x, y, align) {
                var w = c.measureText(text).width + 10, left = align === 'right' ? x - w : x - w / 2;
                left = Math.max(area.left, Math.min(area.right - w, left));
                c.fillStyle = css('--cta-surface'); c.globalAlpha = 0.88; c.fillRect(left, y - 9, w, 18); c.globalAlpha = 1;
                c.fillStyle = css('--cta-ink'); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, left + 5, y);
            }
            if (o.avg !== null) tag('Trung bình ' + fmt(o.avg), area.right, ch.scales.y.getPixelForValue(o.avg) + 12, 'right');
            if (o.maxIdx >= 0) {
                var pt = ch.getDatasetMeta(0).data[o.maxIdx];
                if (pt) tag('Cao nhất ' + fmt(o.max), pt.x, pt.y - 18, 'center');
            }
            c.restore();
        }
    };

    function renderLine(p) {
        var mode = S.mode || (S.gran === 'week' || S.gran === 'month' ? 'across' : 'inside');
        var bs = K.buckets(p, mode, D.blocks, D.today), unit = GRAN[bs[0].gran];
        var ids = S.cat ? [S.cat] : D.categories.map(function (c) { return c.id; });
        var data = K.series(D, bs, ids, S.metric), total = K.stats(data[0], bs), what = S.metric === 'amount' ? 'Giá trị' : 'Số lượng';
        setOn('cta-mode', mode);

        $('cta-line-title').textContent = what + ' xuất ' + (S.cat ? 'của ' + catName(S.cat) : 'theo nhóm') + ', từng ' + unit;
        var gaps = bs.some(function (b) { return !b.has && b.from <= D.today; });
        var part = bs.filter(function (b) { return b.has && !b.full && !b.cut && !b.running; }).map(function (b) { return b.short; });
        $('cta-line-sub').textContent = (mode === 'inside' ? p.label : bs.length + ' ' + GRAN[p.gran] + ' tới ' + p.label.charAt(0).toLowerCase() + p.label.slice(1))
            + (part.length ? '. ' + part.join(', ') + ' chỉ có dữ liệu một phần' : '') + (gaps ? '. Chỗ đường bị ngắt là thời gian chưa có dữ liệu' : '');

        var info = ids.map(function (id) { return { id: id, st: K.stats(data[id], bs), color: catColor(id) }; });
        var surface = css('--cta-surface');
        var sets = info.map(function (it) {
            var v = data[it.id];
            return {
                label: catName(it.id), data: v, borderColor: it.color, borderWidth: S.cat ? 2.5 : 2,
                cubicInterpolationMode: 'monotone', tension: 0.4, fill: 'origin', spanGaps: false,
                backgroundColor: function (c) {
                    var a = c.chart.chartArea; if (!a) return 'transparent';
                    var g = c.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom);
                    g.addColorStop(0, rgba(it.color, S.cat ? 0.38 : 0.2)); g.addColorStop(1, rgba(it.color, 0));
                    return g;
                },
                // Chấm ở đỉnh cao nhất; điểm đứng lẻ (hai bên trống) cũng phải có chấm, không thì không thấy gì.
                pointRadius: v.map(function (x, i) {
                    if (x === null) return 0;
                    if (i === it.st.maxIdx) return 5;
                    return (i === 0 || v[i - 1] === null) && (i === v.length - 1 || v[i + 1] === null) ? 4 : 0;
                }),
                pointBackgroundColor: it.color, pointBorderColor: surface, pointBorderWidth: 2, pointHoverRadius: 5
            };
        });

        if (charts.line) charts.line.destroy();
        var ink2 = css('--cta-ink2');
        charts.line = new Chart($('cta-line'), {
            type: 'line',
            data: { labels: bs.map(function (b) { return b.short; }), datasets: sets },
            options: {
                responsive: true, maintainAspectRatio: false, animation: false,
                interaction: { mode: 'index', intersect: false },
                layout: { padding: { top: S.cat ? 26 : 8, right: 6 } },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        usePointStyle: true, itemSort: function (a, b) { return b.parsed.y - a.parsed.y; },
                        callbacks: {
                            title: function (it) { var b = bs[it[0].dataIndex]; return b.label + (b.running ? ' (chưa hết ' + unit + ')' : part.indexOf(b.short) >= 0 ? ' (dữ liệu một phần)' : ''); },
                            label: function (it) { return ' ' + fmt(it.parsed.y) + '  ' + it.dataset.label; },
                            labelColor: function (it) { return { borderColor: it.dataset.borderColor, backgroundColor: it.dataset.borderColor, borderWidth: 3 }; },
                            labelPointStyle: function () { return { pointStyle: 'line', rotation: 0 }; },
                            footer: function (it) {
                                var i = it[0].dataIndex;
                                if (S.cat) return total.avg === null ? '' : 'Trung bình ' + fmt(total.avg);
                                return 'Tổng ' + fmt(data[0][i]);
                            }
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, border: { color: css('--cta-axis') }, ticks: { color: ink2, maxRotation: 0, autoSkipPadding: 12 } },
                    y: { beginAtZero: true, border: { display: false }, grid: { color: css('--cta-line') }, ticks: { color: ink2, maxTicksLimit: 6, callback: function (v) { return S.metric === 'amount' ? (v ? num(v / 1e6, 1) + ' tr' : '0') : num(v); } } }
                }
            },
            plugins: [crosshair, marks]
        });
        charts.line.$cta = S.cat ? info[0].st : null;
        if (S.cat) charts.line.draw();

        var lg = clear($('cta-line-legend'));
        function item(name, color, st) {
            var d = el('div'), h = el('strong');
            if (color) { var k = el('i'); k.style.background = color; h.appendChild(k); }
            h.append(name); d.appendChild(h);
            if (st.max === null) d.append('Không có hàng xuất');
            else {
                d.append('Cao nhất ', el('em', '', fmt(st.max)), ' (' + bs[st.maxIdx].short + ')', el('br'));
                d.append('Trung bình ', el('em', '', st.avg === null ? '—' : fmt(st.avg)), st.avg === null ? ' (chưa có ' + unit + ' nào trọn vẹn)' : '/' + unit);
            }
            lg.appendChild(d);
        }
        info.forEach(function (it) { item(catName(it.id), it.color, it.st); });
        if (!S.cat) item('Tổng các nhóm', '', total);
    }

    /* ---------------- Bánh xe ---------------- */
    var center = {
        id: 'ctaCenter',
        afterDraw: function (ch, args, o) {
            var a = ch.chartArea, x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2, c = ch.ctx;
            c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillStyle = css('--cta-ink'); c.font = '700 19px system-ui, sans-serif'; c.fillText(o.main, x, y - 7);
            c.fillStyle = css('--cta-ink2'); c.font = '12px system-ui, sans-serif'; c.fillText(o.sub, x, y + 13);
            c.restore();
        }
    };
    function donut(key, id, list, focus) {
        list = list.filter(function (x) { return x.v > 0; });
        var total = list.reduce(function (s, x) { return s + x.v; }, 0), lg = clear($(id + '-legend'));
        if (charts[key]) { charts[key].destroy(); charts[key] = null; }
        list.forEach(function (x) {
            var li = el('li', focus && x.id !== focus ? 'is-dim' : '');
            li.append(dot(x.color), el('span', '', x.name), el('b', '', fmt(x.v)), el('em', '', pct(x.v / total)));
            lg.appendChild(li);
        });
        if (!list.length) lg.appendChild(el('li', '', 'Không có hàng xuất trong kỳ này.'));
        charts[key] = new Chart($(id), {
            type: 'doughnut',
            data: {
                labels: list.map(function (x) { return x.name; }),
                datasets: [{
                    data: list.map(function (x) { return x.v; }),
                    backgroundColor: list.map(function (x) { return focus && x.id !== focus ? rgba(x.color, 0.28) : x.color; }),
                    borderColor: css('--cta-surface'), borderWidth: 2, hoverOffset: 5
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, animation: false, cutout: '66%', layout: { padding: 5 },
                plugins: { ctaCenter: { main: fmt(total), sub: S.metric === 'amount' ? 'giá trị' : 'số lượng' }, legend: { display: false }, tooltip: { callbacks: { label: function (it) { return ' ' + fmt(it.parsed) + ' (' + pct(it.parsed / total) + ')'; } } } }
            },
            plugins: [center]
        });
    }
    function cusList(map) {
        return Object.keys(map).map(function (k) { return { id: +k, name: cusName(+k), color: cusColor(+k), v: map[k][S.metric] }; })
            .sort(function (a, b) { return !a.id - !b.id || b.v - a.v; });   // "Khác" luôn đứng cuối
    }

    /* ---------------- Điểm cần chú ý (luôn tính theo giá trị) ---------------- */
    function renderNotes(cur, prev, cmp) {
        var out = [], cats = D.categories.filter(function (c) { return cur.cats[c.id] || (cmp.ok && prev.cats[c.id]); });
        function val(s, id) { return s.cats[id] ? s.cats[id].amount : 0; }

        if (cmp.ok) {
            var diffs = cats.map(function (c) { return { c: c, d: val(cur, c.id) - val(prev, c.id), r: K.change(val(cur, c.id), val(prev, c.id)) }; })
                .sort(function (a, b) { return b.d - a.d; });
            var up = diffs[0], down = diffs[diffs.length - 1];
            if (up && up.d > 0) out.push(['arrow-trend-up', up.c.name + ' tăng nhiều nhất: thêm ' + money(up.d) + (up.r === null ? ' (kỳ trước không bán)' : ' (' + signed(up.r) + ')') + '.']);
            if (down && down.d < 0) out.push(['arrow-trend-down', down.c.name + ' giảm nhiều nhất: bớt ' + money(-down.d) + ' (' + signed(down.r) + ').']);

            var lost = [];
            Object.keys(prev.matrix).forEach(function (key) {
                var a = key.split('|');
                if (+a[0] && prev.matrix[key].amount > 0 && !cur.matrix[key]) lost.push({ t: cusName(+a[0]) + ' không lấy ' + catName(+a[1]), v: prev.matrix[key].amount });
            });
            lost.sort(function (a, b) { return b.v - a.v; });
            // Khách ít khi lấy đều từng tuần nên mốc Tuần không nhắc, đỡ báo thừa.
            if (lost.length && S.gran !== 'week') out.push(['user-clock', lost.slice(0, 3).map(function (x) { return x.t + ' (kỳ trước ' + money(x.v) + ')'; }).join('; ') + (lost.length > 3 ? '; và ' + (lost.length - 3) + ' trường hợp khác' : '') + '. Nên hỏi lại khách.']);
        }

        var dep = [];
        cats.forEach(function (c) {
            var t = val(cur, c.id); if (!t) return;
            Object.keys(cur.cus).forEach(function (k) {
                var m = cur.matrix[k + '|' + c.id];
                if (+k && m && m.amount / t >= 0.6) dep.push({ s: m.amount / t, t: c.name + ' (' + cusName(+k) + ' chiếm ' + pct(m.amount / t) + ')' });
            });
        });
        dep.sort(function (a, b) { return b.s - a.s; });
        if (dep.length) out.push(['scale-unbalanced', 'Phụ thuộc một khách từ 60% trở lên: ' + dep.map(function (x) { return x.t; }).join(', ') + '.']);

        var conc = cats.map(function (c) { return { c: c, p: K.pareto(D, cur.prod, c.id) }; })
            .filter(function (x) { return x.p.sold >= 5 && x.p.core / x.p.sold <= 0.3; });
        if (conc.length) out.push(['bullseye', 'Dồn vào ít sản phẩm: ' + conc.map(function (x) { return x.c.name + ' có ' + x.p.core + '/' + x.p.sold + ' sản phẩm đã làm ra 80% giá trị'; }).join('; ') + '. Giữ đủ tồn các sản phẩm này trước.']);

        var ul = clear($('cta-notes'));
        out.forEach(function (n) { var li = el('li'), t = el('span', '', n[1]); li.append(el('i', 'fa-solid fa-' + n[0]), t); ul.appendChild(li); });
        if (!cmp.ok) { var li = el('li'); li.append(el('i', 'fa-solid fa-circle-info'), el('span', '', 'Kỳ trước chưa đủ dữ liệu nên chưa so được tăng giảm.')); ul.appendChild(li); }
        else if (!out.length) ul.appendChild(el('li', 'cta-empty', 'Không có gì bất thường.'));
    }

    /* ---------------- Bảng ---------------- */
    function row(cells, tag, cls) {
        var tr = el('tr', cls || '');
        cells.forEach(function (c) { var td = el(tag || 'td'); (Array.isArray(c) ? c : [c]).forEach(function (x) { td.append(x); }); tr.appendChild(td); });
        return tr;
    }
    function units(prod, cat) {
        var u = {};
        Object.keys(prod).forEach(function (id) { if (D.catOf(id) === cat && D.products[id][2]) u[D.products[id][2].toLowerCase()] = true; });
        return Object.keys(u).join(', ');
    }
    function renderEval(all, prevAll, cmp) {
        var t = clear($('cta-eval')), head = el('thead'), body = el('tbody');
        $('cta-eval-sub').textContent = cmp.ok ? 'So với ' + (cmp.partial ? 'cùng số ngày của ' : '') + cmp.label.charAt(0).toLowerCase() + cmp.label.slice(1) : 'Kỳ trước chưa đủ dữ liệu nên cột so sánh để trống';
        head.appendChild(row(['Nhóm', 'Giá trị', 'Tỷ trọng', 'So kỳ trước', 'Số lượng', 'So kỳ trước', 'Giá bình quân', 'So kỳ trước', 'Khách', 'SP bán', 'SP tạo 80%'], 'th'));
        var zero = { amount: 0, qty: 0 };
        D.categories.forEach(function (c) {
            var a = all.cats[c.id] || zero, b = prevAll.cats[c.id] || zero, buyers = {}, pa = K.pareto(D, all.prod, c.id);
            Object.keys(all.catBuyers).forEach(function (k) { var x = k.split('|'); if (+x[1] === c.id) buyers[x[0]] = true; });
            function d(x, y) { return delta(cmp.ok ? K.change(x, y) : null); }
            body.appendChild(row([
                [dot(catColor(c.id)), c.name], money(a.amount), all.amount ? pct(a.amount / all.amount) : '—', d(a.amount, b.amount),
                num(a.qty) + ' ' + units(all.prod, c.id), d(a.qty, b.qty),
                a.qty ? num(a.amount / a.qty) + ' đ' : '—', a.qty && b.qty ? d(a.amount / a.qty, b.amount / b.qty) : '—',
                num(Object.keys(buyers).length), num(pa.sold), num(pa.core)
            ], 'td', S.cat && S.cat !== c.id ? 'is-dim' : ''));
        });
        body.appendChild(row(['Tổng', money(all.amount), all.amount ? '100%' : '—', delta(cmp.ok ? K.change(all.amount, prevAll.amount) : null), num(all.qty),
            delta(cmp.ok ? K.change(all.qty, prevAll.qty) : null), '', '', num(Object.keys(all.buyers).length), num(Object.keys(all.prod).length), ''], 'td', 'is-total'));
        t.append(head, body);
    }
    function renderMatrix(all) {
        var t = clear($('cta-matrix')), head = el('thead'), body = el('tbody'), heat = css('--cta-heat');
        var list = cusList(all.cus), max = 0;
        Object.keys(all.matrix).forEach(function (k) { max = Math.max(max, all.matrix[k][S.metric]); });
        head.appendChild(row(['Khách'].concat(D.categories.map(function (c) { return c.name; }), ['Tổng']), 'th'));
        list.forEach(function (x) {
            var tr = row([[dot(x.color), x.name]]);
            D.categories.forEach(function (c) {
                var m = all.matrix[x.id + '|' + c.id], v = m ? m[S.metric] : 0, td = el('td', '', v ? fmt(v) : '—');
                if (v > 0) td.style.background = 'rgba(' + heat + ',' + (0.05 + 0.4 * v / max).toFixed(3) + ')';
                tr.appendChild(td);
            });
            tr.appendChild(el('td', '', fmt(x.v))); body.appendChild(tr);
        });
        if (!list.length) body.appendChild(row(['Không có hàng xuất']));
        t.append(head, body);
    }
    function renderTop(cur) {
        var box = clear($('cta-top')), m = S.metric;
        var list = Object.keys(cur.prod).map(function (id) { return { id: id, v: cur.prod[id][m] }; })
            .filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 10);
        list.forEach(function (x) {
            var li = el('li'), p = el('p'), bar = el('div', 'cta-bar'), i = el('i'), pr = D.products[x.id];
            p.append(el('span', '', pr[0]), el('b', '', m === 'qty' ? num(x.v) + ' ' + pr[2] : fmt(x.v)));
            i.style.width = (100 * x.v / list[0].v) + '%'; i.style.background = catColor(D.catOf(x.id));
            i.title = catName(D.catOf(x.id)) + ', chiếm ' + pct(x.v / cur[m]);
            bar.appendChild(i); li.append(p, bar); box.appendChild(li);
        });
        if (!list.length) box.appendChild(el('li', 'cta-empty', 'Không có hàng xuất trong kỳ này.'));
    }

    /* ---------------- Vẽ lại toàn trang ---------------- */
    function setOn(id, v) {
        $(id).querySelectorAll('button').forEach(function (b) {
            var on = b.getAttribute('data-v') === String(v);
            b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }
    var list = [];
    function fillPeriods(keepDay) {
        list = K.periods(S.gran, D.blocks, D.today);
        S.idx = 0;
        list.forEach(function (p, i) { if (keepDay >= p.from && keepDay <= p.to) S.idx = i; });
        var sel = clear($('cta-period'));
        list.forEach(function (p, i) { var o = el('option', '', p.label); o.value = i; sel.appendChild(o); });
    }
    function render() {
        var p = list[S.idx];
        if (!p) { clear($('cta-tiles')).appendChild(el('p', 'cta-empty', 'Chưa có dữ liệu xuất kho bán hàng.')); return; }
        setOn('cta-gran', S.gran); setOn('cta-metric', S.metric); setOn('cta-cats', S.cat);
        $('cta-period').value = S.idx;
        $('cta-prev').disabled = S.idx >= list.length - 1; $('cta-next').disabled = S.idx <= 0;

        var cmp = K.compare(p, D.blocks, D.today);
        var all = K.sum(D, p.from, p.to, 0), prevAll = K.sum(D, cmp.from, cmp.to, 0);
        var cur = S.cat ? K.sum(D, p.from, p.to, S.cat) : all, prev = S.cat ? K.sum(D, cmp.from, cmp.to, S.cat) : prevAll;
        page.querySelectorAll('[data-period]').forEach(function (n) { n.textContent = p.label; });
        page.querySelectorAll('[data-scope]').forEach(function (n) { n.textContent = (S.cat ? catName(S.cat) + ', ' : 'Tất cả nhóm, ') + p.label; });

        renderTiles(p, cur, prev, cmp);
        renderLine(p);
        donut('cat', 'cta-donut-cat', D.categories.map(function (c) { return { id: c.id, name: c.name, color: catColor(c.id), v: all.cats[c.id] ? all.cats[c.id][S.metric] : 0 }; }), S.cat);
        donut('cus', 'cta-donut-cus', cusList(cur.cus), 0);
        renderNotes(all, prevAll, cmp);
        renderEval(all, prevAll, cmp);
        renderMatrix(all);
        renderTop(cur);
        $('cta-foot').textContent = 'Nguồn: phiếu xuất kho bán hàng, chưa trừ hàng khách trả. Số lượng cộng chung các đơn vị gói, túi, chai, can. '
            + 'Khách có màu nhận diện đen hoặc chưa đặt màu được gộp vào "Khác". Trung bình chỉ tính các mốc đã trọn vẹn.'
            + (all.other > 0 ? ' Không gồm ' + money(all.other) + ' nguyên liệu, bao bì bán kèm vì không thuộc nhóm nào.' : '');
    }

    function onSeg(id, fn) { $(id).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { fn(b.getAttribute('data-v')); render(); } }); }
    var chips = $('cta-cats');
    [{ id: 0, name: 'Tất cả nhóm' }].concat(D.categories).forEach(function (c) {
        var b = el('button'); b.type = 'button'; b.setAttribute('data-v', c.id);
        if (c.id) { var d = el('i', 'cta-dot'); d.style.background = 'var(--cta-c' + (D.categories.indexOf(c) + 1) + ', var(--cta-other))'; b.appendChild(d); }
        b.append(c.name); chips.appendChild(b);
    });
    onSeg('cta-gran', function (v) { var p = list[S.idx]; S.gran = v; fillPeriods(p ? Math.min(p.to, D.today) : D.today); });
    onSeg('cta-metric', function (v) { S.metric = v; });
    onSeg('cta-cats', function (v) { S.cat = +v; });
    onSeg('cta-mode', function (v) { S.mode = v; });
    $('cta-period').addEventListener('change', function () { S.idx = +this.value; render(); });
    $('cta-prev').addEventListener('click', function () { if (S.idx < list.length - 1) { S.idx++; render(); } });
    $('cta-next').addEventListener('click', function () { if (S.idx > 0) { S.idx--; render(); } });
    // Nút Sáng/Tối trên header chỉ đổi class của body; biểu đồ vẽ bằng canvas nên phải vẽ lại.
    var dark = document.body.classList.contains('app-view-dark');
    new MutationObserver(function () {
        var d = document.body.classList.contains('app-view-dark');
        if (d !== dark) { dark = d; render(); }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    fillPeriods(D.today);
    render();
})();
