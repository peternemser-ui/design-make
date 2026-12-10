/**
 * Orthographic part drawings as self-contained SVG.
 *
 * Views project part-LOCAL coordinates (model.ts conventions):
 *   front — viewer at +z: u = x (rightward), v = y (upward)
 *   top   — viewer at +y: u = x,            v = z
 *   side  — viewer at +x: u = z,            v = y
 *
 * Drafting conventions implemented:
 *   - visible edges solid, hidden detail dashed (stroke-dasharray on the
 *     element itself so fragments survive recombination into RFQ pages)
 *   - holes drawn as circles in the face-on view (dashed when the opening is
 *     on the far face and blind), and as dashed depth rectangles in edge-on
 *     views; hole diameters labelled ⌀
 *   - dados/rabbets/slots drawn as their projected rectangles — solid in
 *     their face-on view, dashed elsewhere; slot (u,v) is treated as the slot
 *     CENTRE (documented assumption)
 *   - miters and roundovers are not geometric in these projections; they are
 *     listed in the footer notes line instead
 *   - overall width/height dimension lines with filled arrowheads and mm
 *     labels; auto scale-to-fit with a "Scale 1:n" note (opts.scale, px/mm,
 *     overrides the fit)
 *
 * Output is deterministic: identical inputs produce identical strings. All
 * strokes/fills use currentColor so drawings render in light and dark themes.
 * Groups use class names (not ids) so several drawings can share a document.
 */
import type { BoardFace, Feature, PartInstance, SolidSpec, Vec3 } from '@dm/core';
import type { DrawingOpts, PartDrawingFn } from './api.js';
import { profileSection } from './section.js';

type View = DrawingOpts['view'];

interface P2 {
  u: number;
  v: number;
}

type Prim =
  | { t: 'poly'; pts: P2[]; hidden: boolean }
  | { t: 'circle'; c: P2; r: number; hidden: boolean; label?: string }
  | { t: 'line'; a: P2; b: P2; hidden: boolean };

/* ------------------------------ projections ------------------------------ */

const VIEW_PROJ: Record<View, (p: Vec3) => P2> = {
  front: (p) => ({ u: p.x, v: p.y }),
  top: (p) => ({ u: p.x, v: p.z }),
  side: (p) => ({ u: p.z, v: p.y }),
};

const VIEW_AXIS: Record<View, 'x' | 'y' | 'z'> = { front: 'z', top: 'y', side: 'x' };
const NEAR_FACE: Record<View, BoardFace> = { front: 'front', top: 'top', side: 'right' };
const FAR_FACE: Record<View, BoardFace> = { front: 'back', top: 'bottom', side: 'left' };
const FACE_AXIS: Record<BoardFace, 'x' | 'y' | 'z'> = {
  top: 'y',
  bottom: 'y',
  front: 'z',
  back: 'z',
  left: 'x',
  right: 'x',
};

/** Numbers in output: ≤2 decimals, trailing zeros dropped, no -0. */
function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* --------------------------- face coordinate maps -------------------------- */

/**
 * Map a face-local (u, v, w) to part-local 3D, where w is depth INTO the
 * solid from the face. Face frames per model.ts: top/bottom use u→x, v→z;
 * front/back use u→x, v→y; left/right use u→z, v→y.
 */
function faceToLocal(face: BoardFace, ext: Vec3, u: number, v: number, w: number): Vec3 {
  switch (face) {
    case 'top':
      return { x: u, y: ext.y - w, z: v };
    case 'bottom':
      return { x: u, y: w, z: v };
    case 'front':
      return { x: u, y: v, z: ext.z - w };
    case 'back':
      return { x: u, y: v, z: w };
    case 'left':
      return { x: w, y: v, z: u };
    case 'right':
      return { x: ext.x - w, y: v, z: u };
  }
}

/** Full u/v extent of a face. */
function faceUV(face: BoardFace, ext: Vec3): { U: number; V: number } {
  switch (face) {
    case 'top':
    case 'bottom':
      return { U: ext.x, V: ext.z };
    case 'front':
    case 'back':
      return { U: ext.x, V: ext.y };
    case 'left':
    case 'right':
      return { U: ext.z, V: ext.y };
  }
}

function extentAlong(ext: Vec3, axis: 'x' | 'y' | 'z'): number {
  return ext[axis];
}

/* ------------------------------- primitives ------------------------------- */

