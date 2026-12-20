import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const dbDir = resolve(process.cwd(), '.local-db/huong-hoa-v2');
if (existsSync(dbDir)) {
  rmSync(dbDir, { recursive: true, force: true });
  console.log('Đã xóa dữ liệu Local DB v2 cũ tại:', dbDir);
} else {
  console.log('Chưa có thư mục Local DB v2 cũ, sẵn sàng khởi tạo mới khi server chạy.');
}
