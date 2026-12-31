<?php

/**
 * production_formula — Công thức sản xuất
 *
 * Nguồn dữ liệu:
 *   - product_materials        : công thức gốc (1 đơn vị). quantity_required,
 *                                sort_order (kéo-thả Trello).
 *   - material_information      : tên NVL (ưu tiên common_material_name), unit,
 *                                classification (Nguyên liệu / Bao bì trong /
 *                                Bao bì ngoài / Nhãn).
 *   - material_inventory        : tồn kho hiện tại (cảnh báo vượt tồn).
 *   - product_recipe_notes      : ghi chú theo sản phẩm (nhập 1 lần dùng nhiều lần).
 *   - product_batch_recipes(+_items) : "Công thức mẻ sản xuất" lưu snapshot khi
 *                                nhân hệ số x2..x200 (KHÔNG ghi đè product_materials).
 *
 * Prefix hàm: pf_*.
 */

/** Đăng ký view vào menu "SẢN XUẤT" (idempotent — chạy ở trang chính). */
function pf_ensure_view_registered()
{
    if (db_num_rows("SHOW TABLES LIKE 'tbl_views'") <= 0) return;
    db_query("INSERT IGNORE INTO tbl_views (module, controller, action, label, group_label, sort)
              VALUES ('production_formula','production_formula','production_formula','Công thức sản xuất mẻ','SẢN XUẤT', 42)");
}

/* ============================================================
 *  Helpers
 * ============================================================ */

/** Tên hiển thị NVL: ưu tiên common_material_name, fallback material_name. */
function pf_display_name($row)
{
    $c = trim((string) ($row['common_material_name'] ?? ''));
    return $c !== '' ? $c : (string) ($row['material_name'] ?? '');
}

/* ============================================================
 *  Search sản phẩm (dropdown keyword)
 * ============================================================ */

function pf_search_products($keyword)
{
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    // Hiện cả sản phẩm CHƯA có công thức (has_recipe=0, xếp sau) để có thể
    // bắt đầu xây công thức mới ngay từ ô tìm kiếm này.
    $sql = "SELECT p.id, p.product_code, p.product_name, p.unit,
                   EXISTS (SELECT 1 FROM product_materials pm WHERE pm.product_id = p.id) AS has_recipe
            FROM products p
            WHERE (p.product_name LIKE '%$k%' OR p.product_code LIKE '%$k%')
            ORDER BY has_recipe DESC, p.product_name ASC
            LIMIT 15";
    $rows = db_fetch_array($sql) ?: [];
    foreach ($rows as &$r) { $r['has_recipe'] = (int) $r['has_recipe']; }
    unset($r);
    return $rows;
}

function pf_get_product($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return null;
    return db_fetch_row(
        "SELECT id, product_code, product_name, common_product_name, unit FROM products WHERE id = $pid LIMIT 1"
    ) ?: null;
}

/* ============================================================
 *  Công thức 1 đơn vị (product_materials)
 * ============================================================ */

/**
 * Trả về toàn bộ thành phần của 1 sản phẩm kèm tồn kho.
 * Mỗi dòng: pm_id, material_id, name, unit, classification, quantity, stock, sort_order.
 */
function pf_get_recipe($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return [];
    $sql = "SELECT pm.id            AS pm_id,
                   pm.material_id   AS material_id,
                   pm.quantity_required AS quantity,
                   pm.sort_order    AS sort_order,
                   mi.material_name AS material_name,
                   mi.common_material_name AS common_material_name,
                   mi.unit          AS unit,
                   mi.classification AS classification,
                   COALESCE(inv.quantity, 0) AS stock,
                   (SELECT COUNT(*) FROM material_images mim WHERE mim.material_id = pm.material_id) AS image_count
            FROM product_materials pm
            JOIN material_information mi ON mi.id = pm.material_id
            LEFT JOIN material_inventory inv ON inv.material_id = pm.material_id
            WHERE pm.product_id = $pid
            ORDER BY pm.sort_order ASC, pm.id ASC";
    $rows = db_fetch_array($sql) ?: [];
    foreach ($rows as &$r) {
        $r['pm_id']         = (int) $r['pm_id'];
        $r['material_id']   = (int) $r['material_id'];
        $r['quantity']      = (float) $r['quantity'];
        $r['stock']         = (float) $r['stock'];
        $r['sort_order']    = (int) $r['sort_order'];
        $r['image_count']   = (int) $r['image_count'];
        $r['display_name']  = pf_display_name($r);
    }
    unset($r);
    return $rows;
}

/** Cập nhật số lượng 1 thành phần (input số lượng sửa trực tiếp). */
function pf_update_quantity($pm_id, $quantity)
{
    $id = (int) $pm_id;
    if ($id <= 0) return false;
    $q = (float) $quantity;
    if ($q < 0) $q = 0;
    db_update('product_materials', ['quantity_required' => $q], "id = $id");
    return true;
}

/**
 * Thêm 1 thành phần mới vào công thức (chọn từ danh mục material_information).
 * Trả về dòng đầy đủ (cùng shape các dòng của pf_get_recipe) để client push
 * thẳng vào mảng recipe, hoặc null nếu thất bại.
 */
function pf_add_recipe_item($product_id, $material_id, $quantity = 0)
{
    $pid = (int) $product_id;
    $mid = (int) $material_id;
    if ($pid <= 0 || $mid <= 0) return null;
    $q = (float) $quantity;
    if ($q < 0) $q = 0;

    $maxRow = db_fetch_row("SELECT COALESCE(MAX(sort_order),0) AS m FROM product_materials WHERE product_id = $pid");
    $order  = ((int) ($maxRow['m'] ?? 0)) + 1;

    $pm_id = (int) db_insert('product_materials', [
        'product_id'        => $pid,
        'material_id'        => $mid,
        'quantity_required'  => $q,
        'sort_order'         => $order,
    ]);
    if ($pm_id <= 0) return null;

    $row = db_fetch_row(
        "SELECT pm.id            AS pm_id,
                pm.material_id   AS material_id,
                pm.quantity_required AS quantity,
                pm.sort_order    AS sort_order,
                mi.material_name AS material_name,
                mi.common_material_name AS common_material_name,
                mi.unit          AS unit,
                mi.classification AS classification,
                COALESCE(inv.quantity, 0) AS stock,
                (SELECT COUNT(*) FROM material_images mim WHERE mim.material_id = pm.material_id) AS image_count
         FROM product_materials pm
         JOIN material_information mi ON mi.id = pm.material_id
         LEFT JOIN material_inventory inv ON inv.material_id = pm.material_id
         WHERE pm.id = $pm_id LIMIT 1"
    );
    if (!$row) return null;
    $row['pm_id']        = (int) $row['pm_id'];
    $row['material_id']  = (int) $row['material_id'];
    $row['quantity']     = (float) $row['quantity'];
    $row['sort_order']   = (int) $row['sort_order'];
    $row['stock']        = (float) $row['stock'];
    $row['image_count']  = (int) $row['image_count'];
    $row['display_name'] = pf_display_name($row);
    return $row;
}

/** Xóa 1 thành phần khỏi công thức (product_materials). */
function pf_delete_recipe_item($pm_id)
{
    $id = (int) $pm_id;
    if ($id <= 0) return false;
    db_delete('product_materials', "id = $id");
    return true;
}

/**
 * Lưu thứ tự thành phần sau khi kéo-thả.
 * $ordered_pm_ids : mảng pm_id theo thứ tự mới (index 0 = trên cùng).
 */
function pf_reorder($product_id, $ordered_pm_ids)
{
    $pid = (int) $product_id;
    if ($pid <= 0 || !is_array($ordered_pm_ids)) return false;
    $order = 1;
    foreach ($ordered_pm_ids as $pm_id) {
        $id = (int) $pm_id;
        if ($id <= 0) continue;
        db_update('product_materials', ['sort_order' => $order], "id = $id AND product_id = $pid");
        $order++;
    }
    return true;
}

/* ============================================================
 *  Ghi chú công thức (nhập 1 lần, dùng nhiều lần)
 * ============================================================ */

function pf_get_recipe_note($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return '';
    $row = db_fetch_row("SELECT note FROM product_recipe_notes WHERE product_id = $pid LIMIT 1");
    return $row ? (string) $row['note'] : '';
}

function pf_save_recipe_note($product_id, $note)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return false;
    $n      = (string) $note;
    $exists = db_fetch_row("SELECT product_id FROM product_recipe_notes WHERE product_id = $pid LIMIT 1");
    if ($exists) {
        db_update('product_recipe_notes', ['note' => $n], "product_id = $pid");
    } else {
        db_insert('product_recipe_notes', ['product_id' => $pid, 'note' => $n]);
    }
    return true;
}

