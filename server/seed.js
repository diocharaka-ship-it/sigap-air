import fs from 'node:fs';
import path from 'node:path';
import { q, satu, tx } from './db.js';
import { AKUN_DEMO, DEMO, FOTO_CONTOH, ROOT } from './config.js';
import { buatHash } from './auth.js';

const baca = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n), 'utf8')).features;

async function muatBatas() {
  if ((await satu('SELECT count(*)::int n FROM kecamatan')).n) return;
  await tx(async ({ q }) => {
    for (const f of baca('kecamatan.geojson')) {
      await q(`INSERT INTO kecamatan (nama, luas_km2, geom) VALUES ($1, $2, ST_SetSRID(ST_GeomFromGeoJSON($3), 4326))`,
        [f.properties.nama, f.properties.luas_km2, JSON.stringify(f.geometry)]);
    }
    for (const f of baca('kelurahan.geojson')) {
      await q(`INSERT INTO kelurahan (nama, kecamatan_id, luas_km2, geom)
               SELECT $1, id, $2, ST_SetSRID(ST_GeomFromGeoJSON($3), 4326) FROM kecamatan WHERE nama = $4`,
        [f.properties.nama, f.properties.luas_km2, JSON.stringify(f.geometry), f.properties.kecamatan]);
    }
  });
}

// DATA CONTOH, bukan kejadian nyata. Titik diletakkan di sekitar ruas jalan yang disebut.
// [hari lalu, jam, alamat, lat, lng, cm, deskripsi, status]
const CONTOH = [
  [0, 2, 'Jl. Raya Menganti', -7.3108, 112.6827, 30, 'Genangan setelah hujan deras, motor melambat di lajur kiri.', 'menunggu_verifikasi'],
  [0, 3, 'Jl. Tanjungsari', -7.2610, 112.6920, 45, 'Air meluap dari saluran tepi jalan, truk masih bisa lewat.', 'menunggu_verifikasi'],
  [0, 5, 'Jl. Rungkut Madya', -7.3280, 112.7830, 20, 'Genangan merata di depan pertokoan, air belum surut sejak pagi.', 'menunggu_verifikasi'],
  [1, 16, 'Jl. Mayjen Sungkono', -7.2905, 112.7195, 35, 'Genangan di putaran balik, kendaraan menumpuk.', 'ditugaskan'],
  [1, 17, 'Jl. Dukuh Kupang', -7.2810, 112.7140, 50, 'Air masuk ke teras rumah warga di sisi jalan yang lebih rendah.', 'ditangani'],
  [1, 18, 'Jl. Kalijudan', -7.2580, 112.7770, 25, 'Saluran tersumbat sampah, air menggenang di tikungan.', 'terverifikasi'],
  [1, 19, 'Jl. Banyu Urip', -7.2720, 112.7180, 40, 'Genangan sepanjang kira-kira 50 meter.', 'ditangani'],
  [2, 15, 'Jl. Ketintang', -7.3125, 112.7270, 30, 'Genangan di dekat perlintasan, pejalan kaki sulit lewat.', 'selesai'],
  [2, 16, 'Jl. Raya Jemursari', -7.3210, 112.7420, 15, 'Genangan dangkal di lajur kiri.', 'selesai'],
  [2, 17, 'Depan gang', -7.2435, 112.7750, 20, 'Banjir.', 'perlu_perbaikan'],
  [3, 14, 'Jl. Margomulyo', -7.2430, 112.6780, 60, 'Genangan dalam di jalur truk, beberapa motor mogok.', 'ditugaskan'],
  [4, 17, 'Jl. Arief Rahman Hakim', -7.2895, 112.7900, 25, 'Genangan di depan deretan kos, surut perlahan.', 'selesai'],
  [5, 18, 'Jl. Kertajaya Indah', -7.2800, 112.7830, 20, 'Genangan di lajur lambat setelah hujan sore.', 'selesai'],
  [5, 19, 'Jl. Raya Tandes', -7.2580, 112.6770, 35, 'Air menggenang di depan pasar.', 'selesai'],
  [7, 16, 'Jl. Mastrip', -7.3370, 112.6970, 40, 'Genangan di bahu jalan sampai ke lajur kiri.', 'selesai'],
  [8, 15, 'Jl. Gunungsari', -7.3040, 112.7160, 30, 'Genangan di titik rendah dekat sungai.', 'selesai'],
  [8, 17, 'Jl. Raya Benowo', -7.2370, 112.6200, 55, 'Air setinggi lutut di beberapa titik, aktivitas warga terganggu.', 'selesai'],
  [9, 18, 'Jl. Ahmad Yani (frontage barat)', -7.3250, 112.7310, 15, 'Genangan dangkal di lajur kiri frontage.', 'selesai'],
  [11, 16, 'Jl. Kedung Cowek', -7.2250, 112.7760, 30, 'Genangan di dekat persimpangan.', 'selesai'],
  [12, 17, 'Jl. Kapasan', -7.2410, 112.7500, 25, 'Saluran penuh, air naik ke badan jalan.', 'selesai'],
  [14, 18, 'Jl. Medokan Asri', -7.3260, 112.7970, 35, 'Genangan di akses perumahan.', 'selesai'],
  [16, 15, 'Jl. Kendangsari', -7.3250, 112.7500, 20, 'Genangan di depan sekolah, arus pelan.', 'selesai'],
  [18, 16, 'Jl. Demak', -7.2430, 112.7190, 45, 'Genangan di bawah jalan layang, motor memutar.', 'selesai'],
  [21, 17, 'Jl. Sememi', -7.2470, 112.6400, 40, 'Air meluap dari saluran di sisi utara.', 'selesai'],
  [24, 18, 'Jl. Ngagel Jaya', -7.2880, 112.7540, 15, 'Genangan dangkal, sudah mulai surut.', 'selesai'],
  [27, 16, 'Jl. Raya Lidah Wetan', -7.3030, 112.6650, 30, 'Genangan di jalan menuju kampus.', 'selesai'],
];

