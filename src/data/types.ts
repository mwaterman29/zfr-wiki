// Shapes emitted by tools/wiki/extract.ts. Kept in sync with that file.

export interface MutationStat {
  str?: number;
  con?: number;
  dex?: number;
}
export interface Mutation {
  key: string;
  name: string;
  slot: string;
  stats: MutationStat;
  tier: number;
  bit: number;
  icon: string;
  sources: { cropKey: string; cropName: string; level: number | null }[];
  unlockLevel: number | null;
}
export interface MutationsFile {
  slots: string[];
  chancePerPlot: number;
  /** Fight-time multiplier on every mutation's stat bonus while a Mutant Monolith is placed. */
  mutantMonolithStatMult: number;
  list: Mutation[];
}

export interface Crop {
  key: string;
  name: string;
  level: number;
  cost: number;
  sell: number;
  xp: number;
  growMs: number;
  seasonal: boolean;
  icon: string;
  stage1: string;
  stage2: string;
  mutation: { key: string; name: string; slot: string; stats: MutationStat; tier: number } | null;
  netGoldPerCycle: number;
  netGoldPerCycleMonolith: number;
}

export interface ScaledStat {
  level: number;
  str: number;
  con: number;
  dex: number;
  dps: number;
  hp: number;
}
export interface VetRow {
  rank: number;
  name: string;
  /** Ranks above Master open for an account once it clears this Endless tier. */
  endlessTier: number | null;
  mult: number;
  str: number;
  con: number;
  dex: number;
  dps: number;
  hp: number;
}
export interface ZombieAbility {
  tier: number;
  key: string | null;
  label: string | null;
  effect: string | null;
  /** Farm Life Force total at which this slot starts working (slot n = level n). */
  lifeForceNeed: number;
  available: boolean;
}
export interface Zombie {
  key: string;
  name: string;
  group: string;
  className: string;
  classColor: string | null;
  level: number;
  cost: number;
  brainsNeeded: boolean;
  xp: number;
  growMs: number;
  category: string;
  str: number;
  con: number;
  dex: number;
  focus: number;
  tier: number;
  /** Tier used for lifeless-harvest odds (1 Green .. 5 Obsidian and specials). */
  harvestTier: number;
  mutationMask: number;
  rewardOnly: boolean;
  marketHidden: boolean;
  /** Boost key of the quest ticket that lists this zombie in the Market. */
  ticket: string | null;
  noInstaGrow: boolean;
  specialSprite: string | null;
  portrait: string;
  dps: number;
  hp: number;
  abilityTiers: number;
  isDecayer: boolean;
  mutatableSlots: string[];
  acquisition: string[];
  /** Garden zombies only: per-planting chance to fertilize. null = never fertilizes. */
  fertilizeChance: number | null;
  scaling: ScaledStat[];
  veterancy: VetRow[];
  abilities: ZombieAbility[];
  /** True when this zombie carries its own ability ladder instead of its group's. */
  hasOwnLadder: boolean;
  /** The raid this zombie drops from. `elite` = paid by an elite (Brain Ticket) fight
   *  in place of that raid's ordinary prize. */
  dropRaid: { raidId: number; name: string; elite: boolean; share: number } | null;
}

export interface Ability {
  key: string;
  label: string;
  effect: string;
  desc: string | null;
  icon: string | null;
  kind: string | null;
  poolTier: number | null;
  groups: { group: string; tier: number }[];
  activated: Record<string, unknown> | null;
  combat: Record<string, number> | null;
}
export interface AbilitiesFile {
  list: Ability[];
  /** Life Force total each ability slot (1..4) needs. */
  slotLifeForce: number[];
}

export interface Placeable {
  key: string;
  name: string;
  category: string;
  theme: string | null;
  themeLabel: string | null;
  seasonal: boolean;
  available: boolean;
  /** Boss statues: which invasion grants it. Epic statues: not obtainable yet. */
  statue: { raidId: number | null; golden: boolean; obtainable: boolean } | null;
  cost: number;
  brainsNeeded: boolean;
  level: number;
  xp: number;
  authoredXp: number;
  tileW: number;
  tileH: number;
  lifeForce: number;
  lifeForceSource: string | null;
  sprite: string;
  growingSprite: string | null;
  armyMax: number;
  storageSlots: number;
  zombieSlots: number;
  growMs: number;
  harvestValue: number;
  sellValue: number;
  effect: string | null;
  variantOf: string | null;
}

