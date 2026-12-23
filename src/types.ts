export type VisualStyle = "galaxy" | "neural";
export type LayoutMode = "hybrid" | "clusters";
export type SpectralThemeId = "deep-webb" | "gargantua" | "cosmic-emerald";
export type QualityPreset = "cinematic" | "balanced" | "lightweight";
export type ColorByMode = "obsidian-graph" | "cluster" | "recency";

export interface CustomColorRule {
  query: string;
  hex: string;
}

export interface ObsidianColorGroup {
  query: string;
  hex: string;
  rgb: number;
  alpha: number;
  isManual?: boolean;
}

export interface SpectralPalette {
  id: SpectralThemeId;
  name: string;
  background: string;
  coreColor: string;
  unmatchedNodeColor: string;
  dustColor: string;
  edgeColor: string;
  pulseColor: string;
  starPalette: string[];
  nebulaPalette: string[];
}

export interface GalaxyNode {
  id: string;
  name: string;
  folder: string;
  tags: string[];
  group: string;
  groupIndex: number;
  obsidianColor: string | null;       // Matching hex color from manual rules or Obsidian Graph View
  obsidianColorQuery: string | null;  // Matching query (e.g. "tag:#project")
  inDegree: number;
  outDegree: number;
  degree: number;
  importance: number; // 0..1 normalized centrality / PageRank
  isOrphan: boolean;
  ctime: number;
  mtime: number;
  birthTime: number; // 0..1 normalized creation timestamp for Big Bang
  recency: number;   // 0..1 (1 = recently modified)
  phase: number;     // random 0..1 for twinkle & animation
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  index?: number;
}

export interface GalaxyLink {
  source: string;
  target: string;
  sourceIndex: number;
  targetIndex: number;
  weight: number;
  birthTime: number;
  seed: number;
}

export interface ClusterInfo {
  id: string;
  label: string;
  index: number;
  color: string;
  nebulaColor: string;
  nodeCount: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  radius: number;
  angle: number;
}

export interface VaultGraphData {
  nodes: GalaxyNode[];
  links: GalaxyLink[];
  clusters: ClusterInfo[];
  obsidianColorGroups: ObsidianColorGroup[];
  adjacency: Map<number, Set<number>>;
  minCtime: number;
  maxCtime: number;
}

export interface PhysicsConfig {
  layoutMode: LayoutMode;
  diskFlattening: number;
  repulsionStrength: number;
  linkDistance: number;
  linkStrength: number;
  centerGravity: number;
}

export interface GalaxySettings extends PhysicsConfig {
  visualStyle: VisualStyle;
  synapseSpeed: number;
  theme: SpectralThemeId;
  quality: QualityPreset;
  colorBy: ColorByMode;
  showOrphans: boolean;
  showNebulae: boolean;
  showLabels: boolean;
  showHaloAura: boolean;
  playBigBangIntro: boolean;
  bloomStrength: number;
  edgeOpacity: number;
  nebulaOpacity: number;
  idleOrbitSpeed: number;
  starSizeScale: number;
  maxVisibleLabels: number;
  customColorGroups: CustomColorRule[];
}

export interface ProjectedLabel {
  nodeIndex: number;
  text: string;
  x: number;
  y: number;
  opacity: number;
  accentColor: string | null;
  isHub: boolean;
  isFocused: boolean;
  isNeighbor: boolean;
}
