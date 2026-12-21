# MarkLab — Implementation Roadmap & Team Responsibilities

**Prepared by Tareque Syed**  
**Stage:** Post-baseline development and pilot preparation  
**Updated:** 21 December 2026

## 1. Where we are now

The initial MarkLab implementation was developed by me, including its frontend and backend, Firebase integration, authentication, shared data model, academic workflows, document handling and test infrastructure.

Following discussions with Prince, we decided on the UI/UX direction and the instructions for Varun's frontend implementation. The agreed design should guide improvements to the existing interface. Prince and I will review design decisions together as development progresses.

We will use the existing MarkLab repository as the common development baseline, rather than recreating already implemented modules or maintaining incompatible copies of the application. The [original project brief](MARKLAB_ANTIGRAVITY_PLAN.md) remains the product scope reference.

The following is the proposed division of ongoing work for the team. Review assignments together before beginning; each owner is responsible for implementing, testing and explaining their contribution.

## 2. Team ownership

| Member | Workstream | Objective |
| --- | --- | --- |
| **Tareque** | Backend architecture, reliability, integrations and release engineering | Make the existing backend secure, reliable, efficient and ready for an authorized pilot. |
| **Prince** | Product/UX design, functional QA and workflow validation | Turn agreed designs and college requirements into actionable acceptance criteria, uncover problems and strengthen test coverage. |
| **Varun** | Frontend implementation and client-side integration | Improve existing screens and components into a polished, responsive and fully functional interface. |

Ownership means being accountable for the workstream, not that other contributors must be blocked from reading its source code. Communicate before changing another member's area or an interface that affects them.

## 3. Current baseline

The repository already contains implementations of the following areas:

- Firebase sign-in, server sessions, role-aware portals and academic membership.
- Institution, department, class, batch and subject configuration; allocations and onboarding.
- Theory/practical activity publishing, batch distribution, PDF submissions and revisions.
- Teacher evaluation, feedback, approvals, signature profiles and practical index generation.
- HOD/PA certification delegation, certificate views, PDF export and verification.
- Server caching, input validation, rate limiting and automated test suites.

These are codebase capabilities, not a declaration that all workflows are finished or production-tested. First verify the existing behavior and improve identified gaps. Do not duplicate a feature merely to create a new contribution.

## 4. Tareque — backend, integration and deployment

### First tasks: backend audit and a safe development environment

- [ ] Walk through architecture with teammates and provide a development/test Firebase and Blob configuration through a secure channel.
- [ ] Review existing API contracts and document the request/response shapes of endpoints required by the first frontend tasks. Coordinate changes before implementing them.
- [ ] Run the existing verification suite and record actual baseline failures or blockers.
- [ ] Audit role, tenant, department, subject offering, enrollment and batch authorization for the primary workflows. In particular, verify that unrelated students, teachers and PAs cannot access unauthorized records.
- [ ] Verify submission revisions, correction requests, approval invalidation and final certification logic, including the audit record and signature snapshot behavior.

### Next tasks: performance and pilot readiness

- [ ] Measure latency and Firestore reads for login, dashboards, publishing and student submissions before optimizing. Review cache keys, TTL, invalidation after writes and in-flight request deduplication.
- [ ] Review PDF validation, private file access, error handling, rate limiting and leaked sensitive errors. Fix demonstrated problems with regression tests.
- [ ] Confirm academic configuration is data-driven and works for realistic multi-year, multi-batch IT pilot data without hardcoding students or faculty.
- [ ] Prepare a stable staging deployment, environment configuration, synthetic demo data and a repeatable release checklist. Coordinate the HOD demonstration with the team.

**Primary paths:** `src/app/api/`, `src/lib/auth/`, `src/lib/data/`, `src/lib/validation/`, `src/lib/cache/`, `src/lib/security/`, `src/lib/firebase/admin.ts`, `src/lib/storage/`, `src/lib/pdf/`, `firestore.rules`, and backend tests.

**Definition of done:** Contract changes are documented; permission and regression tests demonstrate the intended behavior; writes invalidate relevant caches; errors are safe and useful; applicable checks pass; staging deployment and known limitations are documented.

## 5. Prince — product design, functional validation and QA

### First tasks: design and acceptance criteria

- [ ] Confirm the agreed UI layouts with Tareque and turn them into a single reference: navigation, page hierarchy, typography, spacing, form/table patterns and status treatments.
- [ ] Create a screen-by-screen review of the existing admin, teacher, student and PA interfaces. Record specific gaps, screenshots and expected behavior rather than requesting a complete redesign without justification.
- [ ] Define the acceptance criteria for Varun's first frontend tasks. Review the design with Varun before implementation.
- [ ] Map the actual GECA IT academic workflow: distinct theory/practical teachers, year-specific batches, shared practical instructions, correction cycles, journal completion and HOD/PA certification. Confirm uncertain college procedures rather than inventing them.

