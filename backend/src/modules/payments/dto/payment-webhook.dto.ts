import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsString, Length, Min, MinLength } from 'class-validator';

export class PaymentWebhookDto {
  @ApiProperty({ example: 'evt_provider_12345' })
  @IsString()
  @MinLength(3)
  eventId!: string;

  @ApiProperty({ example: 'MAN-GP-7K4M2Q-1A2B3C4D' })
  @IsString()
  @MinLength(3)
  providerReference!: string;

  @ApiProperty({ example: 'GP-7K4M2Q' })
  @IsString()
  @MinLength(3)
  bookingReference!: string;

  @ApiProperty({ example: 50000 })
  @IsInt()
  @Min(0)
  amountMinor!: number;

  @ApiProperty({ example: 'ETB' })
  @IsString()
  @Length(3, 3)
  currency!: string;

  @ApiProperty({ enum: ['SUCCEEDED', 'FAILED'] })
  @IsIn(['SUCCEEDED', 'FAILED'])
  status!: 'SUCCEEDED' | 'FAILED';
}
