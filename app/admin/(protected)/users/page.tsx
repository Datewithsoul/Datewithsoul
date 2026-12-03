import { prisma } from "@/lib/prisma";
import { Prisma, Role } from "@/app/generated/prisma";
import { AdminPageHeader } from "@/components/admin-page-header";
import { UsersClient } from "./users-table";

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string, page?: string, role?: string }> }) {
  const { q, page, role } = await searchParams;
  const currentPage = Number(page) || 1;
  const pageSize = 20;

  const where: Prisma.UserWhereInput = {};
  
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { lineName: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { email: { contains: q, mode: "insensitive" } } // admin usernames are stored as <username>@admin.local
    ];
  }
  
  if (role && role !== "ALL") {
    where.role = role as Role;
  }

  const [users, totalItems] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    }),
    prisma.user.count({ where })
  ]);
  
  const totalPages = Math.ceil(totalItems / pageSize);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <AdminPageHeader
        title="ผู้ใช้งาน"
        description="ลูกค้าที่เข้าสู่ระบบด้วย LINE และบัญชีแอดมิน/สตาฟ"
      />

      <section className="border border-[#ddd4c8] bg-white">
        <UsersClient 
          initialUsers={users} 
          totalItems={totalItems} 
          totalPages={totalPages} 
        />
      </section>
    </div>
  );
}
