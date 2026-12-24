import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import {
  GalaxyNode,
  GalaxySettings,
  ProjectedLabel,
  SpectralPalette,
  VaultGraphData,
} from "../types";
import { SPECTRAL_PALETTES } from "../settings/GalaxySettings";
import { GalaxySimulation } from "../physics/GalaxySimulation";
import {
  BG_STAR_FRAGMENT_SHADER,
  BG_STAR_VERTEX_SHADER,
  HALO_FRAGMENT_SHADER,
  HALO_VERTEX_SHADER,
  SPHERE_STAR_FRAGMENT_SHADER,
  SPHERE_STAR_VERTEX_SHADER,
} from "../shaders/StarShader";
import { NEBULA_FRAGMENT_SHADER, NEBULA_VERTEX_SHADER } from "../shaders/NebulaShader";
import { EDGE_FRAGMENT_SHADER, EDGE_VERTEX_SHADER } from "../shaders/EdgeShader";
import { PostFXShader } from "../shaders/PostFXShader";
import {
  BIGBANG_CORE_FRAGMENT_SHADER,
  BIGBANG_CORE_VERTEX_SHADER,
  BIGBANG_SHOCKWAVE_FRAGMENT_SHADER,
  BIGBANG_SHOCKWAVE_VERTEX_SHADER,
} from "../shaders/BigBangShader";

export interface GalaxyEngineCallbacks {
  onNodeHover: (node: GalaxyNode | null) => void;
  onNodeSelect: (node: GalaxyNode | null) => void;
  onNodeOpen: (node: GalaxyNode) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
  onTimelineChange?: (progress: number, isPlaying: boolean) => void;
  onIntroStateChange?: (isPlaying: boolean) => void;
}

interface WarpState {
  active: boolean;
  startTime: number;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  baseFov: number;
}

export class GalaxyEngine {
  private container: HTMLElement;
  private settings: GalaxySettings;
  private callbacks: GalaxyEngineCallbacks;
  private palette: SpectralPalette;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private postFXPass: ShaderPass;

  private data: VaultGraphData | null = null;
  private simulation: GalaxySimulation | null = null;

  // Render objects — True 3D Spherical InstancedMesh + Smooth Circular Halo Aura
  private bgStars: THREE.Points | null = null;
  private starSpheres: THREE.InstancedMesh | null = null;
  private starSphereMaterial: THREE.ShaderMaterial | null = null;
  private starHalos: THREE.Points | null = null;
  private starHaloMaterial: THREE.ShaderMaterial | null = null;
  private edgeLines: THREE.LineSegments | null = null;
  private edgeMaterial: THREE.ShaderMaterial | null = null;
  private nebulaGroup: THREE.Group;
  private nebulaMeshes: Array<{ mesh: THREE.Mesh; clusterIndex: number; isCore?: boolean }> = [];

  // Interaction & State
  private hoveredIndex = -1;
  private selectedIndex = -1;
  private pointerDownPos = { x: 0, y: 0 };
  private lastClickTime = 0;
  private lastClickedIndex = -1;
  private lastInteractionTime = performance.now();

  // Warp Flight camera animation
  private warp: WarpState = {
    active: false,
    startTime: 0,
    duration: 1350,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    baseFov: 56,
  };

  // Visual Style morphing (0.0 = Galaxy, 1.0 = Neural Network)
  private neuralBlend = 0.0;
  private readonly edgeSegments = 10;

  // Big Bang Intro Sequence state
  private introActive = false;
  private introElapsed = 0;
  private readonly introDuration = 3.5;
  private readonly introBlastAt = 0.62;
  private introFromPos = new THREE.Vector3(0, 44, 130);
  private introToPos = new THREE.Vector3(0, 210, 440);
  private introCoreMesh: THREE.Mesh | null = null;
  private introShockwaveMesh: THREE.Mesh | null = null;
  private introMaxRadius = 300;
  private introHasPlayedOnce = false;

  // Big Bang Time-Lapse
  private timeline = 1.0;
  private isTimelinePlaying = false;

  // Loop & Smart Idle Sleep
  private animFrameId: number | null = null;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private isVisible = true;
  private isDisposed = false;
  private intersectionObserver: IntersectionObserver | null = null;
  private frameCounter = 0;

  // Reusable math objects
  private tmpVec3 = new THREE.Vector3();
  private tmpDummy = new THREE.Object3D();

