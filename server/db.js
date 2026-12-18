// Satu antarmuka untuk dua mesin:
//  - DATABASE_URL terisi  -> server PostgreSQL + PostGIS biasa
//  - DATABASE_URL kosong  -> PostgreSQL + PostGIS tertanam (PGlite), data disimpan di folder db-lokal
import fs from 'node:fs';
import path from 'node:path';
import { DATABASE_URL, DB_DIR, ROOT } from './config.js';

let mesin;

export async function bukaDb({ dir = DB_DIR, url = DATABASE_URL } = {}) {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url });
    mesin = {
      jenis: 'PostgreSQL server',
      query: (s, p) => pool.query(s, p),
      exec: (s) => pool.query(s),
      async transaction(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const hasil = await fn({ query: (s, p) => c.query(s, p) });
          await c.query('COMMIT');
          return hasil;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {});
          throw e;
        } finally { c.release(); }
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const { postgis } = await import('@electric-sql/pglite-postgis');
    fs.mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir, { extensions: { postgis } });
    await db.waitReady;
    mesin = {
      jenis: 'PostgreSQL tertanam (PGlite)',
      query: (s, p) => db.query(s, p),
      exec: (s) => db.exec(s),
      transaction: (fn) => db.transaction(fn),
      close: () => db.close(),
    };
  }
  await mesin.exec(fs.readFileSync(path.join(ROOT, 'server/schema.sql'), 'utf8'));
  return mesin;
}

export const jenisDb = () => mesin.jenis;
export const q = async (sql, params = []) => (await mesin.query(sql, params)).rows;
export const satu = async (sql, params = []) => (await q(sql, params))[0];
export const tx = (fn) => mesin.transaction((c) => {
  const qq = async (sql, params = []) => (await c.query(sql, params)).rows;
  return fn({ q: qq, satu: async (s, p) => (await qq(s, p))[0] });
});
export const tutupDb = () => mesin?.close();
