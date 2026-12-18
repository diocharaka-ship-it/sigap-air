import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ROOT, UPLOAD_DIR, FOTO_CONTOH, MAKS_FOTO, DEMO, AKUN_DEMO, ZONA } from './config.js';
import { q, satu, tx, jenisDb } from './db.js';
import { Galat, wajib, kenali, buatHash, cocok, mulaiSesi, akhiriSesi, hapusSesiLain, cekPercobaan, catatGagal, hapusGagal } from './auth.js';

const STATUS = ['menunggu_verifikasi', 'perlu_perbaikan', 'terverifikasi', 'ditugaskan', 'ditangani', 'selesai'];
const PERAN = ['masyarakat', 'administrator', 'petugas'];

/* ---------- validasi ---------- */
const teks = (v, bidang, label, min, maks) => {
  const s = String(v ?? '').trim();
  if (s.length < min) throw new Galat(400, min > 1 ? `${label} minimal ${min} karakter.` : `${label} wajib diisi.`, bidang);
  if (s.length > maks) throw new Galat(400, `${label} maksimal ${maks} karakter.`, bidang);
  return s;
};
const bulat = (v, bidang, label, min, maks) => {
  const n = v === '' || v == null ? NaN : Number(v);
  if (!Number.isInteger(n) || n < min || n > maks) throw new Galat(400, `${label} harus bilangan bulat ${min} sampai ${maks}.`, bidang);
  return n;
};
const surel = (v) => {
  const s = teks(v, 'email', 'Email', 1, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new Galat(400, 'Format email belum benar.', 'email');
  return s;
};
const sandiBaru = (v, bidang = 'sandi') => {
  const s = String(v ?? '');
  if (s.length < 8 || s.length > 100) throw new Galat(400, 'Kata sandi minimal 8 karakter.', bidang);
  return s;
};
const telp = (v) => {
  const s = String(v ?? '').trim();
  if (s && !/^[+\d][\d\s-]{7,18}$/.test(s)) throw new Galat(400, 'Nomor telepon hanya berisi angka, 8 sampai 19 digit.', 'telepon');
  return s || null;
};
const koordinat = (o) => {
  const lat = o.lat === '' || o.lat == null ? NaN : Number(o.lat), lng = o.lng === '' || o.lng == null ? NaN : Number(o.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Galat(400, 'Tentukan titik lokasi di peta.', 'lokasi');
  return { lat, lng };
};
const idParam = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Galat(404, 'Data tidak ditemukan.');
  return n;
};

/* ---------- foto ---------- */
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAKS_FOTO, files: 1 } }).single('foto');
function jenisFoto(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}
async function simpanFoto(file) {
  if (!file) return null;
  const ext = jenisFoto(file.buffer);
  if (!ext) throw new Galat(400, 'Foto harus berformat JPG, PNG, atau WebP.', 'foto');
  const nama = `${randomUUID()}.${ext}`;
  await fs.writeFile(path.join(UPLOAD_DIR, nama), file.buffer);
  return nama;
}
const buangFoto = (nama) => nama && fs.unlink(path.join(UPLOAD_DIR, nama)).catch(() => {});

// Sumber dan lisensi foto ilustrasi pada data contoh.
const KREDIT = JSON.parse(readFileSync(path.join(FOTO_CONTOH, 'kredit.json'), 'utf8'));

/* ---------- kueri laporan ---------- */
const lokasiSurabaya = async ({ lat, lng }) => satu(
  `SELECT k.id kelurahan_id, k.nama kelurahan, c.id kecamatan_id, c.nama kecamatan
   FROM kelurahan k JOIN kecamatan c ON c.id = k.kecamatan_id
   WHERE ST_Covers(k.geom, ST_SetSRID(ST_Point($1, $2), 4326)) LIMIT 1`, [lng, lat]);

