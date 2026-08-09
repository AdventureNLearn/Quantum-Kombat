/**
 * Release catalog — public pilot is a focused 10×10 corpus.
 * Full roster + campaigns stay available in Custom / GitHub mode.
 */
import type { EnemyClass, FighterDef } from "./data";
import { HEROES, FINAL_BOSS, getHero } from "./data";
import { BOG_CLASSES } from "./bogRoster";

export type GameEdition = "public" | "custom";

export const EDITION_STORAGE_KEY = "qk-edition-v1";

/** Highest-impact public pilot heroes (static 10). ANL remains a secret unlock. */
export const PUBLIC_HERO_IDS: readonly string[] = [
  "kitt",
  "massie",
  "kekius",
  "bigfoot",
  "green_kahn",
  "kittsung",
  "freedom",
  "yo_kahn",
  "war_goose",
  "supremator",
] as const;

/** Highest-impact public pilot enemies (static 10) — arcade ladder order. */
export const PUBLIC_ENEMY_IDS: readonly string[] = [
  "catturd",
  "loomer",
  "candace",
  "tucker",
  "aoc",
  "mtg",
  "pelosi",
  "fauci",
  "schwab",
  "zuck",
] as const;

export interface CampaignDef {
  id: string;
  name: string;
  tagline: string;
  description: string;
  /** Max ~10 heroes in the session pool */
  heroIds: string[];
  /** Max ~10 enemies — session ladder / versus pool */
  enemyIds: string[];
  /** public = ships in pilot; custom = full GitHub toolbox */
  tier: "public" | "custom";
}

function bog(id: string): EnemyClass {
  const e = BOG_CLASSES.find((b) => b.id === id);
  if (!e) {
    // Fallback so a missing id never crashes custom campaigns
    return {
      id,
      name: id,
      tier: 5,
      title: "Bog",
      maxHp: 1000,
      speed: 200,
      damage: 1,
      defense: 1,
      aggression: 0.5,
      sprite: `/sprites/bog/${id}.png`,
      color: "#84cc16",
      specialName: "Bog Special",
      bio: "Missing roster entry.",
    };
  }
  return e;
}

function heroesFrom(ids: readonly string[]): FighterDef[] {
  return ids.map((id) => getHero(id)).filter(Boolean);
}

function enemiesFrom(ids: readonly string[]): EnemyClass[] {
  return ids.map((id) => bog(id));
}

/** Public pilot campaign — the only session in the slim release. */
export const PILOT_CAMPAIGN: CampaignDef = {
  id: "pilot",
  name: "Pilot Circuit",
  tagline: "10 champions · 10 bog rivals",
  description:
    "The public release pack. Highest-impact heroes and grifters — tight, playable, no 400-name wall.",
  heroIds: [...PUBLIC_HERO_IDS],
  enemyIds: [...PUBLIC_ENEMY_IDS],
  tier: "public",
};

/** Focused ~20-character campaigns for Custom / GitHub mode. */
export const CUSTOM_CAMPAIGNS: CampaignDef[] = [
  {
    id: "capitol",
    name: "Capitol Circuit",
    tagline: "Hill heat · chamber chaos",
    description: "Massie & Freedom face the Hill’s loudest operators.",
    heroIds: ["kitt", "massie", "freedom", "heartland_depl", "kittsung", "green_kahn", "yo_kahn", "war_goose", "supremator", "anl"],
    enemyIds: ["mtg", "aoc", "pelosi", "mitch", "cruz", "booker_block", "schumer", "graham", "kamala", "trump"],
    tier: "custom",
  },
  {
    id: "meme_wars",
    name: "Meme Wars",
    tagline: "Posts hit harder than punches",
    description: "Kekius and the quantum crew vs barstool, stream, and culture bog.",
    heroIds: ["kekius", "kitt", "bigfoot", "quokka", "war_goose", "chaos_major", "toke_khan", "psynikal", "madpencil", "gf_girl"],
    enemyIds: ["catturd", "loomer", "tate", "candace", "destiny", "crowder_walk", "timpool", "bannon", "cons_influencer", "content_mod"],
    tier: "custom",
  },
  {
    id: "primetime",
    name: "Primetime Mire",
    tagline: "Ratings are a super meter",
    description: "Media titans and cable moss — control the narrative or eat a hadouken.",
    heroIds: ["kitt", "kekius", "visioneer", "network_satyr", "midnight_play", "content_white", "zeyra", "spade_visual", "studio_guhit", "anl"],
    enemyIds: ["tucker", "maddow", "lemon", "cnn_anchor2", "bbc_umbrella", "axios_tab", "npr_mic", "dailywire_mic", "aljazeera_blade", "factcheck_bot"],
    tier: "custom",
  },
  {
    id: "deep_state",
    name: "Deep Bog",
    tagline: "Agencies, orgs, and black-bag specials",
    description: "Quiet spook energy. Meter management optional. Survival not optional.",
    heroIds: ["kitt", "massie", "robo_zero", "scummander", "xerion", "nostromo_core", "chaos_major", "nim_fencer", "stonic", "anl"],
    enemyIds: ["fauci", "cia_shadow", "fbi_trench", "nsa_antenna", "comey", "brennan", "schwab", "soros", "adl_warrior", "splc_knight"],
    tier: "custom",
  },
  {
    id: "tech_bros",
    name: "Tech Bro Coliseum",
    tagline: "IPOs, doge spears, and moderation hammers",
    description: "Silicon swamp meets quantum frogs.",
    heroIds: ["kekius", "kitt", "robo_zero", "visioneer", "timejunk", "kazi_bolt", "orah_pulse", "amazin_wayz", "alchemist_tone", "anl"],
    enemyIds: ["zuck", "dorsey_b", "cook_apple", "ai_accel", "ai_doomer", "cloud_exec", "crypto_hoodie", "sv_cult", "buffett_oracle", "fink_rock"],
    tier: "custom",
  },
  {
    id: "full_custom",
    name: "Full Custom Session",
    tagline: "Entire corpus · build your own 10×10",
    description:
      "Unlock every champion and all bog challengers. Pick your own active 10 heroes and 10 enemies for the session.",
    heroIds: [], // resolved live via campaignHeroes / campaignEnemies
    enemyIds: [],
    tier: "custom",
  },
];

