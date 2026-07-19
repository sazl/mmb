// Core engine configuration and stable constants for The Conveyor Front.
// Balance/content values live in data modules (military/units.js, factory/recipes.js,
// tech/techtree.js). This file holds only stable engine-level constants and theme.

export const TILE = 28; // base pixel size of one world tile at zoom 1.0

export const SIM = {
  TICK_HZ: 20, // simulation ticks per second (fixed timestep)
  get DT() { return 1 / this.TICK_HZ; }, // seconds per tick
  MAX_FRAME: 0.25, // clamp huge frame gaps (tab unfocus) to avoid spiral of death
  SPEEDS: [1, 2, 3], // available fast-forward multipliers
};

// World dimensions (tiles). Left region is your buildable base; right is the battlefront.
export const WORLD = {
  W: 180,
  H: 96,
  FRONTIER_X: 116, // columns [0, FRONTIER_X) buildable; [FRONTIER_X, W) is the battle zone
  SPAWN_MARGIN: 2, // enemies spawn this many columns from the right edge
};

// Cardinal directions. Index encodes rotation (0=N,1=E,2=S,3=W).
export const DIR = {
  N: 0, E: 1, S: 2, W: 3,
  DX: [0, 1, 0, -1],
  DY: [-1, 0, 1, 0],
  OPP: [2, 3, 0, 1],
  CW: [1, 2, 3, 0],
  CCW: [3, 0, 1, 2],
  NAME: ['N', 'E', 'S', 'W'],
};

// Terrain tile classes.
export const TERRAIN = {
  PLAINS: 0,
  ROCK: 1,   // impassable / unbuildable obstacle
  WATER: 2,  // needed for boilers; unbuildable except pumps
  ASH: 3,    // scorched battlefield ground (right side)
  RIFT: 4,   // enemy spawn substrate
};

// Raw resource patch types embedded in terrain.
export const ORE = {
  NONE: 0,
  FERRON: 1,   // iron analogue -> plates, structure
  CUPRUM: 2,   // copper analogue -> wiring, circuits
  CARBON: 3,   // coal analogue -> fuel, plastics, power
  SILICON: 4,  // silicon/stone analogue -> chips, concrete
  AETHER: 5,   // late-game exotic -> advanced weapons/energy
};

export const ORE_INFO = {
  [ORE.FERRON]:  { key: 'ferron',  name: 'Ferron',  color: '#8a9bb0', glow: '#c4d4e8' },
  [ORE.CUPRUM]:  { key: 'cuprum',  name: 'Cuprum',  color: '#c8794a', glow: '#f2a978' },
  [ORE.CARBON]:  { key: 'carbon',  name: 'Carbon',  color: '#2f333a', glow: '#5a6470' },
  [ORE.SILICON]: { key: 'silicon', name: 'Silicon', color: '#b9a86a', glow: '#e6d79a' },
  [ORE.AETHER]:  { key: 'aether',  name: 'Aether',  color: '#7d5cff', glow: '#c4b0ff' },
};

// Rendering layers drawn back-to-front.
export const LAYER = {
  TERRAIN: 0,
  ORE: 1,
  BELTS: 2,
  BUILDINGS: 3,
  ITEMS: 4,
  UNITS: 5,
  PROJECTILES: 6,
  EFFECTS: 7,
  OVERLAY: 8,
};

// Camera limits.
export const CAMERA = {
  MIN_ZOOM: 0.35,
  MAX_ZOOM: 2.4,
  DEFAULT_ZOOM: 0.9,
  PAN_SPEED: 900, // px/sec for keyboard panning (screen space)
  ZOOM_STEP: 1.12,
};

// Visual theme — a cohesive industrial / sci-fi palette.
export const THEME = {
  bg: '#0d1017',
  bgGrid: '#161b24',
  gridLine: '#1d2430',
  terrain: {
    [TERRAIN.PLAINS]: '#1a2130',
    [TERRAIN.ROCK]: '#2a2f38',
    [TERRAIN.WATER]: '#123044',
    [TERRAIN.ASH]: '#241b1b',
    [TERRAIN.RIFT]: '#2a1030',
  },
  friendly: '#39c6ff',
  friendlyDark: '#1a6a99',
  enemy: '#ff5a4d',
  enemyDark: '#a02a24',
  neutral: '#c9d4e0',
  accent: '#ffd166',
  accent2: '#8affc1',
  danger: '#ff5a4d',
  power: '#ffd166',
  research: '#8affc1',
  frontier: '#ff9838',
  text: '#e8eef6',
  textDim: '#8b98ab',
  panel: '#121722',
  panelBorder: '#26303f',
  belt: '#3a4453',
  beltArrow: '#5f6d80',
};

// Player-facing global economy defaults (starting values). Deeper balance in data modules.
export const START = {
  CREDITS: 120,   // "supplies" — Mechabellum-style spendable currency
  CORE_HP: 1000,  // base core health; game over at 0
  RESEARCH: 0,
};

export const SAVE_KEY = 'conveyor-front-save-v1';
export const SAVE_VERSION = 1;