function saring(query, pengguna) {
  const syarat = [], nilai = [];
  const pakai = (v) => `$${nilai.push(v)}`;
  const status = [].concat(query.status || []).flatMap((s) => String(s).split(',')).filter(Boolean);
  if (status.length) {
    if (status.some((s) => !STATUS.includes(s))) throw new Galat(400, 'Filter status tidak dikenal.');
    syarat.push(`l.status = ANY(${pakai(status)}::text[])`);
  }
  for (const [k, op, geser] of [['dari', '>=', 0], ['sampai', '<', 1]]) {
    if (!query[k]) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(query[k]) || Number.isNaN(Date.parse(query[k]))) throw new Galat(400, 'Format tanggal harus TTTT-BB-HH.');
    syarat.push(`l.waktu_kejadian ${op} ((${pakai(query[k])}::date + ${geser})::timestamp AT TIME ZONE '${ZONA}')`);
  }
  if (query.kecamatan) syarat.push(`c.nama = ${pakai(String(query.kecamatan))}`);
  if (query.cari) {
    const p = pakai(`%${String(query.cari).trim().replace(/[\\%_]/g, '\\$&')}%`);
    syarat.push(`(l.alamat ILIKE ${p} OR l.deskripsi ILIKE ${p} OR k.nama ILIKE ${p} OR c.nama ILIKE ${p} OR 'SA-' || lpad(l.id::text, 4, '0') ILIKE ${p})`);
  }
  if (query.milik === 'saya' && pengguna) syarat.push(`l.pelapor_id = ${pakai(pengguna.id)}`);
  if (query.tugas === 'saya' && pengguna) syarat.push(`l.petugas_id = ${pakai(pengguna.id)}`);
  // Laporan yang belum lengkap hanya terlihat oleh pelapornya dan administrator.
  if (pengguna?.peran !== 'administrator') syarat.push(`(l.status <> 'perlu_perbaikan' OR l.pelapor_id = ${pakai(pengguna?.id ?? 0)})`);
  return { where: syarat.length ? 'WHERE ' + syarat.join(' AND ') : '', nilai };
}
const DARI = `FROM laporan l LEFT JOIN kelurahan k ON k.id = l.kelurahan_id LEFT JOIN kecamatan c ON c.id = l.kecamatan_id`;
const kode = (id) => `SA-${String(id).padStart(4, '0')}`;

async function daftarFitur(query, pengguna) {
  const { where, nilai } = saring(query, pengguna);
  const baris = await q(
    `SELECT l.id, l.alamat, l.deskripsi, l.kedalaman_cm, l.foto, l.status, l.waktu_kejadian, l.dibuat_pada, l.diperbarui_pada,
            l.data_contoh, l.pelapor_id, l.petugas_id, pt.nama petugas, k.nama kelurahan, c.nama kecamatan, ST_X(l.geom) lng, ST_Y(l.geom) lat
     ${DARI} LEFT JOIN pengguna pt ON pt.id = l.petugas_id ${where} ORDER BY l.waktu_kejadian DESC, l.id DESC`, nilai);
  return {
    type: 'FeatureCollection',
    features: baris.map(({ lng, lat, pelapor_id, petugas_id, petugas, ...p }) => ({
      type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        ...p, kode: kode(p.id),
        milik_saya: pelapor_id === pengguna?.id, tugas_saya: petugas_id === pengguna?.id,
        ...(pengguna?.peran === 'administrator' ? { petugas } : {}),
      },
    })),
  };
}

