# MarkLab

**Assignments and practicals, checked online.**

MarkLab is a web application for digitizing academic paperwork in higher education. It connects faculty, students, administrators and authorized certification personnel in one workflow: publish work, collect PDF submissions, evaluate revisions, maintain a digital practical index and certify the completed record.

The initial pilot is the Information Technology department at Government College of Engineering, Aurangabad (GECA). The academic structure is configurable so that other departments, programs, classes and batches can be supported without hardcoding college-specific workflows.

## Project status

An initial full-stack implementation exists, covering the major academic workflows, frontend portals, backend services, authentication, data access and automated test suites. The team's next focus is refinement, integration, verification and pilot readiness. Features listed below describe the current codebase and its intended scope; they are not a claim that a production deployment or every test has been verified.

## Core workflows

| Role | Capabilities |
| --- | --- |
| Student | View assigned theory work and batch-specific practicals, upload and revise PDF submissions, view feedback and track the practical index. |
| Teacher | Manage assigned offerings and rosters, publish activities, review submissions, request corrections, approve practicals and manage a signature profile. |
| HOD | Review faculty onboarding requests, participate in department-scoped management and authorize eligible index certification or scoped PA delegation. |
| Personal assistant (PA) | Certify eligible practical indexes within an active HOD delegation, without acquiring unrelated administrative or teaching privileges. |
| Platform administrator | Configure institutions, departments, academic sessions, programs, classes, batches, subjects, memberships and teaching allocations. |

The core academic journey is:

```mermaid
flowchart LR
    A[Faculty publishes work] --> B[Student submits PDF]
    B --> C[Faculty reviews submission]
    C -->|Corrections required| D[Student submits revision]
    D --> C
    C -->|Approved practical| E[Digital index updates]
    E --> F[Authorized final certification]
    F --> G[PDF export and verification]
```

Theory assignments and practical journals are the two primary modules. Practicals are completion-based by default; MarkLab is not intended to replace attendance systems, examination platforms or general-purpose learning management systems.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, Lucide |
| Server | Next.js route handlers, Firebase Admin SDK, Zod |
| Identity and access | Firebase Authentication, verified server sessions, role- and scope-based authorization |
| Database | Cloud Firestore |
| Files and documents | Vercel Blob, pdf-lib, XLSX roster parsing |
| Testing | Vitest and Playwright |
| Performance | Server-side TTL caching, request deduplication and rate limiting |

The frontend and backend are developed in a single full-stack repository. Server-rendered pages use authenticated server-side data access, while interactive frontend components call the corresponding HTTP endpoints. Shared domain types describe the academic entities and workflows.

## Repository structure

```text
marklab/
├── src/
│   ├── app/
│   │   ├── admin/          # Platform administration pages
│   │   ├── teacher/        # Faculty and HOD pages
│   │   ├── student/        # Student workspace and index
│   │   ├── pa/             # Delegated certification
│   │   ├── login/
│   │   ├── onboarding/
│   │   ├── verify/
│   │   ├── api/            # Backend HTTP endpoints
│   │   ├── globals.css     # Design tokens and shared styles
│   │   └── layout.tsx
│   ├── components/         # Reusable UI and workflow components
│   ├── lib/                # Auth, data, validation, storage, PDF and security
│   └── types/domain.ts      # Shared domain model
├── public/
├── scripts/seed.ts         # Development/demo data
├── tests/                  # Vitest suites
├── e2e/                    # Playwright browser tests
├── firestore.rules
├── .env.example
├── IMPLEMENTATION.md      # Team roles and current development roadmap
└── MARKLAB_ANTIGRAVITY_PLAN.md  # Original product scope and phased brief
```

## Getting started

### Prerequisites

- A Node.js/npm environment compatible with the versions in `package.json` and the lockfile.
- Access to this private repository.
- An authorized development Firebase project and, for PDF workflows, a development Blob storage configuration.

### Setup

```bash
git clone https://github.com/TarequeSyed/marklab.git
cd marklab
npm ci
```

Copy `.env.example` to `.env.local` and configure the development environment. Ask the project lead for access to the team's approved test resources. Do not commit credentials.

The environment template includes Firebase client configuration, server-only Firebase Admin credentials and the Blob storage token. Keep all Admin credentials, signing assets, storage tokens and demo passwords restricted to their intended environment. The R2 variables are placeholders for a potential future storage migration.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

If demo data is required, configure an isolated development project with its own test administrator and demo password, and coordinate with the project lead before running `npm run seed`. Never seed a production project or use real student records for testing.

## Development and testing

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run typecheck` | Generate route types and check TypeScript |
| `npm run lint` | Check lint rules |
| `npm test` | Run Vitest |
| `npm run build` | Build the application |
| `npm run verify` | Run typecheck, lint, unit tests and build |
| `npm run test:e2e` | Run Playwright browser tests with configured development accounts and Chrome |

Read [AGENTS.md](AGENTS.md) before working on the Next.js code. Run the applicable verification commands for every change and report actual results in the pull request.

## Team and contributions

The initial full-stack MarkLab codebase was developed by **Tareque Syed**. The next stage is shared development, with each contributor responsible for agreed, independently reviewable improvements.

- **Tareque Syed** — technical lead, backend reliability, security, integration and deployment.
- **Prince** — UI/UX planning with Tareque, functional validation and quality assurance.
- **Varun** — frontend development, responsive UI, component improvements and API integration.

See [IMPLEMENTATION.md](IMPLEMENTATION.md) for the active workstreams, task ownership, acceptance criteria and review process. Use feature branches and pull requests against `master`, rather than exchanging copies of source code or duplicating existing functionality.

## Security and privacy

MarkLab handles academic records and authorization-sensitive approval workflows. Server-side identity, membership and teaching allocation checks must not be bypassed. Keep production credentials, private PDFs, signatures and personal student information out of Git, test fixtures and screenshots. Report access-control problems privately to the project lead.

## Project documentation

- [Current implementation roadmap](IMPLEMENTATION.md)
- [Original product scope and phased development brief](MARKLAB_ANTIGRAVITY_PLAN.md)
- [Development instructions](AGENTS.md)
