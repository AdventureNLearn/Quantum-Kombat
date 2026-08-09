import {
  type EnemyClass,
  type MoveDef,
  type MoveId,
  type FighterDef,
  KITT,
  MOVES,
  FROG_SPRITES,
  ARENA_BG,
  getHero,
  movesForHero,
  HEROES,
} from "./data";
import {
  type ActionId,
  type KeybindMap,
  DEFAULT_KEYBINDS,
  isActionHeld,
  actionForCode,
  loadKeybinds,
} from "./keybinds";
import { playMoveStart, playMoveHit, playSfx, speakPhrase } from "./audio";

export type AttackAction = "light" | "heavy" | "kick" | "special" | "assist" | "wave" | "fatality";

export type GameMode =
  | "menu"
  | "hero_select"
  | "roster"
  | "versus_select"
  | "fight"
  | "victory"
  | "defeat"
  | "arcade_win";

export interface FighterState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  meter: number;
  grounded: boolean;
  crouching: boolean;
  blocking: boolean;
  hitstun: number;
  attackTimer: number;
  attackPhase: "none" | "startup" | "active" | "recovery";
  currentMove: MoveId | null;
  hitThisAttack: boolean;
  sprite: string;
  animTimer: number;
  combo: number;
  invuln: number;
  name: string;
  isPlayer: boolean;
  enemyDef?: EnemyClass;
  scale: number;
  /** visual only — attack lunge / hit flash */
  poseFlash: number;
  lunge: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  owner: "player" | "enemy";
  damage: number;
  life: number;
  radius: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FrogAssist {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  life: number;
  hit: boolean;
  frame: number;
}

export interface FightState {
  mode: GameMode;
  heroId: string;
  heroMoves: Record<MoveId, MoveDef>;
  player: FighterState;
  enemy: FighterState;
  projectiles: Projectile[];
  particles: Particle[];
  frog: FrogAssist;
  roundTime: number;
  arcadeIndex: number;
  arcadeMode: boolean;
  selectedEnemyId: string | null;
  comboText: string;
  comboTextTimer: number;
  announcer: string;
  announcerTimer: number;
  shake: number;
  hitStop: number;
  fatalityReady: boolean;
  fatalityDone: boolean;
  roundOver: boolean;
  roundResult: "none" | "win" | "lose" | "time";
  roundOverTimer: number;
  inputBuffer: string[];
  bufferTimer: number;
  keys: Record<string, boolean>;
  keybinds: KeybindMap;
  touch: {
    left: boolean;
    right: boolean;
    down: boolean;
    up: boolean;
    light: boolean;
    heavy: boolean;
    kick: boolean;
    special: boolean;
    frog: boolean;
    disc: boolean;
  };
  bgImage: HTMLImageElement | null;
  images: Map<string, HTMLImageElement>;
  floorY: number;
  width: number;
  height: number;
  aiTimer: number;
  aiNextAction: number;
  showMoves: boolean;
  paused: boolean;
  roundIntro: number;
  edgeFlags: Record<string, boolean>;
  /** Portrait / touch: zoom combat camera into the floor plane. */
  mobileView: boolean;
}

const W = 1280;
const H = 720;
const FLOOR = 580;
const GRAVITY = 2700;
const GROUND_FRICTION = 0.48;
const AIR_FRICTION = 0.9;
const AIR_CONTROL = 0.58;
const METER_MAX = 100;
const PUSHBOX = 70;

const WIN_LINES = [
  "SWAMP DRAINED",
  "NARRATIVE REJECTED",
  "GRIFT DENIED",
  "CLEAN WIN",
  "METER CHECKED",
  "TO THE MOON… OF WINNING",
  "PLEASE STEP AWAY FROM THE PODIUM",
];
const LOSE_LINES = [
  "RESPECTFULLY — OWNED",
  "THE BOG SENDS ITS REGARDS",
  "NARRATIVE ACCEPTED (SORRY)",
  "RETRY SUGGESTED",
  "THAT WAS A POLICY FAILURE",
];
const FIGHT_LINES = ["FIGHT!", "DRAIN THE SWAMP!", "NO NOTES — FIGHT!", "ENGAGE!", "LET'S BE CIVIL. FIGHT!"];

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      // decode() avoids hitch on first drawImage
      if (img.decode) {
        img.decode().then(() => resolve(img)).catch(() => resolve(img));
      } else resolve(img);
    };
    img.onerror = reject;
    const bust = src.includes("?") ? src : `${src}?v=pilotAudit1`;
    img.src = bust;
  });
}

function baseFighter(partial: Partial<FighterState> & Pick<FighterState, "x" | "facing" | "hp" | "maxHp" | "name" | "isPlayer" | "scale">): FighterState {
  return {
    y: FLOOR,
    vx: 0,
    vy: 0,
    meter: 0,
    grounded: true,
    crouching: false,
    blocking: false,
    hitstun: 0,
    attackTimer: 0,
    attackPhase: "none",
    currentMove: null,
    hitThisAttack: false,
    sprite: "idle",
    animTimer: 0,
    combo: 0,
    invuln: 0,
    enemyDef: undefined,
    poseFlash: 0,
    lunge: 0,
    ...partial,
  };
}

