-- QAROMI CARE Phase 2 - trạng thái vận chuyển độc lập
-- An toàn khi chạy lại: chỉ thêm cột/index còn thiếu, không xóa hoặc đổi dữ liệu nghiệp vụ cũ.
SET @db := DATABASE();

DELIMITER $$
DROP PROCEDURE IF EXISTS qaromi_add_column_if_missing$$
CREATE PROCEDURE qaromi_add_column_if_missing(IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_definition TEXT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME=p_table AND COLUMN_NAME=p_column) THEN
        SET @sql := CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
        PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    END IF;
END$$
DELIMITER ;

CALL qaromi_add_column_if_missing('ticket_deliveries','delivery_status',"VARCHAR(20) NOT NULL DEFAULT 'PENDING' AFTER total_fee");
CALL qaromi_add_column_if_missing('ticket_deliveries','handed_over_at','DATETIME NULL AFTER delivery_status');
CALL qaromi_add_column_if_missing('ticket_deliveries','delivered_at','DATETIME NULL AFTER handed_over_at');
CALL qaromi_add_column_if_missing('ticket_deliveries','settled_at','DATETIME NULL AFTER delivered_at');
CALL qaromi_add_column_if_missing('ticket_deliveries','settled_by_user_id','INT NULL AFTER settled_at');
CALL qaromi_add_column_if_missing('ticket_deliveries','delivery_note','TEXT NULL AFTER settled_by_user_id');
DROP PROCEDURE qaromi_add_column_if_missing;

-- Giữ đúng lịch sử: Ticket đã hoàn thành trước Phase 2 được coi là đã đối soát.
UPDATE ticket_deliveries td
JOIN tickets t ON t.id=td.ticket_id
SET td.delivery_status='SETTLED',
    td.delivered_at=COALESCE(td.delivered_at, TIMESTAMP(t.execution_date, '00:00:00')),
    td.settled_at=COALESCE(td.settled_at, TIMESTAMP(t.execution_date, '00:00:00'))
WHERE t.status='COMPLETED' AND td.delivery_status='PENDING';

-- Chuẩn hóa giá trị lạ nhưng không đụng các trạng thái hợp lệ.
UPDATE ticket_deliveries SET delivery_status='PENDING'
WHERE delivery_status IS NULL OR delivery_status NOT IN ('PENDING','HANDED_OVER','DELIVERED','SETTLED');

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ticket_deliveries' AND INDEX_NAME='idx_delivery_deliverer_status');
SET @sql := IF(@idx_exists=0, 'ALTER TABLE ticket_deliveries ADD INDEX idx_delivery_deliverer_status (deliverer_emp_id, delivery_status)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT delivery_status, COUNT(*) AS total FROM ticket_deliveries GROUP BY delivery_status;
