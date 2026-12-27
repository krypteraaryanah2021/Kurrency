# Kurrency — Kakshagram Ecosystem PWA

A mobile-first Progressive Web App (PWA) for family and personal financial tracking inspired by Arthashastra **Pay Yourself First** principles.

## Files
- `index.html` — Single-page shell with inline Web App Manifest, inline Kurrency coin icon SVG, compact header, and fixed bottom 5-tab navigation bar.
- `styles.css` — Bright Golden (`#FFD700` / `#F5B800`) + Deep Maroon (`#4A0404` / `#6B0F1A`) high-contrast mobile-first theme.
- `app.js` — LocalStorage state store, Kosha Split engine, 3-level authority hierarchy, all 5 Snapchat-style tabs, Smart OCR regex parser with duplicate UTR detection, Kurrency Wrapped, and Google Sheets/Drive sync.
- `sw.js` — Offline-first service worker (caches app shell, bypasses external Google Apps Script webhooks).
- `apps-script/Code.gs` — Google Apps Script backend template for syncing `Transactions`, `IOUs`, `Spaces`, `KoshaSplit`, and `AuditLog` to Google Sheets + uploading receipt images to Google Drive.

## Quick Start
1. **Instant offline use**: Double-click `index.html` to run directly in any modern browser.
2. **Full PWA & Service Worker mode**: Serve over `http://localhost` or HTTPS:
   ```powershell
   npx serve .
   # or with Python installed:
   python -m http.server 8080
   ```
3. **Install on phone**: Open in Chrome/Safari and choose **Add to Home Screen**.

## Key Features
- **3-Level Authority Hierarchy**: Tap the top-right `CR · L3` badge to switch between:
  - `L3` — Chief Registrar / Kosha Nayak (`CR`): full control, approvals across all spaces, Kosha Split editing, reserve updates & Audit Log.
  - `L2` — Space Co-Admin (`Ananya`): manage/approve bills inside `Family Ghar`.
  - `L1` — Standard Member (`Rohan`): add bills, view transparency, comment & settle IOUs.
- **5 Snapchat-Style Tabs**:
  1. **Map**: Zero-GPS tag-based Expense Heatmap ↔ Wealth/Asset Map (`Rakshana / Apad-Dhana`, `Artha & Vriddhi`, `Golden Pot`).
  2. **Chats**: Space threads, Pending Bill Approvals, and Udhari/IOU ledger (`Nudge / Remind` & `Mark Settled`).
  3. **Camera (Scan)**: Smart OCR parser (Amount, Bank, Date, UTR/UPI Ref) with real-time duplicate UTR warning, 🟢 Need (`Jeevana`) vs 🔴 Want (`Kama/Play`), and multi-member bill splitting.
  4. **Stories / Discover**: Daily Space transparency rings (turns **Red** when Play/Outings crosses its monthly cap) + **Kurrency Wrapped** (`Jan 1, 2027 → Diwali Padwa 2028`).
  5. **Spotlight**: Vertical visual bill feed with right-side vertical actions (Vault, Q&A Comments, Share, Split/Reimburse).
- **Saved Kosha Split Drawer**: Tap the pie-chart icon in the header.
  - Formula: `Income − Investments − Savings = Spendings`
  - Default 100% allocation (`₹1,00,000/mo`): Dharma `7%`, Tax `10%`, Essentials `24%`, Play `7%`, Golden Pot `5%` (`₹60,000` 12-mo cycle unlock), Skills `11%`, Financial Freedom `26%`, Compulsory Emergency `10%`.

## Connecting Google Sheets + Google Drive
1. Create a new Google Sheet → **Extensions → Apps Script**.
2. Paste `apps-script/Code.gs` and deploy as **Web App** (*Execute as: Me*, *Who has access: Anyone*).
3. Open **Kurrency → Settings (⚙️)**, paste the `/exec` URL, and tap **Sync Now**.
