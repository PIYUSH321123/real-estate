import { useSyncExternalStore, useCallback } from "react";
import { gharsetuStore } from "@/lib/mock/store";
import { Lead, Contact, Activity, AuditLog, SiteVisit, FollowUpTask, Property, Deal, NotificationItem, CoBrokingListing, DocumentItem } from "@/types/real-estate";

/**
 * Modern React 19 safe subscription hook for GharsetuStore.
 * Completely eliminates cascading render / set-state-in-effect errors.
 */
export function useGharsetuStore() {
  const subscribe = useCallback((onStoreChange: () => void) => {
    return gharsetuStore.subscribe(onStoreChange);
  }, []);

  const contacts = useSyncExternalStore<Contact[]>(
    subscribe,
    () => gharsetuStore.contacts,
    () => gharsetuStore.contacts
  );

  const leads = useSyncExternalStore<Lead[]>(
    subscribe,
    () => gharsetuStore.leads,
    () => gharsetuStore.leads
  );

  const activities = useSyncExternalStore<Activity[]>(
    subscribe,
    () => gharsetuStore.activities,
    () => gharsetuStore.activities
  );

  const auditLogs = useSyncExternalStore<AuditLog[]>(
    subscribe,
    () => gharsetuStore.auditLogs,
    () => gharsetuStore.auditLogs
  );

  const siteVisits = useSyncExternalStore<SiteVisit[]>(
    subscribe,
    () => gharsetuStore.siteVisits,
    () => gharsetuStore.siteVisits
  );

  const followUps = useSyncExternalStore<FollowUpTask[]>(
    subscribe,
    () => gharsetuStore.followUps,
    () => gharsetuStore.followUps
  );

  const properties = useSyncExternalStore<Property[]>(
    subscribe,
    () => gharsetuStore.properties,
    () => gharsetuStore.properties
  );

  const deals = useSyncExternalStore<Deal[]>(
    subscribe,
    () => gharsetuStore.deals,
    () => gharsetuStore.deals
  );

  const coBrokingListings = useSyncExternalStore<CoBrokingListing[]>(
    subscribe,
    () => gharsetuStore.coBrokingListings,
    () => gharsetuStore.coBrokingListings
  );

  const notifications = useSyncExternalStore<NotificationItem[]>(
    subscribe,
    () => gharsetuStore.notifications,
    () => gharsetuStore.notifications
  );

  const documents = useSyncExternalStore<DocumentItem[]>(
    subscribe,
    () => gharsetuStore.documents,
    () => gharsetuStore.documents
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
    store: gharsetuStore,
  };
}

export { gharsetuStore };
