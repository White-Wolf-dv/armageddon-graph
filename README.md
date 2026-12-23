<div align="center">

# 🌌 Armageddon Graph

**Transform your Obsidian Vault into a living 3D Galaxy — or morph it into a Bio-Luminescent Neural Network with a single keystroke.**

[![GitHub Release](https://img.shields.io/github/v/release/White-Wolf-dv/armageddon-graph?style=for-the-badge&color=6c8cff&labelColor=0b1021)](https://github.com/White-Wolf-dv/armageddon-graph/releases)
[![Obsidian Min Version](https://img.shields.io/badge/Obsidian-1.7.2+-7c5cff?style=for-the-badge&logo=obsidian&logoColor=white&labelColor=0b1021)](https://obsidian.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-38c7a3?style=for-the-badge&labelColor=0b1021)](LICENSE)

<!-- Replace with a short GIF of the Big Bang intro & Galaxy ↔ Neural morphing -->
<!-- ![Armageddon Graph Preview](assets/demo.gif) -->

*Big Bang Intro • True 3D Glowing Spheres • Galaxy & Neural Network Styles • Native Tag Color Sync • Live Physics Controls*

</div>

---

## ✨ Why Armageddon Graph?

Standard 2D graphs turn into flat, tangled hairballs as your vault grows. **Armageddon Graph** brings your notes into a cinematic, GPU-accelerated 3D universe engineered for both **visual splendor** and **effortless daily navigation**.

Every note becomes a true 3D luminous sphere—never flat pixelated squares—organized by a custom **Hybrid Core-Halo physics engine** that pulls your major MOCs and hubs into a glowing galactic core while keeping clusters readable and orphan notes peacefully suspended in an outer halo.

---

## 🚀 Key Features

### 💥 Cinematic Big Bang Intro
Open the graph and watch your knowledge universe come to life: a glowing singularity condenses at the core, detonates with a 3D cosmic shockwave ring and bloom flash, and spirals your entire vault outward before igniting the web of connections. *(Replayable anytime or toggleable in settings.)*

### ⚡ Two Live-Morphing Visual Styles (`V`)
Switch instantaneously on the GPU with zero reload:

| 🌌 Galactic Cosmos | 🧠 Bio-Luminescent Neural Network |
| :--- | :--- |
| True 3D luminous star orbs with Fresnel glow & atmospheric auras | Translucent glowing neuron somas with pulsing nuclei & organic membrane wave |
| Procedural **fBM cluster nebulae** surrounding your main topics | Straight links morph smoothly into **curved organic nerve axons** |
| Subtle cosmic filaments that ignite into constellations on focus | Continuous **bio-electric action potentials** racing along synapses |

### 🎨 Native Tag Color Sync + Manual Overrides
Already color-coded your notes in Obsidian's native Graph View? **Armageddon Graph automatically syncs your existing color groups** (`#tag`, nested `#parent/child` tags, `path:`, `file:`, `OR`, and `-negation`) straight onto your 3D orbs and cluster nebulae—and lets you add live manual color overrides right inside the view.

### 🎛️ Floating Live Manual Controls (`S`)
Press `S` (or click the sliders icon) to open a translucent glassmorphism control drawer with **zero settings-menu friction**:
* **Display:** Live-tune star sphere size, UnrealBloom glow, link opacity, nebula opacity, synapse pulse speed, spectral themes (`Deep Webb`, `Gargantua`, `Cosmic Emerald`), and GPU quality presets.
* **Forces:** Toggle between **Hybrid Core-Halo** and **Organic 3D Clusters**, and dial in disk flattening, repulsion, link distance, tension, core gravity, and idle orbit speed in real time.
* **Colors:** Add, edit, or re-sync tag color rules with a live color picker.

### 🛸 Warp Flight & Quick Peek
* **Spotlight Search (`Ctrl+K` / `Cmd+K`):** Type any note, tag, or folder to **Warp-Fly** across space with dynamic FOV kick and subtle radial chromatic aberration.
* **Quick Peek Card:** Click any node to isolate its constellation neighbors and read a clean note excerpt, tags, and backlinks—without leaving 3D space. **Double-click** to open the note directly.

### ⏳ Cosmic Epoch Time-Lapse
Press Play on the bottom dock to replay the entire history of your vault from your very first note to today, watching stars ignite in chronological order.

### 🔋 Smart Idle Sleep
Built for everyday use alongside your notes: WebGL rendering automatically pauses when the tab is hidden or minimized so GPU usage drops to **0%**.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + K` / `Cmd + K` | Spotlight search & Warp Flight to any note |
| `V` | Morph live between **Galaxy** and **Neural Network** styles |
| `S` | Open/close **Live Manual Controls** (Display / Forces / Colors) |
| `H` | Toggle **Cinema Mode** (hide/show all HUD elements) |
| `Esc` | Clear focus / close active panels |
| **Click Node** | Warp Flight + Constellation Focus + Quick Peek |
| **Double-Click Node** | Open note in Obsidian |

---

## 📦 Installation

### Option 1: Obsidian Community Plugins *(Recommended)*
1. Open **Settings → Community plugins** in Obsidian.
2. Click **Browse** and search for **Armageddon Graph**.
3. Click **Install**, then **Enable**.
4. Click the **Sparkles (✨)** icon in the left ribbon or run `Armageddon Graph: Open 3D graph` from the Command Palette.

### Option 2: Install Early via BRAT
1. Install the **BRAT** community plugin.
2. Open BRAT settings → **Add Beta plugin**.
3. Enter `White-Wolf-dv/armageddon-graph` and click **Add Plugin**.

### Option 3: Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the [Latest Release](https://github.com/White-Wolf-dv/armageddon-graph/releases/latest).
2. Place them inside `<YourVault>/.obsidian/plugins/armageddon-graph/`.
3. Reload Community Plugins in Obsidian and enable **Armageddon Graph**.

---

## 👀 Instant Browser Preview (No Install Needed)

Want to test the shaders before installing? Clone the repo and open `demo/preview.html` directly in Chrome to experience the Big Bang intro, Galaxy ↔ Neural Network morphing, live tag colors, and manual controls on a sample vault.

---

## 🛠️ Building from Source

```bash
git clone [https://github.com/White-Wolf-dv/armageddon-graph.git](https://github.com/White-Wolf-dv/armageddon-graph.git)
cd armageddon-graph
npm install
npm run build
