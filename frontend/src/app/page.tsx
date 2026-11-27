"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Volume2,
  RotateCcw,
  Radio,
  Navigation,
  Clock,
  PhoneCall,
  PhoneOff,
  MapPin,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  Bike,
  Banknote,
  PlusCircle,
} from "lucide-react";

type Order = {
  order_id: string;
  platform: string;
  society: string;
  gate: string;
  gate_landmark: string;
  gate_directions: string;
  tower_flat: string;
  raw_customer_note: string;
  extracted_note: string;
  gate_code: string;
  payment_type: string;
  amount: number;
  customer_cash_tendered: number;
  change_due: number;
  phone_masked: string;
  eta_seconds: number;
  next_pickup_meters: number;
};

type AuditEntry = {
  timestamp: string;
  order_id: string;
  raw_transcript: string;
  normalized_text: string;
  detected_intent: string;
  confidence: number;
  snr_db: number;
  fallback_mode: string;
  incentive_safe: boolean;
  spoken_reply: string;
};

type VoiceResponse = {
  order: Order;
  step: string;
  raw_transcript: string;
  normalized_text: string;
  detected_intent: string;
  confidence: number;
  snr_db: number;
  fallback_mode: string;
  play_double_beep: boolean;
  incentive_safe: boolean;
  spoken_reply: string;
  screen_mode: string;
  banner_text?: string | null;
  dispatch_message?: string | null;
  active_call_to?: string | null;
  pending_confirmation_text?: string | null;
  consecutive_failures: number;
  audit_log: AuditEntry[];
};

const DEFAULT_ORDERS: Order[] = [
  {
    order_id: "402",
    platform: "Zepto",
    society: "Greenview Society",
    gate: "Gate 2",
    gate_landmark: "Behind Shiv Mandir",
    gate_directions: "Main road se left, ATM ke baad service lane, phir Gate 2, two-wheelers allowed.",
    tower_flat: "Tower B, Flat 402",
    raw_customer_note: "pls dont press bell baby sleeping!! keep bags on brown shoe rack outside 402 near lift, gate 2 entry only",
    extracted_note: "Do not ring bell. Leave at shoe rack outside Flat 402.",
    gate_code: "4281",
    payment_type: "COD",
    amount: 340,
    customer_cash_tendered: 500,
    change_due: 160,
    phone_masked: "+91-98XXX-XX402",
    eta_seconds: 560,
    next_pickup_meters: 500,
  },
  {
    order_id: "718",
    platform: "Blinkit",
    society: "Palm Meadows Residency",
    gate: "Back Service Gate",
    gate_landmark: "Next to Apollo Pharmacy",
    gate_directions: "Chauraha se right, Apollo Pharmacy ke bilkul bagal wali gali, Back Service Gate.",
    tower_flat: "Block C, Flat 1104",
    raw_customer_note: "main gate guard blocks bikes after 8pm, come from pharmacy back gate, prepaid order hand to maid at door",
    extracted_note: "Use back service gate. Hand to house help at door.",
    gate_code: "9054",
    payment_type: "PREPAID",
    amount: 0,
    customer_cash_tendered: 0,
    change_due: 0,
    phone_masked: "+91-98XXX-XX718",
    eta_seconds: 490,
    next_pickup_meters: 350,
  },
  {
    order_id: "905",
    platform: "Swiggy",
    society: "Silver Oak Apartments",
    gate: "Gate 1",
    gate_landmark: "Opposite Petrol Pump",
    gate_directions: "Petrol pump ke saamne U-turn, pehla left, Gate 1 par helmet pass dikhao.",
    tower_flat: "Wing A, Flat 206",
    raw_customer_note: "extra spicy chutney packed? call once at gate, cash 520 exact change ready with security desk",
    extracted_note: "Collect 520 cash at security desk. Call once at gate.",
    gate_code: "3176",
    payment_type: "COD",
    amount: 520,
    customer_cash_tendered: 2000,
    change_due: 1480,
    phone_masked: "+91-98XXX-XX905",
    eta_seconds: 585,
    next_pickup_meters: 620,
  },
];

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function playDoubleBeep() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    [0, 0.18].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime + offset);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.11);
    });
  } catch {
    // ignore audio block
  }
}

