export type DiscoveryCategory = "Landmark" | "Natural" | "Ruin" | "Wreck" | "Secret";

export type Discovery = {
  id: string;
  name: string;
  category: DiscoveryCategory;
  x: number;
  z: number;
  /** Extra height above the terrain, for things placed on structures. */
  yOffset?: number;
  radius: number;
  lore: string;
  hint?: string;
  /** How the player is expected to reach it. Used for journal hints. */
  access?: "walk" | "swim" | "boat" | "dive";
  /** Discoveries that are only revealed by solving something. */
  secretOf?: "stones" | "beacon";
};

export const DISCOVERIES: Discovery[] = [
  {
    id: "landing",
    name: "The Landing",
    category: "Landmark",
    x: -6,
    z: 93,
    radius: 16,
    access: "walk",
    lore: "A crescent of pale sand on the island's sheltered side, with a rotted jetty and a single pair of footprints that are not yours. Someone left in a hurry.",
    hint: "Where every journey begins.",
  },
  {
    id: "hamlet",
    name: "Kell's Hamlet",
    category: "Ruin",
    x: -58,
    z: 72,
    radius: 24,
    access: "walk",
    lore: "Five houses, three roofs, one well. The Kel family fished these waters for forty years, then rowed away in the night. Their nets are still hanging, stiff with salt.",
    hint: "Follow the beach west from the landing.",
  },
  {
    id: "lighthouse",
    name: "The Long Light",
    category: "Landmark",
    x: 118,
    z: 44,
    radius: 22,
    access: "walk",
    lore: "The island's lighthouse was built by a shipping company that never returned. Its lamp is dry, its stair is sound. From the gallery you can see the whole south coast.",
    hint: "A white tower on the eastern point.",
  },
  {
    id: "lookout",
    name: "Gannet's Perch",
    category: "Natural",
    x: 118,
    z: 30,
    radius: 14,
    access: "walk",
    lore: "A wind-scoured ledge above the eastern cliffs. The gannets nest below in their hundreds, and the updraught smells of kelp and cold stone.",
    hint: "Climb above the lighthouse.",
  },
  {
    id: "summit",
    name: "Mount Verity",
    category: "Natural",
    x: -48,
    z: -30,
    radius: 26,
    access: "walk",
    lore: "The island's heart: 60 metres of wind-bent grass, black rock and cloud. On a clear day the whole world is a blue disc with one small green handprint on it.",
    hint: "The high mass at the centre of the island.",
  },
  {
    id: "stones",
    name: "The Singing Stones",
    category: "Ruin",
    x: 26,
    z: -30,
    radius: 20,
    access: "walk",
    lore: "Four monoliths in a ring of flattened grass. Each one hums at a different pitch when struck, and the notes feel older than the trees around them.",
    hint: "A clearing north of the centre, below the mountain.",
  },
  {
    id: "cave",
    name: "The Hollow Vein",
    category: "Natural",
    x: 20,
    z: -33,
    radius: 10,
    access: "walk",
    lore: "A crack in the mountain that widens into a dry chamber. Somebody lived in here: a bed of ferns, a stone lamp, and drawings of the sea on the wall.",
    hint: "A dark slot cut into the mountain's northern flank.",
  },
  {
    id: "lagoon",
    name: "Emerald Lagoon",
    category: "Natural",
    x: -86,
    z: 6,
    radius: 24,
    access: "walk",
    lore: "A green lake held above the sea in a fold of the western hills. Fresh water, improbably, and warm. Something in it moves when you do not look directly at it.",
    hint: "A green bowl in the western hills.",
  },
  {
    id: "hermit",
    name: "The Hermit's Camp",
    category: "Landmark",
    x: -116,
    z: -66,
    radius: 18,
    access: "walk",
    lore: "A canvas tent, a fire ring, and notebooks full of tide tables. The hermit wrote about the Singing Stones: 'Strike the deep ones first, and answer with the shallow.'",
    hint: "A tent on the quiet western shore.",
  },
  {
    id: "wreck-south",
    name: "The Cormorant",
    category: "Wreck",
    x: 22,
    z: 132,
    radius: 16,
    access: "swim",
    lore: "A fishing boat, rolled onto its side in the shallows. Her name is still legible under the weed. The hold is empty except for a brass compass and a great deal of sand.",
    hint: "A dark shape in the bay east of the landing.",
  },
  {
    id: "wreck-north",
    name: "The Pale Hulk",
    category: "Wreck",
    x: 20,
    z: -150,
    radius: 20,
    access: "boat",
    lore: "A three-masted ship broken on the northern reef, picked clean by a century of storms. At low tide its ribs stand out of the water like the fingers of a hand.",
    hint: "Wreckage off the north shore.",
  },
  {
    id: "temple",
    name: "The Drowned Court",
    category: "Ruin",
    x: 120,
    z: -118,
    radius: 24,
    access: "dive",
    lore: "Columns, a drowned mosaic, and a stone seat that looks very much like a throne. Whoever built this did so when the sea was lower, and did not leave.",
    hint: "A ring of columns under the water, north-east of the island.",
  },
  {
    id: "bluehole",
    name: "The Blue Hole",
    category: "Natural",
    x: -84,
    z: -186,
    radius: 26,
    access: "dive",
    lore: "A perfect shaft in the sea floor going down into blue-black water. Cold rushes up from it. There is a ledge twenty metres down, and something left on it.",
    hint: "A darker disc in the open sea, south-west.",
  },
  {
    id: "grotto",
    name: "The Sea Grotto",
    category: "Secret",
    x: -150,
    z: 50,
    radius: 18,
    access: "swim",
    lore: "A stone cathedral half submerged off the western shore. Air is trapped in its roof, and the light coming up through the water paints the walls in moving gold.",
    hint: "Blue light under an arch, off the western coast.",
  },
  {
    id: "gull-rock",
    name: "Gull Rock",
    category: "Natural",
    x: 176,
    z: 146,
    radius: 18,
    access: "boat",
    lore: "A wind-scoured islet south-east of the island, white with guano and loud with birds. Someone stacked stones here, and left an offering bowl.",
    hint: "A lone islet off the south-east coast.",
  },
  {
    id: "needles",
    name: "The Needles",
    category: "Natural",
    x: -178,
    z: -74,
    radius: 18,
    access: "boat",
    lore: "Two basalt spires standing out of the sea, joined by a natural bridge of rock. The channel between them is deep and unnervingly clear.",
    hint: "Two dark spires off the north-west.",
  },
  {
    id: "north-watch",
    name: "North Watch",
    category: "Secret",
    x: 34,
    z: -206,
    radius: 18,
    access: "boat",
    lore: "The northern islet is barely a hundred paces across, but a watchtower base was built on it. From up here the whole island looks like a sleeping animal.",
    hint: "A tiny island far to the north.",
  },
  {
    id: "vault",
    name: "The Stone Vault",
    category: "Secret",
    x: 26,
    z: -37,
    radius: 9,
    access: "walk",
    secretOf: "stones",
    lore: "The singing stones opened a stair beneath the ring. The vault holds a stone table, a bronze bell, and the careful records of people who watched the sea for a very long time.",
    hint: "Beneath the ring of stones.",
  },
  {
    id: "keepers-cache",
    name: "The Keeper's Cache",
    category: "Secret",
    x: 118,
    z: 39,
    radius: 9,
    access: "walk",
    secretOf: "beacon",
    lore: "With the light burning again, a panel in the lighthouse floor slid aside. Inside: a keeper's log, a silver whistle, and a bottle of forty-year-old rum.",
    hint: "Where the light burns.",
  },
];

