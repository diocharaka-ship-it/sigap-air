# SIGAP AIR

WebGIS pelaporan genangan dan banjir Kota Surabaya, dibangun dari rencana pengembangan Kelompok 5.

## Kebutuhan sistem

| Kebutuhan | Versi |
|---|---|
| Sistem operasi | Windows 10/11, macOS, atau Linux |
| Node.js (termasuk npm) | 20.12 atau lebih baru, disarankan versi LTS |
| Peramban | Chrome, Edge, Firefox, atau Safari versi terbaru |
| Internet | Saat instalasi dan untuk menampilkan peta dasar |
| PostgreSQL + PostGIS | Opsional. Bawaan memakai PostgreSQL + PostGIS tertanam |

Dependensi dipasang otomatis oleh npm dengan versi yang dikunci di `package-lock.json`:

| Paket | Versi | Kegunaan |
|---|---|---|
| express | 5.3.0 | Server web dan REST API |
| multer | 2.5.0 | Unggahan foto |
| pg | 8.23.1 | Koneksi ke server PostgreSQL |
| @electric-sql/pglite | 0.6.3 | PostgreSQL tertanam |
| @electric-sql/pglite-postgis | 0.3.3 | Ekstensi PostGIS untuk PGlite |

Leaflet 1.9.4 dan exifr 7.1.3 sudah disertakan di `public/vendor`.

## Panduan deployment

### 1. Ambil kode

Clone repositori ini, atau unduh ZIP-nya lalu ekstrak ke folder biasa. Jangan dijalankan dari dalam ZIP.

```bash
git clone <URL-REPOSITORI>
cd <NAMA-FOLDER>
```

### 2. Pasang dependensi

```bash
npm ci
```

### 3. Atur konfigurasi (opsional)

Tanpa berkas `.env`, aplikasi memakai pengaturan bawaan. Untuk mengubahnya, salin `.env.example` menjadi `.env`:

```bash
cp .env.example .env      # Windows: copy .env.example .env
```

| Variabel | Bawaan | Arti |
|---|---|---|
| `PORT` | 3000 | Port aplikasi |
| `HOST` | 127.0.0.1 | `0.0.0.0` agar bisa dibuka dari perangkat lain di jaringan yang sama |
| `DATABASE_URL` | kosong | Kosong berarti database tertanam. Isi untuk memakai server PostgreSQL + PostGIS |
| `DEMO` | 1 | `1` mengisi data contoh, `0` memulai dengan database kosong |

### 4. Jalankan

```bash
npm start
```

Buka <http://localhost:3000>. Tabel, batas wilayah, dan data contoh dibuat otomatis saat pertama kali. Biarkan terminal terbuka; tekan `Ctrl+C` untuk berhenti.

**Cara cepat:** klik dua kali `start.bat` (Windows) atau jalankan `./start.sh` (Mac/Linux). Keduanya mengerjakan langkah 2 dan 4 sekaligus.

### 5. Uji (opsional)

```bash
npm test
```

## Akun demo

| Peran | Email | Kata sandi |
|---|---|---|
| Administrator | admin@sigapair.local | admin1234 |
| Petugas lapangan (barat) | petugas@sigapair.local | petugas1234 |
| Petugas lapangan (timur) | petugas2@sigapair.local | petugas1234 |
| Masyarakat | warga@sigapair.local | warga1234 |

Halaman masuk punya tombol sekali klik untuk tiap peran. Untuk menampilkan beberapa peran bersamaan saat presentasi, pakai jendela biasa dan jendela penyamaran, karena satu peramban hanya menyimpan satu sesi.

## Alur demo

1. **Masyarakat**: Laporkan genangan, ketuk titik di peta, pilih foto, isi kedalaman, kirim.
2. **Administrator**: Verifikasi, buka laporan. Pilih *Tidak, minta perbaikan* (laporan kembali ke warga) atau *Ya, valid* sekaligus memilih petugas.
3. **Petugas**: Tugas saya, isi kedalaman terukur dan catatan, *Mulai penanganan*, lalu *Tandai selesai*.
4. **Masyarakat**: Notifikasi menampilkan setiap perubahan status.

