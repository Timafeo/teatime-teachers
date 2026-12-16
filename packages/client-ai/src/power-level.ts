import { capability, isLiveVoiceModel, modelHas, type Capability } from "./capabilities";

/**
 * Power levels are the only model choice a teacher sees.
 * Edit `openAiPowerRules` to move a model family. The first matching rule wins.
 * Tier words are matched before a family prefix, so gpt-6-luna is not Extreme.
 * A later admin job can replace this list; teacher screens read it, they do not own it.
 */
export const powerLevels = ["extreme", "high", "medium", "low"] as const;

export type PowerLevel = (typeof powerLevels)[number];

export const defaultPowerLevel: PowerLevel = "medium";

export const powerLevelLabel: Record<PowerLevel, string> = {
  extreme: "Extreme",
  high: "High",
  medium: "Medium",
  low: "Low",
};

type PowerRule = {
  level: PowerLevel;
  test: (name: string) => boolean;
};

function hasTier(name: string, tier: string) {
  return name.endsWith(`-${tier}`) || name.includes(`-${tier}-`);
}

export const openAiPowerRules: PowerRule[] = [
  { level: "low", test: (name) => name === "gemma4:e4b" },
  { level: "medium", test: (name) => isLiveVoiceModel(name) && name.includes("mini") },
  { level: "high", test: (name) => isLiveVoiceModel(name) },
  {
    level: "low",
    test: (name) => !isLiveVoiceModel(name) && (name.includes("live") || name.includes("nano") || hasTier(name, "luna")),
  },
  { level: "medium", test: (name) => name.includes("mini") },
  { level: "high", test: (name) => hasTier(name, "terra") },
  {
    level: "extreme",
    test: (name) =>
      name === "chat-latest" ||
      hasTier(name, "astra") ||
      hasTier(name, "sol") ||
      hasTier(name, "pro") ||
      name.startsWith("gpt-6") ||
      (name.startsWith("o4") && !name.includes("mini")) ||
      (name.startsWith("o3") && !name.includes("mini")) ||
      (/^gpt-5(\.|$|-)/.test(name) && !name.includes("mini")),
  },
  {
    level: "high",
    test: (name) =>
      name.startsWith("o1") ||
      (name.startsWith("gpt-4.1") && !name.includes("mini")) ||
      (name.startsWith("gpt-4o") && !name.includes("mini") && !name.includes("image")) ||
      name === "dall-e-3" ||
      (name.includes("gpt-image") && !name.includes("mini")) ||
      (name.startsWith("grok") && !name.includes("mini")),
  },
  { level: "medium", test: (name) => name.startsWith("gpt-4") },
  { level: "low", test: (name) => name.startsWith("dall-e") || name.startsWith("gpt-3") },
];

export function isPowerLevel(value: string | null): value is PowerLevel {
  return powerLevels.includes(value as PowerLevel);
}

export function openAiPowerLevel(modelId: string): PowerLevel | null {
  const caps = [capability.textGeneration, capability.imageGeneration, capability.fileGeneration, capability.liveVoice];
  if (!caps.some((item) => modelHas(modelId, item))) return null;
  const name = modelId.toLowerCase();
  return openAiPowerRules.find((rule) => rule.test(name))?.level ?? defaultPowerLevel;
}

/** A model at exactly this level. */
export function modelAtLevel(ids: string[], selected: PowerLevel, needed: Capability) {
  const matches = ids.filter((id) => openAiPowerLevel(id) === selected && modelHas(id, needed));
  return needed === capability.liveVoice ? preferLive(matches) : prefer(matches);
}

/** Strongest model at the selected level, or a weaker one when that level has none. Never a stronger level. Live voice stays on the selected level. */
export function chooseModel(ids: string[], selected: PowerLevel, needed: Capability) {
  if (needed === capability.liveVoice) return modelAtLevel(ids, selected, needed);
  const allowed = powerLevels.slice(powerLevels.indexOf(selected));
  for (const level of allowed) {
    const matches = ids.filter((id) => openAiPowerLevel(id) === level && modelHas(id, needed));
    const pick = prefer(matches);
    if (pick) return pick;
  }
  return "";
}

export function minimumLevel(ids: string[], needed: Capability): PowerLevel | null {
  const fromWeakest = [...powerLevels].reverse();
  for (const level of fromWeakest) {
    const matches = ids.filter((id) => openAiPowerLevel(id) === level && modelHas(id, needed));
    if (prefer(matches)) return level;
  }
  return null;
}

export function levelCovering(ids: string[], needed: Capability[]): PowerLevel | null {
  if (needed.length === 0) return null;
  let strongest: PowerLevel | null = null;
  for (const item of needed) {
    const level = minimumLevel(ids, item);
    if (!level) return null;
    if (!strongest || powerLevels.indexOf(level) < powerLevels.indexOf(strongest)) strongest = level;
  }
  return strongest;
}

function prefer(ids: string[]) {
  return (
    [...ids].sort((left, right) => preferenceRank(left) - preferenceRank(right) || left.localeCompare(right))[0] ?? ""
  );
}

function preferLive(ids: string[]) {
  return [...ids].sort((left, right) => liveRank(left) - liveRank(right) || left.localeCompare(right))[0] ?? "";
}

function generationScore(name: string) {
  const oSeries = name.match(/^o(\d+)/);
  if (oSeries) return Number(oSeries[1]) * 1000;
  const match = name.match(/(?:gpt|image)-(\d+)(?:\.(\d+))?/);
  if (!match) return 0;
  return Number(match[1]) * 1000 + Number(match[2] ?? 0) * 10;
}

function liveRank(id: string) {
  const name = id.toLowerCase();
  let rank = 0;
  if (name.includes("preview")) rank += 10000;
  if (/\d{4}-\d{2}-\d{2}/.test(name)) rank += 100000;
  if (name.includes("mini")) rank += 100;
  const match = name.match(/(?:realtime|gpt-live)-(\d+)(?:\.(\d+))?/);
  if (match) rank -= Number(match[1]) * 1000 + Number(match[2] ?? 0) * 10;
  if (!name.includes("gpt-live")) rank += 5;
  return rank;
}

function preferenceRank(id: string) {
  const name = id.toLowerCase();
  let rank = 0;
  if (/\d{4}-\d{2}-\d{2}/.test(name)) rank += 100000;
  if (name.includes("preview")) rank += 10000;
  rank -= generationScore(name);
  if (hasTier(name, "astra") || hasTier(name, "sunburst")) rank -= 3;
  else if (hasTier(name, "sol") || hasTier(name, "pro")) rank -= 2;
  else if (hasTier(name, "flare")) rank += 3;
  return rank;
}
