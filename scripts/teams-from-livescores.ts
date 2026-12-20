/**
 * Report the LiveScore teams a month of fixtures names that the registry does
 * not know yet.
 *
 * LiveScore calls every club by its English name and knows the whole league,
 * so a month of its fixtures is the complete list of clubs the app can meet in
 * the leagues the printed sheets use. Comparing that list with
 * data/team-names.json shows which clubs still need a Burmese name before any
 * of them is added to the registry by hand.
 *
 * Run: npx tsx scripts/teams-from-livescores.ts --month=2026-11 --out=reports/livescore-teams.md
 */
import fs from "fs";
import path from "path";
import { LIVESCORES_BASE } from "../lib/livescores.ts";
import {
  normalizeRegistryText,
  registryKey,
  type TeamName,
  type TeamNamesRegistry,
} from "../lib/team-names-types.ts";

interface RegistryTarget {
  /** Canonical league name in data/team-names.json. */
  league: string;
  /** LiveScore `Cnm` values that mean this league's country. */
  countries: string[];
  /** LiveScore `Snm` values that mean this league. */
  competitions: string[];
}

/**
 * The registry covers the leagues printed on the user's odds sheets. The feed
 * labels them its own way ("LaLiga" for "Spain La Liga", "Turkiye" for
 * Turkey), so every league is pinned to the feed's country and competition.
 */
const FEED_LEAGUES: RegistryTarget[] = [
  { league: "England Premier League", countries: ["england"], competitions: ["premier league"] },
  { league: "Italy Serie A", countries: ["italy"], competitions: ["serie a"] },
  { league: "Spain La Liga", countries: ["spain"], competitions: ["laliga"] },
  { league: "Germany Bundesliga 1", countries: ["germany"], competitions: ["bundesliga"] },
  { league: "Germany Bundesliga 2", countries: ["germany"], competitions: ["2. bundesliga"] },
  { league: "England Championship", countries: ["england"], competitions: ["championship"] },
  { league: "Netherlands Eredivisie", countries: ["netherlands"], competitions: ["eredivisie"] },
  { league: "Portugal Primeira Liga", countries: ["portugal"], competitions: ["primeira liga"] },
  { league: "Spain LaLiga 2", countries: ["spain"], competitions: ["laliga 2"] },
  { league: "Belgium Pro League", countries: ["belgium"], competitions: ["belgian pro league"] },
  {
    league: "Turkey Super Lig",
    countries: ["turkiye", "turkey"],
    competitions: ["super lig"],
  },
];

/** Only the upstream keys this script reads, all optional in practice. */
interface UpstreamTeam {
  Nm?: string;
}

interface UpstreamEvent {
  T1?: UpstreamTeam[];
  T2?: UpstreamTeam[];
}

interface UpstreamStage {
  Snm?: string;
  Cnm?: string;
  Events?: UpstreamEvent[];
}

interface UpstreamDay {
  Stages?: UpstreamStage[];
}

