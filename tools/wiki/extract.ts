/**
 * ZF2R wiki extractor.
 *
 * Inputs:  the pinned game submodule at ../../game  (imports src/** constants,
 *          reads public/assets/**.json), so this can never disagree with the game.
 * Outputs: src/data/generated/*.json  (entity + derived-value snapshot)
 *          public/game-assets/all/*   (only the icons the wiki actually references)
 *
 * Run with tsx (see package.json `wiki:extract`). All numbers here are derived by
 * calling the game's own functions, not transcribed.
 */
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, basename } from "node:path";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";

// ---- Game modules (all headless-safe under tsx) ----------------------------
import { SLOTS, MUTATION_LIST } from "../../game/src/zombie/mutations";
import { CROP_MUTATIONS } from "../../game/src/zombie/cropMutations";
import { PRIZE_CROPS } from "../../game/src/cropUnlocks";
import {
  cropMutationChance,
  lifeForceLevelRows,
  harvestFailureChance,
  fertilizeMultiplier,
  brainDropLifeForceMultiplier,
  fertilizedCropValueMultiplier,
  HARVEST_TIER_NAMES,
  MAX_LIFE_FORCE_LEVEL,
  LEGACY_LIFE_FORCE_LEVEL_CAP,
  abilitySlotRequirement,
  zombieHarvestTier,
} from "../../game/src/lifeForce";
import { classTierRank, CLASS_COLOR } from "../../game/src/zombie/taxonomy";
import {
  GROUP_ABILITIES,
  SPECIAL_ABILITIES,
  unitAbilityAt,
  ABILITY_POOL,
  ABILITY_TIER,
  VET_RANKS,
  VET_THRESHOLDS,
  VET_STAT_STEP,
  MAX_VET_RANK,
  veterancyMultiplier,
  STATS,
} from "../../game/src/zombie/traits";
import { ABILITY_KIND, ACTIVATED_ABILITY, ABILITY_COMBAT } from "../../game/src/zombie/abilities";
import {
  COMBINE_SPECIAL_LEVEL,
  COMBINE_SPECIAL_CHANCE,
  COMBINE_SPECIAL_BY_GROUP,
  COMBINE_SILVER_BY_GROUP,
  COMBINE_BLUE_BY_GROUP,
  COMBINE_RED_BY_GROUP,
  isCombineSpecialKey,
} from "../../game/src/zombie/combineSpecies";
import { POT_DURATION_MS, MONOLITH_MULT } from "../../game/src/zombie/ZombiePot";
import {
  POWER_PER_STR,
  HP_PER_CON,
  ATTACK_INTERVAL_SEC,
  LINEUP_DAMAGE_BANDS,
  LINEUP_SPEED_BANDS,
  LEVEL_SCALE_ENDPOINTS,
  levelScaleStat,
  deriveMaxHp,
  ALIEN_LASER_DAMAGE,
} from "../../game/src/raid/combatStats";
import {
  brainDropChance,
  firstClearBrains,
  rollBrainDropWithPity,
  nextBrainDryStreak,
  BRAIN_PITY_INVASIONS,
} from "../../game/src/raid/brainDrops";
import {
  RAID_ZOMBIE_DROPS,
  RAID_ELITE_ZOMBIE_DROPS,
  RAID_ZOMBIE_SOURCES,
  raidZombieDropRate,
  rollRaidZombieDropWithPity,
  nextRaidZombieDryWins,
  RAID_ZOMBIE_PITY_WINS,
} from "../../game/src/raid/zombieDrops";
import {
  winGold,
  minArmyFor,
  fightStage,
  RAID_COOLDOWN_MS,
  ARMY_CAP,
  MIN_ARMY,
  maxLuckTiers,
} from "../../game/src/raid/RaidCatalog";
import { raidBoostBundle } from "../../game/src/raid/lootBundles";
import { rollLootTier } from "../../game/src/raid/LootTable";
import { itemLootTable } from "../../game/src/raid/dropTable";
import { isPracticeRaid, effectiveUnlockLevel } from "../../game/src/raid/practice";
import { fightTimeLimitMs, TIER_LADDER } from "../../game/src/raid/dualInvasion";
import {
  bossStatueFor,
  eventStatueFor,
  BOSS_STATUES,
  EVENT_BOSS_STATUES,
  EVENT_STATUE_HOURS,
  EPIC_BOSS_STATUES,
  BOSS_STATUE_WINS,
  GOLDEN_STATUE_WINS,
  BOSS_STATUE_RATE,
  GOLDEN_STATUE_RATE,
} from "../../game/src/raid/bossStatues";
import {
  hasNights,
  invasionRewardScale,
  nightStage,
  nightHpMult,
  nightDamageMult,
  nightTimeLimitMs,
  nightGoldShare,
  nightZombieLuck,
  nightBrainLuck,
  nightLabel,
  doOrDieMs,
  MAX_NIGHT,
  ELITE_NIGHT_OFFSET,
  NIGHT_CONTINUE_WINDOW_MS,
} from "../../game/src/raid/halloweenNights";
import { COUNT_SLAM_WINDUP_MS, COUNT_SLAM_MULT } from "../../game/src/raid/countSlam";
import { repeatInvasionXp } from "../../game/src/raid/repeatXp";
import { DO_OR_DIE_HASTE, DO_OR_DIE_DAMAGE } from "../../game/src/raid/BattleSim";
import { extractEndless } from "./endless";
import { ENDLESS_PERK_TIER } from "../../game/src/raid/endlessPerks";
import { endlessMilestoneRewards } from "../../game/src/raid/endlessLoot";
import { ENDLESS_NIGHTMARE_LIVE } from "../../game/src/raid/endless";
import { ELITE_BRAIN_LUCK, eliteProfile } from "../../game/src/raid/eliteInvasion";
import { awardedSellValue } from "../../game/src/awardSellValue";
import { ACTIVE_THEMES, decorAvailable, themeLabel, EVERGREEN } from "../../game/src/decorThemes";
import { ECONOMY, buyXp } from "../../game/src/economy";
import { plowXp, harvestXp } from "../../game/src/farmRewards";
import { XP_THRESHOLDS } from "../../game/src/GameState";
import { MAX_ZOMBIE_POTS } from "../../game/src/placementLimit";
import { EPIC_BOSSES, EPIC_BOSS_UNLOCK_LEVELS, epicBossHp, epicBossDamage, EPIC_BOSS_DAMAGE_RUNG_STEP } from "../../game/src/epicBoss/catalog";
import { EPIC_QUEST_ZOMBIE_REWARDS } from "../../game/src/epicBoss/rewards";
import {
  EPIC_BOSS_FIGHT_BRAIN_COST,
  epicBossTokenChance,
  epicBossTokenRatePerPlotDay,
  EFFECTIVE_MAX_TOKEN_CHANCE,
  FAVORITE_CROP_TOKEN_BONUS,
} from "../../game/src/epicBoss/tokens";
import { EPIC_BOSS_FAVORITE_CROPS } from "../../game/src/epicBoss/favoriteCrops";
import {
  PVP_ARMY_SIZE,
  PVP_DEFENSE_CAP,
  PVP_MIN_LEVEL,
  PVP_DAILY_REWARDED_WINS,
  PVP_DAILY_REWARDED_DEFENSES,
  PVP_DAILY_ATTACKS_PER_PAIR,
  PVP_REPLAYS_KEPT,
  PVP_DEFENSE_DRIP_MS,
  PVP_THROW_INTERVAL_MS,
  PVP_WAVE_CADENCE,
  PVP_TIER_POINT_THRESHOLDS,
  PVP_TIER_REWARDS,
  PVP_ROLE_BY_GROUP,
  PVP_DEFENSE_ROLES,
  PVP_STATION_BY_ROLE,
} from "../../game/src/raid/pvp";
import { FREE_DAILY_GIFTS, GIFT_GOLD_COST, GIFT_XP_REWARD, MAX_FRIENDS } from "../../game/src/net/protocol";
// The gift reward roll is server-owned (the client never learns the contents until
// the gift is opened), so these come from the worker's pure-logic module.
import {
  GIFT_REWARD_TABLE,
  GIFT_REWARD_TOTAL_WEIGHT,
  FIRST_DAILY_GIFT_REWARD,
} from "../../game/server/src/logic";

// ---- Paths -----------------------------------------------------------------
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const GAME = join(ROOT, "game");
const ASSETS = join(GAME, "public/assets");
const OUT = join(ROOT, "src/data/generated");
const ASSET_OUT = join(ROOT, "public/game-assets/all");

