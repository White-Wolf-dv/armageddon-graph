import { App, PluginSettingTab, Setting } from "obsidian";
import type GalaxyGraphPlugin from "../main";
import {
  ColorByMode,
  GalaxySettings,
  LayoutMode,
  QualityPreset,
  SpectralPalette,
  SpectralThemeId,
  VisualStyle,
} from "../types";

export const SPECTRAL_PALETTES: Record<SpectralThemeId, SpectralPalette> = {
  "deep-webb": {
    id: "deep-webb",
    name: "Deep Webb (JWST)",
    background: "#02040b",
    coreColor: "#ffdca8",
    unmatchedNodeColor: "#a8bede",
    dustColor: "#273b6e",
    edgeColor: "#5b8dff",
    pulseColor: "#dff1ff",
    starPalette: [
      "#9ec5ff",
      "#ffd9a0",
      "#c5a3ff",
      "#7be4ff",
      "#ffb88c",
      "#e8f0ff",
      "#96ffd8",
      "#ff9ec4",
    ],
    nebulaPalette: [
      "#2d4bff",
      "#8b3dff",
      "#1aa6c7",
      "#c95c2b",
      "#4f2ab8",
      "#1c7ed6",
    ],
  },
  gargantua: {
    id: "gargantua",
    name: "Gargantua (Interstellar)",
    background: "#030201",
    coreColor: "#ffcf7d",
    unmatchedNodeColor: "#d6ba96",
    dustColor: "#5e3311",
    edgeColor: "#e69a45",
    pulseColor: "#fff4d6",
    starPalette: [
      "#ffdd9e",
      "#ffaa52",
      "#fff3d6",
      "#f27935",
      "#ffe3b3",
      "#d96426",
      "#ffd275",
      "#ff984f",
    ],
    nebulaPalette: [
      "#b85414",
      "#e08426",
      "#7a2c0c",
      "#cc6b1d",
      "#944012",
      "#d9922b",
    ],
  },
  "cosmic-emerald": {
    id: "cosmic-emerald",
    name: "Cosmic Emerald",
    background: "#020a09",
    coreColor: "#d9ffef",
    unmatchedNodeColor: "#9cc9be",
    dustColor: "#144f48",
    edgeColor: "#38c7a3",
    pulseColor: "#e8fff8",
    starPalette: [
      "#6ef5c8",
      "#7fd4ff",
      "#ffe59e",
      "#36d6a8",
      "#a8ffea",
      "#59a8e6",
      "#c4f59d",
      "#8cf0d8",
    ],
    nebulaPalette: [
      "#0e8f75",
      "#126d8a",
      "#29a67a",
      "#1d5c63",
      "#368a63",
      "#0f7a85",
    ],
  },
};

export const DEFAULT_SETTINGS: GalaxySettings = {
  visualStyle: "galaxy",
  synapseSpeed: 1.0,
  theme: "deep-webb",
  layoutMode: "hybrid",
  quality: "cinematic",
  colorBy: "obsidian-graph",
  showOrphans: true,
  showNebulae: true,
  showLabels: true,
  showHaloAura: true,
  playBigBangIntro: true,
  bloomStrength: 1.15,
  edgeOpacity: 0.14,
  nebulaOpacity: 0.14,
  diskFlattening: 0.72,
  repulsionStrength: 65,
  linkDistance: 32,
  linkStrength: 0.22,
  centerGravity: 0.16,
  idleOrbitSpeed: 0.14,
  starSizeScale: 1.0,
  maxVisibleLabels: 24,
  customColorGroups: [],
};

export function createDefaultSettings(): GalaxySettings {
  return {
    ...DEFAULT_SETTINGS,
    customColorGroups: [],
  };
}

export class GalaxySettingTab extends PluginSettingTab {
  plugin: GalaxyGraphPlugin;

