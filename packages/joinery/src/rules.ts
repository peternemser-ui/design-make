import type { JointKind, MaterialClass } from '@dm/core';
import type { JointRule } from './api.js';

/**
 * Joinery knowledge base: which joint kinds can connect which material
 * classes, how strong the connection is (coarse 1..5 class, used by the
 * structural joint-load heuristic and by validateJoints), whether a home
 * builder can make it with the TOOL_INFO tools, and what hardware it
 * consumes.
 *
 * allowedPairs are UNORDERED: a pair [x, y] permits a joint whose ends are
 * (x, y) or (y, x). validateJoints matches symmetrically.
 *
 * hardwareCatalogId values name seed items in the @dm/catalog stock catalog
 * (indicative synthetic data, user-editable). They are coordinated with the
 * catalog coverage list; integration reconciles any drift.
 */

const W: MaterialClass = 'solid-wood';
const S: MaterialClass = 'sheet-good';
const MS: MaterialClass = 'metal-steel';
const MA: MaterialClass = 'metal-aluminum';
const ST: MaterialClass = 'stone';
const AC: MaterialClass = 'acrylic';
const O: MaterialClass = 'other';

/** All unordered pairs (same-class pairs included) among the given classes, in input order — deterministic. */
function pairsAmong(classes: MaterialClass[]): Array<[MaterialClass, MaterialClass]> {
  const out: Array<[MaterialClass, MaterialClass]> = [];
  for (let i = 0; i < classes.length; i++) {
    for (let k = i; k < classes.length; k++) {
      const a = classes[i];
      const b = classes[k];
      if (a !== undefined && b !== undefined) out.push([a, b]);
    }
  }
  return out;
}

/** Wood-like classes a screw bites into. */
const WOODY = pairsAmong([W, S]);

