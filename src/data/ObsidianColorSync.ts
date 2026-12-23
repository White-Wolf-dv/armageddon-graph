import { App, TFile } from "obsidian";
import { ObsidianColorGroup } from "../types";

interface RawGraphColorGroup {
  query?: string;
  color?: {
    a?: number;
    rgb?: number;
  } | string;
}

interface RawGraphConfig {
  colorGroups?: RawGraphColorGroup[];
}

/**
 * Converts Obsidian's 24-bit integer color (from .obsidian/graph.json) into "#rrggbb".
 */
export function rgbIntToHex(rgb: number): string {
  const clamped = (rgb >>> 0) & 0xffffff;
  return `#${clamped.toString(16).padStart(6, "0")}`;
}

function normalizeColorGroups(rawGroups: RawGraphColorGroup[] | undefined): ObsidianColorGroup[] {
  if (!Array.isArray(rawGroups)) return [];
  const parsed: ObsidianColorGroup[] = [];

  for (const item of rawGroups) {
    const query = (item.query ?? "").trim();
    if (!query || !item.color) continue;

    if (typeof item.color === "string") {
      const hex = item.color.startsWith("#") ? item.color : `#${item.color}`;
      const rgb = parseInt(hex.slice(1), 16) || 0x88b8ff;
      parsed.push({ query, hex, rgb, alpha: 1 });
    } else if (typeof item.color.rgb === "number") {
      parsed.push({
        query,
        hex: rgbIntToHex(item.color.rgb),
        rgb: item.color.rgb,
        alpha: typeof item.color.a === "number" ? item.color.a : 1,
      });
    }
  }

  return parsed;
}

/**
 * Reads Obsidian's native Graph View color groups.
 * Checks the live internal Graph plugin instance first, then falls back to reading
 * `<configDir>/graph.json` directly from the vault adapter.
 */
export async function loadObsidianGraphColorGroups(app: App): Promise<ObsidianColorGroup[]> {
  try {
    const internalPlugins = (app as unknown as {
      internalPlugins?: {
        getPluginById?: (id: string) => {
          instance?: { options?: RawGraphConfig };
        } | null;
      };
    }).internalPlugins;

    const liveGroups = internalPlugins
      ?.getPluginById?.("graph")
      ?.instance?.options?.colorGroups;

    const normalizedLive = normalizeColorGroups(liveGroups);
    if (normalizedLive.length > 0) {
      return normalizedLive;
    }
  } catch {
    // Fall back to reading graph.json on disk
  }

  try {
    const configPath = `${app.vault.configDir}/graph.json`;
    const exists = await app.vault.adapter.exists(configPath);
    if (!exists) return [];

    const rawText = await app.vault.adapter.read(configPath);
    const parsed = JSON.parse(rawText) as RawGraphConfig;
    return normalizeColorGroups(parsed.colorGroups);
  } catch {
    return [];
  }
}

/**
 * Tokenizes a single AND-branch while keeping quoted strings intact.
 */
function tokenizeBranch(branch: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < branch.length; i++) {
    const ch = branch[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && (ch === "(" || ch === ")")) {
      continue;
    }
    if (!inQuotes && /\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#/, "").toLowerCase();
}

function matchesTag(queryTag: string, fileTagsNormalized: string[]): boolean {
  const target = normalizeTag(queryTag);
  if (!target) return false;
  for (const t of fileTagsNormalized) {
    // Exact match OR nested sub-tag match (e.g. #work matches #work/project, identical to Obsidian)
    if (t === target || t.startsWith(`${target}/`)) {
      return true;
    }
  }
  return false;
}

function evaluateAtom(
  rawToken: string,
  file: TFile,
  fileTagsNormalized: string[]
): boolean {
  let token = rawToken.trim();
  if (!token) return true;

  let negated = false;
  if (token.startsWith("-")) {
    negated = true;
    token = token.slice(1).trim();
  }
  if (!token) return true;

  const lower = token.toLowerCase();
  let matched = false;

  if (lower.startsWith("tag:")) {
    matched = matchesTag(token.slice(4), fileTagsNormalized);
  } else if (token.startsWith("#")) {
    matched = matchesTag(token, fileTagsNormalized);
  } else if (lower.startsWith("path:")) {
    const pathQuery = token.slice(5).trim().toLowerCase();
    matched = file.path.toLowerCase().includes(pathQuery);
  } else if (lower.startsWith("file:")) {
    const fileQuery = token.slice(5).trim().toLowerCase();
    matched =
      file.basename.toLowerCase().includes(fileQuery) ||
      file.name.toLowerCase().includes(fileQuery);
  } else if (lower.startsWith("ext:")) {
    const extQuery = token.slice(4).trim().toLowerCase().replace(/^\./, "");
    matched = file.extension.toLowerCase() === extQuery;
  } else {
    // Plain keyword matches filename, path, or tag text
    matched =
      file.basename.toLowerCase().includes(lower) ||
      file.path.toLowerCase().includes(lower) ||
      fileTagsNormalized.some((t) => t.includes(lower));
  }

  return negated ? !matched : matched;
}

/**
 * Evaluates an Obsidian Graph View color-group query (supports tag:, #tag, path:, file:,
 * negation with -, AND by space, and OR operator).
 */
export function matchesObsidianGraphQuery(
  query: string,
  file: TFile,
  fileTags: string[]
): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;

  const normalizedTags = fileTags.map(normalizeTag);
  const orBranches = trimmed.split(/\s+OR\s+/i);

  for (const branch of orBranches) {
    const atoms = tokenizeBranch(branch);
    if (atoms.length === 0) continue;

    let allMatch = true;
    for (const atom of atoms) {
      if (atom.toUpperCase() === "AND") continue;
      if (!evaluateAtom(atom, file, normalizedTags)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }

  return false;
}

/**
 * Returns the first matching Obsidian Graph View color group for a file,
 * respecting Obsidian's top-to-bottom priority order.
 */
export function resolveObsidianNodeColor(
  file: TFile,
  fileTags: string[],
  colorGroups: ObsidianColorGroup[]
): ObsidianColorGroup | null {
  for (const group of colorGroups) {
    if (matchesObsidianGraphQuery(group.query, file, fileTags)) {
      return group;
    }
  }
  return null;
}