  constructor(
    container: HTMLElement,
    settings: GalaxySettings,
    callbacks: GalaxyEngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.palette = SPECTRAL_PALETTES[settings.theme];
    this.neuralBlend = settings.visualStyle === "neural" ? 1.0 : 0.0;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.palette.background);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 1, 6500);
    this.camera.position.set(0, 210, 440);

    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.quality !== "lightweight",
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.95;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 1800;

    // Post-processing pipeline: Render -> UnrealBloom -> Vignette/Warp -> ACES Output
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    const bloomRes = new THREE.Vector2(
      Math.max(1, Math.floor(width * this.getBloomScale())),
      Math.max(1, Math.floor(height * this.getBloomScale()))
    );
    this.bloomPass = new UnrealBloomPass(
      bloomRes,
      this.getEffectiveBloomStrength(),
      0.52,
      0.24
    );
    this.composer.addPass(this.bloomPass);

    this.postFXPass = new ShaderPass(PostFXShader);
    this.composer.addPass(this.postFXPass);

    this.composer.addPass(new OutputPass());

    this.nebulaGroup = new THREE.Group();
    this.scene.add(this.nebulaGroup);

    this.buildBackgroundStarfield();
    this.buildBigBangMeshes();
    this.bindEvents();
    this.setupSmartSleep();
    this.startLoop();
  }

  private getEffectivePixelRatio(): number {
    const dpr = window.devicePixelRatio || 1;
    if (this.settings.quality === "lightweight") return Math.min(dpr, 1.0);
    if (this.settings.quality === "balanced") return Math.min(dpr, 1.5);
    return Math.min(dpr, 2.0);
  }

  private getBloomScale(): number {
    if (this.settings.quality === "lightweight") return 0.35;
    if (this.settings.quality === "balanced") return 0.65;
    return 1.0;
  }

  private getEffectiveBloomStrength(): number {
    if (this.settings.quality === "lightweight") return this.settings.bloomStrength * 0.55;
    if (this.settings.quality === "balanced") return this.settings.bloomStrength * 0.85;
    return this.settings.bloomStrength;
  }

  private getSphereSegments(): number {
    if (this.settings.quality === "lightweight") return 12;
    if (this.settings.quality === "balanced") return 18;
    return 24;
  }

  private getNodeRadius(node: GalaxyNode): number {
    const base = node.isOrphan
      ? 1.55
      : 1.9 + Math.pow(node.importance, 1.35) * 5.2;
    return base * this.settings.starSizeScale;
  }

  private buildBackgroundStarfield(): void {
    const count = this.settings.quality === "lightweight" ? 1200 : 2800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    const tintPalette = [
      new THREE.Color("#dbe8ff"),
      new THREE.Color("#fff1d6"),
      new THREE.Color("#b4d0ff"),
      new THREE.Color("#e8d9ff"),
    ];

    for (let i = 0; i < count; i++) {
      const r = 1350 + Math.random() * 1450;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = tintPalette[i % tintPalette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      sizes[i] = 1.6 + Math.pow(Math.random(), 3) * 4.8;
      phases[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: BG_STAR_VERTEX_SHADER,
      fragmentShader: BG_STAR_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.getEffectivePixelRatio() },
        uNeuralMode: { value: this.neuralBlend },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.bgStars = new THREE.Points(geometry, material);
    this.scene.add(this.bgStars);
  }

  private buildBigBangMeshes(): void {
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: BIGBANG_CORE_VERTEX_SHADER,
      fragmentShader: BIGBANG_CORE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uCompression: { value: 1.0 },
        uColorA: { value: new THREE.Color("#fff4d2") },
        uColorB: { value: new THREE.Color("#5caeff") },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.introCoreMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), coreMat);
    this.introCoreMesh.visible = false;
    this.introCoreMesh.renderOrder = 20;
    this.scene.add(this.introCoreMesh);

    const shockMat = new THREE.ShaderMaterial({
      vertexShader: BIGBANG_SHOCKWAVE_VERTEX_SHADER,
      fragmentShader: BIGBANG_SHOCKWAVE_FRAGMENT_SHADER,
      uniforms: {
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uInnerColor: { value: new THREE.Color("#ffdf9e") },
        uOuterColor: { value: new THREE.Color("#4ea8ff") },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.introShockwaveMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shockMat);
    this.introShockwaveMesh.rotation.x = -Math.PI / 2;
    this.introShockwaveMesh.visible = false;
    this.introShockwaveMesh.renderOrder = 19;
    this.scene.add(this.introShockwaveMesh);
  }

  public playBigBangIntro(): void {
    if (!this.data) return;
    this.clearSelection();
    this.warp.active = false;
    this.isTimelinePlaying = false;
    this.setTimeline(1.0);

    const nodeCount = this.data.nodes.length;
    const dist = Math.max(320, Math.sqrt(nodeCount) * 32);
    this.introFromPos.set(0, 42, 128);
    this.introToPos.set(0, dist * 0.46, dist * 0.92);

    let maxR = 120;
    for (const n of this.data.nodes) {
      const r = Math.hypot(n.x, n.y, n.z);
      if (r > maxR) maxR = r;
    }
    this.introMaxRadius = maxR;

    this.introElapsed = 0;
    this.introActive = true;
    this.introHasPlayedOnce = true;

    this.camera.position.copy(this.introFromPos);
    this.controls.target.set(0, 0, 0);
    this.controls.update();

    if (this.introCoreMesh) {
      this.introCoreMesh.visible = true;
      const mat = this.introCoreMesh.material as THREE.ShaderMaterial;
      (mat.uniforms.uColorA.value as THREE.Color).set(this.palette.coreColor);
      (mat.uniforms.uColorB.value as THREE.Color).set(this.palette.edgeColor);
    }
    if (this.introShockwaveMesh) {
      this.introShockwaveMesh.visible = true;
      const mat = this.introShockwaveMesh.material as THREE.ShaderMaterial;
      (mat.uniforms.uInnerColor.value as THREE.Color).set(this.palette.coreColor);
      (mat.uniforms.uOuterColor.value as THREE.Color).set(this.palette.edgeColor);
    }

    // Collapse nodes & hide edges/nebulae for frame 0
    this.applyBigBangFrame(0);
    this.callbacks.onLabelsUpdate([]);
    this.callbacks.onIntroStateChange?.(true);
  }

  private applyBigBangFrame(t: number): void {
    if (!this.data || !this.starSpheres || !this.edgeMaterial) return;

    const blastT = this.introBlastAt;
    const { nodes } = this.data;
    const haloPos = this.starHalos
      ? (this.starHalos.geometry.getAttribute("position") as THREE.BufferAttribute)
      : null;

    if (t < blastT) {
      // Phase 1: Singularity compression & energy buildup at (0,0,0)
      const p = t / blastT;
      const easeP = p * p;

      if (this.introCoreMesh) {
        const coreSize = 18 + easeP * 76 + Math.sin(t * 28.0) * 4.5 * easeP;
        this.introCoreMesh.scale.set(coreSize, coreSize, 1);
        this.introCoreMesh.quaternion.copy(this.camera.quaternion);
        const mat = this.introCoreMesh.material as THREE.ShaderMaterial;
        mat.uniforms.uTime.value = this.elapsed;
        mat.uniforms.uIntensity.value = 0.25 + easeP * 2.1;
        mat.uniforms.uCompression.value = 1.0 - easeP * 0.45;
      }
      if (this.introShockwaveMesh) {
        const mat = this.introShockwaveMesh.material as THREE.ShaderMaterial;
        mat.uniforms.uOpacity.value = 0.0;
      }

      // Keep all stars collapsed at singularity
      this.tmpDummy.position.set(0, 0, 0);
      this.tmpDummy.scale.set(0.0001, 0.0001, 0.0001);
      this.tmpDummy.updateMatrix();
      for (let i = 0; i < nodes.length; i++) {
        this.starSpheres.setMatrixAt(i, this.tmpDummy.matrix);
        if (haloPos) haloPos.setXYZ(i, 0, 0, 0);
      }
      this.starSpheres.instanceMatrix.needsUpdate = true;
      if (haloPos) haloPos.needsUpdate = true;

      this.edgeMaterial.uniforms.uIntroAlpha.value = 0.0;
      for (const item of this.nebulaMeshes) {
        item.mesh.scale.set(0.01, 0.01, 1);
        (item.mesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.0;
      }

      // Subtle camera anticipation zoom-in toward singularity
      this.camera.position.lerpVectors(
        this.introFromPos,
        this.tmpVec3.set(0, 26, 86),
        easeP * 0.55
      );
      this.bloomPass.strength = this.getEffectiveBloomStrength() + easeP * 0.85;
      this.postFXPass.uniforms.uWarp.value = easeP * 0.35;
      return;
    }

    // Phase 2 & 3: Detonation, Shockwave, Spiral Galactic Expansion & Edge Ignition
    const postT = t - blastT;
    const expandDur = this.introDuration - blastT;
    const normPost = Math.min(1.0, postT / expandDur);

    // Core supernova flash decays cleanly
    if (this.introCoreMesh) {
      const flashDecay = Math.exp(-postT * 2.8);
      const flashSize = 95 + postT * 260;
      this.introCoreMesh.scale.set(flashSize, flashSize, 1);
      this.introCoreMesh.quaternion.copy(this.camera.quaternion);
      const mat = this.introCoreMesh.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = this.elapsed;
      mat.uniforms.uIntensity.value = 2.8 * flashDecay;
      mat.uniforms.uCompression.value = 0.25;
      this.introCoreMesh.visible = flashDecay > 0.01;
    }

    // Expanding 3D cosmic shockwave ring
    if (this.introShockwaveMesh) {
      const shockP = Math.min(1.0, postT / 1.75);
      const shockEase = 1.0 - Math.pow(1.0 - shockP, 3.0);
      const ringDiameter = this.introMaxRadius * 2.45 * (0.12 + shockEase * 0.98);
      this.introShockwaveMesh.scale.set(ringDiameter, ringDiameter, 1);
      const mat = this.introShockwaveMesh.material as THREE.ShaderMaterial;
      mat.uniforms.uProgress.value = shockEase;
      mat.uniforms.uOpacity.value = (1.0 - shockP) * (1.0 - shockP) * 1.4;
      this.introShockwaveMesh.visible = shockP < 0.99;
    }

    // Blast Bloom + FOV + Chromatic Aberration impulse
    const blastKick = Math.exp(-postT * 3.4);
    this.bloomPass.strength = this.getEffectiveBloomStrength() + blastKick * 1.55;
    this.camera.fov = 56 + blastKick * 16.0;
    this.camera.updateProjectionMatrix();
    this.postFXPass.uniforms.uWarp.value = blastKick * 0.9;

    // Smooth camera pullback from singularity to full galactic vista
    const camEase = 1.0 - Math.pow(1.0 - normPost, 3.2);
    const startCam = this.tmpVec3.set(0, 33, 105);
    this.camera.position.lerpVectors(startCam, this.introToPos, camEase);
    this.controls.target.set(0, 0, 0);

    // Spiral radial burst of all 3D star spheres from (0,0,0) into their exact positions
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const distNorm = Math.min(1.0, Math.hypot(n.x, n.y, n.z) / Math.max(1, this.introMaxRadius));
      const delay = distNorm * 0.18 + n.phase * 0.08;
      const p = THREE.MathUtils.clamp((postT - delay) / 1.85, 0.0, 1.0);
      const ease = 1.0 - Math.pow(1.0 - p, 4.0);

      // Unwind spiral rotation around galactic Y-axis as stars burst outward
      const swirl = (1.0 - ease) * (1.35 + (1.0 - distNorm) * 0.55);
      const cosS = Math.cos(swirl);
      const sinS = Math.sin(swirl);
      const rx = (n.x * cosS - n.z * sinS) * ease;
      const ry = n.y * ease;
      const rz = (n.x * sinS + n.z * cosS) * ease;

      const baseR = this.getNodeRadius(n);
      const pop = 1.0 + Math.sin(p * Math.PI) * 0.35;
      const r = Math.max(0.0001, baseR * Math.min(1.0, p * 2.2) * pop);

      this.tmpDummy.position.set(rx, ry, rz);
      this.tmpDummy.scale.set(r, r, r);
      this.tmpDummy.updateMatrix();
      this.starSpheres.setMatrixAt(i, this.tmpDummy.matrix);

      if (haloPos) haloPos.setXYZ(i, rx, ry, rz);
    }
    this.starSpheres.instanceMatrix.needsUpdate = true;
    if (haloPos) haloPos.needsUpdate = true;

    // Nebulae expand gracefully behind the shockwave
    const nebP = THREE.MathUtils.clamp((postT - 0.18) / 1.9, 0.0, 1.0);
    const nebEase = 1.0 - Math.pow(1.0 - nebP, 3.0);
    for (const item of this.nebulaMeshes) {
      const sc = 0.08 + nebEase * 0.92;
      item.mesh.scale.set(sc, sc, 1);
      (item.mesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value =
        this.settings.nebulaOpacity * nebEase;
    }

    // Cosmic web / nerve edges ignite smoothly as stars lock into place
    const edgeP = THREE.MathUtils.clamp((postT - 1.15) / 1.35, 0.0, 1.0);
    this.edgeMaterial.uniforms.uIntroAlpha.value = edgeP * edgeP * (3.0 - 2.0 * edgeP);

    // Finish intro cleanly
    if (t >= this.introDuration) {
      this.finishBigBangIntro();
    }
  }

  private finishBigBangIntro(): void {
    this.introActive = false;
    if (this.introCoreMesh) this.introCoreMesh.visible = false;
    if (this.introShockwaveMesh) this.introShockwaveMesh.visible = false;

    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
    this.bloomPass.strength = this.getEffectiveBloomStrength();
    this.postFXPass.uniforms.uWarp.value = 0.0;

    if (this.edgeMaterial) {
      this.edgeMaterial.uniforms.uIntroAlpha.value = 1.0;
    }
    for (const item of this.nebulaMeshes) {
      item.mesh.scale.set(1, 1, 1);
      (item.mesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value =
        this.settings.nebulaOpacity;
    }

    this.syncGeometryPositions();
    this.callbacks.onIntroStateChange?.(false);
  }

  public setGraphData(data: VaultGraphData): void {
    this.clearGraphObjects();
    this.data = data;
    this.selectedIndex = -1;
    this.hoveredIndex = -1;
    this.isTimelinePlaying = false;
    this.timeline = 1.0;

    this.simulation = new GalaxySimulation(data, {
      layoutMode: this.settings.layoutMode,
      diskFlattening: this.settings.diskFlattening,
      repulsionStrength: this.settings.repulsionStrength,
      linkDistance: this.settings.linkDistance,
      linkStrength: this.settings.linkStrength,
      centerGravity: this.settings.centerGravity,
    });
    this.simulation.prewarm(140);

    this.buildStarsMesh();
    this.buildEdgesMesh();
    this.buildNebulae();
    if (this.settings.playBigBangIntro && !this.introHasPlayedOnce && data.nodes.length > 0) {
      this.playBigBangIntro();
    } else {
      this.frameEntireGalaxy(false);
    }
  }

  private clearGraphObjects(): void {
    this.simulation?.dispose();
    this.simulation = null;

    if (this.starSpheres) {
      this.scene.remove(this.starSpheres);
      this.starSpheres.geometry.dispose();
      this.starSphereMaterial?.dispose();
      this.starSpheres = null;
      this.starSphereMaterial = null;
    }

    if (this.starHalos) {
      this.scene.remove(this.starHalos);
      this.starHalos.geometry.dispose();
      this.starHaloMaterial?.dispose();
      this.starHalos = null;
      this.starHaloMaterial = null;
    }

    if (this.edgeLines) {
      this.scene.remove(this.edgeLines);
      this.edgeLines.geometry.dispose();
      this.edgeMaterial?.dispose();
      this.edgeLines = null;
      this.edgeMaterial = null;
    }

    for (const item of this.nebulaMeshes) {
      this.nebulaGroup.remove(item.mesh);
      item.mesh.geometry.dispose();
      (item.mesh.material as THREE.Material).dispose();
    }
    this.nebulaMeshes = [];
  }

  public getResolvedNodeHex(node: GalaxyNode): string {
    return `#${this.getStarColor(node).getHexString()}`;
  }

  private getStarColor(node: GalaxyNode): THREE.Color {
    if (this.settings.colorBy === "obsidian-graph") {
      // 1. Exact color from Obsidian's Graph View tag/query rules
      if (node.obsidianColor) {
        return new THREE.Color(node.obsidianColor);
      }
      // 2. If user has Obsidian colorGroups configured, unmatched notes get clean neutral star tint
      if (this.data && this.data.obsidianColorGroups.length > 0) {
        return new THREE.Color(this.palette.unmatchedNodeColor);
      }
      // 3. Fallback when user has zero colorGroups defined in Obsidian Graph View yet
      const cluster = this.data?.clusters[node.groupIndex];
      return new THREE.Color(cluster ? cluster.color : this.palette.starPalette[0]);
    }

    if (this.settings.colorBy === "recency") {
      const mature = new THREE.Color("#f09b4d");
      const young = new THREE.Color("#88d4ff");
      return mature.lerp(young, Math.pow(node.recency, 0.85));
    }

    const cluster = this.data?.clusters[node.groupIndex];
    const base = new THREE.Color(
      cluster ? cluster.color : this.palette.starPalette[0]
    );
    if (node.importance > 0.72) {
      base.lerp(new THREE.Color(this.palette.coreColor), (node.importance - 0.72) * 0.85);
    }
    return base;
  }

  private buildStarsMesh(): void {
    if (!this.data) return;
    const { nodes } = this.data;
    const count = nodes.length;
    if (count === 0) return;

    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const importances = new Float32Array(count);
    const birthTimes = new Float32Array(count);
    const focuses = new Float32Array(count);

    const haloPositions = new Float32Array(count * 3);
    const haloSizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const n = nodes[i];
      const c = this.getStarColor(n);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      phases[i] = n.phase;
      importances[i] = n.importance;
      birthTimes[i] = n.birthTime;
      focuses[i] = 1.0;

      haloPositions[i * 3] = n.x;
      haloPositions[i * 3 + 1] = n.y;
      haloPositions[i * 3 + 2] = n.z;
      haloSizes[i] = (n.isOrphan ? 12.0 : 16.0 + Math.pow(n.importance, 1.35) * 44.0);
    }

    // Layer A: True 3D Spherical InstancedMesh (1 draw call, 100% round at every zoom!)
    const segs = this.getSphereSegments();
    const sphereGeo = new THREE.SphereGeometry(1, segs, segs);
    sphereGeo.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
    sphereGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
    sphereGeo.setAttribute("aImportance", new THREE.InstancedBufferAttribute(importances, 1));
    sphereGeo.setAttribute("aBirthTime", new THREE.InstancedBufferAttribute(birthTimes, 1));
    sphereGeo.setAttribute("aFocus", new THREE.InstancedBufferAttribute(focuses, 1));

    this.starSphereMaterial = new THREE.ShaderMaterial({
      vertexShader: SPHERE_STAR_VERTEX_SHADER,
      fragmentShader: SPHERE_STAR_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uTimeline: { value: this.timeline },
        uHasFocus: { value: 0.0 },
        uNeuralMode: { value: this.neuralBlend },
        uSynapseSpeed: { value: this.settings.synapseSpeed },
        uIntroAlpha: { value: 1.0 },
      },
      transparent: true,
      depthWrite: true,
    });

    this.starSpheres = new THREE.InstancedMesh(
      sphereGeo,
      this.starSphereMaterial,
      count
    );
    this.starSpheres.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const n = nodes[i];
      const r = this.getNodeRadius(n);
      this.tmpDummy.position.set(n.x, n.y, n.z);
      this.tmpDummy.scale.set(r, r, r);
      this.tmpDummy.updateMatrix();
      this.starSpheres.setMatrixAt(i, this.tmpDummy.matrix);
    }
    this.starSpheres.instanceMatrix.needsUpdate = true;
    this.scene.add(this.starSpheres);

    // Layer B: Soft Circular Radial Glow Aura around each 3D Sphere
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPositions, 3));
    haloGeo.setAttribute("aColor", new THREE.BufferAttribute(colors.slice(), 3));
    haloGeo.setAttribute("aSize", new THREE.BufferAttribute(haloSizes, 1));
    haloGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases.slice(), 1));
    haloGeo.setAttribute("aBirthTime", new THREE.BufferAttribute(birthTimes.slice(), 1));
    haloGeo.setAttribute("aFocus", new THREE.BufferAttribute(focuses.slice(), 1));

    this.starHaloMaterial = new THREE.ShaderMaterial({
      vertexShader: HALO_VERTEX_SHADER,
      fragmentShader: HALO_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.getEffectivePixelRatio() },
        uScale: { value: 310.0 },
        uTimeline: { value: this.timeline },
        uSizeScale: { value: this.settings.starSizeScale },
        uHasFocus: { value: 0.0 },
        uNeuralMode: { value: this.neuralBlend },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starHalos = new THREE.Points(haloGeo, this.starHaloMaterial);
    this.starHalos.frustumCulled = false;
    this.starHalos.visible = this.settings.showHaloAura;
    this.scene.add(this.starHalos);
  }

  private computeCurveOffset(
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number,
    tz: number,
    seed: number,
    out: THREE.Vector3
  ): void {
    const dx = tx - sx;
    const dy = ty - sy;
    const dz = tz - sz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;

    // Deterministic perpendicular organic nerve bend vector
    const angle = seed * Math.PI * 2.0;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle * 1.7) * 0.8;
    const uz = Math.sin(angle);

    // Cross product of edge direction with deterministic axis
    let px = dy * uz - dz * uy;
    let py = dz * ux - dx * uz;
    let pz = dx * uy - dy * ux;
    const plen = Math.sqrt(px * px + py * py + pz * pz) + 0.0001;

    const bendAmp = Math.min(26.0, dist * (0.14 + (seed % 0.14)));
    out.set((px / plen) * bendAmp, (py / plen) * bendAmp, (pz / plen) * bendAmp);
  }

  private buildEdgesMesh(): void {
    if (!this.data) return;
    const { nodes, links } = this.data;
    const edgeCount = links.length;
    const segs = this.edgeSegments;
    const vertsPerEdge = segs * 2;
    const vertCount = edgeCount * vertsPerEdge;

    const positions = new Float32Array(vertCount * 3);
    const curveOffsets = new Float32Array(vertCount * 3);
    const progresses = new Float32Array(vertCount);
    const highlights = new Float32Array(vertCount);
    const birthTimes = new Float32Array(vertCount);
    const seeds = new Float32Array(vertCount);

    const bend = new THREE.Vector3();

    for (let i = 0; i < edgeCount; i++) {
      const l = links[i];
      const s = nodes[l.sourceIndex];
      const t = nodes[l.targetIndex];
      this.computeCurveOffset(s.x, s.y, s.z, t.x, t.y, t.z, l.seed, bend);

      const baseV = i * vertsPerEdge;
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs;
        const t1 = (k + 1) / segs;
        const v0 = baseV + k * 2;
        const v1 = v0 + 1;

        positions[v0 * 3] = s.x + (t.x - s.x) * t0;
        positions[v0 * 3 + 1] = s.y + (t.y - s.y) * t0;
        positions[v0 * 3 + 2] = s.z + (t.z - s.z) * t0;

        positions[v1 * 3] = s.x + (t.x - s.x) * t1;
        positions[v1 * 3 + 1] = s.y + (t.y - s.y) * t1;
        positions[v1 * 3 + 2] = s.z + (t.z - s.z) * t1;

        curveOffsets[v0 * 3] = bend.x;
        curveOffsets[v0 * 3 + 1] = bend.y;
        curveOffsets[v0 * 3 + 2] = bend.z;
        curveOffsets[v1 * 3] = bend.x;
        curveOffsets[v1 * 3 + 1] = bend.y;
        curveOffsets[v1 * 3 + 2] = bend.z;

        progresses[v0] = t0;
        progresses[v1] = t1;
        highlights[v0] = 0.0;
        highlights[v1] = 0.0;
        birthTimes[v0] = l.birthTime;
        birthTimes[v1] = l.birthTime;
        seeds[v0] = l.seed;
        seeds[v1] = l.seed;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aCurveOffset", new THREE.BufferAttribute(curveOffsets, 3));
    geometry.setAttribute("aProgress", new THREE.BufferAttribute(progresses, 1));
    geometry.setAttribute("aHighlight", new THREE.BufferAttribute(highlights, 1));
    geometry.setAttribute("aBirthTime", new THREE.BufferAttribute(birthTimes, 1));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    this.edgeMaterial = new THREE.ShaderMaterial({
      vertexShader: EDGE_VERTEX_SHADER,
      fragmentShader: EDGE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uTimeline: { value: this.timeline },
        uEdgeColor: { value: new THREE.Color(this.palette.edgeColor) },
        uPulseColor: { value: new THREE.Color(this.palette.pulseColor) },
        uHasFocus: { value: 0.0 },
        uEdgeOpacity: { value: this.settings.edgeOpacity },
        uNeuralMode: { value: this.neuralBlend },
        uSynapseSpeed: { value: this.settings.synapseSpeed },
        uIntroAlpha: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.edgeLines = new THREE.LineSegments(geometry, this.edgeMaterial);
    this.edgeLines.frustumCulled = false;
    this.scene.add(this.edgeLines);
  }

  private buildNebulae(): void {
    if (!this.data) return;
    this.nebulaGroup.visible = this.settings.showNebulae;

    const coreMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERTEX_SHADER,
      fragmentShader: NEBULA_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(this.palette.coreColor) },
        uOpacity: { value: this.settings.nebulaOpacity },
        uSeed: { value: 1.42 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreMesh = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), coreMat);
    this.nebulaGroup.add(coreMesh);
    this.nebulaMeshes.push({ mesh: coreMesh, clusterIndex: -1, isCore: true });

    const maxNebulae = this.settings.quality === "lightweight" ? 4 : 10;
    const sortedClusters = [...this.data.clusters]
      .filter((c) => c.nodeCount >= 2)
      .sort((a, b) => b.nodeCount - a.nodeCount)
      .slice(0, maxNebulae);

    for (const cluster of sortedClusters) {
      const size = cluster.radius * 2.4;
      const mat = new THREE.ShaderMaterial({
        vertexShader: NEBULA_VERTEX_SHADER,
        fragmentShader: NEBULA_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(cluster.nebulaColor) },
          uOpacity: { value: this.settings.nebulaOpacity },
          uSeed: { value: (cluster.index + 1) * 0.73 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      mesh.position.set(cluster.centerX, cluster.centerY, cluster.centerZ);
      this.nebulaGroup.add(mesh);
      this.nebulaMeshes.push({ mesh, clusterIndex: cluster.index });
    }
  }

  private syncGeometryPositions(): void {
    if (!this.data || !this.starSpheres || !this.edgeLines) return;
    const { nodes, links, clusters } = this.data;

    const haloPos = this.starHalos
      ? (this.starHalos.geometry.getAttribute("position") as THREE.BufferAttribute)
      : null;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const r = this.getNodeRadius(n);
      this.tmpDummy.position.set(n.x, n.y, n.z);
      this.tmpDummy.scale.set(r, r, r);
      this.tmpDummy.updateMatrix();
      this.starSpheres.setMatrixAt(i, this.tmpDummy.matrix);

      if (haloPos) {
        haloPos.setXYZ(i, n.x, n.y, n.z);
      }
    }
    this.starSpheres.instanceMatrix.needsUpdate = true;
    if (haloPos) haloPos.needsUpdate = true;

    const edgePos = this.edgeLines.geometry.getAttribute("position") as THREE.BufferAttribute;
    const curveAttr = this.edgeLines.geometry.getAttribute("aCurveOffset") as THREE.BufferAttribute;
    const segs = this.edgeSegments;
    const vertsPerEdge = segs * 2;
    const bend = this.tmpVec3;

    for (let i = 0; i < links.length; i++) {
      const l = links[i];
      const s = nodes[l.sourceIndex];
      const t = nodes[l.targetIndex];
      this.computeCurveOffset(s.x, s.y, s.z, t.x, t.y, t.z, l.seed, bend);
      const baseV = i * vertsPerEdge;

      for (let k = 0; k < segs; k++) {
        const t0 = k / segs;
        const t1 = (k + 1) / segs;
        const v0 = baseV + k * 2;
        const v1 = v0 + 1;
        edgePos.setXYZ(v0, s.x + (t.x - s.x) * t0, s.y + (t.y - s.y) * t0, s.z + (t.z - s.z) * t0);
        edgePos.setXYZ(v1, s.x + (t.x - s.x) * t1, s.y + (t.y - s.y) * t1, s.z + (t.z - s.z) * t1);
        curveAttr.setXYZ(v0, bend.x, bend.y, bend.z);
        curveAttr.setXYZ(v1, bend.x, bend.y, bend.z);
      }
    }
    edgePos.needsUpdate = true;
    curveAttr.needsUpdate = true;

    for (const item of this.nebulaMeshes) {
      if (item.isCore) continue;
      const c = clusters[item.clusterIndex];
      if (c) {
        item.mesh.position.lerp(
          this.tmpVec3.set(c.centerX, c.centerY, c.centerZ),
          0.12
        );
      }
    }
  }

  private updateFocusAttributes(): void {
    if (!this.data || !this.starSpheres || !this.edgeLines || !this.starSphereMaterial || !this.edgeMaterial) {
      return;
    }

    const activeIdx = this.selectedIndex !== -1 ? this.selectedIndex : this.hoveredIndex;
    const hasFocus = activeIdx !== -1 ? 1.0 : 0.0;

    this.starSphereMaterial.uniforms.uHasFocus.value = hasFocus;
    if (this.starHaloMaterial) {
      this.starHaloMaterial.uniforms.uHasFocus.value = hasFocus;
    }
    this.edgeMaterial.uniforms.uHasFocus.value = hasFocus;

    const neighbors = activeIdx !== -1 ? this.data.adjacency.get(activeIdx) : undefined;

    const sphereFocus = this.starSpheres.geometry.getAttribute("aFocus") as THREE.InstancedBufferAttribute;
    const haloFocus = this.starHalos
      ? (this.starHalos.geometry.getAttribute("aFocus") as THREE.BufferAttribute)
      : null;

    for (let i = 0; i < this.data.nodes.length; i++) {
      let val = 1.0;
      if (activeIdx === -1) {
        val = 1.0;
      } else if (i === activeIdx) {
        val = 2.0;
      } else if (neighbors && neighbors.has(i)) {
        val = 1.0;
      } else {
        val = 0.0;
      }
      sphereFocus.setX(i, val);
      if (haloFocus) haloFocus.setX(i, val);
    }
    sphereFocus.needsUpdate = true;
    if (haloFocus) haloFocus.needsUpdate = true;

    const edgeHigh = this.edgeLines.geometry.getAttribute("aHighlight") as THREE.BufferAttribute;
    const vertsPerEdge = this.edgeSegments * 2;
    for (let i = 0; i < this.data.links.length; i++) {
      const l = this.data.links[i];
      const isActive =
        activeIdx !== -1 && (l.sourceIndex === activeIdx || l.targetIndex === activeIdx);
      const val = isActive ? 1.0 : 0.0;
      const baseV = i * vertsPerEdge;
      for (let k = 0; k < vertsPerEdge; k++) {
        edgeHigh.setX(baseV + k, val);
      }
    }
    edgeHigh.needsUpdate = true;
  }

  public applySettings(newSettings: GalaxySettings): void {
    const prev = this.settings;

    this.settings = { ...newSettings };
    this.palette = SPECTRAL_PALETTES[newSettings.theme];

    this.scene.background = new THREE.Color(this.palette.background);
    this.bloomPass.strength = this.getEffectiveBloomStrength();
    this.nebulaGroup.visible = newSettings.showNebulae;

    if (this.starHalos) {
      this.starHalos.visible = newSettings.showHaloAura;
    }
    if (this.starHaloMaterial) {
      this.starHaloMaterial.uniforms.uSizeScale.value = newSettings.starSizeScale;
    }

    if (this.edgeMaterial) {
      (this.edgeMaterial.uniforms.uEdgeColor.value as THREE.Color).set(this.palette.edgeColor);
      (this.edgeMaterial.uniforms.uPulseColor.value as THREE.Color).set(this.palette.pulseColor);
      this.edgeMaterial.uniforms.uEdgeOpacity.value = newSettings.edgeOpacity;
      this.edgeMaterial.uniforms.uSynapseSpeed.value = newSettings.synapseSpeed;
    }
    if (this.starSphereMaterial) {
      this.starSphereMaterial.uniforms.uSynapseSpeed.value = newSettings.synapseSpeed;
    }

    if (prev.nebulaOpacity !== newSettings.nebulaOpacity) {
      for (const item of this.nebulaMeshes) {
        const mat = item.mesh.material as THREE.ShaderMaterial;
        mat.uniforms.uOpacity.value = newSettings.nebulaOpacity;
      }
    }

    if (prev.starSizeScale !== newSettings.starSizeScale) {
      this.syncGeometryPositions();
    }

    if (prev.quality !== newSettings.quality) {
      this.renderer.setPixelRatio(this.getEffectivePixelRatio());
      if (this.starHaloMaterial) {
        this.starHaloMaterial.uniforms.uPixelRatio.value = this.getEffectivePixelRatio();
      }
      this.resize();
    }

    if (this.data && (prev.theme !== newSettings.theme || prev.colorBy !== newSettings.colorBy)) {
      this.refreshNodeColors();
    }

    const physicsChanged =
      prev.layoutMode !== newSettings.layoutMode ||
      prev.diskFlattening !== newSettings.diskFlattening ||
      prev.repulsionStrength !== newSettings.repulsionStrength ||
      prev.linkDistance !== newSettings.linkDistance ||
      prev.linkStrength !== newSettings.linkStrength ||
      prev.centerGravity !== newSettings.centerGravity;

    if (this.simulation && physicsChanged) {
      this.simulation.updatePhysics({
        layoutMode: newSettings.layoutMode,
        diskFlattening: newSettings.diskFlattening,
        repulsionStrength: newSettings.repulsionStrength,
        linkDistance: newSettings.linkDistance,
        linkStrength: newSettings.linkStrength,
        centerGravity: newSettings.centerGravity,
      });
    }
  }

  public reheatSimulation(): void {
    this.simulation?.reheat(0.95);
  }

  private refreshNodeColors(): void {
    if (!this.data) return;

    if (this.starSpheres) {
      const colAttr = this.starSpheres.geometry.getAttribute("aColor") as THREE.InstancedBufferAttribute;
      const haloColAttr = this.starHalos
        ? (this.starHalos.geometry.getAttribute("aColor") as THREE.BufferAttribute)
        : null;

      for (let i = 0; i < this.data.nodes.length; i++) {
        const c = this.getStarColor(this.data.nodes[i]);
        colAttr.setXYZ(i, c.r, c.g, c.b);
        if (haloColAttr) haloColAttr.setXYZ(i, c.r, c.g, c.b);
      }
      colAttr.needsUpdate = true;
      if (haloColAttr) haloColAttr.needsUpdate = true;
    }

    for (const item of this.nebulaMeshes) {
      const mat = item.mesh.material as THREE.ShaderMaterial;
      if (item.isCore) {
        (mat.uniforms.uColor.value as THREE.Color).set(this.palette.coreColor);
      } else {
        const c = this.data.clusters[item.clusterIndex];
        if (c) {
          const nebHex =
            this.settings.colorBy === "obsidian-graph"
              ? c.nebulaColor
              : this.palette.nebulaPalette[item.clusterIndex % this.palette.nebulaPalette.length];
          (mat.uniforms.uColor.value as THREE.Color).set(nebHex);
        }
      }
    }
  }

  public focusNodeByIndex(index: number, warpFlight = true): void {
    if (!this.data || index < 0 || index >= this.data.nodes.length) return;
    this.selectedIndex = index;
    this.updateFocusAttributes();

    const node = this.data.nodes[index];
    this.callbacks.onNodeSelect(node);

    if (warpFlight) {
      const target = new THREE.Vector3(node.x, node.y, node.z);
      const currentDir = this.camera.position.clone().sub(this.controls.target);
      if (currentDir.lengthSq() < 1) currentDir.set(0, 0.35, 1);
      currentDir.normalize();

      const viewDist = 72 + (1.0 - node.importance) * 28;
      const destPos = target
        .clone()
        .add(currentDir.multiplyScalar(viewDist))
        .add(new THREE.Vector3(0, 12, 0));

      this.startWarpFlight(destPos, target);
    }
  }

  public focusNodeByPath(path: string): boolean {
    if (!this.data) return false;
    const idx = this.data.nodes.findIndex((n) => n.id === path);
    if (idx === -1) return false;
    this.focusNodeByIndex(idx, true);
    return true;
  }

  public clearSelection(): void {
    this.selectedIndex = -1;
    this.updateFocusAttributes();
    this.callbacks.onNodeSelect(null);
  }

  public frameEntireGalaxy(animate = true): void {
    const nodeCount = this.data?.nodes.length ?? 50;
    const dist = Math.max(320, Math.sqrt(nodeCount) * 32);
    const destPos = new THREE.Vector3(0, dist * 0.46, dist * 0.92);
    const destTarget = new THREE.Vector3(0, 0, 0);

    if (animate) {
      this.startWarpFlight(destPos, destTarget);
    } else {
      this.camera.position.copy(destPos);
      this.controls.target.copy(destTarget);
      this.controls.update();
    }
  }

  private startWarpFlight(toPos: THREE.Vector3, toTarget: THREE.Vector3): void {
    this.warp = {
      active: true,
      startTime: performance.now(),
      duration: 1300,
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      baseFov: 56,
    };
  }

  public setTimeline(value: number): void {
    this.timeline = Math.max(0, Math.min(1, value));
    if (this.starSphereMaterial) this.starSphereMaterial.uniforms.uTimeline.value = this.timeline;
    if (this.starHaloMaterial) this.starHaloMaterial.uniforms.uTimeline.value = this.timeline;
    if (this.edgeMaterial) this.edgeMaterial.uniforms.uTimeline.value = this.timeline;
    this.callbacks.onTimelineChange?.(this.timeline, this.isTimelinePlaying);
  }

  public toggleTimeLapse(): void {
    if (this.isTimelinePlaying) {
      this.isTimelinePlaying = false;
    } else {
      if (this.timeline >= 0.99) {
        this.setTimeline(0.0);
      }
      this.isTimelinePlaying = true;
    }
    this.callbacks.onTimelineChange?.(this.timeline, this.isTimelinePlaying);
  }

  public getNeighbors(node: GalaxyNode): GalaxyNode[] {
    if (!this.data || node.index === undefined) return [];
    const set = this.data.adjacency.get(node.index);
    if (!set) return [];
    return Array.from(set)
      .map((i) => this.data!.nodes[i])
      .sort((a, b) => b.importance - a.importance);
  }

  private pickNearestStar(clientX: number, clientY: number): number {
    if (!this.data) return -1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    let bestIndex = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    const maxHitPx = 22;

    const nodes = this.data.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.birthTime > this.timeline) continue;

      this.tmpVec3.set(n.x, n.y, n.z).project(this.camera);
      if (this.tmpVec3.z < -1 || this.tmpVec3.z > 1) continue;

      const sx = (this.tmpVec3.x * 0.5 + 0.5) * rect.width;
      const sy = (-this.tmpVec3.y * 0.5 + 0.5) * rect.height;

      const dx = sx - mx;
      const dy = sy - my;
      const distPx = Math.sqrt(dx * dx + dy * dy);
      const hitRadius = maxHitPx + n.importance * 12;

      if (distPx <= hitRadius) {
        const score = distPx + (this.tmpVec3.z + 1) * 4;
        if (score < bestScore) {
          bestScore = score;
          bestIndex = i;
        }
      }
    }
    return bestIndex;
  }

  private computeProjectedLabels(): void {
    if (!this.data || !this.settings.showLabels) {
      this.callbacks.onLabelsUpdate([]);
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (width < 10 || height < 10) return;

    const activeIdx = this.selectedIndex !== -1 ? this.selectedIndex : this.hoveredIndex;
    const activeNeighbors = activeIdx !== -1 ? this.data.adjacency.get(activeIdx) : undefined;

    const candidates: Array<{ label: ProjectedLabel; priority: number }> = [];
    const nodes = this.data.nodes;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.birthTime > this.timeline) continue;

      const isFocused = i === activeIdx;
      const isNeighbor = Boolean(activeNeighbors && activeNeighbors.has(i));
      const isHub = n.importance >= 0.42;

      const camDist = this.camera.position.distanceTo(this.tmpVec3.set(n.x, n.y, n.z));
      if (!isFocused && !isNeighbor && !isHub && camDist > 210) continue;

      this.tmpVec3.project(this.camera);
      if (this.tmpVec3.z < -1 || this.tmpVec3.z > 1) continue;

      const sx = (this.tmpVec3.x * 0.5 + 0.5) * width;
      const sy = (-this.tmpVec3.y * 0.5 + 0.5) * height;
      if (sx < -60 || sx > width + 60 || sy < -30 || sy > height + 30) continue;

      let opacity = 0.0;
      let priority = 0.0;

      if (isFocused) {
        opacity = 1.0;
        priority = 1000;
      } else if (isNeighbor) {
        opacity = 0.92;
        priority = 500 + n.importance * 100 - camDist * 0.1;
      } else if (activeIdx !== -1) {
        continue;
      } else if (isHub) {
        opacity = THREE.MathUtils.clamp(1.15 - camDist / 1200, 0.35, 0.92);
        priority = 200 + n.importance * 150 - camDist * 0.08;
      } else {
        opacity = THREE.MathUtils.clamp(1.0 - (camDist - 70) / 140, 0.0, 0.8);
        priority = 80 - camDist * 0.2;
      }

      if (opacity < 0.08) continue;

      candidates.push({
        priority,
        label: {
          nodeIndex: i,
          text: n.name,
          x: sx,
          y: sy,
          opacity,
          accentColor:
            this.settings.colorBy === "obsidian-graph" ? n.obsidianColor : null,
          isHub,
          isFocused,
          isNeighbor,
        },
      });
    }

    candidates.sort((a, b) => b.priority - a.priority);

    const placed: ProjectedLabel[] = [];
    const maxLabels = this.settings.maxVisibleLabels;

    for (const c of candidates) {
      if (placed.length >= maxLabels) break;
      const lbl = c.label;
      let overlaps = false;
      if (!lbl.isFocused) {
        for (const p of placed) {
          if (Math.abs(p.x - lbl.x) < 92 && Math.abs(p.y - lbl.y) < 22) {
            overlaps = true;
            break;
          }
        }
      }
      if (!overlaps) placed.push(lbl);
    }

    this.callbacks.onLabelsUpdate(placed);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener("pointerdown", this.onPointerDown);
    dom.addEventListener("pointermove", this.onPointerMove);
    dom.addEventListener("pointerup", this.onPointerUp);
    dom.addEventListener("wheel", this.onUserActivity, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  private onUserActivity = (): void => {
    this.lastInteractionTime = performance.now();
    if (this.warp.active) {
      this.warp.active = false;
      this.camera.fov = this.warp.baseFov;
      this.camera.updateProjectionMatrix();
      this.postFXPass.uniforms.uWarp.value = 0.0;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.lastInteractionTime = performance.now();
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.buttons > 0) {
      this.onUserActivity();
      return;
    }
    const idx = this.pickNearestStar(e.clientX, e.clientY);
    if (idx !== this.hoveredIndex) {
      this.hoveredIndex = idx;
      this.renderer.domElement.setCssStyles({ cursor: idx !== -1 ? "pointer" : "grab" });
      this.updateFocusAttributes();
      this.callbacks.onNodeHover(idx !== -1 && this.data ? this.data.nodes[idx] : null);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return;

    const idx = this.pickNearestStar(e.clientX, e.clientY);
    const now = performance.now();

    if (idx !== -1 && this.data) {
      if (idx === this.lastClickedIndex && now - this.lastClickTime < 360) {
        this.callbacks.onNodeOpen(this.data.nodes[idx]);
      } else {
        this.focusNodeByIndex(idx, true);
      }
      this.lastClickedIndex = idx;
      this.lastClickTime = now;
    } else if (this.selectedIndex !== -1) {
      this.clearSelection();
    }
  };

  private onVisibilityChange = (): void => {
    this.updateActiveState();
  };

  private setupSmartSleep(): void {
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries.some((e) => e.isIntersecting);
        this.updateActiveState();
      },
      { threshold: 0.01 }
    );
    this.intersectionObserver.observe(this.container);
  }

  private updateActiveState(): void {
    const shouldRun = !this.isDisposed && !document.hidden && this.isVisible;
    if (shouldRun && this.animFrameId === null) {
      this.clock.getDelta();
      this.startLoop();
    } else if (!shouldRun && this.animFrameId !== null) {
      window.cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  public resize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(
      Math.max(1, Math.floor(width * this.getBloomScale())),
      Math.max(1, Math.floor(height * this.getBloomScale()))
    );
  }

  private startLoop(): void {
    const tick = () => {
      if (this.isDisposed || document.hidden || !this.isVisible) {
        this.animFrameId = null;
        return;
      }
      this.animFrameId = window.requestAnimationFrame(tick);

      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;
      this.frameCounter++;

      if (this.introActive) {
        this.introElapsed += dt;
        this.applyBigBangFrame(this.introElapsed);
      } else if (this.simulation && this.simulation.step()) {
        this.syncGeometryPositions();
      }

      if (this.isTimelinePlaying) {
        this.timeline += dt * 0.085;
        if (this.timeline >= 1.0) {
          this.timeline = 1.0;
          this.isTimelinePlaying = false;
        }
        if (this.starSphereMaterial) this.starSphereMaterial.uniforms.uTimeline.value = this.timeline;
        if (this.starHaloMaterial) this.starHaloMaterial.uniforms.uTimeline.value = this.timeline;
        if (this.edgeMaterial) this.edgeMaterial.uniforms.uTimeline.value = this.timeline;
        this.callbacks.onTimelineChange?.(this.timeline, this.isTimelinePlaying);
      }

      if (this.warp.active) {
        const rawT = Math.min(1, (performance.now() - this.warp.startTime) / this.warp.duration);
        const ease = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

        this.camera.position.lerpVectors(this.warp.fromPos, this.warp.toPos, ease);
        this.controls.target.lerpVectors(this.warp.fromTarget, this.warp.toTarget, ease);

        const velocityBell = Math.sin(rawT * Math.PI);
        const warpIntensity = Math.pow(velocityBell, 1.4);
        this.camera.fov = this.warp.baseFov + warpIntensity * 14.0;
        this.camera.updateProjectionMatrix();
        this.postFXPass.uniforms.uWarp.value = warpIntensity;

        if (rawT >= 1) {
          this.warp.active = false;
          this.camera.fov = this.warp.baseFov;
          this.camera.updateProjectionMatrix();
          this.postFXPass.uniforms.uWarp.value = 0.0;
        }
      } else if (
        this.settings.idleOrbitSpeed > 0 &&
        this.selectedIndex === -1 &&
        performance.now() - this.lastInteractionTime > 4500
      ) {
        const angle = dt * this.settings.idleOrbitSpeed * 0.35;
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        this.camera.position.copy(this.controls.target).add(offset);
      }

      this.controls.update();

      // Smooth cinematic morph between Galaxy (0) and Neural Network (1)
      const targetNeural = this.settings.visualStyle === "neural" ? 1.0 : 0.0;
      if (Math.abs(targetNeural - this.neuralBlend) > 0.001) {
        this.neuralBlend += (targetNeural - this.neuralBlend) * Math.min(1.0, dt * 4.2);
      } else {
        this.neuralBlend = targetNeural;
      }

      if (this.starSphereMaterial) {
        this.starSphereMaterial.uniforms.uTime.value = this.elapsed;
        this.starSphereMaterial.uniforms.uNeuralMode.value = this.neuralBlend;
      }
      if (this.starHaloMaterial) {
        this.starHaloMaterial.uniforms.uTime.value = this.elapsed;
        this.starHaloMaterial.uniforms.uNeuralMode.value = this.neuralBlend;
      }
      if (this.edgeMaterial) {
        this.edgeMaterial.uniforms.uTime.value = this.elapsed;
        this.edgeMaterial.uniforms.uNeuralMode.value = this.neuralBlend;
      }
      if (this.bgStars) {
        const bgMat = this.bgStars.material as THREE.ShaderMaterial;
        bgMat.uniforms.uTime.value = this.elapsed;
        bgMat.uniforms.uNeuralMode.value = this.neuralBlend;
      }

      if (this.nebulaGroup.visible) {
        for (const item of this.nebulaMeshes) {
          item.mesh.quaternion.copy(this.camera.quaternion);
          (item.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = this.elapsed;
        }
      }

      this.composer.render();

      if (this.frameCounter % 2 === 0 && !this.introActive) {
        this.computeProjectedLabels();
      }
    };

    this.animFrameId = window.requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.isDisposed = true;
    if (this.animFrameId !== null) {
      window.cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    this.intersectionObserver?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener("pointerdown", this.onPointerDown);
    dom.removeEventListener("pointermove", this.onPointerMove);
    dom.removeEventListener("pointerup", this.onPointerUp);
    dom.removeEventListener("wheel", this.onUserActivity);

    this.clearGraphObjects();
    if (this.introCoreMesh) {
      this.scene.remove(this.introCoreMesh);
      this.introCoreMesh.geometry.dispose();
      (this.introCoreMesh.material as THREE.Material).dispose();
    }
    if (this.introShockwaveMesh) {
      this.scene.remove(this.introShockwaveMesh);
      this.introShockwaveMesh.geometry.dispose();
      (this.introShockwaveMesh.material as THREE.Material).dispose();
    }

    if (this.bgStars) {
      this.scene.remove(this.bgStars);
      this.bgStars.geometry.dispose();
      (this.bgStars.material as THREE.Material).dispose();
    }

    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
