import { $, $$, api, h, isi, app, peran, waktu, lencana, STATUS, papanDuga, acuanTubuh, pasangForm, toast, kecilkanFoto, NAMA_PERAN, glif } from './inti.js';

const panel = $('#detail');
let terbuka = null, pemicu = null, saatTutup = () => {}, saatUbah = () => {}, saatBuka = () => {};
export const aturPendengar = (p) => { saatTutup = p.tutup; saatUbah = p.ubah; saatBuka = p.buka; };
export const idTerbuka = () => terbuka;

export function tutupDetail(diam = false) {
  if (panel.hidden) return;
  panel.hidden = true; document.body.classList.remove('ada-detail');
  terbuka = null;
  if (!diam) { saatTutup(); if (pemicu?.isConnected) pemicu.focus(); }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) tutupDetail(); });

export async function bukaDetail(id, { fokus = true } = {}) {
  if (panel.hidden) pemicu = document.activeElement;
  terbuka = id;
  panel.hidden = false; document.body.classList.add('ada-detail');
  saatBuka(id);
  if (!$(`[data-laporan="${id}"]`, panel)) isi(panel, h`<div class="detail-kepala"><h2>Detail laporan</h2></div><p class="kosong">Memuat laporan...</p>`);
  try {
    const [l, petugas] = await Promise.all([api(`/laporan/${id}`), peran('administrator') ? api('/pengguna') : []]);
    if (terbuka !== id) return;
    gambar(l, petugas.filter((p) => p.peran === 'petugas' && p.aktif));
    if (fokus) { panel.scrollTop = 0; $('h2', panel).focus({ preventScroll: true }); }
  } catch (e) {
    if (terbuka === id) { isi(panel, h`<div class="detail-kepala"><h2 tabindex="-1">Detail laporan</h2><button class="tutup" aria-label="Tutup">&times;</button></div><p class="kosong">${e.message}</p>`); $('.tutup', panel).onclick = () => tutupDetail(); }
  }
}

const bidangFoto = h`<div class="bidang" data-bidang="foto"><label for="d-foto">Foto kondisi (boleh kosong)</label><input id="d-foto" name="foto" type="file" accept="image/jpeg,image/png,image/webp"></div>`;
const pilihPetugas = (daftar, kini, kosong) => h`<div class="bidang"><label for="d-petugas">Petugas lapangan</label><select id="d-petugas" name="petugas_id">
  ${kosong ? h`<option value="">Tugaskan nanti</option>` : ''}${daftar.map((p) => h`<option value="${p.id}" ${p.id === kini ? 'selected' : ''}>${p.nama} (${p.tugas_aktif} tugas aktif)</option>`)}</select></div>`;

function aksi(l, petugas) {
  if (peran('administrator') && l.status === 'menunggu_verifikasi') return h`
    <form class="tindakan" data-aksi="verifikasi"><h3>Verifikasi laporan</h3>
      <fieldset class="pilah"><legend>Apakah laporan ini valid?</legend>
        <label><input type="radio" name="keputusan" value="valid" checked><span>Ya, valid</span></label>
        <label><input type="radio" name="keputusan" value="perbaikan"><span>Tidak, minta perbaikan</span></label></fieldset>
      <div data-untuk="valid">${pilihPetugas(petugas, null, true)}</div>
      <div class="bidang"><label for="d-cat" data-label>Catatan (boleh kosong)</label><textarea id="d-cat" name="catatan" rows="3" maxlength="500"></textarea></div>
      <div class="aksi"><button class="tombol utama" type="submit">Nyatakan valid</button></div></form>`;
  if (peran('administrator') && ['terverifikasi', 'ditugaskan'].includes(l.status)) return petugas.length ? h`
    <form class="tindakan" data-aksi="tugaskan"><h3>${l.status === 'ditugaskan' ? 'Alihkan tugas' : 'Tugaskan petugas'}</h3>
      ${pilihPetugas(petugas, l.petugas_id)}
      <div class="bidang"><label for="d-cat">Catatan untuk petugas (boleh kosong)</label><textarea id="d-cat" name="catatan" rows="2" maxlength="500"></textarea></div>
      <div class="aksi"><button class="tombol utama" type="submit">${l.status === 'ditugaskan' ? 'Alihkan tugas' : 'Tugaskan'}</button></div></form>`
    : h`<div class="tindakan"><h3>Tugaskan petugas</h3><p>Belum ada petugas aktif. Tambahkan lewat <a href="#/pengaturan">Pengaturan</a>.</p></div>`;
  if (peran('petugas') && l.tugas_saya && ['ditugaskan', 'ditangani'].includes(l.status)) return h`
    <form class="tindakan" data-aksi="penanganan"><h3>${l.status === 'ditugaskan' ? 'Cek kondisi di lokasi' : 'Perbarui penanganan'}</h3>
      <div class="bidang"><label for="d-cm">Kedalaman terukur sekarang (cm)</label><input id="d-cm" name="kedalaman_cm" type="number" inputmode="numeric" min="0" max="300" step="1"></div>
      <div class="bidang"><label for="d-cat">Catatan penanganan</label><textarea id="d-cat" name="catatan" rows="3" maxlength="500" required></textarea></div>
      ${bidangFoto}
      <div class="aksi">${l.status === 'ditugaskan' ? h`<button class="tombol utama" type="submit" value="ditangani">Mulai penanganan</button>`
        : h`<button class="tombol utama" type="submit" value="selesai">Tandai selesai</button><button class="tombol" type="submit" value="ditangani">Simpan perkembangan</button>`}</div></form>`;
  if (l.milik_saya && l.status === 'perlu_perbaikan') return h`
    <div class="tindakan"><h3>Laporan perlu dilengkapi</h3><p>${[...l.riwayat].reverse().find((r) => r.status === 'perlu_perbaikan')?.catatan}</p>
      <div class="aksi"><a class="tombol utama" href="#/lapor/${l.id}">Lengkapi laporan</a></div></div>`;
  return '';
}

