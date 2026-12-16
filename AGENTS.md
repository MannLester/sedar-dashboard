# SEDAR Fleet Operations ERP — UI & Design System Guidelines

You are building the **SEDAR Tug Services Corp. Fleet Operations ERP** (Next.js / React + Tailwind CSS). Every page, layout, and UI component you generate or modify MUST strictly follow this **Light-Mode Maritime Brand Style Guide**, unifying the ERP with the official SEDAR public brand identity while preserving crisp daytime legibility.

---

## 1. Core Brand Aesthetic
- **Theme:** Clean, modern **Light Mode** workspace anchored by a **Deep Maritime Navy** sidebar and focal KPI elements.
- **Visual Tone:** Authoritative, high-contrast maritime operations UI—crisp white cards over a cool slate-tinted canvas, paired with warm **SEDAR Amber/Gold** accents.
- **Consistency Rule:** Never introduce off-brand colors (such as generic purple, neon orange, or brown badges). Stick strictly to the tokens below.

---

## 2. Color Palette & Design Tokens

### Surfaces & Backgrounds
- **App Canvas (`--bg-canvas`):** `#F4F7FA` (Main workspace background)
- **Card & Input Surface (`--bg-surface`):** `#FFFFFF` (KPI cards, filter bars, vessel cards, tables, modals)
- **Sidebar / Navigation Rail (`--bg-sidebar`):** `#091829` to `#0E233A` (Dark maritime navy)
- **Sidebar Active Item (`--bg-sidebar-active`):** `#17324F` with `#F59E0B` left indicator or subtle highlight
- **Hero / Featured KPI Card (`--bg-navy-card`):** `#0E233A` with `#FFFFFF` text (used for the primary summary card, e.g., "Total Vessels")
- **Card Border (`--border-subtle`):** `#E2E8F0` (`1px solid`)
- **Input Border (`--border-input`):** `#CBD5E1` (`1px solid`, focus ring `#F59E0B`)

### Brand & Accent Colors
- **Primary Brand Accent (`--accent-amber`):** `#F59E0B` (Hover: `#D97706`) — Primary CTA buttons (`+ Add Vessel`, `Save`), active step indicators, and directional arrow highlights (`→`).
- **Warm Amber Tint (`--accent-amber-soft`):** `#FEF3C7` with `#B45309` or `#92400E` text — Eyebrow labels and warning badges.

### Typography Colors
- **Primary Ink (`--text-primary`):** `#0E233A` (Page titles, vessel names, KPI values, table headers)
- **Secondary Ink (`--text-secondary`):** `#475569` (Subtitles, port locations, descriptions)
- **Muted Ink (`--text-muted`):** `#64748B` (Breadcrumbs, placeholders, helper captions)

### Semantic Status Colors
- **Available / All Clear:** Text `#0F766E` on `#CCFBF1` pill; indicator dot `#14B8A6`
- **On a Job / Active:** Text `#1D4ED8` on `#DBEAFE` pill; indicator dot `#2563EB`
- **Needs Attention / Warning:** Text `#92400E` on `#FEF3C7` pill; indicator dot `#F59E0B` *(Always use SEDAR Amber—never reddish-brown)*
- **Critical / Out of Service:** Text `#B91C1C` on `#FEE2E2` pill; indicator dot `#EF4444` *(Reserve strictly for urgent compliance/safety failures)*

---

## 3. Typography Rules
- **Font Family:** `Plus Jakarta Sans` (fallback: `Inter`, `sans-serif`).
- **Tabular Numbers:** Always apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to KPI numbers, vessel counts, coordinates, fuel/hour metrics, and table columns.
- **Section Eyebrow:** `11px` (`text-[11px]`), `font-bold`, `uppercase`, `tracking-[0.1em]`, colored in **Amber (`#D97706`)** (e.g., `FLEET OPERATIONS · VESSEL DIRECTORY`).
- **Page Heading (H1):** `28px–32px` (`text-3xl`), `font-bold`, `tracking-tight`, `#0E233A`.
- **Card / Vessel Title (H3):** `18px` (`text-lg`), `font-bold`, `#0E233A`.
- **Body & Table Text:** `13px–14px` (`text-sm`), `font-normal` / `font-medium`, `#475569`.

---

## 4. Layout & Component Patterns
- **Persistent Sidebar (`240px–260px`):** Fixed dark navy (`#091829`) rail with the SEDAR wave-and-vessel logo, uppercase section dividers (`OVERVIEW`, `FLEET`, `RECORDS & RESOURCES`), live status dots beside each vessel, and a navy CTA pill (`View all vessels`).
- **Bento KPI Row:** 4-column responsive grid (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`):
  - **Card 1 (Lead Metric):** Solid `#0E233A` background, white text, subtle white watermark icon.
  - **Cards 2–4 (Operational Breakdown):** `#FFFFFF` background, `1px solid #E2E8F0` border, `#0E233A` value, `#64748B` subtext.
  - **Signature Motif:** Every KPI card MUST include a large, low-opacity (`opacity-[0.06]`) geometric line icon positioned in the top-right/bottom-right corner (e.g., ship, checkmark, activity pulse, alert triangle).
- **Search & Filter Toolbar:** Full-width horizontal bar with rounded (`8px`) white inputs (`#FFFFFF`, `border-[#CBD5E1]`), left search input, status/attention dropdowns, sort selector, and grid/list view toggles.
- **Vessel & Directory Cards:**
  - `12px–16px` border radius (`rounded-xl`), `#FFFFFF` background, `1px solid #E2E8F0` border, subtle shadow (`shadow-xs`).
  - Top media header with soft sky-slate backdrop (`#E2E8F0` / `#EFF6FF`) and a floating status pill in the top-right corner.
  - Card footer separated by a clean divider or spacing: left text action (`View full details` in `#0E233A` with an `#F59E0B` `→` arrow) and right status badge (`All clear` or `X needs attention`).
- **Buttons:**
  - **Primary CTA:** `bg-[#F59E0B] hover:bg-[#D97706] text-white font-semibold rounded-lg px-4 py-2 transition-colors`
  - **Secondary CTA:** `bg-white hover:bg-slate-50 text-[#0E233A] border border-[#CBD5E1] font-medium rounded-lg px-4 py-2`
  - **Dark Navy CTA (Sidebar/Special):** `bg-[#17324F] hover:bg-[#1E4063] text-white font-medium rounded-lg`

---

## 5. Implementation Checklist for Every New View
1. Use `#F4F7FA` for the page wrapper and `#FFFFFF` with `border-[#E2E8F0]` for all content cards and data tables.
2. Include an uppercase `#D97706` eyebrow above the main `#0E233A` `H1` page title.
3. Ensure all attention/warning indicators use `#F59E0B` / `#FEF3C7` instead of red or brown.
4. Keep spacing airy (`p-6` page padding, `gap-4` or `gap-6` grid gaps) and avoid heavy drop shadows.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->


## Shared status badges

All operational status labels must use `StatusBadge` from `@/components/status-badge`. Supply the untranslated status key through `status`; translated/custom wording belongs in children. Semantic tones are centralized in `src/lib/status-tone.ts` and presentation in `status-badge.module.css`. Reuse the existing tokens: teal clear/completed, blue active/received, amber attention/submitted/low stock, red critical/expired, slate draft/unknown. A tone override is allowed only when domain context requires it. Do not introduce page-specific status pill CSS, uppercase transforms, inline colors, or new badge dimensions. Status badges must retain text alongside the decorative dot; color alone is insufficient. Add new status keys to the central mapping and verify both dashboards when a status is shared. Numeric KPI selection colors remain independent of record status semantics.
