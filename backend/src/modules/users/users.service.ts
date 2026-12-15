import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

export interface UserProfileResponse {
  id: string;
  email: string;
  displayName: string;
  phone: string | null;
  emailVerifiedAt: Date | null;
  status: UserStatus;
  roles: Role[];
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string): Promise<UserProfileResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        phone: true,
        emailVerifiedAt: true,
        status: true,
        createdAt: true,
        roles: { select: { role: true } },
      },
    });

    if (!user) {
      throw new AppException(ErrorCode.NOT_FOUND, 'User not found', HttpStatus.NOT_FOUND);
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      phone: user.phone,
      emailVerifiedAt: user.emailVerifiedAt,
      status: user.status as UserStatus,
      roles: user.roles.map((r) => r.role as Role),
      createdAt: user.createdAt,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<UserProfileResponse> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.displayName !== undefined ? { displayName: dto.displayName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        phone: true,
        emailVerifiedAt: true,
        status: true,
        createdAt: true,
        roles: { select: { role: true } },
      },
    });

    return {
      id: updated.id,
      email: updated.email,
      displayName: updated.displayName,
      phone: updated.phone,
      emailVerifiedAt: updated.emailVerifiedAt,
      status: updated.status as UserStatus,
      roles: updated.roles.map((r) => r.role as Role),
      createdAt: updated.createdAt,
    };
  }
}