function gambar(l, petugas) {
  const peta = `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}`;
  isi(panel, h`<div class="detail-kepala"><h2 tabindex="-1">Detail laporan <small>${l.kode}</small></h2><button class="tutup" aria-label="Tutup detail">&times;</button></div>
  <div class="detail-isi" data-laporan="${l.id}">
    ${l.foto ? h`<a class="foto" href="uploads/${l.foto}" target="_blank" rel="noopener"><img src="uploads/${l.foto}" alt="${l.foto_kredit ? 'Foto ilustrasi genangan' : `Foto genangan di ${l.alamat}`}"></a>${l.foto_kredit ? h`<p class="kredit">Foto ilustrasi, bukan lokasi ini. ${l.foto_kredit.pembuat}, ${l.foto_kredit.lokasi}, ${l.foto_kredit.lisensi}, dipotong. <a href="${l.foto_kredit.sumber}" target="_blank" rel="noopener">Wikimedia Commons</a></p>` : ''}`
      : h`<p class="foto kosongan">${l.data_contoh ? 'Data contoh, tanpa foto' : 'Belum ada foto'}</p>`}
    <div class="dua">
      <dl>
        <dt>Lokasi</dt><dd>${l.alamat}<span>Kel. ${l.kelurahan}, Kec. ${l.kecamatan}</span><span class="koor">${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}</span></dd>
        <dt>Kedalaman</dt><dd><strong class="cm">${l.kedalaman_cm} cm</strong><span>${acuanTubuh(l.kedalaman_cm)}</span></dd>
      </dl>${papanDuga(l.kedalaman_cm)}
    </div>
    <dl>
      <dt>Deskripsi</dt><dd>${l.deskripsi}</dd>
      <dt>Status</dt><dd>${lencana(l.status)}</dd>
      <dt>Waktu</dt><dd>${waktu(l.waktu_kejadian)}</dd>
      ${l.petugas ? h`<dt>Petugas</dt><dd>${l.petugas}</dd>` : ''}
      ${l.pelapor && !l.milik_saya ? h`<dt>Pelapor</dt><dd>${l.pelapor}${l.pelapor_telepon ? h`<span><a href="tel:${l.pelapor_telepon}">${l.pelapor_telepon}</a></span>` : ''}</dd>` : ''}
    </dl>
    ${l.tugas_saya ? h`<p><a href="${peta}" target="_blank" rel="noopener">Buka rute di Google Maps</a></p>` : ''}
    ${aksi(l, petugas)}
    <section class="riwayat"><h3>Riwayat status</h3><ol>${[...l.riwayat].reverse().map((r) => h`<li class="f-${STATUS[r.status].fase}"><i>${glif(STATUS[r.status].g)}</i><div>
      <b>${STATUS[r.status].nama}</b><time>${waktu(r.dibuat_pada)}${r.peran ? `, ${NAMA_PERAN[r.peran].toLowerCase()}` : ''}</time>
      ${r.kedalaman_cm != null && r.peran === 'petugas' ? h`<p>Kedalaman terukur ${r.kedalaman_cm} cm</p>` : ''}${r.catatan ? h`<p>${r.catatan}</p>` : ''}
      ${r.foto ? h`<a href="uploads/${r.foto}" target="_blank" rel="noopener"><img src="uploads/${r.foto}" alt="Foto kondisi dari petugas" loading="lazy"></a>` : ''}</div></li>`)}</ol></section>
  </div>`);
  $('.tutup', panel).onclick = () => tutupDetail();

  const form = $('form.tindakan', panel);
  if (!form) return;
  if (form.dataset.aksi === 'verifikasi') $$('[name=keputusan]', form).forEach((r) => r.addEventListener('change', () => {
    const valid = form.keputusan.value === 'valid';
    $('[data-untuk=valid]', form).hidden = !valid;
    $('[data-label]', form).textContent = valid ? 'Catatan (boleh kosong)' : 'Apa yang perlu diperbaiki pelapor?';
    $('button[type=submit]', form).textContent = valid ? 'Nyatakan valid' : 'Minta perbaikan';
  }));
  pasangForm(form, async (d, tombol) => {
    const a = form.dataset.aksi; let pesan;
    if (a === 'penanganan') {
      d.set('status', tombol?.value || 'ditangani');
      const f = d.get('foto'); if (f?.size) d.set('foto', await kecilkanFoto(f)); else d.delete('foto');
      await api(`/laporan/${l.id}/penanganan`, { method: 'POST', body: d });
      pesan = d.get('status') === 'selesai' ? 'Laporan ditandai selesai.' : l.status === 'ditugaskan' ? 'Penanganan dimulai.' : 'Perkembangan disimpan.';
    } else {
      const o = Object.fromEntries(d);
      if (o.keputusan === 'perbaikan') delete o.petugas_id;
      await api(`/laporan/${l.id}/${a}`, { method: 'POST', body: o });
      pesan = a === 'tugaskan' ? 'Petugas ditugaskan.' : o.keputusan === 'valid' ? (o.petugas_id ? 'Laporan valid dan sudah ditugaskan.' : 'Laporan dinyatakan valid.') : 'Permintaan perbaikan dikirim ke pelapor.';
    }
    toast(pesan);
    await Promise.all([bukaDetail(l.id, { fokus: false }), saatUbah()]);
  });
}
