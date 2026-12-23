---
name: ux-simplifier
description: >-
  Invoke before building or refactoring complex admin forms, configuration flows,
  or interactive workflows (复杂表单、配置向导、管理交互流). Eliminates the "flatten
  database fields into a form" anti-pattern through mental-model design, zero-input
  derivation, forgiving input, progressive disclosure, and calm feedback—acting as
  guardrails and craft principles rather than a rigid single form template.
---

# UX Simplifier: Form & Interaction Simplification Standard

> **Mental Model over Implementation Model; Principles, Not a Single Form Template**:
> Never expose raw backend/database schemas directly as UI inputs. Absorb complexity in code so users do as little typing and guessing as possible—while keeping visual layout, pickers, wizards, and domain-specific interaction metaphors free to fit the product.
> Pair with `clean-ia` for page-level information architecture, visual hierarchy, and platform layout.

---

## 1. Guardrails: Interaction Mistakes to Avoid

1. **No Raw DB-Schema Dumps**: Never flatten backend tables, JSON keys, or foreign-key IDs straight into form fields. Group and sequence controls by the user's **task mental model**, not storage structure.
2. **No Asking What Code Can Derive**: Never force users to manually enter values computable from context, pasted URLs/snippets, upstream selections, or opinionated smart defaults.
3. **No Punishment-First Validation**: Prevent invalid input via smart constraints (steppers, presets, bounded pickers, contextual disabled states with a short reason) and forgiving normalization instead of letting users hit post-submit red error walls.
4. **No Heavy Friction for Micro-Actions**: Never wrap frequent micro-edits (rename, toggle, tag, reorder) in heavy modals—support direct inline manipulation. Never nag users with confirmation `AlertDialog`s for reversible actions; reserve destructive `AlertDialog`s strictly for irreversible high-risk actions with an explicit verb label (e.g., `"Delete Source"`), while still using focused `Dialog`s for create/import/guided setup when background list context isn't needed.
5. **No Missing Labels or Deep Nesting**: Never rely on placeholder text as the sole field label. Avoid nesting secondary accordions or modals more than 2 levels deep.

---

## 2. Curated Simplification Toolbox (Strengths to Draw From)

Combine these techniques to keep workflows effortless without forcing every form into the same rigid mold:

- **Zero-Input Derivation & Smart Defaults (Tesler's Law)**:
  - Auto-parse pasted URLs, connection strings, or config snippets to populate platform, host, domain, or title automatically and remove redundant inputs.
  - Pre-select the common 80% option and cascade template defaults from upstream choices so users refine rather than type from scratch.
- **Forgiving Input (Postel's Law)**:
  - Silently normalize leading/trailing whitespace, casing, common delimiters, and trailing slashes instead of rejecting input.
- **Frequency-Based Progressive Disclosure**:
  - Put the essential core path upfront and tuck rare edge-case overrides into collapsible "Advanced" areas, secondary tabs, or lightweight step wizards—sized to the real workflow rather than an arbitrary field quota.
  - Arrange fields for fast scanning (typically vertical flow, while allowing natural paired inputs, inline test actions, visual preset grids, or live side-by-side preview configurators whenever they clarify the task).
- **Recognition-First Semantic Controls**:
  - Prefer clickable visual cards, preset chips, segmented controls, searchable comboboxes, steppers, or interactive previews over free-text entry or buried dropdowns whenever options are finite or visual.
- **Direct Manipulation & Calm Feedback**:
  - Bind full-row hit targets to labels, checkboxes, radios, and switches (`<label>`).
  - Auto-save standalone preference switches cleanly; use **Optimistic UI** (rollback + error Toast on failure) for frequent lightweight actions; offer Toast + `Undo` for reversible actions.
  - Support natural keyboard flow (`Enter` to submit, `Esc` to dismiss, logical `Tab` order, command shortcuts on power workflows).

---

## 3. Pragmatic Workflow

- **Complex forms or major workflow redesigns** (involving field removal, default trade-offs, or multi-step restructuring): briefly share a **Simplification Summary** (what was auto-derived/removed, what is deferred/progressive, and the core interaction choices) and align with the user before writing code.
- **Straightforward or already-settled tasks**: apply these guardrails and principles directly without unnecessary ceremony, and follow the active repository's UI primitive conventions.
