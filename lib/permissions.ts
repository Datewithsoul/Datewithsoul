import type { Role } from "@/app/generated/prisma";

/** Back-office sections a limited role can be given. Anything not listed here is ADMIN only. */
export type Permission = "attendance";

// shortcut: hardcoded per role; move to a DB table if admins need to edit roles from the UI
const ROLE_ACCESS: Record<Role, "all" | readonly Permission[]> = {
  ADMIN: "all",
  STAFF: ["attendance"],
  CUSTOMER: [],
};

/** Without a permission, the check means "full admin". */
export function canAccess(role: Role | null | undefined, permission?: Permission): boolean {
  if (!role) return false;
  const access = ROLE_ACCESS[role];
  if (access === "all") return true;
  return permission !== undefined && access.includes(permission);
}

/** A user's landing page in /admin, or "/" when they have no back-office access at all */
export function backOfficeHome(role: Role | null | undefined): string {
  if (canAccess(role)) return "/admin";
  if (canAccess(role, "attendance")) return "/admin/attendance";
  return "/";
}
