<?php
defined('APPPATH') OR exit('Không được quyền truy cập phần này');
/**
 * Dữ liệu từ controller:
 *   $history : các tháng đã gửi (chưa bị thu hồi), mới nhất trước — xem pyw_history()
 *   $at      : vị trí tháng đang xem trong $history; null = không hiện phiếu nào
 *   $pending : các tháng đã bị thu hồi mà chưa gửi lại
 */
$history = isset($history) && is_array($history) ? $history : [];
$pending = isset($pending) && is_array($pending) ? $pending : [];
$current = isset($at, $history[$at]) ? $history[$at] : null;

$h = static function ($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); };
$money = static function ($v) { return number_format((float) $v, 0, ',', '.') . ' đ'; };
$num = static function ($v) { return rtrim(rtrim(number_format((float) $v, 2, ',', '.'), '0'), ','); };
$row = static function ($label, $value, $sub = '', $class = '') use ($h) {
    echo '<div class="mps-row' . ($class !== '' ? ' ' . $class : '') . '">'
        . '<div class="mps-row-label">' . $h($label)
        . ($sub !== '' ? '<span class="mps-row-sub">' . $h($sub) . '</span>' : '')
        . '</div><div class="mps-row-value">' . $h($value) . '</div></div>';
};
$url = static function ($y, $m) use ($h) {
    return $h('?mod=payroll&controllers=payroll&action=my_payslip&year=' . (int) $y . '&month=' . (int) $m);
};
$day = static function ($datetime) { return substr(pyw_time_text($datetime), -10); };   // dd/mm/yyyy

// Tháng bị thu hồi: báo khi đang mở đúng lúc không có phiếu để xem, hoặc khi nó mới hơn tháng đang xem.
$notices = [];
foreach ($pending as $p) {
    $newer_than_current = $current && ((int) $p['year'] * 100 + (int) $p['month']) > ($current['year'] * 100 + $current['month']);
    if (!$current || $newer_than_current) $notices[] = $p;
}
?>
<!DOCTYPE html>
<html lang="vi">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Bảng lương của tôi</title>
    <link rel="icon" href="public/images/logo/logo_vat_png.png" type="image/png">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/reset.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/all.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/global.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/shared/app_shell.css'); ?>">
    <link rel="stylesheet" href="<?php echo asset_ver('public/css/payroll/my_payslip.css'); ?>">
</head>

