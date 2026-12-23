# Armageddon Graph

A cinematic 3D knowledge graph plugin for [Obsidian](https://obsidian.md) featuring a **Big Bang intro animation**, two live-morphing visual styles (**Galactic Cosmos** & **Bio-Luminescent Neural Network**), true 3D spherical glowing nodes, native **Obsidian Graph View tag color sync**, and a floating **Live Manual Controls** panel.

---

## Features

- **Cinematic Big Bang Intro:** Upon opening Armageddon Graph, a glowing singularity condenses at the core, detonates with a 3D cosmic shockwave ring and bloom flash, and unwinds your entire vault outward in a spiral burst before igniting the links. Can be replayed anytime or toggled in settings.
- **Two Live-Morphing Visual Styles (`V`):**
  - **Galaxy (Cosmic Stars):** True 3D spherical luminous stars, procedural fBM cluster nebulae, hybrid Core-Halo galactic disk physics, and traveling light filaments.
  - **Neural Network (Bio-Synaptic):** Straight edges smoothly morph on the GPU into curved organic nerve axons with rapid bio-electric synaptic action potentials and pulsing neuron somas.
- **Native Obsidian Graph View Color Sync:** Automatically reads your Obsidian Graph View `colorGroups` (`#tag`, `tag:#tag`, nested sub-tags, `path:`, `file:`, `OR`, `-negation`) and supports live manual color overrides.
- **Live Manual Controls Panel (`S`):** Floating glassmorphism drawer with three tabs (**Display**, **Forces**, **Colors**) to tune star sphere size, bloom, link opacity, nebula opacity, repulsion, link distance/tension, core gravity, synapse speed, and custom tag colors in real time.
- **Warp Flight & Quick Peek:** Click any node to warp-fly to it with dynamic FOV & subtle radial chromatic aberration, highlight its constellation neighbors, and preview the note without leaving 3D space. Double-click to open the note.
- **Cosmic Epoch Time-Lapse:** Replay the growth of your vault over time based on note creation dates.
- **Smart Idle Sleep:** Automatically pauses WebGL rendering when the tab is hidden or minimized to keep GPU usage at zero.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Spotlight search & Warp Flight to any note |
| `V` | Morph live between **Galaxy** and **Neural Network** styles |
| `S` | Toggle **Manual Controls** panel (Display / Forces / Colors) |
| `H` | Toggle **Cinema Mode** (hide/show HUD) |
| `Esc` | Clear focus / close panels |

---

## Quick Browser Preview (No Build Required)

Open `demo/preview.html` directly in Chrome to experience the **Big Bang Intro**, **Galaxy / Neural Network** morphing, live tag colors, and manual controls immediately.

---

## Build & Installation

```bash
npm install
npm run build
```

Copy `main.js`, `manifest.json`, and `styles.css` into:
`<YourVault>/.obsidian/plugins/armageddon-graph/`

Enable **Armageddon Graph** in **Settings → Community plugins**.

---

## Automated GitHub Releases

This repository includes `.github/workflows/release.yml`. To publish a release for Obsidian Community Plugins:

1. Ensure the version in `manifest.json` matches your tag (e.g., `1.0.0`, without a `v` prefix).
2. Push the tag:
   ```bash
   git tag 1.0.0
   git push origin 1.0.0
   ```
   GitHub Actions will automatically build `main.js` and publish a GitHub Release with `main.js`, `manifest.json`, and `styles.css` attached.
