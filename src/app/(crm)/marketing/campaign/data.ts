export interface Campaign {
  id: string;
  campaign_name: string;
  source:
    | "Facebook"
    | "Google"
    | "Instagram"
    | "YouTube"
    | "WhatsApp"
    | "MagicBricks"
    | "99acres"
    | "Walk-in"
    | "Hoarding QR"
    | "Corporate"
    | "Newspaper"
    | "QR Code";
  budget: number;
  leads: number;
  converted: number;
  revenue: number;
  status: "Active" | "Paused" | "Completed" | "Draft";
  start_date: string;
  end_date: string | null;
  target_condition?: string;
  landing_page_url?: string;
  assigned_staff_id?: string;
  branch_id: string;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  name: string;
  role: string;
}

export interface Branch {
  id: string;
  name: string;
}

// Empty in source code; live records load from PostgreSQL / API or dev `npm run seed:demo`.
export const mockUsers: User[] = [];
export const mockBranches: Branch[] = [];
export const mockCampaigns: Campaign[] = [];

export async function fetchMockUsers(): Promise<User[]> {
  return mockUsers;
}

export async function fetchMockBranches(): Promise<Branch[]> {
  return mockBranches;
}
