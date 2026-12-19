import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import db from "@/lib/db";
import { getCrmSessionContext } from "@/lib/crm-db";
import { checkScopedRateLimit } from "@/lib/rate-limit";
import { toJsonSafe } from "@/lib/serialize";
import {
  AgreementHistoryEntry,
  buildSafeCoBrokingDto,
  COBROKING_AGREEMENT_STATUSES,
  COBROKING_KPI_TOOLTIPS,
  COBROKING_VISIBILITIES,
  isCompanyPartyToCoBrokingRequest,
  isListingVisibleToCaller,
  normalizeAgreementStatus,
  validateCommissionSplitPair,
} from "@/lib/services/co-broking";
import {
  assertPropertyInCompany,
  ForbiddenError,
  handleTenantGuardError,
  NotFoundError,
  requireAnyPermission,
} from "@/lib/tenant-guard";

const CreateCoBrokingListingSchema = z
  .object({
    action: z.literal("create_listing").optional(),
    propertyId: z.string().trim().min(1, "Select a property from your inventory").max(64),
    ownerSplitPct: z.number().min(1).max(99),
    partnerSplitPct: z.number().min(1).max(99),
    visibility: z.enum(COBROKING_VISIBILITIES).default("TENANT"),
    validUntil: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
      .optional(),
  })
  .strict();

const RequestCoBrokeSchema = z
  .object({
    action: z.literal("request_cobroke"),
    listingId: z.string().trim().min(1).max(64),
    message: z.string().trim().max(500).optional(),
  })
  .strict();

const PostCoBrokingSchema = z.union([RequestCoBrokeSchema, CreateCoBrokingListingSchema]);

