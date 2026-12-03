import { getPromoCodes } from "./actions";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { Plus } from "lucide-react";
import { AdminPageHeader, AdminPrimaryLink } from "@/components/admin-page-header";
import { PromoCodeStatusToggle, DeletePromoButton } from "./client-components";

export const metadata = {
  title: "จัดการโค้ดส่วนลด",
};

export default async function PromoCodesPage() {
  const promoCodes = await getPromoCodes();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <AdminPageHeader
        title="โค้ดส่วนลด"
        action={
          <AdminPrimaryLink href="/admin/promo-codes/create">
            <Plus className="h-4 w-4" /> สร้างโค้ดส่วนลด
          </AdminPrimaryLink>
        }
      />

      <section className="border border-[#ddd4c8] bg-white">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-5 text-[#6a5d50]">โค้ด</TableHead>
                <TableHead className="text-[#6a5d50]">ส่วนลด</TableHead>
                <TableHead className="text-[#6a5d50]">สถานะ</TableHead>
                <TableHead className="text-[#6a5d50]">ใช้ไปแล้ว</TableHead>
                <TableHead className="text-[#6a5d50]">หมดอายุ</TableHead>
                <TableHead className="px-5 text-right text-[#6a5d50]">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {promoCodes.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="px-5 py-10 text-center text-[#6a5d50]">
                    ยังไม่มีโค้ดส่วนลด
                  </TableCell>
                </TableRow>
              ) : (
                promoCodes.map((promo) => (
                  <TableRow key={promo.id} className="border-[#eee8e0]">
                    <TableCell className="px-5 font-mono font-medium text-[#3d3229]">{promo.code}</TableCell>
                    <TableCell className="tabular-nums">
                      {promo.discountType === "PERCENTAGE" && `${promo.discountValue}%`}
                      {promo.discountType === "FIXED_AMOUNT" && `฿${promo.discountValue.toLocaleString("th-TH")}`}
                      {promo.discountType === "FREE" && "เรียนฟรี"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={promo.isActive ? "default" : "secondary"}>
                        {promo.isActive ? "เปิดใช้งาน" : "ปิดใช้งาน"}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {promo.usedCount} / {promo.maxUses ? promo.maxUses : "ไม่จำกัด"}
                    </TableCell>
                    <TableCell>
                      {promo.endDate
                        ? format(new Date(promo.endDate), "dd MMM yyyy", { locale: th })
                        : "ไม่มี"}
                    </TableCell>
                    <TableCell className="px-5 text-right">
                      <div className="flex justify-end gap-2">
                        <PromoCodeStatusToggle id={promo.id} isActive={promo.isActive} />
                        <DeletePromoButton id={promo.id} />
                      </div>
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
