import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ManualRejectPaymentDto {
  @ApiProperty({ example: 'Transfer reference not found on organizer statement.' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
