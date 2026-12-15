import { Module } from '@nestjs/common';
import { TicketsModule } from '../tickets/tickets.module';
import { BookingExpiryService } from './booking-expiry.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [TicketsModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingExpiryService],
  exports: [BookingsService, BookingExpiryService],
})
export class BookingsModule {}
