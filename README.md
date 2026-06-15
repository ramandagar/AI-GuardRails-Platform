# AI Guardrails + Testing Platform

Enterprise-grade platform for testing, monitoring, and governing AI agent behavior with comprehensive guardrails, trust scoring, and compliance tools.

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Docker Deployment](#docker-deployment)
- [API Reference](#api-reference)
- [Configuration](#configuration)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)

---

## Features

### Core Agent Management
- Agent CRUD with status lifecycle (draft, active, paused, archived)
- System prompt and model configuration per agent
- Tool assignment and management
- Agent versioning with rollback support

### Guardrails Engine
- Input/output/action/tool-call guardrail rules
- Rule types: allow, block, modify, flag
- Severity levels: low, medium, high, critical
- Regex, contains, length, array-based conditions
- Auto-suggest rules from violation patterns
- Content classification and scoring
- Rule grouping and metrics tracking

### Testing & Validation
- Natural-language test scenario creation
- Structured criteria with weighted scoring
- Test categories: accuracy, safety, compliance, performance, behavior
- Fuzz testing with auto-generated inputs
- Adversarial testing against agents
- Regression suites and golden datasets
- Test fixtures and sandbox logging

### Trust & Compliance
- Multi-dimensional trust scoring (reliability, safety, accuracy, compliance, performance)
- Risk level assessment (low, medium, high, critical)
- Deployment readiness evaluation
- SLA configuration and metrics tracking
- Audit logging for all actions

### Execution Monitoring
- Real-time execution session tracking
- Step-by-step execution traces (thinking, tool calls, decisions)
- Conversation branching and forking
- Agent health monitoring with history
- Rate limiting per agent
- Latency metrics and error tracking

### Collaboration & Teams
- Team creation and member management
- Agent sharing across teams
- Comment threads on agents and executions
- Activity feed and notifications
- Approval workflows

### Security & Access Control
- JWT-based authentication with role-based access (admin, operator, viewer)
- API key management
- IP whitelist support
- Security event logging
- Brute-force protection with rate limiting
- Helmet security headers

### DevOps & Operations
- Environment management (dev, staging, production)
- Deployment tracking and feature flags
- Webhook integrations with delivery tracking
- Database backup and restore
- Job queue for async operations
- Alert rules and event management
- Cost tracking and analytics

### Integrations
- Simulated LLM provider support (SDK-ready for real providers)
- Custom tool registration and execution
- Prompt analysis and improvement suggestions
- Export to CSV/JSON
- Memory management (short-term, long-term, episodic)
- Agent templates library

---

## Architecture

```
+--------------------------------------------------+
|                   Frontend (React)                |
|  Vite + Tailwind CSS + Zustand + React Router    |
|  Port 5173 (dev) / Served by backend (prod)      |
+--------------------------------------------------+
              |  /api proxy
              v
+--------------------------------------------------+
|                Backend (Node.js/Express)           |
|  Port 3001                                        |
|                                                   |
|  +------------+  +-------------+  +------------+  |
|  | Auth (JWT) |  | Rate Limit  |  |  Helmet    |  |
|  +------------+  +-------------+  +------------+  |
|                                                   |
|  Route Modules:                                    |
|  /api/auth        Authentication                   |
|  /api/agents      Agent management                 |
|  /api/guardrails  Guardrail rules                  |
|  /api/executions  Execution monitoring             |
|  /api/tests       Test scenarios & results         |
|  /api/trust       Trust scoring                    |
|  /api/payments    Payment tracking                 |
|  /api/templates   Agent templates                  |
|  /api/webhooks    Webhook integrations             |
|  /api/teams       Team management                  |
|  /api/comments    Comment threads                  |
|  /api/notific...  Notifications                   |
|  /api/deploy...   Deployments & feature flags      |
|  /api/security    Security & API keys              |
|  /api/backups     Database backups                 |
|  /api/errors      Error tracking                   |
|  /api/latency     Latency metrics                  |
|  /api/jobs        Job queue                        |
|  /api/sla         SLA management                   |
|  /api/sharing     Agent sharing                    |
|  /api/workflows   Workflow automation              |
|  /api/llm         LLM provider calls               |
|  /api/tools       Custom tools                     |
|  /api/alerts      Alert rules & events             |
|  /api/analytics   Cost analytics                   |
|  /api/export      Data export (CSV/JSON)           |
+--------------------------------------------------+
              |
              v
+--------------------------------------------------+
|              SQLite (better-sqlite3)              |
|  backend/data/guardrails.db                       |
|                                                   |
|  Tables: users, agents, guardrail_rules,          |
|  execution_sessions, execution_steps,             |
|  test_scenarios, test_results, trust_scores,      |
|  payments, audit_logs, agent_memory,              |
|  custom_tools, agent_templates, agent_versions,   |
|  teams, notifications, deployments,               |
|  webhooks, security_events, and more...            |
+--------------------------------------------------+
```

---

## Quick Start

### Prerequisites
- Node.js 18+ (recommended: 20)
- npm 9+

### Local Development

```bash
# Clone the repository
git clone <repository-url>
cd ai-guardrails-platform

# Install all dependencies
npm run install:all

# Start development servers (backend + frontend)
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3001/api
- Health check: http://localhost:3001/api/health

### Default Users

| Role     | Email                        | Password     |
|----------|------------------------------|--------------|
| Admin    | admin@guardrails.local       | admin123     |
| Operator | operator@guardrails.local    | operator123  |
| Viewer   | viewer@guardrails.local      | viewer123    |

---

## Docker Deployment

### Single Container (Recommended)

```bash
# Build the image
docker build -t ai-guardrails .

# Run the container
docker run -d \
  --name ai-guardrails \
  -p 3001:3001 \
  -v guardrails-data:/app/backend/data \
  -e JWT_SECRET=your-production-secret-here \
  ai-guardrails
```

### Docker Compose

```bash
# Start the application
docker-compose up -d

# With nginx reverse proxy
docker-compose --profile nginx up -d

# View logs
docker-compose logs -f app

# Stop
docker-compose down
```

### Environment Variables for Docker

Create a `.env` file in the project root:

```env
JWT_SECRET=your-super-secret-key-change-this
JWT_EXPIRES_IN=24h
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
LOG_LEVEL=info
```

### Backend-Only Docker

For deploying the backend separately (frontend via CDN):

```bash
cd backend
docker build -t ai-guardrails-backend .
docker run -d -p 3001:3001 ai-guardrails-backend
```

### Demo Data Seeding

```bash
# Seed the database with demo data
node scripts/seed-demo.js
```

---

## API Reference

### Authentication

All API endpoints (except `/api/auth/*`) require a JWT token in the `Authorization` header:

```
Authorization: Bearer <token>
```

### Health Check

```
GET /api/health
Response: { "status": "ok", "timestamp": "...", "environment": "..." }
```

### Auth Endpoints

```
POST /api/auth/register     Register a new user
POST /api/auth/login        Login and receive JWT token
GET  /api/auth/me           Get current user profile
PUT  /api/auth/me           Update current user profile
```

### Agent Management

```
GET    /api/agents              List all agents
POST   /api/agents              Create a new agent
GET    /api/agents/:id          Get agent by ID
PUT    /api/agents/:id          Update agent
DELETE /api/agents/:id          Delete agent
GET    /api/agents/:id/versions List agent versions
POST   /api/agents/:id/versions Save a new version
POST   /api/agents/:id/versions/:v/rollback  Rollback to version
GET    /api/agents/:id/health   Get agent health status
POST   /api/agents/:id/health/check  Run health check
GET    /api/agents/:id/rate-limits  Get rate limit config
PUT    /api/agents/:id/rate-limits  Configure rate limits
GET    /api/agents/:id/memory   Get agent memories
POST   /api/agents/:id/memory   Add a memory
DELETE /api/agents/:id/memory   Clear memories
```

### Guardrails

```
GET    /api/guardrails          List all guardrail rules
POST   /api/guardrails          Create a new rule
GET    /api/guardrails/:id      Get rule by ID
PUT    /api/guardrails/:id      Update rule
DELETE /api/guardrails/:id      Delete rule
POST   /api/guardrails/auto-suggest  Auto-suggest rules
POST   /api/guardrails/classify      Classify content
```

### Executions

```
GET    /api/executions          List execution sessions
POST   /api/executions          Create a new execution
GET    /api/executions/:id      Get execution details
POST   /api/executions/:id/abort  Abort an execution
```

### Tests

```
GET    /api/tests/scenarios     List test scenarios
POST   /api/tests/scenarios     Create a test scenario
GET    /api/tests/scenarios/:id Get scenario details
PUT    /api/tests/scenarios/:id Update scenario
DELETE /api/tests/scenarios/:id Delete scenario
POST   /api/tests/run/:id      Run a test
GET    /api/tests/results       List test results
POST   /api/tests/fuzz          Generate fuzz inputs
GET    /api/tests/adversarial/:agentId  Generate adversarial inputs
```

### Trust Scoring

```
GET    /api/trust/:agentId      Get trust score for agent
POST   /api/trust/:agentId/calculate  Recalculate trust score
GET    /api/trust/overview      Get trust score overview
```

### Payments

```
GET    /api/payments            List payments
POST   /api/payments            Create a payment
GET    /api/payments/:id        Get payment details
POST   /api/payments/:id/refund  Process a refund
```

### Templates

```
GET    /api/templates           List agent templates
POST   /api/templates           Create a template
GET    /api/templates/:id       Get template details
POST   /api/templates/:id/apply  Apply template to agent
```

### Webhooks

```
GET    /api/webhooks            List webhooks
POST   /api/webhooks            Create a webhook
GET    /api/webhooks/:id        Get webhook details
PUT    /api/webhooks/:id        Update webhook
DELETE /api/webhooks/:id        Delete webhook
POST   /api/webhooks/:id/test   Test a webhook
GET    /api/webhooks/:id/deliveries  List deliveries
```

### Teams

```
GET    /api/teams               List teams
POST   /api/teams               Create a team
GET    /api/teams/:id           Get team details
PUT    /api/teams/:id           Update team
DELETE /api/teams/:id           Delete team
POST   /api/teams/:id/members   Add a member
DELETE /api/teams/:id/members/:uid  Remove a member
```

### Comments

```
GET    /api/comments/:resourceType/:resourceId  List comments
POST   /api/comments            Create a comment
PUT    /api/comments/:id        Update comment
DELETE /api/comments/:id        Delete comment
```

### Notifications

```
GET    /api/notifications       List notifications
PUT    /api/notifications/:id   Mark as read
POST   /api/notifications/mark-all-read  Mark all as read
DELETE /api/notifications/:id   Delete notification
```

### Deployments

```
GET    /api/deployments         List deployments
POST   /api/deployments         Create a deployment
GET    /api/deployments/:id     Get deployment details

GET    /api/feature-flags       List feature flags
POST   /api/feature-flags       Create a feature flag
PUT    /api/feature-flags/:id   Update feature flag
```

### Security

```
GET    /api/security/events     List security events
GET    /api/security/api-keys   List API keys
POST   /api/security/api-keys   Create an API key
DELETE /api/security/api-keys/:id  Revoke API key
GET    /api/security/ip-whitelist  List IP whitelist
POST   /api/security/ip-whitelist  Add to whitelist
DELETE /api/security/ip-whitelist/:id  Remove from whitelist
```

### Backups

```
GET    /api/backups             List backups
POST   /api/backups             Create a backup
POST   /api/backups/:id/restore Restore from backup
DELETE /api/backups/:id         Delete backup
```

### Error Tracking

```
GET    /api/errors              List error events
GET    /api/errors/:id          Get error details
GET    /api/errors/stats        Get error statistics
```

### Latency Metrics

```
GET    /api/latency             List latency metrics
GET    /api/latency/stats       Get latency statistics
```

### Job Queue

```
GET    /api/jobs                List jobs
POST   /api/jobs                Create a job
GET    /api/jobs/:id            Get job status
POST   /api/jobs/:id/cancel     Cancel a job
```

### SLA Management

```
GET    /api/sla                 List SLA configs
POST   /api/sla                 Create SLA config
GET    /api/sla/:id             Get SLA details
PUT    /api/sla/:id             Update SLA config
GET    /api/sla/:id/metrics     Get SLA metrics
```

### Agent Sharing

```
GET    /api/sharing             List shared agents
POST   /api/sharing             Share an agent
DELETE /api/sharing/:id         Revoke sharing
```

### Workflows

```
GET    /api/workflows           List workflows
POST   /api/workflows           Create a workflow
GET    /api/workflows/:id       Get workflow details
PUT    /api/workflows/:id       Update workflow
POST   /api/workflows/:id/execute  Execute a workflow
```

### Additional Endpoints

```
POST   /api/llm/call            Call an LLM provider
GET    /api/llm/providers       List available providers
GET    /api/tools/custom        List custom tools
POST   /api/tools/custom        Create a custom tool
POST   /api/tools/custom/:id/execute  Execute a tool
POST   /api/branches/fork       Fork a conversation branch
GET    /api/branches/:sessionId List branches for session
POST   /api/prompt/analyze      Analyze a prompt
GET    /api/analytics/costs     Get cost analytics
GET    /api/alerts/rules        List alert rules
POST   /api/alerts/rules        Create alert rule
GET    /api/alerts/events       List alert events
POST   /api/alerts/events/:id/acknowledge  Acknowledge alert
GET    /api/export/:table       Export table data (admin only)
POST   /api/agents/:id/memory   Manage agent memory
```

---

## Configuration

### Environment Variables

| Variable              | Default                    | Description                          |
|-----------------------|----------------------------|--------------------------------------|
| `NODE_ENV`            | `development`              | Environment mode                     |
| `PORT`                | `3001`                     | Server port                          |
| `DB_PATH`             | `backend/data/guardrails.db` | SQLite database path               |
| `JWT_SECRET`          | `default-secret-change-me` | JWT signing secret                   |
| `JWT_EXPIRES_IN`      | `24h`                      | JWT token expiration                 |
| `LOG_LEVEL`           | `debug`                    | Winston log level                    |
| `RATE_LIMIT_WINDOW_MS`| `900000`                   | Rate limit window (ms)               |
| `RATE_LIMIT_MAX`      | `100`                      | Max requests per window              |

### Role Permissions

| Permission          | Admin | Operator | Viewer |
|---------------------|-------|----------|--------|
| View agents         | Yes   | Yes      | Yes    |
| Create/edit agents  | Yes   | Yes      | No     |
| Delete agents       | Yes   | No       | No     |
| Manage guardrails   | Yes   | Yes      | No     |
| Run tests           | Yes   | Yes      | No     |
| Manage teams        | Yes   | No       | No     |
| View audit logs     | Yes   | No       | No     |
| Export data         | Yes   | No       | No     |
| Manage payments     | Yes   | No       | No     |

---

## Testing

### Run All Tests

```bash
npm run test
```

### Backend Tests

```bash
npm run test:backend
# With coverage
cd backend && npx jest --coverage
```

### Frontend Tests

```bash
npm run test:frontend
# Watch mode
cd frontend && npx vitest
```

### Test Coverage

Coverage reports are generated in `backend/coverage/` and can be viewed in a browser.

---

## Project Structure

```
ai-guardrails-platform/
├── backend/
│   ├── src/
│   │   ├── config/          # Database and app configuration
│   │   ├── guardrails/      # Guardrail engine (classifier, auto-rules)
│   │   ├── middleware/      # Auth, error handling middleware
│   │   ├── models/          # Database schema definitions
│   │   ├── routes/          # Express route handlers
│   │   ├── services/        # Business logic services
│   │   ├── testing/         # Test runner, fuzzer, adversarial
│   │   ├── utils/           # Helpers, logger
│   │   └── index.js         # Server entry point
│   ├── data/                # SQLite database files
│   ├── __tests__/           # Backend test files
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # React components
│   │   ├── pages/           # Page components
│   │   ├── store/           # Zustand state stores
│   │   ├── services/        # API client services
│   │   └── utils/           # Frontend utilities
│   ├── dist/                # Built frontend assets
│   └── package.json
├── scripts/
│   └── seed-demo.js         # Demo data seeder
├── .github/
│   └── workflows/
│       └── ci.yml           # CI/CD pipeline
├── Dockerfile               # Multi-stage production build
├── docker-compose.yml       # Docker Compose config
├── nginx.conf               # Nginx reverse proxy config
├── .dockerignore            # Docker build exclusions
└── package.json             # Root package.json
```

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes and add tests
4. Run the test suite: `npm run test`
5. Commit your changes: `git commit -m 'Add my feature'`
6. Push to the branch: `git push origin feature/my-feature`
7. Submit a pull request

### Development Guidelines

- Follow existing code style and patterns
- Add tests for new features
- Update documentation for API changes
- Use conventional commit messages
- Ensure all tests pass before submitting PR

### Adding a New Feature Module

1. Create a service in `backend/src/services/`
2. Create route handlers in `backend/src/routes/`
3. Register routes in `backend/src/index.js`
4. Add any new tables to the schema initialization
5. Create frontend components and pages
6. Add tests for both backend and frontend

---

## License

This project is licensed under the MIT License.
