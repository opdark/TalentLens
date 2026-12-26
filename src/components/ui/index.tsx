"use client";
/**
 * Shared UI kit. Built on the design-library classes in src/styles/components.css.
 * Rule: every area uses these; do not re-create modals, drawers, pagers or comboboxes locally.
 */
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

/* ---------- Logo ---------- */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.29,
        background: "var(--accent)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
      }}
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
function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
const readTheme = () => (document.documentElement.getAttribute("data-theme") as "light" | "dark") || "light";

export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "light" as const);
  const toggle = useCallback(() => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("tl-theme", next);
    } catch {}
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
    // An open dropdown handles (and preventDefaults) its own Escape first, so it does not close the modal too.
    const h = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && onClose();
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
            {subtitle ? (
              <div className="tl-muted" style={{ fontSize: 13, marginTop: 2 }}>
                {subtitle}
              </div>
            ) : null}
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
          <button
            type="button"
            data-autofocus
            className={danger ? "tl-btn tl-btn-danger" : "tl-btn tl-btn-primary"}
            aria-busy={busy ? "true" : "false"}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {body ? (
        <div className="tl-muted" style={{ fontSize: 14 }}>
          {body}
        </div>
      ) : null}
    </Modal>
  );
}

/** Hook: const ask = useConfirm(); ... if (await ask({ title })) doIt(); — render {ask.element}. */
export function useConfirm() {
  const [state, setState] = useState<null | { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean; resolve: (v: boolean) => void }>(null);
  const ask = useCallback((o: { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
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
  return {
    rows,
    page: cur,
    pages,
    size,
    total: items.length,
    setPage,
    setSize: (n: number) => {
      setSize(n);
      setPage(1);
    },
  };
}

export function Pager({ page, pages, size, total, setPage, setSize }: Omit<ReturnType<typeof usePager>, "rows">) {
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <div className="tl-pager">
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--muted)" }}>
        <span className="tl-pager-label">Rows per page</span>
        <Select
          size="sm"
          label="Rows per page"
          value={String(size)}
          onChange={(v) => setSize(Number(v))}
          options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
        />
      </div>
      <span style={{ color: "var(--muted)" }}>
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
const Chevron = () => (
  <svg
    className="tl-dd-chev"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const Check = () => (
  <svg
    className="tl-dd-check"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** True when the popover should open upward (not enough room below the trigger). */
function opensUp(el: HTMLElement | null, height = 300) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const below = window.innerHeight - r.bottom;
  return below < height && r.top > below;
}

function useOutside(open: boolean, wrap: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent | TouchEvent) => wrap.current && !wrap.current.contains(e.target as Node) && close();
    document.addEventListener("mousedown", h);
    document.addEventListener("touchstart", h);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("touchstart", h);
    };
  }, [open, wrap, close]);
}

export type SelectOption = { value: string; label: string; hint?: string; disabled?: boolean };

