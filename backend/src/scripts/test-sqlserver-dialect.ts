import assert from 'node:assert/strict';

process.env.DB_USER ||= 'dialect_test';
process.env.DB_PASSWORD ||= 'not_used';

const { toSqlServer } = await import('../config/database.js');

assert.match(toSqlServer('SELECT id FROM users WHERE id = ? LIMIT 1'), /^SELECT TOP \(1\) id/i);
assert.doesNotMatch(toSqlServer('SELECT * FROM users LIMIT 1 FOR UPDATE'), /LIMIT|FOR UPDATE/i);
assert.match(toSqlServer("SELECT DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') created_at FROM system_logs"), /CONVERT\(varchar\(19\), created_at, 120\)/i);
assert.match(toSqlServer("SELECT DATE_FORMAT(received_date, '%Y-%m-%d') received_date FROM tickets"), /CONVERT\(varchar\(10\), received_date, 23\)/i);
assert.match(toSqlServer('SELECT YEAR(CURDATE()), NOW()'), /YEAR\(CAST\(GETDATE\(\) AS date\)\), SYSDATETIME\(\)/i);
assert.match(toSqlServer('DELETE FROM mobile_refresh_tokens WHERE revoked_at < DATE_SUB(NOW(), INTERVAL 30 DAY)'), /DATEADD\(DAY, -30, SYSDATETIME\(\)\)/i);
assert.match(toSqlServer("SELECT * FROM employees e ORDER BY SUBSTRING_INDEX(e.full_name, ' ', -1)"), /RIGHT\(e\.full_name, CHARINDEX/i);

console.log('SQL Server dialect checks passed.');
