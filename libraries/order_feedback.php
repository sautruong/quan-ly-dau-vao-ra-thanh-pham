<?php
/**
 * order_feedback — NHÀ MÁY phản hồi vào GHI CHÚ của chi nhánh trên 1 đơn hàng (2/12/2026).
 *
 *  - Thả emoji: mỗi người 1 emoji / đơn. Bấm đúng emoji mình đã thả = bỏ; bấm emoji khác = đổi.
 *  - Phản hồi: viết nhiều tin; tin hiện dưới ghi chú, chi nhánh (người đặt đơn) nhận CHUÔNG + thấy ở
 *    "Lịch sử đặt hàng của tôi" (sell_factory/order_history).
 *
 *  Chỉ áp cho đơn CÓ ghi chú của chi nhánh (câu mặc định của đơn thủ công không tính) và CÓ người đặt (user_id > 0)
 *  — đơn nhà máy tự nhập tay không có ai để nhận phản hồi.
 *
 *  Dùng chung cho 2 phía (order_management ghi, sell_factory chỉ đọc) nên đặt ở libraries/ và mọi hàm có guard
 *  function_exists (file được require_once từ nhiều nơi — tránh "Cannot redeclare").
 */
require_once __DIR__ . '/notifications.php';

if (!defined('OFB_EMOJIS')) {
    // Bộ emoji cho phép thả (kiểm cả ở máy chủ — không nhận ký tự lạ).
    define('OFB_EMOJIS', ['👍', '❤️', '😂', '😮', '🙏']);
}
if (!defined('OFB_NOTE_DEFAULT')) {
    // Câu hệ thống tự gán cho đơn nhà máy tự nhập — không phải ghi chú của ai (xem om_create_manual_order).
    define('OFB_NOTE_DEFAULT', 'Đơn thủ công (nhà máy tự nhập)');
}
if (!defined('OFB_LINK_HISTORY')) {
    define('OFB_LINK_HISTORY', '?mod=sell_factory&controllers=sell_factory&action=order_history');
}
if (!defined('OFB_LINK_FACTORY')) {
    // Chuông cho nhà máy khi chi nhánh trả lời: mở danh sách đơn hàng từ chi nhánh.
    define('OFB_LINK_FACTORY', '?mod=order_management&controllers=order_management&action=branch_orders');
}

