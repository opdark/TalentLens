import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const env = {
  get supabaseUrl() {
    return req("NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabaseAnonKey() {
    return req("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  },
  get supabaseServiceKey() {
    return req("SUPABASE_SERVICE_ROLE_KEY");
  },
  /** 32-byte key, base64. Encrypts integration secrets and OAuth tokens at rest. */
  get encryptionKey() {
    return req("APP_ENCRYPTION_KEY");
  },
  get appUrl() {
    return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  },
  /** When true, AI/voice/SMS/payment calls without a configured key use local mocks. */
  get allowMocks() {
    return process.env.TL_ALLOW_MOCKS !== "false" && process.env.NODE_ENV !== "production"
      ? true
      : process.env.TL_ALLOW_MOCKS === "true";
  },
};
