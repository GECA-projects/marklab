# MarkLab — Antigravity Project Brief & Six-Phase MVP Plan

**Status:** Planning handoff; not authorization to implement everything at once.  
**Owner:** Project lead / student developer  
**Builder:** Antigravity  
**Reviewer:** ChatGPT reviewing actual GitHub changes and test evidence  
**Target pilot:** Government College of Engineering, Aurangabad (GECA), Information Technology department  
**Primary goal:** Replace physical *theory assignment paperwork* and *written practical journals* with a dependable web application. Demonstrate a complete, working workflow to the IT HOD.  
**Timeline:** Very short prototype window, alongside a microeconomics exam on **4 December 2026**. Favor a polished, reliable vertical slice over numerous features.

> **Instructions to Antigravity:** Read the entire brief before beginning. Work **one phase at a time**; do not implement later phases or generate a huge task backlog. At the end of every phase, stop, commit your work, and report what changed, how it was tested, failures/limitations, and exact next decisions needed. Never mark a feature complete solely because its UI exists. If a product requirement is unclear, **ask the owner and wait for an answer; do not fabricate college procedures or requirements.**

## 1. Product identity and exact scope

**Working name:** **MarkLab**  
**Working tagline:** **Assignments and practicals, checked online.**  
**Brand personality:** Clean, professional, easy for nontechnical faculty, polished and calm. MarkLab is a *working name*, not a legal clearance or unique-brand claim.

### Two modules — no more

1. **Theory assignments:** Faculty publishes instructions and due dates to an entire assigned class or selected students; students submit their written work online; faculty reviews and approves, requests corrections, or records a completion/mark as configured. Assignment *purpose* may be Regular, TA-related, Attendance-related, Detention-related, or Other. **Do not build a viva, presentation, attendance, detention, or exam management system.** These are contextual labels, not additional modules.
2. **Practical journals:** Faculty publishes a **single master practical** with common instructions; batches can have different lab dates/deadlines (e.g., A Monday, B Tuesday, C Wednesday). Students **upload a completed PDF practical record** (which may have been handwritten and scanned or created digitally outside MarkLab); the platform does not provide a journal-writing editor in the MVP. Practical teacher reviews, requests corrections, or marks **Completed**. This is **completion-based by default, not marks-based**. Each completed practical updates the student's digital **index**; after completion the journal/index can receive authorized faculty/HOD electronic approval and be exported.

**Physical reality:** Faculty may or may not check working code in the lab. Lab-verification checkpoint is an optional setting, not a mandatory universal rule. First-year students sometimes handwrite journals; later years may submit printed/typed work. Students submit **PDF files only** in the MVP, including scanned handwritten work already converted to PDF. Do not add DOCX/image upload or in-browser editing to the MVP. An external examiner portal is **not** required.

**Must NOT be confused with:** Any IIT Roorkee research / BoQ / material-passport work. That is a separate project; never pull it into MarkLab.

## 2. Who uses it, how access works