<body>
    <div id="wrapper" class="has-sider">
        <?php get_sidebar('app'); ?>
        <?php get_header('app'); ?>

        <div class="content mps-content">
            <div class="mps-page">

                <?php if ($current):
                    // Mũi tên trái = tháng cũ hơn, phải = tháng mới hơn; chỉ đi qua các tháng đã gửi.
                    $older = $history[$at + 1] ?? null;
                    $newer = $at > 0 ? $history[$at - 1] : null;
                ?>
                <nav class="mps-switch" aria-label="Chuyển tháng">
                    <?php if ($older): ?>
                        <a class="mps-switch-btn mps-prev" href="<?php echo $url($older['year'], $older['month']); ?>" aria-label="Tháng cũ hơn"><i class="fa-solid fa-chevron-left"></i></a>
                    <?php else: ?>
                        <span class="mps-switch-btn mps-prev is-off" aria-hidden="true"><i class="fa-solid fa-chevron-left"></i></span>
                    <?php endif; ?>
                    <div class="mps-switch-mid">
                        <select class="mps-switch-select" aria-label="Chọn tháng đã gửi">
                            <?php foreach ($history as $i => $r): ?>
                                <option value="<?php echo $url($r['year'], $r['month']); ?>"<?php echo $i === $at ? ' selected' : ''; ?>>Tháng <?php echo $r['month'] . '/' . $r['year'] . ($i !== $at && !$r['viewed_at'] ? ' (mới)' : ''); ?></option>
                            <?php endforeach; ?>
                        </select>
                        <i class="fa-solid fa-caret-down" aria-hidden="true"></i>
                    </div>
                    <?php if ($newer): ?>
                        <a class="mps-switch-btn mps-next" href="<?php echo $url($newer['year'], $newer['month']); ?>" aria-label="Tháng mới hơn"><i class="fa-solid fa-chevron-right"></i></a>
                    <?php else: ?>
                        <span class="mps-switch-btn mps-next is-off" aria-hidden="true"><i class="fa-solid fa-chevron-right"></i></span>
                    <?php endif; ?>
                </nav>
                <?php endif; ?>

                <?php foreach ($notices as $p): ?>
                    <div class="mps-notice is-recalled" role="status">
                        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                        <div>Bảng lương tháng <?php echo (int) $p['month']; ?>/<?php echo (int) $p['year']; ?> <b>đã được thu hồi</b> để kiểm tra lại. Bạn sẽ nhận thông báo khi được gửi lại.</div>
                    </div>
                <?php endforeach; ?>

                <?php if (!$history && !$notices): ?>
                    <div class="mps-empty">
                        <i class="fa-solid fa-money-check-dollar"></i>
                        <p class="mps-empty-title">Chưa có bảng lương nào được gửi cho bạn</p>
                        <p>Khi quản lý gửi bảng lương, bạn sẽ nhận được thông báo và xem tại đây.</p>
                    </div>
                <?php endif; ?>

                <?php if ($current):
                    $slip = $current['data'];
                    $e = $slip['entry'];
                    $s = $slip['summary'];
                    $off_days = is_array($slip['off_days'] ?? null) ? $slip['off_days'] : [];
                    $year  = $current['year'];
                    $month = $current['month'];

                    $income = (float) $e['base_total_r'] + (float) $e['total_allow_l'] + (float) $e['flat_allow_y1']
                            + (float) $e['kpi_o'] + (float) $e['ot_total'] + (float) $e['other_bonus'];
                    $deduct = (float) $e['bhxh_employee'] + (float) $e['violation_deduct_t'] + (float) $e['advance_amount'];
                    $prorate = pyw_kpi_prorate_text($e);
                    $kpi_after = (float) $e['kpi_o'] - (float) $e['new_product_bonus'];
                ?>
                    <?php if ($current['adjust_no'] > 0):
                        $before = $current['previous'];
                        $changes = $before ? pyw_changes($before['data'], $slip) : [];
                    ?>
                        <div class="mps-notice is-adjust" role="status">
                            <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
                            <div>
                                <b>Bảng lương điều chỉnh<?php echo $current['adjust_no'] > 1 ? ' lần ' . (int) $current['adjust_no'] : ''; ?></b>
                                <?php if ($before): ?><span class="mps-notice-sub">Thay cho bản gửi lúc <?php echo $h(pyw_time_text($before['sent_at'])); ?></span><?php endif; ?>
                                <?php if ($changes): ?>
                                    <ul class="mps-changes">
                                        <?php foreach ($changes as $c): ?>
                                            <li><?php echo $h($c['label']); ?>: <s><?php echo $h($c['old']); ?></s> → <b><?php echo $h($c['new']); ?></b></li>
                                        <?php endforeach; ?>
                                    </ul>
                                <?php endif; ?>
                            </div>
                        </div>
                    <?php endif; ?>

                    <section class="mps-hero">
                        <div class="mps-hero-period">Bảng lương tháng <?php echo $month; ?>/<?php echo $year; ?></div>
                        <div class="mps-hero-name"><?php echo $h($slip['full_name']); ?> · <?php echo $h($e['job_title']); ?></div>
                        <div class="mps-hero-label">Thực lãnh</div>
                        <div class="mps-hero-amount"><?php echo $money($e['net_pay']); ?></div>
                        <div class="mps-hero-sent">Gửi lúc <?php echo $h(pyw_time_text($current['sent_at'])); ?></div>
                    </section>

                    <div class="mps-tiles">
                        <div class="mps-tile"><span>Ngày tính lương</span><b><?php echo $num($e['total_days_h']); ?></b></div>
                        <div class="mps-tile"><span>Ngày nghỉ (off)</span><b><?php echo $num($e['off_days_g']); ?></b></div>
                        <div class="mps-tile"><span>Thưởng KPI sản lượng</span><b><?php echo $money($e['kpi_o']); ?></b></div>
                        <div class="mps-tile"><span>Đã ứng trong tháng</span><b><?php echo $money($e['advance_amount']); ?></b></div>
                    </div>

                    <section class="mps-card">
                        <h2 class="mps-card-title"><i class="fa-solid fa-circle-plus mps-plus"></i> Khoản được nhận</h2>
                        <?php
                        $row('Lương theo ngày công', $money($e['base_total_r']), $num($e['total_days_h']) . ' / ' . $num($e['workdays_in_month_b']) . ' ngày × ' . $money($e['base_salary_a']));
                        $row('Phụ cấp kỷ luật', $money($e['discipline_allow_j']));
                        if ((float) $e['position_allow_k'] > 0) $row('Phụ cấp chức vụ', $money($e['position_allow_k']));
                        $row('Bốc hàng · dọn dẹp · hư hỏng', $money($e['flat_allow_y1']));
                        $row('Thưởng KPI sản lượng', $money($e['kpi_o']));
                        if ((float) $e['ot_total'] > 0) $row('Tiền tăng ca', $money($e['ot_total']), $num($e['ot_hours']) . ' giờ');
                        if ((float) $e['other_bonus'] != 0) $row('Thưởng khác', $money($e['other_bonus']), trim((string) $e['other_bonus_note']));
                        $row('Cộng', $money($income), '', 'mps-row-total');
                        ?>
                    </section>

                    <section class="mps-card">
                        <h2 class="mps-card-title"><i class="fa-solid fa-circle-minus mps-minus"></i> Khoản trừ</h2>
                        <?php
                        $row('BHXH bạn đóng', $money($e['bhxh_employee']));
                        if ((float) $e['violation_deduct_t'] > 0) $row('Vi phạm nội quy', $money($e['violation_deduct_t']), (int) $e['violation_count_t'] . ' lần');
                        if ((float) $e['advance_amount'] > 0) $row('Tiền đã ứng', $money($e['advance_amount']));
                        $row('Trừ', $money($deduct), '', 'mps-row-total');
                        ?>
                    </section>

                    <div class="mps-net">
                        <span>Thực lãnh<small>Được nhận − Khoản trừ</small></span>
                        <b><?php echo $money($e['net_pay']); ?></b>
                    </div>

                    <details class="mps-card mps-details">
                        <summary><i class="fa-solid fa-calculator"></i> Thưởng KPI sản lượng tính thế nào?</summary>
                        <?php
                        $row('Sản phẩm / nhân viên sản xuất', $num($e['kpi_i']));
                        $row('Thành tích', $money($e['kpi_u']));
                        $row('Hệ số thâm niên', $num($e['seniority_coefficient']), (int) $e['months_worked_p'] . ' tháng làm việc');
                        $row('KPI trước quy đổi', $money($e['kpi_o_base']), $num($e['kpi_i']) . ' × ' . $money($e['kpi_u']) . ' × ' . $num($e['seniority_coefficient']));
                        $row('Quy đổi theo chuyên cần', $money($kpi_after), $prorate);
                        if ((float) $e['new_product_bonus'] > 0) $row('Thưởng sản phẩm mới', $money($e['new_product_bonus']));
                        $row('Thưởng KPI sản lượng', $money($e['kpi_o']), '', 'mps-row-total');
                        ?>
                    </details>

                    <details class="mps-card mps-details">
                        <summary><i class="fa-regular fa-calendar-check"></i> Chấm công trong tháng</summary>
                        <?php
                        $row('Ngày làm việc trong tháng', $num($e['workdays_in_month_b']));
                        $row('Số ngày đi làm', $num($e['days_worked_c']));
                        $row('Số ngày lễ/tết', $num($e['holiday_days_d']));
                        $row('Phép năm', $num($e['annual_leave_f']));
                        $row('Số ngày off', $num($e['off_days_g']));
                        $row('Tổng ngày tính lương', $num($e['total_days_h']), '', 'mps-row-total');
                        ?>
                        <div class="mps-subhead">Ngày nghỉ</div>
                        <?php if (!$off_days): ?>
                            <p class="mps-note">Không có ngày off trong tháng.</p>
                        <?php else:
                            $weekdays = [1 => 'Thứ 2', 2 => 'Thứ 3', 3 => 'Thứ 4', 4 => 'Thứ 5', 5 => 'Thứ 6', 6 => 'Thứ 7', 7 => 'Chủ nhật'];
                            foreach ($off_days as $od) {
                                $ts = strtotime((string) $od['work_date']);
                                $row(
                                    $weekdays[(int) date('N', $ts)] . ', ' . date('d/m', $ts),
                                    ($od['mark'] ?? '') === 'half' ? 'Nửa ngày' : 'Cả ngày',
                                    trim((string) ($od['reason'] ?? ''))
                                );
                            }
                        endif; ?>
                    </details>

                    <details class="mps-card mps-details">
                        <summary><i class="fa-solid fa-people-group"></i> Thành tích của nhóm</summary>
                        <?php
                        $row('Sản lượng tháng', $num($s['output_qty']));
                        $row('Tổng công sản xuất', $num($s['total_production_congs']));
                        $row('Hệ số công', $num($s['cong_coefficient']));
                        $row('Sản phẩm / nhân viên sản xuất', $num($s['output_per_cong_i']));
                        $row('Thành tích', $money($s['achievement_value_u']));
                        ?>
                    </details>

                    <details class="mps-card mps-details">
                        <summary><i class="fa-solid fa-shield-heart"></i> Bảo hiểm xã hội</summary>
                        <?php
                        $row('Công ty đóng cho bạn', $money($e['bhxh_company']));
                        $row('Bạn đóng', $money($e['bhxh_employee']), 'Đã trừ trong lương');
                        ?>
                    </details>
                <?php endif; ?>

                <?php if ($history): ?>
                    <section class="mps-card mps-history">
                        <h2 class="mps-card-title"><i class="fa-solid fa-clock-rotate-left mps-plus"></i> Lịch sử bảng lương</h2>
                        <?php
                        $year_head = null;
                        foreach ($history as $i => $r):
                            if ($r['year'] !== $year_head):
                                $year_head = $r['year']; ?>
                                <div class="mps-subhead">Năm <?php echo $year_head; ?></div>
                            <?php endif; ?>
                            <a class="mps-hist-row<?php echo $i === $at ? ' is-active' : ''; ?>"
                               <?php echo $i === $at ? 'aria-current="page"' : ''; ?>
                               href="<?php echo $url($r['year'], $r['month']); ?>">
                                <span class="mps-hist-month">
                                    Tháng <?php echo $r['month']; ?>
                                    <?php if ($r['adjust_no'] > 0): ?><em class="mps-tag is-adjust">Điều chỉnh</em><?php endif; ?>
                                    <?php if ($i !== $at && !$r['viewed_at']): ?><em class="mps-tag is-new">Mới</em><?php endif; ?>
                                    <small>Gửi <?php echo $h($day($r['sent_at'])); ?><?php echo $i === $at ? ' · đang xem' : ''; ?></small>
                                </span>
                                <b><?php echo $money($r['data']['entry']['net_pay'] ?? 0); ?></b>
                                <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
                            </a>
                        <?php endforeach; ?>
                    </section>
                <?php endif; ?>

                <?php if ($current): ?>
                    <p class="mps-foot">
                        Có thắc mắc về bảng lương, liên hệ <b><?php echo $h($current['data']['signer'] ?? ''); ?></b> —
                        <?php echo $h($current['data']['company'] ?? ''); ?>.
                    </p>
                <?php endif; ?>

            </div>
        </div>
    </div>

    <script src="<?php echo asset_ver('public/js/shared/app_shell.js'); ?>"></script>
    <script>
        (function () {
            var sel = document.querySelector('.mps-switch-select');
            if (!sel) return;
            sel.addEventListener('change', function () { window.location.href = sel.value; });
            // Quay lại bằng nút Back: ô chọn phải khớp tháng đang hiện, không giữ lựa chọn cũ.
            window.addEventListener('pageshow', function () {
                [].forEach.call(sel.options, function (o, i) { if (o.defaultSelected) sel.selectedIndex = i; });
            });
        })();
    </script>
</body>

</html>