async function muatContoh() {
  const akun = Object.fromEntries((await q('SELECT id, email FROM pengguna')).map((p) => [p.email.split('@')[0], p.id]));
  const jam = 36e5, kini = Date.now();
  for (const [hari, j, alamat, lat, lng, cm, desk, status] of CONTOH) {
    // hari 0: j = berapa jam lalu. Hari lain: j = jam WIB pada hari tersebut.
    const wibAwal = Math.floor((kini + 7 * jam) / (24 * jam)) * 24 * jam - 7 * jam;
    const waktu = hari === 0 ? kini - j * jam : wibAwal - hari * 24 * jam + j * jam;
    const petugas = lng < 112.735 ? akun.petugas : akun.petugas2;
    const lewat = (m) => new Date(Math.min(waktu + m * 6e4, kini)).toISOString();
    const lebih = ['terverifikasi', 'ditugaskan', 'ditangani', 'selesai'].indexOf(status);
    const v = 35 + (cm * 7) % 80, s = v + 150 + (cm * 13) % 400;
    await tx(async ({ q, satu }) => {
      const l = await satu(
        `INSERT INTO laporan (pelapor_id, petugas_id, alamat, deskripsi, kedalaman_cm, status, waktu_kejadian, dibuat_pada,
            diperbarui_pada, diverifikasi_pada, selesai_pada, data_contoh, geom, kelurahan_id, kecamatan_id)
         SELECT $1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$8::timestamptz,$9::timestamptz,$10::timestamptz,TRUE,p.g,k.id,k.kecamatan_id
         FROM (SELECT ST_SetSRID(ST_Point($11,$12),4326) g) p JOIN kelurahan k ON ST_Covers(k.geom, p.g) LIMIT 1 RETURNING id`,
        [akun.warga, lebih >= 1 ? petugas : null, alamat, desk, cm, status, lewat(0), lewat(10),
          lebih >= 0 ? lewat(v) : null, status === 'selesai' ? lewat(s) : null, lng, lat]);
      if (!l) throw new Error(`Titik contoh di luar Surabaya: ${alamat}`);
      const catat = (oleh, st, m, cat, dalam) => q(
        `INSERT INTO riwayat (laporan_id, pengguna_id, status, catatan, kedalaman_cm, dibuat_pada) VALUES ($1,$2,$3,$4,$5,$6)`,
        [l.id, oleh, st, cat, dalam ?? null, lewat(m)]);
      await catat(akun.warga, 'menunggu_verifikasi', 10, null, cm);
      if (status === 'perlu_perbaikan') await catat(akun.admin, 'perlu_perbaikan', v, 'Foto buram dan alamat belum jelas. Mohon kirim foto yang lebih tajam, tulis nama jalan dan patokan terdekat, serta keterangan yang lebih rinci.');
      if (lebih >= 0) await catat(akun.admin, 'terverifikasi', v, 'Lokasi dan keterangan sesuai.');
      if (lebih >= 1) await catat(akun.admin, 'ditugaskan', v + 5, null);
      if (lebih >= 2) await catat(petugas, 'ditangani', v + 60, 'Pengecekan lokasi dan pembersihan saluran.', Math.max(1, Math.round(cm * 0.7)));
      if (lebih >= 3) await catat(petugas, 'selesai', s, 'Genangan surut, saluran sudah lancar.');
    });
  }
  const ambil = async (st) => q(`SELECT id, alamat FROM laporan WHERE status = $1 ORDER BY id`, [st]);
  const kirim = (u, l, judul, isi) => q(`INSERT INTO notifikasi (pengguna_id, laporan_id, judul, isi) VALUES ($1,$2,$3,$4)`, [u, l, judul, isi]);
  for (const l of await ambil('menunggu_verifikasi')) await kirim(akun.admin, l.id, 'Laporan baru menunggu verifikasi', l.alamat);
  for (const l of await ambil('perlu_perbaikan')) await kirim(akun.warga, l.id, 'Laporan perlu dilengkapi', `${l.alamat}. Alamat belum jelas.`);
  for (const l of await q(`SELECT id, alamat, petugas_id FROM laporan WHERE status = 'ditugaskan'`)) await kirim(l.petugas_id, l.id, 'Tugas baru untuk Anda', l.alamat);
}

// Foto ilustrasi untuk laporan contoh. Berjalan juga pada database lama yang belum punya foto.
async function pasangFotoContoh() {
  const kredit = JSON.parse(fs.readFileSync(path.join(FOTO_CONTOH, 'kredit.json'), 'utf8'));
  for (const [berkas, k] of Object.entries(kredit)) {
    await q(`UPDATE laporan SET foto = $1 WHERE data_contoh AND foto IS NULL AND alamat = $2`, [berkas, k.alamat]);
  }
}

export async function siapkanData({ contoh = DEMO } = {}) {
  await muatBatas();
  if ((await satu('SELECT count(*)::int n FROM pengguna')).n) return pasangFotoContoh();
  for (const a of AKUN_DEMO.filter((a) => contoh || a.peran === 'administrator')) {
    await q(`INSERT INTO pengguna (nama, email, telepon, sandi_hash, peran) VALUES ($1,$2,$3,$4,$5)`,
      [a.nama, a.email, a.telepon, await buatHash(a.sandi), a.peran]);
  }
  if (contoh) { await muatContoh(); await pasangFotoContoh(); }
}
