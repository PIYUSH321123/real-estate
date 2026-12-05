import { useSyncExternalStore, useCallback, useEffect } from "react";
import { crmStore, WhatsAppMessageItem, LoanApplicationItem, CurrentUserInfo } from "@/lib/store/crm-store";
import {
  Lead,
  Contact,
  Activity,
  AuditLog,
  SiteVisit,
  FollowUpTask,
  Property,
  Deal,
  NotificationItem,
  CoBrokingListing,
  DocumentItem,
  CallLog,
  Referral,
} from "@/types/real-estate";
import {
  ConsentRecord,
  OptOutRecord,
  ComplianceLog,
  NumberRouteItem,
  ComplianceStats,
} from "@/types/compliance";

/**
 * React 19 safe subscription hook for API-backed CrmStore.
 * Automatically hydrates all slices from PostgreSQL via /api/crm/bootstrap.
 */
export function useCrmStore() {
  useEffect(() => {
    void crmStore.syncFromServer();
  }, []);

  const subscribe = useCallback((onStoreChange: () => void) => {
    return crmStore.subscribe(onStoreChange);
  }, []);

  const contacts = useSyncExternalStore<Contact[]>(
    subscribe,
    () => crmStore.contacts,
    () => crmStore.contacts
  );

  const leads = useSyncExternalStore<Lead[]>(
    subscribe,
    () => crmStore.leads,
    () => crmStore.leads
  );

  const activities = useSyncExternalStore<Activity[]>(
    subscribe,
    () => crmStore.activities,
    () => crmStore.activities
  );

  const auditLogs = useSyncExternalStore<AuditLog[]>(
    subscribe,
    () => crmStore.auditLogs,
    () => crmStore.auditLogs
  );

  const siteVisits = useSyncExternalStore<SiteVisit[]>(
    subscribe,
    () => crmStore.siteVisits,
    () => crmStore.siteVisits
  );

  const followUps = useSyncExternalStore<FollowUpTask[]>(
    subscribe,
    () => crmStore.followUps,
    () => crmStore.followUps
  );

  const properties = useSyncExternalStore<Property[]>(
    subscribe,
    () => crmStore.properties,
    () => crmStore.properties
  );

  const deals = useSyncExternalStore<Deal[]>(
    subscribe,
    () => crmStore.deals,
    () => crmStore.deals
  );

  const coBrokingListings = useSyncExternalStore<CoBrokingListing[]>(
    subscribe,
    () => crmStore.coBrokingListings,
    () => crmStore.coBrokingListings
  );

  const notifications = useSyncExternalStore<NotificationItem[]>(
    subscribe,
    () => crmStore.notifications,
    () => crmStore.notifications
  );

  const documents = useSyncExternalStore<DocumentItem[]>(
    subscribe,
    () => crmStore.documents,
    () => crmStore.documents
  );

  const consents = useSyncExternalStore<ConsentRecord[]>(
    subscribe,
    () => crmStore.consents,
    () => crmStore.consents
  );

  const optOuts = useSyncExternalStore<OptOutRecord[]>(
    subscribe,
    () => crmStore.optOuts,
    () => crmStore.optOuts
  );

  const complianceLogs = useSyncExternalStore<ComplianceLog[]>(
    subscribe,
    () => crmStore.complianceLogs,
    () => crmStore.complianceLogs
  );

  const numberRoutes = useSyncExternalStore<NumberRouteItem[]>(
    subscribe,
    () => crmStore.numberRoutes,
    () => crmStore.numberRoutes
  );

  const complianceStats = useSyncExternalStore<ComplianceStats>(
    subscribe,
    () => crmStore.complianceStats,
    () => crmStore.complianceStats
  );

  const calls = useSyncExternalStore<CallLog[]>(
    subscribe,
    () => crmStore.calls,
    () => crmStore.calls
  );

  const whatsappMessages = useSyncExternalStore<WhatsAppMessageItem[]>(
    subscribe,
    () => crmStore.whatsappMessages,
    () => crmStore.whatsappMessages
  );

  const loans = useSyncExternalStore<LoanApplicationItem[]>(
    subscribe,
    () => crmStore.loans,
    () => crmStore.loans
  );

  const referrals = useSyncExternalStore<Referral[]>(
    subscribe,
    () => crmStore.referrals,
    () => crmStore.referrals
  );

  const currentUser = useSyncExternalStore<CurrentUserInfo | null>(
    subscribe,
    () => crmStore.currentUser,
    () => crmStore.currentUser
  );

  const isHydrated = useSyncExternalStore<boolean>(
    subscribe,
    () => crmStore.isHydrated,
    () => crmStore.isHydrated
  );

  return {
    contacts,
    leads,
    activities,
    auditLogs,
    siteVisits,
    followUps,
    properties,
    deals,
    notifications,
    coBrokingListings,
    documents,
    consents,
    optOuts,
    complianceLogs,
    numberRoutes,
    complianceStats,
    calls,
    whatsappMessages,
    loans,
    referrals,
    currentUser,
    isHydrated,
    store: crmStore,
  };
}

export const useGharsetuStore = useCrmStore;
export { crmStore, crmStore as gharsetuStore };
