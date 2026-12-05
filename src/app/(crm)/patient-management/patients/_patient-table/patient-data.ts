export interface MedicalHistory {
  conditions: string;
  surgeries: string;
  allergies: string;
  medications: string;
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface TimelineEvent {
  id: string;
  type: "appointment" | "payment" | "message" | "status_change" | "document" | "edit" | "creation";
  title: string;
  description: string;
  timestamp: string;
  operator?: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  size: string;
  uploadedAt: string;
  type: string;
  url: string;
}

export interface InvoiceItem {
  id: string;
  date: string;
  amount: number;
  status: "Paid" | "Unpaid" | "Partially Paid";
  description: string;
}

export interface Patient {
  id: string;
  name: string;
  dob: string;
  gender: string;
  blood_group: string;
  mobile: string;
  alt_mobile?: string;
  email: string;
  occupation: string;
  address: string;
  height: number;
  weight: number;
  bmi: string;
  bp: string;
  condition: string;
  assigned_therapist_id: string;
  sessions_attended: number;
  sessions_total: number;
  last_visit: string;
  balance: number;
  status: "Active" | "Completed" | "On Hold";
  created_at: string;
  medical_history: MedicalHistory;
  emergency_contact: EmergencyContact;
  documents: DocumentItem[];
  timeline: TimelineEvent[];
  invoices: InvoiceItem[];
}

export interface Therapist {
  id: string;
  name: string;
  role: string;
}

export const mockTherapists: Therapist[] = [];
export const initialPatients: Patient[] = [];
