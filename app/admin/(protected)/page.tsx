import { prisma } from "@/lib/prisma";
import { ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { DashboardChart } from "@/components/dashboard-chart";
import { AdminPageHeader, AdminPrimaryLink } from "@/components/admin-page-header";
import { BookingStatusBadge } from "@/components/admin-status-badge";
import { PRICED_BOOKING_SELECT, REVENUE_BOOKING_STATUSES, paidAmountForBooking } from "@/lib/revenue";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { bangkokToday } from "@/lib/bangkok-date";
import { AdminCustomerName } from "@/components/admin-customer-name";
import { expireStaleBookings } from "@/lib/expire-bookings";
import { getPendingCounts } from "@/lib/admin-pending-counts";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CHART_MONTHS = 6;
const RECENT_BOOKINGS_LIMIT = 8;
const UPCOMING_CLASSES_LIMIT = 6;
const ALMOST_FULL_SEATS = 3;

export default async function AdminDashboard() {
  await expireStaleBookings().catch((error) => console.error("Failed to expire bookings", error));
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - (CHART_MONTHS - 1));
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const today = bangkokToday();

  const [pending, recentBookingsList, upcomingClasses, bookingsForChart, almostFullClasses] = await Promise.all([
    getPendingCounts(),
    prisma.booking.findMany({
      include: { user: true, classEvent: true },
      orderBy: { createdAt: "desc" },
      take: RECENT_BOOKINGS_LIMIT,
    }),
    prisma.classEvent.findMany({
      where: { date: { gte: today } },
      orderBy: { date: "asc" },
      take: UPCOMING_CLASSES_LIMIT,
    }),
    prisma.booking.findMany({
      where: { createdAt: { gte: sixMonthsAgo }, status: { in: REVENUE_BOOKING_STATUSES } },
      select: { createdAt: true, ...PRICED_BOOKING_SELECT },
    }),
    prisma.classEvent.count({ where: { date: { gte: today }, totalSeats: { lte: ALMOST_FULL_SEATS, gt: 0 } } }),
  ]);

  const monthNames = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const chartDataMap = new Map<string, { month: string; revenue: number; bookings: number }>(
    Array.from({ length: CHART_MONTHS }, (_, i) => {
      const d = new Date();
      d.setDate(1); // Before moving the month, so the 31st doesn't roll into the next month
      d.setMonth(d.getMonth() - (CHART_MONTHS - 1 - i));
      const monthKey = `${d.getFullYear()}-${d.getMonth()}`;
      return [monthKey, { month: monthNames[d.getMonth()], revenue: 0, bookings: 0 }];
    })
  );

  bookingsForChart.forEach(b => {
    const d = new Date(b.createdAt);
    const data = chartDataMap.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (data) {
      data.bookings += 1;
      data.revenue += paidAmountForBooking(b);
    }
  });

  const chartData = Array.from(chartDataMap.values());
  const thisMonth = chartData[chartData.length - 1];

  // Unpaid bookings expire on their own, so only work an admin can act on is listed here
  const todo = [
    { label: "สลิปรอตรวจสอบ", value: pending.payments, href: "/admin/payments" },
    { label: "คำขอจากลูกค้า", value: pending.requests, href: "/admin/requests" },
    { label: `รอบที่เหลือไม่เกิน ${ALMOST_FULL_SEATS} ที่นั่ง`, value: almostFullClasses, href: "/admin/classes" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <AdminPageHeader
        title="ภาพรวม"
        action={
          <AdminPrimaryLink href="/admin/classes/new">
            <Plus className="h-4 w-4" /> เพิ่มคอร์สเรียน
          </AdminPrimaryLink>
        }
      />

      <section aria-labelledby="todo-heading" className="flex flex-col gap-3">
        <h2 id="todo-heading" className="text-base font-semibold text-foreground">งานที่รอดำเนินการ</h2>
        <ul className="grid grid-cols-1 divide-y divide-border border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {todo.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href}
                className="flex h-full items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-accent"
              >
                <span className="text-sm text-muted-foreground">{item.label}</span>
                <span className="flex items-center gap-1.5">
                  <span className={`text-2xl font-semibold tabular-nums ${item.value > 0 ? "text-brand-red" : "text-muted-foreground"}`}>
                    {item.value.toLocaleString("th-TH")}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.9fr)]">
        <Card>
          <CardHeader className="flex flex-row items-end justify-between gap-3 border-b border-border pb-4">
            <div>
              <CardTitle className="text-base">รายได้ {CHART_MONTHS} เดือนล่าสุด</CardTitle>
              <CardDescription>
                เดือนนี้ ฿{thisMonth.revenue.toLocaleString("th-TH")} จาก {thisMonth.bookings.toLocaleString("th-TH")} การจอง
              </CardDescription>
            </div>
            <Link href="/admin/reports" className="text-sm text-muted-foreground hover:text-foreground">
              ดูรายงาน
            </Link>
          </CardHeader>
          <div className="px-3 py-4 sm:px-5">
            <DashboardChart data={chartData} dataKey="revenue" />
          </div>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-end justify-between gap-3 border-b border-border pb-4">
            <CardTitle className="text-base">รอบที่กำลังจะถึง</CardTitle>
            <Link href="/admin/classes" className="text-sm text-muted-foreground hover:text-foreground">
              ดูทั้งหมด
            </Link>
          </CardHeader>
          {upcomingClasses.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground">ยังไม่มีรอบในอนาคต</p>
          ) : (
            <ul>
              {upcomingClasses.map((item, index) => {
                const almostFull = item.totalSeats <= ALMOST_FULL_SEATS;
                return (
                  <li key={item.id} className={index === 0 ? "" : "border-t border-border"}>
                    <Link href={`/admin/classes/${item.id}/edit`} className="flex items-start justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-accent">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.date.toLocaleDateString("th-TH")} · {item.startTime}–{item.endTime}
                        </p>
                      </div>
                      <span className={`shrink-0 text-xs tabular-nums ${almostFull ? "font-semibold text-brand-red" : "text-muted-foreground"}`}>
                        {item.totalSeats === 0 ? "เต็ม" : `เหลือ ${item.totalSeats} ที่`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-end justify-between gap-3 border-b border-border pb-4">
          <CardTitle className="text-base">การจองล่าสุด</CardTitle>
          <Link href="/admin/bookings" className="text-sm text-muted-foreground hover:text-foreground">
            ดูทั้งหมด
          </Link>
        </CardHeader>
        {recentBookingsList.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">ยังไม่มีรายการจอง</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>ลูกค้า</TableHead>
                  <TableHead>คอร์ส</TableHead>
                  <TableHead>ยอด</TableHead>
                  <TableHead>สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentBookingsList.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <AdminCustomerName name={booking.user.name} lineName={booking.user.lineName} />
                    </TableCell>
                    <TableCell>
                      <div>{booking.classEvent.name}</div>
                      <div className="text-xs text-muted-foreground">{booking.classEvent.date.toLocaleDateString("th-TH")}</div>
                    </TableCell>
                    <TableCell className="tabular-nums">{booking.totalPrice.toLocaleString("th-TH")} บาท</TableCell>
                    <TableCell><BookingStatusBadge status={booking.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
