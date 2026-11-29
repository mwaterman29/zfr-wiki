/**
 * Endless Mode, for the wiki's Endless page. Every number comes from the game's own Endless
 * modules (src/raid/endless*.ts): plans, fight configs and loot rolls are built by calling
 * them, not copied. The few things that only exist as UI copy (boon and curse card titles)
 * are read out of the boss screen's source.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ENDLESS_ENTRY_COST,
  ENDLESS_NIGHTMARE_LIVE,
  ENDLESS_UNLOCK_LEVEL,
  ENDLESS_FIGHTS_PER_LOCATION,
  ENDLESS_FIRST_LOCATION,
  ENDLESS_LOCATIONS,
  ENDLESS_LOCATION_NAMES,
  ENDLESS_MODIFIERS,
  ENDLESS_WALK_IN_POOL,
  ENDLESS_ALIEN_WALK_IN_TIER,
  ENDLESS_PERCHED_BOSS,
  ENDLESS_LOCATION_MECHANICS,
  ENDLESS_LOCATION_STRENGTH,
  ENDLESS_FLOOR_ENEMIES,
  ENDLESS_NORMAL_CLOCK_MS,
  ENDLESS_ADVANCED_CLOCK_MS,
  ENDLESS_BOSS_CLOCK_MS,
  ENDLESS_ALIEN_NORMAL_CLOCK_MS,
  ENDLESS_ALIEN_ADVANCED_CLOCK_MS,
  ENDLESS_TEMPORARY_ZOMBIES,
  ENDLESS_BUILD_BOONS,
  ENDLESS_DRAFT_REROLLS,
  ENDLESS_MAX_DEPLOY_REDUCTION,
  ENDLESS_MAX_OPENING_DEPLOY,
  ENDLESS_HEADLESS_CURSE_MIN,
  ENDLESS_STUN_RESIST_PER_TIER,
  ENDLESS_BOSS_SLAM_TIER,
  ENDLESS_BOSS_LAUNCH_TIER,
  ENDLESS_BOSS_LAUNCH_TARGETS,
  ENDLESS_BOSS_LAUNCH_COOLDOWN_MS,
  ENDLESS_CHARGE_TAP_REDUCE,
  ENDLESS_BOSS_HP_AT_T1,
  ENDLESS_BOSS_HP_AT_T7,
  ENDLESS_LATE_DAMAGE_PER_TIER,
  ENDLESS_LATE_HEALTH_PER_TIER,
  beginEndlessRun,
  endlessBossDraft,
  endlessClockMs,
  endlessDoOrDieMs,
  endlessKillerCount,
  endlessMaxStartTier,
  endlessWavePlan,
  isEndlessKiller,
  scaleEndlessEnemy,
  applyEndlessDepthStunResist,
  type EndlessBoon,
  type EndlessCurse,
  type EndlessLocation,
  type EndlessMode,
} from "../../game/src/raid/endless";
import { endlessFightConfig, endlessSourceUnit, ENDLESS_THROW_INTERVAL_S } from "../../game/src/raid/endlessFight";
import { buildEndlessStageMechanics } from "../../game/src/raid/endlessMechanics";
import {
  ENDLESS_BRAIN_DROP_CHANCE,
  ENDLESS_LOCATION_RAID,
  ENDLESS_ORDINARY_PRIZE_SHARE,
  ENDLESS_ZWAMP_ODDS,
  ENDLESS_ZWAMP_PITY_TIER,
  ENDLESS_ZWAMP_SURE_TIER,
  endlessExpectedZwamps,
  endlessMilestoneRewards,
  rollEndlessBossLoot,
  rollEndlessFloorLoot,
  rollEndlessLocationZombie,
  type EndlessBossLoot,
} from "../../game/src/raid/endlessLoot";
import {
  ENDLESS_CRYPT_SLOTS,
  ENDLESS_EXPANSION_SIZE,
  ENDLESS_PERK_TIER,
  ENDLESS_SHED_SLOTS,
} from "../../game/src/raid/endlessPerks";
import { endlessGoldReward } from "../../game/src/raid/endlessRunRules";
import { countHitDamage } from "../../game/src/raid/countSlam";
import { DO_OR_DIE_HASTE, DO_OR_DIE_DAMAGE } from "../../game/src/raid/BattleSim";
import { RAID_ZOMBIE_DROPS } from "../../game/src/raid/zombieDrops";
import { ARMY_CAP } from "../../game/src/raid/RaidCatalog";
import { DR_GROUNDHOG } from "../../game/src/epicBoss/catalog";
import type { EndlessData, EndlessLootRow, EndlessReward, EndlessTierRow } from "../../src/data/endlessTypes";

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = resolve(HERE, "../../game");

const MODE: EndlessMode = "endless";
const FIGHTS = ENDLESS_FIGHTS_PER_LOCATION;
/** Tiers shown in the per-tier table. Boss loot stops changing at T10; the ramp keeps going. */
const TABLE_TIERS = 12;
/** Week seeds sampled to see every boon, curse and enemy the weekly draws can produce. */
const SAMPLE_WEEKS = 200;