if (!function_exists('ofb_ensure_tables')) {

    /** Tạo 2 bảng nếu chưa có (1 lần / request). utf8mb4 vì lưu emoji. */
    function ofb_ensure_tables()
    {
        static $done = false;
        if ($done) return;
        $done = true;
        db_query("CREATE TABLE IF NOT EXISTS order_note_reactions (
            id          INT(11) NOT NULL AUTO_INCREMENT,
            order_id    INT(11) NOT NULL,
            user_id     INT(11) NOT NULL,
            emoji       VARCHAR(24) NOT NULL,
            created_at  DATETIME NOT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uq_order_user (order_id, user_id),
            KEY idx_order (order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
        db_query("CREATE TABLE IF NOT EXISTS order_note_replies (
            id          INT(11) NOT NULL AUTO_INCREMENT,
            order_id    INT(11) NOT NULL,
            user_id     INT(11) NOT NULL,
            side        VARCHAR(8) NOT NULL DEFAULT 'factory',
            body        TEXT NOT NULL,
            created_at  DATETIME NOT NULL,
            PRIMARY KEY (id),
            KEY idx_order (order_id, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
        // Bảng tạo từ bản đầu (chưa có cột side: tin của nhà máy / của chi nhánh) -> bổ sung 1 lần; tin cũ đều là của nhà máy.
        if (!db_fetch_row("SHOW COLUMNS FROM order_note_replies LIKE 'side'")) {
            db_query("ALTER TABLE order_note_replies ADD side VARCHAR(8) NOT NULL DEFAULT 'factory' AFTER user_id");
        }
    }

    /** Ghi chú CỦA CHI NHÁNH của 1 đơn (rỗng nếu không có / chỉ là câu mặc định hệ thống). */
    function ofb_clean_note($note)
    {
        $n = trim((string) $note);
        return $n === OFB_NOTE_DEFAULT ? '' : $n;
    }

    /**
     * Đơn nhận phản hồi được không? Trả meta [id, user_id, customer_name, note] hoặc null.
     * (có ghi chú của chi nhánh + có người đặt)
     */
    function ofb_order_meta($order_id)
    {
        $id = (int) $order_id;
        if ($id <= 0) return null;
        $row = db_fetch_row("SELECT id, user_id, customer_name, note FROM factory_order_sales_history WHERE id = $id LIMIT 1");
        if (!$row) return null;
        if ((int) ($row['user_id'] ?? 0) <= 0) return null;
        if (ofb_clean_note($row['note'] ?? '') === '') return null;
        return $row;
    }

    /** Tên hiển thị của 1 user (fullname, không có thì username). */
    function ofb_user_name($u)
    {
        $f = trim((string) ($u['fullname'] ?? ''));
        return $f !== '' ? $f : (string) ($u['username'] ?? 'Người dùng');
    }

    /**
     * Phản hồi của 1 tập đơn, 1-3 truy vấn cho cả trang.
     * Trả [order_id => ['emojis' => [{e, n, mine, who[]}, ...đủ mọi emoji cho phép...], 'replies' => [{id, name, avatar, text, at, mine}, ...]]]
     * Đơn nào chưa có gì vẫn có mặt (emojis đủ n=0, replies rỗng) để JS vẽ thanh thả emoji.
     */
    function ofb_load(array $order_ids, $me_id = 0)
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $order_ids), static fn($v) => $v > 0)));
        $out = [];
        $blank = [];
        foreach (OFB_EMOJIS as $e) $blank[] = ['e' => $e, 'n' => 0, 'mine' => false, 'who' => []];
        foreach ($ids as $id) $out[$id] = ['emojis' => $blank, 'replies' => []];
        if (!$ids) return $out;
        ofb_ensure_tables();
        $me = (int) $me_id;
        $in = implode(',', $ids);

        $pos = [];
        foreach (OFB_EMOJIS as $i => $e) $pos[$e] = $i;
        $rx = db_fetch_array(
            "SELECT r.order_id, r.emoji, r.user_id, u.fullname, u.username
             FROM order_note_reactions r LEFT JOIN tbl_users u ON u.id = r.user_id
             WHERE r.order_id IN ($in) ORDER BY r.id ASC"
        ) ?: [];
        foreach ($rx as $r) {
            $oid = (int) $r['order_id'];
            if (!isset($out[$oid], $pos[$r['emoji']])) continue;
            $k = $pos[$r['emoji']];
            $out[$oid]['emojis'][$k]['n']++;
            $isMe = ((int) $r['user_id'] === $me);
            if ($isMe) $out[$oid]['emojis'][$k]['mine'] = true;
            $out[$oid]['emojis'][$k]['who'][] = $isMe ? 'Bạn' : ofb_user_name($r);
        }

        $rp = db_fetch_array(
            "SELECT p.id, p.order_id, p.user_id, p.side, p.body, p.created_at, u.fullname, u.username, u.avatar
             FROM order_note_replies p LEFT JOIN tbl_users u ON u.id = p.user_id
             WHERE p.order_id IN ($in) ORDER BY p.id ASC"
        ) ?: [];
        foreach ($rp as $r) {
            $oid = (int) $r['order_id'];
            if (!isset($out[$oid])) continue;
            $av = trim((string) ($r['avatar'] ?? ''));
            $out[$oid]['replies'][] = [
                'id'     => (int) $r['id'],
                'side'   => ((string) ($r['side'] ?? 'factory')) === 'branch' ? 'branch' : 'factory',   // ai viết: nhà máy hay chi nhánh
                'name'   => ofb_user_name($r),
                'avatar' => $av !== '' ? 'public/images/avatar/' . $av : '',
                'text'   => (string) $r['body'],
                'at'     => date('H:i d/m/Y', strtotime((string) $r['created_at'])),
                'mine'   => ((int) $r['user_id'] === $me),
            ];
        }
        return $out;
    }

    /** Có phản hồi nào chưa? (để chi nhánh chỉ vẽ khối khi có gì để xem) */
    function ofb_has_any(array $fb)
    {
        if (!empty($fb['replies'])) return true;
        foreach ((array) ($fb['emojis'] ?? []) as $e) { if (!empty($e['n'])) return true; }
        return false;
    }

    /**
     * Đẩy chuông cho người đặt đơn (không tự báo chính mình).
     * $dedupe_minutes > 0: bỏ qua nếu CÙNG người đó vừa gửi CHÍNH thông báo này (cùng tiêu đề + nội dung) trong ngần ấy phút —
     * bấm nhầm thả/bỏ/thả lại emoji không được dội chuông liên tục.
     */
    function ofb_notify_owner(array $meta, $actor_id, $title, $message, $dedupe_minutes = 0)
    {
        $owner = (int) ($meta['user_id'] ?? 0);
        $actor = (int) $actor_id;
        if ($owner <= 0 || $owner === $actor) return;
        if ($dedupe_minutes > 0) {
            notify_ensure_table();
            $since = date('Y-m-d H:i:s', time() - (int) $dedupe_minutes * 60);
            // So NỘI DUNG ở PHP chứ KHÔNG ở SQL: collation utf8mb4_general_ci coi mọi emoji 4-byte (👍 😂 😮 🙏…) là BẰNG nhau,
            // so trong SQL sẽ chặn nhầm cả khi thả emoji khác.
            $recent = db_fetch_array(
                "SELECT message FROM notifications
                 WHERE user_id = $owner AND actor_id = $actor AND type = 'factory_order'
                   AND title = '" . escape_string($title) . "' AND created_at >= '$since'"
            ) ?: [];
            foreach ($recent as $r) {
                if ((string) $r['message'] === (string) $message) return;
            }
        }
        // &open_fb=<id đơn>: bấm chuông là trang Lịch sử đặt hàng tự mở drawer phản hồi của đúng đơn đó (nếu đơn nằm ở trang hiện tại).
        notify_create($owner, $title, $message, OFB_LINK_HISTORY . '&open_fb=' . (int) ($meta['id'] ?? 0), 'factory_order', $actor);
    }

    /**
     * Thả / đổi / bỏ emoji. Trả ['ok'=>bool, 'msg'=>string, 'action'=>'added'|'changed'|'removed'].
     * Chuông CHỈ khi thả mới (đổi qua lại / bỏ không báo — tránh dội chuông).
     */
    function ofb_react($order_id, $user_id, $emoji)
    {
        $uid = (int) $user_id;
        if ($uid <= 0) return ['ok' => false, 'msg' => 'Chưa đăng nhập.'];
        if (!in_array($emoji, OFB_EMOJIS, true)) return ['ok' => false, 'msg' => 'Emoji không hợp lệ.'];
        $meta = ofb_order_meta($order_id);
        if (!$meta) return ['ok' => false, 'msg' => 'Đơn này không có ghi chú của chi nhánh để phản hồi.'];
        ofb_ensure_tables();
        $oid = (int) $meta['id'];
        $old = db_fetch_row("SELECT id, emoji FROM order_note_reactions WHERE order_id = $oid AND user_id = $uid LIMIT 1");
        if ($old && $old['emoji'] === $emoji) {
            db_delete('order_note_reactions', 'id = ' . (int) $old['id']);
            return ['ok' => true, 'action' => 'removed'];
        }
        if ($old) {
            db_update('order_note_reactions', ['emoji' => $emoji, 'created_at' => date('Y-m-d H:i:s')], 'id = ' . (int) $old['id']);
            return ['ok' => true, 'action' => 'changed'];
        }
        db_insert('order_note_reactions', ['order_id' => $oid, 'user_id' => $uid, 'emoji' => $emoji, 'created_at' => date('Y-m-d H:i:s')]);
        ofb_notify_owner($meta, $uid, 'Ghi chú đơn hàng được thả cảm xúc',
            'Nhà máy đã thả ' . $emoji . ' vào ghi chú của đơn "' . (string) ($meta['customer_name'] ?? '') . '".', 10);
        return ['ok' => true, 'action' => 'added'];
    }

    /** Gửi 1 phản hồi (≤ 1000 ký tự). Trả ['ok'=>bool, 'msg'=>string, 'id'=>int]. Báo chuông cho chi nhánh. */
    function ofb_reply($order_id, $user_id, $text)
    {
        $uid = (int) $user_id;
        if ($uid <= 0) return ['ok' => false, 'msg' => 'Chưa đăng nhập.'];
        $text = trim((string) $text);
        if ($text === '') return ['ok' => false, 'msg' => 'Hãy nhập nội dung phản hồi.'];
        if (mb_strlen($text, 'UTF-8') > 1000) $text = mb_substr($text, 0, 1000, 'UTF-8');
        $meta = ofb_order_meta($order_id);
        if (!$meta) return ['ok' => false, 'msg' => 'Đơn này không có ghi chú của chi nhánh để phản hồi.'];
        ofb_ensure_tables();
        $id = (int) db_insert('order_note_replies', [
            'order_id' => (int) $meta['id'], 'user_id' => $uid, 'side' => 'factory', 'body' => $text, 'created_at' => date('Y-m-d H:i:s'),
        ]);
        if ($id <= 0) return ['ok' => false, 'msg' => 'Không lưu được phản hồi.'];
        $preview = mb_strlen($text, 'UTF-8') > 140 ? mb_substr($text, 0, 140, 'UTF-8') . '…' : $text;
        ofb_notify_owner($meta, $uid, 'Nhà máy phản hồi ghi chú đơn hàng',
            'Nhà máy phản hồi ghi chú của đơn "' . (string) ($meta['customer_name'] ?? '') . '": ' . $preview);
        return ['ok' => true, 'id' => $id];
    }

    /** Id các user phía NHÀ MÁY đã tham gia luồng phản hồi của đơn (viết phản hồi hoặc thả emoji) — họ là người nhận chuông khi chi nhánh trả lời. */
    function ofb_factory_participants($order_id)
    {
        $oid = (int) $order_id;
        if ($oid <= 0) return [];
        ofb_ensure_tables();
        $ids = [];
        foreach ((db_fetch_array("SELECT DISTINCT user_id FROM order_note_replies WHERE order_id = $oid AND side <> 'branch'") ?: []) as $r) $ids[] = (int) $r['user_id'];
        foreach ((db_fetch_array("SELECT DISTINCT user_id FROM order_note_reactions WHERE order_id = $oid") ?: []) as $r) $ids[] = (int) $r['user_id'];
        return array_values(array_unique(array_filter($ids, static fn($v) => $v > 0)));
    }

    /**
     * CHI NHÁNH (người đặt đơn) trả lời lại nhà máy trong luồng phản hồi của ghi chú. Trả ['ok'=>bool, 'msg'=>string, 'id'=>int].
     * Chỉ chính người đặt đơn được gửi, và chỉ khi nhà máy ĐÃ phản hồi (thả emoji / viết tin) — chi nhánh không mở luồng mới.
     * Chuông đi tới những người nhà máy đã tham gia luồng (còn quyền vào "Đơn hàng từ chi nhánh"); không ai thì báo mọi người có quyền.
     */
    function ofb_reply_branch($order_id, $user_id, $text)
    {
        $uid = (int) $user_id;
        if ($uid <= 0) return ['ok' => false, 'msg' => 'Chưa đăng nhập.'];
        $text = trim((string) $text);
        if ($text === '') return ['ok' => false, 'msg' => 'Hãy nhập nội dung trả lời.'];
        if (mb_strlen($text, 'UTF-8') > 1000) $text = mb_substr($text, 0, 1000, 'UTF-8');
        $meta = ofb_order_meta($order_id);
        if (!$meta) return ['ok' => false, 'msg' => 'Đơn này không có ghi chú để trả lời.'];
        if ((int) $meta['user_id'] !== $uid) return ['ok' => false, 'msg' => 'Chỉ người đặt đơn mới trả lời được phản hồi của đơn này.'];
        $oid = (int) $meta['id'];
        $all = ofb_load([$oid], $uid);
        if (empty($all[$oid]) || !ofb_has_any($all[$oid])) return ['ok' => false, 'msg' => 'Nhà máy chưa phản hồi đơn này.'];
        $id = (int) db_insert('order_note_replies', [
            'order_id' => $oid, 'user_id' => $uid, 'side' => 'branch', 'body' => $text, 'created_at' => date('Y-m-d H:i:s'),
        ]);
        if ($id <= 0) return ['ok' => false, 'msg' => 'Không lưu được câu trả lời.'];

        $to = ofb_factory_participants($oid);
        if (function_exists('permission_user_ids_for_view')) {
            $factory = permission_user_ids_for_view('order_management', 'order_management', 'branch_orders');
            $to = array_values(array_intersect($to, $factory));
            if (!$to) $to = $factory;
        }
        $preview = mb_strlen($text, 'UTF-8') > 140 ? mb_substr($text, 0, 140, 'UTF-8') . '…' : $text;
        $msg = 'Chi nhánh trả lời phản hồi ghi chú của đơn "' . (string) ($meta['customer_name'] ?? '') . '": ' . $preview;
        foreach ($to as $rid) {
            if ((int) $rid === $uid) continue;
            notify_create((int) $rid, 'Chi nhánh trả lời phản hồi', $msg, OFB_LINK_FACTORY, 'factory_order', $uid);
        }
        return ['ok' => true, 'id' => $id];
    }
}
