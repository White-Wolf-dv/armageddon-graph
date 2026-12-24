import { ItemView, TAbstractFile, TFile, WorkspaceLeaf, debounce, setIcon } from "obsidian";
import type GalaxyGraphPlugin from "../main";
import { GalaxyEngine } from "../scene/GalaxyEngine";
import { extractVaultGraph } from "../data/VaultGraphExtractor";
import {
  SPECTRAL_PALETTES,
  createDefaultSettings,
} from "../settings/GalaxySettings";
import { ManualControlPanel } from "../ui/ManualControlPanel";
import {
  GalaxyNode,
  GalaxySettings,
  LayoutMode,
  ProjectedLabel,
  SpectralThemeId,
  VaultGraphData,
  VisualStyle,
} from "../types";

export const GALAXY_VIEW_TYPE = "armageddon-graph-view";

export class GalaxyView extends ItemView {
  private plugin: GalaxyGraphPlugin;
  private engine: GalaxyEngine | null = null;
  private graphData: VaultGraphData | null = null;
  private controlPanel: ManualControlPanel | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // DOM HUD elements
  private rootEl!: HTMLElement;
  private canvasHostEl!: HTMLElement;
  private labelLayerEl!: HTMLElement;
  private hudWrapperEl!: HTMLElement;
  private searchInputEl!: HTMLInputElement;
  private searchResultsEl!: HTMLElement;
  private peekCardEl!: HTMLElement;
  private timelineSliderEl!: HTMLInputElement;
  private timelinePlayBtn!: HTMLButtonElement;
  private timelineDateEl!: HTMLElement;
  private statsBadgeEl!: HTMLElement;
  private legendEl!: HTMLElement;

  private labelPool: HTMLElement[] = [];
  private cinemaMode = false;

  private debouncedRefresh = debounce(
    () => {
      void this.rebuildGraphData();
    },
    500,
    true
  );

  private debouncedSave = debounce(
    () => {
      void this.plugin.saveData(this.plugin.settings);
    },
    350,
    true
  );

  constructor(leaf: WorkspaceLeaf, plugin: GalaxyGraphPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return GALAXY_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Armageddon Graph";
  }

  getIcon(): string {
    return "sparkles";
  }

  async onOpen(): Promise<void> {
    const container = this.contentEl;
    container.empty();
    container.addClass("galaxy-view-content");

    this.rootEl = container.createDiv({ cls: "galaxy-root" });
    this.canvasHostEl = this.rootEl.createDiv({ cls: "galaxy-canvas-host" });
    this.labelLayerEl = this.rootEl.createDiv({ cls: "galaxy-label-layer" });
    this.hudWrapperEl = this.rootEl.createDiv({ cls: "galaxy-hud-wrapper" });

    this.buildHUD();
    this.initEngine();
    await this.rebuildGraphData();

    this.registerEvent(
      this.app.metadataCache.on("resolved", () => {
        this.debouncedRefresh();
      })
    );

    let isLayoutReady = false;
    this.app.workspace.onLayoutReady(() => {
      isLayoutReady = true;
    });

    const onVaultFileChange = (file: TAbstractFile) => {
      if (!isLayoutReady) return;
      if (file instanceof TFile && file.extension === "md") {
        this.debouncedRefresh();
      }
    };

    this.registerEvent(this.app.vault.on("create", onVaultFileChange));
    this.registerEvent(this.app.vault.on("delete", onVaultFileChange));
    this.registerEvent(this.app.vault.on("rename", onVaultFileChange));

    this.registerDomEvent(window, "keydown", (e: KeyboardEvent) => {
      if (!this.containerEl.isShown()) return;
      const activeTag = document.activeElement?.tagName;
      const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.setCinemaMode(false);
        this.searchInputEl.focus();
        this.searchInputEl.select();
      } else if (e.key === "Escape") {
        this.searchResultsEl.removeClass("is-open");
        this.searchInputEl.blur();
        this.controlPanel?.toggle(false);
        this.engine?.clearSelection();
      } else if (e.key.toLowerCase() === "h" && !isTyping) {
        this.setCinemaMode(!this.cinemaMode);
      } else if (e.key.toLowerCase() === "v" && !isTyping && !e.ctrlKey && !e.metaKey) {
        const nextStyle: VisualStyle =
          this.plugin.settings.visualStyle === "galaxy" ? "neural" : "galaxy";
        this.handleLiveSettingsPatch({ visualStyle: nextStyle });
      } else if (e.key.toLowerCase() === "s" && !isTyping && !e.ctrlKey && !e.metaKey) {
        this.setCinemaMode(false);
        this.controlPanel?.toggle();
      }
    });

