"use client";

import * as React from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/ai-voice/EmptyState";
import { computeScoreBreakdown } from "@/lib/ai-voice/defaults";

export interface RealLeadOption {
  id: string;
  name: string;
  propertyName: string;
  status: string;
}

export interface SimulatorTurn {
  speaker: "ai" | "user";
  text: string;
  time: string;
  latencySeconds?: number;
}

export interface SimulatorExtractedProfile {
  bhk: string;
  locality: string;
  budget: string;
  purpose: string;
  timeline: string;
  loanNeeded: string;
  score: number;
}

interface TranscriptViewProps {
  personaName: string;
  dialogueHistory: SimulatorTurn[];
  simulating: boolean;
  simError: string | null;
  ttsWarning?: string | null;
  providerMode: string | null;
  extractedEntities: SimulatorExtractedProfile;
  simTestInput: string;
  onChangeInput: (val: string) => void;
  onSendTurn: () => void;
  recording?: boolean;
  transcribing?: boolean;
  speaking?: boolean;
  autoSpeak?: boolean;
  onToggleAutoSpeak?: () => void;
  onToggleRecord?: () => void;
  onSpeakText?: (text: string) => void;
  onClearConversation?: () => void;
  language?: string;
  extractedSiteVisitSlot?: string;
  realLeads?: RealLeadOption[];
  loadingLeads?: boolean;
  selectedTestLeadId?: string;
  onSelectTestLead?: (leadId: string) => void;
  renderedGreeting?: string;
}

const QUICK_PRESETS = [
  "Looking for a 3 BHK apartment",
  "What is the construction progress?",
  "Is loan assistance available?",
];