export interface Boost {
  key: string;
  name: string;
  cost: number;
  brainsNeeded: boolean;
  level: number;
  effect: string;
  amount: number;
  perPurchase: number;
  giftZombieKey: string | null;
  usableOnFarm: boolean;
  info: string;
  flavorText: string;
  icon: string;
  raidBundleQty: number;
}

export interface QuestReq {
  text: string;
  count: number;
  object: string | null;
  event: string;
  sprite: string | null;
}
export interface Quest {
  id: string;
  title: string;
  levelRequired: number;
  prerequisiteQuest: number;
  requirements: QuestReq[];
  rewardType: number;
  rewardValue: number;
  rewardItem: string | null;
  rewardItemKey: string | null;
  rewardBrains: number | null;
  rewardItems: { name: string; icon: string | null; boostKey: string | null }[];
  /** What completing it opens, as the game words it. */
  rewardUnlock: string | null;
  tutorialQuest: boolean;
  epicEvent: boolean;
  seasonal: boolean;
  reachable: boolean;
}
export interface QuestsFile {
  core: Quest[];
  reforged: Quest[];
}

export interface Enemy {
  key: string;
  name: string;
  firstRaid: string | null;
  firstRaidUnlock: number;
  icon: string;
  str: number;
  con: number;
  dex: number;
  hp: number;
  meleeDps: number;
  attacks: { name: string; frequency: number; meta: Record<string, unknown> | null }[];
  bossActions: { name: string; frequency: number; damage: unknown; sprite: string | null; hp: number | null; castTime: number | null; cooldownTime: number | null }[];
  standardGoldLoot: boolean;
  standardBossLoot: boolean;
  usedIn: string[];
}

export interface Attack {
  name: string;
  animID: number;
  sfxID: string;
  damageTiming: number | null;
  damageMultiplier: number | null;
  knockBack: boolean;
  stun: boolean;
  stunTimer: number | null;
  speedMultiplier: number | null;
}

export interface LootItem {
  name: string;
  kind: string;
  goldValue: number;
  brainValue: number;
  sellValue: number;
  placeKey: string | null;
  unique: boolean;
  boostKey: string | null;
  boostQty: number | null;
  /** Rolled on its own at this chance every win, on top of the normal drop (banners). */
  extraRate: number | null;
}
export interface LootTier {
  tier: number;
  items: LootItem[];
}
export interface RaidWaveMinion {
  key: string;
  name: string;
  count: number;
  hpEach: number | null;
  dpsEach: number | null;
}
export interface RaidStage {
  index: number;
  wave: number;
  bossKey: string | null;
  randomBoss: boolean;
  population: number;
  minions: RaidWaveMinion[];
  totalEnemyHp: number;
  totalEnemyMeleeDps: number;
}
export interface RaidEvDice {
  dice: number;
  usable: boolean;
  tierProbs: number[];
  /** Per-tier payout after banners leave the pick and empty tiers carry down. */
  tierShares: number[];
  alwaysGoldEV: number;
  voucherRefundEV: number;
  decorSellEV: number;
  lootBrainsEV: number;
  rareRateNormal: number;
  rareRateElite: number;
  rareExpectedWinsNormal: number | null;
  rareExpectedWinsElite: number | null;
}
/** A rare prize, and every zombie a hit on it can hand over (the prize itself first). */
export interface RarePrize {
  key: string;
  name: string;
  options: { key: string; name: string; share: number }[];
}
export interface RaidHour {
  night: number;
  elite: boolean;
  label: string;
  /** The difficulty step the fight is scaled at: the hour, or two further on a ticket run. */
  stage: number;
  hpMult: number;
  damageMult: number;
  timeLimitMs: number;
  goldShare: number;
  winGold: number;
  bonusGoldDrop: boolean;
  brainChance: number;
  /** Chance of the ordinary prize (or its alternate). */
  rareChance: number;
  /** Ticket hours only: chance of the promoted prize, rolled first. */
  promotedChance: number | null;
}
export interface Raid {
  id: number;
  name: string;
  bossName: string;
  bossPortrait: string;
  enemyIcon: string;
  unlockLevel: number;
  /** No-stakes practice mode: pays nothing, loses nothing, no cooldown. */
  practice: boolean;
  timeLimitMs: number;
  /** Dual invasions: what each of the ten rungs adds. */
  tierLadder: string[] | null;
  /** Story invasions carve on a win count; an event invasion (Halloween) on the first win
   *  of an hour instead. Either way the statue then rolls at its rate on later wins. */
  statue: {
    stoneKey: string;
    goldenKey: string;
    stoneWins: number | null;
    goldenWins: number | null;
    stoneHour: number | null;
    goldenHour: number | null;
    stoneRate: number;
    goldenRate: number;
  } | null;
  /** Halloween's hour chain, ordinary hours then Brain Ticket hours. Null elsewhere. */
  hours: RaidHour[] | null;
  hourRules: {
    maxHour: number;
    eliteOffset: number;
    continueWindowMs: number;
    doOrDieMs: number;
    /** Enemy attack-speed and per-blow damage multipliers in the overtime. */
    doOrDieHaste: number;
    doOrDieDamage: number;
    rewardScale: number;
    slam: { windupMs: number; mult: number };
  } | null;
  recommendedLevel: number;
  eliteRecommendedLevel: number;
  /** First-clear XP. */
  xp: number;
  /** XP every later win pays (elite: a Brain Ticket win). */
  repeatXp: number;
  eliteRepeatXp: number;
  goldReward: number;
  bonusGold: number;
  winGoldFull: number;
  seasonal: boolean;
  playable: boolean;
  stageCount: number;
  firstClearBrains: number;
  minArmyProgression: number[];
  cooldownMs: number;
  voucherCost: number;
  eliteCost: number;
  hasVoucherInLoot: boolean;
  lootTiers: LootTier[];
  /** Multipliers this raid applies to its enemies' base stats at fight time. */
  statProfile: { hp: number; bossHp: number; damage: number } | null;
  stages: RaidStage[];
  /** The prize an ordinary win rolls for. */
  rare: RarePrize | null;
  /** The promoted prize an elite (Brain Ticket) fight pays instead, when this raid has
   *  one. Null means an elite fight pays the same zombie as an ordinary win. */
  rareElite: RarePrize | null;
  ev: {
    byDice: RaidEvDice[];
    maxUsefulDice: number;
    brainsNormal: number;
    brainsElite: number;
    brainDropChanceNormal: number;
  };
}

