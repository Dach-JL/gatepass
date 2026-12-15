import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/public.decorator';
import { ListEventsQueryDto } from './dto/list-events-query.dto';
import { EventsService } from './events.service';

@ApiTags('events')
@Public()
@Controller('events')
export class PublicEventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  @ApiOperation({ summary: 'Browse published, non-cancelled events with filters' })
  list(@Query() query: ListEventsQueryDto) {
    return this.eventsService.listPublicEvents(query);
  }

  @Get(':eventId')
  @ApiOperation({ summary: 'View public event detail and available ticket types' })
  getDetail(@Param('eventId') eventId: string) {
    return this.eventsService.getPublicEventDetail(eventId);
  }
}
