import { $, $$, api, kueri, h, isi, app, peran, waktu, lencana, STATUS, FASE, glif, papanDuga, aturDuga, acuanTubuh, pasangForm, tampilGalat, toast, kecilkanFoto, NAMA_PERAN, hariIso, mundur, tglPendek, durasi, keInputWaktu, dariInputWaktu, GalatApi, mentah, simpanLokal } from './inti.js';
import { buatPeta, pesanTanpaUbin, batas, DASAR, dasarPilihan } from './peta.js';
import { bukaDetail, idTerbuka } from './detail.js';

const saring = { periode: '30', dari: '', sampai: '', kecamatan: '', cari: '', fase: new Set(), milik: false };
const PERIODE = [['1', 'Hari ini'], ['7', '7 hari terakhir'], ['30', '30 hari terakhir'], ['semua', 'Semua waktu'], ['rentang', 'Pilih tanggal']];
const rentang = () => saring.periode === 'semua' ? {} : saring.periode === 'rentang' ? { dari: saring.dari, sampai: saring.sampai } : { dari: mundur(Number(saring.periode) - 1), sampai: hariIso() };
const pilihanPeriode = () => h`<label class="saring"><span>Waktu</span><select name="periode">${PERIODE.map(([v, n]) => h`<option value="${v}" ${saring.periode === v ? 'selected' : ''}>${n}</option>`)}</select></label>
  <span class="rentang" ${saring.periode === 'rentang' ? '' : 'hidden'}><label class="saring"><span>Dari</span><input type="date" name="dari" value="${saring.dari}" max="${hariIso()}"></label><label class="saring"><span>Sampai</span><input type="date" name="sampai" value="${saring.sampai}" max="${hariIso()}"></label></span>`;
const pilihanKecamatan = async () => h`<label class="saring"><span>Kecamatan</span><select name="kecamatan"><option value="">Semua</option>${(await batas('kecamatan')).features.map((f) => h`<option ${saring.kecamatan === f.properties.nama ? 'selected' : ''}>${f.properties.nama}</option>`)}</select></label>`;
const pilihanFase = () => h`<div class="fase" role="group" aria-label="Filter status">${FASE.filter((f) => f.id !== 'perbaikan' || peran('administrator', 'masyarakat')).map((f) => h`<button type="button" class="cip f-${f.id}" data-fase="${f.id}" aria-pressed="${String(saring.fase.has(f.id))}"><i>${glif(f.g)}</i>${f.nama}<b data-n></b></button>`)}</div>`;

function pasangSaring(el, ubah) {
  el.addEventListener('change', (e) => {
    const n = e.target.name; if (!['periode', 'dari', 'sampai', 'kecamatan'].includes(n)) return;
    saring[n] = e.target.value;
    if (n === 'periode') { if (saring.periode === 'rentang' && !saring.dari) { saring.dari = mundur(6); saring.sampai = hariIso(); $('[name=dari]', el).value = saring.dari; $('[name=sampai]', el).value = saring.sampai; } $('.rentang', el).hidden = saring.periode !== 'rentang'; }
    ubah();
  });
  let t;
  $('[name=cari]', el)?.addEventListener('input', (e) => { saring.cari = e.target.value; clearTimeout(t); t = setTimeout(ubah, 250); });
  $$('[data-fase]', el).forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.fase; saring.fase.has(f) ? saring.fase.delete(f) : saring.fase.add(f);
    b.setAttribute('aria-pressed', String(saring.fase.has(f))); ubah();
  }));
}
// Ambil semua status sekali, hitung per fase, lalu saring di peramban supaya angka di tombol tetap lengkap.
async function ambil(tambahan = {}) {
  const fc = await api('/laporan' + kueri({ ...rentang(), kecamatan: saring.kecamatan, cari: saring.cari, ...tambahan }));
  const n = {}; for (const f of fc.features) { const k = STATUS[f.properties.status].fase; n[k] = (n[k] || 0) + 1; }
  return { semua: fc.features, n, tampil: saring.fase.size ? fc.features.filter((f) => saring.fase.has(STATUS[f.properties.status].fase)) : fc.features };
}
const tulisHitung = (el, n) => $$('[data-fase]', el).forEach((b) => { $('[data-n]', b).textContent = n[b.dataset.fase] || 0; });
// Abaikan jawaban lama bila filter sudah berubah lagi.
const terakhir = () => { let i = 0; return async (janji) => { const k = ++i, r = await janji; return k === i ? r : null; }; };

const tombolLapor = () => peran('administrator', 'petugas') ? '' : h`<a class="tombol utama" href="#/lapor">Laporkan genangan</a>`;

