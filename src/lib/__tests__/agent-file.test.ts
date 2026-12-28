import { describe, expect, it } from "vitest";
import { agentLayers, buildAgentFile, parseAgentFile, rulesList } from "../ai/agent-file";

describe("agent files", () => {
  it("reads front matter, rules and context", () => {
    const p = parseAgentFile(`---\nagent: interviewer\nmodel: deepseek-chat\ntemperature: 0.3\ntone: Friendly\nturn_length: short\n---\n# Rules\n- One question at a time\n- Plain words\n\n## Context\nWe hire for kindness.\n`);
    expect(p.agent).toBe("interviewer");
    expect(p.settings).toEqual({ model: "deepseek-chat", temperature: 0.3, tone: "friendly", turn_length: "short" });
    expect(p.rules_md).toBe("- One question at a time\n- Plain words");
    expect(p.context_md).toBe("We hire for kindness.");
    expect(p.body).toBeUndefined();
  });

  it("treats a plain .txt without headings as one layer", () => {
    const p = parseAgentFile("Be kind.\r\nAsk one thing at a time.");
    expect(p.body).toBe("Be kind.\nAsk one thing at a time.");
    expect(p.rules_md).toBeUndefined();
  });

  it("ignores bad settings with a warning", () => {
    const p = parseAgentFile("---\ntemperature: 4\ntone: angry\n---\n# Rules\n- x");
    expect(p.settings).toEqual({});
    expect(p.warnings).toHaveLength(2);
  });

  it("round-trips a downloaded file", () => {
    const text = buildAgentFile({ agent: "reporter", name: "Reporter", provider: "deepseek", model: "deepseek-chat", temperature: 0.2, tone: "formal", turn_length: "standard", rules_md: "- Short sentences\n- Explain every score", context_md: "## Glossary\n- **Fit**: CV match" });
    const p = parseAgentFile(text);
    expect(p.agent).toBe("reporter");
    expect(p.settings).toMatchObject({ provider: "deepseek", model: "deepseek-chat", temperature: 0.2, tone: "formal", turn_length: "standard" });
    expect(p.rules_md).toBe("- Short sentences\n- Explain every score");
    expect(p.context_md).toBe("## Glossary\n- **Fit**: CV match");
  });

  it("lists bullet rules and builds the system layer", () => {
    expect(rulesList("# Title\n- a\n* b\n1. c\nplain")).toEqual(["a", "b", "c"]);
    expect(agentLayers("Analyst", "", "  ")).toBe("");
    const l = agentLayers("Analyst", "- a <!-- note -->", "ctx");
    expect(l).toContain("## Rules\n- a");
    expect(l).not.toContain("note");
    expect(l).toContain("## Context\nctx");
  });
});
