// Uji alur lengkap: pelaporan -> verifikasi -> perbaikan -> penugasan -> penanganan -> selesai.
// Memakai database sementara, data aplikasi Anda tidak tersentuh. Jalankan: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sigap-uji-'));
process.env.UPLOAD_DIR = path.join(tmp, 'foto'); process.env.DB_DIR = path.join(tmp, 'db'); process.env.DEMO = '1';
process.env.DATABASE_URL = process.env.UJI_DATABASE_URL || '';
fs.mkdirSync(process.env.UPLOAD_DIR);
const { bukaDb, tutupDb } = await import('../server/db.js');
const { siapkanData } = await import('../server/seed.js');
const { buatApp } = await import('../server/app.js');

let server, dasar;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
before(async () => { await bukaDb(); await siapkanData(); server = buatApp().listen(0, '127.0.0.1'); await new Promise((r) => server.once('listening', r)); dasar = `http://127.0.0.1:${server.address().port}`; });
after(async () => { server.closeAllConnections(); server.close(); await tutupDb(); fs.rmSync(tmp, { recursive: true, force: true }); });

function klien() {
  let kuki = '';
  return async (method, jalur, body, header = {}) => {
    const form = body instanceof FormData;
    const r = await fetch(dasar + '/api' + jalur, { method, body: form ? body : body && JSON.stringify(body), headers: { cookie: kuki, ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...header } });
    const s = r.headers.get('set-cookie'); if (s) kuki = s.split(';')[0];
    const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
    return { s: r.status, d, h: r.headers };
  };
}
const masuk = async (email, sandi) => { const k = klien(); assert.equal((await k('POST', '/masuk', { email, sandi })).s, 200); return k; };
const isian = (o = {}, foto = PNG) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ lat: -7.2905, lng: 112.7195, alamat: 'Jl. Uji Coba', kedalaman_cm: 30, deskripsi: 'Genangan untuk pengujian', waktu_kejadian: new Date(Date.now() - 6e5).toISOString(), ...o })) f.set(k, String(v));
  if (foto) f.set('foto', new Blob([foto]), 'uji.png');
  return f;
};

test('data spasial: 31 kecamatan, 154 kelurahan, titik jatuh di wilayah yang benar', async () => {
  const k = klien();
  assert.equal((await k('GET', '/batas/kecamatan')).d.features.length, 31);
  assert.equal((await k('GET', '/batas/kelurahan')).d.features.length, 154);
  const di = (await k('GET', '/lokasi?lat=-7.2895&lng=112.79')).d;
  assert.deepEqual([di.di_surabaya, di.kecamatan], [true, 'Sukolilo']);
  assert.equal((await k('GET', '/lokasi?lat=-7.45&lng=112.70')).d.di_surabaya, false);
});