/* ================= DASHBOARD ================= */
export async function dashboard(el) {
  isi(el, h`<div class="halaman dash">
    <div class="kepala"><h1>Dashboard</h1><div class="baris-saring">${pilihanPeriode()}${await pilihanKecamatan()}</div>${tombolLapor()}</div>
    <dl class="angka" id="angka"></dl>
    <div class="dash-kisi">
      <div><section class="kotak peta-kotak" aria-label="Peta sebaran genangan"><div class="peta" id="peta"></div>${pesanTanpaUbin}<div class="legenda" id="legenda"></div></section>
        <section class="kotak"><h2>Laporan per hari</h2><div id="g-hari" class="g-hari"></div></section></div>
      <div><section class="kotak"><h2>Status laporan</h2><div id="g-status"></div></section>
        <section class="kotak"><h2>Kecamatan dengan laporan terbanyak</h2><div id="g-kec"></div></section></div>
    </div></div>`);
  const p = await buatPeta($('#peta', el), { kontrol: false, sebaran: true, roda: false }), satu = terakhir();
  async function muat() {
    const f = { ...rentang(), kecamatan: saring.kecamatan };
    const r = await satu(Promise.all([api('/statistik' + kueri(f)), api('/laporan' + kueri(f))])); if (!r) return;
    const [s, fc] = r, a = s.ringkas;
    isi($('#angka', el), h`
      <div><dt>Total laporan</dt><dd>${a.total}</dd></div>
      <div class="f-menunggu"><dt>Menunggu verifikasi</dt><dd>${a.menunggu}</dd></div>
      <div class="f-proses"><dt>Sedang diproses</dt><dd>${a.diproses}</dd></div>
      <div class="f-selesai"><dt>Selesai</dt><dd>${a.selesai}</dd></div>
      <div class="kecil"><dt>Rata-rata waktu verifikasi</dt><dd>${durasi(a.menit_verifikasi)}</dd></div>
      <div class="kecil"><dt>Rata-rata sampai selesai</dt><dd>${durasi(a.menit_selesai)}</dd></div>`);
    const kls = p.isiTitik(fc.features, (id) => bukaDetail(id));
    isi($('#legenda', el), fc.features.length ? h`<span>Laporan per kecamatan</span>${kls.map((k) => h`<span class="kls"><i style="background:${k.warna}"></i>${k.dari === k.sampai ? k.dari : `${k.dari}\u2013${k.sampai}`}</span>`)}` : h`<span>Tidak ada laporan pada rentang ini</span>`);
    const maks = Math.max(1, ...s.status.map((x) => x.n));
    isi($('#g-status', el), batang(s.status.filter((x) => x.status !== 'perlu_perbaikan' || x.n || peran('administrator')).map((x) => ({ nama: STATUS[x.status].nama, n: x.n, fase: STATUS[x.status].fase, g: STATUS[x.status].g })), maks));
    const top = s.kecamatan.slice(0, 10);
    isi($('#g-kec', el), top.length ? h`${batang(top.map((x) => ({ nama: x.nama, n: x.n, tip: `${x.nama}: ${x.n} laporan, ${x.aktif} belum selesai, terdalam ${x.terdalam} cm` })), Math.max(...top.map((x) => x.n)))}` : h`<p class="kosong">Belum ada laporan pada rentang ini.</p>`);
    harian($('#g-hari', el), s.harian);
    p.pilih(idTerbuka(), false);
  }
  pasangSaring(el, muat);
  await muat();
  return { muat, pilih: (id) => p.pilih(id, false), hapus: () => p.hapus() };
}
const batang = (d, maks) => h`<ul class="batang">${d.map((x) => h`<li class="${x.fase ? `f-${x.fase}` : ''}" title="${x.tip || `${x.nama}: ${x.n} laporan`}"><span>${x.g ? h`<i>${glif(x.g)}</i>` : ''}${x.nama}</span><span class="jalur"><span style="width:${(x.n / maks) * 100}%"></span></span><b>${x.n}</b></li>`)}</ul>`;

