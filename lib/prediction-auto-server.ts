/**
 * Pure sanitization, caching, and Poisson assembly helpers for the server-side
 * `POST /api/prediction/auto-stats` endpoint.
 *
 * Kept free of Express and SDK imports so validation and math can be unit tested
 * and reused cleanly across server/serverless builds.
 */

import { predictMatch, type MatchPrediction, type TeamStrength } from "./prediction-stats.ts";

export interface AutoStatsRequest {
  homeTeam: string;
  awayTeam: string;
  homeTeamEn?: string;
  awayTeamEn?: string;
  league?: string;
  leagueEn?: string;
  language?: "mm" | "en";
}

export interface GroundedSourceLink {
  url: string;
  title?: string;
}

export interface AutoTeamStatsPayload {
  name: string;
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  splitPlayed?: number;
  splitGoalsFor?: number;
  splitGoalsAgainst?: number;
  recentForm?: string;
  xgForPerMatch?: number;
}

export interface AutoStatsResponse {
  ok: true;
  provider: "gemini-search-grounded";
  cached: boolean;
  fetchedAt: number;
  league: string;
  home: AutoTeamStatsPayload;
  away: AutoTeamStatsPayload;
  statsAreSplit: boolean;
  leagueAvgGoals: number;
  homeAdjPct: number;
  awayAdjPct: number;
  confidence: "high" | "medium" | "low";
  summary: string;
  keyFactors: string[];
  prediction: MatchPrediction;
  sources: GroundedSourceLink[];
}

