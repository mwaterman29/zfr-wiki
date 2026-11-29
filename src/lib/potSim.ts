// Zombie Pot combine simulator. Runs the game's OWN combine functions in the
// browser (they are pure, no Pixi), so the outcome matches the real pot exactly.
//
// Manual mode has no owned-zombie instance ids, so the tier-5 special roll can't
// be resolved for a specific pair - we report both branches instead (the 75%
// deterministic species and the 25% special). A future save-import mode can feed
// real ids into createCombineRandom to resolve the actual roll.
import {
  selectCombineSpecies,
  COMBINE_SPECIAL_LEVEL,
  COMBINE_SPECIAL_CHANCE,
  type CombineSpeciesParent,
} from "../../game/src/zombie/combineSpecies";
import { combineMasks, mutationBonus } from "../../game/src/zombie/mutations";
import { zombieByKey, mutations as MUTATIONS, combat } from "../data";
import type { Zombie } from "../data/types";

export { COMBINE_SPECIAL_LEVEL, COMBINE_SPECIAL_CHANCE };

export interface SimParent {
  key: string; // species (a roster zombie key)
  mask: number; // its mutation bitmask (sum of mutation .bit values)
}
export interface SimGraves {
  blue: boolean;
  red: boolean;
}

export interface SimOutcome {
  key: string; // result species key
  zombie: Zombie | undefined;
  /** Mutations the child is certain to carry (every slot without a clash). */
  childMask: number;
  /** Same-slot clashes: each is a coin flip between the two parents' mutations. */
  clashes: { a: number; b: number }[];
  /** Every child the coin flips can produce, as mutation masks (1 when nothing clashes). */
  variants: number[];
  bonus: { str: number; con: number; dex: number }; // flat mutation add, certain part only
}
export interface SimResult {
  valid: boolean;
  error?: string;
  base: SimOutcome; // the deterministic (special-miss) result - 75%+
  special?: SimOutcome; // present only when an eligible special roll differs
  chance: number; // special-roll chance (when `special` is set)
  minutes: number; // combine duration
  monolithMinutes: number;
  promotion?: string; // short label for how the species changed vs slot 1
}

const isHeadless = (key: string): boolean => zombieByKey[key]?.group === "Headless";

function parentTraits(p: SimParent): CombineSpeciesParent {
  const z = zombieByKey[p.key];
  return { key: z.key, group: z.group, className: z.className, isSpecial: z.category === "special" };
}

// A same-slot clash is a coin flip, seeded by the two parents' ids (combineSpecies
// createMutationRandom), so one pair always gives the same child but the sim, which has no
// ids, can't tell which. combineMasks draws once per clashing slot, in slot order: feeding it
// fixed draws enumerates every child the pair can produce.
function outcomeFor(key: string, maskA: number, maskB: number): SimOutcome {
  const headless = isHeadless(key);
  const low = combineMasks(maskA, maskB, headless, () => 0);
  const high = combineMasks(maskA, maskB, headless);
  const contested = low ^ high;
  const certain = low & high;
  const clashCount = (() => {
    let n = 0;
    const probe = () => (n++, 1);
    combineMasks(maskA, maskB, headless, probe);
    return n;
  })();
  const variants: number[] = [];
  for (let combo = 0; combo < 1 << clashCount; combo++) {
    let i = 0;
    variants.push(combineMasks(maskA, maskB, headless, () => ((combo >> i++) & 1 ? 0 : 1)));
  }
  const clashes: { a: number; b: number }[] = [];
  const lowOnly = low & contested;
  const highOnly = high & contested;
  for (const m of MUTATIONS) {
    if (m.bit && (lowOnly & m.bit) === m.bit) {
      const rival = MUTATIONS.find((o) => o.slot === m.slot && o.bit && (highOnly & o.bit) === o.bit);
      if (rival) clashes.push({ a: m.bit, b: rival.bit });
    }
  }
  return { key, zombie: zombieByKey[key], childMask: certain, clashes, variants: [...new Set(variants)], bonus: mutationBonus(certain, key) };
}

function promotionLabel(resultKey: string, slot1Key: string): string | undefined {
  if (resultKey === slot1Key) return undefined;
  const z = zombieByKey[resultKey];
  const cls = z?.className;
  if (cls === "Special") return "tier-5 Special";
  if (cls === "Silver") return "Silver (tier 4)";
  if (cls === "Red") return "Red (tier 3)";
  if (cls === "Blue") return "Blue (tier 2)";
  return "promoted";
}

/** Bit -> mutation lookup for decoding a mask into its mutations. */
export function mutationsInMask(mask: number) {
  return MUTATIONS.filter((m) => (mask & m.bit) === m.bit && m.bit !== 0);
}

export function simulateCombine(pa: SimParent, pb: SimParent, level: number, graves: SimGraves): SimResult {
  const cm = combat.combine;
  const minutes = Math.round(cm.potDurationMs / 60000);
  const monolithMinutes = Math.round((cm.potDurationMs * cm.monolithMult) / 60000);
  const blank: SimResult = { valid: false, base: outcomeFor(pa.key, pa.mask, pb.mask), chance: cm.specialChance, minutes, monolithMinutes };

  const a = parentTraits(pa);
  const b = parentTraits(pb);
  // Any zombie fits slot 2, a Special included: slot 2 only donates its mutations and is
  // used up (ZombiePot.start, selectCombineSpecies).

  // The ladder only ever asks about the Blue and Red graves (Silver is gated on level).
  const hasGrave = (color: "Blue" | "Red" | "Silver" | "Obsidian") => (color === "Blue" ? graves.blue : color === "Red" ? graves.red : false);
  // Two deterministic passes: force the special roll to miss, then to hit.
  const missKey = selectCombineSpecies(a, b, level, () => 1, hasGrave);
  const hitKey = selectCombineSpecies(a, b, level, () => 0, hasGrave);
  if (!missKey) return { ...blank, error: "This pair can't be combined." };

  const base = outcomeFor(missKey, pa.mask, pb.mask);
  const result: SimResult = {
    valid: true,
    base,
    chance: cm.specialChance,
    minutes,
    monolithMinutes,
    promotion: promotionLabel(missKey, pa.key),
  };
  if (hitKey && hitKey !== missKey) {
    result.special = outcomeFor(hitKey, pa.mask, pb.mask);
  }
  return result;
}
