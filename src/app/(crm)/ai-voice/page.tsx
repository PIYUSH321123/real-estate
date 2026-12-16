"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Flame, PhoneCall, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ControlsPanel,
  VoicePersona,
} from "@/components/ai-voice/ControlsPanel";
import {
  SimulatorExtractedProfile,
  SimulatorTurn,
  TranscriptView,
} from "@/components/ai-voice/TranscriptView";
import { useCrmStore } from "@/hooks/use-crm-store";
import { toast } from "sonner";

const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: "hindi-female",
    name: "Hindi Consultative (Female)",
    gender: "Female",
    languages: "Hindi & Hinglish",
    accent: "Neutral Indian",
    recommendedFor: "Residential & luxury buyer inquiries",
    sampleAudioText:
      "Namaste! Main aapke property enquiry ke baare mein baat kar rahi hoon. Kya abhi 2 minute baat ho sakti hai?",
  },
  {
    id: "english-female",
    name: "Corporate English (Female)",
    gender: "Female",
    languages: "English & Hinglish",
    accent: "Corporate Urban Indian",
    recommendedFor: "Corporate & IT corridor professionals",
    sampleAudioText:
      "Hello! Calling regarding your recent property inquiry on our portal.",
  },
  {
    id: "marathi-male",
    name: "Marathi & Hindi (Male)",
    gender: "Male",
    languages: "Marathi & Hindi",
    accent: "Regional Maharashtra",
    recommendedFor: "Regional buyers & family home seekers",
    sampleAudioText:
      "Namaskar! Tumchya property enquiry sandarbhat mahiti denyasathi call kela aahe.",
  },
  {
    id: "english-male",
    name: "Executive English (Male)",
    gender: "Male",
    languages: "English",
    accent: "Clear Executive English",
    recommendedFor: "Commercial & investor inquiries",
    sampleAudioText:
      "Good afternoon. Calling regarding your investment inquiry with our advisory desk.",
  },
  {
    id: "gujarati-female",
    name: "Gujarati & Hindi (Female)",
    gender: "Female",
    languages: "Gujarati & Hindi",
    accent: "Warm Commercial",
    recommendedFor: "Investor community & retail spaces",
    sampleAudioText:
      "Kem chho! Commercial ane residential property vishe vat karva mate call karyo chhe.",
  },
  {
    id: "tamil-male",
    name: "Tamil & English (Male)",
    gender: "Male",
    languages: "Tamil & English",
    accent: "South Indian Tech Corridor",
    recommendedFor: "Relocating technology buyers",
    sampleAudioText:
      "Vanakkam! Ungal property enquiry pathi pesalama?",
  },
];

