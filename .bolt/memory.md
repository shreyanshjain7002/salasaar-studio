# Project memory

## Product intent & audience

- Salasar Studio 3D Portfolio: a cinematic, one-page interactive 3D portfolio built around **exactly seven shipping-container environments**, presented as "seven chapters" of the studio story (identity → services → work → process → client journey → studio inside → connect).
- Framework: Vite + React (JSX, Tailwind, lucide-react; `@/` path alias per `.bolt/prompt`). Frontend uses React Three Fiber / Three.js / Framer Motion per project spec; note Bolt runtime is frontend-only, so backend (Django REST + PostgreSQL) is approximated with seeded in-app data + an admin panel.
- Audience: prospective clients of a creative/growth studio; visitors should feel they're exploring a designed 3D world, not a conventional agency site.

## Brand personality & voice

- Communicates: **Creativity. Technology. Strategy. Growth.**
- Cinematic, confident, immersive tone; narrative-driven ("chapters"), not corporate/brochure-like.

## Visual design & UX direction

- **Brand colors: red and gold primary** (dark-red cinematic openings, golden illumination/bridges/mandala backdrop). Original blue theme is retired.
- Original SALASAR STUDIO logo must be used as supplied — never recreated; founder photo pending from user.
- Approved container concepts (do not redesign):
  1. Cinematic brand reveal (sliding container doors, mandala backdrop, sequenced logo/headline).
  2. Layout C: five-category 3D services exhibition (all 24 services).
  3. Crane animation + cargo ship with exactly ten client containers → split-screen project showcases.
  4. Option A: circular five-island harbor with golden bridges, progress 01–05.
  5. Option B: moving corridor, ten client showcases (onboarding date, first video, timeline, social dashboard).
  6. Full-screen modal: Growth, Dashboard, Achievements (top 3 videos by views).
  7. Light-blue 3D cushion, four falling/bouncing social blocks + separate contact block; **no inquiry form**.
- Interaction clarity: visitor always knows active container, what's clickable, how to return, and position in portfolio. Containers connect as one cohesive environment, not mini-websites; no shared animation forced across all seven.
- Admin panel (bottom-right button) is a management tool, not an eighth container.
- Responsive: full 3D on desktop (1440×900, 1024×768); adapted camera/objects on tablet (768px); intentionally re-designed mobile (390px) with simplified 3D, touch-friendly interactions, no horizontal scroll — never just shrunk.
- Accessibility: keyboard-accessible containers, semantic buttons, focus management on overlay open/close, Escape closes overlays, inert inactive overlay content, reduced-motion support, fallback when 3D unavailable.
- Performance: optimized models/textures/lighting, lazy-loaded media (no simultaneous video loading), minimized re-renders and animation loops.

## Decisions, constraints & rationale

- Data integrity is strict: no fabricated clients, metrics, testimonials, awards, or founder details; placeholders clearly marked; distinguish real vs sample data.
- Functionality rule: every button/nav/modal/upload/link must actually work — no decorative controls.
- Studio Admin panel supports: client profiles, videos/uploads, onboarding dates, timelines, reels, metrics, top-3 achievement videos, social URLs, contact info; uploads/API inputs validated, admin operations authenticated.
- Bug-fix precedent: `Stage` is not a valid lucide-react icon — replaced with `Camera`. Watch for invalid icon names causing build/runtime failures.
- State-shape lessons: client profile hooks return arrays (use first row); guard against edits accidentally overwriting state declarations (e.g., `socialDraft`).
- Modular architecture per spec: main scene, navigation, 3D environment, per-container components, camera/animation controllers, modals/overlays, client portfolio & journey, studio dashboard, contact/social, API services, admin.

## Open questions & assumptions

- Awaiting from user: official logo file, founder photo, real social URLs, and phone/email — pending via chat or admin panel (Studio Profile / social / contact tabs).
- Backend target is Django REST + PostgreSQL per spec, but current Bolt environment is frontend-only; dynamic content is seeded client-side and managed via the in-app admin panel — revisit real API integration if the project moves off Bolt.
- Verify Container 2 shows all 24 services and Container 3/5 show exactly ten clients as data populates; some client containers intentionally open, some closed.
- Confirm reduced-motion and mobile behaviors hold up once all media assets are supplied.