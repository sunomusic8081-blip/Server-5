const fs = require('node:fs/promises');
const path = require('node:path');

// Carrega o pool apenas quando a migração real for executada. Isso também
// permite testar a compatibilidade usando um banco simulado, sem credenciais.
function getPool() {
  return require('./server-db').pool;
}

/**
 * Corrige uma coluna usada pelo MiraFriends quando o Neon já possui uma
 * tabela mf_users criada por uma versão anterior do servidor.
 * A alteração é aditiva e idempotente: não remove nem sobrescreve dados.
 */
async function ensureLegacyCompatibility(db) {
  const result = await db.query("SELECT to_regclass('mf_users') AS table_name");
  if (result.rows[0]?.table_name) {
    await db.query('ALTER TABLE mf_users ADD COLUMN IF NOT EXISTS miraculous_slug TEXT');
    console.log('[migration] Compatibilidade mf_users verificada (miraculous_slug).');
    return true;
  }
  return false;
}

async function migrate(db = getPool()) {
  // Executar antes de migration-001: bancos antigos podem ter mf_users sem
  // miraculous_slug, e migration-001 cria um índice que depende dessa coluna.
  await ensureLegacyCompatibility(db);

  await db.query(`CREATE TABLE IF NOT EXISTS mf_schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const files = (await fs.readdir(__dirname))
    .filter(name => /^migration-\d{3}\.sql$/.test(name))
    .sort((a,b) => a.localeCompare(b));
  for (const name of files) {
    const existing = await db.query('SELECT name FROM mf_schema_migrations WHERE name=$1', [name]);
    if (existing.rowCount) {
      console.log(`[migration] ${name} já aplicada; ignorando.`);
      continue;
    }
    const sql = await fs.readFile(path.join(__dirname, name), 'utf8');
    await db.query(sql);
    await db.query('INSERT INTO mf_schema_migrations(name) VALUES($1) ON CONFLICT(name) DO NOTHING', [name]);
    console.log(`[migration] ${name} aplicada.`);
  }
}

module.exports = { migrate, ensureLegacyCompatibility };
