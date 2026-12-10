import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { assemblyMass, meshSolid } from '@dm/geometry';
import type { Design, Transform } from '@dm/core';
import { materialTint } from './tints.js';

/**
 * The Studio viewport. Tuned for software WebGL: antialias off, pixel ratio
 * capped, no shadows, one directional + one ambient light, lathe surfaces at
 * 32 segments, and rendering only on demand (camera moves, state changes)
 * instead of a continuous loop.
 */

export interface SceneTheme {
  background: string;
  gridMinor: string;
  gridMajor: string;
  /** Selection emissive — the app accent. */
  highlight: string;
}

export interface DesignSceneOptions {
  onSelect: (partId: string | null) => void;
  theme: SceneTheme;
}

interface MeshRecord {
  mesh: THREE.Mesh;
  partId: string;
  /** Position at explode = 0. */
  base: THREE.Vector3;
  /** Unit vector pointing outward from the centre of mass. */
  dir: THREE.Vector3;
}

const SEGMENTS = 32; // lathe/tube resolution cap, per the performance budget

function applyTransform(obj: THREE.Object3D, t: Transform): void {
  obj.position.set(t.position.x, t.position.y, t.position.z);
  obj.rotation.set(
    THREE.MathUtils.degToRad(t.rotation.rx),
    THREE.MathUtils.degToRad(t.rotation.ry),
    THREE.MathUtils.degToRad(t.rotation.rz),
    'XYZ',
  );
}

