import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { AdminPendingCounts } from "@/components/app-sidebar";
import { BookingStatus, PaymentStatus, RequestStatus, RequestType } from "@/app/generated/prisma";

const AWAITING_SLIP_REVIEW = [
  { status: BookingStatus.PAYMENT_REVIEW },
  { payment: { status: PaymentStatus.UNDER_REVIEW } },
] as const;

// Same queue as /admin/payments and /admin/requests; a cart counts as one payment.
// cache(): the layout (sidebar badges) and the dashboard share one query per request.
export const getPendingCounts = cache(async (): Promise<AdminPendingCounts> => {
  const [singlePayments, groupPayments, requests] = await Promise.all([
    prisma.booking.count({ where: { bookingGroupId: null, OR: [...AWAITING_SLIP_REVIEW] } }),
    prisma.bookingGroup.count({
      where: {
        OR: [
          { payment: { status: PaymentStatus.UNDER_REVIEW } },
          { bookings: { some: { status: BookingStatus.PAYMENT_REVIEW } } },
        ],
      },
    }),
    prisma.changeRequest.count({
      where: {
        OR: [
          { status: RequestStatus.PENDING },
          { type: RequestType.CANCELLATION, status: RequestStatus.APPROVED }, // waiting for refund
        ],
      },
    }),
  ]);
  return { payments: singlePayments + groupPayments, requests };
});