const PLOW_COST = 10; // src/JobSystem.ts PLOW_COST (module-private const)
// src/zombie/ZombieField.ts, module-private FERTILIZE_BY_TIER. Per-combat-tier chance that a
// DEPLOYED Garden zombie fertilizes a freshly planted veggie crop. Tier 3 and 4 share
// a rate; non-Garden groups never roll at all.
// It isn't exported, so read the literal straight out of the source rather than copying it.
const FERTILIZE_BY_TIER: Record<number, number> = (() => {
  const src = readFileSync(join(GAME, "src/zombie/ZombieField.ts"), "utf8");
  const m = src.match(/const FERTILIZE_BY_TIER[^=]*=\s*\{([^}]*)\}/);
  if (!m) throw new Error("FERTILIZE_BY_TIER not found in src/zombie/ZombieField.ts");
  return Object.fromEntries([...m[1].matchAll(/(\d+)\s*:\s*([\d.]+)/g)].map(([, t, c]) => [Number(t), Number(c)]));
})();
// A placed Mutant Monolith multiplies every mutation's stat bonus in a fight. The factor is a
// literal at the call site (src/raid/RaidManager.ts), so read it from there.
const MUTANT_MONOLITH_MUTATION_MULT: number = (() => {
  const src = readFileSync(join(GAME, "src/raid/RaidManager.ts"), "utf8");
  const m = src.match(/hasMutantMonolith\(\)\s*\?\s*([\d.]+)\s*:\s*1/);
  if (!m) throw new Error("Mutant Monolith mutation multiplier not found in src/raid/RaidManager.ts");
  return Number(m[1]);
})();
const MAX_INBOX = 200; // server/src/index.ts, module-private MAX_INBOX

// ---- Small utils -----------------------------------------------------------
const readJson = (p: string): any => JSON.parse(readFileSync(join(ASSETS, p), "utf8"));
const round = (n: number, d = 0) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};
mkdirSync(OUT, { recursive: true });
function writeJson(name: string, data: unknown) {
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify(data, null, 2));
}
// Deterministic PRNG so EV builds are reproducible.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Load raw JSON ---------------------------------------------------------
// Prize crops (plants.json `prize: true`) are built but switched off in the game: the client
// drops them at load and the Worker refuses to plant them. Leave them out until they ship.
const plants = (readJson("plants.json") as any[]).filter((p) => !p.prize || PRIZE_CROPS.live);
const zombiesRaw = readJson("zombies.json") as any[];
const placeablesRaw = readJson("placeables.json") as any[];
const boosts = readJson("boosts.json") as any[];
const upgrades = readJson("upgrades.json") as any;
const questsCore = readJson("quests.json") as Record<string, any>;
const questsReforged = readJson("quests_reforged.json") as Record<string, any>;
const raidsRaw = readJson("raids/raids.json") as any[];
const enemyStats = readJson("raids/enemy_stats.json") as Record<string, any>;
const attacks = readJson("raids/attacks.json") as Record<string, any>;
const drops = readJson("raids/drops.json") as Record<string, any>;

