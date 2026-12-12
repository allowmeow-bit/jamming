# 🎵 JAMMING — Real-Time Collaborative YouTube Listening Room

Aplikasi web responsif yang memungkinkan beberapa orang mendengarkan video musik YouTube secara bersamaan dan tersinkronisasi melalui sebuah room virtual dengan antrean (*queue*) kolaboratif.

---

## 📄 Dokumentasi Utama
- **Product Requirements Document (PRD v1.0)**: [`docs/PRD.md`](file:///C:/Users/iqbalandimuh/Documents/AI%20Space/02-Web-Projects/Jamming/docs/PRD.md)
- **Aturan & Konteks AI Agent**: [`AGENTS.md`](file:///C:/Users/iqbalandimuh/Documents/AI%20Space/02-Web-Projects/Jamming/AGENTS.md)

## 🛠️ Recommended Tech Stack
- **Frontend**: Next.js, TypeScript, Tailwind CSS, shadcn/ui
- **Backend & Realtime**: Supabase (PostgreSQL, Realtime Broadcast, Presence)
- **Video**: Official YouTube IFrame Player API & YouTube Data API v3
- **Hosting**: Vercel + Supabase

## 🚦 Roadmap Pengembangan
1. **Phase 1 — Foundation**: Init Next.js, Supabase setup, database schema, Create/Join Room, Presence.
2. **Phase 2 — YouTube Integration**: YouTube IFrame Player API, URL parsing, video validation & metadata.
3. **Phase 3 — Collaborative Queue**: Add, Remove, Drag & Drop Reorder, Clear Queue, revision-based conflict handling.
4. **Phase 4 — Playback Synchronization**: Server-authoritative Play/Pause/Seek/Skip, drift reconciliation, reconnect recovery.
5. **Phase 5 — Playback Modes**: Loop (Off/All/One), server-seeded Shuffle, Auto Next.
6. **Phase 6 — Auto Recommendation**: Metadata-based candidate selection & graceful autoplay-blocked handling.
7. **Phase 7 — UI Polish & Testing**: Responsive mobile/desktop, multi-device sync testing, YouTube policy compliance review.