/** Sửa/xóa ghi chú của 1 công thức mẻ đã lưu (tab "Công thức mẻ sản xuất"). */
function pf_update_batch_note($batch_id, $note)
{
    $bid = (int) $batch_id;
    if ($bid <= 0) return false;
    db_update('product_batch_recipes', ['note' => (string) $note], "id = $bid");
    return true;
}

/** Ghi đè/xóa "Tổng sản phẩm" của 1 công thức mẻ. $qty rỗng/không hợp lệ -> NULL
 *  (quay lại dùng giá trị tự tính = multiplier, như trước giờ). */
function pf_update_batch_output_qty($batch_id, $qty)
{
    $bid = (int) $batch_id;
    if ($bid <= 0) return false;
    $q = trim((string) $qty);
    $value = ($q === '' || !is_numeric($q) || (float) $q <= 0) ? null : (float) $q;
    db_update('product_batch_recipes', ['output_qty' => $value], "id = $bid");
    return $value;
}

/* ============================================================
 *  Công thức mẻ sản xuất (snapshot)
 * ============================================================ */

/**
 * Lưu 1 công thức mẻ.
 * $items: [ {material_id, quantity, unit, sort_order}, ... ]
 * Trả batch_id mới.
 */
function pf_save_batch_recipe($product_id, $multiplier, $label, $note, $items)
{
    $pid = (int) $product_id;
    if ($pid <= 0 || !is_array($items) || empty($items)) return 0;
    $mul = (float) $multiplier;
    if ($mul <= 0) $mul = 1;

    $batch_id = (int) db_insert('product_batch_recipes', [
        'product_id' => $pid,
        'label'      => trim((string) $label),
        'multiplier' => $mul,
        'note'       => (string) $note,
    ]);
    if ($batch_id <= 0) return 0;

    $order = 1;
    foreach ($items as $it) {
        $mid    = (int) ($it['material_id'] ?? 0);
        $custom = trim((string) ($it['custom_name'] ?? ''));
        if ($mid <= 0 && $custom === '') continue; // cần material_id hợp lệ HOẶC tên tự do
        db_insert('product_batch_recipe_items', [
            'batch_id'    => $batch_id,
            'material_id' => $mid > 0 ? $mid : null,
            'custom_name' => $mid > 0 ? null : $custom,
            'quantity'    => (float) ($it['quantity'] ?? 0),
            'unit'        => trim((string) ($it['unit'] ?? '')),
            'sort_order'  => isset($it['sort_order']) ? (int) $it['sort_order'] : $order,
        ]);
        $order++;
    }
    return $batch_id;
}

