import { redirect } from "next/navigation"

export default async function RedirectToCanonicalTenantLogin({
  params,
}: {
  params: Promise<{ companySlug: string }>
}) {
  const { companySlug } = await params
  redirect(`/c/${companySlug}/login`)
}
