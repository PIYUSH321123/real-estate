import { redirect } from "next/navigation"

export default async function LeadManagementPage({ params }: { params: Promise<{ company: string }> }) {
    const { company } = await params
    redirect(`/lead-management/leads`)
}
