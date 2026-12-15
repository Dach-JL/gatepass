import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CancelEventDto {
  @ApiProperty({ example: 'Venue unavailable due to unforeseen maintenance.' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}