## Kesesuaian dengan rencana

| Rencana di slide | Letak di aplikasi |
|---|---|
| Peta interaktif dengan marker genangan | Peta Genangan. Angka dan tinggi air di marker = kedalaman; warna dan ikon = status |
| Pelaporan lokasi, foto, kedalaman, deskripsi | Laporkan genangan |
| Verifikasi laporan | Verifikasi (administrator) |
| Filter status dan waktu | Dashboard (waktu), Peta Genangan dan Laporan (status dan waktu) |
| Dashboard monitoring | Dashboard |
| Notifikasi tindak lanjut | Notifikasi, diperbarui tiap 15 detik |
| HTML, CSS, JavaScript, Leaflet | `public/` |
| API terintegrasi dan PostgreSQL/PostGIS | `server/` |
| Batas administrasi, basemap, laporan geotagged | `data/`, tiga pilihan peta dasar, titik lokasi dibaca dari GPS foto |
| Akses berbasis peran | Diperiksa di server untuk setiap permintaan |
| Pengujian fungsi dan validasi lokasi | `npm test`; titik di luar batas kota ditolak dengan `ST_Covers` |

Tambahan di luar slide: peringatan laporan aktif dalam radius 150 m, batas kelurahan, sebaran per kecamatan, unduh GeoJSON/CSV untuk QGIS, dan kelola pengguna.

## Database

Bawaan: PostgreSQL + PostGIS tertanam lewat [PGlite](https://pglite.dev), datanya di folder `db-lokal`. Folder ini hanya bisa dibuka oleh aplikasi.

Memakai server PostgreSQL + PostGIS sendiri, supaya tabelnya bisa dibuka di pgAdmin atau QGIS:

1. Buat database kosong: `CREATE DATABASE sigap_air;`
2. Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL=postgres://postgres:SANDI@localhost:5432/sigap_air`
3. Jalankan aplikasi. Tabel, batas wilayah, dan data contoh dibuat otomatis. Pengguna database harus boleh menjalankan `CREATE EXTENSION postgis`.

Skema lengkap ada di `server/schema.sql`. Semua geometri memakai WGS 84 (EPSG:4326).

Mengulang dari awal: hentikan aplikasi, lalu `npm run reset -- --ya`. Semua laporan, akun, dan foto terhapus.

## Data

- **Batas wilayah**: 31 kecamatan dan 154 kelurahan dari [impor batas Surabaya OpenStreetMap](https://wiki.openstreetmap.org/wiki/Indonesia/Surabaya_Boundaries_Import), lisensi ODbL, disederhanakan ringan. Ini bukan batas resmi terbaru dari Peraturan Wali Kota. Bila punya data resmi, ganti `data/*.geojson` dengan nama kolom yang sama, lalu reset.
- **26 laporan awal adalah data contoh**, bukan kejadian nyata. Titiknya perkiraan di sekitar ruas jalan yang disebut. Pada ekspor ditandai kolom `data_contoh`.
- **Foto contoh**: 12 laporan contoh memakai foto ilustrasi dari Wikimedia Commons (lihat tabel di bawah). Foto itu **bukan** dari lokasi laporan maupun Surabaya, dan aplikasi menuliskan keterangan ini di bawah tiap foto.
- **Peta dasar** (OpenStreetMap dan citra Esri, tanpa API key) butuh internet. Tanpa internet, batas wilayah dan titik laporan tetap tampil.

### Sumber foto contoh

Semua foto diperkecil dan dipotong. Foto berlisensi CC BY-SA harus dibagikan ulang dengan lisensi yang sama.

| Laporan contoh | Lokasi asli foto | Pembuat | Lisensi | Sumber |
|---|---|---|---|---|
| Jl. Raya Menganti | Jalan Gunung Sahari, Jakarta, 2007 | Fridus Steijlen | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Ondergelopen_straat_%28Gunung_Sahari%29_te_Jakarta,_KITLV_160433.tiff) |
| Jl. Tanjungsari | Jalan Gunung Sahari, Jakarta, 2007 | Fridus Steijlen | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Ondergelopen_straat_%28Gunung_Sahari%29_te_Jakarta,_KITLV_160432.tiff) |
| Jl. Rungkut Madya | Jakarta, 2002 | Hullie | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Jakarta_overstroming_2002.JPG) |
| Jl. Mayjen Sungkono | Jalan Ahmad Yani, Banjarmasin, 2021 | Muhammad Ramadhana | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Kota_Banjarmasin_saat_banjir_Kalsel_2021.jpg) |
| Jl. Dukuh Kupang | Jalan Raya Bintara, 2020 | Fikri RA | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Floods_in_Raya_Bintara_Rd._%281_January_2020%29.jpg) |
| Jl. Kalijudan | lokasi tidak disebutkan | Yopee saturdae | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Banjirjpg_01.jpg) |
| Jl. Banyu Urip | Dayeuhkolot, Bandung, 2024 | NFarras | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Flood_in_Dayeukolot_%282024%29.jpg) |
| Depan gang | Bandung Utara | Yopee saturdae | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Melintas_Genangan_air_banjir.jpg) |
| Jl. Margomulyo | Jakarta, 2013 | VOA Indonesian Service | domain publik | [Commons](https://commons.wikimedia.org/wiki/File:VOA_A_car_tries_to_drive_through_Jakarta%27s_flooded_streets.jpg) |
| Jl. Raya Benowo | Gorontalo, 2024 | Sandy Syafrudin Nina | CC BY 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Akses_jalan_kampung_yang_terendam_banjir_Gorontalo_2024.jpg) |
| Jl. Medokan Asri | Tanjung Duren, Jakarta, 2020 | Cun Cun | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Banjir_Jakarta_Perumahan_di_Tanjung_Duren_1_Januari_2020.jpg) |
| Jl. Raya Lidah Wetan | Bandung Utara | Yopee saturdae | CC BY-SA 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Melintas_Genangan_air_banjir_3.jpg) |

