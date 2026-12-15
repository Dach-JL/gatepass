import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { Role as PrismaRole, UserStatus as PrismaUserStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import type { StringValue } from 'ms';
import {
  AccessTokenPayload,
  RefreshTokenPayload,
} from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { PasswordService } from './password.service';

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    phone: string | null;
    emailVerifiedAt: Date | null;
    status: UserStatus;
    roles: Role[];
  };
}

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
  ) {}

  normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async register(dto: RegisterDto, meta: SessionMeta = {}): Promise<AuthResponse> {
    const email = this.normalizeEmail(dto.email);

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'An account with this email already exists',
        HttpStatus.CONFLICT,
      );
    }

    const passwordHash = await this.passwordService.hashPassword(dto.password);
    const rolesToAssign: PrismaRole[] = [PrismaRole.ATTENDEE];
    if (dto.registerAsOrganizer) {
      rolesToAssign.push(PrismaRole.ORGANIZER);
    }

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          passwordHash,
          displayName: dto.displayName.trim(),
          phone: dto.phone?.trim() ?? null,
          status: PrismaUserStatus.ACTIVE,
          roles: {
            create: rolesToAssign.map((role) => ({ role })),
          },
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          phone: true,
          emailVerifiedAt: true,
          status: true,
          roles: { select: { role: true } },
        },
      });

      await this.auditService.log(
        {
          actorUserId: created.id,
          action: 'USER_REGISTERED',
          entityType: 'User',
          entityId: created.id,
          metadata: { roles: rolesToAssign },
        },
        tx,
      );

      return created;
    });

    const roles = user.roles.map((r) => r.role as Role);
    const tokens = await this.issueTokenPair(user.id, user.email, roles, randomUUID(), meta);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        phone: user.phone,
        emailVerifiedAt: user.emailVerifiedAt,
        status: user.status as UserStatus,
        roles,
      },
    };
  }

  async login(dto: LoginDto, meta: SessionMeta = {}): Promise<AuthResponse> {
    const email = this.normalizeEmail(dto.email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        displayName: true,
        phone: true,
        emailVerifiedAt: true,
        status: true,
        roles: { select: { role: true } },
      },
    });

    if (!user) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid email or password',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const valid = await this.passwordService.verifyPassword(user.passwordHash, dto.password);
    if (!valid) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid email or password',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (user.status === PrismaUserStatus.SUSPENDED) {
      throw new AppException(ErrorCode.FORBIDDEN, 'Account is suspended', HttpStatus.FORBIDDEN);
    }

    const roles = user.roles.map((r) => r.role as Role);
    const tokens = await this.issueTokenPair(user.id, user.email, roles, randomUUID(), meta);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        phone: user.phone,
        emailVerifiedAt: user.emailVerifiedAt,
        status: user.status as UserStatus,
        roles,
      },
    };
  }

  async refresh(refreshToken: string, meta: SessionMeta = {}): Promise<AuthResponse> {
    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid or expired refresh token',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.familyId) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid refresh token payload',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const tokenHash = this.passwordService.hashToken(refreshToken);
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            phone: true,
            emailVerifiedAt: true,
            status: true,
            roles: { select: { role: true } },
          },
        },
      },
    });

    if (!session) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Refresh session not found',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Reuse detection: if an already-revoked token is replayed, revoke the entire token family.
    if (session.revokedAt !== null) {
      await this.prisma.refreshSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditService.log({
        actorUserId: session.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        entityType: 'RefreshSession',
        entityId: session.id,
        metadata: { familyId: session.familyId },
      });

      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Refresh token reuse detected; session revoked',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (session.expiresAt <= new Date()) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Refresh session expired',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (session.user.status === PrismaUserStatus.SUSPENDED) {
      throw new AppException(ErrorCode.FORBIDDEN, 'Account is suspended', HttpStatus.FORBIDDEN);
    }

    // Rotate: revoke current session and issue a new one in the same family
    await this.prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const roles = session.user.roles.map((r) => r.role as Role);
    const tokens = await this.issueTokenPair(
      session.user.id,
      session.user.email,
      roles,
      session.familyId,
      meta,
    );

    return {
      ...tokens,
      user: {
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        phone: session.user.phone,
        emailVerifiedAt: session.user.emailVerifiedAt,
        status: session.user.status as UserStatus,
        roles,
      },
    };
  }

  async logout(refreshToken: string): Promise<{ message: string }> {
    const tokenHash = this.passwordService.hashToken(refreshToken);
    await this.prisma.refreshSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { message: 'Logged out successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, status: true },
    });

    if (user && user.status === PrismaUserStatus.ACTIVE) {
      const rawToken = this.passwordService.generateOpaqueToken(32);
      const tokenHash = this.passwordService.hashToken(rawToken);

      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });

      // Mock notification provider for MVP: log event metadata without exposing raw tokens in prod.
      this.logger.log(`Password reset initiated for userId=${user.id}`);
    }

    // Always return the same response to prevent account enumeration.
    return {
      message: 'If an account with that email exists, password reset instructions have been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = this.passwordService.hashToken(dto.token);
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (!resetRecord || resetRecord.usedAt !== null || resetRecord.expiresAt <= new Date()) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid or expired password reset token',
        HttpStatus.BAD_REQUEST,
      );
    }

    const passwordHash = await this.passwordService.hashPassword(dto.newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: now },
      });

      await tx.refreshSession.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.auditService.log(
        {
          actorUserId: resetRecord.userId,
          action: 'PASSWORD_RESET_COMPLETED',
          entityType: 'User',
          entityId: resetRecord.userId,
        },
        tx,
      );
    });

    return { message: 'Password has been reset successfully. Please sign in again.' };
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    roles: Role[],
    familyId: string,
    meta: SessionMeta,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const accessSecret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessTtl = this.configService.get<string>('JWT_ACCESS_TTL', '15m') as StringValue;
    const refreshTtl = this.configService.get<string>('JWT_REFRESH_TTL', '7d') as StringValue;

    const accessPayload: AccessTokenPayload = {
      sub: userId,
      email,
      roles,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: userId,
      jti: randomUUID(),
      familyId,
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: accessSecret,
        expiresIn: accessTtl,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: refreshSecret,
        expiresIn: refreshTtl,
      }),
    ]);

    const tokenHash = this.passwordService.hashToken(refreshToken);

    await this.prisma.refreshSession.create({
      data: {
        userId,
        tokenHash,
        familyId,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
        expiresAt: new Date(Date.now() + DEFAULT_REFRESH_TTL_MS),
      },
    });

    return { accessToken, refreshToken };
  }
}