/** Danh sách công thức mẻ đã lưu của 1 sản phẩm (mới nhất trước). */
function pf_list_batch_recipes($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return [];
    $rows = db_fetch_array(
        "SELECT br.id, br.label, br.multiplier, br.note, br.created_at,
                (SELECT COUNT(*) FROM product_batch_recipe_items i WHERE i.batch_id = br.id) AS item_count
         FROM product_batch_recipes br
         WHERE br.product_id = $pid
         ORDER BY br.created_at DESC, br.id DESC"
    ) ?: [];
    foreach ($rows as &$r) {
        $r['id']         = (int) $r['id'];
        $r['multiplier'] = (float) $r['multiplier'];
        $r['item_count'] = (int) $r['item_count'];
    }
    unset($r);
    return $rows;
}

/** Chi tiết 1 công thức mẻ: header + items (kèm tên/tồn NVL). */
function pf_get_batch_recipe($batch_id)
{
    $bid = (int) $batch_id;
    if ($bid <= 0) return null;
    $header = db_fetch_row(
        "SELECT br.id, br.product_id, br.label, br.multiplier, br.output_qty, br.note, br.created_at,
                COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS product_name,
                p.unit AS product_unit
         FROM product_batch_recipes br
         JOIN products p ON p.id = br.product_id
         WHERE br.id = $bid LIMIT 1"
    );
    if (!$header) return null;
    $header['id']         = (int) $header['id'];
    $header['product_id'] = (int) $header['product_id'];
    $header['multiplier'] = (float) $header['multiplier'];
    $header['output_qty'] = $header['output_qty'] !== null ? (float) $header['output_qty'] : null;
    $header['version']    = pf_batch_version($bid);

    // material_unit: đơn vị của kho lúc này. Mẻ lưu đã lâu có thể ghi theo đơn vị khác (kg, kho nay tính g).
    $items = db_fetch_array(
        "SELECT bri.id AS item_id, bri.material_id, bri.custom_name, bri.quantity, bri.unit,
                bri.conv_unit, bri.conv_ratio, bri.sort_order,
                mi.material_name, mi.common_material_name, mi.classification, mi.unit AS material_unit,
                COALESCE(inv.quantity, 0) AS stock,
                CASE WHEN bri.material_id IS NULL THEN 0
                     ELSE (SELECT COUNT(*) FROM material_images mim WHERE mim.material_id = bri.material_id) END AS image_count
         FROM product_batch_recipe_items bri
         LEFT JOIN material_information mi ON mi.id = bri.material_id
         LEFT JOIN material_inventory inv ON inv.material_id = bri.material_id
         WHERE bri.batch_id = $bid
         ORDER BY bri.sort_order ASC, bri.id ASC"
    ) ?: [];
    foreach ($items as &$r) {
        $r['item_id']      = (int) $r['item_id'];
        $r['material_id']  = $r['material_id'] !== null ? (int) $r['material_id'] : null;
        $r['quantity']     = (float) $r['quantity'];
        $r['stock']        = (float) $r['stock'];
        $r['sort_order']   = (int) $r['sort_order'];
        $r['image_count']  = (int) $r['image_count'];
        $r['conv_ratio']   = $r['conv_ratio'] !== null ? (float) $r['conv_ratio'] : null;
        $r['is_custom']    = $r['material_id'] === null;
        $r['display_name'] = $r['is_custom'] ? (string) ($r['custom_name'] ?? '') : pf_display_name($r);
    }
    unset($r);
    $header['items'] = $items;
    return $header;
}

/**
 * Nhân bản 1 công thức mẻ đã lưu thành 1 mẻ mới độc lập (header + toàn bộ
 * items), để sửa tiếp mà không ảnh hưởng bản gốc. Trả về id mẻ mới, hoặc 0.
 */
function pf_duplicate_batch_recipe($batch_id)
{
    $bid = (int) $batch_id;
    if ($bid <= 0) return 0;
    $src = pf_get_batch_recipe($bid);
    if (!$src) return 0;

    $label  = trim((string) $src['label']);
    $new_id = (int) db_insert('product_batch_recipes', [
        'product_id' => $src['product_id'],
        'label'      => $label !== '' ? $label . ' (bản sao)' : '',
        'multiplier' => $src['multiplier'],
        'output_qty' => $src['output_qty'],
        'note'       => (string) $src['note'],
    ]);
    if ($new_id <= 0) return 0;

    foreach ($src['items'] as $it) {
        $mid = isset($it['material_id']) ? (int) $it['material_id'] : 0;
        db_insert('product_batch_recipe_items', [
            'batch_id'    => $new_id,
            'material_id' => $mid > 0 ? $mid : null,
            'custom_name' => $mid > 0 ? null : ($it['custom_name'] ?? null),
            'quantity'    => $it['quantity'],
            'unit'        => $it['unit'],
            'conv_unit'   => $it['conv_unit'] ?? null,
            'conv_ratio'  => $it['conv_ratio'] ?? null,
            'sort_order'  => $it['sort_order'],
        ]);
    }
    return $new_id;
}

function pf_delete_batch_recipe($batch_id)
{
    $bid = (int) $batch_id;
    if ($bid <= 0) return false;
    db_delete('product_batch_recipes', "id = $bid"); // items cascade
    return true;
}

/* ---- Sửa trực tiếp từng dòng công thức mẻ (product_batch_recipe_items) ---- */

/** Cập nhật số lượng 1 dòng công thức mẻ. */
function pf_update_batch_item_quantity($item_id, $quantity)
{
    $id = (int) $item_id;
    if ($id <= 0) return false;
    $q = (float) $quantity;
    if ($q < 0) $q = 0;
    db_update('product_batch_recipe_items', ['quantity' => $q], "id = $id");
    return true;
}

/**
 * "Quy đổi đơn vị" cho 1 dòng công thức mẻ — chỉ đổi cách hiển thị/lưu số
 * lượng của DÒNG NÀY trong công thức mẻ (vd kg -> thùng, ratio 25 nghĩa là
 * 1 thùng = 25 kg), KHÔNG đụng material_information.unit. $conv_unit rỗng
 * = bỏ quy đổi, quay lại hiển thị theo unit gốc.
 */
