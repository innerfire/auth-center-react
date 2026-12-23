---
name: clean-ia
description: >-
  Invoke before building or refactoring any list view, card grid, dashboard, workspace,
  form, or settings/config page (列表页、卡片网格、仪表盘、工作台、表单页、设置/配置页).
  Provides domain-first information architecture, non-negotiable UX/visual guardrails,
  and a curated craft toolbox—preventing common design pitfalls while keeping layout,
  personality, and creative expression open to each product's domain.
---

# Clean IA: Guardrails & Craft Toolbox

> **Floor, Not Ceiling (Guardrails + Craft Toolbox, Never a Cookie-Cutter Template)**:
> Rules here prevent bad UX and layout mistakes—they are **not** a single universal template. Layout structure, visual rhythm, typography voice, density, and interaction metaphors must grow out of the product's **domain, content, and brand**. Never flatten every screen into the same monochrome SaaS box.
> For form/workflow mental-model reduction and zero-input derivation, pair with `ux-simplifier`.

---

## 0. Domain, Task & Character First (Highest Priority)
Before picking components or styling, ground the design in what makes *this* screen distinct:
- **Target platform & ergonomics**: Identify Consumer Web, Browser SaaS/Admin, Desktop App, or Mobile/H5 via [platform-adaptation.md](./references/platform-adaptation.md) so shell width, density, hover/touch behavior, and CTA placement feel native.
- **Primary task, frequency & data scale**: Why is the user here (discovering media, monitoring live runs, batch triage, creative editing, one-time setup)? Give the primary task center stage and design for **actual volume** (e.g., 3 items don't need filter bars, pagination, or heavy toolbars). Never crowd conflicting mindsets into one viewport.
- **Domain character & creative direction**: Choose a layout and aesthetic voice tailored to the domain—such as a Bento/modular showcase, dense split workbench, visual live-preview studio, editorial canvas, or telemetry cockpit—rather than defaulting to a generic card stack.
- **Close the real business loop**: Integrations/credentials (API keys, proxies, AI providers, MCP servers) need a complete loop (**input → validate/test connectivity → clear live status**). High-impact global/security toggles must clearly display active state and scope.

---

## 1. Non-Negotiable Guardrails (Mistakes Never to Make)
1. **Hierarchy & Surface Clarity**: Pass the **Squint Test** (the primary content or primary CTA pops first). Never nest bordered cards inside cards; maintain distinct surface elevation layers (especially in dark mode: canvas → surface → control) so elements never melt into flat black. Use `tabular-nums` for numeric comparisons.
2. **Copy & Noise Control**: Never print redundant helper text under self-explanatory labels (`Name: Please enter name`); never double-up both a `?` tooltip and inline helper text on the same field; keep placeholders as format hints (`example@domain.com`), not instructional sentences; never repeat `Alert` boxes inside cards or forms. *(Concise inline notes are still encouraged when explaining critical side effects, security/billing scope, or essential context.)*
3. **Media & Card Sanity**: Never place illegible raw text directly on imagery (add a scrim or frosted backing). Enforce consistent aspect ratios (`object-cover`) and broken-image fallbacks within a grid. If an entire card is clickable, give clear hover/focus feedback and never add a redundant "View details" button pointing to the same target. Keep sibling cards scannable rather than dumping unstructured metadata walls.
4. **Platform Width & Header-Content Alignment**:
   - **Desktop Apps (macOS / Windows / Electron)**: The window *is* the container. Keep data views, card grids, tables, toolbars, and workbenches **fluid `w-full`** with symmetric padding and width-adaptive grids (`repeat(auto-fill, minmax(...))` or responsive columns)—**never** cap them with a left-anchored `max-w-*` leaving an empty dead strip on the right.
   - **Header-Content Alignment Invariant**: Whenever a pane or window header spans `w-full` with right-aligned actions, the toolbar, search bar, and grid/list beneath it must share that same right boundary—never leave header buttons floating over empty dead space.
   - **Bounded Reading / Settings Width**: Whenever a single-column settings, form, or reading view intentionally caps line width (on Web or wide Desktop), use **balanced symmetric margins (`mx-auto`)** or a purposeful **2-pane split**—never a lopsided left-capped box beneath a full-width header.
5. **Action Clarity & Persistence Consistency**: Keep one unmistakable primary CTA per focus region (never muted/disabled-looking); isolate destructive actions away from primary CTAs. Keep **save/persistence semantics consistent** across sibling tabs or views (don't unpredictably mix silent auto-save, bottom Save bars, and inline Confirm buttons).
6. **Secondary Surface Anti-Patterns**: Never force every detail, create flow, or config into a `Drawer`, and never stack modals. Use [component-selection.md](./references/component-selection.md) to match context dependency and task weight across `Inline`, `Popover`, `Expandable Row`, `Dialog`, `AlertDialog`, `Drawer`, `Split Inspector`, and `Sub-page`.
7. **5 UI States & Accessibility Floor**: Handle **Empty** (clear guidance + direct CTA), **Loading** (layout-matched skeleton/placeholder to avoid CLS), **Error** (cause + retry), **Extreme** (long text wrap/truncation, broken media fallback, single/many items), and **Ideal**. Meet baseline a11y: comfortable hit targets (≥ `40×40px` web / `44pt–48dp` touch), never convey status by color alone, visible keyboard focus rings, ≥ `4.5:1` text contrast, and `prefers-reduced-motion`.

---

## 2. Curated Craft Toolbox (Strengths to Combine Freely)
Proven design techniques to adapt to your domain—mix, tune, or evolve as the product demands:
- **Typography & Spatial Rhythm**: Tighter line-height on headings, airier leading on body copy (`max-w-[60ch]` for prose comfort), 3+ clear hierarchy tiers, and a consistent spacing rhythm—while freely choosing scale, density, and visual voice.
- **Progressive Layering**: Separate mutually exclusive top-level view slices (`Tabs` / segmented nav) from composable filters; avoid multi-row filter walls pushing primary content below the fold; surface high-signal attributes upfront and route secondary depth to the best-fitting surface.
- **Instant Feel & Safety Net**: Target `< 400ms` perceived feedback (Doherty Threshold); apply **Optimistic UI** with clean rollback + error Toast for low-risk mutations; execute reversible actions immediately with Toast `Undo` (reserving `AlertDialog` strictly for irreversible destruction, while still using centered `Dialog` for focused create/import/setup flows); preserve long-form drafts.
- **Functional Motion & Ergonomics**: Use subtle, causal motion (`150ms–250ms`, `ease-out` enter / `ease-in` exit) to reinforce spatial continuity; honor familiar shortcuts (`Esc` closes overlays, `/` or `⌘K` searches, `Enter` submits) and persist user view/sort choices; keep primary/footer action placement consistent within the same product.

---

## 3. Lightweight Pre-Code Design Check
Before writing frontend code, report concisely (in the user's language) in **3 short bullets**:
1. **Domain & Visual Direction**: Primary user task, platform profile, and the domain-tailored layout/aesthetic approach.
2. **Surfaces & Loop Closure**: Chosen primary & secondary surfaces (`Inline`, `Popover`, `Expandable Row`, `Dialog`, `Drawer`, `Split Inspector`, `Sub-page`) and *why* they fit better than alternatives, plus how the business loop closes.
3. **Guardrails Covered**: Key pitfalls avoided (alignment, clutter, 5 UI states, feedback/a11y).
