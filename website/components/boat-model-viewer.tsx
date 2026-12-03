"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Layers, Move3d, RotateCcw, RotateCw, X } from "lucide-react";
import "./boat-model-viewer.css";

export const BOAT_VIEWS = [
  { id: "iso", label: "斜视全貌", pos: [0.42, 0.27, -0.46], target: [0, 0.04, 0] },
  { id: "bow", label: "船头视觉", pos: [0.16, 0.21, -0.54], target: [0, 0.08, -0.07] },
  { id: "stern", label: "船尾双桨", pos: [-0.36, 0.21, 0.48], target: [0, 0.04, 0.08] },
  { id: "bottom", label: "船底滤网", pos: [0.36, -0.24, -0.44], target: [0, -0.04, 0] },
  { id: "top", label: "俯视布局", pos: [0.02, 0.58, -0.1], target: [0, 0.06, -0.01] },
] as const;

export type BoatViewId = (typeof BOAT_VIEWS)[number]["id"];
export type BoatPartId = "hull" | "vision" | "propulsion" | "net" | "core";

export const BOAT_PART_META: Record<
  BoatPartId,
  {
    label: string;
    view: BoatViewId;
    prefixes: string[];
    camPos: [number, number, number];
    camTarget: [number, number, number];
  }
> = {
  hull: {
    label: "360 mm 双泡沫浮体与原木架",
    view: "iso",
    prefixes: ["01"],
    camPos: [0.56, 0.36, -0.60],
    camTarget: [0, 0.03, 0],
  },
  vision: {
    label: "K230 机载视觉与前部超声波",
    view: "bow",
    prefixes: ["04", "05"],
    camPos: [0.42, 0.38, -0.76],
    camTarget: [0, 0.14, -0.09],
  },
  propulsion: {
    label: "船尾双动力（水下双桨 + 空气桨）",
    view: "stern",
    prefixes: ["07", "10"],
    camPos: [-0.50, 0.28, 0.62],
    camTarget: [0, 0.04, 0.14],
  },
  net: {
    label: "船底被动尼龙网与回折挂钩",
    view: "bottom",
    prefixes: ["06", "12"],
    camPos: [0.50, -0.18, -0.58],
    camTarget: [0, -0.06, 0.01],
  },
  core: {
    label: "透明防水核心舱与盒内主控",
    view: "top",
    prefixes: ["02", "03", "11"],
    camPos: [0.44, 0.50, -0.48],
    camTarget: [0, 0.12, -0.02],
  },
};

const PREFIX_EXPLODE_OFFSETS: Record<string, [number, number, number]> = {
  "01": [0, 0, 0],
  "02": [0, 0.088, 0],
  "03": [0, 0.042, 0],
  "04": [0, 0.175, -0.045],
  "05": [0, 0.024, -0.095],
  "06": [0, -0.118, 0.015],
  "07": [0, -0.068, 0.092],
  "08": [0, 0.018, 0],
  "10": [0, 0.092, 0.085],
  "11": [0, 0.145, 0],
  "12": [0, -0.055, 0],
};

const PREFIX_TO_PART: Record<string, BoatPartId> = Object.entries(BOAT_PART_META).reduce(
  (acc, [partId, meta]) => {
    for (const prefix of meta.prefixes) acc[prefix] = partId as BoatPartId;
    return acc;
  },
  {} as Record<string, BoatPartId>,
);

function getNodePrefix(name: string): string {
  const m = /^(\d{2})/.exec(name.trim());
  return m ? m[1] : "";
}

export interface BoatModelViewerProps {
  src?: string;
  poster?: string;
  activeView?: BoatViewId;
  onSelectView?: (viewId: BoatViewId) => void;
  highlightedPart?: BoatPartId | null;
  onSelectPart?: (partId: BoatPartId | null) => void;
  exploded?: boolean;
  onToggleExploded?: (exploded: boolean) => void;
  initialAutoRotate?: boolean;
  compact?: boolean;
  className?: string;
  extraActions?: ReactNode;
  hint?: string;
}

