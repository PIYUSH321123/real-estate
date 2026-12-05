export interface Project {
  id: string;
  project_name: string;
  company_name: string;
  status: "Active" | "Inactive" | "Pending" | "Suspended";
  subscription_plan: "Basic" | "Pro" | "Growth" | "Enterprise";
  renewal_date: string;
  budget: number;
  lead_name: string;
  email: string;
  created_at: string;
  slug?: string;
}

export const mockProjects: Project[] = [];

export function getProjectSlug(projectName: string, companyName: string): string {
  const companyAbbr = companyName.split(" ")[0].toLowerCase();
  const projectSlug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return `${projectSlug}-${companyAbbr}`;
}
