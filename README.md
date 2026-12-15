# Motorix – AI-powered vehicle spare-parts commerce

Motorix is a vehicle spare-parts e-commerce platform with a planned AI Customer Support System.

## Project folders

- `frontend/` – React + TypeScript + Vite storefront prototype.
- `backend/` – FastAPI + MongoDB commerce API (Phase 3).
- `docs/` – architecture and frontend/backend API contract notes.

## Current status

- Phase 2: frontend prototype generated. Install its packages and run its checks locally.
- Phase 3: backend source generated. Follow `backend/README.md` to configure MongoDB, install Python dependencies, seed sample data and run the API.
- AI customer support integration is a later phase. The intended design is a separate LangGraph/Ollama service that uses authenticated backend APIs rather than direct database access.

All seeded product data, prices and vehicle fitments are fictional development examples.
