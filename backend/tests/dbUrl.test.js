'use strict';
// Uji unit tanpa database: node --test tests/dbUrl.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeDatabaseUrl } = require('../src/config/dbUrl');

test('sslmode=require dari Neon diubah ke verify-full', () => {
  assert.equal(
    normalizeDatabaseUrl('postgresql://u:p@ep-x-pooler.aws.neon.tech/db?sslmode=require'),
    'postgresql://u:p@ep-x-pooler.aws.neon.tech/db?sslmode=verify-full',
  );
});

test('sslmode=require di tengah parameter lain', () => {
  assert.equal(
    normalizeDatabaseUrl('postgresql://u:p@h/db?channel_binding=require&sslmode=require&application_name=x'),
    'postgresql://u:p@h/db?channel_binding=require&sslmode=verify-full&application_name=x',
  );
});

test('mode lain dan koneksi lokal tanpa SSL tidak disentuh', () => {
  for (const url of [
    'postgresql://u:p@127.0.0.1:5432/db',
    'postgresql://u:p@h/db?sslmode=disable',
    'postgresql://u:p@h/db?sslmode=verify-full',
    'postgresql://u:p@h/db?sslmode=prefer',
    'postgresql://u:p@h/db?sslmode=no-verify',
  ]) assert.equal(normalizeDatabaseUrl(url), url);
});

test('tidak mengubah kata "require" di bagian lain URL (mis. password)', () => {
  const url = 'postgresql://u:sslmode=require@h/db';
  assert.equal(normalizeDatabaseUrl(url), url);
});