export function createInitialState(): FightState {
  let binds = DEFAULT_KEYBINDS;
  try {
    binds = loadKeybinds();
  } catch {
    binds = DEFAULT_KEYBINDS;
  }
  return {
    mode: "menu",
    heroId: "kitt",
    heroMoves: movesForHero(KITT),
    player: makePlayer(KITT),
    enemy: makeEnemyFromClass(null),
    projectiles: [],
    particles: [],
    frog: { active: false, x: 0, y: 0, vx: 0, life: 0, hit: false, frame: 0 },
    roundTime: 99,
    arcadeIndex: 0,
    arcadeMode: false,
    selectedEnemyId: null,
    comboText: "",
    comboTextTimer: 0,
    announcer: "",
    announcerTimer: 0,
    shake: 0,
    hitStop: 0,
    fatalityReady: false,
    fatalityDone: false,
    roundOver: false,
    roundResult: "none",
    roundOverTimer: 0,
    inputBuffer: [],
    bufferTimer: 0,
    keys: {},
    keybinds: binds,
    touch: {
      left: false,
      right: false,
      down: false,
      up: false,
      light: false,
      heavy: false,
      kick: false,
      special: false,
      frog: false,
      disc: false,
    },
    bgImage: null,
    images: new Map(),
    floorY: FLOOR,
    width: W,
    height: H,
    aiTimer: 0,
    aiNextAction: 0.4,
    showMoves: false,
    paused: false,
    roundIntro: 0,
    edgeFlags: {},
    mobileView: false,
  };
}

function makePlayer(hero: FighterDef): FighterState {
  return baseFighter({
    x: 320,
    facing: 1,
    hp: hero.maxHp,
    maxHp: hero.maxHp,
    name: hero.name,
    isPlayer: true,
    scale: hero.scale,
    meter: 25,
  });
}

function makeEnemyFromClass(def: EnemyClass | null): FighterState {
  if (!def) {
    return baseFighter({
      x: 960,
      facing: -1,
      hp: 800,
      maxHp: 800,
      name: "Bog",
      isPlayer: false,
      scale: 1,
    });
  }
  return baseFighter({
    x: 960,
    facing: -1,
    hp: def.maxHp,
    maxHp: def.maxHp,
    name: def.name,
    isPlayer: false,
    scale: 1,
    enemyDef: def,
  });
}

export async function preloadAssets(
  state: FightState,
  opts?: { heroIds?: string[]; enemySprites?: string[] },
) {
  try {
    state.bgImage = await loadImage(ARENA_BG);
  } catch {
    state.bgImage = null;
  }
  const urls = new Set<string>();
  Object.values(FROG_SPRITES).forEach((u) => urls.add(u));

  // Only load the session roster — never the full 400+ corpus on public pilot.
  if (opts?.heroIds?.length) {
    for (const id of opts.heroIds) {
      const hero = getHero(id);
      Object.values(hero.sprites).forEach((u) => urls.add(u));
    }
  } else {
    for (const hero of HEROES.slice(0, 10)) {
      Object.values(hero.sprites).forEach((u) => urls.add(u));
    }
  }
  if (opts?.enemySprites?.length) {
    for (const u of opts.enemySprites) urls.add(u);
  }

  await Promise.all(
    [...urls].map(async (u) => {
      try {
        const img = await loadImage(u);
        state.images.set(u, img);
      } catch {
        /* skip broken */
      }
    }),
  );
}

async function ensureEnemySprite(state: FightState, def: EnemyClass) {
  if (state.images.has(def.sprite)) return;
  try {
    const img = await loadImage(def.sprite);
    state.images.set(def.sprite, img);
  } catch {
    /* skip */
  }
}

export function setHero(state: FightState, heroId: string) {
  const hero = getHero(heroId);
  state.heroId = hero.id;
  state.heroMoves = movesForHero(hero);
  state.player = makePlayer(hero);
}

export function startArcade(state: FightState, ladder: EnemyClass[], heroId?: string) {
  if (heroId) setHero(state, heroId);
  state.arcadeMode = true;
  state.arcadeIndex = 0;
  state.mode = "fight";
  beginFight(state, ladder[0]);
}

export function startVersus(state: FightState, enemy: EnemyClass, heroId?: string) {
  if (heroId) setHero(state, heroId);
  state.arcadeMode = false;
  state.mode = "fight";
  beginFight(state, enemy);
}

export function advanceArcade(state: FightState, ladder: EnemyClass[]) {
  state.arcadeIndex += 1;
  if (state.arcadeIndex >= ladder.length) {
    state.mode = "arcade_win";
    return;
  }
  beginFight(state, ladder[state.arcadeIndex]);
}

export function retryArcadeFight(state: FightState, ladder: EnemyClass[]) {
  beginFight(state, ladder[state.arcadeIndex]);
}

function beginFight(state: FightState, enemy: EnemyClass) {
  const hero = getHero(state.heroId);
  state.heroMoves = movesForHero(hero);
  state.player = makePlayer(hero);
  state.enemy = makeEnemyFromClass(enemy);
  state.projectiles = [];
  state.particles = [];
  state.frog = { active: false, x: 0, y: 0, vx: 0, life: 0, hit: false, frame: 0 };
  state.roundTime = 99;
  state.roundOver = false;
  state.roundResult = "none";
  state.roundOverTimer = 0;
  state.fatalityReady = false;
  state.fatalityDone = false;
  state.comboText = "";
  state.comboTextTimer = 0;
  // Character intro callout (player line)
  const introLine = speakPhrase(state.heroId, "intro", { force: true });
  state.announcer = introLine || pick(FIGHT_LINES);
  state.announcerTimer = 2.0;
  state.shake = 0;
  state.hitStop = 0;
  state.inputBuffer = [];
  state.bufferTimer = 0;
  state.aiTimer = 0;
  state.aiNextAction = 0.3 + Math.random() * 0.25;
  state.paused = false;
  state.roundIntro = 1.15;
  state.mode = "fight";
  void ensureEnemySprite(state, enemy);
}

