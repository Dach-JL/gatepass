export interface AppConfig {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_TTL: string;
  TICKET_CREDENTIAL_SECRET: string;
  CORS_ORIGINS: string;
  PAYMENT_PROVIDER: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  MANUAL_PAYMENT_CHANNEL: string;
  MANUAL_PAYMENT_ACCOUNT_NAME: string;
  MANUAL_PAYMENT_ACCOUNT_NUMBER: string;
  STORAGE_PROVIDER: string;
  STORAGE_CLOUD_NAME?: string;
  STORAGE_API_KEY?: string;
  STORAGE_API_SECRET?: string;
  NOTIFICATION_PROVIDER: string;
}

export function validateEnv(config: Record<string, unknown>): AppConfig {
  const nodeEnv = String(config.NODE_ENV ?? 'development');
  const rawPort = config.PORT ?? '4000';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${String(rawPort)}`);
  }

  const databaseUrl =
    typeof config.DATABASE_URL === 'string' && config.DATABASE_URL.trim().length > 0
      ? config.DATABASE_URL.trim()
      : undefined;

  const directUrl =
    typeof config.DIRECT_URL === 'string' && config.DIRECT_URL.trim().length > 0
      ? config.DIRECT_URL.trim()
      : undefined;

  const jwtAccessSecret =
    typeof config.JWT_ACCESS_SECRET === 'string' && config.JWT_ACCESS_SECRET.trim().length > 0
      ? config.JWT_ACCESS_SECRET.trim()
      : undefined;

  const jwtRefreshSecret =
    typeof config.JWT_REFRESH_SECRET === 'string' && config.JWT_REFRESH_SECRET.trim().length > 0
      ? config.JWT_REFRESH_SECRET.trim()
      : undefined;

  const ticketCredentialSecret =
    typeof config.TICKET_CREDENTIAL_SECRET === 'string' &&
    config.TICKET_CREDENTIAL_SECRET.trim().length > 0
      ? config.TICKET_CREDENTIAL_SECRET.trim()
      : undefined;

  if (nodeEnv === 'production') {
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required in production');
    }
    if (!jwtAccessSecret || jwtAccessSecret.length < 32) {
      throw new Error('JWT_ACCESS_SECRET (>= 32 chars) is required in production');
    }
    if (!jwtRefreshSecret || jwtRefreshSecret.length < 32) {
      throw new Error('JWT_REFRESH_SECRET (>= 32 chars) is required in production');
    }
    if (!ticketCredentialSecret || ticketCredentialSecret.length < 32) {
      throw new Error('TICKET_CREDENTIAL_SECRET (>= 32 chars) is required in production');
    }
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: directUrl,
    JWT_ACCESS_SECRET: jwtAccessSecret ?? 'dev-only-jwt-access-secret-change-me-32chars',
    JWT_REFRESH_SECRET: jwtRefreshSecret ?? 'dev-only-jwt-refresh-secret-change-me-32chars',
    JWT_ACCESS_TTL: String(config.JWT_ACCESS_TTL ?? '15m'),
    JWT_REFRESH_TTL: String(config.JWT_REFRESH_TTL ?? '7d'),
    TICKET_CREDENTIAL_SECRET:
      ticketCredentialSecret ?? 'dev-only-ticket-credential-secret-change-me-32',
    CORS_ORIGINS: String(config.CORS_ORIGINS ?? 'http://localhost:8081'),
    PAYMENT_PROVIDER: String(config.PAYMENT_PROVIDER ?? 'manual'),
    PAYMENT_WEBHOOK_SECRET:
      typeof config.PAYMENT_WEBHOOK_SECRET === 'string' &&
      config.PAYMENT_WEBHOOK_SECRET.trim().length > 0
        ? config.PAYMENT_WEBHOOK_SECRET.trim()
        : undefined,
    MANUAL_PAYMENT_CHANNEL: String(
      config.MANUAL_PAYMENT_CHANNEL ?? 'Commercial Bank of Ethiopia (CBE) / Telebirr',
    ),
    MANUAL_PAYMENT_ACCOUNT_NAME: String(
      config.MANUAL_PAYMENT_ACCOUNT_NAME ?? 'GatePass Events Escrow',
    ),
    MANUAL_PAYMENT_ACCOUNT_NUMBER: String(
      config.MANUAL_PAYMENT_ACCOUNT_NUMBER ?? '1000123456789',
    ),
    STORAGE_PROVIDER: String(config.STORAGE_PROVIDER ?? 'cloudinary'),
    STORAGE_CLOUD_NAME:
      typeof config.STORAGE_CLOUD_NAME === 'string' ? config.STORAGE_CLOUD_NAME.trim() : undefined,
    STORAGE_API_KEY:
      typeof config.STORAGE_API_KEY === 'string' ? config.STORAGE_API_KEY.trim() : undefined,
    STORAGE_API_SECRET:
      typeof config.STORAGE_API_SECRET === 'string' ? config.STORAGE_API_SECRET.trim() : undefined,
    NOTIFICATION_PROVIDER: String(config.NOTIFICATION_PROVIDER ?? 'mock'),
  };
}
