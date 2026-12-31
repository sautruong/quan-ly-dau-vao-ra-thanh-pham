/* Phân tích danh mục sản phẩm — phần TÍNH TOÁN (không đụng DOM, chạy thử được bằng Node).
   Ngày được giữ dạng "số ngày từ 1970-01-01" (UTC) để cộng trừ không dính múi giờ. */
(function (root) {
    'use strict';

    var GAP_DAYS = 31;   // hai lần xuất cách nhau hơn chừng này ngày = khoảng trống dữ liệu
    var ACROSS = { week: 12, month: 12, quarter: 6, half: 4 };   // số kỳ trên biểu đồ "Qua các kỳ"

    function mk(y, m, d) { return Math.round(Date.UTC(y, m, d) / 864e5); }   // m: 0-11, tràn tháng tự nhảy năm
    function parts(n) { var t = new Date(n * 864e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), w: (t.getUTCDay() + 6) % 7 }; }
    function parse(iso) { var a = iso.split('-'); return mk(+a[0], a[1] - 1, +a[2]); }
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    function dm(n) { var p = parts(n); return p2(p.d) + '/' + p2(p.m + 1); }
    function dmy(n) { return dm(n) + '/' + parts(n).y; }

    /** Kỳ chứa ngày n. Tuần tính từ thứ Hai. */
    function period(gran, n) {
        var p = parts(n), from, to, label, short;
        if (gran === 'day') {
            from = to = n; label = dmy(n); short = dm(n);
        } else if (gran === 'week') {
            from = n - p.w; to = from + 6; label = 'Tuần ' + dm(from) + ' – ' + dmy(to); short = dm(from);
        } else if (gran === 'month') {
            from = mk(p.y, p.m, 1); to = mk(p.y, p.m + 1, 1) - 1;
            label = 'Tháng ' + (p.m + 1) + '/' + p.y; short = 'T' + (p.m + 1) + '/' + p2(p.y % 100);
        } else {
            var size = gran === 'quarter' ? 3 : 6, i = Math.floor(p.m / size);
            from = mk(p.y, i * size, 1); to = mk(p.y, (i + 1) * size, 1) - 1;
            label = gran === 'quarter' ? 'Quý ' + (i + 1) + '/' + p.y : 'Nửa ' + (i ? 'cuối' : 'đầu') + ' năm ' + p.y;
            short = gran === 'quarter' ? 'Q' + (i + 1) + '/' + p2(p.y % 100) : (i ? 'Cuối ' : 'Đầu ') + p.y;
        }
        return { gran: gran, from: from, to: to, label: label, short: short };
    }

    /** Các khoảng ngày liên tục CÓ dữ liệu; khoảng cuối kéo tới hôm nay nếu còn nối tiếp. */
    function blocks(rows, today) {
        var out = [];
        rows.forEach(function (r) {
            var last = out[out.length - 1];
            if (last && r[0] - last.to <= GAP_DAYS) last.to = Math.max(last.to, r[0]);
            else out.push({ from: r[0], to: r[0] });
        });
        var end = out[out.length - 1];
        if (end && today > end.to && today - end.to <= GAP_DAYS) end.to = today;
        return out;
    }
    function touches(bl, a, b) { return bl.some(function (x) { return x.from <= b && x.to >= a; }); }
    /** Khoảng [a,b] có dữ liệu trọn vẹn không (cho phép hụt ở hai đầu 1/4 kỳ, tối đa 7 ngày). */
    function covers(bl, a, b) {
        var tol = Math.min(7, Math.floor((b - a + 1) / 4));
        return bl.some(function (x) { return x.from <= a + tol && x.to >= b - tol; });
    }

    /** Danh sách kỳ có dữ liệu, mới nhất trước. */
    function periods(gran, bl, today) {
        if (!bl.length) return [];
        var out = [], p = period(gran, Math.min(today, bl[bl.length - 1].to));
        while (p.to >= bl[0].from) {
            if (touches(bl, p.from, p.to)) out.push(p);
            p = period(gran, p.from - 1);
        }
        return out;
    }

    /** Kỳ liền trước để so sánh. Kỳ đang chạy thì chỉ so cùng số ngày đã qua. */
    function compare(p, bl, today) {
        var q = period(p.gran, p.from - 1), running = today < p.to;
        var r = { from: q.from, to: q.to, label: q.label, partial: running };
        if (running) r.to = Math.min(q.to, q.from + (today - p.from));
        r.ok = covers(bl, r.from, r.to) && covers(bl, p.from, Math.min(p.to, today));
        return r;
    }

    /** Cộng dồn các dòng trong [a,b]. catOf(pid) trả 0 với hàng không thuộc danh mục nào. */
    function sum(D, a, b, cat) {
        var s = { amount: 0, qty: 0, cats: {}, cus: {}, prod: {}, matrix: {}, buyers: {}, catBuyers: {}, other: 0 };
        D.rows.forEach(function (r) {
            if (r[0] < a || r[0] > b) return;
            var c = D.catOf(r[2]);
            if (!c) { s.other += r[4]; return; }
            if (cat && c !== cat) return;
            var k = D.cusOf(r[1]);
            s.qty += r[3]; s.amount += r[4];
            add(s.cats, c, r); add(s.cus, k, r); add(s.prod, r[2], r); add(s.matrix, k + '|' + c, r);
            s.buyers[r[1]] = true; s.catBuyers[r[1] + '|' + c] = true;
        });
        return s;
    }
    function add(map, key, r) {
        var o = map[key] || (map[key] = { qty: 0, amount: 0 });
        o.qty += r[3]; o.amount += r[4];
    }

    /** Các mốc trên trục ngang của biểu đồ đường. */
    function buckets(p, mode, bl, today) {
        var out = [], q, i, inner, n;
        if (mode === 'across') {
            for (q = p, i = 0; i < ACROSS[p.gran]; i++) { out.unshift(q); q = period(p.gran, q.from - 1); }
            while (out.length > 1 && !touches(bl, out[0].from, out[0].to)) out.shift();
        } else {
            inner = p.gran === 'half' ? 'month' : p.gran === 'quarter' ? 'week' : 'day';
            for (n = p.from; n <= p.to; n = q.to + 1) {
                q = period(inner, n);
                // Tuần vắt qua đầu/cuối quý: cắt theo quý để tổng các mốc đúng bằng tổng kỳ.
                out.push({ gran: inner, from: Math.max(q.from, p.from), to: Math.min(q.to, p.to), label: q.label, short: inner === 'week' ? dm(Math.max(q.from, p.from)) : q.short,
                    cut: q.from < p.from || q.to > p.to });
            }
        }
        out.forEach(function (b) {
            b.has = b.from <= today && touches(bl, b.from, b.to);
            b.full = b.has && !b.cut && b.to < today && covers(bl, b.from, b.to);
            b.running = b.from <= today && b.to >= today;
        });
        return out;
    }

    /** Giá trị theo mốc của từng nhóm: { id: [số | null] }; null = không có dữ liệu. */
    function series(D, bs, ids, metric) {
        var col = metric === 'qty' ? 3 : 4, out = {};
        ids.concat([0]).forEach(function (id) { out[id] = bs.map(function (b) { return b.has ? 0 : null; }); });
        D.rows.forEach(function (r) {
            var c = D.catOf(r[2]);
            if (!c || !out[c]) return;
            for (var i = 0; i < bs.length; i++) {
                if (r[0] >= bs[i].from && r[0] <= bs[i].to) { out[c][i] += r[col]; out[0][i] += r[col]; break; }
            }
        });
        return out;   // khóa 0 = tổng các nhóm đang xem
    }

    /** Cao nhất + trung bình. Trung bình bỏ mốc đang chạy dở / thiếu dữ liệu để không bị kéo thấp. */
    function stats(vals, bs) {
        var max = -1, sumV = 0, n = 0;
        vals.forEach(function (v, i) {
            if (v === null) return;
            if (v > 0 && (max < 0 || v > vals[max])) max = i;
            if (bs[i].full) { sumV += v; n++; }
        });
        return { maxIdx: max, max: max < 0 ? null : vals[max], avg: n ? sumV / n : null, n: n };
    }

    /** Số sản phẩm ít nhất gộp lại đủ 80% giá trị của nhóm. */
    function pareto(D, prod, cat) {
        var v = Object.keys(prod).filter(function (id) { return D.catOf(id) === cat; })
            .map(function (id) { return prod[id].amount; }).sort(function (a, b) { return b - a; });
        var total = v.reduce(function (a, b) { return a + b; }, 0), run = 0, n = 0;
        while (n < v.length && run < total * 0.8) run += v[n++];
        return { sold: v.length, core: n };
    }

    function change(cur, prev) { return prev > 0 ? cur / prev - 1 : null; }

    function prepare(data) {
        var D = { rows: data.rows, categories: data.categories, products: data.products, customers: data.customers, today: parse(data.today) };
        var known = {};
        data.categories.forEach(function (c) { known[c.id] = true; });
        D.catOf = function (pid) { var p = data.products[pid]; return p && known[p[1]] ? p[1] : 0; };
        // Khách không có màu nhận diện (đen / trống) gộp chung khóa 0 = "Khác".
        D.cusOf = function (cid) { var c = data.customers[cid]; return c && c[1] ? +cid : 0; };
        D.blocks = blocks(data.rows, D.today);
        return D;
    }

    root.CTA_CALC = {
        prepare: prepare, period: period, periods: periods, compare: compare, sum: sum, buckets: buckets,
        series: series, stats: stats, pareto: pareto, change: change, blocks: blocks, covers: covers, parse: parse, dm: dm, dmy: dmy
    };
})(typeof window !== 'undefined' ? window : globalThis);
