import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitPaymentProofDto {
  @ApiProperty({
    description:
      'Payment receipt screenshot as a base64 image data URL (data:image/jpeg|png|webp;base64,...) or HTTPS URL',
    example: 'data:image/jpeg;base64,/9j/4AAQSkZJRg...',
  })
  @IsString()
  @MinLength(12)
  @MaxLength(2_200_000)
  proofImageUrl!: string;

  @ApiPropertyOptional({ example: 'FT26350ABCD123' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  transactionReference?: string;

  @ApiPropertyOptional({ example: 'Paid via Telebirr transfer.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
