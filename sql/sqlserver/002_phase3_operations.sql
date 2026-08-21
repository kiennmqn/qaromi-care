USE qaromi_system;
GO

IF OBJECT_ID(N'dbo.ticket_events', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ticket_events (
    id BIGINT IDENTITY(1,1) PRIMARY KEY, ticket_id INT NOT NULL REFERENCES dbo.tickets(id),
    actor_user_id INT NULL REFERENCES dbo.users(id), actor_name NVARCHAR(150) NOT NULL,
    event_type VARCHAR(40) NOT NULL, old_value NVARCHAR(MAX) NULL, new_value NVARCHAR(MAX) NULL,
    details NVARCHAR(MAX) NULL, created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
  );
  CREATE INDEX idx_ticket_events_ticket_created ON dbo.ticket_events(ticket_id, created_at);
END;
GO

IF OBJECT_ID(N'dbo.notifications', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.notifications (
    id BIGINT IDENTITY(1,1) PRIMARY KEY, user_id INT NOT NULL REFERENCES dbo.users(id) ON DELETE CASCADE,
    ticket_id INT NULL REFERENCES dbo.tickets(id), notification_type VARCHAR(40) NOT NULL,
    title NVARCHAR(200) NOT NULL, body NVARCHAR(MAX) NOT NULL, read_at DATETIME2 NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
  );
  CREATE INDEX idx_notifications_user_read ON dbo.notifications(user_id, read_at, created_at);
END;
GO

IF OBJECT_ID(N'dbo.mobile_push_tokens', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.mobile_push_tokens (
    id BIGINT IDENTITY(1,1) PRIMARY KEY, user_id INT NOT NULL REFERENCES dbo.users(id) ON DELETE CASCADE,
    expo_push_token NVARCHAR(255) NOT NULL UNIQUE, device_name NVARCHAR(150) NULL,
    platform VARCHAR(20) NULL, active BIT NOT NULL DEFAULT 1,
    last_seen_at DATETIME2 NOT NULL DEFAULT SYSDATETIME(), created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
  );
  CREATE INDEX idx_mobile_push_user_active ON dbo.mobile_push_tokens(user_id, active);
END;
GO

IF OBJECT_ID(N'dbo.ticket_attachments', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ticket_attachments (
    id BIGINT IDENTITY(1,1) PRIMARY KEY, ticket_id INT NOT NULL REFERENCES dbo.tickets(id) ON DELETE CASCADE,
    uploaded_by_user_id INT NOT NULL REFERENCES dbo.users(id), original_name NVARCHAR(255) NOT NULL,
    stored_name VARCHAR(100) NOT NULL UNIQUE, mime_type VARCHAR(100) NOT NULL, file_size INT NOT NULL,
    caption NVARCHAR(500) NULL, created_at DATETIME2 NOT NULL DEFAULT SYSDATETIME()
  );
  CREATE INDEX idx_ticket_attachments_ticket_created ON dbo.ticket_attachments(ticket_id, created_at);
END;
GO

MERGE dbo.system_settings AS target
USING (VALUES
 ('ticket_contact_overdue_hours', N'24', N'Số giờ cảnh báo Ticket chưa liên hệ'),
 ('delivery_overdue_hours', N'24', N'Số giờ cảnh báo đơn đã nhận nhưng chưa giao'),
 ('settlement_overdue_hours', N'24', N'Số giờ cảnh báo đơn đã giao nhưng chưa đối soát'),
 ('ticket_completion_photo_required', N'0', N'Bắt buộc ảnh/chứng từ khi hoàn thành Ticket')
) AS source(setting_key, setting_value, setting_name)
ON target.setting_key=source.setting_key
WHEN NOT MATCHED THEN INSERT(setting_key,setting_value,setting_name)
VALUES(source.setting_key,source.setting_value,source.setting_name);
GO
