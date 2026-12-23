# Platform Ergonomics & Native Feel

Core IA guardrails (domain-first structure, visual clarity, 5 UI states, header-content alignment) are **universal**. Adapt **shell width, ergonomic density, input model, secondary surfaces, and primary CTA reach** so each app feels native to its platform—while leaving visual personality and layout creativity free to match the product.

Identify the active platform profile in Step 0:

---

## Platform Matrix

| Dimension | 1. Consumer Web (Content / Media / Storefront) | 2. Admin / SaaS Web App (Console / Workspace) | 3. Desktop App (macOS / Windows / Electron) | 4. Mobile App / Responsive H5 (iOS / Android) |
| :--- | :--- | :--- | :--- | :--- |
| **User Mindset** | Browse, discover, immerse, consume | Search, compare, configure, batch-triage | High-frequency productivity, multitasking, keyboard-first | On-the-go, **one-handed thumb ergonomics**, 1 task per screen |
| **Navigation & Width** | Top navbar; **centered max-width** (`1200px–1440px`), long-form reading `680px–760px` | Persistent left sidebar; fluid full-width data views (optional centered `max-w-[1600px]` on ultrawide); bounded symmetrically centered (`mx-auto max-w-4xl`/`5xl`) settings/reading pages | Native sidebar + full-width toolbar; **100% fluid `w-full` panes** (never left-capped `max-w-*` leaving dead right space), adaptive `auto-fill` grids, and **Master-Detail 2/3-pane splits** filling the window; only standalone single-column settings/reading use symmetric `mx-auto` bounds | **Bottom Tab Bar (3–5 tabs)** + minimal top bar; full-width single column, no horizontal scroll |
| **Density, Type & Hit Targets** | Generous breathing room, media/story-led; comfortable reading scale | Medium-high density, crisp tables & KV strips; comfortable web hit targets (`32px–40px`) | **High-craft productivity density**, compact lists, resizable panes & pointer precision | **Low density, large touch targets**: min **`44×44pt` (iOS) / `48×48dp` (Android)**; generous tap spacing |
| **Shortcuts & Hover** | Subtle card hover elevation/preview | **Hover-reveal row/card actions** + `⌘K` / `/` shortcuts | **Full keyboard flow + right-click Context Menu** + drag/marquee multi-select | **No hover exists!** Never hide essential actions behind hover; use visible `...` menu or swipe actions |
| **Detail & Edit Surface** | Dedicated detail page, `Popover`, or `Centered Dialog` | `Inline edit` & `Popover` (micro-edits/filters), `Expandable Row` (row metadata), `Centered Dialog` (create/import/focused setup), `Right Drawer` (only when preserving list context across sequential edits), `Sub-page` (complex flows) | `Centered Dialog` (create/connect/settings), `Popover` (quick controls), and persistent `Master-Detail / Right Inspector pane` (avoid stacking slide-over Drawers over workspaces that already use split panes/sidebars) | **Full-screen Push navigation** or **Bottom Sheet**; never use narrow desktop right-drawers |
| **Primary CTA Slot** | Hero focal zone or card footer | Page header top-right (global) / form bottom-left / modal bottom-right | Window toolbar / dialog bottom-right (macOS primary on right; Windows legacy primary on left) | **Bottom thumb zone** (sticky full-width bottom bar or bottom-right FAB); top-right only for lightweight Done/Save |
| **Cards & Forms** | 2–5 col poster/media grid + hero banner | Tables for comparison; single-column settings cards; paired short fields may share a row | Compact grouped controls; instant apply where safe | **1–2 col grid** or full-width horizontal cards; **strictly single-column forms** (never cram 2 inputs per row on small screens) |

---

## Responsive Web Rules (Hybrid Consumer + Admin Apps)
- When a web app serves both **desktop and mobile viewports**:
  - Below `md` (`< 768px`), automatically transition **Desktop Right Drawer / Popover / multi-pane Inspector → Bottom Sheet or Full Page**, **Hover-reveal actions → persistent `...` trigger**, **multi-field form rows → single-column stack**, and **sidebar → slide-over drawer or bottom nav**.
- Never apply a left-anchored `max-w-*` cap (without `mx-auto`) beneath a full-width window/page header—it misaligns right-edge controls and leaves dead space on the right; keep data views/grids 100% fluid (`w-full`) in desktop windows and use symmetric margins (`mx-auto`) whenever a settings or reading view intentionally bounds its width.
