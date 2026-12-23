# Component Selection Decision Matrix

> **A Decision Toolbox, Not a Closed Catalog**: Use this guide to match **real user intent and context dependency** to the right UI container or control—and feel free to combine patterns or adopt domain-native metaphors (Bento showcases, live-preview studios, visual canvases, command palettes) whenever the task benefits.

---

## 1. Data Display Containers (Card vs. Table vs. List vs. KV)

| Data Shape & User Goal | Use | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Visual/cover-driven browsing or rich modular items** (media, templates, showcases, Bento modules) | **Card / Bento Grid** | Visual hierarchy and independent scanning. Avoid forcing pure multi-column comparison records into uniform text cards. |
| **Multi-attribute comparison, sorting, batch ops** (sources, users, jobs, logs) | **Table** | Vertical column alignment maximizes comparison speed. Avoid using cards when users scan column-by-column. |
| **Simple linear items** (notifications, search results, history, reorderable queues) | **Compact List** | Lighter than a table, denser than cards; ideal for 1–3 key fields per row. |
| **Single-entity read-only summary / live metrics** (runtime stats, detail header) | **Key-Value Grid / Stat Strip** | Clean and scannable. **Never** use disabled inputs to display read-only data. |

---

## 2. Detail & Editing Surfaces (3-Question Lens & Full Surface Spectrum)

Before picking a container, evaluate **3 orthogonal questions** (never default everything to a Drawer):
1. **Does the user need simultaneous background/list context?**
   - **No** (create, import, connect provider/MCP, auth, confirmation) → **`Dialog` / `AlertDialog`** (centered attention) or **`Full Page`** (long workflow) — **not** a Drawer.
   - **Yes, with frequent row-to-row switching** → **`Master-Detail / Split Inspector`** (persistent pane) or **`Right Drawer`** (transient inspection).
   - **Yes, for a quick glance or light tweak** → **`Inline Edit`**, **`Popover / HoverCard`**, or **`Expandable Row`**.
2. **Does the task require blocking atomic focus (modal) or non-blocking coexistence?**
   - Atomic create/import/connect/confirm → **`Dialog` / `AlertDialog`**.
   - Non-blocking filters, previews, or property tweaks → **`Popover`**, **`Expandable Row`**, **`Split Inspector`**, or **`Drawer`**.
3. **What is the payload size & dwell time?**
   - Single field → `Inline`; 2–5 light items → `Popover` / `Expandable Row`; focused short/medium task (~1–6 fields or 2–3 step wizard) → `Centered Dialog`; list-adjacent medium inspection → `Right Drawer` / `Split Inspector`; multi-tab, long, or URL-shareable flow → `Full Page`.

| Pattern | Best For | Avoid / Anti-Pattern |
| :--- | :--- | :--- |
| **Inline Edit** | Single-field micro-edits (rename, status toggle, tag, reorder) directly in place. | Multi-field validation, cross-field dependencies, or complex explanations. |
| **Popover / HoverCard** | Light `More Filters`, date/color/status pickers, quick copy/share, compact hover summaries. | Scrolling content, long reading, or forms with a primary Submit/Save button. |
| **Expandable Row / Collapsible** | Secondary row metadata, child items, error logs/stack traces, or a few optional overrides inline. | Expanded content heavier than the parent row or multi-section editing forms. |
| **Centered Dialog (Task Modal)** | Focused atomic flows where background context is unneeded: **create/add resource, import, connect provider/MCP, single-purpose config, or 2–3 step lightweight wizards** (`sm`/`md`/`lg` widths). | Tasks requiring simultaneous reference to the underlying list, or multi-screen forms; **never** stack modals. |
| **AlertDialog (Destructive Confirmation)** | Strictly **irreversible high-risk actions** (permanent delete, reset, unlink) forcing one explicit decision. | Any reversible action (execute immediately and offer a Toast with `Undo` instead). |
| **Right-Side Drawer / Sheet** | Inspecting or sequentially editing medium records **while keeping the underlying list visible**, or live-preview config affecting the canvas behind it. | **Never** use for create/new flows, standalone tasks independent of the list, tiny 1–3 field forms, or desktop workbenches that already have a right sidebar/split pane. |
| **Master-Detail / Split Inspector** | High-frequency switching between a list and full details/properties (inbox, tasks, node inspector, desktop workspace). | Low-frequency occasional inspection (wastes permanent horizontal space). |
| **Full Page / Sub-route** | Complex multi-tab details, global settings, long forms, or deep-linkable workflows needing browser history and safe backdrop immunity. | Quick, a-few-seconds actions that unnecessarily break user flow. |

---

## 3. Navigation, Switching & Disclosure (Tabs vs. Segmented vs. Filter vs. Collapsible)

| Switching Semantics | Use | Key Distinction |
| :--- | :--- | :--- |
| **Sibling view slices or core data states** (General / AI / Search; All / Active / Failed) | **Tabs** | Switches an entire view slice (2–5 items). |
| **Mutually exclusive mode or short single-value pick** (Grid/List, 15m/30m/1h, Standard/Adult) | **Segmented Control** | 2–4 short options that immediately switch display mode or replace a tiny dropdown. |
| **Composable multi-criteria narrowing** (keyword + category + status + date) | **Search + Filter Bar** | Multiple combinable criteria with clear reset. |
| **Low-frequency advanced options / optional overrides** (advanced runtime params, custom proxy) | **Collapsible / Accordion** | Hidden by default to keep above-the-fold clean. |

---

## 4. Inputs & Feedback Controls

- **`Switch` vs. `Checkbox` (Persistence Intent)**:
  - **Immediate effect on toggle** → `Switch` (auto-saves instantly, e.g., enable service, dark mode).
  - **Deferred effect (requires clicking Save/Submit)** or **multi-select** → `Checkbox`. Never mix instant `Switch`es and deferred text inputs in the same block without clear persistence cues.
- **Single-choice selection heuristics (prefer recognition over recall)**:
  - `2–4` compact options → `Segmented Control`, `Radio Group`, or visual preset tiles (prefer flat visibility over hiding behind a dropdown).
  - `5–8` options → `Select` (or visual cards when options have rich previews/descriptions).
  - `> 8` options (or searchable) → `Combobox` or command-style picker.
- **Feedback by severity**:
  - Lightweight confirmation / reversible action → **Toast** (with `Undo` when reversible)
  - Field validation error → **Inline message** directly under the input
  - Page-level blocking warning → **Top `Alert` banner** (keep to 1 per page)
