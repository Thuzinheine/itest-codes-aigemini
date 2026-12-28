/**
 * Phase 2 — stats sources for prediction model.
 * Default: manual input (works now, no key). Optional: football-data.org.
 */

import type { TeamStrength } from "./prediction-stats";

export type PredictionSourceId = "manual" | "football-data.org";

export type PredictionSourceOption = {
  id: PredictionSourceId;
  label: string;
  needsKey: boolean;
  note: string;
};

export const PREDICTION_SOURCES: PredictionSourceOption[] = [
  { id: "manual", label: "Manual stats", needsKey: false, note: "Enter team played/GF/GA manually. Works offline." },
  { id: "football-data.org", label: "football-data.org", needsKey: true, note: "Free tier API (token required). Team standings/goals." },
];

export type TeamStatsResult = {
  team: TeamStrength;
  source: PredictionSourceId;
  fetchedAt: number;
};

export function manualTeamStrength(input: {
  name: string;
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  homePlayed?: number;
  homeGoalsFor?: number;
  homeGoalsAgainst?: number;
  awayPlayed?: number;
  awayGoalsFor?: number;
  awayGoalsAgainst?: number;
}): TeamStrength {
  return {
    name: input.name,
    played: Math.max(0, Math.floor(input.played || 0)),
    goalsFor: Math.max(0, Number(input.goalsFor || 0)),
    goalsAgainst: Math.max(0, Number(input.goalsAgainst || 0)),
    homePlayed: input.homePlayed,
    homeGoalsFor: input.homeGoalsFor,
    homeGoalsAgainst: input.homeGoalsAgainst,
    awayPlayed: input.awayPlayed,
    awayGoalsFor: input.awayGoalsFor,
    awayGoalsAgainst: input.awayGoalsAgainst,
  };
}

export async function fetchFootballDataOrgTeam(opts: {
  apiKey: string;
  teamId: number;
  season?: number;
}): Promise<TeamStatsResult> {
  const season = opts.season ?? new Date().getFullYear();
  const url = `https://api.football-data.org/v4/teams/${opts.teamId}/matches?competitions=&season=${season}&status=FINISHED&limit=50`;
  const res = await fetch(url, { headers: { "X-Auth-Token": opts.apiKey } });
  if (!res.ok) throw new Error(`football-data.org ${res.status}`);
  const data = await res.json();
  const matches = Array.isArray(data?.matches) ? data.matches : [];
  let played = 0, gf = 0, ga = 0, homePlayed = 0, homeGF = 0, homeGA = 0, awayPlayed = 0, awayGF = 0, awayGA = 0;
  for (const m of matches) {
    const isHome = m?.homeTeam?.id === opts.teamId;
    const isAway = m?.awayTeam?.id === opts.teamId;
    if (!isHome && !isAway) continue;
    const hs = m?.score?.fullTime?.home;
    const as = m?.score?.fullTime?.away;
    if (typeof hs !== "number" || typeof as !== "number") continue;
    played++;
    if (isHome) {
      homePlayed++; homeGF += hs; homeGA += as; gf += hs; ga += as;
    } else {
      awayPlayed++; awayGF += as; awayGA += hs; gf += as; ga += hs;
    }
  }
  const name = String(data?.matches?.[0]?.homeTeam?.id === opts.teamId ? data?.matches?.[0]?.homeTeam?.name : data?.matches?.[0]?.awayTeam?.name || `Team ${opts.teamId}`);
  return {
    team: { name, played, goalsFor: gf, goalsAgainst: ga, homePlayed, homeGoalsFor: homeGF, homeGoalsAgainst: homeGA, awayPlayed, awayGoalsFor: awayGF, awayGoalsAgainst: awayGA },
    source: "football-data.org",
    fetchedAt: Date.now(),
  };
}
