import { AppProvider, useActiveEntry, useAppDispatch, useAppState } from './state/store.js';
import type { AppView, ThemeChoice } from './api.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { LibraryView } from './views/LibraryView.js';
import { StudioView } from './views/StudioView.js';
import { BuyView } from './views/BuyView.js';
import { MakeView } from './views/MakeView.js';

const STATIONS: Array<{ view: AppView; label: string }> = [
  { view: 'library', label: 'Library' },
  { view: 'studio', label: 'Studio' },
  { view: 'buy', label: 'Buy' },
  { view: 'make', label: 'Make' },
];

const THEME_LABEL: Record<ThemeChoice, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'Auto',
};

function nextTheme(t: ThemeChoice): ThemeChoice {
  return t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system';
}

function Shell() {
  const state = useAppState();
  const dispatch = useAppDispatch();
  const active = useActiveEntry();

  return (
    <div className="h-full flex flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-2 focus:left-2 btn"
      >
        Skip to content
      </a>
      <header className="flex-none flex items-center gap-6 px-5 h-13 border-b border-line bg-panel">
        <p className="text-[15px] font-semibold tracking-tight select-none">
          Design<span style={{ color: 'var(--accent)' }}>+</span>Make
        </p>
        <nav aria-label="Workflow" className="flex items-center gap-5">
          {STATIONS.map((s) => (
            <button
              key={s.view}
              type="button"
              className="station"
              aria-current={state.view === s.view ? 'page' : undefined}
              onClick={() => dispatch({ type: 'set-view', view: s.view })}
            >
              {s.label}
            </button>
          ))}
        </nav>
        <span className="flex-1" />
        {active ? (
          <span className="text-[12.5px] text-muted truncate max-w-56" title={active.design.meta.name}>
            {active.design.meta.name}
          </span>
        ) : null}
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => dispatch({ type: 'set-theme', theme: nextTheme(state.theme) })}
          aria-label={`Theme: ${THEME_LABEL[state.theme]}. Activate to switch.`}
        >
          Theme: {THEME_LABEL[state.theme]}
        </button>
      </header>
      <main id="main" className="flex-1 min-h-0 overflow-y-auto">
        {state.view === 'library' ? (
          <ErrorBoundary label="The library">
            <LibraryView />
          </ErrorBoundary>
        ) : state.view === 'studio' ? (
          <ErrorBoundary label="The studio">
            <StudioView />
          </ErrorBoundary>
        ) : state.view === 'buy' ? (
          <ErrorBoundary label="The buying plan">
            <BuyView />
          </ErrorBoundary>
        ) : (
          <ErrorBoundary label="The build plan">
            <MakeView />
          </ErrorBoundary>
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
