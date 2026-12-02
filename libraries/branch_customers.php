<?php
/**
 * branch_customers — "DANH SÁCH KHÁCH CỦA CHI NHÁNH" (2/12/2026).
 *
 * Một khách (customers) — vd PLHCM — có thể giao hàng cho nhiều "khách con" ở nơi khác nhau
 * (Khách A ở Cà Mau, Khách B ở Kiên Giang). Sổ này giữ các khách con đó, MỖI KHÁCH CON thuộc đúng 1 khách mẹ.
 *
 * QUY TẮC DÙNG (anh Sáu chốt 2/12):
 *  - Chỉ dùng cho LOGIC TẠO ĐƠN (Thêm đơn hàng thủ công) và GỬI SOẠN HÀNG: điểm đến + liên hệ + tên hiển thị
 *    ở phiếu soạn là của khách con.
 *  - Mọi thứ còn lại vẫn là KHÁCH MẸ: factory_order_sales_history.customer_id / customer_name giữ nguyên khách mẹ
 *    nên doanh số, khối lượng, Xuất kho bán hàng đều tính cho khách mẹ. Khách con chỉ gắn thêm ở cột
 *    factory_order_sales_history.branch_customer_id (0 = đơn không có khách con).
 *  - Bảng customers KHÔNG bị đụng tới — mọi logic cũ (bán hàng, công nợ, báo cáo...) chạy y như trước.
 *
 * Dùng chung cho 2 phía (admin_factory ghi trong "Quản lý khách hàng", order_management thêm nhanh ở màn tạo đơn) nên đặt ở
 * libraries/ và mọi hàm có guard function_exists (file được require_once từ nhiều nơi — tránh "Cannot redeclare").
 */

