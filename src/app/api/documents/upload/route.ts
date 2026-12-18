import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { checkScopedRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import {
  AADHAAR_CONSENT_TEXT,
  AADHAAR_UPLOAD_HINT,
  DOCUMENT_MAX_BYTES,
  STORAGE_TRUTHFUL_LABEL,
  STORAGE_UNCONFIGURED_LABEL,
} from "@/lib/constants/documents";
import {
  deletePrivateDocumentObject,
  hashDocumentToken,
  hasSupabaseStorageEnv,
  resolvePostUploadStatus,
  StorageNotConfiguredError,
  uploadPrivateDocumentBytes,
  validateAadhaarLast4Input,
} from "@/lib/services/document-vault";

export async function GET(req: NextRequest) {
  try {
    const ip = extractTrustedClientIp((n) => req.headers.get(n));
    const rate = await checkScopedRateLimit({
      scope: "public_doc_upload_lookup",
      key: ip,
      ipAddress: ip,
      maxAttempts: 40,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const rawToken = (searchParams.get("token") || "").trim();
    if (!rawToken || rawToken.length < 20) {
      return NextResponse.json({ error: "Invalid upload link" }, { status: 400 });
    }

    const tokenHash = hashDocumentToken(rawToken);
    const tokenRow = await db.documentUploadToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        purpose: true,
        expiresAt: true,
        usedAt: true,
        maxUses: true,
        useCount: true,
        document: {
          select: {
            id: true,
            docTitle: true,
            dealName: true,
            requiredFor: true,
          },
        },
      },
    });

    if (!tokenRow || tokenRow.purpose !== "upload" || !tokenRow.document) {
      return NextResponse.json(
        { error: "This upload link is invalid or no longer exists." },
        { status: 404 }
      );
    }

    const now = new Date();
    if (tokenRow.expiresAt <= now) {
      return NextResponse.json(
        { error: "This upload link has expired. Request a new link from your advisor." },
        { status: 410 }
      );
    }

    if (tokenRow.usedAt !== null || tokenRow.useCount >= tokenRow.maxUses) {
      return NextResponse.json(
        { error: "This single-use upload link has already been completed." },
        { status: 410 }
      );
    }

    const storageEnv = hasSupabaseStorageEnv();

    return NextResponse.json(
      {
        valid: true,
        docTitle: tokenRow.document.docTitle,
        dealLabel: tokenRow.document.dealName,
        requiredFor: tokenRow.document.requiredFor,
        expiresAt: tokenRow.expiresAt.toISOString(),
        maxBytes: DOCUMENT_MAX_BYTES,
        allowedTypes: ["application/pdf", "image/jpeg", "image/png"],
        consentText: AADHAAR_CONSENT_TEXT,
        aadhaarHint: AADHAAR_UPLOAD_HINT,
        storageReady: storageEnv.configured,
        storageLabel: storageEnv.configured
          ? STORAGE_TRUTHFUL_LABEL
          : STORAGE_UNCONFIGURED_LABEL,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    console.error("Failed to validate upload link");
    return NextResponse.json(
      { error: "Unable to verify upload link" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let uploadedPath: string | null = null;

  try {
    const ip = extractTrustedClientIp((n) => req.headers.get(n));
    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
    }

    const rawToken = String(formData.get("token") || "").trim();
    const consentAccepted = String(formData.get("consentAccepted") || "") === "true";
    const rawAadhaarLast4 = formData.get("aadhaarLast4");
    const fileEntry = formData.get("file");

    if (!rawToken || rawToken.length < 20) {
      return NextResponse.json({ error: "Invalid upload token" }, { status: 400 });
    }

    const tokenHash = hashDocumentToken(rawToken);
    const rate = await checkScopedRateLimit({
      scope: "public_doc_upload_submit",
      key: `${ip}:${tokenHash.slice(0, 16)}`,
      ipAddress: ip,
      maxAttempts: 10,
      windowMinutes: 10,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many upload attempts. Please wait before trying again." },
        { status: 429 }
      );
    }

    if (!consentAccepted) {
      return NextResponse.json(
        { error: "Explicit consent is required before uploading documents." },
        { status: 400 }
      );
    }

    const aadhaarCheck = validateAadhaarLast4Input(
      typeof rawAadhaarLast4 === "string" ? rawAadhaarLast4 : null
    );
    if (!aadhaarCheck.valid) {
      return NextResponse.json({ error: aadhaarCheck.error }, { status: 400 });
    }

    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: "Please attach a PDF, JPG, or PNG file." }, { status: 400 });
    }

    if (fileEntry.size <= 0 || fileEntry.size > DOCUMENT_MAX_BYTES) {
      return NextResponse.json(
        { error: "File must be non-empty and at most 10 MB." },
        { status: 400 }
      );
    }

    const tokenRow = await db.documentUploadToken.findUnique({
      where: { tokenHash },
      include: {
        document: {
          select: {
            id: true,
            companyId: true,
            leadId: true,
            dealName: true,
            docTitle: true,
          },
        },
      },
    });

    if (!tokenRow || tokenRow.purpose !== "upload" || !tokenRow.document) {
      return NextResponse.json({ error: "Invalid upload link." }, { status: 404 });
    }

    const now = new Date();
    if (tokenRow.expiresAt <= now) {
      return NextResponse.json({ error: "This upload link has expired." }, { status: 410 });
    }
    if (tokenRow.usedAt !== null || tokenRow.useCount >= tokenRow.maxUses) {
      return NextResponse.json(
        { error: "This upload link has already been used." },
        { status: 410 }
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const stored = await uploadPrivateDocumentBytes({
      companyId: tokenRow.companyId,
      leadId: tokenRow.document.leadId,
      buffer,
      declaredMime: fileEntry.type,
    });
    uploadedPath = stored.storagePath;

    const nextDocStatus = resolvePostUploadStatus(stored.scanResult);

    const committed = await db.$transaction(async (tx) => {
      const consumed = await tx.documentUploadToken.updateMany({
        where: {
          id: tokenRow.id,
          usedAt: null,
          expiresAt: { gt: now },
          useCount: { lt: tokenRow.maxUses },
        },
        data: {
          useCount: { increment: 1 },
          usedAt: tokenRow.useCount + 1 >= tokenRow.maxUses ? now : null,
        },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await tx.documentRecord.updateMany({
        where: { id: tokenRow.document!.id, companyId: tokenRow.companyId },
        data: {
          status: nextDocStatus,
          storagePath: stored.storagePath,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          aadhaarLast4: aadhaarCheck.last4,
          consentAcceptedAt: now,
          rejectionReason: null,
          note:
            nextDocStatus === "Uploaded"
              ? `Uploaded via buyer link (${stored.mimeType}) · scan clean (${stored.scanResult.provider})`
              : `Pending malware scan before download (${stored.mimeType})`,
        },
      });

      await tx.notification.create({
        data: {
          companyId: tokenRow.companyId,
          userId: tokenRow.createdById || undefined,
          userName: "Team",
          type: "document",
          title:
            nextDocStatus === "Uploaded"
              ? "Document Uploaded & Scanned Clean"
              : "Document Uploaded (Pending Scan)",
          message:
            nextDocStatus === "Uploaded"
              ? `${tokenRow.document!.dealName}: "${tokenRow.document!.docTitle}" uploaded and passed scan.`
              : `${tokenRow.document!.dealName}: "${tokenRow.document!.docTitle}" stored in Pending scan; download blocked until scanned.`,
          linkUrl: "/documents",
          severity: nextDocStatus === "Uploaded" ? "info" : "warning",
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: tokenRow.companyId,
          entityType: "document",
          entityId: tokenRow.document!.id,
          action: "BUYER_UPLOAD",
          actorId: tokenRow.document!.leadId || tokenRow.id,
          actorName: "Buyer Link",
          actorRole: "EXTERNAL",
          changes: {
            mimeType: stored.mimeType,
            fileSizeBytes: stored.fileSizeBytes,
            hasMaskedAadhaarLast4: Boolean(aadhaarCheck.last4),
            consentAcceptedAt: now.toISOString(),
          },
        },
      });

      return true;
    });

    if (!committed) {
      if (uploadedPath) {
        await deletePrivateDocumentObject(uploadedPath);
      }
      return NextResponse.json(
        { error: "This upload link was already redeemed or expired." },
        { status: 410 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Document received securely for verification.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (uploadedPath) {
      await deletePrivateDocumentObject(uploadedPath);
    }
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof Error) {
      const msg = error.message;
      if (
        msg.includes("Only valid PDF") ||
        msg.includes("exceeds maximum") ||
        msg.includes("does not match") ||
        msg.includes("flag") ||
        msg.includes("empty")
      ) {
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }
    console.error("Failed processing buyer document upload");
    return NextResponse.json(
      { error: "Failed to complete document upload" },
      { status: 500 }
    );
  }
}