function keyDown(state: FightState, code: string) {
  return !!state.keys[code];
}

function actionHeld(state: FightState, action: ActionId) {
  return isActionHeld(state.keys, action, state.keybinds);
}

function anyLeft(state: FightState) {
  return actionHeld(state, "left") || state.touch.left;
}
function anyRight(state: FightState) {
  return actionHeld(state, "right") || state.touch.right;
}
function anyDown(state: FightState) {
  return actionHeld(state, "down") || state.touch.down;
}
function anyUp(state: FightState) {
  return actionHeld(state, "up") || state.touch.up;
}

export function setKeybinds(state: FightState, binds: KeybindMap) {
  state.keybinds = { ...binds };
}

export function setMobileView(state: FightState, on: boolean) {
  state.mobileView = on;
}

export function onKeyDown(state: FightState, code: string, _key: string) {
  state.keys[code] = true;
  const action = actionForCode(code, state.keybinds);
  if (action === "pause") {
    state.paused = !state.paused;
    return;
  }
  if (state.mode !== "fight" || state.paused || state.roundOver || state.roundIntro > 0) return;
  const tok = actionToToken(action, state);
  if (tok) pushBuffer(state, tok);
  if (action) tryPlayerAction(state, action);
}

export function onKeyUp(state: FightState, code: string, _key: string) {
  state.keys[code] = false;
}

function actionToToken(action: ActionId | null, state: FightState): string {
  if (!action) return "";
  if (action === "light") return "LP";
  if (action === "heavy") return "HP";
  if (action === "kick") return "HK";
  if (action === "special") return "SP";
  if (action === "assist") return "AS";
  if (action === "left") return state.player.facing === 1 ? "B" : "F";
  if (action === "right") return state.player.facing === 1 ? "F" : "B";
  if (action === "down") return "D";
  if (action === "up") return "U";
  return "";
}

function pushBuffer(state: FightState, token: string) {
  if (!token) return;
  state.inputBuffer.push(token);
  if (state.inputBuffer.length > 12) state.inputBuffer.shift();
  state.bufferTimer = 0.45;
}

function bufferHas(state: FightState, seq: string[]): boolean {
  const buf = state.inputBuffer.join("");
  const target = seq.join("");
  return buf.includes(target);
}

/** Shared by remappable keyboard + mobile arcade pad. */
export function tryPlayerAction(state: FightState, action: ActionId | AttackAction) {
  const f = state.player;
  if (f.hitstun > 0 || f.attackPhase !== "none") return;
  if (action === "pause" || action === "left" || action === "right" || action === "up" || action === "down") return;

  if (state.fatalityReady && (action === "kick" || action === "fatality" || bufferHas(state, ["D", "D", "HK"]))) {
    if (bufferHas(state, ["D", "D"]) || (anyDown(state) && action === "kick")) {
      startMove(state, f, "fatality");
      return;
    }
  }

  if (action === "wave") {
    startMove(state, f, "hadouken");
    return;
  }
  if (bufferHas(state, ["D", "F", "LP"]) || (action === "light" && bufferHas(state, ["D", "F"]))) {
    startMove(state, f, "hadouken");
    return;
  }
  if (bufferHas(state, ["F", "D", "F", "LP"]) || (action === "light" && bufferHas(state, ["F", "D", "F"]))) {
    startMove(state, f, "shoryuken");
    return;
  }
  if (bufferHas(state, ["D", "B", "HK"]) || (action === "kick" && bufferHas(state, ["D", "B"]))) {
    startMove(state, f, "tatsumaki");
    return;
  }

  if (action === "assist") {
    startMove(state, f, "frog_assist");
    return;
  }
  if (action === "special") {
    startMove(state, f, "special");
    return;
  }
  if (action === "kick") {
    startMove(state, f, "kick");
    return;
  }
  if (action === "heavy") {
    startMove(state, f, "heavy");
    return;
  }
  if (action === "light") {
    startMove(state, f, "light");
  }
}

function characterIdOf(state: FightState, f: FighterState): string {
  return f.isPlayer ? state.heroId : (f.enemyDef?.id ?? "bog");
}

function panOf(f: FighterState): number {
  return clamp((f.x / W) * 2 - 1, -0.85, 0.85);
}

