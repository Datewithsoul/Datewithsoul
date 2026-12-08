import { BookingStatus, type Prisma } from "@/app/generated/prisma";

type Filters = { q?: string | null; status?: string | null; from?: string | null; to?: string | null };

// "yyyy-mm-dd" from <input type="date"> as UTC midnight, the form ClassEvent.date is stored in
function parseDay(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(day.getTime()) ? undefined : day;
}

/** Booking filter shared by /admin/bookings and its Excel export, from the page's `q` / `status` / `from` / `to` params. */
export function buildAdminBookingWhere({ q, status, from, to }: Filters) {
  const where: Prisma.BookingWhereInput = {};

  if (q) {
    where.OR = [
      { user: { name: { contains: q, mode: "insensitive" } } },
      { user: { lineName: { contains: q, mode: "insensitive" } } },
      { user: { phone: { contains: q, mode: "insensitive" } } },
      { id: { contains: q, mode: "insensitive" } },
    ];
  }

  if (status && status !== "ALL" && Object.values(BookingStatus).includes(status as BookingStatus)) {
    where.status = status as BookingStatus;
  }

  // from/to are inclusive class dates (วันเรียน)
  const fromDay = parseDay(from);
  const toDay = parseDay(to);
  if (fromDay || toDay) where.classEvent = { date: { gte: fromDay, lte: toDay } };

  return where;
}
