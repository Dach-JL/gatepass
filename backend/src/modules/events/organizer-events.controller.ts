import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { CancelEventDto } from './dto/cancel-event.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { ListEventsQueryDto } from './dto/list-events-query.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventsService } from './events.service';

@ApiTags('organizer-events')
@ApiBearerAuth()
@Roles(Role.ORGANIZER, Role.ADMIN)
@Controller('organizer/events')
export class OrganizerEventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  @ApiOperation({ summary: 'List events owned by the authenticated organizer' })
  listMine(@CurrentUser() user: AuthenticatedUser, @Query() query: ListEventsQueryDto) {
    return this.eventsService.listOrganizerEvents(user, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new draft event' })
  createDraft(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateEventDto) {
    return this.eventsService.createDraft(user, dto);
  }

  @Patch(':eventId')
  @ApiOperation({ summary: 'Update an owned draft or permitted fields of a published event' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Body() dto: UpdateEventDto,
  ) {
    return this.eventsService.updateEvent(user, eventId, dto);
  }

  @Post(':eventId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate and publish an owned draft event' })
  publish(@CurrentUser() user: AuthenticatedUser, @Param('eventId') eventId: string) {
    return this.eventsService.publishEvent(user, eventId);
  }

  @Post(':eventId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a published event with a recorded reason' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('eventId') eventId: string,
    @Body() dto: CancelEventDto,
  ) {
    return this.eventsService.cancelEvent(user, eventId, dto);
  }
}
