"use client";
/**
 * Shared UI kit. Built on the design-library classes in src/styles/components.css.
 * Rule: every area uses these; do not re-create modals, drawers, pagers or comboboxes locally.
 */
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

/* ---------- Logo ---------- */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, borderRadius: size * 0.29, background: "var(--accent)", display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}
    >
      <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 28 28">
        <circle cx="12.5" cy="12.5" r="6" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
        <path d="M17 17 L22 22" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Logo({ sub }: { sub?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <LogoMark />
      <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
        <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: "-0.01em", color: "var(--ink)" }}>TalentLens</span>
        {sub ? <span style={{ fontSize: 12, color: "var(--muted)" }}>{sub}</span> : null}
      </span>
    </span>
  );
}

/* ---------- Theme ---------- */
export function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    setTheme((document.documentElement.getAttribute("data-theme") as "light" | "dark") || "light");
  }, []);
  const toggle = useCallback(() => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("tl-theme", next);
    } catch {}
    setTheme(next);
  }, []);
  return { theme, toggle };
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button type="button" className="tl-theme-btn" onClick={toggle} aria-label={label} title={label}>
      {theme === "dark" ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        </svg>
      )}
    </button>
  );
}

/* ---------- Escape / focus helpers ---------- */
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
}

function useAutofocus<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>("[data-autofocus], input, select, textarea, button:not([aria-label='Close'])");
    el?.focus();
  }, [open]);
  return ref;
}

const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  large,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  large?: boolean;
}) {
  useEscape(open, onClose);
  const ref = useAutofocus<HTMLDivElement>(open);
  const id = useId();
  if (!open) return null;
  return (
    <>
      <div className="tl-backdrop" style={{ zIndex: 45 }} onClick={onClose} />
      <div className="tl-modal-wrap">
        <div ref={ref} className={large ? "tl-modal tl-modal-lg" : "tl-modal"} role="dialog" aria-modal="true" aria-labelledby={id}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <h2 id={id} className="tl-h2" style={{ flex: 1, margin: 0 }}>
              {title}
            </h2>
            <button type="button" className="tl-icon-btn" aria-label="Close" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
          {children}
          {footer ? <div className="tl-modal-actions">{footer}</div> : null}
        </div>
      </div>
    </>
  );
}

/* ---------- Drawer ---------- */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  subtitle,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEscape(open, onClose);
  const ref = useAutofocus<HTMLDivElement>(open);
  const id = useId();
  if (!open) return null;
  return (
    <>
      <div className="tl-backdrop" onClick={onClose} />
      <aside ref={ref} className="tl-drawer" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="tl-drawer-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id={id} className="tl-h2" style={{ margin: 0 }}>
              {title}
            </h2>
            {subtitle ? <div className="tl-muted" style={{ fontSize: 13, marginTop: 2 }}>{subtitle}</div> : null}
          </div>
          <button type="button" className="tl-icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        <div className="tl-drawer-body">{children}</div>
        {footer ? <div className="tl-drawer-foot">{footer}</div> : null}
      </aside>
    </>
  );
}

/* ---------- Confirm ---------- */
export function Confirm({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" data-autofocus className={danger ? "tl-btn tl-btn-danger" : "tl-btn tl-btn-primary"} aria-busy={busy ? "true" : "false"} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {body ? <div className="tl-muted" style={{ fontSize: 14 }}>{body}</div> : null}
    </Modal>
  );
}

/** Hook: const ask = useConfirm(); ... if (await ask({ title })) doIt(); — render {ask.element}. */
export function useConfirm() {
  const [state, setState] = useState<null | { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean; resolve: (v: boolean) => void }>(null);
  const ask = useCallback(
    (o: { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }) =>
      new Promise<boolean>((resolve) => setState({ ...o, resolve })),
    [],
  );
  const element = state ? (
    <Confirm
      open
      title={state.title}
      body={state.body}
      confirmLabel={state.confirmLabel}
      danger={state.danger}
      onConfirm={() => {
        state.resolve(true);
        setState(null);
      }}
      onCancel={() => {
        state.resolve(false);
        setState(null);
      }}
    />
  ) : null;
  return Object.assign(ask, { element });
}

/* ---------- Toast ---------- */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? (
        <div className="tl-toast" role="status" aria-live="polite">
          {msg}
        </div>
      ) : null}
    </ToastCtx.Provider>
  );
}

/* ---------- Pagination (10/25/50/100) ---------- */
export const PAGE_SIZES = [10, 25, 50, 100] as const;

export function usePager<T>(items: T[], initial: (typeof PAGE_SIZES)[number] = 10) {
  const [size, setSize] = useState<number>(initial);
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const cur = Math.min(page, pages);
  const rows = useMemo(() => items.slice((cur - 1) * size, cur * size), [items, cur, size]);
  return { rows, page: cur, pages, size, total: items.length, setPage, setSize: (n: number) => { setSize(n); setPage(1); } };
}

