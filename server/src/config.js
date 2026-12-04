require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';

function required(name, fallbackForDev) {
  const value = process.env[name];
  if (value) return value;
  if (env === 'production') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return fallbackForDev;
}

const config = {
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT) || 4000,
  mongoUri: required('MONGO_URI', 'mongodb://127.0.0.1:27017/bhf'),
  // Secrets must be long random strings in production (openssl rand -hex 32).
  jwtSecret: required('JWT_SECRET', 'dev-only-jwt-secret-change-me-0123456789'),
  paymentWebhookSecret: required('PAYMENT_WEBHOOK_SECRET', 'dev-only-webhook-secret-0123456789'),
  accessTokenTtl: '15m',
  refreshTokenDays: 7,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  platformCommissionPercent: Number(process.env.PLATFORM_COMMISSION_PERCENT) || 15,
  // Where links in emails point (the web app) and where gateways call back (this API).
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  apiUrl: (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, ''),
  // 64 hex characters (32 bytes) for AES-256-GCM encryption of uploaded medical files.
  fileEncKey: required('FILE_ENC_KEY', '0'.repeat(64)),
  smtpUrl: process.env.SMTP_URL || '',
  mailFrom: process.env.MAIL_FROM || 'BHF <no-reply@bhf.local>',
  sslcommerz: {
    storeId: process.env.SSLCZ_STORE_ID || '',
    storePasswd: process.env.SSLCZ_STORE_PASSWD || '',
    live: process.env.SSLCZ_LIVE === 'true',
  },
  maxUploadBytes: 5 * 1024 * 1024,
  slotHoldMinutes: 10,
  maxFailedLogins: 5,
  lockMinutes: 15,
};

if (!/^[0-9a-f]{64}$/i.test(config.fileEncKey)) throw new Error('FILE_ENC_KEY must be 64 hex characters');
if (config.isProd) {
  for (const key of ['jwtSecret', 'paymentWebhookSecret']) {
    if (config[key].length < 32) throw new Error(`${key} must be at least 32 characters`);
  }
  if (/^0+$/.test(config.fileEncKey)) throw new Error('FILE_ENC_KEY must be a real random key in production');
}

module.exports = config;