if (!function_exists('bc_ensure_tables')) {

    /** Tạo bảng khách con nếu chưa có (1 lần / request). Không đặt khoá ngoại để khỏi dính collation/engine của bảng customers cũ. */
    function bc_ensure_tables()
    {
        static $done = false;
        if ($done) return;
        $done = true;
        db_query("CREATE TABLE IF NOT EXISTS branch_customers (
            id                 INT(11) NOT NULL AUTO_INCREMENT,
            parent_customer_id INT(11) NOT NULL,
            name               VARCHAR(255) NOT NULL,
            short_name         VARCHAR(100) NOT NULL DEFAULT '',
            address            TEXT DEFAULT NULL,
            receiver           VARCHAR(255) NOT NULL DEFAULT '',
            phone              VARCHAR(100) NOT NULL DEFAULT '',
            secondary_color    VARCHAR(9)   NOT NULL DEFAULT '',
            is_active          TINYINT(1)   NOT NULL DEFAULT 1,
            created_by         INT(11) NOT NULL DEFAULT 0,
            created_at         DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_parent (parent_customer_id, is_active)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
    }

    /** Cột gắn khách con vào đơn hàng (idempotent). 0 = đơn không có khách con. */
    function bc_ensure_order_columns()
    {
        static $done = false;
        if ($done) return;
        $done = true;
        if (db_num_rows("SHOW TABLES LIKE 'factory_order_sales_history'") <= 0) return;
        if (!db_fetch_row("SHOW COLUMNS FROM factory_order_sales_history LIKE 'branch_customer_id'")) {
            db_query("ALTER TABLE factory_order_sales_history ADD branch_customer_id INT(11) NOT NULL DEFAULT 0");
        }
    }

    /** Mã màu #rrggbb (chữ thường); không hợp lệ/rỗng -> '' (nghĩa là "theo màu khách mẹ"). */
    function bc_color($value)
    {
        $v = strtolower(trim((string) $value));
        return preg_match('/^#[0-9a-f]{6}$/', $v) ? $v : '';
    }

    /** Cắt chuỗi theo số ký tự (UTF-8) để không vượt độ dài cột. */
    function bc_clip($value, $max)
    {
        $s = trim((string) $value);
        return function_exists('mb_substr') ? mb_substr($s, 0, $max, 'UTF-8') : substr($s, 0, $max);
    }

    /** Nhãn hiển thị của khách con: ưu tiên tên viết tắt. */
    function bc_label($name, $short)
    {
        $short = trim((string) $short);
        return $short !== '' ? $short : trim((string) $name);
    }

    /** Hàng thô từ CSDL (đã JOIN khách mẹ) -> mảng gọn để đưa ra JSON / view. */
    function bc_public_row(array $r)
    {
        $own    = bc_color($r['secondary_color'] ?? '');
        $parent = bc_color($r['parent_color'] ?? '');
        return [
            'id'          => (int) $r['id'],
            'parent_id'   => (int) $r['parent_customer_id'],
            'parent_name' => (string) ($r['parent_name'] ?? ''),
            'parent_short'=> (string) ($r['parent_short'] ?? ''),
            'name'        => (string) $r['name'],
            'short'       => (string) ($r['short_name'] ?? ''),
            'label'       => bc_label($r['name'], $r['short_name'] ?? ''),
            'address'     => (string) ($r['address'] ?? ''),
            'receiver'    => (string) ($r['receiver'] ?? ''),
            'phone'       => (string) ($r['phone'] ?? ''),
            'own_color'   => $own,                                   // màu riêng ('' = theo khách mẹ)
            'color'       => $own !== '' ? $own : ($parent !== '' ? $parent : '#16a34a'),   // màu dùng để hiển thị
        ];
    }

    /** Câu SELECT chung (đã JOIN khách mẹ). */
    function bc_select_sql()
    {
        return "SELECT b.id, b.parent_customer_id, b.name, b.short_name, b.address, b.receiver, b.phone,
                       b.secondary_color, b.is_active,
                       c.name AS parent_name, c.short_name AS parent_short, c.secondary_color AS parent_color
                FROM branch_customers b
                LEFT JOIN customers c ON c.id = b.parent_customer_id";
    }

    /** 1 khách con (kể cả đã ẩn — đơn/phiếu cũ vẫn tra được). Trả mảng gọn hoặc null. */
    function bc_get($id)
    {
        $id = (int) $id;
        if ($id <= 0) return null;
        bc_ensure_tables();
        $r = db_fetch_row(bc_select_sql() . " WHERE b.id = $id LIMIT 1");
        if (!$r) return null;
        $p = bc_public_row($r);
        $p['active'] = !empty($r['is_active']);
        return $p;
    }

    /** Danh sách khách con đang dùng, xếp theo khách mẹ rồi tên. */
    function bc_list()
    {
        bc_ensure_tables();
        $rows = db_fetch_array(bc_select_sql() . " WHERE b.is_active = 1 ORDER BY c.name ASC, b.name ASC, b.id ASC") ?: [];
        return array_map('bc_public_row', $rows);
    }

    /** [parent_customer_id => [khách con, ...]] — cho ô chọn khách ở màn tạo đơn. */
    function bc_list_by_parent()
    {
        $map = [];
        foreach (bc_list() as $r) $map[(int) $r['parent_id']][] = $r;
        return $map;
    }

    /** Số đơn hàng + phiếu soạn đang dùng khách con này. */
    function bc_usage_count($id)
    {
        $id = (int) $id;
        if ($id <= 0) return 0;
        bc_ensure_order_columns();
        $n = 0;
        if (db_num_rows("SHOW TABLES LIKE 'factory_order_sales_history'") > 0) {
            $row = db_fetch_row("SELECT COUNT(*) AS n FROM factory_order_sales_history WHERE branch_customer_id = $id");
            $n += (int) ($row['n'] ?? 0);
        }
        if (db_num_rows("SHOW TABLES LIKE 'wh_picking_slips'") > 0
            && db_fetch_row("SHOW COLUMNS FROM wh_picking_slips LIKE 'branch_customer_id'")) {
            $row = db_fetch_row("SELECT COUNT(*) AS n FROM wh_picking_slips WHERE branch_customer_id = $id");
            $n += (int) ($row['n'] ?? 0);
        }
        return $n;
    }

    /** Khách mẹ có tồn tại không (bảng customers). */
    function bc_parent_exists($customer_id)
    {
        $cid = (int) $customer_id;
        return $cid > 0 && (bool) db_fetch_row("SELECT id FROM customers WHERE id = $cid LIMIT 1");
    }

    /** Đã có khách con ĐANG DÙNG trùng tên (không phân biệt hoa/thường) trong cùng khách mẹ chưa? $except_id: bỏ qua chính nó khi sửa. */
    function bc_name_taken($parent_id, $name, $except_id = 0)
    {
        $parent_id = (int) $parent_id;
        $except_id = (int) $except_id;
        $n = escape_string(mb_strtolower(trim((string) $name), 'UTF-8'));
        $sql = "SELECT id FROM branch_customers
                WHERE parent_customer_id = $parent_id AND is_active = 1 AND LOWER(name) = '$n'"
             . ($except_id > 0 ? " AND id <> $except_id" : '') . " LIMIT 1";
        return (bool) db_fetch_row($sql);
    }

    /**
     * Thêm 1 khách con.
     * $data: parent_customer_id, name, short_name, address, receiver, phone, secondary_color.
     * @return array ['ok'=>true,'id'=>int,'row'=>[...]] | ['ok'=>false,'message'=>string]
     */
    function bc_create(array $data, $user_id = 0)
    {
        bc_ensure_tables();
        $parent = (int) ($data['parent_customer_id'] ?? 0);
        if ($parent <= 0) return ['ok' => false, 'message' => 'Chưa chọn khách mẹ.'];
        if (!bc_parent_exists($parent)) return ['ok' => false, 'message' => 'Khách mẹ không tồn tại.'];
        $name = bc_clip($data['name'] ?? '', 255);
        if ($name === '') return ['ok' => false, 'message' => 'Tên khách con không được trống.'];
        if (bc_name_taken($parent, $name)) {
            return ['ok' => false, 'message' => 'Khách mẹ này đã có khách con tên "' . $name . '".'];
        }
        $id = db_insert('branch_customers', [
            'parent_customer_id' => $parent,
            'name'               => $name,
            'short_name'         => bc_clip($data['short_name'] ?? '', 100),
            'address'            => bc_clip($data['address'] ?? '', 1000),
            'receiver'           => bc_clip($data['receiver'] ?? '', 255),
            'phone'              => bc_clip($data['phone'] ?? '', 100),
            'secondary_color'    => bc_color($data['secondary_color'] ?? ''),
            'is_active'          => 1,
            'created_by'         => (int) $user_id,
            'created_at'         => date('Y-m-d H:i:s'),
        ]);
        if (!$id) return ['ok' => false, 'message' => 'Không lưu được khách con.'];
        return ['ok' => true, 'id' => (int) $id, 'row' => bc_get($id)];
    }

    /**
     * Sửa 1 ô của khách con (bảng sửa trực tiếp ở "Quản lý khách hàng").
     * @return array ['ok'=>bool,'message'=>string,'row'=>[...]]
     */
    function bc_update_field($id, $field, $value)
    {
        bc_ensure_tables();
        $id  = (int) $id;
        $cur = bc_get($id);
        if (!$cur) return ['ok' => false, 'message' => 'Không tìm thấy khách con.'];

        $upd = [];
        switch ($field) {
            case 'name':
                $v = bc_clip($value, 255);
                if ($v === '') return ['ok' => false, 'message' => 'Tên khách con không được trống.'];
                if (bc_name_taken($cur['parent_id'], $v, $id)) {
                    return ['ok' => false, 'message' => 'Khách mẹ này đã có khách con tên "' . $v . '".'];
                }
                $upd['name'] = $v;
                break;
            case 'short_name': $upd['short_name'] = bc_clip($value, 100); break;
            case 'address':    $upd['address']    = bc_clip($value, 1000); break;
            case 'receiver':   $upd['receiver']   = bc_clip($value, 255); break;
            case 'phone':      $upd['phone']      = bc_clip($value, 100); break;
            case 'secondary_color': $upd['secondary_color'] = bc_color($value); break;
            case 'parent_customer_id':
                $p = (int) $value;
                if (!bc_parent_exists($p)) return ['ok' => false, 'message' => 'Khách mẹ không tồn tại.'];
                if ($p === (int) $cur['parent_id']) return ['ok' => true, 'row' => $cur];
                // Đơn/phiếu soạn cũ đã ghi khách mẹ cũ — đổi mẹ làm đơn lệch khách -> chỉ cho đổi khi chưa ai dùng.
                if (bc_usage_count($id) > 0) {
                    return ['ok' => false, 'message' => 'Khách con này đã có đơn / phiếu soạn nên không đổi khách mẹ được.'];
                }
                if (bc_name_taken($p, $cur['name'], $id)) {
                    return ['ok' => false, 'message' => 'Khách mẹ mới đã có khách con trùng tên "' . $cur['name'] . '".'];
                }
                $upd['parent_customer_id'] = $p;
                break;
            default:
                return ['ok' => false, 'message' => 'Trường không hợp lệ.'];
        }
        db_update('branch_customers', $upd, "id = $id");
        return ['ok' => true, 'row' => bc_get($id)];
    }

    /**
     * Xoá khách con. Đã có đơn / phiếu soạn dùng -> KHÔNG xoá cứng (mất lịch sử) mà ẩn khỏi danh sách chọn.
     * @return array ['ok'=>bool,'mode'=>'deleted'|'hidden','message'=>string]
     */
    function bc_delete($id)
    {
        bc_ensure_tables();
        $id = (int) $id;
        if (!bc_get($id)) return ['ok' => false, 'message' => 'Không tìm thấy khách con.'];
        if (bc_usage_count($id) > 0) {
            db_update('branch_customers', ['is_active' => 0], "id = $id");
            return ['ok' => true, 'mode' => 'hidden',
                    'message' => 'Khách con này đã có đơn / phiếu soạn nên chỉ được ẩn khỏi danh sách chọn (lịch sử giữ nguyên).'];
        }
        db_delete('branch_customers', "id = $id");
        return ['ok' => true, 'mode' => 'deleted', 'message' => 'Đã xóa khách con.'];
    }

    /** Khách mẹ còn khách con đang dùng không (chặn xoá khách mẹ ở "Quản lý khách hàng"). */
    function bc_parent_has_children($customer_id)
    {
        $cid = (int) $customer_id;
        if ($cid <= 0) return false;
        bc_ensure_tables();
        return (bool) db_fetch_row("SELECT id FROM branch_customers WHERE parent_customer_id = $cid LIMIT 1");
    }
}
