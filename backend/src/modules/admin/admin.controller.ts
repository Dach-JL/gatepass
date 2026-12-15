import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EventReportStatus, Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { AdminService } from './admin.service';
import { CreateEventReportDto } from './dto/create-event-report.dto';
import { ReviewEventReportDto } from './dto/review-event-report.dto';
import { SuspendUserDto } from './dto/suspend-user.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Post('events/:eventId/reports')
  @ApiOperation({ summary: 'Report a published event for administrator review' })
  reportEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Body() dto: CreateEventReportDto,
  ) {
    return this.adminService.reportEvent(user, eventId, dto);
  }

  @Roles(Role.ADMIN)
  @Get('admin/reports')
  @ApiOperation({ summary: 'List reported events for moderation' })
  listReports(
    @Query('status') status?: EventReportStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.listEventReports(
      status,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
    );
  }

  @Roles(Role.ADMIN)
  @Patch('admin/reports/:reportId')
  @ApiOperation({ summary: 'Review and moderate a reported event' })
  reviewReport(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('reportId') reportId: string,
    @Body() dto: ReviewEventReportDto,
  ) {
    return this.adminService.reviewEventReport(admin, reportId, dto);
  }

  @Roles(Role.ADMIN)
  @Post('admin/users/:userId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend an abusive account and revoke active sessions' })
  suspendUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() dto: SuspendUserDto,
  ) {
    return this.adminService.suspendUser(admin, userId, dto);
  }

  @Roles(Role.ADMIN)
  @Post('admin/users/:userId/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a suspended user account' })
  reactivateUser(@CurrentUser() admin: AuthenticatedUser, @Param('userId') userId: string) {
    return this.adminService.reactivateUser(admin, userId);
  }

  @Roles(Role.ADMIN)
  @Get('admin/audit-logs')
  @ApiOperation({ summary: 'Review platform-level audit logs' })
  listAuditLogs(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.adminService.listAuditLogs(
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
    );
  }
}