function startMove(state: FightState, f: FighterState, moveId: MoveId) {
  const moves = f.isPlayer ? state.heroMoves : MOVES;
  const m = moves[moveId];
  if (!m) return;
  if (m.meterCost > 0 && f.meter < m.meterCost) return;
  f.meter = clamp(f.meter - m.meterCost, 0, METER_MAX);
  f.currentMove = moveId;
  f.attackPhase = "startup";
  f.attackTimer = Math.max(0.03, m.startup);
  f.hitThisAttack = false;
  // Keep idle during startup wind-up — snap to attack pose on active (smoother than full-duration freeze frame)
  f.sprite = m.startup > 0.08 ? (f.grounded ? "idle" : "jump") : m.sprite;
  f.animTimer = 0;
  f.vx *= 0.3;
  f.poseFlash = 0.12;
  f.lunge = 0;
  playMoveStart(m.sfx, characterIdOf(state, f), panOf(f));
  // Catchphrases on specials / supers / finish
  if (
    moveId === "special" ||
    moveId === "hadouken" ||
    moveId === "shoryuken" ||
    moveId === "tatsumaki" ||
    moveId === "frog_assist"
  ) {
    const line = speakPhrase(characterIdOf(state, f), "special");
    if (line && f.isPlayer) {
      state.announcer = line;
      state.announcerTimer = 1.4;
    }
  }
  if (moveId === "fatality") {
    const line = speakPhrase(characterIdOf(state, f), "finish", { force: true });
    state.announcer = line || "Q-FINISH";
    state.announcerTimer = 2.6;
  }

  if (moveId === "shoryuken") {
    f.vy = -(f.isPlayer ? getHero(state.heroId).jumpPower * 0.88 : 640);
    f.grounded = false;
    f.invuln = 0.16;
    f.lunge = f.facing * 18;
  }
  if (moveId === "tatsumaki") {
    f.vx = f.facing * (f.isPlayer ? getHero(state.heroId).speed * 0.95 : 300);
    f.lunge = f.facing * 28;
  }
  if (moveId === "light" || moveId === "heavy" || moveId === "kick" || moveId === "special") {
    f.lunge = f.facing * (moveId === "light" ? 14 : moveId === "kick" ? 26 : 20);
  }
  if (moveId === "frog_assist") {
    spawnFrog(state, f);
  }
  if (moveId === "fatality") {
    state.shake = 20;
    f.lunge = f.facing * 40;
  }
}

function spawnFrog(state: FightState, owner: FighterState) {
  state.frog = {
    active: true,
    x: owner.x - owner.facing * 40,
    y: FLOOR - 20,
    vx: owner.facing * 540,
    life: 0.85,
    hit: false,
    frame: 0,
  };
}

function spawnProjectile(state: FightState, owner: FighterState, m: MoveDef) {
  const color = owner.isPlayer ? getHero(state.heroId).projectileColor : owner.enemyDef?.color ?? "#84cc16";
  state.projectiles.push({
    x: owner.x + owner.facing * 78,
    y: owner.y - 108,
    vx: owner.facing * 680,
    owner: owner.isPlayer ? "player" : "enemy",
    damage: m.damage,
    life: 1.35,
    radius: 20,
    color,
  });
}

export function update(state: FightState, dt: number) {
  if (state.mode !== "fight" || state.paused) return;

  // always decay visual timers even during intro/hitstop slightly
  for (const f of [state.player, state.enemy]) {
    if (f.poseFlash > 0) f.poseFlash = Math.max(0, f.poseFlash - dt);
    if (f.lunge !== 0) f.lunge *= Math.pow(0.02, dt); // snap back
    if (Math.abs(f.lunge) < 0.4) f.lunge = 0;
  }

  if (state.roundIntro > 0) {
    state.roundIntro -= dt;
    state.announcerTimer = Math.max(0, state.announcerTimer - dt);
    return;
  }

  if (state.hitStop > 0) {
    state.hitStop -= dt;
    // Keep particles ticking so freeze doesn't look like a dropped frame
    updateParticles(state, dt * 0.35);
    if (state.shake > 0) state.shake *= 0.88;
    return;
  }

  if (state.roundOver) {
    state.roundOverTimer -= dt;
    state.announcerTimer = Math.max(0, state.announcerTimer - dt);
    updateParticles(state, dt);
    if (state.roundOverTimer <= 0) {
      state.mode = state.roundResult === "win" ? "victory" : "defeat";
    }
    return;
  }

  state.roundTime -= dt;
  if (state.roundTime <= 0) {
    endRound(state, state.player.hp >= state.enemy.hp ? "win" : "lose");
    return;
  }

  state.bufferTimer -= dt;
  if (state.bufferTimer <= 0) state.inputBuffer = [];

  // face each other (stable)
  if (state.player.x < state.enemy.x) {
    state.player.facing = 1;
    state.enemy.facing = -1;
  } else {
    state.player.facing = -1;
    state.enemy.facing = 1;
  }

  updateFighter(state, state.player, dt, true);
  updateAI(state, dt);
  updateFighter(state, state.enemy, dt, false);
  updateProjectiles(state, dt);
  updateFrog(state, dt);
  updateParticles(state, dt);

  const dx = state.enemy.x - state.player.x;
  if (Math.abs(dx) < PUSHBOX) {
    const push = (PUSHBOX - Math.abs(dx)) / 2;
    const s = dx >= 0 ? 1 : -1;
    state.player.x -= s * push;
    state.enemy.x += s * push;
  }
  state.player.x = clamp(state.player.x, 60, W - 60);
  state.enemy.x = clamp(state.enemy.x, 60, W - 60);

  state.fatalityReady =
    state.enemy.hp > 0 && state.enemy.hp <= state.enemy.maxHp * 0.18 && state.player.meter >= 50;

  if (state.comboTextTimer > 0) state.comboTextTimer -= dt;
  if (state.announcerTimer > 0) state.announcerTimer -= dt;
  if (state.shake > 0) state.shake *= 0.82;

  if (state.player.hp <= 0) endRound(state, "lose");
  else if (state.enemy.hp <= 0) endRound(state, "win");
}

