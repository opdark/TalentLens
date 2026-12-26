import "server-only";
import { analyseJd, closeJob, publishJob, saveJobDraft } from "@/lib/employer/actions/jobs";
import { markHired, rejectApplication, resendInvite, shortlistApplication } from "@/lib/employer/actions/pipeline";
import { approveOrg, rejectOrg, requestInfo } from "@/app/admin/actions";
import { REJECT_REASONS } from "@/lib/admin/constants";
import { argId, argStr, ToolError, type Tool } from "./protocol";
import type { McpCtx } from "./tools";

/**
 * Tools that change things. Offered only when the key or connection allows changes ("write"
 * scope); clients ask the user before each call (not read-only). Each one calls the same server
 * action the app's buttons use, so every rule, limit, email and audit entry still applies.
 */

type Result = { ok: true; data?: unknown; message?: string } | { ok: false; error: string };
const done = (r: Result) => {
  if (!r.ok) throw new ToolError(r.error);
  return { done: true, message: r.message ?? "Done.", ...(r.data && typeof r.data === "object" ? r.data : {}) };
};
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object" as const, properties: props, required, additionalProperties: false });
const appId = { application_id: { type: "string", description: "From list_candidates." } };
const jobId = { job_id: { type: "string", description: "From list_jobs." } };
const day = (d: Date) => d.toISOString().slice(0, 10);

export const employerWriteTools: Tool<McpCtx>[] = [
  {
    name: "shortlist_candidate",
    title: "Shortlist candidate",
    description: "Shortlists an applicant: creates their live interview and emails them the invitation. Uses one interview from the plan.",
    inputSchema: obj(appId, ["application_id"]),
    write: true,
    run: async (a) => done(await shortlistApplication(argId(a, "application_id"))),
  },
  {
    name: "reject_candidate",
    title: "Reject candidate",
    description: "Rejects an applicant and lets them know. Can't be undone from here.",
    inputSchema: obj(appId, ["application_id"]),
    write: true,
    destructive: true,
    run: async (a) => done(await rejectApplication(argId(a, "application_id"))),
  },
  {
    name: "mark_hired",
    title: "Mark as hired",
    description: "Marks an applicant as hired.",
    inputSchema: obj(appId, ["application_id"]),
    write: true,
    run: async (a) => done(await markHired(argId(a, "application_id"))),
  },
  {
    name: "resend_interview_invite",
    title: "Resend interview invite",
    description: "Emails a shortlisted candidate their interview invitation again.",
    inputSchema: obj(appId, ["application_id"]),
    write: true,
    run: async (a) => done(await resendInvite(argId(a, "application_id"))),
  },
  {
    name: "create_job_draft",
    title: "Create job draft",
    description:
      "Creates a draft job from a job description: the Assistant reads it (title, skills, seniority…) and, by default, drafts the interview too. Nothing is published; review it in TalentLens, then publish.",
    inputSchema: obj(
      {
        description: { type: "string", minLength: 40, description: "The full job description, as text." },
        open_days: { type: "number", minimum: 1, maximum: 120, default: 21, description: "How many days applications stay open." },
        design_interview: { type: "boolean", default: true },
      },
      ["description"],
    ),
    write: true,
    run: async (a) => {
      const text = argStr(a, "description", { required: true })!.slice(0, 60_000);
      const days = typeof a.open_days === "number" ? Math.min(120, Math.max(1, Math.round(a.open_days))) : 21;
      const fd = new FormData();
      fd.set("text", text);
      const read = await analyseJd(fd);
      if (!read.ok) throw new ToolError(read.error);
      const r = read.data!;
      const today = new Date();
      const saved = await saveJobDraft(
        {
          ...r.pack,
          opens_at: day(today),
          closes_at: day(new Date(today.getTime() + days * 86_400_000)),
          practice_enabled: r.practiceDefault,
          description_md: r.text,
          jd_file_path: null,
          location: r.pack.location || null,
        },
        { design: a.design_interview !== false },
      );
      if (!saved.ok) throw new ToolError(saved.error);
      return { done: true, message: `Draft "${r.pack.title}" created. Review and publish it in TalentLens.`, job_id: saved.data!.id, title: r.pack.title, status: "draft" };
    },
  },
  {
    name: "publish_job",
    title: "Publish job",
    description: "Publishes a draft job so candidates can apply. Needs an approved company, at least one interview section and room in the plan.",
    inputSchema: obj(jobId, ["job_id"]),
    write: true,
    run: async (a) => done(await publishJob(argId(a, "job_id"))),
  },
  {
    name: "close_job",
    title: "Close applications",
    description: "Closes a job to new applications. People already shortlisted can still interview.",
    inputSchema: obj(jobId, ["job_id"]),
    write: true,
    destructive: true,
    run: async (a) => done(await closeJob(argId(a, "job_id"))),
  },
];

export const adminWriteTools: Tool<McpCtx>[] = [
  {
    name: "approve_company",
    title: "Approve company",
    description: "Approves a pending employer company and emails its owner.",
    inputSchema: obj({ org_id: { type: "string", description: "From list_companies." } }, ["org_id"]),
    write: true,
    run: async (a) => done(await approveOrg(argId(a, "org_id"))),
  },
  {
    name: "reject_company",
    title: "Reject company",
    description: "Rejects a pending employer company with a reason and emails its owner.",
    inputSchema: obj({ org_id: { type: "string" }, reason: { type: "string", enum: REJECT_REASONS }, note: { type: "string", maxLength: 1000 } }, ["org_id", "reason"]),
    write: true,
    destructive: true,
    run: async (a) =>
      done(
        await rejectOrg({
          orgId: argId(a, "org_id"),
          reason: argStr(a, "reason", { required: true, oneOf: REJECT_REASONS }) as (typeof REJECT_REASONS)[number],
          note: argStr(a, "note"),
        }),
      ),
  },
  {
    name: "request_company_info",
    title: "Ask company for details",
    description: "Asks a pending employer for more details before approval (emails the owner).",
    inputSchema: obj({ org_id: { type: "string" }, message: { type: "string", minLength: 3, maxLength: 2000 } }, ["org_id", "message"]),
    write: true,
    run: async (a) => done(await requestInfo({ orgId: argId(a, "org_id"), message: argStr(a, "message", { required: true })! })),
  },
];