    this.resizeObserver = new ResizeObserver(() => {
      this.engine?.resize();
    });
    this.resizeObserver.observe(this.canvasHostEl);
  }

  private initEngine(): void {
    this.engine = new GalaxyEngine(this.canvasHostEl, this.plugin.settings, {
      onNodeHover: () => {},
      onNodeSelect: (node) => {
        if (node) this.controlPanel?.toggle(false);
        void this.renderPeekCard(node);
      },
      onNodeOpen: (node) => {
        void this.openNote(node, false);
      },
      onLabelsUpdate: (labels) => {
        this.renderProjectedLabels(labels);
      },
      onTimelineChange: (progress, isPlaying) => {
        this.updateTimelineUI(progress, isPlaying);
      },
      onIntroStateChange: (isPlaying) => {
        this.rootEl.toggleClass("is-intro-playing", isPlaying);
      },
    });
  }

  public async rebuildGraphData(): Promise<void> {
    const palette = SPECTRAL_PALETTES[this.plugin.settings.theme];
    this.graphData = await extractVaultGraph(
      this.app,
      palette,
      this.plugin.settings.showOrphans,
      this.plugin.settings.customColorGroups
    );
    this.engine?.setGraphData(this.graphData);

    if (this.statsBadgeEl && this.graphData) {
      const colorCount = this.graphData.obsidianColorGroups.length;
      const syncTag = colorCount > 0 ? `  •  ${colorCount} tag colors` : "";
      this.statsBadgeEl.setText(
        `${this.graphData.nodes.length} ●  •  ${this.graphData.links.length} ⟜${syncTag}`
      );
    }
    this.controlPanel?.syncState(
      this.plugin.settings,
      this.graphData.obsidianColorGroups
    );
    this.renderColorLegend();
    this.updateTimelineUI(1.0, false);
  }

  public applySettings(): void {
    this.engine?.applySettings(this.plugin.settings);
    this.controlPanel?.syncState(
      this.plugin.settings,
      this.graphData?.obsidianColorGroups
    );
    this.renderColorLegend();
  }

  public focusNodeByPath(path: string): boolean {
    return this.engine?.focusNodeByPath(path) ?? false;
  }

  private handleLiveSettingsPatch(
    patch: Partial<GalaxySettings>,
    rebuildData = false
  ): void {
    this.plugin.settings = { ...this.plugin.settings, ...patch };
    if (rebuildData) {
      void this.plugin.saveSettings(true);
    } else {
      this.engine?.applySettings(this.plugin.settings);
      this.renderColorLegend();
      this.debouncedSave();
    }
  }

  private renderColorLegend(): void {
    if (!this.legendEl) return;
    this.legendEl.empty();

    if (
      !this.graphData ||
      this.plugin.settings.colorBy !== "obsidian-graph" ||
      this.graphData.obsidianColorGroups.length === 0
    ) {
      this.legendEl.removeClass("is-visible");
      return;
    }

    for (const grp of this.graphData.obsidianColorGroups.slice(0, 8)) {
      const chip = this.legendEl.createDiv({ cls: "galaxy-legend-chip" });
      const dot = chip.createSpan({ cls: "galaxy-legend-dot" });
      dot.setCssStyles({
        backgroundColor: grp.hex,
        boxShadow: `0 0 8px ${grp.hex}`,
      });
      chip.createSpan({ cls: "galaxy-legend-text", text: grp.query });
    }
    this.legendEl.addClass("is-visible");
  }

  private buildHUD(): void {
    // 1. Top-Left Spotlight Search Bar + Synced Color Legend
    const topLeft = this.hudWrapperEl.createDiv({ cls: "galaxy-hud-top-left" });
    const searchBox = topLeft.createDiv({ cls: "galaxy-glass galaxy-search-box" });
    const searchIcon = searchBox.createSpan({ cls: "galaxy-search-icon" });
    setIcon(searchIcon, "search");

    this.searchInputEl = searchBox.createEl("input", {
      type: "text",
      placeholder: "Warp to star… (Ctrl+K)",
      cls: "galaxy-search-input",
    });

    this.searchResultsEl = topLeft.createDiv({ cls: "galaxy-glass galaxy-search-results" });

    this.searchInputEl.addEventListener("input", () => {
      this.updateSearchResults(this.searchInputEl.value);
    });
    this.searchInputEl.addEventListener("focus", () => {
      if (this.searchInputEl.value.trim().length > 0) {
        this.updateSearchResults(this.searchInputEl.value);
      }
    });

    this.statsBadgeEl = topLeft.createDiv({ cls: "galaxy-glass galaxy-stats-badge" });
    this.legendEl = topLeft.createDiv({ cls: "galaxy-glass galaxy-legend" });

    // 2. Top-Right Quick Controls (Manual Settings, Sync, Layout, Theme, Reset, Cinema)
    const topRight = this.hudWrapperEl.createDiv({ cls: "galaxy-hud-top-right galaxy-glass" });

    // Visual Style Switcher (Galaxy <-> Neural Network)
    const styleBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: {
        "aria-label": "Toggle Visual Style: Galaxy / Neural Network (V)",
        title: "Switch Style: Galaxy / Neural Network (V)",
      },
    });
    setIcon(styleBtn, "brain-circuit");
    styleBtn.addEventListener("click", () => {
      const nextStyle: VisualStyle =
        this.plugin.settings.visualStyle === "galaxy" ? "neural" : "galaxy";
      this.handleLiveSettingsPatch({ visualStyle: nextStyle });
    });

    // Manual Settings Drawer Toggle (S)
    const controlsBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: {
        "aria-label": "Manual Controls & Physics (S)",
        title: "Manual Controls (S)",
      },
    });
    setIcon(controlsBtn, "sliders-horizontal");
    controlsBtn.addEventListener("click", () => {
      this.engine?.clearSelection();
      this.controlPanel?.toggle();
    });

    // Sync Obsidian Graph View Colors button
    const syncBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: {
        "aria-label": "Re-sync Obsidian Graph View Tag Colors",
        title: "Sync Obsidian Graph Colors",
      },
    });
    setIcon(syncBtn, "refresh-cw");
    syncBtn.addEventListener("click", () => {
      void this.rebuildGraphData();
    });

    // Layout Switcher
    const layoutBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: {
        "aria-label": "Toggle Hybrid Core-Halo / 3D Clusters",
        title: "Toggle Hybrid / Clusters",
      },
    });
    setIcon(layoutBtn, "orbit");
    layoutBtn.addEventListener("click", () => {
      const next: LayoutMode =
        this.plugin.settings.layoutMode === "hybrid" ? "clusters" : "hybrid";
      this.plugin.settings.layoutMode = next;
      void this.plugin.saveSettings();
    });

    // Spectral Theme Cycler
    const themeBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: { "aria-label": "Cycle Spectral Palette", title: "Cycle Spectral Theme" },
    });
    setIcon(themeBtn, "palette");
    themeBtn.addEventListener("click", () => {
      const order: SpectralThemeId[] = ["deep-webb", "gargantua", "cosmic-emerald"];
      const idx = order.indexOf(this.plugin.settings.theme);
      this.plugin.settings.theme = order[(idx + 1) % order.length];
      void this.plugin.saveSettings();
    });

    // Reset Camera
    const resetBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: { "aria-label": "Frame Entire Galaxy", title: "Reset Camera" },
    });
    setIcon(resetBtn, "maximize-2");
    resetBtn.addEventListener("click", () => {
      this.engine?.clearSelection();
      this.engine?.frameEntireGalaxy(true);
    });

    // Cinema Mode Toggle (H)
    const cinemaBtn = topRight.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: { "aria-label": "Toggle Cinema Mode (H)", title: "Cinema Mode (H)" },
    });
    setIcon(cinemaBtn, "eye-off");
    cinemaBtn.addEventListener("click", () => {
      this.setCinemaMode(!this.cinemaMode);
    });

    // Floating restore button visible only in Cinema Mode
    const restoreBtn = this.rootEl.createEl("button", {
      cls: "galaxy-glass galaxy-cinema-restore",
      attr: { title: "Show HUD (H)" },
    });
    setIcon(restoreBtn, "eye");
    restoreBtn.addEventListener("click", () => this.setCinemaMode(false));

    // 3. Bottom-Center Big Bang Time-Lapse Dock
    const bottomDock = this.hudWrapperEl.createDiv({
      cls: "galaxy-hud-bottom galaxy-glass",
    });

    this.timelinePlayBtn = bottomDock.createEl("button", {
      cls: "galaxy-icon-btn galaxy-play-btn",
      attr: { title: "Big Bang Time-Lapse" },
    });
    setIcon(this.timelinePlayBtn, "play");
    this.timelinePlayBtn.addEventListener("click", () => {
      this.engine?.toggleTimeLapse();
    });

    const titleLbl = bottomDock.createSpan({
      cls: "galaxy-timeline-label",
      text: "Cosmic Epoch",
    });
    titleLbl.setAttr("title", "Replay the birth of your vault over time");

    this.timelineSliderEl = bottomDock.createEl("input", {
      type: "range",
      cls: "galaxy-timeline-slider",
      attr: { min: "0", max: "1", step: "0.002", value: "1" },
    });
    this.timelineSliderEl.addEventListener("input", () => {
      this.engine?.setTimeline(parseFloat(this.timelineSliderEl.value));
    });

    this.timelineDateEl = bottomDock.createSpan({
      cls: "galaxy-timeline-date",
      text: "Present",
    });

    // 4. Right-Side Glassmorphism Quick Peek Card
    this.peekCardEl = this.hudWrapperEl.createDiv({
      cls: "galaxy-glass galaxy-peek-card",
    });

    // 5. Right-Side Live Manual Controls Drawer
    this.controlPanel = new ManualControlPanel(
      this.hudWrapperEl,
      this.plugin.settings,
      {
        onLiveChange: (patch, rebuild) =>
          this.handleLiveSettingsPatch(patch, rebuild),
        onReheatPhysics: () => this.engine?.reheatSimulation(),
        onSyncColors: () => void this.rebuildGraphData(),
        onReplayBigBang: () => this.engine?.playBigBangIntro(),
        onResetDefaults: () => {
          this.plugin.settings = createDefaultSettings();
          void this.plugin.saveSettings(true);
        },
      }
    );
  }

  private setCinemaMode(enabled: boolean): void {
    this.cinemaMode = enabled;
    this.rootEl.toggleClass("is-cinema-mode", enabled);
  }

  private updateSearchResults(query: string): void {
    this.searchResultsEl.empty();
    const q = query.trim().toLowerCase();
    if (!q || !this.graphData) {
      this.searchResultsEl.removeClass("is-open");
      return;
    }

    const matches = this.graphData.nodes
      .filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          n.group.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 8);

    if (matches.length === 0) {
      this.searchResultsEl.removeClass("is-open");
      return;
    }

    for (const node of matches) {
      const row = this.searchResultsEl.createDiv({ cls: "galaxy-search-item" });
      const topLine = row.createDiv({ cls: "galaxy-search-item-head" });
      const dot = topLine.createSpan({ cls: "galaxy-legend-dot" });
      const hex = this.engine?.getResolvedNodeHex(node) ?? "#9ec5ff";
      dot.setCssStyles({
        backgroundColor: hex,
        boxShadow: `0 0 6px ${hex}`,
      });
      topLine.createSpan({ cls: "galaxy-search-item-title", text: node.name });
      row.createSpan({
        cls: "galaxy-search-item-meta",
        text: `${node.group} • ${node.degree} links`,
      });
      row.addEventListener("click", () => {
        if (node.index !== undefined) {
          this.engine?.focusNodeByIndex(node.index, true);
        }
        this.searchResultsEl.removeClass("is-open");
        this.searchInputEl.value = node.name;
      });
    }

    this.searchResultsEl.addClass("is-open");
  }

  private async renderPeekCard(node: GalaxyNode | null): Promise<void> {
    this.peekCardEl.empty();
    if (!node) {
      this.peekCardEl.removeClass("is-visible");
      return;
    }

    const header = this.peekCardEl.createDiv({ cls: "galaxy-peek-header" });
    const titleWrap = header.createDiv({ cls: "galaxy-peek-title-wrap" });
    const dot = titleWrap.createSpan({ cls: "galaxy-peek-color-dot" });
    const hex = this.engine?.getResolvedNodeHex(node) ?? "#9ec5ff";
    dot.setCssStyles({
      backgroundColor: hex,
      boxShadow: `0 0 10px ${hex}`,
    });

    titleWrap.createEl("h3", { cls: "galaxy-peek-title", text: node.name });

    const closeBtn = header.createEl("button", { cls: "galaxy-icon-btn galaxy-peek-close" });
    setIcon(closeBtn, "x");
    closeBtn.addEventListener("click", () => this.engine?.clearSelection());

    const metaRow = this.peekCardEl.createDiv({ cls: "galaxy-peek-meta" });
    metaRow.createSpan({
      cls: "galaxy-pill",
      text: node.obsidianColorQuery ?? node.group,
    });
    metaRow.createSpan({
      cls: "galaxy-pill",
      text: `${node.inDegree} in / ${node.outDegree} out`,
    });

    if (node.tags.length > 0) {
      const tagsEl = this.peekCardEl.createDiv({ cls: "galaxy-peek-tags" });
      for (const tag of node.tags.slice(0, 6)) {
        tagsEl.createSpan({ cls: "galaxy-tag", text: tag });
      }
    }

    const excerptEl = this.peekCardEl.createDiv({
      cls: "galaxy-peek-excerpt",
      text: "Loading transmission…",
    });

    const abstractFile = this.app.vault.getAbstractFileByPath(node.id);
    if (abstractFile instanceof TFile) {
      const raw = await this.app.vault.cachedRead(abstractFile);
      const cleaned = raw
        .replace(/^---[\s\S]*?---\s*/, "")
        .replace(/[#>*_`[\]]+/g, "")
        .replace(/\s+/g, " ")
        .trim();
      excerptEl.setText(
        cleaned.length > 260
          ? `${cleaned.slice(0, 260)}…`
          : cleaned || "(Empty note)"
      );
    } else {
      excerptEl.setText("Note file unavailable.");
    }

    const neighbors = this.engine?.getNeighbors(node).slice(0, 5) ?? [];
    if (neighbors.length > 0) {
      const connWrap = this.peekCardEl.createDiv({ cls: "galaxy-peek-connections" });
      connWrap.createDiv({ cls: "galaxy-peek-subhead", text: "Constellation Neighbors" });
      for (const nb of neighbors) {
        const nbBtn = connWrap.createEl("button", {
          cls: "galaxy-neighbor-btn",
          text: nb.name,
        });
        nbBtn.addEventListener("click", () => {
          if (nb.index !== undefined) {
            this.engine?.focusNodeByIndex(nb.index, true);
          }
        });
      }
    }

    const actions = this.peekCardEl.createDiv({ cls: "galaxy-peek-actions" });
    const openBtn = actions.createEl("button", {
      cls: "galaxy-primary-btn",
      text: "Open Note",
    });
    openBtn.addEventListener("click", () => void this.openNote(node, false));

    const splitBtn = actions.createEl("button", {
      cls: "galaxy-secondary-btn",
      text: "Open in Split",
    });
    splitBtn.addEventListener("click", () => void this.openNote(node, true));

    this.peekCardEl.addClass("is-visible");
  }

  private async openNote(node: GalaxyNode, split: boolean): Promise<void> {
    await this.app.workspace.openLinkText(node.id, "", split ? "split" : false);
  }

  private updateTimelineUI(progress: number, isPlaying: boolean): void {
    if (this.timelineSliderEl) {
      this.timelineSliderEl.value = progress.toFixed(3);
    }
    if (this.timelinePlayBtn) {
      setIcon(this.timelinePlayBtn, isPlaying ? "pause" : "play");
    }
    if (this.timelineDateEl && this.graphData) {
      if (progress >= 0.995) {
        this.timelineDateEl.setText("Present");
      } else {
        const ts =
          this.graphData.minCtime +
          (this.graphData.maxCtime - this.graphData.minCtime) * progress;
        const d = new Date(ts);
        this.timelineDateEl.setText(
          d.toLocaleDateString(undefined, { year: "numeric", month: "short" })
        );
      }
    }
  }

  private renderProjectedLabels(labels: ProjectedLabel[]): void {
    while (this.labelPool.length < labels.length) {
      const el = this.labelLayerEl.createDiv({ cls: "galaxy-star-label" });
      this.labelPool.push(el);
    }

    for (let i = 0; i < this.labelPool.length; i++) {
      const el = this.labelPool[i];
      if (i < labels.length) {
        const item = labels[i];
        el.addClass("is-visible");
        el.setCssStyles({
          transform: `translate3d(${item.x.toFixed(1)}px, ${(item.y - 16).toFixed(1)}px, 0) translate(-50%, -100%)`,
          opacity: item.opacity.toFixed(2),
          borderColor: item.accentColor ? `${item.accentColor}77` : "",
        });
        el.textContent = item.text;
        el.toggleClass("is-hub", item.isHub);
        el.toggleClass("is-focused", item.isFocused);
        el.toggleClass("is-neighbor", item.isNeighbor);
      } else {
        el.removeClass("is-visible");
      }
    }
  }

  async onClose(): Promise<void> {
    this.debouncedRefresh.cancel();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.engine?.dispose();
    this.engine = null;
    this.labelPool = [];
  }
}
