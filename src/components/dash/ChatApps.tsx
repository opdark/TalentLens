"use client";
import { useEffect, useState } from "react";
import { Field, Modal, useConfirm, useToast } from "@/components/ui";
import { disconnectApp, myAccess, newKey, removeKey } from "@/lib/mcp/actions";
import type { KeyRow } from "@/lib/mcp/tokens";
import type { ConnectionRow } from "@/lib/oauth/server";

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never");
const access = (scope: string) => (scope.split(" ").includes("write") ? "Read and change" : "Read");

type Data = { keys: KeyRow[]; connections: ConnectionRow[]; canWrite: boolean };
const EMPTY: Data = { keys: [], connections: [], canWrite: false };

/**
 * Connect chat apps (Claude, ChatGPT, Cursor…) to this account: by signing in from the app
 * (connectors), or with an access key (developer tools). Lists both, with remove.
 */
export function ChatApps({ about, page }: { about: string; page?: boolean }) {
  const toast = useToast();
  const ask = useConfirm();
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [changes, setChanges] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const [how, setHow] = useState<"cli" | "json">("cli");
  const [url, setUrl] = useState("/api/mcp");

  const load = async () => {
    const r = await myAccess();
    setData(r.ok ? r.data : EMPTY);
  };
  useEffect(() => {
    let live = true;
    void myAccess().then((r) => live && setData(r.ok ? r.data : EMPTY));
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
    const r = await newKey(name, changes);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setMade(r.data.key);
    void load();
  };

  const close = () => {
    setOpen(false);
    setMade(null);
    setName("");
    setChanges(false);
    setError(null);
  };

  const key = made ?? "<your key>";
  const cli = `claude mcp add --transport http talentlens ${url} --header "Authorization: Bearer ${key}"`;
  const json = JSON.stringify({ mcpServers: { talentlens: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 20 }} data-testid="chat-apps">
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {page ? <h1 className="tl-h1">Chat apps</h1> : <h2 className="tl-h2">Chat apps</h2>}
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{about}</p>
      </div>

      <div className="tl-card tl-chat-url">
        <div style={{ flex: "1 1 100%", display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="k">Connect from Claude or ChatGPT</span>
          <span style={{ fontSize: 13, color: "var(--muted)" }}>Add a custom connector with this address, then sign in and choose what it can do.</span>
        </div>
        <code>{url}</code>
        <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => void copy(url, "Address")}>
          Copy
        </button>
      </div>

      {data?.connections.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h3 className="tl-chat-h">Connected apps</h3>
          <div className="tl-table-wrap">
            <div className="tl-table-scroll">
              <table className="tl-table" style={{ minWidth: 480 }} data-testid="connections">
                <thead>
                  <tr>
                    <th scope="col">App</th>
                    <th scope="col">Access</th>
                    <th scope="col" className="tl-col-md">
                      Connected
                    </th>
                    <th scope="col" className="tl-col-sm">
                      Last used
                    </th>
                    <th scope="col" style={{ textAlign: "right" }}>
                      <span className="tl-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.connections.map((c) => (
                    <tr key={c.id}>
                      <td style={{ fontWeight: 600, color: "var(--ink)" }}>{c.app}</td>
                      <td>{access(c.scope)}</td>
                      <td className="tl-col-md">{fmt(c.created_at)}</td>
                      <td className="tl-col-sm">{fmt(c.last_used_at)}</td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="tl-btn tl-btn-ghost tl-btn-sm"
                          onClick={async () => {
                            if (!(await ask({ title: `Disconnect ${c.app}?`, body: "It loses access at once. You can connect it again later.", confirmLabel: "Disconnect", danger: true }))) return;
                            const r = await disconnectApp(c.id);
                            toast(r.ok ? `${c.app} disconnected` : r.error);
                            void load();
                          }}
                        >
                          Disconnect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 2 }}>
            <h3 className="tl-chat-h">Access keys</h3>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>For Claude Code, Cursor and other tools that use a key.</span>
          </div>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setOpen(true)} data-testid="new-key">
            Create key
          </button>
        </div>
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table" style={{ minWidth: 480 }}>
              <thead>
                <tr>
                  <th scope="col">Key</th>
                  <th scope="col">Access</th>
                  <th scope="col" className="tl-col-sm">
                    Starts with
                  </th>
                  <th scope="col" className="tl-col-md">
                    Created
                  </th>
                  <th scope="col" className="tl-col-sm">
                    Last used
                  </th>
                  <th scope="col" style={{ textAlign: "right" }}>
                    <span className="tl-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data === null ? (
                  <tr>
                    <td colSpan={6} className="tl-muted">
                      Loading…
                    </td>
                  </tr>
                ) : data.keys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="tl-muted">
                      No keys yet.
                    </td>
                  </tr>
                ) : (
                  data.keys.map((k) => (
                    <tr key={k.id}>
                      <td style={{ fontWeight: 600, color: "var(--ink)" }}>{k.name}</td>
                      <td>{access(k.scope)}</td>
                      <td className="tl-col-sm">
                        <code>{k.prefix}…</code>
                      </td>
                      <td className="tl-col-md">{fmt(k.created_at)}</td>
                      <td className="tl-col-sm">{fmt(k.last_used_at)}</td>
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
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Field label="Name" help="The app you'll use it in, like Claude Code or Cursor." error={error ?? undefined}>
              <input type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && void create()} autoFocus />
            </Field>
            {data?.canWrite ? (
              <label className="tl-consent-toggle" style={{ fontSize: 14 }}>
                <input type="checkbox" checked={changes} onChange={(e) => setChanges(e.target.checked)} data-testid="key-allow-changes" />
                <span>
                  <strong>Allow changes</strong>
                  <span style={{ color: "var(--muted)" }}>The app can also act for you, asking before each change.</span>
                </span>
              </label>
            ) : null}
          </div>
        )}
      </Modal>
      {ask.element}
    </section>
  );
}
