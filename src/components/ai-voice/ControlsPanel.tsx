"use client";

import * as React from "react";
import { Bot, BrainCircuit, Check, Save } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface VoicePersona {
  id: string;
  name: string;
  gender: "Female" | "Male";
  languages: string;
  accent: string;
  recommendedFor: string;
  sampleAudioText: string;
}

interface ControlsPanelProps {
  personas: VoicePersona[];
  selectedPersonaId: string;
  onSelectPersona: (persona: VoicePersona) => void;
  primaryLanguage: string;
  onChangeLanguage: (val: string) => void;
  speakingRate: string;
  onChangeSpeakingRate: (val: string) => void;
  latencyTier: string;
  onChangeLatencyTier: (val: string) => void;
  greetingScript: string;
  onChangeGreetingScript: (val: string) => void;
  objectionNotes: string;
  onChangeObjectionNotes: (val: string) => void;
  qualifyBhk: boolean;
  onChangeQualifyBhk: (val: boolean) => void;
  qualifyBudget: boolean;
  onChangeQualifyBudget: (val: boolean) => void;
  qualifyPurpose: boolean;
  onChangeQualifyPurpose: (val: boolean) => void;
  qualifyTimeline: boolean;
  onChangeQualifyTimeline: (val: boolean) => void;
  qualifyFinancing: boolean;
  onChangeQualifyFinancing: (val: boolean) => void;
  qualifySiteVisit: boolean;
  onChangeQualifySiteVisit: (val: boolean) => void;
  onSaveRules: () => void;
}