function endRound(state: FightState, result: "win" | "lose") {
  state.roundOver = true;
  state.roundResult = result;
  state.roundOverTimer = 2.0;
  if (result === "win") {
    const line = speakPhrase(
      state.heroId,
      state.fatalityDone ? "finish" : "win",
      { force: true },
    );
    state.announcer = line || (state.fatalityDone ? "Q-FINISH" : pick(WIN_LINES));
    playSfx(state.fatalityDone ? "fatality" : "win", { characterId: state.heroId, volume: 0.55 });
  } else {
    const lose = speakPhrase(state.heroId, "lose", { force: true });
    state.announcer = lose || pick(LOSE_LINES);
    playSfx("ko", { characterId: state.enemy.enemyDef?.id ?? "bog", volume: 0.85 });
  }
  state.announcerTimer = 2;
  state.player.attackPhase = "none";
  state.enemy.attackPhase = "none";
  if (result === "win" && state.fatalityDone) state.shake = 22;
}

function updateFighter(state: FightState, f: FighterState, dt: number, isPlayer: boolean) {
  f.animTimer += dt;
  if (f.hitstun > 0) {
    f.hitstun -= dt;
    f.sprite = "idle";
    f.vx *= 0.88;
    f.poseFlash = Math.max(f.poseFlash, 0.05);
  }
  if (f.invuln > 0) f.invuln -= dt;

  const hero = isPlayer ? getHero(state.heroId) : null;
  const speed = isPlayer ? hero!.speed : (f.enemyDef?.speed ?? 180);
  const jumpPower = isPlayer ? hero!.jumpPower : 640;

  if (f.hitstun <= 0 && f.attackPhase === "none") {
    if (isPlayer) {
      f.crouching = anyDown(state) && f.grounded;
      f.blocking = f.crouching;
      const left = anyLeft(state);
      const right = anyRight(state);
      if (f.grounded && !f.crouching) {
        if (left && !right) f.vx = -speed;
        else if (right && !left) f.vx = speed;
        else f.vx = 0;
      } else if (!f.grounded) {
        if (left) f.vx -= speed * AIR_CONTROL * dt * 4;
        if (right) f.vx += speed * AIR_CONTROL * dt * 4;
        f.vx = clamp(f.vx, -speed * 1.1, speed * 1.1);
      }
      if (anyUp(state) && f.grounded && !f.crouching) {
        f.vy = -jumpPower;
        f.grounded = false;
        f.sprite = "jump";
        playSfx("jump", { characterId: characterIdOf(state, f), pan: panOf(f), volume: 0.7 });
      }
      // one-shot mobile / arcade pad attacks
      if (state.touch.light) {
        state.touch.light = false;
        pushBuffer(state, "LP");
        tryPlayerAction(state, "light");
      }
      if (state.touch.heavy) {
        state.touch.heavy = false;
        pushBuffer(state, "HP");
        tryPlayerAction(state, "heavy");
      }
      if (state.touch.kick) {
        state.touch.kick = false;
        pushBuffer(state, "HK");
        tryPlayerAction(state, "kick");
      }
      if (state.touch.special) {
        state.touch.special = false;
        pushBuffer(state, "SP");
        tryPlayerAction(state, "special");
      }
      if (state.touch.frog) {
        state.touch.frog = false;
        pushBuffer(state, "AS");
        tryPlayerAction(state, "assist");
      }
      if (state.touch.disc) {
        state.touch.disc = false;
        pushBuffer(state, "D");
        pushBuffer(state, "F");
        pushBuffer(state, "LP");
        tryPlayerAction(state, "wave");
      }
    }

    if (f.attackPhase === "none" && f.hitstun <= 0) {
      if (!f.grounded) f.sprite = "jump";
      else if (f.crouching) f.sprite = "idle";
      else if (Math.abs(f.vx) > 25) {
        // walk cycle — ~5 fps alternate (less flicker than *8)
        f.sprite = Math.floor(f.animTimer * 5) % 2 === 0 ? "idle" : "idle2";
      } else {
        f.sprite = Math.floor(f.animTimer * 1.6) % 2 === 0 ? "idle" : "idle2";
      }
    }
  }

  // attack phases
  if (f.attackPhase !== "none" && f.currentMove) {
    const moves = isPlayer ? state.heroMoves : MOVES;
    const m = moves[f.currentMove];
    f.attackTimer -= dt;
    // Active + recovery show the attack pose; startup holds wind-up (set in startMove)
    if (f.attackPhase === "active" || f.attackPhase === "recovery") {
      f.sprite = m.sprite;
    }
    if (f.attackPhase === "startup" && f.attackTimer <= 0) {
      f.attackPhase = "active";
      f.attackTimer = m.active;
      f.sprite = m.sprite;
      f.poseFlash = 0.1;
      if (m.projectile) spawnProjectile(state, f, m);
    } else if (f.attackPhase === "active") {
      if (!m.projectile && !m.assist && !f.hitThisAttack) {
        tryHit(state, f, m);
      }
      if (f.attackTimer <= 0) {
        f.attackPhase = "recovery";
        f.attackTimer = m.recovery;
      }
    } else if (f.attackPhase === "recovery" && f.attackTimer <= 0) {
      f.attackPhase = "none";
      f.currentMove = null;
      f.lunge = 0;
      if (m.fatality && state.enemy.hp <= 0) state.fatalityDone = true;
    }
  }

  // physics
  if (!f.grounded) {
    f.vy += GRAVITY * dt;
    f.vx *= AIR_FRICTION;
  } else {
    if (f.attackPhase !== "none" || f.hitstun > 0) f.vx *= GROUND_FRICTION;
  }
  const wasGrounded = f.grounded;
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  if (f.y >= FLOOR) {
    f.y = FLOOR;
    f.vy = 0;
    if (!wasGrounded) {
      playSfx("land", { characterId: characterIdOf(state, f), pan: panOf(f), volume: 0.55 });
    }
    f.grounded = true;
  } else {
    f.grounded = false;
  }
}