export function Pager({ page, pages, size, total, setPage, setSize }: Omit<ReturnType<typeof usePager>, "rows">) {
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <div className="tl-pager">
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--muted)" }}>
        Rows per page
        <select value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: 76 }}>
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <span style={{ fontSize: 14, color: "var(--muted)" }}>
        {from}–{to} of {total}
      </span>
      <span style={{ flex: 1 }} />
      <button type="button" className="tl-page" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>
        ‹
      </button>
      {nums.map((n, i) => (
        <span key={n} style={{ display: "contents" }}>
          {i > 0 && n - nums[i - 1] > 1 ? <span style={{ color: "var(--muted)" }}>…</span> : null}
          <button type="button" className="tl-page" aria-current={n === page ? "page" : undefined} onClick={() => setPage(n)}>
            {n}
          </button>
        </span>
      ))}
      <button type="button" className="tl-page" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}>
        ›
      </button>
    </div>
  );
}

/* ---------- Searchable combobox ---------- */
export type ComboOption = { value: string; label: string; count?: number };

export function Combobox({
  label,
  options,
  value,
  onChange,
  multiple,
  placeholder = "Search",
  fullWidth,
}: {
  label: string;
  options: ComboOption[];
  value: string[];
  onChange: (v: string[]) => void;
  multiple?: boolean;
  placeholder?: string;
  fullWidth?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()));

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const toggle = (v: string) => {
    if (multiple) onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
    else {
      onChange([v]);
      setOpen(false);
    }
  };
  const selectedLabel = !multiple && value[0] ? options.find((o) => o.value === value[0])?.label : null;

  return (
    <div className="tl-combo" ref={wrap} style={fullWidth ? { width: "100%" } : undefined}>
      <button
        type="button"
        className="tl-combo-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        style={fullWidth ? { width: "100%", justifyContent: "space-between" } : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{selectedLabel ?? label}</span>
        {multiple && value.length ? <span className="tl-combo-count">{value.length}</span> : null}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <div className="tl-combo-pop" style={fullWidth ? { width: "100%" } : undefined}>
          <div className="tl-combo-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="search"
              autoFocus
              value={q}
              placeholder={placeholder}
              aria-controls={listId}
              aria-label={`Search ${label}`}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(shown.length - 1, a + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === "Enter" && shown[active]) {
                  e.preventDefault();
                  toggle(shown[active].value);
                } else if (e.key === "Escape") setOpen(false);
              }}
            />
          </div>
          <ul className="tl-combo-list" role="listbox" id={listId} aria-multiselectable={multiple || undefined}>
            {shown.map((o, i) => {
              const sel = value.includes(o.value);
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={sel}
                  data-active={i === active}
                  className="tl-combo-opt"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => toggle(o.value)}
                >
                  {multiple ? <input type="checkbox" readOnly tabIndex={-1} checked={sel} aria-hidden="true" /> : null}
                  <span>{o.label}</span>
                  {!multiple && sel ? <span style={{ marginLeft: "auto", color: "var(--accent)" }}>✓</span> : null}
                  {o.count != null ? <span className="tl-combo-n">{o.count}</span> : null}
                </li>
              );
            })}
          </ul>
          {shown.length === 0 ? <div className="tl-combo-empty">No matches</div> : null}
          {multiple ? (
            <div className="tl-combo-foot">
              <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => onChange([])}>
                Clear
              </button>
              <button type="button" className="tl-btn tl-btn-primary tl-btn-sm" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Misc ---------- */
export const Spinner = ({ large }: { large?: boolean }) => <span className={large ? "tl-spinner tl-spinner-lg" : "tl-spinner"} aria-hidden="true" />;

export function Signal({ level }: { level: 0 | 1 | 2 | 3 | 4 }) {
  return (
    <span className="tl-signal" data-level={level} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export function Field({ label, help, error, children }: { label: string; help?: string; error?: string; children: ReactNode }) {
  return (
    <label className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span>{label}</span>
      {children}
      {help ? <span className="tl-help">{help}</span> : null}
      {error ? <span className="tl-error">{error}</span> : null}
    </label>
  );
}

/** Domains used across jobs, Post a job, Settings → Industry. */
export const DOMAINS = [
  "Healthcare", "Sales", "Agriculture", "Logistics", "Business", "Finance", "Technology", "Education",
  "Engineering", "Construction", "Hospitality", "Retail", "Manufacturing", "Legal", "Marketing", "Media",
  "Energy", "Mining", "Public sector", "NGO", "Telecoms", "Transport", "Real estate", "Other",
];
