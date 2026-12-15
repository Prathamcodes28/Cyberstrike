import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Layers, RotateCcw } from 'lucide-react';

export type ThreeModelKind = 'enterprise_laptop' | 'lithium_ups' | 'crt_monitor';
type CameraPreset = 'iso' | 'front' | 'top' | 'pcb';

interface ExplodablePart {
  object: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  label: string;
  materialTag: string;
}

const MODEL_META: Record<
  ThreeModelKind,
  {
    title: string;
    subtitle: string;
    parts: Array<{ name: string; yield: string; tone: 'emerald' | 'amber' | 'slate' }>;
  }
> = {
  enterprise_laptop: {
    title: 'Enterprise Laptop',
    subtitle: 'Drag to rotate · Hover parts to inspect recoverable materials & battery safety',
    parts: [
      { name: 'Aluminum Shell', yield: '62% Aluminum', tone: 'slate' },
      { name: 'Circuit Board', yield: 'Copper & Gold', tone: 'emerald' },
      { name: 'Li-ion 58Wh Battery', yield: 'Safe Removal', tone: 'amber' },
    ],
  },
  lithium_ups: {
    title: 'Lithium UPS Battery Pack',
    subtitle: 'Drag to rotate · Hover parts to inspect enclosure, copper & battery cells',
    parts: [
      { name: 'Steel Enclosure', yield: '54% Steel', tone: 'slate' },
      { name: 'Copper Busbars', yield: '19% Copper', tone: 'emerald' },
      { name: 'Li-ion Cell Bank', yield: 'Safe Handling', tone: 'amber' },
    ],
  },
  crt_monitor: {
    title: 'CRT Display Monitor',
    subtitle: 'Drag to rotate · Hover parts to view leaded glass containment & copper coil',
    parts: [
      { name: 'Leaded Glass Cone', yield: 'Lead Containment', tone: 'amber' },
      { name: 'Copper Yoke Coil', yield: '1.8 kg Copper', tone: 'emerald' },
      { name: 'Outer Housing', yield: 'Plastic & Steel', tone: 'slate' },
    ],
  },
};

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function createExtrudedPlate(
  w: number,
  d: number,
  thickness: number,
  radius: number
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, radius), {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function createPcbCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    for (let i = 28; i < 484; i += 32) {
      ctx.beginPath();
      ctx.moveTo(24, i);
      ctx.lineTo(200, i);
      ctx.lineTo(244, i + 18);
      ctx.lineTo(488, i + 18);
      ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    for (let x = 44; x < 468; x += 64) {
      for (let y = 44; y < 468; y += 92) {
        ctx.fillRect(x, y, 14, 10);
      }
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(190, 180, 132, 132);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(190, 180, 132, 132);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScreenCanvasTexture(accentColor: string, label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 480, 288);
    ctx.fillStyle = accentColor;
    ctx.fillRect(42, 52, 176, 14);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(42, 86, 420, 44);
    ctx.fillRect(42, 146, 420, 44);
    ctx.fillStyle = accentColor;
    ctx.fillRect(54, 100, 290, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(54, 160, 210, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(label, 42, 248);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompositeModel(
  kind: ThreeModelKind,
  pcbTex: THREE.CanvasTexture,
  screenTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): { group: THREE.Group; parts: ExplodablePart[]; clickableMeshes: THREE.Object3D[] } {
  const group = new THREE.Group();
  const parts: ExplodablePart[] = [];
  const clickableMeshes: THREE.Object3D[] = [];

  const aluminumMat = new THREE.MeshPhysicalMaterial({
    color: 0xd1d9e4,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.35,
  });
  const darkAnodizedMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.45,
    roughness: 0.5,
  });
  const keycapMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.2,
    roughness: 0.68,
  });
  const pcbMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    roughness: 0.42,
    metalness: 0.28,
  });
  const siliconMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.72,
    roughness: 0.2,
  });
  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.2,
  });
  const hazardAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.25,
    roughness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.05,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.95,
    ior: 1.52,
    thickness: 0.4,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    roughness: 0.15,
    metalness: 0.1,
    emissive: new THREE.Color(0x064e3b),
    emissiveIntensity: 0.35,
  });

  const registerPart = (
    object: THREE.Object3D,
    explodeOffset: THREE.Vector3,
    label: string,
    materialTag: string
  ) => {
    object.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData.partLabel = label;
        child.userData.materialTag = materialTag;
        clickableMeshes.push(child);
      }
    });
    group.add(object);
    parts.push({
      object,
      restPos: object.position.clone(),
      explodeOffset,
      label,
      materialTag,
    });
  };

  if (kind === 'enterprise_laptop') {
    // 1. Beveled Aluminum Lower Chassis
    const baseGroup = new THREE.Group();
    const basePlate = new THREE.Mesh(createExtrudedPlate(2.8, 1.95, 0.1, 0.12), aluminumMat);
    baseGroup.add(basePlate);
    baseGroup.position.set(0, 0.1, 0);
    registerPart(baseGroup, new THREE.Vector3(0, -0.65, 0), 'Aluminum Base Chassis', '62% Recyclable Al');

    // 2. Logic Motherboard PCB + Silicon CPU + Gold Pins
    const pcbGroup = new THREE.Group();
    const board = new THREE.Mesh(createExtrudedPlate(1.95, 0.95, 0.04, 0.05), pcbMat);
    const cpuDie = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.38), siliconMat);
    cpuDie.position.set(-0.2, 0.05, 0);
    const ramShield = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.18), aluminumMat);
    ramShield.position.set(0.45, 0.045, 0.18);
    pcbGroup.add(board, cpuDie, ramShield);
    pcbGroup.position.set(-0.24, 0.2, -0.28);
    registerPart(pcbGroup, new THREE.Vector3(-0.4, 0.55, -0.3), 'Logic Motherboard PCB', 'Gold & Copper Yield');

    // 3. Dual Copper Heatpipe + Cooling Fan Assembly
    const coolerGroup = new THREE.Group();
    const fanHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.07, 28),
      darkAnodizedMat
    );
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.085, 16), aluminumMat);
    const pipeA = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.045, 0.09), copperMat);
    pipeA.position.set(-0.48, 0.02, -0.06);
    const pipeB = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.045, 0.09), copperMat);
    pipeB.position.set(-0.44, 0.02, 0.08);
    coolerGroup.add(fanHousing, fanHub, pipeA, pipeB);
    coolerGroup.position.set(0.72, 0.22, -0.35);
    registerPart(coolerGroup, new THREE.Vector3(0.55, 0.85, -0.25), 'Copper Thermal Module', '99% Pure Cu');

    // 4. 3-Cell Li-ion Battery Pack (Amber Hazard Highlight)
    const batteryGroup = new THREE.Group();
    const tray = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.03, 0.58), darkAnodizedMat);
    batteryGroup.add(tray);
    for (let i = -1; i <= 1; i++) {
      const cell = new THREE.Mesh(
        createExtrudedPlate(0.68, 0.48, 0.07, 0.04),
        hazardAmberMat
      );
      cell.position.set(i * 0.72, 0.04, 0);
      batteryGroup.add(cell);
    }
    batteryGroup.position.set(0, 0.21, 0.52);
    registerPart(batteryGroup, new THREE.Vector3(0, 0.42, 0.92), 'Li-ion 58Wh Battery', 'Thermal Hazard Isolate');

    // 5. Keyboard Deck + Instanced 60-Key Array + Trackpad
    const deckGroup = new THREE.Group();
    const topDeck = new THREE.Mesh(createExtrudedPlate(2.74, 1.9, 0.05, 0.1), darkAnodizedMat);
    const trackpad = new THREE.Mesh(createExtrudedPlate(0.84, 0.52, 0.02, 0.04), aluminumMat);
    trackpad.position.set(0, 0.035, 0.54);
    const keyGeo = new THREE.BoxGeometry(0.14, 0.035, 0.12);
    const keyGrid = new THREE.InstancedMesh(keyGeo, keycapMat, 60);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 12; c++) {
        dummy.position.set(-0.99 + c * 0.18, 0.04, -0.56 + r * 0.16);
        dummy.updateMatrix();
        keyGrid.setMatrixAt(idx++, dummy.matrix);
      }
    }
    keyGrid.instanceMatrix.needsUpdate = true;
    keyGrid.computeBoundingSphere();
    deckGroup.add(topDeck, trackpad, keyGrid);
    deckGroup.position.set(0, 0.3, 0);
    registerPart(deckGroup, new THREE.Vector3(0, 1.05, 0), 'Keyboard Deck & Trackpad', 'Anodized Al / ABS');

    // 6. Beveled Display Lid + OLED Diagnostic Panel
    const lidGroup = new THREE.Group();
    const lidShell = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(2.8, 1.75, 0.1), {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.016,
        bevelSegments: 3,
      }),
      aluminumMat
    );
    lidShell.geometry.center();
    lidShell.position.set(0, 0.9, 0);
    const displayPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.48), screenMat);
    displayPanel.position.set(0, 0.9, 0.052);
    const glassCover = new THREE.Mesh(new THREE.PlaneGeometry(2.58, 1.54), glassMat);
    glassCover.position.set(0, 0.9, 0.062);
    lidGroup.add(lidShell, displayPanel, glassCover);
    lidGroup.position.set(0, 0.32, -0.94);
    lidGroup.rotation.x = -0.2;
    registerPart(lidGroup, new THREE.Vector3(0, 1.35, -0.9), 'Display Assembly', 'Optical Glass / Al');
  } else if (kind === 'lithium_ups') {
    // 1. Heavy Steel Base Plinth
    const plinth = new THREE.Mesh(createExtrudedPlate(1.9, 2.35, 0.16, 0.1), darkAnodizedMat);
    plinth.position.set(0, 0.1, 0);
    registerPart(plinth, new THREE.Vector3(0, -0.55, 0), 'Steel Mounting Plinth', '54% Recycled Fe');

    // 2. Left Beveled Steel Shell + Vents
    const leftShell = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.65, 2.2), aluminumMat);
    leftShell.position.set(-0.86, 0.98, 0);
    registerPart(leftShell, new THREE.Vector3(-0.95, 0.25, 0), 'Left Armored Casing', 'Brushed Steel');

    // 3. Right Beveled Steel Shell
    const rightShell = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.65, 2.2), aluminumMat);
    rightShell.position.set(0.86, 0.98, 0);
    registerPart(rightShell, new THREE.Vector3(0.95, 0.25, 0), 'Right Armored Casing', 'Brushed Steel');

    // 4. Cylindrical Lithium Cell Array (Instanced 12 cells + Copper Frame)
    const cellsGroup = new THREE.Group();
    const cellGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.35, 24);
    cellGeo.rotateX(Math.PI / 2);
    const cellInst = new THREE.InstancedMesh(cellGeo, hazardAmberMat, 9);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        dummy.position.set((c - 1) * 0.42, (r - 1) * 0.42, 0);
        dummy.updateMatrix();
        cellInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    cellInst.instanceMatrix.needsUpdate = true;
    cellInst.computeBoundingSphere();
    cellsGroup.add(cellInst);
    cellsGroup.position.set(0, 0.92, 0.05);
    registerPart(cellsGroup, new THREE.Vector3(0, 0.2, 0.85), '9-Cell Li-ion Core', 'Thermal Risk Isolate');

    // 5. Copper Busbars + Inverter PCB
    const busGroup = new THREE.Group();
    const invBoard = new THREE.Mesh(createExtrudedPlate(1.3, 1.65, 0.06, 0.06), pcbMat);
    const busA = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.5), copperMat);
    busA.position.set(-0.42, 0.1, 0);
    const busB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.5), copperMat);
    busB.position.set(0.42, 0.1, 0);
    busGroup.add(invBoard, busA, busB);
    busGroup.position.set(0, 1.7, -0.05);
    registerPart(busGroup, new THREE.Vector3(0, 1.1, -0.35), 'Inverter PCB & Busbars', '19% High-Purity Cu');

    // 6. Front Control Bezel + Telemetry LCD
    const bezel = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.76, 0.14), darkAnodizedMat);
    const meter = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.72), screenMat);
    meter.position.set(0, 0.34, 0.075);
    bezel.add(frame, meter);
    bezel.position.set(0, 0.98, 1.12);
    registerPart(bezel, new THREE.Vector3(0, 0.25, 1.3), 'Telemetry Front Bezel', 'ABS / LCD');
  } else {
    // CRT Monitor
    // 1. Swivel Base Pedestal
    const stand = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.95, 0),
          new THREE.Vector2(0.88, 0.12),
          new THREE.Vector2(0.42, 0.22),
          new THREE.Vector2(0.36, 0.42),
          new THREE.Vector2(0, 0.42),
        ],
        32
      ),
      aluminumMat
    );
    stand.position.set(0, 0.02, 0.1);
    registerPart(stand, new THREE.Vector3(0, -0.55, 0), 'Swivel Base', 'Steel / ABS');

    // 2. Front Bezel + Optical CRT Screen
    const frontFrame = new THREE.Group();
    const boxOuter = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.95, 0.32), aluminumMat);
    const crtFace = new THREE.Mesh(new THREE.PlaneGeometry(2.04, 1.54), screenMat);
    crtFace.position.set(0, 0, 0.165);
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.58, 0.06), glassMat);
    glassFront.position.set(0, 0, 0.19);
    frontFrame.add(boxOuter, crtFace, glassFront);
    frontFrame.position.set(0, 1.24, 0.68);
    registerPart(frontFrame, new THREE.Vector3(0, 0.25, 1.05), 'Front Display & Glass', 'Panel Glass / ABS');

    // 3. Lathe Leaded-Glass Funnel
    const funnelPts = [
      new THREE.Vector2(0.24, -0.75),
      new THREE.Vector2(0.32, -0.35),
      new THREE.Vector2(0.88, 0.45),
      new THREE.Vector2(0.92, 0.62),
    ];
    const funnelGeo = new THREE.LatheGeometry(funnelPts, 32);
    funnelGeo.rotateX(Math.PI / 2);
    const funnel = new THREE.Mesh(funnelGeo, hazardAmberMat);
    funnel.position.set(0, 1.24, -0.15);
    registerPart(funnel, new THREE.Vector3(0, 0.65, 0.05), 'Leaded Glass Funnel', 'Pb Hazard Isolate');

    // 4. Copper Deflection Yoke Coil
    const yokeGroup = new THREE.Group();
    const yokeMain = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 18, 36), copperMat);
    const yokeRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 14, 28), copperMat);
    yokeRing.position.set(0, 0, -0.2);
    yokeGroup.add(yokeMain, yokeRing);
    yokeGroup.position.set(0, 1.24, -0.58);
    registerPart(yokeGroup, new THREE.Vector3(0, 1.05, -0.55), 'Copper Deflection Yoke', '1.8 kg Pure Cu');

    // 5. Flyback Analog PCB
    const mainPcb = new THREE.Mesh(createExtrudedPlate(1.65, 1.15, 0.06, 0.06), pcbMat);
    mainPcb.position.set(0, 0.46, -0.18);
    registerPart(mainPcb, new THREE.Vector3(0, -0.3, -0.8), 'High-Voltage PCB', 'Solder & Cu PCB');

    // 6. Tapered Rear Shell
    const rearShell = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.5, 0.98), darkAnodizedMat);
    rearShell.position.set(0, 1.24, -0.58);
    registerPart(rearShell, new THREE.Vector3(0, 0.2, -1.25), 'Rear Enclosure', 'Recyclable ABS');
  }

  return { group, parts, clickableMeshes };
}

