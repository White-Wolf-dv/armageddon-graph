import { Plugin, WorkspaceLeaf } from "obsidian";
import { GalaxySettings } from "./types";
import { DEFAULT_SETTINGS, GalaxySettingTab } from "./settings/GalaxySettings";
import { GALAXY_VIEW_TYPE, GalaxyView } from "./views/GalaxyView";

export default class GalaxyGraphPlugin extends Plugin {
  settings: GalaxySettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(
      GALAXY_VIEW_TYPE,
      (leaf: WorkspaceLeaf) => new GalaxyView(leaf, this)
    );

    this.addRibbonIcon("sparkles", "Open 3D graph", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open",
      name: "Open 3D graph",
      callback: () => {
        void this.activateView();
      },
    });

    this.addCommand({
      id: "focus-active-note",
      name: "Warp to active note",
      callback: async () => {
        const activeFile = this.app.workspace.getActiveFile();
        const view = await this.activateView();
        if (view && activeFile) {
          view.focusNodeByPath(activeFile.path);
        }
      },
    });

    this.addCommand({
      id: "sync-tag-colors",
      name: "Re-sync tag colors",
      callback: async () => {
        const leaves = this.app.workspace.getLeavesOfType(GALAXY_VIEW_TYPE);
        for (const leaf of leaves) {
          if (leaf.view instanceof GalaxyView) {
            await leaf.view.rebuildGraphData();
          }
        }
      },
    });

    this.addSettingTab(new GalaxySettingTab(this.app, this));
  }

  async activateView(): Promise<GalaxyView | null> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null = null;
    const leaves = workspace.getLeavesOfType(GALAXY_VIEW_TYPE);

    if (leaves.length > 0) {
      leaf = leaves[0];
    } else {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: GALAXY_VIEW_TYPE, active: true });
    }

    await workspace.revealLeaf(leaf);
    return leaf.view instanceof GalaxyView ? leaf.view : null;
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<GalaxySettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded ?? {});
  }

  async saveSettings(rebuildData = false): Promise<void> {
    await this.saveData(this.settings);
    const leaves = this.app.workspace.getLeavesOfType(GALAXY_VIEW_TYPE);
    for (const leaf of leaves) {
      if (leaf.view instanceof GalaxyView) {
        if (rebuildData) {
          await leaf.view.rebuildGraphData();
        } else {
          leaf.view.applySettings();
        }
      }
    }
  }
}