function harian(el, data) {
  if (!data.length) return isi(el, h`<p class="kosong">Belum ada laporan pada rentang ini.</p>`);
  const r = rentang(), awal = r.dari || data[0].tanggal, akhir = r.sampai || hariIso(), peta = Object.fromEntries(data.map((d) => [d.tanggal, d.n]));
  let deret = [];
  for (let t = Date.parse(awal); t <= Date.parse(akhir) && deret.length < 400; t += 864e5) { const k = new Date(t).toISOString().slice(0, 10); deret.push([k, peta[k] || 0]); }
  if (deret.length > 92) deret = deret.slice(-92);
  const maks = Math.max(...deret.map((d) => d[1]), 1), langkah = Math.max(1, Math.ceil(maks / 4)), atas = Math.ceil(maks / langkah) * langkah, tiap = Math.max(1, Math.ceil(deret.length / 6));
  isi(el, h`<div class="kolom" role="img" aria-label="Jumlah laporan per hari, tertinggi ${maks}">
    ${Array.from({ length: atas / langkah + 1 }, (_, i) => h`<span class="garis" style="bottom:${(i * langkah / atas) * 100}%"><em>${i * langkah}</em></span>`)}
    <div class="kolom-isi">${deret.map(([t, n], i) => h`<span class="kol" data-tip="${tglPendek(t)}: ${n} laporan" data-i="${i}"><span style="height:${(n / atas) * 100}%"></span>${(deret.length - 1 - i) % tiap === 0 ? h`<em>${tglPendek(t)}</em>` : ''}</span>`)}</div><output class="tip-kolom" hidden></output></div>
    <details class="tabel-data"><summary>Lihat angka</summary><table><thead><tr><th>Tanggal</th><th>Laporan</th></tr></thead><tbody>${deret.filter((d) => d[1]).reverse().map(([t, n]) => h`<tr><td>${tglPendek(t)}</td><td>${n}</td></tr>`)}</tbody></table></details>`);
  const tip = $('.tip-kolom', el), wadah = $('.kolom', el);
  wadah.addEventListener('pointermove', (e) => {
    const k = e.target.closest('.kol'); tip.hidden = !k; if (!k) return;
    tip.textContent = k.dataset.tip;
    const x = k.getBoundingClientRect(), w = wadah.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(x.left + x.width / 2 - w.left, 60), w.width - 60)}px`;
  });
  wadah.addEventListener('pointerleave', () => { tip.hidden = true; });
}

/* ================= PETA ================= */
export async function petaGenangan(el, id) {
  isi(el, h`<div class="halaman peta-penuh"><h1 class="sr">Peta Genangan</h1>
    <div class="panel-saring"><label class="cari"><span class="sr">Cari laporan</span><input type="search" name="cari" placeholder="Cari jalan, kelurahan, atau kode" value="${saring.cari}"></label>
      <button type="button" class="buka-saring" aria-expanded="false">Filter</button>
      <div class="isi-saring">${pilihanFase()}<div class="baris-saring">${pilihanPeriode()}${await pilihanKecamatan()}</div></div><p class="hasil" id="hasil" role="status"></p></div>
    <div class="peta" id="peta"></div>${pesanTanpaUbin}
    <p class="kunci">Angka di titik = kedalaman (cm)</p>
    ${peran('administrator', 'petugas') ? '' : h`<a class="tombol utama lapor-apung" href="#/lapor">Laporkan genangan</a>`}</div>`);
  const tb = $('.buka-saring', el); tb.onclick = () => { const b = $('.panel-saring', el).classList.toggle('buka'); tb.setAttribute('aria-expanded', String(b)); };
  const p = await buatPeta($('#peta', el), { kiri: 380 }), satu = terakhir();
  async function muat() {
    const r = await satu(ambil()); if (!r) return;
    tulisHitung(el, r.n);
    p.isiTitik(r.tampil, (i) => bukaDetail(i));
    $('#hasil', el).textContent = r.tampil.length ? `${r.tampil.length} laporan di peta` : 'Tidak ada laporan yang cocok. Ubah filter atau rentang waktu.';
    if (idTerbuka()) p.pilih(idTerbuka(), false);
  }
  pasangSaring(el, muat);
  await muat();
  if (id) bukaDetail(id).then(async () => {
    const d = await api(`/laporan/${id}`).catch(() => null);
    if (d) { p.pilih(id); p.peta.setView([d.lat, d.lng], 15); }
  });
  return { muat, pilih: (i) => p.pilih(i), hapus: () => p.hapus() };
}

/* ================= DAFTAR LAPORAN ================= */
const barisLaporan = (p) => h`<tr data-id="${p.id}"><td><button class="tautan" data-buka="${p.id}">${p.alamat}</button><small>Kel. ${p.kelurahan}, Kec. ${p.kecamatan}</small></td>
  <td class="kanan"><b>${p.kedalaman_cm}</b> cm</td><td>${lencana(p.status)}</td><td>${waktu(p.waktu_kejadian)}</td><td class="kode">${p.kode}</td></tr>`;
export async function daftarLaporan(el) {
  isi(el, h`<div class="halaman"><div class="kepala"><h1>Laporan</h1>${tombolLapor()}</div>
    <div class="alat"><label class="cari"><span class="sr">Cari laporan</span><input type="search" name="cari" placeholder="Cari jalan, kelurahan, atau kode" value="${saring.cari}"></label>
      <div class="baris-saring">${pilihanPeriode()}${await pilihanKecamatan()}</div>${pilihanFase()}
      ${peran('masyarakat') ? h`<label class="centang"><input type="checkbox" id="milik" ${saring.milik ? 'checked' : ''}> Hanya laporan saya</label>` : ''}
      ${peran('administrator') ? h`<span class="ekspor">Unduh hasil filter: <a data-eks="geojson" href="#">GeoJSON</a> <a data-eks="csv" href="#">CSV</a></span>` : ''}</div>
    <div class="kotak rapat"><table class="tabel"><thead><tr><th>Lokasi</th><th class="kanan">Kedalaman</th><th>Status</th><th>Waktu</th><th>Kode</th></tr></thead><tbody id="baris"></tbody></table></div></div>`);
  const satu = terakhir();
  async function muat() {
    const r = await satu(ambil({ milik: saring.milik && peran('masyarakat') ? 'saya' : '' })); if (!r) return;
    tulisHitung(el, r.n);
    isi($('#baris', el), r.tampil.length ? r.tampil.map((f) => barisLaporan(f.properties)).join('') : h`<tr><td colspan="5" class="kosong">${saring.milik ? 'Anda belum punya laporan pada filter ini.' : 'Tidak ada laporan yang cocok. Ubah filter atau rentang waktu.'}</td></tr>`);
    $$('[data-eks]', el).forEach((a) => { a.href = `api/ekspor/${a.dataset.eks}` + kueri({ ...rentang(), kecamatan: saring.kecamatan, cari: saring.cari, status: FASE.filter((f) => saring.fase.has(f.id)).map((f) => f.status).join(',') }); });
    tandai();
  }
  const tandai = () => $$('#baris tr', el).forEach((t) => t.classList.toggle('aktif', t.dataset.id === String(idTerbuka())));
  $('#baris', el).addEventListener('click', (e) => { const t = e.target.closest('tr[data-id]'); if (t) bukaDetail(Number(t.dataset.id)); });
  $('#milik', el)?.addEventListener('change', (e) => { saring.milik = e.target.checked; muat(); });
  pasangSaring(el, muat);
  await muat();
  return { muat, pilih: tandai, hapus() {} };
}

/* ================= VERIFIKASI (admin) & TUGAS (petugas) ================= */
export async function antrean(el) {
  const admin = peran('administrator');
  const bagian = admin
    ? [['menunggu_verifikasi', 'Perlu diverifikasi', 'Semua laporan sudah diverifikasi.'], ['terverifikasi', 'Belum ada petugas', 'Semua laporan valid sudah ditugaskan.'], ['ditugaskan,ditangani', 'Sedang ditangani petugas', 'Tidak ada penanganan berjalan.'], ['perlu_perbaikan', 'Menunggu perbaikan pelapor', 'Tidak ada.']]
    : [['ditugaskan', 'Tugas baru', 'Tidak ada tugas baru.'], ['ditangani', 'Sedang Anda tangani', 'Belum ada penanganan berjalan.'], ['selesai', 'Selesai', 'Belum ada tugas yang selesai.']];
  isi(el, h`<div class="halaman belah"><div class="antrean"><h1>${admin ? 'Verifikasi' : 'Tugas saya'}</h1><div id="antre"></div></div><div class="belah-peta"><div class="peta" id="peta"></div>${pesanTanpaUbin}</div></div>`);
  // Peta disembunyikan di layar HP; dibuat hanya saat wadahnya benar-benar tampil.
  const wadahPeta = $('#peta', el), satu = terakhir();
  let p = null, membuat = null, titik = [], usai = false;
  const siapkanPeta = () => (membuat ??= buatPeta(wadahPeta).then((x) => { if (usai) return x.hapus(); p = x; gambarTitik(); }));
  const gambarTitik = () => { p?.isiTitik(titik, (i) => bukaDetail(i)); if (idTerbuka()) p?.pilih(idTerbuka(), false); };
  const amati = new ResizeObserver(() => { if (wadahPeta.offsetWidth) siapkanPeta(); });
  amati.observe(wadahPeta);
  async function muat() {
    const fc = await satu(api('/laporan' + (admin ? '' : '?tugas=saya'))); if (!fc) return;
    const semua = fc.features;
    isi($('#antre', el), bagian.map(([st, judul, kosong]) => {
      const d = semua.filter((f) => st.split(',').includes(f.properties.status));
      if (st === 'menunggu_verifikasi') d.reverse(); // yang paling lama menunggu di atas
      const isiBagian = d.length ? h`<ul>${d.slice(0, st === 'selesai' ? 10 : 100).map(({ properties: x }) => h`<li><button data-buka="${x.id}">${papanMini(x.kedalaman_cm)}<span><b>${x.alamat}</b><small>${x.kecamatan}, ${x.kedalaman_cm} cm</small><small>${waktu(x.waktu_kejadian)}${x.petugas ? `, ${x.petugas}` : ''}</small></span></button></li>`)}</ul>` : h`<p class="kosong">${kosong}</p>`;
      return h`<section><h2>${judul} <span class="n">${d.length}</span></h2>${isiBagian}</section>`;
    }).join(''));
    titik = semua.filter((f) => f.properties.status !== 'selesai'); gambarTitik();
    tandai();
  }
  const tandai = () => { $$('[data-buka]', el).forEach((b) => b.setAttribute('aria-current', String(b.dataset.buka === String(idTerbuka())))); };
  $('#antre', el).addEventListener('click', (e) => { const b = e.target.closest('[data-buka]'); if (b) bukaDetail(Number(b.dataset.buka)); });
  await muat();
  return { muat, pilih: (i) => { tandai(); p?.pilih(i); }, hapus: () => { usai = true; amati.disconnect(); p?.hapus(); } };
}
const papanMini = (cm) => h`<span class="mini" aria-hidden="true"><span style="height:${Math.min(100, (cm / 120) * 100)}%"></span></span>`;

/* ================= FORM LAPOR ================= */
export async function lapor(el, id) {
  let lama = null;
  if (id) {
    lama = await api(`/laporan/${id}`);
    if (!lama.milik_saya || lama.status !== 'perlu_perbaikan') throw new GalatApi('Laporan ini sedang tidak menunggu perbaikan.', 409);
  }
  const catatan = lama && [...lama.riwayat].reverse().find((r) => r.status === 'perlu_perbaikan')?.catatan, cm0 = lama?.kedalaman_cm ?? 30;
  isi(el, h`<div class="halaman form-lapor"><div class="kepala"><h1>${lama ? `Lengkapi laporan ${lama.kode}` : 'Laporkan genangan'}</h1></div>
   ${catatan ? h`<p class="pesan">Permintaan administrator: ${catatan}</p>` : ''}
   <form id="form" class="lapor-kisi">
    <div class="bidang lokasi" data-bidang="lokasi"><span class="label">Titik lokasi</span><p class="bantu">Ketuk peta, atau geser penanda ke titik genangan.</p>
      <div class="peta-bungkus"><div class="peta" id="peta"></div>${pesanTanpaUbin}</div>
      <div class="baris-lokasi"><button type="button" class="tombol" id="gps">Pakai lokasi saya</button><p id="wilayah" role="status">Titik belum dipilih</p></div><div id="dekat"></div></div>
    <div class="lapor-isi">
      <div class="bidang" data-bidang="foto"><label for="foto">Foto genangan</label><label class="jatuh" for="foto" id="jatuh">${lama?.foto ? h`<img src="uploads/${lama.foto}" alt="Foto sekarang">` : h`<span>Pilih atau ambil foto<small>JPG, PNG, atau WebP</small></span>`}</label>
        <input id="foto" type="file" accept="image/jpeg,image/png,image/webp" class="sr"><div id="exif"></div></div>
      <div class="bidang" data-bidang="alamat"><label for="alamat">Alamat atau patokan</label><input id="alamat" name="alamat" maxlength="200" autocomplete="off" placeholder="Contoh: Jl. Raya Menganti, depan minimarket" value="${lama?.alamat}"></div>
      <div class="bidang ukur" data-bidang="kedalaman_cm">${papanDuga(cm0, { tinggi: 190 })}<div><label for="cm">Kedalaman</label><div class="ukur-angka"><input id="cm" name="kedalaman_cm" type="number" inputmode="numeric" min="1" max="300" step="1" value="${cm0}"><span>cm</span></div>
        <input type="range" id="geser" min="1" max="120" value="${cm0}" aria-label="Geser untuk mengatur kedalaman"><p class="bantu" id="tubuh">${acuanTubuh(cm0)}</p></div></div>
      <div class="bidang" data-bidang="deskripsi"><label for="deskripsi">Deskripsi</label><textarea id="deskripsi" name="deskripsi" rows="3" maxlength="1000" placeholder="Contoh: genangan setelah hujan deras, motor sulit lewat">${lama?.deskripsi}</textarea></div>
      <div class="bidang" data-bidang="waktu_kejadian"><label for="waktu">Waktu kejadian (WIB)</label><input id="waktu" name="waktu_kejadian" type="datetime-local" value="${keInputWaktu(lama?.waktu_kejadian || new Date())}" max="${keInputWaktu(new Date())}"></div>
      <div class="aksi"><button class="tombol utama besar" type="submit">${lama ? 'Kirim ulang laporan' : 'Kirim laporan'}</button></div>
    </div></form></div>`);

  const form = $('#form', el), p = await buatPeta($('#peta', el), { namaWilayah: false }), satu = terakhir();
  let titik = null, tanda = null, foto = null;
  async function taruh(lat, lng, dekati) {
    titik = { lat, lng };
    $('[data-bidang=lokasi] .galat-bidang', el)?.remove();
    if (!tanda) {
      tanda = L.marker([lat, lng], { draggable: true, autoPan: true, alt: 'Titik genangan', icon: L.divIcon({ className: 'pin', iconSize: [30, 40], iconAnchor: [15, 38], html: '<svg viewBox="0 0 30 40"><path d="M15 39C8 29 2 22 2 14.500a13 13 0 0 1 26 0C28 22 22 29 15 39z" fill="#0062f5" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14.500" r="5" fill="#fff"/></svg>' }) }).addTo(p.peta);
      tanda.on('dragend', () => { const t = tanda.getLatLng(); taruh(t.lat, t.lng); });
    } else tanda.setLatLng([lat, lng]);
    if (dekati) p.peta.setView([lat, lng], 16);
    $('#wilayah', el).textContent = 'Memeriksa wilayah...';
    const r = await satu(api('/lokasi' + kueri({ lat: String(lat), lng: String(lng) })).catch((e) => ({ galat: e.message }))); if (!r) return;
    const w = $('#wilayah', el); w.className = r.di_surabaya ? 'benar' : 'salah';
    w.textContent = r.galat || (r.di_surabaya ? `Kel. ${r.kelurahan}, Kec. ${r.kecamatan}` : 'Titik di luar batas Kota Surabaya');
    const dekat = (r.dekat || []).filter((d) => d.id !== id);
    isi($('#dekat', el), dekat.length ? h`<p class="pesan">Sudah ada laporan aktif di sekitar titik ini: ${dekat.map((d, i) => h`${i ? ', ' : ''}<button type="button" class="tautan" data-buka="${d.id}">${d.alamat}</button> (${d.jarak_m} m)`)}. Cek dulu agar tidak ganda.</p>` : '');
  }
  $('#dekat', el).addEventListener('click', (e) => { const b = e.target.closest('[data-buka]'); if (b) bukaDetail(Number(b.dataset.buka)); });
  p.peta.on('click', (e) => taruh(e.latlng.lat, e.latlng.lng));
  if (lama) taruh(lama.lat, lama.lng, true);
  $('#gps', el).onclick = (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Mencari lokasi...';
    const selesai = () => { b.disabled = false; b.textContent = 'Pakai lokasi saya'; };
    if (!navigator.geolocation) { selesai(); return toast('Peramban ini tidak mendukung lokasi. Ketuk titik di peta.', 'galat'); }
    navigator.geolocation.getCurrentPosition((g) => { selesai(); taruh(g.coords.latitude, g.coords.longitude, true); },
      () => { selesai(); toast('Lokasi tidak bisa dibaca. Izinkan akses lokasi di peramban, atau ketuk titik di peta.', 'galat'); }, { enableHighAccuracy: true, timeout: 12000 });
  };
  const aturCm = (v) => { aturDuga(form, v); $('#tubuh', el).textContent = v > 0 ? acuanTubuh(v) : ''; };
  $('#cm', el).addEventListener('input', (e) => { const v = Number(e.target.value); $('#geser', el).value = v || 1; aturCm(v); });
  $('#geser', el).addEventListener('input', (e) => { $('#cm', el).value = e.target.value; aturCm(Number(e.target.value)); });
  let urlFoto;
  $('#foto', el).addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $('[data-bidang=foto] .galat-bidang', el)?.remove(); isi($('#exif', el), '');
    try {
      const gps = await exifr.gps(f).catch(() => null); // dibaca sebelum foto dikecilkan
      foto = await kecilkanFoto(f);
      URL.revokeObjectURL(urlFoto); urlFoto = URL.createObjectURL(foto);
      isi($('#jatuh', el), h`<img src="${urlFoto}" alt="Pratinjau foto">`);
      if (Number.isFinite(gps?.latitude) && Number.isFinite(gps?.longitude)) {
        if (!titik) { taruh(gps.latitude, gps.longitude, true); isi($('#exif', el), h`<p class="bantu">Titik peta diisi dari GPS foto. Geser bila kurang tepat.</p>`); }
        else { isi($('#exif', el), h`<p class="bantu">Foto ini punya data GPS. <button type="button" class="tautan">Pakai lokasi foto</button></p>`); $('#exif button', el).onclick = () => taruh(gps.latitude, gps.longitude, true); }
      }
    } catch (x) { foto = null; tampilGalat(form, x); }
  });
  pasangForm(form, async (d) => {
    if (!titik) throw new GalatApi('Tentukan titik lokasi di peta.', 400, 'lokasi');
    if (!foto && !lama?.foto) throw new GalatApi('Foto genangan wajib dilampirkan.', 400, 'foto');
    d.set('lat', titik.lat); d.set('lng', titik.lng);
    if (foto) d.set('foto', foto);
    if (!d.get('waktu_kejadian')) throw new GalatApi('Waktu kejadian wajib diisi.', 400, 'waktu_kejadian');
    d.set('waktu_kejadian', dariInputWaktu(d.get('waktu_kejadian')));
    const l = await api('/laporan' + (lama ? `/${id}` : ''), { method: lama ? 'PUT' : 'POST', body: d });
    toast(lama ? 'Laporan dikirim ulang untuk diverifikasi.' : `Laporan ${l.kode} terkirim. Anda akan diberi tahu setelah diverifikasi.`);
    Object.assign(saring, { periode: '30', kecamatan: '', cari: '' }); saring.fase.clear();
    location.hash = `#/peta/${l.id}`;
  });
  return { muat: null, hapus: () => { URL.revokeObjectURL(urlFoto); p.hapus(); } };
}

