// Alat bantu bersama: templat HTML aman, panggilan API, format waktu, status, dan papan duga air.

/* ---------- templat HTML: semua nilai di-escape kecuali hasil h`` atau mentah() ---------- */
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
export const mentah = (s) => new Html(s);
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const keluarkan = (v) => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(keluarkan).join('') : v instanceof Html ? v.s : escape(v);
export const h = (bagian, ...nilai) => new Html(bagian.reduce((s, b, i) => s + keluarkan(nilai[i - 1]) + b));
export const isi = (el, html) => { el.innerHTML = String(html); return el; };
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- API ---------- */
export class GalatApi extends Error { constructor(p, status, bidang) { super(p); this.status = status; this.bidang = bidang; } }
export async function api(jalur, { method = 'GET', body } = {}) {
  const form = body instanceof FormData;
  let r;
  try {
    r = await fetch('api' + jalur, { method, body: form ? body : body && JSON.stringify(body), headers: body && !form ? { 'Content-Type': 'application/json' } : {} });
  } catch { throw new GalatApi('Server tidak bisa dihubungi. Pastikan jendela SIGAP AIR di komputer masih berjalan.', 0); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new GalatApi(d?.pesan || `Permintaan gagal (${r.status}).`, r.status, d?.bidang);
  return d;
}
export const kueri = (o) => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v)); return String(p) ? `?${p}` : ''; };

/* ---------- keadaan aplikasi ---------- */
export const app = { pengguna: null, info: { akun_demo: [] }, belumDibaca: 0 };
export const peran = (...p) => p.includes(app.pengguna?.peran);
export const NAMA_PERAN = { masyarakat: 'Masyarakat', administrator: 'Administrator', petugas: 'Petugas lapangan' };

/* ---------- waktu (selalu WIB) ---------- */
const TZ = 'Asia/Jakarta';
const fHari = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const fJam = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const fTgl = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
export const hariIso = (d = new Date()) => fHari.format(new Date(d));
export const mundur = (n) => hariIso(Date.now() - n * 864e5);
export const jam = (d) => fJam.format(new Date(d)).replace('.', ':');
export function waktu(d) {
  const t = hariIso(d);
  return `${jam(d)}, ${t === hariIso() ? 'hari ini' : t === mundur(1) ? 'kemarin' : fTgl.format(new Date(d))}`;
}
export const tglPendek = (iso) => new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(iso + 'T00:00:00Z'));
export function durasi(menit) {
  if (menit == null) return 'Belum ada';
  if (menit < 60) return `${Math.round(menit)} menit`;
  const j = menit / 60;
  return j < 48 ? `${j.toLocaleString('id-ID', { maximumFractionDigits: 1 })} jam` : `${(j / 24).toLocaleString('id-ID', { maximumFractionDigits: 1 })} hari`;
}
// Nilai untuk <input type="datetime-local"> dalam WIB, dan kebalikannya.
export const keInputWaktu = (d) => `${hariIso(d)}T${jam(d)}`;
export const dariInputWaktu = (s) => new Date(`${s}:00+07:00`).toISOString();

/* ---------- status ---------- */
const G = { // glif 12x12, pembeda selain warna
  jam: '<path d="M6 2.800V6l2.200 1.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/>',
  seru: '<path d="M6 2.500v4.200" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/><circle cx="6" cy="9.300" r="1.100" fill="currentColor"/>',
  proses: '<path d="M3 6h6M6.700 3.500 9.200 6 6.700 8.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/>',
  cek: '<path d="m2.900 6.300 2.200 2.200 4.200-4.700" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/>',
};
export const STATUS = {
  menunggu_verifikasi: { nama: 'Menunggu verifikasi', fase: 'menunggu', g: G.jam },
  perlu_perbaikan: { nama: 'Perlu perbaikan', fase: 'perbaikan', g: G.seru },
  terverifikasi: { nama: 'Terverifikasi', fase: 'proses', g: G.proses },
  ditugaskan: { nama: 'Ditugaskan', fase: 'proses', g: G.proses },
  ditangani: { nama: 'Ditangani', fase: 'proses', g: G.proses },
  selesai: { nama: 'Selesai', fase: 'selesai', g: G.cek },
};
export const FASE = [
  { id: 'menunggu', nama: 'Menunggu verifikasi', status: 'menunggu_verifikasi', g: G.jam },
  { id: 'perbaikan', nama: 'Perlu perbaikan', status: 'perlu_perbaikan', g: G.seru },
  { id: 'proses', nama: 'Diproses', status: 'terverifikasi,ditugaskan,ditangani', g: G.proses },
  { id: 'selesai', nama: 'Selesai', status: 'selesai', g: G.cek },
];
export const glif = (g) => mentah(`<svg class="glif" viewBox="0 0 12 12" aria-hidden="true">${g}</svg>`);
export const lencana = (s) => h`<span class="lencana f-${STATUS[s].fase}"><i>${glif(STATUS[s].g)}</i>${STATUS[s].nama}</span>`;