function pf_update_batch_item_conversion($item_id, $conv_unit, $conv_ratio)
{
    $id = (int) $item_id;
    if ($id <= 0) return false;
    $cu = trim((string) $conv_unit);
    $ratio = (float) $conv_ratio;
    if ($cu === '' || $ratio <= 0) {
        db_update('product_batch_recipe_items', ['conv_unit' => null, 'conv_ratio' => null], "id = $id");
    } else {
        db_update('product_batch_recipe_items', ['conv_unit' => $cu, 'conv_ratio' => $ratio], "id = $id");
    }
    return true;
}

/** Lưu thứ tự các dòng công thức mẻ sau khi kéo-thả. */
function pf_reorder_batch_items($batch_id, $ordered_item_ids)
{
    $bid = (int) $batch_id;
    if ($bid <= 0 || !is_array($ordered_item_ids)) return false;
    $order = 1;
    foreach ($ordered_item_ids as $iid) {
        $id = (int) $iid;
        if ($id <= 0) continue;
        db_update('product_batch_recipe_items', ['sort_order' => $order], "id = $id AND batch_id = $bid");
        $order++;
    }
    return true;
}

/** Xóa 1 dòng công thức mẻ. */
function pf_delete_batch_item($item_id)
{
    $id = (int) $item_id;
    if ($id <= 0) return false;
    db_delete('product_batch_recipe_items', "id = $id");
    return true;
}

/**
 * Thêm 1 dòng vào 1 công thức mẻ ĐÃ LƯU sẵn — hoặc chọn NVL có trong danh
 * mục ($material_id > 0), hoặc gõ tên tự do ($custom_name, không cần có
 * trong material_information — vd "màu thực phẩm pha sẵn", "nước tinh khiết").
 * Trả về dòng đầy đủ (cùng shape items của pf_get_batch_recipe) hoặc null.
 */
function pf_add_batch_item($batch_id, $material_id, $custom_name, $quantity, $unit)
{
    $bid    = (int) $batch_id;
    if ($bid <= 0) return null;
    $mid    = (int) $material_id;
    $custom = trim((string) $custom_name);
    if ($mid <= 0 && $custom === '') return null;

    $maxRow = db_fetch_row("SELECT COALESCE(MAX(sort_order),0) AS m FROM product_batch_recipe_items WHERE batch_id = $bid");
    $order  = ((int) ($maxRow['m'] ?? 0)) + 1;

    $item_id = (int) db_insert('product_batch_recipe_items', [
        'batch_id'    => $bid,
        'material_id' => $mid > 0 ? $mid : null,
        'custom_name' => $mid > 0 ? null : $custom,
        'quantity'    => (float) $quantity,
        'unit'        => trim((string) $unit),
        'sort_order'  => $order,
    ]);
    if ($item_id <= 0) return null;

    $row = db_fetch_row(
        "SELECT bri.id AS item_id, bri.material_id, bri.custom_name, bri.quantity, bri.unit,
                bri.conv_unit, bri.conv_ratio, bri.sort_order,
                mi.material_name, mi.common_material_name, mi.classification,
                COALESCE(inv.quantity,0) AS stock,
                CASE WHEN bri.material_id IS NULL THEN 0
                     ELSE (SELECT COUNT(*) FROM material_images mim WHERE mim.material_id = bri.material_id) END AS image_count
         FROM product_batch_recipe_items bri
         LEFT JOIN material_information mi ON mi.id = bri.material_id
         LEFT JOIN material_inventory inv ON inv.material_id = bri.material_id
         WHERE bri.id = $item_id LIMIT 1"
    );
    if (!$row) return null;
    $row['item_id']     = (int) $row['item_id'];
    $row['material_id'] = $row['material_id'] !== null ? (int) $row['material_id'] : null;
    $row['quantity']    = (float) $row['quantity'];
    $row['stock']       = (float) $row['stock'];
    $row['sort_order']  = (int) $row['sort_order'];
    $row['image_count'] = (int) $row['image_count'];
    $row['conv_ratio']  = $row['conv_ratio'] !== null ? (float) $row['conv_ratio'] : null;
    $row['is_custom']   = $row['material_id'] === null;
    $row['display_name'] = $row['is_custom'] ? (string) ($row['custom_name'] ?? '') : pf_display_name($row);
    return $row;
}

/* ============================================================
 *  Tên thành phần — đổi NVL của 1 dòng công thức
 * ============================================================ */

/** Search NVL cho dropdown sửa tên thành phần. */
function pf_search_materials($keyword)
{
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    // Kèm tồn + số ảnh, cùng dạng với pf_update_recipe_material: ở công thức mẻ (x2+) client dùng thẳng dòng này, không ghi DB.
    $sql = "SELECT mi.id, mi.id AS material_id, mi.material_name, mi.common_material_name, mi.unit, mi.classification,
                   COALESCE(inv.quantity, 0) AS stock,
                   (SELECT COUNT(*) FROM material_images mim WHERE mim.material_id = mi.id) AS image_count
            FROM material_information mi
            LEFT JOIN material_inventory inv ON inv.material_id = mi.id
            WHERE mi.material_name LIKE '%$k%' OR mi.common_material_name LIKE '%$k%'
            ORDER BY mi.material_name ASC
            LIMIT 15";
    $rows = db_fetch_array($sql) ?: [];
    foreach ($rows as &$r) {
        $r['id']           = (int) $r['id'];
        $r['material_id']  = (int) $r['material_id'];
        $r['stock']        = (float) $r['stock'];
        $r['image_count']  = (int) $r['image_count'];
        $r['display_name'] = pf_display_name($r);
    }
    unset($r);
    return $rows;
}

/**
 * Sửa "tên thường gọi" (common_material_name) của 1 NVL — ảnh hưởng toàn bộ
 * dòng công thức dùng NVL này. (material_name KHÔNG sửa qua đây.)
 */