async function detail(id, pengguna) {
  const l = await satu(
    `SELECT l.*, NULL AS geom, ST_X(l.geom) lng, ST_Y(l.geom) lat, k.nama kelurahan, c.nama kecamatan,
            pl.nama pelapor, pl.telepon pelapor_telepon, pt.nama petugas
     ${DARI} JOIN pengguna pl ON pl.id = l.pelapor_id LEFT JOIN pengguna pt ON pt.id = l.petugas_id WHERE l.id = $1`, [id]);
  const milik = !!l && l.pelapor_id === pengguna?.id, tugas = !!l && l.petugas_id === pengguna?.id, admin = pengguna?.peran === 'administrator';
  if (!l || (l.status === 'perlu_perbaikan' && !milik && !admin)) throw new Galat(404, 'Laporan tidak ditemukan.');
  const riwayat = await q(
    `SELECT r.status, r.catatan, r.foto, r.kedalaman_cm, r.dibuat_pada, p.peran FROM riwayat r LEFT JOIN pengguna p ON p.id = r.pengguna_id
     WHERE r.laporan_id = $1 ORDER BY r.dibuat_pada, r.id`, [id]);
  const { geom, pelapor, pelapor_telepon, pelapor_id, petugas_id, ...umum } = l;
  // Identitas pelapor hanya dibuka untuk administrator, petugas yang ditugaskan, dan pelapor sendiri.
  return {
    ...umum, kode: kode(id), milik_saya: milik, tugas_saya: tugas, foto_kredit: KREDIT[l.foto] || null,
    ...(admin || tugas || milik ? { pelapor, pelapor_telepon } : {}),
    ...(admin ? { petugas_id } : {}),
    // Catatan permintaan perbaikan adalah urusan pelapor dan administrator.
    riwayat: riwayat.map((r) => (r.status === 'perlu_perbaikan' && !milik && !admin ? { ...r, catatan: null } : r)),
  };
}

/* ---------- notifikasi ---------- */
const kabari = (c, kepada, laporanId, judul, isi) =>
  c.q(`INSERT INTO notifikasi (pengguna_id, laporan_id, judul, isi) SELECT unnest($1::int[]), $2::int, $3::text, $4::text`, [kepada, laporanId, judul, isi]);
