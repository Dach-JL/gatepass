import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { EventsService } from './events.service';
import { OrganizerEventsController } from './organizer-events.controller';
import { PublicEventsController } from './public-events.controller';

@Module({
  imports: [MediaModule],
  controllers: [PublicEventsController, OrganizerEventsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
