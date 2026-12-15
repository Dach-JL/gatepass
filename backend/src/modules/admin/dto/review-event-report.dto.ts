import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EventReportStatus } from '@gatepass/shared';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ReviewEventReportDto {
  @ApiProperty({ enum: [EventReportStatus.UNDER_REVIEW, EventReportStatus.RESOLVED, EventReportStatus.DISMISSED] })
  @IsEnum(EventReportStatus)
  status!: EventReportStatus;

  @ApiProperty({ example: 'Verified complaint and suspended misleading event listing.' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reviewNote!: string;

  @ApiPropertyOptional({
    description: 'Optionally cancel the reported event as part of moderation',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  cancelEvent?: boolean;
}
