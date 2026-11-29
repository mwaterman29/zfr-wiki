import { Fragment } from "react";
import { Link } from "react-router-dom";
import { PageHeader, Section, Panel, KeyRow } from "../components/ui/layout";
import { PageIcon } from "../components/PageIcon";
import { SourceCite } from "../components/ui/SourceCite";
import { BoostChip, EnemyChip, EpicBossChip, PlaceableChip, RaidChip, ZombieChip } from "../components/entities";
import { placeables } from "../data";
import type { EndlessData, EndlessLootRow, EndlessReward } from "../data/endlessTypes";
import endlessJson from "../data/generated/endless.json";
import { num, pct } from "../lib/format";

const e = endlessJson as unknown as EndlessData;

const secs = (ms: number | null | undefined) => (ms == null ? "-" : `${Math.round(ms / 1000)}s`);
const mult = (m: number) => `×${+m.toFixed(2)}`;
const dash = <span className="text-muted">-</span>;
const placeableKeyByName = Object.fromEntries(placeables.map((p) => [p.name, p.key]));
const MODIFIER_NAME = Object.fromEntries(e.modifiers.map((m) => [m.id, m.name]));

function LootName({ row }: { row: EndlessLootRow }) {
  return (
    <span className="inline-flex items-center gap-1">
      {row.key ? <BoostChip k={row.key} /> : row.name}
      {row.quantity > 1 && <span className="text-muted">×{row.quantity}</span>}
    </span>
  );
}

function RewardChip({ r }: { r: EndlessReward }) {
  if (r.kind === "zombie" && r.key) return <ZombieChip k={r.key} />;
  if (r.kind === "boost" && r.key)
    return (
      <span className="inline-flex items-center gap-1">
        <BoostChip k={r.key} />
        {r.quantity > 1 && <span className="text-muted">×{r.quantity}</span>}
      </span>
    );
  if (r.kind === "brains") return <span>{r.quantity} {r.quantity === 1 ? "brain" : "brains"}</span>;
  return <span>{r.name}</span>;
}

