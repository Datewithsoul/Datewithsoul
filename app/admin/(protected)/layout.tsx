import { checkAdmin } from "@/lib/require-admin";
import { backOfficeHome } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getPendingCounts } from "@/lib/admin-pending-counts";
import { AdminShell } from "@/components/admin-shell";
import { noIndexMetadata } from "@/lib/seo";

export const metadata = noIndexMetadata;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Pages under this group rely on this check, so it stays full-ADMIN only.
  // Limited roles get their own route group, e.g. (staff) for attendance.
  // In parallel to save a round trip; the counts are only rendered once the check passes.
  const [auth, counts] = await Promise.all([checkAdmin(), getPendingCounts()]);

  if (!auth.ok) {
    if (auth.reason === "unauthenticated") redirect("/admin/login");
    const home = backOfficeHome(auth.role);
    redirect(home === "/" ? "/admin/login?error=Unauthorized" : home);
  }

  return (
    <AdminShell role={auth.admin.role} counts={counts}>
      {children}
    </AdminShell>
  );
}
