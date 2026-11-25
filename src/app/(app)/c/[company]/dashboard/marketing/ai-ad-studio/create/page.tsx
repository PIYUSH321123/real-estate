"use client"

import * as React from "react"
import { useState, useEffect, useRef } from "react"
import { useRouter, useParams } from "next/navigation"
import { toast } from "sonner"
import {
    Send,
    Sparkles,
    Smartphone,
    Search,
    Image as ImageIcon,
    Check,
    Loader2,
    Plus,
    Undo,
    Edit,
    MessageSquare,
    Megaphone,
    DollarSign,
    Link as LinkIcon,
    ArrowRight,
    Volume2,
    ChevronLeft,
    ChevronRight,
    X,
    ArrowLeft
} from "lucide-react"
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@/components/ui/resizable"
import { useSidebar } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { Campaign, mockCampaigns } from "../../campaign/data"

// Inline SVG Icon components for reliable compilation across environments
const FacebookIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
)

const InstagramIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
)

const GoogleIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="4" />
        <line x1="21.17" y1="8" x2="12" y2="8" />
        <line x1="3.95" y1="6.06" x2="8.54" y2="14" />
        <line x1="10.88" y1="21.94" x2="15.46" y2="14" />
    </svg>
)

interface Message {
    id: string
    role: "user" | "assistant"
    content: string
    timestamp: Date
}

interface AdFormState {
    platform: "facebook" | "instagram" | "google"
    campaignName: string
    headline: string
    primaryText: string
    cta: string
    imageUrl: string
    destinationUrl: string
    budget: string
    targetCondition: string
}

interface AiAdStudioProps {
    onCampaignCreated: (newCampaign: Campaign) => void
}