export interface TokenCrop {
  key: string;
  name: string;
  growMs: number;
  sell: number;
  /** Per-harvest token chance when this is NOT the running boss's favourite. */
  chance: number;
  favoriteChance: number;
  perPlotDay: number;
  favoritePerPlotDay: number;
}
export interface EpicBossesFile {
  list: EpicBoss[];
  tokens: {
    ceiling: number;
    favoriteCeiling: number;
    favoriteBonus: number;
    fightBrainCost: number;
    crops: TokenCrop[];
  };
}

export interface EpicBoss {
  id: string;
  name: string;
  costBrains: number;
  unlockLevel: number | null;
  durationMs: number;
  encounterMs: number;
  fightMs: number;
  maxLevel: number;
  baseHp: number;
  unitStats: { str: number; con: number; dex: number };
  /** The boss's attack table. Every boss ships exactly one at frequency 100 today. */
  attacks: { name: string; frequency: number; damageTiming: number | null }[];
  /** Milliseconds between swings — ATTACK_INTERVAL_SEC.enemy / dex. */
  swingMs: number;
  /** Compounding damage growth per rung (0.05 = +5% each). */
  damageRungStep: number;
  /** Per rung: the pool you chip down, and what the boss deals while you do it.
   *  `maxAttemptDamage` is the most it can deal in one full-length attempt. */
  hpCurve: { level: number; hp: number; damagePerHit: number; dps: number; maxAttemptDamage: number }[];
  questZombies: { questIds: string[]; key: string; name: string; dps: number | null; hp: number | null; className: string | null }[];
  loot: { level: number; name: string; sprite: string | null; unique: boolean; tile: string | null }[];
  favoriteCrop: { key: string; name: string; chance: number; baseChance: number } | null;
  portrait: string;
  questIcon: string;
  lootIcon: string;
  fightBrainCost: number;
}

export interface UpgradesFile {
  mapSize: {
    name: string;
    size: number;
    level: number;
    gold: number;
    brains: number;
    info: string;
    icon: string | null;
    /** Needs this Endless tier cleared on the account. */
    endlessTier: number | null;
    /** Needs this quest completed. */
    quest: { id: string; title: string } | null;
  }[];
  climate: { name: string; level: number; gold: number; terrain: string; icon: string | null }[];
}

