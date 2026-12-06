const path = require('node:path');

function loadConfig() {
  const databaseUrl = process.env.DATABASE_URL;
  const jwtSecret = process.env.JWT_SECRET;
  if (!databaseUrl || !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
    throw new Error('DATABASE_URL ausente ou inválida. Configure a URL PostgreSQL do Neon no Render.');
  }
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET ausente ou fraca. Configure um segredo aleatório com pelo menos 32 caracteres.');
  }
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválida.');
  const corsOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '')
    .split(',').map(x => x.trim()).filter(Boolean);
  return {
    nodeEnv: process.env.NODE_ENV || 'production',
    port,
    databaseUrl,
    jwtSecret,
    corsOrigins,
    frontendUrl: process.env.FRONTEND_URL || '',
    adminBootstrapToken: process.env.ADMIN_BOOTSTRAP_TOKEN || '',
    mfAiEndpoint: process.env.MF_AI_ENDPOINT || '',
    mfAiModel: process.env.MF_AI_MODEL || '',
    mfAiAccessToken: process.env.MF_AI_ACCESS_TOKEN || '',
    kwamiAiEndpoint: process.env.KWAMI_AI_ENDPOINT || process.env.MF_AI_ENDPOINT || '',
    kwamiAiModel: process.env.KWAMI_AI_MODEL || process.env.MF_AI_MODEL || '',
    kwamiAiAccessToken: process.env.KWAMI_AI_ACCESS_TOKEN || process.env.MF_AI_ACCESS_TOKEN || '',
    mediaMaxBytes: Number(process.env.MEDIA_MAX_BYTES || 10485760),
    uploadDirectory: path.resolve(process.env.UPLOAD_DIR || 'uploads')
  };
}
module.exports = { loadConfig };