function option(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

/** Case- and accent-insensitive comparison key for a feed label. */
function fold(value: unknown): string {
  return normalizeRegistryText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** YYYY-MM → { year, month }; month is 1-12. */
function parseMonth(raw: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(raw.trim());
  if (!match) throw new Error(`Invalid month ${JSON.stringify(raw)}; use YYYY-MM.`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month ${JSON.stringify(raw)}; use YYYY-MM.`);
  }
  return { year, month };
}

/** The calendar month before today (UTC), as YYYY-MM. */
function previousMonth(now = new Date()): string {
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Every upstream day key (`YYYYMMDD`) of a month. */
function daysOfMonth(year: number, month: number): string[] {
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from(
    { length: count },
    (_, index) => `${year}${String(month).padStart(2, "0")}${String(index + 1).padStart(2, "0")}`
  );
}

function teamNames(event: UpstreamEvent): string[] {
  const names: string[] = [];
  for (const side of [event?.T1?.[0], event?.T2?.[0]]) {
    const name = normalizeRegistryText(side?.Nm);
    if (name) names.push(name);
  }
  return names;
}

/** One upstream day, retried twice so a single network blip loses no teams. */
async function readDay(day: string): Promise<UpstreamDay> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(`${LIVESCORES_BASE}/${day}/0`, {
        headers: { accept: "application/json", "user-agent": "FootballOddsMatcher/1.0" },
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as UpstreamDay;
    } catch (err) {
      lastError = err;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function main(): Promise<void> {
  const month = option("month", previousMonth());
  const outFile = path.resolve(option("out", "reports/livescore-teams.md"));
  const registryFile = path.resolve(option("registry", "data/team-names.json"));
  const { year, month: monthNumber } = parseMonth(month);
  const days = daysOfMonth(year, monthNumber);

  const registry = JSON.parse(fs.readFileSync(registryFile, "utf8")) as TeamNamesRegistry;
  const registryByLeague = new Map<string, TeamName[]>();
  for (const target of FEED_LEAGUES) {
    const entry = registry.leagues.find(
      (league) => registryKey(league.league) === registryKey(target.league)
    );
    registryByLeague.set(target.league, entry?.teams ?? []);
  }

  /** Registry league → feed team name → matches played in the month. */
  const seen = new Map<string, Map<string, number>>();
  for (const target of FEED_LEAGUES) seen.set(target.league, new Map());
  const others = new Map<string, { teams: Set<string>; matches: number }>();
  const failedDays: string[] = [];

  for (const day of days) {
    try {
      const payload = await readDay(day);
      for (const stage of payload.Stages ?? []) {
        const events = stage.Events ?? [];
        if (events.length === 0) continue;
        const country = normalizeRegistryText(stage.Cnm);
        const competition = normalizeRegistryText(stage.Snm);
        const target = FEED_LEAGUES.find(
          (candidate) =>
            candidate.countries.some((value) => fold(value) === fold(country)) &&
            candidate.competitions.some((value) => fold(value) === fold(competition))
        );
        if (!target) {
          const label = `${country || "Unknown"} · ${competition || "Unknown"}`;
          const bucket = others.get(label) ?? { teams: new Set<string>(), matches: 0 };
          for (const event of events) {
            for (const name of teamNames(event)) bucket.teams.add(name);
            bucket.matches += 1;
          }
          others.set(label, bucket);
          continue;
        }
        const bucket = seen.get(target.league)!;
        for (const event of events) {
          for (const name of teamNames(event)) {
            bucket.set(name, (bucket.get(name) ?? 0) + 1);
          }
        }
      }
    } catch (err) {
      failedDays.push(`${day} (${err instanceof Error ? err.message : String(err)})`);
    }
    console.log(`read ${day}`);
  }

  const lines: string[] = [];
  lines.push(`# LiveScore teams — ${month}`, "");
  lines.push(
    `Days read: ${days.length} · failed: ${failedDays.length}${
      failedDays.length ? ` (${failedDays.join(", ")})` : ""
    }`,
    ""
  );
  lines.push("## Leagues in the registry", "");

  let missingTotal = 0;
  for (const target of FEED_LEAGUES) {
    const bucket = seen.get(target.league) ?? new Map<string, number>();
    const knownKeys = new Set(
      (registryByLeague.get(target.league) ?? []).flatMap((team) =>
        [team.name, ...(team.aliases ?? [])].map((name) => registryKey(name))
      )
    );
    const rows = [...bucket.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );
    const missing = rows.filter(([name]) => !knownKeys.has(registryKey(name)));
    const present = rows.filter(([name]) => knownKeys.has(registryKey(name)));
    missingTotal += missing.length;

    lines.push(
      `### ${target.league} — ${rows.length} team(s) in the feed, ${missing.length} missing`,
      ""
    );
    if (missing.length) {
      lines.push("Missing (matches played last month):", "");
      for (const [name, count] of missing) lines.push(`- ${name} — ${count}`);
      lines.push("");
    }
    lines.push(
      `Known in the feed: ${present.length}${present.length ? ` — ${present.map(([name]) => name).join(", ")}` : ""}`,
      ""
    );

    const feedKeys = new Set(rows.map(([name]) => registryKey(name)));
    const unseen = (registryByLeague.get(target.league) ?? [])
      .filter(
        (team) =>
          ![team.name, ...(team.aliases ?? [])].some((name) =>
            feedKeys.has(registryKey(name))
          )
      )
      .map((team) => team.name);
    if (unseen.length) {
      lines.push(`Registry entries not seen this month (first 12): ${unseen.slice(0, 12).join(", ")}`, "");
    }
  }
  lines.push(`Missing total: ${missingTotal}`, "");

  const otherRows = [...others.entries()].sort((a, b) => b[1].matches - a[1].matches);
  lines.push("## Other competitions in the feed", "");
  lines.push(`Competitions: ${otherRows.length}`, "");
  for (const [label, info] of otherRows.slice(0, 60)) {
    lines.push(`- ${label} — ${info.teams.size} team(s), ${info.matches} match(es)`);
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, `${lines.join("\n")}\n`, "utf8");
  console.log(`wrote ${path.relative(process.cwd(), outFile)}`);
  console.log(`missing total: ${missingTotal}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