/* ---------- kedalaman ---------- */
export const acuanTubuh = (cm) => cm <= 10 ? 'semata kaki atau lebih rendah' : cm <= 35 ? 'kira-kira setinggi betis' : cm <= 55 ? 'kira-kira setinggi lutut'
  : cm <= 85 ? 'kira-kira setinggi paha' : cm <= 110 ? 'kira-kira setinggi pinggang' : 'di atas pinggang';
// Papan duga air (peilschaal): skala 0-120 cm, pola balok bergantian tiap 5 cm.
export function papanDuga(cm, { tinggi = 168, kelas = '' } = {}) {
  const MAKS = 120, y = (v) => 120 - v, balok = [];
  for (let v = 0; v < MAKS; v += 5) balok.push(`<rect x="${(v / 5) % 2 ? 13 : 4}" y="${y(v + 5)}" width="9" height="5" fill="#0b1f45"/>`);
  const angka = [20, 40, 60, 80, 100].map((v) => `<text x="31" y="${y(v) + 2.500}">${v}</text><path d="M22 ${y(v)}h6" stroke="#8fa9d6" stroke-width=".7"/>`).join('');
  const muka = y(Math.min(cm, MAKS));
  return mentah(`<svg class="duga ${kelas}" viewBox="0 -4 52 128" height="${tinggi}" role="img" aria-label="Papan duga air: ${Number(cm)} cm">
    <rect x="4" y="0" width="18" height="120" fill="#f4f7ff"/>${balok.join('')}
    <g class="duga-angka">${angka}</g>
    <g class="duga-air" style="transform:translateY(${muka}px)"><rect x="0" y="0" width="52" height="124" /><path d="M0 0h52"/></g></svg>`);
}
export function aturDuga(el, cm) {
  const svg = $('.duga', el); if (!svg) return;
  $('.duga-air', svg).style.transform = `translateY(${120 - Math.min(Math.max(cm || 0, 0), 120)}px)`;
  svg.setAttribute('aria-label', `Papan duga air: ${cm || 0} cm`);
}

/* ---------- antarmuka umum ---------- */
let waktuToast;
export function toast(pesan, jenis = '') {
  const t = $('#toast');
  t.textContent = pesan; t.className = `tampil ${jenis}`;
  clearTimeout(waktuToast); waktuToast = setTimeout(() => { t.className = ''; }, jenis === 'galat' ? 7000 : 4500);
}
// Kirim formulir: kunci tombol, tampilkan galat di bidang yang tepat.
export function pasangForm(form, kirim) {
  form.noValidate = true;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    $$('.galat-bidang', form).forEach((x) => x.remove());
    $$('[aria-invalid]', form).forEach((x) => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
    const tombol = e.submitter || $('button[type=submit]', form), teks = tombol?.textContent;
    if (tombol) { tombol.disabled = true; tombol.textContent = 'Menyimpan...'; }
    try { await kirim(new FormData(form), e.submitter); }
    catch (x) { tampilGalat(form, x); }
    finally { if (tombol?.isConnected) { tombol.disabled = false; tombol.textContent = teks; } }
  });
}
export function tampilGalat(form, x) {
  if (!(x instanceof GalatApi)) console.error(x);
  const bidang = x.bidang && ($(`[data-bidang="${x.bidang}"]`, form) || $(`[name="${x.bidang}"]`, form)?.closest('.bidang'));
  const p = document.createElement('p');
  p.className = 'galat-bidang'; p.id = `g-${x.bidang || 'form'}`; p.setAttribute('role', 'alert'); p.textContent = x.message;
  if (bidang) {
    bidang.append(p);
    const inp = $('input:not([type=range]),textarea,select', bidang);
    if (inp) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', p.id); inp.focus({ preventScroll: true }); }
    bidang.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else { ($('.aksi', form) || form).before(p); }
}
// Kecilkan foto sebelum diunggah (sisi terpanjang 1600 px, JPG).
export async function kecilkanFoto(file) {
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const s = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch { throw new GalatApi('Foto tidak bisa dibuka. Pakai berkas JPG, PNG, atau WebP.', 400, 'foto'); }
}
export const simpanLokal = { baca(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, tulis(k, v) { try { localStorage.setItem(k, v); } catch { /* mode privat */ } } };
