import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { CheckInsService } from './check-ins.service';
import { ValidateCheckInDto } from './dto/validate-check-in.dto';

@ApiTags('staff-check-ins')
@ApiBearerAuth()
@Roles(Role.STAFF, Role.ADMIN)
@Controller('staff/events')
export class CheckInsController {
  constructor(private readonly checkInsService: CheckInsService) {}

  @Get()
  @ApiOperation({ summary: 'List published events assigned to the authenticated entry staff' })
  listAssignedEvents(@CurrentUser() user: AuthenticatedUser) {
    return this.checkInsService.listAssignedEvents(user);
  }

  @Post(':eventId/check-ins/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate scanned QR credential and perform atomic check-in' })
  validate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Body() dto: ValidateCheckInDto,
  ) {
    return this.checkInsService.validateAndCheckIn(user, eventId, dto);
  }

  @Get(':eventId/check-ins')
  @ApiOperation({ summary: 'View authorized scan history for an assigned event' })
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.checkInsService.listEventCheckIns(
      user,
      eventId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
    );
  }
}
