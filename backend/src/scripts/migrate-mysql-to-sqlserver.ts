import mysql from 'mysql2/promise';
import sql from 'mssql';
import 'dotenv/config';

type TableSpec = { name: string; columns: string[] };

const tables: TableSpec[] = [
  { name: 'departments', columns: ['id', 'name', 'is_referrer', 'is_executor', 'can_do_service', 'can_do_qaromi', 'status'] },
  { name: 'employees', columns: ['id', 'full_name', 'department_id', 'position', 'notes', 'status'] },
  { name: 'users', columns: ['id', 'username', 'password', 'full_name', 'role', 'department_id', 'employee_id', 'status'] },
  { name: 'services', columns: ['id', 'name', 'unit', 'default_price', 'status'] },
  { name: 'products', columns: ['id', 'name', 'unit', 'default_price', 'status'] },
  { name: 'tickets', columns: ['id', 'ticket_type', 'customer_name', 'customer_phone', 'customer_address', 'service_id', 'product_id', 'quantity', 'referrer_emp_id', 'referrer_dept_id', 'executor_dept_id', 'created_by_user_id', 'notes', 'status', 'received_date', 'execution_date', 'revenue', 'cancel_reason'] },
  { name: 'ticket_deliveries', columns: ['id', 'ticket_id', 'delivery_method', 'deliverer_emp_id', 'fee_per_item', 'total_fee', 'delivery_status', 'handed_over_at', 'delivered_at', 'settled_at', 'settled_by_user_id', 'delivery_note'] },
  { name: 'department_plans', columns: ['id', 'department_id', 'plan_month', 'plan_year', 'plan_type', 'target_revenue'] },
  { name: 'system_settings', columns: ['id', 'setting_key', 'setting_value', 'setting_name'] },
  { name: 'system_logs', columns: ['id', 'user_id', 'user_name', 'module', 'action_details', 'created_at'] },
  { name: 'mobile_refresh_tokens', columns: ['id', 'user_id', 'token_hash', 'device_name', 'expires_at', 'revoked_at', 'last_used_at', 'created_at'] },
  { name: 'ticket_events', columns: ['id', 'ticket_id', 'actor_user_id', 'actor_name', 'event_type', 'old_value', 'new_value', 'details', 'created_at'] },
  { name: 'notifications', columns: ['id', 'user_id', 'ticket_id', 'notification_type', 'title', 'body', 'read_at', 'created_at'] },
  { name: 'mobile_push_tokens', columns: ['id', 'user_id', 'expo_push_token', 'device_name', 'platform', 'active', 'last_seen_at', 'created_at'] },
  { name: 'ticket_attachments', columns: ['id', 'ticket_id', 'uploaded_by_user_id', 'original_name', 'stored_name', 'mime_type', 'file_size', 'caption', 'created_at'] }
];

function env(name: string, fallback = '') {
  const value = String(process.env[name] || fallback).trim();
  if (!value) throw new Error(`Thiếu biến môi trường ${name}`);
  return value;
}

const source = await mysql.createConnection({
  host: env('MYSQL_SOURCE_HOST', '127.0.0.1'),
  port: Number(env('MYSQL_SOURCE_PORT', '3306')),
  database: env('MYSQL_SOURCE_DATABASE', 'qaromi_system'),
  user: env('MYSQL_SOURCE_USER'),
  password: env('MYSQL_SOURCE_PASSWORD'),
  charset: 'utf8mb4',
  dateStrings: false,
  decimalNumbers: false
});

const target = await new sql.ConnectionPool({
  server: env('DB_HOST', '127.0.0.1'),
  port: Number(env('DB_PORT', '1433')),
  database: env('DB_NAME', 'qaromi_system'),
  user: env('DB_USER'),
  password: env('DB_PASSWORD'),
  options: {
    encrypt: String(process.env.DB_ENCRYPT || 'true').toLowerCase() === 'true',
    trustServerCertificate: String(process.env.DB_TRUST_SERVER_CERTIFICATE || 'false').toLowerCase() === 'true'
  }
}).connect();

function q(identifier: string) { return `[${identifier.replace(/]/g, ']]')}]`; }

async function targetCount(table: string) {
  const result = await target.request().query(`SELECT COUNT_BIG(*) AS total FROM dbo.${q(table)}`);
  return Number(result.recordset[0].total);
}

async function assertEmptyTarget() {
  const occupied: string[] = [];
  for (const table of tables) {
    if (await targetCount(table.name) > 0) occupied.push(table.name);
  }
  if (occupied.length) {
    throw new Error(`SQL Server đích không rỗng (${occupied.join(', ')}). Công cụ dừng để tránh ghi đè/trùng dữ liệu.`);
  }
}

async function copyTable(spec: TableSpec) {
  const [rows] = await source.query<any[]>(`SELECT ${spec.columns.map(q).join(', ')} FROM ${q(spec.name)} ORDER BY ${q('id')}`);
  if (!rows.length) {
    console.log(`- ${spec.name}: 0 dòng`);
    return;
  }

  const transaction = new sql.Transaction(target);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    await new sql.Request(transaction).query(`SET IDENTITY_INSERT dbo.${q(spec.name)} ON`);
    const columnSql = spec.columns.map(q).join(', ');

    for (const row of rows) {
      const request = new sql.Request(transaction);
      const values = spec.columns.map((column, index) => {
        const parameter = `v${index}`;
        request.input(parameter, row[column] === undefined ? null : row[column]);
        return `@${parameter}`;
      });
      await request.query(`INSERT INTO dbo.${q(spec.name)} (${columnSql}) VALUES (${values.join(', ')})`);
    }

    await new sql.Request(transaction).query(`SET IDENTITY_INSERT dbo.${q(spec.name)} OFF`);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }

  const copied = await targetCount(spec.name);
  if (copied !== rows.length) throw new Error(`${spec.name}: nguồn ${rows.length}, đích ${copied}`);
  console.log(`✓ ${spec.name}: ${copied} dòng`);
}

try {
  console.log('Kiểm tra SQL Server đích...');
  await assertEmptyTarget();
  console.log('Bắt đầu chuyển dữ liệu theo thứ tự khóa ngoại...');
  for (const table of tables) await copyTable(table);
  console.log('HOÀN TẤT: tất cả bảng đã được đối chiếu số dòng.');
} finally {
  await source.end();
  await target.close();
}
