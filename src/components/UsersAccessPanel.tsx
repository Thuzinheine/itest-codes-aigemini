import React, { useMemo, useState } from "react";
import {
  Ban,
  Check,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import {
  PERMISSION_DEFS,
  addDaysIso,
  createMemberId,
  isMemberExpired,
  type AccessPermissionKey,
  type AccessRole,
  type AccessStatus,
  type ManagedMember,
  type RolePermissionMatrix,
} from "../lib/userAccessStore";

type PanelView = "members" | "permissions";
type StatusFilter = "all" | "pending" | "active" | "vip" | "suspended";

interface UsersAccessPanelProps {
  isLight: boolean;
  language: "mm" | "en";
  members: ManagedMember[];
  permissions: RolePermissionMatrix;
  currentAdminEmail?: string | null;
  onSaveMembers: (next: ManagedMember[]) => void;
  onSavePermissions: (next: RolePermissionMatrix) => void;
  onResetPermissions: () => void;
}

const ROLE_LABEL: Record<AccessRole, { mm: string; en: string }> = {
  admin: { mm: "Admin", en: "Admin" },
  vip: { mm: "VIP", en: "VIP" },
  free: { mm: "Free", en: "Free" },
};

const STATUS_LABEL: Record<AccessStatus, { mm: string; en: string }> = {
  pending: { mm: "စောင့်ဆိုင်း", en: "Pending" },
  active: { mm: "ဖွင့်ထား", en: "Active" },
  suspended: { mm: "ပိတ်ထား", en: "Suspended" },
};

export function UsersAccessPanel({
  isLight,
  language,
  members,
  permissions,
  currentAdminEmail,
  onSaveMembers,
  onSavePermissions,
  onResetPermissions,
}: UsersAccessPanelProps) {
  const mm = language === "mm";
  const [view, setView] = useState<PanelView>("members");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Add / Edit member sheet state
  const [sheetMode, setSheetMode] = useState<"closed" | "add" | "edit">("closed");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [draftName, setDraftName] = useState("");
  const [draftEmail, setDraftEmail] = useState("");
  const [draftRole, setDraftRole] = useState<AccessRole>("free");
  const [draftStatus, setDraftStatus] = useState<AccessStatus>("active");
  const [draftExpiresAt, setDraftExpiresAt] = useState<string>("");
  const [draftMaxDevices, setDraftMaxDevices] = useState<number>(2);
  const [draftNote, setDraftNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let vip = 0;
    let suspended = 0;
    for (const m of members) {
      if (m.status === "pending") pending += 1;
      if (m.status === "active") active += 1;
      if (m.status === "suspended") suspended += 1;
      if (m.role === "vip" && m.status !== "suspended") vip += 1;
    }
    return { total: members.length, pending, active, vip, suspended };
  }, [members]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...members]
      .filter((m) => {
        if (statusFilter === "pending" && m.status !== "pending") return false;
        if (statusFilter === "active" && m.status !== "active") return false;
        if (statusFilter === "vip" && m.role !== "vip") return false;
        if (statusFilter === "suspended" && m.status !== "suspended") return false;
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.note.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === "pending" && b.status !== "pending") return -1;
        if (b.status === "pending" && a.status !== "pending") return 1;
        return b.createdAt - a.createdAt;
      });
  }, [members, query, statusFilter]);

  const viewPerms = useMemo(
    () => PERMISSION_DEFS.filter((d) => d.group === "view"),
    []
  );
  const managePerms = useMemo(
    () => PERMISSION_DEFS.filter((d) => d.group === "manage"),
    []
  );

  const openAddSheet = () => {
    setFormError(null);
    setConfirmDelete(false);
    setEditingId(null);
    setDraftName("");
    setDraftEmail("");
    setDraftRole("free");
    setDraftStatus("active");
    setDraftExpiresAt("");
    setDraftMaxDevices(2);
    setDraftNote("");
    setSheetMode("add");
  };

  const openEditSheet = (member: ManagedMember) => {
    setFormError(null);
    setConfirmDelete(false);
    setEditingId(member.id);
    setDraftName(member.name);
    setDraftEmail(member.email);
    setDraftRole(member.role);
    setDraftStatus(member.status);
    setDraftExpiresAt(member.expiresAt || "");
    setDraftMaxDevices(member.maxDevices || 1);
    setDraftNote(member.note || "");
    setSheetMode("edit");
  };

  const closeSheet = () => {
    setSheetMode("closed");
    setEditingId(null);
    setConfirmDelete(false);
    setFormError(null);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    const email = draftEmail.trim().toLowerCase();
    const name = draftName.trim() || email.split("@")[0] || "Member";
    if (!email || !email.includes("@")) {
      setFormError(mm ? "မှန်ကန်သော Email ထည့်ပါ။" : "Please enter a valid email address.");
      return;
    }
    const duplicate = members.find(
      (m) => m.email.toLowerCase() === email && m.id !== editingId
    );
    if (duplicate) {
      setFormError(
        mm ? "ဒီ Email ကို ထည့်ပြီးသား ဖြစ်နေပါသည်။" : "This email is already in the list."
      );
      return;
    }

    if (sheetMode === "add") {
      const nextMember: ManagedMember = {
        id: createMemberId(),
        name,
        email,
        role: draftRole,
        status: draftStatus,
        expiresAt: draftExpiresAt.trim() || null,
        maxDevices: Math.max(1, Math.min(5, draftMaxDevices)),
        note: draftNote.trim(),
        createdAt: Date.now(),
        lastActiveAt: null,
      };
      onSaveMembers([nextMember, ...members]);
    } else if (sheetMode === "edit" && editingId) {
      onSaveMembers(
        members.map((m) =>
          m.id === editingId
            ? {
                ...m,
                name,
                email,
                role: draftRole,
                status: draftStatus,
                expiresAt: draftExpiresAt.trim() || null,
                maxDevices: Math.max(1, Math.min(5, draftMaxDevices)),
                note: draftNote.trim(),
              }
            : m
        )
      );
    }
    closeSheet();
  };

  const handleQuickStatus = (id: string, status: AccessStatus) => {
    onSaveMembers(members.map((m) => (m.id === id ? { ...m, status } : m)));
  };

  const handleDeleteMember = () => {
    if (!editingId) return;
    onSaveMembers(members.filter((m) => m.id !== editingId));
    closeSheet();
  };

  const togglePermission = (role: AccessRole, key: AccessPermissionKey) => {
    const def = PERMISSION_DEFS.find((d) => d.key === key);
    if (role === "admin" && def?.lockForAdmin) return;
    onSavePermissions({
      ...permissions,
      [role]: {
        ...permissions[role],
        [key]: !permissions[role][key],
      },
    });
  };

  const statusTextClass = (member: ManagedMember) => {
    if (member.status === "suspended" || isMemberExpired(member)) {
      return isLight ? "text-[#DC2626]" : "text-[#FF453A]";
    }
    if (member.status === "pending") return "text-warn";
    return isLight ? "text-[#16a34a]" : "text-[#30d158]";
  };

  const statusDotClass = (member: ManagedMember) => {
    if (member.status === "suspended" || isMemberExpired(member)) {
      return isLight ? "bg-[#DC2626]" : "bg-[#FF453A]";
    }
    if (member.status === "pending") return "bg-[#ff9f0a]";
    return isLight ? "bg-[#34c759]" : "bg-[#30d158]";
  };

  const statusDisplayText = (member: ManagedMember) => {
    if (member.status === "active" && isMemberExpired(member)) {
      return mm ? "သက်တမ်းကုန်" : "Expired";
    }
    return STATUS_LABEL[member.status][language];
  };

  // Unified Apple Liquid Glass palette
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const segmentTrack = isLight ? "bg-black/[0.05]" : "bg-white/[0.07]";
  const segmentIdle = isLight
    ? "text-[#48484a] hover:text-[#111113]"
    : "text-[#c7c7cc] hover:text-white";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const primaryPill = isLight
    ? "bg-[#111113] text-white hover:bg-[#2c2c2e]"
    : "bg-[#f5f5f7] text-[#111113] hover:bg-white";
  const rowHover = isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.035]";
  const inputClass = `w-full h-10 rounded-full px-4 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 focus-visible:ring-focus/40 ${
    isLight
      ? "bg-black/[0.045] border-transparent text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.14]"
      : "bg-white/[0.07] border-transparent text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-white/[0.2]"
  }`;

  const editingMember =
    sheetMode === "edit" && editingId
      ? members.find((m) => m.id === editingId) ?? null
      : null;

  const isCurrentAdmin =
    Boolean(editingMember && currentAdminEmail) &&
    editingMember?.email.toLowerCase() === currentAdminEmail?.toLowerCase();

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-fadeIn">
      {/* Header row (mobile title + desktop subtitle) */}
      <div className="md:hidden space-y-1">
        <h2 className={`text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.45] ${inkPrimary}`}>
          {mm ? "Users & ခွင့်ပြုချက်" : "Users & Access"}
        </h2>
        <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
          {mm
            ? "အဖွဲ့ဝင် Approve၊ Role သက်တမ်းနှင့် ကြည့်ခွင့် စီမံခန်း"
            : "Approve members, set expiry dates, and configure permissions"}
        </p>
      </div>

      {/* Top controls: Liquid Glass segmented switcher + primary pill CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={mm ? "စီမံခန့်ခွဲမှု အပိုင်း" : "Access management view"}
          className={`inline-flex w-full sm:w-auto items-center gap-1 rounded-full p-1 ${segmentTrack}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "members"}
            onClick={() => setView("members")}
            className={`flex-1 sm:flex-none inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] whitespace-nowrap transition-all ${
              view === "members" ? "liquid-active-item" : segmentIdle
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{mm ? "အဖွဲ့ဝင်များ" : "Members"}</span>
            <span className="font-mono text-[11px] tabular-nums opacity-65">{counts.total}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "permissions"}
            onClick={() => setView("permissions")}
            className={`flex-1 sm:flex-none inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] whitespace-nowrap transition-all ${
              view === "permissions" ? "liquid-active-item" : segmentIdle
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{mm ? "ခွင့်ပြုချက်များ" : "Permissions"}</span>
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {view === "members" ? (
            <button
              type="button"
              onClick={openAddSheet}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] whitespace-nowrap transition active:scale-[0.98] ${primaryPill}`}
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{mm ? "အဖွဲ့ဝင် ထည့်ရန်" : "Add Member"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetPermissions}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] whitespace-nowrap transition active:scale-[0.98] ${tonalPill}`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>{mm ? "မူလအတိုင်း ပြန်ထား" : "Reset Defaults"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Quiet frosted note (no heavy box border) */}
      <p
        className={`rounded-2xl px-4 py-2.5 text-[12px] leading-[1.65] ${
          isLight ? "bg-black/[0.03] text-[#48484a]" : "bg-white/[0.04] text-[#a1a1aa]"
        }`}
      >
        {mm
          ? "UI အစမ်းပုံစံ — အပြောင်းအလဲတွေကို ဒီ browser ထဲမှာပဲ ယာယီသိမ်းထားပါတယ်။ Live အကောင့်/API ကန့်သတ်မှုကို အသင့်ဖြစ်တဲ့အခါ Firebase Auth နဲ့ Backend မှာ ဆက်ချိတ်ပေးပါမယ်။"
          : "UI draft mode — changes are saved in this browser for review. Live sign-in, Firestore rules, and backend API gating can be connected when you are ready."}
      </p>

      {/* MEMBERS VIEW */}
      {view === "members" && (
        <div className="space-y-4">
          {/* Quiet unboxed 4-tile summary strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {([
              { id: "all" as const, label: mm ? "စုစုပေါင်း" : "Total", value: counts.total, dot: isLight ? "bg-black/25" : "bg-white/30", valCls: inkPrimary },
              { id: "pending" as const, label: mm ? "စောင့်ဆိုင်း" : "Pending", value: counts.pending, dot: "bg-[#ff9f0a]", valCls: counts.pending > 0 ? "text-warn" : inkPrimary },
              { id: "active" as const, label: mm ? "ဖွင့်ထား" : "Active", value: counts.active, dot: isLight ? "bg-[#34c759]" : "bg-[#30d158]", valCls: inkPrimary },
              { id: "suspended" as const, label: mm ? "ပိတ်ထား" : "Suspended", value: counts.suspended, dot: isLight ? "bg-[#DC2626]" : "bg-[#FF453A]", valCls: counts.suspended > 0 ? (isLight ? "text-[#DC2626]" : "text-[#FF453A]") : inkPrimary },
            ]).map((card) => {
              const active = statusFilter === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setStatusFilter(card.id)}
                  className={`liquid-glass-card rounded-2xl p-3.5 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[82px] ${
                    active
                      ? isLight
                        ? "ring-[1.5px] ring-black/20"
                        : "ring-[1.5px] ring-white/25"
                      : ""
                  }`}
                >
                  <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${card.dot}`} aria-hidden="true" />
                    <span>{card.label}</span>
                  </span>
                  <span className={`mt-2 font-mono text-2xl font-bold tabular-nums leading-none ${card.valCls}`}>
                    {card.value}
                  </span>
                </button>
              );
            })}
          </div>

          <section className="liquid-glass-card rounded-2xl overflow-hidden">
            {/* Search & filter bar */}
            <div className={`border-b px-4 py-3.5 sm:px-5 space-y-3 ${hairline}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-[1.55]">
                <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 ${inkMuted}`}>
                  <span>
                    {mm ? "စုစုပေါင်း" : "Total"}{" "}
                    <strong className={`font-mono tabular-nums font-semibold ${inkPrimary}`}>{counts.total}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    VIP{" "}
                    <strong className={`font-mono tabular-nums font-semibold ${inkPrimary}`}>{counts.vip}</strong>
                  </span>
                  {counts.pending > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-warn font-semibold">
                        {mm ? "စောင့်ဆိုင်း" : "Pending"}{" "}
                        <span className="font-mono tabular-nums">{counts.pending}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search
                    className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${inkMuted}`}
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={mm ? "နာမည် သို့မဟုတ် Email ရှာရန်…" : "Search name or email…"}
                    className={`${inputClass} pl-10 pr-4`}
                  />
                </div>

                <div className={`flex w-full max-w-full lg:w-auto items-center gap-1 overflow-x-auto rounded-full p-1 self-start lg:self-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${segmentTrack}`}>
                  {(
                    [
                      { id: "all", label: mm ? "အားလုံး" : "All" },
                      { id: "pending", label: mm ? "စောင့်ဆိုင်း" : "Pending" },
                      { id: "active", label: mm ? "ဖွင့်ထား" : "Active" },
                      { id: "vip", label: "VIP" },
                      { id: "suspended", label: mm ? "ပိတ်ထား" : "Suspended" },
                    ] as const
                  ).map((opt) => {
                    const active = statusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        className={`h-9 lg:h-8 shrink-0 rounded-full px-3.5 text-[12px] font-semibold leading-[1.45] whitespace-nowrap transition-all ${
                          active ? "liquid-active-item" : segmentIdle
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Empty state */}
            {filtered.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-3">
                <div
                  className={`mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full ${
                    isLight ? "bg-black/[0.045] text-[#6e6e73]" : "bg-white/[0.06] text-[#8e8e93]"
                  }`}
                >
                  <UserPlus className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <p className={`text-[14px] font-semibold leading-[1.5] ${inkPrimary}`}>
                    {members.length === 0
                      ? mm
                        ? "အဖွဲ့ဝင် စာရင်း မရှိသေးပါ။"
                        : "No members added yet"
                      : mm
                      ? "ရှာဖွေမှုနှင့် ကိုက်ညီသော အဖွဲ့ဝင် မရှိပါ။"
                      : "No members match your filter"}
                  </p>
                  <p className={`text-[12.5px] leading-[1.65] max-w-sm mx-auto ${inkMuted}`}>
                    {members.length === 0
                      ? mm
                        ? "Google/Email ဖြင့် စာရင်းသွင်းလာသူများ ဒီနေရာမှာ ပေါ်လာပါမည်။ အခုစမ်းကြည့်ရန် အဖွဲ့ဝင်အသစ် ထည့်နိုင်ပါသည်။"
                        : "Users who request access will appear here. Add a member to preview approval, roles, and expiry dates."
                      : mm
                      ? "Filter သို့မဟုတ် ရှာဖွေစာသားကို ပြန်ပြောင်းကြည့်ပါ။"
                      : "Try clearing the search query or switching status filter."}
                  </p>
                </div>
                {members.length === 0 ? (
                  <button
                    type="button"
                    onClick={openAddSheet}
                    className={`mt-1 inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] transition active:scale-[0.98] ${primaryPill}`}
                  >
                    <Plus className="h-4 w-4" />
                    <span>{mm ? "ပထမဆုံး အဖွဲ့ဝင် ထည့်ရန်" : "Add First Member"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setStatusFilter("all");
                    }}
                    className={`mt-1 inline-flex h-9 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] transition active:scale-[0.98] ${tonalPill}`}
                  >
                    {mm ? "Filter ရှင်းရန်" : "Clear Filters"}
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop table (lg+ so portrait tablets get spacious list cards) */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className={`border-b text-[11.5px] font-semibold leading-[1.45] ${hairline} ${inkMuted}`}>
                        <th className="py-3 pl-5 pr-3">{mm ? "အဖွဲ့ဝင်" : "Member"}</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3">{mm ? "အခြေအနေ" : "Status"}</th>
                        <th className="py-3 px-3">{mm ? "သက်တမ်း" : "Expiry"}</th>
                        <th className="py-3 px-3 text-right">Devices</th>
                        <th className="py-3 pl-3 pr-5 text-right">{mm ? "စီမံရန်" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${divideLine}`}>
                      {filtered.map((member) => {
                        const expired = isMemberExpired(member);
                        return (
                          <tr key={member.id} className={`transition-colors ${rowHover}`}>
                            <td className="py-3.5 pl-5 pr-3 min-w-0 max-w-[260px]">
                              <div className="flex flex-col min-w-0">
                                <span className={`text-[13.5px] font-semibold leading-[1.5] truncate ${inkPrimary}`}>
                                  {member.name}
                                </span>
                                <span className={`text-[12px] leading-[1.45] truncate ${inkMuted}`}>
                                  {member.email}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap text-[12px] font-semibold leading-[1.45]">
                              <span
                                className={
                                  member.role === "admin"
                                    ? inkPrimary
                                    : member.role === "vip"
                                    ? "text-warn"
                                    : inkSecondary
                                }
                              >
                                {ROLE_LABEL[member.role][language]}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap text-[12px] font-medium leading-[1.45]">
                              <span className={`inline-flex items-center gap-1.5 ${statusTextClass(member)}`}>
                                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusDotClass(member)}`} aria-hidden="true" />
                                <span>{statusDisplayText(member)}</span>
                              </span>
                            </td>
                            <td
                              className={`py-3.5 px-3 whitespace-nowrap font-mono text-[12px] tabular-nums leading-[1.45] ${
                                expired
                                  ? isLight
                                    ? "text-[#DC2626] font-semibold"
                                    : "text-[#FF453A] font-semibold"
                                  : inkMuted
                              }`}
                            >
                              {member.expiresAt || (mm ? "အကန့်အသတ်မရှိ" : "Unlimited")}
                            </td>
                            <td className={`py-3.5 px-3 text-right font-mono text-[12px] tabular-nums ${inkMuted}`}>
                              {member.maxDevices}
                            </td>
                            <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {member.status === "pending" && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStatus(member.id, "active")}
                                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[#34c759] px-3 text-[12px] font-semibold text-white transition hover:brightness-95 active:scale-[0.98]"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Approve</span>
                                  </button>
                                )}
                                {member.status === "active" &&
                                  member.email.toLowerCase() !== currentAdminEmail?.toLowerCase() && (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickStatus(member.id, "suspended")}
                                      title={mm ? "ယာယီပိတ်ရန်" : "Suspend"}
                                      aria-label={mm ? "ယာယီပိတ်ရန်" : "Suspend"}
                                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
                                        isLight
                                          ? "bg-black/[0.045] text-[#6e6e73] hover:bg-red-500/[0.12] hover:text-[#DC2626]"
                                          : "bg-white/[0.06] text-[#8e8e93] hover:bg-[#FF453A]/[0.18] hover:text-[#FF453A]"
                                      }`}
                                    >
                                      <Ban className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                {member.status === "suspended" && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStatus(member.id, "active")}
                                    className={`inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold transition ${
                                      isLight
                                        ? "bg-[#34c759]/[0.12] text-[#15803d] hover:bg-[#34c759]/[0.2]"
                                        : "bg-[#30d158]/[0.16] text-[#30d158] hover:bg-[#30d158]/[0.24]"
                                    }`}
                                  >
                                    {mm ? "ပြန်ဖွင့်" : "Restore"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditSheet(member)}
                                  className={`inline-flex h-8 items-center rounded-full px-3.5 text-[12px] font-semibold leading-[1.35] transition active:scale-[0.98] ${tonalPill}`}
                                >
                                  {mm ? "ပြင်မည်" : "Manage"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Phone & portrait tablet hairline-divided list */}
                <ul className={`lg:hidden divide-y ${divideLine}`}>
                  {filtered.map((member) => {
                    const expired = isMemberExpired(member);
                    return (
                      <li key={member.id}>
                        <button
                          type="button"
                          onClick={() => openEditSheet(member)}
                          className={`w-full text-left px-4 py-3.5 transition flex items-start justify-between gap-3 ${rowHover}`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <span className={`block text-[13.5px] font-semibold leading-[1.5] truncate ${inkPrimary}`}>
                              {member.name}
                            </span>
                            <p className={`text-[12px] leading-[1.45] truncate ${inkMuted}`}>{member.email}</p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-[1.5]">
                              <span className={`font-semibold ${inkSecondary}`}>
                                {ROLE_LABEL[member.role][language]}
                              </span>
                              <span aria-hidden="true" className={inkMuted}>·</span>
                              <span className={`inline-flex items-center gap-1 font-medium ${statusTextClass(member)}`}>
                                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusDotClass(member)}`} aria-hidden="true" />
                                {statusDisplayText(member)}
                              </span>
                              <span aria-hidden="true" className={inkMuted}>·</span>
                              <span
                                className={`font-mono tabular-nums ${
                                  expired
                                    ? isLight
                                      ? "text-[#DC2626]"
                                      : "text-[#FF453A]"
                                    : inkMuted
                                }`}
                              >
                                {member.expiresAt || (mm ? "အကန့်အသတ်မရှိ" : "Unlimited")}
                              </span>
                            </div>
                          </div>

                          {member.status === "pending" && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleQuickStatus(member.id, "active");
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleQuickStatus(member.id, "active");
                                }
                              }}
                              className="shrink-0 inline-flex h-9 items-center gap-1 rounded-full bg-[#34c759] px-3.5 text-[12px] font-semibold text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      )}

      {/* PERMISSIONS MATRIX VIEW */}
      {view === "permissions" && (
        <section className="liquid-glass-card rounded-2xl overflow-hidden">
          <div className={`border-b px-5 py-4 ${hairline}`}>
            <h3 className={`text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
              {mm ? "Role အလိုက် ခွင့်ပြုချက် ဇယား" : "Role Permission Matrix"}
            </h3>
            <p className={`text-[12.5px] mt-0.5 leading-[1.6] ${inkMuted}`}>
              {mm
                ? "Role တစ်ခုချင်းစီ ဘာကိုကြည့်ခွင့်ရှိမလဲ၊ ဘာကိုပြင်ခွင့်ရှိမလဲ ဖွင့်/ပိတ် သတ်မှတ်ပါ။"
                : "Toggle what each role can view or manage."}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[460px]">
              <thead>
                <tr className={`border-b text-[11.5px] font-semibold leading-[1.45] ${hairline} ${inkMuted}`}>
                  <th className="py-3 pl-5 pr-3">
                    {mm ? "လုပ်ဆောင်ချက်" : "Capability"}
                  </th>
                  {(["admin", "vip", "free"] as const).map((role) => (
                    <th key={role} className="py-3 px-3 text-center w-20 sm:w-24">
                      {ROLE_LABEL[role][language]}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className={`divide-y ${divideLine}`}>
                <tr>
                  <td
                    colSpan={4}
                    className={`px-5 pt-4 pb-2 text-[11.5px] font-semibold leading-[1.45] ${
                      isLight ? "text-[#6e6e73] bg-black/[0.02]" : "text-[#8e8e93] bg-white/[0.025]"
                    }`}
                  >
                    {mm ? "ကြည့်ရှုခွင့် (Viewer)" : "Viewing Access"}
                  </td>
                </tr>
                {viewPerms.map((def) => (
                  <PermissionRow
                    key={def.key}
                    def={def}
                    language={language}
                    isLight={isLight}
                    permissions={permissions}
                    onToggle={togglePermission}
                  />
                ))}

                <tr>
                  <td
                    colSpan={4}
                    className={`px-5 pt-4 pb-2 text-[11.5px] font-semibold leading-[1.45] ${
                      isLight ? "text-[#6e6e73] bg-black/[0.02]" : "text-[#8e8e93] bg-white/[0.025]"
                    }`}
                  >
                    {mm ? "စီမံခန့်ခွဲခွင့် (Admin)" : "Management Access"}
                  </td>
                </tr>
                {managePerms.map((def) => (
                  <PermissionRow
                    key={def.key}
                    def={def}
                    language={language}
                    isLight={isLight}
                    permissions={permissions}
                    onToggle={togglePermission}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ADD / EDIT MEMBER SHEET */}
      {sheetMode !== "closed" && (
        <div
          role="presentation"
          onClick={closeSheet}
          className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 p-0 lg:p-4 backdrop-blur-[4px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              sheetMode === "add"
                ? mm
                  ? "အဖွဲ့ဝင်အသစ် ထည့်ရန်"
                  : "Add member"
                : mm
                ? "အဖွဲ့ဝင် စီမံရန်"
                : "Manage member"
            }
            onClick={(e) => e.stopPropagation()}
            className={`liquid-glass-menu mix555-sheet-panel flex w-full max-w-none md:max-w-lg max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px] lg:rounded-3xl ${inkPrimary}`}
          >
            {/* Mobile drag handle */}
            <div className="flex shrink-0 justify-center pt-2.5 pb-1 lg:hidden">
              <span
                aria-hidden="true"
                className={`h-1 w-10 rounded-full ${isLight ? "bg-black/20" : "bg-white/25"}`}
              />
            </div>

            <div className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5 ${hairline}`}>
              <h3 className="text-[15.5px] font-bold tracking-[-0.01em] leading-[1.45]">
                {sheetMode === "add"
                  ? mm
                    ? "အဖွဲ့ဝင်အသစ် ထည့်ရန်"
                    : "Add Member"
                  : mm
                  ? "အဖွဲ့ဝင် စီမံရန်"
                  : "Manage Member"}
              </h3>
              <button
                type="button"
                onClick={closeSheet}
                aria-label={mm ? "ပိတ်ရန်" : "Close"}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-full transition ${tonalPill}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveMember}
              className="flex-1 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
            >
              {formError && (
                <p
                  className={`rounded-2xl px-3.5 py-2.5 text-[12px] font-medium leading-[1.55] ${
                    isLight
                      ? "bg-red-500/[0.1] text-[#DC2626]"
                      : "bg-[#FF453A]/[0.14] text-[#FF453A]"
                  }`}
                >
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>
                    {mm ? "နာမည်" : "Display Name"}
                  </span>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder={mm ? "ဥပမာ - Ko Aung" : "e.g. Ko Aung"}
                    className={inputClass}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>Email</span>
                  <input
                    type="email"
                    required
                    value={draftEmail}
                    onChange={(e) => setDraftEmail(e.target.value)}
                    placeholder="user@example.com"
                    disabled={isCurrentAdmin}
                    className={`${inputClass} ${isCurrentAdmin ? "opacity-55 cursor-not-allowed" : ""}`}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>Role</span>
                  <div className={`grid grid-cols-3 gap-1 rounded-full p-1 ${segmentTrack}`}>
                    {(["admin", "vip", "free"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={isCurrentAdmin && r !== "admin"}
                        onClick={() => setDraftRole(r)}
                        className={`h-9 rounded-full px-2 text-[12px] font-semibold leading-[1.45] truncate transition-all disabled:opacity-45 ${
                          draftRole === r ? "liquid-active-item" : segmentIdle
                        }`}
                      >
                        {ROLE_LABEL[r][language]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>
                    {mm ? "အခြေအနေ" : "Status"}
                  </span>
                  <div className={`grid grid-cols-3 gap-1 rounded-full p-1 ${segmentTrack}`}>
                    {(["pending", "active", "suspended"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={isCurrentAdmin && st !== "active"}
                        onClick={() => setDraftStatus(st)}
                        className={`h-9 rounded-full px-1.5 text-[11.5px] sm:text-[12px] font-semibold leading-[1.45] truncate transition-all disabled:opacity-45 ${
                          draftStatus === st ? "liquid-active-item" : segmentIdle
                        }`}
                      >
                        {STATUS_LABEL[st][language]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Expiry + quick presets */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>
                    {mm ? "သက်တမ်းကုန်ရက်" : "Expiry Date"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: "+7d", days: 7 },
                      { label: "+30d", days: 30 },
                      { label: "+90d", days: 90 },
                    ].map((preset) => (
                      <button
                        key={preset.days}
                        type="button"
                        onClick={() => setDraftExpiresAt(addDaysIso(preset.days))}
                        className={`inline-flex h-7 items-center rounded-full px-2.5 font-mono text-[11px] font-semibold transition ${tonalPill}`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDraftExpiresAt("")}
                      className={`inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold transition ${tonalPill}`}
                    >
                      {mm ? "မရှိ" : "None"}
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  value={draftExpiresAt}
                  onChange={(e) => setDraftExpiresAt(e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1.5">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>
                    {mm ? "Device အရေအတွက်" : "Max Devices"}
                  </span>
                  <select
                    value={draftMaxDevices}
                    onChange={(e) => setDraftMaxDevices(Number(e.target.value))}
                    className={`${inputClass} font-mono tabular-nums`}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {mm ? "လုံး" : n === 1 ? "device" : "devices"}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2 space-y-1.5">
                  <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>
                    {mm ? "မှတ်ချက်" : "Note"}
                  </span>
                  <input
                    type="text"
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder={mm ? "ဥပမာ - KPay ၁ လစာ ရှင်းပြီး" : "Optional note"}
                    className={inputClass}
                  />
                </label>
              </div>

              <div className={`flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t ${hairline}`}>
                {sheetMode === "edit" && !isCurrentAdmin ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeleteMember}
                        className="inline-flex h-9 items-center gap-1 rounded-full bg-[#DC2626] px-3.5 text-[12px] font-semibold text-white transition hover:bg-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{mm ? "အတည်ပြု ဖျက်မည်" : "Confirm Delete"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className={`h-9 rounded-full px-3 text-[12px] font-semibold transition ${inkMuted}`}
                      >
                        {mm ? "မဖျက်တော့" : "Cancel"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className={`inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12px] font-semibold transition ${
                        isLight
                          ? "text-[#DC2626] hover:bg-red-500/[0.08]"
                          : "text-[#FF453A] hover:bg-[#FF453A]/[0.14]"
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{mm ? "ဖျက်မည်" : "Remove"}</span>
                    </button>
                  )
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeSheet}
                    className={`h-9 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] transition ${tonalPill}`}
                  >
                    {mm ? "ပိတ်မည်" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    className={`h-9 rounded-full px-5 text-[12.5px] font-semibold leading-[1.4] transition active:scale-[0.98] ${primaryPill}`}
                  >
                    {sheetMode === "add"
                      ? mm
                        ? "ထည့်မည်"
                        : "Add"
                      : mm
                      ? "သိမ်းမည်"
                      : "Save"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface PermissionRowProps {
  def: (typeof PERMISSION_DEFS)[number];
  language: "mm" | "en";
  isLight: boolean;
  permissions: RolePermissionMatrix;
  onToggle: (role: AccessRole, key: AccessPermissionKey) => void;
}

function PermissionRow({
  def,
  language,
  isLight,
  permissions,
  onToggle,
}: PermissionRowProps) {
  const mm = language === "mm";
  return (
    <tr className={`transition-colors ${isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.035]"}`}>
      <td className="py-3.5 pl-5 pr-3">
        <div className={`text-[13.5px] font-semibold leading-[1.5] ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
          {mm ? def.labelMm : def.labelEn}
        </div>
        <div className={`text-[12px] leading-[1.55] mt-0.5 ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
          {mm ? def.descMm : def.descEn}
        </div>
      </td>
      {(["admin", "vip", "free"] as const).map((role) => {
        const checked = permissions[role][def.key];
        const locked = role === "admin" && Boolean(def.lockForAdmin);
        return (
          <td key={role} className="py-3.5 px-3 text-center">
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              aria-label={`${ROLE_LABEL[role][language]} — ${mm ? def.labelMm : def.labelEn}`}
              disabled={locked}
              onClick={() => onToggle(role, def.key)}
              className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                locked ? "cursor-not-allowed opacity-70" : "cursor-pointer"
              } ${
                checked
                  ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
                  : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
              }`}
            >
              <span className="liquid-switch-thumb">
                {locked && <Lock className="h-2.5 w-2.5 text-[#6e6e73]" />}
              </span>
            </button>
          </td>
        );
      })}
    </tr>
  );
}
