/** Speech and voice purposes, the services that can do each, and what they cost (pure; client-safe). */

export type ServicePurpose = "job_voice_stt" | "interview_stt" | "interview_tts";
export type ServiceId = "deepseek" | "browser" | "smallest" | "gemini_live";

export type ServiceOption = { id: ServiceId; name: string; cost: string; integration?: string };

export const SERVICE_PURPOSES: {
  purpose: ServicePurpose;
  name: string;
  job: string;
  options: ServiceOption[];
  fallbacks: ServiceId[];
  defaultService: ServiceId;
  defaultFallback: ServiceId | null;
}[] = [
  {
    purpose: "job_voice_stt",
    name: "Job by voice",
    job: "Turns an employer's voice note into text",
    options: [
      { id: "deepseek", name: "DeepSeek speech to text", cost: "$0.116 / hour", integration: "deepseek" },
      { id: "browser", name: "Browser", cost: "Free" },
    ],
    fallbacks: ["browser"],
    defaultService: "deepseek",
    defaultFallback: "browser",
  },
  {
    purpose: "interview_stt",
    name: "Candidate answers",
    job: "Turns spoken answers into text",
    options: [{ id: "browser", name: "Browser", cost: "Free" }],
    fallbacks: [],
    defaultService: "browser",
    defaultFallback: null,
  },
  {
    purpose: "interview_tts",
    name: "Interviewer voice",
    job: "Reads the interviewer's lines aloud",
    options: [
      { id: "browser", name: "Browser", cost: "Free" },
      { id: "smallest", name: "Smallest.ai", cost: "Per character", integration: "smallest" },
      { id: "gemini_live", name: "Gemini 3.8 Live", cost: "$0.018 / min", integration: "gemini_live" },
    ],
    fallbacks: ["smallest", "gemini_live", "browser"],
    defaultService: "browser",
    defaultFallback: null,
  },
];

export const purposeSpec = (p: ServicePurpose) => SERVICE_PURPOSES.find((x) => x.purpose === p)!;
export const serviceName = (id: string | null | undefined) => (id ? (SERVICE_PURPOSES.flatMap((p) => p.options).find((o) => o.id === id)?.name ?? id) : "None");

/** DeepSeek's list price for speech to text (USD per hour of audio, billed per second). */
export const DEEPSEEK_ASR_USD_PER_HOUR = 0.116;
