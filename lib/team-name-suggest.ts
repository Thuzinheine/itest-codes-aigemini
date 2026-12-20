/**
 * Ranking for the team-name suggestion list.
 *
 * Kept out of the component so it can be tested without a DOM. The Scan Result
 * table lets a name be retyped, but nothing there says whether the spelling
 * will resolve: the sheet prints `လီဒ်` while the registry stores `လိဒ်`.
 * Measured on one real 47-row scan, 25 of 51 unrecognised name cells were one
 * step away from a real team, and fixing exactly those lifts usable Comparison
 * rows from 10 to 25 — but only if the right spelling is within reach.
 */
import { comparisonSkeleton, findMatchingLeague, myanmarSimilarity } from "./myanmar-ocr-fix.ts";

export type NameFieldTeam = { name: string; aliases: string[] };
export type NameFieldGroup = { league: string; leagueAliases?: string[]; teams: NameFieldTeam[] };

export type Suggestion = {
  team: NameFieldTeam;
  /** Why this team is offered — decides both order and the badge. */
  via: "exact" | "prefix" | "similar" | "browse";
  score: number;
};

export const MAX_SUGGESTIONS = 6;
/** Below this the list is noise: unrelated clubs share too many glyph pairs. */
export const MIN_SCORE = 0.45;

function normalizeKey(raw: string): string {
  return (raw || "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

/** The teams a row's league limits the search to, or the whole registry. */
function candidateGroups(groups: NameFieldGroup[], league: string): NameFieldGroup[] {
  const scoped = findMatchingLeague(league, groups);
  if (scoped) return [scoped];
  // An unknown league header must not silently hide every team.
  return groups;
}

export function rankTeamSuggestions(
  query: string,
  groups: NameFieldGroup[],
  league: string
): Suggestion[] {
  const q = normalizeKey(query);
  const pool = candidateGroups(groups, league);

  // Empty field = browse. The sheet prints short names and the registry stores
  // long ones, so a user with a garbled cell often has nothing to type from —
  // showing the league's own teams is what makes the fix reachable at all.
  if (!q) {
    return pool
      .flatMap((group) => group.teams)
      .slice(0, MAX_SUGGESTIONS)
      .map((team) => ({ team, via: "browse" as const, score: 0 }));
  }

  const seen = new Set<string>();
  const out: Suggestion[] = [];

  for (const group of pool) {
    for (const team of group.teams) {
      const nameKey = normalizeKey(team.name);
      if (!nameKey || seen.has(nameKey)) continue;

      let via: Suggestion["via"] = "similar";
      let score = 0;

      if (nameKey === q) {
        via = "exact";
        score = 1;
      } else if (nameKey.startsWith(q)) {
        via = "prefix";
        score = 0.95 - Math.min(0.2, (nameKey.length - q.length) * 0.02);
      } else {
        // Sheets print short names ("လီဒ်") while the registry stores the full
        // club name ("လိဒ်စ် ယူနိုက်တက်"), so comparing only the whole string
        // scores a real hit as a miss. Compare against each word of the name
        // too and keep the best.
        const qSkel = comparisonSkeleton(query);
        score = myanmarSimilarity(qSkel, comparisonSkeleton(team.name));
        for (const word of team.name.split(/\s+/)) {
          const wordScore = myanmarSimilarity(qSkel, comparisonSkeleton(word));
          if (wordScore > score) score = wordScore;
        }
        for (const alias of team.aliases || []) {
          const aliasScore = myanmarSimilarity(qSkel, comparisonSkeleton(alias));
          if (aliasScore > score) score = aliasScore;
        }
        if (score < MIN_SCORE) continue;
      }

      seen.add(nameKey);
      out.push({ team, via, score });
    }
  }

  const rank = { exact: 0, prefix: 1, similar: 2, browse: 3 };
  out.sort(
    (a, b) => rank[a.via] - rank[b.via] || b.score - a.score || a.team.name.localeCompare(b.team.name)
  );
  return out.slice(0, MAX_SUGGESTIONS);
}

/**
 * Whether a spelling is already one the registry stores for this league.
 * Drives the dot beside the input: known / unknown / empty.
 */
export function resolveNameStatus(
  name: string,
  groups: NameFieldGroup[],
  league: string
): "known" | "unknown" | "empty" {
  const key = normalizeKey(name);
  if (!key) return "empty";

  const skel = comparisonSkeleton(name);
  for (const group of candidateGroups(groups, league)) {
    for (const team of group.teams) {
      if (normalizeKey(team.name) === key) return "known";
      if ((team.aliases || []).some((alias) => normalizeKey(alias) === key)) return "known";
      if (skel.length >= 2 && comparisonSkeleton(team.name) === skel) return "known";
      if (
        skel.length >= 2 &&
        (team.aliases || []).some((alias) => comparisonSkeleton(alias) === skel)
      ) {
        return "known";
      }
    }
  }
  return "unknown";
}

/**
 * Builds the alias list for saving a scanned spelling against a registry team.
 *
 * `mergeTeamRegistry` replaces an overridden entry outright, so the existing
 * aliases have to be carried forward or a save would silently drop every
 * spelling the group already knew. The team's own canonical name is excluded
 * (it is stored separately), and the canonical word of the saved team is kept,
 * which is the one that teaches the next scan that `လီဒ်` means `လိဒ်စ် ယူနိုက်တက်`.
 */
export function buildAliasSaveInput(
  rawName: string,
  target: { name: string; aliases?: string[] }
): { aliases: string[] } | { error: "same-name" | "empty" } {
  const scanned = (rawName || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!scanned) return { error: "empty" };
  if (normalizeKey(scanned) === normalizeKey(target.name)) return { error: "same-name" };

  const seen = new Set<string>([normalizeKey(target.name)]);
  const aliases: string[] = [];
  // The scanned spelling goes first so the registry list reads as "what we
  // learned last", then the spellings it already accepted.
  for (const candidate of [scanned, ...(target.aliases || [])]) {
    const key = normalizeKey(candidate);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    aliases.push(candidate.normalize("NFC").replace(/\s+/g, " ").trim());
  }
  return { aliases };
}
