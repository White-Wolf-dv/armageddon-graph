import { App, TFile, getAllTags } from "obsidian";
import {
  ClusterInfo,
  CustomColorRule,
  GalaxyLink,
  GalaxyNode,
  ObsidianColorGroup,
  SpectralPalette,
  VaultGraphData,
} from "../types";
import {
  loadObsidianGraphColorGroups,
  resolveObsidianNodeColor,
} from "./ObsidianColorSync";

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

function computeImportanceScores(
  nodeCount: number,
  links: GalaxyLink[],
  inDegrees: number[],
  outDegrees: number[]
): number[] {
  if (nodeCount === 0) return [];
  const damping = 0.85;
  let ranks = new Float64Array(nodeCount).fill(1 / nodeCount);
  const next = new Float64Array(nodeCount);

  const outgoing: number[][] = Array.from({ length: nodeCount }, () => []);
  for (const link of links) {
    outgoing[link.sourceIndex].push(link.targetIndex);
  }

  for (let iter = 0; iter < 14; iter++) {
    next.fill((1 - damping) / nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const targets = outgoing[i];
      if (targets.length === 0) continue;
      const share = (damping * ranks[i]) / targets.length;
      for (let k = 0; k < targets.length; k++) {
        next[targets[k]] += share;
      }
    }
    const tmp = ranks;
    ranks = next.slice();
    next.set(tmp);
  }

  let maxCombined = 0.0001;
  const combined = new Array<number>(nodeCount);
  for (let i = 0; i < nodeCount; i++) {
    const degScore = Math.log1p(inDegrees[i] * 1.4 + outDegrees[i] * 0.7);
    const prScore = Math.sqrt(ranks[i] * nodeCount);
    const val = degScore * 0.65 + prScore * 0.35;
    combined[i] = val;
    if (val > maxCombined) maxCombined = val;
  }

  for (let i = 0; i < nodeCount; i++) {
    combined[i] = Math.min(1, combined[i] / maxCombined);
  }
  return combined;
}