// ---- Asset reference collection --------------------------------------------
const referenced = new Set<string>();
const ref = (f: string | null | undefined) => {
  if (f && typeof f === "string" && f.trim()) referenced.add(f.trim());
};
// Explicit src->dest copies for files whose basename collides in the flat store
// (e.g. every epic boss ships portrait.png in its own dir).
const explicitCopies = new Map<string, string>(); // destName -> absolute src path
const iconBase = (p: string | null | undefined) => {
  if (!p) return null;
  const s = String(p).trim();
  const i = s.lastIndexOf("/");
  return i >= 0 ? s.slice(i + 1) : s;
};
// Enemy keys like "PirateStageActorScallywag" -> "Pirate Scallywag".
function cleanEnemyName(key: string): string {
  return key
    .replace(/StageActor|Stage|Actor/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d+)$/, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

// DERIVED SIGNPOSTS ----------------------------------------------------------
const DPS = (str: number, dex: number) => str * POWER_PER_STR * (dex / ATTACK_INTERVAL_SEC.player);
const HP = (con: number) => Math.round(deriveMaxHp(con));
const ENEMY_DPS = (str: number) => str * POWER_PER_STR * (1 / ATTACK_INTERVAL_SEC.enemy);

// ===========================================================================
// MUTATIONS
// ===========================================================================
const cropByKey: Record<string, any> = Object.fromEntries(plants.map((p) => [p.key, p]));
// reverse map mutationKey -> crop key(s)
const mutationToCrops: Record<string, string[]> = {};
for (const [cropKey, mutKey] of Object.entries(CROP_MUTATIONS)) {
  (mutationToCrops[mutKey] ||= []).push(cropKey);
}
// Square mutation glyphs live in ui/mutation/icon_mutation_<name>.png; a couple
// of names differ from the mutation key.
const MUT_ICON_NAME: Record<string, string> = { cauli: "cauliflower", dragon: "dragonfruit" };
const mutations = MUTATION_LIST.map((m: any) => {
  const cropKeys = mutationToCrops[m.key] ?? [];
  const sources = cropKeys.map((ck) => {
    const c = cropByKey[ck];
    return { cropKey: ck, cropName: c?.name ?? ck, level: c?.level ?? null };
  });
  const minLevel = sources.length ? Math.min(...sources.map((s) => s.level ?? Infinity)) : null;
  const icon = `icon_mutation_${MUT_ICON_NAME[m.key] ?? m.key}.png`;
  ref(icon);
  return {
    key: m.key,
    name: m.name,
    slot: m.slot,
    stats: m.stats,
    tier: m.tier,
    bit: m.bit,
    icon,
    sources,
    unlockLevel: Number.isFinite(minLevel) ? minLevel : null,
  };
});
writeJson("mutations", {
  slots: SLOTS,
  mutantMonolithStatMult: MUTANT_MONOLITH_MUTATION_MULT,
  chancePerPlot: cropMutationChance(0),
  list: mutations,
});

// ===========================================================================
// LIFE FORCE  (src/lifeForce.ts: the farm-wide level that drives mutation odds,
// lifeless harvests, ability slots, fertilizing, brain drops)
// ===========================================================================
{
  const levels = [0, ...lifeForceLevelRows().map((r) => r.level)].map((level) => ({
    level,
    need: level === 0 ? 0 : lifeForceLevelRows()[level - 1].need,
    mutationChance: round(cropMutationChance(level), 4),
    fertilizeMultiplier: round(fertilizeMultiplier(level), 4),
    fertilizedCropValueMultiplier: round(fertilizedCropValueMultiplier(level), 4),
    brainDropMultiplier: round(brainDropLifeForceMultiplier(level), 4),
    abilitySlots: Math.min(4, level),
  }));
  // Lifeless chance per harvest tier (1 = Green .. 5 = Obsidian + special) at each level.
  const harvestTiers = HARVEST_TIER_NAMES.map((name, i) => ({
    tier: i + 1,
    name,
    failByLevel: levels.map((l) => round(harvestFailureChance(i + 1, l.level), 4)),
  }));
  writeJson("life-force", {
    maxLevel: MAX_LIFE_FORCE_LEVEL,
    fertilizeCapLevel: LEGACY_LIFE_FORCE_LEVEL_CAP,
    levels,
    harvestTiers,
  });
}

// ===========================================================================
// CROPS
// ===========================================================================
const crops = plants.map((p) => {
  ref(p.icon);
  ref(p.stage1);
  ref(p.stage2);
  const mutKey = (CROP_MUTATIONS as Record<string, string>)[p.key] ?? null;
  const mut = mutKey ? MUTATION_LIST.find((m: any) => m.key === mutKey) : null;
  const netGoldPerCycle = p.sell - p.cost - PLOW_COST;
  return {
    key: p.key,
    name: p.name,
    level: p.level,
    cost: p.cost,
    sell: p.sell,
    xp: p.xp,
    growMs: p.growMs,
    seasonal: !!p.seasonal,
    icon: p.icon,
    stage1: p.stage1,
    stage2: p.stage2,
    mutation: mut ? { key: mut.key, name: mut.name, slot: mut.slot, stats: mut.stats, tier: mut.tier } : null,
    netGoldPerCycle,
    netGoldPerCycleMonolith: p.sell - p.cost, // Plowing Monolith zeroes the plow cost
  };
});
writeJson("crops", crops);

// ===========================================================================
// ZOMBIES
// ===========================================================================
const GROUPS = Object.keys(LEVEL_SCALE_ENDPOINTS);
const HEADLESS = "Headless";
// Which raid drops each rare zombie. RAID_ZOMBIE_SOURCES covers BOTH prizes: the
// ordinary win's zombie and the promoted one an elite (Brain Ticket) fight pays in
// its place, so a promoted prize is credited to its raid rather than looking like a
// market buy. `elite` says which fight pays it.
// A prize can carry ALTERNATES the same hit may hand over instead (Halloween's JackoZombie or
// Zcarecrow, the Boss Zombie or one of its three colours), picked by weight
// (zombieDrops.pickRaidZombie). `share` is each option's slice of a hit.
function prizeOptions(drop: any): { key: string; name: string; share: number }[] {
  const options = [{ key: drop.key, name: drop.name, weight: drop.weight }, ...(drop.alternates ?? [])];
  const weights = options.map((o: any) => Math.max(0, o.weight ?? 1));
  const total = weights.reduce((a: number, b: number) => a + b, 0) || 1;
  return options.map((o: any, i: number) => ({ key: o.key, name: o.name, share: round(weights[i] / total, 4) }));
}
const zombieDropRaid: Record<string, { raidId: number; name: string; elite: boolean; share: number }> = {};
const raidNameById: Record<number, string> = Object.fromEntries(
  raidsRaw.map((r: any) => [Number(r.id), String(r.name)])
);
for (const [elite, table] of [[false, RAID_ZOMBIE_DROPS], [true, RAID_ELITE_ZOMBIE_DROPS]] as const) {
  for (const [id, drop] of Object.entries(table)) {
    for (const opt of prizeOptions(drop)) {
      if (zombieDropRaid[opt.key]) continue; // an ordinary-fight prize stays credited as such
      // `name` is the RAID's name: the calculator prints it as "drop from the <name> raid".
      zombieDropRaid[opt.key] = {
        raidId: Number(id),
        name: raidNameById[Number(id)] ?? String(id),
        elite,
        share: opt.share,
      };
    }
  }
}
// Every prize the game lists must be credited (RAID_ZOMBIE_SOURCES is the game's own index).
for (const src of RAID_ZOMBIE_SOURCES) {
  if (!zombieDropRaid[src.drop.key]) throw new Error(`rare prize ${src.drop.key} not credited to a raid`);
}
// Endless Mode: computed once here so zombie acquisition can credit its prizes; written below.
const endlessData = extractEndless();
const endlessZombies = new Set<string>([
  endlessData.zwamp.key,
  ...endlessData.locations.flatMap((l) => l.rareZombies.map((z) => z.key)),
  ...endlessData.tiers.flatMap((t) => t.milestones.filter((m) => m.kind === "zombie" && m.key).map((m) => m.key as string)),
]);
// Nightmare's milestone zombies (Medusa) can't be earned while Nightmare is held.
const heldNightmareZombies = new Set<string>(
  ENDLESS_NIGHTMARE_LIVE
    ? []
    : endlessData.tiers.flatMap((t) =>
        endlessMilestoneRewards("nightmare", t.tier).filter((m: any) => m.kind === "zombie" && m.key).map((m: any) => m.key as string)
      ).filter((k) => !endlessZombies.has(k))
);
// which zombies are epic quest rewards
const epicRewardZombies = new Set<string>(Object.values(EPIC_QUEST_ZOMBIE_REWARDS as Record<string, string>));

const scaledLevels = Array.from({ length: 25 }, (_, i) => i + 1);
const zombiesByKey: Record<string, any> = {};

const zombies = zombiesRaw.map((z) => {
  ref(z.specialSprite);
  // Pre-rendered portrait keyed by actor key — covers all 95 zombies, including
  // the part-assembled specials (Teddy, Diver, tier-5 promotions).
  const portraitFile = `${z.key}.png`;
  ref(portraitFile);
  const group: string = GROUPS.includes(z.group) ? z.group : "Regular";
  const isHeadless = group === HEADLESS;
  const dps = DPS(z.str, z.dex);
  const hp = HP(z.con);
  const abilityTiers = classTierRank(z.className); // how many ability tiers this class carries

  // level-scaling curve 1..25 (mutations added flat afterwards; shown unmutated here)
  const floor = (LEVEL_SCALE_ENDPOINTS as any)[group] ?? (LEVEL_SCALE_ENDPOINTS as any).Regular;
  const scaling = scaledLevels.map((lvl) => {
    const s = levelScaleStat(group, "str", z.str, lvl);
    const c = levelScaleStat(group, "con", z.con, lvl);
    const d = levelScaleStat(group, "dex", z.dex, lvl);
    return { level: lvl, str: round(s, 2), con: round(c, 2), dex: round(d, 2), dps: round(DPS(s, d)), hp: HP(c) };
  });
  const isDecayer = z.str < floor.str || z.con < floor.con || z.dex < floor.dex;

  // veterancy 0..5
  // Ranks above MAX_VET_RANK (Legend) open per account by clearing Endless tiers
  // (endlessPerks.ts), so price every rank at the full ceiling rather than a signed-out one.
  const vet = VET_THRESHOLDS.map((survivals: number, rank: number) => {
    const mult = veterancyMultiplier(survivals, VET_RANKS.length - 1);
    return {
      rank,
      name: VET_RANKS[rank],
      endlessTier: rank > MAX_VET_RANK ? ENDLESS_PERK_TIER.veterancy : null,
      mult: round(mult, 4),
      str: round(z.str * mult, 2),
      con: round(z.con * mult, 2),
      dex: round(z.dex * mult, 2),
      dps: round(DPS(z.str * mult, z.dex * mult)),
      hp: HP(round(z.con * mult, 2)),
    };
  });

  // acquisition
  const acquisition: string[] = [];
  if (zombieDropRaid[z.key]) acquisition.push("raid-drop");
  if (epicRewardZombies.has(z.key)) acquisition.push("epic-reward");
  if (z.rewardOnly) acquisition.push("reward-only");
  // Planted with a quest ticket (the Omni-Farmer's Green Flower): the Market lists it only
  // while the player holds the ticket boost.
  if (z.ticket) acquisition.push("ticket");
  // A tier-5 special the Zombie Pot can roll (combineSpecies COMBINE_SPECIAL_BY_GROUP).
  if (isCombineSpecialKey(z.key)) acquisition.push("pot");
  if (endlessZombies.has(z.key)) acquisition.push("endless");
  if (heldNightmareZombies.has(z.key)) acquisition.push("unavailable");
  if (!z.rewardOnly && !z.marketHidden) acquisition.push(z.brainsNeeded ? "market-brains" : "market-gold");
  if (z.category === "mutant") acquisition.push("pre-mutated");
  if (acquisition.length === 0) acquisition.push(z.brainsNeeded ? "market-brains" : "market-gold");
  else if (acquisition.includes("unavailable")) acquisition.splice(0, acquisition.length, "unavailable");

  // This unit's OWN ability ladder (tiers 1..4); slot n works from Life Force level n
  // (src/lifeForce.ts abilitySlotUnlocked). Most zombies just take their group's row, but
  // SPECIAL_ABILITIES gives named units
  // a ladder of their own (Dr. Zombie heals, the Ninjombies get Turbo Speed, the Minis
  // Proto/Zombug carry Resurrect), so ask the game which ability THIS key has rather
  // than reading the group matrix directly.
  const hasOwnLadder = (SPECIAL_ABILITIES as any)[z.key] != null;
  const abilities = [1, 2, 3, 4].map((tier) => {
    const abKey = unitAbilityAt(z.key, group, tier);
    const meta = abKey ? (ABILITY_POOL as any)[abKey] : null;
    return {
      tier,
      key: abKey,
      label: meta?.label ?? null,
      effect: meta?.effect ?? null,
      lifeForceNeed: abilitySlotRequirement(tier),
      available: tier <= abilityTiers,
    };
  });

  const out = {
    key: z.key,
    name: z.name,
    group,
    className: z.className,
    classColor: z.classColor ?? (CLASS_COLOR as any)[z.className] ?? null,
    level: z.level,
    cost: z.cost,
    brainsNeeded: !!z.brainsNeeded,
    xp: z.xp,
    growMs: z.growMs,
    category: z.category,
    str: z.str,
    con: z.con,
    dex: z.dex,
    focus: z.focus,
    tier: z.tier,
    // Life Force harvest tier: colour rank, with Obsidian and every special at 5.
    harvestTier: zombieHarvestTier(z),
    mutationMask: z.mutation ?? 0,
    rewardOnly: !!z.rewardOnly,
    marketHidden: !!z.marketHidden,
    ticket: z.ticket ?? null,
    noInstaGrow: !!z.noInstaGrow,
    specialSprite: z.specialSprite ?? null,
    portrait: portraitFile,
    dps: round(dps),
    hp,
    abilityTiers,
    isDecayer,
    mutatableSlots: isHeadless ? SLOTS.filter((s: string) => s !== "head" && s !== "hair_eye") : SLOTS,
    acquisition,
    // Garden zombies only: chance this one fertilizes a newly planted veggie crop.
    // Keyed off combat tier exactly as the game does; null = never fertilizes.
    fertilizeChance: group === "Garden" ? FERTILIZE_BY_TIER[z.tier] ?? null : null,
    scaling,
    veterancy: vet,
    abilities,
    /** True when this zombie's ladder overrides its group's (SPECIAL_ABILITIES). */
    hasOwnLadder,
    dropRaid: zombieDropRaid[z.key] ?? null,
  };
  zombiesByKey[z.key] = out;
  return out;
});
writeJson("zombies", zombies);

// ===========================================================================
// ABILITIES
// ===========================================================================
// group ability index: ability key -> [{group, tier}]
const abilityGroups: Record<string, { group: string; tier: number }[]> = {};
for (const [group, ladder] of Object.entries(GROUP_ABILITIES as Record<string, (string | null)[]>)) {
  ladder.forEach((abKey, i) => {
    if (!abKey) return;
    (abilityGroups[abKey] ||= []).push({ group, tier: i + 1 });
  });
}
const abilities = Object.entries(ABILITY_POOL as Record<string, any>).map(([key, meta]) => {
  // catalog tier = first ABILITY_TIER bucket containing it
  let poolTier: number | null = null;
  for (const [t, keys] of Object.entries(ABILITY_TIER as Record<string, string[]>)) {
    if (keys.includes(key)) {
      poolTier = Number(t);
      break;
    }
  }
  const icon = iconBase(meta.icon);
  ref(icon);
  return {
    key,
    label: meta.label,
    effect: meta.effect,
    desc: meta.desc ?? null,
    icon,
    kind: (ABILITY_KIND as any)[key] ?? null,
    poolTier,
    groups: abilityGroups[key] ?? [],
    activated: (ACTIVATED_ABILITY as any)[key] ?? null,
    combat: (ABILITY_COMBAT as any)[key] ?? null,
  };
});
writeJson("abilities", { list: abilities, slotLifeForce: [1, 2, 3, 4].map(abilitySlotRequirement) });

// ===========================================================================
// PLACEABLES  (decor / functional / trees / graves / monoliths)
// ===========================================================================
const placeablesByKey: Record<string, any> = Object.fromEntries(placeablesRaw.map((p) => [p.key, p]));
const placeablesByName: Record<string, any> = Object.fromEntries(placeablesRaw.map((p) => [p.name, p]));

function sellValueOf(p: any): number {
  const authored = awardedSellValue(p.key);
  if (authored != null) return authored;
  return Math.round((p.cost || 0) * ECONOMY.SELL_BACK_RATIO);
}
function functionalEffect(p: any): string | null {
  const bits: string[] = [];
  if (p.armyMax) bits.push(`+${p.armyMax} army cap`);
  if (p.zombieSlots) bits.push(`+${p.zombieSlots} zombie storage`);
  if (p.storageSlots) bits.push(`+${p.storageSlots} item storage`);
  if (p.category === "tree") bits.push(`harvest ${p.harvestValue} gold`);
  return bits.length ? bits.join(", ") : null;
}

// Statues: invasion boss statues are handed over on set win counts and then roll per win;
// the epic boss statues exist as items but nothing grants them yet (src/raid/bossStatues.ts).
const statueSource: Record<string, { raidId: number; golden: boolean } | "unobtainable"> = {};
for (const [id, st] of Object.entries(BOSS_STATUES)) {
  statueSource[st.tile] = { raidId: Number(id), golden: false };
  statueSource[st.goldenTile] = { raidId: Number(id), golden: true };
}
for (const [id, st] of Object.entries(EVENT_BOSS_STATUES)) {
  statueSource[st.tile] = { raidId: Number(id), golden: false };
  statueSource[st.goldenTile] = { raidId: Number(id), golden: true };
}
for (const st of Object.values(EPIC_BOSS_STATUES)) {
  statueSource[st.tile] = "unobtainable";
  statueSource[st.goldenTile] = "unobtainable";
}

const placeables = placeablesRaw.map((p) => {
  ref(p.sprite);
  ref(p.growingSprite);
  const xp = buyXp(p.cost, p.xp, !!p.brainsNeeded, p.category);
  return {
    key: p.key,
    name: p.name,
    category: p.category,
    theme: p.theme ?? null,
    themeLabel: p.theme ? themeLabel(p.theme) : null,
    seasonal: !!p.seasonal,
    available: statueSource[p.key] === "unobtainable" ? false : decorAvailable(p),
    statue: (() => {
      const s = statueSource[p.key];
      if (!s) return null;
      if (s === "unobtainable") return { raidId: null, golden: false, obtainable: false };
      return { raidId: s.raidId, golden: s.golden, obtainable: true };
    })(),
    cost: p.cost,
    brainsNeeded: !!p.brainsNeeded,
    level: p.level,
    xp,
    authoredXp: p.xp,
    tileW: p.tileW,
    tileH: p.tileH,
    lifeForce: p.lifeForce ?? 0,
    lifeForceSource: p.lifeForceSource ?? null,
    sprite: p.sprite,
    growingSprite: p.growingSprite || null,
    armyMax: p.armyMax || 0,
    storageSlots: p.storageSlots || 0,
    zombieSlots: p.zombieSlots || 0,
    growMs: p.growMs || 0,
    harvestValue: p.harvestValue || 0,
    sellValue: sellValueOf(p),
    effect: functionalEffect(p),
    variantOf: p.variantOf ?? null,
  };
});
writeJson("placeables", placeables);

// ===========================================================================
// BOOSTS
// ===========================================================================
const boostByName: Record<string, any> = Object.fromEntries(boosts.map((b) => [b.name, b]));
const boostsOut = boosts.map((b) => {
  ref(b.icon);
  return {
    key: b.key,
    name: b.name,
    cost: b.cost,
    brainsNeeded: !!b.brainsNeeded,
    level: b.level,
    effect: b.effect,
    amount: b.amount,
    perPurchase: b.perPurchase,
    giftZombieKey: b.giftZombieKey || null,
    usableOnFarm: !!b.usableOnFarm,
    info: b.info,
    flavorText: b.flavorText,
    icon: b.icon,
    raidBundleQty: raidBoostBundle(b.key),
  };
});
writeJson("boosts", boostsOut);

// ===========================================================================
// QUESTS
// ===========================================================================
function mapQuest(q: any) {
  ref(q.sprite);
  // A SWEEP quest (Omni-Farmer) lists one line per crop, but asks for `each` of every crop and
  // `best` of one; fold those lines into the two the game shows.
  const sweepReqs = (q.requirements ?? []).filter((r: any) => r.sweep);
  const reqs = (q.requirements ?? []).filter((r: any) => !(q.sweep && r.sweep)).map((r: any) => {
    ref(r.sprite);
    return { text: r.text, count: r.countTotal, object: r.notificationObject || null, event: r.notificationID, sprite: r.sprite || null };
  });
  if (q.sweep && sweepReqs.length) {
    const sprite = sweepReqs[0].sprite || null;
    ref(sprite);
    reqs.unshift(
      { text: `${q.sweep.eachText} (${sweepReqs.length} crops)`, count: q.sweep.each, object: null, event: sweepReqs[0].notificationID, sprite },
      { text: q.sweep.bestText, count: q.sweep.best, object: null, event: sweepReqs[0].notificationID, sprite },
    );
  }
  return {
    id: q.id,
    title: q.title,
    levelRequired: q.levelRequired,
    prerequisiteQuest: q.prerequisiteQuest,
    requirements: reqs,
    rewardType: q.rewardType,
    rewardValue: q.rewardValue,
    rewardItem: q.rewardItem || null,
    rewardItemKey: q.rewardItemKey || null,
    rewardBrains: q.rewardBrains ?? null,
    rewardItems: (q.rewardItems ?? []).map((it: any) => {
      const icon = iconBase(it.icon);
      ref(icon);
      return { name: it.name, icon, boostKey: boostByName[it.name]?.key ?? null };
    }),
    rewardUnlock: q.rewardUnlock || null,
    tutorialQuest: !!q.tutorialQuest,
    epicEvent: !!q.epicEvent,
    seasonal: !!q.seasonal,
    reachable: !q.epicEvent && !q.seasonal && !q.removeQuest,
  };
}
const coreQuests = Object.values(questsCore).map((q: any) => q.value ?? q).map(mapQuest);
const reforgedQuests = Object.values(questsReforged).map((q: any) => q.value ?? q).map(mapQuest);
writeJson("quests", { core: coreQuests, reforged: reforgedQuests });

// ===========================================================================
// ENEMIES + ATTACKS
// ===========================================================================
const attacksByName = attacks;
const enemyUsedIn: Record<string, string[]> = {};
const enemyFirstRaid: Record<string, { name: string; unlock: number }> = {};
for (const raid of raidsRaw) {
  const names = new Set<string>();
  for (const st of raid.stages ?? []) {
    if (st.bossKey) names.add(st.bossKey);
    for (const k of st.enemyKeys ?? []) names.add(k);
    for (const w of st.weighted ?? []) if (w.enemy) names.add(w.enemy);
  }
  for (const k of raid.obstacleActors ?? []) names.add(k);
  for (const n of names) {
    (enemyUsedIn[n] ||= []).push(raid.name);
    const cur = enemyFirstRaid[n];
    if (!cur || raid.unlockLevel < cur.unlock) enemyFirstRaid[n] = { name: raid.name, unlock: raid.unlockLevel };
  }
}
const enemies = Object.entries(enemyStats).map(([key, valWrap]: [string, any]) => {
  const v = valWrap.value ?? valWrap;
  const iconFile = `${key}.png`;
  ref(iconFile);
  return {
    key,
    name: cleanEnemyName(key),
    firstRaid: enemyFirstRaid[key]?.name ?? null,
    firstRaidUnlock: enemyFirstRaid[key]?.unlock ?? 999,
    icon: iconFile,
    str: v.str,
    con: v.con,
    dex: v.dex,
    hp: HP(v.con),
    meleeDps: round(ENEMY_DPS(v.str)),
    attacks: (v.attacks ?? []).map((a: any) => ({ name: a.name, frequency: a.frequency, meta: attacksByName[a.name]?.value ?? attacksByName[a.name] ?? null })),
    bossActions: (v.bossActions ?? []).map((a: any) => {
      ref(a.sprite);
      return { name: a.name, frequency: a.frequency, damage: a.damage ?? null, sprite: a.sprite ?? null, hp: a.hp ?? null, castTime: a.castTime ?? null, cooldownTime: a.cooldownTime ?? null };
    }),
    standardGoldLoot: !!v.standardGoldLoot,
    standardBossLoot: !!v.standardBossLoot,
    usedIn: enemyUsedIn[key] ?? [],
  };
});
writeJson("enemies", enemies);

const attacksOut = Object.entries(attacks).map(([name, w]: [string, any]) => {
  const v = w.value ?? w;
  return { name, animID: v.animID, sfxID: v.sfxID, damageTiming: v.damageTiming ?? null, damageMultiplier: v.damageMultiplier ?? null, knockBack: !!v.knockBack, stun: !!v.stun, stunTimer: v.stunTimer ?? null, speedMultiplier: v.speedMultiplier ?? null };
});
writeJson("attacks", attacksOut);

// ===========================================================================
// RAIDS  (+ EV grid)
// ===========================================================================
const enemyByKey: Record<string, any> = Object.fromEntries(enemies.map((e) => [e.key, e]));
const VOUCHER_COST = boostByName["Invasion Voucher"]?.cost ?? 2000;
const ELITE_COST = boostByName["Brain Ticket"]?.cost ?? 10000;

// tier probabilities for a loot-luck bonus (dice)
function lootTierProbs(bonus: number): number[] {
  const N = 200000;
  const counts = new Array(6).fill(0);
  for (let i = 0; i < N; i++) counts[rollLootTier((i + 0.5) / N, bonus)]++;
  return counts.map((c) => c / N);
}
// expected brains per brain-eligible win (boss roll + pity), by luck
function simExpectedBrains(recLevel: number, luck: number): number {
  const rng = mulberry32(0x9e3779b9 ^ (recLevel * 131 + luck * 17));
  const N = 300000;
  let dry = 0;
  let total = 0;
  for (let i = 0; i < N; i++) {
    const b = rollBrainDropWithPity(recLevel, dry, rng, luck);
    total += b;
    dry = nextBrainDryStreak(dry, b);
  }
  return total / N;
}
// Expected wins per rare-zombie drop (rate + pity), by dice+luck. `elite` picks which
// PRIZE is being chased: a raid that promotes its prize pays a different zombie on an
// elite fight, and keeps its own dry-win streak for it (raidZombieDryKey), so the two
// are simulated independently rather than sharing one streak.
function simRareExpectedWins(raidId: number, dice: number, luck: number, elite = false): number | null {
  if (!RAID_ZOMBIE_DROPS[raidId]) return null;
  const rng = mulberry32(0x85ebca6b ^ (raidId * 911 + dice * 53 + luck * 7 + (elite ? 1 : 0) * 104729));
  const N = 400000;
  let dry = 0;
  let dropCount = 0;
  for (let i = 0; i < N; i++) {
    const got = !!rollRaidZombieDropWithPity(raidId, true, rng(), dry, dice, luck, elite);
    if (got) dropCount++;
    dry = nextRaidZombieDryWins(dry, got);
  }
  return dropCount ? N / dropCount : null;
}

// resolve one loot name -> its value profile
// Resolve a loot NAME into what winning it actually pays. Order mirrors the game's own
// resolveLoot (server/src/loot.ts): the literal "Bonus Gold" entry pays gold, anything
// whose NAME matches a boost is that boost, and everything else is an item/decoration.
//
// It must key on the NAME, not drops.json's `gold` flag: Golden Dice and Golden Egg both
// carry `gold: true` yet are a boost and a placeable, and the game ignores the flag for
// exactly that reason. Trusting it here paid the Valentine's Golden Dice out as 600 gold.
function resolveLootItem(name: string, recLevel: number, rewardScale = 1) {
  const boost = boostByName[name];
  const drop = drops[name]?.value ?? drops[name];
  let goldValue = 0;
  let brainValue = 0;
  let sellValue = 0;
  let kind = "item";
  let placeKey: string | null = null;
  if (name === "Bonus Gold") {
    kind = "gold";
    // Bonus Gold = recommendedLevel × 100, cut on Halloween (halloweenNights.invasionRewardScale).
    goldValue = Math.round(recLevel * 100 * rewardScale);
  } else if (boost) {
    kind = "boost";
    if (name === "Invasion Voucher") goldValue = VOUCHER_COST; // refunds its own cost
  } else if (drop?.brains) {
    kind = "brains";
    brainValue = parseInt(String(name).replace(/[^0-9]/g, ""), 10) || 0;
  } else if (drop?.tile) {
    kind = "decor";
    placeKey = drop.tile;
    const p = placeablesByKey[drop.tile];
    sellValue = p ? sellValueOf(p) : awardedSellValue(drop.tile) ?? 0;
    ref(drop.icon);
  } else if (placeablesByName[name]) {
    kind = "decor";
    const p = placeablesByName[name];
    placeKey = p.key;
    sellValue = sellValueOf(p);
  }
  return {
    name, kind, goldValue, brainValue, sellValue, placeKey, unique: !!drop?.unique,
    boostKey: boost?.key ?? null, boostQty: boost ? raidBoostBundle(boost.key) : null,
    // Faction banners: rolled on their own at this chance every win, on top of the normal
    // drop, and never take a share of their tier (src/raid/LootTable.ts extraDropsFor).
    extraRate: drop?.extraRate > 0 ? Math.min(1, drop.extraRate) : null,
  };
}

const raids = raidsRaw.map((r) => {
  ref(r.bossPortrait);
  ref(r.enemyIcon);
  const recLevel = r.recommendedLevel;
  // Halloween pays a quarter less gold, XP, Bonus Gold and brain odds than its rung
  // (halloweenNights.HALLOWEEN_REWARD_SCALE); 1 everywhere else.
  const rewardScale = invasionRewardScale(r.id);
  // Every Halloween brain roll, Hour 1 included, runs through the hour's brain luck.
  const brainLuck = hasNights(r.id) ? nightBrainLuck(1) : 1;
  // loot tiers resolved
  const lootTiers = (r.loot as string[][]).map((tier, tierIndex) => ({
    tier: tierIndex,
    items: tier.map((n) => resolveLootItem(n, recLevel, rewardScale)),
  }));
  const flatItems = lootTiers.flatMap((t) => t.items.map((it) => ({ ...it, tier: t.tier })));
  const hasVoucherInLoot = flatItems.some((i) => i.name === "Invasion Voucher");

  // waves. Some story raids scale their enemies' stats at fight time (eliteInvasion.ts
  // STORY_PROFILES); apply that so the wave totals match the real fight.
  const prof = eliteProfile(r.id, false);
  const hpMult = (isBoss: boolean) => (prof ? (isBoss ? prof.bossCon : undefined) ?? prof.con : 1);
  const dpsMult = prof ? prof.str * prof.dex : 1;
  const scaled = (e: any, isBoss: boolean) =>
    e ? { hp: Math.round(e.hp * hpMult(isBoss)), dps: round(e.meleeDps * dpsMult) } : { hp: null, dps: null };
  const stages = (r.stages as any[]).map((st, i) => {
    const sumFreq = (st.weighted ?? []).reduce((a: number, w: any) => a + (w.frequency || 0), 0) || 1;
    const minions = (st.weighted ?? []).map((w: any) => {
      const count = st.population ? Math.max(1, Math.round((st.population * (w.frequency || 0)) / sumFreq)) : 1;
      const e = enemyByKey[w.enemy];
      const s = scaled(e, false);
      return { key: w.enemy, name: w.enemy, count, hpEach: s.hp, dpsEach: s.dps };
    });
    // non-weighted explicit lists
    const explicit = (st.enemyKeys ?? []).map((k: string) => {
      const s = scaled(enemyByKey[k], false);
      return { key: k, name: k, count: 1, hpEach: s.hp, dpsEach: s.dps };
    });
    const boss = st.bossKey && enemyByKey[st.bossKey] ? (({ hp, dps }) => ({ hp, meleeDps: dps }))(scaled(enemyByKey[st.bossKey], true)) : null;
    const roster = minions.length ? minions : explicit;
    const totalHp = (boss?.hp ?? 0) + roster.reduce((a: number, m: any) => a + (m.hpEach ?? 0) * m.count, 0);
    const totalDps = (boss?.meleeDps ?? 0) + roster.reduce((a: number, m: any) => a + (m.dpsEach ?? 0) * m.count, 0);
    return {
      index: i,
      wave: st.wave ?? i,
      bossKey: st.bossKey ?? null,
      randomBoss: !!st.randomBoss,
      population: st.population ?? roster.length,
      minions: roster,
      totalEnemyHp: round(totalHp),
      totalEnemyMeleeDps: round(totalDps),
    };
  });

  // EV grid
  const maxDice = Math.min(5, maxLuckTiers(r));
  const byDice = [] as any[];
  for (let dice = 0; dice <= 5; dice++) {
    const probs = lootTierProbs(dice);
    // The game's own per-tier shares: banner (extraRate) entries are pulled out of the pick,
    // and a tier left empty hands its share down to the next one (src/raid/dropTable.ts).
    const table = itemLootTable({
      loot: r.loot as string[][],
      dice,
      extraRateOf: (n: string) => drops[n]?.extraRate ?? 0,
      bundleOf: () => 1,
      bonusGold: 0,
    });
    const shares = new Array(lootTiers.length).fill(0);
    for (const t of table.tiers) shares[t.tier] = t.chance;
    // per-tier expected contributions
    let alwaysGoldEV = 0;
    let voucherRefundEV = 0;
    let decorSellEV = 0;
    let lootBrainsEV = 0;
    for (const it of flatItems) if (it.extraRate && it.kind === "decor") decorSellEV += it.extraRate * it.sellValue;
    lootTiers.forEach((t) => {
      const ordinary = t.items.filter((it) => !it.extraRate);
      const p = shares[t.tier] ?? 0;
      if (!ordinary.length || p === 0) return;
      const share = p / ordinary.length;
      for (const it of ordinary) {
        // "always" gold = bonus gold + voucher refund
        if (it.kind === "gold") alwaysGoldEV += share * it.goldValue;
        if (it.name === "Invasion Voucher") {
          alwaysGoldEV += share * it.goldValue;
          voucherRefundEV += share * it.goldValue;
        }
        if (it.kind === "decor") decorSellEV += share * it.sellValue;
        if (it.kind === "brains") lootBrainsEV += share * it.brainValue;
      }
    });
    byDice.push({
      dice,
      usable: dice <= maxDice,
      tierProbs: probs.map((x) => round(x, 5)),
      // What each tier actually pays out after banners leave and empty tiers carry down.
      tierShares: shares.map((x) => round(x, 5)),
      alwaysGoldEV: round(alwaysGoldEV),
      voucherRefundEV: round(voucherRefundEV),
      decorSellEV: round(decorSellEV),
      lootBrainsEV: round(lootBrainsEV, 3),
      rareRateNormal: round(raidZombieDropRate(r.id, dice, 1), 6),
      // On a raid that promotes its prize this is the PROMOTED zombie's own rate, and
      // the elite luck multiplier is deliberately not applied on top (the promoted rate
      // already is the elite premium). Raids with a single prize keep rate x luck.
      rareRateElite: round(raidZombieDropRate(r.id, dice, ELITE_BRAIN_LUCK, true), 6),
      rareExpectedWinsNormal: simRareExpectedWins(r.id, dice, 1),
      rareExpectedWinsElite: simRareExpectedWins(r.id, dice, ELITE_BRAIN_LUCK, true),
    });
  }

  // The ordinary win's prize, and the promoted one an elite fight pays instead (null
  // when this raid pays the same zombie either way).
  // `options` lists every zombie a hit can hand over, with its share of the hit.
  const prizeOf = (drop: any) => (drop ? { key: drop.key, name: drop.name, options: prizeOptions(drop) } : null);
  const rare = prizeOf(RAID_ZOMBIE_DROPS[r.id]);
  const rareElite = prizeOf(RAID_ELITE_ZOMBIE_DROPS[r.id]);

  // HALLOWEEN HOURS (halloweenNights.ts): a won fight offers the next hour, up to Hour 12.
  // Each hour is the same fight, scaled by its STAGE (the hour, or two further on a Brain
  // Ticket run); the drop curve and gold share read the hour itself.
  const fightMs = fightTimeLimitMs(r.id);
  const hours = hasNights(r.id)
    ? ([false, true] as const).flatMap((elite) =>
        Array.from({ length: MAX_NIGHT }, (_, i) => {
          const night = i + 1;
          const stage = nightStage(night, elite);
          const luck = elite ? ELITE_BRAIN_LUCK : 1;
          return {
            night,
            elite,
            label: nightLabel(night, elite),
            stage,
            hpMult: round(nightHpMult(stage), 3),
            damageMult: round(nightDamageMult(stage), 3),
            timeLimitMs: nightTimeLimitMs(r.id, stage, fightMs),
            goldShare: round(nightGoldShare(night), 4),
            winGold: Math.round(winGold(r, 1) * nightGoldShare(night) * rewardScale),
            // From Hour 2 the loot table's Bonus Gold tier pays a tier-1 drop instead
            // (LootTable.lootTierFor).
            bonusGoldDrop: night === 1,
            brainChance: round(brainDropChance(recLevel, luck * nightBrainLuck(night)), 5),
            rareChance: round(raidZombieDropRate(r.id, 0, luck, false, nightZombieLuck(night)), 5),
            promotedChance: elite ? round(raidZombieDropRate(r.id, 0, luck, true, nightZombieLuck(night)), 5) : null,
          };
        })
      )
    : null;
  const eventStatue = eventStatueFor(r.id);
  const statueHours = EVENT_STATUE_HOURS[r.id] ?? null;

  return {
    id: r.id,
    name: r.name,
    bossName: r.bossName,
    bossPortrait: r.bossPortrait,
    enemyIcon: r.enemyIcon,
    // Practice lowers the dual invasions to their practice level (src/raid/practice.ts).
    unlockLevel: effectiveUnlockLevel(r),
    // Dual invasions are a no-stakes practice mode right now: no rewards, no losses.
    practice: isPracticeRaid(r.id),
    timeLimitMs: fightTimeLimitMs(r.id),
    tierLadder: (TIER_LADDER as any)[r.id] ?? null,
    statue: (() => {
      const st = bossStatueFor(r.id);
      if (st) return { stoneKey: st.tile, goldenKey: st.goldenTile, stoneWins: BOSS_STATUE_WINS, goldenWins: GOLDEN_STATUE_WINS, stoneHour: null, goldenHour: null, stoneRate: BOSS_STATUE_RATE, goldenRate: GOLDEN_STATUE_RATE };
      // An event invasion carves on the first win of a given hour instead (bossStatues.ts).
      if (eventStatue && statueHours)
        return { stoneKey: eventStatue.tile, goldenKey: eventStatue.goldenTile, stoneWins: null, goldenWins: null, stoneHour: statueHours.stone, goldenHour: statueHours.golden, stoneRate: BOSS_STATUE_RATE, goldenRate: GOLDEN_STATUE_RATE };
      return null;
    })(),
    hours,
    hourRules: hours
      ? {
          maxHour: MAX_NIGHT,
          eliteOffset: ELITE_NIGHT_OFFSET,
          continueWindowMs: NIGHT_CONTINUE_WINDOW_MS,
          doOrDieMs: doOrDieMs(r.id),
          doOrDieHaste: DO_OR_DIE_HASTE,
          doOrDieDamage: DO_OR_DIE_DAMAGE,
          rewardScale,
          slam: { windupMs: COUNT_SLAM_WINDUP_MS, mult: COUNT_SLAM_MULT },
        }
      : null,
    recommendedLevel: r.recommendedLevel,
    eliteRecommendedLevel: r.eliteRecommendedLevel,
    xp: Math.round(r.xp * rewardScale),
    repeatXp: Math.round(repeatInvasionXp(r.id) * rewardScale),
    eliteRepeatXp: Math.round(repeatInvasionXp(r.id, true) * rewardScale),
    goldReward: r.goldReward,
    bonusGold: r.bonusGold,
    winGoldFull: Math.round(winGold(r, 1) * rewardScale),
    seasonal: !!r.seasonal,
    playable: !!r.playable,
    stageCount: (r.stages ?? []).length,
    firstClearBrains: firstClearBrains(r.unlockLevel),
    minArmyProgression: [0, 1, 2].map((w) => minArmyFor(r, w)),
    cooldownMs: RAID_COOLDOWN_MS,
    voucherCost: VOUCHER_COST,
    eliteCost: ELITE_COST,
    hasVoucherInLoot,
    lootTiers,
    stages,
    // Multipliers this raid applies to its enemies' base stats, or null.
    statProfile: prof ? { hp: round(prof.con, 3), bossHp: round(hpMult(true), 3), damage: round(dpsMult, 3) } : null,
    rare,
    rareElite,
    ev: {
      byDice,
      maxUsefulDice: maxDice,
      brainsNormal: round(simExpectedBrains(recLevel, brainLuck), 4),
      brainsElite: round(simExpectedBrains(recLevel, ELITE_BRAIN_LUCK * brainLuck), 4),
      brainDropChanceNormal: round(brainDropChance(recLevel, brainLuck), 4),
    },
  };
});
writeJson("raids", raids);

// ===========================================================================
// EPIC BOSSES
// ===========================================================================
const questZombieByQuestId = EPIC_QUEST_ZOMBIE_REWARDS as Record<string, string>;
// Epic icons share basenames across boss dirs, so copy them under unique names.
const epicIcon = (id: string, file: string | null | undefined): string | null => {
  const base = iconBase(file);
  if (!base) return null;
  const dest = `epic_${id}_${base}`;
  explicitCopies.set(dest, join(ASSETS, "epic-bosses", id, base));
  return dest;
};
const epicBosses = (EPIC_BOSSES as any[]).map((def) => {
  const portrait = epicIcon(def.id, def.portrait);
  const questIcon = epicIcon(def.id, def.questIcon);
  const lootIcon = epicIcon(def.id, def.lootIcon);
  const unlockLevel = (EPIC_BOSS_UNLOCK_LEVELS as any)[def.id] ?? null;
  // A boss swings every ATTACK_INTERVAL_SEC.enemy / dex seconds and each swing lands
  // str x POWER_PER_STR, so damage is fully derivable from the same two stats the fight
  // uses. `maxAttemptDamage` is the ceiling for ONE attempt (fightMs), which is the
  // number worth reading against the rung's HP: HP climbs steeply, damage barely does.
  const swingMs = (ATTACK_INTERVAL_SEC.enemy / Math.max(0.1, def.unitStats?.dex ?? 1)) * 1000;
  const hpCurve = Array.from({ length: def.maxLevel }, (_, i) => {
    const level = i + 1;
    const perHit = epicBossDamage(def, level) * POWER_PER_STR;
    const dps = perHit / (swingMs / 1000);
    return {
      level,
      hp: epicBossHp(def, level),
      damagePerHit: round(perHit, 1),
      dps: round(dps, 1),
      maxAttemptDamage: round(dps * (def.fightMs / 1000)),
    };
  });
  const attacks = (def.unitStats?.attacks ?? []).map((a: any) => ({
    name: a.name,
    frequency: a.frequency ?? 100,
    damageTiming: a.damageTiming ?? null,
  }));
  // One entry per distinct zombie. Rocky Rhino awards Brock Coley from TWO quests
  // (8000 and 8011), and listing the same prize twice reads as a rendering fault, so
  // collapse by key and keep every quest that pays it.
  const questZombies: any[] = [];
  const questZombieIndex: Record<string, any> = {};
  for (const qid of def.questIds ?? []) {
    const zKey = questZombieByQuestId[qid];
    if (!zKey) continue;
    if (questZombieIndex[zKey]) {
      questZombieIndex[zKey].questIds.push(qid);
      continue;
    }
    const z = zombiesByKey[zKey];
    const entry = {
      questIds: [qid],
      key: zKey,
      name: z?.name ?? zKey,
      dps: z?.dps ?? null,
      hp: z?.hp ?? null,
      className: z?.className ?? null,
    };
    questZombieIndex[zKey] = entry;
    questZombies.push(entry);
  }
  const loot = (def.loot ?? []).map((l: any) => {
    ref(l.sprite);
    return { level: l.level, name: l.name, sprite: l.sprite ?? null, unique: !!l.unique, tile: l.tile ?? null };
  });
  const favCropKey = (EPIC_BOSS_FAVORITE_CROPS as any)[def.id] ?? null;
  return {
    id: def.id,
    name: def.name,
    costBrains: def.costBrains,
    unlockLevel,
    durationMs: def.durationMs,
    encounterMs: def.encounterMs,
    fightMs: def.fightMs,
    maxLevel: def.maxLevel,
    baseHp: def.baseHp,
    unitStats: { str: def.unitStats?.str, con: def.unitStats?.con, dex: def.unitStats?.dex },
    attacks,
    swingMs: round(swingMs),
    damageRungStep: EPIC_BOSS_DAMAGE_RUNG_STEP,
    hpCurve,
    questZombies,
    loot,
    favoriteCrop: favCropKey
      ? {
          key: favCropKey,
          name: cropByKey[favCropKey]?.name ?? favCropKey,
          // What that crop rolls per harvest with and without this boss running.
          chance: round(epicBossTokenChance(cropByKey[favCropKey]?.growMs ?? 0, cropByKey[favCropKey]?.sell ?? 0, true), 5),
          baseChance: round(epicBossTokenChance(cropByKey[favCropKey]?.growMs ?? 0, cropByKey[favCropKey]?.sell ?? 0, false), 5),
        }
      : null,
    portrait,
    questIcon,
    lootIcon,
    fightBrainCost: EPIC_BOSS_FIGHT_BRAIN_COST,
  };
});
// Boss-token supply: every VEGGIE crop can roll a token while a run is active, and the
// running boss's favourite gets a flat +25% on top. Emitted per crop so the page can
// show the real ranking instead of asserting one — the curve is a hump in grow time, so
// the best crop per HARVEST and the best per PLOT-DAY are not the same crop.
const tokenCrops = crops
  .map((c: any) => ({
    key: c.key,
    name: c.name,
    growMs: c.growMs,
    sell: c.sell,
    chance: round(epicBossTokenChance(c.growMs, c.sell, false), 5),
    favoriteChance: round(epicBossTokenChance(c.growMs, c.sell, true), 5),
    perPlotDay: round(epicBossTokenRatePerPlotDay(c.growMs, c.sell, false), 3),
    favoritePerPlotDay: round(epicBossTokenRatePerPlotDay(c.growMs, c.sell, true), 3),
  }))
  .sort((a, b) => b.perPlotDay - a.perPlotDay);
writeJson("epic-bosses", {
  list: epicBosses,
  tokens: {
    ceiling: round(EFFECTIVE_MAX_TOKEN_CHANCE, 5),
    favoriteCeiling: round(EFFECTIVE_MAX_TOKEN_CHANCE * (1 + FAVORITE_CROP_TOKEN_BONUS), 5),
    favoriteBonus: FAVORITE_CROP_TOKEN_BONUS,
    fightBrainCost: EPIC_BOSS_FIGHT_BRAIN_COST,
    crops: tokenCrops,
  },
});

// ===========================================================================
// UPGRADES (farm size + climate)
// ===========================================================================
writeJson("upgrades", {
  mapSize: (upgrades.mapSize ?? []).map((u: any) => {
    ref(u.icon);
    // Some sizes also need an Endless tier cleared, or a quest done (src/main.ts canBuyUpgrade).
    const quest = u.quest ? (questsReforged[u.quest]?.value ?? questsReforged[u.quest] ?? questsCore[u.quest]?.value ?? questsCore[u.quest]) : null;
    return {
      name: u.name, size: u.size, level: u.level, gold: u.gold, brains: u.brains, info: u.info, icon: iconBase(u.icon),
      endlessTier: u.endlessTier ?? null,
      quest: quest ? { id: String(u.quest), title: quest.title } : null,
    };
  }),
  climate: (upgrades.climate ?? []).map((u: any) => {
    ref(u.icon);
    return { name: u.name, level: u.level, gold: u.gold, terrain: u.terrain, icon: iconBase(u.icon) };
  }),
});

// ===========================================================================
// ECONOMY + COMBAT CONSTANTS
// ===========================================================================
const xpThresholds = (XP_THRESHOLDS as number[]).map((cum, i) => ({
  level: i + 1,
  cumulativeXp: cum,
  delta: i === 0 ? 0 : cum - (XP_THRESHOLDS as number[])[i - 1],
}));
writeJson("economy", {
  xpThresholds,
  maxLevel: xpThresholds.length,
  sellBackRatio: ECONOMY.SELL_BACK_RATIO,
  brainSellGoldRate: ECONOMY.BRAIN_SELL_GOLD_RATE,
  plowCost: PLOW_COST,
  plowXpNormal: plowXp(false),
  plowXpMonolith: plowXp(true),
  harvestXpBonusMonolith: harvestXp(0, true) - harvestXp(0, false),
  buyXpRates: {
    // gold/XP conversion at the standard 1%-of-cost authored rate, both currencies
    decorGoldPerXp: round(1 / (buyXp(10000, 0, false, "decor") / 10000), 1),
    functionalGoldPerXp: round(1 / (buyXp(10000, 0, false, "functional") / 10000), 1),
    brainDecorXpPerBrain: buyXp(1, 0, true, "decor"),
    brainFunctionalXpPerBrain: buyXp(1, 0, true, "functional"),
  },
});
writeJson("combat", {
  powerPerStr: POWER_PER_STR,
  hpPerCon: HP_PER_CON,
  attackIntervalSec: ATTACK_INTERVAL_SEC,
  lineupDamageBands: LINEUP_DAMAGE_BANDS,
  lineupSpeedBands: LINEUP_SPEED_BANDS,
  levelScaleEndpoints: LEVEL_SCALE_ENDPOINTS,
  levelScaleStartLevel: 8,
  levelScaleEndLevel: 25,
  vetRanks: VET_RANKS,
  vetThresholds: VET_THRESHOLDS,
  maxVetRank: MAX_VET_RANK,
  legendEndlessTier: ENDLESS_PERK_TIER.veterancy,
  vetStatStep: VET_STAT_STEP,
  alienLaserDamage: ALIEN_LASER_DAMAGE,
  stats: STATS.map((s: any) => ({ key: s.key, label: s.label, desc: s.desc })),
  combine: {
    potDurationMs: POT_DURATION_MS,
    monolithMult: MONOLITH_MULT,
    specialLevel: COMBINE_SPECIAL_LEVEL,
    specialChance: COMBINE_SPECIAL_CHANCE,
    maxPots: MAX_ZOMBIE_POTS,
    blueByGroup: COMBINE_BLUE_BY_GROUP,
    redByGroup: COMBINE_RED_BY_GROUP,
    silverByGroup: COMBINE_SILVER_BY_GROUP,
    specialByGroup: COMBINE_SPECIAL_BY_GROUP,
  },
  // Heal ability magnitude/cadence. Consts are module-private in BattleSim.ts.
  heal: { powerMult: 0.5, aoeMs: 20000 }, // src/raid/BattleSim.ts HEAL_POWER_MULT, HEAL_AOE_MS
  cropMutationChance: cropMutationChance(0), // value calculated by the newer game source
  maxAdjacentPlots: 8, // src/zombie/cropMutations.ts (plotsTouch)
  raid: { armyCap: ARMY_CAP, minArmy: MIN_ARMY, cooldownMs: RAID_COOLDOWN_MS, eliteBrainLuck: ELITE_BRAIN_LUCK, brainPityInvasions: BRAIN_PITY_INVASIONS, rareZombiePityWins: RAID_ZOMBIE_PITY_WINS },
  themes: { active: ACTIVE_THEMES, evergreen: EVERGREEN },
});

// ===========================================================================
// PVP  (friend invasions)
// ===========================================================================
// Which defense mode production actually runs is a Worker var, not a TS constant, so
// read it out of wrangler.toml's production block rather than guessing: the two modes
// play completely differently and the wiki should describe the live one.
const wrangler = readFileSync(join(GAME, "server/wrangler.toml"), "utf8");
const prodBlock = wrangler.slice(wrangler.indexOf("[env.production.vars]"));
const prodVar = (name: string): string | null => {
  for (const raw of prodBlock.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#") || !line.startsWith(name)) continue;
    const eq = line.indexOf("=");
    if (eq < 0 || line.slice(0, eq).trim() !== name) continue;
    return line.slice(eq + 1).trim().replace(/^"|"$/g, "");
  }
  return null;
};
const boostByKeyForPvp: Record<string, any> = Object.fromEntries(boostsOut.map((b: any) => [b.key, b]));
const pvpTiers = PVP_TIER_REWARDS.map((rewards, i) => ({
  tier: i + 1,
  minPoints: i === 0 ? 0 : PVP_TIER_POINT_THRESHOLDS[i - 1],
  maxPoints: i < PVP_TIER_POINT_THRESHOLDS.length ? PVP_TIER_POINT_THRESHOLDS[i] : null,
  rewards: rewards.map((r) => ({
    key: r.key,
    qty: r.qty,
    name: boostByKeyForPvp[r.key]?.name ?? r.key,
    icon: boostByKeyForPvp[r.key]?.icon ?? null,
  })),
}));
writeJson("pvp", {
  enabled: prodVar("PVP_ENABLED") === "1",
  defenseMode: prodVar("PVP_DEFENSE_MODE"),
  minLevel: PVP_MIN_LEVEL,
  armySize: PVP_ARMY_SIZE,
  defenseCap: PVP_DEFENSE_CAP,
  dailyRewardedWins: PVP_DAILY_REWARDED_WINS,
  dailyRewardedDefenses: PVP_DAILY_REWARDED_DEFENSES,
  dailyAttacksPerPair: PVP_DAILY_ATTACKS_PER_PAIR,
  replaysKept: PVP_REPLAYS_KEPT,
  defenseDripMs: PVP_DEFENSE_DRIP_MS,
  throwIntervalMs: PVP_THROW_INTERVAL_MS,
  wave: { maxActive: PVP_WAVE_CADENCE.maxActive, dripMs: PVP_WAVE_CADENCE.dripMs },
  tierThresholds: PVP_TIER_POINT_THRESHOLDS,
  tiers: pvpTiers,
  // One class fills each job, so the number of jobs IS the defense cap.
  roles: PVP_DEFENSE_ROLES.map((role) => ({
    role,
    group: Object.keys(PVP_ROLE_BY_GROUP).find((g) => (PVP_ROLE_BY_GROUP as any)[g] === role) ?? null,
    stationX: (PVP_STATION_BY_ROLE as any)[role] ?? null,
  })),
  // A formation defender keeps its whole kit and every passive runs (ruleset 82); only the
  // tapped moves never fire, since nobody is home to tap them (src/raid/pvp.ts toEnemyCopy).
  tappedAbilities: Object.entries(ABILITY_KIND as Record<string, string>)
    .filter(([, kind]) => kind === "activated")
    .map(([key]) => ({ key, label: (ABILITY_POOL as any)[key]?.label ?? key })),
});

// ===========================================================================
// ENDLESS MODE  (tools/wiki/endless.ts)
// ===========================================================================
writeJson("endless", endlessData);

// ===========================================================================
// SOCIAL  (friend gifting)
// ===========================================================================
// A gift's contents are rolled ONCE by the server when it is SENT and stored on the
// row — opening never re-rolls. The weights sum to 100, so each weight is already a
// percentage, but derive the share anyway so this stays correct if they ever change.
const giftRewards = GIFT_REWARD_TABLE.map((entry) => ({
  kind: entry.reward.kind,
  amount: entry.reward.amount,
  weight: entry.weight,
  chance: round(entry.weight / GIFT_REWARD_TOTAL_WEIGHT, 5),
}));
const giftGoldEv = giftRewards
  .filter((r) => r.kind === "gold")
  .reduce((sum, r) => sum + r.chance * r.amount, 0);
const giftBrainChance = giftRewards
  .filter((r) => r.kind === "brain")
  .reduce((sum, r) => sum + r.chance, 0);
const giftBrainEv = giftRewards
  .filter((r) => r.kind === "brain")
  .reduce((sum, r) => sum + r.chance * r.amount, 0);
writeJson("social", {
  gift: {
    freeDaily: FREE_DAILY_GIFTS,
    goldCost: GIFT_GOLD_COST,
    xpReward: GIFT_XP_REWARD,
    maxFriends: MAX_FRIENDS,
    maxInbox: MAX_INBOX,
    totalWeight: GIFT_REWARD_TOTAL_WEIGHT,
    rewards: giftRewards,
    firstDaily: { kind: FIRST_DAILY_GIFT_REWARD.kind, amount: FIRST_DAILY_GIFT_REWARD.amount },
    evGold: round(giftGoldEv, 2),
    evBrains: round(giftBrainEv, 5),
    brainChance: round(giftBrainChance, 5),
  },
});

// ===========================================================================
// ASSET COPY  (only referenced files, flattened into game-assets/all)
// ===========================================================================
// Always-copy HUD icons (currencies + generic fallbacks) + the game logo.
for (const f of ["topbar_money_icon.png", "topbar_brain_icon.png", "topbar_exp_icon.png", "topbar_level_icon.png", "topbar_zombie_icon.png", "logo.png"]) ref(f);
// Representative icons used by the site nav / home cards (see src/nav.ts).
for (const f of [
  "stex0006.png", "ZombieActorOldMcZombie.png", "FarmStageActorBoss.png", "fruitTreeApple.png",
  "golden_dice.png", "ability_buffAllStats.png", "ability_bash.png", "portrait_pirate.png",
  "zombieCombiner.png", "Icon_Quest_HarvestZombies.png", "main-icon.png", "icon_mutation_garlic.png",
  "zombieGift.png", "Icon_Quest_Invasion.png", "lifeForce.png",
]) ref(f);

// Build a basename -> abspath index, walking dirs in priority order (first wins).
const SCAN_ORDER = ["ui", "crop-icons", "boosts", "objects", "zombie", "crops", "raids/images", "raids/enemies", "raids/loot", "raids", "epic-bosses", "player", "pets", "scenery", "ground", "title", "tutorial"];
const index: Record<string, string> = {};
function walk(dir: string) {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full);
    else if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(name)) {
      if (!(name in index)) index[name] = full;
    }
  }
}
for (const sub of SCAN_ORDER) walk(join(ASSETS, sub));