function rectPrim(a: P2, b: P2, hidden: boolean): Prim {
  const u0 = Math.min(a.u, b.u);
  const u1 = Math.max(a.u, b.u);
  const v0 = Math.min(a.v, b.v);
  const v1 = Math.max(a.v, b.v);
  return {
    t: 'poly',
    pts: [
      { u: u0, v: v0 },
      { u: u1, v: v0 },
      { u: u1, v: v1 },
      { u: u0, v: v1 },
    ],
    hidden,
  };
}

/** Project a part-local box (two corners) into the view as a rectangle. */
function boxPrim(min: Vec3, max: Vec3, view: View, hidden: boolean): Prim {
  return rectPrim(VIEW_PROJ[view](min), VIEW_PROJ[view](max), hidden);
}

/** A face-frame box (u0..u1 × v0..v1, depth w into the face) projected into the view. */
function faceBoxPrim(
  face: BoardFace,
  ext: Vec3,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  depth: number,
  view: View,
  hidden: boolean,
): Prim {
  const c0 = faceToLocal(face, ext, u0, v0, 0);
  const c1 = faceToLocal(face, ext, u1, v1, depth);
  const min = { x: Math.min(c0.x, c1.x), y: Math.min(c0.y, c1.y), z: Math.min(c0.z, c1.z) };
  const max = { x: Math.max(c0.x, c1.x), y: Math.max(c0.y, c1.y), z: Math.max(c0.z, c1.z) };
  return boxPrim(min, max, view, hidden);
}

/* -------------------------------- features -------------------------------- */

function featurePrims(f: Feature, ext: Vec3, view: View, notes: string[]): Prim[] {
  switch (f.kind) {
    case 'hole': {
      const axis = FACE_AXIS[f.face];
      const through = f.depth === undefined;
      const depth = f.depth ?? extentAlong(ext, axis);
      if (axis === VIEW_AXIS[view]) {
        // Face-on: the hole reads as a circle. Blind holes opening on the far
        // face are hidden detail → dashed.
        const c = VIEW_PROJ[view](faceToLocal(f.face, ext, f.u, f.v, 0));
        const hidden = f.face === FAR_FACE[view] && !through;
        return [{ t: 'circle', c, r: f.diameter / 2, hidden, label: `⌀${fmt(f.diameter)}` }];
      }
      // Edge-on: dashed rectangle marking the bore walls over its depth.
      const r = f.diameter / 2;
      return [faceBoxPrim(f.face, ext, f.u - r, f.v - r, f.u + r, f.v + r, depth, view, true)];
    }

    case 'dado': {
      const { U, V } = faceUV(f.face, ext);
      const u0 = f.alongU ? 0 : f.at;
      const u1 = f.alongU ? U : f.at + f.width;
      const v0 = f.alongU ? f.at : 0;
      const v1 = f.alongU ? f.at + f.width : V;
      const hidden = !(FACE_AXIS[f.face] === VIEW_AXIS[view] && f.face === NEAR_FACE[view]);
      return [faceBoxPrim(f.face, ext, u0, v0, u1, v1, f.depth, view, hidden)];
    }

    case 'rabbet': {
      const { U, V } = faceUV(f.face, ext);
      let u0 = 0;
      let u1 = U;
      let v0 = 0;
      let v1 = V;
      if (f.edge === 'u0') u1 = f.width;
      else if (f.edge === 'u1') u0 = U - f.width;
      else if (f.edge === 'v0') v1 = f.width;
      else v0 = V - f.width;
      const hidden = !(FACE_AXIS[f.face] === VIEW_AXIS[view] && f.face === NEAR_FACE[view]);
      return [faceBoxPrim(f.face, ext, u0, v0, u1, v1, f.depth, view, hidden)];
    }

    case 'slot': {
      // (u, v) is the slot CENTRE; length runs along u when alongU.
      const depth = f.depth ?? extentAlong(ext, FACE_AXIS[f.face]);
      const du = f.alongU ? f.length / 2 : f.width / 2;
      const dv = f.alongU ? f.width / 2 : f.length / 2;
      const hidden = !(FACE_AXIS[f.face] === VIEW_AXIS[view] && f.face === NEAR_FACE[view]);
      return [faceBoxPrim(f.face, ext, f.u - du, f.v - dv, f.u + du, f.v + dv, depth, view, hidden)];
    }

    case 'miter':
      notes.push(`miter ${fmt(f.angleDeg)}° at ${f.edge}`);
      return [];

    case 'roundover':
      notes.push(`roundover r${fmt(f.radius)}`);
      return [];
  }
}

/* ------------------------------ solid outlines ----------------------------- */