### Next tasks: quality assurance and demo

- [ ] Run the scenarios in the test matrix below against a safe development environment. Record reproducible steps, expected versus actual behavior, screenshots and severity for defects.
- [ ] Expand Playwright coverage for confirmed gaps in core user journeys, working with Tareque on test accounts and fixtures. Do not duplicate an existing test without a reason.
- [ ] Review Varun's pull requests for consistency with the agreed UI design, accessible controls and realistic user journeys.
- [ ] Prepare a concise pilot feedback checklist, synthetic demo scenarios and a demonstration script. Coordinate final sign-off with Tareque.

**Primary paths:** `e2e/`, `tests/` where workflow-level tests are appropriate, and design/QA documentation created under `docs/`. UI implementation changes should be coordinated with Varun.

**Definition of done:** Every assigned screen has clear acceptance criteria; defects are reproducible and prioritized; tests actually cover the documented behavior; faculty/student workflows are understandable to a nontechnical user.

## 6. Varun — frontend development and integration

### First tasks: understand and refine the existing interface

- [ ] Clone the repository, configure the approved development environment, read the README, inspect the role-specific pages and understand the shared layout, types and component library.
- [ ] Review the UI/UX direction established by Prince and Tareque. Identify concrete improvements against the existing screens and confirm the first tasks before coding.
- [ ] Start with a small, independently reviewable frontend task: improve the student Work screen and its PDF submission flow. Review the current implementation in `src/app/student/work/page.tsx` and `src/components/student/work-board.tsx`. Address verified usability or functional gaps, including responsive behavior and visible submission/loading/error/feedback states.
- [ ] Then improve the shared app shell and navigation, coordinating cross-portal changes with both teammates.

### Next tasks: portal improvements

- [ ] Improve student dashboard, work list, submission/resubmission interactions and practical-index views. Preserve correct status, feedback and revision behavior.
- [ ] Improve teacher activity publishing, roster, batch tracker and evaluation screens, preserving the distinctions between theory and practical activities and between authorized offerings/batches.
- [ ] Improve admin configuration and certification screens as agreed with Prince and Tareque; maintain role-appropriate navigation and information density.
- [ ] Check HOD-specific and PA certification experiences, ensuring actions operate against the actual authorized workflow and do not imply unrelated permissions.
- [ ] Test layouts on representative desktop and mobile widths. Improve accessibility, keyboard navigation, labels, loading/empty/error/disabled states and consistent validation feedback. Avoid unnecessary component rewrites or framework changes.

### Frontend implementation standards

- Use Next.js App Router, TypeScript, Tailwind CSS, Lucide icons and existing reusable components.
- Use the agreed design decisions and the current design system in `src/app/globals.css` and `src/app/layout.tsx` as the baseline. Do not introduce a competing theme without discussion.
- Keep pages and components organized by role and responsibility. Reuse the existing UI library rather than duplicating controls.
- Work with the actual backend through current API contracts and authenticated server-rendered pages. Only use clearly labeled mock data temporarily in isolated development, never as a substitute for a completed integration.
- Treat server-side permissions, Firebase Admin imports, request schemas and data-store functions as shared boundaries. Discuss necessary changes with Tareque first. Do not expose server-only credentials to the browser.
- Do not hardcode dashboard statistics, user details, subject names or academic structure.
- Submit evidence of a working feature, not a screenshot alone.

**Primary paths:** `src/components/`, `src/app/globals.css`, `src/app/layout.tsx`, `public/` and UI sections of the role-specific `src/app/**/page.tsx` files. Some pages include server-side data access, so changes to that code require coordination.

**Definition of done:** The implemented improvement follows the agreed design, uses real data where required, works at the relevant screen sizes, handles failures, preserves permissions and passes applicable tests. Include before/after screenshots or a short screen recording and describe the changes independently implemented.

## 7. Start with one shared vertical slice

All three workstreams should meet in one demonstrable workflow before moving to broader improvements.

| Order | Owner | Deliverable | Acceptance check |
| --- | --- | --- | --- |
| 1 | Tareque | Baseline check and development environment | Team can run the application with safe test accounts and knows the current blockers. |
| 2 | Prince | Student Work and teacher review design/QA checklist | Existing gaps, approved layouts and expected states are documented. |
| 3 | Varun | Student Work UI improvements | Assignment/practical list, PDF submission and error/success feedback function with real development data. |
| 4 | Tareque | Submission/review integration hardening | Valid authorized submissions succeed; invalid PDF, unauthorized access and revision handling are tested. |
| 5 | Prince | Golden-path and negative-case verification | The student-to-teacher workflow is demonstrated and defects have reproducible reports; missing test coverage is identified. |
| 6 | All | Review and merge | Applicable checks pass, review feedback is resolved and the next workstream is agreed. |

