# AI Guardrails Platform — Production Architecture

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React)                          │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐  │
│  │ Landing  │ │Dashboard│ │ AI-Native│ │ Pricing │ │Onboarding│ │
│  │  Page    │ │  Pages  │ │  Pages   │ │  Page   │ │  Wizard  │ │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘  │
│                            ↓ API calls                          │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                     BACKEND (Express.js)                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    MIDDLEWARE LAYER                       │   │
│  │  JWT Auth │ Rate Limit │ CORS │ Helmet │ Request ID     │   │
│  └─────────────────────────────────────────────────────────┘   │
│                            ↓                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    ROUTE LAYER                           │   │
│  │  auth │ agents │ guardrails │ executions │ tests         │   │
│  │  trust │ payments │ teams │ webhooks │ monitoring        │   │
│  │  memory │ identity │ actions │ modelGate │ incidents     │   │
│  │  trustGraph │ billing │ notifications │ security        │   │
│  └─────────────────────────────────────────────────────────┘   │
│                            ↓                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    SERVICE LAYER                         │   │
│  │  agentService │ guardrailService │ executionService      │   │
│  │  testService │ trustService │ paymentService             │   │
│  │  llmService │ emailService │ stripeService               │   │
│  │  memoryPoisonService │ agentIAMService                   │   │
│  │  actionTerminationService │ modelGateService             │   │
│  │  incidentReplayService │ trustGraphService               │   │
│  │  promptInjectionShield │ piiRedactionEngine              │   │
│  │  monitoringService │ websocketService                    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                            ↓                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    DATA LAYER                            │   │
│  │  SQLite (dev) │ PostgreSQL (prod) │ Redis (caching)      │   │
│  │  65+ tables │ WAL mode │ Foreign keys                    │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                    EXTERNAL SERVICES                             │
│  DeepSeek AI │ Stripe (mock) │ SMTP (mock) │ Sentry (mock)     │
└─────────────────────────────────────────────────────────────────┘
```

## Database Schema (65+ tables)

### Core Tables
- users, agents, guardrail_rules, execution_sessions, execution_steps
- test_scenarios, test_results, trust_scores, payments, audit_logs

### Feature Tables
- agent_memories, memory_scans (Memory Poison Shield)
- agent_identities, agent_credentials (Agent Identity IAM)
- action_intercepts, circuit_breakers (Action Termination)
- model_versions, regression_tests (Model Gate)
- incident_snapshots, replay_sessions (Incident Replay)
- agent_nodes, trust_edges, trust_events (Trust Graph)

### Infrastructure Tables
- subscriptions (Stripe)
- email_preferences (Email)
- notifications, comments, teams, team_members
- webhooks, webhook_deliveries
- alert_rules, alert_events
- cost_tracking, latency_metrics
- agent_versions, agent_templates, custom_tools
- agent_health, agent_rate_limits
- environments, deployments, feature_flags
- user_sessions, api_keys, security_events, ip_whitelist

## API Endpoints (120+)

### Auth (5)
- POST /api/auth/login
- POST /api/auth/register
- GET /api/auth/me
- PUT /api/auth/me
- POST /api/auth/change-password

### Agents (5)
- GET /api/agents
- POST /api/agents
- GET /api/agents/:id
- PUT /api/agents/:id
- DELETE /api/agents/:id

### Guardrails (6)
- GET /api/guardrails
- POST /api/guardrails
- GET /api/guardrails/:id
- PUT /api/guardrails/:id
- DELETE /api/guardrails/:id
- POST /api/guardrails/evaluate

### Executions (6)
- GET /api/executions
- POST /api/executions
- GET /api/executions/:id
- POST /api/executions/:id/steps
- GET /api/executions/:id/steps
- POST /api/executions/:id/complete

### Tests (8)
- GET /api/tests/scenarios
- POST /api/tests/scenarios
- PUT /api/tests/scenarios/:id
- DELETE /api/tests/scenarios/:id
- POST /api/tests/run/:id
- GET /api/tests/results
- GET /api/tests/results/:id
- POST /api/tests/adversarial

### Trust (4)
- GET /api/trust
- GET /api/trust/:agentId
- POST /api/trust/calculate/:agentId
- GET /api/trust/history/:agentId

### Payments (6)
- GET /api/payments
- POST /api/payments
- GET /api/payments/:id
- POST /api/payments/:id/refund
- GET /api/payments/stats/overview
- GET /api/payments/stats/by-model

### Teams (6)
- GET /api/teams
- POST /api/teams
- GET /api/teams/:id
- POST /api/teams/:id/members
- DELETE /api/teams/:id/members/:userId
- GET /api/teams/:id/members

### Webhooks (4)
- GET /api/webhooks
- POST /api/webhooks
- DELETE /api/webhooks/:id
- POST /api/webhooks/test

### Notifications (5)
- GET /api/notifications
- POST /api/notifications/test-email
- GET /api/notifications/preferences
- PUT /api/notifications/preferences
- POST /api/notifications/:id/read

### Templates (5)
- GET /api/templates
- POST /api/templates
- GET /api/templates/:id
- PUT /api/templates/:id
- DELETE /api/templates/:id

### Security (6)
- GET /api/security/dashboard
- GET /api/security/events
- POST /api/security/api-keys
- GET /api/security/api-keys
- DELETE /api/security/api-keys/:id
- GET /api/security/ip-whitelist

### Deployments (6)
- GET /api/deployments/environments
- POST /api/deployments/environments
- POST /api/deployments/promote
- GET /api/deployments/history
- GET /api/feature-flags
- POST /api/feature-flags

### Monitoring (4)
- GET /api/monitoring/events
- GET /api/monitoring/active
- GET /api/monitoring/stats
- GET /api/monitoring/agent/:id

### Memory Shield (5)
- GET /api/memory/:agentId
- POST /api/memory
- POST /api/memory/:id/quarantine
- GET /api/memory/:agentId/stats
- DELETE /api/memory/:id

### Agent Identity (5)
- GET /api/agent-identity
- POST /api/agent-identity
- GET /api/agent-identity/:agentId
- POST /api/agent-identity/:agentId/rotate
- POST /api/agent-identity/:agentId/revoke

### Action Termination (6)
- GET /api/actions/intercepts
- POST /api/actions/intercept
- GET /api/actions/circuit-breakers
- POST /api/actions/circuit-breakers
- POST /api/actions/circuit-breakers/:id/trip
- POST /api/actions/circuit-breakers/:id/reset

### Model Gate (5)
- GET /api/model-gate/history
- POST /api/model-gate/detect
- POST /api/model-gate/test
- GET /api/model-gate/decision/:agentId
- GET /api/model-gate/results/:versionId

### Incident Replay (5)
- POST /api/incidents/capture
- POST /api/incidents/replay
- GET /api/incidents/:sessionId/timeline
- GET /api/incidents/:sessionId/report
- POST /api/incidents/counterfactual

### Trust Graph (7)
- GET /api/trust-graph
- POST /api/trust-graph/agents
- POST /api/trust-graph/edges
- POST /api/trust-graph/intercept
- GET /api/trust-graph/agents/:id
- GET /api/trust-graph/stats
- GET /api/trust-graph/violations

### Billing (7)
- GET /api/billing/plans
- POST /api/billing/checkout
- POST /api/billing/portal
- GET /api/billing/subscription
- POST /api/billing/cancel
- POST /api/billing/webhook
- POST /api/billing/mock-activate

### Prompt Injection (3)
- POST /api/prompt-injection/scan
- GET /api/prompt-injection/patterns
- PUT /api/prompt-injection/config

### PII (3)
- POST /api/pii/detect
- POST /api/pii/redact
- GET /api/pii/categories

### Check (1)
- POST /api/check

### Health (1)
- GET /api/health

## Frontend Pages (23)

### Public Pages
1. Landing Page (/)
2. Login Page (/login)
3. Pricing Page (/pricing)
4. Onboarding Page (/onboarding)

### Protected Pages (Dashboard)
5. Dashboard (/dashboard)
6. Agents (/dashboard/agents)
7. Guardrails (/dashboard/guardrails)
8. Executions (/dashboard/executions)
9. Testing (/dashboard/testing)
10. Trust Scores (/dashboard/trust)
11. Payments (/dashboard/payments)
12. Settings (/dashboard/settings)
13. Teams (/dashboard/teams)
14. Analytics (/dashboard/analytics)
15. Deployments (/dashboard/deployments)
16. Monitoring (/dashboard/monitoring)

### AI-Native Pages
17. Memory Shield (/dashboard/memory)
18. Agent Identity (/dashboard/agent-identity)
19. Action Termination (/dashboard/action-termination)
20. Model Gate (/dashboard/model-gate)
21. Incident Replay (/dashboard/incident-replay)
22. Trust Graph (/dashboard/trust-graph)

### Billing
23. Billing (/dashboard/billing)

## Security Measures

### Authentication
- JWT tokens with configurable expiry
- Password hashing with bcrypt (12 rounds)
- Role-based access control (admin, operator, viewer)
- Rate limiting on auth endpoints (20 attempts/15min)

### Input Validation
- Zod schemas on all endpoints
- SQL injection prevention (parameterized queries)
- XSS prevention (Helmet CSP)
- CORS configuration

### Rate Limiting
- Global: 1000 req/15min (production)
- Auth: 20 req/15min
- Per-IP tracking

### Security Headers
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- X-XSS-Protection: 1; mode=block
- Referrer-Policy: strict-origin-when-cross-origin

## Performance

### Database
- WAL mode for concurrent reads
- Connection pooling (PostgreSQL)
- Indexed queries
- Prepared statements

### Caching
- Redis for rate limiting
- Redis for session storage
- Response caching (planned)

### Compression
- gzip for API responses
- Static asset compression (Vite build)

## Deployment

### Development
- SQLite database
- Local Redis
- npm run dev

### Production
- PostgreSQL database
- Redis
- Docker + docker-compose
- Nginx reverse proxy
- Let's Encrypt SSL
