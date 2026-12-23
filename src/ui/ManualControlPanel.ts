import { setIcon } from "obsidian";
import {
  ColorByMode,
  GalaxySettings,
  LayoutMode,
  ObsidianColorGroup,
  QualityPreset,
  SpectralThemeId,
  VisualStyle,
} from "../types";
import { SPECTRAL_PALETTES } from "../settings/GalaxySettings";

export interface ManualControlPanelCallbacks {
  onLiveChange: (patch: Partial<GalaxySettings>, rebuildData?: boolean) => void;
  onReheatPhysics: () => void;
  onSyncColors: () => void;
  onReplayBigBang: () => void;
  onResetDefaults: () => void;
}

type PanelTab = "display" | "forces" | "colors";

export class ManualControlPanel {
  private rootEl: HTMLElement;
  private bodyEl!: HTMLElement;
  private tabButtons = new Map<PanelTab, HTMLButtonElement>();
  private activeTab: PanelTab = "display";
  private isOpen = false;
  private settings: GalaxySettings;
  private syncedGroups: ObsidianColorGroup[] = [];
  private callbacks: ManualControlPanelCallbacks;

  constructor(
    parent: HTMLElement,
    settings: GalaxySettings,
    callbacks: ManualControlPanelCallbacks
  ) {
    this.settings = { ...settings };
    this.callbacks = callbacks;

    this.rootEl = parent.createDiv({ cls: "galaxy-glass galaxy-control-panel" });
    this.buildShell();
    this.renderActiveTab();
  }