export const ALL_CAMPAIGNS: CampaignDef[] = [PILOT_CAMPAIGN, ...CUSTOM_CAMPAIGNS];

export function loadEdition(): GameEdition {
  try {
    const v = localStorage.getItem(EDITION_STORAGE_KEY);
    if (v === "custom" || v === "public") return v;
  } catch {
    /* ignore */
  }
  return "public";
}

export function saveEdition(edition: GameEdition) {
  try {
    localStorage.setItem(EDITION_STORAGE_KEY, edition);
  } catch {
    /* ignore */
  }
}

export function campaignById(id: string): CampaignDef {
  return ALL_CAMPAIGNS.find((c) => c.id === id) ?? PILOT_CAMPAIGN;
}

export function publicHeroes(includeSecret: boolean): FighterDef[] {
  const base = heroesFrom(PUBLIC_HERO_IDS);
  if (!includeSecret) return base;
  const secret = HEROES.find((h) => h.secret);
  if (secret && !base.some((h) => h.id === secret.id)) return [...base, secret];
  return base;
}

export function publicEnemies(): EnemyClass[] {
  return enemiesFrom(PUBLIC_ENEMY_IDS);
}

export function publicArcadeLadder(): EnemyClass[] {
  return publicEnemies();
}

export function campaignHeroes(campaign: CampaignDef, includeSecret: boolean): FighterDef[] {
  if (campaign.id === "full_custom") {
    return HEROES.filter((h) => !h.secret || includeSecret);
  }
  const list = heroesFrom(campaign.heroIds);
  if (includeSecret) {
    const secret = HEROES.find((h) => h.secret);
    if (secret && !list.some((h) => h.id === secret.id)) list.push(secret);
  }
  return list.filter((h) => !h.secret || includeSecret);
}

export function campaignEnemies(campaign: CampaignDef): EnemyClass[] {
  if (campaign.id === "full_custom") {
    return [...BOG_CLASSES, FINAL_BOSS];
  }
  return enemiesFrom(campaign.enemyIds);
}

export function campaignArcadeLadder(campaign: CampaignDef): EnemyClass[] {
  const pool = campaignEnemies(campaign);
  // Cap arcade climb at 10 for focused sessions
  return pool.slice(0, 10);
}

/** Sprite URLs needed for a focused session (heroes + enemies + frogs later). */
export function sessionSpriteUrls(heroes: FighterDef[], enemies: EnemyClass[]): string[] {
  const urls = new Set<string>();
  for (const h of heroes) {
    Object.values(h.sprites).forEach((u) => urls.add(u));
  }
  for (const e of enemies) urls.add(e.sprite);
  return [...urls];
}

export function resolveEnemy(id: string): EnemyClass | undefined {
  if (id === FINAL_BOSS.id) return FINAL_BOSS;
  return BOG_CLASSES.find((b) => b.id === id) ?? publicEnemies().find((e) => e.id === id);
}
