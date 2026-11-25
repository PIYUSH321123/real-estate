export interface Campaign {
    id: string
    campaign_name: string
    source: "Facebook" | "Google" | "Instagram" | "YouTube" | "WhatsApp" | "MagicBricks" | "99acres" | "Walk-in" | "Hoarding QR" | "Corporate" | "Newspaper" | "QR Code"
    budget: number
    leads: number
    converted: number
    revenue: number
    status: "Active" | "Paused" | "Completed" | "Draft"
    start_date: string
    end_date: string | null
    target_condition?: string
    landing_page_url?: string
    assigned_staff_id?: string
    branch_id: string
    notes?: string
    created_by: string
    created_at: string
    updated_at: string
}

export interface User {
    id: string
    name: string
    role: string
}

export interface Branch {
    id: string
    name: string
}

export const mockUsers: User[] = [
    { id: "usr-1", name: "Sameer Khan", role: "Senior Sales Consultant" },
    { id: "usr-2", name: "Pooja Iyer", role: "Luxury Property Consultant" },
    { id: "usr-3", name: "Anita Rao", role: "Commercial Advisory Lead" },
    { id: "usr-4", name: "Rohit Jain", role: "Area Sales Manager" }
]

export const mockBranches: Branch[] = [
    { id: "br-1", name: "Pune - Baner Main Hub" },
    { id: "br-2", name: "Pune - Hinjewadi Tech Corridor" },
    { id: "br-3", name: "Pune - Kharadi IT Park Hub" },
    { id: "br-4", name: "Mumbai - Bandra Kurla Complex" }
]

export async function fetchMockUsers(): Promise<User[]> {
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(mockUsers)
        }, 300)
    })
}

export async function fetchMockBranches(): Promise<Branch[]> {
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(mockBranches)
        }, 300)
    })
}

export const mockCampaigns: Campaign[] = [
    {
        id: "camp-1",
        campaign_name: "Skyline Heights Luxury 3 BHK Launch",
        source: "Facebook",
        budget: 120000,
        leads: 84,
        converted: 6,
        revenue: 870000,
        status: "Active",
        start_date: "2026-10-01",
        end_date: "2026-12-31",
        target_condition: "HNIs, Tech Directors & Corporate Executives in West Pune",
        landing_page_url: "https://gharsetu.in/projects/skyline-heights",
        assigned_staff_id: "usr-1",
        branch_id: "br-1",
        notes: "Targeting high net worth IT professionals within 8km radius of Baner.",
        created_by: "usr-1",
        created_at: "2026-10-01T10:00:00Z",
        updated_at: "2026-10-01T10:00:00Z",
    },
    {
        id: "camp-2",
        campaign_name: "Metro Square 2 BHK Hinjewadi Fast-Track",
        source: "Google",
        budget: 95000,
        leads: 132,
        converted: 11,
        revenue: 1240000,
        status: "Active",
        start_date: "2026-09-15",
        end_date: null,
        target_condition: "IT Professionals & First-time Homebuyers in Hinjewadi Phases 1-3",
        landing_page_url: "https://gharsetu.in/projects/metro-square",
        assigned_staff_id: "usr-2",
        branch_id: "br-2",
        notes: "High intent search ads for '2 BHK flats in Hinjewadi near Infosys'.",
        created_by: "usr-2",
        created_at: "2026-09-15T08:30:00Z",
        updated_at: "2026-09-15T08:30:00Z",
    },
    {
        id: "camp-3",
        campaign_name: "Orchid Villas 4 BHK Kharadi Elite Pre-Launch",
        source: "Instagram",
        budget: 150000,
        leads: 56,
        converted: 4,
        revenue: 1420000,
        status: "Active",
        start_date: "2026-10-15",
        end_date: "2026-12-15",
        target_condition: "Ultra-luxury Villa Buyers & Global NRI Investors",
        landing_page_url: "https://gharsetu.in/projects/orchid-villas",
        assigned_staff_id: "usr-2",
        branch_id: "br-3",
        notes: "Cinematic drone video ads highlighting private rooftop pools and golf putting greens.",
        created_by: "usr-2",
        created_at: "2026-10-10T12:00:00Z",
        updated_at: "2026-10-10T12:00:00Z",
    },
    {
        id: "camp-4",
        campaign_name: "Green Acres Lonavala Farmhouse Plots",
        source: "WhatsApp",
        budget: 45000,
        leads: 92,
        converted: 8,
        revenue: 520000,
        status: "Active",
        start_date: "2026-10-01",
        end_date: "2026-11-30",
        target_condition: "Second-home Buyers & High-yield Land Investors",
        landing_page_url: "https://gharsetu.in/projects/green-acres",
        assigned_staff_id: "usr-3",
        branch_id: "br-1",
        notes: "WhatsApp catalogue broadcast to verified investor list.",
        created_by: "usr-3",
        created_at: "2026-10-01T09:15:00Z",
        updated_at: "2026-10-01T09:15:00Z",
    },
    {
        id: "camp-5",
        campaign_name: "Baner High Street Hoarding QR Campaign",
        source: "QR Code",
        budget: 35000,
        leads: 52,
        converted: 4,
        revenue: 480000,
        status: "Active",
        start_date: "2026-09-01",
        end_date: "2026-12-31",
        target_condition: "Local Drive-by Visitors & High Street Shoppers",
        landing_page_url: "https://gharsetu.in/r/hoarding-baner",
        assigned_staff_id: "usr-1",
        branch_id: "br-1",
        notes: "3 prominent hoardings near Balewadi High Street with instant WhatsApp QR.",
        created_by: "usr-1",
        created_at: "2026-09-01T14:40:00Z",
        updated_at: "2026-09-15T11:00:00Z",
    },
    {
        id: "camp-6",
        campaign_name: "Riverside 1 BHK Hadapsar Tech Starter Homes",
        source: "Facebook",
        budget: 40000,
        leads: 110,
        converted: 9,
        revenue: 450000,
        status: "Completed",
        start_date: "2026-08-01",
        end_date: "2026-10-15",
        target_condition: "Young IT Professionals & First-time Buyers under 32",
        landing_page_url: "https://gharsetu.in/projects/riverside",
        assigned_staff_id: "usr-4",
        branch_id: "br-3",
        notes: "Zero stamp duty incentive promotion for ready possession units.",
        created_by: "usr-4",
        created_at: "2026-07-25T16:00:00Z",
        updated_at: "2026-10-15T18:00:00Z",
    }
]
