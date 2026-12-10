/**
 * @dm/catalog — where parts come from.
 *
 * A seed catalog of purchasable stock (dimensional lumber, sheet goods,
 * metal, stone remnants, acrylic, hardware, finishes) with indicative
 * prices, the retailer registry with public search-URL templates, and the
 * lookups the optimizer and exporters build on: findStock (dimension
 * matching with a ±1.5 mm tolerance), searchUrl, and hardware.
 */
export type { FindStockFn, HardwareFn, RetailersTable, SearchUrlFn } from './api.js';
export { NATIONAL_RETAILERS, RETAILERS } from './retailers.js';
export { STOCK_CATALOG, TOLERANCE_MM, findStock, hardware, searchUrl } from './find.js';
