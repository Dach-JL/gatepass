export interface AppConfig {
  NODE_ENV: string;
  PORT: number;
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

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    CORS_ORIGINS: String(config.CORS_ORIGINS ?? 'http://localhost:8081'),
    PAYMENT_PROVIDER: String(config.PAYMENT_PROVIDER ?? 'manual'),
    STORAGE_PROVIDER: String(config.STORAGE_PROVIDER ?? 'cloudinary'),
    NOTIFICATION_PROVIDER: String(config.NOTIFICATION_PROVIDER ?? 'mock'),
  };
}