## Membuka dari perangkat lain

`localhost` hanya berlaku di komputer yang menjalankan aplikasi. Ada dua cara agar orang lain bisa membukanya selama komputer Anda menyala dan aplikasi berjalan.

**Satu Wi-Fi:** isi `HOST=0.0.0.0` di `.env`, jalankan ulang, lalu buka `http://ALAMAT-IP-KOMPUTER:3000`. Izinkan Node.js bila Windows Firewall bertanya. Tombol *Pakai lokasi saya* tidak aktif lewat alamat ini karena peramban hanya mengizinkannya di localhost atau HTTPS; pilih titik di peta atau pakai foto yang punya GPS.

**Lewat internet, sementara:** pasang [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), jalankan aplikasi, lalu di terminal kedua:

```bash
cloudflared tunnel --url http://localhost:3000
```

Bagikan alamat `https://....trycloudflare.com` yang muncul. Alamat berubah setiap kali perintah dijalankan.

> Akun demo, termasuk administrator, terlihat di halaman masuk. Siapa pun yang memegang tautan dapat memakainya. Untuk pemakaian sungguhan, setel `DEMO=0` pada database baru, ganti kata sandi administrator, dan pasang HTTPS.

## Masalah umum

| Gejala | Solusi |
|---|---|
| `Port 3000 sedang dipakai` | Aplikasi sudah berjalan di jendela lain, atau ubah `PORT` di `.env` |
| `node` tidak dikenal | Pasang Node.js, lalu buka ulang jendela terminal |
| Peta gelap tanpa jalan | Periksa internet, atau ganti peta dasar lewat tombol lapisan di peta |