function tryHit(state: FightState, attacker: FighterState, m: MoveDef) {
  const target = attacker.isPlayer ? state.enemy : state.player;
  if (target.invuln > 0) return;
  const dist = Math.abs(target.x - attacker.x);
  const range = m.range * (attacker.isPlayer ? 1 : 0.95);
  const inFront = (target.x - attacker.x) * attacker.facing > -24;
  if (dist > range || !inFront) return;
  if (Math.abs(target.y - attacker.y) > 160 && !m.launch) return;

  applyHit(state, attacker, target, m);
  attacker.hitThisAttack = true;
}

function applyHit(state: FightState, attacker: FighterState, target: FighterState, m: MoveDef) {
  if (target.blocking && !m.fatality) {
    const chip = m.damage * 0.12;
    target.hp = Math.max(0, target.hp - chip);
    target.vx = attacker.facing * 90;
    spawnSparks(state, target.x, target.y - 100, "#94a3b8", 6);
    state.hitStop = 0.028;
    playSfx("block", { characterId: characterIdOf(state, target), pan: panOf(target) });
    return;
  }

  let dmg = m.damage;
  if (!attacker.isPlayer && attacker.enemyDef) dmg *= attacker.enemyDef.damage;
  if (target.isPlayer) {
    const def = getHero(state.heroId).defense;
    dmg /= def;
  } else if (target.enemyDef) {
    dmg /= target.enemyDef.defense;
  }

  target.hp = Math.max(0, target.hp - dmg);
  target.hitstun = m.hitstun;
  target.vx = attacker.facing * m.knockback;
  target.attackPhase = "none";
  target.currentMove = null;
  target.poseFlash = 0.14;
  if (m.launch) {
    target.vy = -520;
    target.grounded = false;
  }
  attacker.meter = clamp(attacker.meter + m.meterGain, 0, METER_MAX);
  if (attacker.isPlayer) {
    attacker.combo += 1;
    if (attacker.combo >= 2) {
      state.comboText = `${attacker.combo} HIT${attacker.combo > 2 ? "S" : ""} — POLITE VIOLENCE`;
      state.comboTextTimer = 1.1;
    }
  } else {
    attacker.combo = 0;
  }
  if (!attacker.isPlayer) target.combo = 0;

  const color = attacker.isPlayer ? getHero(state.heroId).color : target.enemyDef?.color ?? "#84cc16";
  spawnSparks(state, target.x - attacker.facing * 20, target.y - 100, color, 10 + Math.floor(m.damage / 20));
  // Shorter hitstop — long freezes make combat feel like discrete frames
  state.hitStop = m.fatality ? 0.14 : m.damage > 100 ? 0.055 : 0.032;
  state.shake = Math.min(14, 3 + m.damage / 34);
  playMoveHit(m.sfx, characterIdOf(state, attacker), panOf(target));
  if (attacker.isPlayer && attacker.combo >= 3 && Math.random() < 0.35) {
    const line = speakPhrase(characterIdOf(state, attacker), "hit");
    if (line) {
      state.comboText = line;
      state.comboTextTimer = 1.0;
    }
  } else if (!attacker.isPlayer && Math.random() < 0.18) {
    const line = speakPhrase(characterIdOf(state, attacker), "taunt");
    if (line) {
      state.announcer = line;
      state.announcerTimer = 1.1;
    }
  }
}

function spawnSparks(state: FightState, x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 220;
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      life: 0.25 + Math.random() * 0.35,
      maxLife: 0.5,
      color,
      size: 2 + Math.random() * 4,
    });
  }
}

function updateProjectiles(state: FightState, dt: number) {
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.life -= dt;
    const target = p.owner === "player" ? state.enemy : state.player;
    if (Math.abs(p.x - target.x) < p.radius + 40 && Math.abs(p.y - (target.y - 100)) < 80) {
      if (target.invuln <= 0) {
        const fake: MoveDef = {
          ...MOVES.hadouken,
          damage: p.damage,
          knockback: 180,
          hitstun: 0.32,
          meterGain: 8,
        };
        applyHit(
          state,
          p.owner === "player" ? state.player : state.enemy,
          target,
          fake,
        );
      }
      p.life = 0;
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0 && p.x > -40 && p.x < W + 40);
}

function updateFrog(state: FightState, dt: number) {
  const f = state.frog;
  if (!f.active) return;
  f.life -= dt;
  f.x += f.vx * dt;
  f.frame += dt * 12;
  if (!f.hit && Math.abs(f.x - state.enemy.x) < 70) {
    f.hit = true;
    const m = state.heroMoves.frog_assist;
    applyHit(state, state.player, state.enemy, m);
  }
  if (f.life <= 0) f.active = false;
}

