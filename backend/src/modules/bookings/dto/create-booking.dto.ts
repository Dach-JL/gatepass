import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateBookingItemDto {
  @ApiProperty({ example: 'clx_ticket_type_id' })
  @IsString()
  @MinLength(1)
  ticketTypeId!: string;

  @ApiProperty({ minimum: 1, maximum: 10, example: 2 })
  @IsInt()
  @Min(1)
  @Max(10)
  quantity!: number;
}

export class CreateBookingDto {
  @ApiProperty({ example: 'clx_event_id' })
  @IsString()
  @MinLength(1)
  eventId!: string;

  @ApiProperty({ type: [CreateBookingItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CreateBookingItemDto)
  items!: CreateBookingItemDto[];
}