  public toggle(force?: boolean): void {
    this.isOpen = force !== undefined ? force : !this.isOpen;
    this.rootEl.toggleClass("is-open", this.isOpen);
    if (this.isOpen) {
      this.renderActiveTab();
    }
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public syncState(
    settings: GalaxySettings,
    syncedGroups?: ObsidianColorGroup[]
  ): void {
    this.settings = {
      ...settings,
      customColorGroups: settings.customColorGroups.map((g) => ({ ...g })),
    };
    if (syncedGroups) {
      this.syncedGroups = syncedGroups;
    }
    if (this.isOpen) {
      this.renderActiveTab();
    }
  }

  private buildShell(): void {
    const header = this.rootEl.createDiv({ cls: "galaxy-panel-header" });
    header.createSpan({ cls: "galaxy-panel-title", text: "Manual Controls" });

    const closeBtn = header.createEl("button", {
      cls: "galaxy-icon-btn",
      attr: { title: "Close Controls (S)" },
    });
    setIcon(closeBtn, "x");
    closeBtn.addEventListener("click", () => this.toggle(false));

    const tabs = this.rootEl.createDiv({ cls: "galaxy-panel-tabs" });
    const tabDefs: Array<{ id: PanelTab; label: string }> = [
      { id: "display", label: "Display" },
      { id: "forces", label: "Forces" },
      { id: "colors", label: "Colors" },
    ];

    for (const def of tabDefs) {
      const btn = tabs.createEl("button", {
        cls: "galaxy-panel-tab",
        text: def.label,
      });
      btn.addEventListener("click", () => {
        this.activeTab = def.id;
        this.updateTabStyles();
        this.renderActiveTab();
      });
      this.tabButtons.set(def.id, btn);
    }
    this.updateTabStyles();

    this.bodyEl = this.rootEl.createDiv({ cls: "galaxy-panel-body" });

    const footer = this.rootEl.createDiv({ cls: "galaxy-panel-footer" });
    const bangBtn = footer.createEl("button", {
      cls: "galaxy-primary-btn",
      text: "Replay Big Bang",
    });
    bangBtn.addEventListener("click", () => {
      this.toggle(false);
      this.callbacks.onReplayBigBang();
    });

    const resetBtn = footer.createEl("button", {
      cls: "galaxy-secondary-btn",
      text: "Reset Defaults",
    });
    resetBtn.addEventListener("click", () => {
      this.callbacks.onResetDefaults();
    });
  }

  private updateTabStyles(): void {
    for (const [id, btn] of this.tabButtons.entries()) {
      btn.toggleClass("is-active", id === this.activeTab);
    }
  }

  private renderActiveTab(): void {
    this.bodyEl.empty();
    if (this.activeTab === "display") {
      this.renderDisplayTab();
    } else if (this.activeTab === "forces") {
      this.renderForcesTab();
    } else {
      this.renderColorsTab();
    }
  }

  private renderDisplayTab(): void {
    this.addSelect(
      "Visual Style (V)",
      this.settings.visualStyle,
      [
        { value: "galaxy", label: "Galaxy (Cosmic Stars)" },
        { value: "neural", label: "Neural Network (Bio-Synaptic)" },
      ],
      (v) => this.callbacks.onLiveChange({ visualStyle: v as VisualStyle })
    );
    this.addSelect(
      "Color Source",
      this.settings.colorBy,
      [
        { value: "obsidian-graph", label: "Obsidian Tags + Manual" },
        { value: "cluster", label: "Cluster Spectral Palette" },
        { value: "recency", label: "Edit Recency" },
      ],
      (v) => this.callbacks.onLiveChange({ colorBy: v as ColorByMode })
    );

    this.addSelect(
      "Space Theme",
      this.settings.theme,
      Object.values(SPECTRAL_PALETTES).map((p) => ({
        value: p.id,
        label: p.name,
      })),
      (v) => this.callbacks.onLiveChange({ theme: v as SpectralThemeId })
    );

    this.addSelect(
      "Quality Preset",
      this.settings.quality,
      [
        { value: "cinematic", label: "Cinematic" },
        { value: "balanced", label: "Balanced" },
        { value: "lightweight", label: "Lightweight" },
      ],
      (v) => this.callbacks.onLiveChange({ quality: v as QualityPreset })
    );

    this.addSlider("Star Sphere Size", this.settings.starSizeScale, 0.4, 2.4, 0.05, "×", (v) =>
      this.callbacks.onLiveChange({ starSizeScale: v })
    );

    this.addSlider("Bloom Glow", this.settings.bloomStrength, 0.0, 2.4, 0.05, "", (v) =>
      this.callbacks.onLiveChange({ bloomStrength: v })
    );

    this.addSlider("Link Opacity", this.settings.edgeOpacity, 0.0, 0.75, 0.02, "", (v) =>
      this.callbacks.onLiveChange({ edgeOpacity: v })
    );

    this.addSlider("Synapse Pulse Speed", this.settings.synapseSpeed, 0.2, 2.8, 0.1, "×", (v) =>
      this.callbacks.onLiveChange({ synapseSpeed: v })
    );

    this.addSlider("Nebula Opacity", this.settings.nebulaOpacity, 0.0, 0.4, 0.01, "", (v) =>
      this.callbacks.onLiveChange({ nebulaOpacity: v })
    );

    this.addSlider("Max Labels", this.settings.maxVisibleLabels, 5, 60, 1, "", (v) =>
      this.callbacks.onLiveChange({ maxVisibleLabels: Math.round(v) })
    );

    this.addToggle("Big Bang Intro", this.settings.playBigBangIntro, (v) =>
      this.callbacks.onLiveChange({ playBigBangIntro: v })
    );
    this.addToggle("Soft Star Aura", this.settings.showHaloAura, (v) =>
      this.callbacks.onLiveChange({ showHaloAura: v })
    );
    this.addToggle("Cluster Nebulae", this.settings.showNebulae, (v) =>
      this.callbacks.onLiveChange({ showNebulae: v })
    );
    this.addToggle("Smart LOD Labels", this.settings.showLabels, (v) =>
      this.callbacks.onLiveChange({ showLabels: v })
    );
    this.addToggle("Show Orphan Notes", this.settings.showOrphans, (v) =>
      this.callbacks.onLiveChange({ showOrphans: v }, true)
    );
  }

  private renderForcesTab(): void {
    this.addSelect(
      "Galaxy Topology",
      this.settings.layoutMode,
      [
        { value: "hybrid", label: "Hybrid Core-Halo" },
        { value: "clusters", label: "Organic 3D Clusters" },
      ],
      (v) => this.callbacks.onLiveChange({ layoutMode: v as LayoutMode })
    );

    this.addSlider("Disk Flattening", this.settings.diskFlattening, 0.0, 0.95, 0.05, "", (v) =>
      this.callbacks.onLiveChange({ diskFlattening: v })
    );

    this.addSlider("Repulsion Force", this.settings.repulsionStrength, 20, 220, 5, "", (v) =>
      this.callbacks.onLiveChange({ repulsionStrength: v })
    );

    this.addSlider("Link Distance", this.settings.linkDistance, 12, 110, 2, "", (v) =>
      this.callbacks.onLiveChange({ linkDistance: v })
    );

    this.addSlider("Link Tension", this.settings.linkStrength, 0.05, 0.8, 0.02, "", (v) =>
      this.callbacks.onLiveChange({ linkStrength: v })
    );

    this.addSlider("Core Gravity", this.settings.centerGravity, 0.02, 0.45, 0.02, "", (v) =>
      this.callbacks.onLiveChange({ centerGravity: v })
    );

    this.addSlider("Idle Orbit Speed", this.settings.idleOrbitSpeed, 0.0, 0.6, 0.02, "", (v) =>
      this.callbacks.onLiveChange({ idleOrbitSpeed: v })
    );

    const reheatWrap = this.bodyEl.createDiv({ cls: "galaxy-panel-action-row" });
    const reheatBtn = reheatWrap.createEl("button", {
      cls: "galaxy-primary-btn",
      text: "Reheat Physics Simulation",
    });
    reheatBtn.addEventListener("click", () => this.callbacks.onReheatPhysics());
  }

  private renderColorsTab(): void {
    const intro = this.bodyEl.createDiv({ cls: "galaxy-panel-note" });
    intro.setText(
      "Manual rules override Obsidian Graph View colors. Supports #tag, tag:#tag, path:Folder, file:Name, OR, and -negation."
    );

    // Add new manual color rule form
    const addRow = this.bodyEl.createDiv({ cls: "galaxy-color-add-row" });
    const colorInput = addRow.createEl("input", {
      type: "color",
      cls: "galaxy-color-picker",
      value: "#4da3ff",
    });
    const queryInput = addRow.createEl("input", {
      type: "text",
      cls: "galaxy-panel-input",
      placeholder: "#tag or path:Folder",
    });
    const addBtn = addRow.createEl("button", {
      cls: "galaxy-primary-btn galaxy-color-add-btn",
      text: "+",
      attr: { title: "Add Manual Color Rule" },
    });

    const submitRule = () => {
      const q = queryInput.value.trim();
      if (!q) return;
      const next = [
        ...this.settings.customColorGroups,
        { query: q, hex: colorInput.value },
      ];
      queryInput.value = "";
      this.callbacks.onLiveChange(
        { customColorGroups: next, colorBy: "obsidian-graph" },
        true
      );
    };

    addBtn.addEventListener("click", submitRule);
    queryInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submitRule();
    });

