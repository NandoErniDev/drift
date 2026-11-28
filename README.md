# DRIFT

An open island exploration game for the browser. One handcrafted island, four offshore islets, a sea cave, a drowned temple, two boats, and a lighthouse that has been dark for a very long time.

Built with TypeScript, Three.js, React and Vite. No external art assets: terrain, ocean, sky, vegetation, structures and boats are all procedural, instanced where it matters.

**Play:** <https://drift.naerdev.ch>

---

## The island

- **The Landing** — a south-facing beach, a jetty, and the only footprints that are not yours.
- **Kell's Hamlet** — abandoned houses, a well, a fire ring and the first flask of lamp oil.
- **The Long Light** — a climbable lighthouse on the eastern point. Fill its lamp with three flasks of whale oil and the beam will burn again.
- **Gannet's Perch** — a wooden lookout above the eastern cliffs.
- **Mount Verity** — the 60 m summit, with a cairn and a view of the whole island.
- **The Singing Stones** — four monoliths around a buried vault. Strike them in the order the hermit recorded and the vault opens.
- **The Hollow Vein** — a dry cave under the mountain's northern flank, with crystals and a stone tablet.
- **Emerald Lagoon** — a green freshwater basin held above the sea in the western hills.
- **The Hermit's Camp** — a tent, notebooks and the clue for the stones.
- **The Cormorant / The Pale Hulk** — two wrecks, one in the south bay and one on the northern reef.
- **The Drowned Court** — a columned ruin under eight metres of water, north-east of the island.
- **The Blue Hole** — a deep shaft in the sea floor, with a ledge far below the light.
- **The Sea Grotto** — a half-submerged stone cathedral off the west coast, with an air pocket and a bell.
- **Gull Rock, The Needles, North Watch** — islets that can only be reached by boat.

19 places, 9 relics, 3 oil flasks, 2 environmental puzzles, and one rank that keeps rising as the journal fills.

## Controls

| Action | Key |
| --- | --- |
| Walk / swim | `W` `A` `S` `D` |
| Look | Mouse |
| Sprint | `Shift` |
| Jump / surface | `Space` |
| Dive (while swimming) | `Ctrl` |
| Interact / board boat / leave boat | `E` |
| First / third person | `V` |
| Zoom | Mouse wheel |
| Journal | `J` |
| Map | `M` |
| Pause / close panel | `Esc` |
| Boat throttle / steer | `W` `S` / `A` `D` |

Click the world once to capture the mouse. `Esc` releases it and pauses.

## How it works

- **Terrain** is an analytic height function (`src/game/world.ts`) with hand-placed massifs, ridged noise, a carved lagoon basin, a blue-hole shaft, four islets and shoreline terracing. The same function drives the mesh, collision, boat depth, the water depth texture and the chart, so nothing can disagree about where the land is.
- **Ocean** (`src/game/water.ts`) is a custom GLSL Gerstner-wave shader with five wave trains, analytic normals, Fresnel sky reflection, sun glitter, depth-aware turquoise shading, shoreline foam driven by a baked height texture, and a separate dark underside for the underwater view. The CPU samples the identical wave sum for swimming and boat buoyancy, so boats sit in the water you can see.
- **Sky** (`src/game/sky.ts`) is a shader dome with a sun disc, thin fbm cloud deck, stars at night, presets from dawn to moonlight, and a slow optional sun drift. It also generates the PMREM environment map used by PBR materials.
- **Vegetation** (`src/game/vegetation.ts`) is instanced palms, broadleaf trees, bushes, rocks and grass — roughly 4,000 instances with per-instance wind sway injected into the material shader.
- **Boats** (`src/game/boats.ts`) use lofted hull geometry. Each has distinct acceleration, drag, top speed and turn rate; buoyancy is sampled at bow, stern and both beam ends, giving pitch, roll and bob. The skiff is fast and skittish; the sloop is heavy and unlocks after three discoveries.
- **Player** (`src/game/player.ts`) walks, sprints, jumps, climbs onto the jetty and lookout, swims, dives on a breath meter, and cannot climb cliffs above a step threshold.
- **Simulation** is custom and deterministic: height sampling, wave sampling and buoyancy, no physics engine dependency. That keeps the download small and the controls predictable.
- **Rendering** uses ACES filmic tone mapping, soft shadows, Unreal bloom, a custom grade pass (contrast, saturation, vignette, grain, underwater wobble) and a near/far split ocean so the horizon costs almost nothing.
- **Save system** persists discoveries, relics, oil flasks, puzzle state, player position, current boat, time of day and settings to `localStorage` (`drift.save.v2`), autosaving on discoveries, collections, puzzle steps, every ten seconds and when leaving the page.

## Run locally

Requires Node 20+.

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # type-check + production bundle in dist/
npm run preview  # serve the production build
```

## Deploy

The app is a static Vite build and is deployed to Vercel, with `drift.naerdev.ch` as a Cloudflare-managed CNAME to `cname.vercel-dns.com` (DNS only). Vercel builds with `npm run build` and serves `dist/`.

## Notes

- The island is intentionally without objective markers: places are recorded when you reach them, and clues live in the journal.
- No audio, by design.
- Desktop-first. A mouse and keyboard are assumed; the interface is responsive but the controls are not touch-optimised.
