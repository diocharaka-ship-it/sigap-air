import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { HOST, PORT, UPLOAD_DIR, DEMO, AKUN_DEMO } from './config.js';
import { bukaDb, tutupDb } from './db.js';
import { siapkanData } from './seed.js';
import { buatApp } from './app.js';

const alamat = `http://localhost:${PORT}`;
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Port diambil lebih dulu supaya dua salinan aplikasi tidak membuka folder database yang sama.
let tangani = (_req, res) => { res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', Refresh: '2' }); res.end('SIGAP AIR sedang menyiapkan database...'); };
const server = http.createServer((req, res) => tangani(req, res));
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE'
    ? `\nPort ${PORT} sedang dipakai. Mungkin SIGAP AIR sudah berjalan: buka ${alamat}\nAtau pakai port lain dengan mengisi PORT di berkas .env\n` : e);
  process.exit(1);
});
server.listen(PORT, HOST, async () => {
  try {
    console.log('\nSIGAP AIR: menyiapkan database (pertama kali bisa sampai satu menit)...');
    const db = await bukaDb();
    await siapkanData();
    tangani = buatApp();
    console.log(`Database : ${db.jenis}`);
    console.log(`Buka     : ${alamat}`);
    if (DEMO) { console.log('\nAkun demo:'); for (const a of AKUN_DEMO) console.log(`  ${a.peran.padEnd(14)} ${a.email.padEnd(26)} ${a.sandi}`); }
    console.log('\nTekan Ctrl+C untuk berhenti.');
    if (process.argv.includes('--buka')) {
      const [cmd, arg] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', alamat]] : process.platform === 'darwin' ? ['open', [alamat]] : ['xdg-open', [alamat]];
      spawn(cmd, arg, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
    }
  } catch (e) {
    console.error('\nGagal menyiapkan aplikasi:', e.message || e);
    process.exit(1);
  }
});

let berhenti = false;
async function selesai() {
  if (berhenti) return; berhenti = true;
  server.close(); server.closeAllConnections();
  await tutupDb()?.catch?.(() => {});
  process.exit(0);
}
process.on('SIGINT', selesai); process.on('SIGTERM', selesai); process.on('SIGHUP', selesai);
