/**
 * Closed-vocabulary helpers for the Local Scan OCR pipeline.
 *
 * The scanner is handed the teams already known to the Local registry (which
 * is enriched from the 555mix catalog) plus each club's short OCR key, so the
 * vision model can prefer a known spelling and fall back to the short key
 * instead of guessing a lookalike club name.
 */
import { normalizeMyanmarText, teamShortCode } from "./myanmar-ocr-fix.ts";
import type { LeagueTeamNames, TeamNamesRegistry } from "./team-names-types.ts";

export type ScanVocabularySource = "local" | "mix555";

export interface ScanVocabularyEntry {
  league: string;
  name: string;
  engName: string;
  /** Optional full alias list from Team Names / 555mix so OCR checks every alias. */
  aliases?: string[];
  /** Optional league alias list so alternate league headers resolve cleanly. */
  leagueAliases?: string[];
  /** Which team-name list this entry came from (cross-checks short codes). */
  source?: ScanVocabularySource;
}

const MAX_VOCABULARY_ENTRIES = 2400;
const MAX_ALIASES_PER_ENTRY = 16;
const MAX_LEAGUE_ALIASES_PER_ENTRY = 10;

function cleanEntryText(value: unknown, maxLength = 80): string {
  const text = normalizeMyanmarText(String(value ?? "")).trim();
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function cleanAliasList(raw: unknown, maxCount: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const clean = cleanEntryText(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxCount) break;
  }
  return out;
}

