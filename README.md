# Weekly Drop

A **Next.js** demo for a dating-style product: **face verification**, a **Weekly Drop** swipe stack (opposite-gender discovery with tunable ranking), **matches**, **notifications**, **profile nudges**, and an **AI shadow** assistant (Groq) that can reflect on gaps in a match’s profile. Built as a Ditto take-home / internship exercise.

## Features

- **Luxand**-backed face verify (or a timed demo path when the API is off) via `/api/verify`
- **Supabase** for profiles, preferences, notifications, nudges, and realtime-ish updates
- **Dev persona switcher** (bottom-left): three fixed demo users (Nikhil, Aisha, Emma) so reviewers can walk the flow without real auth
- **Algorithm weights** in the dev toolbar and **Regenerate Drop** to reshuffle the stack
- **Rejection flow** with a typed reason (stored for preference / RLHF-style signals)
- **AI shadow** chat (`/api/chat/shadow`) using **Groq** when configured

## Stack

| Layer | Choice |
|--------|--------|
| App | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS v4, Framer Motion, Geist font, Sonner toasts |
| Data | Supabase (JS client + server admin where needed) |
| AI / verify | Groq SDK, Luxand (optional), Sharp for image work |

## Prerequisites

- **Node.js** 20+ recommended  
- A **Supabase** project with schema applied from `supabase/migrations/` (in order)  
- Optional: **Luxand** API key for real face verify; **Groq** API key for shadow chat

## Setup

```bash
cd weekly-drop
npm install
cp .env.example .env.local
```

Edit `.env.local` with your Supabase URL and keys (see `.env.example` for variable names and comments).

Apply every `.sql` file under `supabase/migrations/` via the Supabase SQL editor or CLI (run `00001` / `00002` before later files; if two files share the same numeric prefix, apply both after earlier steps).

Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Scope | Purpose |
|----------|--------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Browser Supabase client |
| `SUPABASE_SECRET_KEY` | Server only | Admin / server routes |
| `LUXAND_API_KEY` | Server | Face detection / similarity |
| `NEXT_PUBLIC_USE_LUXAND_FACE_VERIFY` | Public | Set to `true` to use real Luxand for demo personas (default: demo timing, no external verify) |
| `GROQ_API_KEY` | Server | AI shadow completions |

Never commit `.env.local` or real secrets.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build + TypeScript check |
| `npm run start` | Run production server |
| `npm run lint` | ESLint |

## Project layout (high level)

- `src/app/` — routes, `HomePage`, API routes (`api/verify`, `api/chat/shadow`)
- `src/components/` — drop stack, matches, verification, dev tools, nav, shell
- `src/contexts/` — demo user / persona context
- `src/hooks/` — Supabase, discovery, notifications
- `src/lib/` — ranking, algo weights, types, rate limits
- `src/services/` — Luxand, verification, AI shadow orchestration
- `supabase/migrations/` — Postgres schema and RLS for the demo

## Pushing to GitHub

Local-only **agent** notes (`AGENTS.md`, `CLAUDE.md`, etc.) are listed in `.gitignore` so they are not committed. If you ever committed them before adding those rules, stop tracking them once without deleting local files:

```bash
git rm --cached AGENTS.md CLAUDE.md 2>/dev/null || true
```

## License / use

Private take-home; not licensed for redistribution unless your agreement with Ditto says otherwise.
