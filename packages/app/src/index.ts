/**
 * @dm/app — the Design+Make studio. The app is an entry point (index.html →
 * main.tsx), not a library; this module exists so the workspace export map
 * resolves and exposes the root component plus the app-level types.
 */
export { App } from './App.js';
export type { AppView, LibraryEntry, ResolvedTheme, Safe, ThemeChoice } from './api.js';
