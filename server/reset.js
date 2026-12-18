// Mengosongkan database dan foto, lalu data contoh dibuat ulang saat aplikasi dijalankan lagi.
import fs from 'node:fs';
import path from 'node:path';
import { DATABASE_URL, DB_DIR, UPLOAD_DIR } from './config.js';

if (!process.argv.includes('--ya')) {
  console.log('Perintah ini menghapus SEMUA laporan, akun, dan foto.\nHentikan aplikasi dulu, lalu jalankan: npm run reset -- --ya');
  process.exit(1);
}
if (DATABASE_URL) {
  const { bukaDb, q, tutupDb } = await import('./db.js');
  await bukaDb();
  await q('DROP TABLE IF EXISTS notifikasi, riwayat, laporan, kelurahan, kecamatan, sesi, pengguna CASCADE');
  await tutupDb();
} else fs.rmSync(DB_DIR, { recursive: true, force: true });
if (fs.existsSync(UPLOAD_DIR)) for (const f of fs.readdirSync(UPLOAD_DIR)) if (/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(f)) fs.unlinkSync(path.join(UPLOAD_DIR, f));
console.log('Database dikosongkan. Jalankan lagi dengan: npm start');
