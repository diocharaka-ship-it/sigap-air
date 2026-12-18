import { $, $$, api, app, h, isi, peran, toast, NAMA_PERAN, mentah } from './inti.js';
import * as hal from './halaman.js';
import { aturPendengar, bukaDetail, tutupDetail, idTerbuka } from './detail.js';

const IK = {
  dashboard: '<path d="M4 13h6V4H4zm10 7h6V4h-6zM4 20h6v-4H4z"/>', peta: '<path d="m9 4-5 2v14l5-2 6 2 5-2V4l-5 2zM9 4v14M15 6v14"/>',
  laporan: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>', verifikasi: '<path d="M20 11.500V12a8 8 0 1 1-4.700-7.300M20 5.500l-8.500 8.500L9 11.500"/>',
  notifikasi: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 21h4"/>', pengaturan: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const ikon = (n) => mentah(`<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true">${IK[n]}</svg>`);
const menu = () => [
  ['dashboard', 'Dashboard', 'Dasbor'], ['peta', 'Peta Genangan', 'Peta'], ['laporan', 'Laporan'],
  ...(peran('administrator') ? [['verifikasi', 'Verifikasi']] : peran('petugas') ? [['verifikasi', 'Tugas saya', 'Tugas']] : []),
  ...(app.pengguna ? [['notifikasi', 'Notifikasi', 'Notif']] : []), ['pengaturan', 'Pengaturan', 'Atur'],
];
const RUTE = { dashboard: hal.dashboard, peta: hal.petaGenangan, laporan: hal.daftarLaporan, verifikasi: hal.antrean, lapor: hal.lapor, notifikasi: hal.notifikasi, pengaturan: hal.pengaturan, masuk: hal.masuk, daftar: hal.masuk };
const PERLU = { verifikasi: ['administrator', 'petugas'], lapor: ['masyarakat'], notifikasi: [] };
const JUDUL = { dashboard: 'Dashboard', peta: 'Peta Genangan', laporan: 'Laporan', verifikasi: 'Verifikasi', lapor: 'Laporkan genangan', notifikasi: 'Notifikasi', pengaturan: 'Pengaturan', masuk: 'Masuk', daftar: 'Buat akun' };
let kini = null, rute = '', tujuan = '#/dashboard', urutan = 0;

function gambarBilah() {
  const u = app.pengguna;
  isi($('#bilah'), h`<a class="merek" href="#/dashboard">SIGAP <span>AIR</span></a>
    <nav aria-label="Menu utama">${menu().map(([k, n, p]) => h`<a href="#/${k}" ${rute === k || (k === 'laporan' && rute === 'lapor') ? mentah('aria-current="page"') : ''}>${ikon(k)}<span class="panjang">${n}</span><span class="pendek" aria-hidden="true">${p || n}</span>${k === 'notifikasi' ? h`<b class="jumlah" ${app.belumDibaca ? '' : 'hidden'}>${app.belumDibaca}</b>` : ''}</a>`)}</nav>
    <div class="akun">${u ? h`<p>${u.nama}<small>${NAMA_PERAN[u.peran]}</small></p><button class="tautan" id="keluar">Keluar</button>` : h`<a class="tombol" href="#/masuk">Masuk</a>`}</div>`);
  if (u) $('#keluar').onclick = async () => {
    try { await api('/keluar', { method: 'POST', body: {} }); } catch (e) { return toast(e.message, 'galat'); }
    app.pengguna = null; app.belumDibaca = 0; notifTerakhir = null; tutupDetail(true);
    if (location.hash === '#/dashboard') arahkan(); else location.hash = '#/dashboard';
  };
}
function setelahMasuk() {
  notifTerakhir = null; segarkanLencana();
  const t = tujuan === '#/dashboard' && peran('petugas') ? '#/verifikasi' : tujuan; tujuan = '#/dashboard';
  if (location.hash === t) arahkan(); else location.hash = t;
}

async function arahkan() {
  const [, nama = 'dashboard', arg] = (location.hash || '#/dashboard').split('/');
  const tuju = RUTE[nama] ? nama : 'dashboard', k = ++urutan, id = /^\d+$/.test(arg || '') ? Number(arg) : null;
  if (PERLU[tuju] && !app.pengguna) { tujuan = location.hash; return location.replace('#/masuk'); }
  if (app.pengguna && ['masuk', 'daftar'].includes(tuju)) return location.replace('#/dashboard');
  if (PERLU[tuju]?.length && !peran(...PERLU[tuju])) { toast('Peran akun Anda tidak memiliki akses ke halaman ini.', 'galat'); return location.replace('#/dashboard'); }
  tutupDetail(true); kini?.hapus(); kini = null; rute = tuju;
  document.body.dataset.hal = tuju;
  document.title = `${tuju === 'verifikasi' && peran('petugas') ? 'Tugas saya' : JUDUL[tuju]} | SIGAP AIR`;
  gambarBilah();
  const wadah = document.createElement('div'); wadah.className = 'wadah'; $('#isi').replaceChildren(wadah);
  try {
    const p = await RUTE[tuju](wadah, id, { gambarBilah, segarkanLencana, setelahMasuk, tujuan, baru: tuju === 'daftar' });
    if (k !== urutan) return p?.hapus();
    kini = p; $('#isi').scrollTop = 0;
  } catch (e) {
    if (k !== urutan) return;
    console.error(e);
    isi(wadah, h`<div class="halaman sempit"><h1>Halaman tidak bisa dimuat</h1><p>${e.message}</p><p><button class="tombol" id="ulang">Muat ulang</button></p></div>`);
    $('#ulang').onclick = arahkan;
  }
}

/* ---------- notifikasi berkala ---------- */
let notifTerakhir = null;
async function segarkanLencana() {
  if (!app.pengguna) return;
  try {
    const d = await api('/notifikasi'), baru = d.daftar[0]?.id ?? 0;
    app.belumDibaca = d.belum_dibaca;
    const b = $('.jumlah'); if (b) { b.textContent = d.belum_dibaca; b.hidden = !d.belum_dibaca; }
    if (notifTerakhir != null && baru > notifTerakhir) {
      toast(d.daftar[0].judul);
      kini?.muat?.().catch(() => {});
      const t = idTerbuka();
      if (t && d.daftar.some((n) => n.id > notifTerakhir && n.laporan_id === t) && !$('#detail form.tindakan :is(textarea,input):focus')) bukaDetail(t, { fokus: false });
    }
    notifTerakhir = baru;
  } catch (e) {
    if (e.status === 401) { app.pengguna = null; toast('Sesi berakhir. Masuk lagi untuk melanjutkan.', 'galat'); arahkan(); }
  }
}

aturPendengar({
  tutup: () => kini?.pilih?.(null),
  buka: (id) => kini?.pilih?.(id),
  ubah: () => Promise.all([kini?.muat?.(), segarkanLencana()]),
});
window.addEventListener('hashchange', arahkan);
window.addEventListener('unhandledrejection', (e) => { if (e.reason?.message) toast(e.reason.message, 'galat'); });

try {
  [app.pengguna, app.info] = await Promise.all([api('/saya'), api('/info')]);
  await segarkanLencana();
} catch (e) { toast(e.message, 'galat'); }
setInterval(() => { if (!document.hidden) segarkanLencana(); }, 15000);
arahkan();
