'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ensureLegacyCompatibility } = require('./server-migrate');

 test('banco antigo recebe miraculous_slug antes das migrações', async () => {
  const calls = [];
  const fakeDb = {
    async query(sql) {
      calls.push(sql);
      if (sql.includes('to_regclass')) return { rows: [{ table_name: 'mf_users' }] };
      return { rows: [], rowCount: 0 };
    }
  };
  assert.equal(await ensureLegacyCompatibility(fakeDb), true);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /ALTER TABLE mf_users ADD COLUMN IF NOT EXISTS miraculous_slug TEXT/i);
});

test('primeira instalação não tenta alterar tabela mf_users inexistente', async () => {
  const calls = [];
  const fakeDb = {
    async query(sql) {
      calls.push(sql);
      return { rows: [{ table_name: null }], rowCount: 0 };
    }
  };
  assert.equal(await ensureLegacyCompatibility(fakeDb), false);
  assert.equal(calls.length, 1);
});

test('migração 004 é aditiva, condicional e não apaga dados', () => {
  const sql = fs.readFileSync(path.join(__dirname, 'migration-004.sql'), 'utf8');
  assert.match(sql, /ALTER TABLE IF EXISTS mf_users/i);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS miraculous_slug TEXT/i);
  assert.doesNotMatch(sql, /\bDROP\s+(TABLE|SCHEMA|DATABASE)\b/i);
});