function pf_rename_material_common($material_id, $name)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return false;
    db_update('material_information', ['common_material_name' => trim((string) $name)], "id = $mid");
    return true;
}

/** Đổi NVL (material_id) của 1 dòng product_materials. */
function pf_update_recipe_material($pm_id, $material_id)
{
    $id  = (int) $pm_id;
    $mid = (int) $material_id;
    if ($id <= 0 || $mid <= 0) return null;
    db_update('product_materials', ['material_id' => $mid], "id = $id");
    // Trả lại thông tin NVL mới (kèm tồn + số ảnh) để client repaint dòng.
    $row = db_fetch_row(
        "SELECT mi.id AS material_id, mi.material_name, mi.common_material_name, mi.unit,
                mi.classification, COALESCE(inv.quantity,0) AS stock,
                (SELECT COUNT(*) FROM material_images mim WHERE mim.material_id = mi.id) AS image_count
         FROM material_information mi
         LEFT JOIN material_inventory inv ON inv.material_id = mi.id
         WHERE mi.id = $mid LIMIT 1"
    );
    if (!$row) return null;
    $row['material_id']  = (int) $row['material_id'];
    $row['stock']        = (float) $row['stock'];
    $row['image_count']  = (int) $row['image_count'];
    $row['display_name'] = pf_display_name($row);
    return $row;
}

/* ============================================================
 *  Xem nhanh tồn kho (NVL / Thành phẩm) — giống long_term_production_plan
 * ============================================================ */

function pf_material_stock_search($keyword)
{
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    $sql = "SELECT mi.id, mi.material_name AS name,
                   COALESCE(NULLIF(mi.unit,''),'') AS unit,
                   COALESCE(inv.quantity,0) AS quantity
            FROM material_information mi
            LEFT JOIN material_inventory inv ON inv.material_id = mi.id
            WHERE mi.material_name LIKE '%$k%'
            ORDER BY mi.material_name ASC
            LIMIT 15";
    return db_fetch_array($sql) ?: [];
}

function pf_product_stock_search($keyword)
{
    $kw = trim((string) $keyword);
    if ($kw === '') return [];
    $k = escape_string($kw);
    $sql = "SELECT p.id, p.product_name AS name,
                   COALESCE(NULLIF(p.unit,''),'') AS unit,
                   COALESCE(fgi.quantity,0) AS quantity
            FROM products p
            LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
            WHERE p.product_name LIKE '%$k%'
            ORDER BY p.product_name ASC
            LIMIT 15";
    return db_fetch_array($sql) ?: [];
}

/**
 * Thông tin nhanh 1 nguyên liệu — hiện khi click tên NVL ở tab "Công thức mẻ sản xuất":
 * tên hệ thống, đơn vị, tồn kho hiện tại, các sản phẩm đang dùng NVL này (theo BOM
 * product_materials), định mức dùng 1/3/6 tháng gần nhất (tổng số lượng đã xuất cho
 * sản xuất trong N ngày, cùng nguồn raw_material_production_issue_data với order_material).
 */
function pf_get_material_info($material_id)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return null;

    $mat = db_fetch_row(
        "SELECT mi.material_name, mi.common_material_name, COALESCE(mi.classification,'') AS classification,
                COALESCE(NULLIF(mi.unit,''),'') AS unit,
                COALESCE(inv.quantity,0) AS stock
         FROM material_information mi
         LEFT JOIN material_inventory inv ON inv.material_id = mi.id
         WHERE mi.id = $mid LIMIT 1"
    );
    if (!$mat) return null;

    $sys_name = trim((string) $mat['material_name']);
    if ($sys_name === '') $sys_name = trim((string) $mat['common_material_name']);

    $prodRows = db_fetch_array(
        "SELECT DISTINCT p.id, p.product_name
         FROM product_materials pm
         JOIN products p ON p.id = pm.product_id
         WHERE pm.material_id = $mid
         ORDER BY p.product_name ASC"
    ) ?: [];
    $products = array_map(function ($p) {
        return ['id' => (int) $p['id'], 'name' => (string) $p['product_name']];
    }, $prodRows);

    $usage_sum = function ($days) use ($mid) {
        $d = (int) $days;
        $row = db_fetch_row(
            "SELECT COALESCE(SUM(quantity),0) AS q
             FROM raw_material_production_issue_data
             WHERE material_id = $mid AND created_at >= (NOW() - INTERVAL $d DAY)"
        );
        return $row ? (float) $row['q'] : 0.0;
    };

    return [
        'material_id' => $mid,
        'system_name' => $sys_name,
        'common_name' => trim((string) $mat['common_material_name']),
        'classification' => (string) $mat['classification'],
        'unit'        => (string) $mat['unit'],
        'stock'       => (float) $mat['stock'],
        'products'    => $products,
        'use_1m'      => $usage_sum(30),
        'use_3m'      => $usage_sum(90),
        'use_6m'      => $usage_sum(180),
    ];
}

/* ============================================================
 *  Hình ảnh nguyên liệu (cột "Thao tác")
 * ============================================================ */

function pf_material_images_dir()
{
    return APPPATH . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR
        . 'uploads' . DIRECTORY_SEPARATOR . 'material_images';
}

function pf_list_material_images($material_id)
{
    $mid = (int) $material_id;
    if ($mid <= 0) return [];
    $rows = db_fetch_array(
        "SELECT id, file_path, created_at FROM material_images
         WHERE material_id = $mid ORDER BY id ASC"
    ) ?: [];
    foreach ($rows as &$r) { $r['id'] = (int) $r['id']; }
    unset($r);
    return $rows;
}

