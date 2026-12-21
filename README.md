# Metropolis Tycoon 3D

A playable, single-player 3D city-building tycoon game built for modern desktop and laptop browsers using free, open-source web technologies.

Develop an empty coastal island into a bustling metropolis — plan road networks, balance residential, commercial, and industrial zones, keep citizens happy with parks and civic services, manage your budget, unlock 5 progression stages, and save your city locally.

---

## Features

- **Interactive 3D City World**
  - 24×24 grid buildable island with procedural canvas textures (grass, concrete, asphalt, glass facades, emissive night windows)
  - Surrounding bay water, southern highway approach bridge, perimeter pine forest, low-poly hills, and a distant skyline silhouette
  - Dynamic **Day / Night Cycle** with Dawn, Noon, Sunset, and Night presets, sun/moon orbit, stars, clouds, streetlights, and glowing building windows
  - Animated low-poly vehicles driving along connected road networks (with headlights at night) and strolling citizens near parks and shops
- **17 Distinct Procedural Buildings & Roads**
  - **Roads:** Auto-connecting City Road (forms straight segments, corners, T-junctions, and intersections) & Grand Signalized Intersection
  - **Residential:** Small House, Townhouse Block, Large Apartment Tower
  - **Commercial:** Small Shop, Commercial Block, Office Tower
  - **Industrial:** Small Factory, Logistics Warehouse, Industrial Complex
  - **Infrastructure & Services:** Tree Grove, City Park, Fountain Plaza, Health Clinic, Fire Station, Metropolis Spire (Civic Landmark)
- **Construction & Inspection System**
  - Translucent green/red grid-snapped placement preview with rotation (`R`) and service/pollution radius rings
  - Prevents overlapping placements and out-of-bounds construction
  - Select tool & Building Inspector displaying cost, upkeep, housing/jobs, road connectivity efficiency, local happiness/pollution modifiers, and demolish refund (50%)
- **Economy & Population Simulation**
  - Starts every new game with **$50,000**
  - Full simulation tick every 5 seconds at `1x` speed (with `Pause`, `1x`, `2x`, and `4x` controls)
  - Tracks residential taxes, commercial revenue, industrial revenue, landmark tourism income, upkeep costs, net daily income, housing capacity, jobs, employment rate, road coverage, and happiness
  - Debt warnings and emergency credit halt at `-$5,000`
- **5-Stage Progression System**
  1. **Small Settlement** — starter roads, houses, shops, factories, parks, and trees
  2. **Growing Town** — unlocks townhouses, commercial blocks, warehouses, and fountain plazas (`+$5,000` grant)
  3. **Developed Town** — unlocks clinics, fire stations, and industrial complexes (`+$10,000` grant)
  4. **Modern City** — unlocks large apartment towers and office towers (`+$20,000` grant)
  5. **Metropolis** — unlocks the Metropolis Spire civic landmark (`+$40,000` grant)
- **Local Save / Load**
  - Versioned `localStorage` persistence with manual save (`Ctrl+S`), auto-save every 25s, Continue City on the Main Menu, confirmation dialogs before overwriting/restarting, and safe handling for corrupted saves
- **Audio & Quality Settings**
  - Zero-dependency Web Audio API procedural sound effects and subtle ambient city bed with mute and volume slider
  - Graphics quality presets (`LOW`, `MEDIUM`, `HIGH`), grid toggle, and day/night controls

---

## Technology Stack

- **React 19** + **TypeScript 5.9**
- **Vite 8** (production bundler)
- **Three.js 0.187**
- **React Three Fiber 9** & **@react-three/drei 10**
- **Lucide React** icons
- **CSS3** (glassmorphic dark-slate responsive UI)
- **Web Audio API** (procedural SFX & ambient sound)
- **LocalStorage** (client-side save persistence)

No paid APIs, external backends, or licensed third-party 3D assets are required.

---

## Controls

### Mouse & Camera
- **Left-Click (Build Mode):** Place the selected road or building on a valid green tile
- **Left-Click (Bulldoze Mode):** Demolish a placed road or building (50% refund)
- **Left-Click (Select Mode):** Inspect a placed building, or drag to orbit the camera
- **Right-Drag:** Orbit camera in Build Mode (or pan in Select Mode)
- **Middle-Drag / `WASD` / Arrow Keys:** Pan smoothly across the city island
- **Scroll Wheel:** Zoom in and out

### Keyboard Shortcuts
| Key | Action |
| :--- | :--- |
| `R` | Rotate building preview (`0° / 90° / 180° / 270°`) |
| `V` | Select / Inspect tool |
| `B` | Bulldoze / Demolish tool |
| `G` | Toggle construction grid |
| `Space` | Pause / Resume simulation |
| `1` / `2` / `3` | Simulation speed `1x` / `2x` / `4x` |
| `C` | Reset camera position |
| `Ctrl+S` | Save city locally |
| `Esc` | Cancel tool / Close modal / Open game menu |

---

## Getting Started

### Prerequisites
- **Node.js** LTS (v20+ recommended)
- **npm**

### Installation
```bash
git clone https://github.com/csrohithraj/metropolis-tycoon-3d.git
cd metropolis-tycoon-3d
npm install
```

### Development
```bash
npm run dev
```
Open the local URL printed by Vite (default: `http://localhost:5173`).

### Type Check & Production Build
```bash
npm run typecheck
npm run build
npm run preview
```
The production build is output to `dist/`.

---

## Deployment (GitHub Pages)

This repository is configured to build and deploy automatically to **GitHub Pages** via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) whenever changes are pushed to `main`.

- **Vite base path:** `/metropolis-tycoon-3d/`
- **Workflow triggers:** Push to `main` or manual `workflow_dispatch`
- **Build & publish:** Runs `npm ci`, `npm run typecheck`, `npm run build`, and deploys `dist/` using official GitHub Pages actions.

### First-Time Repository Setup
1. Push the `main` branch to `https://github.com/csrohithraj/metropolis-tycoon-3d`.
2. In GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait for the **Deploy to GitHub Pages** workflow in the **Actions** tab to complete.
5. Open the live site: `https://csrohithraj.github.io/metropolis-tycoon-3d/`

---

## Project Structure

```text
src/
├── app/            # GameProvider, pure state reducer, initial state factory
├── components/     # MainMenu, TopHud, BuildPalette, BuildingInspector, modals, toasts
├── data/           # Constants, 17-item building catalog, 5 progression stages
├── game3d/         # Scene, Sky/Lighting, Terrain, CameraRig, Roads, Buildings, Vehicles, Preview
├── storage/        # Versioned localStorage save/load manager with validation
├── styles/         # Global responsive CSS theme
├── systems/        # Grid math, economy, population/happiness, progression, audio, showcase generator
├── types/          # Shared TypeScript interfaces
├── App.tsx
└── main.tsx
```

---

## License

Free to play, learn from, and modify. Built with open-source tools.
