/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Catches render-time crashes in a tab so one broken screen does not blank the
 * whole app. React only supports this with a class component — there is no
 * hook equivalent.
 *
 * The fallback keeps the app shell (sidebar, tab bar, header) usable: the
 * reader can switch to another tab and come back, which clears the error
 * through `resetKey` without a page reload.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import { ShieldAlert } from "lucide-react";

export interface ErrorBoundaryProps {
  /** What is being guarded, used in the fallback heading ("Compare"). */
  label: string;
  language: "mm" | "en";
  isLight: boolean;
  /**
   * Changing this value clears a caught error. Pass the active tab (or any
   * value that should give the subtree a fresh chance to render).
   */
  resetKey?: string | number;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept in the console only: the fallback is what the reader sees, and the
    // stack is still needed to fix the bug.
    console.error(`[${this.props.label}] render failed`, error, info.componentStack);
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const { isLight, language, label } = this.props;
    const mm = language === "mm";

    return (
      <div
        role="alert"
        className={`rounded-2xl border p-5 sm:p-6 space-y-4 animate-fadeIn ${
          isLight ? "bg-white border-red-200" : "bg-slate-900/70 border-red-500/30"
        }`}
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-bad" />
          <div className="min-w-0 space-y-1">
            <h2 className={`font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
              {mm ? `${label} ကို ပြသနိုင်မနေပါ` : `Could not display ${label}`}
            </h2>
            <p className={`text-sm leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
              {mm
                ? "ဒီမျက်နှာပြင်မှာ မမျှော်လင့်ထားတဲ့ အမှားတစ်ခု ဖြစ်သွားပါတယ်။ အောက်က ခလုတ်ကို နှိပ်ပြီး ပြန်စမ်းကြည့်နိုင်ပါတယ် — ဒေတာတွေ မပျက်ပါဘူး။"
                : "Something went wrong while rendering this screen. Try again below — your saved data is untouched."}
            </p>
            <p className={`break-words font-mono text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              {error.message || String(error)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={this.handleRetry}
          className={`inline-flex min-h-11 items-center justify-center rounded-btn px-4 text-sm font-semibold transition ${
            isLight
              ? "bg-slate-100 text-slate-900 hover:bg-slate-200"
              : "bg-white/10 text-slate-100 hover:bg-white/15"
          }`}
        >
          {mm ? "ပြန်စမ်းရန်" : "Try again"}
        </button>
      </div>
    );
  }
}
