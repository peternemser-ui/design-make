import { validateDesign, type Design } from '@dm/core';
import type { ThemeChoice } from '../api.js';

/**
 * localStorage persistence. Every access sits in try/catch — private windows,
 * blocked storage and server-side tooling must all degrade to "empty".
 */

const DESIGNS_KEY = 'dm:designs:v1';
const THEME_KEY = 'dm:theme';

export function loadUserDesigns(): Design[] {
  try {
    const raw = localStorage.getItem(DESIGNS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: Design[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const design = item as Design;
      if (!Array.isArray(design.parts) || !Array.isArray(design.joints)) continue;
      if (validateDesign(design).ok) out.push(design);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveUserDesigns(designs: Design[]): void {
  try {
    localStorage.setItem(DESIGNS_KEY, JSON.stringify(designs));
  } catch {
    /* storage full or unavailable — the session keeps working in memory */
  }
}

export function loadTheme(): ThemeChoice {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' || t === 'system' ? t : 'system';
  } catch {
    return 'system';
  }
}

export function saveTheme(theme: ThemeChoice): void {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}
