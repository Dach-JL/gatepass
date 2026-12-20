import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateEventDto {
  @ApiProperty({ example: 'Addis Tech Summit 2026' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @ApiProperty({ example: 'Annual engineering and startup conference in Addis Ababa.' })
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description!: string;

  @ApiProperty({ example: 'Technology' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  category!: string;

  @ApiProperty({ example: 'Millennium Hall' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  venueName!: string;

  @ApiProperty({ example: 'Bole Sub-City, Africa Avenue' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  address!: string;

  @ApiProperty({ example: 'Addis Ababa' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city!: string;

  @ApiProperty({ example: 'ET' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  country!: string;

  @ApiProperty({ example: '2026-12-28T06:00:00.000Z' })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ example: '2026-12-28T14:00:00.000Z' })
  @IsDateString()
  endsAt!: string;

  @ApiProperty({ example: 'Africa/Addis_Ababa' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  timezone!: string;

  @ApiProperty({ minimum: 1, example: 500 })
  @IsInt()
  @Min(1)
  capacity!: number;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/demo/image/upload/poster.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  posterUrl?: string;

  @ApiPropertyOptional({ example: 'Free cancellation up to 24 hours before start.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  cancellationPolicy?: string;

  @ApiPropertyOptional({ example: 'Commercial Bank of Ethiopia (CBE) / Telebirr' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  paymentChannel?: string;

  @ApiPropertyOptional({ example: 'Addis Events Collective' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  paymentAccountName?: string;

  @ApiPropertyOptional({ example: '1000123456789' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  paymentAccountNumber?: string;
}
