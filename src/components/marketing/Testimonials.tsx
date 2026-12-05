"use client"

import * as React from "react"
import Image from "next/image"
import { Card, CardHeader, CardContent } from "@/components/ui/card"
import { Star } from "lucide-react"
import { useCompany } from "@/components/marketing/CompanyContext"

export default function Testimonials() {
  const { company } = useCompany()

  const testimonials = [
    {
      name: "Unified Pipeline",
      role: "Lead Capture & Scoring",
      img: "https://images.unsplash.com/photo-1650381473833-3e2c74a40fbf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=200",
      quote: "Capture inquiries across web and portals with automated assignment and follow-up tracking.",
    },
    {
      name: "Scheduled Walkthroughs",
      role: "Conflict-Free Visits",
      img: "https://images.unsplash.com/photo-1560071072-02101fd1ed12?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=200",
      quote: "Keep clients updated with instant WhatsApp directions and structured feedback notes.",
    },
    {
      name: "Compliance & Reports",
      role: "Audit-Ready Workspace",
      img: "https://images.unsplash.com/photo-1742436707321-33fed05590bb?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=200",
      quote: "Full visibility into lead conversion funnels, payouts, and immutable audit logs.",
    },
  ]

  return (
    <section className="mx-auto max-w-7xl px-8 py-16">
      <div className="mb-10 flex flex-col items-center gap-3 text-center">
        <span className="text-sm font-semibold uppercase tracking-wide text-brand-primary">Patient Stories</span>
        <h2 className="text-3xl font-bold tracking-tight text-[#0f172a]">Real recoveries, real people</h2>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {testimonials.map(({ name, role, img, quote }) => (
          <Card key={name} className="p-6 border border-zinc-100 shadow-xs">
            <CardHeader className="flex-row items-center gap-3 p-0">
              <div className="size-12 overflow-hidden rounded-full">
                <img src={img} alt={name} className="size-full object-cover" />
              </div>
              <div className="flex flex-col text-left">
                <span className="font-semibold text-[#0f172a]">{name}</span>
                <span className="text-xs text-zinc-500">{role}</span>
              </div>
            </CardHeader>
            <CardContent className="p-0 pt-3 text-left">
              <div className="mb-2 flex gap-0.5 text-brand-primary">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="size-4 fill-current" />
                ))}
              </div>
              <p className="text-sm text-zinc-500 leading-relaxed">&quot;{quote}&quot;</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}