/** Loot tables as one matrix: a row per reward, a column per tier (or tier band). */
function LootMatrix({ columns }: { columns: { label: string; rows: EndlessLootRow[] }[] }) {
  const ids: { id: string; row: EndlessLootRow }[] = [];
  for (const c of columns)
    for (const r of c.rows) {
      const id = `${r.key}:${r.name}:${r.quantity}`;
      if (!ids.some((x) => x.id === id)) ids.push({ id, row: r });
    }
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="data-table">
        <thead>
          <tr>
            <th>Reward</th>
            {columns.map((c) => (
              <th key={c.label} className="text-right">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ids.map(({ id, row }) => (
            <tr key={id}>
              <td>
                <LootName row={row} />
              </td>
              {columns.map((c) => {
                const hit = c.rows.find((r) => `${r.key}:${r.name}:${r.quantity}` === id);
                return (
                  <td key={c.label} className="text-right tabular">
                    {hit ? pct(hit.chance, 0) : dash}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EndlessPage() {
  const boss = e.floors.find((f) => f.floor === e.fightsPerTier)!;
  const lastTier = e.tiers[e.tiers.length - 1];
  const lastMilestone = e.perks.veterancyTier;
  return (
    <div>
      <PageHeader
        title="Endless Mode"
        icon={<PageIcon to="/endless" />}
        kicker={`Level ${e.unlockLevel} · ${e.entryCostBrains} brain a run`}
      >
        <p>
          A run of fights against enemies that get stronger every tier. A tier is {e.fightsPerTier} fights at one location: a
          normal floor, an advanced floor, then <EpicBossChip id={e.groundhog.id} />. After each boss you take a boon, a curse and
          the next location. The run lasts until the army loses a fight or you end it.
        </p>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Panel>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">The basics</h2>
            <KeyRow label="Unlocks at">Level {e.unlockLevel}</KeyRow>
            <KeyRow label="Entry">
              {e.entryCostBrains} {e.entryCostBrains === 1 ? "brain" : "brains"}
            </KeyRow>
            <KeyRow label="Free runs">First each UTC day</KeyRow>
            <KeyRow label="Army">Up to {e.armyCap} zombies</KeyRow>
            <KeyRow label="First tier">{e.firstLocation}, no modifier</KeyRow>
          </Panel>
          <Panel>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Starting tier</h2>
            {e.startTiers.map((s) => (
              <KeyRow key={s.tier} label={`Level ${s.level}`}>
                T{s.tier}
              </KeyRow>
            ))}
            <p className="mt-2 text-xs text-muted">
              Starting later drafts a boon and a curse for each skipped tier first. The run's first boss win pays the skipped
              tiers' boss rolls, first-clear rewards and depth gold, and the run counts for the leaderboards from then on.
            </p>
          </Panel>
        </div>

        <div>
          <Section title="Floors">
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Floor</th>
                    <th className="text-right">Enemies</th>
                    <th className="text-right">Clock</th>
                    <th className="text-right">Alien Landing</th>
                    <th className="text-right">Do or Die</th>
                  </tr>
                </thead>
                <tbody>
                  {e.floors.map((f) => (
                    <tr key={f.floor}>
                      <td className="font-medium">
                        {f.floor}. {f.label}
                      </td>
                      <td className="text-right tabular">{f.enemies ?? e.groundhog.name}</td>
                      <td className="text-right tabular">{secs(f.clockMs)}</td>
                      <td className="text-right tabular">{f.alienClockMs ? secs(f.alienClockMs) : dash}</td>
                      <td className="text-right tabular">{secs(f.doOrDieMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 max-w-3xl list-disc space-y-1 pl-5 text-sm leading-relaxed text-text">
              <li>Enemies come out one at a time, except at Alien Landing, which sends a swarm of 20.</li>
              <li>
                Floor 2 adds the location's own invasion boss, perched at the back throwing projectiles, who comes down to fight
                last. His special moves only happen on this floor.
              </li>
              <li>Floor {boss.floor} is {e.groundhog.name} alone, with no modifier and no location mechanics.</li>
              <li>
                When the clock runs out the fight goes into Do or Die: enemies attack {e.doOrDie.haste}× as fast and hit{" "}
                {e.doOrDie.damage}× as hard. Running that out too is a loss.
              </li>
            </ul>
            <div className="mt-2">
              <SourceCite file="src/raid/endless.ts" label="endlessWavePlan" />
            </div>
          </Section>

          <Section title="Locations">
            <p className="mb-3 max-w-3xl text-sm leading-relaxed text-text">
              After each boss you choose between two other locations, each with a modifier. The choices, enemy rosters and drafts
              come from the week's seed (Monday 00:00 UTC), so everyone sees the same options in the same week, and a run keeps the
              week it started in.
            </p>
            <div className="grid gap-4 xl:grid-cols-2">
              {e.locations.map((l) => (
                <Panel key={l.id}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="font-semibold">{l.name}</h3>
                    <RaidChip id={l.raidId} />
                  </div>
                  <KeyRow label="Floor 2 boss">
                    {l.perchedBoss ? (
                      <span className="inline-flex items-center gap-1">
                        <EnemyChip k={l.perchedBoss} />
                        {l.throwIntervalS && <span className="text-xs text-muted">throws every {l.throwIntervalS}s</span>}
                      </span>
                    ) : (
                      "Saucer laser and beam-ins"
                    )}
                  </KeyRow>
                  {l.mechanics.map((m) => (
                    <KeyRow key={m.key} label={m.label}>
                      {m.cooldownMs[0] == null && m.cooldownMs[1] == null
                        ? "Floors 1-2"
                        : m.cooldownMs.map((c, i) => (c == null ? null : `F${i + 1} ${secs(c)}`)).filter(Boolean).join(" · ")}
                    </KeyRow>
                  ))}
                  {l.strength && (
                    <KeyRow label="Floor enemies">
                      {l.strength.damage !== 1 && `${mult(l.strength.damage)} damage`}
                      {l.strength.hp !== 1 && ` ${mult(l.strength.hp)} health`}
                    </KeyRow>
                  )}
                  {l.excludedModifiers.length > 0 && (
                    <KeyRow label="Never offered">{l.excludedModifiers.map((m) => MODIFIER_NAME[m] ?? m).join(", ")}</KeyRow>
                  )}
                  <div className="mt-2 text-xs uppercase tracking-wide text-muted">Enemies</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {l.enemies.map((en) => (
                      <span key={en.key} className="inline-flex items-center gap-1">
                        <EnemyChip k={en.key} />
                        {en.fromTier > 1 && <span className="text-xs text-muted">T{en.fromTier}+</span>}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 text-xs uppercase tracking-wide text-muted">Walk-in bosses from T{l.walkInsFromTier}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {l.walkIns.map((k) => (
                      <EnemyChip key={k} k={k} />
                    ))}
                  </div>
                  <div className="mt-2 text-xs uppercase tracking-wide text-muted">
                    Rare zombies · {pct(l.rareRate, 1)} a win
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {l.rareZombies.map((z) => (
                      <span key={z.key} className="inline-flex items-center gap-1">
                        <ZombieChip k={z.key} />
                        {l.rareZombies.length > 1 && <span className="text-xs text-muted">{pct(z.share, 0)}</span>}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 text-xs uppercase tracking-wide text-muted">Boss decorations</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {l.decorations.map((d) =>
                      placeableKeyByName[d] ? <PlaceableChip key={d} k={placeableKeyByName[d]} /> : <span key={d} className="chip">{d}</span>
                    )}
                  </div>
                </Panel>
              ))}
            </div>
            <p className="mt-3 max-w-3xl text-xs text-muted">
              Walk-in bosses fight in the line as strong ordinary enemies, with no throws or special moves. Alien Landing's are
              beamed down by the saucer instead. The rare zombie share is which prize a hit pays.
            </p>
            <div className="mt-2">
              <SourceCite file="src/raid/endlessLoot.ts" label="rollEndlessLocationZombie" />
            </div>
          </Section>

          <Section title="Modifiers">
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Modifier</th>
                    <th>Effect</th>
                  </tr>
                </thead>
                <tbody>
                  {e.modifiers.map((m) => (
                    <tr key={m.id}>
                      <td className="font-medium">{m.name}</td>
                      <td className="text-muted">{m.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">Modifiers apply to floors 1 and 2. {e.groundhog.name} is the same fight everywhere.</p>
          </Section>

          <Section title={e.groundhog.name}>
            <ul className="max-w-3xl list-disc space-y-1 pl-5 text-sm leading-relaxed text-text">
              <li>Falls from the sky, then bites. Any stun interrupts him, and a move he is casting is lost.</li>
              <li>
                Launch{e.groundhog.launchFromTier > 1 ? ` from T${e.groundhog.launchFromTier}` : ""}: the front{" "}
                {e.groundhog.launchTargets} zombies each take half a hit and are thrown to the back, every{" "}
                {secs(e.groundhog.launchCooldownMs)}. A stun during the wind-up stops it.
              </li>
              <li>
                Slam from T{e.groundhog.slamFromTier}: a wind-up, then a heavy hit on the front zombie. Stuns break it, a timed Block
                reduces it, and each tap on him takes {pct(e.groundhog.tapReduce, 0)} off, down to half.
              </li>
              <li>
                His health climbs from {num(e.groundhog.hpT1)} at T1 to {num(e.groundhog.hpT7)} at T7 in equal steps. Past T7 every
                enemy gains ×{e.groundhog.lateDamagePerTier} damage and ×{e.groundhog.lateHealthPerTier} health a tier.
              </li>
            </ul>
          </Section>

          <Section title="Scaling by tier">
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="text-right">Tier</th>
                    <th className="text-right">Enemy damage</th>
                    <th className="text-right">Enemy health</th>
                    <th className="text-right" title="An average line enemy on the tier's first floor">
                      Line HP
                    </th>
                    <th className="text-right" title="An average line enemy on the tier's first floor">
                      Line DPS
                    </th>
                    <th className="text-right" title="Walk-in bosses on floor 1 / floor 2">
                      Walk-ins
                    </th>
                    <th className="text-right" title="How much shorter every stun on an enemy is">
                      Stun resist
                    </th>
                    <th className="text-right">{e.groundhog.name} HP</th>
                    <th className="text-right">Hit</th>
                    <th className="text-right">Slam</th>
                    <th className="text-right">Launch</th>
                  </tr>
                </thead>
                <tbody>
                  {e.tiers.map((t) => (
                    <tr key={t.tier}>
                      <td className="text-right tabular font-medium">T{t.tier}</td>
                      <td className="text-right tabular">{mult(t.damageScale)}</td>
                      <td className="text-right tabular">{mult(t.healthScale)}</td>
                      <td className="text-right tabular">{num(t.lineHp)}</td>
                      <td className="text-right tabular">{num(t.lineDps)}</td>
                      <td className="text-right tabular">
                        {t.walkInsFloor1 + t.walkInsFloor2 === 0 ? dash : `${t.walkInsFloor1} / ${t.walkInsFloor2}`}
                      </td>
                      <td className="text-right tabular">{pct(t.stunResist, 0)}</td>
                      <td className="text-right tabular">{num(t.groundhog.hp)}</td>
                      <td className="text-right tabular">{num(t.groundhog.hit)}</td>
                      <td className="text-right tabular">{t.groundhog.slam == null ? dash : num(t.groundhog.slam)}</td>
                      <td className="text-right tabular">{t.groundhog.launch == null ? dash : num(t.groundhog.launch)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">
              Each enemy keeps its invasion's attack speed and how it compares with the rest of its own invasion's crew, so a Ninja
              Boy still hits harder than a Ninja Girl. Line HP and DPS are for an average enemy before modifiers and curses. The
              ramp keeps going past T{lastTier.tier}.
            </p>
            <div className="mt-2">
              <SourceCite file="src/raid/endless.ts" label="scaleEndlessEnemy" />
            </div>
          </Section>

          <Section title="Boons and curses">
            <p className="mb-3 max-w-3xl text-sm leading-relaxed text-text">
              After each boss you pick one of three boons and one of three curses. Both last for the rest of the run and stack. A
              pick that would do nothing for your army (one you already have that doesn't stack, or one at its cap) is re-rolled
              up to {e.draftRerolls} times, then replaced with a plain stat boon or curse. Headless curses need at least{" "}
              {e.headlessCurseMin} living Headless to be offered.
            </p>
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Boon</th>
                      <th>Effect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.boons.map((b) => (
                      <tr key={b.name}>
                        <td className="font-medium">{b.name}</td>
                        <td className="text-muted">{b.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border self-start">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Curse</th>
                      <th>Effect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.curses.map((c) => (
                      <tr key={c.name}>
                        <td className="font-medium">{c.name}</td>
                        <td className="text-muted">{c.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="mt-3 max-w-3xl text-sm leading-relaxed text-text">
              <span className="font-medium">Loaned Special:</span> one a week, at Master veterancy, above the {e.armyCap}-zombie cap.
              It never appears on your roster.
              <div className="mt-1 flex flex-wrap gap-1">
                {e.loanedSpecials.map((z) => (
                  <ZombieChip key={z.key} k={z.key} />
                ))}
              </div>
            </div>
            <div className="mt-2">
              <SourceCite file="src/raid/endless.ts" label="endlessBossDraft" />
            </div>
          </Section>

          <Section title="Rewards">
            <ul className="max-w-3xl list-disc space-y-1 pl-5 text-sm leading-relaxed text-text">
              <li>
                <span className="font-medium">Depth gold:</span> {num(e.floorGold)} × the tier for each floor cleared and{" "}
                {num(e.bossGold)} × the tier for each boss, paid when the run ends. Ending early pays in full.
              </li>
              <li>
                <span className="font-medium">Every win:</span> one loot roll (a small one on floors, a full one on bosses), a{" "}
                {pct(e.brainChance, 0)} chance of a brain, and a roll for the location's rare zombies.
              </li>
              <li>
                <span className="font-medium">
                  <ZombieChip k={e.zwamp.key} />:
                </span>{" "}
                a boss can pay one from T{e.zwamp.odds[0]?.tier} (
                {e.zwamp.odds.map((o) => `T${o.tier} ${pct(o.chance, 1)}`).join(", ")}).{" "}
                {`A run that has had none by the T${e.zwamp.pityTier} boss gets one there, and every boss from T${e.zwamp.sureTier} pays one. A run through T${e.zwamp.sureTier} averages ${e.zwamp.expectedThroughSure}.`}
              </li>
            </ul>

            <h3 className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-muted">Boss loot</h3>
            <LootMatrix
              columns={e.bossLoot.map((b) => ({
                label: b.tier === e.bossLootCapTier ? `T${b.tier}+` : `T${b.tier}`,
                rows: b.rows,
              }))}
            />
            <p className="mt-2 text-xs text-muted">Decoration is one of the location's boss decorations.</p>

            <h3 className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-muted">Floor loot</h3>
            <LootMatrix
              columns={e.floorLoot.map((f) => ({
                label: f.toTier == null ? `T${f.fromTier}+` : f.toTier === f.fromTier ? `T${f.fromTier}` : `T${f.fromTier}-${f.toTier}`,
                rows: f.rows,
              }))}
            />
            <div className="mt-2">
              <SourceCite file="src/raid/endlessLoot.ts" label="rollEndlessBossLoot" />
            </div>
          </Section>

          <Section title="First clears">
            <p className="mb-3 max-w-3xl text-sm leading-relaxed text-text">
              Beating a tier's boss for the first time pays a one-off reward on top of that fight's loot. From T{e.perks.cryptTier}{" "}
              they are permanent unlocks.
            </p>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="text-right">Tier</th>
                    <th>First clear</th>
                    <th className="text-right">Depth gold</th>
                    <th className="text-right">Run total</th>
                  </tr>
                </thead>
                <tbody>
                  {e.tiers.map((t) => (
                    <tr key={t.tier}>
                      <td className="text-right tabular font-medium">T{t.tier}</td>
                      <td>
                        <span className="flex flex-wrap items-center gap-2">
                          {t.milestones.length
                            ? t.milestones.map((m, i) => (
                                <Fragment key={i}>
                                  <RewardChip r={m} />
                                </Fragment>
                              ))
                            : dash}
                        </span>
                      </td>
                      <td className="text-right tabular">{num(t.gold)}</td>
                      <td className="text-right tabular">{num(t.goldThrough)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 max-w-3xl list-disc space-y-1 pl-5 text-sm leading-relaxed text-text">
              <li>
                Mausoleum slots add to a Mausoleum you have placed; with none placed they do nothing.
              </li>
              <li>
                T{e.perks.expansionTier} puts the {e.perks.expansionSize}×{e.perks.expansionSize} farm on sale. It still has to be
                bought; see <Link to="/progression">Progression</Link>.
              </li>
              <li>Every new deepest tier past T{lastMilestone} adds {e.perks.shedSlots} more shed slots.</li>
            </ul>
            <div className="mt-2">
              <SourceCite file="src/raid/endlessPerks.ts" label="endlessPerksFor" />
            </div>
          </Section>

          <Section title="Run rules">
            <ul className="max-w-3xl list-disc space-y-1 pl-5 text-sm leading-relaxed text-text">
              <li>Health carries from fight to fight. After each boss the survivors heal to full.</li>
              <li>A zombie that falls stays down for the rest of the run, unless Second Wind stands a Headless back up.</li>
              <li>
                When the run ends, every zombie still down is buried, as after an invasion, and the usual brain revival is offered.
              </li>
              <li>Go Home leaves the run open to continue later. End Run finishes it and pays out.</li>
              <li>A Concentration can be spent at the start. Every floor of the run is then fought concentrated.</li>
              <li>Golden Dice and Brain Tickets are never used on a run.</li>
              <li>
                Ability slots open with your farm's <Link to="/life-force">Life Force</Link>, as in invasions.
              </li>
              <li>Enemies shrug off {pct(e.stunResistPerTier, 0)} more of every stun per tier, with no cap.</li>
            </ul>
            <div className="mt-2">
              <SourceCite file="src/raid/endlessRunRules.ts" label="endlessRunRules.ts" />
            </div>
          </Section>

          <Section title="Leaderboards">
            <p className="max-w-3xl text-sm leading-relaxed text-text">
              Two boards, This Week and All Time. Runs rank by deepest floor, then by who reached it first. A run counts for the week
              it started in.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}

export default EndlessPage;
