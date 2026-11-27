from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_five_step_voice_flow():
    client.post("/api/reset")
    r1 = client.post("/api/voice", json={"order_id": "402", "transcript": "Pulse, order brief bata", "confidence": 0.94})
    assert r1.status_code == 200
    assert r1.json()["step"] == "BRIEF"

    r2 = client.post("/api/voice", json={"order_id": "402", "transcript": "Gate 2 kahan se hai?", "confidence": 0.91})
    assert r2.json()["screen_mode"] == "GATE_GUIDANCE"

    r3 = client.post("/api/voice", json={"order_id": "402", "transcript": "Guard ko dikha", "confidence": 0.95})
    assert r3.json()["screen_mode"] == "GATE_PASS"
    assert "4, 2, 8, 1" in r3.json()["spoken_reply"]

    r4 = client.post("/api/voice", json={"order_id": "402", "transcript": "Railway crossing band hai", "confidence": 0.89})
    assert r4.json()["screen_mode"] == "EXCEPTION"
    assert r4.json()["incentive_safe"] is True

    r5 = client.post("/api/voice", json={"order_id": "402", "transcript": "Order de diya 340 kash le liya", "confidence": 0.93})
    assert r5.json()["screen_mode"] == "DELIVERED"


def test_noise_gate_and_two_strike_fallback():
    client.post("/api/reset")
    rn = client.post("/api/voice", json={"order_id": "402", "transcript": "uhh gate pass", "confidence": 0.65, "snr_db": 6.5})
    assert rn.json()["fallback_mode"] == "NOISE_SINGLE_WORD"
    assert rn.json()["play_double_beep"] is True

    r_m1 = client.post("/api/voice", json={"order_id": "402", "transcript": "Order de diya 430 cash", "confidence": 0.62, "snr_db": 20.0})
    assert r_m1.json()["fallback_mode"] == "BINARY_CONFIRM"
    assert "430" in r_m1.json()["spoken_reply"]

    r_m2 = client.post("/api/voice", json={"order_id": "402", "transcript": "Order de diya 430 cash", "confidence": 0.58, "snr_db": 20.0})
    assert r_m2.json()["fallback_mode"] == "TWO_STRIKE_BUTTONS"