/**
 * Single-choice dropdown that replaces the native select element. Same look as Combobox.
 * Keyboard: Enter/Space/↓ open; ↑↓ Home End move; letters jump; Enter picks; Esc closes.
 * Pass `name` to submit the value with a form (hidden input). A search box appears for long lists.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  placeholder = "Select",
  name,
  required,
  disabled,
  size,
  fullWidth,
  id,
  className,
  invalid,
}: {
  value: string;
  onChange?: (v: string) => void;
  options: SelectOption[];
  /** Accessible name when there is no visible <label> around the control. */
  label?: string;
  placeholder?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  size?: "sm";
  fullWidth?: boolean;
  id?: string;
  className?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ s: "", t: 0 });
  const uid = useId();
  const listId = `${uid}-list`;
  const searchable = options.length > 8;
  const shown = searchable && q ? options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())) : options;
  const current = options.find((o) => o.value === value);
  const close = useCallback(() => {
    setOpen(false);
    setQ("");
  }, []);
  useOutside(open, wrap, close);
  const [up, setUp] = useState(false);

  const openList = () => {
    if (disabled) return;
    setUp(opensUp(wrap.current));
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  };
  const pick = (o: SelectOption | undefined) => {
    if (!o || o.disabled) return;
    onChange?.(o.value);
    close();
    btn.current?.focus();
  };
  const move = (d: number) => {
    if (!shown.length) return;
    let i = active;
    for (let n = 0; n < shown.length; n++) {
      i = (i + d + shown.length) % shown.length;
      if (!shown[i].disabled) break;
    }
    setActive(i);
  };
  useEffect(() => {
    if (open && active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    const nav: Record<string, () => void> = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      Home: () => setActive(0),
      End: () => setActive(shown.length - 1),
      Enter: () => pick(shown[active]),
      Escape: () => {
        close();
        btn.current?.focus();
      },
    };
    if (!searchable) nav[" "] = nav.Enter;
    if (nav[e.key]) {
      e.preventDefault();
      nav[e.key]();
    } else if (e.key === "Tab") close();
    else if (!searchable && e.key.length === 1 && /\S/.test(e.key)) {
      const now = Date.now();
      typed.current = { s: (now - typed.current.t < 600 ? typed.current.s : "") + e.key.toLowerCase(), t: now };
      const i = shown.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.s));
      if (i >= 0) setActive(i);
    }
  };

  return (
    <div className={`tl-dd${fullWidth ? " tl-dd-full" : ""}${className ? ` ${className}` : ""}`} ref={wrap}>
      {name ? <input type="hidden" name={name} value={value} required={required} /> : null}
      <button
        ref={btn}
        id={id}
        type="button"
        className={`tl-dd-btn${size === "sm" ? " tl-dd-sm" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label ? `${label}: ${current?.label ?? placeholder}` : undefined}
        data-invalid={invalid || undefined}
        aria-activedescendant={open && !searchable && active >= 0 ? `${uid}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKey}
      >
        <span className={current ? "tl-dd-value" : "tl-dd-value tl-dd-placeholder"}>{current?.label ?? placeholder}</span>
        <Chevron />
      </button>
      {open ? (
        <div className={`tl-dd-pop${up ? " tl-dd-up" : ""}`}>
          {searchable ? (
            <div className="tl-combo-search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="search"
                autoFocus
                value={q}
                placeholder="Search"
                aria-label={`Search ${label ?? "options"}`}
                aria-controls={listId}
                aria-activedescendant={active >= 0 ? `${uid}-${active}` : undefined}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKey}
              />
            </div>
          ) : null}
          <ul className="tl-dd-list" role="listbox" id={listId} ref={listRef} aria-label={label}>
            {shown.map((o, i) => {
              const sel = o.value === value;
              return (
                <li
                  key={o.value}
                  id={`${uid}-${i}`}
                  role="option"
                  aria-selected={sel}
                  aria-disabled={o.disabled || undefined}
                  data-active={i === active}
                  className="tl-dd-opt"
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                >
                  <span className="tl-dd-text">
                    <span>{o.label}</span>
                    {o.hint ? <span className="tl-dd-hint">{o.hint}</span> : null}
                  </span>
                  {sel ? <Check /> : null}
                </li>
              );
            })}
          </ul>
          {shown.length === 0 ? <div className="tl-combo-empty">No matches</div> : null}
        </div>
      ) : null}
    </div>
  );
}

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
  const closeCombo = useCallback(() => setOpen(false), []);
  useOutside(open, wrap, closeCombo);
  const [up, setUp] = useState(false);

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
        onClick={() => {
          if (!open) setUp(opensUp(wrap.current, 360));
          setOpen((o) => !o);
        }}
      >
        <span>{selectedLabel ?? label}</span>
        {multiple && value.length ? <span className="tl-combo-count">{value.length}</span> : null}
        <Chevron />
      </button>
      {open ? (
        <div className={`tl-combo-pop${up ? " tl-dd-up" : ""}`} style={fullWidth ? { width: "100%" } : undefined}>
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
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setOpen(false);
                }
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
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggle(o.value)}
                >
                  {multiple ? (
                    <span className="tl-dd-box" data-on={sel} aria-hidden="true">
                      {sel ? <Check /> : null}
                    </span>
                  ) : null}
                  <span>{o.label}</span>
                  {!multiple && sel ? <Check /> : null}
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

/**
 * `group` renders a div instead of a <label>: use it around Select/Combobox, which name themselves via `label` (a wrapping <label> would re-open them on pick).
 * `help` shows as an InfoTip next to the label; the field's control is described by it (aria-describedby).
 */