function updateParticles(state: FightState, dt: number) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 400 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateAI(state: FightState, dt: number) {
  const e = state.enemy;
  const p = state.player;
  if (e.hitstun > 0 || e.attackPhase !== "none") return;

  state.aiTimer += dt;
  const def = e.enemyDef;
  const agr = def?.aggression ?? 0.5;
  const dist = Math.abs(p.x - e.x);
  const dir = p.x > e.x ? 1 : -1;

  if (dist > 210) e.vx = dir * (def?.speed ?? 180);
  else if (dist < 85) e.vx = -dir * (def?.speed ?? 180) * 0.55;
  else e.vx = dir * (def?.speed ?? 180) * 0.25;

  if (p.attackPhase === "active" && Math.random() < 0.32) {
    e.crouching = true;
    e.blocking = true;
    e.vx = 0;
  } else {
    e.crouching = false;
    e.blocking = false;
  }

  if (state.aiTimer < state.aiNextAction) return;
  state.aiTimer = 0;
  state.aiNextAction = 0.22 + Math.random() * (0.65 - agr * 0.3);

  if (Math.random() > agr + 0.22) return;

  const roll = Math.random();
  if (dist > 270 && roll < 0.42) startMove(state, e, "hadouken");
  else if (dist < 135 && roll < 0.28) startMove(state, e, "kick");
  else if (dist < 155 && roll < 0.52) startMove(state, e, roll < 0.32 ? "heavy" : "light");
  else if (dist < 175 && roll < 0.68) startMove(state, e, "special");
  else if (roll < 0.78 && e.grounded) {
    e.vy = -600;
    e.grounded = false;
  } else startMove(state, e, "light");
}

function getPlayerSpriteUrl(f: FighterState, heroId: string): string | null {
  if (!f.isPlayer) {
    return f.enemyDef?.sprite ?? null;
  }
  const hero = getHero(heroId);
  const key = f.sprite;
  if (key === "idle2") return hero.sprites.idle2 ?? hero.sprites.idle;
  if (key === "jump") return hero.sprites.jump ?? hero.sprites.idle;
  // map attack sprites to dedicated single-pose assets only
  return hero.sprites[key] ?? hero.sprites.idle;
}

