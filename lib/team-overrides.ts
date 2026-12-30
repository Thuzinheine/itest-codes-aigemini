import {
  normalizeRegistryText,
  registryKey,
  type LeagueTeamNames,
  type TeamName,
} from "./team-names-types.ts";
import { findMatchingLeague } from "./myanmar-ocr-fix.ts";

export type TeamOverrideAction = "upsert" | "delete";

export interface TeamOverride {
  id: string;
  ownerId: string;
  action: TeamOverrideAction;
  league: string;
  teamName: string;
  originalName: string;
  aliases: string[];
  updatedAtMs?: number;
}

export interface TeamOverrideInput {
  action: TeamOverrideAction;
  league: string;
  teamName: string;
  originalName?: string;
  aliases?: string[];
}

export const TEAM_OVERRIDE_LIMITS = {
  maxLeagueLen: 120,
  maxTeamNameLen: 120,
  maxAliases: 32,
  maxAliasLen: 120,
} as const;

/**
 * Deterministic, Firestore-safe document ID (`^[a-zA-Z0-9_-]+$`, <= 128 chars)
 * for a `(league, teamName)` pair so editing the same team updates in place
 * instead of creating duplicate override docs.
 */
export function buildTeamOverrideId(league: string, teamName: string): string {
  const raw = `${registryKey(league)}::${registryKey(teamName)}`;
  // Dual 32-bit FNV-1a hashes → fixed 16 hex chars, ASCII-only, collision-safe for hundreds of edits.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `ov_${hex1}${hex2}`;
}

/** Parses comma/semicolon/newline-delimited aliases into a clean deduplicated array. */
export function parseAliasesInput(raw: string | string[] | undefined, teamName: string): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw ?? "").split(/[,;\n]+/);
  const nameKey = registryKey(teamName);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const cleaned = normalizeRegistryText(part).slice(0, TEAM_OVERRIDE_LIMITS.maxAliasLen);
    if (!cleaned) continue;
    const key = registryKey(cleaned);
    if (!key || key === nameKey || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= TEAM_OVERRIDE_LIMITS.maxAliases) break;
  }
  return out;
}

/** Validates and normalizes an outgoing override payload before writing to Firestore. */
export function normalizeTeamOverrideInput(
  input: TeamOverrideInput
): { ok: true; value: Required<TeamOverrideInput> } | { ok: false; error: string } {
  const league = normalizeRegistryText(input.league).slice(0, TEAM_OVERRIDE_LIMITS.maxLeagueLen);
  const teamName = normalizeRegistryText(input.teamName).slice(0, TEAM_OVERRIDE_LIMITS.maxTeamNameLen);
  const originalName = normalizeRegistryText(input.originalName || "").slice(
    0,
    TEAM_OVERRIDE_LIMITS.maxTeamNameLen
  );
  const action: TeamOverrideAction = input.action === "delete" ? "delete" : "upsert";
  if (!league) return { ok: false, error: "League name is required." };
  if (!teamName) return { ok: false, error: "Team name is required." };
  const aliases = action === "delete" ? [] : parseAliasesInput(input.aliases, teamName);
  return {
    ok: true,
    value: { action, league, teamName, originalName, aliases },
  };
}

export type LeagueTeamNamesLike = {
  league: string;
  leagueAliases?: string[];
  teams: TeamName[];
};

/**
 * Matches a user-supplied league label against an existing league group by
 * canonical name or any declared alias.
 */
export function findLeagueGroupIndex(leagues: LeagueTeamNamesLike[], rawLeague: string): number {
  const target = registryKey(rawLeague);
  if (!target) return -1;
  const exactIdx = leagues.findIndex(
    (g) =>
      registryKey(g.league) === target ||
      (g.leagueAliases ?? []).some((a) => registryKey(a) === target)
  );
  if (exactIdx !== -1) return exactIdx;
  const hinted = findMatchingLeague(rawLeague, leagues);
  return hinted ? leagues.indexOf(hinted) : -1;
}

