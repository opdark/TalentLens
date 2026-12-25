export const ACCOUNT_TABS = [
  ["applications", "Applications"],
  ["practice", "Practice"],
  ["cvs", "CVs"],
  ["points", "Points"],
  ["profile", "Profile"],
] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number][0];