export function AiAdStudio({ onCampaignCreated }: AiAdStudioProps) {
    const [isMobile, setIsMobile] = useState(false)
    const [isMounted, setIsMounted] = useState(false)
    const [activeMobileTab, setActiveMobileTab] = useState<"chat" | "edit" | "preview">("chat")
    const [chatOpen, setChatOpen] = useState(false)

    // Form State
    const [adForm, setAdForm] = useState<AdFormState>({
        platform: "facebook",
        campaignName: "Skyline Heights Luxury 3 BHK Launch",
        headline: "Luxury 3 BHK in Baner from ₹1.45 Cr | 1,480 sqft Carpet",
        primaryText: "Why pay ₹45,000/mo rent in Baner when you can own your dream home? Skyline Heights features expansive sundecks, Italian marble finishes, and 25+ lifestyle amenities. RERA registered (P52100024918). Schedule your private VIP site tour with zero brokerage.",
        cta: "Book Site Visit",
        imageUrl: "/skyline_heights.jpg",
        destinationUrl: "https://gharsetu.in/projects/skyline-heights",
        budget: "45000",
        targetCondition: "HNIs, Tech Directors & Luxury Upgraders in Baner/Aundh"
    })

    // Chat State
    const [messages, setMessages] = useState<Message[]>([
        {
            id: "msg-1",
            role: "assistant",
            content: "Hi! I'm your Gharsetu AI Real Estate Ad Studio assistant. I generate high-converting Meta Feed ads, Instagram Reels copy, and Google Search campaigns tailored for your property inventory. What property would you like to promote today?",
            timestamp: new Date()
        }
    ])
    const [chatInput, setChatInput] = useState("")
    const [isTyping, setIsTyping] = useState(false)
    const [isGeneratingImage, setIsGeneratingImage] = useState(false)
    const [isExporting, setIsExporting] = useState(false)

    const chatEndRef = useRef<HTMLDivElement>(null)

    // Handle screen resizing to switch to mobile layout if needed
    useEffect(() => {
        setIsMounted(true)
        const handleResize = () => {
            setIsMobile(window.innerWidth < 768)
        }
        handleResize()
        window.addEventListener("resize", handleResize)
        return () => window.removeEventListener("resize", handleResize)
    }, [])

    // Scroll chat to bottom
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }, [messages, isTyping])

    const handleInputChange = (field: keyof AdFormState, value: string) => {
        setAdForm(prev => ({
            ...prev,
            [field]: value
        }))
    }

    // Trigger AI suggestion response
    const handleSendPrompt = (promptText: string) => {
        if (!promptText.trim()) return

        const userMessage: Message = {
            id: `msg-${Date.now()}`,
            role: "user",
            content: promptText,
            timestamp: new Date()
        }

        setMessages(prev => [...prev, userMessage])
        setChatInput("")
        setIsTyping(true)

        // Process AI response based on keywords
        setTimeout(() => {
            const lowerPrompt = promptText.toLowerCase()
            let responseContent = ""
            let suggestedAd: Partial<AdFormState> = {}

            if (lowerPrompt.includes("baner") || lowerPrompt.includes("luxury") || lowerPrompt.includes("3 bhk") || lowerPrompt.includes("skyline")) {
                suggestedAd = {
                    platform: "facebook",
                    campaignName: "Skyline Heights - Luxury 3 BHK Baner Launch",
                    headline: "Own a Luxury 3 BHK in Baner · ₹1.45 Cr | 1,480 sqft",
                    primaryText: "Why pay ₹45,000/mo rent when you can own your dream home? Skyline Heights features Italian marble, expansive sundecks, and 25+ club amenities. RERA P52100024918. Schedule your private VIP site tour with zero brokerage.",
                    cta: "Book Site Visit",
                    imageUrl: "/skyline_heights.jpg",
                    targetCondition: "HNIs, Tech Directors & Luxury Upgraders in West Pune",
                    destinationUrl: "https://gharsetu.in/projects/skyline-heights"
                }
                responseContent = "I've drafted a high-converting Facebook ad campaign targeted at luxury homebuyers and tech executives in Baner. I've updated the headline, carpet area, and loaded the Skyline Heights architectural creative in the preview."
            } else if (lowerPrompt.includes("hinjewadi") || lowerPrompt.includes("2 bhk") || lowerPrompt.includes("metro") || lowerPrompt.includes("google")) {
                suggestedAd = {
                    platform: "google",
                    campaignName: "Google Search - Metro Square 2 BHK Hinjewadi",
                    headline: "Ready 2 BHK Flats in Hinjewadi Phase 1 · ₹1.15 Cr All-In",
                    primaryText: "Walk to work in Hinjewadi! Zero transit stress, 85% open spaces, and pre-sanctioned loans with SBI @8.35%. MahaRERA certified. Download complete pricing sheet & floor plans now.",
                    cta: "Download Brochure",
                    imageUrl: "/metro_square.jpg",
                    targetCondition: "IT Professionals & First-time Homebuyers in Hinjewadi Phases 1-3",
                    destinationUrl: "https://gharsetu.in/projects/metro-square"
                }
                responseContent = "Done! I've created a search-optimized Google Ad for Metro Square Hinjewadi. The headline highlights price, location, and SBI loan interest rate. You can preview the Google SERP layout on the right."
            } else if (lowerPrompt.includes("villa") || lowerPrompt.includes("kharadi") || lowerPrompt.includes("orchid") || lowerPrompt.includes("instagram")) {
                suggestedAd = {
                    platform: "instagram",
                    campaignName: "Orchid Villas 4 BHK Kharadi Elite Pre-Launch",
                    headline: "Ultra-Luxury 4 BHK Villas in Kharadi · ₹3.2 Cr",
                    primaryText: "Experience presidential living. Individual private villas with double-height living rooms, private lap pool, and 4-tier security. Perfect for NRI investors and corporate leaders.",
                    cta: "Request Tour",
                    imageUrl: "/orchid_villas.jpg",
                    targetCondition: "Ultra-luxury Villa Buyers & Global NRI Investors",
                    destinationUrl: "https://gharsetu.in/projects/orchid-villas"
                }
                responseContent = "I have drafted an Instagram ad focusing on presidential villa living in Kharadi. The layout is optimized for high-net-worth real estate buyers."
            } else {
                suggestedAd = {
                    platform: "facebook",
                    campaignName: `AI Real Estate Campaign - ${promptText.substring(0, 20)}...`,
                    headline: "Premium Pune Residences with Gharsetu Advisory",
                    primaryText: `Find verified premium apartments and villas across Pune with zero brokerage assistance. Pre-screened RERA compliance and exclusive developer launch pricing. Contact our advisory desk today.`,
                    cta: "Explore Properties",
                    imageUrl: "/green_acres.jpg",
                    targetCondition: "Pune Real Estate Buyers & Investors"
                }
                responseContent = `I have drafted a custom real estate campaign for you based on: "${promptText}". I have updated the ad form fields. You can refine the text directly in the editor or ask me to write a different hook!`
            }

            // Update form
            setAdForm(prev => ({
                ...prev,
                ...suggestedAd
            }))

            const assistantMessage: Message = {
                id: `msg-${Date.now() + 1}`,
                role: "assistant",
                content: responseContent,
                timestamp: new Date()
            }

            setMessages(prev => [...prev, assistantMessage])
            setIsTyping(false)
            toast.success("Ad preview updated from AI prompt!")
        }, 1500)
    }

    // Mock Image Generation
    const handleGenerateImage = () => {
        setIsGeneratingImage(true)
        setTimeout(() => {
            // Swap between the two generated images
            const newImage = adForm.imageUrl === "/physio-ad-1.png" ? "/physio-ad-2.png" : "/physio-ad-1.png"
            handleInputChange("imageUrl", newImage)
            setIsGeneratingImage(false)
            toast.success("AI generated a new high-quality ad image!")
        }, 2000)
    }

    // Save ad into main list
    const handleExportCampaign = async () => {
        setIsExporting(true)
        try {
            await new Promise(resolve => setTimeout(resolve, 1000))

            const newCamp: Campaign = {
                id: `camp-${Date.now()}`,
                campaign_name: adForm.campaignName,
                source: adForm.platform === "facebook" ? "Facebook" : adForm.platform === "instagram" ? "Instagram" : "Google",
                budget: parseFloat(adForm.budget) || 10000,
                leads: 0,
                converted: 0,
                revenue: 0,
                status: "Active",
                start_date: new Date().toISOString().split('T')[0],
                end_date: null,
                target_condition: adForm.targetCondition,
                landing_page_url: adForm.destinationUrl,
                branch_id: "br-1", // Andheri West
                created_by: "usr-2",
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                notes: "Generated using AI Ad Studio."
            }

            onCampaignCreated(newCamp)
            toast.success("Ad exported and added to active campaigns list!")
        } catch (error) {
            toast.error("Failed to export campaign.")
        } finally {
            setIsExporting(false)
        }
    }

    // Suggested prompts chips
    const promptChips = [
        "Luxury 3 BHK Meta Ad",
        "Hinjewadi 2 BHK Google Search Ad",
        "Orchid Villas Instagram Reel Ad"
    ]

    // Render Platform Preview Mockups
    const renderPreview = () => {
        const { platform, headline, primaryText, cta, imageUrl, destinationUrl } = adForm
        const displayDomain = "gharsetu.in"

        if (platform === "facebook") {
            return (
                <div className="w-full bg-white dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden text-zinc-900 dark:text-zinc-100 max-w-md mx-auto transition-all duration-300">
                    {/* Header */}
                    <div className="flex items-center px-4 py-3 gap-2.5">
                        <div className="h-10 w-10 rounded-full bg-[#E3F2EF] text-[#0F766E] flex items-center justify-center font-bold text-sm">
                            GH
                        </div>
                        <div>
                            <div className="font-semibold text-sm hover:underline cursor-pointer flex items-center gap-1">
                                Gharsetu Realty Hub
                                <Check className="h-3 w-3 fill-blue-500 text-white rounded-full bg-blue-500 p-[1px]" />
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                                Sponsored · <span>Verified Partner</span>
                            </div>
                        </div>
                    </div>

                    {/* Primary Text */}
                    <div className="px-4 pb-3 text-sm leading-relaxed whitespace-pre-line text-zinc-800 dark:text-zinc-200">
                        {primaryText}
                    </div>

                    {/* Ad Image */}
                    <div className="relative aspect-video w-full bg-zinc-100 dark:bg-zinc-900 border-y border-zinc-100 dark:border-zinc-800 overflow-hidden">
                        <img
                            src={imageUrl}
                            alt="Ad Creative"
                            className="w-full h-full object-cover transition-all duration-300"
                        />
                    </div>

                    {/* Bottom Action Area */}
                    <div className="bg-zinc-50 dark:bg-zinc-900/60 px-4 py-3 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800">
                        <div className="flex-1 min-w-0 mr-3">
                            <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 truncate">
                                {displayDomain}
                            </div>
                            <div className="font-semibold text-base text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                                {headline}
                            </div>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            className="bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-semibold px-4 cursor-pointer"
                        >
                            {cta}
                        </Button>
                    </div>
                </div>
            )
        }

        if (platform === "instagram") {
            return (
                <div className="w-full bg-white dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden text-zinc-900 dark:text-zinc-100 max-w-sm mx-auto transition-all duration-300">
                    {/* Header */}
                    <div className="flex items-center justify-between px-3 py-2.5">
                        <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-yellow-500 to-purple-600 p-[2px]">
                                <div className="h-full w-full rounded-full bg-white dark:bg-zinc-950 flex items-center justify-center font-bold text-xs text-[#0F766E]">
                                    GH
                                </div>
                            </div>
                            <div>
                                <div className="font-semibold text-xs hover:underline cursor-pointer">
                                    gharsetu_realty
                                </div>
                                <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                    Sponsored
                                </div>
                            </div>
                        </div>
                        <div className="text-zinc-500 dark:text-zinc-400 font-bold tracking-widest text-xs px-2 cursor-pointer">•••</div>
                    </div>

                    {/* Creative */}
                    <div className="relative aspect-square w-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                        <img
                            src={imageUrl}
                            alt="Instagram Ad"
                            className="w-full h-full object-cover"
                        />
                    </div>

                    {/* Action Bar */}
                    <div className="bg-primary/5 dark:bg-primary/10 px-3.5 py-2.5 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800">
                        <span className="text-xs font-semibold text-primary">{headline}</span>
                        <span className="text-xs font-bold text-primary hover:underline cursor-pointer flex items-center gap-0.5">
                            {cta} <ArrowRight className="h-3 w-3" />
                        </span>
                    </div>

                    {/* Caption & Comments */}
                    <div className="p-3 text-xs leading-normal">
                        <div className="flex items-start gap-1">
                            <span className="font-bold hover:underline cursor-pointer">gharsetu_realty</span>
                            <span className="text-zinc-800 dark:text-zinc-200 whitespace-pre-line flex-1">
                                {primaryText}
                            </span>
                        </div>
                        <div className="text-[10px] text-zinc-400 dark:text-zinc-500 uppercase mt-2.5 font-medium">
                            1 day ago
                        </div>
                    </div>
                </div>
            )
        }

        if (platform === "google") {
            return (
                <div className="w-full bg-white dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm text-zinc-900 dark:text-zinc-100 max-w-xl mx-auto transition-all duration-300">
                    <div className="flex items-center gap-2 mb-1.5">
                        <div className="h-6 w-6 rounded-full bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                            <GoogleIcon className="h-3.5 w-3.5 text-zinc-500" />
                        </div>
                        <div className="flex flex-col text-xs leading-tight">
                            <span className="text-zinc-800 dark:text-zinc-300 font-medium">Sponsored</span>
                            <span className="text-zinc-400 dark:text-zinc-500 truncate">{destinationUrl}</span>
                        </div>
                    </div>

                    {/* Headline */}
                    <h3 className="text-blue-700 dark:text-blue-400 hover:underline text-lg font-medium cursor-pointer leading-tight mb-1">
                        {headline} | {cta}
                    </h3>

                    {/* Description */}
                    <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {primaryText}
                    </p>

                    {/* Quick Links Mock */}
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-900 text-xs">
                        <div>
                            <span className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer font-medium block">
                                Book VIP Site Tour
                            </span>
                            <span className="text-zinc-400 dark:text-zinc-500 block">Complimentary AC cab pickup &amp; drop.</span>
                        </div>
                        <div>
                            <span className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer font-medium block">
                                Download Floor Plans &amp; Pricing
                            </span>
                            <span className="text-zinc-400 dark:text-zinc-500 block">Official RERA carpet area &amp; cost sheets.</span>
                        </div>
                    </div>
                </div>
            )
        }

        return null
    }

    const renderChatPanel = () => (
        <div className="flex flex-col h-full bg-zinc-50/50 dark:bg-zinc-900/30">
            {/* Chat Header */}
            <div className="px-4 py-3 border-b border-border bg-card flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-sm">SalesGuru Copilot</h3>
                        <p className="text-[10px] text-muted-foreground">AI Copywriter Assistant</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 mr-1">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setChatOpen(false)}
                        className="h-7 w-7 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                        <X className="h-4.5 w-4.5" />
                    </Button>
                </div>
            </div>

            {/* Chat History */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((msg) => (
                    <div
                        key={msg.id}
                        className={`flex flex-col max-w-[85%] ${msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                            }`}
                    >
                        <div
                            className={`p-3 rounded-2xl text-sm leading-relaxed ${msg.role === "user"
                                ? "bg-primary text-primary-foreground rounded-br-none"
                                : "bg-card border border-border text-foreground rounded-bl-none shadow-xs"
                                }`}
                        >
                            {msg.content}
                        </div>
                        <span className="text-[10px] text-muted-foreground mt-1 px-1">
                            {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                ))}

                {isTyping && (
                    <div className="mr-auto items-start max-w-[85%] flex flex-col">
                        <div className="bg-card border border-border p-3 rounded-2xl rounded-bl-none flex items-center gap-1.5 shadow-xs">
                            <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce"></span>
                            <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce [animation-delay:0.2s]"></span>
                            <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce [animation-delay:0.4s]"></span>
                        </div>
                    </div>
                )}
                <div ref={chatEndRef} />
            </div>

            {/* Prompt Chips */}
            <div className="px-4 py-2 bg-zinc-100/50 dark:bg-zinc-900/60 border-t border-border overflow-x-auto flex gap-2 no-scrollbar">
                {promptChips.map((chip, index) => (
                    <button
                        key={index}
                        onClick={() => handleSendPrompt(chip)}
                        disabled={isTyping}
                        className="shrink-0 text-xs bg-card border hover:border-primary hover:text-primary transition-all rounded-full px-3 py-1 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                    >
                        {chip}
                    </button>
                ))}
            </div>

            {/* Chat Input */}
            <div className="p-3 border-t border-border bg-card">
                <form
                    onSubmit={(e) => {
                        e.preventDefault()
                        handleSendPrompt(chatInput)
                    }}
                    className="flex gap-2"
                >
                    <Input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Ask AI to create or rewrite an ad..."
                        disabled={isTyping}
                        className="flex-1 h-9 rounded-full px-4"
                    />
                    <Button
                        type="submit"
                        size="icon"
                        disabled={isTyping || !chatInput.trim()}
                        className="rounded-full h-9 w-9 shrink-0 cursor-pointer"
                    >
                        <Send className="h-4 w-4" />
                    </Button>
                </form>
            </div>
        </div>
    )

    const renderEditPanel = () => (
        <div className="flex flex-col h-full bg-card">
            {/* Edit Header */}
            <div className="px-4 py-3 border-b border-border bg-card/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Edit className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold text-sm">Edit Ad Details</h3>
                </div>
                <div className="text-[10px] text-muted-foreground font-medium">Real-time Sync</div>
            </div>

            {/* Edit Form */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Platform */}
                <div className="space-y-1.5">
                    <Label htmlFor="editor-platform" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Ad Platform
                    </Label>
                    <Select
                        value={adForm.platform}
                        onValueChange={(val: any) => handleInputChange("platform", val)}
                    >
                        <SelectTrigger id="editor-platform" className="h-9 w-full flex">
                            <SelectValue placeholder="Select Platform" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="facebook">Facebook Feed</SelectItem>
                            <SelectItem value="instagram">Instagram Grid</SelectItem>
                            <SelectItem value="google">Google Search Ad</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {/* Campaign Name */}
                <div className="space-y-1.5">
                    <Label htmlFor="editor-name" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Campaign Name
                    </Label>
                    <Input
                        id="editor-name"
                        value={adForm.campaignName}
                        onChange={(e) => handleInputChange("campaignName", e.target.value)}
                        placeholder="e.g. Summer Knee Recovery Special"
                        className="h-9"
                    />
                </div>

                {/* Headline */}
                <div className="space-y-1.5">
                    <Label htmlFor="editor-headline" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Ad Headline
                    </Label>
                    <Input
                        id="editor-headline"
                        value={adForm.headline}
                        onChange={(e) => handleInputChange("headline", e.target.value)}
                        placeholder="e.g. Free Posture Consultation"
                        className="h-9 font-medium"
                    />
                </div>

                {/* Primary Text / Description */}
                <div className="space-y-1.5">
                    <Label htmlFor="editor-primary" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Primary Text / Body Copy
                    </Label>
                    <textarea
                        id="editor-primary"
                        value={adForm.primaryText}
                        onChange={(e) => handleInputChange("primaryText", e.target.value)}
                        placeholder="Write details of your clinic offer..."
                        rows={5}
                        className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 text-foreground"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {/* Call to Action */}
                    <div className="space-y-1.5">
                        <Label htmlFor="editor-cta" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Call to Action
                        </Label>
                        <Select
                            value={adForm.cta}
                            onValueChange={(val) => handleInputChange("cta", val)}
                        >
                            <SelectTrigger id="editor-cta" className="h-9 w-full flex">
                                <SelectValue placeholder="CTA Button" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Book Appointment">Book Appointment</SelectItem>
                                <SelectItem value="Learn More">Learn More</SelectItem>
                                <SelectItem value="Sign Up">Sign Up</SelectItem>
                                <SelectItem value="Apply Now">Apply Now</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Budget */}
                    <div className="space-y-1.5">
                        <Label htmlFor="editor-budget" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Daily Budget (INR)
                        </Label>
                        <div className="relative">
                            <span className="absolute left-2.5 top-2.5 text-xs text-muted-foreground">₹</span>
                            <Input
                                id="editor-budget"
                                type="number"
                                value={adForm.budget}
                                onChange={(e) => handleInputChange("budget", e.target.value)}
                                className="h-9 pl-6 text-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Target Condition */}
                <div className="space-y-1.5">
                    <Label htmlFor="editor-condition" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Target Condition
                    </Label>
                    <Input
                        id="editor-condition"
                        value={adForm.targetCondition}
                        onChange={(e) => handleInputChange("targetCondition", e.target.value)}
                        placeholder="e.g. Knee pain, Back rehab"
                        className="h-9"
                    />
                </div>

                {/* Destination URL */}
                <div className="space-y-1.5">
                    <Label htmlFor="editor-url" className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Destination URL
                    </Label>
                    <div className="relative">
                        <LinkIcon className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                            id="editor-url"
                            value={adForm.destinationUrl}
                            onChange={(e) => handleInputChange("destinationUrl", e.target.value)}
                            placeholder="https://elitephysio.in"
                            className="h-9 pl-8 text-xs text-muted-foreground"
                        />
                    </div>
                </div>

                {/* Ad Image Option */}
                {adForm.platform !== "google" && (
                    <div className="space-y-2 pt-2">
                        <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Ad Image Creative
                        </Label>
                        <div className="flex gap-3 items-center">
                            <div className="h-14 w-20 rounded border bg-muted overflow-hidden flex-shrink-0">
                                <img src={adForm.imageUrl} className="w-full h-full object-cover" alt="Selected Preview" />
                            </div>
                            <div className="flex-1 space-y-1">
                                <p className="text-[10px] text-muted-foreground truncate">{adForm.imageUrl.split('/').pop()}</p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleGenerateImage}
                                    disabled={isGeneratingImage}
                                    className="h-7 w-full flex items-center justify-center gap-1.5 text-xs cursor-pointer border-dashed border-primary/40 hover:border-primary"
                                >
                                    {isGeneratingImage ? (
                                        <>
                                            <Loader2 className="h-3 w-3 animate-spin text-primary" />
                                            <span>Regenerating...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="h-3 w-3 text-primary" />
                                            <span>Generate Alt Creative</span>
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Action Bar */}
            <div className="p-3 border-t border-border bg-muted/30">
                <Button
                    onClick={handleExportCampaign}
                    disabled={isExporting || !adForm.campaignName.trim() || !adForm.headline.trim()}
                    className="w-full h-10 font-semibold cursor-pointer shadow-sm"
                >
                    {isExporting ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Exporting to CRM...
                        </>
                    ) : (
                        <>
                            <Plus className="mr-2 h-4 w-4" />
                            Export Ad to Campaigns
                        </>
                    )}
                </Button>
            </div>
        </div>
    )

    const renderPreviewPanel = () => (
        <div className="flex flex-col h-full bg-zinc-50/50 dark:bg-zinc-950/20">
            {/* Preview Header */}
            <div className="px-4 py-3 border-b border-border bg-card flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold text-sm">Live Preview</h3>
                </div>
                {/* Platform Sync Indicator */}
                <div className="flex gap-1 bg-muted p-1 rounded-md">
                    <button
                        onClick={() => handleInputChange("platform", "facebook")}
                        className={`p-1 rounded-sm cursor-pointer ${adForm.platform === 'facebook' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                    >
                        <FacebookIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                        onClick={() => handleInputChange("platform", "instagram")}
                        className={`p-1 rounded-sm cursor-pointer ${adForm.platform === 'instagram' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                    >
                        <InstagramIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                        onClick={() => handleInputChange("platform", "google")}
                        className={`p-1 rounded-sm cursor-pointer ${adForm.platform === 'google' ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground'}`}
                    >
                        <GoogleIcon className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {/* Mockup Container */}
            <div className="flex-1 overflow-y-auto p-4 flex items-start justify-center">
                <div className="w-full py-2">
                    {renderPreview()}
                </div>
            </div>
        </div>
    )

    if (!isMounted) {
        return <div className="h-[750px] w-full border border-border rounded-xl bg-card animate-pulse" />
    }

    if (isMobile) {
        return (
            <div className="flex flex-col h-[calc(100vh-210px)] border rounded-xl overflow-hidden bg-card shadow-xs">
                {/* Mobile Tab Swapper */}
                <div className="grid grid-cols-3 bg-muted/30 border-b border-border h-11">
                    <button
                        onClick={() => setActiveMobileTab("chat")}
                        className={`flex items-center justify-center gap-1 text-xs font-semibold border-b-2 cursor-pointer ${activeMobileTab === "chat"
                            ? "border-primary text-primary bg-card"
                            : "border-transparent text-muted-foreground"
                            }`}
                    >
                        <MessageSquare className="h-3.5 w-3.5" />
                        AI Copilot
                    </button>
                    <button
                        onClick={() => setActiveMobileTab("edit")}
                        className={`flex items-center justify-center gap-1 text-xs font-semibold border-b-2 cursor-pointer ${activeMobileTab === "edit"
                            ? "border-primary text-primary bg-card"
                            : "border-transparent text-muted-foreground"
                            }`}
                    >
                        <Edit className="h-3.5 w-3.5" />
                        Edit Form
                    </button>
                    <button
                        onClick={() => setActiveMobileTab("preview")}
                        className={`flex items-center justify-center gap-1 text-xs font-semibold border-b-2 cursor-pointer ${activeMobileTab === "preview"
                            ? "border-primary text-primary bg-card"
                            : "border-transparent text-muted-foreground"
                            }`}
                    >
                        <Smartphone className="h-3.5 w-3.5" />
                        Preview
                    </button>
                </div>

                <div className="flex-1 overflow-hidden">
                    {activeMobileTab === "chat" && renderChatPanel()}
                    {activeMobileTab === "edit" && renderEditPanel()}
                    {activeMobileTab === "preview" && renderPreviewPanel()}
                </div>
            </div>
        )
    }

    return (
        <div className="flex h-[calc(100vh-12rem)] min-h-[650px] w-full gap-4 relative overflow-hidden">
            {/* Main Area (Live Preview + Edit Form) */}
            <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-12 gap-4 h-full">
                {/* Column One: Live Preview (55% width) */}
                <div className="md:col-span-6 lg:col-span-7 h-full flex flex-col">
                    <div className="h-full border border-border rounded-xl overflow-hidden bg-card flex flex-col shadow-xs">
                        {renderPreviewPanel()}
                    </div>
                </div>

                {/* Column Two: Edit Form (45% width) */}
                <div className="md:col-span-6 lg:col-span-5 h-full flex flex-col">
                    <div className="h-full border border-border rounded-xl overflow-hidden bg-card flex flex-col shadow-xs">
                        {renderEditPanel()}
                    </div>
                </div>
            </div>

            {/* Collapsible Sidebar (Slides from Right to Left) */}
            <div
                className={`h-full border border-border rounded-xl bg-card flex flex-col shadow-xs transition-all duration-300 ease-in-out overflow-hidden shrink-0 ${
                    chatOpen ? "w-[350px] opacity-100 ml-2" : "w-0 opacity-0 pointer-events-none ml-0"
                }`}
            >
                <div className="w-[350px] h-full flex flex-col">
                    {renderChatPanel()}
                </div>
            </div>

            {/* Floating Reopen Launcher Button at the Bottom Right */}
            {!chatOpen && (
                <div className="fixed bottom-24 right-6 z-45 animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <button
                        onClick={() => setChatOpen(true)}
                        className="flex flex-col items-end gap-2.5 focus:outline-none hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer group"
                    >
                        <div className="max-w-[220px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-3 text-left shadow-md group-hover:shadow-lg transition-all">
                            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Hi there!</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-normal">
                                Need a hand with your ad campaign? Tap to chat with me.
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 shadow-md">
                                <Sparkles className="h-6 w-6" />
                            </div>
                        </div>
                    </button>
                </div>
            )}
        </div>
    )
}

export default function CreateAdPage() {
    const router = useRouter()
    const params = useParams()
    const companyStr = (Array.isArray(params.company) ? params.company[0] : params.company) || ""

    const { open, openMobile, isMobile } = useSidebar()
    const isCollapsed = isMobile ? !openMobile : !open

    const handleCampaignCreated = (newCampaign: Campaign) => {
        if (typeof window !== "undefined") {
            const saved = localStorage.getItem("sales_guru_campaigns")
            let currentCampaigns = mockCampaigns
            if (saved) {
                try {
                    currentCampaigns = JSON.parse(saved)
                } catch (e) {
                    console.error(e)
                }
            }
            const updated = [newCampaign, ...currentCampaigns]
            localStorage.setItem("sales_guru_campaigns", JSON.stringify(updated))
        }
        router.push(`/c/${companyStr}/dashboard/marketing/ai-ad-studio`)
    }

    return (
        <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
                <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
                    {/* Back Navigation Bar */}
                    <div className={`pr-4 lg:pr-6 flex items-center gap-2 mb-1 transition-[padding] duration-200 ${isCollapsed ? "pl-16 md:pl-20" : "pl-4 lg:pl-6"}`}>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs gap-1 pl-1 cursor-pointer hover:bg-accent/40 text-slate-500"
                            onClick={() => router.push(`/c/${companyStr}/dashboard/marketing/ai-ad-studio`)}
                        >
                            <ArrowLeft className="h-4 w-4" /> Back to Ad Sets
                        </Button>
                    </div>

                    {/* Header */}
                    <div className={`pr-4 lg:pr-6 mb-2 transition-[padding] duration-200 ${isCollapsed ? "pl-16 md:pl-20" : "pl-4 lg:pl-6"}`}>
                        <div className="relative overflow-hidden border border-emerald-250/80 dark:border-emerald-900/30 rounded-2xl shadow-xs bg-gradient-to-r from-emerald-50 via-emerald-50/30 to-white dark:from-emerald-950/20 dark:to-slate-900 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all duration-300 hover:shadow-sm mt-2">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-100/50 dark:bg-emerald-950/30 rounded-full blur-2xl -mr-10 -mt-10" />
                            <div className="relative flex items-center gap-4">
                                <div className="p-3 bg-emerald-500 dark:bg-emerald-900 rounded-xl text-white shadow-sm">
                                    <Sparkles className="h-5 w-5" />
                                </div>
                                <div>
                                    <h1 className="text-xl md:text-2xl font-bold tracking-tight bg-gradient-to-r from-slate-950 to-slate-750 dark:from-slate-550 dark:to-slate-200 bg-clip-text text-transparent">
                                        AI Ad Studio
                                    </h1>
                                    <p className="text-xs md:text-sm text-slate-500 mt-0.5">
                                        Design high-converting ad copy and creatives tailored for your clinic using AI.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div className="px-4 lg:px-6">
                        <AiAdStudio onCampaignCreated={handleCampaignCreated} />
                    </div>
                </div>
            </div>
        </div>
    )
}
