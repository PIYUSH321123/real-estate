"use client"

import * as React from "react"
import { useParams, useRouter } from "next/navigation"
import {
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  CheckCircle,
  Clock,
  ExternalLink,
  Eye,
  Filter,
  Flame,
  Home,
  Info,
  MapPin,
  Maximize2,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { SITE_CONFIG } from "@/config/site-config"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Property, PropertyStatus, PropertyType } from "@/types/real-estate"
import { matchLeadsForProperty, LeadMatchResult } from "@/lib/services/property-matching"
import { toast } from "sonner"

export default function PropertiesPage() {
  const router = useRouter()
  const { properties, leads, store } = useCrmStore()

  // Filter States
  const [searchTerm, setSearchTerm] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState("all")
  const [statusFilter, setStatusFilter] = React.useState("all")
  const [budgetFilter, setBudgetFilter] = React.useState("all")
  const [bhkFilter, setBhkFilter] = React.useState("all")

  // Modals
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [selectedProperty, setSelectedProperty] = React.useState<Property | null>(null)
  const [detailsOpen, setDetailsOpen] = React.useState(false)
  const [editableSlug, setEditableSlug] = React.useState("")
  const [savingSlug, setSavingSlug] = React.useState(false)
  const [matchedProperty, setMatchedProperty] = React.useState<Property | null>(null)
  const [matchedDrawerOpen, setMatchedDrawerOpen] = React.useState(false)

  // New property form state
  const [title, setTitle] = React.useState("")
  const [builder, setBuilder] = React.useState("")
  const [locality, setLocality] = React.useState("")
  const [bhk, setBhk] = React.useState("3 BHK")
  const [sqft, setSqft] = React.useState("")
  const [price, setPrice] = React.useState("")
  const [numericPrice, setNumericPrice] = React.useState("")
  const [status, setStatus] = React.useState<PropertyStatus>("Ready")
  const [propType, setPropType] = React.useState<PropertyType>("Apartment")
  const [reraNumber, setReraNumber] = React.useState("")
  const [possessionDate, setPossessionDate] = React.useState("Immediate")
  const [unitNumber, setUnitNumber] = React.useState("")
  const [tower, setTower] = React.useState("")
  const [floor, setFloor] = React.useState("")
  const [facing, setFacing] = React.useState<"East" | "North" | "North-East" | "West" | "South">("East")
  const [furnishing, setFurnishing] = React.useState<"Unfurnished" | "Semi-Furnished" | "Fully Furnished">("Semi-Furnished")
  const [selectedImage, setSelectedImage] = React.useState("")
  const [description, setDescription] = React.useState("")

  // Quick stats
  const readyCount = properties.filter((p) => p.status === "Ready").length
  const underConstructionCount = properties.filter((p) => p.status === "Under construction").length
  const plotsCount = properties.filter((p) => p.status === "Available" || p.type === "Plot").length

  // Calculate matching buyers for any property using PropPilot PI-2 Engine
  const getMatchingBuyersCount = React.useCallback(
    (prop: Property) => {
      return matchLeadsForProperty(prop, leads).length
    },
    [leads]
  )

  // Matching buyer leads for selected property in Details modal
  const matchingLeadsForSelected = React.useMemo(() => {
    if (!selectedProperty) return []
    return matchLeadsForProperty(selectedProperty, leads)
  }, [selectedProperty, leads])

  // Matching buyers for the Matched Buyers Drawer
  const matchedBuyersList = React.useMemo(() => {
    if (!matchedProperty) return []
    return matchLeadsForProperty(matchedProperty, leads)
  }, [matchedProperty, leads])

  const handleAddProperty = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !locality.trim()) return

    const newProp = store.addProperty({
      title: title.trim(),
      project: builder.trim() || title.trim(),
      locality: locality.trim(),
      city: "",
      bhk,
      sqft: parseInt(sqft) || 0,
      price: parseInt(numericPrice) || 0,
      priceDisplay: price.trim() || "₹0",
      pricePaise: (parseInt(numericPrice) || 0) * 100,
      pricePerSqft: parseInt(sqft) > 0 && parseInt(numericPrice) > 0 ? Math.round(parseInt(numericPrice) / parseInt(sqft)) : 0,
      status,
      type: propType,
      builder: builder.trim() || "Direct Developer",
      featured: true,
      possessionDate: possessionDate.trim() || "Immediate",
      imageUrl: selectedImage || undefined,
      reraNumber: reraNumber.trim() || undefined,
      unitNumber: unitNumber.trim() || undefined,
      tower: tower.trim() || undefined,
      floor: floor.trim() || undefined,
      facing,
      furnishing,
      amenities: [],
      description: description.trim() || undefined,
    })

    try {
      const res = await fetch("/api/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newProp.title,
          locality: newProp.locality,
          city: newProp.city,
          slug: newProp.slug,
          bhk: newProp.bhk,
          price: newProp.price,
          priceDisplay: newProp.priceDisplay,
          sqft: newProp.sqft,
          status: newProp.status,
          type: newProp.type,
          builder: newProp.builder,
          possessionDate: newProp.possessionDate,
          ...(newProp.imageUrl ? { imageUrl: newProp.imageUrl } : {}),
          ...(newProp.reraNumber ? { reraNumber: newProp.reraNumber } : {}),
          amenities: newProp.amenities,
          ...(newProp.description ? { description: newProp.description } : {}),
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        store.removeProperty(newProp.id)
        toast.error("Failed to save property", {
          description: payload.error || "Please verify property details.",
        })
        return
      }
      await store.syncFromServer(true)
      setTitle("")
      setBuilder("")
      setDescription("")
      setDialogOpen(false)
      toast.success("Property Added to Catalog", {
        description: `${newProp.title} (${newProp.locality}) is now available across your agency team.`,
      })
    } catch {
      store.removeProperty(newProp.id)
      toast.error("Network error while adding property")
    }
  }

  const handleShareWhatsApp = (property: Property) => {
    const text = encodeURIComponent(
      `*${property.title}* — ${property.bhk} in ${property.locality}\n\n` +
      `• Area: ${property.sqft.toLocaleString()} sqft\n` +
      `• Price: *${property.priceDisplay}* (${property.status})\n` +
      `• Builder: ${property.builder || property.project || "Direct"}\n` +
      `• Possession: ${property.possessionDate || "Immediate"}\n` +
      `• RERA ID: ${property.reraNumber || "Not provided"}\n\n` +
      `Interested in scheduling a private site visit? Reply to arrange a viewing!`
    )
    window.open(`https://wa.me/?text=${text}`, "_blank")
  }

  const filteredProperties = React.useMemo(() => {
    return properties.filter((p) => {
      // 1. Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim()
        const matchTitle = (p.title || "").toLowerCase().includes(term)
        const matchLocality = (p.locality || "").toLowerCase().includes(term)
        const matchBuilder = (p.builder || p.project || "").toLowerCase().includes(term)
        const matchBhk = (p.bhk || "").toLowerCase().includes(term)
        if (!matchTitle && !matchLocality && !matchBuilder && !matchBhk) return false
      }

      // 2. Type filter
      if (typeFilter !== "all" && p.type !== typeFilter) return false

      // 3. Status filter
      if (statusFilter !== "all" && p.status !== statusFilter) return false

      // 4. Budget filter
      if (budgetFilter !== "all") {
        const pr = p.price || 0
        if (budgetFilter === "under-80l" && pr >= 8000000) return false
        if (budgetFilter === "80l-1.5cr" && (pr < 8000000 || pr > 15000000)) return false
        if (budgetFilter === "above-1.5cr" && pr <= 15000000) return false
      }

      // 5. BHK filter
      if (bhkFilter !== "all") {
        if (!p.bhk.toLowerCase().includes(bhkFilter.toLowerCase())) return false
      }

      return true
    })
  }, [properties, searchTerm, typeFilter, statusFilter, budgetFilter, bhkFilter])

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar matching Screen 05 */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              Property Catalog
            </h1>
            <span className="bg-[#E3F2EF] text-[#0F766E] text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#CCFBF1]">
              {properties.length} Active Listings
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Direct listings, floor specifications, pricing, buyer matching, and 1-tap WhatsApp sharing.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={() => setDialogOpen(true)}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Add Property</span>
          </Button>
        </div>
      </div>

      {/* 2. Quick Inventory KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-[#5B6B65]">Ready to Move</div>
            <div className="text-2xl font-black text-[#14211C] my-0.5">{readyCount}</div>
            <span className="text-[11px] text-[#0F766E] font-semibold flex items-center gap-1">
              <CheckCircle className="size-3 text-[#0F766E]" />
              Immediate possession available
            </span>
          </div>
          <div className="size-10 rounded-xl bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center font-bold">
            <Building2 className="size-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-[#5B6B65]">Under Construction</div>
            <div className="text-2xl font-black text-[#8A4B00] my-0.5">{underConstructionCount}</div>
            <span className="text-[11px] text-[#8A4B00] font-semibold flex items-center gap-1">
              <Clock className="size-3" />
              RERA milestone payment plans
            </span>
          </div>
          <div className="size-10 rounded-xl bg-[#FEF3C7] text-[#8A4B00] flex items-center justify-center font-bold">
            <Clock className="size-5" />
          </div>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-[#5B6B65]">Plots & Commercial</div>
            <div className="text-2xl font-black text-[#0369A1] my-0.5">{plotsCount}</div>
            <span className="text-[11px] text-[#0369A1] font-semibold flex items-center gap-1">
              <Sparkles className="size-3" />
              High capital appreciation units
            </span>
          </div>
          <div className="size-10 rounded-xl bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center font-bold">
            <Home className="size-5" />
          </div>
        </Card>
      </div>

      {/* 3. Filter Bar (Screen 05 Spec: Search + Type + Budget + Status + BHK) */}
      <div className="flex flex-wrap items-center gap-3 bg-white p-3.5 border border-[#E3E7E4] rounded-2xl shadow-2xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 size-4 text-[#5B6B65]" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by project, locality, builder…"
            className="pl-9 bg-[#F6F7F5] border border-[#E3E7E4] text-xs h-9 rounded-xl focus:bg-white"
          />
        </div>

        {/* Type Filter */}
        <div className="w-36">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-full text-xs h-9 bg-white border border-[#D1D5DB] rounded-xl font-semibold">
              <SelectValue placeholder="Type ▾">
                {typeFilter === "all" ? "All Types" : typeFilter}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="Apartment">Apartment</SelectItem>
              <SelectItem value="Villa">Villa</SelectItem>
              <SelectItem value="Plot">Plot</SelectItem>
              <SelectItem value="Commercial">Commercial</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Budget Filter */}
        <div className="w-36">
          <Select value={budgetFilter} onValueChange={setBudgetFilter}>
            <SelectTrigger className="w-full text-xs h-9 bg-white border border-[#D1D5DB] rounded-xl font-semibold">
              <SelectValue placeholder="Budget ▾">
                {budgetFilter === "all"
                  ? "All Budgets"
                  : budgetFilter === "under-80l"
                  ? "< ₹80 L"
                  : budgetFilter === "80l-1.5cr"
                  ? "₹80 L - ₹1.5 Cr"
                  : "> ₹1.5 Cr"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
              <SelectItem value="all">All Budgets</SelectItem>
              <SelectItem value="under-80l">&lt; ₹80 L</SelectItem>
              <SelectItem value="80l-1.5cr">₹80 L - ₹1.5 Cr</SelectItem>
              <SelectItem value="above-1.5cr">&gt; ₹1.5 Cr</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Status Filter */}
        <div className="w-36">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full text-xs h-9 bg-white border border-[#D1D5DB] rounded-xl font-semibold">
              <SelectValue placeholder="Status ▾">
                {statusFilter === "all" ? "All Statuses" : statusFilter}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Ready">Ready to Move</SelectItem>
              <SelectItem value="Under construction">Under construction</SelectItem>
              <SelectItem value="Available">Available</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* BHK Filter */}
        <div className="w-32">
          <Select value={bhkFilter} onValueChange={setBhkFilter}>
            <SelectTrigger className="w-full text-xs h-9 bg-white border border-[#D1D5DB] rounded-xl font-semibold">
              <SelectValue placeholder="BHK ▾">
                {bhkFilter === "all" ? "All BHKs" : bhkFilter}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
              <SelectItem value="all">All BHKs</SelectItem>
              <SelectItem value="1 BHK">1 BHK</SelectItem>
              <SelectItem value="2 BHK">2 BHK</SelectItem>
              <SelectItem value="3 BHK">3 BHK</SelectItem>
              <SelectItem value="4 BHK">4 BHK</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Reset Filters */}
        {(searchTerm || typeFilter !== "all" || statusFilter !== "all" || budgetFilter !== "all" || bhkFilter !== "all") && (
          <button
            type="button"
            onClick={() => {
              setSearchTerm("")
              setTypeFilter("all")
              setStatusFilter("all")
              setBudgetFilter("all")
              setBhkFilter("all")
            }}
            className="text-xs font-bold text-[#8F2A1D] hover:underline px-2 py-1 cursor-pointer flex items-center gap-1"
          >
            <X className="size-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 4. Property Cards Grid matching Mockup Screen 05 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProperties.map((p) => {
          const matchingCount = getMatchingBuyersCount(p)

          return (
            <Card
              key={p.id}
              className="bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between group"
            >
              <div>
                {/* Photo Header with Badges */}
                <div className="relative h-48 w-full bg-[#E5E7EB] overflow-hidden">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-[#F1F5F9] text-[#64748B]">
                      <Building2 className="size-8 mb-1 opacity-50" />
                      <span className="text-[11px] font-medium">No property image</span>
                    </div>
                  )}

                  {/* Status Overlay Badge */}
                  <span
                    className={`absolute top-3 left-3 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm backdrop-blur-md ${
                      p.status === "Ready"
                        ? "bg-[#E3F2EF]/95 text-[#0B4F49] border border-[#B2DFDB]"
                        : p.status === "Under construction"
                        ? "bg-[#FDEBD0]/95 text-[#8A4B00] border border-[#FCD34D]"
                        : "bg-[#E0F2FE]/95 text-[#0369A1] border border-[#BAE6FD]"
                    }`}
                  >
                    {p.status}
                  </span>

                  {/* RERA Badge */}
                  {p.reraNumber && (
                    <span className="absolute top-3 right-3 text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/95 text-[#14211C] shadow-sm backdrop-blur-md border border-[#E3E7E4]">
                      RERA: {p.reraNumber}
                    </span>
                  )}
                </div>

                {/* Card Content Body */}
                <div className="p-4 flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-bold text-lg text-[#14211C] group-hover:text-[#0F766E] transition-colors truncate">
                      {p.title}
                    </h3>
                    <div className="text-xl font-black text-[#0F766E] shrink-0">
                      {p.priceDisplay}
                    </div>
                  </div>

                  <div className="text-xs text-[#5B6B65] font-semibold flex items-center gap-1.5 flex-wrap">
                    <span className="text-[#14211C] font-bold">{p.bhk}</span>
                    <span>·</span>
                    <span className="flex items-center gap-0.5">
                      <MapPin className="size-3 text-[#0F766E]" />
                      {p.locality}
                    </span>
                    <span>·</span>
                    <span>{p.sqft.toLocaleString()} sqft</span>
                  </div>

                  {/* Builder & Possession Subtitle */}
                  <div className="text-[11px] text-[#8A9993] flex items-center justify-between pt-1">
                    <span>By {p.builder || p.project || `${SITE_CONFIG.brandName} Direct`}</span>
                    <span>Possession: {p.possessionDate || "Immediate"}</span>
                  </div>

                  {/* Description Snippet */}
                  {p.description && (
                    <p className="text-xs text-[#5B6B65] line-clamp-2 leading-relaxed mt-1">
                      {p.description}
                    </p>
                  )}

                  {/* Matching Buyers Pill */}
                  {matchingCount > 0 && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation()
                        setMatchedProperty(p)
                        setMatchedDrawerOpen(true)
                      }}
                      className="mt-2 bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl px-2.5 py-1.5 flex items-center justify-between text-xs cursor-pointer hover:bg-[#E6F4F1] transition-colors"
                      title="Click to view PI-2 matched buyers"
                    >
                      <span className="font-bold text-[#0F766E] flex items-center gap-1">
                        <Flame className="size-3.5 fill-[#0F766E] text-[#0F766E]" />
                        <span>{matchingCount} matching active buyers</span>
                      </span>
                      <span className="text-[10px] font-bold text-[#0F766E] underline">
                        View matches →
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Action Bar: WhatsApp Share + View Details */}
              <div className="p-4 pt-3 border-t border-[#EEF1EF] grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  onClick={() => {
                    setSelectedProperty(p)
                    setEditableSlug(p.slug || p.id)
                    setDetailsOpen(true)
                  }}
                  variant="outline"
                  className="w-full text-xs font-bold border-[#E3E7E4] hover:bg-[#F6F7F5] text-[#14211C] flex items-center justify-center gap-1.5 rounded-xl h-9 cursor-pointer"
                >
                  <Eye className="size-3.5 text-[#5B6B65]" />
                  <span>View Details</span>
                </Button>

                <Button
                  type="button"
                  onClick={() => handleShareWhatsApp(p)}
                  className="w-full bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-bold rounded-xl h-9 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <MessageSquare className="size-3.5" />
                  <span>Share WA</span>
                </Button>
              </div>
            </Card>
          )
        })}

        {filteredProperties.length === 0 && (
          <div className="col-span-full py-16 text-center bg-white border border-[#E3E7E4] rounded-2xl flex flex-col items-center justify-center gap-3">
            <Building2 className="size-10 text-[#0F766E]/40" />
            <h3 className="font-bold text-base text-[#14211C]">No properties match your filter</h3>
            <p className="text-xs text-[#5B6B65] max-w-sm">
              Try adjusting your search criteria or reset filters to view all available listings.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setSearchTerm("")
                setTypeFilter("all")
                setStatusFilter("all")
                setBudgetFilter("all")
                setBhkFilter("all")
              }}
              className="text-xs font-bold mt-1"
            >
              Reset Filters
            </Button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 5. Property Details & Unit Specs Modal */}
      {/* ========================================================================= */}
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="sm:max-w-[620px] p-0 overflow-hidden bg-white border border-[#E3E7E4] rounded-2xl shadow-2xl">
          {selectedProperty && (
            <div>
              {/* Photo Banner with Title Overlay */}
              <div className="relative h-56 w-full bg-[#E5E7EB] overflow-hidden">
                <img
                  src={selectedProperty.imageUrl || "/properties/placeholder.svg"}
                  alt={selectedProperty.title}
                  onError={(e) => {
                    const target = e.currentTarget
                    if (!target.src.endsWith("/properties/placeholder.svg")) {
                      target.src = "/properties/placeholder.svg"
                    }
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-5 text-white">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md">
                      {selectedProperty.status}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-md">
                      {selectedProperty.type}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black">{selectedProperty.title}</h2>
                  <p className="text-xs opacity-90">
                    {selectedProperty.bhk} · {selectedProperty.locality}{selectedProperty.city ? `, ${selectedProperty.city}` : ""} · {selectedProperty.sqft} sqft
                  </p>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-5 flex flex-col gap-4 text-xs max-h-[60vh] overflow-y-auto">
                {/* Pricing & RERA Strip */}
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4]">
                  <div>
                    <div className="text-[11px] font-bold text-[#5B6B65]">All-inclusive Price</div>
                    <div className="text-2xl font-black text-[#0F766E]">
                      {selectedProperty.priceDisplay}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-bold text-[#5B6B65]">RERA Registration</div>
                    <div className="font-bold text-[#14211C] flex items-center gap-1 justify-end">
                      <BadgeCheck className="size-3.5 text-[#0F766E]" />
                      <span>{selectedProperty.reraNumber || "Pending"}</span>
                    </div>
                  </div>
                </div>

                {/* Technical Specifications Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-white border border-[#E3E7E4] rounded-xl">
                    <span className="text-[10px] font-bold text-[#5B6B65] uppercase">Carpet Area</span>
                    <p className="font-extrabold text-sm text-[#14211C] mt-0.5">{selectedProperty.sqft} sqft</p>
                    {selectedProperty.price && selectedProperty.sqft && (
                      <span className="text-[10px] text-[#0F766E] font-medium">₹{Math.round(selectedProperty.price / selectedProperty.sqft).toLocaleString('en-IN')}/sqft</span>
                    )}
                  </div>
                  <div className="p-3 bg-white border border-[#E3E7E4] rounded-xl">
                    <span className="text-[10px] font-bold text-[#5B6B65] uppercase">Unit &amp; Tower</span>
                    <p className="font-extrabold text-sm text-[#14211C] mt-0.5">{selectedProperty.unitNumber || selectedProperty.tower || "Unit T1"}</p>
                    <span className="text-[10px] text-[#5B6B65]">Floor {selectedProperty.floor || "Mid"} · {selectedProperty.facing || "East"} facing</span>
                  </div>
                  <div className="p-3 bg-white border border-[#E3E7E4] rounded-xl">
                    <span className="text-[10px] font-bold text-[#5B6B65] uppercase">Possession</span>
                    <p className="font-extrabold text-sm text-[#14211C] mt-0.5">{selectedProperty.possessionDate || "Immediate"}</p>
                    <span className="text-[10px] text-[#0F766E] font-medium">{selectedProperty.status}</span>
                  </div>
                  <div className="p-3 bg-white border border-[#E3E7E4] rounded-xl">
                    <span className="text-[10px] font-bold text-[#5B6B65] uppercase">Builder / Group</span>
                    <p className="font-extrabold text-sm text-[#14211C] mt-0.5 truncate">{selectedProperty.builder || "Direct"}</p>
                    <span className="text-[10px] text-[#5B6B65]">{selectedProperty.furnishing || "Semi-Furnished"}</span>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <h4 className="font-bold text-sm text-[#14211C] mb-1">Project Overview</h4>
                  <p className="text-xs text-[#5B6B65] leading-relaxed">
                    {selectedProperty.description ||
                      `${selectedProperty.title} (${selectedProperty.bhk}) located in ${selectedProperty.locality}.`}
                  </p>
                </div>

                {/* Editable Public URL Slug */}
                <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-[#14211C]">Public Share URL Slug</Label>
                    <a
                      href={`/properties/${selectedProperty.slug || selectedProperty.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-[#0F766E] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open /properties/{selectedProperty.slug || selectedProperty.id}</span>
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center bg-white border border-[#CCD4CE] rounded-lg px-2.5 h-8 text-xs">
                      <span className="text-[#5B6B65] font-mono mr-1">/properties/</span>
                      <input
                        value={editableSlug}
                        onChange={(e) => setEditableSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                        className="w-full font-mono font-semibold text-[#14211C] outline-none bg-transparent"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingSlug || !editableSlug.trim()}
                      onClick={async () => {
                        if (!selectedProperty) return
                        setSavingSlug(true)
                        try {
                          const res = await fetch(`/api/properties/${encodeURIComponent(selectedProperty.id)}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ slug: editableSlug }),
                          })
                          const data = await res.json()
                          if (!res.ok) throw new Error(data.error || "Failed to save slug")
                          const updatedSlug = data.slug || editableSlug
                          store.updatePropertySlug(selectedProperty.id, updatedSlug)
                          setSelectedProperty({ ...selectedProperty, slug: updatedSlug })
                          setEditableSlug(updatedSlug)
                          toast.success("Property slug updated", { description: `/properties/${updatedSlug}` })
                        } catch (err: unknown) {
                          toast.error(err instanceof Error ? err.message : "Could not update slug")
                        } finally {
                          setSavingSlug(false)
                        }
                      }}
                      className="bg-[#0F766E] hover:bg-[#0d655e] text-white h-8 px-3 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      {savingSlug ? "Saving..." : "Save Slug"}
                    </Button>
                  </div>
                </div>

                {/* Amenities */}
                <div>
                  <h4 className="font-bold text-sm text-[#14211C] mb-1.5">Amenities & Highlights</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedProperty.amenities || [
                      "Swimming Pool",
                      "Clubhouse",
                      "Gymnasium",
                      "Children Play Area",
                      "2 Car Parks",
                      "Power Backup",
                      "24/7 Security",
                    ]).map((amenity) => (
                      <span
                        key={amenity}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#E3F2EF] text-[#0F766E] border border-[#CCFBF1]"
                      >
                        ✓ {amenity}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Matching Buyers in CRM */}
                {matchingLeadsForSelected.length > 0 && (
                  <div className="pt-2 border-t border-[#EEF1EF]">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-bold text-sm text-[#14211C] flex items-center gap-1.5">
                        <Users className="size-4 text-[#0F766E]" />
                        <span>Matching Active Buyers ({matchingLeadsForSelected.length})</span>
                      </h4>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDetailsOpen(false)
                          setMatchedProperty(selectedProperty)
                          setMatchedDrawerOpen(true)
                        }}
                        className="text-xs font-bold text-[#0F766E] h-7 cursor-pointer hover:bg-[#E3F2EF]"
                      >
                        Open Matched Buyers Drawer →
                      </Button>
                    </div>

                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {matchingLeadsForSelected.slice(0, 3).map((match) => (
                        <div
                          key={match.lead.id}
                          className="flex items-center justify-between p-2 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4]"
                        >
                          <div>
                            <span className="font-bold text-[#14211C]">{match.lead.name}</span>
                            <span className="text-[11px] text-[#5B6B65] ml-2">
                              {match.lead.bhk} · Budget {match.lead.budgetDisplay}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2EF] text-[#0F766E] border border-[#CCFBF1]">
                              {match.matchScore}% Match
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                match.lead.heat === "Hot"
                                  ? "bg-[#FBE0DC] text-[#8F2A1D]"
                                  : "bg-[#FEF3C7] text-[#8A4B00]"
                              }`}
                            >
                              {match.lead.heat}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer Actions */}
              <div className="p-4 bg-[#F6F7F5] border-t border-[#E3E7E4] flex items-center justify-between gap-3">
                <Button
                  variant="outline"
                  onClick={() => setDetailsOpen(false)}
                  className="text-xs font-bold rounded-xl"
                >
                  Close
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => {
                      setDetailsOpen(false)
                      router.push(`/site-visits`)
                    }}
                    variant="outline"
                    className="text-xs font-bold rounded-xl border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF]"
                  >
                    <Calendar className="size-3.5 mr-1" />
                    Schedule Visit
                  </Button>

                  <Button
                    onClick={() => handleShareWhatsApp(selectedProperty)}
                    className="bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-bold rounded-xl"
                  >
                    <MessageSquare className="size-3.5 mr-1" />
                    Share on WhatsApp
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 5b. PropPilot PI-2 Matched Buyers Drawer (Screen W7) */}
      {/* ========================================================================= */}
      <Dialog open={matchedDrawerOpen} onOpenChange={setMatchedDrawerOpen}>
        <DialogContent className="sm:max-w-[700px] p-0 overflow-hidden bg-white border border-[#E3E7E4] rounded-2xl shadow-2xl">
          {matchedProperty && (
            <div>
              {/* Header */}
              <div className="p-5 border-b border-[#EEF1EF] bg-[#F6F7F5]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-[#E3F2EF] text-[#0F766E]">
                      <Users className="size-4" />
                    </span>
                    <div>
                      <h3 className="font-bold text-base text-[#14211C]">
                        PI-2 Matched Buyers
                      </h3>
                      <p className="text-xs text-[#5B6B65]">
                        Algorithmically matched against {matchedProperty.title} ({matchedProperty.bhk}, {matchedProperty.locality}, {matchedProperty.priceDisplay})
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#0F766E] text-white">
                    {matchedBuyersList.length} Qualified Buyers
                  </span>
                </div>
              </div>

              {/* Matched Buyers List */}
              <div className="p-5 space-y-3.5 max-h-[60vh] overflow-y-auto">
                {matchedBuyersList.length === 0 ? (
                  <div className="py-12 text-center text-[#5B6B65] text-xs">
                    No active leads meet the criteria for this property at present. New inbound enquiries will be matched automatically.
                  </div>
                ) : (
                  matchedBuyersList.map((match) => (
                    <div
                      key={match.lead.id}
                      className="p-3.5 rounded-xl border border-[#E3E7E4] bg-white hover:border-[#0F766E]/40 transition-colors flex flex-col gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-[#14211C]">{match.lead.name}</h4>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                match.lead.heat === "Hot"
                                  ? "bg-[#FBE0DC] text-[#8F2A1D]"
                                  : "bg-[#FEF3C7] text-[#8A4B00]"
                              }`}
                            >
                              {match.lead.heat} Lead
                            </span>
                            <span className="text-xs text-[#5B6B65]">
                              · {match.lead.mobile}
                            </span>
                          </div>
                          <div className="text-xs text-[#5B6B65] mt-0.5 flex items-center gap-2">
                            <span>Looking for: <strong className="text-[#14211C]">{match.lead.bhk}</strong></span>
                            <span>·</span>
                            <span>Budget: <strong className="text-[#14211C]">{match.lead.budgetDisplay}</strong></span>
                            <span>·</span>
                            <span>Assigned: {match.lead.assignedAgent}</span>
                          </div>
                        </div>

                        {/* Match Score Badge */}
                        <div className="text-right shrink-0">
                          <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-[#E3F2EF] text-[#0F766E] border border-[#CCFBF1]">
                            {match.matchScore}% Match
                          </span>
                          <div className="text-[10px] text-[#5B6B65] mt-1 font-medium capitalize">
                            {match.budgetFit.replace("_", " ")} budget
                          </div>
                        </div>
                      </div>

                      {/* Reasons chips */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {match.reasons.map((reason, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#F6F7F5] text-[#5B6B65] border border-[#E3E7E4]"
                          >
                            ✓ {reason}
                          </span>
                        ))}
                      </div>

                      {/* Quick Actions */}
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F0F2F1]">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setMatchedDrawerOpen(false)
                            router.push(`/leads/${match.lead.id}`)
                          }}
                          className="text-xs font-bold h-7.5 rounded-lg border-[#E3E7E4]"
                        >
                          View Lead Profile
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setMatchedDrawerOpen(false)
                            router.push(`/site-visits`)
                          }}
                          className="text-xs font-bold h-7.5 rounded-lg border-[#0F766E] text-[#0F766E] hover:bg-[#E3F2EF]"
                        >
                          <Calendar className="size-3 mr-1" />
                          Book Visit
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            const text = encodeURIComponent(
                              `Hello ${match.lead.name}! Tailored recommendation based on your inquiry:\n\n` +
                              `*${matchedProperty.title}* — ${matchedProperty.bhk} in ${matchedProperty.locality}\n` +
                              `• Price: *${matchedProperty.priceDisplay}* (${matchedProperty.status})\n` +
                              `• Area: ${matchedProperty.sqft} sqft\n` +
                              `• RERA: ${matchedProperty.reraNumber || "Not provided"}\n\n` +
                              `Would you like to schedule a private site visit this weekend?`
                            )
                            window.open(`https://wa.me/${match.lead.mobile.replace(/[^0-9]/g, "")}?text=${text}`, "_blank")
                          }}
                          className="text-xs font-bold h-7.5 rounded-lg bg-[#25D366] hover:bg-[#20ba5a] text-white"
                        >
                          <MessageSquare className="size-3 mr-1" />
                          Share WhatsApp Brochure
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-4 bg-[#F6F7F5] border-t border-[#E3E7E4] flex items-center justify-between">
                <span className="text-[11px] text-[#5B6B65]">
                  PropPilot PI-2 Engine evaluates Locality (35%), BHK (30%), Budget ±15% (25%), and Possession timeline (10%).
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setMatchedDrawerOpen(false)}
                  className="text-xs font-bold rounded-xl"
                >
                  Done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 6. + Add Property Modal matching Screen 05 */}
      {/* ========================================================================= */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[540px] bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
          <form onSubmit={handleAddProperty}>
            <DialogHeader className="gap-1">
              <DialogTitle className="text-lg font-bold text-[#14211C]">
                Add New Property Listing
              </DialogTitle>
              <DialogDescription className="text-xs text-[#5B6B65]">
                Enter direct builder or broker inventory specs to sync with your agency catalog and trigger smart buyer matches.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3.5 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="prop-title" className="font-bold text-[#14211C]">
                    Project / Listing Title *
                  </Label>
                  <Input
                    id="prop-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Property or project title"
                    required
                    className="h-9 text-xs bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="prop-builder" className="font-bold text-[#14211C]">
                    Builder / Developer
                  </Label>
                  <Input
                    id="prop-builder"
                    value={builder}
                    onChange={(e) => setBuilder(e.target.value)}
                    placeholder="Developer or builder name"
                    className="h-9 text-xs bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="prop-locality" className="font-bold text-[#14211C]">
                    Locality *
                  </Label>
                  <Input
                    id="prop-locality"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="Locality / neighborhood"
                    required
                    className="h-9 text-xs bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="prop-bhk" className="font-bold text-[#14211C]">
                    Configuration *
                  </Label>
                  <Select value={bhk} onValueChange={setBhk}>
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue placeholder="BHK" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="1 BHK">1 BHK</SelectItem>
                      <SelectItem value="2 BHK">2 BHK</SelectItem>
                      <SelectItem value="3 BHK">3 BHK</SelectItem>
                      <SelectItem value="4 BHK">4 BHK</SelectItem>
                      <SelectItem value="Commercial Space">Commercial</SelectItem>
                      <SelectItem value="Residential Plot">Plot</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="prop-sqft" className="font-bold text-[#14211C]">
                    Carpet Sqft
                  </Label>
                  <Input
                    id="prop-sqft"
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    placeholder="1280"
                    className="h-9 text-xs bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="prop-price" className="font-bold text-[#14211C]">
                    Price Display *
                  </Label>
                  <Input
                    id="prop-price"
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value)
                      // Estimate numeric price
                      const val = e.target.value.toLowerCase()
                      if (val.includes("cr")) {
                        const num = parseFloat(val.replace(/[^0-9.]/g, "")) || 1
                        setNumericPrice(String(Math.round(num * 10000000)))
                      } else if (val.includes("l")) {
                        const num = parseFloat(val.replace(/[^0-9.]/g, "")) || 50
                        setNumericPrice(String(Math.round(num * 100000)))
                      }
                    }}
                    placeholder="Asking price"
                    required
                    className="h-9 text-xs bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="prop-rera" className="font-bold text-[#14211C]">
                    RERA Registration ID
                  </Label>
                  <Input
                    id="prop-rera"
                    value={reraNumber}
                    onChange={(e) => setReraNumber(e.target.value)}
                    placeholder="RERA registration ID"
                    className="h-9 text-xs bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Status</Label>
                  <Select value={status} onValueChange={(val) => setStatus(val as PropertyStatus)}>
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="Ready">Ready to Move</SelectItem>
                      <SelectItem value="Under construction">Under construction</SelectItem>
                      <SelectItem value="Available">Available (Plot)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Property Type</Label>
                  <Select value={propType} onValueChange={(val) => setPropType(val as PropertyType)}>
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="Apartment">Apartment</SelectItem>
                      <SelectItem value="Villa">Villa</SelectItem>
                      <SelectItem value="Plot">Plot</SelectItem>
                      <SelectItem value="Commercial">Commercial</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C]">Possession</Label>
                  <Input
                    value={possessionDate}
                    onChange={(e) => setPossessionDate(e.target.value)}
                    placeholder="Immediate / Dec 2027"
                    className="h-9 text-xs bg-white"
                  />
                </div>
              </div>

              {/* Unit Specifications: Tower, Unit, Floor, Facing, Furnishing */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4]">
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C] text-[11px]">Unit No.</Label>
                  <Input
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    placeholder="e.g. 1402"
                    className="h-8 text-xs bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C] text-[11px]">Tower / Wing</Label>
                  <Input
                    value={tower}
                    onChange={(e) => setTower(e.target.value)}
                    placeholder="Tower B"
                    className="h-8 text-xs bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C] text-[11px]">Facing</Label>
                  <Select value={facing} onValueChange={(val: "East" | "North" | "North-East" | "West" | "South") => setFacing(val)}>
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="East">East</SelectItem>
                      <SelectItem value="North">North</SelectItem>
                      <SelectItem value="North-East">North-East (Vastu)</SelectItem>
                      <SelectItem value="West">West</SelectItem>
                      <SelectItem value="South">South</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="font-bold text-[#14211C] text-[11px]">Furnishing</Label>
                  <Select value={furnishing} onValueChange={(val: "Unfurnished" | "Semi-Furnished" | "Fully Furnished") => setFurnishing(val)}>
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-[#E3E7E4] shadow-xl rounded-xl z-50">
                      <SelectItem value="Unfurnished">Unfurnished</SelectItem>
                      <SelectItem value="Semi-Furnished">Semi-Furnished</SelectItem>
                      <SelectItem value="Fully Furnished">Fully Furnished</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Property Image URL Input */}
              <div className="space-y-1.5">
                <Label htmlFor="prop-image" className="font-bold text-[#14211C]">Property Image URL (Optional)</Label>
                <Input
                  id="prop-image"
                  value={selectedImage}
                  onChange={(e) => setSelectedImage(e.target.value)}
                  placeholder="https://... or /uploads/property.jpg"
                  className="h-9 text-xs bg-white"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="prop-desc" className="font-bold text-[#14211C]">
                  Property Description / Key Selling Points
                </Label>
                <Input
                  id="prop-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Spacious 3 BHK overlooking lush hills with 2 covered car parks."
                  className="h-9 text-xs bg-white"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold text-xs"
              >
                Save &amp; Trigger Matches
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