/** Lưu các file ảnh upload cho 1 NVL. $files = $_FILES['files']. */
function pf_save_material_images($material_id, $files)
{
    $mid = (int) $material_id;
    if ($mid <= 0 || empty($files) || !isset($files['name'])) {
        return ['ok' => false, 'saved' => [], 'errors' => ['Tham số không hợp lệ.']];
    }
    $allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
    $abs_dir = pf_material_images_dir();
    if (!is_dir($abs_dir)) @mkdir($abs_dir, 0777, true);
    $rel_web = 'public/uploads/material_images';

    // Chuẩn hoá mảng files (hỗ trợ nhiều file).
    $names = (array) $files['name'];
    $tmps  = (array) $files['tmp_name'];
    $errs  = (array) $files['error'];

    $saved = [];
    $errors = [];
    foreach ($names as $i => $name) {
        if (($errs[$i] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) continue;
        if (($errs[$i] ?? 1) !== UPLOAD_ERR_OK) { $errors[] = 'Tải thất bại: ' . $name; continue; }
        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        if (!in_array($ext, $allowed, true)) { $errors[] = 'Định dạng không hợp lệ: ' . $name; continue; }

        $base     = preg_replace('/[^A-Za-z0-9_\-]/', '_', pathinfo($name, PATHINFO_FILENAME));
        $base     = $base !== '' ? $base : 'img';
        $unique   = $mid . '_' . time() . '_' . substr(md5($name . mt_rand()), 0, 6);
        $filename = $unique . '_' . $base . '.' . $ext;
        $abs_path = $abs_dir . DIRECTORY_SEPARATOR . $filename;

        $moved = is_uploaded_file($tmps[$i])
            ? move_uploaded_file($tmps[$i], $abs_path)
            : @rename($tmps[$i], $abs_path);
        if (!$moved) { $errors[] = 'Không thể lưu: ' . $name; continue; }

        $file_path = $rel_web . '/' . $filename;
        $id = (int) db_insert('material_images', ['material_id' => $mid, 'file_path' => $file_path]);
        $saved[] = ['id' => $id, 'file_path' => $file_path];
    }
    return ['ok' => empty($errors) || !empty($saved), 'saved' => $saved, 'errors' => $errors];
}

function pf_delete_material_image($image_id)
{
    $id = (int) $image_id;
    if ($id <= 0) return false;
    $row = db_fetch_row("SELECT file_path FROM material_images WHERE id = $id LIMIT 1");
    if ($row && !empty($row['file_path'])) {
        $abs = APPPATH . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $row['file_path']);
        if (is_file($abs)) @unlink($abs);
    }
    db_delete('material_images', "id = $id");
    return true;
}

/**
 * Danh sách ảnh của nhiều NVL cùng lúc (tránh N+1 query khi xem gallery
 * cả công thức). $material_ids: mảng id (int).
 */
function pf_list_images_for_materials($material_ids)
{
    $ids = array_values(array_unique(array_filter(array_map('intval', (array) $material_ids), function ($v) {
        return $v > 0;
    })));
    if (empty($ids)) return [];
    $in = implode(',', $ids); // toàn số nguyên đã ép kiểu -> an toàn nối chuỗi
    $rows = db_fetch_array(
        "SELECT mim.id, mim.material_id, mim.file_path, mim.created_at,
                mi.material_name, mi.common_material_name
         FROM material_images mim
         JOIN material_information mi ON mi.id = mim.material_id
         WHERE mim.material_id IN ($in)
         ORDER BY mim.material_id ASC, mim.id ASC"
    ) ?: [];
    foreach ($rows as &$r) {
        $r['id']           = (int) $r['id'];
        $r['material_id']  = (int) $r['material_id'];
        $r['display_name'] = pf_display_name($r);
    }
    unset($r);
    return $rows;
}

/** Gallery ảnh của toàn bộ NVL đang có trong công thức 1 đơn vị của 1 sản phẩm. */
function pf_list_recipe_images_gallery($product_id)
{
    $pid = (int) $product_id;
    if ($pid <= 0) return [];
    $rows = db_fetch_array("SELECT DISTINCT material_id FROM product_materials WHERE product_id = $pid") ?: [];
    $mids = array_map(function ($r) { return (int) $r['material_id']; }, $rows);
    return pf_list_images_for_materials($mids);
}

/* ============================================================
 *  Sửa tên (label) công thức mẻ — sửa 1 lần dùng nhiều lần
 * ============================================================ */

/** Đổi tên hiển thị của 1 công thức mẻ (product_batch_recipes.label). */
function pf_update_batch_label($batch_id, $label)
{
    $bid = (int) $batch_id;
    if ($bid <= 0) return false;
    db_update('product_batch_recipes', ['label' => trim((string) $label)], "id = $bid");
    return true;
}

/* ============================================================
 *  Thông tin tiêu đề phiếu Share (app_settings, prefix pf_share.*)
 *  "Sửa một lần dùng nhiều lần" — tên công ty + địa chỉ in trên phiếu share.
 * ============================================================ */

