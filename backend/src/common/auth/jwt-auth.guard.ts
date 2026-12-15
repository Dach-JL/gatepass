import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../errors/app.exception';
import type { AccessTokenPayload } from './authenticated-user.interface';
import type { AuthenticatedRequest } from './current-user.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.header('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Missing or invalid authorization header',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Missing access token',
        HttpStatus.UNAUTHORIZED,
      );
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid or expired access token',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid access token payload',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        roles: { select: { role: true } },
      },
    });

    if (!user) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Account no longer exists',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Account is suspended',
        HttpStatus.FORBIDDEN,
      );
    }

    request.user = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status as UserStatus,
      roles: user.roles.map((r) => r.role as Role),
    };

    return true;
  }
}
