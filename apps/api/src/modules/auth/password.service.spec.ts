import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await service.hashPassword('GatePassSecure123!');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(service.verifyPassword(hash, 'GatePassSecure123!')).resolves.toBe(true);
    await expect(service.verifyPassword(hash, 'WrongPassword!')).resolves.toBe(false);
  });

  it('produces deterministic SHA-256 hashes for tokens', () => {
    const a = service.hashToken('opaque-token-value');
    const b = service.hashToken('opaque-token-value');
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it('generates distinct random opaque tokens', () => {
    const t1 = service.generateOpaqueToken();
    const t2 = service.generateOpaqueToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(32);
  });
});
