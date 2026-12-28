/**
 * Team-source filters for the Live scores page: show only the clubs that came
 * from the local odds sheet, the online odds sheet, or the comparison result.
 * The number on each chip is how many fixtures on the shown day involve one of
 * those clubs.
 *
 * Rendered inside the Filter drawer, so the default `stack` layout is a column
 * of full-width rows: the drawer is narrow and a sideways-scrolling strip would
 * hide options behind a swipe the reader has no cue for.
 */
import { Check } from "lucide-react";
import type { LiveTeamFilterId } from "../lib/liveTeamFilter";

interface LiveTeamFilterChipsProps {
  language: "mm" | "en";
  isLight: boolean;
  value: LiveTeamFilterId;
  counts: Record<LiveTeamFilterId, number>;
  available: Record<Exclude<LiveTeamFilterId, "all">, boolean>;
  onChange: (value: LiveTeamFilterId) => void;
  layout?: "stack" | "row";
}

export function LiveTeamFilterChips({
  language,
  isLight,
  value,
  counts,
  available,
  onChange,
  layout = "stack",
}: LiveTeamFilterChipsProps) {
  const options: Array<{
    id: LiveTeamFilterId;
    label: string;
    count: number;
    show: boolean;
  }> = [
    {
      id: "all",
      label: language === "mm" ? "အားလုံး" : "All teams",
      count: counts.all,
      show: true,
    },
    {
      id: "local",
      label: language === "mm" ? "Local စာရွက်" : "Local sheet",
      count: counts.local,
      show: available.local,
    },
    {
      id: "online",
      label: language === "mm" ? "Online စာရွက်" : "Online sheet",
      count: counts.online,
      show: available.online,
    },
    {
      id: "compared",
      label: language === "mm" ? "တိုက်စစ်ထားသော" : "Compared",
      count: counts.compared,
      show: available.compared,
    },
  ];
  if (!available.local && !available.online && !available.compared) return null;

  const stacked = layout === "stack";
  /**
   * Inside the drawer a resting row must not look pressed. A tinted rectangle
   * reads as "already selected" next to the one filled row, so the stack keeps
   * an unpainted background and only the chosen row carries the fill.
   */
  const chipIdle = stacked
    ? isLight
      ? "bg-transparent text-[#3a3a3c] hover:bg-black/[0.05] hover:text-[#111113]"
      : "bg-transparent text-[#c7c7cc] hover:bg-white/[0.08] hover:text-[#f5f5f7]"
    : isLight
      ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
      : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]";
  const chipActive = "liquid-active-item";

  return (
    <div
      role="group"
      aria-label={
        language === "mm" ? "အသင်းအလိုက် စစ်ထုတ်ရန်" : "Filter by scanned team"
      }
      className={
        stacked
          ? "flex w-full min-w-0 flex-col gap-1"
          : "flex w-full max-w-full min-w-0 items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      }
    >
      {options
        .filter((option) => option.show)
        .map((option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(active ? "all" : option.id)}
              aria-pressed={active}
              className={
                stacked
                  ? `flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold leading-[1.5] transition-all duration-150 ${active ? chipActive : chipIdle}`
                  : `inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold leading-[1.45] transition-all duration-150 ${active ? chipActive : chipIdle}`
              }
            >
              <span className="min-w-0 truncate">{option.label}</span>
              <span className="flex shrink-0 items-center gap-1.5 font-mono text-[12px] tabular-nums opacity-70">
                {option.count}
                {stacked && active && <Check className="h-3.5 w-3.5" strokeWidth={2.6} />}
              </span>
            </button>
          );
        })}
    </div>
  );
}
