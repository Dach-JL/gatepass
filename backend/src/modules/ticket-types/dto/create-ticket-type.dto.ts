import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TicketTypeStatus } from '@gatepass/shared';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateTicketTypeDto {
  @ApiProperty({ example: 'General Admission' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'Standard entry to main hall.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({
    description: 'Unit price in integer minor units (e.g. 50000 = 500.00 ETB, 0 for free)',
    minimum: 0,
    example: 50000,
  })
  @IsInt()
  @Min(0)
  priceMinor!: number;

  @ApiProperty({ description: 'ISO-4217 3-letter currency code', example: 'ETB' })
  @IsString()
  @Length(3, 3)
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter uppercase ISO code' })
  currency!: string;

  @ApiProperty({ minimum: 1, example: 200 })
  @IsInt()
  @Min(1)
  quantityTotal!: number;

  @ApiPropertyOptional({ example: '2026-12-15T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  salesStartAt?: string;

  @ApiPropertyOptional({ example: '2026-12-28T05:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  salesEndAt?: string;

  @ApiPropertyOptional({ enum: TicketTypeStatus, default: TicketTypeStatus.ACTIVE })
  @IsOptional()
  @IsEnum(TicketTypeStatus)
  status?: TicketTypeStatus;
}
