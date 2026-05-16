import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getCurrentTenant, type CurrentTenant } from "./current-tenant";

/**
 * For server components and server actions that must run under a tenant
 * context. Redirects to /signin if there is no session, throws if the user
 * has no membership (which Phase 0 auto-provisioning is meant to prevent).
 */
export async function requireTenant(): Promise<{
  userId: string;
  tenant: CurrentTenant;
}> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }
  const tenant = await getCurrentTenant(session.user.id);
  if (!tenant) {
    throw new Error(
      "No tenant for the current user. Auto-provisioning should have created one on first sign-in.",
    );
  }
  return { userId: session.user.id, tenant };
}
