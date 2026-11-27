import re
from typing import Dict, List, Optional, Tuple
from .models import (
    AuditEntry,
    FallbackMode,
    Order,
    OrderStep,
    VoiceRequest,
    VoiceResponse,
    utc_now_iso,
)
from .orders import MOCK_ORDERS

PHONETIC_MAP = {
    "phlat": "flat",
    "flaat": "flat",
    "geyt": "gate",
    "get": "gate",
    "kash": "cash",
    "kaish": "cash",
    "delivri": "delivered",
    "dilevari": "delivered",
    "diliver": "delivered",
    "gaurd": "guard",
    "gard": "guard",
    "krossing": "crossing",
    "relway": "railway",
    "paani": "pani",
    "breeef": "brief",
    "brif": "brief",
    "haan": "haan",
    "han": "haan",
    "ha": "haan",
    "yes": "haan",
    "nahi": "nahi",
    "nahin": "nahi",
    "no": "nahi",
}

HINDI_DIGITS = {
    "ek": "1",
    "do": "2",
    "teen": "3",
    "chaar": "4",
    "char": "4",
    "paanch": "5",
    "panch": "5",
    "chhe": "6",
    "saat": "7",
    "aath": "8",
    "nau": "9",
    "shunya": "0",
}

CONFIDENCE_THRESHOLD = 0.75
SNR_NOISE_THRESHOLD_DB = 10.0


