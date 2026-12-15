import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateEventReportDto {
  @ApiProperty({ example: 'Suspected duplicate or misleading event listing.' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}
