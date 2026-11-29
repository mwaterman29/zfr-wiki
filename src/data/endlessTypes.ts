// Shape of src/data/generated/endless.json (tools/wiki/endless.ts writes it).

export interface EndlessLootRow {
  /** Boost key, or null for the location's decoration roll. */
  key: string | null;
  name: string;
  quantity: number;
  chance: number;
}

export interface EndlessReward {
  kind: "boost" | "item" | "zombie" | "brains" | "perk";
  name: string;
  key: string | null;
  quantity: number;
}

export interface EndlessMechanic {
  key: string;
  label: string;
  /** Cooldown on floor 1 / floor 2, or null when it does not run on that floor. */
  cooldownMs: [number | null, number | null];
}

export interface EndlessLocationInfo {
  id: string;
  name: string;
  /** The story invasion it stands in for (rare zombies, enemy art). */
  raidId: number;
  /** The location's own invasion boss, perched on floor 2. Null at Alien Landing. */
  perchedBoss: string | null;
  /** Seconds between the perched boss's throws. */
  throwIntervalS: number | null;
  walkIns: string[];
  /** Walk-ins from this tier on (Alien Landing's saucer starts later). */
  walkInsFromTier: number;
  mechanics: EndlessMechanic[];
  /** Ordinary enemies this location fields, with the first tier each can appear at. */
  enemies: { key: string; fromTier: number }[];
  /** Floor enemy strength on top of the ramp, when not 1. */
  strength: { hp: number; damage: number } | null;
  rareRate: number;
  rareZombies: { key: string; name: string; share: number }[];
  decorations: string[];
  /** Modifiers this location is never offered. */
  excludedModifiers: string[];
}

export interface EndlessTierRow {
  tier: number;
  damageScale: number;
  healthScale: number;
  /** A line enemy of average shape on this tier's floors, at the Farm with no modifier. */
  lineHp: number;
  lineDps: number;
  walkInsFloor1: number;
  walkInsFloor2: number;
  alienWalkIns: boolean;
  /** Alien Landing's beamed reinforcement this tier. */
  alienReinforcement: string | null;
  stunResist: number;
  groundhog: { hp: number; hit: number; dps: number; slam: number | null; launch: number | null };
  /** Depth gold this tier's floors and boss add, and the run total through its boss. */
  gold: number;
  goldThrough: number;
  zwampChance: number;
  milestones: EndlessReward[];
}

export interface EndlessData {
  nightmareLive: boolean;
  unlockLevel: number;
  entryCostBrains: number;
  armyCap: number;
  fightsPerTier: number;
  firstLocation: string;
  startTiers: { level: number; tier: number }[];
  /** Do or Die: enemy attack speed and damage multipliers once the clock runs out. */
  doOrDie: { haste: number; damage: number };
  floors: { floor: number; label: string; clockMs: number; alienClockMs: number | null; doOrDieMs: number; enemies: number | null }[];
  modifiers: { id: string; name: string; description: string }[];
  locations: EndlessLocationInfo[];
  boons: { name: string; text: string }[];
  curses: { name: string; text: string }[];
  loanedSpecials: { key: string; name: string }[];
  draftRerolls: number;
  maxDeployReduction: number;
  maxOpeningDeploy: number;
  headlessCurseMin: number;
  stunResistPerTier: number;
  groundhog: {
    id: string;
    name: string;
    slamFromTier: number;
    launchFromTier: number;
    launchTargets: number;
    launchCooldownMs: number;
    tapReduce: number;
    hpT1: number;
    hpT7: number;
    lateDamagePerTier: number;
    lateHealthPerTier: number;
  };
  tiers: EndlessTierRow[];
  floorGold: number;
  bossGold: number;
  brainChance: number;
  ordinaryPrizeShare: number;
  zwamp: { key: string; odds: { tier: number; chance: number }[]; pityTier: number; sureTier: number; expectedThroughSure: number };
  bossLoot: { tier: number; rows: EndlessLootRow[] }[];
  /** Boss rolls stop changing from this tier. */
  bossLootCapTier: number;
  floorLoot: { fromTier: number; toTier: number | null; rows: EndlessLootRow[] }[];
  perks: { cryptTier: number; cryptSlots: number; shedTier: number; shedSlots: number; expansionTier: number; expansionSize: number; veterancyTier: number };
  nightmare: { unlockLevel: number; entryCostBrains: number } | null;
}
