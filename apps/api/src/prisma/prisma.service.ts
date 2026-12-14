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
    await this.$connect();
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
