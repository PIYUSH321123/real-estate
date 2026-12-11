import db from "@/lib/db";

export interface CreateBranchInput {
  name: string;
  address?: string | null;
}

/**
 * Retrieves all branches strictly scoped to `companyId`.
 */
export async function getBranchesByCompanyId(companyId: string) {
  return await db.branch.findMany({
    where: { companyId },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Creates a new branch strictly scoped to `companyId`.
 */
export async function createBranchForCompany(companyId: string, input: CreateBranchInput) {
  const { name, address } = input;

  if (!companyId || !name?.trim()) {
    const error = new Error("Missing required field: name.") as Error & { statusCode?: number };
    error.statusCode = 400;
    throw error;
  }

  return await db.branch.create({
    data: {
      companyId,
      name: name.trim(),
      address: address?.trim() || null,
    },
  });
}
