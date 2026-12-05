export interface Lead {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  age?: number;
  gender?: "Male" | "Female" | "Other";
  city?: string;
  occupation?: string;
  pain_area?: string;
  condition?: string;
  source:
    | "Facebook"
    | "Google"
    | "Instagram"
    | "YouTube"
    | "WhatsApp"
    | "Doctor Referral"
    | "Walk-in"
    | "Health Camp"
    | "Corporate"
    | "Newspaper"
    | "QR Code";
  campaign_id?: string;
  assigned_therapist_id?: string;
  status:
    | "New"
    | "Contacted"
    | "Interested"
    | "Consultation Booked"
    | "Assessment Done"
    | "Converted"
    | "Lost";
  lost_reason?: "Cost" | "Distance" | "No Response" | "Chose Competitor" | "Other" | string;
  notes?: string;
  branch_id: string;
  created_at: string;
  converted_at?: string;
  patient_id?: string;
}

export interface ActivityLog {
  id: string;
  lead_id: string;
  type:
    | "creation"
    | "status_change"
    | "call"
    | "sms"
    | "whatsapp"
    | "followup"
    | "conversion"
    | "edit";
  title: string;
  description: string;
  timestamp: string;
  operator?: string;
}

export interface Therapist {
  id: string;
  name: string;
  role: string;
}

export interface Branch {
  id: string;
  name: string;
}

export interface Campaign {
  id: string;
  name: string;
  source: string;
}

export const mockTherapists: Therapist[] = [];
export const mockBranches: Branch[] = [];
export const mockCampaigns: Campaign[] = [];
export const initialLeads: Lead[] = [];
export const initialActivities: ActivityLog[] = [];