const semuaAdmin = async (c) => (await c.q(`SELECT id FROM pengguna WHERE peran = 'administrator' AND aktif`)).map((r) => r.id);
const catat = (c, id, oleh, status, catatan, foto, cm) =>
  c.q(`INSERT INTO riwayat (laporan_id, pengguna_id, status, catatan, foto, kedalaman_cm) VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, oleh, status, catatan || null, foto || null, cm ?? null]);
// Kunci baris agar dua orang tidak memproses laporan yang sama bersamaan.
async function kunci(c, id, bolehDari, pesan) {
  const l = await c.satu(`SELECT id, status, alamat, pelapor_id, petugas_id, foto FROM laporan WHERE id = $1 FOR UPDATE`, [id]);
  if (!l) throw new Galat(404, 'Laporan tidak ditemukan.');
  if (!bolehDari.includes(l.status)) throw new Galat(409, pesan);
  return l;
}
async function petugasAktif(c, id) {
  const p = await c.satu(`SELECT id, nama FROM pengguna WHERE id = $1 AND peran = 'petugas' AND aktif`, [bulat(id, 'petugas_id', 'Petugas', 1, 2147483647)]);
  if (!p) throw new Galat(400, 'Petugas tidak ditemukan atau tidak aktif.', 'petugas_id');
  return p;
}

/* ---------- aplikasi ---------- */
export function buatApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    // Tolak permintaan perubahan data yang datang dari situs lain.
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin) {
      let asal; try { asal = new URL(req.headers.origin).host; } catch { asal = ''; }
      if (asal !== req.headers.host) return res.status(403).json({ pesan: 'Asal permintaan tidak diizinkan.' });
    }
    next();
  });
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', index: false }), express.static(FOTO_CONTOH, { maxAge: '7d', index: false }));
  app.use(express.static(path.join(ROOT, 'public'), { etag: true, maxAge: 0 }));

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }), kenali);
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  api.get('/info', (_req, res) => res.json({
    database: jenisDb(),
    akun_demo: DEMO ? AKUN_DEMO.filter((a) => a.email !== 'petugas2@sigapair.local').map(({ email, sandi, peran }) => ({ email, sandi, peran })) : [],
  }));

  /* autentikasi */
  api.get('/saya', (req, res) => res.json(req.pengguna));
  api.post('/daftar', async (req, res) => {
    const b = req.body || {};
    const nama = teks(b.nama, 'nama', 'Nama', 2, 80), email = surel(b.email), telepon = telp(b.telepon), sandi = sandiBaru(b.sandi);
    const p = await satu(`INSERT INTO pengguna (nama, email, telepon, sandi_hash, peran) VALUES ($1,$2,$3,$4,'masyarakat')
                          ON CONFLICT (email) DO NOTHING RETURNING id, nama, email, telepon, peran`, [nama, email, telepon, await buatHash(sandi)]);
    if (!p) throw new Galat(409, 'Email ini sudah terdaftar. Silakan masuk.', 'email');
    await mulaiSesi(res, p.id);
    res.status(201).json(p);
  });
  api.post('/masuk', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase(), k = `${req.ip}|${email}`;
    cekPercobaan(k);
    const p = await satu(`SELECT * FROM pengguna WHERE email = $1`, [email]);
    if (!p || !(await cocok(String(req.body?.sandi ?? ''), p.sandi_hash))) { catatGagal(k); throw new Galat(401, 'Email atau kata sandi salah.'); }
    if (!p.aktif) throw new Galat(403, 'Akun ini dinonaktifkan. Hubungi administrator.');
    hapusGagal(k);
    await mulaiSesi(res, p.id);
    res.json({ id: p.id, nama: p.nama, email: p.email, telepon: p.telepon, peran: p.peran });
  });
  api.post('/keluar', async (req, res) => { await akhiriSesi(req, res); res.json({ ok: true }); });
  api.patch('/saya', wajib(), async (req, res) => {
    res.json(await satu(`UPDATE pengguna SET nama = $1, telepon = $2 WHERE id = $3 RETURNING id, nama, email, telepon, peran`,
      [teks(req.body?.nama, 'nama', 'Nama', 2, 80), telp(req.body?.telepon), req.pengguna.id]));
  });
  api.post('/saya/sandi', wajib(), async (req, res) => {
    const { sandi_hash } = await satu(`SELECT sandi_hash FROM pengguna WHERE id = $1`, [req.pengguna.id]);
    if (!(await cocok(String(req.body?.sandi_lama ?? ''), sandi_hash))) throw new Galat(400, 'Kata sandi saat ini salah.', 'sandi_lama');
    await q(`UPDATE pengguna SET sandi_hash = $1 WHERE id = $2`, [await buatHash(sandiBaru(req.body?.sandi_baru, 'sandi_baru')), req.pengguna.id]);
    await hapusSesiLain(req, req.pengguna.id);
    res.json({ ok: true });
  });

  /* data spasial */
  const batas = {};
  api.get('/batas/:tingkat', async (req, res) => {
    const t = req.params.tingkat;
    if (!['kecamatan', 'kelurahan'].includes(t)) throw new Galat(404, 'Lapisan tidak ditemukan.');
    batas[t] ??= (async () => ({
      type: 'FeatureCollection',
      features: (await q(t === 'kecamatan'
        ? `SELECT nama, luas_km2::float luas, ST_AsGeoJSON(geom, 6) g FROM kecamatan ORDER BY nama`
        : `SELECT k.nama, c.nama kecamatan, k.luas_km2::float luas, ST_AsGeoJSON(k.geom, 6) g FROM kelurahan k JOIN kecamatan c ON c.id = k.kecamatan_id ORDER BY k.nama`))
        .map(({ g, ...p }) => ({ type: 'Feature', properties: p, geometry: JSON.parse(g) })),
    }))();
    res.set('Cache-Control', 'private, max-age=3600').json(await batas[t]);
  });
  // Wilayah administrasi dari sebuah titik + laporan aktif dalam radius 150 m (cegah laporan ganda).
  api.get('/lokasi', async (req, res) => {
    const t = koordinat(req.query), w = await lokasiSurabaya(t);
    const dekat = w ? await q(
      `SELECT id, alamat, status, round(ST_Distance(geom::geography, ST_SetSRID(ST_Point($1,$2),4326)::geography))::int jarak_m FROM laporan
       WHERE status NOT IN ('selesai','perlu_perbaikan') AND ST_DWithin(geom::geography, ST_SetSRID(ST_Point($1,$2),4326)::geography, 150)
       ORDER BY jarak_m LIMIT 3`, [t.lng, t.lat]) : [];
    res.json({ di_surabaya: !!w, kelurahan: w?.kelurahan, kecamatan: w?.kecamatan, dekat: dekat.map((d) => ({ ...d, kode: kode(d.id) })) });
  });

  /* laporan */
  api.get('/laporan', async (req, res) => res.json(await daftarFitur(req.query, req.pengguna)));
  api.get('/laporan/:id', async (req, res) => res.json(await detail(idParam(req), req.pengguna)));

  async function bacaIsian(req, fotoLama) {
    const b = req.body || {}, t = koordinat(b);
    const alamat = teks(b.alamat, 'alamat', 'Alamat', 5, 200);
    const cm = bulat(b.kedalaman_cm, 'kedalaman_cm', 'Kedalaman', 1, 300);
    const deskripsi = teks(b.deskripsi, 'deskripsi', 'Deskripsi', 10, 1000);
    const waktu = new Date(b.waktu_kejadian || Date.now());
    if (Number.isNaN(+waktu)) throw new Galat(400, 'Waktu kejadian belum benar.', 'waktu_kejadian');
    if (+waktu > Date.now() + 6e4) throw new Galat(400, 'Waktu kejadian tidak boleh di masa depan.', 'waktu_kejadian');
    if (+waktu < Date.now() - 30 * 864e5) throw new Galat(400, 'Waktu kejadian paling lama 30 hari yang lalu.', 'waktu_kejadian');
    const w = await lokasiSurabaya(t);
    if (!w) throw new Galat(400, 'Titik berada di luar batas Kota Surabaya. Geser titik ke dalam wilayah kota.', 'lokasi');
    if (!req.file && !fotoLama) throw new Galat(400, 'Foto genangan wajib dilampirkan.', 'foto');
    return { ...t, alamat, cm, deskripsi, waktu: waktu.toISOString(), ...w };
  }
  api.post('/laporan', wajib('masyarakat'), unggah, async (req, res) => {
    const i = await bacaIsian(req), foto = await simpanFoto(req.file);
    try {
      const id = await tx(async (c) => {
        const l = await c.satu(
          `INSERT INTO laporan (pelapor_id, alamat, deskripsi, kedalaman_cm, foto, waktu_kejadian, kelurahan_id, kecamatan_id, geom)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8, ST_SetSRID(ST_Point($9,$10),4326)) RETURNING id`,
          [req.pengguna.id, i.alamat, i.deskripsi, i.cm, foto, i.waktu, i.kelurahan_id, i.kecamatan_id, i.lng, i.lat]);
        await catat(c, l.id, req.pengguna.id, 'menunggu_verifikasi', null, null, i.cm);
        await kabari(c, await semuaAdmin(c), l.id, 'Laporan baru menunggu verifikasi', `${kode(l.id)}, ${i.alamat}`);
        return l.id;
      });
      res.status(201).json(await detail(id, req.pengguna));
    } catch (e) { await buangFoto(foto); throw e; }
  });
  api.put('/laporan/:id', wajib('masyarakat'), unggah, async (req, res) => {
    const id = idParam(req), lama = await satu(`SELECT foto, pelapor_id FROM laporan WHERE id = $1`, [id]);
    if (!lama || lama.pelapor_id !== req.pengguna.id) throw new Galat(404, 'Laporan tidak ditemukan.');
    const i = await bacaIsian(req, lama.foto), foto = await simpanFoto(req.file);
    try {
      await tx(async (c) => {
        await kunci(c, id, ['perlu_perbaikan'], 'Laporan ini sedang tidak menunggu perbaikan.');
        await c.q(
          `UPDATE laporan SET alamat=$1, deskripsi=$2, kedalaman_cm=$3, foto=COALESCE($4, foto), waktu_kejadian=$5, kelurahan_id=$6, kecamatan_id=$7,
             geom=ST_SetSRID(ST_Point($8,$9),4326), status='menunggu_verifikasi', diperbarui_pada=now() WHERE id=$10`,
          [i.alamat, i.deskripsi, i.cm, foto, i.waktu, i.kelurahan_id, i.kecamatan_id, i.lng, i.lat, id]);
        await catat(c, id, req.pengguna.id, 'menunggu_verifikasi', 'Laporan sudah dilengkapi pelapor.', null, i.cm);
        await kabari(c, await semuaAdmin(c), id, 'Laporan sudah diperbaiki', `${kode(id)}, ${i.alamat}. Siap diverifikasi ulang.`);
      });
    } catch (e) { await buangFoto(foto); throw e; }
    if (foto) await buangFoto(lama.foto);
    res.json(await detail(id, req.pengguna));
  });

  /* administrator: verifikasi dan penugasan */
  async function tugaskan(c, req, l, petugasId, catatan) {
    const p = await petugasAktif(c, petugasId);
    await c.q(`UPDATE laporan SET status='ditugaskan', petugas_id=$1, diperbarui_pada=now() WHERE id=$2`, [p.id, l.id]);
    await catat(c, l.id, req.pengguna.id, 'ditugaskan', catatan);
    await kabari(c, [p.id], l.id, 'Tugas baru untuk Anda', `${kode(l.id)}, ${l.alamat}`);
    if (l.petugas_id && l.petugas_id !== p.id) await kabari(c, [l.petugas_id], l.id, 'Tugas dialihkan ke petugas lain', `${kode(l.id)}, ${l.alamat}`);
  }
  api.post('/laporan/:id/verifikasi', wajib('administrator'), async (req, res) => {
    const id = idParam(req), b = req.body || {};
    if (!['valid', 'perbaikan'].includes(b.keputusan)) throw new Galat(400, 'Pilih keputusan verifikasi.');
    const catatan = teks(b.catatan, 'catatan', 'Catatan perbaikan', b.keputusan === 'perbaikan' ? 10 : 0, 500);
    await tx(async (c) => {
      const l = await kunci(c, id, ['menunggu_verifikasi'], 'Laporan ini sudah diverifikasi.');
      if (b.keputusan === 'perbaikan') {
        await c.q(`UPDATE laporan SET status='perlu_perbaikan', diperbarui_pada=now() WHERE id=$1`, [id]);
        await catat(c, id, req.pengguna.id, 'perlu_perbaikan', catatan);
        return kabari(c, [l.pelapor_id], id, 'Laporan perlu dilengkapi', `${kode(id)}, ${l.alamat}. ${catatan}`);
      }
      await c.q(`UPDATE laporan SET status='terverifikasi', diverifikasi_pada=now(), diperbarui_pada=now() WHERE id=$1`, [id]);
      await catat(c, id, req.pengguna.id, 'terverifikasi', catatan);
      await kabari(c, [l.pelapor_id], id, 'Laporan Anda terverifikasi', `${kode(id)}, ${l.alamat}`);
      if (b.petugas_id) await tugaskan(c, req, l, b.petugas_id, null);
    });
    res.json(await detail(id, req.pengguna));
  });
  api.post('/laporan/:id/tugaskan', wajib('administrator'), async (req, res) => {
    const id = idParam(req), catatan = teks(req.body?.catatan, 'catatan', 'Catatan', 0, 500);
    await tx(async (c) => {
      const l = await kunci(c, id, ['terverifikasi', 'ditugaskan'], 'Laporan ini belum terverifikasi atau sudah ditangani.');
      await tugaskan(c, req, l, req.body?.petugas_id, catatan);
    });
    res.json(await detail(id, req.pengguna));
  });

  /* petugas lapangan: cek kondisi, tindak lanjut, perbarui status */
  api.post('/laporan/:id/penanganan', wajib('petugas'), unggah, async (req, res) => {
    const id = idParam(req), b = req.body || {}, selesai = b.status === 'selesai';
    if (!['ditangani', 'selesai'].includes(b.status)) throw new Galat(400, 'Status penanganan tidak dikenal.');
    const catatan = teks(b.catatan, 'catatan', 'Catatan penanganan', 5, 500);
    const cm = b.kedalaman_cm === '' || b.kedalaman_cm == null ? null : bulat(b.kedalaman_cm, 'kedalaman_cm', 'Kedalaman terukur', 0, 300);
    const foto = await simpanFoto(req.file);
    try {
      await tx(async (c) => {
        const l = await kunci(c, id, ['ditugaskan', 'ditangani'], 'Laporan ini tidak sedang dalam penanganan.');
        if (l.petugas_id !== req.pengguna.id) throw new Galat(403, 'Laporan ini ditugaskan ke petugas lain.');
        if (selesai && l.status !== 'ditangani') throw new Galat(409, 'Mulai penanganan dulu sebelum menyelesaikan laporan.');
        await c.q(`UPDATE laporan SET status=$1::text, diperbarui_pada=now(), selesai_pada = CASE WHEN $1::text='selesai' THEN now() END WHERE id=$2`, [b.status, id]);
        await catat(c, id, req.pengguna.id, b.status, catatan, foto, cm);
        await kabari(c, [l.pelapor_id, ...(await semuaAdmin(c))], id,
          selesai ? 'Genangan selesai ditangani' : l.status === 'ditangani' ? 'Perkembangan penanganan' : 'Genangan sedang ditangani', `${kode(id)}, ${l.alamat}. ${catatan}`);
      });
    } catch (e) { await buangFoto(foto); throw e; }
    res.json(await detail(id, req.pengguna));
  });

  /* dashboard */
  api.get('/statistik', async (req, res) => {
    const { where, nilai } = saring(req.query, req.pengguna);
    const ringkas = await satu(
      `SELECT count(*)::int total, count(*) FILTER (WHERE l.status='menunggu_verifikasi')::int menunggu,
        count(*) FILTER (WHERE l.status IN ('terverifikasi','ditugaskan','ditangani'))::int diproses,
        count(*) FILTER (WHERE l.status='selesai')::int selesai,
        max(l.kedalaman_cm) FILTER (WHERE l.status <> 'selesai')::int terdalam_aktif,
        (avg(extract(epoch FROM l.diverifikasi_pada - l.dibuat_pada)) / 60)::float menit_verifikasi,
        (avg(extract(epoch FROM l.selesai_pada - l.dibuat_pada)) / 60)::float menit_selesai ${DARI} ${where}`, nilai);
    const status = Object.fromEntries((await q(`SELECT l.status, count(*)::int n ${DARI} ${where} GROUP BY 1`, nilai)).map((r) => [r.status, r.n]));
    const harian = await q(`SELECT to_char(l.waktu_kejadian AT TIME ZONE '${ZONA}', 'YYYY-MM-DD') tanggal, count(*)::int n ${DARI} ${where} GROUP BY 1 ORDER BY 1`, nilai);
    const kecamatan = await q(
      `SELECT c.nama, count(*)::int n, count(*) FILTER (WHERE l.status <> 'selesai')::int aktif, max(l.kedalaman_cm)::int terdalam
       ${DARI} ${where} GROUP BY 1 ORDER BY n DESC, c.nama`, nilai);
    res.json({ ringkas, status: STATUS.map((s) => ({ status: s, n: status[s] || 0 })), harian, kecamatan });
  });

  /* ekspor untuk QGIS/ArcGIS */
  api.get('/ekspor/:format', wajib('administrator'), async (req, res) => {
    const fc = await daftarFitur(req.query, req.pengguna);
    for (const f of fc.features) { delete f.properties.milik_saya; delete f.properties.tugas_saya; delete f.properties.foto; }
    if (req.params.format === 'geojson') return res.attachment('laporan-sigap-air.geojson').type('application/geo+json').send(JSON.stringify(fc));
    if (req.params.format !== 'csv') throw new Galat(404, 'Format tidak tersedia.');
    const kolom = ['kode', 'status', 'alamat', 'kelurahan', 'kecamatan', 'kedalaman_cm', 'deskripsi', 'waktu_kejadian', 'dibuat_pada', 'petugas', 'data_contoh'];
    const sel = (v) => {
      let s = v instanceof Date ? v.toISOString() : String(v ?? '');
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // cegah rumus spreadsheet
      return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const baris = fc.features.map((f) => [...kolom.map((k) => sel(f.properties[k])), f.geometry.coordinates[1], f.geometry.coordinates[0]].join(','));
    res.attachment('laporan-sigap-air.csv').type('text/csv').send('\ufeff' + [[...kolom, 'lintang', 'bujur'].join(','), ...baris].join('\r\n'));
  });

  /* notifikasi */
  api.get('/notifikasi', wajib(), async (req, res) => {
    const daftar = await q(`SELECT id, laporan_id, judul, isi, dibaca, dibuat_pada FROM notifikasi WHERE pengguna_id = $1 ORDER BY dibuat_pada DESC, id DESC LIMIT 100`, [req.pengguna.id]);
    const { n } = await satu(`SELECT count(*)::int n FROM notifikasi WHERE pengguna_id = $1 AND NOT dibaca`, [req.pengguna.id]);
    res.json({ belum_dibaca: n, daftar });
  });
  api.post('/notifikasi/baca', wajib(), async (req, res) => {
    const id = req.body?.id;
    if (id) await q(`UPDATE notifikasi SET dibaca = TRUE WHERE pengguna_id = $1 AND id = $2`, [req.pengguna.id, bulat(id, 'id', 'ID', 1, 2147483647)]);
    else await q(`UPDATE notifikasi SET dibaca = TRUE WHERE pengguna_id = $1 AND NOT dibaca`, [req.pengguna.id]);
    res.json({ ok: true });
  });

  /* kelola pengguna */
  api.get('/pengguna', wajib('administrator'), async (_req, res) => res.json(await q(
    `SELECT p.id, p.nama, p.email, p.telepon, p.peran, p.aktif,
       (SELECT count(*)::int FROM laporan l WHERE l.petugas_id = p.id AND l.status IN ('ditugaskan','ditangani')) tugas_aktif
     FROM pengguna p ORDER BY p.peran, p.nama`)));
  api.post('/pengguna', wajib('administrator'), async (req, res) => {
    const b = req.body || {};
    if (!PERAN.includes(b.peran)) throw new Galat(400, 'Pilih peran.', 'peran');
    const p = await satu(`INSERT INTO pengguna (nama, email, telepon, sandi_hash, peran) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [teks(b.nama, 'nama', 'Nama', 2, 80), surel(b.email), telp(b.telepon), await buatHash(sandiBaru(b.sandi)), b.peran]);
    if (!p) throw new Galat(409, 'Email ini sudah terdaftar.', 'email');
    res.status(201).json(p);
  });
  api.patch('/pengguna/:id', wajib('administrator'), async (req, res) => {
    const id = idParam(req), aktif = req.body?.aktif;
    if (typeof aktif !== 'boolean') throw new Galat(400, 'Status akun tidak dikenal.');
    if (id === req.pengguna.id) throw new Galat(400, 'Anda tidak bisa menonaktifkan akun sendiri.');
    if (!aktif) {
      const { n } = await satu(`SELECT count(*)::int n FROM laporan WHERE petugas_id = $1 AND status IN ('ditugaskan','ditangani')`, [id]);
      if (n) throw new Galat(409, `Petugas ini masih memegang ${n} tugas. Alihkan atau selesaikan dulu.`);
    }
    if (!(await satu(`UPDATE pengguna SET aktif = $1 WHERE id = $2 RETURNING id`, [aktif, id]))) throw new Galat(404, 'Pengguna tidak ditemukan.');
    res.json({ ok: true });
  });

  api.use((_req, _res, next) => next(new Galat(404, 'Alamat API tidak ditemukan.')));
  app.use('/api', api);
  app.use((_req, res) => res.status(404).type('text').send('Halaman tidak ditemukan.'));
  app.use((e, _req, res, _next) => {
    if (e instanceof Galat) return res.status(e.status).json({ pesan: e.message, bidang: e.bidang });
    if (e.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ pesan: 'Ukuran foto maksimal 5 MB.', bidang: 'foto' });
    if (e.name === 'MulterError' || (e.status >= 400 && e.status < 500)) return res.status(400).json({ pesan: 'Data yang dikirim tidak bisa dibaca.' });
    console.error(e);
    res.status(500).json({ pesan: 'Terjadi kesalahan di server. Lihat jendela terminal untuk rinciannya.' });
  });
  return app;
}
