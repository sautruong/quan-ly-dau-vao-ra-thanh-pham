<?php
/**
 * production_reminder — NHẮC NHỞ NHẬP SẢN LƯỢNG SẢN XUẤT.
 *
 * User chốt 5/8/2026: "cài đặt nhắc nhở gồm chọn thời gian (ví dụ 17:00 - không tính chủ nhật);
 * nếu sang view /inventory_management/dashboard chưa thấy phát sinh dữ liệu trong ngày thì đẩy
 * chuông nhắc admin, hoặc chọn nhắc vào chat chỉ định user hoặc nhóm chat cụ thể: tài khoản
 * Safe King sẽ phát tin nhắn này." — và chốt thêm: HAI Ô TICK ĐỘC LẬP, bật cả hai cùng lúc được.
 *
 * ==============================================================================
 * VÌ SAO KHÔNG CẦN POLLER RIÊNG
 * ==============================================================================
 * Khác YC1 (xuất kế hoạch — phải CHỤP ẢNH nên cần trình duyệt của đúng một người), việc này
 * thuần server: chỉ đọc DB rồi tạo thông báo. Vì vậy `prm_run_sweep()` được gọi ĐI NHỜ trong
 * endpoint `report/auto_report_due_check` — endpoint đó đã được poller toàn cục
 * (public/js/shared/auto_report_poller.js, nhúng ở layout/chat-widget.php) gọi đều đặn cho MỌI
 * user đang đăng nhập. Thêm một poller thứ hai chỉ để chạy vài câu SELECT là phí.
 *
 * Hệ quả cần biết: KHÔNG ai online thì không có nhịp nào chạy → lời nhắc trượt sang lúc có người
 * mở app. Chấp nhận được, vì bản thân lời nhắc là để nhắc NGƯỜI ĐANG LÀM VIỆC.
 *
 * Prefix prm_*. Bảng tự tạo qua prm_ensure_tables().
 */

if (date_default_timezone_get() !== 'Asia/Ho_Chi_Minh') {
    date_default_timezone_set('Asia/Ho_Chi_Minh');
}

require_once __DIR__ . '/notifications.php';

