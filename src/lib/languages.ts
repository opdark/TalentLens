/**
 * Interview languages (pure; client-safe). Offered only when Gemini Live is the interviewer voice:
 * it speaks all of these (Live API supported languages). `sr` is the browser speech-recognition
 * locale; `typeHint` marks languages browsers rarely recognise, where typing answers is safer.
 */
export type Lang = { code: string; name: string; native: string; sr: string; spaced: boolean; typeHint?: boolean };

export const DEFAULT_LANG = "en-GB";

export const LANGS: Lang[] = [
  { code: "en-GB", name: "English", native: "English", sr: "en-GB", spaced: true },
  { code: "fr-FR", name: "French", native: "Français", sr: "fr-FR", spaced: true },
  { code: "pt-PT", name: "Portuguese", native: "Português", sr: "pt-PT", spaced: true },
  { code: "es-ES", name: "Spanish", native: "Español", sr: "es-ES", spaced: true },
  { code: "ar", name: "Arabic", native: "العربية", sr: "ar-SA", spaced: true },
  { code: "sw", name: "Swahili", native: "Kiswahili", sr: "sw-KE", spaced: true },
  { code: "ak", name: "Akan (Twi)", native: "Akan", sr: "ak-GH", spaced: true, typeHint: true },
  { code: "ha", name: "Hausa", native: "Hausa", sr: "ha-NG", spaced: true, typeHint: true },
  { code: "yo", name: "Yoruba", native: "Yorùbá", sr: "yo-NG", spaced: true, typeHint: true },
  { code: "am", name: "Amharic", native: "አማርኛ", sr: "am-ET", spaced: true },
  { code: "zu", name: "Zulu", native: "isiZulu", sr: "zu-ZA", spaced: true },
  { code: "wo", name: "Wolof", native: "Wolof", sr: "wo-SN", spaced: true, typeHint: true },
  { code: "af", name: "Afrikaans", native: "Afrikaans", sr: "af-ZA", spaced: true },
  { code: "de-DE", name: "German", native: "Deutsch", sr: "de-DE", spaced: true },
  { code: "hi", name: "Hindi", native: "हिन्दी", sr: "hi-IN", spaced: true },
  { code: "zh-Hans", name: "Chinese (Simplified)", native: "中文", sr: "zh-CN", spaced: false },
];

export const langOf = (code: string | null | undefined): Lang => LANGS.find((l) => l.code === code) ?? LANGS[0];
export const isEnglish = (code: string | null | undefined) => langOf(code).code === DEFAULT_LANG;
export const validLang = (code: unknown): code is string => typeof code === "string" && LANGS.some((l) => l.code === code);
