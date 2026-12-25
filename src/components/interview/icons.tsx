// Icons from the approved interview designs.
type P = { size?: number | string; color?: string; style?: React.CSSProperties };
const base = (size: number | string = 16) => ({ width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeLinecap: "round" as const, "aria-hidden": true });

export const ClockIcon = ({ size = 16 }: P) => (
  <svg {...base(size)} strokeWidth={2} style={{ color: "var(--muted)" }}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9 2h6" />
  </svg>
);
export const TickIcon = ({ size = 13, color = "var(--ok-ink)", style }: P) => (
  <svg {...base(size)} strokeWidth={3} style={{ color, flex: "none", ...style }}>
    <path d="M5 12l5 5L20 7" />
  </svg>
);
export const LockIcon = ({ size = 11, color = "var(--muted)" }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" role="img" aria-label="Completed, locked" style={{ color, flex: "none" }}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);
export const ListIcon = ({ size = 15 }: P) => (
  <svg {...base(size)} strokeWidth={2}>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </svg>
);
export const MicIcon = ({ size = 16, color }: P) => (
  <svg {...base(size)} strokeWidth={2} style={color ? { color } : undefined}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
export const MicOffIcon = ({ size = 16 }: P) => (
  <svg {...base(size)} strokeWidth={2}>
    <path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.8M12 18v3" />
  </svg>
);
export const PauseIcon = ({ size = "30%" }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
    <path d="M9 6v12M15 6v12" />
  </svg>
);
export const ReplayIcon = ({ size = 16 }: P) => (
  <svg {...base(size)} strokeWidth={2}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);
export const HourglassIcon = ({ size = 32 }: P) => (
  <svg {...base(size)} strokeWidth={2.2} strokeLinejoin="round">
    <path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9" />
  </svg>
);
export const ShieldIcon = ({ size = 22, color = "var(--ok-ink)" }: P) => (
  <svg {...base(size)} strokeWidth={2} style={{ color, flex: "none" }}>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </svg>
);
export const AlertIcon = ({ size = 20, color = "var(--warn-ink)" }: P) => (
  <svg {...base(size)} strokeWidth={2.2} style={{ color, flex: "none" }}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5M12 16.5v.5" />
  </svg>
);
export const PlayIcon = ({ size = 28, color = "var(--ink)" }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5v14l11-7z" fill={color} />
  </svg>
);
export const CheckRowIcon = ({ path, color }: { path: string; color: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);
