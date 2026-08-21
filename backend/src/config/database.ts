import sql from 'mssql';
import 'dotenv/config';

const dbHost = process.env.DB_HOST || '127.0.0.1';
const dbPort = Number(process.env.DB_PORT || 1433);
const dbName = process.env.DB_NAME || 'qaromi_system';
const dbUser = process.env.DB_USER || '';
const dbPassword = process.env.DB_PASSWORD || '';

if (!dbUser) throw new Error('Thiếu DB_USER trong file .env');

const pool = new sql.ConnectionPool({
  server: dbHost, port: dbPort, database: dbName, user: dbUser, password: dbPassword,
  options: {
    encrypt: String(process.env.DB_ENCRYPT || 'true').toLowerCase() === 'true',
    trustServerCertificate: String(process.env.DB_TRUST_SERVER_CERTIFICATE || 'false').toLowerCase() === 'true'
  },
  pool: { min: 0, max: 10, idleTimeoutMillis: 30000 }
});

let connectPromise: Promise<sql.ConnectionPool> | null = null;
function connectedPool() {
  if (!connectPromise) connectPromise = pool.connect();
  return connectPromise;
}

/** Chuyển phần cú pháp MySQL còn lại trong các truy vấn nghiệp vụ sang T-SQL. */
export function toSqlServer(source: string) {
  let query = source.trim()
    .replace(/DATE_FORMAT\s*\(\s*([^,]+?)\s*,\s*'%Y-%m-%d %H:%i:%s'\s*\)/gi, 'CONVERT(varchar(19), $1, 120)')
    .replace(/DATE_FORMAT\s*\(\s*([^,]+?)\s*,\s*'%Y-%m-%d'\s*\)/gi, 'CONVERT(varchar(10), $1, 23)')
    .replace(/DATE_SUB\s*\(\s*NOW\(\)\s*,\s*INTERVAL\s+(\d+)\s+DAY\s*\)/gi, 'DATEADD(DAY, -$1, SYSDATETIME())')
    .replace(/CURDATE\(\)/gi, 'CAST(GETDATE() AS date)')
    .replace(/NOW\(\)/gi, 'SYSDATETIME()')
    .replace(/SUBSTRING_INDEX\s*\(\s*e\.full_name\s*,\s*' '\s*,\s*-1\s*\)/gi, "RIGHT(e.full_name, CHARINDEX(' ', REVERSE(e.full_name) + ' ') - 1)")
    .replace(/\s+FOR\s+UPDATE\b/gi, '');

  const limit = query.match(/\s+LIMIT\s+(\d+)\s*;?\s*$/i);
  if (limit) {
    query = query.replace(/\s+LIMIT\s+\d+\s*;?\s*$/i, '');
    query = query.replace(/^\s*SELECT\s+(DISTINCT\s+)?/i, (_all, distinct = '') => `SELECT ${distinct}TOP (${limit[1]}) `);
  }
  return query;
}

function bind(request: sql.Request, query: string, values: unknown[]) {
  let index = 0;
  const statement = query.replace(/\?/g, () => {
    const name = `p${index}`;
    request.input(name, values[index] === undefined ? null : values[index]);
    index++;
    return `@${name}`;
  });
  if (index !== values.length) throw new Error(`Sai số lượng tham số SQL: cần ${index}, nhận ${values.length}`);
  return statement;
}

function normalizeError(error: any) {
  if (error?.number === 2601 || error?.number === 2627) error.code = 'ER_DUP_ENTRY';
  return error;
}

async function run<T>(executor: sql.ConnectionPool | sql.Transaction, source: string, values: unknown[] = []): Promise<[T, unknown]> {
  const request = executor instanceof sql.Transaction
    ? new sql.Request(executor)
    : new sql.Request(executor);
  let query = bind(request, toSqlServer(source), values);
  const isInsert = /^\s*INSERT\b/i.test(query);
  const isMutation = isInsert || /^\s*(UPDATE|DELETE)\b/i.test(query);
  if (isInsert) query += '; SELECT CAST(SCOPE_IDENTITY() AS int) AS __insertId;';

  try {
    const result = await request.query(query);
    if (isMutation) {
      const recordsets = result.recordsets as sql.IRecordSet<any>[];
      const identityRows = recordsets?.[recordsets.length - 1] || result.recordset || [];
      return [{
        insertId: Number(identityRows[0]?.__insertId || 0),
        affectedRows: Number(result.rowsAffected?.[0] || 0)
      } as T, undefined];
    }
    return [(result.recordset || []) as T, undefined];
  } catch (error) {
    throw normalizeError(error);
  }
}

export interface DbConnection {
  beginTransaction(): Promise<void>;
  execute<T = any>(query: string, values?: unknown[]): Promise<[T, unknown]>;
  query<T = any>(query: string, values?: unknown[]): Promise<[T, unknown]>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

class SqlServerConnection implements DbConnection {
  private transaction: sql.Transaction | null = null;
  async beginTransaction() {
    this.transaction = new sql.Transaction(await connectedPool());
    await this.transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
  }
  execute<T = any>(query: string, values: unknown[] = []) {
    if (!this.transaction) throw new Error('Transaction chưa được bắt đầu');
    return run<T>(this.transaction, query, values);
  }
  query<T = any>(query: string, values: unknown[] = []) { return this.execute<T>(query, values); }
  async commit() { await this.transaction?.commit(); this.transaction = null; }
  async rollback() { await this.transaction?.rollback(); this.transaction = null; }
  release() { /* mssql tự trả connection về pool */ }
}

export const db = {
  async execute<T = any>(query: string, values: unknown[] = []) { return run<T>(await connectedPool(), query, values); },
  async query<T = any>(query: string, values: unknown[] = []) { return run<T>(await connectedPool(), query, values); },
  async getConnection() { await connectedPool(); return new SqlServerConnection(); },
  async end() { if (pool.connected) await pool.close(); connectPromise = null; }
};

export async function testDatabaseConnection(): Promise<void> {
  await (await connectedPool()).request().query('SELECT 1 AS ok');
  console.log('======================================');
  console.log('✅ KẾT NỐI SQL SERVER THÀNH CÔNG');
  console.log(`✅ Database: ${dbName}`);
  console.log(`✅ Host: ${dbHost}:${dbPort}`);
  console.log('======================================');
}
