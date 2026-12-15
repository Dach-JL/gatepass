import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@gatepass/shared';
import { MediaService } from './media.service';

describe('MediaService', () => {
  const createService = (config: Record<string, string | undefined>) =>
    new MediaService({
      get: jest.fn((key: string) => config[key]),
    } as unknown as ConfigService);

  it('generates valid Cloudinary signed upload parameters', () => {
    const service = createService({
      STORAGE_CLOUD_NAME: 'demo-cloud',
      STORAGE_API_KEY: 'key_123',
      STORAGE_API_SECRET: 'secret_abc',
    });

    const result = service.createPosterUploadSignature('org_42', {
      mimeType: 'image/jpeg',
      fileSizeBytes: 500_000,
    });

    expect(result.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(result.folder).toBe('gatepass/posters/org_42');
    expect(result.signature).toHaveLength(40); // SHA-1 hex
  });

  it('throws 503 when Cloudinary credentials are missing', () => {
    const service = createService({});
    expect(() =>
      service.createPosterUploadSignature('org_42', {
        mimeType: 'image/png',
        fileSizeBytes: 100_000,
      }),
    ).toThrow('Cloudinary storage credentials are not configured');
  });

  it('rejects non-HTTPS poster URLs', () => {
    const service = createService({});
    expect(() => service.assertValidPosterUrl('http://example.com/poster.jpg')).toThrow(
      'posterUrl must use HTTPS',
    );
    expect(() => service.assertValidPosterUrl('not-a-url')).toThrow();
    expect(() =>
      service.assertValidPosterUrl('https://res.cloudinary.com/demo/image/upload/p.jpg'),
    ).not.toThrow();
  });

  it('rejects oversized poster uploads', () => {
    const service = createService({
      STORAGE_CLOUD_NAME: 'demo',
      STORAGE_API_KEY: 'key',
      STORAGE_API_SECRET: 'secret',
    });

    try {
      service.createPosterUploadSignature('org_1', {
        mimeType: 'image/webp',
        fileSizeBytes: 10 * 1024 * 1024,
      });
      fail('Expected validation error');
    } catch (err) {
      expect(err).toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
    }
  });
});
