<?php
/**
 * plan_auto_export — ĐƯA KẾ HOẠCH DÀI NGÀY CỦA MỘT NGÀY SANG "KẾ HOẠCH SẢN XUẤT HẰNG NGÀY" (nút "XUẤT KH").
 *
 * Trước đây tệp này còn có lịch tự chạy 16:50: máy tự xuất kế hoạch ngày mai rồi chụp ảnh gửi vào chat. Chủ chốt BỎ HẲN
 * ngày 30/12/2026, qua giờ mà chưa công bố thì đã có chuông nhắc 17:00 (libraries/ltp_share_notify.php). Tên tệp và
 * tiền tố pae_* giữ lại cho khỏi đổi chỗ gọi; hai bảng cũ ltp_auto_export_configs, ltp_auto_export_log không còn mã nào
 * đọc hay ghi, để nguyên số liệu cũ.
 *
 * Require từ: production_staffController.php (export_plan_by_dateAction).
 */

// Mọi so sánh giờ/ngày theo giờ VN.
if (date_default_timezone_get() !== 'Asia/Ho_Chi_Minh') {
    date_default_timezone_set('Asia/Ho_Chi_Minh');
}

if (!function_exists('pae_export_plan_date')) {

    /**
     * Sản phẩm + việc khác của 1 ngày trong kế hoạch dài ngày, theo ĐÚNG THỨ TỰ trên board (sort_order), không theo mã dòng:
     * dòng kéo từ ngày khác sang có mã nhỏ nhưng nằm cuối ngày.
     * Trả ['plan_date', 'items' => [product_id, product_name, quantity], 'tasks' => [nội dung], 'error' => '' | lý do không xuất được].
     */
    function pae_read_plan_date($planDate)
    {
        $d  = date('Y-m-d', strtotime($planDate));
        $ds = escape_string($d);
        $items = db_fetch_array(
            "SELECT l.product_id, l.quantity,
                    COALESCE(NULLIF(p.common_product_name, ''), p.product_name, CONCAT('#', l.product_id)) AS product_name
               FROM long_term_production_plans l
               LEFT JOIN products p ON p.id = l.product_id
              WHERE l.plan_date = '$ds' AND l.product_id > 0
              ORDER BY l.sort_order ASC, l.id ASC"
        ) ?: [];
        $tasks = db_fetch_array(
            "SELECT content
               FROM long_term_production_tasks
              WHERE plan_date = '$ds'
              ORDER BY sort_order ASC, id ASC"
        ) ?: [];
        return [
            'plan_date' => $d,
            'items'     => $items,
            'tasks'     => array_values(array_filter(array_map('trim', array_column($tasks, 'content')), 'strlen')),
            'error'     => $items ? '' : 'Kế hoạch ngày ' . date('d/m/Y', strtotime($d)) . ' chưa có sản phẩm nào.',
        ];
    }

    /**
     * Xem trước việc xuất kế hoạch ngày $planDate, KHÔNG ghi gì: số món, số việc, món chưa có số lượng, số lẻ sẽ làm tròn
     * (production_plans.quantity là số nguyên) và kế hoạch hằng ngày đang chạy sẽ bị thay (null nếu đang trống).
     */
    function pae_preview_plan_date($planDate)
    {
        require_once __DIR__ . '/ltp_share_notify.php';
        $plan = pae_read_plan_date($planDate);
        if ($plan['error'] !== '') return ['success' => false, 'message' => $plan['error']];

        $no_quantity = [];
        $rounded     = [];
        foreach ($plan['items'] as $it) {
            $q = (float) $it['quantity'];
            if ($q <= 0) $no_quantity[] = $it['product_name'];
            elseif ($q != round($q)) $rounded[] = ['name' => $it['product_name'], 'from' => $q, 'to' => (int) round($q)];
        }
        $row  = db_fetch_row("SELECT COUNT(*) AS n FROM production_plans");
        $live = ltpn_current_plan_date();
        return [
            'success'     => true,
            'item_count'  => count($plan['items']),
            'task_count'  => count($plan['tasks']),
            'no_quantity' => $no_quantity,
            'rounded'     => $rounded,
            'running'     => empty($row['n']) ? null : ['date' => $live, 'item_count' => (int) $row['n'], 'same_date' => $live === $plan['plan_date']],
        ];
    }

    /**
     * Đọc kế hoạch dài ngày của $planDate rồi ghi sang production_plans/additional_tasks —
     * tức làm ĐÚNG việc mà nút "XUẤT KH" trên card đang làm, nhưng ở phía server.
     *
     * VÌ SAO KHÔNG GỌI LẠI save_planAction: action đó đọc $_POST và `exit` sau khi in JSON, gọi
     * lại từ luồng khác là chết request. Ở đây lặp lại đúng 3 bước của nó (xoá sạch → chèn
     * plans → chèn tasks) trên dữ liệu đọc từ bảng, không qua DOM.
     *
     * Trả ['ok'=>bool,'error'=>string,'item_count'=>int,'plan_date'=>string].
     */
    function pae_export_plan_date($planDate)
    {
        $plan     = pae_read_plan_date($planDate);
        $planDate = $plan['plan_date'];
        if ($plan['error'] !== '') {
            return ['ok' => false, 'error' => $plan['error'], 'item_count' => 0, 'plan_date' => $planDate];
        }

        // 1) Xoá kế hoạch hiện hành (hệ chỉ giữ MỘT kế hoạch đang chạy — giống save_planAction).
        db_query("DELETE FROM additional_tasks");
        db_query("DELETE FROM production_plans");

        // 2) Chèn sản phẩm. Giữ lại plan_id ĐẦU TIÊN để gắn "việc khác" vào (xem bước 3).
        $n = 0;
        $first_plan_id = 0;
        foreach ($plan['items'] as $it) {
            $plan_id = (int) db_insert('production_plans', [
                'product_id' => (int) $it['product_id'],
                'quantity'   => (int) round((float) $it['quantity']),
                'note'       => '',
            ]);
            if ($first_plan_id === 0) $first_plan_id = $plan_id;
            $n++;
        }

        // 3) Chèn "việc khác".
        //    ⚠️ HAI BẢNG DÙNG TÊN CỘT KHÁC NHAU — nguồn `long_term_production_tasks.content`,
        //    đích `additional_tasks.description`; và đích còn đòi `plan_id` trỏ về kế hoạch đại
        //    diện (đúng cách save_planAction đang làm). Ghi thẳng 'content' là mất sạch việc khác.
        if ($first_plan_id > 0) {
            foreach ($plan['tasks'] as $c) {
                db_insert('additional_tasks', [
                    'plan_id'     => $first_plan_id,
                    'description' => $c,
                ]);
            }
        }

        return ['ok' => true, 'item_count' => $n, 'plan_date' => $planDate];
    }
}
