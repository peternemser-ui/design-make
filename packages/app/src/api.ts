/**
 * @dm/app contract — copied verbatim from the shared build conventions:
 *
 * ### @dm/app
 * Vite 6 + React 19 + Tailwind v4 (@tailwindcss/vite) + three ^0.170.0 (+ @types/three).
 * Dep list frozen to exactly that + typescript ~5.6.3, @vitejs/plugin-react ^4.3.4,
 * @types/react(-dom) ^19. Own tsconfig + vite.config.ts with aliases @dm/* →
 * ../<pkg>/src/index.ts and @examples → ../../examples.
 * BEFORE any UI code: invoke Skill "frontend-design:frontend-design" and follow it —
 * this is a flagship design deliverable ("revolutionary", the owner said: one-stop
 * shop, great design).
 * Views: (1) Library + "New design" wizard flow rendering WizardSchema forms
 * dynamically with live help; (2) Studio: three.js viewport (meshes from SolidMesher,
 * material-tinted, hand-rolled orbit controls or three OrbitControls, exploded-view
 * slider offsetting parts along CoM-outward vectors, click-select → inspector editing
 * dims/material/finish with re-validate on change), structure panel (CheckReport,
 * pass/warn/fail with the basis text), (3) Buy: nesting diagrams (SVG of each
 * purchased sheet/stick with placed cuts), shopping list by retailer with outbound
 * links + CSV download via Blob, cost breakdown chart (pure SVG bars, no chart lib);
 * (4) Make: RFQ preview + download, instruction-kit JSON download. Light+dark,
 * localStorage in try/catch, keyboard accessible. Low-poly performance: no shadows,
 * flat-ish lighting, 32-segment lathes max — must stay smooth under software WebGL.
 */
import type { Design } from '@dm/core';

/** The four stations of the workflow, in order. */
export type AppView = 'library' | 'studio' | 'buy' | 'make';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/** A design in the library: one of the committed examples or a user design. */
export interface LibraryEntry {
  design: Design;
  source: 'example' | 'user';
  /** Example edited this session; changes live in memory until saved as a copy. */
  dirty?: boolean;
}

/** Result wrapper for derived pipelines that may throw while siblings evolve. */
export type Safe<T> = { ok: true; value: T } | { ok: false; error: string };