export function ControlsPanel({
  personas,
  selectedPersonaId,
  onSelectPersona,
  primaryLanguage,
  onChangeLanguage,
  speakingRate,
  onChangeSpeakingRate,
  latencyTier,
  onChangeLatencyTier,
  greetingScript,
  onChangeGreetingScript,
  objectionNotes,
  onChangeObjectionNotes,
  qualifyBhk,
  onChangeQualifyBhk,
  qualifyBudget,
  onChangeQualifyBudget,
  qualifyPurpose,
  onChangeQualifyPurpose,
  qualifyTimeline,
  onChangeQualifyTimeline,
  qualifyFinancing,
  onChangeQualifyFinancing,
  qualifySiteVisit,
  onChangeQualifySiteVisit,
  onSaveRules,
}: ControlsPanelProps) {
  const extractionChecklist = [
    { label: "BHK Configuration", state: qualifyBhk, set: onChangeQualifyBhk },
    { label: "Budget Range (₹/Paise)", state: qualifyBudget, set: onChangeQualifyBudget },
    { label: "End-Use vs Investment", state: qualifyPurpose, set: onChangeQualifyPurpose },
    { label: "Possession Timeline", state: qualifyTimeline, set: onChangeQualifyTimeline },
    { label: "Bank Loan Financing", state: qualifyFinancing, set: onChangeQualifyFinancing },
    { label: "Site Visit Readiness", state: qualifySiteVisit, set: onChangeQualifySiteVisit },
  ];

  return (
    <div className="lg:col-span-7 flex flex-col gap-6">
      {/* Persona Card */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-[#EEF1EF]">
          <div>
            <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2">
              <Bot className="size-4 text-[#0F766E]" />
              <span>AI Voice Persona &amp; Acoustic Profile</span>
            </h3>
            <p className="text-xs text-[#5B6B65] mt-0.5">
              Select voice archetype and regional language delivery tuned for local micro-markets.
            </p>
          </div>
        </div>

        {/* Persona Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
          {personas.map((persona) => (
            <div
              key={persona.id}
              onClick={() => onSelectPersona(persona)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                selectedPersonaId === persona.id
                  ? "border-[#0F766E] bg-[#F0FDFA] shadow-xs"
                  : "border-[#E3E7E4] bg-white hover:border-[#CCD4CE]"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-8 rounded-full bg-[#0F766E] text-white flex items-center justify-center font-bold text-xs">
                    {persona.name[0]}
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#14211C]">{persona.name}</h4>
                    <span className="text-[10px] text-[#5B6B65]">{persona.languages}</span>
                  </div>
                </div>
                {selectedPersonaId === persona.id && (
                  <span className="size-5 rounded-full bg-[#0F766E] text-white flex items-center justify-center">
                    <Check className="size-3" />
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#5B6B65] mt-2 line-clamp-1 italic">
                &ldquo;{persona.sampleAudioText}&rdquo;
              </p>
            </div>
          ))}
        </div>

        {/* Voice Fine Tuning */}
        <div className="grid grid-cols-3 gap-3 pt-4 mt-2 border-t border-[#EEF1EF]">
          <div>
            <Label className="text-xs font-bold text-[#14211C]">Primary Language</Label>
            <Select value={primaryLanguage} onValueChange={onChangeLanguage}>
              <SelectTrigger className="h-9 text-xs bg-[#F6F7F5] mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="Hindi">Hindi</SelectItem>
                <SelectItem value="English">English</SelectItem>
                <SelectItem value="Hinglish">Hinglish</SelectItem>
                <SelectItem value="Marathi">Marathi</SelectItem>
                <SelectItem value="Tamil">Tamil</SelectItem>
                <SelectItem value="Telugu">Telugu</SelectItem>
                <SelectItem value="Kannada">Kannada</SelectItem>
                <SelectItem value="Gujarati">Gujarati</SelectItem>
                <SelectItem value="Bengali">Bengali</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs font-bold text-[#14211C]">Speaking Pace</Label>
            <Select value={speakingRate} onValueChange={onChangeSpeakingRate}>
              <SelectTrigger className="h-9 text-xs bg-[#F6F7F5] mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="0.9">0.9x (Deliberate)</SelectItem>
                <SelectItem value="1.0">1.0x (Natural Conversational)</SelectItem>
                <SelectItem value="1.1">1.1x (Energetic)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs font-bold text-[#14211C]">Latency Tier</Label>
            <Select value={latencyTier} onValueChange={onChangeLatencyTier}>
              <SelectTrigger className="h-9 text-xs bg-[#F6F7F5] mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="ultra-low">Ultra-low (450ms)</SelectItem>
                <SelectItem value="standard">Standard (750ms)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Script & Qualification Rules Card */}
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
        <h3 className="font-bold text-base text-[#14211C] flex items-center gap-2 mb-1">
          <BrainCircuit className="size-4 text-[#0F766E]" />
          <span>Prompt Script &amp; Qualification Parameters</span>
        </h3>
        <p className="text-xs text-[#5B6B65] mb-4">
          Configure the opening turn and the mandatory customer requirements extracted during conversation.
        </p>

        {/* Greeting Script */}
        <div className="space-y-1.5 mb-4">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold text-[#14211C]">Opening Turn Greeting</Label>
            <span className="text-[10px] text-[#5B6B65]">
              Merge tags: <code className="bg-[#EEF1EF] px-1 rounded">&#123;lead_name&#125;</code>,{" "}
              <code className="bg-[#EEF1EF] px-1 rounded">&#123;property_name&#125;</code>
            </span>
          </div>
          <Textarea
            value={greetingScript}
            onChange={(e) => onChangeGreetingScript(e.target.value)}
            rows={3}
            className="text-xs bg-[#F6F7F5] border-[#E3E7E4] resize-none"
          />
        </div>

        {/* Mandatory Extraction Checklist */}
        <div className="space-y-2 mb-4">
          <Label className="text-xs font-bold text-[#14211C] block">
            Automatic Parameter Extraction Checklist
          </Label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {extractionChecklist.map((item, idx) => (
              <label
                key={idx}
                className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer select-none ${
                  item.state
                    ? "bg-[#F0FDFA] border-[#0F766E]/30 text-[#0F766E]"
                    : "bg-white border-[#E3E7E4] text-[#5B6B65]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.state}
                  onChange={(e) => item.set(e.target.checked)}
                  className="size-3.5 accent-[#0F766E] rounded"
                />
                <span className="font-semibold text-[11px]">{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Objection Handling */}
        <div className="space-y-1.5">
          <Label className="text-xs font-bold text-[#14211C]">
            Dynamic Objection Guidance &amp; Fallback Prompts
          </Label>
          <Textarea
            value={objectionNotes}
            onChange={(e) => onChangeObjectionNotes(e.target.value)}
            rows={3}
            className="text-xs bg-[#F6F7F5] border-[#E3E7E4] resize-none font-mono text-[11px]"
          />
        </div>

        <div className="pt-4 mt-4 border-t border-[#EEF1EF] flex justify-end">
          <Button
            onClick={onSaveRules}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold rounded-xl h-9 px-4"
          >
            <Save className="size-3.5 mr-1.5" />
            Save Voice Agent Rules
          </Button>
        </div>
      </Card>
    </div>
  );
}
