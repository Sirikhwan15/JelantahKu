#!/usr/bin/env node
'use strict';
/**
 * Membuat akun ADMIN pertama (dan pengaturan awal bila belum ada) pada database yang BARU dibuat dari schema.sql,
 * tanpa memakai seed. Akun seed berpassword publik tidak boleh ada di produksi.
 *
 * Pemakaian (dari folder backend):
 *   npm run create-admin -- --email admin@contoh.id --name "Nama Admin"
 *
 * Password diminta tanpa tampil di layar. Untuk otomatisasi: ADMIN_PASSWORD=... dan --yes
 * (hindari menaruh password di riwayat shell).
 *
 * Target database diambil dari DATABASE_URL (variabel lingkungan atau backend/.env). Skrip menampilkan
 * host + nama database dan meminta konfirmasi sebelum menulis, agar tidak salah sasaran.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const { normalizeDatabaseUrl } = require('../src/config/dbUrl');

const MIN_PASSWORD = 12;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--yes' || a === '-y') out.yes = true;
    else if (['--email', '--name', '--phone'].includes(a)) { out[a.slice(2)] = argv[i + 1]; i += 1; }
    else throw new Error(`Argumen tidak dikenal: ${a}`);
  }
  return out;
}

const HELP = `Pemakaian: npm run create-admin -- --email <email> --name "<nama>" [--phone <telepon>] [--yes]

  --email   email login admin
  --name    nama tampilan
  --phone   (opsional) nomor telepon
  --yes     lewati konfirmasi (untuk otomatisasi; wajib bila tanpa terminal interaktif)

Lingkungan: DATABASE_URL (wajib), ADMIN_PASSWORD (opsional; bila kosong akan diminta), BCRYPT_SALT_ROUNDS (bawaan 10).`;

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    if (hidden && process.stdin.isTTY) {
      // Tampilkan pertanyaan, tetapi jangan gaungkan ketikan.
      rl._writeToOutput = (s) => {
        if (s.includes(question)) process.stdout.write(question);
        else if (s === '\r\n' || s === '\n') process.stdout.write('\n');
      };
    }
    rl.question(question, (answer) => { rl.close(); resolve(answer); });
  });
}

function fail(message, code = 1) {
  console.error(`\n✗ ${message}`);
  process.exit(code);
}

function validate({ email, name, password }) {
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 255) return 'Format email tidak valid.';
  if (name.length < 2 || name.length > 100) return 'Nama harus 2-100 karakter.';
  if (password.length < MIN_PASSWORD) return `Password admin minimal ${MIN_PASSWORD} karakter.`;
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password terlalu panjang (maksimal 72 byte).';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password harus mengandung huruf dan angka.';
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return; }

  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) fail('DATABASE_URL belum diisi. Isi di backend/.env atau sebagai variabel lingkungan.', 2);
  const databaseUrl = normalizeDatabaseUrl(rawUrl);
  let target;
  try {
    const u = new URL(databaseUrl);
    target = `${u.hostname}${u.pathname}`;
  } catch {
    fail('DATABASE_URL tidak valid.', 2);
  }

  const interactive = Boolean(process.stdin.isTTY);
  const email = (args.email ?? (interactive ? await ask('Email admin: ') : '')).trim().toLowerCase();
  const name = (args.name ?? (interactive ? await ask('Nama admin: ') : '')).trim();
  const phone = args.phone ? args.phone.trim() : null;
  if (!email || !name) fail('Email dan nama wajib diisi (--email dan --name).', 2);

  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    if (!interactive) fail('Tanpa terminal interaktif, isi ADMIN_PASSWORD.', 2);
    password = await ask(`Password (minimal ${MIN_PASSWORD} karakter, tidak tampil): `, { hidden: true });
    const again = await ask('Ulangi password: ', { hidden: true });
    if (password !== again) fail('Password tidak sama.', 2);
  }
  const problem = validate({ email, name, password });
  if (problem) fail(problem, 2);

  console.log(`\nTarget database : ${target}`);
  console.log(`Akun admin      : ${name} <${email}>`);
  if (!args.yes) {
    if (!interactive) fail('Tanpa terminal interaktif, tambahkan --yes untuk melanjutkan.', 2);
    const ok = (await ask('Lanjutkan menulis ke database ini? (y/N) ')).trim().toLowerCase();
    if (ok !== 'y' && ok !== 'ya') { console.log('Dibatalkan.'); return; }
  }

  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;
  const hash = await bcrypt.hash(password, rounds);
  const initSql = fs.readFileSync(path.resolve(__dirname, '../database/init-production.sql'), 'utf8');

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');

    const hasUsers = await client.query("SELECT to_regclass('public.users') AS t");
    if (!hasUsers.rows[0].t) throw new Error('Tabel belum ada. Jalankan database/schema.sql terlebih dahulu.');

    const before = await client.query('SELECT 1 FROM app_settings WHERE id = 1');
    await client.query(initSql);
    const settingsCreated = before.rowCount === 0;

    const ins = await client.query(
      `INSERT INTO users (name, email, password_hash, phone, role)
       VALUES ($1, $2, $3, $4, 'admin')
       ON CONFLICT ((LOWER(email))) DO NOTHING
       RETURNING id`,
      [name, email, hash, phone],
    );

    if (!ins.rows[0]) {
      const existing = await client.query('SELECT role FROM users WHERE LOWER(email) = $1', [email]);
      await client.query('ROLLBACK');
      const role = existing.rows[0]?.role;
      fail(role === 'admin'
        ? `Admin dengan email ${email} sudah ada. Tidak ada yang diubah.`
        : `Email ${email} sudah dipakai akun berperan "${role}". Tidak diubah otomatis; pakai email lain.`, 3);
    }
    await client.query('COMMIT');

    console.log(`\n✓ Admin dibuat (id ${ins.rows[0].id}).`);
    if (settingsCreated) {
      console.log('! Pengaturan awal dibuat dengan NILAI SEMENTARA. Tinjau di Kelola > Pengaturan sebelum dipakai');
      console.log('  (harga beli, poin per liter, dan terutama faktor CO2).');
    }
    console.log('  Masuk dengan email di atas, lalu buat akun kurir di Kelola > Akun staf.');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* sudah di-rollback */ }
    fail(err.message);
  } finally {
    await client.end();
  }
}

main().catch((err) => fail(err.message));
