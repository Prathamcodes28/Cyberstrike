import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw } from 'lucide-react';
import type { DeviceCategory, DeviceRecord } from '../types/ewaste';
import { CATEGORY_SHORT_LABELS } from '../utils/deviceGraphics';

interface FlowNodeSpec {
  id: string;
  label: string;
  sublabel: string;
  pos: [number, number, number];
  color: number;
  hex: string;
}

interface FlowConduitSpec {
  id: string;
  from: string;
  to: string;
  label: string;
  kg: number;
  color: number;
  radius: number;
}

export function ThreeCustodyFlow3D({ devices }: { devices: DeviceRecord[] }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hoveredItem, setHoveredItem] = useState<{ title: string; detail: string } | null>(null);
  const [webglError, setWebglError] = useState(false);

  const totalKg = Math.max(
    devices.reduce((s, d) => s + (d.actual_weight_kg ?? d.estimated_weight_kg), 0),
    1
  );
  const queuedKg = devices
    .filter(
      (d) =>
        d.status === 'IN_COLLECTION_LOT' ||
        d.status === 'PICKUP_REQUESTED' ||
        d.status === 'REGISTERED'
    )
    .reduce((s, d) => s + d.estimated_weight_kg, 0);
  const verifiedKg = devices
    .filter(
      (d) =>
        d.status === 'PICKED_UP' ||
        d.status === 'HANDED_OVER_TO_RECYCLER' ||
        d.status === 'RECYCLED_CERTIFIED'
    )
    .reduce((s, d) => s + (d.actual_weight_kg ?? d.estimated_weight_kg), 0);

  const cuAuKg = Number((totalKg * 0.34).toFixed(1));
  const steelAlKg = Number((totalKg * 0.42).toFixed(1));
  const hazardKg = Number((totalKg * 0.14).toFixed(1));
  const polymerKg = Number(Math.max(1, totalKg - cuAuKg - steelAlKg - hazardKg).toFixed(1));

  const nodes: FlowNodeSpec[] = [
    {
      id: 'gen',
      label: 'Sellers',
      sublabel: `${totalKg.toFixed(1)} kg Listed`,
      pos: [-5.4, 0.55, 0],
      color: 0x0f172a,
      hex: '#0F172A',
    },
    {
      id: 'lots',
      label: 'Collection Lots',
      sublabel: `${devices.length} Batches`,
      pos: [-1.8, 0.55, 0],
      color: 0x334155,
      hex: '#334155',
    },
    {
      id: 'transit',
      label: 'Pickup & Sorting',
      sublabel: `${queuedKg.toFixed(1)} kg`,
      pos: [1.6, 0.55, -1.5],
      color: 0x0284c7,
      hex: '#0284C7',
    },
    {
      id: 'cpcb',
      label: 'Verified Recyclers',
      sublabel: `${verifiedKg.toFixed(1)} kg`,
      pos: [1.6, 0.55, 1.3],
      color: 0x10b981,
      hex: '#10B981',
    },
    {
      id: 'cu',
      label: 'Copper & Gold',
      sublabel: `${cuAuKg} kg`,
      pos: [5.4, 0.45, -2.0],
      color: 0x059669,
      hex: '#059669',
    },
    {
      id: 'fe',
      label: 'Steel & Aluminum',
      sublabel: `${steelAlKg} kg`,
      pos: [5.4, 0.45, -0.65],
      color: 0x475569,
      hex: '#475569',
    },
    {
      id: 'haz',
      label: 'Safe Disposal',
      sublabel: `${hazardKg} kg`,
      pos: [5.4, 0.45, 0.7],
      color: 0xf59e0b,
      hex: '#F59E0B',
    },
    {
      id: 'poly',
      label: 'Recycled Plastics',
      sublabel: `${polymerKg} kg`,
      pos: [5.4, 0.45, 2.05],
      color: 0x0ea5e9,
      hex: '#0EA5E9',
    },
  ];

  const conduits: FlowConduitSpec[] = [
    {
      id: 'c1',
      from: 'gen',
      to: 'lots',
      label: 'Sellers → Collection Lots',
      kg: totalKg,
      color: 0x334155,
      radius: 0.11,
    },
    {
      id: 'c2',
      from: 'lots',
      to: 'transit',
      label: 'Lots → Pickup & Sorting',
      kg: queuedKg,
      color: 0x0284c7,
      radius: 0.08,
    },
    {
      id: 'c3',
      from: 'lots',
      to: 'cpcb',
      label: 'Lots → Verified Recyclers',
      kg: verifiedKg,
      color: 0x10b981,
      radius: 0.1,
    },
    {
      id: 'c4',
      from: 'cpcb',
      to: 'cu',
      label: 'Recovered Copper & Gold',
      kg: cuAuKg,
      color: 0x059669,
      radius: 0.065,
    },
    {
      id: 'c5',
      from: 'cpcb',
      to: 'fe',
      label: 'Recovered Steel & Aluminum',
      kg: steelAlKg,
      color: 0x475569,
      radius: 0.075,
    },
    {
      id: 'c6',
      from: 'cpcb',
      to: 'haz',
      label: 'Safely Treated Batteries & Glass',
      kg: hazardKg,
      color: 0xf59e0b,
      radius: 0.055,
    },
    {
      id: 'c7',
      from: 'cpcb',
      to: 'poly',
      label: 'Recycled Clean Plastics',
      kg: polymerKg,
      color: 0x0ea5e9,
      radius: 0.048,
    },
  ];

  const resetRef = useRef<(() => void) | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 420;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.Fog(0x0f172a, 16, 36);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 6.8, 11.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.35, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.46;

    resetRef.current = () => {
      camera.position.set(0, 6.8, 11.2);
      controls.target.set(0, 0.35, 0);
      controls.update();
    };

    scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(5, 10, 6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);
    const emeraldRim = new THREE.DirectionalLight(0x10b981, 1.0);
    emeraldRim.position.set(-6, 4, -6);
    scene.add(emeraldRim);

    // Base Spatial Platform + Grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 14),
      new THREE.MeshStandardMaterial({ color: 0x0b1222, roughness: 0.85, metalness: 0.15 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(18, 24, 0x1e293b, 0x162033);
    grid.position.y = 0.005;
    scene.add(grid);

    const nodeMap = new Map<string, FlowNodeSpec>();
    const clickableMeshes: THREE.Object3D[] = [];
    const projectedPos = new THREE.Vector3();

    // Create 3D Pedestal Nodes
    for (const node of nodes) {
      nodeMap.set(node.id, node);
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(node.pos[0], 0, node.pos[2]);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.68, 0.32, 28),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.7,
          roughness: 0.25,
        })
      );
      pedestal.position.y = 0.16;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;

      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.48, 24),
        new THREE.MeshStandardMaterial({
          color: node.color,
          metalness: 0.35,
          roughness: 0.25,
          emissive: new THREE.Color(node.color),
          emissiveIntensity: 0.35,
        })
      );
      core.position.y = 0.52;
      core.userData.title = node.label;
      core.userData.detail = node.sublabel;
      clickableMeshes.push(core);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.03, 12, 32),
        new THREE.MeshBasicMaterial({ color: node.color })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.03;

      nodeGroup.add(pedestal, core, halo);
      scene.add(nodeGroup);
    }

    // Create 3D Tube Conduits + Animated Particle Curves
    const flowCurves: Array<{ curve: THREE.CatmullRomCurve3; offset: number; color: number }> = [];

    for (const cond of conduits) {
      const a = nodeMap.get(cond.from);
      const b = nodeMap.get(cond.to);
      if (!a || !b) continue;

      const p0 = new THREE.Vector3(a.pos[0], 0.55, a.pos[2]);
      const p3 = new THREE.Vector3(b.pos[0], 0.55, b.pos[2]);
      const midX = (p0.x + p3.x) * 0.5;
      const p1 = new THREE.Vector3(midX - 0.5, 0.95, p0.z);
      const p2 = new THREE.Vector3(midX + 0.5, 0.95, p3.z);

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, cond.radius, 12, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: cond.color,
        roughness: 0.28,
        metalness: 0.4,
        transparent: true,
        opacity: 0.72,
        emissive: new THREE.Color(cond.color),
        emissiveIntensity: 0.22,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      tubeMesh.userData.title = cond.label;
      tubeMesh.userData.detail = `${cond.kg.toFixed(1)} kg`;
      clickableMeshes.push(tubeMesh);
      scene.add(tubeMesh);

      flowCurves.push({ curve, offset: flowCurves.length * 0.14, color: cond.color });
    }

    // Instanced Flow Pulses along Conduits (3 spheres per conduit)
    const particlesPerCurve = 3;
    const totalParticles = flowCurves.length * particlesPerCurve;
    const pulseMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      totalParticles
    );
    pulseMesh.frustumCulled = false;
    scene.add(pulseMesh);

    const dummy = new THREE.Object3D();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let lastCast = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastCast < 40) return;
      lastCast = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        setHoveredItem({
          title: String(hit.userData.title ?? ''),
          detail: String(hit.userData.detail ?? ''),
        });
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredItem(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      elapsed += delta;

      let idx = 0;
      for (const fc of flowCurves) {
        for (let k = 0; k < particlesPerCurve; k++) {
          const t = (elapsed * 0.28 + fc.offset + k / particlesPerCurve) % 1;
          fc.curve.getPointAt(t, dummy.position);
          dummy.updateMatrix();
          pulseMesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
      pulseMesh.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);

      // Update projected HTML labels cleanly over each 3D node
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 420;
      for (const node of nodes) {
        const el = labelRefs.current[node.id];
        if (!el) continue;
        projectedPos.set(node.pos[0], 1.18, node.pos[2]).project(camera);
        if (projectedPos.z > 1) {
          el.style.opacity = '0';
        } else {
          const sx = ((projectedPos.x + 1) / 2) * w;
          const sy = (-(projectedPos.y - 1) / 2) * h;
          el.style.opacity = '1';
          el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [totalKg, devices.length]);

  if (webglError) {
    return (
      <div
        role="region"
        aria-label="Live recycling and custody flow summary"
        className="bg-[#0F172A] text-white rounded-xl p-6 space-y-4"
      >
        <div className="text-sm font-bold">Live Recycling &amp; Custody Flow</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          {nodes.map((n) => (
            <div key={n.id} className="p-3 rounded-lg bg-slate-800/80 border border-slate-700">
              <div className="text-xs font-semibold text-white">{n.label}</div>
              <div className="text-xs text-emerald-400 font-mono mt-0.5">{n.sublabel}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Interactive recycling and material recovery flow"
      className="relative w-full h-[430px] rounded-xl overflow-hidden border border-slate-800 bg-[#0F172A] select-none"
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected Floating Node Labels */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {nodes.map((node) => (
          <div
            key={node.id}
            ref={(el) => {
              labelRefs.current[node.id] = el;
            }}
            className="absolute top-0 left-0 px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-700 text-center whitespace-nowrap transition-opacity"
          >
            <div className="text-[11px] font-semibold text-white leading-tight">{node.label}</div>
            <div className="text-[10px] font-mono text-emerald-400 tabular-nums">
              {node.sublabel}
            </div>
          </div>
        ))}
      </div>

      {/* Top Overlay Header */}
      <div className="absolute top-3.5 left-3.5 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="px-3.5 py-2 rounded-lg bg-slate-900/90 border border-slate-700/80 text-white">
          <div className="text-xs font-bold">Live Recycling &amp; Custody Flow</div>
          <div className="text-xs text-slate-300">
            Drag to rotate · Scroll to zoom · Hover any path to see material volume
          </div>
        </div>
        {hoveredItem && (
          <div className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
            {hoveredItem.title} · <span className="font-mono">{hoveredItem.detail}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => resetRef.current?.()}
        aria-label="Reset flow view"
        className="absolute top-3.5 right-3.5 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Reset View
      </button>
    </div>
  );
}

export function ThreeAnalyticsGraphs({
  categoryTotals,
  currentFormalRate,
}: {
  categoryTotals: Array<{ category: DeviceCategory; weight: number; pct: number }>;
  currentFormalRate: number;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [chartMode, setChartMode] = useState<'categories' | 'trend'>('categories');
  const [hoveredBar, setHoveredBar] = useState<{ label: string; value: string } | null>(null);
  const [webglError, setWebglError] = useState(false);

  const chartModeRef = useRef(chartMode);
  const resetRef = useRef<(() => void) | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    chartModeRef.current = chartMode;
  }, [chartMode]);

  const trendData = [
    { label: 'Jul', formal: 44, informal: 56 },
    { label: 'Aug', formal: 52, informal: 48 },
    { label: 'Sep', formal: 61, informal: 39 },
    { label: 'Oct', formal: 70, informal: 30 },
    { label: 'Nov', formal: 79, informal: 21 },
    { label: 'Dec', formal: currentFormalRate, informal: Math.max(0, 100 - currentFormalRate) },
  ];

  const maxCatWeight = Math.max(...categoryTotals.map((c) => c.weight), 1);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 420;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
    scene.fog = new THREE.Fog(0xf8fafc, 14, 30);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(5.4, 4.6, 8.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.3, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 5;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI * 0.48;

    resetRef.current = () => {
      camera.position.set(5.4, 4.6, 8.2);
      controls.target.set(0, 1.3, 0);
      controls.update();
    };

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0));
    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.7);
    dirLight.position.set(6, 9, 6);
    dirLight.castShadow = !isSoftwareGl;
    scene.add(dirLight);

    // Chart Stage Base + Back Grid Planes
    const baseDeck = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.2, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75, metalness: 0.1 })
    );
    baseDeck.position.set(0, -0.1, 0);
    baseDeck.receiveShadow = true;
    scene.add(baseDeck);

    const grid = new THREE.GridHelper(10.4, 16, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = 0.01;
    scene.add(grid);

    const backWall = new THREE.GridHelper(10.4, 12, 0xcbd5e1, 0xe2e8f0);
    backWall.rotation.x = Math.PI / 2;
    backWall.position.set(0, 2.2, -2.35);
    scene.add(backWall);

    // Group 1: Category 3D Pillars
    const catGroup = new THREE.Group();
    const catPillars: Array<{
      mesh: THREE.Mesh;
      targetH: number;
      key: string;
      worldX: number;
    }> = [];
    const catColors = [0x059669, 0x0f172a, 0x0284c7, 0xd97706, 0x10b981, 0x64748b];

    categoryTotals.forEach((item, i) => {
      const worldX = -4.0 + i * 1.6;
      const targetH = Math.max(0.28, (item.weight / maxCatWeight) * 3.4);
      const geo = new THREE.BoxGeometry(0.95, 1, 0.95);
      geo.translate(0, 0.5, 0);
      const mat = new THREE.MeshPhysicalMaterial({
        color: catColors[i % catColors.length],
        metalness: 0.25,
        roughness: 0.28,
        clearcoat: 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(worldX, 0.01, 0);
      mesh.scale.y = 0.05;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.label = CATEGORY_SHORT_LABELS[item.category];
      mesh.userData.value = `${item.weight.toFixed(1)} kg (${item.pct}%)`;
      catGroup.add(mesh);
      catPillars.push({ mesh, targetH, key: `cat-${item.category}`, worldX });
    });
    scene.add(catGroup);

    // Group 2: Monthly Diversion 3D Dual Bars + Trend Tube
    const trendGroup = new THREE.Group();
    const trendBars: Array<{
      formalMesh: THREE.Mesh;
      informalMesh: THREE.Mesh;
      formalH: number;
      informalH: number;
      key: string;
      worldX: number;
    }> = [];

    const arcPoints: THREE.Vector3[] = [];
    trendData.forEach((m, i) => {
      const worldX = -4.0 + i * 1.6;
      const formalH = Math.max(0.25, (m.formal / 100) * 3.4);
      const informalH = Math.max(0.15, (m.informal / 100) * 3.4);

      const fGeo = new THREE.BoxGeometry(0.55, 1, 0.55);
      fGeo.translate(0, 0.5, 0);
      const formalMesh = new THREE.Mesh(
        fGeo,
        new THREE.MeshPhysicalMaterial({
          color: 0x10b981,
          metalness: 0.25,
          roughness: 0.25,
          clearcoat: 0.4,
        })
      );
      formalMesh.position.set(worldX, 0.01, 0.55);
      formalMesh.scale.y = 0.05;
      formalMesh.castShadow = true;
      formalMesh.userData.label = `${m.label} Formal Capture`;
      formalMesh.userData.value = `${m.formal}%`;

      const iGeo = new THREE.BoxGeometry(0.55, 1, 0.55);
      iGeo.translate(0, 0.5, 0);
      const informalMesh = new THREE.Mesh(
        iGeo,
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          metalness: 0.2,
          roughness: 0.4,
        })
      );
      informalMesh.position.set(worldX, 0.01, -0.55);
      informalMesh.scale.y = 0.05;
      informalMesh.castShadow = true;
      informalMesh.userData.label = `${m.label} Informal Leakage`;
      informalMesh.userData.value = `${m.informal}%`;

      trendGroup.add(formalMesh, informalMesh);
      trendBars.push({
        formalMesh,
        informalMesh,
        formalH,
        informalH,
        key: `tr-${m.label}`,
        worldX,
      });
      arcPoints.push(new THREE.Vector3(worldX, formalH + 0.25, 0.55));
    });

    const trendCurve = new THREE.CatmullRomCurve3(arcPoints);
    const trendTube = new THREE.Mesh(
      new THREE.TubeGeometry(trendCurve, 40, 0.06, 10, false),
      new THREE.MeshStandardMaterial({
        color: 0x059669,
        emissive: 0x10b981,
        emissiveIntensity: 0.3,
        roughness: 0.25,
      })
    );
    trendGroup.add(trendTube);
    scene.add(trendGroup);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let lastCast = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastCast < 40) return;
      lastCast = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets =
        chartModeRef.current === 'categories'
          ? catPillars.map((p) => p.mesh)
          : trendBars.flatMap((t) => [t.formalMesh, t.informalMesh]);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        setHoveredBar({
          label: String(hit.userData.label ?? ''),
          value: String(hit.userData.value ?? ''),
        });
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredBar(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    const proj = new THREE.Vector3();
    let frameId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const isCat = chartModeRef.current === 'categories';
      catGroup.visible = isCat;
      trendGroup.visible = !isCat;

      if (isCat) {
        for (const p of catPillars) {
          p.mesh.scale.y = THREE.MathUtils.damp(p.mesh.scale.y, p.targetH, 7, delta);
        }
      } else {
        for (const t of trendBars) {
          t.formalMesh.scale.y = THREE.MathUtils.damp(t.formalMesh.scale.y, t.formalH, 7, delta);
          t.informalMesh.scale.y = THREE.MathUtils.damp(
            t.informalMesh.scale.y,
            t.informalH,
            7,
            delta
          );
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const w = container.clientWidth || 900;
      const h = container.clientHeight || 420;
      if (isCat) {
        for (const p of catPillars) {
          const el = labelRefs.current[p.key];
          if (!el) continue;
          proj.set(p.worldX, p.mesh.scale.y + 0.28, 0).project(camera);
          const sx = ((proj.x + 1) / 2) * w;
          const sy = (-(proj.y - 1) / 2) * h;
          el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
        }
      } else {
        for (const t of trendBars) {
          const el = labelRefs.current[t.key];
          if (!el) continue;
          proj.set(t.worldX, Math.max(t.formalMesh.scale.y, t.informalMesh.scale.y) + 0.45, 0).project(camera);
          const sx = ((proj.x + 1) / 2) * w;
          const sy = (-(proj.y - 1) / 2) * h;
          el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [maxCatWeight, currentFormalRate]);

  if (webglError) {
    return (
      <div
        role="region"
        aria-label="Recovery and diversion breakdown"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="text-sm font-bold text-slate-900">E-Waste Volume by Category</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {categoryTotals.map((item) => (
            <div key={item.category} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-800">
                {CATEGORY_SHORT_LABELS[item.category]}
              </div>
              <div className="text-sm font-mono font-bold text-emerald-700 mt-0.5">
                {item.weight.toFixed(1)} kg ({item.pct}%)
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Interactive recovery and diversion analytics"
      className="relative w-full h-[430px] rounded-xl overflow-hidden border border-slate-200 bg-[#F8FAFC] select-none"
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected Value Labels */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {chartMode === 'categories'
          ? categoryTotals.map((item) => (
              <div
                key={`cat-${item.category}`}
                ref={(el) => {
                  labelRefs.current[`cat-${item.category}`] = el;
                }}
                className="absolute top-0 left-0 px-2 py-0.5 rounded bg-white/95 border border-slate-200 text-center whitespace-nowrap shadow-xs"
              >
                <div className="text-[10px] font-semibold text-slate-800">
                  {CATEGORY_SHORT_LABELS[item.category]}
                </div>
                <div className="text-[10px] font-mono font-bold text-emerald-700 tabular-nums">
                  {item.weight.toFixed(1)} kg
                </div>
              </div>
            ))
          : trendData.map((m) => (
              <div
                key={`tr-${m.label}`}
                ref={(el) => {
                  labelRefs.current[`tr-${m.label}`] = el;
                }}
                className="absolute top-0 left-0 px-2 py-0.5 rounded bg-white/95 border border-slate-200 text-center whitespace-nowrap shadow-xs"
              >
                <div className="text-[10px] font-semibold text-slate-800">{m.label}</div>
                <div className="text-[10px] font-mono font-bold text-emerald-700 tabular-nums">
                  {m.formal}% Certified
                </div>
              </div>
            ))}
      </div>

      {/* Top Left Title + Hover Tooltip */}
      <div className="absolute top-3.5 left-3.5 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="px-3.5 py-2 rounded-lg bg-slate-900/90 text-white border border-slate-700/70">
          <div className="text-xs font-bold">
            {chartMode === 'categories'
              ? 'E-Waste Volume by Category'
              : 'Certified vs. Informal Recycling Trend'}
          </div>
          <div className="text-xs text-slate-300">
            Drag to rotate · Hover any bar for exact figures
          </div>
        </div>
        {hoveredBar && (
          <div className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
            {hoveredBar.label}: <span className="font-mono">{hoveredBar.value}</span>
          </div>
        )}
      </div>

      {/* Top Right Mode Switcher + Reset */}
      <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-2">
        <div
          role="group"
          aria-label="Chart view"
          className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70"
        >
          <button
            type="button"
            aria-pressed={chartMode === 'categories'}
            onClick={() => setChartMode('categories')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
              chartMode === 'categories'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            By Category
          </button>
          <button
            type="button"
            aria-pressed={chartMode === 'trend'}
            onClick={() => setChartMode('trend')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
              chartMode === 'trend'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Monthly Trend
          </button>
        </div>

        <button
          type="button"
          onClick={() => resetRef.current?.()}
          className="p-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700/70"
          title="Reset chart view"
          aria-label="Reset chart view"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
