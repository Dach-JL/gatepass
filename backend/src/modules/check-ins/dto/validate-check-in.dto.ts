import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ValidateCheckInDto {
  @ApiProperty({ description: 'Opaque QR credential scanned from attendee ticket' })
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  credential!: string;

  @ApiPropertyOptional({ description: 'Optional scanner device identifier' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceReference?: string;

  @ApiPropertyOptional({ description: 'Optional client-generated request ID for tracing' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  clientRequestId?: string;
}
