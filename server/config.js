import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* .env bersifat opsional */ }

const env = process.env;
export const PORT = Number(env.PORT || 3000);
export const HOST = env.HOST || '127.0.0.1';
export const DATABASE_URL = env.DATABASE_URL || '';
export const DB_DIR = path.resolve(ROOT, env.DB_DIR || 'db-lokal');
export const UPLOAD_DIR = path.resolve(ROOT, env.UPLOAD_DIR || 'uploads');
export const FOTO_CONTOH = path.join(ROOT, 'data', 'foto-contoh');
export const DEMO = env.DEMO !== '0';
export const MAKS_FOTO = 5 * 1024 * 1024;
export const ZONA = 'Asia/Jakarta';

// Akun awal. Sandi ini untuk demo lokal; ganti lewat menu Pengaturan sebelum dipakai sungguhan.
export const AKUN_DEMO = [
  { nama: 'Admin SIGAP AIR', email: 'admin@sigapair.local', sandi: 'admin1234', peran: 'administrator', telepon: null },
  { nama: 'Petugas Wilayah Barat', email: 'petugas@sigapair.local', sandi: 'petugas1234', peran: 'petugas', telepon: null },
  { nama: 'Petugas Wilayah Timur', email: 'petugas2@sigapair.local', sandi: 'petugas1234', peran: 'petugas', telepon: null },
  { nama: 'Warga Contoh', email: 'warga@sigapair.local', sandi: 'warga1234', peran: 'masyarakat', telepon: null },
];