test('foto contoh punya kredit dan bisa dibuka', async () => {
  const a = await masuk('admin@sigapair.local', 'admin1234'), f = (await a('GET', '/laporan')).d.features.filter((x) => x.properties.foto);
  assert.equal(f.length, 12);
  for (const { id } of f) {
    const d = (await a('GET', `/laporan/${id}`)).d;
    assert.match(d.foto_kredit.sumber, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.equal((await fetch(`${dasar}/uploads/${d.foto}`)).status, 200);
  }
});

test('validasi laporan', async () => {
  const w = await masuk('warga@sigapair.local', 'warga1234');
  const cek = async (f, s, bidang) => { const r = await w('POST', '/laporan', f); assert.equal(r.s, s, JSON.stringify(r.d)); if (bidang) assert.equal(r.d.bidang, bidang); };
  await cek(isian({ lat: -7.45 }), 400, 'lokasi');
  await cek(isian({ lat: '' }), 400, 'lokasi');
  await cek(isian({}, null), 400, 'foto');
  await cek(isian({}, Buffer.from('<script>alert(1)</script>')), 400, 'foto');
  await cek(isian({}, Buffer.alloc(6 * 1024 * 1024, 1)), 413, 'foto');
  await cek(isian({ kedalaman_cm: 0 }), 400, 'kedalaman_cm');
  await cek(isian({ kedalaman_cm: 12.5 }), 400, 'kedalaman_cm');
  await cek(isian({ deskripsi: 'pendek' }), 400, 'deskripsi');
  await cek(isian({ waktu_kejadian: new Date(Date.now() + 864e5).toISOString() }), 400, 'waktu_kejadian');
  assert.equal(fs.readdirSync(process.env.UPLOAD_DIR).length, 0, 'foto laporan gagal tidak boleh tertinggal');
});

test('akses berbasis peran', async () => {
  const tamu = klien(), w = await masuk('warga@sigapair.local', 'warga1234'), p = await masuk('petugas@sigapair.local', 'petugas1234'), a = await masuk('admin@sigapair.local', 'admin1234');
  assert.equal((await tamu('POST', '/laporan', isian())).s, 401);
  assert.equal((await p('POST', '/laporan', isian())).s, 403);
  assert.equal((await w('POST', '/laporan/1/verifikasi', { keputusan: 'valid' })).s, 403);
  assert.equal((await p('POST', '/laporan/1/tugaskan', { petugas_id: 2 })).s, 403);
  assert.equal((await a('POST', '/laporan/1/penanganan', { status: 'ditangani' })).s, 403);
  assert.equal((await w('GET', '/pengguna')).s, 403);
  assert.equal((await w('GET', '/ekspor/csv')).s, 403);
  assert.equal((await tamu('GET', '/notifikasi')).s, 401);
  // Laporan yang perlu perbaikan dan identitas pelapor tertutup untuk umum.
  const id = (await a('GET', '/laporan?status=perlu_perbaikan')).d.features[0].id;
  assert.equal((await tamu('GET', `/laporan/${id}`)).s, 404);
  assert.equal((await tamu('GET', '/laporan?status=perlu_perbaikan')).d.features.length, 0);
  assert.equal((await tamu('GET', '/laporan/1')).d.pelapor, undefined);
  assert.equal((await a('GET', '/laporan/1')).d.pelapor, 'Warga Contoh');
  // Peran tidak bisa dipilih sendiri saat mendaftar; permintaan dari situs lain ditolak.
  assert.equal((await klien()('POST', '/daftar', { nama: 'Coba', email: 'coba@x.id', sandi: 'rahasia123', peran: 'administrator' })).d.peran, 'masyarakat');
  assert.equal((await a('POST', '/notifikasi/baca', {}, { origin: 'http://situs-lain.id' })).s, 403);
});

test('alur lengkap sesuai activity diagram', async () => {
  const w = await masuk('warga@sigapair.local', 'warga1234'), a = await masuk('admin@sigapair.local', 'admin1234'), p = await masuk('petugas@sigapair.local', 'petugas1234'), p2 = await masuk('petugas2@sigapair.local', 'petugas1234');
  const judul = async (k) => (await k('GET', '/notifikasi')).d.daftar[0].judul;
  const petugas = (await a('GET', '/pengguna')).d.find((x) => x.email === 'petugas@sigapair.local').id;
  let r = await w('POST', '/laporan', isian()); assert.equal(r.s, 201); const id = r.d.id, foto1 = r.d.foto;
  assert.equal(r.d.status, 'menunggu_verifikasi'); assert.equal(await judul(a), 'Laporan baru menunggu verifikasi');
  assert.equal((await fetch(`${dasar}/uploads/${foto1}`)).status, 200);
  // Valid? Tidak -> minta perbaikan -> warga memperbaiki
  assert.equal((await a('POST', `/laporan/${id}/verifikasi`, { keputusan: 'perbaikan', catatan: '' })).d.bidang, 'catatan');
  r = await a('POST', `/laporan/${id}/verifikasi`, { keputusan: 'perbaikan', catatan: 'Foto kurang jelas, mohon diulang.' }); assert.equal(r.d.status, 'perlu_perbaikan');
  assert.equal(await judul(w), 'Laporan perlu dilengkapi');
  r = await w('PUT', `/laporan/${id}`, isian({ kedalaman_cm: 42 })); assert.equal(r.d.status, 'menunggu_verifikasi'); assert.equal(r.d.kedalaman_cm, 42);
  assert.equal((await fetch(`${dasar}/uploads/${foto1}`)).status, 404, 'foto lama dibersihkan');
  assert.equal((await w('PUT', `/laporan/${id}`, isian())).s, 409);
  // Valid? Ya -> ditugaskan
  r = await a('POST', `/laporan/${id}/verifikasi`, { keputusan: 'valid', petugas_id: petugas }); assert.equal(r.d.status, 'ditugaskan');
  assert.equal((await a('POST', `/laporan/${id}/verifikasi`, { keputusan: 'valid' })).s, 409);
  assert.equal(await judul(p), 'Tugas baru untuk Anda');
  // Penanganan hanya oleh petugas yang ditugaskan, berurutan
  const t = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  assert.equal((await p2('POST', `/laporan/${id}/penanganan`, t({ status: 'ditangani', catatan: 'bukan tugas saya' }))).s, 403);
  assert.equal((await p('POST', `/laporan/${id}/penanganan`, t({ status: 'selesai', catatan: 'langsung selesai' }))).s, 409);
  r = await p('POST', `/laporan/${id}/penanganan`, t({ status: 'ditangani', catatan: 'Pompa dipasang', kedalaman_cm: '25' })); assert.equal(r.d.status, 'ditangani');
  r = await p('POST', `/laporan/${id}/penanganan`, t({ status: 'selesai', catatan: 'Sudah surut', kedalaman_cm: '0' })); assert.equal(r.d.status, 'selesai');
  assert.equal(await judul(w), 'Genangan selesai ditangani');
  assert.deepEqual(r.d.riwayat.map((x) => x.status), ['menunggu_verifikasi', 'perlu_perbaikan', 'menunggu_verifikasi', 'terverifikasi', 'ditugaskan', 'ditangani', 'selesai']);
});

test('filter, statistik, dan ekspor', async () => {
  const a = await masuk('admin@sigapair.local', 'admin1234');
  const hari = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const semua = (await a('GET', '/laporan')).d.features, s = (await a('GET', '/statistik')).d;
  assert.equal(s.ringkas.total, semua.length);
  assert.equal(s.status.reduce((n, x) => n + x.n, 0), semua.length);
  const wib = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(d));
  assert.equal((await a('GET', `/laporan?dari=${hari}&sampai=${hari}`)).d.features.length, semua.filter((f) => wib(f.properties.waktu_kejadian) === hari).length);
  assert.ok((await a('GET', '/laporan?kecamatan=Wiyung')).d.features.every((f) => f.properties.kecamatan === 'Wiyung'));
  assert.equal((await a('GET', '/laporan?cari=menganti')).d.features.length, 1);
  assert.equal((await a('GET', '/laporan?cari=%25')).d.features.length, 0);
  assert.equal((await a('GET', "/laporan?kecamatan=' OR 1=1 --")).d.features.length, 0);
  assert.equal((await a('GET', '/laporan?status=ngawur')).s, 400);
  const csv = await a('GET', '/ekspor/csv'); assert.match(csv.d, /lintang,bujur/); assert.equal(csv.d.trim().split('\r\n').length, semua.length + 1);
  assert.equal((await a('GET', '/ekspor/geojson')).d.type ?? JSON.parse((await a('GET', '/ekspor/geojson')).d).type, 'FeatureCollection');
});

