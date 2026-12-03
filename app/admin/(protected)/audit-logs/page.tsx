import { prisma } from "@/lib/prisma";
import { AdminPageHeader } from "@/components/admin-page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";
import { PAYMENT_STATUS_LABELS } from "@/lib/booking-status";
import { PaymentStatusBadge } from "@/components/admin-status-badge";

export const dynamic = "force-dynamic";

const LOG_LIMIT = 100;

export default async function AdminAuditLogs() {
  const reviewLogs = await prisma.paymentReviewLog.findMany({
    include: {
      reviewer: true,
      payment: {
        include: {
          booking: {
            include: {
              classEvent: true
            }
          }
        }
      }
    },
    orderBy: { createdAt: "desc" },
    take: LOG_LIMIT,
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <AdminPageHeader
        title="ประวัติตรวจสลิป"
        description={`ใครเปลี่ยนสถานะการชำระเงิน และเมื่อไหร่ (ล่าสุด ${LOG_LIMIT} รายการ)`}
      />

      <section className="border border-[#ddd4c8] bg-white">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-5 text-[#6a5d50]">เวลาที่ดำเนินการ</TableHead>
                <TableHead className="text-[#6a5d50]">ผู้ตรวจสอบ</TableHead>
                <TableHead className="text-[#6a5d50]">สถานะ</TableHead>
                <TableHead className="text-[#6a5d50]">หมายเหตุ</TableHead>
                <TableHead className="px-5 text-[#6a5d50]">คอร์ส</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reviewLogs.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5} className="px-5 py-10 text-center text-[#6a5d50]">
                    ยังไม่มีประวัติการตรวจสอบ
                  </TableCell>
                </TableRow>
              ) : (
                reviewLogs.map((log) => (
                  <TableRow key={log.id} className="border-[#eee8e0] align-top">
                    <TableCell className="px-5 py-3 tabular-nums text-xs whitespace-nowrap">
                      {format(log.createdAt, "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="py-3 font-medium text-[#3d3229]">
                      {log.reviewer.name}
                    </TableCell>
                    <TableCell className="py-3 text-xs">
                      <span className="text-[#6a5d50]">{PAYMENT_STATUS_LABELS[log.previousStatus as keyof typeof PAYMENT_STATUS_LABELS] || log.previousStatus}</span>
                      {" → "}
                      <PaymentStatusBadge status={log.newStatus} />
                    </TableCell>
                    <TableCell className="py-3 text-xs text-[#3d3229]">
                      {log.reason || "-"}
                    </TableCell>
                    <TableCell className="px-5 py-3 text-xs text-[#6a5d50]">
                      {log.payment.booking ? (
                        log.payment.booking.classEvent.name
                      ) : (
                        "จองหลายคอร์ส"
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
