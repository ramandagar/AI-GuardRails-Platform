# AI Agent Guardrails + Testing Platform

## Tech Stack
- **Backend**: Node.js + Express + better-sqlite3 (SQLite)
- **Frontend**: React 18 + Vite + Tailwind CSS + Zustand
- **Testing**: Jest (backend) + Vitest + React Testing Library (frontend)

## Commands
- `npm run install:all` - Install all dependencies
- `npm run dev` - Start both backend and frontend dev servers
- `npm run dev:backend` - Start backend only (port 3001)
- `npm run dev:frontend` - Start frontend only (port 5173)
- `npm run test` - Run all tests
- `npm run test:backend` - Run backend tests
- `npm run test:frontend` - Run frontend tests

## Architecture
- Backend API at `/api/*`
- Frontend proxies `/api` to backend via Vite config
- SQLite database at `backend/data/guardrails.db`
- Auth via JWT tokens stored in localStorage

## Constraints
- LOCAL ONLY - no external services, no API keys required
- Simulated LLM responses (SDK-ready for real LLM integration)
- Mock payment system (no real transactions)

## Default Users
- Admin: admin@guardrails.local / admin123
- Operator: operator@guardrails.local / operator123
- Viewer: viewer@guardrails.local / viewer123