/**
 * Builds `spelling -> canonical name` from the user's own edits so a screen that
 * is already on display can be corrected without waiting for the next scan.
 *
 * The registry merge only helps future scans: a table rendered before the edit
 * keeps the old spelling until it is read again. This map is what lets the open
 * screen catch up immediately.
 *
 * Only `upsert` overrides contribute. A `delete` means "stop correcting future
 * scans", not "revert the table that is showing", and the original spelling it
 * would have to restore is not recorded anywhere once the document is gone.
 *
 * Renames chain: `A -> B` followed by `B -> C` leaves both `A` and `B` pointing
 * at `C`, which is what the merged registry ends up believing too.
 */
export function buildTeamOverrideRemap(overrides: TeamOverride[]): Map<string, string> {
  const remap = new Map<string, string>();
  if (!overrides || overrides.length === 0) return remap;

  // Chronological order so a later edit for the same spelling wins, matching
  // `mergeTeamRegistry`.
  const sorted = [...overrides]
    .filter((ov) => ov.action === "upsert")
    .sort((a, b) => (a.updatedAtMs ?? 0) - (b.updatedAtMs ?? 0));

  /** source key -> target key (one hop; chains are resolved afterwards). */
  const hop = new Map<string, string>();
  /** target key -> the spelling to display. */
  const display = new Map<string, string>();

  for (const ov of sorted) {
    const canonical = normalizeRegistryText(ov.teamName);
    const targetKey = registryKey(canonical);
    if (!targetKey) continue;
    display.set(targetKey, canonical);

    // `originalName` is the spelling the sheet printed before the rename;
    // `aliases` are the other spellings the user said mean the same club.
    const sources = [
      normalizeRegistryText(ov.originalName),
      ...(ov.aliases ?? []).map((alias) => normalizeRegistryText(alias)),
    ];
    for (const source of sources) {
      const sourceKey = registryKey(source);
      if (!sourceKey || sourceKey === targetKey) continue;
      hop.set(sourceKey, targetKey);
    }
  }

  const resolve = (startKey: string): string => {
    let key = startKey;
    // Eight hops is far beyond any real edit chain; the cap only stops a
    // pathological A -> B -> A pair from looping forever.
    for (let depth = 0; depth < 8; depth += 1) {
      const next = hop.get(key);
      if (!next || next === key) break;
      key = next;
    }
    return key;
  };

  for (const sourceKey of hop.keys()) {
    const finalKey = resolve(sourceKey);
    if (finalKey === sourceKey) continue;
    const finalName = display.get(finalKey);
    if (!finalName) continue;
    remap.set(sourceKey, finalName);
  }

  return remap;
}

/**
 * Rewrites one team name using a remap built by {@link buildTeamOverrideRemap}.
 * A name the user never mentioned is returned byte-for-byte, so an unrelated
 * club can never be dragged into an edit by a fuzzy match.
 */
export function remapTeamName(name: string, remap: Map<string, string>): string {
  if (!name || remap.size === 0) return name;
  return remap.get(registryKey(name)) ?? name;
}

/**
 * Pure merge of the bundled/server base registry with user-scoped Firestore overrides.
 * Applies overrides in chronological order (`updatedAtMs` ascending) so newer edits win.
 */