- **Initial pilot:** GECA → IT department → four year groups (First, Second, Third, and Fourth year; roughly 200–240 students in total), with no divisions, and with year/semester/class/batches configured in data rather than hardcoded (e.g., `SY IT` containing Batch A, Batch B, Batch C, and Batch D). Student college emails follow roll numbers (e.g., `bt25f06f0xx@geca.ac.in` for IT 2025–2029, `f05` for CSE, etc.).
- **Expandable without code:** An authorized administrator can later add colleges, departments (including MCA), programs of different duration, academic sessions, years, classes, batches, subjects, faculty, students, and teaching allocations via UI. **The MVP need not populate these all**, but the data model must not block them. Initial seeded data should be realistic, not 240 manually created students.
- **Student:** Sees only their enrolled subjects, assigned theory work, batch-specific practicals, submissions, feedback, completion statuses, and journal/index. Students onboard via **teacher-uploaded Excel/CSV rosters** (`Roll No`, `Name`, `Email`, `Batch`): when a student activates/logs in using their college email, they are automatically approved if listed in the roster (otherwise prompted to contact their teacher, HOD, or admin).
- **Teacher:** May teach **multiple subjects across departments, years and batches** (teachers can submit a faculty onboarding request selecting their department, year(s), subjects, and theory/practical scope, which sits in a pending queue until the department's HOD or Super-Admin approves it). Theory and practical teachers for the same subject can be different (for OOP, user's example: Bhade ma'am teaches theory; Jagruti ma'am teaches practical); for a given practical subject, the same practical teacher typically covers all class batches (e.g., Batches A–D) with different lab dates and full CRUD over their own assignments and practicals. Teachers access **only assigned subject offerings and authorized batches/students**. A teacher cannot self-grant assignments. **An HOD can also be a teacher** with their own teaching allocations and teacher signature.
- **Admin & HOD (Department Admin):** The platform owner (`tareque1234syed@gmail.com`, transferable later) holds **platform-wide super-admin authority** to add/manage colleges, departments, master academic structures/subjects, and appoint **HODs** (never accidentally removing the last active super-admin). **Each department has its own Department Admin = the department's HOD**, scoped strictly to that department, who verifies/approves teacher onboarding requests, manages department offerings/allocations, and oversees department student rosters. Explicitly protect super-admin and department-scoped HOD privileges on the server and in rules; no unreviewed universal access for teachers.
- **Delegated certification:** The HOD can grant or revoke final practical-index certification authority to a named personal assistant (PA), scoped to a college/department. The PA signs in using their **own authenticated account** and can only certify eligible indexes within the delegated scope. When delegated, the PA acts **as the HOD solely for signing off the final certificate** — the interface and exported PDF sign **as HOD only** (no `"on behalf of [HOD]"` label). Because an HOD can also be a teacher, this delegation grants **only** final certificate signing authority and **never** grants super-admin or teacher/practical-approval rights. Internally, audit events record the authenticated actor, delegation scope, and timestamp.
- **Demo identities:** Precreated Firebase Authentication **email/password** users: **1 admin**, **2–3 teachers**, **2–3 students**, with seeded classes, batches, assignments, practicals and submissions. Email/password sign-in does **not** require creating many genuine Gmail mailboxes. Do not commit credentials; keep demo secrets out of Git and redact logs.

### Authorization invariants

- Do not trust role, tenant, department, batch, or teacher IDs supplied by the browser.
- Every read/write is restricted by verified identity, institution membership, enrollment and/or teaching allocation.
- Firebase Admin SDK/server operations must perform explicit server-side authorization; Firestore/Storage security rules must constrain direct client access. **Admin SDK bypasses Firestore security rules.**
- Restrict student submission access to the student and relevant authorized faculty/admin; approval records are immutable historical events rather than editable cosmetic badges.
- Prefer archiving/deactivation to destructive deletion of people or historical records.

## 3. Recommended implementation approach

- **App:** Next.js (App Router) + TypeScript; Tailwind CSS; shadcn/ui and Lucide icons; responsive for laptop/phone browsers. **Web MVP only; no native mobile app.**
- **Identity:** Firebase Authentication (email/password), with server-side session/auth verification for protected operations.
- **Data:** Cloud Firestore, with tenant-scoped academic entities and explicit user memberships/allocations.
- **Files:** **Vercel Blob** (`BLOB_READ_WRITE_TOKEN`) for the MVP demo since Firebase Spark does not allow Cloud Storage on `marklab1`; maintain a clean storage adapter with **Cloudflare R2** (`R2_*`) placeholders ready in `.env.example` and `.env.local` for switching later. Never pretend uploads work by keeping them only in memory/browser.
- **Privileged workflows:** Next.js server routes/actions with Firebase Admin SDK and centralized authorization checks.
- **Document experience:** Student uploads **PDF only** for theory assignments and practicals. Teacher opens or downloads the actual submitted PDF on their laptop for review. No built-in student journal editor, image-only upload, OCR, document annotation or browser code editor for the MVP. Enforce file type and sensible size limits both in client UX and server/storage validation; verify actual PDF content rather than relying on filename alone when feasible.
- **PDF:** Export a **digital practical index** displaying each approved practical, approval date and the assigned teacher’s saved signature appearance in the signature column, plus final HOD/admin certification when authorized. Preserve submitted PDFs as separate records; combining all practical PDFs into one journal is optional future work, not an MVP requirement. Ensure index PDF opens/prints correctly.
- **Testing:** Vitest for rules/business logic where feasible; Playwright or equivalent automated browser smoke test for the golden path; Firebase Emulator Suite for Firestore rules tests wherever available.
- **Deployment:** Choose one stable host (Firebase App Hosting or Vercel) based on credentials and owner preference; environment secrets never checked in. A local demo should remain possible with prepared seed data, but **Firebase is online infrastructure: do not promise actual offline functionality**.
- **AI:** Explicitly **out of MVP**. AI question generation, plagiarism scanning, OCR analysis and sophisticated document annotation are attractive future items, not demo dependencies.

