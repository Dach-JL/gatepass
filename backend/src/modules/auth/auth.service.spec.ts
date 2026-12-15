import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
    refreshSession: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    passwordResetToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };
  let jwtService: JwtService;
  let passwordService: PasswordService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      refreshSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      passwordResetToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };

    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    jwtService = new JwtService();
    passwordService = new PasswordService();

    const configMap: Record<string, string> = {
      JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-characters-long',
      JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-characters-long',
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '7d',
    };

    const configService = {
      get: jest.fn((key: string, fallback?: string) => configMap[key] ?? fallback),
      getOrThrow: jest.fn((key: string) => configMap[key]),
    } as unknown as ConfigService;

    authService = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      configService,
      passwordService,
      auditService as unknown as AuditService,
    );
  });

  it('rejects duplicate email registration with CONFLICT', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing_1' });

    await expect(
      authService.register({
        email: '  Test@Example.com ',
        password: 'Password123!',
        displayName: 'Test User',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'test@example.com' },
      select: { id: true },
    });
  });

  it('registers a user, hashes password, audits, and returns tokens', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'user_1',
      email: 'new@example.com',
      displayName: 'New User',
      phone: null,
      emailVerifiedAt: null,
      status: UserStatus.ACTIVE,
      roles: [{ role: Role.ATTENDEE }, { role: Role.ORGANIZER }],
    });
    prisma.refreshSession.create.mockResolvedValue({ id: 'sess_1' });

    const res = await authService.register({
      email: 'New@Example.com',
      password: 'StrongPassword123!',
      displayName: 'New User',
      registerAsOrganizer: true,
    });

    expect(res.accessToken).toBeDefined();
    expect(res.refreshToken).toBeDefined();
    expect(res.user.roles).toEqual([Role.ATTENDEE, Role.ORGANIZER]);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_REGISTERED', entityId: 'user_1' }),
      expect.anything(),
    );
  });

  it('blocks login for suspended accounts with FORBIDDEN', async () => {
    const hash = await passwordService.hashPassword('StrongPassword123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'user_suspended',
      email: 'suspended@example.com',
      passwordHash: hash,
      displayName: 'Suspended',
      phone: null,
      emailVerifiedAt: null,
      status: UserStatus.SUSPENDED,
      roles: [{ role: Role.ATTENDEE }],
    });

    await expect(
      authService.login({
        email: 'suspended@example.com',
        password: 'StrongPassword123!',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('revokes entire token family when a revoked refresh token is reused', async () => {
    const token = await jwtService.signAsync(
      { sub: 'user_1', jti: 'jti_1', familyId: 'fam_1', type: 'refresh' },
      { secret: 'test-refresh-secret-at-least-32-characters-long', expiresIn: '7d' },
    );

    prisma.refreshSession.findUnique.mockResolvedValue({
      id: 'sess_old',
      userId: 'user_1',
      familyId: 'fam_1',
      revokedAt: new Date(Date.now() - 10_000),
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user_1',
        email: 'user@example.com',
        displayName: 'User',
        phone: null,
        emailVerifiedAt: null,
        status: UserStatus.ACTIVE,
        roles: [{ role: Role.ATTENDEE }],
      },
    });

    await expect(authService.refresh(token)).rejects.toBeInstanceOf(AppException);

    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam_1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REFRESH_TOKEN_REUSE_DETECTED' }),
    );
  });

  it('returns identical forgot-password message whether account exists or not', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    const nonExistentRes = await authService.forgotPassword({ email: 'nobody@example.com' });

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'user_1', status: UserStatus.ACTIVE });
    prisma.passwordResetToken.create.mockResolvedValue({ id: 'rst_1' });
    const existingRes = await authService.forgotPassword({ email: 'real@example.com' });

    expect(nonExistentRes.message).toBe(existingRes.message);
  });
});
