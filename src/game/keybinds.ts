/** Remappable keyboard actions for Quantum Kombat. */

export type ActionId =
  | "left"
  | "right"
  | "up"
  | "down"
  | "light"
  | "heavy"
  | "kick"
  | "special"
  | "assist"
  | "wave"
  | "pause";

export type KeybindMap = Record<ActionId, string>;

export const ACTION_LABELS: Record<ActionId, string> = {
  left: "Move Left",
  right: "Move Right",
  up: "Jump",
  down: "Crouch / Block",
  light: "Light Punch",
  heavy: "Heavy Punch",
  kick: "Kick",
  special: "Special",
  assist: "Frog Assist",
  wave: "Quick Wave",
  pause: "Pause",
};

export const DEFAULT_KEYBINDS: KeybindMap = {
  left: "KeyA",
  right: "KeyD",
  up: "KeyW",
  down: "KeyS",
  light: "KeyJ",
  heavy: "KeyK",
  kick: "KeyL",
  special: "KeyI",
  assist: "KeyU",
  wave: "KeyO",
  pause: "KeyP",
};

/** Always-on arrows for movement (not remapped). */
export const ARROW_ALIASES: Partial<Record<ActionId, string>> = {
  left: "ArrowLeft",
  right: "ArrowRight",
  up: "ArrowUp",
  down: "ArrowDown",
};

const STORAGE_KEY = "qk-keybinds-v1";

export function loadKeybinds(): KeybindMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDS };
    const parsed = JSON.parse(raw) as Partial<KeybindMap>;
    return { ...DEFAULT_KEYBINDS, ...parsed };
  } catch {
    return { ...DEFAULT_KEYBINDS };
  }
}

export function saveKeybinds(map: KeybindMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function resetKeybinds(): KeybindMap {
  const map = { ...DEFAULT_KEYBINDS };
  saveKeybinds(map);
  return map;
}

export function codeDisplay(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code === "Space") return "SPACE";
  if (code === "ArrowLeft") return "←";
  if (code === "ArrowRight") return "→";
  if (code === "ArrowUp") return "↑";
  if (code === "ArrowDown") return "↓";
  if (code === "Escape") return "Esc";
  return code;
}

/** Resolve which action a KeyboardEvent.code maps to (primary binds + arrows + Escape pause). */
export function actionForCode(code: string, binds: KeybindMap): ActionId | null {
  if (code === "Escape") return "pause";
  for (const [action, bound] of Object.entries(binds) as [ActionId, string][]) {
    if (bound === code) return action;
  }
  for (const [action, arrow] of Object.entries(ARROW_ALIASES) as [ActionId, string][]) {
    if (arrow === code) return action;
  }
  return null;
}

export function isActionHeld(
  keys: Record<string, boolean>,
  action: ActionId,
  binds: KeybindMap,
): boolean {
  const primary = binds[action];
  if (primary && keys[primary]) return true;
  const arrow = ARROW_ALIASES[action];
  if (arrow && keys[arrow]) return true;
  return false;
}

export const REBINDABLE_ACTIONS: ActionId[] = [
  "left",
  "right",
  "up",
  "down",
  "light",
  "heavy",
  "kick",
  "special",
  "assist",
  "wave",
  "pause",
];
