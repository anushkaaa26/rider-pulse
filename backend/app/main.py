from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .engine import RiderPulseEngine
from .models import VoiceRequest, VoiceResponse, Order, CustomOrderRequest
from .orders import MOCK_ORDERS

app = FastAPI(title="RiderPulse Voice Engine", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = RiderPulseEngine()


@app.get("/health")
def health():
    return {"status": "ok", "service": "riderpulse-backend", "secret_keys_required": False}


@app.get("/api/orders")
def list_orders():
    return {"orders": list(MOCK_ORDERS.values())}


@app.post("/api/orders")
def create_custom_order(req: CustomOrderRequest):
    change = max(0, req.customer_cash_tendered - req.amount) if req.payment_type == "COD" else 0
    order = Order(
        order_id=req.order_id,
        platform=req.platform,
        society=req.society,
        gate=req.gate,
        gate_landmark=req.gate_landmark,
        gate_directions=req.gate_directions,
        tower_flat=req.tower_flat,
        raw_customer_note=req.extracted_note,
        extracted_note=req.extracted_note,
        gate_code=req.gate_code,
        payment_type=req.payment_type,
        amount=req.amount if req.payment_type == "COD" else 0,
        customer_cash_tendered=req.customer_cash_tendered if req.payment_type == "COD" else 0,
        change_due=change,
        phone_masked=req.phone_masked,
        eta_seconds=600,
        next_pickup_meters=450,
    )
    saved = engine.add_order(order)
    return {"order": saved, "orders": engine.list_orders()}


@app.post("/api/voice", response_model=VoiceResponse)
def process_voice(req: VoiceRequest):
    return engine.process(req)


@app.get("/api/audit")
def get_audit():
    return {"audit_log": engine.audit_log}


@app.post("/api/reset")
def reset_state():
    engine.reset()
    return {"status": "reset"}
