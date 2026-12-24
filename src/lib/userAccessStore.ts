/**
 * Client-side draft store for the Users & Permissions management UI.
 *
 * Persists operator edits in `localStorage` so the UI can be designed, tested,
 * and refined before wiring Firebase Auth, Firestore security rules, and
 * backend token verification.
 */

export type AccessRole = "admin" | "vip" | "free";
export type AccessStatus = "pending" | "active" | "suspended";

export type AccessPermissionKey =
  | "mix555Live"
  | "mix555History"
  | "mix555Yesterday"
  | "liveScores"
  | "scanEdit"
  | "teamNames"
  | "sheetsSync"
  | "manageUsers";

export interface AccessPermissionDef {
  key: AccessPermissionKey;
  group: "view" | "manage";
  labelMm: string;
  labelEn: string;
  descMm: string;
  descEn: string;
  /** Cannot be turned off for the admin role so operators never lock themselves out. */
  lockForAdmin?: boolean;
}

export interface ManagedMember {
  id: string;
  name: string;
  email: string;
  role: AccessRole;
  status: AccessStatus;
  /** ISO date `YYYY-MM-DD`, or `null` for unlimited access. */
  expiresAt: string | null;
  maxDevices: number;
  note: string;
  createdAt: number;
  lastActiveAt: number | null;
}

export type RolePermissionMatrix = Record<
  AccessRole,
  Record<AccessPermissionKey, boolean>
>;

export const PERMISSION_DEFS: AccessPermissionDef[] = [
  {
    key: "mix555Live",
    group: "view",
    labelMm: "555mix Live ကြေး",
    labelEn: "555mix Live Odds",
    descMm: "လက်ရှိ 555mix ကြေးဇယား ကြည့်ခွင့်",
    descEn: "View current 555mix odds sheet",
  },
  {
    key: "mix555History",
    group: "view",
    labelMm: "ကြေးပြောင်းမှတ်တမ်း & Notice",
    labelEn: "Odds History & Notices",
    descMm: "ကြေးတက်/ကျ မှတ်တမ်းနှင့် အသိပေးချက်များ",
    descEn: "Open odds move timeline and live alerts",
  },
  {
    key: "mix555Yesterday",
    group: "view",
    labelMm: "မနေ့က Result မှတ်တမ်း",
    labelEn: "Yesterday's Results",
    descMm: "ပြီးခဲ့တဲ့ တစ်ရက်စာ ပွဲစဉ်နှင့် ရလဒ်",
    descEn: "View the previous day's archived slate",
  },
  {
    key: "liveScores",
    group: "view",
    labelMm: "Live ရလဒ်",
    labelEn: "Live Scores",
    descMm: "တိုက်ရိုက် ဘောလုံးပွဲရလဒ် ကြည့်ခွင့်",
    descEn: "Access live match score feed",
  },
  {
    key: "scanEdit",
    group: "manage",
    labelMm: "Scan & ဖျက်ခွင့်",
    labelEn: "Scan & Delete",
    descMm: "ပုံစကန်ဖတ်ခြင်းနှင့် စာရင်းဖျက်ခြင်း",
    descEn: "Run OCR scans and delete sheet rows",
  },
  {
    key: "teamNames",
    group: "manage",
    labelMm: "Team Names & League ပြင်ခွင့်",
    labelEn: "Edit Team Names",
    descMm: "အသင်းနာမည်နှင့် Alias ထည့်/ပြင်/ဖျက်",
    descEn: "Create, edit, or delete team aliases",
  },
  {
    key: "sheetsSync",
    group: "manage",
    labelMm: "Google Sheets ချိတ်/Sync",
    labelEn: "Google Sheets Sync",
    descMm: "Google Sheets ချိတ်ဆက်ပြီး export လုပ်ခွင့်",
    descEn: "Connect and sync registry spreadsheets",
  },
  {
    key: "manageUsers",
    group: "manage",
    labelMm: "Users & ခွင့်ပြုချက် စီမံခွင့်",
    labelEn: "Manage Users & Access",
    descMm: "အဖွဲ့ဝင် Approve/ပိတ် နှင့် Permission ပြင်ခွင့်",
    descEn: "Approve members and configure role rules",
    lockForAdmin: true,
  },
];

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionMatrix = {
  admin: {
    mix555Live: true,
    mix555History: true,
    mix555Yesterday: true,
    liveScores: true,
    scanEdit: true,
    teamNames: true,
    sheetsSync: true,
    manageUsers: true,
  },
  vip: {
    mix555Live: true,
    mix555History: true,
    mix555Yesterday: true,
    liveScores: true,
    scanEdit: false,
    teamNames: false,
    sheetsSync: false,
    manageUsers: false,
  },
  free: {
    mix555Live: true,
    mix555History: false,
    mix555Yesterday: false,
    liveScores: true,
    scanEdit: false,
    teamNames: false,
    sheetsSync: false,
    manageUsers: false,
  },
};

export const USERS_DRAFT_STORAGE_KEY = "odds_users_draft_v1";
export const ROLE_PERMS_DRAFT_STORAGE_KEY = "odds_role_perms_draft_v1";

export function cloneDefaultRolePermissions(): RolePermissionMatrix {
  return {
    admin: { ...DEFAULT_ROLE_PERMISSIONS.admin },
    vip: { ...DEFAULT_ROLE_PERMISSIONS.vip },
    free: { ...DEFAULT_ROLE_PERMISSIONS.free },
  };
}

export function loadManagedMembers(): ManagedMember[] {
  try {
    const raw = localStorage.getItem(USERS_DRAFT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ManagedMember =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.email === "string" &&
        (item.role === "admin" || item.role === "vip" || item.role === "free") &&
        (item.status === "pending" ||
          item.status === "active" ||
          item.status === "suspended")
    );
  } catch {
    return [];
  }
}

export function saveManagedMembers(members: ManagedMember[]): void {
  try {
    localStorage.setItem(USERS_DRAFT_STORAGE_KEY, JSON.stringify(members));
  } catch {
    // ignore storage quota errors
  }
}

export function loadRolePermissions(): RolePermissionMatrix {
  const base = cloneDefaultRolePermissions();
  try {
    const raw = localStorage.getItem(ROLE_PERMS_DRAFT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<RolePermissionMatrix>;
    (["admin", "vip", "free"] as const).forEach((role) => {
      const saved = parsed?.[role];
      if (!saved || typeof saved !== "object") return;
      PERMISSION_DEFS.forEach(({ key, lockForAdmin }) => {
        if (role === "admin" && lockForAdmin) {
          base.admin[key] = true;
        } else if (typeof saved[key] === "boolean") {
          base[role][key] = saved[key];
        }
      });
    });
  } catch {
    // return defaults on malformed JSON
  }
  return base;
}

export function saveRolePermissions(matrix: RolePermissionMatrix): void {
  try {
    localStorage.setItem(ROLE_PERMS_DRAFT_STORAGE_KEY, JSON.stringify(matrix));
  } catch {
    // ignore storage quota errors
  }
}

export function isMemberExpired(
  member: Pick<ManagedMember, "expiresAt">,
  nowMs = Date.now()
): boolean {
  if (!member.expiresAt) return false;
  const parsed = Date.parse(`${member.expiresAt}T23:59:59`);
  return Number.isFinite(parsed) && parsed < nowMs;
}

export function addDaysIso(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function createMemberId(): string {
  return `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