    // Existing manual rules
    if (this.settings.customColorGroups.length > 0) {
      this.bodyEl.createDiv({
        cls: "galaxy-panel-subhead",
        text: "Manual Color Rules",
      });
      const listEl = this.bodyEl.createDiv({ cls: "galaxy-color-list" });

      this.settings.customColorGroups.forEach((rule, index) => {
        const row = listEl.createDiv({ cls: "galaxy-color-row" });
        const picker = row.createEl("input", {
          type: "color",
          cls: "galaxy-color-picker",
          value: rule.hex,
        });
        picker.addEventListener("input", () => {
          const updated = this.settings.customColorGroups.map((r, i) =>
            i === index ? { ...r, hex: picker.value } : r
          );
          this.callbacks.onLiveChange({ customColorGroups: updated }, true);
        });

        row.createSpan({ cls: "galaxy-color-query", text: rule.query });

        const delBtn = row.createEl("button", {
          cls: "galaxy-icon-btn galaxy-color-del",
          attr: { title: "Remove Rule" },
        });
        setIcon(delBtn, "trash-2");
        delBtn.addEventListener("click", () => {
          const updated = this.settings.customColorGroups.filter((_, i) => i !== index);
          this.callbacks.onLiveChange({ customColorGroups: updated }, true);
        });
      });
    }