/* ================= NOTIFIKASI ================= */
export async function notifikasi(el, _id, { segarkanLencana }) {
  isi(el, h`<div class="halaman sempit"><div class="kepala"><h1>Notifikasi</h1><button class="tombol" id="baca">Tandai semua dibaca</button></div><ul class="notif" id="notif"></ul></div>`);
  async function muat() {
    const d = await api('/notifikasi');
    $('#baca', el).hidden = !d.belum_dibaca;
    isi($('#notif', el), d.daftar.length ? d.daftar.map((n) => h`<li><button data-id="${n.id}" data-lap="${n.laporan_id}" class="${n.dibaca ? '' : 'baru'}"><b>${n.judul}</b>${n.dibaca ? '' : h`<span class="sr">(belum dibaca)</span>`}<span>${n.isi}</span><time>${waktu(n.dibuat_pada)}</time></button></li>`).join('')
      : h`<li class="kosong">Belum ada notifikasi. Perubahan status laporan akan muncul di sini.</li>`);
  }
  $('#baca', el).onclick = async () => { await api('/notifikasi/baca', { method: 'POST', body: {} }); await muat(); segarkanLencana(); };
  $('#notif', el).addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    if (b.classList.contains('baru')) { b.classList.remove('baru'); await api('/notifikasi/baca', { method: 'POST', body: { id: Number(b.dataset.id) } }); segarkanLencana(); }
    if (b.dataset.lap) bukaDetail(Number(b.dataset.lap));
  });
  await muat();
  return { muat, hapus() {} };
}

