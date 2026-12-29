<?php
/**
 * production_output_log — NHẬT KÝ CHI TIẾT của view "Nhập sản lượng sản xuất"
 * (inventory_management/dashboard). User yêu cầu 15/12/2026: ghi lại hoạt động THÊM / SỬA / XOÁ
 * của trang — ai làm, lúc nào, làm gì, sản phẩm nào, số lượng trước → sau.
 *
 * Mỗi SẢN PHẨM bị đụng tới là 1 dòng nhật ký (một phiếu nhiều sản phẩm → nhiều dòng) để lọc/đọc gọn.
 *
 * action:
 *   create     — ghi mới
 *   overwrite  — "Ghi đè" số cũ của sản phẩm trong ngày (qty_before = tổng số cũ)
 *   edit       — sửa số lượng / diễn giải / giờ ghi của 1 dòng phiếu (chỉ ghi khi có gì đổi thật)
 *   delete     — xoá cả phiếu (nút xoá ở Lịch sử), mỗi sản phẩm trong phiếu 1 dòng
 *   remove_day — nút × trên thẻ sản phẩm: "xoá hẳn dữ liệu ngày đó" của sản phẩm
 *
 * QUY TẮC SỐNG CÒN: ghi nhật ký KHÔNG BAO GIỜ được làm hỏng thao tác chính (sản lượng, tồn kho, giá
 * vốn đã ghi xong mới tới đây). Vì vậy KHÔNG dùng db_query()/db_insert() của app — hàm đó khi lỗi SQL
 * sẽ in bảng lỗi rồi exit, làm vỡ phản hồi JSON của cả thao tác. Ở đây dùng thẳng mysqli, mọi lỗi
 * bị nuốt. Hệ quả: nhật ký chỉ bắt đầu từ lúc tính năng được bật — các thao tác trước đó không có.
 *
 * Prefix pol_*. Bảng tự tạo (CREATE TABLE IF NOT EXISTS) ở lần ghi/đọc đầu tiên.
 */

if (date_default_timezone_get() !== 'Asia/Ho_Chi_Minh') {
    date_default_timezone_set('Asia/Ho_Chi_Minh');
}