/** `help` shows as a "?" tip by the label; `note` stays visible under the control (use it for live values, e.g. "= 3 practices"). */
export function Field({ label, help, note, error, children, group }: { label: string; help?: string; note?: ReactNode; error?: string; children: ReactNode; group?: boolean }) {
  const Tag = group ? "div" : "label";
  const uid = useId();
  const textId = `${uid}-label`;
  const tipId = `${uid}-help`;
  const ref = useRef<HTMLElement>(null);
  const [forId, setForId] = useState<string>();
  useEffect(() => {
    // The "?" button is labelable, so a wrapping <label> would label it instead of the input:
    // point the label at the real control, name the control by the label text only, and describe it with the tip.
    const ctl = ref.current?.querySelector<HTMLElement>(group ? "input, select, textarea, button:not(.tl-tip-btn)" : "input, select, textarea");
    if (!ctl) return;
    const ids = (ctl.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((x) => x && x !== tipId);
    if (help) ids.push(tipId);
    if (ids.length) ctl.setAttribute("aria-describedby", ids.join(" "));
    else ctl.removeAttribute("aria-describedby");
    if (!help || group) return;
    if (!ctl.id) ctl.id = `${uid}-control`;
    if (!ctl.hasAttribute("aria-label") && !ctl.hasAttribute("aria-labelledby")) ctl.setAttribute("aria-labelledby", textId);
    setForId(ctl.id);
  }, [help, group, uid, textId, tipId]);
  return (
    <Tag ref={ref as never} htmlFor={group ? undefined : forId} className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span id={textId}>{label}</span>
        {help ? (
          <InfoTip id={tipId} label={`About ${label.toLowerCase()}`}>
            {help}
          </InfoTip>
        ) : null}
      </span>
      {children}
      {note ? <span className="tl-help">{note}</span> : null}
      {error ? <span className="tl-error">{error}</span> : null}
    </Tag>
  );
}

export { DOMAINS } from "@/lib/domains";

/**
 * Small "?" button that reveals a short help text on hover, keyboard focus or tap.
 * Use it to keep forms clean: put secondary guidance here instead of under the field.
 */
export function InfoTip({ children, label = "More info", align = "start", id: idProp }: { children: ReactNode; label?: string; align?: "start" | "end"; id?: string }) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>();
  const ref = useRef<HTMLSpanElement>(null);
  // The bubble is fixed to the viewport, so even hidden it never widens the page. Before showing,
  // place it under the button, inside the viewport (8px margin), starting from the preferred side.
  const place = () => {
    const box = ref.current;
    const body = box?.querySelector<HTMLElement>(".tl-tip-body");
    if (!box || !body) return;
    const r = box.getBoundingClientRect();
    const w = body.offsetWidth;
    const vw = document.documentElement.clientWidth;
    const want = align === "start" ? r.left - 8 : r.right + 8 - w;
    // Inside a transformed ancestor (drawer, modal) "fixed" is relative to that ancestor: subtract its offset.
    const cs = getComputedStyle(body);
    const t = new DOMMatrixReadOnly(cs.transform === "none" ? undefined : cs.transform);
    const b = body.getBoundingClientRect();
    const dx = b.left - t.m41 - parseFloat(cs.left);
    const dy = b.top - t.m42 - parseFloat(cs.top);
    setPos({ top: r.bottom + 6 - dy, left: Math.max(8, Math.min(want, vw - 8 - w)) - dx });
  };
  // A fixed bubble would drift on scroll: close it instead.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      setOpen(false);
      (document.activeElement as HTMLElement | null)?.blur();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  return (
    <span
      ref={ref}
      className="tl-tip"
      data-open={open || undefined}
      data-align={align}
      onPointerEnter={place}
      onFocus={place}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        setOpen(false);
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <button type="button" className="tl-tip-btn" aria-label={label} aria-describedby={id} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17.5h.01" />
        </svg>
      </button>
      <span role="tooltip" id={id} className="tl-tip-body" style={pos ? { top: pos.top, left: pos.left, right: "auto" } : undefined}>
        {children}
      </span>
    </span>
  );
}