### Suggested minimal logical entities (not an exact schema prescription)

`users` / `teacherSignatureProfiles` / `certificationDelegations` / `tenants` / `memberships` / `departments` / `programs` / `academicSessions` / `classes` / `batches` / `subjects` / `subjectOfferings` / `teachingAllocations` / `teacherOnboardingRequests` / `approvedStudentRoster` / `studentEnrollments` / `activities` / `activityDistributions` / `submissions` / `submissionRevisions` / `approvals` / `auditEvents`.

**Critical distinctions:**
- `subject` = catalog definition; `subjectOffering` = that subject taught to a specific class in a particular academic session.
- `teachingAllocation` = faculty + offering + **theory/practical** + authorized batch/class scope.
- `activity` = shared content; `activityDistribution` = audience + batch/student targeting + publication date/deadline. One practical can have multiple distributions with different dates.
- `studentEnrollment` preserves year/session history. Never infer it from current profile fields alone.
- Approval attaches to a specific **immutable submission revision**; changing the revision invalidates its prior approval rather than quietly preserving it.
- Teacher signature **profile** is stored once with tightly controlled access; applying it to an index requires an authenticated, authorized **Approve** action, not just a clickable image. The approval event must store who approved, the relevant revision, approval timestamp and a stable signature snapshot/reference so later profile edits do not rewrite history. The **date displayed with the signature is the approval date**, not the lab date or submission date. Do not allow students or other teachers to apply a faculty signature.

## 4. UI/UX direction

**Visual:** Premium institutional style blended with minimalist SaaS: light default, restrained navy/indigo accents, readable typography, airy spacing, high contrast, clear statuses, consistent table/form patterns, and restrained micro-interactions. Never rely on animations for essential actions. Avoid decorative dashboards that are disconnected from real data.

**Primary screens (only those required for the demo):**
- Sign-in and role-aware navigation; clear tenant/department context.
- Admin: overview, academic setup and users, subject offerings + teacher allocations.
- Teacher: assigned offerings, create theory assignment / master practical with per-batch dates, view submitted PDFs, **register/change own signature in Settings**, review and approve submissions.
- Student: assigned work, submit/resubmit, status/feedback, practical index.
- HOD/admin: grant/revoke scoped certification authority to a specific PA and view delegation history.
- PA: see and certify only eligible final indexes as HOD inside their active delegated scope, without gaining teacher-approval or other admin permissions.
- Index/journal: inspect completion state, verified approvals and download printable PDF.

**Reliability design:** Real seeded data, friendly empty/loading/error states, clear due dates, readable file previews/downloads, mobile-responsive layouts, no broken buttons, no hidden unpublished state. Prepare accounts in separate browser profiles/tabs for a smooth demonstration.

## 5. The six phases (strict sequence)