This is the first iteration, not a requirement to wait until every portal is redesigned. No fixed deadlines are imposed here; agree realistic milestones in the team.

## 8. Frontend/backend interface references

The existing routes below are useful starting points. Their handlers in `src/app/api/` and validators in `src/lib/validation/` are the source of truth for exact methods, payloads and response shapes.

| Endpoint | Workflow |
| --- | --- |
| `POST /api/auth/session`, `DELETE /api/auth/session` | Sign-in session and logout |
| `/api/admin/structure`, `/api/admin/allocations`, `/api/admin/users` | Academic configuration |
| `/api/onboarding/catalog`, `/api/onboarding/teacher-request`, `/api/onboarding/student-activate` | Onboarding |
| `GET /api/student/workspace`, `GET /api/student/activities` | Student workspace and assigned activities |
| `POST /api/student/submissions` | PDF submission/resubmission |
| `GET /api/student/index` | Student practical index |
| `GET /api/teacher/workspace`, `/api/teacher/activities` | Teacher workspace and activity management |
| `GET /api/teacher/evaluations`, `POST /api/teacher/evaluations` | Review and evaluation |
| `/api/teacher/roster`, `/api/teacher/tracker` | Roster and batch tracking |
| `/api/hod/delegations`, `/api/certifications` | Delegation and final certification |
| `/api/files/index-pdf` | Practical index PDF export |

If an API change is required, write the current and desired contract in a GitHub issue, agree on it with the affected contributors and update the tests.

## 9. Minimum pilot verification matrix

| Scenario | Expected result |
| --- | --- |
| Valid login for a student, teacher, admin or PA | Correct role access and only authorized data are shown. |
| Invalid or unprovisioned sign-in | Clear error; no protected portal access. |
| Teacher publishes a theory assignment or practical | Only the intended authorized class/batches/students see the work. |
| Student uploads a valid PDF | Submission persists and can be retrieved by authorized users. |
| Invalid file or unauthorized upload | Rejected safely; no misleading success UI. |
| Teacher requests a correction and student resubmits | Revision history is preserved; status and feedback are correct. |
| Authorized teacher approves a practical | Correct index row, date and approval record appear. |
| A previously approved submission is revised | Prior approval is not silently treated as approval of the new revision. |
| HOD certifies an eligible index or PA with active delegation certifies | Correct scope, audit trail and certificate export. |
| Unauthorized certification, unrelated file access or expired/revoked delegation | Rejected server-side, not merely hidden in the interface. |
| Export and verification | Authorized PDF export opens correctly; verification communicates the actual outcome. |
| Mobile/desktop, network errors and empty data | Usable layouts and meaningful loading, empty and error states. |

## 10. GitHub collaboration

Use the shared private MarkLab repository. Existing commit history records the initial implementation; new contributions should be recorded through actual changes authored and reviewed by the team.

1. Create or select a GitHub issue that describes the specific gap, expected result and owner.
2. Discuss dependencies and acceptance criteria before making overlapping changes.
3. Start a feature branch from current `master`.

```bash
git switch master
git pull origin master
git switch -c frontend/student-work-improvements
```

Use descriptive prefixes: `frontend/` for UI, `backend/` for server work, `test/` for QA, and `docs/` for documentation. Make focused commits. Do not overwrite a teammate's branch or force-push the shared `master`.

Run:

```bash
npm run verify
```

Run `npm run test:e2e` when the configured test environment is available and the change affects a browser workflow.

4. Open a pull request against `master`. Include the problem, changes, related issue, screenshots for UI changes, actual test commands/results, and known limitations.
5. Request review from the relevant owner. Prince reviews UX and acceptance criteria; Varun reviews relevant frontend integration; Tareque reviews API/security boundaries and coordinates final merges. Do not self-approve a change or push directly to `master` as a routine workflow.
6. Resolve feedback, merge reviewed work and update the issue.

Everyone can read the shared code to understand dependencies. Each team member is expected to make meaningful contributions, understand the work they submit, and credit collaborators accurately.

## 11. Shared boundaries and scope

- No production credentials, private student files, signature images, personal records or access tokens in commits, chat, test fixtures or screenshots.
- Use isolated development data and accounts; do not seed or experiment on production.
- Do not expand the MVP into attendance, examinations, AI grading or unrelated features without agreement.
- If blocked, report what was tried, the actual result and the needed decision instead of implementing a conflicting workaround.
- Keep the currently working application functional while improving it.

**Pilot readiness:** The team can demonstrate the complete authorized publish → submit → review → approve → index → certify → export journey on a stable test deployment, with agreed UI quality, verified permission boundaries, recorded test results and documented remaining limitations.