function solidPrims(solid: SolidSpec, view: View): { prims: Prim[]; notes: string[] } {
  const prims: Prim[] = [];
  const notes: string[] = [];

  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab': {
      const ext: Vec3 = { x: solid.length, y: solid.thickness, z: solid.width };
      prims.push(boxPrim({ x: 0, y: 0, z: 0 }, ext, view, false));
      for (const f of solid.features ?? []) prims.push(...featurePrims(f, ext, view, notes));
      if (solid.kind === 'slab' && solid.edgeProfile && solid.edgeProfile !== 'raw') {
        notes.push(`edge profile: ${solid.edgeProfile}`);
      }
      break;
    }

    case 'rod': {
      const r = solid.diameter / 2;
      if (view === 'top') {
        prims.push({ t: 'circle', c: { u: 0, v: 0 }, r, hidden: false, label: `⌀${fmt(solid.diameter)}` });
      } else {
        prims.push(rectPrim({ u: -r, v: 0 }, { u: r, v: solid.length }, false));
      }
      break;
    }

    case 'tube': {
      const R = solid.outerDiameter / 2;
      const ri = Math.max(0, R - solid.wallThickness);
      if (view === 'top') {
        prims.push({ t: 'circle', c: { u: 0, v: 0 }, r: R, hidden: false, label: `⌀${fmt(solid.outerDiameter)}` });
        if (ri > 0) prims.push({ t: 'circle', c: { u: 0, v: 0 }, r: ri, hidden: false });
      } else {
        prims.push(rectPrim({ u: -R, v: 0 }, { u: R, v: solid.length }, false));
        if (ri > 0) {
          prims.push({ t: 'line', a: { u: -ri, v: 0 }, b: { u: -ri, v: solid.length }, hidden: true });
          prims.push({ t: 'line', a: { u: ri, v: 0 }, b: { u: ri, v: solid.length }, hidden: true });
        }
      }
      break;
    }

    case 'turned': {
      const prof = solid.profile;
      const first = prof[0];
      const last = prof[prof.length - 1];
      if (!first || !last) break;
      const boreR = (solid.boreDiameter ?? 0) / 2;
      if (view === 'top') {
        let rMax = 0;
        for (const p of prof) rMax = Math.max(rMax, p.radius);
        prims.push({ t: 'circle', c: { u: 0, v: 0 }, r: rMax, hidden: false, label: `⌀${fmt(rMax * 2)}` });
        if (boreR > 0) prims.push({ t: 'circle', c: { u: 0, v: 0 }, r: boreR, hidden: false, label: `⌀${fmt(boreR * 2)}` });
      } else {
        // Silhouette: up the right flank, back down the mirrored left flank.
        const pts: P2[] = [];
        for (const p of prof) pts.push({ u: p.radius, v: p.y });
        for (let i = prof.length - 1; i >= 0; i--) {
          const p = prof[i]!;
          pts.push({ u: -p.radius, v: p.y });
        }
        prims.push({ t: 'poly', pts, hidden: false });
        if (boreR > 0) {
          prims.push({ t: 'line', a: { u: -boreR, v: first.y }, b: { u: -boreR, v: last.y }, hidden: true });
          prims.push({ t: 'line', a: { u: boreR, v: first.y }, b: { u: boreR, v: last.y }, hidden: true });
        }
      }
      break;
    }

    case 'profile': {
      const sec = profileSection(solid);
      if (view === 'side') {
        // End-on: the true cross-section.
        if (sec.kind === 'round') {
          const c = { u: sec.centerZ ?? 0, v: sec.centerY ?? 0 };
          prims.push({ t: 'circle', c, r: sec.outerR ?? 0, hidden: false, label: `⌀${fmt((sec.outerR ?? 0) * 2)}` });
          if ((sec.innerR ?? 0) > 0) prims.push({ t: 'circle', c, r: sec.innerR ?? 0, hidden: false });
        } else {
          prims.push({ t: 'poly', pts: sec.outer.map((p) => ({ u: p.x, v: p.y })), hidden: false });
          if (sec.inner) prims.push({ t: 'poly', pts: sec.inner.map((p) => ({ u: p.x, v: p.y })), hidden: false });
        }
      } else {
        // Along the stick: bounding rectangle plus dashed interior section
        // levels (a drafting simplification documented in the module header).
        const spanV = view === 'front' ? sec.extentY : sec.extentZ;
        prims.push(rectPrim({ u: 0, v: 0 }, { u: solid.length, v: spanV }, false));
        const levels = new Set<number>();
        if (sec.kind === 'round') {
          const c = view === 'front' ? sec.centerY ?? 0 : sec.centerZ ?? 0;
          const ri = sec.innerR ?? 0;
          if (ri > 0) {
            levels.add(c - ri);
            levels.add(c + ri);
          }
        } else {
          for (const contour of [sec.outer, sec.inner ?? []]) {
            for (const p of contour) levels.add(view === 'front' ? p.y : p.x);
          }
        }
        for (const lv of [...levels].sort((a, b) => a - b)) {
          if (lv <= 1e-9 || lv >= spanV - 1e-9) continue;
          prims.push({ t: 'line', a: { u: 0, v: lv }, b: { u: solid.length, v: lv }, hidden: true });
        }
      }
      break;
    }

    case 'extrusion': {
      if (view === 'top') {
        prims.push({ t: 'poly', pts: solid.outline.map((p) => ({ u: p.x, v: p.z })), hidden: false });
      } else {
        let min = Infinity;
        let max = -Infinity;
        for (const p of solid.outline) {
          const c = view === 'front' ? p.x : p.z;
          min = Math.min(min, c);
          max = Math.max(max, c);
        }
        if (!Number.isFinite(min)) {
          min = 0;
          max = 0;
        }
        prims.push(rectPrim({ u: min, v: 0 }, { u: max, v: solid.depth }, false));
      }
      break;
    }
  }

  return { prims, notes };
}

