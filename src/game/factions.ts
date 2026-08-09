import type { EnemyClass, FighterDef } from "./data";

/** Expandable faction buckets for the bog roster (not one flat wall). */
export const BOG_FACTIONS: { id: string; label: string; color: string; titles: string[] }[] = [
  {
    id: "meme",
    label: "Meme Lords",
    color: "#38bdf8",
    titles: ["Barstool Bog"],
  },
  {
    id: "stream",
    label: "Streamers",
    color: "#a78bfa",
    titles: ["Streamer Swamp", "Talk Wave"],
  },
  {
    id: "culture",
    label: "Culture Circuit",
    color: "#eab308",
    titles: ["Culture War", "Culture Bog", "Ideology Bog"],
  },
  {
    id: "media",
    label: "Primetime Media",
    color: "#ef4444",
    titles: ["Primetime Mire", "Cable Moss", "Media Wave", "Info War"],
  },
  {
    id: "hill",
    label: "Capitol Circuit",
    color: "#f97316",
    titles: ["Squad & House", "Chamber Swamp", "Hill Bog", "Hill Wave", "State Bog"],
  },
  {
    id: "orgs",
    label: "Orgs & Guilds",
    color: "#3b82f6",
    titles: ["Org Bog", "Party Wave"],
  },
  {
    id: "agency",
    label: "Agencies",
    color: "#64748b",
    titles: ["Agency Bog", "Agency Wave"],
  },
  {
    id: "corp",
    label: "Corporate & Tech",
    color: "#22c55e",
    titles: ["Corporate Bog", "Corp Wave", "Industry2 Bog"],
  },
  {
    id: "global",
    label: "Global Circuit",
    color: "#0ea5e9",
    titles: ["Global Bog", "Global Wave", "Apex Narrative"],
  },
  {
    id: "grift",
    label: "Deep Bog",
    color: "#ec4899",
    titles: ["Grift Bog", "Deep Swamp", "Executive Swamp"],
  },
];

export const HERO_FACTIONS: { id: string; label: string; color: string; match: (h: FighterDef) => boolean }[] = [
  {
    id: "quantum",
    label: "Quantum Core",
    color: "#a3e635",
    match: (h) =>
      h.id.startsWith("kitt") ||
      h.id === "kittsung" ||
      h.id === "anl" ||
      h.skinOf === "kitt" ||
      h.id.includes("quantum"),
  },
  {
    id: "apex",
    label: "Apex Champions",
    color: "#fbbf24",
    match: (h) => ["massie", "kekius", "freedom", "bigfoot", "war_goose"].includes(h.id),
  },
  {
    id: "allies",
    label: "Arena Allies",
    color: "#38bdf8",
    match: (h) =>
      !h.id.startsWith("kitt") &&
      h.id !== "kittsung" &&
      h.id !== "anl" &&
      h.skinOf !== "kitt" &&
      !["massie", "kekius", "freedom", "bigfoot", "war_goose"].includes(h.id),
  },
];

export function factionForEnemy(e: EnemyClass): (typeof BOG_FACTIONS)[number] {
  const hit = BOG_FACTIONS.find((f) => f.titles.includes(e.title));
  return hit ?? BOG_FACTIONS[BOG_FACTIONS.length - 1]!;
}

export function enemiesInFaction(list: EnemyClass[], factionId: string): EnemyClass[] {
  const f = BOG_FACTIONS.find((x) => x.id === factionId);
  if (!f) return list;
  return list.filter((e) => f.titles.includes(e.title));
}

export function heroesInFaction(list: FighterDef[], factionId: string): FighterDef[] {
  const f = HERO_FACTIONS.find((x) => x.id === factionId);
  if (!f) return list;
  return list.filter(f.match);
}

/** Tier display: T1 Street → T10 Final — game-rank flavor, not real-world politics */
export const TIER_LABELS: Record<number, string> = {
  1: "Street",
  2: "Club",
  3: "Regional",
  4: "Primetime",
  5: "Capitol",
  6: "Deep Bog",
  7: "Corporate",
  8: "Apex",
  9: "Global",
  10: "Final Form",
};

export function tierLabel(t: number): string {
  return TIER_LABELS[t] ?? `Tier ${t}`;
}
