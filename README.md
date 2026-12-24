# Metropolis Tycoon 3D

Metropolis Tycoon 3D is a browser-based, single-player city-building game. Its active game scene uses editable 3D terrain, freeform spline roads, street-aligned plots, and individually placed buildings.

## Current features

- Procedurally generated worlds with five terrain layouts, configurable water and islands, and playable sizes of 96, 128, or 160 world units.
- Live terrain sculpting, including raise, lower, smooth, flatten, and level brushes, with undo and redo.
- Freeform roads ranging from local streets to avenues, boulevards, and highways, with lane-count controls, one-way streets, curve controls, snapping, and bridge-capable segments.
- One-way highway on-ramps and off-ramps that connect to existing highway segments and participate in the shared road graph.
- Water crossings receive bridge decks and supports. The road elevation control also builds graded raised spans with piers or subsurface tunnel paths with portal frames; slope checks apply to the resulting path, and elevated/tunnel construction affects cost and upkeep. Use **View underground** to inspect tunnel routes and moving tunnel traffic without terrain or surface scenery obscuring them; tunnel colors distinguish depth bands. Construction input is paused in this inspection view; return to the surface to resume building.
- Individual, rotatable building placement with footprint validation, plus road-aligned plots and growable zoning.
- City management systems for population, demand, taxes, utilities, budgets, services, research, progression, scenarios, missions, loans, and district policies.
- Water, environmental simulation, day/night, seasons, weather effects, and animated traffic and citizens. Connected homes and workplaces drive graph-routed vehicle agents; their live road occupancy feeds congestion and flow metrics.
- Camera presets, gameplay overlays, a construction grid, management dashboard, and settings/help menus. The construction palette can be folded away for a clearer city view and restored without changing the active tool.
- Three local save slots, autosaving, and version 4 saves with migration support for older save formats.

The active freeform game and the earlier grid-based simulation modules coexist. The freeform metrics adapter translates placed buildings into the grid-shaped entities used by existing economy and population systems; freeform roads are tracked in their own connected road network.

## Controls

| Input | Action |
| --- | --- |
| Mouse wheel | Zoom |
| WASD / arrow keys | Pan the camera |
| Left drag in Select mode | Orbit the camera |
| Middle drag | Pan the camera |
| Right drag | Orbit while using construction tools; pan in Select mode |
| Road tool | Click a start point and an end point; Curve mode adds a bend-point click |
| Right-click / `Esc` while drawing | Cancel the pending road |
| Zoning tool | Click or drag across roadside plots to paint the selected zone |
| Select tool | Click a building or road to inspect it; click empty ground to clear selection |
| Red construction preview | Placement is blocked; read the nearby hint for the reason |
| Road elevation slider | At grade, raise the span up to 6 units, or lower it up to 6 units for a tunnel; steep paths are rejected |
| `R` while building | Rotate by 45 degrees |
| `Q` / `E` while building | Rotate by -15 / +15 degrees |
| `V` | Select tool |
| `B` | Bulldoze tool |
| `G` | Toggle the construction grid |
| `T` | Toggle the traffic overlay |
| `M` | Open or close city management |
| `Space` | Pause or resume |
| `1` / `2` / `3` | Set simulation speed to 1x / 2x / 4x |
| `C` | Reset the camera |
| `Ctrl+S` / `Cmd+S` | Save the current city |
| `Ctrl+Z` / `Cmd+Z`, `Ctrl+Y` / `Cmd+Y` | Undo / redo terrain edits |
| `Esc` | Cancel the current tool or close the active menu |

Some controls are context-sensitive. For example, building rotation and terrain history shortcuts apply only in their relevant modes.

The in-game **How to Play** panel explains the camera gestures, road drawing sequence, zoning, placement previews, and keyboard shortcuts. Use the construction palette’s down-chevron to temporarily clear more of the city view; the Build tools button restores it.

New roads default to at-grade construction. Raised/tunnel profile data is stored with the road network inside the existing version 4 save format; older saves load with at-grade profiles.

## Technology

- React 19 and TypeScript
- Vite
- Three.js, React Three Fiber, and Drei
- Browser local storage for local save slots

Dependency versions are pinned in `package-lock.json`.

## Setup and development

Use a current Node.js release supported by the installed Vite version.

```sh
git clone https://github.com/csrohithraj/metropolis-tycoon-3d.git
cd metropolis-tycoon-3d
npm ci
npm run dev
```

The local development server is available at the URL printed by Vite.

## Checks and production builds

```sh
npm run typecheck
npm run build
npm run preview
```

Build the GitHub Pages version with:

```sh
npm run build -- --mode github-pages
```

There is currently no automated test runner or test script in the project.

## GitHub Pages

The repository includes a GitHub Actions workflow that installs dependencies, runs the type check, builds with the `github-pages` mode, and deploys the generated `dist` directory. Enable GitHub Pages with **GitHub Actions** as the source, then push to `main` or manually run the deployment workflow.

## Architecture

```text
src/
|-- app/           # Game context, reducer, initial state, and save hydration
|-- components/    # Menus, HUD, management, settings, help, and gameplay panels
|-- construction/  # Freeform roads, footprints, plot generation, and metrics adapter
|-- data/          # Building catalog, maps, missions, research, scenarios, and constants
|-- game3d/        # Three.js scene, terrain, roads, buildings, interaction, and camera
|-- storage/       # Local save slots and version migration
|-- styles/        # Global interface styles
|-- systems/       # Economy, population, utilities, zoning, districts, weather, and progression
|-- terrain/       # Heightfield generation, sculpting, and environment simulation
|-- types/         # Shared game, construction, and terrain types
|-- App.tsx
`-- main.tsx
```

`CityScene` composes the active 3D world. `GameContext` and `gameReducer` own application state and gameplay actions. The construction modules maintain freeform roads and buildings, while the systems modules calculate simulation results. `saveManager` serializes versioned city state and performs migrations.

## Known limitations and next steps

- No automated regression suite is configured; the standard type check and builds are the available project checks.
- Traffic agents currently use deterministic home-to-work routes on the road graph. Lane changing, traffic queues, signal control, and turn-priority behavior are not simulated; the visible signal masts do not control vehicles.
- Highway ramps connect to existing highways in the road graph, but dedicated interchange/merge geometry is not implemented. Raised spans are graded arches between their endpoints, not level elevated corridors.
- Tunnel routes remain connected to pathfinding and vehicle movement, and can be inspected in the underground view. The terrain is not physically excavated; inspection hides surface scenery rather than carving the terrain, and tunnel interiors, lighting, and underground junction architecture remain future work.
- Bus stops, depots, rail tracks/stations, and metro stations are catalogued, but editable transit lines, train operation, passenger assignment, and passenger-based revenue are not implemented.
- The active freeform construction scene still relies on grid-shaped entities for several simulation calculations; new systems should account for this adapter boundary.
- Add focused automated coverage for reducers, save migrations, terrain edits, and construction validation, then establish repeatable browser smoke tests.
- Profile representative large worlds on integrated graphics before making further rendering optimizations.

## License

See the repository for license information.
