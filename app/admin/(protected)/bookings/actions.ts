"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { BookingGroupStatus, BookingStatus, PaymentStatus, RequestStatus, RequestType } from "@/app/generated/prisma";
import { formatClassEventLabel } from "@/lib/class-event-label";
import {
  isBookingStatus,
  paymentStatusForBooking,
  type AppBookingStatus,
} from "@/lib/booking-status";
import { requireAdmin } from "@/lib/require-admin";
import { sendTemplatedLineMessage } from "@/lib/line";

function isBookingGroupStatus(status: string): status is BookingGroupStatus {
  return (Object.values(BookingGroupStatus) as string[]).includes(status);
}

function revalidateBookingPages() {
  // Every admin page plus the sidebar's pending counts
  revalidatePath("/admin/(protected)", "layout");
}

async function applyBookingStatus(bookingId: string, status: AppBookingStatus, reviewerId?: string, reason?: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { user: true, classEvent: true, payment: true },
  });

  if (!booking) {
    throw new Error("ไม่พบรายการจอง");
  }

  const previousStatus = booking.status;
  if (previousStatus === status) {
    return booking;
  }

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId },
      data: { status },
    });

    // A grouped booking is paid through the group's payment and never gets one of its own.
    // The group (and its payment) only follows once every booking in it has this status,
    // so cancelling one class out of a cart doesn't reject the payment for the rest.
    let groupInSync = false;
    if (booking.bookingGroupId) {
      const siblingsWithOtherStatus = await tx.booking.count({
        where: { bookingGroupId: booking.bookingGroupId, status: { not: status } },
      });
      groupInSync = siblingsWithOtherStatus === 0;
      // Request statuses (CHANGE_REQUESTED, ...) exist only per booking, not on the group
      if (groupInSync && isBookingGroupStatus(status)) {
        await tx.bookingGroup.update({
          where: { id: booking.bookingGroupId },
          data: { status },
        });
      }
    }

    let payment = booking.payment;
    if (booking.bookingGroupId) {
      payment = groupInSync
        ? await tx.payment.findUnique({ where: { bookingGroupId: booking.bookingGroupId } })
        : null;
    }

    // Null when the status says nothing about payment (e.g. COMPLETED); the payment is left as it is
    const paymentStatus = paymentStatusForBooking(status);

    if (paymentStatus && payment) {
      const prevPaymentStatus = payment.status;
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: paymentStatus },
      });
      if (reviewerId && prevPaymentStatus !== paymentStatus) {
        await tx.paymentReviewLog.create({
          data: {
            paymentId: payment.id,
            reviewerId,
            previousStatus: prevPaymentStatus,
            newStatus: paymentStatus,
            reason
          }
        });
      }
    } else if (paymentStatus && !booking.bookingGroupId) {
      const newPayment = await tx.payment.create({
        data: { bookingId, status: paymentStatus },
      });
      if (reviewerId) {
        await tx.paymentReviewLog.create({
          data: {
            paymentId: newPayment.id,
            reviewerId,
            previousStatus: PaymentStatus.UNPAID,
            newStatus: paymentStatus,
            reason
          }
        });
      }
    }

    if (previousStatus !== BookingStatus.CANCELLED && status === BookingStatus.CANCELLED) {
      await tx.classEvent.update({
        where: { id: booking.classEventId },
        data: { totalSeats: { increment: booking.seats } },
      });
    }

    if (previousStatus === BookingStatus.CANCELLED && status !== BookingStatus.CANCELLED) {
      await tx.classEvent.update({
        where: { id: booking.classEventId },
        data: { totalSeats: { decrement: booking.seats } },
      });
    }
  });

  if (booking.user.lineId) {
    const formattedDate = booking.classEvent.date.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    if (status === BookingStatus.CONFIRMED) {
      await sendTemplatedLineMessage(
        booking.user.lineId,
        "PAYMENT_VERIFIED_USER",
        {
          userName: booking.user.name,
          className: booking.classEvent.name,
          date: formattedDate,
          time: `${booking.classEvent.startTime} - ${booking.classEvent.endTime}`,
          location: booking.classEvent.locationName || "Date with Soul Love",
          mapUrl: booking.classEvent.googleMapUrl ? `แผนที่: ${booking.classEvent.googleMapUrl}` : "",
          seats: booking.seats,
          details: booking.classEvent.description || "",
        },
        {
          userId: booking.userId,
          bookingId: booking.id,
          type: "PAYMENT_VERIFIED",
        }
      );
    } else if (status === BookingStatus.PENDING_PAYMENT && reason) {
      await sendTemplatedLineMessage(
        booking.user.lineId,
        "PAYMENT_REJECTED_USER",
        {
          userName: booking.user.name,
          className: booking.classEvent.name,
          reason: reason,
        },
        {
          userId: booking.userId,
          bookingId: booking.id,
          type: "PAYMENT_REJECTED",
        }
      );
    } else if (status === BookingStatus.CANCELLED) {
      await sendTemplatedLineMessage(
        booking.user.lineId,
        "BOOKING_CANCELLED_USER",
        {
          userName: booking.user.name,
          className: booking.classEvent.name,
        },
        {
          userId: booking.userId,
          bookingId: booking.id,
          type: "BOOKING_CANCELLED",
        }
      );
    }
  }

  return booking;
}

