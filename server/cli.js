// إدارة التراخيص من سطر الأوامر
// npm run license:add -- 123456789 [أيام]
// node server/cli.js list | revoke <رقم>
import { db } from './db.js';
import { addLicense, normalizeOrder } from './lib/license.js';

const [cmd, arg, days] = process.argv.slice(2);
if (cmd === 'add' && arg) {
  console.log(addLicense(normalizeOrder(arg), { days: +days || 365, source: 'manual' }));
} else if (cmd === 'revoke' && arg) {
  db.prepare("UPDATE licenses SET status='revoked' WHERE order_no=?").run(normalizeOrder(arg));
  console.log('تم الإيقاف');
} else if (cmd === 'list') {
  console.table(db.prepare('SELECT order_no, status, expires_at, source FROM licenses ORDER BY created_at DESC').all());
} else {
  console.log('الاستخدام: node server/cli.js add <رقم الطلب> [أيام] | revoke <رقم الطلب> | list');
}
