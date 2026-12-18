import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { q, satu } from './db.js';

const scryptAsync = promisify(scrypt);
const KUKI = 'sigap_sesi';
const UMUR_HARI = 7;

export class Galat extends Error {
  constructor(status, pesan, bidang) { super(pesan); this.status = status; this.bidang = bidang; }
}

export async function buatHash(sandi) {
  const garam = randomBytes(16);
  const kunci = await scryptAsync(sandi, garam, 64);
  return `${garam.toString('hex')}:${kunci.toString('hex')}`;
}
export async function cocok(sandi, hash) {
  const [garam, kunci] = hash.split(':');
  const uji = await scryptAsync(sandi, Buffer.from(garam, 'hex'), 64);
  return timingSafeEqual(uji, Buffer.from(kunci, 'hex'));
}

const sidik = (t) => createHash('sha256').update(t).digest('hex');
const bacaKuki = (req) => (req.headers.cookie || '').split(';').map((s) => s.trim())
  .find((s) => s.startsWith(KUKI + '='))?.slice(KUKI.length + 1);

export async function mulaiSesi(res, penggunaId) {
  const token = randomBytes(32).toString('hex');
  await q(`DELETE FROM sesi WHERE berakhir_pada < now()`);
  await q(`INSERT INTO sesi VALUES ($1, $2, now() + make_interval(days => $3))`, [sidik(token), penggunaId, UMUR_HARI]);
  res.cookie(KUKI, token, { httpOnly: true, sameSite: 'strict', path: '/', maxAge: UMUR_HARI * 864e5 });
}
export async function akhiriSesi(req, res) {
  const t = bacaKuki(req);
  if (t) await q(`DELETE FROM sesi WHERE token_hash = $1`, [sidik(t)]);
  res.clearCookie(KUKI, { path: '/' });
}
export async function hapusSesiLain(req, penggunaId) {
  await q(`DELETE FROM sesi WHERE pengguna_id = $1 AND token_hash <> $2`, [penggunaId, sidik(bacaKuki(req) || '')]);
}

// Mengisi req.pengguna bila ada sesi yang masih berlaku.
export async function kenali(req, _res, next) {
  const t = bacaKuki(req);
  req.pengguna = t ? (await satu(
    `SELECT p.id, p.nama, p.email, p.telepon, p.peran FROM sesi s JOIN pengguna p ON p.id = s.pengguna_id
     WHERE s.token_hash = $1 AND s.berakhir_pada > now() AND p.aktif`, [sidik(t)])) || null : null;
  next();
}

// Pengaturan akses berbasis peran.
export const wajib = (...peran) => (req, _res, next) => {
  if (!req.pengguna) throw new Galat(401, 'Masuk dulu untuk melanjutkan.');
  if (peran.length && !peran.includes(req.pengguna.peran)) throw new Galat(403, 'Peran akun Anda tidak memiliki akses ke tindakan ini.');
  next();
};

// Pembatas percobaan masuk: 8 kali gagal per 5 menit untuk tiap alamat IP + email.
const gagal = new Map();
export function cekPercobaan(kunci) {
  const c = gagal.get(kunci);
  if (c && c.sampai < Date.now()) gagal.delete(kunci);
  else if (c?.n >= 8) throw new Galat(429, 'Terlalu banyak percobaan masuk. Coba lagi dalam 5 menit.');
}
export function catatGagal(kunci) {
  const c = gagal.get(kunci) || { n: 0 };
  gagal.set(kunci, { n: c.n + 1, sampai: Date.now() + 3e5 });
}
export const hapusGagal = (kunci) => gagal.delete(kunci);