### Phase 1 — Foundation, authentication, tenant skeleton
**Build:** Create project and baseline UI shell; Firebase initialization and secure config; email/password login; role-aware navigation; one seeded GECA/IT tenant; minimal membership model; initial Firestore/Storage rules; admin/teacher/student demo accounts (scripted provisioning, not credentials in repo). Clean design system with reusable page layout, forms, loading/error components.

**Acceptance:** All three roles can log in; each sees correct navigation; unauthenticated access is blocked; incorrect role cannot open protected routes or obtain data by direct API calls; app builds; seed script is repeatable or safely idempotent.

**Stop/report:** Screenshot or UI evidence for 3 role views, tested access controls, commit hash, setup blockers.

### Phase 2 — Admin academic configuration + allocation
**Build:** Admin UI to create/edit college/department/program, academic session, year/semester/class, batch, subject and subject offering; create/deactivate users or assign existing users; enroll students; allocate teachers by offering + theory/practical + batch scope. Initially seed 1 college and IT only, but demonstrate adding a second department or class via UI with **no code edits**. Simple forms, validation, helpful error messages. Don't build a complex cross-institution org-management suite.

**Acceptance:** Admin creates an academic entity and teaching allocation from the UI; it persists after refresh; teacher assigned to two different offerings sees both and no others; a practical-only teacher cannot access theory-only teacher resources; non-admin cannot create institution structure.

**Stop/report:** Short real-data walk-through, authorization tests, commit hash.

### Phase 3 — Teacher publishing + student submissions
**Build:** Two creation flows only:
- Theory assignment: purpose label, title/instructions, file attachment if feasible, selected class or specific students, due date.
- Practical: single master content, distribution to selected batches, independent lab dates and deadlines, optional lab-verification rule.

Student sees only eligible work with their own deadline and can upload/resubmit **PDF files only**; store timestamps and revision history. Teacher can preview/open/download each submitted PDF. No in-app practical editor or additional submission formats.

**Acceptance:** Teacher publishes one practical to batches A/B with **different dates**, and the correct student sees only their batch's deadline. Theory assignment can target one student without appearing to others. Submitted PDFs persist, can be opened/downloaded by authorized teacher on a laptop, and survive refresh. Unauthorized teacher/student cannot read another student's work.

**Stop/report:** Real end-to-end demo from publish to upload, cross-role access tests, commit hash.

### Phase 4 — Evaluation + digital index
**Build:** Teacher queue scoped to allocations and batches; open submitted PDF, approve practical as **Completed** or request corrections; track submission status and revision approval; theory assignment feedback/completion and optional marks if configured. Add **My Signature** in teacher settings: register a signature once (upload or draw), preview it and replace it deliberately. Store securely and never make its file publicly readable. Automatically construct student's subject-specific practical index from approved records. In the index signature column, an authorized teacher can click **Approve** for their assigned practical; this records an authenticated approval and renders the saved signature with the **approval date**. Optional teacher-configured lab verification must not block subjects that do not require it.

**Acceptance:** Teacher registers a signature one time; student uploads PDF → teacher reviews on laptop → requests correction → student resubmits → teacher clicks Approve → index displays that teacher's saved signature **and approval date** in the correct row without another upload. Approval persists on reload. A revision after approval must no longer misleadingly show the prior approval as covering the new content. A different teacher cannot approve another teacher's batch or use their signature. No mandatory marks on practicals.

**Stop/report:** State transition evidence, authorization checks, commit hash.

### Phase 5 — Certification, export and admin overview
**Build:** Printable/downloadable **PDF practical index** with student, academic session, subject, practical list, completion states and visually aligned **teacher signature + approval date in the signature column** for each approved practical. Add an authorized **certify index** flow with HOD signature profile and grant/revoke of HOD → PA certification delegation (scoped to a college/department), once eligibility policy is settled; store a certification event and snapshot so later signature changes do not alter earlier certifications. Include audit metadata and a verification ID. Admin overview with real counts (students, faculty, pending/submitted/completed), not fabricated metrics. If feasible, provide a verification page by ID, but avoid exposing private student records publicly.

