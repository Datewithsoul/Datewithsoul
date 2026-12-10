"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RequestType } from "@/app/generated/prisma";
import { createChangeRequest } from "@/app/actions/requests";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  COURSE_CHANGE_LIMIT_MESSAGE,
  COURSE_CHANGE_ONCE_WARNING,
  LATE_CHANGE_SAME_MONTH_MESSAGE,
  canChangeCourse,
  canRequestCourseChange,
  canSubmitBookingRequest,
} from "@/lib/booking-status";
import { bangkokToday } from "@/lib/bangkok-date";
import { formatClassEventLabel } from "@/lib/class-event-label";
import { RequestPolicyDialog } from "@/components/checkout/booking-policy-dialog";

interface ChangeRequestButtonsProps {
  bookingId: string;
  classDate: Date;
  changeCount: number;
  availableClasses: { id: string; name: string; date: Date; startTime: string; endTime: string }[];
}

const textareaClassName =
  "flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export function ChangeRequestButtons({ bookingId, classDate, changeCount, availableClasses }: ChangeRequestButtonsProps) {
  const changeAllowed = canChangeCourse(changeCount);
  // The booking policy is shown first; the request form opens once it is accepted
  const [policyFor, setPolicyFor] = useState<RequestType | null>(null);
  const [openDialog, setOpenDialog] = useState<RequestType | null>(null);
  const [reason, setReason] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (new Date(classDate) < bangkokToday()) {
    return <span className="text-xs text-red-500 font-medium">*เลยวันและเวลาคลาสเรียนแล้ว ไม่สามารถขอเปลี่ยนรอบได้</span>;
  }

  const isLate = !canSubmitBookingRequest(classDate);
  // Base UI shows the raw value (the round id) in the trigger unless it is given the labels
  const roundOptions = availableClasses
    .filter((c) => canRequestCourseChange(classDate, c.date))
    .map((c) => ({ value: c.id, label: formatClassEventLabel(c) }));
  const isChangePolicy = policyFor === RequestType.COURSE_CHANGE;
  const changeNotice = isLate ? `${LATE_CHANGE_SAME_MONTH_MESSAGE} ${COURSE_CHANGE_ONCE_WARNING}` : COURSE_CHANGE_ONCE_WARNING;

  const acceptPolicy = () => {
    setOpenDialog(policyFor);
    setPolicyFor(null);
  };

  const closeDialog = () => {
    setOpenDialog(null);
    setReason("");
    setSelectedEventId("");
  };

  const submit = async (type: RequestType) => {
    if (type === RequestType.COURSE_CHANGE && !selectedEventId) {
      toast.error("กรุณาเลือกรอบเรียนที่ต้องการเปลี่ยน");
      return;
    }
    if (type === RequestType.CANCELLATION && !reason.trim()) {
      toast.error("กรุณาระบุเหตุผลที่ต้องการยกเลิก");
      return;
    }

    setIsLoading(true);
    try {
      const eventId = type === RequestType.COURSE_CHANGE ? selectedEventId : undefined;
      const result = await createChangeRequest(bookingId, type, reason, eventId);
      if (result.success) {
        toast.success(type === RequestType.CANCELLATION ? "ส่งคำขอยกเลิกสำเร็จ" : "ส่งคำขอเปลี่ยนรอบเรียนสำเร็จ");
        closeDialog();
      } else {
        toast.error(result.error || "เกิดข้อผิดพลาด");
      }
    } catch {
      toast.error("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-0">
        <Button
          variant="outline"
          size="sm"
          className="text-[#6a5d50] border-[#ddd4c8]"
          disabled={!changeAllowed}
          title={changeAllowed ? undefined : COURSE_CHANGE_LIMIT_MESSAGE}
          onClick={() => setPolicyFor(RequestType.COURSE_CHANGE)}
        >
          {changeAllowed ? "ขอเปลี่ยนรอบ" : "เปลี่ยนรอบแล้ว"}
        </Button>
        <Button variant="outline" size="sm" className="text-[#8f3b2c] border-[#e5c4bc]" onClick={() => setPolicyFor(RequestType.CANCELLATION)}>
          ขอยกเลิก
        </Button>
        {!changeAllowed && (
          <p className="w-full text-xs font-medium text-[#8a7c6e]">{COURSE_CHANGE_LIMIT_MESSAGE} ไม่สามารถเปลี่ยนรอบได้อีก</p>
        )}
      </div>

      <RequestPolicyDialog
        open={policyFor !== null}
        requestLabel={policyFor === RequestType.CANCELLATION ? "ยกเลิกการจอง" : "เปลี่ยนรอบเรียน"}
        allowed={isChangePolicy ? !isLate || roundOptions.length > 0 : !isLate}
        notice={isChangePolicy ? changeNotice : undefined}
        onCancel={() => setPolicyFor(null)}
        onAccept={acceptPolicy}
      />

      <Dialog open={openDialog === RequestType.COURSE_CHANGE} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>ขอเปลี่ยนรอบเรียน</DialogTitle>
            <DialogDescription>
              กรุณาเลือกรอบเรียนที่ต้องการเปลี่ยน แอดมินจะตรวจสอบที่นั่งว่างและแจ้งผลผ่าน LINE OA
              {isLate && <span className="mt-1 block font-medium text-brand-red">{LATE_CHANGE_SAME_MONTH_MESSAGE}</span>}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="new-class">เลือกรอบเรียนใหม่</Label>
              <Select items={roundOptions} value={selectedEventId} onValueChange={(value) => setSelectedEventId(value ?? "")}>
                {/* Wrap, never clip: the time at the end is all that tells same-day rounds apart */}
                <SelectTrigger id="new-class" className="w-full whitespace-normal data-[size=default]:h-auto *:data-[slot=select-value]:line-clamp-none"><SelectValue placeholder="คลิกเพื่อเลือกรอบเรียน" /></SelectTrigger>
                <SelectContent>
                  {roundOptions.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      <span className="whitespace-normal">{label}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="rounded-md border border-brand-red/40 bg-brand-red/5 p-3 text-sm font-medium text-brand-red">
              {COURSE_CHANGE_ONCE_WARNING}
            </p>
            <div className="grid gap-2">
              <Label htmlFor="change-reason">หมายเหตุเพิ่มเติม (ถ้ามี)</Label>
              <textarea id="change-reason" placeholder="ระบุเพิ่มเติม..." value={reason} onChange={(e) => setReason(e.target.value)} className={textareaClassName} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={isLoading}>ยกเลิก</Button>
            <Button onClick={() => submit(RequestType.COURSE_CHANGE)} disabled={isLoading}>{isLoading ? "กำลังส่ง..." : "ยืนยันการขอเปลี่ยนรอบ"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openDialog === RequestType.CANCELLATION} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>ขอยกเลิกการจอง</DialogTitle>
            <DialogDescription>
              แอดมินจะตรวจสอบคำขอและแจ้งผลผ่าน LINE OA หากอนุมัติ แอดมินจะโอนเงินคืนให้ตามช่องทางที่ชำระมา
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-4">
            <Label htmlFor="cancel-reason">เหตุผลที่ต้องการยกเลิก</Label>
            <textarea id="cancel-reason" placeholder="เช่น ติดธุระด่วน" value={reason} onChange={(e) => setReason(e.target.value)} className={textareaClassName} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={isLoading}>ปิด</Button>
            <Button onClick={() => submit(RequestType.CANCELLATION)} disabled={isLoading}>{isLoading ? "กำลังส่ง..." : "ยืนยันการขอยกเลิก"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