/* --------------------------------- layout --------------------------------- */

const SVG_W = 620;
const SVG_H = 470;
const MARGIN_L = 30;
const MARGIN_T = 44;
const MARGIN_R = 96;
const MARGIN_B = 92;

interface Bbox {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

function primBbox(prims: readonly Prim[]): Bbox {
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  const extend = (u: number, v: number): void => {
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  };
  for (const p of prims) {
    if (p.t === 'poly') for (const q of p.pts) extend(q.u, q.v);
    else if (p.t === 'circle') {
      extend(p.c.u - p.r, p.c.v - p.r);
      extend(p.c.u + p.r, p.c.v + p.r);
    } else {
      extend(p.a.u, p.a.v);
      extend(p.b.u, p.b.v);
    }
  }
  if (!Number.isFinite(minU)) return { minU: 0, maxU: 0, minV: 0, maxV: 0 };
  return { minU, maxU, minV, maxV };
}

/* --------------------------------- render --------------------------------- */

const HIDDEN_ATTRS = ' stroke-dasharray="6 3" stroke-width="1"';

export const partDrawing: PartDrawingFn = (part: PartInstance, opts: DrawingOpts): string => {
  const view = opts.view;
  const showDims = opts.dims !== false;
  const { prims, notes } = solidPrims(part.solid, view);

  const bb = primBbox(prims);
  const bw = bb.maxU - bb.minU;
  const bh = bb.maxV - bb.minV;

  const availW = SVG_W - MARGIN_L - MARGIN_R;
  const availH = SVG_H - MARGIN_T - MARGIN_B;
  const fit = Math.min(bw > 0 ? availW / bw : Infinity, bh > 0 ? availH / bh : Infinity);
  const s = opts.scale ?? (Number.isFinite(fit) ? fit : 1);

  // Centre the drawing in the content area; flip v so +v renders upward.
  const ox = MARGIN_L + (availW - bw * s) / 2;
  const oy = MARGIN_T + (availH - bh * s) / 2;
  const X = (u: number): number => ox + (u - bb.minU) * s;
  const Y = (v: number): number => oy + (bb.maxV - v) * s;

  const geo: string[] = [];
  const labels: string[] = [];

  for (const p of prims) {
    const extra = p.hidden ? HIDDEN_ATTRS : '';
    if (p.t === 'poly') {
      const d = p.pts
        .map((q, i) => `${i === 0 ? 'M' : 'L'}${fmt(X(q.u))} ${fmt(Y(q.v))}`)
        .join(' ');
      geo.push(`<path d="${d} Z"${extra}/>`);
    } else if (p.t === 'circle') {
      geo.push(`<circle cx="${fmt(X(p.c.u))}" cy="${fmt(Y(p.c.v))}" r="${fmt(p.r * s)}"${extra}/>`);
      if (showDims && p.label) {
        labels.push(
          `<text x="${fmt(X(p.c.u) + p.r * s + 5)}" y="${fmt(Y(p.c.v) + 4)}" font-size="10">${escapeXml(p.label)}</text>`,
        );
      }
    } else {
      geo.push(
        `<line x1="${fmt(X(p.a.u))}" y1="${fmt(Y(p.a.v))}" x2="${fmt(X(p.b.u))}" y2="${fmt(Y(p.b.v))}"${extra}/>`,
      );
    }
  }

  // Dimension lines: overall width below, overall height to the right.
  const dims: string[] = [];
  if (showDims && bw > 0 && bh > 0) {
    const sx0 = X(bb.minU);
    const sx1 = X(bb.maxU);
    const syTop = Y(bb.maxV);
    const syBot = Y(bb.minV);

    // Width dimension.
    const dy = syBot + 20;
    dims.push(`<line x1="${fmt(sx0)}" y1="${fmt(syBot + 4)}" x2="${fmt(sx0)}" y2="${fmt(dy + 5)}"/>`);
    dims.push(`<line x1="${fmt(sx1)}" y1="${fmt(syBot + 4)}" x2="${fmt(sx1)}" y2="${fmt(dy + 5)}"/>`);
    dims.push(`<line x1="${fmt(sx0)}" y1="${fmt(dy)}" x2="${fmt(sx1)}" y2="${fmt(dy)}"/>`);
    dims.push(
      `<polygon points="${fmt(sx0)},${fmt(dy)} ${fmt(sx0 + 8)},${fmt(dy - 2.8)} ${fmt(sx0 + 8)},${fmt(dy + 2.8)}" fill="currentColor" stroke="none"/>`,
    );
    dims.push(
      `<polygon points="${fmt(sx1)},${fmt(dy)} ${fmt(sx1 - 8)},${fmt(dy - 2.8)} ${fmt(sx1 - 8)},${fmt(dy + 2.8)}" fill="currentColor" stroke="none"/>`,
    );
    labels.push(
      `<text x="${fmt((sx0 + sx1) / 2)}" y="${fmt(dy - 5)}" text-anchor="middle" font-size="11">${fmt(bw)} mm</text>`,
    );

    // Height dimension.
    const dx = sx1 + 20;
    dims.push(`<line x1="${fmt(sx1 + 4)}" y1="${fmt(syTop)}" x2="${fmt(dx + 5)}" y2="${fmt(syTop)}"/>`);
    dims.push(`<line x1="${fmt(sx1 + 4)}" y1="${fmt(syBot)}" x2="${fmt(dx + 5)}" y2="${fmt(syBot)}"/>`);
    dims.push(`<line x1="${fmt(dx)}" y1="${fmt(syTop)}" x2="${fmt(dx)}" y2="${fmt(syBot)}"/>`);
    dims.push(
      `<polygon points="${fmt(dx)},${fmt(syTop)} ${fmt(dx - 2.8)},${fmt(syTop + 8)} ${fmt(dx + 2.8)},${fmt(syTop + 8)}" fill="currentColor" stroke="none"/>`,
    );
    dims.push(
      `<polygon points="${fmt(dx)},${fmt(syBot)} ${fmt(dx - 2.8)},${fmt(syBot - 8)} ${fmt(dx + 2.8)},${fmt(syBot - 8)}" fill="currentColor" stroke="none"/>`,
    );
    const lx = dx + 14;
    const ly = (syTop + syBot) / 2;
    labels.push(
      `<text x="${fmt(lx)}" y="${fmt(ly)}" text-anchor="middle" font-size="11" transform="rotate(-90 ${fmt(lx)} ${fmt(ly)})">${fmt(bh)} mm</text>`,
    );
  }

  const scaleNote = s >= 1 ? `Scale ${fmt(s)}:1` : `Scale 1:${fmt(1 / s)}`;
  const footerParts = [scaleNote, ...notes];
  const qty = part.qty ?? 1;
  const title = `${part.name}${qty > 1 ? ` (×${qty})` : ''} — ${view} view`;

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_W}" height="${SVG_H}" viewBox="0 0 ${SVG_W} ${SVG_H}" role="img" aria-label="${escapeXml(title)}" font-family="system-ui, sans-serif">`,
  );
  out.push(`<title>${escapeXml(title)}</title>`);
  out.push(`<text x="${MARGIN_L}" y="26" font-size="13" fill="currentColor">${escapeXml(title)}</text>`);
  out.push(`<g class="geometry" stroke="currentColor" fill="none" stroke-width="1.4" stroke-linejoin="round">`);
  out.push(...geo);
  out.push(`</g>`);
  if (dims.length > 0) {
    out.push(`<g class="dimensions" stroke="currentColor" fill="none" stroke-width="0.8">`);
    out.push(...dims);
    out.push(`</g>`);
  }
  if (labels.length > 0) {
    out.push(`<g class="labels" fill="currentColor" stroke="none">`);
    out.push(...labels);
    out.push(`</g>`);
  }
  out.push(
    `<text x="${MARGIN_L}" y="${SVG_H - 14}" font-size="11" fill="currentColor">${escapeXml(footerParts.join(' · '))}</text>`,
  );
  out.push(`</svg>`);
  return out.join('\n');
};