const round = (n: number, d = 0) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};
const waveOf = (tier: number, floor: number) => (tier - 1) * FIGHTS + floor;

// ---- Display names the game only has as UI copy ------------------------------------------
// Boon and curse card titles live in the boss screen's (DOM) module, so read them out of its
// source rather than importing it. `${pct}`, `${String(choice.count)}` and `${String(choice.stat)}`
// are filled from the draft entry, exactly as the card does.
const SCREEN_SRC = readFileSync(join(GAME, "src/ui/panels/endlessBossScreen.ts"), "utf8");
function cardCopy(fn: "boonCard" | "curseCard"): Record<string, { title: string | null; text: string }> {
  const start = SCREEN_SRC.indexOf(`function ${fn}(`);
  if (start < 0) throw new Error(`${fn} not found in endlessBossScreen.ts`);
  const body = SCREEN_SRC.slice(start, SCREEN_SRC.indexOf("\n}\n", start));
  const out: Record<string, { title: string | null; text: string }> = {};
  const re = /case "([\w-]+)": return \{\s*title: ("[^"]*"|[^,]+),\s*text: ("[^"]*"|`[^`]*`)/g;
  for (const [, kind, title, text] of body.matchAll(re)) {
    out[kind] = { title: title.startsWith('"') ? title.slice(1, -1) : null, text: text.slice(1, -1) };
  }
  return out;
}
const BOON_COPY = cardCopy("boonCard");
const CURSE_COPY = cardCopy("curseCard");
function fillCopy(text: string, entry: Record<string, unknown>): string {
  return text
    .replace(/\$\{pct\}/g, typeof entry.percent === "number" ? `${entry.percent}%` : "")
    .replace(/\$\{String\(choice\.(\w+)\)\}/g, (_, k: string) => String(entry[k]));
}
function boonLabel(boon: EndlessBoon): { name: string; text: string } {
  if (boon.kind in ENDLESS_BUILD_BOONS) {
    const b = ENDLESS_BUILD_BOONS[boon.kind as keyof typeof ENDLESS_BUILD_BOONS];
    return { name: b.name, text: b.text };
  }
  const copy = BOON_COPY[boon.kind];
  if (!copy) throw new Error(`no boss-screen copy for boon ${boon.kind}`);
  return { name: copy.title ?? "Loaned Special", text: fillCopy(copy.text, boon as Record<string, unknown>) };
}
function curseLabel(curse: EndlessCurse): { name: string; text: string } {
  const copy = CURSE_COPY[curse.kind];
  if (!copy?.title) throw new Error(`no boss-screen copy for curse ${curse.kind}`);
  return { name: copy.title, text: fillCopy(copy.text, curse as Record<string, unknown>) };
}

/** Location mechanic keys (ENDLESS_LOCATION_MECHANICS / plan cooldowns) to player-facing names.
 *  A key missing here fails the build, so a new mechanic cannot slip in unnamed. */
const MECHANIC_LABEL: Record<string, string> = {
  "carrot-wall": "Carrot wall",
  "smoke-bomb-teleport": "Smoke bomb",
  laser: "Saucer laser",
  summons: "Beam-ins",
  "pixel-fire": "Pixel fire",
  "turn-zombie": "Turning zombies",
  "mirrored-attack-speed": "Mirrored attack speed",
  "beam-walk-in": "Beamed walk-in bosses",
};
const mechanicLabel = (key: string) => {
  const label = MECHANIC_LABEL[key];
  if (!label) throw new Error(`unnamed Endless mechanic "${key}" (add it to MECHANIC_LABEL)`);
  return label;
};

// ---- Loot tables, read back by sweeping the game's own rolls -----------------------------
// Every row's weights are whole percentages summing to 100 (endlessLootWeightTotal), so 100
// evenly spaced rolls land on each row exactly `weight` times.
const ROLLS = Array.from({ length: 100 }, (_, i) => (i + 0.5) / 100);
function tally(results: EndlessBossLoot[]): EndlessLootRow[] {
  const rows = new Map<string, EndlessLootRow>();
  for (const r of results) {
    const key = r.kind === "boost" ? r.key : null;
    const name = r.kind === "item" ? "Decoration" : r.name;
    const id = `${key}:${name}:${r.quantity}`;
    const row = rows.get(id) ?? { key, name, quantity: r.quantity, chance: 0 };
    row.chance = round(row.chance + 1 / results.length, 4);
    rows.set(id, row);
  }
  return [...rows.values()];
}
const bossRows = (tier: number) =>
  // swampRoll 1 and one Zwamp already had: the main roll alone, no Zwamp Thing.
  tally(ROLLS.map((roll) => rollEndlessBossLoot(tier, ENDLESS_FIRST_LOCATION, roll, 0, 1, 1)[0]));
const floorRows = (tier: number) => tally(ROLLS.map((roll) => rollEndlessFloorLoot(tier, roll)));
const sameRows = (a: EndlessLootRow[], b: EndlessLootRow[]) => JSON.stringify(a) === JSON.stringify(b);

const toReward = (r: EndlessBossLoot): EndlessReward => ({
  kind: r.kind,
  name: r.name,
  key: "key" in r && typeof r.key === "string" ? r.key : null,
  quantity: r.quantity,
});

export function extractEndless(): EndlessData {
  // ---- Boons and curses: every option the weekly drafts can offer ------------------------
  const boonSeen = new Map<string, EndlessBoon>();
  const curseSeen = new Map<string, EndlessCurse>();
  for (let week = 0; week < SAMPLE_WEEKS; week++) {
    for (let tier = 1; tier <= 10; tier++) {
      const draft = endlessBossDraft(MODE, waveOf(tier, FIGHTS), String(week), ENDLESS_FIRST_LOCATION, false);
      for (const b of draft.boons) boonSeen.set(b.kind === "temporary-zombie" ? b.kind : JSON.stringify(b), b);
      for (const c of draft.curses) curseSeen.set(JSON.stringify(c), c);
    }
  }
  const buildOrder = Object.keys(ENDLESS_BUILD_BOONS);
  const boonRank = (b: EndlessBoon) => {
    const i = buildOrder.indexOf(b.kind);
    return i >= 0 ? i : buildOrder.length + ["deployment", "opening-deploy", "revive-headless", "temporary-zombie"].indexOf(b.kind);
  };
  const boons = [...boonSeen.values()].sort((a, b) => boonRank(a) - boonRank(b)).map(boonLabel);
  const curses = [...curseSeen.values()].map(curseLabel);

  // ---- Locations ---------------------------------------------------------------------------
  const locations = ENDLESS_LOCATIONS.map((loc: EndlessLocation) => {
    const raidId = ENDLESS_LOCATION_RAID[loc];
    const stop = { location: loc, modifier: null };
    // Mechanics and their cooldowns, as each floor's plan sets them (T1; T7 adds Alien's beams).
    const floor1 = endlessWavePlan(MODE, waveOf(1, 1), stop).mechanicCooldownsMs;
    const floor2 = endlessWavePlan(MODE, waveOf(1, 2), stop).mechanicCooldownsMs;
    const lateF1 = endlessWavePlan(MODE, waveOf(ENDLESS_ALIEN_WALK_IN_TIER, 1), stop).mechanicCooldownsMs;
    const keys = [...new Set([...ENDLESS_LOCATION_MECHANICS[loc].mechanics, ...Object.keys(floor1), ...Object.keys(floor2)])];
    const mechanics = keys.map((key) => ({
      key,
      label: mechanicLabel(key),
      cooldownMs: [floor1[key] ?? null, floor2[key] ?? null] as [number | null, number | null],
    }));
    if (lateF1["beam-walk-in"] && !keys.includes("beam-walk-in")) {
      mechanics.push({ key: "beam-walk-in", label: mechanicLabel("beam-walk-in"), cooldownMs: [lateF1["beam-walk-in"], lateF1["beam-walk-in"]] });
    }
    // Enemy pool: everything its floors field across the sampled weeks, minus the bosses.
    const firstTier = new Map<string, number>();
    for (let tier = TABLE_TIERS; tier >= 1; tier--) {
      for (const floor of [1, 2]) {
        for (let week = 0; week < 40; week++) {
          for (const key of endlessWavePlan(MODE, waveOf(tier, floor), stop, String(week)).enemyKeys) {
            if (!isEndlessKiller(key)) firstTier.set(key, tier);
          }
        }
      }
    }
    const enemies = [...firstTier].map(([key, fromTier]) => ({ key, fromTier })).sort((a, b) => a.fromTier - b.fromTier || a.key.localeCompare(b.key));
    // Rare zombies: one roll at the invasion's ordinary rate, then a pick among its prizes.
    const N = 6000;
    const shares = new Map<string, { key: string; name: string; share: number }>();
    for (let i = 0; i < N; i++) {
      const hit = rollEndlessLocationZombie(loc, 0, (i + 0.5) / N);
      if (!hit || hit.kind !== "zombie") continue;
      const s = shares.get(hit.key) ?? { key: hit.key, name: hit.name, share: 0 };
      s.share += 1 / N;
      shares.set(hit.key, s);
    }
    const decorations = [...new Set(Array.from({ length: 400 }, (_, i) => {
      for (const roll of ROLLS) {
        const r = rollEndlessBossLoot(1, loc, roll, (i + 0.5) / 400, 1, 1)[0];
        if (r.kind === "item") return r.name;
      }
      return null;
    }).filter((n): n is string => !!n))];
    // Modifiers the route never offers here (Alien keeps its authored drip).
    const offered = new Set<string>();
    for (let week = 0; week < SAMPLE_WEEKS; week++) {
      for (const from of ENDLESS_LOCATIONS) {
        for (const opt of endlessBossDraft(MODE, waveOf(2, FIGHTS), String(week), from).locations) {
          if (opt.location === loc && opt.modifier) offered.add(opt.modifier);
        }
      }
    }
    const perched = ENDLESS_PERCHED_BOSS[loc] ?? null;
    return {
      id: loc,
      name: ENDLESS_LOCATION_NAMES[loc],
      raidId,
      perchedBoss: perched,
      throwIntervalS: perched ? ENDLESS_THROW_INTERVAL_S[perched] ?? null : null,
      walkIns: [...ENDLESS_WALK_IN_POOL[loc]],
      walkInsFromTier: loc === "alien"
        ? ENDLESS_ALIEN_WALK_IN_TIER
        : Math.min(...Array.from({ length: TABLE_TIERS }, (_, i) => i + 1).filter((t) => endlessKillerCount(t, 1) + endlessKillerCount(t, 2) > 0)),
      mechanics,
      enemies,
      strength: ENDLESS_LOCATION_STRENGTH[loc] ?? null,
      rareRate: RAID_ZOMBIE_DROPS[raidId]?.rate ?? 0,
      rareZombies: [...shares.values()].map((s) => ({ ...s, share: round(s.share, 4) })),
      decorations,
      excludedModifiers: Object.keys(ENDLESS_MODIFIERS).filter((m) => !offered.has(m)),
    };
  });

  // ---- Per-tier table ----------------------------------------------------------------------
  const run = beginEndlessRun(MODE, [], "0", 1);
  const baseline = endlessSourceUnit("FarmStageActorFarmhand");
  if (!baseline) throw new Error("FarmStageActorFarmhand missing from enemy_stats.json");
  const tiers: EndlessTierRow[] = Array.from({ length: TABLE_TIERS }, (_, i) => {
    const tier = i + 1;
    const plan = endlessWavePlan(MODE, waveOf(tier, 1));
    // An average-shape line enemy: shapes left out, so the shape is 1 either way.
    const line = scaleEndlessEnemy(baseline, plan, [], {});
    const boss = endlessFightConfig({ ...run, nextWave: waveOf(tier, FIGHTS) }, ENDLESS_UNLOCK_LEVEL.endless);
    const g = boss.enemyUnits[0];
    const hit = countHitDamage(g);
    const launch = boss.bossSpecials.find((s) => s.name === "launch");
    const alienPlan = endlessWavePlan(MODE, waveOf(tier, 1), { location: "alien", modifier: null });
    const reinforcement = buildEndlessStageMechanics(alienPlan).reinforcementTemplate?.sourceKey ?? null;
    const goldThrough = endlessGoldReward(waveOf(tier, FIGHTS));
    return {
      tier,
      damageScale: round(plan.damageScale, 3),
      healthScale: round(plan.healthScale, 3),
      lineHp: line.maxHp,
      lineDps: round(countHitDamage(line) / (line.attackCooldownMs / 1000)),
      walkInsFloor1: endlessKillerCount(tier, 1),
      walkInsFloor2: endlessKillerCount(tier, 2),
      alienWalkIns: tier >= ENDLESS_ALIEN_WALK_IN_TIER,
      alienReinforcement: reinforcement,
      stunResist: round(applyEndlessDepthStunResist({ ...line, stunResist: 0 }, tier).stunResist ?? 0, 4),
      groundhog: {
        hp: g.maxHp,
        hit: Math.round(hit),
        dps: round(hit / (g.attackCooldownMs / 1000)),
        slam: g.charge?.damage ?? null,
        launch: launch?.damage ?? null,
      },
      gold: goldThrough - (tier > 1 ? endlessGoldReward(waveOf(tier - 1, FIGHTS)) : 0),
      goldThrough,
      zwampChance: tier >= ENDLESS_ZWAMP_SURE_TIER ? 1 : ENDLESS_ZWAMP_ODDS[tier] ?? 0,
      milestones: endlessMilestoneRewards(MODE, tier).map(toReward),
    };
  });

  // ---- Loot ---------------------------------------------------------------------------------
  const bossLoot: { tier: number; rows: EndlessLootRow[] }[] = [];
  let bossLootCapTier = 1;
  for (let tier = 1; tier <= TABLE_TIERS; tier++) {
    const rows = bossRows(tier);
    if (bossLoot.length && sameRows(bossLoot[bossLoot.length - 1].rows, rows)) continue;
    bossLoot.push({ tier, rows });
    bossLootCapTier = tier;
  }
  const floorLoot: { fromTier: number; toTier: number | null; rows: EndlessLootRow[] }[] = [];
  for (let tier = 1; tier <= TABLE_TIERS; tier++) {
    const rows = floorRows(tier);
    const last = floorLoot[floorLoot.length - 1];
    if (last && sameRows(last.rows, rows)) continue;
    if (last) last.toTier = tier - 1;
    floorLoot.push({ fromTier: tier, toTier: null, rows });
  }

  // Depth gold per fight: one floor and one boss at T1.
  const floorGold = endlessGoldReward(1);
  const bossGold = endlessGoldReward(FIGHTS) - endlessGoldReward(FIGHTS - 1);

  const floorSpec = (floor: number) => {
    const plan = endlessWavePlan(MODE, waveOf(1, floor));
    const alien = endlessWavePlan(MODE, waveOf(1, floor), { location: "alien", modifier: null });
    return {
      floor,
      label: floor === FIGHTS ? "Boss" : floor === 1 ? "Normal" : "Advanced",
      clockMs: endlessClockMs(plan),
      alienClockMs: plan.bossGate ? null : endlessClockMs(alien),
      doOrDieMs: endlessDoOrDieMs(plan),
      enemies: plan.bossGate ? null : ENDLESS_FLOOR_ENEMIES[floor - 1],
    };
  };

  const startTiers: { level: number; tier: number }[] = [];
  for (let level = ENDLESS_UNLOCK_LEVEL.endless; level <= 60; level++) {
    const tier = endlessMaxStartTier(MODE, level);
    if (!startTiers.length || startTiers[startTiers.length - 1].tier !== tier) startTiers.push({ level, tier });
  }

  return {
    nightmareLive: ENDLESS_NIGHTMARE_LIVE,
    unlockLevel: ENDLESS_UNLOCK_LEVEL.endless,
    entryCostBrains: ENDLESS_ENTRY_COST.endless,
    armyCap: ARMY_CAP,
    fightsPerTier: FIGHTS,
    firstLocation: ENDLESS_LOCATION_NAMES[ENDLESS_FIRST_LOCATION],
    startTiers,
    doOrDie: { haste: DO_OR_DIE_HASTE, damage: DO_OR_DIE_DAMAGE },
    floors: [1, 2, 3].map(floorSpec),
    modifiers: Object.entries(ENDLESS_MODIFIERS).map(([id, m]) => ({ id, name: m.name, description: m.description })),
    locations,
    boons,
    curses,
    loanedSpecials: ENDLESS_TEMPORARY_ZOMBIES.map((z) => ({ key: z.key, name: z.name })),
    draftRerolls: ENDLESS_DRAFT_REROLLS,
    maxDeployReduction: ENDLESS_MAX_DEPLOY_REDUCTION,
    maxOpeningDeploy: ENDLESS_MAX_OPENING_DEPLOY,
    headlessCurseMin: ENDLESS_HEADLESS_CURSE_MIN,
    stunResistPerTier: ENDLESS_STUN_RESIST_PER_TIER,
    groundhog: {
      id: DR_GROUNDHOG.id,
      name: DR_GROUNDHOG.name,
      slamFromTier: ENDLESS_BOSS_SLAM_TIER,
      launchFromTier: ENDLESS_BOSS_LAUNCH_TIER,
      launchTargets: ENDLESS_BOSS_LAUNCH_TARGETS,
      launchCooldownMs: ENDLESS_BOSS_LAUNCH_COOLDOWN_MS,
      tapReduce: ENDLESS_CHARGE_TAP_REDUCE,
      hpT1: ENDLESS_BOSS_HP_AT_T1,
      hpT7: ENDLESS_BOSS_HP_AT_T7,
      lateDamagePerTier: ENDLESS_LATE_DAMAGE_PER_TIER,
      lateHealthPerTier: ENDLESS_LATE_HEALTH_PER_TIER,
    },
    tiers,
    floorGold,
    bossGold,
    brainChance: ENDLESS_BRAIN_DROP_CHANCE,
    ordinaryPrizeShare: ENDLESS_ORDINARY_PRIZE_SHARE,
    zwamp: {
      key: "ZombieActorZwampThing",
      odds: Object.entries(ENDLESS_ZWAMP_ODDS).map(([tier, chance]) => ({ tier: Number(tier), chance })),
      pityTier: ENDLESS_ZWAMP_PITY_TIER,
      sureTier: ENDLESS_ZWAMP_SURE_TIER,
      expectedThroughSure: round(endlessExpectedZwamps(ENDLESS_ZWAMP_SURE_TIER), 2),
    },
    bossLoot,
    bossLootCapTier,
    floorLoot,
    perks: {
      cryptTier: ENDLESS_PERK_TIER.crypt,
      cryptSlots: ENDLESS_CRYPT_SLOTS,
      shedTier: ENDLESS_PERK_TIER.shed,
      shedSlots: ENDLESS_SHED_SLOTS,
      expansionTier: ENDLESS_PERK_TIER.expansion,
      expansionSize: ENDLESS_EXPANSION_SIZE,
      veterancyTier: ENDLESS_PERK_TIER.veterancy,
    },
    nightmare: ENDLESS_NIGHTMARE_LIVE
      ? { unlockLevel: ENDLESS_UNLOCK_LEVEL.nightmare, entryCostBrains: ENDLESS_ENTRY_COST.nightmare }
      : null,
  };
}
