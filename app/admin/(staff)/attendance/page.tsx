import { prisma } from "@/lib/prisma";
import { AdminPageHeader } from "@/components/admin-page-header";
import { ATTENDEE_BOOKING_STATUSES } from "@/lib/booking-status";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ChevronDown, Users, CheckCircle2 } from "lucide-react";
import { AttendanceToggle } from "./[id]/attendance-toggle";
import { AdminCustomerName } from "@/components/admin-customer-name";
import { SearchBar } from "@/components/search-bar";
import { DataTablePagination } from "@/components/data-table-pagination";
import type { ClassEventStatus } from "@/app/generated/prisma";

export const dynamic = "force-dynamic";

const ROUND_STATUS_LABELS: Partial<Record<ClassEventStatus, string>> = {
  COMPLETED: "จบแล้ว",
  CANCELLED: "ยกเลิก",
};

export default async function AttendanceListPage({ searchParams }: { searchParams: Promise<{ q?: string, page?: string }> }) {
  const { q, page } = await searchParams;
  const currentPage = Number(page) || 1;
  const pageSize = 20;

  const where = q ? {
    name: { contains: q, mode: "insensitive" as const }
  } : {};

  const allClasses = await prisma.classEvent.findMany({
    where,
    orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    include: {
      bookings: {
        where: { status: { in: [...ATTENDEE_BOOKING_STATUSES] } },
        include: { user: true },
        orderBy: { createdAt: "asc" }
      }
    }
  });

  // Rounds sharing a name form one course, newest first
  const groupedArray = [...new Set(allClasses.map((c) => c.name))].map(
    (name) => [name, allClasses.filter((c) => c.name === name)] as const,
  );
  const totalItems = groupedArray.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  
  const paginatedGroups = groupedArray.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <AdminPageHeader
          title="เช็คชื่อเข้าเรียน"
          description="เปิดคอร์ส แล้วแตะปุ่มข้างชื่อเมื่อผู้เรียนมาถึง"
        />
        <SearchBar placeholder="ค้นหาชื่อคอร์ส..." />
      </div>

      {paginatedGroups.length === 0 ? (
        <div className="py-10 text-center text-[#6a5d50] bg-white rounded-xl border border-[#ddd4c8]">
          {q ? "ไม่พบคอร์สที่ตรงกับคำค้น" : "ยังไม่มีคอร์สเรียนให้เช็คชื่อ"}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#ddd4c8] shadow-sm overflow-hidden p-2">
          <div className="w-full flex flex-col gap-2">
            {paginatedGroups.map(([courseName, events], index) => {
              const totalPaidCourse = events.reduce((sum, e) => sum + e.bookings.reduce((s, b) => s + b.seats, 0), 0);
              
              return (
                <details key={index} className="group border-b border-[#eee8e0] pb-2 last:border-0 last:pb-0 px-2">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[#3d3229] hover:bg-[#fbfaf8] rounded-lg px-2 transition-colors [&::-webkit-details-marker]:hidden">
                    <div className="flex flex-col md:flex-row md:items-center justify-between w-full pr-4 gap-2 text-left">
                      <h3 className="font-bold text-lg">{courseName}</h3>
                      <div className="text-sm font-normal text-[#6a5d50] bg-[#fbfaf8] px-3 py-1 rounded-full border border-[#eee8e0]">
                        {events.length} รอบเรียน • ผู้ลงทะเบียนทั้งหมด {totalPaidCourse} ที่นั่ง
                      </div>
                    </div>
                    <ChevronDown className="h-5 w-5 text-[#6a5d50] transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="pb-5 pt-2 px-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {events.map((c) => {
                        // totalSeats is the remaining count, so capacity = remaining + booked
                        const totalPaid = c.bookings.reduce((sum, b) => sum + b.seats, 0);
                        const totalAttended = c.bookings.filter(b => b.attended).reduce((sum, b) => sum + b.seats, 0);
                        const totalCapacity = c.totalSeats + totalPaid;
                        
                        return (
                          <div key={c.id} className="bg-[#fbfaf8] border border-[#ddd4c8] rounded-lg p-4 flex flex-col hover:border-[#8a6d1f] hover:shadow-sm transition-all">
                            <div className="flex justify-between items-start gap-2 mb-3">
                              <div className="text-[#3d3229] font-medium">
                        {c.date.toLocaleDateString("th-TH")}
                              </div>
                              <span className={`px-2 py-0.5 text-xs rounded-full font-semibold shrink-0 ${c.status === "COMPLETED" ? "bg-gray-200 text-gray-700" : "bg-green-100 text-green-700"}`}>
                                {ROUND_STATUS_LABELS[c.status] ?? "เปิดอยู่"}
                              </span>
                            </div>
                            
                            <div className="text-sm text-[#6a5d50] mb-4 space-y-1">
                              <div>เวลา {c.startTime}–{c.endTime}</div>
                              <div className="flex justify-between items-center mt-2 pt-2 border-t border-[#eee8e0]">
                                <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> จองแล้ว <span className="font-bold text-[#3d3229]">{totalPaid}/{totalCapacity}</span></span>
                                <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> มาแล้ว <span className="font-bold text-green-600">{totalAttended}</span></span>
                              </div>
                            </div>

                            {/* Show names right here so they can click immediately */}
                            {c.bookings.length > 0 ? (
                              <div className="mt-2 flex flex-col gap-2 border-t border-[#eee8e0] pt-3">
                                {c.bookings.map(b => (
                                  <div key={b.id} className="flex items-center justify-between gap-2 text-sm bg-white p-2 rounded border border-[#eee8e0]">
                                    <div className="min-w-0">
                                      <AdminCustomerName name={b.user.name} lineName={b.user.lineName} phone={b.user.phone} />
                                      <span className="text-xs text-[#6a5d50]">{b.seats} ที่นั่ง</span>
                                    </div>
                                    <div className="shrink-0">
                                      <AttendanceToggle bookingId={b.id} initialStatus={b.attended} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="mt-2 text-xs text-center text-[#a09486] border-t border-[#eee8e0] pt-3">
                                ยังไม่มีผู้จองที่ชำระเงินแล้ว
                              </div>
                            )}

                            <div className="mt-4 pt-2 flex gap-2">
                              <Link href={`/admin/attendance/${c.id}`} className={buttonVariants({ variant: "outline", size: "sm", className: "flex-1" })}>
                                เปิดรายชื่อเต็ม
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      )}
      
      {totalPages > 1 && (
        <DataTablePagination totalPages={totalPages} />
      )}
    </div>
  );
}