  constructor(app: App, plugin: GalaxyGraphPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Armageddon Graph — Settings" });
    containerEl.createEl("p", {
      text: "Tip: You can also adjust all visual, physics, and manual color settings live inside the Armageddon Graph view by clicking the Sliders button (or pressing S).",
      cls: "setting-item-description",
    });

    containerEl.createEl("h3", { text: "Display & Visuals" });

    new Setting(containerEl)
      .setName("Visual Style")
      .setDesc("Switch live between Galactic Cosmos and Bio-Luminescent Neural Network (curved axons & synaptic impulses).")
      .addDropdown((dd) => {
        dd.addOption("galaxy", "Galaxy (Cosmic Stars)")
          .addOption("neural", "Neural Network (Bio-Synaptic)")
          .setValue(this.plugin.settings.visualStyle)
          .onChange(async (value) => {
            this.plugin.settings.visualStyle = value as VisualStyle;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Synapse Impulse Speed")
      .setDesc("Speed of bio-electric action potentials racing along nerve fibers in Neural mode.")
      .addSlider((slider) =>
        slider
          .setLimits(0.2, 2.8, 0.1)
          .setValue(this.plugin.settings.synapseSpeed)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.synapseSpeed = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Star Color Source")
      .setDesc(
        "Sync tag/query colors from Obsidian's Graph View (plus your manual rules), or use cluster/recency palettes."
      )
      .addDropdown((dd) => {
        dd.addOption("obsidian-graph", "Obsidian Graph + Manual Rules")
          .addOption("cluster", "Folder / Primary Tag Spectral Palette")
          .addOption("recency", "Recency (Young Blue → Mature Amber)")
          .setValue(this.plugin.settings.colorBy)
          .onChange(async (value) => {
            this.plugin.settings.colorBy = value as ColorByMode;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Spectral Theme")
      .setDesc("Backdrop space tone, cosmic filaments, nebulae, and fallback colors.")
      .addDropdown((dd) => {
        for (const [id, palette] of Object.entries(SPECTRAL_PALETTES)) {
          dd.addOption(id, palette.name);
        }
        dd.setValue(this.plugin.settings.theme).onChange(async (value) => {
          this.plugin.settings.theme = value as SpectralThemeId;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Visual Quality Preset")
      .setDesc("Balance GPU post-processing resolution, sphere smoothness, and nebula layers.")
      .addDropdown((dd) => {
        dd.addOption("cinematic", "Cinematic (Maximum Splendor)")
          .addOption("balanced", "Balanced")
          .addOption("lightweight", "Lightweight (Battery Saver)")
          .setValue(this.plugin.settings.quality)
          .onChange(async (value) => {
            this.plugin.settings.quality = value as QualityPreset;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Bloom Intensity")
      .addSlider((slider) =>
        slider
          .setLimits(0.0, 2.4, 0.05)
          .setValue(this.plugin.settings.bloomStrength)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.bloomStrength = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Star Sphere Size Scale")
      .addSlider((slider) =>
        slider
          .setLimits(0.4, 2.4, 0.05)
          .setValue(this.plugin.settings.starSizeScale)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.starSizeScale = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Link Filament Opacity")
      .addSlider((slider) =>
        slider
          .setLimits(0.0, 0.75, 0.02)
          .setValue(this.plugin.settings.edgeOpacity)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.edgeOpacity = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Nebula Cloud Opacity")
      .addSlider((slider) =>
        slider
          .setLimits(0.0, 0.4, 0.01)
          .setValue(this.plugin.settings.nebulaOpacity)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.nebulaOpacity = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Big Bang Intro Animation")
      .setDesc("Play a cinematic Big Bang singularity explosion when opening the graph view.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.playBigBangIntro).onChange(async (value) => {
          this.plugin.settings.playBigBangIntro = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Soft Atmospheric Aura")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showHaloAura).onChange(async (value) => {
          this.plugin.settings.showHaloAura = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Show Cluster Nebulae")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showNebulae).onChange(async (value) => {
          this.plugin.settings.showNebulae = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Show Orphan Notes (Outer Halo)")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showOrphans).onChange(async (value) => {
          this.plugin.settings.showOrphans = value;
          await this.plugin.saveSettings(true);
        })
      );

    new Setting(containerEl)
      .setName("Show Smart LOD Labels")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showLabels).onChange(async (value) => {
          this.plugin.settings.showLabels = value;
          await this.plugin.saveSettings();
        })
      );

    containerEl.createEl("h3", { text: "Physics & Forces" });

    new Setting(containerEl)
      .setName("Galaxy Topology")
      .addDropdown((dd) => {
        dd.addOption("hybrid", "Hybrid Core-Halo (Recommended)")
          .addOption("clusters", "Organic 3D Clusters")
          .setValue(this.plugin.settings.layoutMode)
          .onChange(async (value) => {
            this.plugin.settings.layoutMode = value as LayoutMode;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Galactic Disk Flattening")
      .addSlider((slider) =>
        slider
          .setLimits(0.0, 0.95, 0.05)
          .setValue(this.plugin.settings.diskFlattening)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.diskFlattening = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Node Repulsion Force")
      .addSlider((slider) =>
        slider
          .setLimits(20, 220, 5)
          .setValue(this.plugin.settings.repulsionStrength)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.repulsionStrength = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Link Distance")
      .addSlider((slider) =>
        slider
          .setLimits(12, 110, 2)
          .setValue(this.plugin.settings.linkDistance)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.linkDistance = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Link Tension (Strength)")
      .addSlider((slider) =>
        slider
          .setLimits(0.05, 0.8, 0.02)
          .setValue(this.plugin.settings.linkStrength)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.linkStrength = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Core Gravity")
      .addSlider((slider) =>
        slider
          .setLimits(0.02, 0.45, 0.02)
          .setValue(this.plugin.settings.centerGravity)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.centerGravity = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Idle Orbit Speed")
      .addSlider((slider) =>
        slider
          .setLimits(0, 0.6, 0.02)
          .setValue(this.plugin.settings.idleOrbitSpeed)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.idleOrbitSpeed = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Reset All Settings")
      .setDesc("Restore all visual, physics, and manual color settings to defaults.")
      .addButton((btn) =>
        btn
          .setButtonText("Reset to Defaults")
          .setWarning()
          .onClick(async () => {
            this.plugin.settings = createDefaultSettings();
            await this.plugin.saveSettings(true);
            this.display();
          })
      );
  }
}