export function ThreeDeviceInspector({
  modelKind,
  heightClass = 'h-[440px]',
  onModelChange,
  showModelSwitcher = false,
}: {
  modelKind: ThreeModelKind;
  heightClass?: string;
  onModelChange?: (kind: ThreeModelKind) => void;
  showModelSwitcher?: boolean;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [explodeFactor, setExplodeFactor] = useState(0.45);
  const [autoSpin, setAutoSpin] = useState(true);
  const [showHud, setShowHud] = useState(true);
  const [hoveredPart, setHoveredPart] = useState<{ label: string; tag: string } | null>(null);
  const [webglError, setWebglError] = useState(false);

  const explodeRef = useRef(explodeFactor);
  const spinRef = useRef(autoSpin);
  const modelKindRef = useRef(modelKind);
  const cameraPresetRef = useRef<((preset: CameraPreset) => void) | null>(null);

  useEffect(() => {
    explodeRef.current = explodeFactor;
  }, [explodeFactor]);

  useEffect(() => {
    spinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    modelKindRef.current = modelKind;
  }, [modelKind]);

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

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 440;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);
    scene.fog = new THREE.Fog(0xf1f5f9, 9, 24);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    const targetCamPos = new THREE.Vector3(3.8, 2.75, 4.4);
    const targetLookAt = new THREE.Vector3(0, 0.9, 0);
    camera.position.copy(targetCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(targetLookAt);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.4;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI * 0.49;

    let animatingCamera = false;
    controls.addEventListener('start', () => {
      animatingCamera = false;
    });

    cameraPresetRef.current = (preset: CameraPreset) => {
      animatingCamera = true;
      if (preset === 'iso') {
        targetCamPos.set(3.8, 2.75, 4.4);
        targetLookAt.set(0, 0.9, 0);
      } else if (preset === 'front') {
        targetCamPos.set(0, 1.65, 5.2);
        targetLookAt.set(0, 0.95, 0);
      } else if (preset === 'top') {
        targetCamPos.set(0.01, 5.6, 1.4);
        targetLookAt.set(0, 0.6, 0);
      } else {
        targetCamPos.set(-3.2, 2.2, 3.0);
        targetLookAt.set(0, 0.95, 0);
        setExplodeFactor(0.85);
      }
    };

    // Studio 3-point rig
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
    keyLight.position.set(5, 7, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 0.8);
    rimLight.position.set(-4.5, 3.5, -4.5);
    scene.add(rimLight);

    // Studio Circular Plinth + Calibration Ring
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(8, 64),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const calibRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.22, 64),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
    );
    calibRing.rotation.x = -Math.PI / 2;
    calibRing.position.y = 0.006;
    scene.add(calibRing);

    const grid = new THREE.GridHelper(12, 24, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = 0.004;
    scene.add(grid);

    const shadowTex = createContactShadowTexture();
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.012;
    scene.add(contactPlane);

    const pcbTex = createPcbCanvasTexture();
    const screenTextures: Record<ThreeModelKind, THREE.CanvasTexture> = {
      enterprise_laptop: createScreenCanvasTexture('#10b981', 'ECOTRACE · PASS'),
      lithium_ups: createScreenCanvasTexture('#f59e0b', '58V LI-ION PACK'),
      crt_monitor: createScreenCanvasTexture('#ef4444', 'LEADED CRT UNIT'),
    };

    let activeModelKind: ThreeModelKind = modelKindRef.current;
    let built = buildCompositeModel(
      activeModelKind,
      pcbTex,
      screenTextures[activeModelKind],
      isSoftwareGl
    );
    scene.add(built.group);

    // Raycast hover inspection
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
      const hits = raycaster.intersectObjects(built.clickableMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        setHoveredPart({
          label: String(hit.userData.partLabel ?? 'Component'),
          tag: String(hit.userData.materialTag ?? ''),
        });
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredPart(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const handlePointerLeave = () => {
      setHoveredPart(null);
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    let currentExplode = explodeRef.current;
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
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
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

      if (modelKindRef.current !== activeModelKind) {
        scene.remove(built.group);
        activeModelKind = modelKindRef.current;
        built = buildCompositeModel(
          activeModelKind,
          pcbTex,
          screenTextures[activeModelKind],
          isSoftwareGl
        );
        scene.add(built.group);
      }

      currentExplode = THREE.MathUtils.damp(currentExplode, explodeRef.current, 7, delta);
      for (const part of built.parts) {
        part.object.position.copy(part.restPos).addScaledVector(part.explodeOffset, currentExplode);
      }

      if (spinRef.current) {
        built.group.rotation.y += delta * 0.35;
      }

      if (animatingCamera) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 6, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookAt.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookAt.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookAt.z, 6, delta);
        if (camera.position.distanceTo(targetCamPos) < 0.03) {
          animatingCamera = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 440;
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
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      controls.dispose();
      pcbTex.dispose();
      shadowTex.dispose();
      Object.values(screenTextures).forEach((t) => t.dispose());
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
  }, []);

  const meta = MODEL_META[modelKind];

  if (webglError) {
    return (
      <div
        role="region"
        aria-label={`${meta.title} recoverable materials`}
        className={`${heightClass} rounded-xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center p-6 text-center gap-3`}
      >
        <div>
          <p className="text-sm font-semibold text-slate-900">{meta.title}</p>
          <p className="text-xs text-slate-500 mt-1">
            Interactive 3D view is unavailable on this browser. Key recoverable materials:
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-lg w-full text-left">
          {meta.parts.map((part) => (
            <div key={part.name} className="p-3 rounded-lg bg-white border border-slate-200">
              <div className="text-xs font-semibold text-slate-900">{part.name}</div>
              <div className="text-xs text-emerald-700 font-medium mt-0.5">{part.yield}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label={`Interactive hardware preview: ${meta.title}`}
      className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100 select-none`}
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Spec Overlay */}
      <div className="absolute top-3.5 left-3.5 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="px-3.5 py-2 rounded-lg bg-slate-900/90 text-white border border-slate-700/70">
          <div className="text-xs font-bold leading-tight">{meta.title}</div>
          <div className="text-xs text-slate-300 mt-0.5">{meta.subtitle}</div>
        </div>
        {hoveredPart && (
          <div className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold shadow-sm">
            {hoveredPart.label} · <span>{hoveredPart.tag}</span>
          </div>
        )}
      </div>

      {/* Top-Right Switcher & HUD Toggle */}
      <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-2">
        {showModelSwitcher && onModelChange && (
          <div
            role="group"
            aria-label="Choose device type"
            className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70"
          >
            {(
              [
                ['enterprise_laptop', 'Laptop'],
                ['lithium_ups', 'UPS Battery'],
                ['crt_monitor', 'CRT Monitor'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={modelKind === k}
                onClick={() => onModelChange(k)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  modelKind === k
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowHud((v) => !v)}
          className="p-2 rounded-lg bg-slate-900/90 text-slate-200 hover:text-white border border-slate-700/70 transition-colors"
          title={showHud ? 'Hide controls' : 'Show controls'}
          aria-label={showHud ? 'Hide viewer controls' : 'Show viewer controls'}
          aria-expanded={showHud}
        >
          {showHud ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      {/* Unified Bottom Dock */}
      {showHud && (
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-28px)] max-w-3xl bg-slate-900/90 text-white rounded-xl border border-slate-700/70 px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Layers className="h-4 w-4 text-emerald-400 shrink-0" />
            <label htmlFor="inspect-layers-slider" className="text-xs font-medium text-slate-200 whitespace-nowrap">
              Inspect Inside
            </label>
            <input
              id="inspect-layers-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={explodeFactor}
              onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
              className="flex-1 accent-emerald-500 h-1.5 cursor-pointer"
              aria-label="Separate device layers to inspect internal components"
            />
            <span className="text-xs font-mono tabular-nums text-emerald-400 w-10 text-right">
              {Math.round(explodeFactor * 100)}%
            </span>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2 flex-wrap">
            <div
              role="group"
              aria-label="Camera angles"
              className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-lg border border-slate-700"
            >
              {(
                [
                  ['iso', 'Default'],
                  ['front', 'Front'],
                  ['top', 'Top'],
                  ['pcb', 'Inside'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => cameraPresetRef.current?.(preset)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={autoSpin}
              onClick={() => setAutoSpin((s) => !s)}
              className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                autoSpin
                  ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {autoSpin ? 'Auto-Rotate: On' : 'Auto-Rotate: Off'}
            </button>

            <button
              type="button"
              onClick={() => {
                setExplodeFactor(0);
                cameraPresetRef.current?.('iso');
              }}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
              title="Reset view"
              aria-label="Reset view"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
