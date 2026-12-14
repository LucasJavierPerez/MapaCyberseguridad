import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  LineSegments,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  GLOBE_RADIUS,
  geodesicArcPoints,
  graticuleSegments,
  latLonToVector3,
  pointOnPolyline,
  polygonToSegments,
  slerpDirection,
} from '../lib/geo';
import { findNearbyIncidents, hitScaleForDistance, markerScaleForDistance, pickRadiusForDistance } from '../lib/proximity';
import {
  atmosphereShader,
  baseSphereShader,
  landPointsShader,
  pulseRingShader,
  rimShader,
  travellerShader,
} from '../lib/shaders';
import { TIER_META } from '../lib/tiers';
import type { Arc, Incident, Tier, WorldLand } from '../types/incidents';

export interface CyberGlobeHandle {
  /** Smoothly moves the camera above the given coordinates. */
  flyTo: (lat: number, lon: number, distance?: number) => void;
}

interface CyberGlobeProps {
  land: WorldLand | null;
  incidents: readonly Incident[];
  arcs: readonly Arc[];
  selected: Incident | null;
  highlightedId?: string | null;
  autoRotate: boolean;
  onSelect: (id: string) => void;
  onPickZone?: (incidents: Incident[], anchor: Incident) => void;
}

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const MIN_DISTANCE = 1.06;
const MAX_DISTANCE = 6;
const DEFAULT_DISTANCE = 4.2;
const SURFACE = GLOBE_RADIUS + 0.004;
const TEAL = 0x2dd4bf;

const COLUMN_HEIGHT: Partial<Record<Tier, number>> = { 1: 0.14, 2: 0.07 };
const HIT_RADIUS: Record<Tier, number> = { 1: 0.032, 2: 0.026, 3: 0.02, 4: 0.015 };

const ARC_TRAIL = 7;
const ARC_PULSES = 3;

