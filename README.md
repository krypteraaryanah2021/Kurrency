# Kurrency — Group & Personal Expense Tracker PWA

A Snapchat-inspired Progressive Web App (PWA) hosted on GitHub Pages (`/Kurrency/`) backed by **Supabase** (Auth, Postgres + RLS, Storage, Realtime) and real in-browser OCR receipt scanning.

## Setup Supabase
1. Copy your project's **Publishable (anon) key** into `config.js` (`SUPABASE_ANON_KEY`).
2. Run `supabase/schema.sql` in **Supabase Dashboard → SQL Editor**.
3. Enable **Google OAuth** under **Authentication → Providers → Google**, and add `https://krypteraaryanah2021.github.io/Kurrency/` to **Redirect URLs**.
4. Set your **Koshpal** & **Koshanayak** PINs and promote your account to Koshanayak using the SQL snippet returned after setup.

## 3-Tier Authority Hierarchy
- **Sadasya (Level 1 — Member):** Real camera/gallery OCR scanning, 10-field bill submission, Group Chats, Stories & Spotlight, and **Rina (ऋण)** tracking.
- **Koshpal (Level 2 — Group Head):** PIN-gated mode to review and approve/reject pending bills inside Group Chats.
- **Koshanayak (Level 3 — Admin):** PIN-gated **pure editor mode** (all camera/bill-entry options hidden). Controls Global Year Switch (`2026` Sandbox vs. blank `2027`+), Categories, pending user approvals, bill moderation, and **exclusive bill deletion**.

## Files
- `index.html`, `styles.css`, `app.js` — Single-page Snapchat-themed PWA (`#FFFFFF` / `#000000` / `#FFFC00`).
- `config.js` — Supabase URL, publishable key placeholder, redirect URL, and `receipts` bucket config.
- `manifest.json` & `icons/icon-192.png`, `icons/icon-512.png` — Installable standalone PWA manifest & PNG icons.
- `sw.js` — Minimal network-first service worker bypassing Supabase/CDN/OAuth APIs.
- `supabase/schema.sql` — Full Postgres schema, indexes, RLS policies, `receipts` Storage policies, Realtime publication, and server-side PIN verification RPC.