export function TranscriptView({
  personaName,
  dialogueHistory,
  simulating,
  simError,
  ttsWarning = null,
  providerMode,
  extractedEntities,
  simTestInput,
  onChangeInput,
  onSendTurn,
  recording = false,
  transcribing = false,
  speaking = false,
  autoSpeak = true,
  onToggleAutoSpeak,
  onToggleRecord,
  onSpeakText,
  onClearConversation,
  language = "Hindi",
  extractedSiteVisitSlot,
  realLeads = [],
  loadingLeads = false,
  selectedTestLeadId = "",
  onSelectTestLead,
  renderedGreeting = "",
}: TranscriptViewProps) {
  const [scorePopoverOpen, setScorePopoverOpen] = React.useState(false);

  const heatLabel =
    extractedEntities.score >= 70 ? "Hot" : extractedEntities.score >= 40 ? "Warm" : "Cold";

  const scoreBreakdown = React.useMemo(
    () =>
      computeScoreBreakdown({
        ...extractedEntities,
        siteVisitSlot: extractedSiteVisitSlot,
      }),
    [extractedEntities, extractedSiteVisitSlot]
  );

  const selectedLead = realLeads.find((l) => l.id === selectedTestLeadId) || null;

  const buildTranscriptLines = () => {
    const header = [
      "AI Voice Qualification Transcript",
      `Persona: ${personaName} (${language})`,
      `Test Lead: ${selectedLead ? `${selectedLead.name} — ${selectedLead.propertyName}` : "Generic Buyer"}`,
      `Score: ${extractedEntities.score}/100 (${heatLabel})`,
      `Extracted Profile: BHK=${extractedEntities.bhk}, Locality=${extractedEntities.locality}, Budget=${extractedEntities.budget}, Purpose=${extractedEntities.purpose}, Financing=${extractedEntities.loanNeeded}, Timeline=${extractedEntities.timeline}`,
      "---",
    ];
    const turns = dialogueHistory.map(
      (t) =>
        `[${t.time}] ${t.speaker === "ai" ? `${personaName} (AI)` : "Buyer"}: ${t.text}${
          typeof t.latencySeconds === "number" ? ` (Replied in ${t.latencySeconds.toFixed(1)}s)` : ""
        }`
    );
    return [...header, ...turns].join("\n");
  };

  const handleDownloadTxt = () => {
    if (dialogueHistory.length === 0) return;
    const content = buildTranscriptLines();
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ai-voice-transcript-${Date.now()}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    if (dialogueHistory.length === 0) return;
    const printWin = window.open("", "_blank", "noopener,noreferrer");
    if (!printWin) return;
    const doc = printWin.document;
    const titleEl = doc.createElement("title");
    titleEl.textContent = "AI Voice Qualification Transcript";
    doc.head.appendChild(titleEl);

    const styleEl = doc.createElement("style");
    styleEl.textContent =
      "body{font-family:system-ui,-apple-system,sans-serif;padding:32px;color:#14211C;line-height:1.5;}pre{white-space:pre-wrap;font-family:inherit;font-size:13px;}";
    doc.head.appendChild(styleEl);

    const pre = doc.createElement("pre");
    pre.textContent = buildTranscriptLines();
    doc.body.appendChild(pre);
    printWin.focus();
    printWin.print();
  };

  return (
    <div className="lg:col-span-5 flex flex-col gap-6">
      <Card className="p-5 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs flex flex-col justify-between min-h-[640px]">
        <div>
          {/* Simulator Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EF] gap-2">
            <div className="flex items-center gap-2">
              <div className="size-3 rounded-full bg-[#10B981] animate-ping" />
              <span className="font-bold text-sm text-[#14211C]">
                Live Script &amp; Voice Simulator
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onToggleAutoSpeak && (
                <button
                  type="button"
                  onClick={onToggleAutoSpeak}
                  title={autoSpeak ? "Auto-speak AI replies enabled" : "Auto-speak AI replies muted"}
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 cursor-pointer ${
                    autoSpeak
                      ? "bg-[#E3F2EF] text-[#0F766E] border-[#0F766E]/30"
                      : "bg-[#F6F7F5] text-[#5B6B65] border-[#E3E7E4]"
                  }`}
                >
                  {autoSpeak ? <Volume2 className="size-3" /> : <VolumeX className="size-3" />}
                  <span>{speaking ? "Speaking..." : autoSpeak ? "TTS On" : "TTS Muted"}</span>
                </button>
              )}
              {dialogueHistory.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    title="Download transcript as TXT"
                    className="text-[10px] font-bold text-[#14211C] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-full hover:border-[#0F766E] flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="size-3" />
                    <span>TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    title="Print / Save transcript as PDF"
                    className="text-[10px] font-bold text-[#14211C] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-full hover:border-[#0F766E] flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="size-3" />
                    <span>PDF</span>
                  </button>
                </>
              )}
              {onClearConversation && (
                <button
                  type="button"
                  onClick={onClearConversation}
                  disabled={
                    simulating ||
                    transcribing ||
                    (dialogueHistory.length === 0 && extractedEntities.score === 0)
                  }
                  title="Clear conversation and reset extracted profile"
                  className="text-[10px] font-bold text-[#5B6B65] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-full hover:text-[#14211C] hover:border-[#CCD4CE] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="size-3" />
                  <span>Restart</span>
                </button>
              )}
              {providerMode && (
                <span className="text-[10px] font-bold text-[#5B6B65] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-full">
                  {providerMode}
                </span>
              )}
              <span className="text-[11px] font-bold text-[#0F766E] bg-[#E3F2EF] px-2 py-0.5 rounded-full">
                Persona: {personaName}
              </span>
            </div>
          </div>

          {/* Test With a Real Lead */}
          {onSelectTestLead && (
            <div className="mt-3 p-3 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#14211C]">
                  Test with a real lead
                </span>
                <span className="text-[10px] text-[#5B6B65]">
                  Fills &#123;lead_name&#125; &amp; &#123;property_name&#125;
                </span>
              </div>
              <Select
                value={selectedTestLeadId || "__generic__"}
                onValueChange={(val) => onSelectTestLead(val === "__generic__" ? "" : val)}
                disabled={loadingLeads}
              >
                <SelectTrigger className="h-8 text-xs bg-white">
                  <SelectValue
                    placeholder={loadingLeads ? "Loading tenant leads..." : "Select CRM lead"}
                  />
                </SelectTrigger>
                <SelectContent className="bg-white max-h-56">
                  <SelectItem value="__generic__">Generic Buyer (Default Preview)</SelectItem>
                  {realLeads.map((lead) => (
                    <SelectItem key={lead.id} value={lead.id}>
                      {lead.name} — {lead.propertyName} ({lead.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {renderedGreeting && (
                <div className="text-[11px] text-[#0F766E] bg-white border border-[#E3E7E4] rounded-lg p-2 italic leading-relaxed">
                  &ldquo;{renderedGreeting}&rdquo;
                </div>
              )}
            </div>
          )}

          {/* Chat Stream */}
          <div className="my-4 space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {dialogueHistory.length === 0 ? (
              <EmptyState />
            ) : (
              dialogueHistory.map((msg, i) => (
                <div
                  key={i}
                  className={`flex flex-col ${
                    msg.speaker === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-[#5B6B65]">
                    {msg.speaker === "ai" ? (
                      <>
                        <Bot className="size-3 text-[#0F766E]" />
                        <span className="font-bold text-[#0F766E]">{personaName} (AI)</span>
                      </>
                    ) : (
                      <>
                        <User className="size-3 text-[#5B6B65]" />
                        <span className="font-bold">Simulated Buyer</span>
                      </>
                    )}
                    <span>· {msg.time}</span>
                    {msg.speaker === "ai" && onSpeakText && (
                      <button
                        type="button"
                        onClick={() => onSpeakText(msg.text)}
                        className="text-[#0F766E] hover:underline inline-flex items-center gap-0.5 ml-1 cursor-pointer"
                        title="Play reply via TTS"
                      >
                        <Volume2 className="size-3" />
                      </button>
                    )}
                  </div>
                  <div
                    className={`text-xs p-3 rounded-2xl max-w-[85%] leading-relaxed ${
                      msg.speaker === "ai"
                        ? "bg-[#E3F2EF] text-[#0F766E] rounded-tl-xs font-medium"
                        : "bg-[#F6F7F5] border border-[#E3E7E4] text-[#14211C] rounded-tr-xs"
                    }`}
                  >
                    {msg.text}
                  </div>
                  {msg.speaker === "ai" && typeof msg.latencySeconds === "number" && (
                    <span className="text-[10px] text-[#5B6B65] mt-0.5">
                      Replied in {msg.latencySeconds.toFixed(1)}s
                    </span>
                  )}
                </div>
              ))
            )}

            {simulating && (
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-[#5B6B65]">
                  <Bot className="size-3 text-[#0F766E]" />
                  <span className="font-bold text-[#0F766E]">{personaName} (AI)</span>
                </div>
                <div className="text-xs p-3 rounded-2xl rounded-tl-xs bg-[#E3F2EF] text-[#0F766E] italic flex items-center gap-2">
                  <Sparkles className="size-3.5 animate-spin" />
                  <span>AI is thinking...</span>
                </div>
              </div>
            )}
          </div>

          {simError && (
            <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{simError}</span>
            </div>
          )}

          {ttsWarning && (
            <div className="mb-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-amber-600" />
              <span>{ttsWarning}</span>
            </div>
          )}

          {/* Extracted Parameter Inspector */}
          <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-2 mb-4">
            <div className="flex items-center justify-between relative">
              <span className="text-[11px] font-bold text-[#14211C] uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="size-3 text-[#0F766E]" />
                Extracted Buyer Profile (Live)
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-[#0F766E] bg-white px-2 py-0.5 rounded-md border border-[#E3E7E4]">
                  Score: {extractedEntities.score}/100 ({heatLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setScorePopoverOpen((prev) => !prev)}
                  aria-label="Explain qualification score"
                  title="View score breakdown"
                  className="p-1 rounded-md bg-white border border-[#E3E7E4] text-[#5B6B65] hover:text-[#0F766E] hover:border-[#0F766E] cursor-pointer"
                >
                  <Info className="size-3.5" />
                </button>
              </div>

              {scorePopoverOpen && (
                <div className="absolute right-0 top-7 z-20 w-72 rounded-xl bg-white border border-[#E3E7E4] shadow-lg p-3 text-[11px] space-y-1.5">
                  <div className="flex items-center justify-between font-bold text-[#14211C] border-b border-[#EEF1EF] pb-1">
                    <span>Score Breakdown</span>
                    <button
                      type="button"
                      onClick={() => setScorePopoverOpen(false)}
                      className="text-[10px] text-[#5B6B65] hover:text-[#14211C]"
                    >
                      Close
                    </button>
                  </div>
                  {scoreBreakdown.factors.map((f, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between ${
                        f.matched ? "text-[#0F766E] font-semibold" : "text-[#94A3B8]"
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="size-3 shrink-0" />
                        {f.label}
                      </span>
                      <span>{f.matched ? `+${f.points}` : `+0 / ${f.points}`}</span>
                    </div>
                  ))}
                  {scoreBreakdown.llmAdjustedDelta !== 0 && (
                    <div className="flex items-center justify-between text-[#14211C] pt-1 border-t border-[#EEF1EF]">
                      <span>AI model adjustment</span>
                      <span>
                        {scoreBreakdown.llmAdjustedDelta > 0
                          ? `+${scoreBreakdown.llmAdjustedDelta}`
                          : scoreBreakdown.llmAdjustedDelta}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-[#5B6B65]">BHK Fit:</span>{" "}
                <strong className="text-[#14211C]">{extractedEntities.bhk}</strong>
              </div>
              <div>
                <span className="text-[#5B6B65]">Locality:</span>{" "}
                <strong className="text-[#14211C]">{extractedEntities.locality}</strong>
              </div>
              <div>
                <span className="text-[#5B6B65]">Budget:</span>{" "}
                <strong className="text-[#14211C]">{extractedEntities.budget}</strong>
              </div>
              <div>
                <span className="text-[#5B6B65]">Purpose:</span>{" "}
                <strong className="text-[#14211C]">{extractedEntities.purpose}</strong>
              </div>
              <div>
                <span className="text-[#5B6B65]">Financing:</span>{" "}
                <strong className="text-[#14211C]">{extractedEntities.loanNeeded}</strong>
              </div>
              <div>
                <span className="text-[#5B6B65]">Timeline:</span>{" "}
                <strong className="text-[#14211C]">{extractedEntities.timeline}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Simulator Input Box */}
        <div className="space-y-2 pt-2 border-t border-[#EEF1EF]">
          <div className="flex gap-2">
            {onToggleRecord && (
              <Button
                type="button"
                variant="outline"
                onClick={onToggleRecord}
                disabled={simulating || transcribing}
                title={
                  transcribing
                    ? "Transcribing speech"
                    : recording
                    ? "Stop listening"
                    : "Speak buyer response (Deepgram STT)"
                }
                className={`h-9 px-3 shrink-0 text-xs font-bold flex items-center gap-1.5 ${
                  recording
                    ? "bg-red-50 border-red-300 text-red-700 hover:bg-red-100"
                    : "bg-white border-[#CCD4CE] text-[#14211C]"
                }`}
              >
                {recording ? <Square className="size-3.5" /> : <Mic className="size-3.5" />}
                {recording && <span>Listening...</span>}
                {transcribing && !recording && <span>Transcribing...</span>}
              </Button>
            )}
            <Input
              value={simTestInput}
              onChange={(e) => onChangeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !simulating && !recording && !transcribing) {
                  onSendTurn();
                }
              }}
              disabled={simulating || transcribing}
              placeholder={
                transcribing
                  ? "Transcribing speech..."
                  : recording
                  ? "Listening... click stop when finished"
                  : "Type buyer response (e.g. 'Can we do Saturday 4pm?')..."
              }
              className="h-9 text-xs bg-white"
            />
            <Button
              onClick={onSendTurn}
              disabled={simulating || recording || transcribing || !simTestInput.trim()}
              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold h-9 px-3 shrink-0"
            >
              <Send className="size-3.5" />
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                disabled={simulating || recording || transcribing}
                onClick={() => onChangeInput(preset)}
                className="text-[10px] text-[#5B6B65] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-lg hover:border-[#0F766E] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
