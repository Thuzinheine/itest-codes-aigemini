import React, { useCallback, useEffect, useState } from "react";
import { Check, Eye, EyeOff, RefreshCw, Shield, Trash2 } from "lucide-react";
import { apiFetch } from "../lib/apiFetch";
import { formatMix555ClockFromMs } from "../../lib/mix555";

interface Mix555AdminConfigResponse {
  ok: boolean;
  configured: boolean;
  source: "d1" | "env" | "none";
  d1Configured?: boolean;
  endpointUrl: string;
  maskedUrl: string;
  lastPollAt?: number | null;
  lastError?: string | null;
  error?: string;
}

interface Mix555AdminTestResponse {
  ok: boolean;
  status?: number;
  matchCount?: number;
  rawCount?: number;
  date?: string;
  latencyMs?: number;
  error?: string;
}

export interface Mix555AdminConfigCardProps {
  language: "mm" | "en";
  isLight: boolean;
  onSaved?: () => void;
}

export const Mix555AdminConfigCard: React.FC<Mix555AdminConfigCardProps> = ({
  language,
  isLight,
  onSaved,
}) => {
  const mm = language === "mm";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showUrl, setShowUrl] = useState(false);

  const [urlInput, setUrlInput] = useState("");
  const [savedUrl, setSavedUrl] = useState("");
  const [source, setSource] = useState<"d1" | "env" | "none">("none");
  const [d1Configured, setD1Configured] = useState(true);
  const [lastPollAt, setLastPollAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/mix555/admin/config", {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const data = (await res.json().catch(() => null)) as Mix555AdminConfigResponse | null;
      if (!res.ok || !data?.ok) {
        setFeedback({
          kind: "error",
          text: data?.error || `HTTP ${res.status}`,
        });
        return;
      }
      setSavedUrl(data.endpointUrl || "");
      setUrlInput(data.endpointUrl || "");
      setSource(data.source || "none");
      setD1Configured(data.d1Configured !== false);
      setLastPollAt(typeof data.lastPollAt === "number" ? data.lastPollAt : null);
      setLastError(data.lastError || null);
      setFeedback(null);
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleTest = async () => {
    const candidate = urlInput.trim();
    if (!candidate && !savedUrl) {
      setFeedback({
        kind: "error",
        text: mm ? "စမ်းသပ်ရန် https:// URL အရင်ထည့်ပါ။" : "Enter an https:// URL to test.",
      });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/mix555/admin/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(candidate ? { endpointUrl: candidate } : {}),
      });
      const data = (await res.json().catch(() => null)) as Mix555AdminTestResponse | null;
      if (!res.ok || !data?.ok) {
        setFeedback({
          kind: "error",
          text: data?.error || (mm ? `ချိတ်ဆက်မှု မအောင်မြင်ပါ (HTTP ${res.status})` : `Connection failed (HTTP ${res.status})`),
        });
        return;
      }
      setFeedback({
        kind: "ok",
        text: mm
          ? `ချိတ်ဆက်မှု အောင်မြင် · ပွဲစဉ် ${data.matchCount ?? 0} ပွဲ (${data.latencyMs ?? 0}ms)`
          : `Connected · ${data.matchCount ?? 0} fixtures (${data.latencyMs ?? 0}ms)`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    const candidate = urlInput.trim();
    if (!candidate) {
      setFeedback({
        kind: "error",
        text: mm ? "https:// URL ထည့်ပါ။" : "Enter an https:// URL.",
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    setConfirmClear(false);
    try {
      const res = await apiFetch("/api/mix555/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ endpointUrl: candidate }),
      });
      const data = (await res.json().catch(() => null)) as Mix555AdminConfigResponse | null;
      if (!res.ok || !data?.ok) {
        setFeedback({
          kind: "error",
          text: data?.error || (mm ? `သိမ်းဆည်းမှု မအောင်မြင်ပါ (HTTP ${res.status})` : `Save failed (HTTP ${res.status})`),
        });
        return;
      }
      setSavedUrl(data.endpointUrl || candidate);
      setUrlInput(data.endpointUrl || candidate);
      setSource(data.source || "d1");
      setFeedback({
        kind: "ok",
        text: mm
          ? "D1 ထဲတွင် လုံခြုံစွာ သိမ်းပြီးပါပြီ (Worker & Server မှ တိုက်ရိုက်ဖတ်ပါမယ်)။"
          : "Saved securely in D1 (used by Worker & Server).",
      });
      onSaved?.();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    setFeedback(null);
    try {
      const res = await apiFetch("/api/mix555/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ clear: true }),
      });
      const data = (await res.json().catch(() => null)) as Mix555AdminConfigResponse | null;
      if (!res.ok || !data?.ok) {
        setFeedback({
          kind: "error",
          text: data?.error || (mm ? `ဖျက်မှု မအောင်မြင်ပါ (HTTP ${res.status})` : `Clear failed (HTTP ${res.status})`),
        });
        return;
      }
      setSavedUrl(data.endpointUrl || "");
      setUrlInput(data.endpointUrl || "");
      setSource(data.source || "none");
      setConfirmClear(false);
      setFeedback({
        kind: "ok",
        text: mm ? "D1 URL ကို ဖယ်ရှားပြီးပါပြီ။" : "Removed URL from D1.",
      });
      onSaved?.();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setClearing(false);
    }
  };

  const isDirty = urlInput.trim() !== savedUrl.trim();
  const statusLabel =
    source === "d1"
      ? mm
        ? "D1 ချိတ်ဆက်ပြီး"
        : "D1 Configured"
      : source === "env"
      ? mm
        ? "Server Env"
        : "Env Fallback"
      : mm
      ? "မထည့်ရသေး"
      : "Not Set";

  return (
    <div className="liquid-glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${
          isLight ? "border-black/[0.06]" : "border-white/[0.08]"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
              source !== "none"
                ? "bg-[#10B981]/12 border-[#10B981]/30 text-[#10B981]"
                : isLight
                ? "bg-black/[0.04] border-black/[0.08] text-[#111113]"
                : "bg-white/[0.07] border-white/[0.1] text-[#f5f5f7]"
            }`}
          >
            <Shield className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`text-[15px] font-bold tracking-tight ${
                  isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                }`}
              >
                {mm ? "555mix API Source" : "555mix API Source"}
              </h3>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold border ${
                  isLight
                    ? "bg-black/[0.04] border-black/[0.08] text-[#57575c]"
                    : "bg-white/[0.06] border-white/[0.1] text-[#a1a1aa]"
                }`}
              >
                Admin Only · Global
              </span>
            </div>
            <p className={`text-[12px] mt-0.5 leading-relaxed ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
              {mm
                ? "Worker နဲ့ Server မှသာ ဖတ်ယူပြီး ရိုးရိုး User များဆီ URL လုံးဝ မပေါက်ကြားစေပါ။"
                : "Read only by Worker & Server — never exposed to regular users."}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold border shrink-0 ${
            source !== "none"
              ? isLight
                ? "bg-[#10B981]/10 border-[#10B981]/30 text-[#047857]"
                : "bg-[#10B981]/14 border-[#10B981]/30 text-[#6ee7b7]"
              : "bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              source !== "none" ? "bg-[#10B981]" : "bg-[#EF4444]"
            }`}
          />
          {statusLabel}
        </span>
      </div>

      {!d1Configured && (
        <div className="rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-3.5 py-2.5 text-[12.5px] font-medium text-[#EF4444]">
          {mm
            ? "Server တွင် Cloudflare D1 env vars (CF_ACCOUNT_ID, CF_D1_DATABASE_ID, CF_API_TOKEN) မထည့်ရသေးပါ။"
            : "Cloudflare D1 env vars (CF_ACCOUNT_ID, CF_D1_DATABASE_ID, CF_API_TOKEN) are not set on the server."}
        </div>
      )}

      <div className="space-y-2">
        <label
          htmlFor="mix555-admin-url-input"
          className={`block text-[12.5px] font-semibold ${
            isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"
          }`}
        >
          {mm ? "555mix Feed URL (HTTPS)" : "555mix Feed URL (HTTPS)"}
        </label>
        <div className="relative flex items-center">
          <input
            id="mix555-admin-url-input"
            type={showUrl ? "text" : "password"}
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setFeedback(null);
            }}
            disabled={loading || saving || clearing}
            placeholder="https://..."
            autoComplete="off"
            spellCheck={false}
            className={`w-full h-11 rounded-2xl border pl-4 pr-14 text-[13.5px] font-mono outline-none transition disabled:opacity-50 ${
              isLight
                ? "bg-black/[0.03] border-black/[0.09] text-[#111113] focus:border-[#10B981]/60"
                : "bg-white/[0.05] border-white/[0.1] text-[#f5f5f7] focus:border-[#10B981]/60"
            }`}
          />
          <button
            type="button"
            onClick={() => setShowUrl((prev) => !prev)}
            aria-label={showUrl ? (mm ? "URL ဖျောက်ရန်" : "Hide URL") : mm ? "URL ပြရန်" : "Show URL"}
            title={showUrl ? (mm ? "ဖျောက်ရန်" : "Hide") : mm ? "ပြရန်" : "Show"}
            className={`absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full border transition active:scale-95 ${
              isLight
                ? "bg-white/80 border-black/[0.08] text-[#3a3a3c] hover:bg-white"
                : "bg-white/[0.08] border-white/[0.12] text-[#e5e5ea] hover:bg-white/[0.14]"
            }`}
          >
            {showUrl ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-[12.5px] font-medium leading-relaxed ${
            feedback.kind === "ok"
              ? isLight
                ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#047857]"
                : "border-[#10B981]/30 bg-[#10B981]/14 text-[#6ee7b7]"
              : "border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={loading || testing || saving || clearing}
          className={`h-10 px-4 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-2 border transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] ${
            isLight
              ? "bg-black/[0.04] border-black/[0.09] text-[#111113] hover:bg-black/[0.07]"
              : "bg-white/[0.06] border-white/[0.12] text-[#f5f5f7] hover:bg-white/[0.11]"
          }`}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
          {testing ? (mm ? "စမ်းသပ်နေသည်..." : "Testing...") : mm ? "စမ်းသပ်ရန်" : "Test"}
        </button>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={loading || saving || testing || clearing || !d1Configured || !urlInput.trim() || (!isDirty && source === "d1")}
          className="liquid-active-item h-10 px-5 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
        >
          <Check className="h-3.5 w-3.5" />
          {saving ? (mm ? "သိမ်းနေသည်..." : "Saving...") : mm ? "သိမ်းဆည်းရန်" : "Save"}
        </button>

        {source === "d1" && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={loading || saving || testing || clearing}
            className="h-10 px-4 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 border border-[#EF4444]/30 text-[#EF4444] hover:bg-[#EF4444]/10 transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] ml-auto"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {mm ? "ဖယ်ရှားရန်" : "Clear"}
          </button>
        )}

        {confirmClear && (
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => void handleClear()}
              disabled={clearing}
              className="h-10 px-4 rounded-full text-[12.5px] font-semibold bg-[#EF4444] text-white hover:bg-[#EF4444]/90 transition disabled:opacity-50 active:scale-[0.98]"
            >
              {clearing ? (mm ? "ဖျက်နေသည်..." : "Clearing...") : mm ? "အတည်ပြု ဖျက်မည်" : "Confirm Clear"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              disabled={clearing}
              className={`h-10 px-3 rounded-full text-[12.5px] font-semibold border transition ${
                isLight
                  ? "border-black/[0.1] text-[#3a3a3c] hover:bg-black/[0.04]"
                  : "border-white/[0.12] text-[#d1d1d6] hover:bg-white/[0.06]"
              }`}
            >
              {mm ? "မဖျက်ပါ" : "Cancel"}
            </button>
          </div>
        )}
      </div>

      <div
        className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[11.5px] tabular-nums ${
          isLight ? "border-black/[0.06] text-[#6e6e73]" : "border-white/[0.08] text-[#8e8e93]"
        }`}
      >
        <span>
          {mm ? "နောက်ဆုံး Worker ဆွဲချိန်: " : "Last Worker Poll: "}
          <strong className={isLight ? "text-[#111113]" : "text-[#e5e5ea]"}>
            {lastPollAt ? formatMix555ClockFromMs(lastPollAt) : "—"}
          </strong>
        </span>
        {lastError ? (
          <span className="text-[#EF4444] truncate max-w-full" title={lastError}>
            {lastError}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={loading}
            className="inline-flex items-center gap-1 hover:opacity-80 transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            {mm ? "ပြန်စစ်ရန်" : "Refresh"}
          </button>
        )}
      </div>
    </div>
  );
};
