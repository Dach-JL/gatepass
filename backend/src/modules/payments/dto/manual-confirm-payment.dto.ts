import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ManualConfirmPaymentDto {
  @ApiProperty({ example: 'BANK-TXN-20261215-99421' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  evidenceReference!: string;

  @ApiProperty({ example: 'Verified bank transfer receipt against organizer ledger.' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