export type Collectible = {
  id: string;
  name: string;
  kind: "relic" | "oil";
  x: number;
  z: number;
  yOffset: number;
  hint: string;
  lore: string;
};

export const COLLECTIBLES: Collectible[] = [
  {
    id: "oil-hamlet",
    name: "Whale-oil flask",
    kind: "oil",
    x: -58,
    z: 66,
    yOffset: 1,
    hint: "Among the houses of the hamlet.",
    lore: "A stoppered flask of lamp oil, thick and amber. Still good, after all these years.",
  },
  {
    id: "oil-hermit",
    name: "Hermit's oil tin",
    kind: "oil",
    x: -113,
    z: -63,
    yOffset: 1,
    hint: "At the hermit's camp.",
    lore: "A dented tin with three fingers of oil left. The hermit kept it for the light.",
  },
  {
    id: "oil-lookout",
    name: "Lookout's lantern oil",
    kind: "oil",
    x: 120,
    z: 27,
    yOffset: 1,
    hint: "On the eastern lookout ledge.",
    lore: "A clay jar, sealed with wax, wedged into the rocks where a lookout once kept watch.",
  },
  {
    id: "relic-cave",
    name: "The Cave Tablet",
    kind: "relic",
    x: 20,
    z: -33,
    yOffset: 2.2,
    hint: "Deep in the mountain cave.",
    lore: "A palm-sized tablet of green stone, scratched with a map of the island. The coastline is wrong by twenty metres.",
  },
  {
    id: "relic-summit",
    name: "The Summit Cairn Stone",
    kind: "relic",
    x: -48,
    z: -30,
    yOffset: 1.6,
    hint: "At the summit of Mount Verity.",
    lore: "The topmost stone of the summit cairn. Warm to the touch, even in the wind.",
  },
  {
    id: "relic-lagoon",
    name: "The Lagoon Pearl",
    kind: "relic",
    x: -83,
    z: 3,
    yOffset: 0.6,
    hint: "In the green lagoon.",
    lore: "A freshwater pearl the size of a thumbnail, gone faintly gold. It came from no oyster on this island.",
  },
  {
    id: "relic-wreck",
    name: "The Cormorant's Compass",
    kind: "relic",
    x: 22,
    z: 132,
    yOffset: 0.3,
    hint: "In the wreck in the south bay.",
    lore: "A brass compass with a needle that points not north, but towards the deep water.",
  },
  {
    id: "relic-temple",
    name: "The Drowned Crown",
    kind: "relic",
    x: 120,
    z: -118,
    yOffset: 1.4,
    hint: "At the drowned court.",
    lore: "A circlet of black coral and hammered silver, much too heavy to have been worn by a living person for long.",
  },
  {
    id: "relic-grotto",
    name: "The Grotto Bell",
    kind: "relic",
    x: -150,
    z: 50,
    yOffset: 6.2,
    hint: "Inside the sea grotto.",
    lore: "A hand-bell of verdigrised bronze. It has no clapper, but it rings when the swell lifts.",
  },
  {
    id: "relic-bluehole",
    name: "The Deep Ledge Idol",
    kind: "relic",
    x: -84,
    z: -186,
    yOffset: 15.6,
    hint: "On the ledge in the blue hole.",
    lore: "A small figure of a swimmer, carved from pale stone, found on a ledge far below the light.",
  },
  {
    id: "relic-north-watch",
    name: "The Watchtower Seal",
    kind: "relic",
    x: 34,
    z: -206,
    yOffset: 1.2,
    hint: "On the northern islet.",
    lore: "A lead seal stamped with a lighthouse and a date two hundred years before the Long Light was built.",
  },
  {
    id: "relic-vault",
    name: "The Bronze Bell",
    kind: "relic",
    x: 26,
    z: -40,
    yOffset: 0.8,
    hint: "In the vault beneath the stones.",
    lore: "A small bronze bell, green with age but perfectly tuned. It answers the singing stones.",
  },
];

