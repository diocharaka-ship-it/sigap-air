-- SIGAP AIR: skema PostgreSQL/PostGIS
-- Seluruh geometri memakai WGS 84 (EPSG:4326).

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS pengguna (
  id            SERIAL PRIMARY KEY,
  nama          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  telepon       TEXT,
  sandi_hash    TEXT NOT NULL,
  peran         TEXT NOT NULL CHECK (peran IN ('masyarakat','administrator','petugas')),
  aktif         BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sesi (
  token_hash    TEXT PRIMARY KEY,
  pengguna_id   INTEGER NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  berakhir_pada TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS kecamatan (
  id        SERIAL PRIMARY KEY,
  nama      TEXT NOT NULL UNIQUE,
  luas_km2  NUMERIC(8,2),
  geom      geometry(MultiPolygon,4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS kelurahan (
  id            SERIAL PRIMARY KEY,
  nama          TEXT NOT NULL,
  kecamatan_id  INTEGER NOT NULL REFERENCES kecamatan(id),
  luas_km2      NUMERIC(8,2),
  geom          geometry(MultiPolygon,4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS laporan (
  id              SERIAL PRIMARY KEY,
  pelapor_id      INTEGER NOT NULL REFERENCES pengguna(id),
  petugas_id      INTEGER REFERENCES pengguna(id),
  alamat          TEXT NOT NULL,
  deskripsi       TEXT NOT NULL,
  kedalaman_cm    INTEGER NOT NULL CHECK (kedalaman_cm BETWEEN 1 AND 300),
  foto            TEXT,
  status          TEXT NOT NULL DEFAULT 'menunggu_verifikasi' CHECK (status IN
                    ('menunggu_verifikasi','perlu_perbaikan','terverifikasi','ditugaskan','ditangani','selesai')),
  kelurahan_id    INTEGER REFERENCES kelurahan(id),
  kecamatan_id    INTEGER REFERENCES kecamatan(id),
  waktu_kejadian  TIMESTAMPTZ NOT NULL,
  dibuat_pada     TIMESTAMPTZ NOT NULL DEFAULT now(),
  diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
  diverifikasi_pada TIMESTAMPTZ,
  selesai_pada    TIMESTAMPTZ,
  data_contoh     BOOLEAN NOT NULL DEFAULT FALSE,
  geom            geometry(Point,4326) NOT NULL
);

-- Jejak setiap perubahan status: siapa, kapan, catatan, foto, kedalaman terukur.
CREATE TABLE IF NOT EXISTS riwayat (
  id            SERIAL PRIMARY KEY,
  laporan_id    INTEGER NOT NULL REFERENCES laporan(id) ON DELETE CASCADE,
  pengguna_id   INTEGER REFERENCES pengguna(id),
  status        TEXT NOT NULL,
  catatan       TEXT,
  foto          TEXT,
  kedalaman_cm  INTEGER,
  dibuat_pada   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifikasi (
  id            SERIAL PRIMARY KEY,
  pengguna_id   INTEGER NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  laporan_id    INTEGER REFERENCES laporan(id) ON DELETE CASCADE,
  judul         TEXT NOT NULL,
  isi           TEXT NOT NULL,
  dibaca        BOOLEAN NOT NULL DEFAULT FALSE,
  dibuat_pada   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_laporan_geom   ON laporan   USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_kecamatan_geom ON kecamatan USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_kelurahan_geom ON kelurahan USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_laporan_status ON laporan (status);
CREATE INDEX IF NOT EXISTS idx_laporan_waktu  ON laporan (waktu_kejadian);
CREATE INDEX IF NOT EXISTS idx_riwayat_lap    ON riwayat (laporan_id);
CREATE INDEX IF NOT EXISTS idx_notif_user     ON notifikasi (pengguna_id, dibaca);