**Prototype signatures:** The owner explicitly approves **fictional/demo signature appearances** for the demo, but do not impersonate real faculty or use an actual teacher’s signature without consent. Each teacher (including an HOD who also teaches) can configure their own signature once; it must not be added automatically without their own authenticated approval action. The HOD/admin may register a demo HOD signature appearance and personally certify final practical indexes. Alternatively, an independently authenticated PA with active, explicit, scoped delegation may certify final practical indexes **as HOD only** (displaying the HOD certification/signature — no `"on behalf of [HOD]"` text in the UI or exported PDF). Because an HOD can also be a teacher, PA delegation grants **only** final certificate signing authority and **never** grants super-admin or teacher/practical-approval rights. Internally, audit records still capture the authenticated actor, delegation, and timestamp; revoking delegation blocks future PA certifications while preserving historical records. A handwritten-looking signature image is *not* automatically a legally recognized certificate-based digital signature. For MVP, implement **authenticated electronic approval / certification**, clearly labeled; do not claim PKI, DSC, legally enforceable signatures or tamper-proof cryptography without actually implementing and validating them. PA delegation is confirmed. Clarify only whether all required practicals must be completed before final certification, before coding the eligibility check.

**Acceptance:** Teacher signature is added once in Settings and subsequently displayed **with the approval date** only for properly approved index rows; the generated PDF matches the live index. Teacher approval is attributable and tied to a revision; HOD/admin can certify an eligible index, or grant/revoke scoped PA final-signing authority; an authorized PA can certify eligible final indexes as HOD without gaining teacher or admin authority, while an unassigned or revoked PA cannot; exported PDF reflects genuine stored records and opens correctly; an incomplete index cannot silently be certified against stated policy; dashboard counts agree with database.

**Stop/report:** PDF sample, certification tests, commit hash.

### Phase 6 — Hardening, deployment and HOD demo
**Build:** Fix broken paths and UI states, validate responsive layouts, configure production build/deployment, prepare sample accounts and a repeatable seed/reset mechanism, write concise README with setup, security and demo instructions. Add at least one automated smoke test covering the full golden path. Perform a full rehearsal with prepared browser profiles and a backup local demo strategy when possible. No new speculative features here.

**Golden-path demonstration (aim for 5–7 minutes):**
1. Admin shows GECA IT and teacher allocations, adds an academic entity with no code.
2. Teacher publishes a practical for batch A and B with different deadlines; also a theory assignment targeted to the right audience.
3. Student logs in, sees their own work and deadline, uploads a PDF practical.
4. Teacher opens the PDF on their laptop, requests correction; student resubmits; teacher clicks Approve using their **previously saved signature**.
5. Student's practical index displays the saved teacher signature and **approval date** in the signature column; HOD delegates final certificate signing permission to a PA, who certifies the eligible index as HOD (without gaining teacher or admin authority); the PDF renders the HOD certification/signature.
6. Admin sees updated real counts.

**Acceptance:** `build` passes; tested login/role restrictions and cross-batch restrictions; seeded accounts work; uploads/review/certification persist; PDF renders; no broken links/actions across the golden path; deployed URL works on presentation machine and phone browser. Report any remaining limitations honestly.

**Stop/report:** Deployed URL, demo instructions, test summary, screenshots, final commit hash, known limitations. No unsupported claim of production readiness.

## 6. Explicit decisions / questions — owner must resolve; do not guess

These are **decision gates**. Ask only when the answer affects the current phase:

