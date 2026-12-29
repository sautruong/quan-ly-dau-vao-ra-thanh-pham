<?php
/**
 * purchase_photos — "HÌNH ẢNH MUA HÀNG" (nghiệp vụ MUA HÀNG) + ảnh đính kèm cho "Nhập thu chi".
 *
 * Một "PHIẾU ẢNH" (pph_tickets) = các ảnh chụp/hóa đơn của MỘT nhà cung cấp trong MỘT ngày:
 *   kind = 'purchase' : ảnh liên quan phiếu "Nhập mua hàng hóa"  — nhà cung cấp lấy từ bảng suppliers
 *   kind = 'expense'  : ảnh liên quan khoản chi ở "Nhập thu chi" — nhà cung cấp lấy từ SỔ RIÊNG pph_expense_suppliers
 *                       (nhà cung cấp chi phí KHÔNG dùng chung với nhà cung cấp mua hàng — user chốt 30/11/2026)
 *
 * ĐỒNG BỘ 2 CHIỀU VỚI "NHẬP MUA HÀNG HÓA" (kind = 'purchase'):
 *   Hai bên nối với nhau THEO NGÀY + NHÀ CUNG CẤP, không có khoá ngoại cứng:
 *     · phiếu ảnh (ngày D, NCC S)  <->  các phiếu nhập mua stock_import_invoices có DATE(created_at)=D và supplier_id=S.
 *     · Cùng (D, S) có NHIỀU phiếu ảnh thì mỗi phiếu ảnh nhận phiếu nhập theo thứ tự lập (xem pph_split_receipts).
 *   Vì vậy chụp ảnh TRƯỚC khi nhập phiếu vẫn được: lúc phiếu nhập mua ra đời, nó tự "thấy" ảnh (không ai phải bấm nối),
 *   và mô tả tự đổi từ dạng "chỉ có NCC" sang dạng "có tên hàng + số lượng".
 *   · Chiều phiếu ảnh -> phiếu nhập: pph_receipt_extra_files() — ô "Copy HDMH" của phiếu nhập hiện thêm ảnh của phiếu ảnh.
 *   · Chiều phiếu nhập -> phiếu ảnh: khi người dùng dán HDMH ở phiếu nhập, pph_sync_from_receipt() tạo (hoặc dùng lại)
 *     phiếu ảnh cùng ngày + NCC và ghi THAM CHIẾU (pph_files.wri_id) tới đúng dòng warehouse_receipt_invoices — KHÔNG
 *     sao chép file, nên xoá ở bên nào thì bên kia cũng hết (xem pph_file_delete).
 *
 * "NHẬP THU CHI" (kind = 'expense'): phiếu ảnh nối với 1 dòng cash_transactions qua pph_tickets.cash_id — hoặc do
 * "Nhập thu chi" tạo thẳng khi ghi kèm ảnh, hoặc do người dùng bấm "Liên kết" ở view Hình ảnh mua hàng (tab Chi phí).
 *
 * Bảng tự tạo (pph_ensure_tables) — máy chủ cập nhật bằng git pull, không có bước chạy SQL tay.
 * Mọi hàm ghi đều KHÔNG đụng vào bảng nghiệp vụ có sẵn ngoài việc: (a) thêm 1 dòng suppliers khi "thêm nhanh NCC mua hàng",
 * (b) xoá dòng warehouse_receipt_invoices khi người dùng xoá chính tấm ảnh HDMH đó từ view Hình ảnh mua hàng.
 */

require_once __DIR__ . '/warehouse_receipt_invoices.php';

// Mọi ngày/giờ theo giờ VN (php.ini chưa đặt date.timezone — cùng cách các thư viện khác làm).
if (date_default_timezone_get() !== 'Asia/Ho_Chi_Minh') {
    date_default_timezone_set('Asia/Ho_Chi_Minh');
}