export const JOINT_RULES: Record<JointKind, JointRule> = {
  'butt-screw': {
    kind: 'butt-screw',
    name: 'Butt joint with screws',
    // Screws need material they can bite into: solid wood or sheet goods.
    allowedPairs: WOODY,
    strengthClass: 2, // end-grain/edge screws hold modestly; fine for light frames
    homeBuildable: true,
    tools: ['drill', 'driver', 'clamps'],
    hardwareCatalogId: 'wood-screws-8-41mm',
    hardwarePerFastener: 1,
  },
  'pocket-screw': {
    kind: 'pocket-screw',
    name: 'Pocket-hole screws',
    allowedPairs: WOODY,
    strengthClass: 3, // angled screw into face grain beats a plain butt screw
    homeBuildable: true,
    tools: ['pocket-jig', 'drill', 'driver', 'clamps'],
    hardwareCatalogId: 'pocket-screws-coarse-32mm',
    hardwarePerFastener: 1,
  },
  'dowel': {
    kind: 'dowel',
    name: 'Dowel joint',
    allowedPairs: WOODY,
    strengthClass: 3,
    homeBuildable: true,
    tools: ['drill', 'clamps'],
    hardwareCatalogId: 'dowel-pins-10mm-100',
    hardwarePerFastener: 1,
  },
  'cam-lock': {
    kind: 'cam-lock',
    name: 'Cam-lock fitting',
    // Flat-pack hardware made for sheet goods; also joins sheet to solid wood.
    allowedPairs: [[S, S], [S, W]],
    strengthClass: 2, // knock-down hardware: convenient, not strong
    homeBuildable: true,
    tools: ['drill', 'driver'],
    hardwareCatalogId: 'cam-lock-kit-20', // one kit = cam + post per fastener position
    hardwarePerFastener: 1,
  },
  'dado': {
    kind: 'dado',
    name: 'Dado (housing) joint',
    // The carrying part is grooved to house the attached part — wood/sheet only.
    allowedPairs: WOODY,
    strengthClass: 4, // shelf sits in a groove: load is carried by the housing, not fasteners
    homeBuildable: true,
    tools: ['circular-saw', 'clamps'],
  },
  'rabbet': {
    kind: 'rabbet',
    name: 'Rabbet joint',
    allowedPairs: WOODY,
    strengthClass: 3,
    homeBuildable: true,
    tools: ['circular-saw', 'clamps'],
  },
  'mortise-tenon': {
    kind: 'mortise-tenon',
    name: 'Mortise and tenon',
    // Classic solid-wood joinery; sheet goods have no long grain to cut a tenon from.
    allowedPairs: [[W, W]],
    strengthClass: 5,
    homeBuildable: true,
    tools: ['drill', 'hand-saw', 'clamps'],
  },
  'bracket': {
    kind: 'bracket',
    name: 'Metal bracket',
    // A steel bracket screwed to both parts; also how metal leg plates
    // (hairpin legs) attach to wood/sheet tops.
    allowedPairs: [...WOODY, [MS, W], [MS, S], [MA, W], [MA, S]],
    strengthClass: 3,
    homeBuildable: true,
    tools: ['drill', 'driver', 'level'],
    hardwareCatalogId: 'corner-brackets-4', // bracket pack includes its screws
    hardwarePerFastener: 1,
  },
  'bolt-through': {
    kind: 'bolt-through',
    name: 'Through-bolt with nut',
    // Works across anything you can drill a clean through-hole in. Stone is
    // excluded: through-bolting slabs cracks them — use threaded-rod with
    // sleeves instead.
    allowedPairs: pairsAmong([W, S, MS, MA, AC]),
    strengthClass: 4,
    homeBuildable: true,
    tools: ['drill', 'wrench'],
    hardwareCatalogId: 'hex-bolts-m8-60mm-10', // bolt + nut + washers per fastener
    hardwarePerFastener: 1,
  },
  'threaded-insert': {
    kind: 'threaded-insert',
    name: 'Threaded insert with machine screw',
    // Insert body seats in wood/sheet; the attached part can be anything
    // with a clearance hole.
    allowedPairs: [[W, W], [W, S], [S, S], [W, MS], [S, MS], [W, MA], [S, MA], [W, AC], [S, AC]],
    strengthClass: 3,
    homeBuildable: true,
    tools: ['drill', 'allen-key', 'driver'],
    hardwareCatalogId: 'threaded-inserts-m6-25', // insert + machine screw per fastener
    hardwarePerFastener: 1,
  },
  'weld': {
    kind: 'weld',
    name: 'Welded joint',
    // Metal to the SAME metal only — steel-to-aluminum fusion welding is not
    // practical, and welding anything to wood/stone is impossible.
    allowedPairs: [[MS, MS], [MA, MA]],
    strengthClass: 5,
    homeBuildable: false, // fabrication-shop territory for the home builder
    tools: ['welder', 'clamps', 'file'],
  },
  'adhesive': {
    kind: 'adhesive',
    name: 'Adhesive (glue / epoxy)',
    // Some adhesive bonds nearly any pair of materials — but as the ONLY
    // connection it is the weak option, so it rates low and validateJoints
    // warns when it carries heavy parts.
    allowedPairs: pairsAmong([W, S, MS, MA, ST, AC, O]),
    strengthClass: 2,
    homeBuildable: true,
    tools: ['clamps'],
  },
  'threaded-rod': {
    kind: 'threaded-rod',
    name: 'Threaded rod with nuts',
    // A rod through bores, nuts/washers at the ends — the lamp-stem stack-up
    // (stone or wood base, turned stem, hardware on top) and the safe way to
    // clamp stone to a structure.
    allowedPairs: pairsAmong([W, S, MS, MA, ST]),
    strengthClass: 4,
    homeBuildable: true,
    tools: ['drill', 'wrench'],
    hardwareCatalogId: 'threaded-rod-m10-36in', // rod stick + nuts + washers
    hardwarePerFastener: 1,
  },
};
