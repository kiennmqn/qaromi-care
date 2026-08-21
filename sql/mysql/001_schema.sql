CREATE DATABASE IF NOT EXISTS qaromi_system
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE qaromi_system;

CREATE TABLE IF NOT EXISTS departments (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  is_referrer TINYINT(1) NOT NULL DEFAULT 0,
  is_executor TINYINT(1) NOT NULL DEFAULT 0,
  can_do_service TINYINT(1) NOT NULL DEFAULT 0,
  can_do_qaromi TINYINT(1) NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_departments_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS employees (
  id INT NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(150) NOT NULL,
  department_id INT NULL,
  position VARCHAR(150) NULL,
  notes TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  PRIMARY KEY (id),
  KEY idx_employees_department (department_id),
  CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES departments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT NOT NULL AUTO_INCREMENT,
  username VARCHAR(100) NOT NULL,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role TINYINT NOT NULL,
  department_id INT NULL,
  employee_id INT NULL,
  status TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_employee_id (employee_id),
  KEY idx_users_department (department_id),
  CONSTRAINT fk_users_department FOREIGN KEY (department_id) REFERENCES departments(id),
  CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(200) NOT NULL,
  unit VARCHAR(50) NULL,
  default_price DECIMAL(18,2) NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_services_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(200) NOT NULL,
  unit VARCHAR(50) NULL,
  default_price DECIMAL(18,2) NOT NULL DEFAULT 0,
  status TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tickets (
  id INT NOT NULL AUTO_INCREMENT,
  ticket_type VARCHAR(20) NOT NULL,
  customer_name VARCHAR(200) NOT NULL,
  customer_phone VARCHAR(30) NULL,
  customer_address VARCHAR(500) NULL,
  service_id INT NULL,
  product_id INT NULL,
  quantity INT NOT NULL DEFAULT 1,
  referrer_emp_id INT NULL,
  referrer_dept_id INT NULL,
  executor_dept_id INT NULL,
  created_by_user_id INT NULL,
  notes TEXT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'CHUA_LIEN_LAC',
  received_date DATE NOT NULL,
  execution_date DATE NULL,
  revenue DECIMAL(18,2) NOT NULL DEFAULT 0,
  cancel_reason TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_tickets_received (received_date),
  KEY idx_tickets_execution (execution_date),
  KEY idx_tickets_status_type (status, ticket_type),
  KEY idx_tickets_referrer_emp (referrer_emp_id),
  KEY idx_tickets_referrer_dept (referrer_dept_id),
  KEY idx_tickets_executor_dept (executor_dept_id),
  CONSTRAINT fk_tickets_service FOREIGN KEY (service_id) REFERENCES services(id),
  CONSTRAINT fk_tickets_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_tickets_referrer_emp FOREIGN KEY (referrer_emp_id) REFERENCES employees(id),
  CONSTRAINT fk_tickets_referrer_dept FOREIGN KEY (referrer_dept_id) REFERENCES departments(id),
  CONSTRAINT fk_tickets_executor_dept FOREIGN KEY (executor_dept_id) REFERENCES departments(id),
  CONSTRAINT fk_tickets_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ticket_deliveries (
  id INT NOT NULL AUTO_INCREMENT,
  ticket_id INT NOT NULL,
  delivery_method VARCHAR(30) NOT NULL,
  deliverer_emp_id INT NULL,
  fee_per_item DECIMAL(18,2) NOT NULL DEFAULT 0,
  total_fee DECIMAL(18,2) NOT NULL DEFAULT 0,
  delivery_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  handed_over_at DATETIME NULL,
  delivered_at DATETIME NULL,
  settled_at DATETIME NULL,
  settled_by_user_id INT NULL,
  delivery_note TEXT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ticket_deliveries_ticket (ticket_id),
  KEY idx_delivery_deliverer_status (deliverer_emp_id, delivery_status),
  CONSTRAINT fk_delivery_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id),
  CONSTRAINT fk_delivery_employee FOREIGN KEY (deliverer_emp_id) REFERENCES employees(id),
  CONSTRAINT fk_delivery_settled_by FOREIGN KEY (settled_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS department_plans (
  id INT NOT NULL AUTO_INCREMENT,
  department_id INT NOT NULL,
  plan_month TINYINT NOT NULL,
  plan_year SMALLINT NOT NULL,
  plan_type VARCHAR(20) NOT NULL,
  target_revenue DECIMAL(18,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_department_plan_period (department_id, plan_month, plan_year, plan_type),
  CONSTRAINT fk_plan_department FOREIGN KEY (department_id) REFERENCES departments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_settings (
  id INT NOT NULL AUTO_INCREMENT,
  setting_key VARCHAR(100) NOT NULL,
  setting_value VARCHAR(500) NOT NULL,
  setting_name VARCHAR(200) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_system_settings_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_logs (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id INT NULL,
  user_name VARCHAR(150) NOT NULL,
  module VARCHAR(50) NOT NULL,
  action_details TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_system_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mobile_refresh_tokens (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  device_name VARCHAR(150) NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  last_used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mobile_refresh_token_hash (token_hash),
  KEY idx_mobile_refresh_user (user_id, expires_at),
  CONSTRAINT fk_mobile_refresh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO system_settings (setting_key, setting_value, setting_name)
VALUES
  ('qaromi_delivery_fee', '5000', 'Cước vận chuyển Qaromi trên mỗi sản phẩm'),
  ('default_deliverer_id', '0', 'Nhân viên giao hàng mặc định')
ON DUPLICATE KEY UPDATE setting_name = VALUES(setting_name);
