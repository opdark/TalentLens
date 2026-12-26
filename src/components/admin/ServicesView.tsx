"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, Select, useConfirm, useToast } from "@/components/ui";
import { saveService } from "@/app/admin/agents/actions";
import { SERVICE_PURPOSES, serviceName, type ServiceId, type ServicePurpose } from "@/lib/ai/service-catalog";
import { Pill } from "./bits";

export type ServicesState = Record<ServicePurpose, { service: ServiceId; fallback: ServiceId | null }>;

const costOf = (id: ServiceId | null) => SERVICE_PURPOSES.flatMap((p) => p.options).find((o) => o.id === id)?.cost ?? "Free";

/** Admin → AI agents → Speech and voice: which service does each job. */
export function ServicesView({ services, connected }: { services: ServicesState; connected: Record<string, boolean> }) {
  const [openKey, setOpenKey] = useState<ServicePurpose | null>(null);
  const open = SERVICE_PURPOSES.find((p) => p.purpose === openKey) ?? null;
  const needsKey = (id: ServiceId) => {
    const o = SERVICE_PURPOSES.flatMap((p) => p.options).find((x) => x.id === id);
    return !!o?.integration && !connected[o.integration];
  };

  return (
    <>
      <div className="tl-table-wrap">
        <table className="tl-table">
          <thead>
            <tr>
              <th>Purpose</th>
              <th className="tl-col-md">What it does</th>
              <th>Service</th>
              <th className="tl-col-sm">Fallback</th>
              <th className="tl-col-sm">Cost</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {SERVICE_PURPOSES.map((p) => {
              const s = services[p.purpose];
              return (
                <tr key={p.purpose}>
                  <td style={{ fontWeight: 600, color: "var(--ink)" }}>{p.name}</td>
                  <td className="tl-col-md">{p.job}</td>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                      {serviceName(s.service)}
                      {needsKey(s.service) ? <Pill tone="warn">Needs key</Pill> : null}
                    </span>
                  </td>
                  <td className="tl-col-sm">{serviceName(s.fallback)}</td>
                  <td className="tl-col-sm">{costOf(s.service)}</td>
                  <td style={{ textAlign: "right" }}>
                    <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" disabled={p.options.length < 2} onClick={() => setOpenKey(p.purpose)}>
                      Change
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ad-sub" style={{ margin: 0 }}>
        Language models are set per agent in the Agents tab. Defaults are the cheapest options.
      </p>
      {open ? <ServiceDrawer key={open.purpose} spec={open} current={services[open.purpose]} needsKey={needsKey} onClose={() => setOpenKey(null)} /> : null}
    </>
  );
}

function ServiceDrawer({
  spec,
  current,
  needsKey,
  onClose,
}: {
  spec: (typeof SERVICE_PURPOSES)[number];
  current: { service: ServiceId; fallback: ServiceId | null };
  needsKey: (id: ServiceId) => boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [busy, start] = useTransition();
  const [service, setService] = useState<ServiceId>(current.service);
  const [fallback, setFallback] = useState<string>(current.fallback ?? "none");
  const [err, setErr] = useState("");
  const fallbackOptions = spec.fallbacks.filter((f) => f !== service);

  const save = async () => {
    if (!(await ask({ title: `Change ${spec.name.toLowerCase()}?`, body: "Applies to every client from now on.", confirmLabel: "Save" }))) return;
    start(async () => {
      setErr("");
      const r = await saveService({ purpose: spec.purpose, service, fallback: fallback === "none" || fallback === service ? null : fallback });
      if (!r.ok) return setErr(r.error);
      toast(r.message ?? "Saved");
      router.refresh();
      onClose();
    });
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={spec.name}
        subtitle={spec.job}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save
            </button>
          </>
        }
      >
        <Field label="Service" note={needsKey(service) ? "Add its key in Integrations, or the fallback is used." : undefined}>
          <Select label="Service" value={service} onChange={(v) => setService(v as ServiceId)} options={spec.options.map((o) => ({ value: o.id, label: o.name, hint: o.cost }))} />
        </Field>
        {spec.fallbacks.length ? (
          <Field label="Fallback" help="Used when the service fails or isn't connected">
            <Select
              label="Fallback"
              value={fallbackOptions.includes(fallback as ServiceId) ? fallback : "none"}
              onChange={setFallback}
              options={[{ value: "none", label: "None" }, ...fallbackOptions.map((f) => ({ value: f, label: serviceName(f), hint: costOf(f) }))]}
            />
          </Field>
        ) : null}
        {err ? (
          <p className="tl-error" role="alert" style={{ margin: 0 }}>
            {err}
          </p>
        ) : null}
      </Drawer>
      {ask.element}
    </>
  );
}