function speakText(text: string, onSpeakChange?: (speaking: boolean) => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const indianVoice = voices.find((v) => v.lang.includes("en-IN") || v.lang.includes("hi-IN"));
  if (indianVoice) utter.voice = indianVoice;
  utter.lang = indianVoice ? indianVoice.lang : "en-IN";
  utter.rate = 0.98;
  utter.onstart = () => onSpeakChange?.(true);
  utter.onend = () => onSpeakChange?.(false);
  utter.onerror = () => onSpeakChange?.(false);
  window.speechSynthesis.speak(utter);
}

export default function RiderPulseApp() {
  const [orders, setOrders] = useState<Order[]>(DEFAULT_ORDERS);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("905");
  const [secondsLeft, setSecondsLeft] = useState<number>(585);
  const [listening, setListening] = useState<boolean>(false);
  const [speaking, setSpeaking] = useState<boolean>(false);
  const [manualInput, setManualInput] = useState<string>("");
  const [voiceState, setVoiceState] = useState<VoiceResponse | null>(null);
  const [activeCallTarget, setActiveCallTarget] = useState<string | null>(null);
  const [callSeconds, setCallSeconds] = useState<number>(0);
  const [shiftCash, setShiftCash] = useState<number>(1680);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [backendOnline, setBackendOnline] = useState<boolean>(true);
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(true);
  const [showSimulatorDrawer, setShowSimulatorDrawer] = useState<boolean>(true);

  // Custom Order Builder state
  const [customSociety, setCustomSociety] = useState<string>("Prestige Lakeside");
  const [customGate, setCustomGate] = useState<string>("Gate 3");
  const [customCode, setCustomCode] = useState<string>("6419");
  const [customAmount, setCustomAmount] = useState<number>(460);
  const [customTendered, setCustomTendered] = useState<number>(500);
  const [customNote, setCustomNote] = useState<string>("Call at Gate 3, leave with guard.");

  const recognitionRef = useRef<unknown>(null);

  const activeOrder = orders.find((o) => o.order_id === selectedOrderId) || orders[0];
  const cashLimitExceeded = shiftCash >= 2000;

  useEffect(() => {
    fetch(`${API_BASE}/api/orders`)
      .then((r) => r.json())
      .then((d) => {
        if (d.orders?.length) setOrders(d.orders);
        setBackendOnline(true);
      })
      .catch(() => setBackendOnline(false));
  }, []);

  useEffect(() => {
    setSecondsLeft(activeOrder.eta_seconds);
  }, [activeOrder.order_id, activeOrder.eta_seconds]);

  useEffect(() => {
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!activeCallTarget) {
      setCallSeconds(0);
      return;
    }
    const t = setInterval(() => setCallSeconds((c) => c + 1), 1000);
    return () => clearInterval(t);
  }, [activeCallTarget]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  async function sendVoice(
    transcript: string,
    confidence = 0.94,
    snr_db = 22.0,
    is_tap_override?: "CONFIRM" | "RETRY"
  ) {
    try {
      const res = await fetch(`${API_BASE}/api/voice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: selectedOrderId,
          transcript,
          confidence,
          snr_db,
          is_tap_override: is_tap_override || null,
        }),
      });
      if (!res.ok) throw new Error("API error");
      const data: VoiceResponse = await res.json();
      setBackendOnline(true);
      setVoiceState(data);

      if (data.active_call_to) {
        setActiveCallTarget(data.active_call_to);
      }
      if (data.screen_mode === "DELIVERED" && !completedIds.includes(activeOrder.order_id)) {
        setCompletedIds((prev) => [...prev, activeOrder.order_id]);
        if (activeOrder.payment_type === "COD") {
          setShiftCash((c) => c + activeOrder.amount);
        }
      }
      if (data.play_double_beep) playDoubleBeep();
      if (ttsEnabled && data.spoken_reply) speakText(data.spoken_reply, setSpeaking);
    } catch {
      setBackendOnline(false);
    }
  }

  async function handleCreateCustomOrder(e: React.FormEvent) {
    e.preventDefault();
    const newId = String(Math.floor(100 + Math.random() * 899));
    const change = Math.max(0, customTendered - customAmount);
    const fallbackOrder: Order = {
      order_id: newId,
      platform: "Zepto",
      society: customSociety.trim() || "Custom Residency",
      gate: customGate.trim() || "Gate 1",
      gate_landmark: "Near Main Chowk",
      gate_directions: `Main road se left, seedha ${customGate.trim() || "Gate 1"} par aao.`,
      tower_flat: "Tower A, Flat 304",
      raw_customer_note: customNote,
      extracted_note: customNote,
      gate_code: customCode.trim() || "5512",
      payment_type: customAmount > 0 ? "COD" : "PREPAID",
      amount: customAmount,
      customer_cash_tendered: customTendered,
      change_due: change,
      phone_masked: `+91-98XXX-XX${newId}`,
      eta_seconds: 600,
      next_pickup_meters: 420,
    };

    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fallbackOrder),
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders);
        setSelectedOrderId(data.order.order_id);
        setVoiceState(null);
        setActiveCallTarget(null);
        return;
      }
    } catch {
      // fallback to local state
    }
    setOrders((prev) => [...prev, fallbackOrder]);
    setSelectedOrderId(newId);
    setVoiceState(null);
    setActiveCallTarget(null);
  }

  function startHelmetMic() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => unknown;
          webkitSpeechRecognition?: new () => unknown;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      alert("Web Speech API requires Chrome/Edge. You can also tap any quick action chip below.");
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onstart: () => void;
      onend: () => void;
      onerror: () => void;
      onresult: (e: { results: { 0: { 0: { transcript: string; confidence: number } } } }) => void;
      start: () => void;
    };
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event) => {
      const t = event.results[0][0].transcript;
      const conf = event.results[0][0].confidence || 0.9;
      sendVoice(t, conf, 22.0);
    };
    recognitionRef.current = rec;
    rec.start();
  }

  async function resetDemo() {
    await fetch(`${API_BASE}/api/reset`, { method: "POST" }).catch(() => {});
    setVoiceState(null);
    setActiveCallTarget(null);
    setCompletedIds([]);
    setShiftCash(1680);
    setSecondsLeft(activeOrder.eta_seconds);
  }

  const screenMode = voiceState?.screen_mode || "CARD";
  const fallbackMode = voiceState?.fallback_mode || "NONE";

  const currentStageIndex =
    screenMode === "DELIVERED"
      ? 3
      : screenMode === "GATE_PASS" || activeCallTarget
      ? 2
      : screenMode === "GATE_GUIDANCE" || screenMode === "EXCEPTION"
      ? 1
      : 0;

  const stages = ["1. Route", "2. Gate", "3. Doorstep", "4. Done"];

  return (
    <main className="min-h-screen bg-[#e9e4d8] text-[#1c1917] p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        {/* Clean Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-[#fffdf9] border border-[#e2dac8] rounded-3xl px-5 py-3.5 mb-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#facc15] flex items-center justify-center text-[#1c1917] shadow-inner">
              <Bike className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight text-[#1c1917]">RiderPulse</h1>
                <span className="px-2 py-0.5 rounded-full bg-[#fef9c3] text-[#854d0e] text-[10px] font-extrabold uppercase">
                  Helmet Co-Pilot
                </span>
              </div>
              <p className="text-xs text-[#78716c]">Hands-free Hinglish navigation, COD change guard &amp; stop calling</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold ${
                cashLimitExceeded
                  ? "bg-[#fef08a] border-[#eab308] text-[#1c1917]"
                  : "bg-[#faf7f0] border-[#e5dec9] text-[#1c1917]"
              }`}
            >
              <Wallet className="w-3.5 h-3.5 text-[#ca8a04]" />
              <span>Shift COD: ₹{shiftCash} / ₹2,000</span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fef08a] text-[#1c1917] text-xs font-extrabold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Incentive Protected</span>
            </div>

            <button
              onClick={() => setTtsEnabled(!ttsEnabled)}
              className="px-3 py-1.5 rounded-full bg-[#faf7f0] hover:bg-[#f5f0e6] border border-[#e5dec9] text-xs font-semibold flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{ttsEnabled ? "Voice On" : "Muted"}</span>
            </button>

            <button
              onClick={() => setShowSimulatorDrawer(!showSimulatorDrawer)}
              className={`px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 ${
                showSimulatorDrawer
                  ? "bg-[#1c1917] text-white border-[#1c1917]"
                  : "bg-[#faf7f0] text-[#1c1917] border-[#e5dec9]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showSimulatorDrawer ? "Hide Test Lab" : "Show Test Lab"}</span>
            </button>

            <button
              onClick={resetDemo}
              className="p-2 rounded-full bg-[#faf7f0] hover:bg-[#f5f0e6] border border-[#e5dec9] text-[#57534e]"
              title="Reset Demo"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Active Delivery Queue Selector */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <span className="text-xs font-bold uppercase tracking-wider text-[#78716c] mr-1">Active Queue:</span>
          {orders.map((o) => {
            const active = selectedOrderId === o.order_id;
            const isDone = completedIds.includes(o.order_id);
            return (
              <button
                key={o.order_id}
                onClick={() => {
                  setSelectedOrderId(o.order_id);
                  setVoiceState(null);
                  setActiveCallTarget(null);
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-2 ${
                  active
                    ? "bg-[#1c1917] text-[#facc15] shadow-sm"
                    : "bg-[#fffdf9] text-[#44403c] border border-[#e2dac8] hover:border-[#1c1917]/30"
                }`}
              >
                <span>
                  {o.platform} #{o.order_id}
                </span>
                <span className="opacity-75">· {o.payment_type === "COD" ? `₹${o.amount}` : "Prepaid"}</span>
                {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e]" />}
              </button>
            );
          })}
          <span className="ml-auto text-[11px] font-semibold text-[#78716c]">
            {backendOnline ? "● Engine Ready" : "○ Offline"}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT / CENTER: Interactive Rider Phone App */}
          <section className={`${showSimulatorDrawer ? "lg:col-span-5" : "lg:col-span-12"} flex justify-center`}>
            <div className="w-full max-w-[400px] rounded-[44px] bg-[#1c1917] p-3 shadow-2xl">
              <div className="rounded-[36px] bg-[#fffdf9] overflow-hidden flex flex-col justify-between min-h-[680px]">
                <div>
                  <div className="bg-[#faf7f0] px-5 pt-4 pb-3 border-b border-[#ece5d5]">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fef08a] text-[#1c1917] text-xs font-black">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatTimer(secondsLeft)}</span>
                      </div>
                      <span className="text-xs font-extrabold text-[#57534e]">
                        {activeOrder.platform} · #{activeOrder.order_id}
                      </span>
                    </div>

                    {/* 4-Stage Visual Delivery Progress Bar */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {stages.map((label, idx) => {
                        const active = idx <= currentStageIndex;
                        return (
                          <div key={label} className="flex flex-col gap-1">
                            <div
                              className={`h-1.5 rounded-full transition-all ${
                                active ? "bg-[#facc15]" : "bg-[#e7e2d5]"
                              }`}
                            />
                            <span
                              className={`text-[10px] font-bold text-center ${
                                active ? "text-[#1c1917]" : "text-[#a8a29e]"
                              }`}
                            >
                              {label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive Visual Map Strip */}
                  {screenMode !== "GATE_PASS" && screenMode !== "DELIVERED" && (
                    <div className="relative h-24 bg-[#f3efe4] border-b border-[#e7dfd0] px-5 py-2.5 flex flex-col justify-between overflow-hidden">
                      <svg className="absolute inset-0 w-full h-full opacity-45" viewBox="0 0 400 120" fill="none">
                        <path d="M-10 95 Q 110 85, 190 55 T 390 25" stroke="#d6cfc0" strokeWidth="14" strokeLinecap="round" />
                        <path
                          d="M-10 95 Q 110 85, 190 55 T 390 25"
                          stroke="#facc15"
                          strokeWidth="4"
                          strokeDasharray="8 6"
                          strokeLinecap="round"
                        />
                        <circle cx="65" cy="83" r="6" fill="#1c1917" />
                        <circle cx="330" cy="33" r="8" fill="#ca8a04" />
                      </svg>
                      <div className="relative z-10 flex items-center justify-between">
                        <span className="px-2.5 py-0.5 rounded-full bg-white/95 text-[11px] font-extrabold text-[#1c1917] shadow-sm flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#ca8a04]" /> 350m to {activeOrder.gate}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#1c1917] text-[#facc15] text-[10px] font-bold">
                          {activeOrder.gate_landmark}
                        </span>
                      </div>
                      <p className="relative z-10 text-[11px] font-bold text-[#44403c] truncate bg-white/85 px-2.5 py-0.5 rounded-xl w-fit">
                        {activeOrder.gate_directions}
                      </p>
                    </div>
                  )}

                  {/* Main Dynamic Screen Content */}
                  <div className="p-5 space-y-3">
                    {cashLimitExceeded && (
                      <div className="p-2.5 rounded-2xl bg-[#1c1917] text-[#facc15] text-[11px] font-bold flex items-center justify-between gap-2">
                        <span>Cash Limit Alert: ₹{shiftCash} in bag — deposit at dark store next</span>
                      </div>
                    )}

                    {voiceState?.banner_text && (
                      <div className="p-3 rounded-2xl bg-[#fef9c3] border border-[#facc15] text-[#1c1917] text-xs font-bold flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#ca8a04]" />
                        <span>{voiceState.banner_text}</span>
                      </div>
                    )}

                    {/* Active Stop Call Card */}
                    {activeCallTarget && (
                      <div className="p-3 rounded-2xl bg-[#1c1917] text-white flex items-center justify-between gap-2 shadow-md">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#facc15] text-[#1c1917] flex items-center justify-center animate-pulse">
                            <PhoneCall className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#facc15]">
                              Helmet Call · {formatTimer(callSeconds)}
                            </p>
                            <p className="text-xs font-extrabold">{activeCallTarget}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`tel:${activeCallTarget.replace(/[^+\d]/g, "")}`}
                            className="px-2.5 py-1 rounded-full bg-[#facc15] text-[#1c1917] text-[11px] font-black"
                          >
                            Dialer
                          </a>
                          <button
                            onClick={() => setActiveCallTarget(null)}
                            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white"
                            title="End Call"
                          >
                            <PhoneOff className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {screenMode === "GATE_PASS" ? (
                      <div className="rounded-3xl bg-[#fefce8] border-2 border-[#facc15] p-6 text-center">
                        <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#a16207]">
                          Show Guard · Digital Gate Pass
                        </p>
                        <div className="text-5xl font-mono font-black tracking-[0.22em] text-[#1c1917] my-4">
                          {activeOrder.gate_code}
                        </div>
                        <p className="text-base font-black text-[#1c1917]">{activeOrder.tower_flat}</p>
                        <p className="text-xs font-medium text-[#57534e] mt-0.5">
                          {activeOrder.society} · {activeOrder.gate}
                        </p>
                      </div>
                    ) : screenMode === "DELIVERED" ? (
                      <div className="rounded-3xl bg-[#fefce8] border-2 border-[#facc15] p-6 text-center">
                        <CheckCircle2 className="w-12 h-12 text-[#16a34a] mx-auto mb-2" />
                        <h2 className="text-xl font-black text-[#1c1917]">Stop Completed</h2>
                        <p className="text-xs font-bold text-[#44403c] mt-1">
                          {activeOrder.payment_type === "COD"
                            ? `₹${activeOrder.amount} Cash Verified · Change Given: ₹${activeOrder.change_due}`
                            : "Prepaid Handoff Confirmed"}
                        </p>
                        <p className="text-[11px] text-[#78716c] mt-2">
                          Next pickup {activeOrder.next_pickup_meters}m away
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-3xl bg-[#faf7f0] border border-[#ece5d5] p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-bold text-[#78716c]">{activeOrder.tower_flat}</p>
                            <h2 className="text-lg font-black text-[#1c1917] leading-snug">{activeOrder.society}</h2>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-[#facc15] text-[#1c1917] text-xs font-black shrink-0">
                            {activeOrder.payment_type === "COD" ? `COD ₹${activeOrder.amount}` : "PREPAID"}
                          </span>
                        </div>

                        {/* COD Exact Change Helper Strip */}
                        {activeOrder.payment_type === "COD" && activeOrder.change_due > 0 && (
                          <div className="mt-3 p-2.5 rounded-2xl bg-[#fef9c3] border border-[#fde047] flex items-center justify-between text-xs">
                            <span className="font-bold text-[#854d0e] flex items-center gap-1.5">
                              <Banknote className="w-4 h-4 text-[#ca8a04]" />
                              Note ₹{activeOrder.customer_cash_tendered}
                            </span>
                            <span className="font-black text-[#1c1917]">
                              Return ₹{activeOrder.change_due} Change
                            </span>
                          </div>
                        )}

                        {screenMode === "EXCEPTION" && voiceState?.dispatch_message && (
                          <div className="mt-3 p-2.5 rounded-2xl bg-[#fef9c3] border border-[#facc15] text-xs font-semibold text-[#1c1917]">
                            {voiceState.dispatch_message}
                          </div>
                        )}

                        <div className="mt-3 pt-3 border-t border-[#e7dfd0]">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#a16207]">
                            AI Drop-Off Summary
                          </p>
                          <p className="text-sm font-bold text-[#1c1917] mt-0.5">{activeOrder.extracted_note}</p>
                        </div>
                      </div>
                    )}

                    {/* Glove-Safe 2-Strike Buttons */}
                    {fallbackMode === "TWO_STRIKE_BUTTONS" && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          onClick={() => sendVoice("confirm", 1.0, 22.0, "CONFIRM")}
                          className="py-3.5 rounded-2xl bg-[#facc15] hover:bg-[#eab308] text-[#1c1917] text-sm font-black"
                        >
                          Yes, Confirm
                        </button>
                        <button
                          onClick={() => sendVoice("retry", 1.0, 22.0, "RETRY")}
                          className="py-3.5 rounded-2xl bg-[#f5f2ea] hover:bg-[#e7e2d5] text-[#1c1917] text-sm font-extrabold"
                        >
                          No, Retry
                        </button>
                      </div>
                    )}

                    {/* Co-Pilot Spoken Bubble */}
                    {voiceState?.spoken_reply && (
                      <div className="p-3 rounded-2xl bg-[#f5f2ea] border border-[#e7dfd0]">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#854d0e] flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> Co-Pilot Audio
                          </span>
                          {speaking && <span className="text-[10px] font-bold text-[#ca8a04]">Speaking...</span>}
                        </div>
                        <p className="text-xs font-semibold text-[#1c1917] leading-relaxed">
                          &ldquo;{voiceState.spoken_reply}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Thumb-Zone Quick Chips + Voice Mic */}
                <div className="p-5 pt-2 bg-[#fffdf9] space-y-2.5">
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    <button
                      onClick={() => sendVoice("Pulse, order brief bata", 0.96, 22.0)}
                      className="px-3 py-1.5 rounded-full bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#e5dec9] text-[11px] font-bold whitespace-nowrap"
                    >
                      Brief Me
                    </button>
                    <button
                      onClick={() => sendVoice("Guard ko dikha", 0.96, 22.0)}
                      className="px-3 py-1.5 rounded-full bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#e5dec9] text-[11px] font-bold whitespace-nowrap"
                    >
                      Gate Pass
                    </button>
                    <button
                      onClick={() => sendVoice("Customer ko call lagao", 0.96, 22.0)}
                      className="px-3 py-1.5 rounded-full bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#e5dec9] text-[11px] font-bold whitespace-nowrap"
                    >
                      Call Customer
                    </button>
                    <button
                      onClick={() =>
                        sendVoice(
                          activeOrder.payment_type === "COD"
                            ? `Order de diya ${activeOrder.amount} kash le liya`
                            : "Prepaid order delivered",
                          0.96,
                          22.0
                        )
                      }
                      className="px-3 py-1.5 rounded-full bg-[#fef9c3] hover:bg-[#fef08a] border border-[#fde047] text-[11px] font-extrabold whitespace-nowrap"
                    >
                      Complete Stop
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!manualInput.trim()) return;
                      sendVoice(manualInput.trim(), 0.93, 22.0);
                      setManualInput("");
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Speak or type Hinglish..."
                      className="flex-1 px-3.5 py-2.5 rounded-2xl bg-[#f5f2ea] text-xs text-[#1c1917] placeholder:text-[#78716c] focus:outline-none focus:ring-2 focus:ring-[#facc15]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2.5 rounded-2xl bg-[#f5f2ea] hover:bg-[#eae4d5] text-xs font-bold text-[#1c1917] flex items-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </form>

                  <button
                    onClick={startHelmetMic}
                    className={`w-full py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition shadow-sm ${
                      listening
                        ? "bg-[#1c1917] text-[#facc15]"
                        : "bg-[#facc15] hover:bg-[#eab308] text-[#1c1917]"
                    }`}
                  >
                    {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{listening ? "Listening to Helmet Mic..." : "Tap to Speak (Hinglish)"}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT: Test Lab + Custom Order Scenario Builder */}
          {showSimulatorDrawer && (
            <aside className="lg:col-span-7 flex flex-col gap-4">
              {/* Custom Order / Scenario Builder */}
              <form
                onSubmit={handleCreateCustomOrder}
                className="p-5 rounded-3xl bg-[#fffdf9] border border-[#e5dec9] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#78716c] flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-[#d97706]" /> Create Custom Stop Scenario
                  </h3>
                  <span className="text-[11px] font-bold text-[#854d0e]">Auto-calculates COD change</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    value={customSociety}
                    onChange={(e) => setCustomSociety(e.target.value)}
                    placeholder="Society name"
                    className="px-3 py-2 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs font-semibold"
                  />
                  <input
                    value={customGate}
                    onChange={(e) => setCustomGate(e.target.value)}
                    placeholder="Gate (e.g. Gate 3)"
                    className="px-3 py-2 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs font-semibold"
                  />
                  <input
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    placeholder="4-digit Gate Code"
                    maxLength={4}
                    className="px-3 py-2 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs font-mono font-bold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs">
                    <span className="text-[#78716c] font-bold">Bill ₹</span>
                    <input
                      type="number"
                      value={customAmount}
                      onChange={(e) => setCustomAmount(Number(e.target.value))}
                      className="w-full bg-transparent font-bold focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs">
                    <span className="text-[#78716c] font-bold">Note ₹</span>
                    <input
                      type="number"
                      value={customTendered}
                      onChange={(e) => setCustomTendered(Number(e.target.value))}
                      className="w-full bg-transparent font-bold focus:outline-none"
                    />
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#fef9c3] border border-[#fde047] text-xs font-extrabold flex items-center justify-between">
                    <span>Change Due:</span>
                    <span>₹{Math.max(0, customTendered - customAmount)}</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Customer drop instruction..."
                    className="flex-1 px-3 py-2 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1c1917] hover:bg-[#292524] text-[#facc15] text-xs font-extrabold whitespace-nowrap"
                  >
                    + Add &amp; Load Stop
                  </button>
                </div>
              </form>

              {/* 5-Step Journey */}
              <div className="p-5 rounded-3xl bg-[#fffdf9] border border-[#e5dec9]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#78716c]">
                    End-to-End Rider Journey (Click in Order)
                  </h3>
                  <span className="text-[11px] font-semibold text-[#a16207]">Watches the phone stepper advance →</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    onClick={() => sendVoice("Pulse, order brief bata", 0.95, 22.0)}
                    className="text-left p-3 rounded-2xl bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-xs transition"
                  >
                    <span className="font-extrabold text-[#1c1917] block">Step 1 · Hear Order &amp; Change Due</span>
                    <span className="text-[#57534e]">&ldquo;Pulse, order brief bata&rdquo;</span>
                  </button>
                  <button
                    onClick={() => sendVoice("Gate 2 kahan se hai?", 0.92, 22.0)}
                    className="text-left p-3 rounded-2xl bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-xs transition"
                  >
                    <span className="font-extrabold text-[#1c1917] block">Step 2 · Find Unmapped Gate</span>
                    <span className="text-[#57534e]">&ldquo;Gate 2 kahan se hai?&rdquo;</span>
                  </button>
                  <button
                    onClick={() => sendVoice("Guard ko dikha", 0.96, 22.0)}
                    className="text-left p-3 rounded-2xl bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-xs transition"
                  >
                    <span className="font-extrabold text-[#1c1917] block">Step 3 · Flash Security Gate Pass</span>
                    <span className="text-[#57534e]">&ldquo;Guard ko dikha&rdquo;</span>
                  </button>
                  <button
                    onClick={() => sendVoice("Customer ko call lagao", 0.95, 22.0)}
                    className="text-left p-3 rounded-2xl bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-xs transition"
                  >
                    <span className="font-extrabold text-[#1c1917] block">Step 4 · Call Customer Hands-Free</span>
                    <span className="text-[#57534e]">&ldquo;Customer ko call lagao&rdquo;</span>
                  </button>
                  <button
                    onClick={() => sendVoice("Railway crossing band hai", 0.9, 22.0)}
                    className="text-left p-3 rounded-2xl bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-xs transition"
                  >
                    <span className="font-extrabold text-[#1c1917] block">Exception · Freeze Timer on Blockage</span>
                    <span className="text-[#57534e]">&ldquo;Railway crossing band hai&rdquo;</span>
                  </button>
                  <button
                    onClick={() =>
                      sendVoice(
                        activeOrder.payment_type === "COD"
                          ? `Order de diya ${activeOrder.amount} kash le liya`
                          : "Prepaid order delivered",
                        0.94,
                        22.0
                      )
                    }
                    className="text-left p-3 rounded-2xl bg-[#fef9c3] hover:bg-[#fef08a] border border-[#fde047] text-xs transition"
                  >
                    <span className="font-extrabold text-[#1c1917] block">Step 5 · Verify COD &amp; Close Order</span>
                    <span className="text-[#44403c]">
                      &ldquo;{activeOrder.payment_type === "COD" ? `Order de diya ${activeOrder.amount} kash le liya` : "Prepaid order delivered"}&rdquo;
                    </span>
                  </button>
                </div>
              </div>

              {/* Decision Engine Trace */}
              <div className="p-5 rounded-3xl bg-[#fffdf9] border border-[#e5dec9]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#78716c] flex items-center gap-1.5">
                    <Radio className="w-4 h-4 text-[#d97706]" /> Decision Engine Trace &amp; Noise Simulators
                  </h3>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => sendVoice("uhh gate pass", 0.61, 6.2)}
                      className="px-2.5 py-1 rounded-full bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-[10px] font-bold"
                    >
                      Test Rain Noise
                    </button>
                    <button
                      onClick={() => sendVoice("Order de diya 430 cash", 0.63, 19.0)}
                      className="px-2.5 py-1 rounded-full bg-[#faf7f0] hover:bg-[#fef9c3] border border-[#ece5d5] text-[10px] font-bold"
                    >
                      Test Cash Mishear
                    </button>
                  </div>
                </div>

                {voiceState ? (
                  <div className="mb-3 p-3 rounded-2xl bg-[#faf7f0] border border-[#ece5d5] text-xs font-mono space-y-1">
                    <div>
                      <span className="text-[#78716c]">HEARD:</span> &ldquo;{voiceState.raw_transcript}&rdquo;
                    </div>
                    <div>
                      <span className="text-[#78716c]">NORMALIZED:</span> &ldquo;{voiceState.normalized_text}&rdquo;
                    </div>
                    <div>
                      <span className="text-[#78716c]">ACTION:</span>{" "}
                      <span className="font-bold text-[#1c1917]">{voiceState.detected_intent}</span> ·{" "}
                      <span className="text-[#b45309]">{voiceState.fallback_mode}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#78716c] mb-2">
                    Add a custom stop above or click any step to watch the phone stepper and COD wallet update.
                  </p>
                )}

                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {(voiceState?.audit_log || []).map((entry, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-[#faf7f0] border border-[#ece5d5] text-xs">
                      <div className="flex justify-between text-[#78716c] font-mono">
                        <span>{entry.timestamp}</span>
                        <span>
                          {entry.detected_intent} ({Math.round(entry.confidence * 100)}%)
                        </span>
                      </div>
                      <p className="text-[#1c1917] font-medium mt-0.5 truncate">&ldquo;{entry.raw_transcript}&rdquo;</p>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </main>
  );
}
