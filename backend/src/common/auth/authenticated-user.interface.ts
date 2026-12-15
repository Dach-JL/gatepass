import { Role, UserStatus } from '@gatepass/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  roles: Role[];
  status: UserStatus;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: Role[];
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  familyId: string;
  type: 'refresh';
}
