import { describe, expect, it } from "vitest";
import { isAcceptedAudio } from "@/lib/ai/asr";
import { mockJd } from "@/lib/ai/agents/jd-writer";
import { purposeSpec, SERVICE_PURPOSES } from "@/lib/ai/service-catalog";

function wav(bits: number) {
  const b = new Uint8Array(64);
  const put = (o: number, s: string) => [...s].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  put(0, "RIFF");
  put(8, "WAVE");
  b[34] = bits;
  return b;
}

describe("isAcceptedAudio", () => {
  it("accepts 16-bit WAV and Ogg", () => {
    expect(isAcceptedAudio(wav(16))).toBe(true);
    expect(isAcceptedAudio(new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0]))).toBe(true);
  });
  it("rejects other audio", () => {
    expect(isAcceptedAudio(wav(32))).toBe(false);
    expect(isAcceptedAudio(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0]))).toBe(false); // WebM
  });
});

describe("mockJd", () => {
  const company = { name: "Northwind", industry: "Payments", about: null };
  it("drafts from the notes and lists what is missing", () => {
    const r = mockJd("We are hiring a Data Analyst to build weekly dashboards. You will work with finance. SQL and Excel are a must.", company);
    expect(r.title).toBe("Data Analyst");
    expect(r.markdown).toContain("## What you'll do");
    expect(r.missing).toEqual(["Location", "Salary range"]);
  });
  it("doesn't flag what was said", () => {
    expect(mockJd("Looking for a designer, remote, salary 3000 per month.", company).missing).toEqual([]);
  });
});

describe("service catalogue", () => {
  it("defaults to the cheapest option that works", () => {
    expect(purposeSpec("job_voice_stt")).toMatchObject({ defaultService: "deepseek", defaultFallback: "browser" });
    expect(purposeSpec("interview_tts").defaultService).toBe("browser");
    for (const p of SERVICE_PURPOSES) expect(p.options.some((o) => o.id === p.defaultService)).toBe(true);
  });
});
