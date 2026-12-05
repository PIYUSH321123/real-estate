import { NextResponse } from "next/server";
import { getCrmSessionContext, loadFullCrmBootstrap } from "@/lib/crm-db";

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const data = await loadFullCrmBootstrap(ctx.companyId);
    return NextResponse.json({
      currentUser: {
        id: ctx.userId,
        name: ctx.userName,
        email: ctx.userEmail,
        role: ctx.userRole,
        companyId: ctx.companyId,
        companySlug: ctx.companySlug,
      },
      ...data,
    });
  } catch (error) {
    console.error("Failed to bootstrap CRM data:", error);
    return NextResponse.json(
      { error: "Failed to load CRM data from database" },
      { status: 500 }
    );
  }
}
