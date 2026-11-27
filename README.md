# RiderPulse — Hands-Free Hinglish Helmet Co-Pilot

RiderPulse is a voice-first helmet co-pilot designed for Indian last-mile delivery riders (Zepto, Blinkit, Swiggy) operating under 10-minute delivery timers. It enables hands-free navigation to unmapped apartment gates, digital security gate passes, voice-triggered customer calling, COD exact-change verification, and penalty-safe blockage logging in Hinglish and Indian English—with zero external paid API keys required.

## Live Demo

- **Frontend (Vercel):** https://rider-pulse.vercel.app/
- **Source Repository:** https://github.com/anushkaaa26/rider-pulse

## Core Capabilities

- **4-Stage Voice-Led Delivery Flow:**
  1. **Order Brief & Gate Guidance:** Summarizes landmark directions, drop-off instructions (*"do not ring bell, leave at shoe rack"*), and COD/prepaid status.
  2. **Digital Gate Pass:** Reads the 4-digit entry PIN aloud and displays high-contrast digits for apartment security guards.
  3. **Hands-Free Stop Calling:** Triggers an active helmet call card and native `tel:` dialer link when the rider says *"Customer ko call lagao"*.
  4. **Voice-Verified Delivery & COD Change Guard:** Calculates exact change due (e.g., `Bill ₹520 · Note ₹2,000 → Return ₹1,480`), tracks running Shift COD against a ₹2,000 hub-deposit threshold, and closes the stop upon voice confirmation.
- **Noise, Accent & Mishear Resilience:**
  - **Low-SNR Traffic Gate:** Triggers an audio double-beep and switches to single-word fallback (*Gate / Delay / Done*) in heavy rain or traffic noise.
  - **Hinglish Phonetic Normalizer:** Maps spoken Hinglish variants (`kash` -> `cash`, `phlat` -> `flat`) and Hindi numerals without requiring manual language toggles.
  - **Confidence & 2-Strike Recovery:** Prompts for binary confirmation (*Haan* / *Nahi*) on low-confidence or mismatched cash amounts, unlocking large glove-safe **Yes, Confirm / No, Retry** buttons after two consecutive mishears.
- **Interactive Test Lab & Custom Stop Builder:** Includes 3 preloaded orders, a custom stop scenario creator, noise/mishear stress simulators, and a live decision-engine audit trace.

## Architecture

- **Frontend (`frontend/`):** Next.js 15, React 19, TypeScript, Tailwind CSS, Web Speech API (`en-IN` recognition + Indian English/Hindi TTS), and Web Audio API double-beep synthesizer.
- **Backend (`backend/`):** Python 3.12, FastAPI, Pydantic deterministic state machine, Hinglish phonetic normalizer, and `pytest` verification suite.
- **Zero External API Keys:** Runs completely offline/locally using browser speech APIs and deterministic backend logic.

## Quick Start (Docker Compose)

1. Clone the repository and start both containers:
   ```bash
   git clone [https://github.com/anushkaaa26/rider-pulse.git](https://github.com/anushkaaa26/rider-pulse.git)
   cd rider-pulse
   docker compose up --build
Open http://localhost:3000 in Google Chrome (recommended for Web Speech API support).

FastAPI interactive docs are available at http://localhost:8000/docs.

Running Backend Tests
Bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
PYTHONPATH=. pytest -v