const UP = new Vector3(0, 1, 0);

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function makeGlowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.25, 'rgba(180,255,245,0.45)');
    gradient.addColorStop(1, 'rgba(45,212,191,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

interface ArcRuntime {
  points: Vector3[];
  color: Color;
  phase: number;
}

interface FlightPlan {
  startDir: Vector3;
  endDir: Vector3;
  startDistance: number;
  endDistance: number;
  startedAt: number;
  duration: number;
}

interface HoverInfo {
  incident: Incident;
  nearbyCount: number;
}

interface MarkerLayer {
  mesh: InstancedMesh;
  items: readonly Incident[];
  place: (incident: Incident, n: Vector3, markerScale: number, outPos: Vector3, outScale: Vector3) => void;
}

interface EngineCallbacks {
  onSelect: (id: string) => void;
  onPickZone: (incidents: Incident[], anchor: Incident) => void;
  onHover: (info: HoverInfo | null) => void;
}

/* -------------------------------------------------------------------------- */
/* Imperative Three.js engine                                                 */
/* -------------------------------------------------------------------------- */

class GlobeEngine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new Raycaster();
  private readonly resizeObserver: ResizeObserver;
  private readonly globeSphere = new Sphere(new Vector3(), GLOBE_RADIUS);
  private readonly canvas: HTMLCanvasElement;

  /** Everything with a `dispose()` that lives as long as the engine. */
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly timeUniform = { value: 0 };
  private readonly pixelRatioUniform = { value: 1 };

  private landGroup = new Group();
  private markerGroup = new Group();
  private arcGroup = new Group();
  private readonly ringGroup = new Group();
  private readonly dashedRing: LineLoop;

  private markerMeshes: InstancedMesh[] = [];
  private markerLayers: MarkerLayer[] = [];
  private incidentNormals = new Map<string, Vector3>();
  private lastMarkerScale = 1;
  private hitMesh: InstancedMesh | null = null;
  private hitIds: string[] = [];
  private hitCenters = new Float32Array(0);
  private hitRadii = new Float32Array(0);
  private visibleIncidents: readonly Incident[] = [];
  private incidentById = new Map<string, Incident>();
  private externalHighlightId: string | null = null;
  private hoveredCount = 0;

  private arcRuntime: ArcRuntime[] = [];
  private travellers: Points | null = null;
  private arcLines: Line[] = [];

  private readonly selection = new Group();
  private readonly selectionRing: Mesh;
  private readonly selectionGlow: Sprite;
  private readonly selectionBeam: Mesh;
  private readonly hoverRing: Mesh;
  private selectedId: string | null = null;
  private hoveredId: string | null = null;

  private flight: FlightPlan | null = null;
  private autoRotatePref = true;
  private userActive = false;
  private lastInteraction = -Infinity;

  private pointerX = 0;
  private pointerY = 0;
  private pointerInside = false;
  private pickDirty = false;
  private lastPick = 0;
  private downX = 0;
  private downY = 0;
  private dragged = false;

  private raf = 0;
  private lastFrame = 0;
  private disposed = false;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: EngineCallbacks,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.pixelRatioUniform.value = this.renderer.getPixelRatio();
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'globe-canvas';
    this.container.appendChild(this.canvas);

    this.camera = new PerspectiveCamera(45, 1, 0.02, 200);
    this.camera.position.copy(latLonToVector3(18, -35, DEFAULT_DISTANCE));

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = MIN_DISTANCE;
    this.controls.maxDistance = MAX_DISTANCE;
    this.controls.zoomSpeed = 0.7;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = Math.PI - 0.15;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.7;
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('end', this.handleControlsEnd);

    this.buildStars();
    this.buildGlobeBody();
    this.dashedRing = this.buildOrbitalRing();
    this.scene.add(this.landGroup, this.markerGroup, this.arcGroup);

    const glowTexture = makeGlowTexture();
    this.disposables.push(glowTexture);

    const ringGeometry = new RingGeometry(0.034, 0.041, 64).rotateX(-Math.PI / 2);
    const ringMaterial = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false });
    this.selectionRing = new Mesh(ringGeometry, ringMaterial);
    const beamGeometry = new CylinderGeometry(0.0018, 0.0018, 1, 6, 1, true).translate(0, 0.5, 0);
    const beamMaterial = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false });
    this.selectionBeam = new Mesh(beamGeometry, beamMaterial);
    this.selectionBeam.scale.y = 0.34;
    this.selectionGlow = new Sprite(new SpriteMaterial({ map: glowTexture, color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.selectionGlow.scale.setScalar(0.2);
    this.selectionGlow.position.y = 0.01;
    this.selection.add(this.selectionRing, this.selectionBeam, this.selectionGlow);
    this.selection.visible = false;
    this.scene.add(this.selection);
    this.disposables.push(ringGeometry, ringMaterial, beamGeometry, beamMaterial, this.selectionGlow.material);

    const hoverGeometry = new RingGeometry(0.024, 0.029, 48).rotateX(-Math.PI / 2);
    const hoverMaterial = new MeshBasicMaterial({ color: 0xb8fff6, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false });
    this.hoverRing = new Mesh(hoverGeometry, hoverMaterial);
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
    this.disposables.push(hoverGeometry, hoverMaterial);

    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();

    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  /* ----------------------------- public API ------------------------------ */

  setAutoRotate(value: boolean): void {
    this.autoRotatePref = value;
  }

  flyTo(lat: number, lon: number, distance?: number): void {
    const endDir = latLonToVector3(lat, lon, 1).normalize();
    const startDir = this.camera.position.clone().normalize();
    const startDistance = this.camera.position.length();
    const endDistance = clamp(distance ?? startDistance, MIN_DISTANCE, MAX_DISTANCE);
    const angle = Math.acos(clamp(startDir.dot(endDir), -1, 1));
    this.flight = {
      startDir,
      endDir,
      startDistance,
      endDistance,
      startedAt: performance.now(),
      duration: 700 + angle * 380 + Math.abs(endDistance - startDistance) * 120,
    };
  }

  setSelected(incident: Incident | null): void {
    this.selectedId = incident?.id ?? null;
    if (!incident) {
      this.selection.visible = false;
      return;
    }
    const normal = latLonToVector3(incident.lat, incident.lon, 1).normalize();
    this.selection.position.copy(normal).multiplyScalar(SURFACE + 0.001);
    this.selection.quaternion.setFromUnitVectors(UP, normal);
    this.selection.visible = true;
    this.hoverRing.visible = false;
    this.flyTo(incident.lat, incident.lon, Math.min(this.camera.position.length(), 2.15));
  }

  setLand(land: WorldLand | null): void {
    this.clearGroup(this.landGroup);
    if (!land) return;

    const dotPositions = new Float32Array(land.dots.length * 3);
    const v = new Vector3();
    land.dots.forEach(([lon, lat], i) => {
      latLonToVector3(lat, lon, GLOBE_RADIUS + 0.003, v);
      dotPositions.set([v.x, v.y, v.z], i * 3);
    });
    const dotGeometry = new BufferGeometry();
    dotGeometry.setAttribute('position', new BufferAttribute(dotPositions, 3));
    const dotMaterial = new ShaderMaterial({
      vertexShader: landPointsShader.vertex,
      fragmentShader: landPointsShader.fragment,
      uniforms: {
        uColor: { value: new Color(0x5eead4) },
        uOpacity: { value: 0.95 },
        uSize: { value: 3.1 },
        uPixelRatio: this.pixelRatioUniform,
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const dots = new Points(dotGeometry, dotMaterial);
    dots.frustumCulled = false;

    const coast: number[] = [];
    for (const poly of land.polys) coast.push(...polygonToSegments(poly, GLOBE_RADIUS + 0.0025, 1.4));
    const coastGeometry = new BufferGeometry();
    coastGeometry.setAttribute('position', new Float32BufferAttribute(coast, 3));
    const coastMaterial = new LineBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.5, depthWrite: false });
    const coastLines = new LineSegments(coastGeometry, coastMaterial);
    coastLines.frustumCulled = false;

    this.landGroup.add(coastLines, dots);
  }

  setHighlighted(id: string | null): void {
    this.externalHighlightId = id;
    if (id) {
      const incident = this.incidentById.get(id);
      if (incident) {
        this.placeHoverRing(incident);
        return;
      }
    }
    if (!this.hoveredId) this.hoverRing.visible = false;
  }

  setIncidents(incidents: readonly Incident[]): void {
    this.disposeMarkers();
    this.visibleIncidents = incidents;
    this.incidentById = new Map(incidents.map((incident) => [incident.id, incident]));
    if (incidents.length === 0) {
      this.emitHover(null);
      return;
    }

    const byTier: Record<Tier, Incident[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const incident of incidents) byTier[incident.tier].push(incident);

    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const position = new Vector3();
    const scale = new Vector3();
    const normal = new Vector3();
    const normals = new Map<string, Vector3>();
    for (const incident of incidents) normals.set(incident.id, latLonToVector3(incident.lat, incident.lon, 1).normalize());
    this.incidentNormals = normals;
    const initialScale = markerScaleForDistance(this.camera.position.length());
    this.lastMarkerScale = initialScale;

    const addInstanced = (
      geometry: BufferGeometry,
      material: Material,
      items: readonly Incident[],
      place: MarkerLayer['place'],
      renderOrder = 0,
    ): InstancedMesh | null => {
      if (items.length === 0) return null;
      const mesh = new InstancedMesh(geometry, material, items.length);
      mesh.frustumCulled = false;
      mesh.renderOrder = renderOrder;
      items.forEach((incident, i) => {
        normal.copy(normals.get(incident.id) as Vector3);
        place(incident, normal, initialScale, position, scale);
        quaternion.setFromUnitVectors(UP, normal);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      this.markerGroup.add(mesh);
      this.markerMeshes.push(mesh);
      this.markerLayers.push({ mesh, items, place });
      return mesh;
    };

    const geo = this.sharedGeometry;
    const mats = this.sharedMaterials;

    // Tier 1: column + glowing head + halo + pulsing ring.
    const t1 = byTier[1];
    const h1 = COLUMN_HEIGHT[1] ?? 0.14;
    addInstanced(geo.column, mats.t1, t1, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS), s.set(0.8 * ms, h1 * ms, 0.8 * ms)));
    addInstanced(geo.unitSphere, mats.t1Head, t1, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + h1 * ms), s.setScalar(0.0115 * ms)));
    addInstanced(geo.unitSphere, mats.t1Halo, t1, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + h1 * ms), s.setScalar(0.024 * ms)), 2);
    const ring = addInstanced(geo.pulseRing, mats.t1Ring, t1, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(SURFACE + 0.001), s.setScalar(Math.max(0.35, ms))), 3);
    if (ring) {
      const phases = new Float32Array(t1.length);
      t1.forEach((_incident, i) => {
        phases[i] = (i * 0.6180339887) % 1;
      });
      ring.geometry = ring.geometry.clone();
      ring.geometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
    }

    // Tier 2: medium amber column.
    const t2 = byTier[2];
    const h2 = COLUMN_HEIGHT[2] ?? 0.07;
    addInstanced(geo.column, mats.t2, t2, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS), s.set(0.65 * ms, h2 * ms, 0.65 * ms)));
    addInstanced(geo.unitSphere, mats.t2, t2, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + h2 * ms), s.setScalar(0.0072 * ms)));
    addInstanced(geo.unitSphere, mats.t2Halo, t2, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + h2 * ms), s.setScalar(0.014 * ms)), 2);

    // Tier 3: compact teal node on the surface.
    const t3 = byTier[3];
    addInstanced(geo.unitSphere, mats.t3, t3, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + 0.004 + 0.002 * ms), s.setScalar(0.0085 * ms)));
    addInstanced(geo.unitSphere, mats.t3Halo, t3, (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + 0.004 + 0.002 * ms), s.setScalar(0.015 * ms)), 2);

    // Tier 4: tiny dim dot.
    addInstanced(geo.unitSphere, mats.t4, byTier[4], (_i, n, ms, p, s) => void (p.copy(n).multiplyScalar(GLOBE_RADIUS + 0.003 + 0.001 * ms), s.setScalar(0.0055 * ms)), 1);

    // Invisible, generous hit-targets used for raycasting.
    const hitGeometry = this.sharedGeometry.hit;
    this.hitIds = incidents.map((incident) => incident.id);
    this.hitCenters = new Float32Array(incidents.length * 3);
    this.hitRadii = new Float32Array(incidents.length);
    const hit = new InstancedMesh(hitGeometry, this.sharedMaterials.hit, incidents.length);
    incidents.forEach((incident, i) => {
      const n = normals.get(incident.id) as Vector3;
      const lift = (COLUMN_HEIGHT[incident.tier] ?? 0.006) * 0.55;
      position.copy(n).multiplyScalar(GLOBE_RADIUS + lift);
      const radius = HIT_RADIUS[incident.tier];
      scale.setScalar(radius);
      matrix.compose(position, quaternion.identity(), scale);
      hit.setMatrixAt(i, matrix);
      this.hitCenters.set([position.x, position.y, position.z], i * 3);
      this.hitRadii[i] = radius;
    });
    hit.instanceMatrix.needsUpdate = true;
    hit.visible = false;
    hit.frustumCulled = false;
    hit.updateMatrixWorld(true);
    this.scene.add(hit);
    this.hitMesh = hit;

    if (this.hoveredId && !this.incidentById.has(this.hoveredId)) this.emitHover(null);
    this.pickDirty = this.pointerInside;
  }

  setArcs(arcs: readonly Arc[]): void {
    this.disposeArcs();
    if (arcs.length === 0) return;

    this.arcRuntime = arcs.map((arc, index) => {
      const points = geodesicArcPoints({ lat: arc.startLat, lon: arc.startLon }, { lat: arc.endLat, lon: arc.endLon }, 72);
      return { points, color: new Color(TIER_META[arc.tier].color), phase: (index * 0.37) % 1 };
    });

    for (const runtime of this.arcRuntime) {
      const geometry = new BufferGeometry().setFromPoints(runtime.points);
      const material = new LineBasicMaterial({ color: runtime.color, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending });
      const line = new Line(geometry, material);
      line.frustumCulled = false;
      this.arcGroup.add(line);
      this.arcLines.push(line);
    }

    const total = this.arcRuntime.length * ARC_PULSES * ARC_TRAIL;
    const geometry = new BufferGeometry();
    const positions = new BufferAttribute(new Float32Array(total * 3), 3);
    positions.setUsage(DynamicDrawUsage);
    const sizes = new BufferAttribute(new Float32Array(total), 1);
    sizes.setUsage(DynamicDrawUsage);
    const alphas = new BufferAttribute(new Float32Array(total), 1);
    alphas.setUsage(DynamicDrawUsage);
    const colors = new BufferAttribute(new Float32Array(total * 3), 3);
    this.arcRuntime.forEach((runtime, a) => {
      for (let i = 0; i < ARC_PULSES * ARC_TRAIL; i += 1) {
        const bright = runtime.color.clone().lerp(new Color(0xffffff), 0.35);
        colors.setXYZ(a * ARC_PULSES * ARC_TRAIL + i, bright.r, bright.g, bright.b);
      }
    });
    geometry.setAttribute('position', positions);
    geometry.setAttribute('aSize', sizes);
    geometry.setAttribute('aAlpha', alphas);
    geometry.setAttribute('aColor', colors);
    const material = new ShaderMaterial({
      vertexShader: travellerShader.vertex,
      fragmentShader: travellerShader.fragment,
      uniforms: { uPixelRatio: this.pixelRatioUniform },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.travellers = new Points(geometry, material);
    this.travellers.frustumCulled = false;
    this.arcGroup.add(this.travellers);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('end', this.handleControlsEnd);
    this.controls.dispose();

    this.disposeMarkers();
    this.disposeArcs();
    this.clearGroup(this.landGroup);
    this.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as Material | Material[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });
    Object.values(this.sharedGeometry).forEach((g) => g.dispose());
    Object.values(this.sharedMaterials).forEach((m) => m.dispose());
    this.disposables.forEach((d) => d.dispose());
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  /* --------------------------- scene construction ------------------------ */

  private readonly sharedGeometry = {
    column: new CylinderGeometry(0.0042, 0.0056, 1, 8, 1).translate(0, 0.5, 0),
    unitSphere: new SphereGeometry(1, 14, 10),
    pulseRing: new RingGeometry(0.011, 0.0155, 40).rotateX(-Math.PI / 2),
    hit: new IcosahedronGeometry(1, 0),
  };

  private readonly sharedMaterials = {
    t1: new MeshBasicMaterial({ color: TIER_META[1].color }),
    t1Head: new MeshBasicMaterial({ color: 0xffd6de }),
    t1Halo: new MeshBasicMaterial({ color: TIER_META[1].color, transparent: true, opacity: 0.13, blending: AdditiveBlending, depthWrite: false }),
    t1Ring: new ShaderMaterial({
      vertexShader: pulseRingShader.vertex,
      fragmentShader: pulseRingShader.fragment,
      uniforms: { uTime: this.timeUniform, uColor: { value: new Color(TIER_META[1].color) } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    }),
    t2: new MeshBasicMaterial({ color: TIER_META[2].color }),
    t2Halo: new MeshBasicMaterial({ color: TIER_META[2].color, transparent: true, opacity: 0.11, blending: AdditiveBlending, depthWrite: false }),
    t3: new MeshBasicMaterial({ color: TIER_META[3].color }),
    t3Halo: new MeshBasicMaterial({ color: TIER_META[3].color, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false }),
    t4: new MeshBasicMaterial({ color: TIER_META[4].color, transparent: true, opacity: 0.38, depthWrite: false }),
    hit: new MeshBasicMaterial({ visible: false }),
  };

  private buildStars(): void {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    const v = new Vector3();
    for (let i = 0; i < count; i += 1) {
      v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(60 + Math.random() * 40);
      positions.set([v.x, v.y, v.z], i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    const material = new ShaderMaterial({
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = 1.0 + fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453) * 1.4;
        }
      `,
      fragmentShader: /* glsl */ `
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.1, d) * 0.55;
          gl_FragColor = vec4(0.72, 0.9, 1.0, a);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    const stars = new Points(geometry, material);
    stars.frustumCulled = false;
    this.scene.add(stars);
  }

  private buildGlobeBody(): void {
    const sphere = new SphereGeometry(GLOBE_RADIUS, 96, 64);
    const base = new ShaderMaterial({ vertexShader: baseSphereShader.vertex, fragmentShader: baseSphereShader.fragment });
    this.scene.add(new Mesh(sphere, base));

    const rim = new Mesh(
      new SphereGeometry(GLOBE_RADIUS * 1.012, 96, 64),
      new ShaderMaterial({
        vertexShader: rimShader.vertex,
        fragmentShader: rimShader.fragment,
        uniforms: { uColor: { value: new Color(0x38e8d0) } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.scene.add(rim);

    const atmosphereRadius = 1.22;
    const atmosphere = new Mesh(
      new SphereGeometry(atmosphereRadius, 96, 64),
      new ShaderMaterial({
        vertexShader: atmosphereShader.vertex,
        fragmentShader: atmosphereShader.fragment,
        uniforms: {
          uColor: { value: new Color(0x1fb8c8) },
          uNorm: { value: Math.sqrt(1 - 1 / (atmosphereRadius * atmosphereRadius)) },
        },
        side: BackSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.scene.add(atmosphere);

    const grid = new BufferGeometry();
    grid.setAttribute('position', new Float32BufferAttribute(graticuleSegments(GLOBE_RADIUS + 0.0012, 15, 3), 3));
    const gridMaterial = new LineBasicMaterial({ color: TEAL, transparent: true, opacity: 0.12, depthWrite: false });
    const gridLines = new LineSegments(grid, gridMaterial);
    gridLines.frustumCulled = false;
    this.scene.add(gridLines);
  }

  private buildOrbitalRing(): LineLoop {
    const tilt = new Group();
    tilt.rotation.set(0.42, 0, -0.32);
    tilt.add(this.ringGroup);
    this.scene.add(tilt);

    const radius = 1.55;
    const torus = new Mesh(
      new TorusGeometry(radius, 0.0022, 8, 256).rotateX(Math.PI / 2),
      new MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false }),
    );
    this.ringGroup.add(torus);

    const dashPoints: Vector3[] = [];
    for (let i = 0; i < 180; i += 1) {
      const a = (i / 180) * Math.PI * 2;
      dashPoints.push(new Vector3(Math.cos(a) * (radius + 0.12), 0, Math.sin(a) * (radius + 0.12)));
    }
    const dashed = new LineLoop(
      new BufferGeometry().setFromPoints(dashPoints),
      new LineDashedMaterial({ color: TEAL, transparent: true, opacity: 0.3, dashSize: 0.025, gapSize: 0.04, depthWrite: false }),
    );
    dashed.computeLineDistances();
    tilt.add(dashed);

    // Satellites travelling with the ring.
    const satGeometry = new BufferGeometry();
    const satCount = 3;
    const satPositions = new Float32Array(satCount * 3);
    const satColors = new Float32Array(satCount * 3);
    const satSizes = new Float32Array(satCount).fill(9);
    const satAlpha = new Float32Array(satCount).fill(1);
    const color = new Color(0x9ff7ea);
    for (let i = 0; i < satCount; i += 1) {
      const a = (i / satCount) * Math.PI * 2 + 0.6;
      satPositions.set([Math.cos(a) * radius, 0, Math.sin(a) * radius], i * 3);
      satColors.set([color.r, color.g, color.b], i * 3);
    }
    satGeometry.setAttribute('position', new BufferAttribute(satPositions, 3));
    satGeometry.setAttribute('aSize', new BufferAttribute(satSizes, 1));
    satGeometry.setAttribute('aAlpha', new BufferAttribute(satAlpha, 1));
    satGeometry.setAttribute('aColor', new BufferAttribute(satColors, 3));
    const sats = new Points(
      satGeometry,
      new ShaderMaterial({
        vertexShader: travellerShader.vertex,
        fragmentShader: travellerShader.fragment,
        uniforms: { uPixelRatio: this.pixelRatioUniform },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    sats.frustumCulled = false;
    this.ringGroup.add(sats);
    return dashed;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Keep the whole globe visible in portrait viewports by widening the vertical FOV.
    const baseFov = 45;
    this.camera.fov = aspect >= 1 ? baseFov : (2 * Math.atan(Math.tan((baseFov * Math.PI) / 360) / aspect) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.timeUniform.value += dt;
    const time = this.timeUniform.value;

    this.updateFlight(now);

    const distance = this.camera.position.length();
    this.controls.rotateSpeed = clamp(0.06 + (distance - MIN_DISTANCE) * 0.22, 0.06, 0.85);
    const desiredScale = markerScaleForDistance(distance);
    if (Math.abs(desiredScale - this.lastMarkerScale) > 0.012) {
      this.applyMarkerScale(desiredScale);
    }
    const idle = now - this.lastInteraction > 2500;
    this.controls.autoRotate = this.autoRotatePref && !this.userActive && !this.flight && this.selectedId === null && idle;
    this.controls.update(dt);

    this.ringGroup.rotation.y += dt * 0.09;
    this.dashedRing.rotation.y -= dt * 0.05;

    this.updateArcs(time);
    this.updateSelection(time);

    // Re-pick periodically so hover stays correct while the globe moves under a still pointer.
    if (this.pointerInside && now - this.lastPick > 140) this.pickDirty = true;
    if (this.pickDirty && !this.userActive) {
      this.pickDirty = false;
      this.lastPick = now;
      this.updateHover();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private applyMarkerScale(ms: number): void {
    this.lastMarkerScale = ms;
    if (this.markerLayers.length === 0) return;
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const position = new Vector3();
    const scale = new Vector3();
    const normal = new Vector3();

    for (const layer of this.markerLayers) {
      layer.items.forEach((incident, i) => {
        const n = this.incidentNormals.get(incident.id);
        if (!n) return;
        normal.copy(n);
        layer.place(incident, normal, ms, position, scale);
        quaternion.setFromUnitVectors(UP, normal);
        matrix.compose(position, quaternion, scale);
        layer.mesh.setMatrixAt(i, matrix);
      });
      layer.mesh.instanceMatrix.needsUpdate = true;
    }

    // Keep hit-target centers aligned with scaled column heights.
    if (this.hitMesh && this.visibleIncidents.length > 0) {
      this.visibleIncidents.forEach((incident, i) => {
        const n = this.incidentNormals.get(incident.id);
        if (!n) return;
        const lift = (COLUMN_HEIGHT[incident.tier] ?? 0.006) * 0.55 * ms;
        position.copy(n).multiplyScalar(GLOBE_RADIUS + lift);
        scale.setScalar(this.hitRadii[i]);
        matrix.compose(position, quaternion.identity(), scale);
        this.hitMesh?.setMatrixAt(i, matrix);
        this.hitCenters.set([position.x, position.y, position.z], i * 3);
      });
      this.hitMesh.instanceMatrix.needsUpdate = true;
    }

    this.selection.scale.setScalar(Math.max(0.32, ms));
    this.hoverRing.scale.setScalar(Math.max(0.32, ms));
  }

  private updateFlight(now: number): void {
    const plan = this.flight;
    if (!plan) return;
    const u = clamp((now - plan.startedAt) / plan.duration, 0, 1);
    const eased = easeInOutCubic(u);
    const dir = slerpDirection(plan.startDir, plan.endDir, eased);
    const dist = plan.startDistance + (plan.endDistance - plan.startDistance) * eased;
    this.camera.position.copy(dir.multiplyScalar(dist));
    if (u >= 1) this.flight = null;
  }

  private updateArcs(time: number): void {
    const travellers = this.travellers;
    if (!travellers || this.arcRuntime.length === 0) return;
    const position = travellers.geometry.getAttribute('position') as BufferAttribute;
    const size = travellers.geometry.getAttribute('aSize') as BufferAttribute;
    const alpha = travellers.geometry.getAttribute('aAlpha') as BufferAttribute;
    const p = new Vector3();
    let index = 0;
    for (const runtime of this.arcRuntime) {
      for (let j = 0; j < ARC_PULSES; j += 1) {
        const head = (time * 0.2 + runtime.phase + j / ARC_PULSES) % 1;
        for (let k = 0; k < ARC_TRAIL; k += 1) {
          const t = head - k * 0.016;
          if (t < 0) {
            alpha.setX(index, 0);
          } else {
            pointOnPolyline(runtime.points, t, p);
            position.setXYZ(index, p.x, p.y, p.z);
            const fade = 1 - k / ARC_TRAIL;
            size.setX(index, 3 + 7 * fade * fade);
            alpha.setX(index, fade * fade);
          }
          index += 1;
        }
      }
    }
    position.needsUpdate = true;
    size.needsUpdate = true;
    alpha.needsUpdate = true;
  }

  private updateSelection(time: number): void {
    if (!this.selection.visible) return;
    const pulse = 1 + 0.18 * Math.sin(time * 3.2);
    this.selectionRing.scale.set(pulse, 1, pulse);
    this.selectionGlow.scale.setScalar(0.17 + 0.05 * Math.sin(time * 3.2 + 1));
  }

  /* ------------------------------ interaction ---------------------------- */

  private readonly handleControlsStart = (): void => {
    this.userActive = true;
    this.flight = null;
  };

  private readonly handleControlsEnd = (): void => {
    this.userActive = false;
    this.lastInteraction = performance.now();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    this.pointerInside = true;
    this.pickDirty = true;
    if (Math.hypot(event.clientX - this.downX, event.clientY - this.downY) > 5) this.dragged = true;
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.downX = event.clientX;
    this.downY = event.clientY;
    this.dragged = false;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const moved = Math.hypot(event.clientX - this.downX, event.clientY - this.downY);
    if (this.dragged || moved > 5) return;
    const picked = this.pickAt(event.clientX, event.clientY);
    if (!picked) return;
    if (picked.nearby.length > 1) {
      this.emitHover(null);
      this.callbacks.onPickZone(picked.nearby, picked.primary);
      const currentDist = this.camera.position.length();
      const targetDist = Math.max(1.28, Math.min(currentDist * 0.78, 2.25));
      this.flyTo(picked.primary.lat, picked.primary.lon, targetDist);
    } else {
      this.emitHover(null);
      this.callbacks.onSelect(picked.primary.id);
    }
  };

  private readonly handlePointerLeave = (): void => {
    this.pointerInside = false;
    this.pickDirty = false;
    this.emitHover(null);
  };

  /**
   * Raycasts against the hit-target instances and collects both ray-intersected
   * candidates and close angular neighbors (scaled to the current camera zoom).
   */
  private pickAt(clientX: number, clientY: number): { primary: Incident; nearby: Incident[] } | null {
    const mesh = this.hitMesh;
    if (!mesh) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(mesh, false);
    if (hits.length === 0) return null;

    const cameraDistance = this.camera.position.length();
    const hitScale = hitScaleForDistance(cameraDistance);
    const ray = this.raycaster.ray;
    const globePoint = ray.intersectSphere(this.globeSphere, new Vector3());
    const globeDistance = globePoint ? ray.origin.distanceTo(globePoint) : Infinity;
    const center = new Vector3();

    let best = -1;
    let bestScore = Infinity;
    const rayHitIds = new Set<string>();
    for (const hit of hits) {
      if (hit.instanceId === undefined || hit.distance > globeDistance + 0.012) continue;
      center.fromArray(this.hitCenters, hit.instanceId * 3);
      const effectiveRadius = this.hitRadii[hit.instanceId] * hitScale;
      const distToRay = Math.sqrt(ray.distanceSqToPoint(center));
      if (distToRay > effectiveRadius * 1.15) continue;
      const score = distToRay / effectiveRadius;
      rayHitIds.add(this.hitIds[hit.instanceId]);
      if (score < bestScore) {
        bestScore = score;
        best = hit.instanceId;
      }
    }
    if (best < 0) return null;
    const primary = this.incidentById.get(this.hitIds[best]);
    if (!primary) return null;

    const angularRadius = pickRadiusForDistance(cameraDistance);
    const nearby = findNearbyIncidents(primary, this.visibleIncidents, angularRadius, rayHitIds);
    return { primary, nearby };
  }

  private updateHover(): void {
    if (!this.pointerInside) return;
    const picked = this.pickAt(this.pointerX, this.pointerY);
    if (!picked) {
      this.emitHover(null);
      return;
    }
    if (picked.primary.id === this.hoveredId && picked.nearby.length === this.hoveredCount) return;
    this.emitHover({ incident: picked.primary, nearbyCount: picked.nearby.length });
  }

  private placeHoverRing(incident: Incident): void {
    const normal = latLonToVector3(incident.lat, incident.lon, 1).normalize();
    const lift = (COLUMN_HEIGHT[incident.tier] ?? 0) * this.lastMarkerScale + 0.004;
    this.hoverRing.position.copy(normal).multiplyScalar(GLOBE_RADIUS + (incident.tier <= 2 ? lift : 0.005));
    this.hoverRing.quaternion.setFromUnitVectors(UP, normal);
    this.hoverRing.scale.setScalar(Math.max(0.32, this.lastMarkerScale));
    this.hoverRing.visible = true;
  }

  private emitHover(info: HoverInfo | null): void {
    const id = info?.incident.id ?? null;
    const count = info?.nearbyCount ?? 0;
    if (id === this.hoveredId && count === this.hoveredCount) return;
    this.hoveredId = id;
    this.hoveredCount = count;
    this.canvas.style.cursor = id ? 'pointer' : '';
    if (info && info.incident.id !== this.selectedId) {
      this.placeHoverRing(info.incident);
    } else if (this.externalHighlightId) {
      const ext = this.incidentById.get(this.externalHighlightId);
      if (ext) this.placeHoverRing(ext);
      else this.hoverRing.visible = false;
    } else {
      this.hoverRing.visible = false;
    }
    this.callbacks.onHover(info);
  }

  /* ------------------------------- cleanup ------------------------------- */

  private clearGroup(group: Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      const obj = child as Mesh;
      obj.geometry?.dispose();
      const material = obj.material as Material | Material[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    }
  }

  private disposeMarkers(): void {
    for (const mesh of this.markerMeshes) {
      this.markerGroup.remove(mesh);
      if (mesh.geometry !== undefined && !Object.values(this.sharedGeometry).includes(mesh.geometry as never)) mesh.geometry.dispose();
      mesh.dispose();
    }
    this.markerMeshes = [];
    this.markerLayers = [];
    this.incidentNormals.clear();
    if (this.hitMesh) {
      this.scene.remove(this.hitMesh);
      this.hitMesh.dispose();
      this.hitMesh = null;
    }
    this.hitIds = [];
  }

  private disposeArcs(): void {
    for (const line of this.arcLines) {
      this.arcGroup.remove(line);
      line.geometry.dispose();
      (line.material as Material).dispose();
    }
    this.arcLines = [];
    if (this.travellers) {
      this.arcGroup.remove(this.travellers);
      this.travellers.geometry.dispose();
      (this.travellers.material as Material).dispose();
      this.travellers = null;
    }
    this.arcRuntime = [];
  }
}

/* -------------------------------------------------------------------------- */
/* React wrapper                                                              */
/* -------------------------------------------------------------------------- */

export const CyberGlobe = forwardRef<CyberGlobeHandle, CyberGlobeProps>(function CyberGlobe(
  { land, incidents, arcs, selected, highlightedId = null, autoRotate, onSelect, onPickZone },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GlobeEngine | null>(null);
  const onSelectRef = useRef(onSelect);
  const onPickZoneRef = useRef(onPickZone);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onPickZoneRef.current = onPickZone;
  }, [onPickZone]);

  useImperativeHandle(ref, () => ({
    flyTo: (lat, lon, distance) => engineRef.current?.flyTo(lat, lon, distance),
  }));

  // Engine lifecycle.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let engine: GlobeEngine;
    try {
      engine = new GlobeEngine(container, {
        onSelect: (id) => onSelectRef.current(id),
        onPickZone: (nearby, anchor) => {
          if (onPickZoneRef.current) onPickZoneRef.current(nearby, anchor);
          else onSelectRef.current(anchor.id);
        },
        onHover: setHoverInfo,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'WebGL no disponible');
      return undefined;
    }
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setLand(land);
  }, [land]);

  useEffect(() => {
    engineRef.current?.setIncidents(incidents);
  }, [incidents]);

  useEffect(() => {
    engineRef.current?.setArcs(arcs);
  }, [arcs]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    engineRef.current?.setHighlighted(highlightedId);
  }, [highlightedId]);

  const selectedId = selected?.id ?? null;
  useEffect(() => {
    engineRef.current?.setSelected(selected);
    // Only re-run when the selected incident id changes, not on every object identity change.
  }, [selectedId]);

  // Tooltip follows the pointer without re-rendering React on every mouse move.
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tooltip = tooltipRef.current;
    const container = containerRef.current;
    if (!tooltip || !container) return;
    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const flipX = x > rect.width - 280;
    const flipY = y < 120;
    tooltip.style.transform = `translate(${flipX ? x - 16 : x + 16}px, ${flipY ? y + 18 : y - 16}px) translate(${flipX ? '-100%' : '0'}, ${flipY ? '0' : '-100%'})`;
  };

  const hovered = hoverInfo?.incident ?? null;
  const nearbyCount = hoverInfo?.nearbyCount ?? 0;
  const tierMeta = hovered ? TIER_META[hovered.tier] : null;

  return (
    <div className="globe-root" ref={containerRef} onPointerMove={handlePointerMove} role="img" aria-label="Globo 3D interactivo con incidentes de ciberseguridad">
      {error && (
        <div className="globe-error" role="alert">
          <strong>No se pudo iniciar el globo 3D.</strong>
          <span>Tu navegador o dispositivo no tiene WebGL disponible. Probá con otro navegador o activá la aceleración por hardware.</span>
        </div>
      )}
      <div ref={tooltipRef} className={`globe-tooltip${hovered ? ' is-visible' : ''}`} aria-hidden="true">
        {hovered && tierMeta && (
          <>
            <div className="tooltip-org">{hovered.org}</div>
            <div className="tooltip-meta">
              <span className="tier-chip" style={{ ['--tier' as string]: tierMeta.color }}>
                T{hovered.tier} · {tierMeta.label}
              </span>
              <span>{hovered.country}</span>
            </div>
            {hovered.sectors[0] && <div className="tooltip-sector">{hovered.sectors.join(' · ')}</div>}
            {nearbyCount > 1 && (
              <div className="tooltip-cluster">
                +{nearbyCount - 1} incidentes en esta zona · clic para elegir
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
});