1. **RESOLVED — Firebase, hosting, and PDF storage:** Using Firebase (`marklab1`, free **Spark** plan) for Auth + Firestore, and deploying Next.js on **Vercel**. Since Spark blocks Cloud Storage on this project, **Vercel Blob** (`marklab` store) is used for the MVP demo, with **Cloudflare R2** env placeholders prepared in `.env.example`/`.env.local` for switching later.
2. **RESOLVED — Admin & HOD scope:** Platform owner (`tareque1234syed@gmail.com`, transferable later) is **platform-wide Super-Admin** (manages colleges, departments, master subjects/structure, and HOD appointments). Each department's **HOD is its Department Admin** (scoped strictly to their department) who reviews/approves pending **teacher onboarding requests** (`teacherOnboardingRequests`) and manages department allocations. Students onboard via **teacher-uploaded Excel/CSV allowlists** (`Roll No`, `Name`, `Email`, `Batch`) with automatic approval upon college-email activation. Do not ask again.
3. **RESOLVED — Academic nomenclature:** Years are First, Second, Third, and Fourth year (e.g., `FY`, `SY`, `TY`, Fourth Year), stored in data rather than hardcoded; teacher account setup/allocation specifies which year(s) and classes a teacher teaches. **No divisions** are used in the GECA pilot. Class names follow `<Year> <Department>` (e.g., `SY IT`, `FY CSE`), with `semester` and `batch` nested under a class (e.g., Batch A, Batch B, Batch C, Batch D under `SY IT`, configurable in data rather than hardcoded). Student college emails follow roll numbers (e.g., `bt25f06f0xx@geca.ac.in` for 2025–2029 IT, `f05` for CSE, etc.).
4. **RESOLVED — Submission format:** **PDF uploads only** for both student assignments and practicals; teachers open PDFs on their laptop. No student editor in MVP. Do not ask again.
5. **PARTIALLY RESOLVED — Signatures/certification:** Teacher registers their own signature once in settings; index approval shows signature plus approval date. **Resolved:** An HOD can also be a teacher. HOD can grant/revoke scoped final-certificate signing authority to a named PA who signs in with their own account and certifies **as HOD only** (no `"on behalf of [HOD]"`), receiving **only** final certificate signing authority and never teacher-approval or admin rights. **Still open:** Must every scheduled practical be completed before index certification? Ask before Phase 5. Fictional signatures must be labeled demo; do not claim legal digital-signature equivalence.
6. **RESOLVED — Teacher shared content & CRUD:** For each practical subject in a class (e.g., `SY IT` split into Batches A–D), the allocated teacher covers the batches with per-batch lab dates/deadlines and holds full **CRUD** (Create, Read, Update, Archive/Delete) over their own theory assignments and master practicals/deadlines (archiving rather than hard-deleting once submissions exist).
7. **UI/branding:** MarkLab is the owner’s proposed name; premium-institutional visual direction is a working recommendation. Keep configurable and avoid blocking early phases on cosmetic naming.

**Never block the entire project on a question that affects only a later phase; carry it forward clearly as `OPEN`, and ask before implementing that feature.**

## 7. Scope control and collaboration contract

- **Exactly six phases.** Within each phase, keep a concise checklist of at most ~4–7 meaningful deliverables, not hundreds of microtasks. Do not create sprawling specs or independent speculative roadmaps.
- Work in small, reviewable commits. No giant generated code dumps. One phase per user approval, then pause.
- Report: changed files, actual commands/tests run, results and failures, screenshots if useful, security implications, blockers, exact commit hash. **Distinguish implemented, tested, and merely planned**.
- Do not assert tests passed unless the command actually ran. Do not use fake counters, phantom backend actions or inert UI controls for the presentation.
- Prioritize the **golden path** over secondary polish. If time gets tight, postpone AI, QR public verification, bulk workflows, a full WYSIWYG editor, complex annotations and advanced analytics **before** compromising authentication, access controls or submission persistence.
- Prepare for an unreliable live demo: real seed data, tested workflow, exported sample PDF and a short screen recording as contingency (not misrepresented as live).
- **Stop and ask when unsure**. Product decisions belong to the owner; Antigravity implements approved scope and supplies evidence, and ChatGPT provides independent code review.

---

**Definition of MVP success:** The HOD can see a real multi-role, configurable GECA IT platform where a faculty member assigns paperwork, a student submits it online, the faculty approves it, a practical index updates and a verified administrative certification/export is demonstrated. The platform behaves correctly under different student/teacher permissions and doesn't fall apart during the demo.
