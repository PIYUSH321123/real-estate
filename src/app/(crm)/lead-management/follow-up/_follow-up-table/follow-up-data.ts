export interface FollowUp {
  id: string;
  lead_id: string;
  lead_name: string;
  lead_mobile: string;
  type: "Call" | "WhatsApp" | "SMS";
  due_at: string;
  status: "Pending" | "Completed";
  outcome?: "Answered" | "Not Answered" | "Interested" | "Not Interested" | "Callback";
  notes?: string;
  assigned_to_id: string;
  last_activity?: string;
  completed_at?: string;
  category?: "today" | "overdue" | "upcoming" | "completed" | "all";
}

export interface AutomationRule {
  id: string;
  trigger: string;
  delay: string;
  action: string;
  template: string;
  status: "ON" | "OFF";
}

export interface ChatMessage {
  id: string;
  sender: "agent" | "lead";
  text: string;
  timestamp: string;
  isTemplate?: boolean;
}

export const defaultFollowUps = (): FollowUp[] => [];
export const defaultAutomationRules = (): AutomationRule[] => [];
export const defaultChats = (): Record<string, ChatMessage[]> => ({});
