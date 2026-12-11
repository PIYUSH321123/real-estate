-- CreateIndex
CREATE INDEX "AuditLog_companyId_idx" ON "AuditLog"("companyId");

-- CreateIndex
CREATE INDEX "AuditLog_companyId_createdAt_idx" ON "AuditLog"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Branch_companyId_idx" ON "Branch"("companyId");

-- CreateIndex
CREATE INDEX "CallLog_companyId_idx" ON "CallLog"("companyId");

-- CreateIndex
CREATE INDEX "CallLog_companyId_leadId_idx" ON "CallLog"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "CallLog_companyId_createdAt_idx" ON "CallLog"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Campaign_companyId_idx" ON "Campaign"("companyId");

-- CreateIndex
CREATE INDEX "Campaign_companyId_status_idx" ON "Campaign"("companyId", "status");

-- CreateIndex
CREATE INDEX "Campaign_companyId_createdAt_idx" ON "Campaign"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "CoBrokingListing_companyId_idx" ON "CoBrokingListing"("companyId");

-- CreateIndex
CREATE INDEX "CoBrokingListing_companyId_status_idx" ON "CoBrokingListing"("companyId", "status");

-- CreateIndex
CREATE INDEX "CoBrokingListing_companyId_createdAt_idx" ON "CoBrokingListing"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "ComplianceLog_companyId_idx" ON "ComplianceLog"("companyId");

-- CreateIndex
CREATE INDEX "ComplianceLog_companyId_evaluatedAt_idx" ON "ComplianceLog"("companyId", "evaluatedAt");

-- CreateIndex
CREATE INDEX "ComplianceLog_companyId_phoneE164_idx" ON "ComplianceLog"("companyId", "phoneE164");

-- CreateIndex
CREATE INDEX "Consent_companyId_idx" ON "Consent"("companyId");

-- CreateIndex
CREATE INDEX "Consent_companyId_phoneE164_idx" ON "Consent"("companyId", "phoneE164");

-- CreateIndex
CREATE INDEX "Consent_companyId_capturedAt_idx" ON "Consent"("companyId", "capturedAt");

-- CreateIndex
CREATE INDEX "Contact_companyId_updatedAt_idx" ON "Contact"("companyId", "updatedAt");

-- CreateIndex
CREATE INDEX "Deal_companyId_idx" ON "Deal"("companyId");

-- CreateIndex
CREATE INDEX "Deal_companyId_status_idx" ON "Deal"("companyId", "status");

-- CreateIndex
CREATE INDEX "Deal_companyId_leadId_idx" ON "Deal"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "Deal_companyId_createdAt_idx" ON "Deal"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "DndEntry_companyId_isActive_idx" ON "DndEntry"("companyId", "isActive");

-- CreateIndex
CREATE INDEX "DocumentRecord_companyId_idx" ON "DocumentRecord"("companyId");

-- CreateIndex
CREATE INDEX "DocumentRecord_companyId_status_idx" ON "DocumentRecord"("companyId", "status");

-- CreateIndex
CREATE INDEX "DocumentRecord_companyId_createdAt_idx" ON "DocumentRecord"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Exercise_companyId_idx" ON "Exercise"("companyId");

-- CreateIndex
CREATE INDEX "FollowUpTask_companyId_idx" ON "FollowUpTask"("companyId");

-- CreateIndex
CREATE INDEX "FollowUpTask_companyId_status_idx" ON "FollowUpTask"("companyId", "status");

-- CreateIndex
CREATE INDEX "FollowUpTask_companyId_leadId_idx" ON "FollowUpTask"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "FollowUpTask_companyId_agentId_idx" ON "FollowUpTask"("companyId", "agentId");

-- CreateIndex
CREATE INDEX "FollowUpTask_companyId_createdAt_idx" ON "FollowUpTask"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Integration_companyId_idx" ON "Integration"("companyId");

-- CreateIndex
CREATE INDEX "Integration_companyId_provider_idx" ON "Integration"("companyId", "provider");

-- CreateIndex
CREATE INDEX "Lead_companyId_status_idx" ON "Lead"("companyId", "status");

-- CreateIndex
CREATE INDEX "Lead_companyId_createdAt_idx" ON "Lead"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_companyId_assignedTherapistId_idx" ON "Lead"("companyId", "assignedTherapistId");

-- CreateIndex
CREATE INDEX "LoanApplication_companyId_idx" ON "LoanApplication"("companyId");

-- CreateIndex
CREATE INDEX "LoanApplication_companyId_leadId_idx" ON "LoanApplication"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "LoanApplication_companyId_createdAt_idx" ON "LoanApplication"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_companyId_idx" ON "Notification"("companyId");

-- CreateIndex
CREATE INDEX "Notification_companyId_userId_isRead_idx" ON "Notification"("companyId", "userId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_companyId_createdAt_idx" ON "Notification"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "NumberRoute_companyId_idx" ON "NumberRoute"("companyId");

-- CreateIndex
CREATE INDEX "NumberRoute_companyId_createdAt_idx" ON "NumberRoute"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "OptOut_companyId_idx" ON "OptOut"("companyId");

-- CreateIndex
CREATE INDEX "OptOut_companyId_phoneE164_idx" ON "OptOut"("companyId", "phoneE164");

-- CreateIndex
CREATE INDEX "OptOut_companyId_optedOutAt_idx" ON "OptOut"("companyId", "optedOutAt");

-- CreateIndex
CREATE INDEX "Patient_companyId_status_idx" ON "Patient"("companyId", "status");

-- CreateIndex
CREATE INDEX "Patient_companyId_assignedTherapistId_idx" ON "Patient"("companyId", "assignedTherapistId");

-- CreateIndex
CREATE INDEX "Project_companyId_idx" ON "Project"("companyId");

-- CreateIndex
CREATE INDEX "Property_companyId_idx" ON "Property"("companyId");

-- CreateIndex
CREATE INDEX "Property_companyId_status_idx" ON "Property"("companyId", "status");

-- CreateIndex
CREATE INDEX "Property_companyId_createdAt_idx" ON "Property"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Referral_companyId_idx" ON "Referral"("companyId");

-- CreateIndex
CREATE INDEX "Referral_companyId_createdAt_idx" ON "Referral"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Session_companyId_idx" ON "Session"("companyId");

-- CreateIndex
CREATE INDEX "Session_companyId_createdAt_idx" ON "Session"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "SiteVisit_companyId_idx" ON "SiteVisit"("companyId");

-- CreateIndex
CREATE INDEX "SiteVisit_companyId_status_idx" ON "SiteVisit"("companyId", "status");

-- CreateIndex
CREATE INDEX "SiteVisit_companyId_leadId_idx" ON "SiteVisit"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "SiteVisit_companyId_agentId_idx" ON "SiteVisit"("companyId", "agentId");

-- CreateIndex
CREATE INDEX "SiteVisit_companyId_createdAt_idx" ON "SiteVisit"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "TreatmentPlan_companyId_idx" ON "TreatmentPlan"("companyId");

-- CreateIndex
CREATE INDEX "User_companyId_idx" ON "User"("companyId");

-- CreateIndex
CREATE INDEX "User_companyId_role_idx" ON "User"("companyId", "role");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_companyId_idx" ON "WhatsAppMessage"("companyId");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_companyId_leadId_idx" ON "WhatsAppMessage"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "WhatsAppMessage_companyId_createdAt_idx" ON "WhatsAppMessage"("companyId", "createdAt");