export const RELIC_COUNT = COLLECTIBLES.filter((c) => c.kind === "relic").length;
export const OIL_COUNT = COLLECTIBLES.filter((c) => c.kind === "oil").length;

/** Correct order for striking the Singing Stones (1-indexed glyphs). */
export const STONE_ORDER = [3, 1, 4, 2];

export const STONE_POSITIONS: { x: number; z: number; glyph: number }[] = [
  { x: 14, z: -24, glyph: 1 },
  { x: 38, z: -24, glyph: 2 },
  { x: 38, z: -36, glyph: 3 },
  { x: 14, z: -36, glyph: 4 },
];

export const RANKS = [
  { points: 0, name: "Castaway" },
  { points: 3, name: "Wayfarer" },
  { points: 6, name: "Pathfinder" },
  { points: 10, name: "Cartographer" },
  { points: 15, name: "Keeper of Drift" },
];

export function rankFor(points: number): string {
  let rank = RANKS[0].name;
  for (const r of RANKS) if (points >= r.points) rank = r.name;
  return rank;
}

export function totalPoints(discoveries: string[], relics: string[]): number {
  let points = discoveries.length;
  points += relics.filter((id) => COLLECTIBLES.find((c) => c.id === id && c.kind === "relic")).length;
  if (discoveries.includes("vault")) points += 1;
  if (discoveries.includes("keepers-cache")) points += 1;
  return points;
}
