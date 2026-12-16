import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@gatepass/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/auth/public.decorator';
import { Roles } from '../../common/auth/roles.decorator';
import { ManualConfirmPaymentDto } from './dto/manual-confirm-payment.dto';
import { ManualRejectPaymentDto } from './dto/manual-reject-payment.dto';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { SubmitPaymentProofDto } from './dto/submit-payment-proof.dto';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @Post('bookings/:bookingId/payment-intents')
  @ApiOperation({ summary: 'Initiate payment for a pending booking through configured adapter' })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  initiate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.paymentsService.initiatePayment(user, bookingId, idempotencyKey);
  }

  @ApiBearerAuth()
  @Get('payments/:paymentId')
  @ApiOperation({ summary: 'Retrieve own payment status' })
  getPayment(@CurrentUser() user: AuthenticatedUser, @Param('paymentId') paymentId: string) {
    return this.paymentsService.getPayment(user, paymentId);
  }

  @ApiBearerAuth()
  @Post('payments/:paymentId/proof')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit payment transfer screenshot & reference for manual organizer verification',
  })
  submitProof(
    @CurrentUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: SubmitPaymentProofDto,
  ) {
    return this.paymentsService.submitPaymentProof(user, paymentId, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @Get('organizer/events/:eventId/payments')
  @ApiOperation({ summary: 'List payments and submitted receipt proofs for an owned event' })
  listEventPayments(@CurrentUser() user: AuthenticatedUser, @Param('eventId') eventId: string) {
    return this.paymentsService.listEventPayments(user, eventId);
  }

  @ApiBearerAuth()
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @Post('organizer/payments/:paymentId/manual-confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm a manual payment with audited evidence and issue tickets atomically',
  })
  manualConfirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: ManualConfirmPaymentDto,
  ) {
    return this.paymentsService.confirmManualPayment(user, paymentId, dto);
  }

  @ApiBearerAuth()
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @Post('organizer/payments/:paymentId/manual-reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject a manual payment proof and release reserved inventory',
  })
  manualReject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: ManualRejectPaymentDto,
  ) {
    return this.paymentsService.rejectManualPayment(user, paymentId, dto);
  }

  @Public()
  @Post('webhooks/payments/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verified payment provider callback webhook' })
  webhook(
    @Param('provider') provider: string,
    @Body() dto: PaymentWebhookDto,
    @Headers('x-webhook-signature') signature?: string,
  ) {
    return this.paymentsService.handleWebhook(provider, dto, JSON.stringify(dto), signature);
  }
}
