"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileText,
  Handshake,
  MessageCircle,
  Network,
  Percent,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCrmStore } from "@/hooks/use-crm-store"
import { useActiveAgent } from "@/hooks/use-active-agent"
import { CoBrokingListing, Property } from "@/types/real-estate"
import { toast } from "sonner"

export default function CoBrokingPage() {
  const { coBrokingListings, properties, store } = useCrmStore()
  const activeAgent = useActiveAgent()

  // Search & Filter State
  const [searchTerm, setSearchTerm] = React.useState("")
  const [splitFilter, setSplitFilter] = React.useState("all")
  const [statusFilter, setStatusFilter] = React.useState("all")
  const [localityFilter, setLocalityFilter] = React.useState("all")

  // Share Listing Modal State
  const [shareModalOpen, setShareModalOpen] = React.useState(false)
  const [selectedInventoryPropId, setSelectedInventoryPropId] = React.useState("custom")
  const [shareTitle, setShareTitle] = React.useState("")
  const [shareLocality, setShareLocality] = React.useState("")
  const [shareType, setShareType] = React.useState("3 BHK")
  const [sharePrice, setSharePrice] = React.useState("")
  const [shareSplit, setShareSplit] = React.useState("50/50")

  // View Agreement / Sign Contract Modal
  const [contractModalOpen, setContractModalOpen] = React.useState(false)
  const [selectedListingForContract, setSelectedListingForContract] = React.useState<CoBrokingListing | null>(null)

  // Autofill when selecting an inventory property
  const handleInventorySelect = (propId: string) => {
    setSelectedInventoryPropId(propId)
    if (propId === "custom") {
      setShareTitle("")
      setShareLocality("")
      setShareType("3 BHK")
      setSharePrice("")
      return
    }
    const prop = properties.find((p) => p.id === propId)
    if (prop) {
      setShareTitle(prop.title)
      setShareLocality(prop.locality)
      setShareType(prop.bhk)
      setSharePrice(prop.priceDisplay)
    }
  }

  // Handle Share Submit
  const handleShareSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!shareTitle) {
      toast.error("Please enter a listing title")
      return
    }

    const agentLabel = activeAgent.name || "Agency Broker"
    const newListing = store.addCoBrokingListing({
      title: `${shareTitle} · ${shareLocality}`,
      locality: shareLocality,
      sharedByAgent: agentLabel,
      type: shareType,
      priceDisplay: sharePrice,
      commissionSplit: shareSplit,
      status: "Available",
      agreementStatus: "Waiting for partner",
    })

    fetch("/api/co-broking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newListing),
    })
      .then(() => store.syncFromServer(true))
      .catch(() => {})

    setShareTitle("")
    setSelectedInventoryPropId("custom")
    setShareModalOpen(false)

    toast.success("Listing Published to Co-Broking Network", {
      description: "Agents in your broker network can now view and request co-broking contracts.",
    })
  }

  // Handle Sign Agreement
  const handleSignAgreement = (listing: CoBrokingListing) => {
    store.updateCoBrokingAgreement(listing.id, "Signed by both")
    fetch("/api/co-broking", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: listing.id, agreementStatus: "Signed by both" }),
    })
      .then(() => store.syncFromServer(true))
      .catch(() => {})

    toast.success("Agreement Executed & Signed", {
      description: `Split agreement for ${listing.title} is now active and binding.`,
    })

    if (selectedListingForContract?.id === listing.id) {
      setSelectedListingForContract({
        ...listing,
        agreementStatus: "Signed by both",
        status: "Signed",
      })
    }
  }

  // Filtered Listings
  const filteredListings = React.useMemo(() => {
    return coBrokingListings.filter((item) => {
      // 1. Search term
      const term = searchTerm.toLowerCase().trim()
      const matchSearch =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.locality.toLowerCase().includes(term) ||
        item.sharedByAgent.toLowerCase().includes(term) ||
        item.type.toLowerCase().includes(term)

      // 2. Split filter
      const matchSplit = splitFilter === "all" || item.commissionSplit === splitFilter

      // 3. Status filter
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "signed" && item.agreementStatus === "Signed by both") ||
        (statusFilter === "waiting" && item.agreementStatus !== "Signed by both")

      // 4. Locality filter
      const matchLocality =
        localityFilter === "all" || item.locality.toLowerCase() === localityFilter.toLowerCase()

      return matchSearch && matchSplit && matchStatus && matchLocality
    })
  }, [coBrokingListings, searchTerm, splitFilter, statusFilter, localityFilter])

  // Metric Summaries
  const signedCount = coBrokingListings.filter((l) => l.agreementStatus === "Signed by both").length
  const waitingCount = coBrokingListings.filter((l) => l.agreementStatus !== "Signed by both").length
  const pipelineLakhs = coBrokingListings.reduce((sum, item) => {
    const text = (item.priceDisplay || "").toLowerCase()
    const num = parseFloat(text.replace(/[^0-9.]/g, "")) || 0
    if (text.includes("cr")) return sum + num * 100
    if (text.includes("l")) return sum + num
    return sum + (num >= 100000 ? num / 100000 : num)
  }, 0)
  const pipelineValueDisplay =
    pipelineLakhs <= 0
      ? "₹0"
      : pipelineLakhs >= 100
      ? `₹${(pipelineLakhs / 100).toFixed(2)} Cr`
      : `₹${pipelineLakhs.toFixed(1)} L`

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Co-broking Network
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
              <Handshake className="size-3" />
              Verified Network
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Cross-sell verified shared inventory with trusted partner agencies and enforce transparent 50/50 or 60/40 commission contracts.
          </p>
        </div>

        <Dialog open={shareModalOpen} onOpenChange={setShareModalOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-2 shadow-xs cursor-pointer">
              <Plus className="size-4" />
              <span>Share My Listing</span>
            </Button>
          </DialogTrigger>

          <DialogContent className="sm:max-w-md bg-white border border-[#E3E7E4] rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Share Listing to Co-Broking Pool
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Make your listing available to authorized external brokers with an instant digital split agreement.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleShareSubmit} className="space-y-4 text-xs mt-2">
              <div>
                <Label className="text-xs font-semibold text-[#14211C]">
                  Select from Existing Inventory
                </Label>
                <div className="mt-1">
                  <Select value={selectedInventoryPropId} onValueChange={handleInventorySelect}>
                    <SelectTrigger className="w-full h-9 text-xs font-semibold bg-[#F6F7F5] border border-[#D1D5DB] text-[#14211C] rounded-xl cursor-pointer">
                      <SelectValue placeholder="Custom Entry or Pick Inventory">
                        {selectedInventoryPropId === "custom"
                          ? "Custom Entry (Manual)"
                          : properties.find((p) => p.id === selectedInventoryPropId)?.title || "Select Property"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                      <SelectItem value="custom">Custom Entry (Manual)</SelectItem>
                      {properties.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.title} · {p.bhk} ({p.locality})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label className="text-xs font-bold text-[#14211C]">Listing Title</Label>
                <Input
                  required
                  placeholder="Property title"
                  value={shareTitle}
                  onChange={(e) => setShareTitle(e.target.value)}
                  className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100 focus:border-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Locality</Label>
                  <Input
                    required
                    placeholder="Locality"
                    value={shareLocality}
                    onChange={(e) => setShareLocality(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Configuration</Label>
                  <Input
                    required
                    placeholder="Configuration"
                    value={shareType}
                    onChange={(e) => setShareType(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-bold text-[#14211C]">Asking Price</Label>
                  <Input
                    required
                    placeholder="Asking price"
                    value={sharePrice}
                    onChange={(e) => setSharePrice(e.target.value)}
                    className="mt-1 h-9 bg-white border-[#9CA3AF] text-[#14211C] text-xs font-semibold placeholder:text-[#64748B] placeholder:opacity-100 focus:border-[#0F766E]"
                  />
                </div>
                <div>
                  <Label className="text-xs font-semibold text-[#14211C]">Commission Split</Label>
                  <div className="mt-1">
                    <Select value={shareSplit} onValueChange={setShareSplit}>
                      <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] rounded-xl cursor-pointer">
                        <SelectValue placeholder="Split Ratio">{shareSplit}</SelectValue>
                      </SelectTrigger>
                      <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                        <SelectItem value="50/50">50 / 50 Standard Split</SelectItem>
                        <SelectItem value="60/40">60 / 40 Split</SelectItem>
                        <SelectItem value="70/30">70 / 30 Exclusive Split</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-[#E6F4F1] rounded-xl border border-[#0F766E]/20 text-[11px] text-[#0B4F49]">
                <ShieldCheck className="size-4 text-[#0F766E] inline mr-1 -mt-0.5" />
                Shared listings are protected by Gharsetu Non-Circumvention Smart Contracts with timestamped client registrations.
              </div>

              <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF] gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShareModalOpen(false)}
                  className="text-xs font-semibold rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl"
                >
                  Publish to Network
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* 2. KPI Scorecards Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Network Pool</span>
            <Building2 className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            {coBrokingListings.length}
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Shared properties live
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Active Contracts</span>
            <FileCheck className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#0F766E] mt-2">
            {signedCount}
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Signed by both parties
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Pending Splits</span>
            <Clock className="size-4 text-[#D97706]" />
          </div>
          <div className="text-2xl font-black text-[#D97706] mt-2">
            {waitingCount}
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Awaiting partner signature
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between text-[#5B6B65]">
            <span className="text-xs font-bold uppercase tracking-wider">Pipeline Value</span>
            <Percent className="size-4 text-[#0F766E]" />
          </div>
          <div className="text-2xl font-black text-[#14211C] mt-2">
            {pipelineValueDisplay}
          </div>
          <span className="text-[11px] text-[#5B6B65] mt-0.5 block">
            Co-broking GMV pool
          </span>
        </Card>
      </div>

      {/* 3. Filters & Search Bar */}
      <Card className="p-3.5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by property, locality, or agent name..."
            className="pl-9 h-9 text-xs bg-[#F6F7F5] border-[#E3E7E4]"
          />
        </div>

        {/* Filter Dropdowns */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Locality Filter */}
          <div className="w-36">
            <Select value={localityFilter} onValueChange={setLocalityFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Localities">
                  {localityFilter === "all" ? "All Localities" : localityFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                <SelectItem value="all">All Localities</SelectItem>
                {Array.from(new Set(coBrokingListings.map((c) => c.locality).filter(Boolean))).map((loc) => (
                  <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Split Ratio Filter */}
          <div className="w-32">
            <Select value={splitFilter} onValueChange={setSplitFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Splits">
                  {splitFilter === "all" ? "All Splits" : splitFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                <SelectItem value="all">All Splits</SelectItem>
                <SelectItem value="50/50">50 / 50</SelectItem>
                <SelectItem value="60/40">60 / 40</SelectItem>
                <SelectItem value="70/30">70 / 30</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Agreement Status Filter */}
          <div className="w-36">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full h-9 text-xs font-semibold bg-white border border-[#D1D5DB] text-[#14211C] shadow-2xs px-3 py-2 flex items-center justify-between rounded-xl cursor-pointer">
                <SelectValue placeholder="All Status">
                  {statusFilter === "all"
                    ? "All Status"
                    : statusFilter === "signed"
                    ? "Signed by both"
                    : "Waiting"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="bg-white border border-[#E3E7E4] shadow-md rounded-xl z-50">
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="signed">Signed by both</SelectItem>
                <SelectItem value="waiting">Waiting for partner</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="text-xs font-semibold text-[#5B6B65] pl-1">
            {filteredListings.length} listings
          </span>
        </div>
      </Card>

      {/* 4. Co-Broking Inventory Table matching Mockup Screen 14 */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-xs">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="font-bold text-base text-[#14211C]">
              Co-broking Network Pool
            </h3>
            <p className="text-xs text-[#5B6B65]">
              Listings shared across network brokers with executed digital commission splits.
            </p>
          </div>
          <span className="text-xs font-bold text-[#0F766E] bg-[#E6F4F1] px-3 py-1 rounded-full">
            RERA Verified Deals
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#EEF1EF] text-[#5B6B65]">
                <th className="py-3 px-3 font-bold">Listing Title & Configuration</th>
                <th className="py-3 px-3 font-bold">Shared by Agent / Agency</th>
                <th className="py-3 px-3 font-bold">Asking Price</th>
                <th className="py-3 px-3 font-bold text-center">Split Contract</th>
                <th className="py-3 px-3 font-bold text-center">Agreement Status</th>
                <th className="py-3 px-3 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EF]">
              {filteredListings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#5B6B65]">
                    No co-broking listings found matching your search and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredListings.map((item) => {
                  const isSigned = item.agreementStatus === "Signed by both"

                  return (
                    <tr key={item.id} className="hover:bg-[#F9FAF9] transition-colors group">
                      {/* Title & Type */}
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-[#14211C] text-sm group-hover:text-[#0F766E] transition-colors">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#5B6B65] flex items-center gap-2 mt-0.5">
                          <span className="font-semibold text-[#0F766E]">{item.type}</span>
                          <span>·</span>
                          <span>📍 {item.locality}</span>
                        </div>
                      </td>

                      {/* Shared By Agent */}
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-[#14211C] flex items-center gap-1.5">
                          <div className="size-5 rounded-full bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center text-[10px] font-bold">
                            {item.sharedByAgent.charAt(0)}
                          </div>
                          <span>{item.sharedByAgent}</span>
                        </div>
                        <span className="text-[10px] text-[#5B6B65] pl-6.5 block">
                          Verified Partner
                        </span>
                      </td>

                      {/* Asking Price */}
                      <td className="py-3.5 px-3">
                        <span className="font-extrabold text-[#14211C] text-sm">
                          {item.priceDisplay}
                        </span>
                      </td>

                      {/* Commission Split Badge */}
                      <td className="py-3.5 px-3 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-[#E6F4F1] text-[#0F766E] border border-[#0F766E]/20">
                          {item.commissionSplit}
                        </span>
                      </td>

                      {/* Agreement Status */}
                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            isSigned
                              ? "bg-[#D1FAE5] text-[#065F46]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                          }`}
                        >
                          {isSigned ? (
                            <>
                              <CheckCircle2 className="size-3 text-[#059669]" />
                              <span>Signed by both</span>
                            </>
                          ) : (
                            <>
                              <Clock className="size-3 text-[#D97706]" />
                              <span>Waiting for partner</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Action Button */}
                      <td className="py-3.5 px-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedListingForContract(item)
                              setContractModalOpen(true)
                            }}
                            className="text-xs h-8 px-3 rounded-xl border-[#D1D5DB] text-[#14211C] hover:bg-[#EEF1EF] cursor-pointer"
                          >
                            <FileText className="size-3.5 mr-1" />
                            <span>View Contract</span>
                          </Button>

                          {!isSigned && (
                            <Button
                              size="sm"
                              onClick={() => handleSignAgreement(item)}
                              className="text-xs h-8 px-3 rounded-xl font-bold bg-[#0F766E] hover:bg-[#0d655e] text-white shadow-2xs cursor-pointer"
                            >
                              <Check className="size-3.5 mr-1" />
                              <span>Sign Agreement</span>
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 5. View Contract & Terms Dialog */}
      <Dialog open={contractModalOpen} onOpenChange={setContractModalOpen}>
        <DialogContent className="sm:max-w-lg bg-white border border-[#E3E7E4] rounded-2xl p-6">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-lg font-bold text-[#14211C] flex items-center gap-2">
                <ShieldCheck className="size-5 text-[#0F766E]" />
                Digital Co-Broking Agreement
              </DialogTitle>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4F1] text-[#0F766E]">
                ID: AGR-{selectedListingForContract?.id?.toUpperCase() || "DEMO"}
              </span>
            </div>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Standard Maharashtra RERA compliant commission sharing contract.
            </DialogDescription>
          </DialogHeader>

          {selectedListingForContract && (
            <div className="space-y-4 text-xs mt-2">
              <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[#5B6B65]">Property:</span>
                  <span className="font-bold text-[#14211C]">{selectedListingForContract.title}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5B6B65]">Listing Broker:</span>
                  <span className="font-semibold text-[#14211C]">{selectedListingForContract.sharedByAgent}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5B6B65]">Selling Broker:</span>
                  <span className="font-semibold text-[#14211C]">{activeAgent.name || "Agency Broker"}</span>
                </div>
                <div className="flex justify-between items-center border-t border-[#E3E7E4] pt-2">
                  <span className="text-[#5B6B65]">Commission Split:</span>
                  <span className="font-extrabold text-[#0F766E] text-sm">
                    {selectedListingForContract.commissionSplit} (Equal 1% Brokerage Split)
                  </span>
                </div>
              </div>

              {/* Legal Clauses */}
              <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#86EFAC]/40 space-y-1.5 text-[#166534]">
                <div className="font-bold text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-[#16A34A]" />
                  <span>Non-Circumvention Protection</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Both parties agree not to bypass, contact, or solicit registered clients introduced through this network for a duration of 180 days from introduction date.
                </p>
              </div>

              {/* Status and Action Buttons */}
              <div className="flex items-center justify-between pt-2">
                <div className="text-[11px] text-[#5B6B65]">
                  Status:{" "}
                  <strong className="text-[#14211C]">
                    {selectedListingForContract.agreementStatus || "Waiting for partner"}
                  </strong>
                </div>

                <div className="flex items-center gap-2">
                  {selectedListingForContract.agreementStatus !== "Signed by both" ? (
                    <Button
                      onClick={() => handleSignAgreement(selectedListingForContract)}
                      className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl"
                    >
                      <Check className="size-3.5 mr-1" />
                      Sign Digital Contract
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#059669]">
                      <CheckCircle2 className="size-4" />
                      <span>Executed by both brokers</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="mt-4 pt-2 border-t border-[#EEF1EF]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setContractModalOpen(false)}
              className="text-xs font-semibold rounded-xl"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
