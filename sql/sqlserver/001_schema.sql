IF DB_ID(N'qaromi_system') IS NULL CREATE DATABASE qaromi_system;
GO
USE qaromi_system;
GO

CREATE TABLE dbo.departments (
  id INT IDENTITY(1,1) PRIMARY KEY,
  name NVARCHAR(150) NOT NULL CONSTRAINT uq_departments_name UNIQUE,
  is_referrer BIT NOT NULL CONSTRAINT df_departments_referrer DEFAULT 0,
  is_executor BIT NOT NULL CONSTRAINT df_departments_executor DEFAULT 0,
  can_do_service BIT NOT NULL CONSTRAINT df_departments_service DEFAULT 0,
  can_do_qaromi BIT NOT NULL CONSTRAINT df_departments_qaromi DEFAULT 0,
  status BIT NOT NULL CONSTRAINT df_departments_status DEFAULT 1
);

CREATE TABLE dbo.employees (
  id INT IDENTITY(1,1) PRIMARY KEY,
  full_name NVARCHAR(150) NOT NULL,
  department_id INT NULL REFERENCES dbo.departments(id),
  position NVARCHAR(150) NULL,
  notes NVARCHAR(MAX) NULL,
  status VARCHAR(20) NOT NULL CONSTRAINT df_employees_status DEFAULT 'ACTIVE'
);
CREATE INDEX idx_employees_department ON dbo.employees(department_id);

CREATE TABLE dbo.users (
  id INT IDENTITY(1,1) PRIMARY KEY,
  username NVARCHAR(100) NOT NULL CONSTRAINT uq_users_username UNIQUE,
  password VARCHAR(255) NOT NULL,
  full_name NVARCHAR(150) NOT NULL,
  role TINYINT NOT NULL,
  department_id INT NULL REFERENCES dbo.departments(id),
  employee_id INT NULL REFERENCES dbo.employees(id),
  status BIT NOT NULL CONSTRAINT df_users_status DEFAULT 1,
  CONSTRAINT uq_users_employee_id UNIQUE(employee_id)
);

CREATE TABLE dbo.services (
  id INT IDENTITY(1,1) PRIMARY KEY,
  name NVARCHAR(200) NOT NULL CONSTRAINT uq_services_name UNIQUE,
  unit NVARCHAR(50) NULL,
  default_price DECIMAL(18,2) NOT NULL CONSTRAINT df_services_price DEFAULT 0,
  status BIT NOT NULL CONSTRAINT df_services_status DEFAULT 1
);

CREATE TABLE dbo.products (
  id INT IDENTITY(1,1) PRIMARY KEY,
  name NVARCHAR(200) NOT NULL CONSTRAINT uq_products_name UNIQUE,
  unit NVARCHAR(50) NULL,
  default_price DECIMAL(18,2) NOT NULL CONSTRAINT df_products_price DEFAULT 0,
  status BIT NOT NULL CONSTRAINT df_products_status DEFAULT 1
);

CREATE TABLE dbo.tickets (
  id INT IDENTITY(1,1) PRIMARY KEY,
  ticket_type VARCHAR(20) NOT NULL,
  customer_name NVARCHAR(200) NOT NULL,
  customer_phone NVARCHAR(30) NULL,
  customer_address NVARCHAR(500) NULL,
  service_id INT NULL REFERENCES dbo.services(id),
  product_id INT NULL REFERENCES dbo.products(id),
  quantity INT NOT NULL CONSTRAINT df_tickets_quantity DEFAULT 1,
  referrer_emp_id INT NULL REFERENCES dbo.employees(id),
  referrer_dept_id INT NULL REFERENCES dbo.departments(id),
  executor_dept_id INT NULL REFERENCES dbo.departments(id),
  created_by_user_id INT NULL REFERENCES dbo.users(id),
  notes NVARCHAR(MAX) NULL,
  status VARCHAR(30) NOT NULL CONSTRAINT df_tickets_status DEFAULT 'CHUA_LIEN_LAC',
  received_date DATE NOT NULL,
  execution_date DATE NULL,
  revenue DECIMAL(18,2) NOT NULL CONSTRAINT df_tickets_revenue DEFAULT 0,
  cancel_reason NVARCHAR(MAX) NULL
);
CREATE INDEX idx_tickets_received ON dbo.tickets(received_date);
CREATE INDEX idx_tickets_execution ON dbo.tickets(execution_date);
CREATE INDEX idx_tickets_status_type ON dbo.tickets(status, ticket_type);
CREATE INDEX idx_tickets_referrer_emp ON dbo.tickets(referrer_emp_id);
CREATE INDEX idx_tickets_referrer_dept ON dbo.tickets(referrer_dept_id);
CREATE INDEX idx_tickets_executor_dept ON dbo.tickets(executor_dept_id);