export function render(ctx: CanvasRenderingContext2D, state: FightState) {
  const sx = state.shake > 0.5 ? (Math.random() - 0.5) * state.shake : 0;
  const sy = state.shake > 0.5 ? (Math.random() - 0.5) * state.shake : 0;

  // Always render the designed 16:9 arena. Layout (letterbox / side controls)
  // is CSS — never crop or re-zoom the combat camera (breaks fighter composition).
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  // "medium" is cheaper than "high" and still clean at 1280×720
  ctx.imageSmoothingQuality = "medium";
  ctx.fillStyle = "#05080f";
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(sx, sy);

  if (state.bgImage) {
    ctx.drawImage(state.bgImage, 0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0a1628");
    g.addColorStop(0.55, "#0f2a1f");
    g.addColorStop(1, "#061018");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.fillStyle = "rgba(34,211,238,0.08)";
  ctx.fillRect(0, FLOOR, W, H - FLOOR);

  drawFighter(ctx, state, state.enemy);
  drawFighter(ctx, state, state.player);

  for (const p of state.projectiles) {
    ctx.save();
    // Soft glow via layered fills — no drop-shadow filter (expensive + muddy)
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(p.x - p.radius * 0.2, p.y - p.radius * 0.2, p.radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  if (state.frog.active) {
    const fr = state.images.get(FROG_SPRITES.leap) || state.images.get(FROG_SPRITES.stand);
    if (fr) {
      const fw = 90;
      const fh = 70;
      ctx.drawImage(fr, state.frog.x - fw / 2, state.frog.y - fh, fw, fh);
    } else {
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(state.frog.x, state.frog.y - 30, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawHud(ctx, state);
  ctx.restore();
}

function drawFighter(ctx: CanvasRenderingContext2D, state: FightState, f: FighterState) {
  const url = getPlayerSpriteUrl(f, state.heroId);
  const img = url ? state.images.get(url) : undefined;

  // idle bob / crouch squash
  let bob = 0;
  let squashY = 1;
  let squashX = 1;
  if (f.attackPhase === "none" && f.hitstun <= 0 && f.grounded) {
    bob = Math.sin(f.animTimer * (Math.abs(f.vx) > 25 ? 14 : 5)) * (Math.abs(f.vx) > 25 ? 3.5 : 2.2);
  }
  if (f.crouching) {
    squashY = 0.88;
    squashX = 1.08;
    bob = 10;
  }
  if (f.attackPhase === "startup") {
    squashX = 0.9;
    squashY = 1.1;
  } else if (f.attackPhase === "active") {
    // punch stretch / kick lean — reads even on single-sprite grifters
    if (f.currentMove === "kick" || f.sprite === "kick") {
      squashX = 1.18;
      squashY = 0.88;
    } else if (f.currentMove === "special" || f.sprite === "special") {
      squashX = 1.14;
      squashY = 0.92;
    } else {
      squashX = 1.12;
      squashY = 0.9;
    }
  } else if (f.attackPhase === "recovery") {
    squashX = 0.96;
    squashY = 1.04;
  }
  if (f.hitstun > 0) {
    squashX = 1.08;
    squashY = 0.92;
  }

  const drawX = f.x + f.lunge;

  ctx.save();
  // No ground blob shadows — clean fighter silhouettes only

  if (f.hitstun > 0) {
    ctx.globalAlpha = 0.88;
    ctx.filter = "brightness(1.55) saturate(1.4)";
  } else if (f.poseFlash > 0) {
    ctx.filter = `brightness(${1 + f.poseFlash * 2.4}) saturate(${1 + f.poseFlash})`;
  } else if (f.attackPhase === "active") {
    ctx.filter = "brightness(1.12) saturate(1.15)";
  }
  if (f.invuln > 0 && Math.floor(f.invuln * 22) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  if (img) {
    ctx.translate(drawX, f.y + bob);
    // heroes face with facing; enemies art faces right by default so flip with -facing
    const flip = f.isPlayer ? f.facing : -f.facing;
    // attack lean toward opponent
    let lean = 0;
    if (f.attackPhase === "active") lean = 0.08 * flip;
    else if (f.attackPhase === "startup") lean = -0.04 * flip;
    ctx.transform(flip * squashX, 0, lean, squashY, 0, 0);

    // Normalized sprites are 256×384 portrait, feet-aligned with head padding.
    const heroScale = f.isPlayer ? getHero(state.heroId).scale : 1;
    const baseH = f.isPlayer ? 302 : 278;
    const drawH = baseH * f.scale * (f.isPlayer ? Math.min(heroScale, 1.1) : 1);
    const aspect = img.width / Math.max(1, img.height);
    const drawW = drawH * aspect;
    // Opaque body (sprites alpha-repaired). Full alpha unless invuln blink.
    if (!(f.invuln > 0 && Math.floor(f.invuln * 22) % 2 === 0)) {
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
  } else {
    ctx.fillStyle = f.isPlayer ? getHero(state.heroId).color : f.enemyDef?.color ?? "#84cc16";
    ctx.fillRect(drawX - 30, f.y - 140 + bob, 60, 140);
  }

  ctx.restore();
  ctx.filter = "none";
  ctx.globalAlpha = 1;

  if (f.blocking) {
    ctx.strokeStyle = "rgba(200,220,255,0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(drawX, f.y - 90, 48, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawHud(ctx: CanvasRenderingContext2D, state: FightState) {
  const p = state.player;
  const e = state.enemy;
  const hero = getHero(state.heroId);

  const barW = 420;
  const barH = 22;
  const y = 28;

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(40, y, barW, barH);
  ctx.fillStyle = "#0e7490";
  ctx.fillRect(40, y, barW * clamp(p.hp / p.maxHp, 0, 1), barH);
  ctx.strokeStyle = hero.color;
  ctx.lineWidth = 2;
  ctx.strokeRect(40, y, barW, barH);

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(W - 40 - barW, y, barW, barH);
  ctx.fillStyle = "#166534";
  ctx.fillRect(W - 40 - barW * clamp(e.hp / e.maxHp, 0, 1), y, barW * clamp(e.hp / e.maxHp, 0, 1), barH);
  ctx.strokeStyle = e.enemyDef?.color ?? "#84cc16";
  ctx.strokeRect(W - 40 - barW, y, barW, barH);

  ctx.font = "bold 15px ui-sans-serif, system-ui";
  ctx.fillStyle = "#e2e8f0";
  ctx.textAlign = "left";
  ctx.fillText(hero.hudName, 40, y - 8);
  ctx.textAlign = "right";
  ctx.fillText(e.name.toUpperCase(), W - 40, y - 8);

  ctx.textAlign = "center";
  ctx.font = "bold 36px ui-sans-serif, system-ui";
  ctx.fillStyle = state.roundTime < 10 ? "#f43f5e" : "#f8fafc";
  ctx.fillText(String(Math.max(0, Math.ceil(state.roundTime))), W / 2, 48);

  const my = y + 30;
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.fillRect(40, my, 200, 10);
  ctx.fillStyle = hero.projectileColor;
  ctx.fillRect(40, my, 200 * clamp(p.meter / METER_MAX, 0, 1), 10);

  if (state.arcadeMode) {
    ctx.textAlign = "left";
    ctx.font = "12px ui-sans-serif, system-ui";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`ARCADE ${state.arcadeIndex + 1}`, 40, my + 24);
  }

  if (state.fatalityReady) {
    ctx.textAlign = "center";
    ctx.font = "bold 14px ui-sans-serif, system-ui";
    ctx.fillStyle = "#f43f5e";
    ctx.fillText("Q-FINISH READY — ↓ ↓ L", W / 2, 78);
  }

  if (state.comboTextTimer > 0) {
    ctx.textAlign = "center";
    ctx.font = "bold 22px ui-sans-serif, system-ui";
    ctx.fillStyle = hero.color;
    ctx.globalAlpha = clamp(state.comboTextTimer, 0, 1);
    ctx.fillText(state.comboText, W / 2, 120);
    ctx.globalAlpha = 1;
  }

  if (state.announcerTimer > 0) {
    ctx.textAlign = "center";
    const a = clamp(state.announcerTimer, 0, 1);
    ctx.globalAlpha = a;
    // Callout plate
    const msg = state.announcer;
    ctx.font = "bold 36px Orbitron, ui-sans-serif, system-ui";
    const tw = Math.min(W * 0.82, ctx.measureText(msg).width + 48);
    const bx = W / 2 - tw / 2;
    const by = H * 0.34;
    ctx.fillStyle = "rgba(5,8,15,0.72)";
    ctx.strokeStyle = "rgba(34,211,238,0.55)";
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by - 28, tw, 52, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(msg, W / 2, by + 8);
    ctx.globalAlpha = 1;
  }

  if (state.paused) {
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.font = "bold 40px ui-sans-serif, system-ui";
    ctx.fillStyle = "#22d3ee";
    ctx.fillText("PAUSED — STILL POLITE", W / 2, H / 2);
  }

  if (state.roundIntro > 0.2) {
    ctx.textAlign = "center";
    ctx.font = "bold 28px ui-sans-serif, system-ui";
    ctx.fillStyle = "rgba(248,250,252,0.9)";
    ctx.fillText(`${hero.hudName}  vs  ${e.name.toUpperCase()}`, W / 2, H * 0.28);
  }
}