if (!function_exists('prm_ensure_tables')) {

    /** Loại chứng từ mà view "Nhập sản lượng sản xuất" ghi ra (khoá cứng ở dashboardAction). */
    if (!defined('PRM_TYPE_IMPORT')) {
        define('PRM_TYPE_IMPORT', 'fg_receipt_production');
    }

    /* ============================================================
     *  SCHEMA
     * ============================================================ */

    function prm_ensure_tables()
    {
        static $done = false;
        if ($done) return;
        $done = true;

        db_query("CREATE TABLE IF NOT EXISTS production_reminder_configs (
            id                    INT(11) NOT NULL AUTO_INCREMENT,
            is_active             TINYINT(1) NOT NULL DEFAULT 1,
            /* Giờ bắt đầu nhắc trong ngày. */
            remind_time           TIME NOT NULL DEFAULT '17:00:00',
            /* 1 = bỏ qua chủ nhật (mặc định, đúng yêu cầu user). */
            skip_sunday           TINYINT(1) NOT NULL DEFAULT 1,
            /* HAI ĐƯỜNG NHẮC ĐỘC LẬP — bật cả hai cùng lúc được (user chốt). */
            notify_bell           TINYINT(1) NOT NULL DEFAULT 1,
            notify_chat           TINYINT(1) NOT NULL DEFAULT 0,
            chat_recipient_type   ENUM('users','group') NOT NULL DEFAULT 'users',
            chat_recipient_user_ids TEXT DEFAULT NULL,
            chat_recipient_conversation_id INT(11) NOT NULL DEFAULT 0,
            /* Câu nhắc tuỳ biến; rỗng = dùng câu mặc định. */
            message               VARCHAR(500) DEFAULT NULL,
            /* Chốt đã nhắc trong ngày — mỗi ngày nhắc ĐÚNG 1 LẦN, không rả rích mỗi nhịp poll. */
            last_notified_date    DATE DEFAULT NULL,
            last_notified_at      DATETIME DEFAULT NULL,
            created_by            INT(11) NOT NULL DEFAULT 0,
            created_at            DATETIME NOT NULL,
            updated_at            DATETIME NOT NULL,
            deleted_at            DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_active (is_active)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    }

    /* ============================================================
     *  TIỆN ÍCH
     * ============================================================ */

    function prm_today() { return date('Y-m-d'); }
    function prm_now()   { return date('Y-m-d H:i:s'); }

    function prm_normalize_time($t)
    {
        $t = trim((string) $t);
        if ($t === '') return '';
        if (preg_match('/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/', $t, $m)) {
            $h = (int) $m[1]; $i = (int) $m[2]; $s = isset($m[3]) ? (int) $m[3] : 0;
            if ($h > 23 || $i > 59 || $s > 59) return '';
            return sprintf('%02d:%02d:%02d', $h, $i, $s);
        }
        return '';
    }

    function prm_recipient_user_ids($cfg)
    {
        $raw = (string) ($cfg['chat_recipient_user_ids'] ?? '');
        if ($raw === '') return [];
        $arr = json_decode($raw, true);
        if (!is_array($arr)) return [];
        $out = [];
        foreach ($arr as $v) { $v = (int) $v; if ($v > 0) $out[] = $v; }
        return array_values(array_unique($out));
    }

    /* ============================================================
     *  ĐỌC / GHI CẤU HÌNH
     * ============================================================ */

    function prm_config()
    {
        prm_ensure_tables();
        $row = db_fetch_row("SELECT * FROM production_reminder_configs WHERE deleted_at IS NULL ORDER BY id ASC LIMIT 1");
        return $row ?: null;
    }

    /**
     * Lưu cấu hình. ĐỔI GIỜ = mở khoá nhắc lại trong ngày (cùng bài học với auto_report /
     * plan_auto_export: không xoá mốc `last_notified_date` thì sửa giờ xong phải đợi hôm sau).
     */
    function prm_save($in, $actor_id = 0)
    {
        prm_ensure_tables();

        $time = prm_normalize_time($in['remind_time'] ?? '');
        if ($time === '') return ['ok' => false, 'error' => 'Giờ nhắc không hợp lệ (định dạng HH:MM).'];

        $bell = !empty($in['notify_bell']);
        $chat = !empty($in['notify_chat']);
        if (!$bell && !$chat) {
            return ['ok' => false, 'error' => 'Chọn ít nhất một cách nhắc: đẩy chuông hoặc nhắn chat.'];
        }

        $type = (($in['chat_recipient_type'] ?? 'users') === 'group') ? 'group' : 'users';
        $uids = [];
        $cid  = 0;
        if ($chat) {
            if ($type === 'group') {
                $cid = (int) ($in['chat_recipient_conversation_id'] ?? 0);
                if ($cid <= 0) return ['ok' => false, 'error' => 'Chưa chọn nhóm chat nhận lời nhắc.'];
            } else {
                $raw = $in['chat_recipient_user_ids'] ?? [];
                if (is_string($raw)) $raw = json_decode($raw, true) ?: [];
                foreach ((array) $raw as $v) { $v = (int) $v; if ($v > 0) $uids[] = $v; }
                $uids = array_values(array_unique($uids));
                if (!$uids) return ['ok' => false, 'error' => 'Chưa chọn người nhận lời nhắc.'];
            }
        }

        $data = [
            'is_active'                      => !empty($in['is_active']) ? 1 : 0,
            'remind_time'                    => $time,
            'skip_sunday'                    => !empty($in['skip_sunday']) ? 1 : 0,
            'notify_bell'                    => $bell ? 1 : 0,
            'notify_chat'                    => $chat ? 1 : 0,
            'chat_recipient_type'            => $type,
            'chat_recipient_user_ids'        => $uids ? json_encode($uids) : null,
            'chat_recipient_conversation_id' => $cid,
            'message'                        => trim((string) ($in['message'] ?? '')) ?: null,
            'updated_at'                     => prm_now(),
        ];

        $cur = prm_config();
        if ($cur) {
            if ((string) $cur['remind_time'] !== $time) {
                $data['last_notified_date'] = null;
                $data['last_notified_at']   = null;
            }
            db_update('production_reminder_configs', $data, 'id = ' . (int) $cur['id']);
            return ['ok' => true, 'id' => (int) $cur['id']];
        }

        $data['created_by'] = (int) $actor_id;
        $data['created_at'] = prm_now();
        $id = (int) db_insert('production_reminder_configs', $data);
        return $id > 0 ? ['ok' => true, 'id' => $id] : ['ok' => false, 'error' => 'Không lưu được cấu hình.'];
    }

    /* ============================================================
     *  HÔM NAY ĐÃ NHẬP SẢN LƯỢNG CHƯA
     * ============================================================ */

    /**
     * Hỏi thẳng SỔ GỐC `stock_imports`.
     *
     * VÌ SAO KHÔNG HỎI `finished_product_production_data`: bảng đó là bảng TỔNG HỢP, khoá theo
     * (product_id, ngày) và có thể còn dòng cũ với quantity = 0 do thao tác gỡ sản phẩm — đếm ở
     * đó phải kèm `quantity > 0` mới đúng, dễ sai. `stock_imports` có 1 dòng cho mỗi lần ghi
     * thật, đúng nghĩa câu hỏi "hôm nay có ai nhập gì chưa".
     *
     * `created_at` ở stock_imports là NGÀY NGHIỆP VỤ người dùng chọn ở ô "Ngày giờ ghi" (không
     * phải giờ INSERT) — đúng thứ cần so, nhưng vì có phần giờ nên phải bọc DATE().
     */
    function prm_has_production_on($date = null)
    {
        $d = $date ?: prm_today();
        $safe = escape_string(date('Y-m-d', strtotime($d)));
        $row = db_fetch_row(
            "SELECT COUNT(*) AS c FROM stock_imports
              WHERE type_import = '" . PRM_TYPE_IMPORT . "'
                AND DATE(created_at) = '{$safe}'"
        );
        return $row && (int) $row['c'] > 0;
    }

    /* ============================================================
     *  SO KHỚP "NHẬP SẢN LƯỢNG" VỚI "KẾ HOẠCH SẢN XUẤT HẰNG NGÀY"
     *
     *  User chốt 15/12/2026: sau giờ nhắc, danh sách SẢN PHẨM đã nhập ở view "Nhập sản lượng sản
     *  xuất" mà KHỚP danh sách sản phẩm trong "Kế hoạch sản xuất hằng ngày" thì KHÔNG đẩy chuông;
     *  hai danh sách không khớp thì đẩy chuông cho admin. So theo TẬP sản phẩm (không so số lượng).
     *
     *  Danh sách kế hoạch của ngày D lấy ở đâu: bảng production_plans KHÔNG có cột ngày — nó chỉ chứa
     *  kế hoạch ĐANG chạy (lần công bố gần nhất). Nên:
     *    · kế hoạch đang chạy đúng là của ngày D  → đọc production_plans (đã gồm sản phẩm nhân viên
     *      thêm / admin gỡ trong ngày);
     *    · kế hoạch ngày D+1 đã được công bố trước giờ nhắc (production_plans đã bị thay) → đọc bản
     *      gốc của ngày D ở long_term_production_plans.
     * ============================================================ */

    /** Ngày của kế hoạch hằng ngày ĐANG nằm trong production_plans (card công bố gần nhất).
     *  Cùng nguồn với ltpn_current_plan_date() nhưng không nạp thư viện đó. '' nếu chưa rõ. */
    function prm_current_plan_date()
    {
        if (!db_fetch_row("SHOW TABLES LIKE 'ltp_share_state'")) return '';
        $r = db_fetch_row(
            "SELECT plan_date FROM ltp_share_state
              WHERE shared_at IS NOT NULL
              ORDER BY last_change_at DESC, shared_at DESC LIMIT 1"
        );
        return ($r && !empty($r['plan_date'])) ? (string) $r['plan_date'] : '';
    }

    /** Đủ bảng để so khớp không (thiếu bảng thì db_query in lỗi + exit, làm hỏng cả nhịp poll chung). */
    function prm_compare_ready()
    {
        static $ok = null;
        if ($ok !== null) return $ok;
        $ok = true;
        foreach (['production_plans', 'long_term_production_plans', 'stock_imports', 'products'] as $t) {
            if (!db_fetch_row("SHOW TABLES LIKE '" . escape_string($t) . "'")) { $ok = false; break; }
        }
        return $ok;
    }

    /** [product_id => tên thường gọi] từ kết quả truy vấn có cột pid, name. */
    function prm_rows_to_map($rows)
    {
        $m = [];
        foreach (($rows ?: []) as $r) {
            $pid = (int) $r['pid'];
            if ($pid <= 0) continue;
            $name = trim((string) ($r['name'] ?? ''));
            $m[$pid] = $name !== '' ? $name : ('SP #' . $pid);
        }
        return $m;
    }

    /** Sản phẩm của "Kế hoạch sản xuất hằng ngày" ứng với ngày $date (số lượng kế hoạch > 0). */
    function prm_plan_products($date)
    {
        $d    = date('Y-m-d', strtotime($date));
        $name = "COALESCE(NULLIF(p.common_product_name, ''), p.product_name)";
        if (prm_current_plan_date() === $d) {
            $rows = db_fetch_array(
                "SELECT pp.product_id AS pid, MAX($name) AS name
                   FROM production_plans pp
                   LEFT JOIN products p ON p.id = pp.product_id
                  WHERE pp.quantity > 0
                  GROUP BY pp.product_id"
            );
        } else {
            $safe = escape_string($d);
            $rows = db_fetch_array(
                "SELECT l.product_id AS pid, MAX($name) AS name
                   FROM long_term_production_plans l
                   LEFT JOIN products p ON p.id = l.product_id
                  WHERE l.plan_date = '{$safe}' AND l.quantity > 0
                  GROUP BY l.product_id"
            );
        }
        return prm_rows_to_map($rows);
    }

    /** Sản phẩm đã nhập ở view "Nhập sản lượng sản xuất" trong ngày $date (số lượng > 0). */
    function prm_output_products($date)
    {
        $safe = escape_string(date('Y-m-d', strtotime($date)));
        $name = "COALESCE(NULLIF(p.common_product_name, ''), p.product_name)";
        $rows = db_fetch_array(
            "SELECT si.product_id AS pid, MAX($name) AS name
               FROM stock_imports si
               LEFT JOIN products p ON p.id = si.product_id
              WHERE si.type_import = '" . PRM_TYPE_IMPORT . "'
                AND DATE(si.created_at) = '{$safe}'
                AND si.product_id IS NOT NULL
                AND si.quantity > 0
              GROUP BY si.product_id"
        );
        return prm_rows_to_map($rows);
    }

    /** So hai danh sách của ngày $date. 'match' = true khi hai tập sản phẩm bằng nhau. */
    function prm_compare_lists($date = null)
    {
        $d       = $date ?: prm_today();
        $plan    = prm_plan_products($d);
        $out     = prm_output_products($d);
        $missing = array_diff_key($plan, $out);   // có trong kế hoạch, chưa nhập
        $extra   = array_diff_key($out, $plan);   // đã nhập, không có trong kế hoạch
        return [
            'date'    => $d,
            'plan'    => $plan,
            'out'     => $out,
            'missing' => $missing,
            'extra'   => $extra,
            'match'   => !$missing && !$extra,
        ];
    }

    /** "A, B, C và N sản phẩm khác" — tối đa $max tên. */
    function prm_list_names(array $map, $max = 5)
    {
        $names = array_values($map);
        sort($names);
        $s = implode(', ', array_slice($names, 0, $max));
        if (count($names) > $max) $s .= ' và ' . (count($names) - $max) . ' sản phẩm khác';
        return $s;
    }

    /** Nội dung chuông/chat khi hai danh sách không khớp. */
    function prm_mismatch_text(array $cmp, $cfg)
    {
        $head = trim((string) ($cfg['message'] ?? ''));
        if ($head === '') {
            $head = 'Đến ' . date('H:i', strtotime($cfg['remind_time'])) . ' ngày ' . date('d/m/Y', strtotime($cmp['date']))
                  . ' danh sách nhập sản lượng sản xuất không khớp kế hoạch sản xuất hằng ngày.';
        }
        $parts = [];
        if ($cmp['missing']) {
            $parts[] = 'Có trong kế hoạch nhưng chưa nhập (' . count($cmp['missing']) . '): ' . prm_list_names($cmp['missing']) . '.';
        }
        if ($cmp['extra']) {
            $parts[] = 'Đã nhập nhưng không có trong kế hoạch (' . count($cmp['extra']) . '): ' . prm_list_names($cmp['extra']) . '.';
        }
        return trim($head . ' ' . implode(' ', $parts));
    }

    /* ============================================================
     *  QUÉT + NHẮC
     * ============================================================ */

    /**
     * Gọi đi nhờ trong endpoint poll toàn cục. Rẻ: thoát sớm ở 4 điều kiện đầu, chỉ chạm DB
     * đếm sản lượng khi thật sự đã tới giờ và chưa nhắc hôm nay.
     */
    function prm_run_sweep()
    {
        $cfg = prm_config();
        if (!$cfg || empty($cfg['is_active'])) return;
        if (!empty($cfg['skip_sunday']) && (int) date('w') === 0) return;
        if ((string) $cfg['last_notified_date'] === prm_today()) return;
        if (time() < strtotime(prm_today() . ' ' . $cfg['remind_time'])) return;

        // Hai danh sách (nhập sản lượng ↔ kế hoạch sản xuất hằng ngày) KHỚP → không nhắc, và CHỐT LUÔN
        // là "xong việc hôm nay" để các nhịp poll sau không phải so lại suốt buổi tối. (15/12/2026)
        // Thiếu bảng thì lùi về cách cũ (chỉ hỏi "hôm nay đã có ai nhập chưa") thay vì làm vỡ nhịp poll.
        $text  = '';
        $title = 'Nhập sản lượng không khớp kế hoạch sản xuất';
        if (prm_compare_ready()) {
            $cmp = prm_compare_lists(prm_today());
            $done = $cmp['match'];
            if (!$done) {
                $text = prm_mismatch_text($cmp, $cfg);
                if (!$cmp['out']) $title = 'Chưa nhập sản lượng sản xuất hôm nay';
            }
        } else {
            $done = prm_has_production_on();
            if (!$done) {
                $title = 'Chưa nhập sản lượng sản xuất hôm nay';
                $text  = trim((string) ($cfg['message'] ?? ''));
                if ($text === '') {
                    $text = 'Đến ' . date('H:i', strtotime($cfg['remind_time'])) . ' ngày '
                          . date('d/m/Y') . ' vẫn chưa có ai nhập sản lượng sản xuất hôm nay.';
                }
            }
        }
        if ($done) {
            db_update('production_reminder_configs', [
                'last_notified_date' => prm_today(),
                'last_notified_at'   => prm_now(),
            ], 'id = ' . (int) $cfg['id']);
            return;
        }

        if (!empty($cfg['notify_bell'])) {
            notify_admins(
                $title,
                $text,
                'inventory_management/dashboard',
                'general'
            );
        }

        if (!empty($cfg['notify_chat'])) {
            prm_send_chat($cfg, $text);
        }

        db_update('production_reminder_configs', [
            'last_notified_date' => prm_today(),
            'last_notified_at'   => prm_now(),
        ], 'id = ' . (int) $cfg['id']);
    }

    /** Safe King phát lời nhắc vào chat (DM từng người, hoặc 1 nhóm). */
    function prm_send_chat($cfg, $text)
    {
        require_once __DIR__ . '/chat.php';
        require_once __DIR__ . '/chat_bot.php';
        chat_ensure_tables();
        chatbot_ensure_schema();

        $bot = (int) chatbot_user_id();
        if ($bot <= 0) return;

        $body = '⏰ ' . $text;

        if ((string) ($cfg['chat_recipient_type'] ?? 'users') === 'group') {
            $cid = (int) $cfg['chat_recipient_conversation_id'];
            if ($cid <= 0) return;
            // Safe King là tài khoản HỆ THỐNG — tự vào nhóm nếu chưa là thành viên, nếu không
            // tin nhắn ghi được nhưng mọi kiểm tra "có phải thành viên" ở nơi khác đều trượt.
            $has = db_num_rows("SELECT 1 FROM chat_participants WHERE conversation_id = {$cid} AND user_id = {$bot} LIMIT 1");
            if ($has <= 0) {
                db_insert('chat_participants', [
                    'conversation_id' => $cid,
                    'user_id'         => $bot,
                    'role'            => 'member',
                    'joined_at'       => prm_now(),
                ]);
            }
            chatbot_say($cid, $body);
            return;
        }

        foreach (prm_recipient_user_ids($cfg) as $uid) {
            if ((int) $uid === $bot) continue;
            $cid = (int) chatbot_open_conversation((int) $uid);
            if ($cid > 0) chatbot_say($cid, $body);
        }
    }
}
