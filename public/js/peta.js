import { api, h, STATUS, glif, simpanLokal, app } from './inti.js';

const ATRIBUSI_BATAS = 'Batas wilayah: OpenStreetMap (ODbL)';
export const DASAR = {
  gelap: { nama: 'Gelap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', o: { maxZoom: 19, className: 'ubin-gelap', attribution: '&copy; OpenStreetMap contributors' } }, // ubin OSM, digelapkan lewat CSS
  jalan: { nama: 'Terang', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', o: { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' } },
  satelit: { nama: 'Citra satelit', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', o: { maxZoom: 19, attribution: 'Citra: Esri, Maxar, Earthstar Geographics' } },
};
export const dasarPilihan = () => { const d = simpanLokal.baca('dasar', 'gelap'); return DASAR[d] ? d : 'gelap'; };

const simpanan = {};
export const batas = (t) => (simpanan[t] ??= api(`/batas/${t}`).catch((e) => { delete simpanan[t]; throw e; }));

// Ramp satu warna (biru) untuk jumlah laporan per kecamatan.
export const RAMP = ['#0d3b82', '#1557b8', '#2f7df0', '#7fb1ff'];
export function kelas(maks) {
  const n = Math.max(maks, 1);
  if (n <= 4) return [[1], [0, 2], [0, 1, 2], [0, 1, 2, 3]][n - 1].map((w, i) => ({ dari: i + 1, sampai: i + 1, warna: RAMP[w] }));
  return RAMP.map((warna, i) => ({ dari: Math.floor((n * i) / 4) + 1, sampai: Math.floor((n * (i + 1)) / 4), warna }));
}

export function ikonGenangan(p, terpilih = false) {
  const isi = Math.min(100, Math.max(8, p.kedalaman_cm));
  return L.divIcon({
    className: `tanda f-${STATUS[p.status].fase}${terpilih ? ' terpilih' : ''}`, iconSize: [38, 38], iconAnchor: [19, 19],
    html: String(h`<span class="tanda-isi"><span class="tanda-air" style="height:${isi}%"></span><b>${p.kedalaman_cm}</b></span><i>${glif(STATUS[p.status].g)}</i>`),
  });
}

export async function buatPeta(el, { kontrol = true, sebaran = false, roda = true, kiri = 12, namaWilayah = true } = {}) {
  const peta = L.map(el, { zoomControl: false, scrollWheelZoom: roda, minZoom: 10, maxBounds: [[-7.62, 112.2], [-6.95, 113.25]], zoomSnap: 0.25, zoomDelta: 1 });
  const kota = L.latLngBounds([-7.3515, 112.5915], [-7.1919, 112.8465]);
  peta.fitBounds(kota, { paddingTopLeft: [el.offsetWidth > 900 ? kiri : 12, 12], paddingBottomRight: [12, 12] });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Perbesar', zoomOutTitle: 'Perkecil' }).addTo(peta);
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(peta);
  peta.attributionControl.setPrefix(false).addAttribution(ATRIBUSI_BATAS);

  const ubin = {};
  let gagal = 0, muncul = false;
  for (const [k, d] of Object.entries(DASAR)) {
    ubin[d.nama] = L.tileLayer(d.url, d.o).on('tileload', () => { gagal = 0; el.classList.remove('tanpa-ubin'); muncul = true; })
      .on('tileerror', () => { if (++gagal > 3 && !muncul) el.classList.add('tanpa-ubin'); });
    if (k === dasarPilihan()) ubin[d.nama].addTo(peta);
  }
  peta.on('baselayerchange', (e) => { gagal = 0; muncul = false; el.classList.remove('tanpa-ubin'); simpanLokal.tulis('dasar', Object.keys(DASAR).find((k) => DASAR[k].nama === e.name)); });

  const [kec, kel] = [await batas('kecamatan'), kontrol ? await batas('kelurahan') : null];
  let hitung = {}, kls = [];
  const gaya = (f) => {
    const n = hitung[f.properties.nama] || 0, k = kls.find((c) => n >= c.dari && n <= c.sampai);
    return { color: '#6ea4ff', weight: 1.1, opacity: 0.75, fillColor: k?.warna || '#0a2a63', fillOpacity: peta.hasLayer(penandaSebaran) ? (k ? 0.62 : 0.18) : 0.06 };
  };
  const penandaSebaran = L.layerGroup();
  if (sebaran) penandaSebaran.addTo(peta);
  const lapKec = L.geoJSON(kec, { style: gaya, onEachFeature: (f, l) => namaWilayah && l.bindTooltip(() => `${f.properties.nama}: ${hitung[f.properties.nama] || 0} laporan`, { sticky: true, className: 'tip' }) }).addTo(peta);
  const segar = () => lapKec.setStyle(gaya);
  penandaSebaran.on('add remove', segar);
  peta.on('overlayadd overlayremove', segar);
  if (kontrol) {
    const lapKel = L.geoJSON(kel, { interactive: false, style: { color: '#9dc0ff', weight: 0.7, opacity: 0.6, dashArray: '3 3', fill: false } });
    L.control.layers(ubin, { 'Batas kecamatan': lapKec, 'Batas kelurahan': lapKel, 'Sebaran per kecamatan': penandaSebaran }, { position: 'topright' }).addTo(peta);
  }

  const lapTitik = L.layerGroup().addTo(peta), tanda = new Map();
  let dipilih = null;
  new ResizeObserver(() => peta.invalidateSize({ pan: false })).observe(el);
  return {
    peta, kota, lapKec,
    isiTitik(fitur, klik) {
      lapTitik.clearLayers(); tanda.clear(); hitung = {};
      for (const f of fitur) {
        const p = f.properties, [lng, lat] = f.geometry.coordinates;
        hitung[p.kecamatan] = (hitung[p.kecamatan] || 0) + 1;
        const m = L.marker([lat, lng], { icon: ikonGenangan(p, p.id === dipilih), riseOnHover: true, keyboard: true, alt: `${p.alamat}, ${p.kedalaman_cm} cm, ${STATUS[p.status].nama}`, zIndexOffset: p.status === 'selesai' ? -500 : 0 })
          .bindTooltip(String(h`<b>${p.alamat}</b><br>${p.kedalaman_cm} cm, ${STATUS[p.status].nama.toLowerCase()}`), { direction: 'top', offset: [0, -18], className: 'tip' })
          .on('click', () => klik?.(p.id)).addTo(lapTitik);
        tanda.set(p.id, { m, p });
      }
      kls = kelas(Math.max(0, ...Object.values(hitung)));
      segar();
      return kls;
    },
    pilih(id, dekati = true) {
      const lama = tanda.get(dipilih); if (lama) lama.m.setIcon(ikonGenangan(lama.p));
      dipilih = id;
      const t = tanda.get(id); if (!t) return;
      t.m.setIcon(ikonGenangan(t.p, true));
      if (dekati) peta.setView(t.m.getLatLng(), Math.max(peta.getZoom(), 14));
    },
    hapus() { peta.remove(); },
  };
}

export const pesanTanpaUbin = h`<p class="info-ubin">Peta dasar tidak termuat. Cek koneksi internet; batas wilayah dan titik laporan tetap tampil.</p>`;