test('pengguna, sandi, dan pembatas percobaan masuk', async () => {
  const a = await masuk('admin@sigapair.local', 'admin1234'), daftar = (await a('GET', '/pengguna')).d, saya = daftar.find((x) => x.email.startsWith('admin'));
  assert.equal((await a('PATCH', `/pengguna/${saya.id}`, { aktif: false })).s, 400);
  assert.equal((await a('PATCH', `/pengguna/${daftar.find((x) => x.tugas_aktif).id}`, { aktif: false })).s, 409);
  assert.equal((await a('POST', '/pengguna', { nama: 'Baru', email: 'baru@x.id', sandi: 'rahasia123', peran: 'petugas' })).s, 201);
  const b = await masuk('baru@x.id', 'rahasia123');
  assert.equal((await b('POST', '/saya/sandi', { sandi_lama: 'salah', sandi_baru: 'rahasia456' })).s, 400);
  assert.equal((await b('POST', '/saya/sandi', { sandi_lama: 'rahasia123', sandi_baru: 'rahasia456' })).s, 200);
  assert.equal((await b('GET', '/saya')).d.nama, 'Baru');
  const k = klien(); let s; for (let i = 0; i < 9; i++) s = (await k('POST', '/masuk', { email: 'baru@x.id', sandi: 'x' })).s;
  assert.equal(s, 429);
});
