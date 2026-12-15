import { HttpStatus } from '@nestjs/common';
import { BookingStatus, ErrorCode } from '@gatepass/shared';
import { AppException } from '../../common/errors/app.exception';

const ALLOWED_BOOKING_TRANSITIONS: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  [BookingStatus.PENDING_PAYMENT]: [
    BookingStatus.CONFIRMED,
    BookingStatus.EXPIRED,
    BookingStatus.CANCELLED,
    BookingStatus.PAYMENT_FAILED,
  ],
  [BookingStatus.CONFIRMED]: [
    BookingStatus.COMPLETED,
    BookingStatus.CANCELLED,
    BookingStatus.REFUND_PENDING,
  ],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.EXPIRED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.PAYMENT_FAILED]: [],
  [BookingStatus.REFUND_PENDING]: [BookingStatus.REFUNDED],
  [BookingStatus.REFUNDED]: [],
};

export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_BOOKING_TRANSITIONS[from].includes(to);
}

export function assertBookingTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransitionBooking(from, to)) {
    throw new AppException(
      ErrorCode.CONFLICT,
      `Invalid booking state transition from ${from} to ${to}`,
      HttpStatus.CONFLICT,
    );
  }
}