class RiderPulseEngine:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.step_by_order: Dict[str, OrderStep] = {
            oid: OrderStep.BRIEF for oid in MOCK_ORDERS
        }
        self.noise_mode: bool = False
        self.consecutive_failures: int = 0
        self.pending_action: Optional[Tuple[str, str, Optional[int]]] = None
        self.audit_log: List[AuditEntry] = []

    def normalize(self, text: str) -> str:
        cleaned = re.sub(r"[^\w\s]", " ", text.lower()).strip()
        tokens = cleaned.split()
        out = []
        for tok in tokens:
            if tok in PHONETIC_MAP:
                out.append(PHONETIC_MAP[tok])
            elif tok in HINDI_DIGITS:
                out.append(HINDI_DIGITS[tok])
            else:
                out.append(tok)
        return " ".join(out)

    def extract_amount(self, normalized: str) -> Optional[int]:
        match = re.search(r"\b(\d{2,4})\b", normalized)
        return int(match.group(1)) if match else None

    def detect_intent(self, normalized: str) -> Tuple[str, Optional[str]]:
        if self.noise_mode:
            if "gate" in normalized:
                return ("GATE_PASS", None)
            if "delay" in normalized:
                return ("EXCEPTION", "Traffic/Rain Delay")
            if "done" in normalized:
                return ("DELIVERED", None)

        if self.pending_action is not None:
            if any(w in normalized.split() for w in ["haan", "sahi", "confirm", "ok"]):
                return ("CONFIRM_YES", None)
            if any(w in normalized.split() for w in ["nahi", "galat", "retry", "cancel"]):
                return ("CONFIRM_NO", None)

        if any(k in normalized for k in ["call", "phone mila", "call lagau", "call kar", "ring"]):
            return ("CALL_CUSTOMER", None)

        if any(k in normalized for k in ["guard", "dikha", "gate pass", "gate code", "code bol", "otp"]):
            return ("GATE_PASS", None)

        if any(k in normalized for k in ["kahan", "rasta", "gate 2", "gate 1", "back gate", "address", "tower", "kidhar"]):
            return ("GATE_GUIDANCE", None)

        if any(k in normalized for k in ["railway", "crossing", "fatak", "phatak"]):
            return ("EXCEPTION", "Closed Railway Crossing")
        if any(k in normalized for k in ["pani", "water", "baaris", "barish", "flood", "jal"]):
            return ("EXCEPTION", "Waterlogged Lane")
        if any(k in normalized for k in ["pin", "galat", "wrong", "mismatch", "location"]):
            return ("EXCEPTION", "Pin-Drop Mismatch")
        if any(k in normalized for k in ["phone", "uth", "delay", "late", "band", "jam", "rok"]):
            return ("EXCEPTION", "Route / Customer Delay")

        if any(k in normalized for k in ["de diya", "delivered", "done", "complete", "rakh diya", "cash le", "prepaid"]):
            return ("DELIVERED", None)

        if any(k in normalized for k in ["brief", "order", "pulse", "bata", "agla", "note"]):
            return ("BRIEF", None)

        return ("UNKNOWN", None)

    def _log(self, order_id, raw, norm, intent, conf, snr, fb, safe, reply) -> None:
        self.audit_log.insert(
            0,
            AuditEntry(
                timestamp=utc_now_iso(),
                order_id=order_id,
                raw_transcript=raw,
                normalized_text=norm,
                detected_intent=intent,
                confidence=round(conf, 2),
                snr_db=round(snr, 1),
                fallback_mode=fb,
                incentive_safe=safe,
                spoken_reply=reply,
            ),
        )
        self.audit_log = self.audit_log[:30]

    def process(self, req: VoiceRequest) -> VoiceResponse:
        order: Order = MOCK_ORDERS.get(req.order_id, MOCK_ORDERS["402"])
        normalized = self.normalize(req.transcript)

        if req.is_tap_override in ("CONFIRM", "RETRY"):
            if req.is_tap_override == "CONFIRM" and self.pending_action:
                intent, subtype, spoken_amt = self.pending_action
                self.pending_action = None
                self.consecutive_failures = 0
                return self._execute_intent(order, req, normalized, intent, subtype, spoken_amt)
            self.pending_action = None
            self.consecutive_failures = 0
            reply = "Theek hai, dobara bolo: Gate, Delay, ya Done."
            self._log(order.order_id, "[TAP: RETRY]", normalized, "RETRY", 1.0, req.snr_db, FallbackMode.NONE, True, reply)
            return VoiceResponse(
                order=order,
                step=self.step_by_order[order.order_id],
                raw_transcript="[TAP: RETRY]",
                normalized_text=normalized,
                detected_intent="RETRY",
                confidence=1.0,
                snr_db=req.snr_db,
                fallback_mode=FallbackMode.NONE,
                spoken_reply=reply,
                screen_mode="CARD",
                audit_log=self.audit_log,
            )

        if req.snr_db < SNR_NOISE_THRESHOLD_DB:
            self.noise_mode = True
            reply = "Shoor zyada hai, sirf ek word bolo: Gate, Delay, ya Done."
            self._log(order.order_id, req.transcript, normalized, "NOISE_BLOCKED", req.confidence, req.snr_db, FallbackMode.NOISE_SINGLE_WORD, True, reply)
            return VoiceResponse(
                order=order,
                step=self.step_by_order[order.order_id],
                raw_transcript=req.transcript,
                normalized_text=normalized,
                detected_intent="NOISE_BLOCKED",
                confidence=req.confidence,
                snr_db=req.snr_db,
                fallback_mode=FallbackMode.NOISE_SINGLE_WORD,
                play_double_beep=True,
                spoken_reply=reply,
                screen_mode="CARD",
                banner_text="HIGH NOISE DETECTED — SAY ONLY: GATE / DELAY / DONE",
                audit_log=self.audit_log,
            )

        intent, subtype = self.detect_intent(normalized)
        spoken_amount = self.extract_amount(normalized)

        if intent == "CONFIRM_YES" and self.pending_action:
            p_intent, p_sub, p_amt = self.pending_action
            self.pending_action = None
            self.consecutive_failures = 0
            return self._execute_intent(order, req, normalized, p_intent, p_sub, p_amt)

        if intent == "CONFIRM_NO" and self.pending_action:
            self.pending_action = None
            self.consecutive_failures += 1
            if self.consecutive_failures >= 2:
                reply = "Do baar mishear hua. Red light par screen ke bade Confirm ya Retry button dabao."
                fb = FallbackMode.TWO_STRIKE_BUTTONS
            else:
                reply = "Theek hai, cancel kar diya. Dobara saaf bolo."
                fb = FallbackMode.NONE
            self._log(order.order_id, req.transcript, normalized, "CONFIRM_NO", req.confidence, req.snr_db, fb, True, reply)
            return VoiceResponse(
                order=order,
                step=self.step_by_order[order.order_id],
                raw_transcript=req.transcript,
                normalized_text=normalized,
                detected_intent="CONFIRM_NO",
                confidence=req.confidence,
                snr_db=req.snr_db,
                fallback_mode=fb,
                spoken_reply=reply,
                screen_mode="CARD",
                consecutive_failures=self.consecutive_failures,
                audit_log=self.audit_log,
            )

        cash_mismatch = (
            intent == "DELIVERED"
            and order.payment_type == "COD"
            and spoken_amount is not None
            and spoken_amount != order.amount
        )

        if req.confidence < CONFIDENCE_THRESHOLD or cash_mismatch or intent == "UNKNOWN":
            self.consecutive_failures += 1
            target_intent = intent if intent != "UNKNOWN" else "DELIVERED"
            self.pending_action = (target_intent, subtype, spoken_amount or order.amount)

            if self.consecutive_failures >= 2:
                fb = FallbackMode.TWO_STRIKE_BUTTONS
                reply = (
                    f"Do baar clear nahi suna. Screen par bade Confirm ya Retry button se "
                    f"{spoken_amount or order.amount} rupees cash confirm karo."
                )
            else:
                fb = FallbackMode.BINARY_CONFIRM
                if target_intent == "DELIVERED" and order.payment_type == "COD":
                    amt_text = spoken_amount or order.amount
                    reply = f"Maine suna {amt_text} rupees cash. Sahi hai toh Haan bolo, warna Nahi."
                else:
                    reply = f"Maine suna '{req.transcript}'. Sahi hai toh Haan bolo, warna Nahi."

            self._log(order.order_id, req.transcript, normalized, f"VERIFY_{target_intent}", req.confidence, req.snr_db, fb, True, reply)
            return VoiceResponse(
                order=order,
                step=self.step_by_order[order.order_id],
                raw_transcript=req.transcript,
                normalized_text=normalized,
                detected_intent=f"VERIFY_{target_intent}",
                confidence=req.confidence,
                snr_db=req.snr_db,
                fallback_mode=fb,
                spoken_reply=reply,
                screen_mode="CARD",
                banner_text=f"LOW CONFIDENCE ({int(req.confidence * 100)}%) — CONFIRM BEFORE EXECUTING",
                pending_confirmation_text=reply,
                consecutive_failures=self.consecutive_failures,
                audit_log=self.audit_log,
            )

        self.consecutive_failures = 0
        self.noise_mode = False
        return self._execute_intent(order, req, normalized, intent, subtype, spoken_amount)

    def _execute_intent(self, order, req, normalized, intent, subtype, spoken_amount) -> VoiceResponse:
        if intent == "BRIEF":
            self.step_by_order[order.order_id] = OrderStep.BRIEF
            pay_phrase = f"{order.amount} rupees cash" if order.payment_type == "COD" else "prepaid order"
            reply = (
                f"{order.platform} Order {order.order_id}, {order.society}, {order.gate} {order.gate_landmark}, "
                f"{order.tower_flat}. Customer note: {order.extracted_note} {pay_phrase}."
            )
            self._log(order.order_id, req.transcript, normalized, intent, req.confidence, req.snr_db, FallbackMode.NONE, True, reply)
            return VoiceResponse(
                order=order, step=OrderStep.BRIEF, raw_transcript=req.transcript, normalized_text=normalized,
                detected_intent=intent, confidence=req.confidence, snr_db=req.snr_db,
                fallback_mode=FallbackMode.NONE, spoken_reply=reply, screen_mode="CARD", audit_log=self.audit_log,
            )

        if intent == "CALL_CUSTOMER":
            reply = f"Customer {order.phone_masked} ko call laga raha hoon. Helmet speaker active hai."
            self._log(order.order_id, req.transcript, normalized, "CALL_CUSTOMER", req.confidence, req.snr_db, FallbackMode.NONE, True, reply)
            return VoiceResponse(
                order=order, step=self.step_by_order[order.order_id], raw_transcript=req.transcript,
                normalized_text=normalized, detected_intent="CALL_CUSTOMER", confidence=req.confidence,
                snr_db=req.snr_db, fallback_mode=FallbackMode.NONE, spoken_reply=reply,
                screen_mode="CARD", banner_text=f"DIALING CUSTOMER {order.phone_masked}",
                active_call_to=order.phone_masked, audit_log=self.audit_log,
            )

        if intent == "GATE_GUIDANCE":
            self.step_by_order[order.order_id] = OrderStep.GATE_GUIDANCE
            reply = f"{order.gate} rasta: {order.gate_directions}"
            self._log(order.order_id, req.transcript, normalized, intent, req.confidence, req.snr_db, FallbackMode.NONE, True, reply)
            return VoiceResponse(
                order=order, step=OrderStep.GATE_GUIDANCE, raw_transcript=req.transcript, normalized_text=normalized,
                detected_intent=intent, confidence=req.confidence, snr_db=req.snr_db,
                fallback_mode=FallbackMode.NONE, spoken_reply=reply, screen_mode="GATE_GUIDANCE",
                banner_text=f"{order.gate.upper()} — {order.gate_landmark.upper()}", audit_log=self.audit_log,
            )

        if intent == "GATE_PASS":
            self.step_by_order[order.order_id] = OrderStep.GATE_PASS
            spaced_digits = ", ".join(list(order.gate_code))
            reply = f"Gate code hai {spaced_digits}. {order.tower_flat}, {order.platform} order."
            self._log(order.order_id, req.transcript, normalized, intent, req.confidence, req.snr_db, FallbackMode.NONE, True, reply)
            return VoiceResponse(
                order=order, step=OrderStep.GATE_PASS, raw_transcript=req.transcript, normalized_text=normalized,
                detected_intent=intent, confidence=req.confidence, snr_db=req.snr_db,
                fallback_mode=FallbackMode.NONE, spoken_reply=reply, screen_mode="GATE_PASS",
                banner_text="SHOW SCREEN TO SECURITY GUARD", audit_log=self.audit_log,
            )

        if intent == "EXCEPTION":
            self.step_by_order[order.order_id] = OrderStep.EXCEPTION
            reason = subtype or "Route Delay"
            dispatch_msg = (
                f"[Auto-Sent to Customer & {order.platform} Dispatch] "
                f"Rider delayed at {order.society} due to {reason}. ETA +5 mins. Incentive penalty paused."
            )
            reply = f"{reason} delay log ho gaya. Customer ko update bhej diya aur incentive safe hai. Call lagau?"
            self._log(order.order_id, req.transcript, normalized, f"EXCEPTION:{reason}", req.confidence, req.snr_db, FallbackMode.NONE, True, reply)
            return VoiceResponse(
                order=order, step=OrderStep.EXCEPTION, raw_transcript=req.transcript, normalized_text=normalized,
                detected_intent=f"EXCEPTION:{reason}", confidence=req.confidence, snr_db=req.snr_db,
                fallback_mode=FallbackMode.NONE, incentive_safe=True, spoken_reply=reply, screen_mode="EXCEPTION",
                banner_text=f"DELAY LOGGED: {reason.upper()} — INCENTIVE PROTECTED",
                dispatch_message=dispatch_msg, audit_log=self.audit_log,
            )

        self.step_by_order[order.order_id] = OrderStep.DELIVERED
        amt = spoken_amount if (order.payment_type == "COD" and spoken_amount) else order.amount
        pay_confirm = f"{amt} rupees cash recorded." if order.payment_type == "COD" else "Prepaid delivery verified."
        reply = (
            f"{pay_confirm} Order {order.order_id} complete in 8 minutes 40 seconds. "
            f"Agla pickup {order.next_pickup_meters} meters door hai."
        )
        self._log(order.order_id, req.transcript, normalized, "DELIVERED", req.confidence, req.snr_db, FallbackMode.NONE, True, reply)
        return VoiceResponse(
            order=order, step=OrderStep.DELIVERED, raw_transcript=req.transcript, normalized_text=normalized,
            detected_intent="DELIVERED", confidence=req.confidence, snr_db=req.snr_db,
            fallback_mode=FallbackMode.NONE, spoken_reply=reply, screen_mode="DELIVERED",
            banner_text=f"ORDER #{order.order_id} DELIVERED — INCENTIVE EARNED", audit_log=self.audit_log,
        )
