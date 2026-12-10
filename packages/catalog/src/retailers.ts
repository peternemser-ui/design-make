import type { RetailerInfo } from '@dm/core';
import type { RetailersTable } from './api.js';

/**
 * Retailer registry. Retailer names are used nominatively — the templates
 * are the retailers' public search-URL patterns, nothing more. `{q}` is the
 * placeholder searchUrl() fills with an encodeURIComponent-encoded query
 * (see find.ts). Local kinds (hardware store, lumber yard, metal supplier,
 * stone yard) and fabrication shops have no template: those purchases happen
 * in person, by phone, or through an RFQ.
 */
export const RETAILERS: RetailersTable = {
  'amazon': { id: 'amazon', name: 'Amazon', searchUrlTemplate: 'https://www.amazon.com/s?k={q}', kind: 'national' },
  'home-depot': { id: 'home-depot', name: 'The Home Depot', searchUrlTemplate: 'https://www.homedepot.com/s/{q}', kind: 'national' },
  'lowes': { id: 'lowes', name: "Lowe's", searchUrlTemplate: 'https://www.lowes.com/search?searchTerm={q}', kind: 'national' },
  'ace': { id: 'ace', name: 'Ace Hardware', searchUrlTemplate: 'https://www.acehardware.com/search?query={q}', kind: 'national' },
  'local-hardware': { id: 'local-hardware', name: 'Local hardware store', kind: 'local' },
  'lumber-yard': { id: 'lumber-yard', name: 'Local lumber yard', kind: 'local' },
  'metal-supplier': { id: 'metal-supplier', name: 'Local metal supplier', kind: 'local' },
  'stone-yard': { id: 'stone-yard', name: 'Local stone yard', kind: 'local' },
  'fab-shop': { id: 'fab-shop', name: 'Custom fabrication shop', kind: 'fabrication' },
};

/** The list of national retailers, in registry order (handy for UIs). */
export const NATIONAL_RETAILERS: RetailerInfo[] = Object.values(RETAILERS).filter((r) => r.kind === 'national');
