# Metropolis Tycoon 3D

A modern, single-player 3D city-building and management simulator inspired by classic urban strategy games, built with free open-source web technologies.

Transform undeveloped coastal valleys, twin rivers, or highland mesas into a bustling metropolis across an expandable **48×48 sculpted 3D world** (2,304 buildable tiles across 9 land sectors).

---

## Key Features

### 3D World, Graphics & Atmosphere
- **3 Unique Procedural Maps:** *Harbor Bay*, *Twin Rivers*, and *Highland Mesa* with sculpted heightfields, sandy beaches, coastal hills, rivers, instanced pine/broadleaf forests, rock outcrops, horizon mountains, and a distant bay skyline
- **50+ Distinct Procedural Buildings & Infrastructure:**
  - **Roads (8 types):** Residential Street, Two-Lane Road, One-Way Street, Signalized Junction, Four-Lane Avenue, Six-Lane Boulevard, Express Highway, and Pedestrian Promenade — click & drag L-shaped roads that **automatically build bridges over water**
  - **Residential (6 tiers):** Detached House, Suburban Villa, Townhouse Row, Apartment Complex, High-Rise Apartments, and Luxury Residence Spire
  - **Commercial & Office (8 tiers):** Corner Shop, Bistro & Cafe, Retail Plaza, Mixed-Use Complex, Grand Shopping Mall, Office Block, Glass Office Tower, and Corporate Skyscraper
  - **Industrial (4 types):** Distribution Warehouse, Light Factory, Logistics Center, and Industrial Complex
  - **Civic Services (10 types):** Health Clinic, Regional Hospital, Elementary School, City University, Police Station, Fire Station, City Hall, Central Library, City Art Museum, and Grand Stadium
  - **Utilities (6 types):** Wind Turbine (terrain & wind reactive), Solar Array (weather reactive), Thermal Power Plant, Water Tower, Water Treatment Plant, and Recycling Center
  - **Public Transit (5 types):** Bus Stop Shelter, Bus Depot, Metro Station, Railway Track, and Grand Rail Terminal
  - **Landscaping & Landmarks (7 types):** Forest Grove, City Park, Community Playground, Athletic Complex, Fountain Plaza, Waterfront Boardwalk, and Metropolis Spire
- **PBR Materials & Dynamic Environment:** Procedural Canvas textures (grass, concrete, brick, asphalt, water bump maps, warm/cool glass facades, and emissive night windows), ACES Filmic tone mapping, dynamic **Day / Night Cycle**, **4 Seasons** (Spring/Summer/Autumn/Winter foliage & terrain palettes), and **Dynamic Weather** (Clear, Cloudy, Rain with instanced streaks, Storm with lightning, and Coastal Fog)
- **Camera Presets & Overlays:** Free orbit/pan/zoom plus Aerial, District, Street, Cinematic Orbit, Focus Building, and Follow Car presets; 11 information overlays (Traffic Flow, Zoning, Districts, Electricity, Water, Pollution, Land Value, Services, Happiness, Transit)

### Simulation, Economy & Gameplay
- **3 Game Modes:**
  - **Career Mode:** 6 city progression stages (*Small Settlement → Global Megalopolis*), 12 missions with cash rewards, and a skippable Quick Start guide
  - **Sandbox Mode:** Adjustable starting treasury, optional unlimited money, all buildings unlocked, and all 9 land sectors unlocked
  - **Scenario Mode:** 4 standalone challenges (*Coastal Haven*, *Gridlock Rescue*, *Green Renewal*, *Skyline Boom*)
