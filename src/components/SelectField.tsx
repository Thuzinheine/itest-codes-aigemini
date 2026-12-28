import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string };

type Props = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  isLight: boolean;
  placeholder?: string;
  className?: string;
};

export default function SelectField({ value, options, onChange, isLight, placeholder = "Select...", className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const field = `h-10 w-full rounded-lg px-3 pr-8 text-[13px] outline-none transition flex items-center text-left ${isLight ? "bg-slate-100 text-slate-900 hover:bg-slate-200/70 focus:ring-1 focus:ring-slate-300" : "bg-white/[0.06] text-slate-100 hover:bg-white/[0.09] focus:ring-1 focus:ring-white/15"}`;
  const menu = `absolute z-30 mt-1 w-full max-h-60 overflow-auto rounded-xl border p-1 shadow-lg ${isLight ? "bg-white border-slate-200" : "bg-[#1c1c1e] border-white/[0.1]"}`;
  const muted = isLight ? "text-slate-500" : "text-slate-400";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button type="button" className={field} onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open}>
        <span className={`min-w-0 truncate ${selected ? "" : muted}`}>{selected?.label || placeholder}</span>
        <ChevronDown className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-transform ${open ? "rotate-180" : ""} ${muted}`} />
      </button>
      {open && (
        <div className={menu} role="listbox">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] text-left transition ${active
                  ? (isLight ? "bg-slate-100 text-slate-900" : "bg-white/[0.08] text-slate-100")
                  : (isLight ? "text-slate-700 hover:bg-slate-50" : "text-slate-200 hover:bg-white/[0.05]")
                }`}
              >
                <span className="min-w-0 truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0 opacity-80" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
