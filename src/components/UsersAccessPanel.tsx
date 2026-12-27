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
        // Surface pending requests first, then newest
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
    if (member.status === "suspended") {
      return isLight ? "text-[#DC2626]" : "text-[#EF4444]";
    }
    if (member.status === "pending") return "text-warn";
    if (isMemberExpired(member)) {
      return isLight ? "text-[#DC2626]" : "text-[#EF4444]";
    }
    return isLight ? "text-green-600" : "text-green-500";
  };

  const statusDisplayText = (member: ManagedMember) => {
    if (member.status === "active" && isMemberExpired(member)) {
      return mm ? "သက်တမ်းကုန်" : "Expired";
    }
    return STATUS_LABEL[member.status][language];
  };

  const surfaceCard = isLight
    ? "bg-white border-slate-200"
    : "bg-slate-900 border-slate-800";
  const mutedText = isLight ? "text-slate-500" : "text-slate-400";
  const subtleBorder = isLight ? "border-slate-200" : "border-slate-800";
  const inputClass = `w-full h-10 rounded-lg border px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-focus ${
    isLight
      ? "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400"
      : "bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500"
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
      {/* Mobile page title (desktop/tablet already show title in sticky header) */}
      <div className="md:hidden">
        <h2
          className={`text-xl font-bold tracking-tight ${
            isLight ? "text-slate-900" : "text-white"
          }`}
        >
          {mm ? "Users & ခွင့်ပြုချက်" : "Users & Access"}
        </h2>
        <p className={`text-xs mt-0.5 ${mutedText}`}>
          {mm
            ? "အဖွဲ့ဝင် Approve၊ Role သက်တမ်းနှင့် ကြည့်ခွင့် စီမံခန်း"
            : "Approve members, set expiry dates, and configure permissions"}
        </p>
      </div>

      {/* Top controls: view switcher + quiet summary + primary CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={mm ? "စီမံခန့်ခွဲမှု အပိုင်း" : "Access management view"}
          className={`inline-flex w-full sm:w-auto items-center rounded-xl border p-1 ${
            isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "members"}
            onClick={() => setView("members")}
            className={`flex-1 sm:flex-none inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition ${
              view === "members"
                ? isLight
                  ? "bg-white text-slate-900 shadow-sm"
                  : "bg-slate-800 text-white"
                : isLight
                ? "text-slate-600 hover:text-slate-900"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{mm ? "အဖွဲ့ဝင်များ" : "Members"}</span>
            <span className="font-mono tabular-nums opacity-70">{counts.total}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "permissions"}
            onClick={() => setView("permissions")}
            className={`flex-1 sm:flex-none inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition ${
              view === "permissions"
                ? isLight
                  ? "bg-white text-slate-900 shadow-sm"
                  : "bg-slate-800 text-white"
                : isLight
                ? "text-slate-600 hover:text-slate-900"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{mm ? "ခွင့်ပြုချက်များ" : "Permissions"}</span>
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          {view === "members" ? (
            <button
              type="button"
              onClick={openAddSheet}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition ${
                isLight
                  ? "bg-slate-900 text-white hover:bg-slate-800"
                  : "bg-white text-slate-950 hover:bg-slate-200"
              }`}
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{mm ? "အဖွဲ့ဝင် ထည့်ရန်" : "Add Member"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetPermissions}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap transition ${
                isLight
                  ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>{mm ? "မူလအတိုင်း ပြန်ထား" : "Reset Defaults"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Draft-mode clarity note (unboxed, quiet typography) */}
      <p
        className={`rounded-xl border px-4 py-2.5 text-xs leading-relaxed ${
          isLight
            ? "bg-slate-50 border-slate-200/80 text-slate-600"
            : "bg-slate-900/60 border-slate-800 text-slate-400"
        }`}
      >
        {mm
          ? "UI အစမ်းပုံစံ — အပြောင်းအလဲတွေကို ဒီ browser ထဲမှာပဲ ယာယီသိမ်းထားပါတယ်။ Live အကောင့်/API ကန့်သတ်မှုကို အသင့်ဖြစ်တဲ့အခါ Firebase Auth နဲ့ Backend မှာ ဆက်ချိတ်ပေးပါမယ်။"
          : "UI draft mode — changes are saved in this browser for review. Live sign-in, Firestore rules, and backend API gating can be connected when you are ready."}
      </p>

      {/* MEMBERS VIEW */}
      {view === "members" && (
        <section className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
          {/* Quiet summary strip + search + segmented filter */}
          <div className={`border-b px-4 py-3 sm:px-5 space-y-3 ${subtleBorder}`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className={mutedText}>
                {mm ? "စုစုပေါင်း" : "Total"}{" "}
                <strong className={`font-mono tabular-nums ${isLight ? "text-slate-900" : "text-white"}`}>
                  {counts.total}
                </strong>
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={counts.pending > 0 ? "text-warn font-semibold" : mutedText}>
                {mm ? "စောင့်ဆိုင်း" : "Pending"}{" "}
                <strong className="font-mono tabular-nums">{counts.pending}</strong>
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={mutedText}>
                {mm ? "ဖွင့်ထား" : "Active"}{" "}
                <strong className={`font-mono tabular-nums ${isLight ? "text-green-600" : "text-green-500"}`}>
                  {counts.active}
                </strong>
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={mutedText}>
                VIP{" "}
                <strong className={`font-mono tabular-nums ${isLight ? "text-slate-900" : "text-white"}`}>
                  {counts.vip}
                </strong>
              </span>
              <span aria-hidden="true" className={mutedText}>·</span>
              <span className={mutedText}>
                {mm ? "ပိတ်ထား" : "Suspended"}{" "}
                <strong
                  className={`font-mono tabular-nums ${
                    counts.suspended > 0
                      ? isLight
                        ? "text-[#DC2626]"
                        : "text-[#EF4444]"
                      : isLight
                      ? "text-slate-700"
                      : "text-slate-300"
                  }`}
                >
                  {counts.suspended}
                </strong>
              </span>
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${mutedText}`}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={mm ? "နာမည် သို့မဟုတ် Email ရှာရန်…" : "Search name or email…"}
                  className={`${inputClass} pl-9`}
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
                {(
                  [
                    { id: "all", label: mm ? "အားလုံး" : "All" },
                    { id: "pending", label: mm ? "စောင့်ဆိုင်း" : "Pending" },
                    { id: "active", label: mm ? "ဖွင့်ထား" : "Active" },
                    { id: "vip", label: "VIP" },
                    { id: "suspended", label: mm ? "ပိတ်ထား" : "Suspended" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`h-8 shrink-0 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition ${
                      statusFilter === opt.id
                        ? isLight
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-950"
                        : isLight
                        ? "text-slate-600 hover:bg-slate-100"
                        : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Empty state */}
          {filtered.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-3">
              <div
                className={`mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full ${
                  isLight ? "bg-slate-100 text-slate-400" : "bg-slate-800 text-slate-500"
                }`}
              >
                <UserPlus className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className={`text-sm font-semibold ${isLight ? "text-slate-800" : "text-slate-200"}`}>
                  {members.length === 0
                    ? mm
                      ? "အဖွဲ့ဝင် စာရင်း မရှိသေးပါ။"
                      : "No members added yet"
                    : mm
                    ? "ရှာဖွေမှုနှင့် ကိုက်ညီသော အဖွဲ့ဝင် မရှိပါ။"
                    : "No members match your filter"}
                </p>
                <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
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
                  className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition ${
                    isLight
                      ? "bg-slate-900 text-white hover:bg-slate-800"
                      : "bg-white text-slate-950 hover:bg-slate-200"
                  }`}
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
                  className={`inline-flex h-9 items-center justify-center rounded-lg border px-3.5 text-xs font-semibold transition ${
                    isLight
                      ? "border-slate-200 text-slate-700 hover:bg-slate-100"
                      : "border-slate-700 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {mm ? "Filter ရှင်းရန်" : "Clear Filters"}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr
                      className={`border-b text-[11px] font-semibold ${subtleBorder} ${mutedText}`}
                    >
                      <th className="py-2.5 pl-5 pr-3">{mm ? "အဖွဲ့ဝင်" : "Member"}</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">{mm ? "အခြေအနေ" : "Status"}</th>
                      <th className="py-2.5 px-3">{mm ? "သက်တမ်း" : "Expiry"}</th>
                      <th className="py-2.5 px-3 text-right">Devices</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">{mm ? "စီမံရန်" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLight ? "divide-slate-100" : "divide-slate-800/80"}`}>
                    {filtered.map((member) => {
                      const expired = isMemberExpired(member);
                      return (
                        <tr
                          key={member.id}
                          className={`h-14 transition ${
                            isLight ? "hover:bg-slate-50/90" : "hover:bg-slate-800/40"
                          }`}
                        >
                          <td className="py-2.5 pl-5 pr-3 min-w-0 max-w-[260px]">
                            <div className="flex flex-col min-w-0">
                              <span
                                className={`text-sm font-semibold truncate ${
                                  isLight ? "text-slate-900" : "text-slate-100"
                                }`}
                              >
                                {member.name}
                              </span>
                              <span className={`text-xs truncate ${mutedText}`}>
                                {member.email}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-xs font-semibold">
                            <span
                              className={
                                member.role === "admin"
                                  ? isLight
                                    ? "text-slate-900"
                                    : "text-white"
                                  : member.role === "vip"
                                  ? "text-warn"
                                  : mutedText
                              }
                            >
                              {ROLE_LABEL[member.role][language]}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-xs font-semibold">
                            <span className={statusTextClass(member)}>
                              {statusDisplayText(member)}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums ${
                              expired
                                ? isLight
                                  ? "text-[#DC2626] font-semibold"
                                  : "text-[#EF4444] font-semibold"
                                : mutedText
                            }`}
                          >
                            {member.expiresAt || (mm ? "အကန့်အသတ်မရှိ" : "Unlimited")}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono text-xs tabular-nums ${mutedText}`}>
                            {member.maxDevices}
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {member.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickStatus(member.id, "active")}
                                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                                    isLight
                                      ? "bg-green-600 text-white hover:bg-green-700"
                                      : "bg-green-600 text-white hover:bg-green-500"
                                  }`}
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
                                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                      isLight
                                        ? "border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626]"
                                        : "border-slate-700 text-slate-400 hover:border-[#EF4444]/40 hover:bg-[#EF4444]/15 hover:text-[#EF4444]"
                                    }`}
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              {member.status === "suspended" && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickStatus(member.id, "active")}
                                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                                    isLight
                                      ? "border-slate-200 text-green-700 hover:bg-green-50"
                                      : "border-slate-700 text-green-400 hover:bg-green-500/15"
                                  }`}
                                >
                                  {mm ? "ပြန်ဖွင့်" : "Restore"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditSheet(member)}
                                className={`inline-flex h-8 items-center rounded-lg border px-3 text-xs font-semibold transition ${
                                  isLight
                                    ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                    : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                                }`}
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

              {/* Mobile hairline-divided list */}
              <ul className={`md:hidden divide-y ${isLight ? "divide-slate-200/80" : "divide-slate-800"}`}>
                {filtered.map((member) => {
                  const expired = isMemberExpired(member);
                  return (
                    <li key={member.id}>
                      <button
                        type="button"
                        onClick={() => openEditSheet(member)}
                        className={`w-full text-left px-4 py-3.5 transition flex items-start justify-between gap-3 ${
                          isLight ? "hover:bg-slate-50 active:bg-slate-100" : "hover:bg-slate-800/50 active:bg-slate-800"
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-sm font-semibold truncate ${
                                isLight ? "text-slate-900" : "text-slate-100"
                              }`}
                            >
                              {member.name}
                            </span>
                          </div>
                          <p className={`text-xs truncate ${mutedText}`}>{member.email}</p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                            <span className="font-semibold">
                              {ROLE_LABEL[member.role][language]}
                            </span>
                            <span aria-hidden="true" className={mutedText}>·</span>
                            <span className={`font-semibold ${statusTextClass(member)}`}>
                              {statusDisplayText(member)}
                            </span>
                            <span aria-hidden="true" className={mutedText}>·</span>
                            <span
                              className={`font-mono tabular-nums ${
                                expired
                                  ? isLight
                                    ? "text-[#DC2626]"
                                    : "text-[#EF4444]"
                                  : mutedText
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
                            className="shrink-0 inline-flex h-9 items-center gap-1 rounded-lg bg-green-600 px-3 text-xs font-semibold text-white"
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
      )}

      {/* PERMISSIONS MATRIX VIEW */}
      {view === "permissions" && (
        <section className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
          <div className={`border-b px-4 py-3.5 sm:px-5 ${subtleBorder}`}>
            <h3 className={`text-sm font-bold ${isLight ? "text-slate-900" : "text-white"}`}>
              {mm ? "Role အလိုက် ခွင့်ပြုချက် ဇယား" : "Role Permission Matrix"}
            </h3>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              {mm
                ? "Role တစ်ခုချင်းစီ ဘာကိုကြည့်ခွင့်ရှိမလဲ၊ ဘာကိုပြင်ခွင့်ရှိမလဲ ဖွင့်/ပိတ် သတ်မှတ်ပါ။"
                : "Toggle what each role can view or manage."}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[460px]">
              <thead>
                <tr className={`border-b text-xs font-semibold ${subtleBorder} ${mutedText}`}>
                  <th className="py-3 pl-4 sm:pl-5 pr-3">
                    {mm ? "လုပ်ဆောင်ချက်" : "Capability"}
                  </th>
                  {(["admin", "vip", "free"] as const).map((role) => (
                    <th key={role} className="py-3 px-3 text-center w-20 sm:w-24">
                      {ROLE_LABEL[role][language]}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className={`divide-y ${isLight ? "divide-slate-100" : "divide-slate-800/80"}`}>
                {/* Group 1: View */}
                <tr>
                  <td
                    colSpan={4}
                    className={`px-4 sm:px-5 pt-4 pb-1.5 text-[11px] font-bold ${
                      isLight ? "text-slate-500 bg-slate-50/70" : "text-slate-400 bg-slate-950/40"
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

                {/* Group 2: Manage */}
                <tr>
                  <td
                    colSpan={4}
                    className={`px-4 sm:px-5 pt-4 pb-1.5 text-[11px] font-bold ${
                      isLight ? "text-slate-500 bg-slate-50/70" : "text-slate-400 bg-slate-950/40"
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

      {/* ADD / EDIT MEMBER SHEET (bottom sheet on mobile/tablet, centered on desktop) */}
      {sheetMode !== "closed" && (
        <div
          role="presentation"
          onClick={closeSheet}
          className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 p-0 lg:p-4 backdrop-blur-[3px]"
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
            className={`mix555-sheet-panel flex w-full max-w-none md:max-w-lg max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px] lg:rounded-2xl border-t md:border-x lg:border border-b-0 lg:border-b shadow-[0_-12px_40px_rgba(2,6,23,0.35)] lg:shadow-2xl ${
              isLight ? "bg-white border-slate-200 text-slate-900" : "bg-slate-950 border-slate-800 text-slate-100"
            }`}
          >
            {/* Mobile drag handle */}
            <div className="flex shrink-0 justify-center pt-2.5 pb-1 lg:hidden">
              <span
                aria-hidden="true"
                className={`h-1 w-10 rounded-full ${isLight ? "bg-slate-300" : "bg-slate-700"}`}
              />
            </div>

            <div className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3 ${subtleBorder}`}>
              <h3 className="text-[15px] font-bold">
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
                className={`h-9 w-9 inline-flex items-center justify-center rounded-full transition ${
                  isLight
                    ? "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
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
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    isLight
                      ? "bg-red-50 border-red-200 text-[#DC2626]"
                      : "bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]"
                  }`}
                >
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className={`text-xs font-semibold ${mutedText}`}>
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
                <label className="block space-y-1">
                  <span className={`text-xs font-semibold ${mutedText}`}>Email</span>
                  <input
                    type="email"
                    required
                    value={draftEmail}
                    onChange={(e) => setDraftEmail(e.target.value)}
                    placeholder="user@example.com"
                    disabled={isCurrentAdmin}
                    className={`${inputClass} ${isCurrentAdmin ? "opacity-60 cursor-not-allowed" : ""}`}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className={`text-xs font-semibold ${mutedText}`}>Role</span>
                  <div
                    className={`grid grid-cols-3 gap-1 rounded-lg border p-1 ${
                      isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
                    }`}
                  >
                    {(["admin", "vip", "free"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={isCurrentAdmin && r !== "admin"}
                        onClick={() => setDraftRole(r)}
                        className={`h-8 rounded-md text-xs font-semibold transition disabled:opacity-50 ${
                          draftRole === r
                            ? isLight
                              ? "bg-white text-slate-900 shadow-sm"
                              : "bg-slate-800 text-white"
                            : isLight
                            ? "text-slate-600 hover:text-slate-900"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {ROLE_LABEL[r][language]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className={`text-xs font-semibold ${mutedText}`}>
                    {mm ? "အခြေအနေ" : "Status"}
                  </span>
                  <div
                    className={`grid grid-cols-3 gap-1 rounded-lg border p-1 ${
                      isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
                    }`}
                  >
                    {(["pending", "active", "suspended"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={isCurrentAdmin && st !== "active"}
                        onClick={() => setDraftStatus(st)}
                        className={`h-8 rounded-md text-[11px] font-semibold transition disabled:opacity-50 ${
                          draftStatus === st
                            ? isLight
                              ? "bg-white text-slate-900 shadow-sm"
                              : "bg-slate-800 text-white"
                            : isLight
                            ? "text-slate-600 hover:text-slate-900"
                            : "text-slate-400 hover:text-slate-200"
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
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${mutedText}`}>
                    {mm ? "သက်တမ်းကုန်ရက်" : "Expiry Date"}
                  </span>
                  <div className="flex items-center gap-1">
                    {[
                      { label: "+7d", days: 7 },
                      { label: "+30d", days: 30 },
                      { label: "+90d", days: 90 },
                    ].map((preset) => (
                      <button
                        key={preset.days}
                        type="button"
                        onClick={() => setDraftExpiresAt(addDaysIso(preset.days))}
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                          isLight
                            ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setDraftExpiresAt("")}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold transition ${
                        isLight
                          ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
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
                <label className="block space-y-1">
                  <span className={`text-xs font-semibold ${mutedText}`}>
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

                <label className="block sm:col-span-2 space-y-1">
                  <span className={`text-xs font-semibold ${mutedText}`}>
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

              <div className={`flex items-center justify-between gap-2 pt-3 border-t ${subtleBorder}`}>
                {sheetMode === "edit" && !isCurrentAdmin ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeleteMember}
                        className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{mm ? "အတည်ပြု ဖျက်မည်" : "Confirm Delete"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className={`h-10 rounded-lg px-2.5 text-xs font-semibold ${mutedText}`}
                      >
                        {mm ? "မဖျက်တော့" : "Cancel"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className={`inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                        isLight
                          ? "text-[#DC2626] hover:bg-red-50"
                          : "text-[#EF4444] hover:bg-[#EF4444]/15"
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
                    className={`h-10 rounded-lg border px-4 text-xs font-semibold transition ${
                      isLight
                        ? "border-slate-200 text-slate-700 hover:bg-slate-100"
                        : "border-slate-700 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {mm ? "ပိတ်မည်" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    className={`h-10 rounded-lg px-5 text-xs font-semibold transition ${
                      isLight
                        ? "bg-slate-900 text-white hover:bg-slate-800"
                        : "bg-white text-slate-950 hover:bg-slate-200"
                    }`}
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
    <tr
      className={`transition ${
        isLight ? "hover:bg-slate-50/80" : "hover:bg-slate-800/40"
      }`}
    >
      <td className="py-3 pl-4 sm:pl-5 pr-3">
        <div
          className={`text-sm font-semibold ${
            isLight ? "text-slate-900" : "text-slate-100"
          }`}
        >
          {mm ? def.labelMm : def.labelEn}
        </div>
        <div className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
          {mm ? def.descMm : def.descEn}
        </div>
      </td>
      {(["admin", "vip", "free"] as const).map((role) => {
        const checked = permissions[role][def.key];
        const locked = role === "admin" && Boolean(def.lockForAdmin);
        return (
          <td key={role} className="py-3 px-3 text-center">
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              aria-label={`${ROLE_LABEL[role][language]} — ${mm ? def.labelMm : def.labelEn}`}
              disabled={locked}
              onClick={() => onToggle(role, def.key)}
              className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                locked ? "cursor-not-allowed opacity-70" : "cursor-pointer"
              } ${
                checked
                  ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
                  : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
              }`}
            >
              <span
                className={`inline-flex h-[16px] w-[16px] items-center justify-center rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.28,1.18,0.42,1)] ${
                  checked ? "translate-x-[16px]" : "translate-x-0"
                }`}
              >
                {locked && <Lock className="h-2.5 w-2.5 text-slate-600" />}
              </span>
            </button>
          </td>
        );
      })}
    </tr>
  );
}