- **Zoning & Architectural Growth:** Click-and-drag rectangular painting for Low/Med/High Residential, Low/High Commercial, Office, Mixed-Use, Light/Heavy Industrial, and Logistics zones; buildings grow automatically on road-connected lots and visibly upgrade from **Level 1 → Level 3**
- **Real Road Graph & Traffic AI:** Connected BFS pathfinding between homes, workplaces, shops, depots, and emergency stations; cars, taxis, vans, trucks, buses, and emergency vehicles respect right-hand lanes, congestion slowdowns, and weather speeds
- **Interconnected Economy & Utilities:** Residential/commercial/industrial/office taxes, tourism revenue, road & rail maintenance, utility/service/transit budget sliders, municipal bonds & loans, real-time electricity/water/waste simulation, and an 8-node **Research Tree**
- **Districts & Expansion:** Create named districts with custom policies (Eco Policy, Free Transit, Tourism Boost) and purchase additional land across a 3×3 sector grid
- **Multi-Slot Local Saves:** 3 save slots in `localStorage` with autosave, corruption handling, and automatic **v1 (24×24) → v2 (48×48)** save migration

---

## Controls

### Mouse & Camera
- **Click & Drag (Roads / Rail):** Lay L-shaped connected segments (auto-bridges over water)
- **Click & Drag (Zoning / Districts):** Paint rectangular zone or district areas
- **Left-Click (Select Mode):** Inspect/upgrade/focus/demolish a building, or drag to orbit
- **Right-Drag (Build Mode):** Orbit the 3D camera
- **Middle-Drag / `WASD` / Arrow Keys:** Pan across the 48×48 world
- **Scroll Wheel:** Zoom smoothly from aerial overview to street level

### Keyboard Shortcuts
| Key | Action |
| :--- | :--- |
| `R` | Rotate building / one-way street |
| `V` | Select / Inspect tool |
| `B` | Bulldoze / Demolish tool (50% refund) |
| `M` | Open City Management Dashboard |
| `T` | Toggle Traffic Flow overlay |
| `G` | Toggle construction grid |
| `Space` | Pause / Resume simulation |
| `1` / `2` / `3` | Simulation speed `1x` / `2x` / `4x` |
| `C` | Reset camera |
| `Ctrl+S` | Save current city |
| `Esc` | Cancel tool / Close modal / Open menu |

---

## Technology Stack

- **React 19** + **TypeScript 5.9**
- **Vite 8**
- **Three.js 0.187** + **React Three Fiber 9** + **@react-three/drei 10**
- **Lucide React** icons
- **Web Audio API** (procedural SFX, city ambience, and weather-reactive rain)
- **LocalStorage** (multi-slot versioned saves with v1 migration)

---

## Getting Started

```bash
git clone https://github.com/csrohithraj/metropolis-tycoon-3d.git
cd metropolis-tycoon-3d
npm install
npm run dev
```

### Type Check & Production Build
```bash
npm run typecheck
npm run build
npm run preview
```

---

## Deployment (GitHub Pages)

Configured for automated deployment via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) with Vite `base: '/metropolis-tycoon-3d/'`.

1. Push changes to `main`.
2. In GitHub **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Wait for the **Deploy to GitHub Pages** workflow to finish, then visit:
   `https://csrohithraj.github.io/metropolis-tycoon-3d/`

---

## Project Structure

```text
src/
├── app/            # GameProvider, pure state reducer, initial state & scenario hydration
├── components/     # MainMenu, NewGameModal, TopHud, BuildPalette, BuildingInspector,
│                   # ManagementDashboard, TutorialOverlay, Settings, Help, Pause, Credits
├── data/           # Constants, 54-item building catalog, maps, stages, missions, research, scenarios
├── game3d/         # CityScene, Terrain, SkyAndLighting, RoadMesh, BuildingMesh,
│                   # CityObjects, TrafficAndCitizens, PlacementPreview, GridOverlay, CameraRig, textures
├── storage/        # Multi-slot v2 localStorage save manager with v1→v2 auto-migration
├── styles/         # Glassmorphic dark-slate responsive UI stylesheet
├── systems/        # Terrain heightfield, grid/drag, road graph & BFS, economy, utilities,
│                   # zoning/growth, districts, population/demand, progression, weather, audio
├── types/          # Shared TypeScript interfaces
├── App.tsx
└── main.tsx
```

---

## License

Free to play, learn from, and modify. Built with open-source tools.