export function clampNum(n: unknown, min: number, max: number, fallback: number): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function safeExternalUrl(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (!s || s.length > 500) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function autoStatsCacheKey(req: AutoStatsRequest): string {
  const h = (req.homeTeamEn || req.homeTeam).toLowerCase().trim();
  const a = (req.awayTeamEn || req.awayTeam).toLowerCase().trim();
  const l = (req.leagueEn || req.league || "").toLowerCase().trim();
  const day = new Date().toISOString().slice(0, 10);
  const lang = req.language === "en" ? "en" : "mm";
  return `${day}|${lang}|${l}|${h}|${a}`;
}

export function extractJsonObjectFromText(raw: string): Record<string, unknown> {
  const cleaned = String(raw ?? "").trim();
  if (!cleaned) {
    throw new Error("Empty model response while looking up team stats.");
  }

  // Direct parse first
  try {
    const direct = JSON.parse(cleaned);
    if (direct && typeof direct === "object" && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Try stripping code fences or locating outermost JSON object
  }

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  if (fenceMatch?.[1]) {
    try {
      const inner = JSON.parse(fenceMatch[1].trim());
      if (inner && typeof inner === "object" && !Array.isArray(inner)) {
        return inner as Record<string, unknown>;
      }
    } catch {
      // fall through
    }
  }

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = cleaned.slice(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(sliced);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }

  throw new Error("Could not parse structured JSON from AI stats lookup.");
}

export function extractGroundedSources(interaction: any): GroundedSourceLink[] {
  const byUrl = new Map<string, GroundedSourceLink>();
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const step of steps) {
    if (step?.type !== "model_output") continue;
    const contents = Array.isArray(step?.content) ? step.content : [];
    for (const block of contents) {
      if (block?.type !== "text") continue;
      const annotations = Array.isArray(block?.annotations) ? block.annotations : [];
      for (const ann of annotations) {
        if (ann?.type !== "url_citation") continue;
        const safeUrl = safeExternalUrl(ann?.url);
        if (!safeUrl || byUrl.has(safeUrl)) continue;
        const title = sanitizeText(ann?.title, 100);
        byUrl.set(safeUrl, { url: safeUrl, title: title || undefined });
      }
    }
  }
  return Array.from(byUrl.values()).slice(0, 6);
}

export function buildAutoStatsResponse(
  rawJson: Record<string, unknown>,
  req: AutoStatsRequest,
  sources: GroundedSourceLink[],
  nowMs = Date.now()
): AutoStatsResponse {
  const rawHome = (rawJson.home && typeof rawJson.home === "object" ? rawJson.home : {}) as Record<string, unknown>;
  const rawAway = (rawJson.away && typeof rawJson.away === "object" ? rawJson.away : {}) as Record<string, unknown>;

  const homePlayed = Math.round(clampNum(rawHome.played, 1, 60, 10));
  const homeGF = Math.round(clampNum(rawHome.goalsFor, 0, 200, Math.round(homePlayed * 1.35)));
  const homeGA = Math.round(clampNum(rawHome.goalsAgainst, 0, 200, Math.round(homePlayed * 1.35)));

  const awayPlayed = Math.round(clampNum(rawAway.played, 1, 60, 10));
  const awayGF = Math.round(clampNum(rawAway.goalsFor, 0, 200, Math.round(awayPlayed * 1.35)));
  const awayGA = Math.round(clampNum(rawAway.goalsAgainst, 0, 200, Math.round(awayPlayed * 1.35)));

  const hSplitP = rawHome.splitPlayed != null ? Math.round(clampNum(rawHome.splitPlayed, 0, 38, 0)) : 0;
  const aSplitP = rawAway.splitPlayed != null ? Math.round(clampNum(rawAway.splitPlayed, 0, 38, 0)) : 0;
  const hasValidSplits = hSplitP >= 3 && aSplitP >= 3;

  const hSplitGF = hasValidSplits
    ? Math.round(clampNum(rawHome.splitGoalsFor, 0, 150, 0))
    : undefined;
  const hSplitGA = hasValidSplits
    ? Math.round(clampNum(rawHome.splitGoalsAgainst, 0, 150, 0))
    : undefined;
  const aSplitGF = hasValidSplits
    ? Math.round(clampNum(rawAway.splitGoalsFor, 0, 150, 0))
    : undefined;
  const aSplitGA = hasValidSplits
    ? Math.round(clampNum(rawAway.splitGoalsAgainst, 0, 150, 0))
    : undefined;

  const hXgRaw = Number(rawHome.xgForPerMatch);
  const aXgRaw = Number(rawAway.xgForPerMatch);
  const homeXg = Number.isFinite(hXgRaw) && hXgRaw > 0.2 && hXgRaw <= 4.5 ? Math.round(hXgRaw * 100) / 100 : undefined;
  const awayXg = Number.isFinite(aXgRaw) && aXgRaw > 0.2 && aXgRaw <= 4.5 ? Math.round(aXgRaw * 100) / 100 : undefined;

  const leagueAvgGoals = Math.round(clampNum(rawJson.leagueAvgGoals, 0.7, 2.3, 1.35) * 100) / 100;
  const homeAdjPct = Math.round(clampNum(rawJson.homeAdjPct, -25, 25, 0));
  const awayAdjPct = Math.round(clampNum(rawJson.awayAdjPct, -25, 25, 0));

  const homeStrength: TeamStrength = {
    name: sanitizeText(rawHome.name, 80) || req.homeTeamEn || req.homeTeam,
    played: homePlayed,
    goalsFor: homeGF,
    goalsAgainst: homeGA,
    homePlayed: hasValidSplits ? hSplitP : undefined,
    homeGoalsFor: hSplitGF,
    homeGoalsAgainst: hSplitGA,
    xgForPerMatch: homeXg,
  };

  const awayStrength: TeamStrength = {
    name: sanitizeText(rawAway.name, 80) || req.awayTeamEn || req.awayTeam,
    played: awayPlayed,
    goalsFor: awayGF,
    goalsAgainst: awayGA,
    awayPlayed: hasValidSplits ? aSplitP : undefined,
    awayGoalsFor: aSplitGF,
    awayGoalsAgainst: aSplitGA,
    xgForPerMatch: awayXg,
  };

  const prediction = predictMatch({
    home: homeStrength,
    away: awayStrength,
    leagueAvgGoals,
    homeAdjPct,
    awayAdjPct,
    statsAreSplit: hasValidSplits,
  });

  const rawConf = String(rawJson.confidence ?? "").toLowerCase();
  const confidence: "high" | "medium" | "low" =
    rawConf === "high" || rawConf === "low" ? rawConf : "medium";

  const keyFactors = Array.isArray(rawJson.keyFactors)
    ? rawJson.keyFactors.map((f) => sanitizeText(f, 180)).filter(Boolean).slice(0, 5)
    : [];

  return {
    ok: true,
    provider: "gemini-search-grounded",
    cached: false,
    fetchedAt: nowMs,
    league: sanitizeText(rawJson.league, 80) || req.leagueEn || req.league || "",
    home: {
      name: homeStrength.name,
      played: homePlayed,
      goalsFor: homeGF,
      goalsAgainst: homeGA,
      splitPlayed: hasValidSplits ? hSplitP : undefined,
      splitGoalsFor: hSplitGF,
      splitGoalsAgainst: hSplitGA,
      recentForm: sanitizeText(rawHome.recentForm, 20).toUpperCase() || undefined,
      xgForPerMatch: homeXg,
    },
    away: {
      name: awayStrength.name,
      played: awayPlayed,
      goalsFor: awayGF,
      goalsAgainst: awayGA,
      splitPlayed: hasValidSplits ? aSplitP : undefined,
      splitGoalsFor: aSplitGF,
      splitGoalsAgainst: aSplitGA,
      recentForm: sanitizeText(rawAway.recentForm, 20).toUpperCase() || undefined,
      xgForPerMatch: awayXg,
    },
    statsAreSplit: hasValidSplits,
    leagueAvgGoals,
    homeAdjPct,
    awayAdjPct,
    confidence,
    summary: sanitizeText(rawJson.summary, 420),
    keyFactors,
    prediction,
    sources,
  };
}