export async function updateBookingStatus(bookingId: string, status: string, reason?: string) {
  const admin = await requireAdmin();

  if (!isBookingStatus(status)) {
    return { success: false, error: "สถานะไม่ถูกต้อง" };
  }

  await applyBookingStatus(bookingId, status, admin.id, reason);
  revalidateBookingPages();
  return { success: true };
}

export async function confirmPayment(bookingId: string) {
  const admin = await requireAdmin();

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { 
      payment: true,
      bookingGroup: {
        include: { payment: true }
      }
    },
  });

  if (!booking) {
    return { success: false, error: "ไม่พบรายการจอง" };
  }

  const hasSlip = booking.payment?.slipUrl || booking.bookingGroup?.payment?.slipUrl;
  if (!hasSlip) {
    return { success: false, error: "ยังไม่มีสลิปจากลูกค้า" };
  }

  await applyBookingStatus(bookingId, BookingStatus.CONFIRMED, admin.id);
  revalidateBookingPages();
  return { success: true };
}

export async function confirmGroupPayment(groupId: string) {
  const admin = await requireAdmin();

  const group = await prisma.bookingGroup.findUnique({
    where: { id: groupId },
    include: { payment: true, bookings: true },
  });

  if (!group) {
    return { success: false, error: "ไม่พบรายการจองแบบกลุ่ม" };
  }

  if (!group.payment?.slipUrl) {
    return { success: false, error: "ยังไม่มีสลิปจากลูกค้า" };
  }

  await prisma.$transaction(async (tx) => {
    // 1. Update group status
    await tx.bookingGroup.update({
      where: { id: groupId },
      data: { status: "CONFIRMED" },
    });

    // 2. Update group payment status
    if (group.payment) {
      const prevStatus = group.payment.status;
      await tx.payment.update({
        where: { id: group.payment.id },
        data: { status: "VERIFIED" },
      });
      if (prevStatus !== "VERIFIED") {
        await tx.paymentReviewLog.create({
          data: {
            paymentId: group.payment.id,
            reviewerId: admin.id,
            previousStatus: prevStatus,
            newStatus: "VERIFIED",
          }
        });
      }
    }

    // 3. Update all bookings in the group
    await tx.booking.updateMany({
      where: { bookingGroupId: groupId },
      data: { status: "CONFIRMED" },
    });
  });

  // 4. Send notifications
  const groupWithDetails = await prisma.bookingGroup.findUnique({
    where: { id: groupId },
    include: { user: true, bookings: { include: { classEvent: true } } },
  });
  
  if (groupWithDetails?.user?.lineId) {
    const classNames = groupWithDetails.bookings.map((b) => `• ${b.classEvent.name} (${new Date(b.classEvent.date).toLocaleDateString("th-TH")} ${b.classEvent.startTime}-${b.classEvent.endTime})`).join('\n');
    const firstClass = groupWithDetails.bookings[0]?.classEvent;
    
    await sendTemplatedLineMessage(
      groupWithDetails.user.lineId,
      "PAYMENT_GROUP_VERIFIED_USER",
      {
        userName: groupWithDetails.user.name,
        classNames,
        location: firstClass?.locationName || "Date with Soul Love",
        mapUrl: firstClass?.googleMapUrl ? `แผนที่: ${firstClass.googleMapUrl}` : "",
      },
      {
        userId: groupWithDetails.userId,
        type: "PAYMENT_GROUP_VERIFIED",
      }
    );
  }

  revalidateBookingPages();
  return { success: true };
}

