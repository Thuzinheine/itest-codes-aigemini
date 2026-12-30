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
  /** Which team-name list this entry came from (cross-checks short codes). */
  source?: ScanVocabularySource;
}

const MAX_VOCABULARY_ENTRIES = 2400;

function cleanEntryText(value: unknown, maxLength = 80): string {
  const text = normalizeMyanmarText(String(value ?? "")).trim();
  return text.length > maxLength ? text.slice(0, maxLength) : text;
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
    const key = `${source ?? ""}::${league.toLowerCase()}::${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ league, name, engName, ...(source ? { source } : {}) });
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
    let group = entry.league ? findLeague(entry.league) : null;
    if (!group && entry.league) {
      group = { league: entry.league, leagueAliases: [], teams: [] };
      leagues.push(group);
    }
    const scope = group ? [group] : leagues;
    const matchesTeam = (t: LeagueTeamNames["teams"][number]) => {
      const all = [t.name, ...t.aliases].map((v) => v.toLowerCase());
      return all.includes(teamKey) || (Boolean(engKey) && all.includes(engKey));
    };
    let hit: LeagueTeamNames["teams"][number] | null = null;
    for (const lg of scope) {
      const found = lg.teams.find(matchesTeam);
      if (found) {
        hit = found;
        break;
      }
    }
    if (!hit) {
      if (group) {
        group.teams.push({
          name: entry.name,
          aliases: entry.engName ? [entry.engName] : [],
        });
      }
      continue;
    }
    const seen = new Set([hit.name, ...hit.aliases].map((v) => v.toLowerCase()));
    for (const extra of [entry.name, entry.engName]) {
      if (extra && !seen.has(extra.toLowerCase())) {
        hit.aliases.push(extra);
        seen.add(extra.toLowerCase());
      }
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