type SceneApi = {
  setCameraGoal: (pos: [number, number, number], target: [number, number, number]) => void;
  setExploded: (active: boolean) => void;
  setHighlight: (partId: BoatPartId | null) => void;
  setAutoRotate: (active: boolean) => void;
};

export function BoatModelViewer({
  src = "./boat/defense-boat.glb",
  poster = "./boat/defense-boat.jpg",
  activeView,
  onSelectView,
  highlightedPart,
  onSelectPart,
  exploded,
  onToggleExploded,
  initialAutoRotate = true,
  compact = false,
  className = "",
  extraActions,
  hint = "拖动 360° 旋转 · 滚轮缩放 · 点击部件拆解高光",
}: BoatModelViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<SceneApi | null>(null);
  const onSelectPartRef = useRef(onSelectPart);
  onSelectPartRef.current = onSelectPart;

  const [internalView, setInternalView] = useState<BoatViewId>(activeView ?? "iso");
  const [internalExploded, setInternalExploded] = useState(Boolean(exploded));
  const [internalPart, setInternalPart] = useState<BoatPartId | null>(highlightedPart ?? null);
  const [rotation, setRotation] = useState(initialAutoRotate);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const currentView = activeView ?? internalView;
  const currentPart = highlightedPart !== undefined ? highlightedPart : internalPart;
  const isExploded = (exploded !== undefined ? exploded : internalExploded) || Boolean(currentPart);

  const setPartUnified = (partId: BoatPartId | null) => {
    setInternalPart(partId);
    onSelectPart?.(partId);
    if (partId) {
      setInternalExploded(true);
      onToggleExploded?.(true);
      setRotation(false);
      const meta = BOAT_PART_META[partId];
      setInternalView(meta.view);
      onSelectView?.(meta.view);
    }
  };

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let renderer: any = null;
    let composer: any = null;
    let controls: any = null;
    let canvasEl: HTMLCanvasElement | null = null;

    const init = async () => {
      try {
        const [
          THREE,
          { OrbitControls },
          { GLTFLoader },
          { RoomEnvironment },
          { EffectComposer },
          { RenderPass },
          { OutlinePass },
          { OutputPass },
        ] = await Promise.all([
          import("three"),
          import("three/examples/jsm/controls/OrbitControls.js"),
          import("three/examples/jsm/loaders/GLTFLoader.js"),
          import("three/examples/jsm/environments/RoomEnvironment.js"),
          import("three/examples/jsm/postprocessing/EffectComposer.js"),
          import("three/examples/jsm/postprocessing/RenderPass.js"),
          import("three/examples/jsm/postprocessing/OutlinePass.js"),
          import("three/examples/jsm/postprocessing/OutputPass.js"),
        ]);

        if (disposed || !container) return;

        const width = Math.max(container.clientWidth, 300);
        const height = Math.max(container.clientHeight, 260);

        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;

        const canvas: HTMLCanvasElement = renderer.domElement;
        canvasEl = canvas;
        canvas.style.display = "block";
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        container.innerHTML = "";
        container.appendChild(canvas);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#e8f2f0");

        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTexture;
        pmrem.dispose();

        const hemi = new THREE.HemisphereLight(0xf6fbfa, 0xc3d9d6, 0.75);
        scene.add(hemi);
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
        keyLight.position.set(1.2, 1.8, -1.1);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0xd9f0ee, 0.65);
        fillLight.position.set(-1.3, 0.9, 1.2);
        scene.add(fillLight);

        // Soft studio contact shadow disc
        const shadowCanvas = document.createElement("canvas");
        shadowCanvas.width = 256;
        shadowCanvas.height = 256;
        const ctx = shadowCanvas.getContext("2d");
        if (ctx) {
          const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
          grad.addColorStop(0, "rgba(18, 63, 67, 0.22)");
          grad.addColorStop(0.55, "rgba(18, 63, 67, 0.08)");
          grad.addColorStop(1, "rgba(18, 63, 67, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 256, 256);
        }
        const shadowTex = new THREE.CanvasTexture(shadowCanvas);
        const shadowDisc = new THREE.Mesh(
          new THREE.CircleGeometry(0.32, 48),
          new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
        );
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.set(0, -0.068, 0.01);
        scene.add(shadowDisc);

        const camera = new THREE.PerspectiveCamera(34, width / height, 0.02, 20);
        camera.position.set(0.42, 0.27, -0.46);

        controls = new OrbitControls(camera, canvasEl);
        controls.enableDamping = true;
        controls.dampingFactor = 0.075;
        controls.minDistance = 0.34;
        controls.maxDistance = 1.45;
        controls.target.set(0, 0.04, 0);
        controls.autoRotate = initialAutoRotate;
        controls.autoRotateSpeed = 1.45;

        // Post-processing with thick high-contrast OutlinePass
        const renderTarget = new THREE.WebGLRenderTarget(width, height, {
          samples: 4,
          type: THREE.HalfFloatType,
        });
        composer = new EffectComposer(renderer, renderTarget);
        composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        composer.setSize(width, height);

        const renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);

        const outlinePass = new OutlinePass(new THREE.Vector2(width, height), scene, camera);
        outlinePass.downSampleRatio = 1;
        outlinePass.edgeStrength = 9.0;
        outlinePass.edgeGlow = 0.65;
        outlinePass.edgeThickness = 4.0;
        outlinePass.pulsePeriod = 0;
        outlinePass.visibleEdgeColor.set("#ff6a00");
        outlinePass.hiddenEdgeColor.set("#ff9d2e");
        // Switch OutlinePass overlay from AdditiveBlending (which washes out to white on bright backgrounds)
        // to crisp NormalBlending solid thick silhouette contour ("外面一圈粗线").
        outlinePass.overlayMaterial.blending = THREE.NormalBlending;
        outlinePass.overlayMaterial.transparent = true;
        outlinePass.overlayMaterial.fragmentShader = `
          varying vec2 vUv;
          uniform sampler2D maskTexture;
          uniform sampler2D edgeTexture1;
          uniform sampler2D edgeTexture2;
          uniform float edgeStrength;
          uniform float edgeGlow;
          void main() {
            vec4 edge1 = texture2D(edgeTexture1, vUv);
            vec4 edge2 = texture2D(edgeTexture2, vUv);
            vec4 maskColor = texture2D(maskTexture, vUv);
            vec4 combined = edge1 + edge2 * edgeGlow;
            vec3 col = combined.a > 0.0001 ? combined.rgb / combined.a : vec3(1.0, 0.42, 0.0);
            float alpha = clamp(smoothstep(0.03, 0.20, combined.a * edgeStrength) * maskColor.r, 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
          }
        `;
        outlinePass.overlayMaterial.needsUpdate = true;
        composer.addPass(outlinePass);

        const outputPass = new OutputPass();
        composer.addPass(outputPass);

        // State inside animation loop
        const partNodes = new Map<string, { obj: any; basePos: any; offset: any }>();
        let wireNode: any = null;
        let targetExplode = 0;
        let currentExplode = 0;
        let goalPos: any = null;
        let goalTarget: any = null;
        let boatGroup: any = null;

        controls.addEventListener("start", () => {
          goalPos = null;
          goalTarget = null;
        });

        const applyHighlight = (partId: BoatPartId | null) => {
          if (!partId) {
            outlinePass.selectedObjects = [];
            return;
          }
          const prefixes = BOAT_PART_META[partId].prefixes;
          const selected: any[] = [];
          for (const prefix of prefixes) {
            const entry = partNodes.get(prefix);
            if (entry) selected.push(entry.obj);
          }
          outlinePass.selectedObjects = selected;
        };

        apiRef.current = {
          setCameraGoal(pos, target) {
            goalPos = new THREE.Vector3(pos[0], pos[1], pos[2]);
            goalTarget = new THREE.Vector3(target[0], target[1], target[2]);
          },
          setExploded(active) {
            targetExplode = active ? 1 : 0;
          },
          setHighlight(partId) {
            applyHighlight(partId);
          },
          setAutoRotate(active) {
            if (controls) controls.autoRotate = active;
          },
        };

        // Load GLB
        const loader = new GLTFLoader();
        loader.load(
          src,
          (gltf: any) => {
            if (disposed) return;
            boatGroup = gltf.scene;
            scene.add(boatGroup);

            for (const child of boatGroup.children) {
              const prefix = getNodePrefix(child.name);
              const offsetArr = PREFIX_EXPLODE_OFFSETS[prefix] ?? [0, 0, 0];
              if (prefix) {
                partNodes.set(prefix, {
                  obj: child,
                  basePos: child.position.clone(),
                  offset: new THREE.Vector3(offsetArr[0], offsetArr[1], offsetArr[2]),
                });
              }
              if (prefix === "08") {
                wireNode = child;
              }
            }

            // Apply initial controlled state if provided
            const initialPart = highlightedPart ?? null;
            const initialExp = Boolean(exploded || initialPart);
            targetExplode = initialExp ? 1 : 0;
            applyHighlight(initialPart);
            if (initialPart) {
              const meta = BOAT_PART_META[initialPart];
              goalPos = new THREE.Vector3(...meta.camPos);
              goalTarget = new THREE.Vector3(...meta.camTarget);
            }
            setReady(true);
          },
          undefined,
          () => {
            if (!disposed) setFailed(true);
          },
        );

        // Click raycasting on 3D boat to pick & highlight parts directly
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let downX = 0;
        let downY = 0;

        const pickPartAt = (clientX: number, clientY: number): BoatPartId | null => {
          if (!boatGroup || !canvasEl) return null;
          const rect = canvasEl.getBoundingClientRect();
          pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(boatGroup.children, true);
          for (const hit of hits) {
            let cur: any = hit.object;
            while (cur && cur.parent && cur.parent !== boatGroup) {
              cur = cur.parent;
            }
            const hitPrefix = cur ? getNodePrefix(cur.name) : "";
            if (hitPrefix && PREFIX_TO_PART[hitPrefix]) {
              return PREFIX_TO_PART[hitPrefix];
            }
          }
          return null;
        };

        const onPointerDown = (e: PointerEvent) => {
          downX = e.clientX;
          downY = e.clientY;
        };

        const onPointerUp = (e: PointerEvent) => {
          if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
          const picked = pickPartAt(e.clientX, e.clientY);
          if (picked) {
            setInternalPart(picked);
            setInternalExploded(true);
            setRotation(false);
            const meta = BOAT_PART_META[picked];
            setInternalView(meta.view);
            onSelectPartRef.current?.(picked);
            if (apiRef.current) {
              apiRef.current.setExploded(true);
              apiRef.current.setHighlight(picked);
              apiRef.current.setCameraGoal(meta.camPos, meta.camTarget);
            }
          }
        };

        const onPointerMove = (e: PointerEvent) => {
          if (!canvasEl) return;
          const hovered = pickPartAt(e.clientX, e.clientY);
          canvasEl.style.cursor = hovered ? "pointer" : "grab";
        };

        canvas.addEventListener("pointerdown", onPointerDown);
        canvas.addEventListener("pointerup", onPointerUp);
        canvas.addEventListener("pointermove", onPointerMove);

        // Resize handling
        resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry || !renderer || !composer) return;
          const nextW = Math.max(Math.round(entry.contentRect.width), 200);
          const nextH = Math.max(Math.round(entry.contentRect.height), 200);
          camera.aspect = nextW / nextH;
          camera.updateProjectionMatrix();
          renderer.setSize(nextW, nextH);
          composer.setSize(nextW, nextH);
          outlinePass.resolution.set(nextW, nextH);
        });
        resizeObserver.observe(container);

        // Render loop
        let lastTime = performance.now();
        const animate = (now: number) => {
          if (disposed) return;
          rafId = requestAnimationFrame(animate);
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;

          // Smooth explode interpolation
          if (Math.abs(targetExplode - currentExplode) > 0.0008) {
            currentExplode += (targetExplode - currentExplode) * Math.min(1, dt * 6.5);
            if (Math.abs(targetExplode - currentExplode) <= 0.001) currentExplode = targetExplode;
            const eased = 1 - Math.pow(1 - currentExplode, 3);
            for (const entry of partNodes.values()) {
              entry.obj.position.copy(entry.basePos).addScaledVector(entry.offset, eased);
            }
            if (wireNode) {
              wireNode.visible = eased < 0.25;
            }
            shadowDisc.position.y = -0.068 - 0.125 * eased;
          }

          // Smooth camera fly-to
          if (goalPos && goalTarget) {
            const factor = Math.min(1, dt * 5.8);
            camera.position.lerp(goalPos, factor);
            controls.target.lerp(goalTarget, factor);
            if (camera.position.distanceTo(goalPos) < 0.004 && controls.target.distanceTo(goalTarget) < 0.004) {
              camera.position.copy(goalPos);
              controls.target.copy(goalTarget);
              goalPos = null;
              goalTarget = null;
            }
          }

          controls.update();
          composer.render();
        };

        rafId = requestAnimationFrame(animate);

        return () => {
          canvasEl?.removeEventListener("pointerdown", onPointerDown);
          canvasEl?.removeEventListener("pointerup", onPointerUp);
          canvasEl?.removeEventListener("pointermove", onPointerMove);
        };
      } catch {
        if (!disposed) setFailed(true);
      }
    };

    const cleanupPromise = init();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      apiRef.current = null;
      void cleanupPromise.then((fn) => fn?.());
      controls?.dispose();
      composer?.dispose();
      renderer?.dispose();
    };
  }, [src]);

  // Sync auto-rotate
  useEffect(() => {
    apiRef.current?.setAutoRotate(rotation);
  }, [rotation]);

  // Sync controlled exploded + highlight
  useEffect(() => {
    if (!ready) return;
    apiRef.current?.setExploded(isExploded);
    apiRef.current?.setHighlight(currentPart);
    if (currentPart) {
      setRotation(false);
      const meta = BOAT_PART_META[currentPart];
      apiRef.current?.setCameraGoal(meta.camPos, meta.camTarget);
    }
  }, [isExploded, currentPart, ready]);

  // Sync controlled view change when no specific part overrides camera
  useEffect(() => {
    if (!ready || !activeView || currentPart) return;
    const found = BOAT_VIEWS.find((v) => v.id === activeView);
    if (!found) return;
    const scale = isExploded ? 1.28 : 1;
    apiRef.current?.setCameraGoal(
      [found.pos[0] * scale, found.pos[1] * scale, found.pos[2] * scale],
      [found.target[0], found.target[1], found.target[2]],
    );
  }, [activeView, ready]);

  const applyView = (viewId: BoatViewId) => {
    const found = BOAT_VIEWS.find((v) => v.id === viewId) ?? BOAT_VIEWS[0];
    setInternalView(found.id);
    onSelectView?.(found.id);
    setRotation(false);
    const scale = isExploded ? 1.28 : 1;
    apiRef.current?.setCameraGoal(
      [found.pos[0] * scale, found.pos[1] * scale, found.pos[2] * scale],
      [found.target[0], found.target[1], found.target[2]],
    );
  };

  const toggleExplode = () => {
    const next = !isExploded;
    setInternalExploded(next);
    onToggleExploded?.(next);
    if (!next) {
      setInternalPart(null);
      onSelectPart?.(null);
      const found = BOAT_VIEWS.find((v) => v.id === currentView) ?? BOAT_VIEWS[0];
      apiRef.current?.setCameraGoal([...found.pos], [...found.target]);
    } else {
      const found = BOAT_VIEWS.find((v) => v.id === currentView) ?? BOAT_VIEWS[0];
      apiRef.current?.setCameraGoal(
        [found.pos[0] * 1.28, found.pos[1] * 1.28, found.pos[2] * 1.28],
        [found.target[0], found.target[1] + 0.02, found.target[2]],
      );
    }
  };

  const resetCamera = () => {
    setInternalView("iso");
    onSelectView?.("iso");
    setInternalPart(null);
    onSelectPart?.(null);
    setInternalExploded(false);
    onToggleExploded?.(false);
    setRotation(initialAutoRotate);
    apiRef.current?.setExploded(false);
    apiRef.current?.setHighlight(null);
    apiRef.current?.setCameraGoal([...BOAT_VIEWS[0].pos], [...BOAT_VIEWS[0].target]);
  };

  return (
    <div className={`bmv-shell ${compact ? "is-compact" : ""} ${className}`.trim()}>
      <div className="bmv-toolbar">
        <div className="bmv-views" role="group" aria-label="切换 3D 观察视角">
          {BOAT_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              className={`bmv-chip ${currentView === view.id && !currentPart ? "is-active" : ""}`}
              aria-pressed={currentView === view.id && !currentPart}
              disabled={!ready || failed}
              onClick={() => applyView(view.id)}
            >
              {view.label}
            </button>
          ))}
        </div>
        <div className="bmv-actions">
          <button
            type="button"
            className={`bmv-chip is-explode ${isExploded ? "is-active" : ""}`}
            aria-pressed={isExploded}
            disabled={!ready || failed}
            onClick={toggleExplode}
            title="切换 3D 爆炸拆解视图"
          >
            <Layers size={14} aria-hidden="true" />
            <span>{isExploded ? "合拢装配" : "爆炸拆解"}</span>
          </button>
          <button
            type="button"
            className={`bmv-chip ${rotation ? "is-active" : ""}`}
            aria-pressed={rotation}
            disabled={!ready || failed}
            onClick={() => setRotation((prev) => !prev)}
            title="开启或暂停自动旋转"
          >
            <RotateCw size={14} aria-hidden="true" />
            <span>{rotation ? "旋转中" : "自动旋转"}</span>
          </button>
          <button
            type="button"
            className="bmv-chip bmv-icon-chip"
            disabled={!ready || failed}
            onClick={resetCamera}
            aria-label="重置默认视角与装配"
            title="重置默认视角与装配"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
          {extraActions}
        </div>
      </div>

      <div className="bmv-stage">
        {failed ? (
          <img className="bmv-fallback" src={poster} alt="碧水 01 号双浮体清洁船装配预览图" />
        ) : (
          <div ref={hostRef} className="bmv-canvas-host" aria-label="碧水 01 号交互式三维装配模型画布" />
        )}

        {!ready && !failed && (
          <div className="bmv-loading" role="status">
            <span className="bmv-spinner" aria-hidden="true" />
            正在加载 3D 装配模型…
          </div>
        )}

        {currentPart && ready && !failed && (
          <div className="bmv-highlight-pill" role="status">
            <span className="bmv-highlight-dot" aria-hidden="true" />
            <span>高光拆解：{BOAT_PART_META[currentPart].label}</span>
            <button
              type="button"
              className="bmv-highlight-clear"
              onClick={() => {
                setPartUnified(null);
                setInternalExploded(false);
                onToggleExploded?.(false);
                apiRef.current?.setCameraGoal([...BOAT_VIEWS[0].pos], [...BOAT_VIEWS[0].target]);
              }}
              aria-label="取消高光并合拢装配"
            >
              <X size={13} />
              合拢
            </button>
          </div>
        )}

        <div className="bmv-badge-row" aria-hidden="true">
          <span className="bmv-pill">
            <Move3d size={14} />
            {hint}
          </span>
          <span className="bmv-pill is-subtle">{isExploded ? "爆炸拆解模式" : "整船装配态"}</span>
        </div>
      </div>

      {failed && (
        <p className="bmv-error" role="alert">
          当前环境不支持 WebGL 3D 渲染，已自动切换为静态装配预览图。
        </p>
      )}
    </div>
  );
}