export async function updateGroupBookingStatus(groupId: string, status: string, reason?: string) {
  const admin = await requireAdmin();

  if (!isBookingStatus(status)) {
    return { success: false, error: "สถานะไม่ถูกต้อง" };
  }

  const group = await prisma.bookingGroup.findUnique({
    where: { id: groupId },
    include: { bookings: true },
  });

  if (!group) return { success: false, error: "ไม่พบการจองกลุ่ม" };

  // Sequential on purpose: each call runs its own transaction on the shared group/payment rows
  await group.bookings.reduce<Promise<unknown>>(
    (previous, b) => previous.then(() => applyBookingStatus(b.id, status, admin.id, reason)),
    Promise.resolve()
  );

  revalidateBookingPages();
  return { success: true };
}

// Bookings that hold a seat and can be moved. A pending cancellation has to be decided first.
const MOVABLE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING_PAYMENT,
  BookingStatus.PAYMENT_REVIEW,
  BookingStatus.CONFIRMED,
  BookingStatus.CHANGE_REQUESTED,
];

export async function changeBookingClass(bookingId: string, newClassEventId: string) {
  const admin = await requireAdmin();

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { user: true, classEvent: true },
  });

  if (!booking) {
    return { success: false, error: "ไม่พบรายการจอง" };
  }

  if (booking.status === BookingStatus.CANCELLATION_REQUESTED) {
    return { success: false, error: "การจองนี้มีคำขอยกเลิกที่รอตรวจสอบ กรุณาอนุมัติหรือปฏิเสธคำขอก่อน" };
  }

  if (!MOVABLE_BOOKING_STATUSES.includes(booking.status)) {
    return { success: false, error: "ไม่สามารถเปลี่ยนรอบของการจองสถานะนี้ได้" };
  }

  if (booking.classEventId === newClassEventId) {
    return { success: false, error: "รอบเรียนที่เลือกเป็นรอบเดิมอยู่แล้ว" };
  }

  // No MAX_COURSE_CHANGES check here: admins may move a booking again (e.g. to fix a wrong move)

  const newClassEvent = await prisma.classEvent.findUnique({
    where: { id: newClassEventId },
  });

  if (!newClassEvent || newClassEvent.deletedAt || newClassEvent.status === "CANCELLED") {
    return { success: false, error: "ไม่พบรอบเรียนที่เลือก" };
  }

  if (newClassEvent.totalSeats < booking.seats) {
    return {
      success: false,
      error: `ที่นั่งในรอบที่เลือกไม่เพียงพอ (ว่าง ${newClassEvent.totalSeats} ที่ / ต้องการ ${booking.seats} ที่)`,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Take the seats only if they're still there (same pattern as lib/expire-bookings.ts)
      const reserved = await tx.classEvent.updateMany({
        where: { id: newClassEventId, totalSeats: { gte: booking.seats } },
        data: { totalSeats: { decrement: booking.seats } },
      });
      if (reserved.count !== 1) throw new Error("ที่นั่งในรอบที่เลือกไม่เพียงพอ");

      await tx.classEvent.update({
        where: { id: booking.classEventId },
        data: { totalSeats: { increment: booking.seats } },
      });

      // Conditional on what was read, so a customer request, expiry or second admin in between makes this fail
      const moved = await tx.booking.updateMany({
        where: {
          id: bookingId,
          classEventId: booking.classEventId,
          status: booking.status,
        },
        data: {
          classEventId: newClassEventId,
          changeCount: { increment: 1 },
          ...(booking.status === BookingStatus.CHANGE_REQUESTED && { status: BookingStatus.CONFIRMED }),
        },
      });
      if (moved.count !== 1) throw new Error("การจองนี้เปลี่ยนไปแล้ว กรุณารีเฟรชหน้า");

      // The customer's own pending change request is settled by this move
      const settled = await tx.changeRequest.updateMany({
        where: { bookingId, status: RequestStatus.PENDING, type: RequestType.COURSE_CHANGE },
        data: {
          status: RequestStatus.APPROVED,
          adminDecision: "APPROVED",
          adminReason: "แอดมินเปลี่ยนรอบให้โดยตรง",
          approvedById: admin.id,
          requestedEventId: newClassEventId,
          completedAt: new Date(),
        },
      });

      // No request to settle: still record the move as an approved change, so the history shows it
      if (settled.count === 0) {
        await tx.changeRequest.create({
          data: {
            bookingId,
            userId: booking.userId,
            type: RequestType.COURSE_CHANGE,
            originalEventId: booking.classEventId,
            requestedEventId: newClassEventId,
            status: RequestStatus.APPROVED,
            adminDecision: "APPROVED",
            adminReason: "แอดมินเปลี่ยนรอบให้โดยตรง",
            approvedById: admin.id,
            completedAt: new Date(),
          },
        });
      }
    });
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "เปลี่ยนรอบไม่สำเร็จ" };
  }

  await sendTemplatedLineMessage(
    booking.user.lineId,
    "ADMIN_MOVED_BOOKING_USER",
    {
      userName: booking.user.name,
      className: formatClassEventLabel(booking.classEvent),
      newClassName: formatClassEventLabel(newClassEvent),
    },
    { userId: booking.userId, bookingId: booking.id, type: "ADMIN_MOVED_BOOKING" }
  );

  revalidateBookingPages();
  return { success: true };
}
export async function adminCreateBooking(formData: FormData) {
  const admin = await requireAdmin();
  
  // User selection / creation
  const userId = formData.get("userId") as string | null;
  const newCustomerName = formData.get("customerName") as string | null;
  const newCustomerPhone = formData.get("customerPhone") as string | null;
  
  const classEventId = formData.get("classEventId") as string;
  const seatsStr = formData.get("seats") as string;
  const seats = parseInt(seatsStr, 10);
  const note = formData.get("note") as string;
  const markAsPaid = formData.get("markAsPaid") === "on";

  if (!classEventId || isNaN(seats) || seats <= 0) {
    return { success: false, error: "ข้อมูลการจองไม่ครบถ้วนหรือไม่ถูกต้อง" };
  }

  // Checked before a new customer is created, so a full round doesn't leave an orphan user behind
  const classEvent = await prisma.classEvent.findUnique({ where: { id: classEventId } });

  if (!classEvent || classEvent.deletedAt) {
    return { success: false, error: "ไม่พบข้อมูลคอร์สเรียน" };
  }

  if (classEvent.totalSeats < seats) {
    return { success: false, error: `ที่นั่งไม่เพียงพอ (เหลือ ${classEvent.totalSeats} ที่)` };
  }

  let user = null;

  if (userId) {
    user = await prisma.user.findUnique({ where: { id: userId } });
  } else if (newCustomerName) {
    if (newCustomerPhone) {
      user = await prisma.user.findFirst({ where: { phone: newCustomerPhone } });
    }
    if (!user) {
       user = await prisma.user.create({
         data: {
           name: newCustomerName,
           phone: newCustomerPhone || null,
         }
       });
    }
  }

  if (!user) {
    return { success: false, error: "กรุณาเลือกลูกค้า หรือระบุชื่อลูกค้าใหม่" };
  }

  const totalPrice = classEvent.price * seats;
  let booking;
  try {
    booking = await prisma.$transaction(async (tx) => {
      // Take the seats only if they're still there; a customer may have booked them since the check above
      const reserved = await tx.classEvent.updateMany({
        where: { id: classEventId, totalSeats: { gte: seats } },
        data: { totalSeats: { decrement: seats } },
      });
      if (reserved.count !== 1) throw new Error("ที่นั่งไม่เพียงพอ มีลูกค้าจองไปก่อนแล้ว กรุณารีเฟรชหน้า");

      const b = await tx.booking.create({
        data: {
          userId: user!.id,
          classEventId,
          seats,
          totalPrice,
          note,
          status: markAsPaid ? BookingStatus.CONFIRMED : BookingStatus.PENDING_PAYMENT,
        },
      });

      await tx.payment.create({
        data: {
          bookingId: b.id,
          status: markAsPaid ? PaymentStatus.VERIFIED : PaymentStatus.UNPAID,
        },
      });

      return b;
    });
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "สร้างการจองไม่สำเร็จ" };
  }

  if (user.lineId) {
    const formattedDate = classEvent.date.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    if (markAsPaid) {
      await sendTemplatedLineMessage(
        user.lineId,
        "PAYMENT_VERIFIED_USER",
        {
          userName: user.name,
          className: classEvent.name,
          date: formattedDate,
          time: `${classEvent.startTime} - ${classEvent.endTime}`,
          location: classEvent.locationName || "Date with Soul Love",
          mapUrl: classEvent.googleMapUrl ? `แผนที่: ${classEvent.googleMapUrl}` : "",
          seats: seats,
          details: classEvent.description || "",
        },
        {
          userId: user.id,
          bookingId: booking.id,
          type: "PAYMENT_VERIFIED",
        }
      );
    } else {
      await sendTemplatedLineMessage(
        user.lineId,
        "BOOKING_CREATED_USER",
        {
          userName: user.name,
          className: classEvent.name,
          seats: seats,
          totalPrice: totalPrice.toLocaleString("th-TH"),
          details: classEvent.description || "",
        },
        {
          userId: user.id,
          bookingId: booking.id,
          type: "BOOKING_CREATED",
        }
      );
    }
  }

  revalidateBookingPages();
  return { success: true };
}