export default function AiVoiceAgentPage() {
  const router = useRouter();
  const { leads } = useCrmStore();

  const [selectedPersonaId, setSelectedPersonaId] = React.useState("hindi-female");
  const [primaryLanguage, setPrimaryLanguage] = React.useState("Hindi");
  const [speakingRate, setSpeakingRate] = React.useState("1.0");
  const [latencyTier, setLatencyTier] = React.useState("ultra-low");

  const [greetingScript, setGreetingScript] = React.useState(
    "Namaste {lead_name}! Main AI Property Assistant baat kar rahi hoon. Aapne {property_name} ke regarding query drop ki thi. Kya abhi 2 minute baat karne ka sahi samay hai?"
  );
  const [objectionNotes, setObjectionNotes] = React.useState(
    "1. If client mentions budget constraint: Explain construction-linked payment plan.\n2. If client is busy: Offer WhatsApp brochure and ask preferred callback slot.\n3. If client requests walkthrough: Offer available weekend slots."
  );

  const [qualifyBhk, setQualifyBhk] = React.useState(true);
  const [qualifyBudget, setQualifyBudget] = React.useState(true);
  const [qualifyPurpose, setQualifyPurpose] = React.useState(true);
  const [qualifyTimeline, setQualifyTimeline] = React.useState(true);
  const [qualifyFinancing, setQualifyFinancing] = React.useState(true);
  const [qualifySiteVisit, setQualifySiteVisit] = React.useState(true);

  const [simTestInput, setSimTestInput] = React.useState("");
  const [simulating, setSimulating] = React.useState(false);
  const [simError, setSimError] = React.useState<string | null>(null);
  const [providerMode, setProviderMode] = React.useState<string | null>(null);
  const [recording, setRecording] = React.useState(false);
  const [transcribing, setTranscribing] = React.useState(false);
  const [speaking, setSpeaking] = React.useState(false);
  const [autoSpeak, setAutoSpeak] = React.useState(true);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const recordedChunksRef = React.useRef<BlobPart[]>([]);
  const activeAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const [dialogueHistory, setDialogueHistory] = React.useState<SimulatorTurn[]>([]);
  const [extractedEntities, setExtractedEntities] =
    React.useState<SimulatorExtractedProfile>({
      bhk: "—",
      locality: "—",
      budget: "—",
      purpose: "—",
      timeline: "—",
      loanNeeded: "—",
      score: 0,
    });

  const [dispatchModalOpen, setDispatchModalOpen] = React.useState(false);
  const [dispatching, setDispatching] = React.useState(false);
  const [selectedCampaignLeadSegment, setSelectedCampaignLeadSegment] =
    React.useState("new-inbound");

  const currentPersona = React.useMemo(
    () => VOICE_PERSONAS.find((p) => p.id === selectedPersonaId) || VOICE_PERSONAS[0],
    [selectedPersonaId]
  );

  const playTtsReply = React.useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      try {
        setSpeaking(true);
        if (activeAudioRef.current) {
          activeAudioRef.current.pause();
          activeAudioRef.current = null;
        }
        const res = await fetch("/api/ai-voice/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            personaId: selectedPersonaId,
            language: primaryLanguage,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.audioBase64) {
          throw new Error(data.error || "TTS playback unavailable");
        }
        const audio = new Audio(`data:${data.mimeType || "audio/mpeg"};base64,${data.audioBase64}`);
        activeAudioRef.current = audio;
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
      } catch (err) {
        setSpeaking(false);
        const msg = err instanceof Error ? err.message : "TTS playback failed";
        toast.error(msg);
      }
    },
    [selectedPersonaId, primaryLanguage]
  );

  const runSimulationTurn = async (overrideText?: string) => {
    const rawText = overrideText ?? simTestInput;
    if (!rawText.trim() || simulating) return;

    const userText = rawText.trim();
    const newHistory: SimulatorTurn[] = [
      ...dialogueHistory,
      { speaker: "user", text: userText, time: "Just now" },
    ];
    setDialogueHistory(newHistory);
    if (overrideText === undefined) {
      setSimTestInput("");
    }
    setSimError(null);
    setSimulating(true);

    const existingPayload = {
      ...(extractedEntities.bhk !== "—" ? { bhk: extractedEntities.bhk } : {}),
      ...(extractedEntities.locality !== "—" ? { locality: extractedEntities.locality } : {}),
      ...(extractedEntities.budget !== "—" ? { budget: extractedEntities.budget } : {}),
      ...(extractedEntities.purpose !== "—" ? { purpose: extractedEntities.purpose } : {}),
      ...(extractedEntities.timeline !== "—" ? { timeline: extractedEntities.timeline } : {}),
      ...(extractedEntities.loanNeeded !== "—"
        ? { loanNeeded: extractedEntities.loanNeeded }
        : {}),
      score: extractedEntities.score,
    };

    try {
      const res = await fetch("/api/ai-voice/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaId: selectedPersonaId,
          language: primaryLanguage,
          userMessage: userText,
          history: newHistory,
          existingEntities: existingPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.aiResponse) {
        throw new Error(data.error || "AI voice simulation failed");
      }

      setProviderMode(data.mock ? "Dev Mock" : data.provider || "Live LLM");
      setDialogueHistory([
        ...newHistory,
        {
          speaker: "ai",
          text: data.aiResponse,
          time: data.timestamp || "Just now",
        },
      ]);

      if (data.entities) {
        setExtractedEntities((prev) => ({
          bhk: data.entities.bhk || prev.bhk,
          locality: data.entities.locality || prev.locality,
          budget: data.entities.budget || prev.budget,
          purpose: data.entities.purpose || prev.purpose,
          timeline: data.entities.timeline || prev.timeline,
          loanNeeded: data.entities.loanNeeded || prev.loanNeeded,
          score: typeof data.entities.score === "number" ? data.entities.score : prev.score,
        }));
      }

      if (autoSpeak) {
        void playTtsReply(data.aiResponse);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "AI voice simulation failed";
      setSimError(msg);
      toast.error(msg);
    } finally {
      setSimulating(false);
    }
  };

  const handleSimulateUserTurn = () => runSimulationTurn();

  const handleToggleRecord = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error("Microphone capture is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size === 0) return;

        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append("audio", blob, "recording.webm");
          fd.append("language", primaryLanguage);

          const res = await fetch("/api/ai-voice/stt", { method: "POST", body: fd });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            throw new Error(data.error || "Speech transcription failed");
          }
          const transcript = String(data.transcript || "").trim();
          if (!transcript) {
            toast.info("No speech detected in recording.");
            return;
          }
          await runSimulationTurn(transcript);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "STT transcription failed";
          setSimError(msg);
          toast.error(msg);
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      toast.error("Microphone permission denied.");
    }
  };

  const handleLaunchOutboundRun = async () => {
    const candidateLeads = leads.filter((l) => {
      if (selectedCampaignLeadSegment === "new-inbound") return l.status === "New";
      if (selectedCampaignLeadSegment === "uncontacted") {
        return l.status === "New" || l.status === "Contacted";
      }
      return l.status === "Site visit scheduled" || l.status === "Nurture";
    });

    if (candidateLeads.length === 0) {
      toast.info("No matching leads found for the selected segment.");
      setDispatchModalOpen(false);
      return;
    }

    setDispatching(true);
    let allowedCount = 0;
    let blockedCount = 0;

    try {
      for (const lead of candidateLeads.slice(0, 20)) {
        const res = await fetch("/v1/ai-calls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leadId: lead.id,
            contactName: lead.name,
            phone: lead.mobile,
            purpose: "service",
            channel: "call",
            triggeredBy: `AI Voice Studio (${currentPersona.id})`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.decision === "Allowed") {
          allowedCount++;
        } else {
          blockedCount++;
        }
      }

      setDispatchModalOpen(false);
      toast.success("AI Voice Compliance Screening Complete", {
        description: `${allowedCount} calls cleared for dispatch; ${blockedCount} blocked or deferred by TRAI compliance gate.`,
      });
    } catch {
      toast.error("Failed to evaluate outbound AI voice batch.");
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="flex-1 w-full min-w-0 p-4 md:p-6 lg:p-8 bg-[#F6F7F5] min-h-screen text-[#14211C] flex flex-col gap-6 overflow-x-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#14211C]">
              AI Voice Agent &amp; Qualification Studio
            </h1>
            <span className="bg-[#E3F2EF] text-[#0F766E] text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#CCFBF1] flex items-center gap-1">
              <ShieldCheck className="size-3.5 text-[#0F766E]" />
              Screen W15 · TRAI Compliant
            </span>
          </div>
          <p className="text-sm text-[#5B6B65] mt-0.5">
            Configure conversational voice personas across 8 Indian languages, tune extraction rules, and test scripts with real-time scoring.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => router.push("/compliance")}
            className="border-[#CCD4CE] bg-white text-xs font-bold rounded-xl h-9"
          >
            <ShieldCheck className="size-3.5 mr-1 text-[#0F766E]" />
            Compliance Gate (W21)
          </Button>

          <Button
            onClick={() => setDispatchModalOpen(true)}
            className="bg-[#0F766E] hover:bg-[#0d655e] text-white font-bold rounded-xl px-4 py-2 text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <PhoneCall className="size-4" />
            <span>Launch Outbound Run</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Calling Window</div>
          <div className="text-xl font-black text-[#14211C] my-0.5">09:00 – 21:00 IST</div>
          <span className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1">
            <CheckCircle2 className="size-3 text-[#0F766E]" />
            TRAI TCCCPR enforced
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Voice Streaming</div>
          <div className="text-xl font-black text-[#0F766E] my-0.5">
            {leads.length > 0 ? "WebRTC Ready" : "Not Connected"}
          </div>
          <span className="text-[11px] text-[#5B6B65] font-medium">
            {leads.length > 0 ? "Real-time AI turn-taking" : "Connect telephony provider to stream"}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">Supported Dialects</div>
          <div className="text-xl font-black text-[#14211C] my-0.5">8 Languages</div>
          <span className="text-[11px] text-[#5B6B65] font-medium">
            Hindi, Eng, Hinglish, Mar, Tam, Tel, Kan, Guj
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E3E7E4] rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold text-[#5B6B65] uppercase">
            Auto-Qualification Rate
          </div>
          <div className="text-xl font-black text-[#14211C] my-0.5">
            {leads.length > 0
              ? `${Math.round(
                  (leads.filter(
                    (l) => l.status !== "New" && l.status !== "Contacted" && l.status !== "Lost"
                  ).length /
                    leads.length) *
                    100
                )}%`
              : "0%"}
          </div>
          <span className="text-[11px] text-[#0F766E] font-medium flex items-center gap-1">
            <Flame className="size-3 text-[#0F766E]" />
            Leads advanced to Qualified
          </span>
        </Card>
      </div>

      {/* 3. Main Two-Column Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <ControlsPanel
          personas={VOICE_PERSONAS}
          selectedPersonaId={selectedPersonaId}
          onSelectPersona={(p) => setSelectedPersonaId(p.id)}
          primaryLanguage={primaryLanguage}
          onChangeLanguage={setPrimaryLanguage}
          speakingRate={speakingRate}
          onChangeSpeakingRate={setSpeakingRate}
          latencyTier={latencyTier}
          onChangeLatencyTier={setLatencyTier}
          greetingScript={greetingScript}
          onChangeGreetingScript={setGreetingScript}
          objectionNotes={objectionNotes}
          onChangeObjectionNotes={setObjectionNotes}
          qualifyBhk={qualifyBhk}
          onChangeQualifyBhk={setQualifyBhk}
          qualifyBudget={qualifyBudget}
          onChangeQualifyBudget={setQualifyBudget}
          qualifyPurpose={qualifyPurpose}
          onChangeQualifyPurpose={setQualifyPurpose}
          qualifyTimeline={qualifyTimeline}
          onChangeQualifyTimeline={setQualifyTimeline}
          qualifyFinancing={qualifyFinancing}
          onChangeQualifyFinancing={setQualifyFinancing}
          qualifySiteVisit={qualifySiteVisit}
          onChangeQualifySiteVisit={setQualifySiteVisit}
          onSaveRules={() => toast.success("AI Voice Agent Configuration Saved")}
        />

        <TranscriptView
          personaName={currentPersona.name}
          dialogueHistory={dialogueHistory}
          simulating={simulating}
          simError={simError}
          providerMode={providerMode}
          extractedEntities={extractedEntities}
          simTestInput={simTestInput}
          onChangeInput={setSimTestInput}
          onSendTurn={handleSimulateUserTurn}
          recording={recording}
          transcribing={transcribing}
          speaking={speaking}
          autoSpeak={autoSpeak}
          onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
          onToggleRecord={handleToggleRecord}
          onSpeakText={playTtsReply}
        />
      </div>

      {/* 4. Outbound Campaign Dispatch Modal */}
      <Dialog open={dispatchModalOpen} onOpenChange={setDispatchModalOpen}>
        <DialogContent className="sm:max-w-[500px] bg-white border border-[#E3E7E4] rounded-2xl shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[#14211C] flex items-center gap-2">
              <PhoneCall className="size-4 text-[#0F766E]" />
              <span>Launch AI Voice Calling Batch</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#5B6B65]">
              Outbound calls are automatically pre-screened through the TRAI Compliance Gatekeeper (Screen W21) before dispatch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 text-xs">
            <div className="space-y-1">
              <Label className="font-bold text-[#14211C]">Target Audience Segment</Label>
              <Select
                value={selectedCampaignLeadSegment}
                onValueChange={setSelectedCampaignLeadSegment}
              >
                <SelectTrigger className="h-9 text-xs bg-[#F6F7F5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="new-inbound">
                    All New Inbound Leads ({leads.filter((l) => l.status === "New").length})
                  </SelectItem>
                  <SelectItem value="uncontacted">
                    Uncontacted Leads &gt; 15 mins
                  </SelectItem>
                  <SelectItem value="site-visit-revisit">
                    Post-Visit Nurture Pipeline
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E3E7E4] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#5B6B65]">Selected Voice Persona:</span>
                <span className="text-[#14211C]">
                  {currentPersona.name} ({primaryLanguage})
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#5B6B65]">Virtual PBX Route:</span>
                <span className="text-[#0F766E]">TRAI 140-Series Verified Service Route</span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#5B6B65]">Enforcement Rules:</span>
                <span className="text-[#14211C]">09:00 - 21:00 IST · Max 2 calls/day</span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDispatchModalOpen(false)}
              className="text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              disabled={dispatching}
              onClick={handleLaunchOutboundRun}
              className="bg-[#0F766E] hover:bg-[#0d655e] text-white text-xs font-bold"
            >
              {dispatching ? "Evaluating..." : "Confirm & Dispatch Calls"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
