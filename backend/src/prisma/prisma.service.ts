import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly databaseConfigured: boolean;

  constructor(private readonly configService: ConfigService) {
    const databaseUrl = configService.get<string>('DATABASE_URL');
    super(
      databaseUrl
        ? {
            datasources: {
              db: { url: databaseUrl },
            },
          }
        : undefined,
    );
    this.databaseConfigured = Boolean(databaseUrl && databaseUrl.trim().length > 0);
  }

  async onModuleInit(): Promise<void> {
    if (!this.databaseConfigured) {
      this.logger.warn('DATABASE_URL is not set; skipping initial Prisma connection.');
      return;
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await this.$connect();
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt === maxAttempts) {
          this.logger.error(
            `Initial Prisma connection failed after ${maxAttempts} attempts; continuing with lazy reconnect: ${message}`,
          );
          return;
        }
        this.logger.warn(
          `Prisma connection attempt ${attempt}/${maxAttempts} failed (Neon may be waking up); retrying in 2s...`,
        );
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.databaseConfigured) {
      await this.$disconnect();
    }
  }

  isConfigured(): boolean {
    return this.databaseConfigured;
  }

  async ping(): Promise<boolean> {
    if (!this.databaseConfigured) {
      return false;
    }
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      this.logger.error(
        'Database readiness ping failed',
        error instanceof Error ? error.message : String(error),
      );
      return false;
    }
  }
}
