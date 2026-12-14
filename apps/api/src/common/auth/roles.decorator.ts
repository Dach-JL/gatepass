import { SetMetadata } from '@nestjs/common';
import { Role } from '@gatepass/shared';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