/** Validates and dedupes the `vocabulary` array sent by the browser. */
export function normalizeScanVocabulary(raw: unknown): ScanVocabularyEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ScanVocabularyEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const league = cleanEntryText(row.league);
    const name = cleanEntryText(row.name);
    const engName = cleanEntryText(row.engName);
    if (!name) continue;
    const source: ScanVocabularySource | undefined =
      row.source === "local" || row.source === "mix555" ? row.source : undefined;
    const aliases = cleanAliasList(row.aliases, MAX_ALIASES_PER_ENTRY);
    const leagueAliases = cleanAliasList(row.leagueAliases, MAX_LEAGUE_ALIASES_PER_ENTRY);
    const key = `${source ?? ""}::${league.toLowerCase()}::${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      league,
      name,
      engName,
      ...(aliases.length ? { aliases } : {}),
      ...(leagueAliases.length ? { leagueAliases } : {}),
      ...(source ? { source } : {}),
    });
    if (out.length >= MAX_VOCABULARY_ENTRIES) break;
  }
  return out;
}

/** Adds client-supplied vocabulary teams into the server registry for correction. */
export function mergeVocabularyIntoRegistry(
  registry: TeamNamesRegistry,
  entries: ScanVocabularyEntry[]
): TeamNamesRegistry {
  if (!entries.length) return registry;
  const leagues: LeagueTeamNames[] = registry.leagues.map((lg) => ({
    league: lg.league,
    leagueAliases: [...(lg.leagueAliases ?? [])],
    teams: lg.teams.map((t) => ({ name: t.name, aliases: [...t.aliases] })),
  }));
  const findLeague = (name: string): LeagueTeamNames | null => {
    const key = name.toLowerCase();
    if (!key) return null;
    return (
      leagues.find(
        (lg) =>
          lg.league.toLowerCase() === key ||
          (lg.leagueAliases ?? []).some((a) => a.toLowerCase() === key)
      ) ?? null
    );
  };
  for (const entry of entries) {
    const teamKey = entry.name.toLowerCase();
    const engKey = entry.engName.toLowerCase();
    const aliasList = entry.aliases ?? [];
    const aliasKeys = aliasList.map((a) => a.toLowerCase());
    let group = entry.league ? findLeague(entry.league) : null;
    if (!group && entry.leagueAliases?.length) {
      for (const la of entry.leagueAliases) {
        group = findLeague(la);
        if (group) break;
      }
    }
    if (!group && entry.league) {
      group = { league: entry.league, leagueAliases: [], teams: [] };
      leagues.push(group);
    }
    if (group && entry.leagueAliases?.length) {
      const existingLgKeys = new Set(
        [group.league, ...(group.leagueAliases ?? [])].map((v) => v.toLowerCase())
      );
      for (const la of entry.leagueAliases) {
        const lk = la.toLowerCase();
        if (!lk || existingLgKeys.has(lk)) continue;
        if (leagues.some((other) => other !== group && other.league.toLowerCase() === lk)) continue;
        group.leagueAliases = group.leagueAliases ?? [];
        group.leagueAliases.push(la);
        existingLgKeys.add(lk);
      }
    }
    const scope = group ? [group] : leagues;
    const matchesTeam = (t: LeagueTeamNames["teams"][number]) => {
      const all = [t.name, ...t.aliases].map((v) => v.toLowerCase());
      return (
        all.includes(teamKey) ||
        (Boolean(engKey) && all.includes(engKey)) ||
        aliasKeys.some((ak) => all.includes(ak))
      );
    };
    let hit: LeagueTeamNames["teams"][number] | null = null;
    let hitGroup: LeagueTeamNames | null = null;
    for (const lg of scope) {
      const found = lg.teams.find(matchesTeam);
      if (found) {
        hit = found;
        hitGroup = lg;
        break;
      }
    }
    const extras = [entry.name, entry.engName, ...aliasList].filter(Boolean);
    if (!hit) {
      if (group) {
        const seen = new Set<string>([entry.name.toLowerCase()]);
        const newAliases: string[] = [];
        for (const extra of extras) {
          const ek = extra.toLowerCase();
          if (seen.has(ek)) continue;
          const collides = group.teams.some((t) =>
            [t.name, ...t.aliases].some((v) => v.toLowerCase() === ek)
          );
          if (collides) continue;
          newAliases.push(extra);
          seen.add(ek);
        }
        group.teams.push({
          name: entry.name,
          aliases: newAliases,
        });
      }
      continue;
    }
    const ownerGroup = hitGroup ?? group;
    const seen = new Set([hit.name, ...hit.aliases].map((v) => v.toLowerCase()));
    for (const extra of extras) {
      const ek = extra.toLowerCase();
      if (seen.has(ek)) continue;
      if (
        ownerGroup &&
        ownerGroup.teams.some(
          (t) => t !== hit && [t.name, ...t.aliases].some((v) => v.toLowerCase() === ek)
        )
      ) {
        continue;
      }
      hit.aliases.push(extra);
      seen.add(ek);
    }
  }
  return { ...registry, leagues };
}

/**
 * Builds the compact prompt block listing every known club with its short key.
 * Kept bounded (default ~12k chars) so the scan prompt stays within budget.
 */
export function buildVocabularyPrompt(
  leagues: LeagueTeamNames[],
  maxChars = 12000,
  options: { includeShortCodes?: boolean } = {}
): string {
  if (!leagues.length) return "";
  const includeShortCodes = options.includeShortCodes !== false;
  const header = includeShortCodes
    ? "KNOWN VOCABULARY — prefer these exact spellings for league and team cells. The text in (parentheses) is the team's short OCR key."
    : "REFERENCE LEAGUES & TEAMS (Local Scan + 555mix API) — use these exact spellings ONLY when the printed cell genuinely matches that club in the same league. If a printed club is NOT listed or looks different, copy the printed glyphs verbatim; NEVER substitute another club.";
  const lines: string[] = [header];
  let total = lines[0].length;
  for (const lg of leagues) {
    if (!lg.teams.length) continue;
    const parts = lg.teams.map((t) => {
      if (!includeShortCodes) return t.name;
      const short = teamShortCode(t.name);
      return short && short !== t.name ? `${t.name} (${short})` : t.name;
    });
    const line = `[${lg.league}] ${parts.join(", ")}`;
    if (total + line.length > maxChars) break;
    lines.push(line);
    total += line.length;
  }
  if (includeShortCodes) {
    lines.push(
      "SHORT-CODE RULE: when a printed team name is unclear or two clubs look alike, put the team's short code from parentheses into homeTeam/awayTeam and the scanner will resolve it to the full club. Examples: အာဆင်နယ် -> အဆန, ဘရင်းဖို့ဒ် -> ဘရဖ, ဝက်ဖို့ဒ် -> ဝဖ."
    );
  }
  return lines.join("\n");
}
