import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;
  let prismaMock: { ping: jest.Mock };

  beforeEach(async () => {
    prismaMock = { ping: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: prismaMock }],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns ok status and ISO timestamp', () => {
    const result = controller.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('gatepass-api');
    expect(() => new Date(result.timestamp).toISOString()).not.toThrow();
  });

  it('returns ready when database ping succeeds', async () => {
    prismaMock.ping.mockResolvedValue(true);
    const result = await controller.ready();
    expect(result.status).toBe('ready');
    expect(result.database).toBe('connected');
  });

  it('throws 503 when database ping fails', async () => {
    prismaMock.ping.mockResolvedValue(false);
    await expect(controller.ready()).rejects.toThrow('Database is not ready');
  });
});
