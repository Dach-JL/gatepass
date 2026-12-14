export interface AppConfig {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  CORS_ORIGINS: string;
  PAYMENT_PROVIDER: string;
  STORAGE_PROVIDER: string;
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

  if (nodeEnv === 'production' && !databaseUrl) {
    throw new Error('DATABASE_URL is required in production');
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: directUrl,
    CORS_ORIGINS: String(config.CORS_ORIGINS ?? 'http://localhost:8081'),
    PAYMENT_PROVIDER: String(config.PAYMENT_PROVIDER ?? 'manual'),
    STORAGE_PROVIDER: String(config.STORAGE_PROVIDER ?? 'cloudinary'),
    NOTIFICATION_PROVIDER: String(config.NOTIFICATION_PROVIDER ?? 'mock'),
  };
}
