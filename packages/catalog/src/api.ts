/**
 * @dm/catalog — frozen cross-package contract, copied verbatim from the
 * repo spine. Do not edit the contract. Concrete implementations live in
 * retailers.ts (RETAILERS) and find.ts (STOCK_CATALOG, findStock, searchUrl,
 * hardware); index.ts exports them alongside these types.
 *
 * Contract (verbatim):
 *
 *   export const RETAILERS: Record<RetailerId, RetailerInfo>;     // search templates: amazon 'https://www.amazon.com/s?k={q}', home-depot 'https://www.homedepot.com/s/{q}', lowes 'https://www.lowes.com/search?searchTerm={q}', ace 'https://www.acehardware.com/search?query={q}'; local-hardware/lumber-yard/metal-supplier/stone-yard/fab-shop: no template, kind 'local' or 'fabrication'
 *   export const STOCK_CATALOG: StockItem[];                      // 100+ items, see coverage list in your task
 *   export type FindStockFn = (q: { form?: StockForm; materialClass?: MaterialClass; species?: string; minLengthMm?: number; minWidthMm?: number; thicknessMm?: number; sectionA?: number; sectionB?: number }) => StockItem[]; // thickness/section matched with ±1.5mm tolerance
 *   export type SearchUrlFn = (item: StockItem, retailer: RetailerId) => string | undefined;
 *   export type HardwareFn = (id: string) => StockItem | undefined;
 */
import type { MaterialClass, RetailerId, RetailerInfo, StockForm, StockItem } from '@dm/core';

/** Shape of the RETAILERS registry (concrete value in retailers.ts). */
export type RetailersTable = Record<RetailerId, RetailerInfo>;

export type FindStockFn = (q: { form?: StockForm; materialClass?: MaterialClass; species?: string; minLengthMm?: number; minWidthMm?: number; thicknessMm?: number; sectionA?: number; sectionB?: number }) => StockItem[]; // thickness/section matched with ±1.5mm tolerance

export type SearchUrlFn = (item: StockItem, retailer: RetailerId) => string | undefined;

export type HardwareFn = (id: string) => StockItem | undefined;
