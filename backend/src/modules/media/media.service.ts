import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@gatepass/shared';
import { createHash } from 'crypto';
import { AppException } from '../../common/errors/app.exception';
import {
  ALLOWED_POSTER_MIME_TYPES,
  MAX_POSTER_BYTES,
  PosterUploadSignatureDto,
} from './dto/poster-upload-signature.dto';

export interface CloudinarySignedUploadParams {
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  allowedFormats: string[];
  maxFileSizeBytes: number;
}

@Injectable()
export class MediaService {
  constructor(private readonly configService: ConfigService) {}

  createPosterUploadSignature(
    organizerId: string,
    dto: PosterUploadSignatureDto,
  ): CloudinarySignedUploadParams {
    if (!ALLOWED_POSTER_MIME_TYPES.includes(dto.mimeType)) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Unsupported poster MIME type. Allowed: image/jpeg, image/png, image/webp',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (dto.fileSizeBytes <= 0 || dto.fileSizeBytes > MAX_POSTER_BYTES) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `Poster file size must be between 1 byte and ${MAX_POSTER_BYTES} bytes`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const cloudName = this.configService.get<string>('STORAGE_CLOUD_NAME');
    const apiKey = this.configService.get<string>('STORAGE_API_KEY');
    const apiSecret = this.configService.get<string>('STORAGE_API_SECRET');

    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        'Cloudinary storage credentials are not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `gatepass/posters/${organizerId}`;

    // Cloudinary signed upload string: sorted params joined by '&' + api_secret, hashed with SHA-1.
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
    const signature = createHash('sha1').update(`${paramsToSign}${apiSecret}`).digest('hex');

    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      cloudName,
      apiKey,
      timestamp,
      folder,
      signature,
      allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
      maxFileSizeBytes: MAX_POSTER_BYTES,
    };
  }

  assertValidPosterUrl(posterUrl: string): void {
    let parsed: URL;
    try {
      parsed = new URL(posterUrl);
    } catch {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid posterUrl format',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (parsed.protocol !== 'https:') {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'posterUrl must use HTTPS',
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
