import { redirect } from "next/navigation";
import { checkAccess } from "@/lib/require-admin";
import { canAccess } from "@/lib/permissions";
import { getPendingCounts } from "@/lib/admin-pending-counts";
import { AdminShell } from "@/components/admin-shell";
import { noIndexMetadata } from "@/lib/seo";

export const metadata = noIndexMetadata;

// Attendance pages, open to STAFF as well as ADMIN. Their actions still check access themselves.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const auth = await checkAccess("attendance");

  if (!auth.ok) {
    redirect(auth.reason === "unauthenticated" ? "/admin/login" : "/admin/login?error=Unauthorized");
  }

  const role = auth.admin.role;
  // Payment/request badges are ADMIN work; staff don't see those menu items
  const counts = canAccess(role) ? await getPendingCounts() : undefined;

  return (
    <AdminShell role={role} counts={counts}>
      {children}
    </AdminShell>
  );
}
