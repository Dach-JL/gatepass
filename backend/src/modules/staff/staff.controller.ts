import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { AssignStaffDto } from './dto/assign-staff.dto';
import { StaffService } from './staff.service';

@ApiTags('staff-management')
@ApiBearerAuth()
@Roles(Role.ORGANIZER, Role.ADMIN)
@Controller('organizer/events/:eventId/staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  @ApiOperation({ summary: 'List active entry staff assigned to an owned event' })
  list(@CurrentUser() user: AuthenticatedUser, @Param('eventId') eventId: string) {
    return this.staffService.listEventStaff(user, eventId);
  }

  @Post()
  @ApiOperation({ summary: 'Assign an eligible user as entry staff for an owned event' })
  assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Body() dto: AssignStaffDto,
  ) {
    return this.staffService.assignStaff(user, eventId, dto);
  }

  @Delete(':userId')
  @ApiOperation({ summary: 'Revoke a staff assignment for an owned event' })
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Param('userId') staffUserId: string,
  ) {
    return this.staffService.revokeStaff(user, eventId, staffUserId);
  }
}