// Fresh output dir.
rmSync(ASSET_OUT, { recursive: true, force: true });
mkdirSync(ASSET_OUT, { recursive: true });
let copied = 0;
const missing: string[] = [];
for (const file of referenced) {
  const src = index[file] ?? index[basename(file)];
  if (!src) {
    missing.push(file);
    continue;
  }
  copyFileSync(src, join(ASSET_OUT, basename(file)));
  copied++;
}
// Namespaced copies (epic-boss icons) that would otherwise collide by basename.
for (const [dest, src] of explicitCopies) {
  try {
    copyFileSync(src, join(ASSET_OUT, dest));
    copied++;
  } catch {
    missing.push(dest);
  }
}

// Zombie portraits sit in a 160x180 canvas with ~50% transparent padding, so
// they render small in every frame. Trim the padding (best-effort — needs
// ImageMagick, which the GitHub Pages runner has) and add a thin even margin.
let trimmed = false;
try {
  execSync("mogrify -trim +repage -background none -bordercolor none -border 6 'ZombieActor*.png'", { cwd: ASSET_OUT, stdio: "ignore" });
  trimmed = true;
} catch {
  /* ImageMagick unavailable; portraits stay padded but still work */
}

// ===========================================================================
// META
// ===========================================================================
function gameCommit(): { hash: string; short: string; date: string } {
  try {
    const hash = execSync("git rev-parse HEAD", { cwd: GAME }).toString().trim();
    const date = execSync("git log -1 --format=%cI", { cwd: GAME }).toString().trim();
    return { hash, short: hash.slice(0, 7), date };
  } catch {
    return { hash: "unknown", short: "unknown", date: "" };
  }
}
const commit = gameCommit();
writeJson("meta", {
  gameCommit: commit.hash,
  gameCommitShort: commit.short,
  gameCommitDate: commit.date,
  repoUrl: "https://github.com/actualdoctornerd-ai/Zombie-Farm-2-Reforged",
  builtAt: new Date().toISOString(),
  counts: {
    crops: crops.length,
    zombies: zombies.length,
    mutations: mutations.length,
    abilities: abilities.length,
    placeables: placeables.length,
    boosts: boostsOut.length,
    quests: coreQuests.length + reforgedQuests.length,
    raids: raids.length,
    enemies: enemies.length,
    epicBosses: epicBosses.length,
  },
});

console.log(`[extract] wrote generated JSON to src/data/generated`);
console.log(`[extract] copied ${copied} icons -> public/game-assets/all (${missing.length} missing)`);
console.log(`[extract] zombie portraits ${trimmed ? "trimmed (ImageMagick)" : "NOT trimmed (ImageMagick missing)"}`);
if (missing.length) console.log(`[extract] missing (first 25): ${missing.slice(0, 25).join(", ")}`);
