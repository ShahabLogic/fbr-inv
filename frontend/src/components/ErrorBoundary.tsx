"use client";
import React from "react";

/** Crash guard for any page subtree — shows a friendly panel instead of a
    white screen, with copyable details and one-click reload. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (this.state.err) {
      const e = this.state.err;
      return (
        <div className="max-w-xl mx-auto mt-10 card p-6 space-y-3">
          <div className="text-[16px] font-extrabold">Something went wrong on this page 🧯</div>
          <p className="text-[12.5px] text-[var(--muted)]">
            The page crashed instead of loading. Copy the details below if you report it.
          </p>
          <pre className="rounded-lg bg-[var(--bg-soft)] border border-[var(--border)] p-3 text-[11px] overflow-auto max-h-40 whitespace-pre-wrap">{String(e?.message || e)}{e?.stack ? `\n\n${e.stack.slice(0, 900)}` : ""}</pre>
          <div className="flex gap-2">
            <button className="btn grad-primary text-white" onClick={() => { this.setState({ err: null }); location.reload(); }}>Reload page</button>
            <button className="btn border border-[var(--border)]" onClick={() => { this.setState({ err: null }); location.href = "/dashboard"; }}>Back to dashboard</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
