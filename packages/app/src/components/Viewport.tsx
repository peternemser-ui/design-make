import { useEffect, useRef } from 'react';
import type { Design } from '@dm/core';
import { DesignScene, type SceneTheme } from '../three/scene.js';
import type { ResolvedTheme } from '../api.js';

function readSceneTheme(): SceneTheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    background: v('--viewport', '#edeae2'),
    gridMinor: v('--grid-minor', '#dcd7cc'),
    gridMajor: v('--grid-major', '#c2bbac'),
    highlight: v('--accent', '#2b49c4'),
  };
}

/**
 * React shell around the imperative three.js scene. The scene lives for the
 * component's lifetime; design, selection, explode and theme flow in as
 * props and are applied imperatively (no re-render of the canvas).
 */
export function Viewport({
  design,
  selectedPartId,
  explode,
  theme,
  onSelect,
}: {
  design: Design | null;
  selectedPartId: string | null;
  explode: number;
  theme: ResolvedTheme;
  onSelect: (partId: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DesignScene | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const scene = new DesignScene(el, {
      onSelect: (id) => onSelectRef.current(id),
      theme: readSceneTheme(),
    });
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setDesign(design);
  }, [design]);

  useEffect(() => {
    sceneRef.current?.setSelected(selectedPartId);
  }, [selectedPartId]);

  useEffect(() => {
    sceneRef.current?.setExplode(explode);
  }, [explode]);

  useEffect(() => {
    // Re-read the tokens once the data-theme attribute has been applied.
    const id = requestAnimationFrame(() => sceneRef.current?.applyTheme(readSceneTheme()));
    return () => cancelAnimationFrame(id);
  }, [theme]);

  return (
    <div className="relative h-full min-h-0">
      <div ref={containerRef} className="absolute inset-0 rounded-[7px] overflow-hidden" />
      <div className="absolute top-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          className="btn"
          style={{ paddingInline: 10 }}
          aria-label="Zoom in"
          title="Zoom in (+)"
          onClick={() => sceneRef.current?.zoomBy(0.85)}
        >
          +
        </button>
        <button
          type="button"
          className="btn"
          style={{ paddingInline: 10 }}
          aria-label="Zoom out"
          title="Zoom out (−)"
          onClick={() => sceneRef.current?.zoomBy(1.18)}
        >
          −
        </button>
        <button
          type="button"
          className="btn"
          style={{ paddingInline: 10 }}
          aria-label="Fit view"
          title="Fit view (0)"
          onClick={() => sceneRef.current?.fitView()}
        >
          ⌂
        </button>
      </div>
    </div>
  );
}
