import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class AssignStaffDto {
  @ApiPropertyOptional({ example: 'staff@gatepass.local' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: 'clx_user_id' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  userId?: string;
}
