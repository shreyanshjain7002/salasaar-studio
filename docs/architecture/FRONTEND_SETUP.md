# SALASAR Studio — Frontend Setup Guide

## 1. Technology Stack

- **Framework:** React 18 (`react`, `react-dom`) + TypeScript 5.5
- **Bundler:** Vite 7 (`@vitejs/plugin-react`)
- **3D Engine:** Three.js (`0.169`), React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`)
- **Animation & Icons:** Framer Motion 15, Lucide React
- **Styling:** Tailwind CSS 3.4 + PostCSS + Autoprefixer

---

## 2. Directory Layout (`frontend/`)

```text
frontend/
├── public/
│   ├── assets/           # Studio logo, founder portrait, service cards, hub covers, client logos
│   ├── brand/            # Reserved brand asset folder
│   ├── fonts/            # Local display typography (Cormorant Garamond)
│   └── media/            # Permanent local portfolio videos (growth-reels, achievements, etc.)
├── src/
│   ├── components/       # Shared UI & container modal shells (Nav, BrandLogo, ConnectModal, StudioInsideModal, overlays)
│   ├── containers/       # Seven portfolio container experiences & 3D sub-scenes
│   ├── lib/              # Data hooks (`data.ts`), canonical seeds (`fallbackData.ts`), LocalStorage & IndexedDB stores
│   ├── pages/            # Studio Admin dashboard (`AdminDashboard.tsx`)
│   ├── state/            # Global container/crane/overlay context (`studioState.tsx`)
│   ├── three/            # 3D harbour depot, crane, port environment, camera controller, materials
│   ├── hooks/            # Reserved for additional custom React hooks
│   ├── services/         # Reserved for future HTTP/REST API service clients
│   ├── utils/            # Reserved for pure helper functions
│   ├── types/            # Reserved for shared TypeScript domain types
│   ├── styles/           # Reserved for modular stylesheets
│   ├── assets/           # Reserved for bundled source assets
│   ├── App.tsx           # Code-split lazy shell mounting Depot + 7 containers + Admin
│   ├── index.css         # Tailwind directives & base styling
│   └── main.tsx          # React root entry point
├── tests/                # Frontend unit & integration tests
├── .env.example          # Frontend public environment template (`VITE_API_BASE_URL`)
├── index.html            # SPA HTML shell & metadata
├── vite.config.ts        # `@` -> `./src` alias & Three.js manual Rollup chunks
├── tsconfig.json         # TypeScript project references (`tsconfig.app.json`, `tsconfig.node.json`)
├── tailwind.config.js    # Luxury Pastel & gold/crimson design tokens
├── postcss.config.js     # Tailwind & Autoprefixer pipeline
└── eslint.config.js      # ESLint 9 flat configuration
```

---

## 3. Path Aliases

Both `frontend/vite.config.ts` and `frontend/tsconfig.app.json` map `@/*` to `frontend/src/*`:

```ts
import { useStudio } from '@/state/studioState';
```

---

## 4. Setup & Commands

Run all frontend commands from the `frontend/` directory:

```bash
cd frontend

# 1. Install dependencies
npm install

# 2. (Optional) Create local environment file
cp .env.example .env

# 3. Start Vite development server (default http://localhost:5173)
npm run dev

# 4. Run TypeScript type checking
npm run typecheck

# 5. Run ESLint
npm run lint

# 6. Build production bundle into frontend/dist/
npm run build

# 7. Preview production build locally
npm run preview
```
