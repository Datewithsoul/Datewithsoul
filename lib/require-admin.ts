import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/utils/supabase/server";
import { backOfficeHome, canAccess, type Permission } from "@/lib/permissions";

type BackOfficeUser = NonNullable<Awaited<ReturnType<typeof prisma.user.findUnique>>>;

type AdminCheck =
  | { ok: true; admin: BackOfficeUser }
  | { ok: false; reason: "unauthenticated" }
  | { ok: false; reason: "forbidden"; role: BackOfficeUser["role"] | null };

/**
 * Cached per request, so the layout and the page share one Supabase + DB lookup.
 */
const getSignedInUser = cache(async () => {
  const supabase = await createClient();
  // getClaims verifies the JWT signature locally when the project uses asymmetric
  // signing keys (no round trip to Supabase Auth), and falls back to the server otherwise
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;
  return { dbUser: await prisma.user.findUnique({ where: { id: userId } }) };
});

/**
 * Access check without redirecting, for route handlers that answer 401/403 themselves.
 * Without a permission it requires a full ADMIN.
 */
export async function checkAccess(permission?: Permission): Promise<AdminCheck> {
  const signedIn = await getSignedInUser();
  if (!signedIn) return { ok: false, reason: "unauthenticated" };

  const { dbUser } = signedIn;
  if (!dbUser || !canAccess(dbUser.role, permission)) {
    return { ok: false, reason: "forbidden", role: dbUser?.role ?? null };
  }
  return { ok: true, admin: dbUser };
}

export const checkAdmin = () => checkAccess();

export async function requireAccess(permission?: Permission) {
  const result = await checkAccess(permission);
  if (!result.ok) {
    redirect(result.reason === "unauthenticated" ? "/login" : backOfficeHome(result.role));
  }
  return result.admin;
}

export const requireAdmin = () => requireAccess();
