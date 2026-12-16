"use client";

import * as React from "react";
import { AlertCircle, Bot, Mic, Send, Sparkles, Square, User, Volume2, VolumeX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ai-voice/EmptyState";

export interface SimulatorTurn {
  speaker: "ai" | "user";
  text: string;
  time: string;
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
}: TranscriptViewProps) {
  const heatLabel =
    extractedEntities.score >= 70 ? "Hot" : extractedEntities.score >= 40 ? "Warm" : "Cold";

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
            <div className="flex items-center gap-1.5">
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
                </div>
              ))
            )}

            {simulating && (
              <div className="flex items-center gap-2 text-xs text-[#0F766E] italic">
                <Sparkles className="size-3.5 animate-spin" />
                <span>{personaName} is speaking...</span>
              </div>
            )}
          </div>

          {simError && (
            <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{simError}</span>
            </div>
          )}

          {/* Extracted Parameter Inspector */}
          <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-2 mb-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#14211C] uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="size-3 text-[#0F766E]" />
                Extracted Buyer Profile (Live)
              </span>
              <span className="text-xs font-black text-[#0F766E] bg-white px-2 py-0.5 rounded-md border border-[#E3E7E4]">
                Score: {extractedEntities.score}/100 ({heatLabel})
              </span>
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
                title={recording ? "Stop voice recording" : "Speak buyer response (Deepgram STT)"}
                className={`h-9 px-3 shrink-0 text-xs font-bold ${
                  recording
                    ? "bg-red-50 border-red-300 text-red-700 hover:bg-red-100"
                    : "bg-white border-[#CCD4CE] text-[#14211C]"
                }`}
              >
                {recording ? <Square className="size-3.5" /> : <Mic className="size-3.5" />}
              </Button>
            )}
            <Input
              value={simTestInput}
              onChange={(e) => onChangeInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSendTurn()}
              placeholder={
                transcribing
                  ? "Transcribing speech with Deepgram..."
                  : recording
                  ? "Recording... click Stop when done"
                  : "Type buyer response (e.g. 'Can we do Saturday 4pm?')..."
              }
              className="h-9 text-xs bg-white"
            />
            <Button
              onClick={onSendTurn}
              disabled={simulating || recording || transcribing}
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
                onClick={() => onChangeInput(preset)}
                className="text-[10px] text-[#5B6B65] bg-[#F6F7F5] border border-[#E3E7E4] px-2 py-0.5 rounded-lg hover:border-[#0F766E] transition-colors"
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