if (!function_exists('pph_ensure_tables')) {

    if (!defined('PPH_MAX_BYTES')) define('PPH_MAX_BYTES', 20 * 1024 * 1024);   // 20 MB / ảnh (php.ini cho 40M)
    if (!defined('PPH_LIST_LIMIT')) define('PPH_LIST_LIMIT', 300);
    if (!defined('PPH_KEYWORD_SCAN')) define('PPH_KEYWORD_SCAN', 1000);   // lọc từ khoá: quét tối đa N phiếu mới nhất
    // Tên hiển thị của phiếu CHƯA có nhà cung cấp (để trống lúc lưu, bổ sung sau bằng nút Sửa). MỘT nguồn duy nhất: dùng ở mô tả (pph_make_description)
    // và được view truyền sang JS (window.PPH.noSupplier) cho cột NCC / tiêu đề hộp Xem — đổi tên ở đây là đổi cả hai.
    if (!defined('PPH_NO_SUPPLIER')) define('PPH_NO_SUPPLIER', 'Không xác định ncc');

    /* ============================================================
     *  SCHEMA
     * ============================================================ */

    function pph_ensure_tables()
    {
        static $done = false;
        if ($done) return;
        $done = true;

        db_query("CREATE TABLE IF NOT EXISTS pph_tickets (
            id          INT(11) NOT NULL AUTO_INCREMENT,
            kind        VARCHAR(10) NOT NULL DEFAULT 'purchase',
            ticket_date DATE NOT NULL,
            supplier_id INT(11) DEFAULT NULL,
            cash_id     INT(11) DEFAULT NULL,
            created_by  INT(11) NOT NULL DEFAULT 0,
            created_at  DATETIME NOT NULL,
            updated_by  INT(11) NOT NULL DEFAULT 0,
            updated_at  DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_pph_t_key (kind, ticket_date, supplier_id),
            KEY idx_pph_t_cash (cash_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        db_query("CREATE TABLE IF NOT EXISTS pph_files (
            id         INT(11) NOT NULL AUTO_INCREMENT,
            ticket_id  INT(11) NOT NULL,
            file_url   VARCHAR(500) NOT NULL,
            file_name  VARCHAR(255) NOT NULL DEFAULT '',
            wri_id     INT(11) DEFAULT NULL,
            created_by INT(11) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            PRIMARY KEY (id),
            KEY idx_pph_f_ticket (ticket_id),
            KEY idx_pph_f_wri (wri_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        db_query("CREATE TABLE IF NOT EXISTS pph_expense_suppliers (
            id            INT(11) NOT NULL AUTO_INCREMENT,
            supplier_name VARCHAR(255) NOT NULL,
            short_name    VARCHAR(100) NOT NULL DEFAULT '',
            created_by    INT(11) NOT NULL DEFAULT 0,
            created_at    DATETIME NOT NULL,
            PRIMARY KEY (id),
            KEY idx_pph_es_short (short_name)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    /* ============================================================
     *  TIỆN ÍCH
     * ============================================================ */

    function pph_now() { return date('Y-m-d H:i:s'); }

    function pph_kind($k) { return $k === 'expense' ? 'expense' : 'purchase'; }

    /** Chuẩn hoá ngày về 'Y-m-d' (nhận cả 'dd/mm/yyyy'); sai/rỗng -> ''. */
    function pph_norm_date($s)
    {
        $s = trim((string) $s);
        if ($s === '') return '';
        if (preg_match('~^(\d{1,2})/(\d{1,2})/(\d{4})$~', $s, $m)) {
            $s = $m[3] . '-' . str_pad($m[2], 2, '0', STR_PAD_LEFT) . '-' . str_pad($m[1], 2, '0', STR_PAD_LEFT);
        }
        if (!preg_match('~^\d{4}-\d{2}-\d{2}~', $s)) return '';
        $t = strtotime(substr($s, 0, 10));
        if (!$t) return '';
        $d = date('Y-m-d', $t);
        return $d === substr($s, 0, 10) ? $d : '';   // chặn 2026-02-31 bị strtotime "lăn" sang tháng sau
    }

    function pph_date_vn($ymd)
    {
        $t = strtotime((string) $ymd);
        return $t ? date('d/m/Y', $t) : '';
    }

    function pph_int_list(array $ids)
    {
        $out = [];
        foreach ($ids as $i) { $i = (int) $i; if ($i > 0) $out[$i] = $i; }
        return array_values($out);
    }

    function pph_user_id()
    {
        if (!function_exists('permission_current_user')) return 0;
        $u = permission_current_user();
        return $u ? (int) ($u['id'] ?? 0) : 0;
    }

    /** Họ tên + avatar (đường dẫn web) của nhiều user -> [id => ['name'=>, 'avatar'=>]]. */
    function pph_users_map(array $ids)
    {
        $ids = pph_int_list($ids);
        if (!$ids) return [];
        $rows = db_fetch_array("SELECT id, fullname, username, avatar FROM tbl_users WHERE id IN (" . implode(',', $ids) . ")") ?: [];
        $out = [];
        foreach ($rows as $r) {
            $name = trim((string) ($r['fullname'] ?? ''));
            if ($name === '') $name = trim((string) ($r['username'] ?? ''));
            $av = trim((string) ($r['avatar'] ?? ''));
            $out[(int) $r['id']] = ['name' => $name, 'avatar' => $av !== '' ? 'public/images/avatar/' . $av : ''];
        }
        return $out;
    }

    /**
     * Chuẩn hoá để so khớp KHÔNG DẤU: chữ thường, bỏ dấu tiếng Việt, đ -> d. Cần tự làm vì collation của MySQL coi Đ khác D
     * (gõ "dien" không ra "Điện lực"), mà tên nhà cung cấp tiếng Việt đầy chữ Đ (Điện, Đường, Đông, Đại…). Cũng bỏ dấu rời (U+0300–036F)
     * để chữ gõ bằng bàn phím cho ra ký tự tổ hợp vẫn khớp.
     */
    function pph_fold($s)
    {
        static $map = null;
        if ($map === null) {
            $groups = [
                'a' => 'àáạảãâầấậẩẫăằắặẳẵ', 'e' => 'èéẹẻẽêềếệểễ', 'i' => 'ìíịỉĩ',
                'o' => 'òóọỏõôồốộổỗơờớợởỡ', 'u' => 'ùúụủũưừứựửữ', 'y' => 'ỳýỵỷỹ', 'd' => 'đ',
            ];
            $map = [];
            foreach ($groups as $base => $chars) {
                foreach (preg_split('//u', $chars, -1, PREG_SPLIT_NO_EMPTY) as $ch) $map[$ch] = $base;
            }
        }
        $s = mb_strtolower((string) $s, 'UTF-8');
        $s = strtr($s, $map);
        return preg_replace('/[\x{0300}-\x{036f}]/u', '', $s);
    }

    function pph_is_image_url($u)
    {
        return in_array(strtolower(pathinfo(parse_url((string) $u, PHP_URL_PATH) ?: (string) $u, PATHINFO_EXTENSION)),
            ['jpg', 'jpeg', 'png', 'gif', 'webp'], true);
    }

    /* ============================================================
     *  NHÀ CUNG CẤP — mua hàng (bảng suppliers có sẵn) và chi phí (sổ riêng)
     * ============================================================ */

    /** Chuẩn hoá 1 dòng NCC về {id, name (tên hệ thống), short (tên viết tắt)}. */
    function pph_supplier_row($r)
    {
        $name  = trim((string) ($r['supplier_name'] ?? ''));
        $short = trim((string) ($r['short_name'] ?? ''));
        return ['id' => (int) $r['id'], 'name' => $name, 'short' => $short !== '' ? $short : $name];
    }

    function pph_supplier_get($kind, $id)
    {
        $id = (int) $id;
        if ($id <= 0) return null;
        pph_ensure_tables();
        $tbl = pph_kind($kind) === 'expense' ? 'pph_expense_suppliers' : 'suppliers';
        $r = db_fetch_row("SELECT id, supplier_name, short_name FROM $tbl WHERE id = $id LIMIT 1");
        return $r ? pph_supplier_row($r) : null;
    }

    /**
     * Tìm NCC theo TÊN VIẾT TẮT (và cả tên hệ thống). $kw rỗng -> trả danh sách gần dùng trước, rồi theo chữ cái.
     * "Gần dùng" = NCC đã có phiếu ảnh mới nhất — người dùng thường chụp lại đúng vài NCC quen.
     */
    function pph_supplier_search($kind, $kw, $limit = 30)
    {
        pph_ensure_tables();
        $kind  = pph_kind($kind);
        $limit = max(1, min(100, (int) $limit));
        $tbl   = $kind === 'expense' ? 'pph_expense_suppliers' : 'suppliers';
        $kw    = trim((string) $kw);

        if ($kw === '') {
            $k = escape_string($kind);
            $rows = db_fetch_array(
                "SELECT s.id, s.supplier_name, s.short_name
                   FROM $tbl s
                   LEFT JOIN (SELECT supplier_id, MAX(id) AS last_id FROM pph_tickets WHERE kind = '$k' GROUP BY supplier_id) t
                          ON t.supplier_id = s.id
                  ORDER BY (t.last_id IS NULL), t.last_id DESC, s.short_name ASC, s.supplier_name ASC
                  LIMIT $limit"
            ) ?: [];
            return array_map('pph_supplier_row', $rows);
        }

        // Khớp KHÔNG DẤU (xem pph_fold). Xếp: bắt đầu bằng từ khoá ở tên viết tắt > có trong tên viết tắt > bắt đầu ở tên hệ thống > có trong tên hệ thống.
        $needle = pph_fold($kw);
        $all = db_fetch_array("SELECT id, supplier_name, short_name FROM $tbl") ?: [];
        $scored = [];
        foreach ($all as $r) {
            $short = pph_fold($r['short_name'] ?? '');
            $name  = pph_fold($r['supplier_name'] ?? '');
            $rank = null;
            if ($short !== '' && strpos($short, $needle) === 0)         $rank = 0;
            elseif ($short !== '' && strpos($short, $needle) !== false) $rank = 1;
            elseif ($name !== '' && strpos($name, $needle) === 0)       $rank = 2;
            elseif ($name !== '' && strpos($name, $needle) !== false)   $rank = 3;
            if ($rank === null) continue;
            $scored[] = [$rank, $short !== '' ? $short : $name, $r];
        }
        usort($scored, function ($x, $y) { return $x[0] <=> $y[0] ?: strcmp($x[1], $y[1]); });
        $rows = array_map(function ($x) { return $x[2]; }, array_slice($scored, 0, $limit));
        return array_map('pph_supplier_row', $rows);
    }

    /**
     * Thêm nhanh 1 NCC. Trùng tên viết tắt hoặc tên hệ thống (không phân biệt hoa thường) với NCC đã có -> trả chính NCC đó
     * (existed=true) thay vì tạo bản sao — tránh sinh 2 "Toàn Ký" rồi phiếu ảnh và phiếu nhập mua lệch nhau.
     */
    function pph_supplier_create($kind, $name, $short, $user_id)
    {
        pph_ensure_tables();
        $kind  = pph_kind($kind);
        $name  = trim(preg_replace('/\s+/u', ' ', (string) $name));
        $short = trim(preg_replace('/\s+/u', ' ', (string) $short));
        if ($name === '' && $short !== '') $name = $short;
        if ($name === '') return ['ok' => false, 'message' => 'Hãy nhập tên nhà cung cấp.'];
        if ($short === '') $short = $name;
        if (mb_strlen($name, 'UTF-8') > 255) return ['ok' => false, 'message' => 'Tên nhà cung cấp quá dài (tối đa 255 ký tự).'];
        if (mb_strlen($short, 'UTF-8') > 100) return ['ok' => false, 'message' => 'Tên viết tắt quá dài (tối đa 100 ký tự).'];

        $tbl = $kind === 'expense' ? 'pph_expense_suppliers' : 'suppliers';
        $en  = escape_string($name);
        $es  = escape_string($short);
        $dup = db_fetch_row("SELECT id, supplier_name, short_name FROM $tbl
                              WHERE supplier_name = '$en' OR short_name = '$es' OR supplier_name = '$es' OR short_name = '$en'
                              ORDER BY id ASC LIMIT 1");
        if ($dup) return ['ok' => true, 'existed' => true, 'supplier' => pph_supplier_row($dup)];

        if ($kind === 'expense') {
            $id = (int) db_insert('pph_expense_suppliers', [
                'supplier_name' => $name, 'short_name' => $short,
                'created_by' => (int) $user_id, 'created_at' => pph_now(),
            ]);
        } else {
            $id = (int) db_insert('suppliers', ['supplier_name' => $name, 'short_name' => $short]);
        }
        if ($id <= 0) return ['ok' => false, 'message' => 'Không tạo được nhà cung cấp.'];
        return ['ok' => true, 'existed' => false, 'supplier' => ['id' => $id, 'name' => $name, 'short' => $short]];
    }

    /** Sổ NCC chi phí: toàn bộ (kèm số phiếu ảnh đang dùng) cho màn quản lý ở "Nhập thu chi". */
    function pph_expense_suppliers_all()
    {
        pph_ensure_tables();
        $rows = db_fetch_array(
            "SELECT s.id, s.supplier_name, s.short_name,
                    (SELECT COUNT(*) FROM pph_tickets t WHERE t.kind = 'expense' AND t.supplier_id = s.id) AS used
               FROM pph_expense_suppliers s
              ORDER BY s.short_name ASC, s.supplier_name ASC"
        ) ?: [];
        return array_map(function ($r) {
            $o = pph_supplier_row($r);
            $o['used'] = (int) $r['used'];
            return $o;
        }, $rows);
    }

    function pph_expense_supplier_update($id, $name, $short)
    {
        pph_ensure_tables();
        $id    = (int) $id;
        $name  = trim(preg_replace('/\s+/u', ' ', (string) $name));
        $short = trim(preg_replace('/\s+/u', ' ', (string) $short));
        if ($id <= 0 || !pph_supplier_get('expense', $id)) return ['ok' => false, 'message' => 'Không tìm thấy nhà cung cấp.'];
        if ($name === '') return ['ok' => false, 'message' => 'Hãy nhập tên nhà cung cấp.'];
        if ($short === '') $short = $name;
        if (mb_strlen($name, 'UTF-8') > 255 || mb_strlen($short, 'UTF-8') > 100) return ['ok' => false, 'message' => 'Tên quá dài.'];
        $en = escape_string($name); $es = escape_string($short);
        $dup = db_fetch_row("SELECT id FROM pph_expense_suppliers WHERE id <> $id AND (supplier_name = '$en' OR short_name = '$es') LIMIT 1");
        if ($dup) return ['ok' => false, 'message' => 'Đã có nhà cung cấp khác trùng tên hoặc tên viết tắt này.'];
        db_update('pph_expense_suppliers', ['supplier_name' => $name, 'short_name' => $short], "id = $id");
        return ['ok' => true];
    }

    function pph_expense_supplier_delete($id)
    {
        pph_ensure_tables();
        $id = (int) $id;
        if ($id <= 0 || !pph_supplier_get('expense', $id)) return ['ok' => false, 'message' => 'Không tìm thấy nhà cung cấp.'];
        $n = (int) (db_fetch_row("SELECT COUNT(*) AS n FROM pph_tickets WHERE kind = 'expense' AND supplier_id = $id")['n'] ?? 0);
        if ($n > 0) return ['ok' => false, 'message' => "Nhà cung cấp này đang có $n phiếu ảnh — hãy đổi hoặc xoá các phiếu đó trước."];
        db_delete('pph_expense_suppliers', "id = $id");
        return ['ok' => true];
    }

    /* ============================================================
     *  PHIẾU ẢNH — ghi
     * ============================================================ */

    function pph_ticket_get($id)
    {
        $id = (int) $id;
        if ($id <= 0) return null;
        pph_ensure_tables();
        return db_fetch_row("SELECT * FROM pph_tickets WHERE id = $id LIMIT 1") ?: null;
    }

    /** Số phiếu ảnh KHÁC đã có cùng (loại, ngày, NCC) — để cảnh báo mềm khi tạo phiếu thứ 2 trở đi trong ngày. */
    function pph_dup_count($kind, $date, $supplier_id, $exclude_id = 0)
    {
        pph_ensure_tables();
        $date = pph_norm_date($date);
        $sid  = (int) $supplier_id;
        if ($date === '' || $sid <= 0) return 0;
        $k = escape_string(pph_kind($kind));
        $d = escape_string($date);
        $x = max(0, (int) $exclude_id);
        $r = db_fetch_row("SELECT COUNT(*) AS n FROM pph_tickets
                            WHERE kind = '$k' AND ticket_date = '$d' AND supplier_id = $sid AND id <> $x");
        return $r ? (int) $r['n'] : 0;
    }

    function pph_ticket_create($kind, $date, $supplier_id, $user_id, $cash_id = null)
    {
        pph_ensure_tables();
        $d = pph_norm_date($date);
        if ($d === '') return 0;
        $sid = (int) $supplier_id;
        return (int) db_insert('pph_tickets', [
            'kind'        => pph_kind($kind),
            'ticket_date' => $d,
            'supplier_id' => $sid > 0 ? $sid : null,
            'cash_id'     => $cash_id !== null && (int) $cash_id > 0 ? (int) $cash_id : null,
            'created_by'  => (int) $user_id,
            'created_at'  => pph_now(),
            'updated_by'  => (int) $user_id,
            'updated_at'  => pph_now(),
        ]);
    }

    function pph_ticket_update($id, $date, $supplier_id, $user_id)
    {
        $id = (int) $id;
        $d  = pph_norm_date($date);
        if ($id <= 0 || $d === '') return false;
        $sid = (int) $supplier_id;
        db_update('pph_tickets', [
            'ticket_date' => $d,
            'supplier_id' => $sid > 0 ? $sid : null,
            'updated_by'  => (int) $user_id,
            'updated_at'  => pph_now(),
        ], "id = $id");
        return true;
    }

    /**
     * CHUYỂN phiếu sang tab kia (Mua hàng ⇄ Chi phí) khi nhập nhầm. Gọi TRƯỚC pph_ticket_update (nơi đặt NCC của sổ mới).
     * Phiếu giữ nguyên mã, ảnh của chính nó, người lập, ngày lập. Những thứ chỉ có nghĩa ở tab cũ thì gỡ:
     *  · NCC: hai tab dùng HAI SỔ khác nhau, giữ id cũ sẽ trỏ nhầm sang một NCC khác;
     *  · liên kết thu chi (chỉ tab Chi phí);
     *  · ảnh HDMH (chỉ tab Mua hàng): CHỈ gỡ tham chiếu — file và hóa đơn ở phiếu Nhập mua hàng hóa còn nguyên.
     */
    function pph_ticket_move($id, $to_kind, $user_id)
    {
        $id = (int) $id;
        $to = pph_kind($to_kind);
        $t  = pph_ticket_get($id);
        if (!$t || $t['kind'] === $to) return false;
        if ($to === 'expense') db_delete('pph_files', "ticket_id = $id AND wri_id IS NOT NULL");
        db_update('pph_tickets', [
            'kind'        => $to,
            'supplier_id' => null,
            'cash_id'     => null,
            'updated_by'  => (int) $user_id,
            'updated_at'  => pph_now(),
        ], "id = $id");
        return true;
    }

    function pph_ticket_touch($id, $user_id)
    {
        $id = (int) $id;
        if ($id > 0) db_update('pph_tickets', ['updated_by' => (int) $user_id, 'updated_at' => pph_now()], "id = $id");
    }

    /** Xoá phiếu ảnh: xoá file THẬT của chính phiếu; ảnh tham chiếu HDMH của phiếu nhập mua chỉ gỡ tham chiếu (giữ nguyên file). */
    function pph_ticket_delete($id)
    {
        $id = (int) $id;
        if ($id <= 0 || !pph_ticket_get($id)) return false;
        $files = db_fetch_array("SELECT id, file_url, wri_id FROM pph_files WHERE ticket_id = $id") ?: [];
        foreach ($files as $f) {
            if ((int) $f['wri_id'] <= 0) pph_unlink_url((string) $f['file_url']);
        }
        db_delete('pph_files', "ticket_id = $id");
        db_delete('pph_tickets', "id = $id");
        return true;
    }

    /** Xoá file vật lý nếu nằm trong thư mục ảnh của module (không bao giờ xoá file ngoài thư mục đó). */
    function pph_unlink_url($url)
    {
        $rel = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, ltrim((string) $url, '/\\'));
        if (strpos($rel, 'uploads' . DIRECTORY_SEPARATOR . 'purchase_photos' . DIRECTORY_SEPARATOR) === false) return;
        if (strpos($rel, '..') !== false) return;
        $abs = APPPATH . DIRECTORY_SEPARATOR . $rel;
        if (is_file($abs)) @unlink($abs);
    }

    /** Thư mục lưu (tuyệt đối) theo tháng; tự tạo. */
    function pph_storage_dir()
    {
        $sub = date('Y') . DIRECTORY_SEPARATOR . date('m');
        $abs = APPPATH . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'uploads'
             . DIRECTORY_SEPARATOR . 'purchase_photos' . DIRECTORY_SEPARATOR . $sub;
        if (!is_dir($abs)) @mkdir($abs, 0777, true);
        return $abs;
    }

    /**
     * Lưu các ảnh tải lên vào phiếu. Kiểm NỘI DUNG THẬT (getimagesize) chứ không tin đuôi file: chỉ nhận JPG/PNG/GIF/WEBP.
     * Trả ['saved' => [file rows], 'errors' => [thông báo]].
     */
    function pph_files_add($ticket_id, $files, $user_id)
    {
        $ticket_id = (int) $ticket_id;
        $saved = []; $errors = [];
        if ($ticket_id <= 0 || !pph_ticket_get($ticket_id)) return ['saved' => [], 'errors' => ['Không tìm thấy phiếu.']];

        $mime_ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif', 'image/webp' => 'webp'];
        $abs_dir  = pph_storage_dir();
        $rel_web  = 'public/uploads/purchase_photos/' . date('Y') . '/' . date('m');

        foreach (wri_normalize_files($files) as $f) {
            $err = $f['error'] ?? UPLOAD_ERR_NO_FILE;
            if ($err === UPLOAD_ERR_NO_FILE) continue;
            $label = (string) ($f['name'] ?? '');
            if ($err !== UPLOAD_ERR_OK) { $errors[] = 'Tải thất bại: ' . $label; continue; }
            if ((int) ($f['size'] ?? 0) > PPH_MAX_BYTES) { $errors[] = 'Ảnh quá lớn (tối đa 20 MB): ' . $label; continue; }
            $tmp = (string) ($f['tmp_name'] ?? '');
            $info = $tmp !== '' ? @getimagesize($tmp) : false;
            $mime = $info ? (string) ($info['mime'] ?? '') : '';
            if (!isset($mime_ext[$mime])) { $errors[] = 'Không phải ảnh JPG/PNG/GIF/WEBP: ' . $label; continue; }

            $name = 't' . $ticket_id . '_' . time() . '_' . substr(md5($label . mt_rand() . microtime(true)), 0, 8) . '.' . $mime_ext[$mime];
            $dest = $abs_dir . DIRECTORY_SEPARATOR . $name;
            $moved = is_uploaded_file($tmp) ? move_uploaded_file($tmp, $dest) : @rename($tmp, $dest);
            if (!$moved) { $errors[] = 'Không lưu được: ' . $label; continue; }

            $url = $rel_web . '/' . $name;
            $fid = (int) db_insert('pph_files', [
                'ticket_id'  => $ticket_id,
                'file_url'   => $url,
                'file_name'  => mb_substr($label, 0, 255, 'UTF-8'),
                'created_by' => (int) $user_id,
                'created_at' => pph_now(),
            ]);
            $saved[] = ['id' => $fid, 'url' => $url];
        }
        if ($saved) pph_ticket_touch($ticket_id, $user_id);
        return ['saved' => $saved, 'errors' => $errors];
    }

    /**
     * Xoá 1 ảnh khỏi phiếu. $src: 'pph' (ảnh của phiếu; có thể là tham chiếu tới HDMH) | 'wri' (HDMH của phiếu nhập
     * mua, hiện trong phiếu ảnh vì cùng ngày + NCC). Với HDMH: xoá luôn dòng warehouse_receipt_invoices + file (một tấm ảnh
     * duy nhất hiện ở cả 2 view, nên xoá ở đâu cũng là xoá hẳn).
     */
    function pph_file_delete($ticket_id, $src, $file_id)
    {
        $ticket_id = (int) $ticket_id;
        $file_id   = (int) $file_id;
        if ($file_id <= 0) return false;
        if ($src === 'wri') {
            $ok = wri_delete($file_id);
            pph_drop_refs_for_wri($file_id);      // gỡ tham chiếu (nếu có) để không còn dòng mồ côi
            return $ok;
        }
        $row = db_fetch_row("SELECT id, ticket_id, file_url, wri_id FROM pph_files WHERE id = $file_id LIMIT 1");
        if (!$row || ($ticket_id > 0 && (int) $row['ticket_id'] !== $ticket_id)) return false;
        if ((int) $row['wri_id'] > 0) {
            db_delete('pph_files', 'id = ' . (int) $row['id']);
            wri_delete((int) $row['wri_id']);
            return true;
        }
        pph_unlink_url((string) $row['file_url']);
        db_delete('pph_files', 'id = ' . (int) $row['id']);
        return true;
    }

    /** Sau khi wri_delete() chạy ở nơi khác (xoá HDMH ngay trên phiếu nhập mua): dọn tham chiếu mồ côi. */
    function pph_drop_refs_for_wri($wri_id)
    {
        $wri_id = (int) $wri_id;
        if ($wri_id > 0) { pph_ensure_tables(); db_delete('pph_files', "wri_id = $wri_id"); }
    }

    /* ============================================================
     *  PHIẾU NHẬP MUA <-> PHIẾU ẢNH (theo ngày + NCC)
     * ============================================================ */

    /** Các phiếu nhập mua (stock_import_invoices) của 1 NCC trong 1 ngày -> [{id, created_at, wr_id}]. */
    function pph_receipts_for($date, $supplier_id)
    {
        $d = pph_norm_date($date);
        $sid = (int) $supplier_id;
        if ($d === '' || $sid <= 0) return [];
        return db_fetch_array(
            "SELECT i.id, i.created_at, w.id AS wr_id
               FROM stock_import_invoices i
               LEFT JOIN warehouse_receipts w ON w.import_invoice_id = i.id
              WHERE i.supplier_id = $sid AND DATE(i.created_at) = '" . escape_string($d) . "'
              ORDER BY i.id ASC"
        ) ?: [];
    }

    /** Tên + số lượng + đơn vị của các dòng hàng thuộc các phiếu nhập mua (theo thứ tự nhập). */
    function pph_receipt_items(array $invoice_ids)
    {
        $ids = pph_int_list($invoice_ids);
        if (!$ids) return [];
        $rows = db_fetch_array(
            "SELECT si.id, si.import_invoice_id, si.material_id, si.product_id, si.quantity,
                    COALESCE(NULLIF(m.common_material_name, ''), NULLIF(m.material_name, ''),
                             NULLIF(p.common_product_name, ''), NULLIF(p.product_name, '')) AS item_name,
                    COALESCE(NULLIF(m.unit, ''), NULLIF(p.unit, '')) AS unit
               FROM stock_imports si
               LEFT JOIN material_information m ON m.id = si.material_id
               LEFT JOIN products p ON p.id = si.product_id
              WHERE si.import_invoice_id IN (" . implode(',', $ids) . ")
              ORDER BY si.import_invoice_id ASC, si.id ASC"
        ) ?: [];
        return $rows;
    }

    /**
     * CHIA các phiếu nhập mua cho các phiếu ảnh của CÙNG (ngày, NCC) theo THỨ TỰ lập: phiếu ảnh thứ 1 <-> phiếu nhập thứ 1,
     * thứ 2 <-> thứ 2… (user 11/12/2026: một NCC giao 2 phiếu trong ngày thì mỗi phiếu ảnh phải diễn giải đúng phiếu của nó,
     * trước đó cả hai cùng cộng gộp). Phiếu nhập DƯ dồn vào phiếu ảnh cuối — nên chỉ có 1 phiếu ảnh thì nó nhận tất cả;
     * phiếu ảnh DƯ thì chưa có phiếu nhập (diễn giải chỉ có tên NCC, nhập thêm phiếu là tự có).
     * Hai mảng id đều đã xếp tăng dần. Trả [ticket_id => [invoice_id, ...]].
     */
    function pph_split_receipts(array $ticket_ids, array $invoice_ids)
    {
        $ticket_ids = array_values($ticket_ids);
        $out = [];
        foreach ($ticket_ids as $t) $out[(int) $t] = [];
        $last = count($ticket_ids) - 1;
        if ($last < 0) return $out;
        foreach (array_values($invoice_ids) as $i => $inv) $out[(int) $ticket_ids[min($i, $last)]][] = (int) $inv;
        return $out;
    }

    function pph_fmt_qty($q)
    {
        $s = number_format((float) $q, 2, ',', '');
        $s = rtrim(rtrim($s, '0'), ',');
        return $s === '' ? '0' : $s;
    }

    /** "Bột sữa 5000 kg, Olong cám 60 kg (+ 3 mặt hàng khác)" — gộp cùng mặt hàng, chỉ nêu 2 tên đại diện. */
    function pph_items_phrase(array $rows)
    {
        $agg = [];
        foreach ($rows as $r) {
            $name = trim((string) ($r['item_name'] ?? ''));
            if ($name === '') $name = (int) $r['product_id'] > 0 ? ('SP #' . (int) $r['product_id']) : ('NVL #' . (int) $r['material_id']);
            $unit = trim((string) ($r['unit'] ?? ''));
            $key  = ((int) $r['product_id'] > 0 ? 'p' . (int) $r['product_id'] : 'm' . (int) $r['material_id']) . '|' . $unit;
            if (!isset($agg[$key])) $agg[$key] = ['name' => $name, 'unit' => $unit, 'qty' => 0.0];
            $agg[$key]['qty'] += (float) $r['quantity'];
        }
        $agg = array_values($agg);
        if (!$agg) return '';
        $parts = [];
        foreach (array_slice($agg, 0, 2) as $a) {
            $parts[] = trim($a['name'] . ' ' . pph_fmt_qty($a['qty']) . ($a['unit'] !== '' ? ' ' . $a['unit'] : ''));
        }
        $text = implode(', ', $parts);
        if (count($agg) > 2) $text .= ' (+ ' . (count($agg) - 2) . ' mặt hàng khác)';
        return $text;
    }

    /**
     * MÔ TẢ của phiếu ảnh. $items = các dòng hàng của phiếu nhập mua khớp (rỗng nếu chưa có phiếu nhập),
     * $cash = dòng thu chi đã nối (hoặc null).
     */
    function pph_make_description($kind, $date, $supplier_name, array $items, $cash)
    {
        $sup = trim((string) $supplier_name);
        $on  = ' vào ngày ' . pph_date_vn($date);
        if (pph_kind($kind) === 'expense') {
            $desc = $cash ? trim((string) ($cash['description'] ?? '')) : '';
            // Ảnh đính kèm 1 khoản THU (Nhập thu chi cho đính ảnh cả Thu lẫn Chi) thì gọi là "khoản thu", không gọi "chi phí".
            $s = ($cash && ($cash['type'] ?? '') === 'Thu') ? 'Hình ảnh khoản thu' : 'Hình ảnh chi phí';
            if ($desc !== '') $s .= ' ' . $desc;
            if ($sup !== '')  $s .= ($desc !== '' ? ' của ' : ' ') . $sup;
            return $s . $on;
        }
        if ($sup === '') $sup = PPH_NO_SUPPLIER;      // phiếu chưa có NCC (để trống lúc lưu) — bổ sung sau bằng nút Sửa
        $phrase = pph_items_phrase($items);
        return $phrase !== ''
            ? 'Hình ảnh mua hàng ' . $phrase . ' của ' . $sup . $on
            : 'Hình ảnh mua hàng ' . $sup . $on;
    }

    /**
     * Ảnh của PHIẾU ẢNH ở phiếu "Nhập mua hàng hóa" (chiều phiếu ảnh -> phiếu nhập): các ảnh RIÊNG của mọi phiếu ảnh
     * (purchase) cùng ngày + NCC — bỏ ảnh tham chiếu HDMH vì chính chúng đã nằm trong danh sách HDMH của phiếu nhập.
     * Trả [{id, file_url, created_at, source:'photos', ticket_id}] — cùng hình dạng với wri_list() để JS hiện chung.
     */
    function pph_receipt_extra_files($supplier_id, $date)
    {
        pph_ensure_tables();
        $d = pph_norm_date($date);
        $sid = (int) $supplier_id;
        if ($d === '' || $sid <= 0) return [];
        $rows = db_fetch_array(
            "SELECT f.id, f.file_url, f.created_at, f.ticket_id
               FROM pph_files f JOIN pph_tickets t ON t.id = f.ticket_id
              WHERE t.kind = 'purchase' AND t.ticket_date = '" . escape_string($d) . "' AND t.supplier_id = $sid
                AND f.wri_id IS NULL
              ORDER BY f.id ASC"
        ) ?: [];
        return array_map(function ($r) {
            return ['id' => (int) $r['id'], 'file_url' => (string) $r['file_url'], 'created_at' => $r['created_at'],
                    'source' => 'photos', 'ticket_id' => (int) $r['ticket_id']];
        }, $rows);
    }

    /**
     * Chiều phiếu nhập -> phiếu ảnh. Gọi sau khi HDMH của phiếu nhập $invoice_id vừa được lưu ($saved = các dòng
     * wri_save_uploaded_files()['saved']): tìm phiếu ảnh cùng NGÀY + NCC được chia đúng phiếu nhập này (chưa có phiếu ảnh nào
     * thì tạo) và ghi tham chiếu tới từng HDMH. KHÔNG làm hỏng việc lưu HDMH nếu có lỗi — người gọi phải bọc try/catch.
     */
    function pph_sync_from_receipt($invoice_id, array $saved, $user_id)
    {
        pph_ensure_tables();
        $invoice_id = (int) $invoice_id;
        if ($invoice_id <= 0 || !$saved) return 0;
        $inv = db_fetch_row("SELECT supplier_id, created_at FROM stock_import_invoices WHERE id = $invoice_id LIMIT 1");
        if (!$inv || (int) $inv['supplier_id'] <= 0) return 0;
        $date = date('Y-m-d', strtotime((string) $inv['created_at']));
        $sid  = (int) $inv['supplier_id'];

        // Cùng quy tắc chia với pph_build() (pph_split_receipts) để hóa đơn nằm chung phiếu ảnh với phần diễn giải của nó.
        $tids = array_map('intval', array_column(db_fetch_array("SELECT id FROM pph_tickets WHERE kind = 'purchase' AND ticket_date = '"
            . escape_string($date) . "' AND supplier_id = $sid ORDER BY id ASC") ?: [], 'id'));
        if ($tids) {
            $tid = $tids[0];
            $invoices = array_values(array_unique(array_map('intval', array_column(pph_receipts_for($date, $sid), 'id'))));
            foreach (pph_split_receipts($tids, $invoices) as $t => $own) {
                if (in_array($invoice_id, $own, true)) { $tid = $t; break; }
            }
        } else {
            $tid = pph_ticket_create('purchase', $date, $sid, (int) $user_id);
        }
        if ($tid <= 0) return 0;

        $n = 0;
        foreach ($saved as $s) {
            $wid = (int) ($s['id'] ?? 0);
            $url = (string) ($s['file_url'] ?? '');
            if ($wid <= 0 || $url === '' || !pph_is_image_url($url)) continue;   // PDF vẫn ở HDMH, không đưa vào phiếu ảnh
            if (db_fetch_row("SELECT id FROM pph_files WHERE wri_id = $wid LIMIT 1")) continue;
            db_insert('pph_files', [
                'ticket_id'  => $tid,
                'file_url'   => $url,
                'file_name'  => mb_substr(basename($url), 0, 255, 'UTF-8'),
                'wri_id'     => $wid,
                'created_by' => (int) $user_id,
                'created_at' => pph_now(),
            ]);
            $n++;
        }
        if ($n) pph_ticket_touch($tid, $user_id);
        return $n;
    }

    /* ============================================================
     *  ĐỌC — dựng dữ liệu phiếu ảnh cho giao diện
     * ============================================================ */

    /** Các điều kiện WHERE (không gồm từ khoá — diễn giải là chuỗi tính nên lọc từ khoá ở PHP). Dùng chung cho list + page. */
    function pph_ticket_where(array $f, $kind)
    {
        $where = ["t.kind = '" . escape_string($kind) . "'"];
        if (!empty($f['id'])) $where[] = 't.id = ' . (int) $f['id'];
        if (!empty($f['supplier_id'])) $where[] = 't.supplier_id = ' . (int) $f['supplier_id'];
        $from = pph_norm_date($f['from'] ?? '');
        $to   = pph_norm_date($f['to'] ?? '');
        if ($from !== '') $where[] = "t.ticket_date >= '" . escape_string($from) . "'";
        if ($to !== '')   $where[] = "t.ticket_date <= '" . escape_string($to) . "'";
        return $where;
    }

    /** Phiếu có khớp từ khoá (KHÔNG DẤU) trong diễn giải / tên nhà cung cấp không. $needle đã qua pph_fold(). */
    function pph_ticket_matches($t, $needle)
    {
        return strpos(pph_fold($t['description'] . ' ' . $t['supplier_name'] . ' ' . $t['supplier_short']), $needle) !== false;
    }

    /**
     * Danh sách phiếu ảnh (KHÔNG phân trang, tối đa `limit`) — dùng khi cần nhiều phiếu một lượt (vd kiểm thử).
     * $f: kind, supplier_id, from (Y-m-d), to (Y-m-d), q (từ khoá — lọc ở PHP), id (lấy đúng 1 phiếu), limit.
     * Màn hình dùng pph_tickets_page().
     */
    function pph_tickets_list(array $f = [])
    {
        pph_ensure_tables();
        $kind  = pph_kind($f['kind'] ?? 'purchase');
        $limit = max(1, min(1000, (int) ($f['limit'] ?? PPH_LIST_LIMIT)));
        $rows = db_fetch_array(
            "SELECT t.* FROM pph_tickets t WHERE " . implode(' AND ', pph_ticket_where($f, $kind))
            . " ORDER BY t.ticket_date DESC, t.id DESC LIMIT $limit"
        ) ?: [];
        $out = pph_build($rows, $kind);

        $q = trim((string) ($f['q'] ?? ''));
        if ($q !== '') {
            $needle = pph_fold($q);
            $out = array_values(array_filter($out, function ($t) use ($needle) { return pph_ticket_matches($t, $needle); }));
        }
        return $out;
    }

    /**
     * MỘT TRANG lịch sử, phân trang phía máy chủ (số dòng 10 / 20 / 50 / 100) — phiếu cũ không bao giờ bị khuất vì giới hạn tải.
     * $f: như pph_tickets_list + page (từ 1), per_page, focus_id (nếu có: nhảy tới ĐÚNG TRANG chứa phiếu đó — dùng sau khi lưu,
     *     vì phiếu mới lập cho ngày cũ không nằm ở trang 1).
     * Trả {tickets[], total, page, pages, per_page}; page vượt quá số trang thì lùi về trang cuối.
     *
     * Không có từ khoá: đếm + LIMIT/OFFSET trong SQL, chỉ dựng đúng các phiếu của trang.
     * Có từ khoá: diễn giải là chuỗi tính (gồm tên hàng của phiếu nhập mua) nên không lọc được bằng SQL -> dựng tối đa
     * PPH_KEYWORD_SCAN phiếu MỚI NHẤT khớp các điều kiện còn lại, lọc ở PHP rồi mới cắt trang.
     */
    function pph_tickets_page(array $f = [])
    {
        pph_ensure_tables();
        $kind  = pph_kind($f['kind'] ?? 'purchase');
        $per   = (int) ($f['per_page'] ?? 10);
        if (!in_array($per, [10, 20, 50, 100], true)) $per = 10;
        $page  = max(1, (int) ($f['page'] ?? 1));
        $focus = (int) ($f['focus_id'] ?? 0);
        $wsql  = implode(' AND ', pph_ticket_where($f, $kind));
        $q     = trim((string) ($f['q'] ?? ''));

        if ($q === '') {
            $total = (int) (db_fetch_row("SELECT COUNT(*) AS n FROM pph_tickets t WHERE $wsql")['n'] ?? 0);
            $pages = max(1, (int) ceil($total / $per));
            if ($focus > 0) {
                $row = db_fetch_row("SELECT t.ticket_date, t.id FROM pph_tickets t WHERE $wsql AND t.id = $focus");
                if ($row) {
                    // Số phiếu đứng TRƯỚC phiếu này theo thứ tự hiển thị (ngày mới trước, cùng ngày thì id lớn trước).
                    $d = escape_string((string) $row['ticket_date']);
                    $before = (int) (db_fetch_row(
                        "SELECT COUNT(*) AS n FROM pph_tickets t WHERE $wsql AND (t.ticket_date > '$d' OR (t.ticket_date = '$d' AND t.id > " . (int) $row['id'] . "))"
                    )['n'] ?? 0);
                    $page = intdiv($before, $per) + 1;
                }
            }
            if ($page > $pages) $page = $pages;
            $off  = ($page - 1) * $per;
            $rows = db_fetch_array(
                "SELECT t.* FROM pph_tickets t WHERE $wsql ORDER BY t.ticket_date DESC, t.id DESC LIMIT $per OFFSET $off"
            ) ?: [];
            return ['tickets' => pph_build($rows, $kind), 'total' => $total, 'page' => $page, 'pages' => $pages, 'per_page' => $per];
        }

        $rows   = db_fetch_array(
            "SELECT t.* FROM pph_tickets t WHERE $wsql ORDER BY t.ticket_date DESC, t.id DESC LIMIT " . PPH_KEYWORD_SCAN
        ) ?: [];
        $needle = pph_fold($q);
        $all    = array_values(array_filter(pph_build($rows, $kind), function ($t) use ($needle) { return pph_ticket_matches($t, $needle); }));
        $total  = count($all);
        $pages  = max(1, (int) ceil($total / $per));
        if ($focus > 0) {
            foreach ($all as $i => $t) { if ((int) $t['id'] === $focus) { $page = intdiv($i, $per) + 1; break; } }
        }
        if ($page > $pages) $page = $pages;
        return ['tickets' => array_slice($all, ($page - 1) * $per, $per), 'total' => $total, 'page' => $page, 'pages' => $pages, 'per_page' => $per];
    }

    function pph_ticket_payload($id)
    {
        $id = (int) $id;
        if ($id <= 0) return null;
        $row = pph_ticket_get($id);
        if (!$row) return null;
        $b = pph_build([$row], $row['kind']);
        return $b ? $b[0] : null;
    }

    /** Dựng hàng loạt (gộp truy vấn) — mỗi phiếu: NCC, ảnh (kể cả HDMH của phiếu nhập khớp), mô tả, thu chi đã nối, người tạo. */
    function pph_build(array $rows, $kind)
    {
        if (!$rows) return [];
        $kind = pph_kind($kind);
        $ids  = pph_int_list(array_map(function ($r) { return $r['id']; }, $rows));

        // --- NCC
        $sup_ids = pph_int_list(array_map(function ($r) { return $r['supplier_id']; }, $rows));
        $sups = [];
        if ($sup_ids) {
            $tbl = $kind === 'expense' ? 'pph_expense_suppliers' : 'suppliers';
            foreach (db_fetch_array("SELECT id, supplier_name, short_name FROM $tbl WHERE id IN (" . implode(',', $sup_ids) . ")") ?: [] as $s) {
                $sups[(int) $s['id']] = pph_supplier_row($s);
            }
        }

        // --- ảnh của phiếu (riêng + tham chiếu HDMH còn tồn tại)
        $files = [];
        foreach (db_fetch_array(
            "SELECT f.id, f.ticket_id, f.file_url, f.file_name, f.wri_id, f.created_at, w.id AS w_ok
               FROM pph_files f LEFT JOIN warehouse_receipt_invoices w ON w.id = f.wri_id
              WHERE f.ticket_id IN (" . implode(',', $ids) . ") ORDER BY f.id ASC") ?: [] as $f) {
            if ((int) $f['wri_id'] > 0 && (int) $f['w_ok'] <= 0) continue;           // HDMH đã bị xoá bên phiếu nhập mua
            $files[(int) $f['ticket_id']][] = [
                'key' => 'p' . (int) $f['id'], 'src' => 'pph', 'id' => (int) $f['id'],
                'url' => (string) $f['file_url'], 'name' => (string) $f['file_name'],
                'is_image' => pph_is_image_url($f['file_url']),
                'from_receipt' => (int) $f['wri_id'] > 0,
            ];
        }

        // --- chỉ với purchase: phiếu nhập mua khớp ngày + NCC, CHIA cho từng phiếu ảnh (mô tả + HDMH chưa được tham chiếu)
        $mine     = [];      // ticket_id => [invoice_id, ...] phiếu nhập mua thuộc phiếu ảnh này (pph_split_receipts)
        $items    = [];      // invoice_id => [item rows]
        $wri_free = [];      // invoice_id => [wri rows chưa ai tham chiếu]
        if ($kind === 'purchase') {
            $dates = []; $sids = [];
            foreach ($rows as $r) {
                if ((int) $r['supplier_id'] > 0) { $dates[$r['ticket_date']] = true; $sids[(int) $r['supplier_id']] = true; }
            }
            if ($dates && $sids) {
                $dq = "'" . implode("','", array_map('escape_string', array_keys($dates))) . "'";
                $invs = db_fetch_array(
                    "SELECT i.id, i.supplier_id, DATE(i.created_at) AS d, w.id AS wr_id
                       FROM stock_import_invoices i LEFT JOIN warehouse_receipts w ON w.import_invoice_id = i.id
                      WHERE i.supplier_id IN (" . implode(',', array_keys($sids)) . ") AND DATE(i.created_at) IN ($dq)
                      ORDER BY i.id ASC") ?: [];
                $inv_of = [];      // "date|sid" => [invoice_id => true] (theo thứ tự id)
                $wr_inv = [];      // wr_id => invoice_id
                $all_inv = [];     // invoice_id => true
                foreach ($invs as $i) {
                    $inv_of[$i['d'] . '|' . (int) $i['supplier_id']][(int) $i['id']] = true;
                    $all_inv[(int) $i['id']] = true;
                    if ((int) $i['wr_id'] > 0) $wr_inv[(int) $i['wr_id']] = (int) $i['id'];
                }
                if ($all_inv) {
                    foreach (pph_receipt_items(array_keys($all_inv)) as $it) {
                        $items[(int) $it['import_invoice_id']][] = $it;
                    }
                }
                if ($wr_inv) {
                    $refd = [];
                    foreach (db_fetch_array("SELECT wri_id FROM pph_files WHERE wri_id IS NOT NULL") ?: [] as $x) $refd[(int) $x['wri_id']] = true;
                    foreach (db_fetch_array(
                        "SELECT id, wr_id, file_url, created_at FROM warehouse_receipt_invoices
                          WHERE type = 'purchase_invoice' AND wr_id IN (" . implode(',', array_keys($wr_inv)) . ") ORDER BY id ASC") ?: [] as $w) {
                        if (isset($refd[(int) $w['id']])) continue;
                        $wri_free[$wr_inv[(int) $w['wr_id']]][] = $w;
                    }
                }
                // mọi phiếu ảnh của từng (ngày, NCC) — TOÀN BỘ, không chỉ trong trang đang xem — rồi chia phiếu nhập cho chúng
                $tk_of = [];
                foreach (db_fetch_array(
                    "SELECT id, ticket_date, supplier_id FROM pph_tickets
                      WHERE kind = 'purchase' AND supplier_id IN (" . implode(',', array_keys($sids)) . ") AND ticket_date IN ($dq)
                      ORDER BY id ASC") ?: [] as $x) {
                    $tk_of[$x['ticket_date'] . '|' . (int) $x['supplier_id']][] = (int) $x['id'];
                }
                foreach ($tk_of as $k => $tids) $mine += pph_split_receipts($tids, array_keys($inv_of[$k] ?? []));
            }
        }

        // --- thu chi đã nối (expense)
        $cash = [];
        if ($kind === 'expense') {
            $cids = pph_int_list(array_map(function ($r) { return $r['cash_id']; }, $rows));
            if ($cids) {
                foreach (db_fetch_array("SELECT id, description, transaction_type, account_name, amount, created_at
                                           FROM cash_transactions WHERE id IN (" . implode(',', $cids) . ")") ?: [] as $c) {
                    $cash[(int) $c['id']] = [
                        'id' => (int) $c['id'], 'description' => (string) $c['description'],
                        'type' => (string) $c['transaction_type'], 'account' => (string) $c['account_name'],
                        'amount' => (float) $c['amount'], 'date_vn' => pph_date_vn($c['created_at']),
                    ];
                }
            }
        }

        $users = pph_users_map(array_map(function ($r) { return $r['created_by']; }, $rows));

        $out = [];
        foreach ($rows as $r) {
            $tid = (int) $r['id'];
            $sid = (int) $r['supplier_id'];
            $sup = $sid > 0 ? ($sups[$sid] ?? null) : null;
            $fl  = $files[$tid] ?? [];
            $its = [];                                   // dòng hàng của các phiếu nhập mua thuộc RIÊNG phiếu ảnh này
            foreach ($mine[$tid] ?? [] as $iv) {         // chỉ có với purchase đã chọn NCC
                foreach ($items[$iv] ?? [] as $it) $its[] = $it;
                foreach ($wri_free[$iv] ?? [] as $w) {   // HDMH chưa tham chiếu: hiện cùng phiếu ảnh nhận phiếu nhập đó
                    $fl[] = ['key' => 'w' . (int) $w['id'], 'src' => 'wri', 'id' => (int) $w['id'],
                             'url' => (string) $w['file_url'], 'name' => basename((string) $w['file_url']),
                             'is_image' => pph_is_image_url($w['file_url']), 'from_receipt' => true];
                }
            }
            $c = ((int) $r['cash_id'] > 0) ? ($cash[(int) $r['cash_id']] ?? null) : null;
            $u = $users[(int) $r['created_by']] ?? ['name' => '', 'avatar' => ''];
            $out[] = [
                'id'             => $tid,
                'kind'           => $kind,
                'date'           => (string) $r['ticket_date'],
                'date_vn'        => pph_date_vn($r['ticket_date']),
                'supplier_id'    => $sid,
                'supplier_name'  => $sup ? $sup['name'] : '',
                'supplier_short' => $sup ? $sup['short'] : '',
                'description'    => pph_make_description($kind, $r['ticket_date'], $sup ? $sup['name'] : '', $its, $c),
                'has_receipt'    => !empty($mine[$tid]),
                'files'          => $fl,
                'file_count'     => count($fl),
                'cash_id'        => (int) $r['cash_id'],
                'cash'           => $c,
                'by_id'          => (int) $r['created_by'],
                'by_name'        => $u['name'],
                'by_avatar'      => $u['avatar'],
                'created_at'     => (string) $r['created_at'],
                'created_text'   => date('H:i d/m/Y', strtotime((string) $r['created_at'])),
                'created_time'   => date('H:i', strtotime((string) $r['created_at'])),
            ];
        }
        return $out;
    }

    /* ============================================================
     *  NHẬP THU CHI <-> PHIẾU ẢNH (kind = 'expense')
     * ============================================================ */

    /** Số ảnh đính kèm theo từng dòng thu chi -> [cash_id => ['count'=>, 'ticket_id'=>]] (1 truy vấn cho cả trang lịch sử). */
    function pph_cash_counts(array $cash_ids)
    {
        $ids = pph_int_list($cash_ids);
        if (!$ids) return [];
        pph_ensure_tables();
        $rows = db_fetch_array(
            "SELECT t.cash_id, MIN(t.id) AS ticket_id, COUNT(f.id) AS n
               FROM pph_tickets t LEFT JOIN pph_files f ON f.ticket_id = t.id
              WHERE t.kind = 'expense' AND t.cash_id IN (" . implode(',', $ids) . ")
              GROUP BY t.cash_id") ?: [];
        $out = [];
        foreach ($rows as $r) $out[(int) $r['cash_id']] = ['count' => (int) $r['n'], 'ticket_id' => (int) $r['ticket_id']];
        return $out;
    }

    /** Ảnh của 1 dòng thu chi (gộp mọi phiếu ảnh đã nối với nó). */
    function pph_cash_files($cash_id)
    {
        $cash_id = (int) $cash_id;
        if ($cash_id <= 0) return [];
        pph_ensure_tables();
        $out = [];
        foreach (db_fetch_array("SELECT id FROM pph_tickets WHERE kind = 'expense' AND cash_id = $cash_id ORDER BY id ASC") ?: [] as $t) {
            $p = pph_ticket_payload((int) $t['id']);
            if ($p) foreach ($p['files'] as $f) { $f['ticket_id'] = $p['id']; $out[] = $f; }
        }
        return $out;
    }

    /**
     * Đính ảnh vào 1 dòng thu chi: dùng phiếu ảnh (expense) đã nối với dòng này, chưa có thì tạo mới (ngày = ngày của
     * dòng thu chi, chưa có NCC — có thể chọn NCC sau ở view Hình ảnh mua hàng). Trả ['ticket_id', 'saved', 'errors'].
     */
    function pph_cash_attach($cash_id, $files, $user_id)
    {
        $cash_id = (int) $cash_id;
        pph_ensure_tables();
        $c = $cash_id > 0 ? db_fetch_row("SELECT id, created_at FROM cash_transactions WHERE id = $cash_id LIMIT 1") : null;
        if (!$c) return ['ticket_id' => 0, 'saved' => [], 'errors' => ['Không tìm thấy phiếu thu chi.']];
        $t = db_fetch_row("SELECT id FROM pph_tickets WHERE kind = 'expense' AND cash_id = $cash_id ORDER BY id ASC LIMIT 1");
        $tid = $t ? (int) $t['id'] : pph_ticket_create('expense', date('Y-m-d', strtotime((string) $c['created_at'])), 0, (int) $user_id, $cash_id);
        $res = pph_files_add($tid, $files, (int) $user_id);
        $res['ticket_id'] = $tid;
        // Phiếu vừa tạo mà không lưu được ảnh nào -> bỏ phiếu rỗng để lịch sử không có phiếu ma.
        if (!$t && !$res['saved']) { db_delete('pph_tickets', "id = $tid"); $res['ticket_id'] = 0; }
        return $res;
    }

    /** Dòng thu chi gần đây để NỐI THỦ CÔNG (modal "Liên kết"). Trả kèm số phiếu ảnh đã nối. */
    function pph_cash_recent($q = '', $limit = 60)
    {
        pph_ensure_tables();
        $limit = max(1, min(200, (int) $limit));
        $w = "c.transaction_type = 'Chi'";
        $q = trim((string) $q);
        if ($q !== '') $w .= " AND c.description LIKE '%" . escape_string($q) . "%'";
        $rows = db_fetch_array(
            "SELECT c.id, c.description, c.transaction_type, c.account_name, c.amount, c.created_at,
                    (SELECT COUNT(*) FROM pph_tickets t WHERE t.kind = 'expense' AND t.cash_id = c.id) AS linked
               FROM cash_transactions c WHERE $w
              ORDER BY c.created_at DESC, c.id DESC LIMIT $limit") ?: [];
        return array_map(function ($r) {
            return ['id' => (int) $r['id'], 'description' => (string) $r['description'], 'account' => (string) $r['account_name'],
                    'amount' => (float) $r['amount'], 'date_vn' => pph_date_vn($r['created_at']), 'linked' => (int) $r['linked']];
        }, $rows);
    }

    /** Nối (cash_id > 0) / bỏ nối (cash_id = 0) phiếu ảnh chi phí với 1 dòng thu chi. */
    function pph_ticket_link_cash($ticket_id, $cash_id, $user_id)
    {
        $t = pph_ticket_get($ticket_id);
        if (!$t || $t['kind'] !== 'expense') return ['ok' => false, 'message' => 'Chỉ nối được phiếu ở tab Chi phí.'];
        $cash_id = (int) $cash_id;
        if ($cash_id > 0 && !db_fetch_row("SELECT id FROM cash_transactions WHERE id = $cash_id LIMIT 1")) {
            return ['ok' => false, 'message' => 'Không tìm thấy khoản chi này (có thể đã bị xoá).'];
        }
        db_update('pph_tickets', [
            'cash_id'    => $cash_id > 0 ? $cash_id : null,
            'updated_by' => (int) $user_id,
            'updated_at' => pph_now(),
        ], 'id = ' . (int) $t['id']);
        return ['ok' => true];
    }

    /** Khoản thu chi bị xoá -> các phiếu ảnh đã nối chỉ mất liên kết (ảnh còn nguyên). */
    function pph_unlink_cash($cash_id)
    {
        $cash_id = (int) $cash_id;
        if ($cash_id <= 0) return;
        pph_ensure_tables();
        db_query("UPDATE pph_tickets SET cash_id = NULL WHERE cash_id = $cash_id");
    }
}
