"use client";
import { useEffect, useState } from "react";
import { Field, Modal, useConfirm, useToast } from "@/components/ui";
import { myKeys, newKey, removeKey } from "@/lib/mcp/actions";
import type { KeyRow } from "@/lib/mcp/tokens";

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never");

/** Keys for connecting chat apps (Claude, ChatGPT, Cursor…) to this account. Read-only access. */
export function ChatApps({ about, page }: { about: string; page?: boolean }) {
  const toast = useToast();
  const ask = useConfirm();
  const [keys, setKeys] = useState<KeyRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const [how, setHow] = useState<"cli" | "json">("cli");
  const [url, setUrl] = useState("/api/mcp");

  const load = async () => {
    const r = await myKeys();
    setKeys(r.ok ? r.data : []);
  };
  useEffect(() => {
    let live = true;
    void myKeys().then((r) => live && setKeys(r.ok ? r.data : []));
    queueMicrotask(() => setUrl(`${window.location.origin}/api/mcp`));
    return () => {
      live = false;
    };
  }, []);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied`);
    } catch {
      toast("Couldn't copy. Select the text instead.");
    }
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    const r = await newKey(name);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setMade(r.data.key);
    void load();
  };

  const close = () => {
    setOpen(false);
    setMade(null);
    setName("");
    setError(null);
  };

  const key = made ?? "<your key>";
  const cli = `claude mcp add --transport http talentlens ${url} --header "Authorization: Bearer ${key}"`;
  const json = JSON.stringify({ mcpServers: { talentlens: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 16 }} data-testid="chat-apps">
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 4 }}>
          {page ? <h1 className="tl-h1">Chat apps</h1> : <h2 className="tl-h2">Chat apps</h2>}
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{about} Read-only.</p>
        </div>
        <button type="button" className="tl-btn tl-btn-primary" onClick={() => setOpen(true)} data-testid="new-key">
          Create key
        </button>
      </div>

      <div className="tl-card tl-chat-url">
        <span className="k">Server address</span>
        <code>{url}</code>
        <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => void copy(url, "Address")}>
          Copy
        </button>
      </div>

      <div className="tl-table-wrap">
        <div className="tl-table-scroll">
          <table className="tl-table" style={{ minWidth: 480 }}>
            <thead>
              <tr>
                <th scope="col">Key</th>
                <th scope="col" className="tl-col-sm">
                  Starts with
                </th>
                <th scope="col" className="tl-col-md">
                  Created
                </th>
                <th scope="col">Last used</th>
                <th scope="col" style={{ textAlign: "right" }}>
                  <span className="tl-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {keys === null ? (
                <tr>
                  <td colSpan={5} className="tl-muted">
                    Loading…
                  </td>
                </tr>
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="tl-muted">
                    No keys yet.
                  </td>
                </tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id}>
                    <td style={{ fontWeight: 600, color: "var(--ink)" }}>{k.name}</td>
                    <td className="tl-col-sm">
                      <code>{k.prefix}…</code>
                    </td>
                    <td className="tl-col-md">{fmt(k.created_at)}</td>
                    <td>{fmt(k.last_used_at)}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="tl-btn tl-btn-ghost tl-btn-sm"
                        onClick={async () => {
                          if (!(await ask({ title: `Remove "${k.name}"?`, body: "Apps using this key stop working at once.", confirmLabel: "Remove", danger: true }))) return;
                          const r = await removeKey(k.id);
                          toast(r.ok ? "Key removed" : r.error);
                          void load();
                        }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={open}
        onClose={close}
        title={made ? "Your new key" : "Create key"}
        footer={
          made ? (
            <button type="button" className="tl-btn tl-btn-primary" onClick={close}>
              Done
            </button>
          ) : (
            <>
              <button type="button" className="tl-btn tl-btn-secondary" onClick={close}>
                Cancel
              </button>
              <button type="button" className="tl-btn tl-btn-primary" disabled={busy || !name.trim()} aria-busy={busy} onClick={() => void create()}>
                Create
              </button>
            </>
          )
        }
      >
        {made ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <p style={{ margin: 0, fontSize: 14 }}>Copy it now. You won&apos;t see it again.</p>
            <div className="tl-chat-key">
              <code data-testid="new-key-value">{made}</code>
              <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => void copy(made, "Key")}>
                Copy
              </button>
            </div>
            <div role="tablist" aria-label="Setup" className="tl-tabs">
              <button type="button" role="tab" className="tl-tab" aria-selected={how === "cli"} onClick={() => setHow("cli")}>
                Claude Code
              </button>
              <button type="button" role="tab" className="tl-tab" aria-selected={how === "json"} onClick={() => setHow("json")}>
                Config file
              </button>
            </div>
            <pre className="tl-chat-snippet">{how === "cli" ? cli : json}</pre>
            <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => void copy(how === "cli" ? cli : json, "Setup")}>
              Copy setup
            </button>
          </div>
        ) : (
          <Field label="Name" help="The app you'll use it in, like Claude or Cursor." error={error ?? undefined}>
            <input
              type="text"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && name.trim() && void create()}
              autoFocus
            />
          </Field>
        )}
      </Modal>
      {ask.element}
    </section>
  );
}
