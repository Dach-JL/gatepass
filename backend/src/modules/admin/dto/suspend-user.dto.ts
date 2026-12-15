import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class SuspendUserDto {
  @ApiProperty({ example: 'Repeated fraudulent event listings.' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}
