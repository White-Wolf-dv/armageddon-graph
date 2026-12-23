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

    this.addRibbonIcon("sparkles", "Open Armageddon Graph", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-armageddon-graph",
      name: "Open Armageddon Graph",
      callback: () => {
        void this.activateView();
      },
    });

    this.addCommand({
      id: "focus-active-note-in-armageddon-graph",
      name: "Warp to Active Note in Armageddon Graph",
      callback: async () => {
        const activeFile = this.app.workspace.getActiveFile();
        const view = await this.activateView();
        if (view && activeFile) {
          view.focusNodeByPath(activeFile.path);
        }
      },
    });

    this.addCommand({
      id: "sync-obsidian-graph-colors",
      name: "Re-sync Obsidian Graph View Tag Colors",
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

    workspace.revealLeaf(leaf);
    return leaf.view instanceof GalaxyView ? leaf.view : null;
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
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