/** Tạo bảng app_settings nếu chưa có (1 lần / request). */
function pf_app_settings_ensure()
{
    static $done = false;
    if ($done) return;
    $done = true;
    db_query("CREATE TABLE IF NOT EXISTS app_settings (
        setting_key   VARCHAR(100) NOT NULL,
        setting_value TEXT DEFAULT NULL,
        PRIMARY KEY (setting_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

/** Giá trị mặc định + whitelist key cho phép sửa của phiếu share. */
function pf_share_settings_defaults()
{
    return [
        'company_name'    => 'VUA AN TOÀN',
        'company_address' => '1/13Z Ấp Tiền Lân, Xã Bà Điểm, TP Hồ Chí Minh, Việt Nam',
    ];
}

/** Lấy toàn bộ thông tin tiêu đề phiếu share (default + override đã lưu). */
function pf_get_share_settings()
{
    pf_app_settings_ensure();
    $out  = pf_share_settings_defaults();
    $rows = db_fetch_array("SELECT setting_key, setting_value FROM app_settings
                            WHERE setting_key LIKE 'pf_share.%'") ?: [];
    foreach ($rows as $r) {
        $k = substr((string) $r['setting_key'], strlen('pf_share.'));
        if (array_key_exists($k, $out) && $r['setting_value'] !== null) {
            $out[$k] = (string) $r['setting_value'];
        }
    }
    return $out;
}

/** Lưu 1 thông tin tiêu đề phiếu share (chỉ chấp nhận key trong whitelist). */
function pf_save_share_setting($key, $value)
{
    $key = (string) $key;
    if (!array_key_exists($key, pf_share_settings_defaults())) return false;
    pf_app_settings_ensure();
    $full = 'pf_share.' . $key;
    $fk   = escape_string($full);
    $exists = db_num_rows("SELECT 1 FROM app_settings WHERE setting_key = '$fk'") > 0;
    if ($exists) {
        db_update('app_settings', ['setting_value' => (string) $value], "setting_key = '$fk'");
    } else {
        db_insert('app_settings', ['setting_key' => $full, 'setting_value' => (string) $value]);
    }
    return true;
}

/* ============================================================
 *  BẢN ĐIỆN THOẠI (production_formula_mobile.js)
 *  Danh sách gọn để tìm không dấu ngay trong máy. Chỗ sửa gom lại gửi một lần, ghi trong MỘT giao dịch: mạng xưởng rớt giữa
 *  chừng thì công thức còn nguyên như cũ, không lưu được nửa vời.
 * ============================================================ */

/** Người đang đăng nhập có xem được màn này không (quản trị, hoặc đã được cấp màn đó). */
function pf_can_view($module, $controller, $action)
{
    $user = permission_current_user();
    if (permission_is_admin($user)) return true;
    $view = permission_find_view($module, $controller, $action);
    return $view && permission_user_has_view((int) ($user['id'] ?? 0), (int) $view['id']);
}

/** Mọi sản phẩm: tên, đơn vị, n = số thành phần, batches = số mẻ đã lưu. Món có công thức đứng trước. */
function pf_phone_products()
{
    $rows = db_fetch_array(
        "SELECT p.id, p.product_code AS code, p.product_name AS name, COALESCE(p.common_product_name, '') AS common,
                COALESCE(p.unit, '') AS unit, COALESCE(pm.n, 0) AS n, COALESCE(br.n, 0) AS batches
           FROM products p
           LEFT JOIN (SELECT product_id, COUNT(*) AS n FROM product_materials GROUP BY product_id) pm ON pm.product_id = p.id
           LEFT JOIN (SELECT product_id, COUNT(*) AS n FROM product_batch_recipes GROUP BY product_id) br ON br.product_id = p.id
          ORDER BY (pm.n IS NULL), p.product_name"
    ) ?: [];
    foreach ($rows as &$r) {
        foreach (['id', 'n', 'batches'] as $k) $r[$k] = (int) $r[$k];
    }
    unset($r);
    return $rows;
}

/** Kế hoạch sản xuất đang chạy: ngày và các món. null = người này không được xem màn Kế hoạch sản xuất hằng ngày. */
function pf_phone_plan()
{
    if (!pf_can_view('production_staff', 'production_staff', 'plan_for_staff')) return null;
    require_once __DIR__ . '/../../../libraries/ltp_share_notify.php';
    $rows = db_fetch_array(
        "SELECT p.id, COALESCE(NULLIF(p.common_product_name, ''), p.product_name) AS name, COALESCE(p.unit, '') AS unit, pp.quantity AS qty
           FROM production_plans pp
           JOIN products p ON p.id = pp.product_id
          ORDER BY pp.id"
    ) ?: [];
    foreach ($rows as &$r) {
        foreach (['id', 'qty'] as $k) $r[$k] = (int) $r[$k];
    }
    unset($r);
    return ['date' => ltpn_current_plan_date(), 'items' => $rows];
}

/** Mọi nguyên vật liệu và thành phẩm kèm tồn: xem tồn, thêm thành phần, đổi nguyên liệu. */
function pf_phone_stock()
{
    $materials = db_fetch_array(
        "SELECT mi.id, COALESCE(mi.material_name, '') AS name, COALESCE(mi.common_material_name, '') AS common,
                COALESCE(mi.unit, '') AS unit, COALESCE(mi.classification, '') AS cls, COALESCE(inv.quantity, 0) AS stock
           FROM material_information mi
           LEFT JOIN material_inventory inv ON inv.material_id = mi.id
          ORDER BY mi.material_name"
    ) ?: [];
    $products = db_fetch_array(
        "SELECT p.id, p.product_name AS name, COALESCE(p.common_product_name, '') AS common, COALESCE(p.unit, '') AS unit, COALESCE(fgi.quantity, 0) AS stock
           FROM products p
           LEFT JOIN finished_goods_inventory fgi ON fgi.product_id = p.id
          ORDER BY p.product_name"
    ) ?: [];
    foreach ([&$materials, &$products] as &$list) {
        foreach ($list as &$r) {
            $r['id']    = (int) $r['id'];
            $r['stock'] = (float) $r['stock'];
        }
        unset($r);
    }
    unset($list);
    return ['materials' => $materials, 'products' => $products];
}

/** Dấu vân tay công thức 1 đơn vị. Cùng bảng nên cùng cách tính với màn Định mức. */
function pf_recipe_version($product_id)
{
    require_once __DIR__ . '/../../production_norm/models/production_normModel.php';
    return pn_version(pn_get_rows($product_id));
}

/** Lưu trọn công thức 1 đơn vị, đi đúng đường của màn Định mức (chặn trùng nguyên liệu, so dấu vân tay). Xem pn_save_norm(). */
function pf_save_recipe($product_id, array $items, $version)
{
    require_once __DIR__ . '/../../production_norm/models/production_normModel.php';
    return pn_save_norm($product_id, $items, $version);
}

/** Dấu vân tay một mẻ đã lưu: ghi chú, số thực tế ra được, mọi dòng. '' = mẻ không còn. */
function pf_batch_version($batch_id, $for_update = false)
{
    $bid  = (int) $batch_id;
    $lock = $for_update ? ' FOR UPDATE' : '';
    $head = db_fetch_row("SELECT id, note, output_qty FROM product_batch_recipes WHERE id = $bid$lock");
    if (!$head) return '';
    $rows = db_fetch_array(
        "SELECT id, material_id, custom_name, quantity, unit, conv_unit, conv_ratio, sort_order
           FROM product_batch_recipe_items WHERE batch_id = $bid ORDER BY id$lock"
    ) ?: [];
    return md5(json_encode([$head, $rows]));
}

/**
 * Lưu một lượt sửa của mẻ đã lưu, theo đúng danh sách + thứ tự gửi lên. Dòng cũ (có id) chỉ đổi số lượng, quy đổi, thứ tự; dòng mới
 * (id = 0) thêm vào; dòng không còn trong danh sách thì xóa.
 *
 * @param array  $items      [['id', 'material_id', 'custom_name', 'unit', 'quantity', 'conv_unit', 'conv_ratio'], ...]
 * @param string $output_qty số thực tế ra được, '' = dùng số tự tính
 * @param string $version    dấu vân tay lúc mở (pf_batch_version)
 * @return array ['success' => bool, 'message' => string, 'conflict' => bool]
 */
function pf_save_batch_edit($batch_id, array $items, $note, $output_qty, $version)
{
    global $conn;
    $fail = static function ($message, $conflict = false) {
        return ['success' => false, 'message' => $message, 'conflict' => $conflict];
    };
    $bid = (int) $batch_id;

    // 1) Chặn dữ liệu sai TRƯỚC khi đụng bảng.
    if (!$items) return $fail('Mẻ phải còn ít nhất một thành phần. Muốn bỏ hẳn thì xóa mẻ.');
    if (count($items) > 200) return $fail('Quá nhiều thành phần.');
    $out = trim((string) $output_qty);
    if ($out !== '' && (!is_numeric($out) || (float) $out <= 0 || (float) $out > 9999999999)) {
        return $fail('Số thực tế ra được phải lớn hơn 0.');
    }
    $clean = [];
    foreach ($items as $it) {
        if (!is_array($it)) return $fail('Dữ liệu thành phần không hợp lệ.');
        $qty = $it['quantity'] ?? null;
        if (!is_numeric($qty) || (float) $qty < 0 || (float) $qty > 999999999) {
            return $fail('Số lượng phải là số từ 0 trở lên và không quá lớn.');
        }
        $conv_unit  = trim((string) ($it['conv_unit'] ?? ''));
        $conv_ratio = (float) ($it['conv_ratio'] ?? 0);
        $has_conv   = $conv_unit !== '' && $conv_ratio > 0;
        $row = [
            'id'          => (int) ($it['id'] ?? 0),
            'material_id' => (int) ($it['material_id'] ?? 0),
            'custom_name' => trim((string) ($it['custom_name'] ?? '')),
            'unit'        => trim((string) ($it['unit'] ?? '')),
            'data'        => [
                'quantity'   => number_format((float) $qty, 3, '.', ''),
                'conv_unit'  => $has_conv ? $conv_unit : null,
                'conv_ratio' => $has_conv ? number_format($conv_ratio, 6, '.', '') : null,
                'sort_order' => count($clean) + 1,
            ],
        ];
        if ($row['id'] <= 0 && $row['material_id'] <= 0 && $row['custom_name'] === '') return $fail('Có thành phần chưa có tên.');
        if (mb_strlen($row['custom_name']) > 255 || mb_strlen($row['unit']) > 50 || mb_strlen($conv_unit) > 50) {
            return $fail('Tên hoặc đơn vị quá dài.');
        }
        $clean[] = $row;
    }

    // 2) Ghi trong một giao dịch: khóa mẻ rồi mới so dấu vân tay.
    mysqli_begin_transaction($conn);
    $abort = static function ($message, $conflict = false) use ($conn, $fail) {
        mysqli_rollback($conn);
        return $fail($message, $conflict);
    };
    $current = pf_batch_version($bid, true);
    if ($current === '') return $abort('Mẻ này vừa bị xóa ở nơi khác.');
    if ($current !== (string) $version) return $abort('Mẻ này vừa được sửa ở nơi khác.', true);

    $left = [];         // dòng đang có mà danh sách gửi lên chưa nhắc tới
    foreach (db_fetch_array("SELECT id FROM product_batch_recipe_items WHERE batch_id = $bid") ?: [] as $r) $left[(int) $r['id']] = true;
    foreach ($clean as $c) {
        if ($c['id'] > 0) {
            if (!isset($left[$c['id']])) return $abort('Dữ liệu thành phần không hợp lệ.');
            unset($left[$c['id']]);
            db_update('product_batch_recipe_items', $c['data'], "id = {$c['id']}");
            continue;
        }
        $mid = $c['material_id'];
        if ($mid > 0 && !db_fetch_row("SELECT id FROM material_information WHERE id = $mid LIMIT 1")) {
            return $abort('Có nguyên liệu không còn trong danh mục.');
        }
        db_insert('product_batch_recipe_items', [
            'batch_id'    => $bid,
            'material_id' => $mid > 0 ? $mid : null,
            'custom_name' => $mid > 0 ? null : $c['custom_name'],
            'unit'        => $c['unit'],
        ] + $c['data']);
    }
    foreach (array_keys($left) as $id) db_delete('product_batch_recipe_items', "id = $id");
    db_update('product_batch_recipes', ['note' => (string) $note, 'output_qty' => $out === '' ? null : (float) $out], "id = $bid");
    mysqli_commit($conn);

    return ['success' => true, 'message' => '', 'conflict' => false];
}