CREATE TABLE dbo.ticket_deliveries (
  id INT IDENTITY(1,1) PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES dbo.tickets(id),
  delivery_method VARCHAR(30) NOT NULL,
  deliverer_emp_id INT NULL REFERENCES dbo.employees(id),
  fee_per_item DECIMAL(18,2) NOT NULL CONSTRAINT df_delivery_fee DEFAULT 0,
  total_fee DECIMAL(18,2) NOT NULL CONSTRAINT df_delivery_total DEFAULT 0,
  delivery_status VARCHAR(20) NOT NULL CONSTRAINT df_delivery_status DEFAULT 'PENDING',
  handed_over_at DATETIME2 NULL,
  delivered_at DATETIME2 NULL,
  settled_at DATETIME2 NULL,
  settled_by_user_id INT NULL REFERENCES dbo.users(id),
  delivery_note NVARCHAR(MAX) NULL,
  CONSTRAINT uq_ticket_deliveries_ticket UNIQUE(ticket_id)
);
CREATE INDEX idx_delivery_deliverer_status ON dbo.ticket_deliveries(deliverer_emp_id, delivery_status);

CREATE TABLE dbo.department_plans (
  id INT IDENTITY(1,1) PRIMARY KEY,
  department_id INT NOT NULL REFERENCES dbo.departments(id),
  plan_month TINYINT NOT NULL,
  plan_year SMALLINT NOT NULL,
  plan_type VARCHAR(20) NOT NULL,
  target_revenue DECIMAL(18,2) NOT NULL CONSTRAINT df_plan_revenue DEFAULT 0,
  CONSTRAINT uq_department_plan_period UNIQUE(department_id, plan_month, plan_year, plan_type)
);

CREATE TABLE dbo.system_settings (
  id INT IDENTITY(1,1) PRIMARY KEY,
  setting_key VARCHAR(100) NOT NULL CONSTRAINT uq_system_settings_key UNIQUE,
  setting_value NVARCHAR(500) NOT NULL,
  setting_name NVARCHAR(200) NOT NULL
);

CREATE TABLE dbo.system_logs (
  id BIGINT IDENTITY(1,1) PRIMARY KEY,
  user_id INT NULL,
  user_name NVARCHAR(150) NOT NULL,
  module VARCHAR(50) NOT NULL,
  action_details NVARCHAR(MAX) NOT NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_system_logs_created DEFAULT SYSDATETIME()
);
CREATE INDEX idx_system_logs_created ON dbo.system_logs(created_at);

CREATE TABLE dbo.mobile_refresh_tokens (
  id BIGINT IDENTITY(1,1) PRIMARY KEY,
  user_id INT NOT NULL REFERENCES dbo.users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL CONSTRAINT uq_mobile_refresh_token_hash UNIQUE,
  device_name NVARCHAR(150) NULL,
  expires_at DATETIME2 NOT NULL,
  revoked_at DATETIME2 NULL,
  last_used_at DATETIME2 NULL,
  created_at DATETIME2 NOT NULL CONSTRAINT df_mobile_refresh_created DEFAULT SYSDATETIME()
);
CREATE INDEX idx_mobile_refresh_user ON dbo.mobile_refresh_tokens(user_id, expires_at);

INSERT dbo.system_settings(setting_key, setting_value, setting_name)
VALUES
 ('qaromi_delivery_fee', N'5000', N'Cước vận chuyển Qaromi trên mỗi sản phẩm'),
 ('default_deliverer_id', N'0', N'Nhân viên giao hàng mặc định');
GO
