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

export default function SelectField({
  value,
  options,
  onChange,
  isLight,
  placeholder = "Select...",
  className = "",
}: Props) {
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

  const field = `h-11 sm:h-10 w-full rounded-full px-4 pr-9 text-[13px] font-medium leading-[1.45] outline-none transition flex items-center text-left focus-visible:ring-2 focus-visible:ring-focus/40 ${
    isLight
      ? "bg-black/[0.045] text-[#111113] hover:bg-black/[0.08]"
      : "bg-white/[0.07] text-[#f5f5f7] hover:bg-white/[0.11]"
  }`;
  const muted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        className={field}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`min-w-0 truncate ${selected ? "" : muted}`}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 transition-transform ${
            open ? "rotate-180" : ""
          } ${muted}`}
        />
      </button>
      {open && (
        <div
          className="liquid-glass-menu absolute z-40 mt-1.5 w-full max-h-60 overflow-auto rounded-2xl p-1.5"
          role="listbox"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-[1.45] text-left transition ${
                  active
                    ? isLight
                      ? "bg-black/[0.07] text-[#111113] font-semibold"
                      : "bg-white/[0.12] text-white font-semibold"
                    : isLight
                    ? "text-[#48484a] hover:bg-black/[0.04]"
                    : "text-[#c7c7cc] hover:bg-white/[0.06]"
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
