import { BookingStatus, ErrorCode } from '@gatepass/shared';
import { assertBookingTransition, canTransitionBooking } from './booking-state-machine';

describe('BookingStateMachine', () => {
  it('allows valid booking transitions', () => {
    expect(canTransitionBooking(BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED)).toBe(true);
    expect(canTransitionBooking(BookingStatus.PENDING_PAYMENT, BookingStatus.EXPIRED)).toBe(true);
    expect(canTransitionBooking(BookingStatus.PENDING_PAYMENT, BookingStatus.CANCELLED)).toBe(true);
    expect(canTransitionBooking(BookingStatus.CONFIRMED, BookingStatus.REFUND_PENDING)).toBe(true);
    expect(canTransitionBooking(BookingStatus.REFUND_PENDING, BookingStatus.REFUNDED)).toBe(true);
  });

  it('blocks terminal and invalid transitions', () => {
    expect(canTransitionBooking(BookingStatus.EXPIRED, BookingStatus.CONFIRMED)).toBe(false);
    expect(canTransitionBooking(BookingStatus.CANCELLED, BookingStatus.CONFIRMED)).toBe(false);
    expect(canTransitionBooking(BookingStatus.CONFIRMED, BookingStatus.REFUNDED)).toBe(false);

    try {
      assertBookingTransition(BookingStatus.EXPIRED, BookingStatus.CONFIRMED);
      fail('Expected CONFLICT exception');
    } catch (err) {
      expect(err).toMatchObject({ code: ErrorCode.CONFLICT });
    }
  });
});