/* ================= PENGATURAN ================= */
export async function pengaturan(el, _id, { gambarBilah }) {
  const u = app.pengguna;
  isi(el, h`<div class="halaman sempit atur"><div class="kepala"><h1>Pengaturan</h1></div>
    ${u ? h`<section class="kotak"><h2>Profil</h2><form id="profil"><div class="kisi2">
        <div class="bidang"><label for="p-nama">Nama</label><input id="p-nama" name="nama" autocomplete="name" value="${u.nama}"></div>
        <div class="bidang"><label for="p-telp">Nomor telepon (boleh kosong)</label><input id="p-telp" name="telepon" type="tel" autocomplete="tel" value="${u.telepon}"></div></div>
        <p class="bantu">${u.email}, ${NAMA_PERAN[u.peran].toLowerCase()}. Nomor telepon hanya terlihat oleh administrator dan petugas yang menangani laporan Anda.</p>
        <div class="aksi"><button class="tombol utama" type="submit">Simpan profil</button></div></form></section>
      <section class="kotak"><h2>Kata sandi</h2><form id="sandi"><input type="text" name="email" autocomplete="username" value="${u.email}" hidden><div class="kisi2">
        <div class="bidang"><label for="s-lama">Kata sandi saat ini</label><input id="s-lama" name="sandi_lama" type="password" autocomplete="current-password"></div>
        <div class="bidang"><label for="s-baru">Kata sandi baru (minimal 8 karakter)</label><input id="s-baru" name="sandi_baru" type="password" autocomplete="new-password"></div></div>
        <div class="aksi"><button class="tombol utama" type="submit">Ganti kata sandi</button></div></form></section>` : ''}
    <section class="kotak"><h2>Peta dasar</h2><fieldset class="pilah"><legend>Tampilan awal peta</legend>${Object.entries(DASAR).map(([k, d]) => h`<label><input type="radio" name="dasar" value="${k}" ${dasarPilihan() === k ? 'checked' : ''}><span>${d.nama}</span></label>`)}</fieldset></section>
    ${peran('administrator') ? h`<section class="kotak"><h2>Pengguna</h2><div class="rapat"><table class="tabel" id="pengguna"></table></div>
      <details class="tambah"><summary>Tambah pengguna</summary><form id="tambah"><div class="kisi2">
        <div class="bidang"><label for="t-nama">Nama</label><input id="t-nama" name="nama" autocomplete="off"></div>
        <div class="bidang"><label for="t-peran">Peran</label><select id="t-peran" name="peran"><option value="petugas">Petugas lapangan</option><option value="administrator">Administrator</option><option value="masyarakat">Masyarakat</option></select></div>
        <div class="bidang"><label for="t-email">Email</label><input id="t-email" name="email" type="email" autocomplete="off"></div>
        <div class="bidang"><label for="t-sandi">Kata sandi awal</label><input id="t-sandi" name="sandi" type="password" autocomplete="new-password"></div></div>
        <div class="aksi"><button class="tombol utama" type="submit">Tambah pengguna</button></div></form></details></section>` : ''}
    <section class="kotak tentang"><h2>Tentang SIGAP AIR</h2><p>Sistem Informasi Geospasial Pelaporan Genangan dan Banjir Kota Surabaya. Dikembangkan oleh Kelompok 5: Muhammad Gauss A.a, Tegar Rafa Madina, Charaka Farazona Hanandio, Hajid Rizqullah.</p>
      <p class="bantu">Database: ${app.info.database}. Batas wilayah dari OpenStreetMap (ODbL).</p></section></div>`);
  $$('[name=dasar]', el).forEach((r) => r.addEventListener('change', () => { simpanLokal.tulis('dasar', r.value); toast('Peta dasar disimpan.'); }));
  if (u) {
    pasangForm($('#profil', el), async (d) => { app.pengguna = await api('/saya', { method: 'PATCH', body: Object.fromEntries(d) }); gambarBilah(); toast('Profil disimpan.'); });
    pasangForm($('#sandi', el), async (d) => { await api('/saya/sandi', { method: 'POST', body: Object.fromEntries(d) }); $('#sandi', el).reset(); toast('Kata sandi diganti.'); });
  }
  if (peran('administrator')) {
    const muat = async () => isi($('#pengguna', el), h`<thead><tr><th>Nama</th><th>Peran</th><th class="kanan">Tugas aktif</th><th>Akun</th></tr></thead><tbody>${(await api('/pengguna')).map((p) => h`<tr><td>${p.nama}<small>${p.email}</small></td><td>${NAMA_PERAN[p.peran]}</td><td class="kanan">${p.peran === 'petugas' ? p.tugas_aktif : ''}</td>
      <td>${p.id === u.id ? 'Akun Anda' : h`<button class="tautan" data-u="${p.id}" data-aktif="${String(!p.aktif)}" aria-label="${p.aktif ? 'Nonaktifkan' : 'Aktifkan'} ${p.nama}">${p.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>`}</td></tr>`)}</tbody>`);
    $('#pengguna', el).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-u]'); if (!b) return;
      try { await api(`/pengguna/${b.dataset.u}`, { method: 'PATCH', body: { aktif: b.dataset.aktif === 'true' } }); toast(b.dataset.aktif === 'true' ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.'); await muat(); } catch (x) { toast(x.message, 'galat'); }
    });
    pasangForm($('#tambah', el), async (d) => { await api('/pengguna', { method: 'POST', body: Object.fromEntries(d) }); $('#tambah', el).reset(); toast('Pengguna ditambahkan.'); await muat(); });
    await muat();
  }
  return { muat: null, hapus() {} };
}