export interface EconomyFile {
  xpThresholds: { level: number; cumulativeXp: number; delta: number }[];
  maxLevel: number;
  sellBackRatio: number;
  brainSellGoldRate: number;
  plowCost: number;
  plowXpNormal: number;
  plowXpMonolith: number;
  harvestXpBonusMonolith: number;
  buyXpRates: {
    decorGoldPerXp: number;
    functionalGoldPerXp: number;
    brainDecorXpPerBrain: number;
    brainFunctionalXpPerBrain: number;
  };
}

export interface GiftReward {
  kind: string;
  amount: number;
  weight: number;
  /** weight ⁄ totalWeight — the odds this entry is rolled. */
  chance: number;
}
export interface SocialFile {
  gift: {
    freeDaily: number;
    goldCost: number;
    xpReward: number;
    maxFriends: number;
    maxInbox: number;
    totalWeight: number;
    rewards: GiftReward[];
    firstDaily: { kind: string; amount: number };
    /** Expected gold per opened gift, ignoring the daily brain floor. */
    evGold: number;
    /** Expected brains per opened gift, ignoring the daily brain floor. */
    evBrains: number;
    brainChance: number;
  };
}

export interface CombatFile {
  powerPerStr: number;
  hpPerCon: number;
  attackIntervalSec: { player: number; enemy: number };
  lineupDamageBands: number[];
  lineupSpeedBands: number[];
  levelScaleEndpoints: Record<string, { str: number; con: number; dex: number }>;
  levelScaleStartLevel: number;
  levelScaleEndLevel: number;
  vetRanks: string[];
  maxVetRank: number;
  legendEndlessTier: number;
  vetThresholds: number[];
  vetStatStep: number;
  alienLaserDamage: number;
  stats: { key: string; label: string; desc: string }[];
  combine: {
    potDurationMs: number;
    monolithMult: number;
    specialLevel: number;
    specialChance: number;
    maxPots: number;
    blueByGroup: Record<string, string>;
    redByGroup: Record<string, string>;
    silverByGroup: Record<string, string>;
    specialByGroup: Record<string, string>;
  };
  heal: { powerMult: number; aoeMs: number };
  cropMutationChance: number;
  maxAdjacentPlots: number;
  raid: { armyCap: number; minArmy: number; cooldownMs: number; eliteBrainLuck: number; brainPityInvasions: number; rareZombiePityWins: number };
  themes: { active: string[]; evergreen: string };
}

export interface MetaFile {
  gameCommit: string;
  gameCommitShort: string;
  gameCommitDate: string;
  repoUrl: string;
  builtAt: string;
  counts: Record<string, number>;
}

export interface PvpTier {
  tier: number;
  minPoints: number;
  /** null on the top tier: nothing above it. */
  maxPoints: number | null;
  rewards: { key: string; qty: number; name: string; icon: string | null }[];
}
export interface PvpFile {
  /** Whether friend invasions are live in production. */
  enabled: boolean;
  /** Which defense the production Worker runs: "formation" or "classic". */
  defenseMode: string | null;
  minLevel: number;
  armySize: number;
  defenseCap: number;
  dailyRewardedWins: number;
  dailyRewardedDefenses: number;
  dailyAttacksPerPair: number;
  replaysKept: number;
  /** Gap between line reinforcements arriving. */
  defenseDripMs: number;
  throwIntervalMs: number;
  wave: { maxActive: number; dripMs: number };
  tierThresholds: number[];
  tiers: PvpTier[];
  /** One job per zombie class, front to back. */
  roles: { role: string; group: string | null; stationX: number | null }[];
  tappedAbilities: { key: string; label: string }[];
}

export interface LifeForceLevel {
  level: number;
  /** Total Life Force on the farm needed to reach this level. */
  need: number;
  /** Chance one adjacent crop grows its mutation into a harvested zombie. */
  mutationChance: number;
  /** Multiplier on Garden zombies' fertilize chance. */
  fertilizeMultiplier: number;
  /** Multiplier on a fertilized crop's (already doubled) payout. */
  fertilizedCropValueMultiplier: number;
  /** Multiplier on invasion brain drop chances. */
  brainDropMultiplier: number;
  /** Ability slots that work (0..4). */
  abilitySlots: number;
}

export interface LifeForceFile {
  maxLevel: number;
  /** Fertilize boost stops growing at this level. */
  fertilizeCapLevel: number;
  levels: LifeForceLevel[];
  /** Lifeless-harvest chance per harvest tier, indexed by level (0..maxLevel). */
  harvestTiers: { tier: number; name: string; failByLevel: number[] }[];
}