if (!function_exists('pol_ensure_table')) {

    /** Loại chứng từ mà view "Nhập sản lượng sản xuất" ghi ra (khoá cứng ở dashboardAction). */
    if (!defined('POL_TYPE')) {
        define('POL_TYPE', 'fg_receipt_production');
    }

    /* ---------------- tầng truy cập DB an toàn (nuốt mọi lỗi) ---------------- */

    function pol_exec($sql)
    {
        global $conn;
        if (!$conn) return false;
        try {
            return @mysqli_query($conn, $sql);
        } catch (\Throwable $e) {
            return false;
        }
    }

    /** Giá trị SQL: null → NULL, còn lại chuỗi đã escape. */
    function pol_q($v)
    {
        global $conn;
        if ($v === null) return 'NULL';
        return "'" . mysqli_real_escape_string($conn, (string) $v) . "'";
    }

    /** Mảng dòng (assoc) của 1 câu SELECT; lỗi → []. */
    function pol_rows($sql)
    {
        $out = [];
        try {
            $r = pol_exec($sql);
            if ($r instanceof mysqli_result) {
                while ($x = mysqli_fetch_assoc($r)) $out[] = $x;
                mysqli_free_result($r);
            }
        } catch (\Throwable $e) {
            return [];
        }
        return $out;
    }

    function pol_ensure_table()
    {
        static $done = false;
        if ($done) return;
        $done = true;
        pol_exec("CREATE TABLE IF NOT EXISTS production_output_log (
            id               INT(11) NOT NULL AUTO_INCREMENT,
            logged_at        DATETIME NOT NULL,
            user_id          INT(11) NOT NULL DEFAULT 0,
            user_name        VARCHAR(150) NOT NULL DEFAULT '',
            type_import      VARCHAR(40) NOT NULL DEFAULT 'fg_receipt_production',
            action           VARCHAR(16) NOT NULL,
            product_id       INT(11) NOT NULL DEFAULT 0,
            product_name     VARCHAR(255) NOT NULL DEFAULT '',
            qty_before       DECIMAL(14,2) DEFAULT NULL,
            qty_after        DECIMAL(14,2) DEFAULT NULL,
            note_before      TEXT DEFAULT NULL,
            note_after       TEXT DEFAULT NULL,
            record_at        DATETIME DEFAULT NULL,
            record_at_before DATETIME DEFAULT NULL,
            detail           VARCHAR(255) DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_type_id (type_import, id),
            KEY idx_logged (logged_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    }

    /** [id, tên hiển thị] của người đang thao tác. */
    function pol_actor()
    {
        $u    = function_exists('permission_current_user') ? permission_current_user() : null;
        $id   = (int) ($u['id'] ?? 0);
        $name = trim((string) ($u['fullname'] ?? ''));
        if ($name === '') $name = trim((string) ($u['username'] ?? ''));
        return [$id, $name];
    }

    /* ---------------- GHI ---------------- */

    /**
     * Ghi 1 dòng nhật ký. Khoá của $r: type_import, action, product_id, product_name, qty_before, qty_after,
     * note_before, note_after, record_at, record_at_before, detail (thiếu = NULL / mặc định).
     */
    function pol_log(array $r)
    {
        try {
            // Phạm vi hiện tại: CHỈ view "Nhập sản lượng sản xuất". Các màn nhập kho khác dùng chung
            // record_stock/edit_batch_stock/delete_batch_stock nhưng chưa có màn xem nhật ký nên không ghi.
            // Muốn mở rộng: bỏ dòng chặn này và thêm bộ lọc loại ở pol_list.
            if ((string) ($r['type_import'] ?? POL_TYPE) !== POL_TYPE) return;
            pol_ensure_table();
            list($uid, $uname) = pol_actor();

            $pid   = (int) ($r['product_id'] ?? 0);
            $pname = trim((string) ($r['product_name'] ?? ''));
            if ($pname === '' && $pid > 0) {
                $row = pol_rows("SELECT product_name FROM products WHERE id = {$pid} LIMIT 1");
                $pname = $row ? (string) $row[0]['product_name'] : '';
            }
            $get = function ($k) use ($r) { return array_key_exists($k, $r) ? $r[$k] : null; };
            $note = function ($v) { $v = $v === null ? null : trim((string) $v); return ($v === '') ? null : $v; };

            pol_exec(
                "INSERT INTO production_output_log
                    (logged_at, user_id, user_name, type_import, action, product_id, product_name,
                     qty_before, qty_after, note_before, note_after, record_at, record_at_before, detail)
                 VALUES (" . implode(', ', [
                    pol_q(date('Y-m-d H:i:s')), (int) $uid, pol_q($uname),
                    pol_q($r['type_import'] ?? POL_TYPE), pol_q($r['action'] ?? ''), $pid, pol_q($pname),
                    pol_q($get('qty_before')), pol_q($get('qty_after')),
                    pol_q($note($get('note_before'))), pol_q($note($get('note_after'))),
                    pol_q($get('record_at')), pol_q($get('record_at_before')), pol_q($get('detail')),
                 ]) . ")"
            );
        } catch (\Throwable $e) {
            // Im lặng: thao tác chính đã xong, nhật ký hỏng không được làm vỡ phản hồi.
        }
    }

    /** [product_id => tổng SL đã nhập trong NGÀY $date] của loại sản lượng (chụp TRƯỚC khi ghi đè/gỡ). */
    function pol_day_sums(array $pids, $date, $type = POL_TYPE)
    {
        $out = [];
        try {
            $ids = [];
            foreach ($pids as $p) { $p = (int) $p; if ($p > 0) $ids[$p] = $p; }
            if (!$ids) return [];
            $ts = strtotime((string) $date);
            $d  = date('Y-m-d', $ts ? $ts : time());
            $rows = pol_rows(
                "SELECT product_id, SUM(quantity) AS q FROM stock_imports
                  WHERE type_import = " . pol_q($type) . " AND DATE(created_at) = " . pol_q($d) . "
                    AND product_id IN (" . implode(',', $ids) . ")
                  GROUP BY product_id"
            );
            foreach ($rows as $r) $out[(int) $r['product_id']] = (float) $r['q'];
        } catch (\Throwable $e) {
            return [];
        }
        return $out;
    }

    /** [import_id => dòng stock_imports + tên sản phẩm] — ảnh chụp để so TRƯỚC/SAU khi sửa. */
    function pol_snapshot_imports(array $ids)
    {
        $out = [];
        try {
            $list = [];
            foreach ($ids as $i) { $i = (int) $i; if ($i > 0) $list[$i] = $i; }
            if (!$list) return [];
            $rows = pol_rows(
                "SELECT si.id, si.product_id, si.quantity, si.interpretation, si.created_at, si.type_import, p.product_name
                   FROM stock_imports si LEFT JOIN products p ON p.id = si.product_id
                  WHERE si.id IN (" . implode(',', $list) . ")"
            );
            foreach ($rows as $r) $out[(int) $r['id']] = $r;
        } catch (\Throwable $e) {
            return [];
        }
        return $out;
    }

    /** Vừa ghi mới 1 dòng stock_imports ($si_id). $before_sum != null và > 0 → đây là GHI ĐÈ số cũ. */
    function pol_log_created($type, $si_id, $before_sum = null)
    {
        try {
            $snap = pol_snapshot_imports([(int) $si_id]);
            $r = $snap ? reset($snap) : null;
            if (!$r) return;
            $over = ($before_sum !== null && (float) $before_sum > 0);
            pol_log([
                'type_import'  => $type,
                'action'       => $over ? 'overwrite' : 'create',
                'product_id'   => (int) $r['product_id'],
                'product_name' => (string) $r['product_name'],
                'qty_before'   => $over ? (float) $before_sum : null,
                'qty_after'    => (float) $r['quantity'],
                'note_after'   => (string) $r['interpretation'],
                'record_at'    => (string) $r['created_at'],
                'detail'       => $over ? 'Ghi đè số cũ của sản phẩm trong ngày' : null,
            ]);
        } catch (\Throwable $e) {
        }
    }

    /**
     * Sau khi sửa phiếu: so ảnh chụp TRƯỚC ($before, theo import_id) với dữ liệu hiện tại của $ids.
     * Dòng có sẵn → 'edit' (chỉ khi số lượng/diễn giải/giờ ghi đổi thật); dòng mới (chèn lúc sửa) → 'create'.
     */
    function pol_log_edits(array $before, array $ids, $type)
    {
        try {
            $after = pol_snapshot_imports($ids);
            foreach ($ids as $id) {
                $id = (int) $id;
                $a  = $after[$id] ?? null;
                if (!$a) continue;
                $b = $before[$id] ?? null;
                if (!$b) {
                    pol_log([
                        'type_import'  => $type, 'action' => 'create',
                        'product_id'   => (int) $a['product_id'], 'product_name' => (string) $a['product_name'],
                        'qty_after'    => (float) $a['quantity'], 'note_after' => (string) $a['interpretation'],
                        'record_at'    => (string) $a['created_at'], 'detail' => 'Thêm vào phiếu khi sửa',
                    ]);
                    continue;
                }
                $dq = abs((float) $a['quantity'] - (float) $b['quantity']) > 0.004;
                $dn = trim((string) $a['interpretation']) !== trim((string) $b['interpretation']);
                $dt = (string) $a['created_at'] !== (string) $b['created_at'];
                if (!$dq && !$dn && !$dt) continue;
                pol_log([
                    'type_import'      => $type, 'action' => 'edit',
                    'product_id'       => (int) $a['product_id'], 'product_name' => (string) $a['product_name'],
                    'qty_before'       => (float) $b['quantity'], 'qty_after' => (float) $a['quantity'],
                    'note_before'      => $dn ? (string) $b['interpretation'] : null,
                    'note_after'       => $dn ? (string) $a['interpretation'] : null,
                    'record_at'        => (string) $a['created_at'],
                    'record_at_before' => $dt ? (string) $b['created_at'] : null,
                ]);
            }
        } catch (\Throwable $e) {
        }
    }

    /** Vừa xoá cả phiếu: $items là các dòng của phiếu chụp TRƯỚC khi xoá (im_get_batch). */
    function pol_log_deleted(array $items, $group_key, $type)
    {
        try {
            foreach ($items as $it) {
                pol_log([
                    'type_import'  => $type, 'action' => 'delete',
                    'product_id'   => (int) ($it['product_id'] ?? 0), 'product_name' => (string) ($it['product_name'] ?? ''),
                    'qty_before'   => (float) ($it['quantity'] ?? 0),
                    'note_before'  => (string) ($it['interpretation'] ?? ''),
                    'record_at'    => (string) $group_key,
                    'detail'       => 'Xoá cả phiếu',
                ]);
            }
        } catch (\Throwable $e) {
        }
    }

    /** Nút × trên thẻ sản phẩm: gỡ sản phẩm khỏi danh sách của NGÀY $date. $sum = tổng SL đã nhập (chụp trước). */
    function pol_log_removed_day($product_id, $date, $sum, $source)
    {
        try {
            $ts = strtotime((string) $date);
            $d  = date('d/m/Y', $ts ? $ts : time());
            pol_log([
                'type_import' => POL_TYPE, 'action' => 'remove_day',
                'product_id'  => (int) $product_id,
                'qty_before'  => (float) $sum,
                'detail'      => 'Gỡ khỏi danh sách ngày ' . $d . ($source === 'investment_products' ? ' (từ view Nhập giá vốn)' : ' (nút ×)'),
            ]);
        } catch (\Throwable $e) {
        }
    }

    /* ---------------- ĐỌC ---------------- */

    /**
     * Danh sách nhật ký cho màn xem (mới → cũ), PHÂN TRANG theo số trang.
     * $filter: '' (tất cả) | 'create' (Thêm: create + overwrite) | 'edit' | 'delete' (Xoá: delete + remove_day).
     * $page bắt đầu từ 1 (vượt trang cuối → về trang cuối); $per_page 1..100.
     * Trả ['items' => [...], 'total' => tổng số dòng khớp bộ lọc, 'page', 'pages', 'per_page'].
     */
    function pol_list($type, $filter = '', $page = 1, $per_page = 20)
    {
        pol_ensure_table();
        $per_page = max(1, min(100, (int) $per_page));
        $where = ['l.type_import = ' . pol_q($type)];
        if ($filter === 'create')      $where[] = "l.action IN ('create','overwrite')";
        elseif ($filter === 'edit')    $where[] = "l.action = 'edit'";
        elseif ($filter === 'delete')  $where[] = "l.action IN ('delete','remove_day')";
        $wsql = implode(' AND ', $where);

        $cnt   = pol_rows("SELECT COUNT(*) AS c FROM production_output_log l WHERE {$wsql}");
        $total = $cnt ? (int) $cnt[0]['c'] : 0;
        $pages = max(1, (int) ceil($total / $per_page));
        $page  = max(1, min($pages, (int) $page));
        $off   = ($page - 1) * $per_page;

        $rows = pol_rows(
            "SELECT l.id, l.logged_at, l.user_id, l.user_name, l.action, l.product_id, l.product_name,
                    l.qty_before, l.qty_after, l.note_before, l.note_after, l.record_at, l.record_at_before, l.detail,
                    u.avatar AS user_avatar, u.fullname AS cur_fullname, p.unit AS product_unit
               FROM production_output_log l
               LEFT JOIN tbl_users u ON u.id = l.user_id
               LEFT JOIN products p ON p.id = l.product_id
              WHERE {$wsql}
              ORDER BY l.id DESC
              LIMIT {$per_page} OFFSET {$off}"
        );

        $items = [];
        foreach ($rows as $r) {
            $name = trim((string) $r['user_name']);
            if ($name === '') $name = trim((string) ($r['cur_fullname'] ?? ''));
            $av = trim((string) ($r['user_avatar'] ?? ''));
            $items[] = [
                'id'               => (int) $r['id'],
                'logged_at'        => (string) $r['logged_at'],
                'user_name'        => $name,
                'avatar'           => $av !== '' ? 'public/images/avatar/' . $av : '',
                'action'           => (string) $r['action'],
                'product_name'     => (string) $r['product_name'],
                'unit'             => (string) ($r['product_unit'] ?? ''),
                'qty_before'       => $r['qty_before'] === null ? null : (float) $r['qty_before'],
                'qty_after'        => $r['qty_after'] === null ? null : (float) $r['qty_after'],
                'note_before'      => $r['note_before'],
                'note_after'       => $r['note_after'],
                'record_at'        => $r['record_at'],
                'record_at_before' => $r['record_at_before'],
                'detail'           => $r['detail'],
            ];
        }
        return ['items' => $items, 'total' => $total, 'page' => $page, 'pages' => $pages, 'per_page' => $per_page];
    }
}
