import bcrypt from 'bcryptjs';
import 'dotenv/config';

import { db } from '../config/database.js';

function required(name: string) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(`Thiếu biến môi trường ${name}`);
  return value;
}

const username = required('ADMIN_USERNAME');
const password = required('ADMIN_PASSWORD');
const fullName = String(process.env.ADMIN_FULL_NAME || 'Quản trị viên Hệ thống').trim();

if (password.length < 8) throw new Error('ADMIN_PASSWORD phải có ít nhất 8 ký tự');

const passwordHash = await bcrypt.hash(password, 12);
const [existing] = await db.execute<any[]>('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);

if (existing[0]) {
  await db.execute(
    'UPDATE users SET password = ?, full_name = ?, role = 1, status = 1 WHERE id = ?',
    [passwordHash, fullName, existing[0].id]
  );
  console.log(`Đã cập nhật tài khoản Administrator: ${username}`);
} else {
  await db.execute(
    'INSERT INTO users (username, password, full_name, role, status) VALUES (?, ?, ?, 1, 1)',
    [username, passwordHash, fullName]
  );
  console.log(`Đã tạo tài khoản Administrator: ${username}`);
}

await db.end();