export function mergeTeamRegistry(
  baseLeagues: LeagueTeamNamesLike[],
  overrides: TeamOverride[]
): LeagueTeamNames[] {
  const merged: LeagueTeamNames[] = baseLeagues.map((g) => ({
    league: g.league,
    leagueAliases: [...(g.leagueAliases ?? [])],
    teams: g.teams.map((t) => ({ name: t.name, aliases: [...t.aliases] })),
  }));

  if (!overrides || overrides.length === 0) return merged;

  const sorted = [...overrides].sort((a, b) => (a.updatedAtMs ?? 0) - (b.updatedAtMs ?? 0));

  const keySetFor = (name: string, aliases: string[]): Set<string> => {
    const keys = new Set<string>();
    const nameKey = registryKey(name);
    if (nameKey) keys.add(nameKey);
    for (const alias of aliases) {
      const k = registryKey(alias);
      if (k) keys.add(k);
    }
    return keys;
  };
  const teamKeysOf = (team: TeamName): Set<string> => {
    const keys = new Set<string>();
    const nameKey = registryKey(team.name);
    if (nameKey) keys.add(nameKey);
    for (const alias of team.aliases) {
      const k = registryKey(alias);
      if (k) keys.add(k);
    }
    return keys;
  };
  const keysOverlap = (a: Set<string>, b: Set<string>): boolean => {
    for (const k of a) if (b.has(k)) return true;
    return false;
  };
  const addAliasesInto = (team: TeamName, incomingName: string, incomingAliases: string[]) => {
    const seen = teamKeysOf(team);
    const add = (value: string) => {
      if (!value) return;
      const k = registryKey(value);
      if (!k || seen.has(k)) return;
      team.aliases.push(value);
      seen.add(k);
    };
    add(incomingName);
    for (const alias of incomingAliases) add(alias);
  };

  for (const ov of sorted) {
    const leagueName = normalizeRegistryText(ov.league);
    const teamName = normalizeRegistryText(ov.teamName);
    const origName = normalizeRegistryText(ov.originalName);
    if (!leagueName || !teamName) continue;

    let leagueIdx = findLeagueGroupIndex(merged, leagueName);

    if (ov.action === "delete") {
      if (leagueIdx === -1) continue;
      const targetKey = registryKey(teamName);
      const origKey = origName ? registryKey(origName) : "";
      merged[leagueIdx].teams = merged[leagueIdx].teams.filter((t) => {
        const tk = registryKey(t.name);
        return tk !== targetKey && (!origKey || tk !== origKey);
      });
      continue;
    }

    // upsert
    if (leagueIdx === -1) {
      merged.push({ league: leagueName, leagueAliases: [], teams: [] });
      leagueIdx = merged.length - 1;
    }

    const group = merged[leagueIdx];
    const cleanAliases = parseAliasesInput(ov.aliases, teamName);
    const origKey = origName ? registryKey(origName) : "";
    const targetKey = registryKey(teamName);

    // If renaming an existing entry, drop the old canonical slot first (preserving position if found).
    let insertIdx = group.teams.findIndex((t) => registryKey(t.name) === targetKey);
    if (insertIdx === -1 && origKey) {
      insertIdx = group.teams.findIndex((t) => registryKey(t.name) === origKey);
    }

    // Self-heal: an override that names no existing team but whose name or
    // aliases already identify a team in this league is an alias fix for that
    // team, not a second club. Past alias approvals saved 555mix spellings as
    // brand-new teams, which is what pushed England Premier League from 20 to
    // 23 entries. Fold the spellings into the existing team instead.
    if (insertIdx === -1) {
      const incomingKeys = keySetFor(teamName, cleanAliases);
      const sameLeague = group.teams.find((t) => keysOverlap(teamKeysOf(t), incomingKeys));
      if (sameLeague) {
        addAliasesInto(sameLeague, teamName, cleanAliases);
        continue;
      }
      // Same guard across leagues: a club already listed in another base
      // league (e.g. a team saved under a noisy 555mix competition label) must
      // not appear as an extra club in this one. Intentional moves write a
      // delete override for the old league first, so the old slot is gone by
      // the time this runs and they still land normally.
      let otherLeague: TeamName | null = null;
      for (const other of merged) {
        if (other === group) continue;
        const hit = other.teams.find((t) => keysOverlap(teamKeysOf(t), incomingKeys));
        if (hit) {
          otherLeague = hit;
          break;
        }
      }
      if (otherLeague) {
        addAliasesInto(otherLeague, teamName, cleanAliases);
        continue;
      }
    }

    // An override that carries no aliases is a rename, not an erasure. Losing the
    // English spellings here is what once left a club unable to match the live
    // feed at all, because the registry is the only bridge between a Burmese
    // sheet name and an English fixture: "RB လစ်ဇီ" with no "RB Leipzig" beside
    // it can never find its own match. Renaming therefore keeps whatever the
    // base (or an earlier override) already knew, and only an explicit alias
    // list replaces it.
    const previous = insertIdx >= 0 ? group.teams[insertIdx].aliases : [];
    const entry: TeamName = {
      name: teamName,
      aliases: cleanAliases.length > 0 ? cleanAliases : [...previous],
    };
    if (insertIdx >= 0) {
      group.teams[insertIdx] = entry;
      // Remove any stray duplicate matching targetKey or origKey outside insertIdx.
      group.teams = group.teams.filter((t, i) => {
        if (i === insertIdx) return true;
        const tk = registryKey(t.name);
        return tk !== targetKey && (!origKey || tk !== origKey);
      });
    } else {
      group.teams.push(entry);
    }
  }

  return merged;
}