export class DesignScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private partGroup = new THREE.Group();
  private grid: THREE.GridHelper | null = null;
  private records: MeshRecord[] = [];
  private materials = new Map<string, THREE.MeshLambertMaterial>();
  private theme: SceneTheme;
  private explode = 0;
  private explodeScale = 0;
  private selected: string | null = null;
  private renderQueued = false;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private pointerDown: { x: number; y: number } | null = null;
  private onSelect: (partId: string | null) => void;
  private fitDistance = 1000;
  private boundsCenter = new THREE.Vector3();

  constructor(private container: HTMLElement, opts: DesignSceneOptions) {
    this.onSelect = opts.onSelect;
    this.theme = opts.theme;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = false;
    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute(
      'aria-label',
      '3D viewport. Drag to orbit, scroll to zoom, arrow keys to pan.',
    );
    container.appendChild(canvas);

    this.camera = new THREE.PerspectiveCamera(42, 1, 1, 100000);
    this.camera.position.set(900, 700, 900);

    // Single directional + ambient: flat, cheap, readable.
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(0.6, 1, 0.8).multiplyScalar(2000);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    this.scene.add(this.partGroup);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false; // on-demand rendering, reduced-motion friendly
    this.controls.listenToKeyEvents(canvas);
    this.controls.addEventListener('change', () => this.requestRender());

    canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    canvas.addEventListener('keydown', (e) => this.handleKey(e));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.applyTheme(opts.theme);
    this.resize();
  }

  /* ----------------------------- content ----------------------------- */

  setDesign(design: Design | null): void {
    this.clearParts();
    if (!design) {
      this.requestRender();
      return;
    }

    for (const part of design.parts) {
      let geometry: THREE.BufferGeometry;
      try {
        const data = meshSolid(part.solid, { segments: SEGMENTS });
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
        geometry.setIndex(data.indices);
      } catch {
        // A solid the mesher cannot handle renders as its bounding stub
        // rather than crashing the viewport.
        geometry = new THREE.BoxGeometry(50, 50, 50);
      }

      const tint = materialTint(part.material);
      const material = new THREE.MeshLambertMaterial({
        color: new THREE.Color(tint.hex),
        transparent: tint.opacity < 1,
        opacity: tint.opacity,
      });
      this.materials.set(part.id, material);

      const transforms: Transform[] = [part.transform, ...(part.copyTransforms ?? [])];
      const copies = Math.max(1, part.qty ?? 1);
      for (let i = 0; i < Math.min(copies, transforms.length); i++) {
        const t = transforms[i];
        if (!t) continue;
        const mesh = new THREE.Mesh(geometry, material);
        applyTransform(mesh, t);
        mesh.userData = { partId: part.id };
        this.partGroup.add(mesh);
        this.records.push({
          mesh,
          partId: part.id,
          base: mesh.position.clone(),
          dir: new THREE.Vector3(0, 1, 0),
        });
      }
    }

    // Explode directions: outward from the centre of mass (fallback: bounds centre).
    const bounds = new THREE.Box3().setFromObject(this.partGroup);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    let com = center.clone();
    try {
      const m = assemblyMass(design).centerOfMass;
      com = new THREE.Vector3(m.x, m.y, m.z);
    } catch {
      /* zero-density or sibling error: bounds centre works */
    }
    const box = new THREE.Box3();
    for (const rec of this.records) {
      box.setFromObject(rec.mesh);
      const c = box.getCenter(new THREE.Vector3()).sub(com);
      rec.dir = c.lengthSq() < 1e-6 ? new THREE.Vector3(0, 1, 0) : c.normalize();
    }
    this.explodeScale = Math.max(size.length() * 0.35, 100);
    this.boundsCenter.copy(center);
    this.fitDistance = Math.max(size.length() * 1.15, 400);

    this.rebuildGrid(Math.max(size.x, size.z));
    this.applyExplode();
    this.applySelection();
    this.fitView();
  }

  setExplode(value: number): void {
    this.explode = value;
    this.applyExplode();
    this.requestRender();
  }

  setSelected(partId: string | null): void {
    this.selected = partId;
    this.applySelection();
    this.requestRender();
  }

  applyTheme(theme: SceneTheme): void {
    this.theme = theme;
    this.scene.background = new THREE.Color(theme.background);
    if (this.grid) this.rebuildGrid();
    this.applySelection();
    this.requestRender();
  }

  fitView(): void {
    this.controls.target.copy(this.boundsCenter);
    const dir = new THREE.Vector3(1, 0.72, 1).normalize();
    this.camera.position.copy(this.boundsCenter).addScaledVector(dir, this.fitDistance * 1.45);
    this.camera.near = Math.max(this.fitDistance / 200, 0.5);
    this.camera.far = this.fitDistance * 40;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.requestRender();
  }

  zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const len = offset.length() * factor;
    offset.setLength(Math.min(Math.max(len, this.camera.near * 4), this.camera.far * 0.5));
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.requestRender();
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.clearParts();
    this.grid?.geometry.dispose();
    (this.grid?.material as THREE.Material | undefined)?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /* ----------------------------- internals ----------------------------- */

  private clearParts(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    for (const rec of this.records) geometries.add(rec.mesh.geometry);
    for (const g of geometries) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
    this.records = [];
    this.partGroup.clear();
  }

  private rebuildGrid(footprint = 1200): void {
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    // Drafting-table ground: a quiet grid at y=0 sized to the design.
    const size = Math.ceil((footprint * 2.4) / 500) * 500 || 2000;
    const divisions = Math.max(4, Math.round(size / 100));
    this.grid = new THREE.GridHelper(
      size,
      divisions,
      new THREE.Color(this.theme.gridMajor),
      new THREE.Color(this.theme.gridMinor),
    );
    this.scene.add(this.grid);
  }

  private applyExplode(): void {
    const offset = this.explode * this.explodeScale;
    for (const rec of this.records) {
      rec.mesh.position.copy(rec.base).addScaledVector(rec.dir, offset);
    }
  }

  private applySelection(): void {
    for (const [partId, material] of this.materials) {
      if (partId === this.selected) {
        material.emissive.set(this.theme.highlight);
        material.emissiveIntensity = 0.35;
      } else {
        material.emissive.setHex(0x000000);
        material.emissiveIntensity = 0;
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down) return;
    // A drag is an orbit, not a selection.
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const hits = raycaster.intersectObjects(this.partGroup.children, false);
    const first = hits[0];
    const partId = first ? ((first.object.userData as { partId?: string }).partId ?? null) : null;
    this.onSelect(partId);
  }

  private handleKey(e: KeyboardEvent): void {
    if (e.key === '+' || e.key === '=') {
      this.zoomBy(0.85);
      e.preventDefault();
    } else if (e.key === '-' || e.key === '_') {
      this.zoomBy(1.18);
      e.preventDefault();
    } else if (e.key === '0') {
      this.fitView();
      e.preventDefault();
    }
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  private requestRender(): void {
    if (this.renderQueued || this.disposed) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      if (!this.disposed) this.renderer.render(this.scene, this.camera);
    });
  }
}
