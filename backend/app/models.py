from datetime import datetime, timezone
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class OrderStep(str, Enum):
    BRIEF = "BRIEF"
    GATE_GUIDANCE = "GATE_GUIDANCE"
    GATE_PASS = "GATE_PASS"
    EXCEPTION = "EXCEPTION"
    DELIVERED = "DELIVERED"


class FallbackMode(str, Enum):
    NONE = "NONE"
    NOISE_SINGLE_WORD = "NOISE_SINGLE_WORD"
    BINARY_CONFIRM = "BINARY_CONFIRM"
    TWO_STRIKE_BUTTONS = "TWO_STRIKE_BUTTONS"


class Order(BaseModel):
    order_id: str
    platform: str
    society: str
    gate: str
    gate_landmark: str
    gate_directions: str
    tower_flat: str
    raw_customer_note: str
    extracted_note: str
    gate_code: str
    payment_type: str
    amount: int
    phone_masked: str = "+91-98XXX-XX402"
    eta_seconds: int = 600
    next_pickup_meters: int = 500


class VoiceRequest(BaseModel):
    order_id: str
    transcript: str
    confidence: float = Field(default=0.92, ge=0.0, le=1.0)
    snr_db: float = Field(default=22.0)
    is_tap_override: Optional[str] = None


class AuditEntry(BaseModel):
    timestamp: str
    order_id: str
    raw_transcript: str
    normalized_text: str
    detected_intent: str
    confidence: float
    snr_db: float
    fallback_mode: FallbackMode
    incentive_safe: bool
    spoken_reply: str


class VoiceResponse(BaseModel):
    order: Order
    step: OrderStep
    raw_transcript: str
    normalized_text: str
    detected_intent: str
    confidence: float
    snr_db: float
    fallback_mode: FallbackMode
    play_double_beep: bool = False
    incentive_safe: bool = True
    spoken_reply: str
    screen_mode: str
    banner_text: Optional[str] = None
    dispatch_message: Optional[str] = None
    active_call_to: Optional[str] = None
    pending_confirmation_text: Optional[str] = None
    consecutive_failures: int = 0
    audit_log: List[AuditEntry] = []


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S UTC")

class CustomOrderRequest(BaseModel):
    order_id: str
    platform: str = "Zepto"
    society: str
    gate: str = "Gate 1"
    gate_landmark: str = "Main Road"
    gate_directions: str = "Seedha aage se left, Gate 1."
    tower_flat: str = "Tower A, Flat 101"
    extracted_note: str = "Leave at door."
    gate_code: str = "5512"
    payment_type: str = "COD"
    amount: int = 450
    customer_cash_tendered: int = 500
    phone_masked: str = "+91-98XXX-XX999"
