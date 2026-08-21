import mysql from 'mysql2/promise';
import 'dotenv/config';

const dbHost = process.env.DB_HOST || '127.0.0.1';
const dbPort = Number(process.env.DB_PORT || 3306);
const dbName = process.env.DB_NAME || 'qaromi_system';
const dbUser = process.env.DB_USER || '';
const dbPassword = process.env.DB_PASSWORD || '';

if (!dbUser) {
  throw new Error('Thiếu DB_USER trong file .env');
}

export const db = mysql.createPool({
  host: dbHost,
  port: dbPort,
  user: dbUser,
  password: dbPassword,
  database: dbName,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,

  charset: 'utf8mb4',

  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

export async function testDatabaseConnection(): Promise<void> {
  const connection = await db.getConnection();

  try {
    await connection.query('SELECT 1');

    console.log('======================================');
    console.log('✅ KẾT NỐI DATABASE THÀNH CÔNG');
    console.log(`✅ Database: ${dbName}`);
    console.log(`✅ Host: ${dbHost}:${dbPort}`);
    console.log('======================================');
  } finally {
    connection.release();
  }
}