import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Roles(Role.ORGANIZER, Role.ADMIN)
@Controller('organizer/events/:eventId/analytics')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Get sales, inventory, and attendance analytics for an owned event' })
  getAnalytics(@CurrentUser() user: AuthenticatedUser, @Param('eventId') eventId: string) {
    return this.reportsService.getEventAnalytics(user, eventId);
  }
}
