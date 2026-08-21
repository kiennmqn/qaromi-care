USE qaromi_system;

CREATE TABLE IF NOT EXISTS ticket_events (
  id BIGINT NOT NULL AUTO_INCREMENT,
  ticket_id INT NOT NULL,
  actor_user_id INT NULL,
  actor_name VARCHAR(150) NOT NULL,
  event_type VARCHAR(40) NOT NULL,
  old_value TEXT NULL,
  new_value TEXT NULL,
  details TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ticket_events_ticket_created (ticket_id, created_at),
  CONSTRAINT fk_ticket_events_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id),
  CONSTRAINT fk_ticket_events_actor FOREIGN KEY (actor_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  ticket_id INT NULL,
  notification_type VARCHAR(40) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notifications_user_read (user_id, read_at, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mobile_push_tokens (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  expo_push_token VARCHAR(255) NOT NULL,
  device_name VARCHAR(150) NULL,
  platform VARCHAR(20) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mobile_push_token (expo_push_token),
  KEY idx_mobile_push_user_active (user_id, active),
  CONSTRAINT fk_mobile_push_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_attachments (
  id BIGINT NOT NULL AUTO_INCREMENT,
  ticket_id INT NOT NULL,
  uploaded_by_user_id INT NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(100) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INT NOT NULL,
  caption VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ticket_attachment_stored (stored_name),
  KEY idx_ticket_attachments_ticket_created (ticket_id, created_at),
  CONSTRAINT fk_ticket_attachments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_ticket_attachments_user FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO system_settings(setting_key, setting_value, setting_name) VALUES
 ('ticket_contact_overdue_hours', '24', 'Số giờ cảnh báo Ticket chưa liên hệ'),
 ('delivery_overdue_hours', '24', 'Số giờ cảnh báo đơn đã nhận nhưng chưa giao'),
 ('settlement_overdue_hours', '24', 'Số giờ cảnh báo đơn đã giao nhưng chưa đối soát'),
 ('ticket_completion_photo_required', '0', 'Bắt buộc ảnh/chứng từ khi hoàn thành Ticket')
ON DUPLICATE KEY UPDATE setting_name=VALUES(setting_name);
