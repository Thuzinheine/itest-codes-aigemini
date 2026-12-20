/**
 * Team-source filters for the Live scores page: show only the clubs that came
 * from the local odds sheet, the online odds sheet, or the comparison result.
 * The number on each chip is how many fixtures on the shown day involve one of
 * those clubs.
 */
import type { LiveTeamFilterId } from "../lib/liveTeamFilter";

interface LiveTeamFilterChipsProps {
  language: "mm" | "en";
  isLight: boolean;
  value: LiveTeamFilterId;
  counts: Record<LiveTeamFilterId, number>;
  available: Record<Exclude<LiveTeamFilterId, "all">, boolean>;
  onChange: (value: LiveTeamFilterId) => void;
}

export function LiveTeamFilterChips({
  language,
  isLight,
  value,
  counts,
  available,
  onChange,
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

  const chipIdle = isLight
    ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
    : "bg-slate-800/70 text-slate-300 hover:bg-slate-700";
  const chipActive = isLight
    ? "bg-fill text-on-fill shadow-sm shadow-emerald-900/20 hover:opacity-90"
    : "bg-fill text-on-fill shadow-sm shadow-emerald-500/25";

  return (
    <div
      role="group"
      aria-label={
        language === "mm" ? "အသင်းအလိုက် စစ်ထုတ်ရန်" : "Filter by scanned team"
      }
      className="flex w-full max-w-full min-w-0 items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {options
        .filter((option) => option.show)
        .map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(value === option.id ? "all" : option.id)}
            aria-pressed={value === option.id}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition ${
              value === option.id ? chipActive : chipIdle
            }`}
          >
            {option.label}
            <span className="tabular-nums opacity-70">{option.count}</span>
          </button>
        ))}
    </div>
  );
}
