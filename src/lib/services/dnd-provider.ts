import db from "@/lib/db";
import { toE164 } from "@/lib/utils/phone-normalize";

export interface DndLookupResult {
  isDnd: boolean;
  source: string;
  reason: string;
  registeredAt?: string;
  lookupFailed?: boolean;
  externalChecked?: boolean;
}

export interface DndLookupProvider {
  readonly name: string;
  checkNumber(params: {
    companyId: string;
    phoneE164: string;
  }): Promise<DndLookupResult>;
}

/**
 * Internal database-backed DND registry lookup provider.
 * Fails closed (`isDnd: true`, `lookupFailed: true`) on missing inputs or lookup errors.
 */
export class InternalDndLookupProvider implements DndLookupProvider {
  readonly name = "internal_db";

  async checkNumber(params: {
    companyId: string;
    phoneE164: string;
  }): Promise<DndLookupResult> {
    if (!params.companyId || !params.phoneE164) {
      return {
        isDnd: true,
        source: this.name,
        reason: "Number is on DND check fail-closed: missing companyId or phone number",
        lookupFailed: true,
      };
    }

    const normalizedPhone = toE164(params.phoneE164);

    try {
      const entry = await db.dndEntry.findFirst({
        where: {
          companyId: params.companyId,
          phoneE164: normalizedPhone,
          isActive: true,
        },
        select: {
          source: true,
          reason: true,
          registeredAt: true,
        },
      });

      if (entry) {
        return {
          isDnd: true,
          source: entry.source || this.name,
          reason: entry.reason || "Number is on DND",
          registeredAt: entry.registeredAt.toISOString(),
        };
      }

      return {
        isDnd: false,
        source: this.name,
        reason: "Number is clear on internal DND registry",
      };
    } catch (error) {
      console.error("[DND Lookup Error] Failing closed:", error);
      return {
        isDnd: true,
        source: this.name,
        reason: "DND lookup failed (failing closed)",
        lookupFailed: true,
      };
    }
  }
}

const internalDndProvider = new InternalDndLookupProvider();
let externalDndProvider: DndLookupProvider | null = null;

/**
 * Allows plugging in a real external NDNC registry lookup provider at runtime/startup
 * without modifying compliance gate consumers.
 */
export function registerExternalDndProvider(provider: DndLookupProvider | null): void {
  externalDndProvider = provider;
}

export function isExternalNdncWired(): boolean {
  return externalDndProvider !== null;
}

/**
 * Checks internal DND registry first, then optional external NDNC provider if registered.
 * Any error or missing input fails closed (`isDnd: true`).
 */
export async function checkDndStatus(params: {
  companyId: string;
  phoneE164: string;
}): Promise<DndLookupResult> {
  const internalResult = await internalDndProvider.checkNumber(params);
  if (internalResult.isDnd || internalResult.lookupFailed) {
    return { ...internalResult, externalChecked: false };
  }

  if (externalDndProvider) {
    try {
      const extResult = await externalDndProvider.checkNumber(params);
      if (extResult.isDnd || extResult.lookupFailed) {
        return { ...extResult, externalChecked: true };
      }
      return { ...extResult, isDnd: false, externalChecked: true };
    } catch (error) {
      console.error("[External NDNC Provider Error] Failing closed:", error);
      return {
        isDnd: true,
        source: externalDndProvider.name,
        reason: "External NDNC DND lookup failed (failing closed)",
        lookupFailed: true,
        externalChecked: false,
      };
    }
  }

  return { ...internalResult, externalChecked: false };
}
