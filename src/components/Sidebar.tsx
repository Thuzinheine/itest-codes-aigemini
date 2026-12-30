/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Navigation drawer.
 *
 * Sizes follow the admin-shell standard: 256px expanded, 72px collapsed to an
 * icon rail, 40px items on a 8px grid (44px on touch), 8px inset so the active
 * pill floats clear of the edge. Brand sits on top, destinations in the middle,
 * and a read-only API-key status at the foot. The Google profile and sign-out
 * are not repeated here: they already live in Settings, and the drawer stays a
 * navigation surface only.
 *
 * It used to live inline in App.tsx as six near-identical <button> blocks, so
 * every spacing tweak had to be repeated six times and one missed copy was
 * enough to look misaligned. Items come from a single array now, and every
 * measurement comes from the shell tokens in index.css.
 */

import {
  ChevronRight,
  History,
  Key,
  LayoutDashboard,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Scale,
  ScanText,
  Settings as SettingsIcon,
  ShieldCheck,
  Smartphone,
  Target,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { BrandLogo } from "./BrandLogo";

export type AppTab =
  | "dashboard"
  | "scan"
  | "compare"
  | "prediction"
  | "history"
  | "teamNames"
  | "liveScores"
  | "users"
  | "broadcast"
  | "userPreview"
  | "settings";

type BadgeTone = "emerald" | "amber" | "neutral";

interface NavItem {
  id: AppTab;
  icon: LucideIcon;
  labelKey?: string;
  /** Only the team-names entry is not in the translation dictionary. */
  labelText?: string;
  count?: number;
  tone?: BadgeTone;
  /** Dashboard gets a chevron instead of a counter. */
  chevron?: boolean;
}

export interface SidebarProps {
  language: "mm" | "en";
  isLight: boolean;
  activeTab: AppTab;
  mobileMenuOpen: boolean;
  /** Opens or closes the full drawer below md. */
  onToggleMobile: () => void;
  /** Collapses the drawer to the icon rail at md and up. */
  onToggleCollapse: () => void;
  onSelect: (tab: AppTab) => void;
  t: (key: string) => string;
  /** Icon-only rail on desktop. Mobile always shows the full drawer. */
  collapsed: boolean;
  /** Counters shown at the right edge of the relevant items. */
  scanCount: number;
  compareCount: number;
  historyCount: number;
  teamCount: number;
  usersCount?: number;
  usersPendingCount?: number;
  broadcastCount?: number;
  apiProvider: "gemini" | "openrouter";
  keyActive: boolean;
  maskedKey: string;
  onOpenApiSettings?: () => void;
  apiSettingsActive?: boolean;
}

/** Apple Liquid Glass active lens — pure translucent glass, zero blue slab. */
function activeItem(_isLight: boolean): string {
  return "liquid-active-item font-semibold";
}

/** Item background + label colour when the item is not the current page. */
function idleItem(isLight: boolean): string {
  return isLight
    ? "text-[#3a3a3c] hover:bg-black/[0.045] hover:text-[#111113]"
    : "text-[#d1d1d6]/90 hover:bg-white/[0.07] hover:text-white";
}

const BADGE_TONE: Record<BadgeTone, { light: string; dark: string }> = {
  emerald: { light: "text-[#6e6e73]", dark: "text-[#8e8e93]" },
  amber: { light: "text-[#b25000] font-semibold", dark: "text-[#ffd60a] font-semibold" },
  neutral: { light: "text-[#6e6e73]", dark: "text-[#8e8e93]" },
};

export function Sidebar({
  language,
  isLight,
  activeTab,
  mobileMenuOpen,
  onToggleMobile,
  onToggleCollapse,
  onSelect,
  t,
  collapsed,
  scanCount,
  compareCount,
  historyCount,
  teamCount,
  usersCount = 0,
  usersPendingCount = 0,
  broadcastCount = 0,
  apiProvider,
  keyActive,
  maskedKey,
  onOpenApiSettings,
  apiSettingsActive = false,
}: SidebarProps) {
  const items: NavItem[] = [
    { id: "dashboard", icon: LayoutDashboard, labelKey: "dash", chevron: true },
    { id: "scan", icon: ScanText, labelKey: "scan", count: scanCount, tone: "emerald" },
    { id: "compare", icon: Scale, labelKey: "compare", count: compareCount, tone: "amber" },
    {
      id: "prediction",
      icon: Target,
      labelText: language === "mm" ? "ခန့်မှန်းချက်" : "Prediction",
      chevron: true,
    },
    { id: "history", icon: History, labelKey: "history", count: historyCount, tone: "neutral" },
    {
      id: "teamNames",
      icon: Users,
      labelText: language === "mm" ? "အသင်းနာမည်များ" : "Team Names",
      count: teamCount,
      tone: "neutral",
    },
    {
      id: "liveScores",
      icon: Radio,
      labelText: language === "mm" ? "Live ရလဒ်" : "Live Scores",
      chevron: true,
    },
    {
      id: "users",
      icon: ShieldCheck,
      labelText: language === "mm" ? "Users & ခွင့်ပြုချက်" : "Users & Access",
      count: usersPendingCount > 0 ? usersPendingCount : usersCount > 0 ? usersCount : undefined,
      tone: usersPendingCount > 0 ? "amber" : "neutral",
      chevron: usersPendingCount === 0 && usersCount === 0,
    },
    {
      id: "broadcast",
      icon: Megaphone,
      labelText: language === "mm" ? "Notice ပို့ရန်" : "Send Notice",
      count: broadcastCount > 0 ? broadcastCount : undefined,
      tone: "emerald",
      chevron: broadcastCount === 0,
    },
    {
      id: "userPreview",
      icon: Smartphone,
      labelText: language === "mm" ? "User App Preview" : "User App Preview",
      chevron: true,
    },
    { id: "settings", icon: SettingsIcon, labelKey: "settings", chevron: true },
  ];

  const labelOf = (item: NavItem) => item.labelText ?? t(item.labelKey || "");

  /** Fixed 44px height with rounded-full AI Studio pill geometry; stationary left icon slot during rail collapse. */
  const itemBase =
    "group relative w-full h-11 flex items-center rounded-full font-medium text-sm transition-[background-color,color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.28,1.12,0.42,1)] hover:scale-[1.01] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50";

  const openLabel = language === "mm" ? "ဘေးဘက်ဘားကို ဖွင့်" : "Open sidebar";
  const closeLabel = language === "mm" ? "ဘေးဘက်ဘားကို ပိတ်" : "Close sidebar";

  const toggleButton = `group relative h-10 w-10 items-center justify-center rounded-full shrink-0 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
    isLight
      ? "text-[#3a3a3c] hover:bg-black/[0.06] hover:text-[#111113]"
      : "text-[#d1d1d6] hover:bg-white/[0.1] hover:text-white"
  }`;

  const tooltipPosition = collapsed
    ? "top-full right-0 mt-2 md:left-full md:right-auto md:top-1/2 md:mt-0 md:ml-3 md:-translate-y-1/2"
    : "top-full right-0 mt-2";

  const tooltipLook = `pointer-events-none absolute z-50 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium opacity-0 liquid-glass-menu transition-opacity duration-150 group-hover:delay-100 group-hover:opacity-100 group-focus-visible:opacity-100 ${
    isLight ? "text-[#111113]" : "text-white"
  }`;

  const easeRail = "ease-[cubic-bezier(0.28,1.08,0.42,1)]";

  return (
    <>
      {/* Phone & Tablet: soft dimmed scrim behind the floating Liquid Glass drawer. */}
      {mobileMenuOpen && (
        <div
          aria-hidden="true"
          onClick={onToggleMobile}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[6px] md:hidden animate-fadeIn"
        />
      )}

      <aside
        id="app-drawer"
        className={`fixed inset-y-0 left-0 z-40 w-[min(18rem,84vw)] pl-[env(safe-area-inset-left)] flex flex-col liquid-glass-drawer will-change-[width,transform] transition-[transform,width] duration-[280ms] ${easeRail} md:static md:inset-auto md:z-30 md:shrink-0 md:h-screen md:translate-x-0 md:pl-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "md:w-sidebar-collapsed" : "md:w-sidebar"}`}
      >
        {/* Brand block — clears iPhone/iPad safe area to match HomeGreeting */}
        <div
          className="px-3.5 pt-[max(1.25rem,calc(env(safe-area-inset-top,0px)+1.125rem))] pb-3 flex items-center shrink-0 min-h-[44px] lg:h-header lg:py-0"
        >
          <div className="min-w-0 flex-1 overflow-hidden">
            <div
              className={`flex w-full md:w-[216px] items-center gap-2.5 pr-2 whitespace-nowrap transition-[opacity,transform] duration-200 ${easeRail} ${
                collapsed ? "md:opacity-0 md:-translate-x-2 md:pointer-events-none" : "opacity-100 translate-x-0"
              }`}
            >
              <BrandLogo size={34} className="shrink-0" />
              <div className="min-w-0 py-0.5">
                <h1
                  className={`font-semibold text-[13.5px] leading-snug truncate ${
                    isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                  }`}
                >
                  {t("appName")}
                </h1>
                <span
                  className={`block text-[11px] font-normal leading-snug truncate ${
                    isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                  }`}
                >
                  {t("appSub")}
                </span>
              </div>
            </div>
          </div>

          {/* Mobile: closes the slide-over drawer. Completes a 44px target. */}
          <button
            type="button"
            onClick={onToggleMobile}
            aria-label={closeLabel}
            aria-expanded={mobileMenuOpen}
            aria-controls="app-drawer"
            className={`inline-flex md:hidden ml-auto ${toggleButton}`}
          >
            <X aria-hidden="true" strokeWidth={2.4} className="h-5 w-5" />
          </button>

          {/* Desktop: collapses the drawer to the icon rail. */}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? openLabel : closeLabel}
            aria-expanded={!collapsed}
            aria-controls="app-drawer"
            className={`hidden md:inline-flex shrink-0 ${toggleButton}`}
          >
          <span className="relative flex h-5 w-5 items-center justify-center">
            <PanelLeftClose
              aria-hidden="true"
              strokeWidth={2.2}
              className={`absolute h-5 w-5 transition-[transform,opacity] duration-200 ${
                collapsed ? "opacity-0 scale-75" : "opacity-100 scale-100"
              }`}
            />
            <PanelLeftOpen
              aria-hidden="true"
              strokeWidth={2.2}
              className={`absolute h-5 w-5 transition-[transform,opacity] duration-200 ${
                collapsed ? "opacity-100 scale-100" : "opacity-0 scale-75"
              }`}
            />
          </span>
          <span role="tooltip" className={`${tooltipPosition} ${tooltipLook}`}>
            {collapsed ? openLabel : closeLabel}
          </span>
        </button>
      </div>

      <nav
        aria-label="Main"
        className={`px-3.5 py-2 flex flex-col gap-1 flex-1 min-h-0 ${
          collapsed ? "overflow-y-auto md:overflow-visible" : "overflow-y-auto"
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            item.id === "settings"
              ? activeTab === "settings" && !apiSettingsActive
              : activeTab === item.id;
          const tone = BADGE_TONE[item.tone || "neutral"];
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? labelOf(item) : undefined}
              className={`${itemBase} ${active ? activeItem(isLight) : idleItem(isLight)}`}
            >
              {/* Fixed 44x44 icon anchor: never shifts a pixel during collapse/expand */}
              <span className="flex h-11 w-11 shrink-0 items-center justify-center">
                <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.25 : 1.9} />
              </span>

              <span className="min-w-0 flex-1 overflow-hidden">
                <span
                  className={`flex w-full md:w-[216px] items-center justify-between gap-2 pr-3.5 whitespace-nowrap transition-[opacity,transform] duration-200 ${easeRail} ${
                    collapsed ? "md:opacity-0 md:-translate-x-1.5 md:pointer-events-none" : "opacity-100 translate-x-0"
                  }`}
                >
                  <span className="truncate">{labelOf(item)}</span>
                  <span className="flex items-center justify-end shrink-0">
                    {item.chevron ? (
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-opacity ${active ? "opacity-70" : "opacity-30 group-hover:opacity-60"}`}
                        strokeWidth={2.2}
                      />
                    ) : (
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          active
                            ? isLight
                              ? "text-[#111113]/75 font-semibold"
                              : "text-white/85 font-semibold"
                            : isLight
                            ? tone.light
                            : tone.dark
                        }`}
                      >
                        {item.count ?? 0}
                      </span>
                    )}
                  </span>
                </span>
              </span>

              {collapsed && (
                <span role="tooltip" className={`hidden md:block ${tooltipPosition} ${tooltipLook}`}>
                  {labelOf(item)}
                  {!item.chevron && typeof item.count === "number" && item.count > 0 ? ` · ${item.count}` : ""}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Foot: single clean AI provider card across Phone, Tablet & Desktop. */}
      <div className="px-3.5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] shrink-0 md:pb-3.5">
        {(() => {
          const providerLabel = apiProvider === "openrouter" ? "OpenRouter" : "Google Gemini";
          const providerAria = keyActive
            ? `${providerLabel} · ${maskedKey}`
            : language === "mm"
            ? `${providerLabel} · Key မရှိသေးပါ`
            : `${providerLabel} · No key set`;

          return (
            <button
              type="button"
              onClick={onOpenApiSettings}
              aria-current={apiSettingsActive ? "page" : undefined}
              title={providerAria}
              aria-label={providerAria}
              className={`group relative w-full flex items-center text-left transition-[background-color,color,transform,box-shadow] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                collapsed
                  ? "min-h-[54px] rounded-2xl px-2.5 py-2 md:w-11 md:h-11 md:min-h-0 md:p-0 md:rounded-full md:justify-center md:mx-auto"
                  : "min-h-[54px] rounded-2xl px-2.5 py-2"
              } ${
                apiSettingsActive
                  ? "liquid-active-item"
                  : `liquid-glass-card ${
                      isLight
                        ? "text-[#3a3a3c] hover:bg-black/[0.04]"
                        : "text-[#d1d1d6] hover:bg-white/[0.08]"
                    }`
              }`}
            >
              <span
                className={`relative flex shrink-0 items-center justify-center rounded-full ${
                  collapsed ? "h-9 w-9 md:h-11 md:w-11" : "h-9 w-9"
                } ${isLight ? "bg-black/[0.045]" : "bg-white/[0.07]"}`}
              >
                <Key
                  className={`h-[16px] w-[16px] ${
                    keyActive
                      ? isLight
                        ? "text-[#10B981]"
                        : "text-[#6ee7b7]"
                      : isLight
                      ? "text-[#6e6e73]"
                      : "text-[#8e8e93]"
                  }`}
                  strokeWidth={2.15}
                />
                <span
                  className={`absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-2 ${
                    isLight ? "ring-white" : "ring-[#1c1c1e]"
                  } ${keyActive ? "bg-[#10B981]" : "bg-[#ff9f0a]"}`}
                />
              </span>

              <span
                className={`min-w-0 flex-1 ml-2.5 ${
                  collapsed ? "md:hidden" : ""
                }`}
              >
                <span
                  className={`block text-[13px] font-semibold leading-[1.3] truncate ${
                    apiSettingsActive
                      ? isLight
                        ? "text-[#111113]"
                        : "text-white"
                      : isLight
                      ? "text-[#111113]"
                      : "text-[#f5f5f7]"
                  }`}
                >
                  {providerLabel}
                </span>
                <span
                  className={`block mt-0.5 text-[11px] leading-[1.35] truncate ${
                    keyActive
                      ? apiSettingsActive
                        ? isLight
                          ? "text-[#3a3a3c] font-mono tabular-nums"
                          : "text-white/75 font-mono tabular-nums"
                        : isLight
                        ? "text-[#6e6e73] font-mono tabular-nums"
                        : "text-[#a1a1aa] font-mono tabular-nums"
                      : isLight
                      ? "text-[#9a5200] font-medium"
                      : "text-[#ffd60a] font-medium"
                  }`}
                >
                  {keyActive
                    ? maskedKey
                    : language === "mm"
                    ? "Key မရှိသေးပါ"
                    : "No key set"}
                </span>
              </span>

              {collapsed && (
                <span role="tooltip" className={`hidden md:block ${tooltipPosition} ${tooltipLook}`}>
                  {providerAria}
                </span>
              )}
            </button>
          );
        })()}
      </div>
    </aside>
    </>
  );
}