/* ================= MASUK / DAFTAR ================= */
export async function masuk(el, _id, { setelahMasuk, tujuan, baru = false }) {
  const demo = app.info.akun_demo;
  isi(el, h`<div class="gerbang"><div class="gerbang-isi"><a class="merek besar" href="#/dashboard">SIGAP <span>AIR</span></a>
    <h1>${baru ? 'Buat akun warga' : 'Masuk'}</h1>
    <form id="form">
      ${baru ? h`<div class="bidang"><label for="nama">Nama</label><input id="nama" name="nama" autocomplete="name"></div>` : ''}
      <div class="bidang"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username"></div>
      ${baru ? h`<div class="bidang"><label for="telepon">Nomor telepon (boleh kosong)</label><input id="telepon" name="telepon" type="tel" autocomplete="tel"></div>` : ''}
      <div class="bidang"><label for="sandi">Kata sandi${baru ? ' (minimal 8 karakter)' : ''}</label><input id="sandi" name="sandi" type="password" autocomplete="${baru ? 'new-password' : 'current-password'}"></div>
      <div class="aksi"><button class="tombol utama besar" type="submit">${baru ? 'Buat akun' : 'Masuk'}</button></div></form>
    <p>${baru ? h`Sudah punya akun? <a href="#/masuk">Masuk</a>` : h`Warga yang belum punya akun bisa <a href="#/daftar">membuat akun</a>.`}</p>
    ${!baru && demo.length ? h`<div class="demo"><p>Akun demo</p>${demo.map((a, i) => h`<button type="button" class="tombol" data-demo="${i}">${NAMA_PERAN[a.peran]}</button>`)}</div>` : ''}</div>
    <div class="gerbang-foto" role="img" aria-label="Pemandangan kota dan jembatan pada malam hari"></div></div>`);
  const form = $('#form', el);
  const kirim = async (o) => { app.pengguna = await api(baru ? '/daftar' : '/masuk', { method: 'POST', body: o }); setelahMasuk(tujuan); };
  pasangForm(form, (d) => kirim(Object.fromEntries(d)));
  $$('[data-demo]', el).forEach((b) => b.addEventListener('click', async () => { const { email, sandi } = demo[b.dataset.demo]; b.disabled = true; try { await kirim({ email, sandi }); } catch (x) { b.disabled = false; tampilGalat(form, x); } }));
  return { muat: null, hapus() {} };
}
