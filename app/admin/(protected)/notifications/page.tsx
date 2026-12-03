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
import { MessageSquare } from "lucide-react";
import { RetryNotificationButton } from "@/components/retry-notification-button";
import { AdminCustomerName } from "@/components/admin-customer-name";
import { TEMPLATE_DEFINITIONS } from "@/lib/message-templates-types";
import Link from "next/link";

export const dynamic = "force-dynamic";

const LOG_LIMIT = 100;
const TEMPLATE_TITLES = new Map(TEMPLATE_DEFINITIONS.map((t) => [t.key, t.title]));

export default async function AdminNotifications() {
  const notifications = await prisma.notificationLog.findMany({
    include: {
      user: true,
      booking: { include: { classEvent: true } },
    },
    orderBy: { sentAt: "desc" },
    take: LOG_LIMIT,
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <AdminPageHeader
        title="แจ้งเตือน LINE"
        description={`ข้อความที่ส่งล่าสุด ${LOG_LIMIT} รายการ`}
        action={
          <Link
            href="/admin/notifications/templates"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#ddd4c8] bg-white px-3.5 text-sm font-medium text-[#3d3229] transition-colors hover:bg-[#f7f4ef]"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" /> แก้ไขข้อความและทดสอบส่ง
          </Link>
        }
      />

      <section className="border border-[#ddd4c8] bg-white">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-5 text-[#6a5d50]">เวลาที่ส่ง</TableHead>
                <TableHead className="text-[#6a5d50]">ผู้รับ</TableHead>
                <TableHead className="text-[#6a5d50]">ประเภท</TableHead>
                <TableHead className="min-w-[300px] text-[#6a5d50]">ข้อความ</TableHead>
                <TableHead className="px-5"><span className="sr-only">ส่งซ้ำ</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {notifications.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5} className="px-5 py-10 text-center text-[#6a5d50]">
                    ยังไม่มีการส่งข้อความ ข้อความจะแสดงที่นี่เมื่อมีการจอง ชำระเงิน หรือทดสอบส่ง
                  </TableCell>
                </TableRow>
              ) : (
                notifications.map((log) => (
                  <TableRow key={log.id} className="border-[#eee8e0] align-top">
                    <TableCell className="whitespace-nowrap px-5 py-3 text-xs tabular-nums text-[#3d3229]">
                      {format(log.sentAt, "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="py-3">
                      <AdminCustomerName name={log.user.name} lineName={log.user.lineName} />
                      {log.user.lineId ? null : (
                        <p className="mt-0.5 text-xs text-[#8f3b2c]">ไม่ได้เชื่อมต่อ LINE</p>
                      )}
                    </TableCell>
                    <TableCell className="py-3 text-xs text-[#3d3229]">
                      {TEMPLATE_TITLES.get(log.type) ?? log.type}
                      {log.booking ? (
                        <p className="mt-0.5 text-[#6a5d50]">{log.booking.classEvent.name}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="py-3">
                      <p className="max-h-32 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[#3d3229]">
                        {log.message || "-"}
                      </p>
                    </TableCell>
                    <TableCell className="px-5 py-3 text-right">
                      <RetryNotificationButton notificationId={log.id} />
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
