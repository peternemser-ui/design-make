import type { ReactNode } from 'react';
import type { CheckStatus } from '@dm/core';

/** Status chip: colored dot + sentence-case label — never color alone. */
export function StatusChip({ status }: { status: CheckStatus }) {
  const token =
    status === 'pass'
      ? 'var(--pass)'
      : status === 'warn'
        ? 'var(--warn)'
        : status === 'fail'
          ? 'var(--fail)'
          : 'var(--muted)';
  const label =
    status === 'pass' ? 'Pass' : status === 'warn' ? 'Check' : status === 'fail' ? 'Fails' : 'No data';
  return (
    <span
      className="chip"
      style={{
        color: token,
        borderColor: 'color-mix(in srgb, currentColor 35%, transparent)',
        background: 'color-mix(in srgb, currentColor 9%, transparent)',
      }}
    >
      <span className="status-dot" style={{ background: token }} aria-hidden="true" />
      {label}
    </span>
  );
}

export function SectionHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mb-3">
      <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
      {aside}
    </div>
  );
}

/** Designed empty state: what this place is for, and the way in. */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel border-dashed px-8 py-12 text-center max-w-md mx-auto">
      <p className="font-semibold mb-1">{title}</p>
      <p className="text-muted text-[13px] mb-4">{body}</p>
      {action}
    </div>
  );
}

/** Designed error state for a derived pipeline that threw. */
export function ErrorNote({ label, detail }: { label: string; detail: string }) {
  return (
    <div
      className="panel px-4 py-3 text-[13px]"
      role="alert"
      style={{ borderColor: 'color-mix(in srgb, var(--fail) 45%, transparent)' }}
    >
      <p className="font-medium" style={{ color: 'var(--fail)' }}>
        {label} is unavailable
      </p>
      <p className="text-muted mt-0.5">{detail}</p>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="panel px-4 py-3 min-w-[9rem]">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mono text-[17px] mt-0.5">{value}</p>
      {hint ? <p className="text-[11.5px] text-muted mt-0.5">{hint}</p> : null}
    </div>
  );
}
