import { NextResponse } from "next/server";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { paiseToDecimalString } from "@/lib/services/commission-math";
import { evaluateInvoiceOverdue, parseStoredTaxConfig } from "@/lib/validation/tax-config";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { handleTenantGuardError, requirePermission } from "@/lib/tenant-guard";
import { getBrandExportSlug } from "@/config/site-config";

function csvCell(value: string | number | null | undefined): string {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (ctx.userRole.toUpperCase() !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only administrators / finance roles may export the GST ledger." },
        { status: 403 }
      );
    }
    requirePermission(ctx, "commissions:manage");
    requirePermission(ctx, "data_backup:export");

    const rate = await checkScopedRateLimit({
      scope: "commissions_gst_export",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 10,
      windowMinutes: 60,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Export rate limit exceeded (max 10 per hour). Please wait." },
        { status: 429 }
      );
    }

    const [deals, accessConfig] = await Promise.all([
      db.deal.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take: 1000,
        include: {
          lead: { select: { name: true } },
          property: { select: { title: true } },
        },
      }),
      db.companyAccessConfig.findUnique({
        where: { companyId: ctx.companyId },
        select: { taxConfig: true },
      }),
    ]);

    const taxConfig = parseStoredTaxConfig(accessConfig?.taxConfig);

    await db.auditLog.create({
      data: {
        companyId: ctx.companyId,
        entityType: "commissions_ledger",
        entityId: ctx.companyId,
        action: "EXPORT",
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        changes: {
          exportType: "commissions_gst_csv",
          recordCount: deals.length,
          sacCodeConfigured: Boolean(taxConfig.sacCode),
        },
      },
    });

    const headers = [
      "Deal ID",
      "Created Date",
      "Invoice Date",
      "Buyer Name",
      "Property",
      "Locality",
      "Developer / Builder",
      "Closing Agent",
      "Sale Consideration (INR)",
      "Brokerage %",
      "Gross Commission (INR)",
      "SAC Code",
      "GST %",
      "GST Amount (INR)",
      "TDS %",
      "TDS Amount (INR)",
      "Net Payable (INR)",
      "Agent Split %",
      "Agent Split (INR)",
      "Payout Status",
    ];

    const lines = [
      headers.map(csvCell).join(","),
      ...deals.map((d) => {
        const sla = evaluateInvoiceOverdue({
          status: d.status,
          invoicedAt: d.invoicedAt,
        });
        const statusLabel =
          sla.effectiveStatus === "Overdue 12d" || sla.effectiveStatus === "Overdue"
            ? "Overdue"
            : sla.effectiveStatus;

        return [
          d.id,
          d.createdAt.toISOString().split("T")[0],
          d.invoicedAt ? d.invoicedAt.toISOString().split("T")[0] : "—",
          d.lead?.name || "",
          d.property?.title || d.propertyTitle || "",
          d.locality || "",
          d.builder || "",
          d.agentName || "Unassigned",
          paiseToDecimalString(d.dealValuePaise),
          d.commissionRate ?? "—",
          paiseToDecimalString(d.brokeragePaise),
          taxConfig.sacCode || "Not configured",
          d.gstRatePct !== null ? d.gstRatePct.toString() : "—",
          d.gstAmount !== null ? d.gstAmount.toString() : "—",
          d.tdsRatePct !== null ? d.tdsRatePct.toString() : "—",
          d.tdsAmount !== null ? d.tdsAmount.toString() : "—",
          d.netPayableAmount !== null ? d.netPayableAmount.toString() : "—",
          d.agentSplitPct !== null ? d.agentSplitPct.toString() : "—",
          d.agentSplitAmount !== null ? d.agentSplitAmount.toString() : "—",
          statusLabel,
        ]
          .map(csvCell)
          .join(",");
      }),
    ];

    const filename = `${getBrandExportSlug()}-gst-commissions-${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to export GST commissions ledger:", error);
    return NextResponse.json(
      { error: "Failed to export GST commissions ledger" },
      { status: 500 }
    );
  }
}