    // Synced Obsidian Graph View colors section
    const nativeOnly = this.syncedGroups.filter((g) => !g.isManual);
    const syncHead = this.bodyEl.createDiv({ cls: "galaxy-panel-subhead-row" });
    syncHead.createSpan({
      cls: "galaxy-panel-subhead",
      text: `Synced from Obsidian (${nativeOnly.length})`,
    });
    const syncBtn = syncHead.createEl("button", {
      cls: "galaxy-mini-btn",
      text: "Re-sync",
    });
    syncBtn.addEventListener("click", () => this.callbacks.onSyncColors());

    if (nativeOnly.length > 0) {
      const nativeList = this.bodyEl.createDiv({ cls: "galaxy-color-list" });
      for (const grp of nativeOnly) {
        const row = nativeList.createDiv({ cls: "galaxy-color-row is-synced" });
        const dot = row.createSpan({ cls: "galaxy-legend-dot" });
        dot.setCssStyles({
          backgroundColor: grp.hex,
          boxShadow: `0 0 8px ${grp.hex}`,
        });
        row.createSpan({ cls: "galaxy-color-query", text: grp.query });
      }
    } else {
      const emptyNote = this.bodyEl.createDiv({ cls: "galaxy-panel-note" });
      emptyNote.setText(
        "No color groups found in Obsidian's Graph View yet. Add manual rules above or configure Groups in Obsidian's Graph View."
      );
    }
  }

  private addSlider(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    suffix: string,
    onChange: (val: number) => void
  ): void {
    const row = this.bodyEl.createDiv({ cls: "galaxy-ctrl-row" });
    const top = row.createDiv({ cls: "galaxy-ctrl-top" });
    top.createSpan({ cls: "galaxy-ctrl-label", text: label });
    const valEl = top.createSpan({
      cls: "galaxy-ctrl-val",
      text: `${Number.isInteger(step) ? value.toFixed(0) : value.toFixed(2)}${suffix}`,
    });

    const input = row.createEl("input", {
      type: "range",
      cls: "galaxy-ctrl-slider",
      attr: {
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(value),
      },
    });
    input.addEventListener("input", () => {
      const num = parseFloat(input.value);
      valEl.setText(
        `${Number.isInteger(step) ? num.toFixed(0) : num.toFixed(2)}${suffix}`
      );
      onChange(num);
    });
  }

  private addToggle(
    label: string,
    checked: boolean,
    onChange: (val: boolean) => void
  ): void {
    const row = this.bodyEl.createDiv({ cls: "galaxy-ctrl-toggle-row" });
    row.createSpan({ cls: "galaxy-ctrl-label", text: label });

    const labelWrap = row.createEl("label", { cls: "galaxy-switch" });
    const input = labelWrap.createEl("input", { type: "checkbox" });
    input.checked = checked;
    labelWrap.createSpan({ cls: "galaxy-switch-slider" });

    input.addEventListener("change", () => onChange(input.checked));
  }

  private addSelect(
    label: string,
    value: string,
    options: Array<{ value: string; label: string }>,
    onChange: (val: string) => void
  ): void {
    const row = this.bodyEl.createDiv({ cls: "galaxy-ctrl-row" });
    row.createSpan({ cls: "galaxy-ctrl-label", text: label });
    const select = row.createEl("select", { cls: "galaxy-ctrl-select" });
    for (const opt of options) {
      const o = select.createEl("option", { value: opt.value, text: opt.label });
      if (opt.value === value) o.selected = true;
    }
    select.addEventListener("change", () => onChange(select.value));
  }
}
