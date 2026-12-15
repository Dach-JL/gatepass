import { Module } from '@nestjs/common';
import { TicketsModule } from '../tickets/tickets.module';
import { ManualPaymentAdapter } from './manual-payment.adapter';
import { PAYMENT_ADAPTER } from './payment-adapter.interface';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [TicketsModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    {
      provide: PAYMENT_ADAPTER,
      useClass: ManualPaymentAdapter,
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