const UpdateAgreementSchema = z
  .object({
    action: z.literal("update_agreement").optional(),
    id: z.string().trim().min(1).max(64),
    agreementStatus: z.enum(COBROKING_AGREEMENT_STATUSES),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

const RespondCoBrokeRequestSchema = z
  .object({
    action: z.literal("respond_request"),
    requestId: z.string().trim().min(1).max(64),
    status: z.enum(["Accepted", "Declined", "Withdrawn"]),
  })
  .strict();

const PatchCoBrokingSchema = z.union([RespondCoBrokeRequestSchema, UpdateAgreementSchema]);

export async function GET(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only"]);

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const locality = (searchParams.get("locality") || "").trim();
    const split = (searchParams.get("split") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const pageParam = Number(searchParams.get("page") || "1");
    const limitParam = Number(searchParams.get("limit") || "15");
    const page = Math.max(1, Number.isFinite(pageParam) ? Math.trunc(pageParam) : 1);
    const limit = Math.min(50, Math.max(1, Number.isFinite(limitParam) ? Math.trunc(limitParam) : 15));
    const now = new Date();

    // Strict visibility query: own tenant OR explicitly NETWORK & unexpired
    const [rawListings, myProperties, requests, callerCompany] = await Promise.all([
      db.coBrokingListing.findMany({
        where: {
          OR: [
            { companyId: ctx.companyId },
            {
              visibility: "NETWORK",
              OR: [{ validUntil: null }, { validUntil: { gt: now } }],
            },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 250,
        select: {
          id: true,
          companyId: true,
          title: true,
          locality: true,
          sharedByAgent: true,
          type: true,
          priceDisplay: true,
          askingPriceRupees: true,
          commissionSplit: true,
          ownerSplitPct: true,
          partnerSplitPct: true,
          visibility: true,
          validUntil: true,
          status: true,
          agreementStatus: true,
          agreementUpdatedById: true,
          agreementUpdatedAt: true,
          agreementHistory: true,
          createdAt: true,
          company: {
            select: {
              name: true,
              reraId: true,
              verifiedAt: true,
            },
          },
        },
      }),
      db.property.findMany({
        where: { companyId: ctx.companyId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          title: true,
          locality: true,
          bhk: true,
          pricePaise: true,
          priceDisplay: true,
        },
      }),
      db.coBrokingRequest.findMany({
        where: {
          OR: [
            { ownerCompanyId: ctx.companyId },
            { requesterCompanyId: ctx.companyId },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          listingId: true,
          requesterCompanyId: true,
          ownerCompanyId: true,
          status: true,
          message: true,
          respondedAt: true,
          createdAt: true,
          listing: {
            select: {
              title: true,
              locality: true,
              commissionSplit: true,
            },
          },
          requesterCompany: { select: { name: true, reraId: true, verifiedAt: true } },
          ownerCompany: { select: { name: true, reraId: true, verifiedAt: true } },
          respondedBy: { select: { name: true } },
        },
      }),
      db.company.findUnique({
        where: { id: ctx.companyId },
        select: { name: true, reraId: true, verifiedAt: true },
      }),
    ]);

    // Defensive double-check of strict network visibility before DTO mapping
    const safePool = rawListings
      .filter((row) =>
        isListingVisibleToCaller({
          listingCompanyId: row.companyId,
          callerCompanyId: ctx.companyId,
          visibility: row.visibility,
          validUntil: row.validUntil,
          now,
        })
      )
      .map((row) => buildSafeCoBrokingDto({ row, callerCompanyId: ctx.companyId }));

    // Compute DB-backed KPIs across full accessible pool
    const activeAgreementListings = safePool.filter(
      (l) => l.agreementStatus === "Signed by both"
    );
    const pendingSplitsCount = safePool.filter(
      (l) => l.agreementStatus !== "Signed by both"
    ).length;
    const pipelineValueRupees = activeAgreementListings.reduce(
      (sum, item) => sum + (item.askingPriceRupees ?? 0),
      0
    );

    const availableLocalities = Array.from(
      new Set(safePool.map((l) => l.locality).filter(Boolean))
    ).sort();

    // Filter + Paginate
    const filtered = safePool.filter((item) => {
      if (q) {
        const matchQ =
          item.title.toLowerCase().includes(q) ||
          item.locality.toLowerCase().includes(q) ||
          item.sharedByAgent.toLowerCase().includes(q) ||
          item.partnerAgencyName.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q);
        if (!matchQ) return false;
      }
      if (locality && locality !== "all" && item.locality.toLowerCase() !== locality.toLowerCase()) {
        return false;
      }
      if (split && split !== "all" && item.commissionSplit !== split) {
        return false;
      }
      if (status && status !== "all" && item.agreementStatus !== status) {
        return false;
      }
      return true;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));
    const safePage = Math.min(page, totalPages);
    const paginatedListings = filtered.slice((safePage - 1) * limit, safePage * limit);

    return NextResponse.json(
      toJsonSafe({
        success: true,
        listings: paginatedListings,
        totalFiltered,
        page: safePage,
        limit,
        totalPages,
        availableLocalities,
        kpis: {
          networkPool: safePool.length,
          activeAgreements: activeAgreementListings.length,
          pendingSplits: pendingSplitsCount,
          pipelineValueRupees,
        },
        kpiTooltips: COBROKING_KPI_TOOLTIPS,
        properties: myProperties.map((p) => ({
          id: p.id,
          title: p.title,
          locality: p.locality,
          bhk: p.bhk,
          priceRupees: p.pricePaise ? Math.round(Number(p.pricePaise) / 100) : null,
          priceDisplay: p.priceDisplay,
        })),
        requests: requests.map((r) => ({
          id: r.id,
          listingId: r.listingId,
          listingTitle: r.listing.title,
          listingLocality: r.listing.locality,
          commissionSplit: r.listing.commissionSplit,
          isOwner: r.ownerCompanyId === ctx.companyId,
          isRequester: r.requesterCompanyId === ctx.companyId,
          requesterAgencyName: r.requesterCompany.name,
          requesterReraVerified: Boolean(
            r.requesterCompany.reraId?.trim() && r.requesterCompany.verifiedAt
          ),
          ownerAgencyName: r.ownerCompany.name,
          ownerReraVerified: Boolean(
            r.ownerCompany.reraId?.trim() && r.ownerCompany.verifiedAt
          ),
          status: r.status,
          message: r.message || "",
          respondedByName: r.respondedBy?.name || null,
          respondedAt: r.respondedAt ? r.respondedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        })),
        callerAgency: {
          name: callerCompany?.name || "Workspace",
          reraSaved: Boolean(callerCompany?.reraId?.trim()),
          partnerReraVerified: Boolean(
            callerCompany?.reraId?.trim() && callerCompany?.verifiedAt
          ),
        },
      })
    );
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed to fetch co-broking listings:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch co-broking listings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PostCoBrokingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    // 1. Partner submits a co-broke request on a NETWORK listing
    if (payload.action === "request_cobroke") {
      requireAnyPermission(ctx, ["properties:view_all", "properties:view_shared_only", "deals:create"]);

      const rate = await checkScopedRateLimit({
        scope: "cobroking_request",
        key: `${ctx.companyId}:${ctx.userId}`,
        maxAttempts: 20,
        windowMinutes: 10,
      });
      if (!rate.allowed) {
        return NextResponse.json(
          { success: false, error: "Too many co-broking requests. Please wait." },
          { status: 429 }
        );
      }

      const now = new Date();
      const targetListing = await db.coBrokingListing.findFirst({
        where: { id: payload.listingId },
        select: {
          id: true,
          companyId: true,
          title: true,
          visibility: true,
          validUntil: true,
        },
      });

      if (
        !targetListing ||
        targetListing.companyId === ctx.companyId ||
        !isListingVisibleToCaller({
          listingCompanyId: targetListing.companyId,
          callerCompanyId: ctx.companyId,
          visibility: targetListing.visibility,
          validUntil: targetListing.validUntil,
          now,
        })
      ) {
        throw new NotFoundError("Network listing not available for co-broking");
      }

      const createdReq = await db.$transaction(async (tx) => {
        const existing = await tx.coBrokingRequest.findUnique({
          where: {
            listingId_requesterCompanyId: {
              listingId: targetListing.id,
              requesterCompanyId: ctx.companyId,
            },
          },
        });

        if (existing && (existing.status === "Pending" || existing.status === "Accepted")) {
          return { conflict: true as const, request: existing };
        }

        const saved = existing
          ? await tx.coBrokingRequest.update({
              where: { id: existing.id },
              data: {
                status: "Pending",
                message: payload.message || null,
                respondedById: null,
                respondedAt: null,
              },
            })
          : await tx.coBrokingRequest.create({
              data: {
                listingId: targetListing.id,
                requesterCompanyId: ctx.companyId,
                ownerCompanyId: targetListing.companyId,
                status: "Pending",
                message: payload.message || null,
              },
            });

        await tx.notification.create({
          data: {
            companyId: targetListing.companyId,
            type: "match",
            title: "New Co-broking Request",
            message: `Partner agency requested co-broking access on "${targetListing.title}".`,
            linkUrl: "/co-broking",
            severity: "info",
          },
        });

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "co_broking_request",
            entityId: saved.id,
            action: "REQUEST_SENT",
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: { listingId: targetListing.id, status: "Pending" },
          },
        });

        return { conflict: false as const, request: saved };
      });

      if (createdReq.conflict) {
        return NextResponse.json(
          { success: false, error: "An active or accepted request already exists for this listing." },
          { status: 409 }
        );
      }

      return NextResponse.json({ success: true, request: createdReq.request }, { status: 201 });
    }

    // 2. Owner shares an inventory Property to the tenant/network pool
    requireAnyPermission(ctx, ["properties:create", "properties:edit", "properties:view_shared_only"]);

    const rate = await checkScopedRateLimit({
      scope: "cobroking_share",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 20,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many listing shares. Please wait." },
        { status: 429 }
      );
    }

    const property = await assertPropertyInCompany(payload.propertyId, ctx.companyId);
    const splitCheck = validateCommissionSplitPair(
      payload.ownerSplitPct,
      payload.partnerSplitPct
    );
    if (!splitCheck.valid) {
      return NextResponse.json(
        { success: false, error: splitCheck.error },
        { status: 400 }
      );
    }

    let validUntilDate: Date | null = null;
    if (payload.validUntil) {
      validUntilDate = new Date(`${payload.validUntil}T23:59:59.000Z`);
      if (Number.isNaN(validUntilDate.getTime()) || validUntilDate.getTime() < Date.now()) {
        return NextResponse.json(
          { success: false, error: "Validity date must be today or a future date." },
          { status: 400 }
        );
      }
    }

    const askingRupees = property.pricePaise
      ? Math.round((Number(property.pricePaise) / 100) * 100) / 100
      : null;
    const now = new Date();
    const initialHistory: AgreementHistoryEntry[] = [
      {
        status: "Draft",
        updatedById: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.userRole,
        at: now.toISOString(),
        note: "Shared to co-broking pool",
      },
    ];

    const newListing = await db.$transaction(async (tx) => {
      const created = await tx.coBrokingListing.create({
        data: {
          companyId: ctx.companyId,
          propertyId: property.id,
          title: `${property.title} · ${property.locality}`,
          locality: property.locality,
          type: property.bhk || property.type || "Apartment",
          priceDisplay: property.priceDisplay,
          askingPriceRupees: askingRupees,
          commissionSplit: splitCheck.label,
          ownerSplitPct: splitCheck.ownerSplitPct,
          partnerSplitPct: splitCheck.partnerSplitPct,
          visibility: payload.visibility,
          validUntil: validUntilDate,
          sharedByAgent: ctx.userName,
          status: "Available",
          agreementStatus: "Draft",
          agreementUpdatedById: ctx.userId,
          agreementUpdatedAt: now,
          agreementHistory: initialHistory as unknown as object,
        },
      });

      await tx.notification.create({
        data: {
          companyId: ctx.companyId,
          userId: ctx.userId,
          userName: ctx.userName,
          type: "match",
          title: "Co-broking Listing Added",
          message: `${created.title} shared (${payload.visibility}, split ${splitCheck.label}).`,
          linkUrl: "/co-broking",
          severity: "info",
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "co_broking",
          entityId: created.id,
          action: "CREATE",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            propertyId: property.id,
            visibility: payload.visibility,
            ownerSplitPct: splitCheck.ownerSplitPct,
            partnerSplitPct: splitCheck.partnerSplitPct,
          },
        },
      });

      return created;
    });

    return NextResponse.json(toJsonSafe({ success: true, listing: newListing }), { status: 201 });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed in POST /api/co-broking:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process co-broking action" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await getCrmSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchCoBrokingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    // 1. Respond to CoBrokingRequest (Accept / Decline / Withdraw)
    if (payload.action === "respond_request") {
      requireAnyPermission(ctx, [
        "properties:edit",
        "properties:view_shared_only",
        "deals:edit",
        "deals:approve",
      ]);

      const rate = await checkScopedRateLimit({
        scope: "cobroking_request_respond",
        key: `${ctx.companyId}:${ctx.userId}`,
        maxAttempts: 30,
        windowMinutes: 10,
      });
      if (!rate.allowed) {
        return NextResponse.json({ error: "Too many requests" }, { status: 429 });
      }

      const updatedReq = await db.$transaction(async (tx) => {
        const existing = await tx.coBrokingRequest.findUnique({
          where: { id: payload.requestId },
          include: { listing: { select: { title: true } } },
        });
        if (
          !existing ||
          !isCompanyPartyToCoBrokingRequest({
            callerCompanyId: ctx.companyId,
            requesterCompanyId: existing.requesterCompanyId,
            ownerCompanyId: existing.ownerCompanyId,
          })
        ) {
          throw new NotFoundError("Co-broking request not found");
        }

        if (existing.status !== "Pending") {
          throw new ForbiddenError(`Only Pending requests can transition (current: ${existing.status}).`);
        }

        if (payload.status === "Withdrawn") {
          if (existing.requesterCompanyId !== ctx.companyId) {
            throw new ForbiddenError("Only the requesting agency may withdraw this request.");
          }
        } else {
          if (existing.ownerCompanyId !== ctx.companyId) {
            throw new ForbiddenError("Only the listing owner agency may accept or decline.");
          }
        }

        const now = new Date();
        const saved = await tx.coBrokingRequest.update({
          where: { id: existing.id },
          data: {
            status: payload.status,
            respondedById: ctx.userId,
            respondedAt: now,
          },
        });

        const notifyCompanyId =
          payload.status === "Withdrawn"
            ? existing.ownerCompanyId
            : existing.requesterCompanyId;

        await tx.notification.create({
          data: {
            companyId: notifyCompanyId,
            type: "match",
            title: `Co-broking Request ${payload.status}`,
            message: `Co-broking request for "${existing.listing.title}" was marked ${payload.status}.`,
            linkUrl: "/co-broking",
            severity: "info",
          },
        });

        await tx.auditLog.create({
          data: {
            companyId: ctx.companyId,
            entityType: "co_broking_request",
            entityId: existing.id,
            action: `REQUEST_${payload.status.toUpperCase()}`,
            actorId: ctx.userId,
            actorName: ctx.userName,
            actorRole: ctx.userRole,
            changes: {
              listingId: existing.listingId,
              from: existing.status,
              to: payload.status,
            },
          },
        });

        return saved;
      });

      return NextResponse.json({ success: true, request: updatedReq });
    }

    // 2. Record Manual Agreement Status Update
    requireAnyPermission(ctx, ["properties:edit", "deals:approve", "deals:edit"]);

    const rate = await checkScopedRateLimit({
      scope: "cobroking_agreement_update",
      key: `${ctx.companyId}:${ctx.userId}`,
      maxAttempts: 30,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many updates" }, { status: 429 });
    }

    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.coBrokingListing.findFirst({
        where: { id: payload.id },
        include: {
          requests: {
            where: { requesterCompanyId: ctx.companyId, status: "Accepted" },
            select: { id: true },
          },
        },
      });
      if (!existing) {
        throw new NotFoundError("Co-broking listing not found");
      }

      const isOwner = existing.companyId === ctx.companyId;
      const isAcceptedPartner = existing.requests.length > 0;
      if (!isOwner && !isAcceptedPartner) {
        throw new NotFoundError("Co-broking listing not found");
      }
      if (!isOwner && payload.agreementStatus !== "Signed by partner") {
        throw new ForbiddenError("Accepted partners may only record 'Signed by partner'.");
      }

      const now = new Date();
      const prevHistory = Array.isArray(existing.agreementHistory)
        ? (existing.agreementHistory as unknown as AgreementHistoryEntry[])
        : [];
      const nextHistory: AgreementHistoryEntry[] = [
        ...prevHistory,
        {
          status: payload.agreementStatus,
          updatedById: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          at: now.toISOString(),
          ...(payload.note ? { note: payload.note } : {}),
        },
      ];

      await tx.coBrokingListing.update({
        where: { id: existing.id },
        data: {
          agreementStatus: payload.agreementStatus,
          agreementUpdatedById: ctx.userId,
          agreementUpdatedAt: now,
          agreementHistory: nextHistory as unknown as object,
          status: payload.agreementStatus === "Signed by both" ? "Signed" : "Available",
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: ctx.companyId,
          entityType: "co_broking",
          entityId: existing.id,
          action: "AGREEMENT_STATUS_UPDATED",
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.userRole,
          changes: {
            agreementStatus: {
              from: normalizeAgreementStatus(existing.agreementStatus),
              to: payload.agreementStatus,
            },
            ...(payload.note ? { note: payload.note } : {}),
          },
        },
      });

      return { id: existing.id, agreementStatus: payload.agreementStatus };
    });

    return NextResponse.json({ success: true, listing: updated });
  } catch (error) {
    const guarded = handleTenantGuardError(error);
    if (guarded) return guarded;
    console.error("Failed in PATCH /api/co-broking:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update co-broking record" },
      { status: 500 }
    );
  }
}
