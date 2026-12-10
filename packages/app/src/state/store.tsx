import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';
import type { Design } from '@dm/core';
import type { ArchetypeId } from '@dm/wizard';
import type { AppView, LibraryEntry, ResolvedTheme, ThemeChoice } from '../api.js';
import { exampleEntries } from './examples.js';
import { loadTheme, loadUserDesigns, saveTheme, saveUserDesigns } from './persist.js';

/* ------------------------------ state ------------------------------ */

export interface WizardSession {
  archetype: ArchetypeId;
  answers: Record<string, number | string | boolean>;
  /** Optional user-chosen name; empty = let the generator name it. */
  name: string;
}

export interface AppState {
  entries: LibraryEntry[];
  activeId: string | null;
  view: AppView;
  wizard: WizardSession | null;
  selectedPartId: string | null;
  explode: number;
  theme: ThemeChoice;
}

export type AppAction =
  | { type: 'open-design'; id: string; view?: AppView }
  | { type: 'set-view'; view: AppView }
  | { type: 'select-part'; partId: string | null }
  | { type: 'set-explode'; value: number }
  | { type: 'set-theme'; theme: ThemeChoice }
  | { type: 'wizard-start'; archetype: ArchetypeId; answers: Record<string, number | string | boolean> }
  | { type: 'wizard-answer'; fieldId: string; value: number | string | boolean }
  | { type: 'wizard-name'; name: string }
  | { type: 'wizard-cancel' }
  | { type: 'add-design'; design: Design }
  | { type: 'update-design'; design: Design }
  | { type: 'delete-design'; id: string };

function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'open-design':
      return {
        ...state,
        activeId: action.id,
        view: action.view ?? 'studio',
        selectedPartId: null,
        explode: 0,
        wizard: null,
      };
    case 'set-view':
      return { ...state, view: action.view };
    case 'select-part':
      return { ...state, selectedPartId: action.partId };
    case 'set-explode':
      return { ...state, explode: Math.min(1, Math.max(0, action.value)) };
    case 'set-theme':
      return { ...state, theme: action.theme };
    case 'wizard-start':
      return { ...state, wizard: { archetype: action.archetype, answers: action.answers, name: '' } };
    case 'wizard-answer':
      return state.wizard
        ? {
            ...state,
            wizard: {
              ...state.wizard,
              answers: { ...state.wizard.answers, [action.fieldId]: action.value },
            },
          }
        : state;
    case 'wizard-name':
      return state.wizard ? { ...state, wizard: { ...state.wizard, name: action.name } } : state;
    case 'wizard-cancel':
      return { ...state, wizard: null };
    case 'add-design':
      return {
        ...state,
        entries: [...state.entries, { design: action.design, source: 'user' }],
        activeId: action.design.id,
        view: 'studio',
        selectedPartId: null,
        explode: 0,
        wizard: null,
      };
    case 'update-design':
      return {
        ...state,
        entries: state.entries.map((e) =>
          e.design.id === action.design.id
            ? { ...e, design: action.design, dirty: e.source === 'example' ? true : e.dirty }
            : e,
        ),
      };
    case 'delete-design': {
      const entries = state.entries.filter(
        (e) => !(e.design.id === action.id && e.source === 'user'),
      );
      if (state.activeId === action.id) {
        return { ...state, entries, activeId: null, view: 'library', selectedPartId: null };
      }
      return { ...state, entries };
    }
  }
}

function initialState(): AppState {
  const examples = exampleEntries();
  const users: LibraryEntry[] = loadUserDesigns()
    // A stored design must not shadow an example id.
    .filter((d) => !examples.some((e) => e.design.id === d.id))
    .map((design) => ({ design, source: 'user' as const }));
  return {
    entries: [...examples, ...users],
    activeId: null,
    view: 'library',
    wizard: null,
    selectedPartId: null,
    explode: 0,
    theme: loadTheme(),
  };
}

/* ----------------------------- context ----------------------------- */

const StateContext = createContext<AppState | null>(null);
const DispatchContext = createContext<Dispatch<AppAction> | null>(null);
const ThemeContext = createContext<ResolvedTheme>('light');

function systemTheme(): ResolvedTheme {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme);

  // Persist user designs whenever they change.
  useEffect(() => {
    saveUserDesigns(state.entries.filter((e) => e.source === 'user').map((e) => e.design));
  }, [state.entries]);

  // Apply + persist the theme choice; track the OS preference for 'system'.
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', state.theme);
    saveTheme(state.theme);
  }, [state.theme]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved: ResolvedTheme = state.theme === 'system' ? system : state.theme;

  return (
    <StateContext.Provider value={state}>
      <DispatchContext.Provider value={dispatch}>
        <ThemeContext.Provider value={resolved}>{children}</ThemeContext.Provider>
      </DispatchContext.Provider>
    </StateContext.Provider>
  );
}

export function useAppState(): AppState {
  const s = useContext(StateContext);
  if (!s) throw new Error('useAppState outside AppProvider');
  return s;
}

export function useAppDispatch(): Dispatch<AppAction> {
  const d = useContext(DispatchContext);
  if (!d) throw new Error('useAppDispatch outside AppProvider');
  return d;
}

export function useResolvedTheme(): ResolvedTheme {
  return useContext(ThemeContext);
}

export function useActiveEntry(): LibraryEntry | null {
  const { entries, activeId } = useAppState();
  return entries.find((e) => e.design.id === activeId) ?? null;
}