export async function extractVaultGraph(
  app: App,
  palette: SpectralPalette,
  includeOrphans: boolean,
  customColorRules: CustomColorRule[] = []
): Promise<VaultGraphData> {
  const syncedGroups = await loadObsidianGraphColorGroups(app);

  // Manual color rules take top priority over synced Obsidian Graph View groups
  const manualGroups: ObsidianColorGroup[] = customColorRules
    .filter((r) => r.query.trim().length > 0)
    .map((r) => {
      const hex = r.hex.startsWith("#") ? r.hex : `#${r.hex}`;
      return {
        query: r.query.trim(),
        hex,
        rgb: parseInt(hex.slice(1), 16) || 0x88b8ff,
        alpha: 1,
        isManual: true,
      };
    });

  const obsidianColorGroups: ObsidianColorGroup[] = [
    ...manualGroups,
    ...syncedGroups,
  ];

  const files = app.vault.getMarkdownFiles();
  const resolvedLinks = app.metadataCache.resolvedLinks;

  const connectedPaths = new Set<string>();
  for (const [src, targets] of Object.entries(resolvedLinks)) {
    const targetKeys = Object.keys(targets);
    if (targetKeys.length > 0) {
      connectedPaths.add(src);
      for (const tgt of targetKeys) {
        connectedPaths.add(tgt);
      }
    }
  }

  const filteredFiles: TFile[] = includeOrphans
    ? files
    : files.filter((f) => connectedPaths.has(f.path));

  const groupMap = new Map<string, number>();
  const clusterCounts = new Map<string, number>();
  const clusterColorVotes = new Map<string, Map<string, number>>();

  let minCtime = Number.POSITIVE_INFINITY;
  let maxCtime = 0;
  let minMtime = Number.POSITIVE_INFINITY;
  let maxMtime = 0;

  for (const file of filteredFiles) {
    if (file.stat.ctime < minCtime) minCtime = file.stat.ctime;
    if (file.stat.ctime > maxCtime) maxCtime = file.stat.ctime;
    if (file.stat.mtime < minMtime) minMtime = file.stat.mtime;
    if (file.stat.mtime > maxMtime) maxMtime = file.stat.mtime;
  }

  const ctimeSpan = Math.max(1, maxCtime - minCtime);
  const mtimeSpan = Math.max(1, maxMtime - minMtime);

  const pathToIndex = new Map<string, number>();
  const nodes: GalaxyNode[] = [];

  for (const file of filteredFiles) {
    const cache = app.metadataCache.getFileCache(file);
    const rawTags = cache ? getAllTags(cache) ?? [] : [];
    const tags = Array.from(new Set(rawTags));

    const matchedGroup = resolveObsidianNodeColor(
      file,
      tags,
      obsidianColorGroups
    );

    const topFolder =
      file.parent && file.parent.path && file.parent.path !== "/"
        ? file.parent.path.split("/")[0]
        : "Root";

    const group = matchedGroup
      ? matchedGroup.query
      : topFolder !== "Root"
      ? topFolder
      : tags.length > 0
      ? tags[0]
      : "Core";

    if (!groupMap.has(group)) {
      groupMap.set(group, groupMap.size);
    }
    const groupIndex = groupMap.get(group)!;
    clusterCounts.set(group, (clusterCounts.get(group) ?? 0) + 1);

    if (matchedGroup) {
      if (!clusterColorVotes.has(group)) {
        clusterColorVotes.set(group, new Map());
      }
      const votes = clusterColorVotes.get(group)!;
      votes.set(matchedGroup.hex, (votes.get(matchedGroup.hex) ?? 0) + 1);
    }

    const idx = nodes.length;
    pathToIndex.set(file.path, idx);

    const rawBirth = (file.stat.ctime - minCtime) / ctimeSpan;
    const birthTime = Math.min(0.97, Math.max(0, rawBirth * 0.97));
    const recency = (file.stat.mtime - minMtime) / mtimeSpan;
    const phase = hashString(file.path);

    nodes.push({
      id: file.path,
      name: file.basename,
      folder: file.parent?.path || "/",
      tags,
      group,
      groupIndex,
      obsidianColor: matchedGroup ? matchedGroup.hex : null,
      obsidianColorQuery: matchedGroup ? matchedGroup.query : null,
      inDegree: 0,
      outDegree: 0,
      degree: 0,
      importance: 0,
      isOrphan: !connectedPaths.has(file.path),
      ctime: file.stat.ctime,
      mtime: file.stat.mtime,
      birthTime,
      recency,
      phase,
      x: 0,
      y: 0,
      z: 0,
      index: idx,
    });
  }

  const links: GalaxyLink[] = [];
  const adjacency = new Map<number, Set<number>>();
  const inDegrees = new Array<number>(nodes.length).fill(0);
  const outDegrees = new Array<number>(nodes.length).fill(0);
  const seenPairs = new Set<string>();

  for (const [sourcePath, targets] of Object.entries(resolvedLinks)) {
    const sourceIndex = pathToIndex.get(sourcePath);
    if (sourceIndex === undefined) continue;

    for (const [targetPath, weight] of Object.entries(targets)) {
      const targetIndex = pathToIndex.get(targetPath);
      if (targetIndex === undefined || targetIndex === sourceIndex) continue;

      const pairKey =
        sourceIndex < targetIndex
          ? `${sourceIndex}:${targetIndex}`
          : `${targetIndex}:${sourceIndex}`;

      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      inDegrees[targetIndex] += 1;
      outDegrees[sourceIndex] += 1;

      if (!adjacency.has(sourceIndex)) adjacency.set(sourceIndex, new Set());
      if (!adjacency.has(targetIndex)) adjacency.set(targetIndex, new Set());
      adjacency.get(sourceIndex)!.add(targetIndex);
      adjacency.get(targetIndex)!.add(sourceIndex);

      const birthTime = Math.max(
        nodes[sourceIndex].birthTime,
        nodes[targetIndex].birthTime
      );

      links.push({
        source: sourcePath,
        target: targetPath,
        sourceIndex,
        targetIndex,
        weight: Math.max(1, weight),
        birthTime,
        seed: hashString(pairKey),
      });
    }
  }

  const scores = computeImportanceScores(
    nodes.length,
    links,
    inDegrees,
    outDegrees
  );

  for (let i = 0; i < nodes.length; i++) {
    nodes[i].inDegree = inDegrees[i];
    nodes[i].outDegree = outDegrees[i];
    nodes[i].degree = inDegrees[i] + outDegrees[i];
    nodes[i].importance = scores[i];
    nodes[i].isOrphan = nodes[i].degree === 0;
  }

  const clusters: ClusterInfo[] = [];
  const totalGroups = Math.max(1, groupMap.size);
  for (const [groupName, idx] of groupMap.entries()) {
    const angle = (idx / totalGroups) * Math.PI * 2;
    let dominantHex: string | null = null;
    const votes = clusterColorVotes.get(groupName);
    if (votes && votes.size > 0) {
      let bestCount = -1;
      for (const [hex, cnt] of votes.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt;
          dominantHex = hex;
        }
      }
    }

    clusters.push({
      id: groupName,
      label: groupName,
      index: idx,
      color: dominantHex ?? palette.starPalette[idx % palette.starPalette.length],
      nebulaColor:
        dominantHex ?? palette.nebulaPalette[idx % palette.nebulaPalette.length],
      nodeCount: clusterCounts.get(groupName) ?? 0,
      centerX: Math.cos(angle) * 140,
      centerY: 0,
      centerZ: Math.sin(angle) * 140,
      radius: 80,
      angle,
    });
  }

  return {
    nodes,
    links,
    clusters,
    obsidianColorGroups,
    adjacency,
    minCtime: isFinite(minCtime) ? minCtime : Date.now(),
    maxCtime: maxCtime || Date.now(),
  };
}
