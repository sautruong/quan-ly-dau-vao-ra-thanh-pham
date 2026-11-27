-- Người ghi dòng nhập kho (tbl_users.id) — phục vụ thông báo nổi "YBella đã nhập trước đó lúc 14:07"
-- khi chọn sản phẩm ở view Nhập sản lượng sản xuất (inventory_management/dashboard), tránh nhập trùng trong ngày.
-- Cho phép NULL: dòng ghi TRƯỚC khi có cột này không biết người ghi (thông báo vẫn hiện giờ, chỉ thiếu tên).
--
-- KHÔNG bắt buộc chạy tay: ứng dụng tự tạo cột này ở lần ghi / lần chọn sản phẩm đầu tiên sau khi cập nhật mã
-- (inventory_managementModel.php::im_ensure_created_by_column — cùng lối với permission_ensure_*_column).
ALTER TABLE stock_imports
  ADD COLUMN IF NOT EXISTS created_by INT NULL DEFAULT NULL;
