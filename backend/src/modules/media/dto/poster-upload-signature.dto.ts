import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';

export const ALLOWED_POSTER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_POSTER_BYTES = 5 * 1024 * 1024; // 5 MiB

export class PosterUploadSignatureDto {
  @ApiProperty({ enum: ALLOWED_POSTER_MIME_TYPES, example: 'image/jpeg' })
  @IsIn(ALLOWED_POSTER_MIME_TYPES)
  mimeType!: (typeof ALLOWED_POSTER_MIME_TYPES)[number];

  @ApiProperty({ minimum: 1, maximum: MAX_POSTER_BYTES, example: 1024000 })
  @IsInt()
  @Min(1)
  @Max(MAX_POSTER_BYTES)
  fileSizeBytes!: number;
}
