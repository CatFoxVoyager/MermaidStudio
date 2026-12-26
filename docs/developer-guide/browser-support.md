# Browser Support (Developer Guide)

Technical detail behind the user-facing **[Browser support](../../README.md#-browser-support)**
section in the README. Scope: why the floor exists, how it is locked, what the
v2.0 E2E gate covers, and what the planned long-term fix is. Written for
Phase 24 / VAL-02 (decision D8); the delivery-gate wording and the WebKit debt
record were updated for the Mermaid 13 / web 4.0.0 delivery (Phase 55).

## Build target

- `vite.config.ts` sets `build.target: 'esnext'` (the `build:` block,
  `vite.config.ts:84`).
- The value is **locked by a guard test**:
  [`src/constants/__tests__/buildTarget.test.ts`](../../src/constants/__tests__/buildTarget.test.ts)
  reads the config as text and asserts the `esnext` target inside the `build:`
  block. Lowering the floor fails the unit suite. Per decision D8 the guard's
  job is to **LOCK** the target, not to change it.
- The committed Playwright ×3 browser matrix (chromium, firefox, webkit) is
  locked by the same guard test against silent narrowing.

## Why the floor is ES2024

Mermaid 13's distribution ships modern (ES2024-era) JavaScript syntax, so the
app's effective language floor is the mermaid floor regardless of what our own
sources compile to. There is **no transpilation or polyfill fallback** for
mermaid's modern syntax in this app: lowering `build.target` would not restore
compatibility on older browsers — mermaid 13 itself would still ship modern
syntax — it would only move the failure later. `esnext` passes modern syntax
through untouched, which keeps the build honest about the real floor.

## E2E browser matrix and the v2.0 delivery gate

`playwright.config.ts` declares exactly three projects — **chromium**,
**firefox**, **webkit** — and the config guard keeps that matrix from being
silently narrowed.

The **v2.0 delivery gate is Chromium + Firefox green**: the `chromium` and
`firefox` projects carry the desktop and mobile-viewport suites, and both are
proven on the v2.0 specs. **WebKit is not a green v2.0 gate.** Playwright's
webkit build ≈ Safari 17.4+, so WebKit remains the runtime proof for the
Safari/macOS floor once its known debt (below) is fixed; until then the Safari
minimum in the README is a declared version floor, not an E2E-verified claim.

## Known WebKit debt (v2.0 gate)

These failures are recorded, **not fixed in v2.0**:

| Spec | Failure |
|------|---------|
| `tests/e2e/tests/diagram-features/basic-diagram-creation.spec.ts` — "should handle invalid mermaid syntax gracefully" | Fails on WebKit only; green on Chromium and Firefox |
| `tests/e2e/tests/diagram-features/basic-diagram-creation.spec.ts` — "should switch between tabs" | Fails on WebKit only; green on Chromium and Firefox |
| `tests/e2e/tests/user-flows/v18-shapes-and-templates.spec.ts` — "renders all 53 canonical shapes and switches through all 53 shapes in Visual Editor" | Fails on WebKit only; green on Chromium and Firefox |
| `tests/e2e/tests/settings/ui-scale-alignment.spec.ts` — "le sélecteur de formes reste sous son déclencheur à l'échelle 0.8 / 1.25" | Branch-only 4 px ShapeToolbar shift in the shape-picker placement; not present on `main` |

The first three are pre-existing on `main`. The fourth appeared on this branch
and is likewise out of scope for the v2.0 delivery. None of them changes the
Chromium + Firefox gate, and no doc should describe WebKit as green until the
debt is paid down.

## iOS ≤ 17.3 behavior

iOS ≤ 17.3 (Safari ≤ 17.3) is **below the floor**. There is no graceful
degradation: the app bundle fails to parse and the app does not load — no
partial functionality. This is stated in the README rather than hidden behind
"older browsers may experience glitches", because the failure mode is a parse
error, not cosmetic drift.

## The real fix: FR-03

The planned long-term fix for pre-ES2024 browsers is **FR-03 — dynamic
`import('mermaid')`** so the app itself can boot and show a degradation message
even when mermaid cannot load. It is deferred to v2 (see REQUIREMENTS.md). The
iOS ≤ 17.3 statement above points here as the real future fix; a lower build
target is explicitly not the fix.

*Updated: 2026-12-25*
