import { useEffect, useRef, useState, useCallback, type CSSProperties } from "react";
import {
  HEROES,
  BOG_CLASSES,
  FINAL_BOSS,
  getHero,
  comboListForHero,
  ANL_UNLOCK_KEY,
  SECRET_HERO_ID,
  type FighterDef,
  type EnemyClass,
} from "@/game/data";
import {
  type GameEdition,
  type CampaignDef,
  PILOT_CAMPAIGN,
  CUSTOM_CAMPAIGNS,
  ALL_CAMPAIGNS,
  loadEdition,
  saveEdition,
  campaignById,
  campaignHeroes,
  campaignEnemies,
  campaignArcadeLadder,
  publicHeroes,
  publicEnemies,
} from "@/game/catalog";
import {
  BOG_FACTIONS,
  HERO_FACTIONS,
  factionForEnemy,
  tierLabel,
} from "@/game/factions";
import {
  createInitialState,
  preloadAssets,
  setHero,
  startArcade,
  startVersus,
  advanceArcade,
  retryArcadeFight,
  onKeyDown,
  onKeyUp,
  update,
  render,
  setKeybinds,
  setMobileView,
  type FightState,
  type GameMode,
} from "@/game/engine";
import { boundsForSpriteUrl } from "@/game/spriteBounds";
import {
  type ActionId,
  type KeybindMap,
  ACTION_LABELS,
  REBINDABLE_ACTIONS,
  codeDisplay,
  loadKeybinds,
  saveKeybinds,
  resetKeybinds,
  DEFAULT_KEYBINDS,
} from "@/game/keybinds";
import { unlockAudio, installAudioLifecycle, playSfx } from "@/game/audio";

const SPRITE_V = "pilotAudit1";
type Screen = GameMode | "campaigns" | "custom_session";
type PendingMode = "arcade" | "versus" | null;

/** Lift dark hex accents so names stay readable on dark panels. */
function readableNameColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return "#e8f4ff";
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  // Always pull toward soft white so labels never sit near black on dark cards
  const target = 0.82;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < target) {
    const t = Math.min(1, (target - lum) / target + 0.35);
    r = Math.round(r + (240 - r) * t);
    g = Math.round(g + (248 - g) * t);
    b = Math.round(b + (255 - b) * t);
  }
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

const nameTextStyle = (hex: string): CSSProperties => ({
  color: readableNameColor(hex),
  textShadow: "0 1px 3px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.65)",
  fontWeight: 700,
});

/**
 * Portrait that measures the character's opaque content box and scales that
 * content to fully fit a fixed card slot (contain + bottom bias). Combat still
 * uses full-frame sprites so fighters can vary in on-arena size.
 */
function FitPortrait({
  src,
  alt = "",
  className = "",
}: {
  src: string;
  alt?: string;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";

    const paint = () => {
      if (cancelled || !img.naturalWidth) return;
      const rect = wrap.getBoundingClientRect();
      const cssW = Math.max(1, Math.floor(rect.width));
      const cssH = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      let x0 = 0;
      let y0 = 0;
      let x1 = iw - 1;
      let y1 = ih - 1;
      const known = boundsForSpriteUrl(src);
      if (known) {
        [x0, y0, x1, y1] = known;
      }
      // pad content slightly so hair/weapons aren't flush with card edge
      const pad = Math.max(2, Math.round(Math.min(iw, ih) * 0.02));
      x0 = Math.max(0, x0 - pad);
      y0 = Math.max(0, y0 - pad);
      x1 = Math.min(iw - 1, x1 + pad);
      y1 = Math.min(ih - 1, y1 + pad);
      const cw = x1 - x0 + 1;
      const ch = y1 - y0 + 1;
      const inset = 2;
      const availW = cssW - inset * 2;
      const availH = cssH - inset * 2;
      const scale = Math.min(availW / cw, availH / ch);
      const dw = cw * scale;
      const dh = ch * scale;
      const dx = (cssW - dw) / 2;
      // bottom-align content inside the card so feet sit on the card floor
      const dy = cssH - inset - dh;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, x0, y0, cw, ch, dx, dy, dw, dh);
    };

    img.onload = () => paint();
    img.src = src.includes("?") ? src : `${src}?v=${SPRITE_V}`;

    const ro = new ResizeObserver(() => paint());
    ro.observe(wrap);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [src]);

  return (
    <div ref={wrapRef} className={`relative overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-label={alt || undefined}
        role={alt ? "img" : undefined}
      />
      {alt ? <span className="sr-only">{alt}</span> : null}
    </div>
  );
}

/** Touch device + orientation for fight layout (landscape-first fighters). */
function useFightLayout() {
  const [layout, setLayout] = useState({
    touch: false,
    portrait: true,
    landscape: false,
  });
  useEffect(() => {
    const apply = () => {
      const touch =
        window.matchMedia("(pointer: coarse)").matches ||
        window.matchMedia("(hover: none)").matches ||
        window.innerWidth < 900;
      const portrait = window.innerHeight >= window.innerWidth;
      setLayout({ touch, portrait, landscape: !portrait });
    };
    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    return () => {
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
    };
  }, []);
  return layout;
}

function readAnlUnlocked(): boolean {
  try {
    return localStorage.getItem(ANL_UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function QuantumKombat() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<FightState>(createInitialState());
  const [screen, setScreen] = useState<Screen>("menu");
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState(0);
  const [pending, setPending] = useState<PendingMode>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  const [anlUnlocked, setAnlUnlocked] = useState(false);
  const [edition, setEdition] = useState<GameEdition>(() => {
    try {
      return loadEdition();
    } catch {
      return "public";
    }
  });
  const [campaignId, setCampaignId] = useState("pilot");
  const [keybinds, setKeybindsUi] = useState<KeybindMap>(() => {
    try {
      return loadKeybinds();
    } catch {
      return { ...DEFAULT_KEYBINDS };
    }
  });
  const fightLayout = useFightLayout();
  const isTouchUi = fightLayout.touch;
  const isPortrait = fightLayout.portrait;
  const touchUiRef = useRef(isTouchUi);
  touchUiRef.current = isTouchUi;
  const [, tick] = useState(0);

  const campaign: CampaignDef =
    edition === "public" ? PILOT_CAMPAIGN : campaignById(campaignId);
  const activeHeroes = campaignHeroes(campaign, anlUnlocked);
  const activeEnemies = campaignEnemies(campaign);
  const activeLadder = campaignArcadeLadder(campaign);
  const ladderRef = useRef(activeLadder);
  ladderRef.current = activeLadder;

  useEffect(() => {
    setAnlUnlocked(readAnlUnlocked());
  }, []);

  useEffect(() => {
    setKeybinds(stateRef.current, keybinds);
  }, [keybinds]);

  useEffect(() => {
    setMobileView(stateRef.current, isTouchUi);
  }, [isTouchUi, screen]);

  const applyKeybinds = useCallback((next: KeybindMap) => {
    saveKeybinds(next);
    setKeybindsUi(next);
    setKeybinds(stateRef.current, next);
  }, []);

  const roster = activeHeroes;
  const hero = getHero(stateRef.current.heroId);
  const showCanvas = screen === "fight";

  const unlockAnl = useCallback(() => {
    try {
      localStorage.setItem(ANL_UNLOCK_KEY, "1");
    } catch {
      /* ignore */
    }
    setAnlUnlocked(true);
  }, []);

  useEffect(() => {
    let alive = true;
    let last = performance.now();
    let acc = 0;
    const STEP = 1 / 60; // fixed sim step — smooth combat, no spiral of death
    const unsubAudio = installAudioLifecycle();
    (async () => {
      const state = stateRef.current;
      // Public pilot: only 10 heroes + 10 enemies. Custom campaigns load their pack.
      const pack = edition === "public" ? PILOT_CAMPAIGN : campaignById(campaignId);
      const heroes = campaignHeroes(pack, readAnlUnlocked());
      const enemies = campaignEnemies(pack).slice(0, 10);
      await preloadAssets(state, {
        heroIds: heroes.map((h) => h.id),
        enemySprites: enemies.map((e) => e.sprite),
      });
      if (alive) setReady(true);
    })();

    const loop = (now: number) => {
      if (!alive) return;
      let frame = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      if (st.mode === "fight") {
        st.mobileView = touchUiRef.current;
        if (typeof window !== "undefined") (window as unknown as { __qkMobile?: boolean }).__qkMobile = st.mobileView;
        // Fixed 60Hz simulation — prevents hitchy multi-frame jumps
        acc += frame;
        if (acc > 0.2) acc = 0.2;
        while (acc >= STEP) {
          update(st, STEP);
          acc -= STEP;
        }
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext("2d", { alpha: false });
          if (ctx) render(ctx, st);
        }
        if (st.roundOver && st.roundOverTimer <= 0) {
          if (st.roundResult === "win") {
            st.mode = "victory";
            setScreen("victory");
          } else {
            st.mode = "defeat";
            setScreen("defeat");
          }
        }
        // Do NOT React-setState every frame — that was the combat stutter.
      }
      requestAnimationFrame(loop);
    };
    const raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      unsubAudio();
    };
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (showKeys) return; // rebinding modal captures keys
      if (stateRef.current.mode !== "fight") return;
      onKeyDown(stateRef.current, e.code, e.key);
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (stateRef.current.mode !== "fight") return;
      onKeyUp(stateRef.current, e.code, e.key);
    };
    const clear = () => {
      stateRef.current.keys = {};
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clear();
    });
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [showKeys]);

  const setTouch = useCallback((k: keyof FightState["touch"], v: boolean) => {
    stateRef.current.touch[k] = v;
  }, []);

  const goMenu = () => {
    stateRef.current.mode = "menu";
    stateRef.current.paused = false;
    stateRef.current.roundOver = false;
    setScreen("menu");
    setPending(null);
    tick((n) => n + 1);
  };

  const confirmHero = () => {
    const h = roster[selected] ?? roster[0] ?? HEROES[0];
    confirmHeroById(h.id);
  };

  const confirmHeroById = (id: string) => {
    if (id === SECRET_HERO_ID && !anlUnlocked) return;
    unlockAudio();
    playSfx("confirm", { characterId: id });
    setHero(stateRef.current, id);
    if (pending === "arcade") {
      startArcade(stateRef.current, ladderRef.current, id);
      stateRef.current.mode = "fight";
      setScreen("fight");
    } else if (pending === "versus") {
      stateRef.current.mode = "versus_select";
      setSelected(0);
      setScreen("versus_select");
    }
  };

  const startVs = (def: EnemyClass) => {
    unlockAudio();
    playSfx("confirm", { characterId: def.id });
    playSfx("confirm", { characterId: def.id });
    startVersus(stateRef.current, def, stateRef.current.heroId);
    stateRef.current.mode = "fight";
    setScreen("fight");
  };

  const onVictoryContinue = () => {
    if (stateRef.current.arcadeMode) {
      const next = stateRef.current.arcadeIndex + 1;
      if (next >= ladderRef.current.length) {
        stateRef.current.mode = "arcade_win";
        setScreen("arcade_win");
      } else {
        advanceArcade(stateRef.current, ladderRef.current);
        stateRef.current.mode = "fight";
        setScreen("fight");
      }
    } else {
      goMenu();
    }
  };

  const onDefeatContinue = () => {
    if (stateRef.current.arcadeMode) {
      retryArcadeFight(stateRef.current, ladderRef.current);
      stateRef.current.mode = "fight";
      setScreen("fight");
    } else {
      goMenu();
    }
  };

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center bg-bg text-fg">
        <div className="font-display text-xl text-primary animate-pulse">LOADING QUANTUM ARENA…</div>
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-bg text-fg">
      {screen === "menu" && (
        <MenuScreen
          anlUnlocked={anlUnlocked}
          edition={edition}
          campaign={campaign}
          heroCount={roster.length}
          enemyCount={Math.min(10, activeEnemies.length)}
          onUnlockAnl={unlockAnl}
          onArcade={() => {
            unlockAudio();
            playSfx("ui");
            setPending("arcade");
            setSelected(0);
            stateRef.current.mode = "hero_select";
            setScreen("hero_select");
          }}
          onVersus={() => {
            unlockAudio();
            playSfx("ui");
            setPending("versus");
            setSelected(0);
            stateRef.current.mode = "hero_select";
            setScreen("hero_select");
          }}
          onRoster={() => {
            setSelected(0);
            stateRef.current.mode = "roster";
            setScreen("roster");
          }}
          onCampaigns={() => setScreen("campaigns")}
          onToggleEdition={() => {
            const next: GameEdition = edition === "public" ? "custom" : "public";
            saveEdition(next);
            setEdition(next);
            setCampaignId(next === "public" ? "pilot" : campaignId === "pilot" ? "capitol" : campaignId);
            setReady(false);
            // reload pack assets
            const pack = next === "public" ? PILOT_CAMPAIGN : campaignById(campaignId === "pilot" ? "capitol" : campaignId);
            const heroes = campaignHeroes(pack, anlUnlocked);
            const enemies = campaignEnemies(pack).slice(0, next === "public" ? 10 : 10);
            preloadAssets(stateRef.current, {
              heroIds: heroes.map((h) => h.id),
              enemySprites: enemies.map((e) => e.sprite),
            }).then(() => setReady(true));
          }}
          onHelp={() => setShowHelp(true)}
        />
      )}

      {screen === "campaigns" && (
        <CampaignScreen
          edition={edition}
          campaignId={campaignId}
          onSelect={(id) => {
            setCampaignId(id);
            const pack = campaignById(id);
            setReady(false);
            const heroes = campaignHeroes(pack, anlUnlocked);
            const enemies = campaignEnemies(pack).slice(0, 10);
            preloadAssets(stateRef.current, {
              heroIds: heroes.map((h) => h.id),
              enemySprites: enemies.map((e) => e.sprite),
            }).then(() => setReady(true));
            setScreen("menu");
          }}
          onBack={() => setScreen("menu")}
        />
      )}

      {screen === "hero_select" && (
        <HeroSelect
          roster={roster}
          anlUnlocked={anlUnlocked}
          selected={selected}
          pending={pending}
          onSelect={setSelected}
          onConfirm={() => confirmHero()}
          onConfirmHero={confirmHeroById}
          onBack={goMenu}
        />
      )}

      {screen === "versus_select" && (
        <VersusSelect
          enemies={activeEnemies.slice(0, edition === "public" ? 10 : activeEnemies.length)}
          selected={selected}
          onSelect={setSelected}
          onFight={(def) => startVs(def)}
          onBack={() => {
            stateRef.current.mode = "hero_select";
            setScreen("hero_select");
          }}
        />
      )}

      {screen === "roster" && (
        <RosterScreen
          enemies={activeEnemies.slice(0, edition === "public" ? 10 : activeEnemies.length)}
          edition={edition}
          campaignName={campaign.name}
          selected={selected}
          onSelect={setSelected}
          onBack={goMenu}
        />
      )}

      {screen === "victory" && (
        <EndScreen
          win
          fatality={stateRef.current.fatalityDone}
          arcade={stateRef.current.arcadeMode}
          index={stateRef.current.arcadeIndex}
          ladderLen={ladderRef.current.length}
          hero={getHero(stateRef.current.heroId)}
          enemyName={stateRef.current.enemy.name}
          onContinue={onVictoryContinue}
          onMenu={goMenu}
        />
      )}

      {screen === "defeat" && (
        <EndScreen
          win={false}
          fatality={false}
          arcade={stateRef.current.arcadeMode}
          index={stateRef.current.arcadeIndex}
          ladderLen={ladderRef.current.length}
          hero={getHero(stateRef.current.heroId)}
          enemyName={stateRef.current.enemy.name}
          onContinue={onDefeatContinue}
          onMenu={goMenu}
        />
      )}

      {screen === "arcade_win" && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="font-display text-4xl text-primary text-glow sm:text-5xl">ARCADE CLEAR</div>
          <p className="max-w-md text-muted">
            {getHero(stateRef.current.heroId).name} cleared the {campaign.name} ladder (
            {ladderRef.current.length} fights). Versus still has the active session pack — or open Custom Mode for more campaigns.
          </p>
          <MenuBtn primary onClick={goMenu}>
            Title Screen
          </MenuBtn>
        </div>
      )}

      {showCanvas && (
        <div
          className={`absolute inset-0 z-10 flex bg-[#05080f] ${
            isTouchUi && isPortrait ? "flex-col" : "flex-col"
          }`}
        >
          {/*
            Landscape-first 16:9 fighter layout:
            - Desktop / landscape: FIT (object-contain) the designed arena — never stretch or re-zoom.
            - Portrait touch: cabinet mode — true 16:9 strip by width, pad docked below (honest letterbox).
          */}
          <div
            className={`relative min-h-0 flex-1 ${
              isTouchUi && isPortrait
                ? "flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_#0c1a28_0%,_#05080f_70%)]"
                : "flex items-center justify-center"
            }`}
          >
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              className={
                isTouchUi && isPortrait
                  ? "w-full max-w-full touch-none object-contain shadow-[0_0_40px_rgba(34,211,238,0.12)]"
                  : isTouchUi
                    ? "h-full w-full touch-none object-contain"
                    : "mx-auto h-full w-full max-w-7xl touch-none object-contain"
              }
              style={
                isTouchUi && isPortrait
                  ? { aspectRatio: "16 / 9", height: "auto", maxHeight: "100%" }
                  : undefined
              }
            />
            {!isTouchUi && (
              <DesktopFightChrome
                keybinds={keybinds}
                paused={stateRef.current.paused}
                onPause={() => {
                  stateRef.current.paused = !stateRef.current.paused;
                  tick((n) => n + 1);
                }}
                onHelp={() => setShowHelp(true)}
                onKeys={() => setShowKeys(true)}
                onMenu={goMenu}
              />
            )}
            {isTouchUi && (
              <MobileFightTopBar
                paused={stateRef.current.paused}
                portrait={isPortrait}
                onPause={() => {
                  stateRef.current.paused = !stateRef.current.paused;
                  tick((n) => n + 1);
                }}
                onHelp={() => setShowHelp(true)}
                onKeys={() => setShowKeys(true)}
                onMenu={goMenu}
              />
            )}
            {isTouchUi && isPortrait && (
              <p className="pointer-events-none absolute bottom-1 left-0 right-0 text-center font-mono text-[9px] tracking-wide text-muted/70">
                ROTATE FOR FULL ARENA · 16:9 CABINET MODE
              </p>
            )}
          </div>
          {isTouchUi && (
            <MobileArcadePad on={(k, v) => setTouch(k, v)} landscape={!isPortrait} />
          )}
        </div>
      )}

      {showHelp && (
        <HelpModal
          hero={hero}
          keybinds={keybinds}
          onClose={() => setShowHelp(false)}
          onOpenKeys={() => {
            setShowHelp(false);
            setShowKeys(true);
          }}
        />
      )}
      {showKeys && (
        <KeybindModal
          keybinds={keybinds}
          onChange={applyKeybinds}
          onClose={() => setShowKeys(false)}
        />
      )}
    </div>
  );
}

function MenuBtn({
  children,
  onClick,
  primary,
}: {
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-lg px-4 py-3 text-center font-display tracking-wide transition ${
        primary
          ? "bg-primary text-bg shadow-lg shadow-primary/30 hover:brightness-110"
          : "border border-border bg-card/70 backdrop-blur-sm hover:border-primary/50"
      }`}
    >
      {children}
    </button>
  );
}

function MenuScreen({
  onArcade,
  onVersus,
  onRoster,
  onCampaigns,
  onToggleEdition,
  onHelp,
  anlUnlocked,
  onUnlockAnl,
  edition,
  campaign,
  heroCount,
  enemyCount,
}: {
  onArcade: () => void;
  onVersus: () => void;
  onRoster: () => void;
  onCampaigns: () => void;
  onToggleEdition: () => void;
  onHelp: () => void;
  anlUnlocked: boolean;
  onUnlockAnl: () => void;
  edition: GameEdition;
  campaign: CampaignDef;
  heroCount: number;
  enemyCount: number;
}) {
  const [creditTaps, setCreditTaps] = useState(0);
  const [flash, setFlash] = useState(false);

  const onCreditClick = () => {
    const n = creditTaps + 1;
    setCreditTaps(n);
    if (n >= 5 && !anlUnlocked) {
      onUnlockAnl();
      setFlash(true);
      window.setTimeout(() => setFlash(false), 2200);
    }
  };

  const isPublic = edition === "public";

  return (
    <div className="relative z-10 flex h-full w-full flex-col overflow-hidden bg-bg">
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-[center_30%]"
        style={{ backgroundImage: "url('/title-hero.jpg?v=playerCover1')" }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 50% 38%, transparent 0%, transparent 45%, rgba(5,8,15,0.35) 75%, rgba(5,8,15,0.75) 100%), linear-gradient(180deg, rgba(5,8,15,0.25) 0%, transparent 28%, transparent 58%, rgba(5,8,15,0.88) 100%)",
        }}
        aria-hidden
      />

      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="mx-auto flex w-full max-w-[22rem] flex-col items-center text-center sm:max-w-md">
          <div className="w-full rounded-2xl border border-white/10 bg-bg/70 px-5 py-6 shadow-[0_12px_48px_rgba(0,0,0,0.55)] backdrop-blur-md sm:px-7 sm:py-7">
            <p className="font-display text-[10px] tracking-[0.28em] text-primary sm:text-xs">
              Inspired by GreenFrogLabs
            </p>
            <h1 className="mt-3 w-full font-display text-[2.35rem] font-extrabold leading-none tracking-wide text-glow text-fg sm:text-6xl">
              QUANTUM
              <br className="sm:hidden" /> KOMBAT
            </h1>
            <p className="mt-3 font-display text-[10px] tracking-[0.2em] text-accent sm:text-xs">
              {isPublic ? "PUBLIC PILOT" : "CUSTOM / GITHUB"} · {campaign.name.toUpperCase()}
            </p>
            <p className="mt-3 w-full text-balance text-xs leading-relaxed text-muted sm:text-sm">
              {heroCount}
              {anlUnlocked ? "+1" : ""} champions · {enemyCount} active rivals
              <br className="hidden sm:block" />
              <span className="sm:hidden"> · </span>
              {isPublic
                ? "Slim 10×10 session · Quantum Frog assists"
                : "Focused campaigns · full corpus on demand"}
            </p>

            {(flash || anlUnlocked) && (
              <p
                className={`mt-3 font-display text-[11px] sm:text-sm ${
                  flash ? "animate-pulse text-accent" : "text-accent/80"
                }`}
              >
                {flash ? "SECRET UNLOCKED — ANL joins the roster" : "Secret operator ANL online"}
              </p>
            )}

            <div className="mt-6 flex w-full flex-col gap-2.5 sm:mt-7 sm:gap-3">
              <MenuBtn primary onClick={onArcade}>
                ARCADE · {enemyCount} FIGHTS
              </MenuBtn>
              <MenuBtn onClick={onVersus}>VERSUS</MenuBtn>
              <MenuBtn onClick={onRoster}>
                {isPublic ? "PILOT ROSTER" : "SESSION ROSTER"}
              </MenuBtn>
              {!isPublic && (
                <MenuBtn onClick={onCampaigns}>CAMPAIGNS</MenuBtn>
              )}
              <MenuBtn onClick={onHelp}>MOVES / HELP</MenuBtn>
              <button
                type="button"
                onClick={onToggleEdition}
                className="w-full rounded-lg border border-dashed border-primary/40 px-3 py-2 text-center font-display text-[11px] tracking-wide text-primary/90 hover:bg-primary/10"
              >
                {isPublic ? "OPEN CUSTOM MODE (GITHUB)" : "BACK TO PUBLIC PILOT"}
              </button>
            </div>

            <p className="mt-5 w-full text-[10px] leading-snug text-muted/90 sm:text-[11px]">
              Public release loads only 10 heroes + 10 enemies.
              <br />
              Custom mode unlocks campaigns & the full corpus.
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onCreditClick}
        className="font-anl-credit absolute bottom-3 right-3 z-20 border-0 bg-transparent p-1 opacity-90 hover:opacity-100"
        aria-label="ANL Productions"
      >
        ANL Productions
      </button>
    </div>
  );
}

function CampaignScreen({
  edition,
  campaignId,
  onSelect,
  onBack,
}: {
  edition: GameEdition;
  campaignId: string;
  onSelect: (id: string) => void;
  onBack: () => void;
}) {
  const list = edition === "public" ? [PILOT_CAMPAIGN] : ALL_CAMPAIGNS;
  return (
    <div className="relative z-10 flex h-full flex-col gap-3 overflow-hidden p-3 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl text-primary">CAMPAIGNS</h2>
          <p className="text-xs text-muted">Each pack is a focused ~10×10 session — not the full wall of 400.</p>
        </div>
        <button type="button" onClick={onBack} className="rounded-md border border-border px-3 py-1.5 text-sm">
          Back
        </button>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 overflow-y-auto sm:grid-cols-2">
        {list.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelect(c.id)}
            className={`panel-glass rounded-xl p-4 text-left transition hover:border-primary/50 ${
              campaignId === c.id ? "ring-2 ring-primary" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm text-fg">{c.name}</h3>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-display text-primary">
                {c.tier === "public" ? "PILOT" : "CUSTOM"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-accent">{c.tagline}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted">{c.description}</p>
            <p className="mt-3 font-mono text-[10px] text-muted">
              {(c.id === "full_custom" ? HEROES.length : c.heroIds.length)} heroes ·{" "}
              {(c.id === "full_custom" ? BOG_CLASSES.length : c.enemyIds.length)} rivals · 10-fight ladder
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

function HeroSelect({
  roster,
  anlUnlocked,
  selected,
  pending,
  onSelect,
  onConfirm,
  onConfirmHero,
  onBack,
}: {
  roster: FighterDef[];
  anlUnlocked: boolean;
  selected: number;
  pending: PendingMode;
  onSelect: (i: number) => void;
  onConfirm: () => void;
  onConfirmHero: (id: string) => void;
  onBack: () => void;
}) {
  const hero = roster[selected] ?? roster[0] ?? HEROES[0];
  const [heroFaction, setHeroFaction] = useState("all");
  const heroList =
    heroFaction === "all"
      ? roster.map((h, i) => ({ h, i }))
      : roster.map((h, i) => ({ h, i })).filter(({ h }) => {
          const f = HERO_FACTIONS.find((x) => x.id === heroFaction);
          return f ? f.match(h) : true;
        });
  return (
    <div className="relative z-10 flex h-full flex-col gap-2 overflow-hidden p-2 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl text-primary">SELECT FIGHTER</h2>
          <p className="text-xs text-muted">
            {pending === "arcade" ? "Arcade Ladder" : "Versus"} — {roster.length} champions{anlUnlocked ? " · secret online" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onBack} className="rounded-md border border-border px-3 py-1.5 text-sm">
            Back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-primary px-4 py-1.5 font-display text-sm text-bg"
          >
            CONFIRM
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setHeroFaction("all")}
          className={`rounded-full px-2 py-0.5 font-display text-[10px] ${
            heroFaction === "all" ? "bg-primary text-bg" : "bg-bg/40 text-muted ring-1 ring-border"
          }`}
        >
          All ({roster.length})
        </button>
        {HERO_FACTIONS.map((f) => {
          const n = roster.filter(f.match).length;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setHeroFaction(f.id)}
              className={`rounded-full px-2 py-0.5 font-display text-[10px] ${
                heroFaction === f.id ? "text-bg" : "bg-bg/40 text-muted ring-1 ring-border"
              }`}
              style={heroFaction === f.id ? { background: f.color } : undefined}
            >
              {f.label} ({n})
            </button>
          );
        })}
      </div>

      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[1fr_260px]">
        <div className="grid grid-cols-3 content-start gap-1 overflow-y-auto sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {heroList.map(({ h, i }) => (
            <div
              key={h.id}
              data-hero={h.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(i)}
              onDoubleClick={() => onConfirmHero(h.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect(i);
              }}
              className={`panel-glass flex cursor-pointer flex-col items-center rounded-md p-1 transition sm:p-1.5 ${
                selected === i ? "ring-2 ring-primary" : "hover:border-primary"
              } ${h.id === SECRET_HERO_ID ? "ring-1 ring-accent/40" : ""}`}
            >
              <FitPortrait
                src={`${h.sprites.idle}?v=${SPRITE_V}`}
                alt={h.name}
                className="h-24 w-full rounded-md bg-gradient-to-b from-slate-600/40 to-slate-900/80 sm:h-28"
              />
              <h3
                className="mt-0.5 line-clamp-2 text-center font-display text-[10px] leading-tight text-fg sm:text-[11px]"
                style={nameTextStyle(h.color)}
              >
                {h.name}
              </h3>
              <p className="line-clamp-1 text-center text-[7px] text-muted sm:text-[8px]">{h.secret ? "★ SECRET" : h.title}</p>
              {h.skinLabel && (
                <span className="mt-0.5 rounded bg-primary/15 px-1 py-0.5 text-[8px] text-primary">
                  {h.skinLabel}
                </span>
              )}
              <button
                type="button"
                className="mt-1 w-full rounded-md bg-primary/20 px-2 py-0.5 font-display text-[9px] text-primary ring-1 ring-primary/40 sm:text-[10px]"
                onClick={(e) => {
                  e.stopPropagation();
                  onConfirmHero(h.id);
                }}
              >
                PLAY
              </button>
            </div>
          ))}
        </div>

        <div className="panel-glass flex flex-col overflow-y-auto rounded-xl p-3 sm:p-4">
          <h3 className="font-display text-sm" style={nameTextStyle(hero.color)}>
            {hero.name}
          </h3>
          <p className="text-[10px] text-primary">{hero.title}</p>
          <FitPortrait
            src={`${hero.sprites.idle}?v=${SPRITE_V}`}
            alt=""
            className="mx-auto my-2 h-48 w-full rounded-lg bg-gradient-to-b from-slate-600/35 to-slate-900/70 sm:h-56"
          />
          <p className="text-xs text-muted">{hero.description}</p>
          <p className="mt-2 text-[10px] italic text-muted/80">{hero.personality}</p>
          <div className="mt-3 space-y-1">
            <p className="font-display text-[10px] tracking-wider text-primary">SPECIALS</p>
            {comboListForHero(hero)
              .slice(3, 9)
              .map((c) => (
                <div key={c.name} className="flex justify-between gap-2 text-[10px]">
                  <span style={nameTextStyle(hero.color)}>{c.name}</span>
                  <span className="font-mono text-muted">{c.keys}</span>
                </div>
              ))}
          </div>
          <button
            type="button"
            onClick={() => onConfirmHero(hero.id)}
            className="mt-4 rounded-md bg-primary py-2 font-display text-sm text-bg"
          >
            FIGHT AS {hero.hudName}
          </button>
        </div>
      </div>
    </div>
  );
}

function VersusSelect({
  enemies,
  selected,
  onSelect,
  onFight,
  onBack,
}: {
  enemies: EnemyClass[];
  selected: number;
  onSelect: (i: number) => void;
  onFight: (def: EnemyClass) => void;
  onBack: () => void;
}) {
  const list = enemies;
  const enemy = list[selected] ?? list[0];
  if (!enemy) {
    return (
      <div className="flex h-full items-center justify-center text-muted">
        No rivals in this session pack.
        <button type="button" className="ml-2 underline" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }
  const fac = factionForEnemy(enemy);
  return (
    <div className="relative z-10 flex h-full flex-col gap-2 overflow-hidden p-2 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl text-primary">SELECT OPPONENT</h2>
          <p className="text-[10px] text-muted">Active session pack · {list.length} rivals</p>
        </div>
        <button type="button" onClick={onBack} className="rounded-md border border-border px-3 py-1.5 text-sm">
          Back
        </button>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[1fr_260px]">
        <div className="grid grid-cols-2 content-start gap-2 overflow-y-auto sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {list.map((e, i) => (
            <button
              key={e.id}
              type="button"
              onClick={() => onSelect(i)}
              onDoubleClick={() => onFight(e)}
              className={`panel-glass flex flex-col items-center rounded-md p-2 ${
                selected === i ? "ring-2 ring-primary" : ""
              }`}
            >
              <FitPortrait
                src={`${e.sprite}?v=${SPRITE_V}`}
                alt={e.name}
                className="h-28 w-full rounded bg-gradient-to-b from-slate-600/35 to-slate-900/75 sm:h-32"
              />
              <span
                className="mt-1 line-clamp-2 text-center font-display text-[11px] leading-tight text-fg"
                style={nameTextStyle(e.color)}
              >
                {e.name}
              </span>
              <span className="text-[8px] text-muted">
                T{e.tier} · {tierLabel(e.tier)}
              </span>
            </button>
          ))}
        </div>
        <div className="panel-glass flex flex-col overflow-y-auto rounded-xl p-3">
          <h3 className="font-display text-sm" style={nameTextStyle(enemy.color)}>
            {enemy.name}
          </h3>
          <p className="text-[10px] text-primary">
            {enemy.title} · {fac.label} · T{enemy.tier} {tierLabel(enemy.tier)}
          </p>
          <FitPortrait
            src={`${enemy.sprite}?v=${SPRITE_V}`}
            alt=""
            className="mx-auto my-2 h-44 w-full rounded-lg bg-gradient-to-b from-slate-600/35 to-slate-900/70 sm:h-48"
          />
          <div className="rounded-md border border-accent/25 bg-accent/5 p-2">
            <p className="font-display text-[9px] tracking-[0.18em] text-accent">GAFFE FILE</p>
            <p className="mt-1 text-[12px] leading-snug text-fg/90">{enemy.bio}</p>
          </div>
          <div className="mt-2 rounded-md bg-primary/10 p-2">
            <p className="font-display text-[10px] text-primary">SIGNATURE MOVE</p>
            <p className="font-display text-sm" style={nameTextStyle(enemy.color)}>
              {enemy.specialName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onFight(enemy)}
            className="mt-3 rounded-md bg-primary py-2 font-display text-sm text-bg"
          >
            FIGHT
          </button>
        </div>
      </div>
    </div>
  );
}

function RosterScreen({
  enemies,
  edition,
  campaignName,
  selected,
  onSelect,
  onBack,
}: {
  enemies: EnemyClass[];
  edition: GameEdition;
  campaignName: string;
  selected: number;
  onSelect: (i: number) => void;
  onBack: () => void;
}) {
  const list = enemies;
  const enemy = list[selected] ?? list[0];
  return (
    <div className="relative z-10 flex h-full flex-col gap-2 overflow-hidden p-2 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg text-primary sm:text-xl">
            {edition === "public" ? "PILOT ROSTER" : "SESSION ROSTER"} · {list.length}
          </h2>
          <p className="text-[10px] text-muted">{campaignName} · active pack only (not the full 400)</p>
        </div>
        <button type="button" onClick={onBack} className="rounded-md border border-border px-3 py-1.5 text-sm">
          Back
        </button>
      </div>
      {!enemy ? (
        <p className="text-muted">Empty pack.</p>
      ) : (
        <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[1fr_280px]">
          <div className="grid grid-cols-2 content-start gap-2 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
            {list.map((e, i) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onSelect(i)}
                className={`panel-glass flex flex-col items-center rounded-md p-2 ${
                  selected === i ? "ring-2 ring-primary" : ""
                }`}
              >
                <FitPortrait
                  src={`${e.sprite}?v=${SPRITE_V}`}
                  alt={e.name}
                  className="h-28 w-full rounded bg-gradient-to-b from-slate-600/35 to-slate-900/75"
                />
                <span className="mt-1 line-clamp-2 text-center font-display text-[11px]" style={nameTextStyle(e.color)}>
                  {e.name}
                </span>
              </button>
            ))}
          </div>
          <div className="panel-glass overflow-y-auto rounded-xl p-3">
            <h3 className="font-display text-sm" style={nameTextStyle(enemy.color)}>
              {enemy.name}
            </h3>
            <p className="text-[10px] text-primary">{enemy.title}</p>
            <FitPortrait
              src={`${enemy.sprite}?v=${SPRITE_V}`}
              alt=""
              className="mx-auto my-2 h-48 w-full rounded-lg bg-gradient-to-b from-slate-600/35 to-slate-900/70"
            />
            <p className="text-xs leading-relaxed text-muted">{enemy.bio}</p>
            <p className="mt-2 font-display text-sm text-accent">{enemy.specialName}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function EndScreen({
  win,
  fatality,
  arcade,
  index,
  ladderLen,
  hero,
  enemyName,
  onContinue,
  onMenu,
}: {
  win: boolean;
  fatality: boolean;
  arcade: boolean;
  index: number;
  ladderLen: number;
  hero: FighterDef;
  enemyName: string;
  onContinue: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
      <div className={`font-display text-4xl sm:text-5xl ${win ? "text-primary text-glow" : "text-danger"}`}>
        {win ? (fatality ? "Q-FINISH" : "VICTORY") : "DEFEAT"}
      </div>
      <p className="max-w-md text-muted">
        {win
          ? `${hero.name} defeated ${enemyName}${arcade ? ` · Arcade ${index + 1}/${ladderLen}` : ""}`
          : `${enemyName} put ${hero.name} in the mud.`}
      </p>
      <div className="flex w-full max-w-xs flex-col gap-2">
        <MenuBtn primary onClick={onContinue}>
          {win ? (arcade ? "NEXT FIGHT" : "MENU") : arcade ? "RETRY" : "MENU"}
        </MenuBtn>
        <MenuBtn onClick={onMenu}>Title Screen</MenuBtn>
      </div>
    </div>
  );
}

/** Desktop: chrome only — no fake keyboard touch buttons. */
function DesktopFightChrome({
  keybinds,
  paused,
  onPause,
  onHelp,
  onKeys,
  onMenu,
}: {
  keybinds: KeybindMap;
  paused: boolean;
  onPause: () => void;
  onHelp: () => void;
  onKeys: () => void;
  onMenu: () => void;
}) {
  const btn =
    "select-none rounded-lg border border-border/60 bg-card/70 px-3 py-2 font-display text-xs text-fg active:bg-primary/30";
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3">
      <div className="pointer-events-auto flex justify-end gap-2">
        <button type="button" className={btn} onClick={onHelp}>
          ?
        </button>
        <button type="button" className={btn} onClick={onKeys}>
          KEYS
        </button>
        <button type="button" className={btn} onClick={onPause}>
          {paused ? "▶" : "❚❚"}
        </button>
        <button type="button" className={btn} onClick={onMenu}>
          ☰
        </button>
      </div>
      <div className="pointer-events-none mx-auto max-w-xl rounded-lg border border-border/40 bg-black/45 px-3 py-1.5 text-center font-mono text-[10px] text-muted sm:text-xs">
        {codeDisplay(keybinds.left)}/{codeDisplay(keybinds.right)} move · {codeDisplay(keybinds.up)} jump ·{" "}
        {codeDisplay(keybinds.down)} block · {codeDisplay(keybinds.light)}
        {codeDisplay(keybinds.heavy)}
        {codeDisplay(keybinds.kick)} punch/kick · {codeDisplay(keybinds.special)} special ·{" "}
        {codeDisplay(keybinds.assist)} assist
      </div>
    </div>
  );
}

function MobileFightTopBar({
  paused,
  portrait,
  onPause,
  onHelp,
  onKeys,
  onMenu,
}: {
  paused: boolean;
  portrait: boolean;
  onPause: () => void;
  onHelp: () => void;
  onKeys: () => void;
  onMenu: () => void;
}) {
  const chrome =
    "select-none rounded-full border border-primary/35 bg-black/65 px-2.5 py-1.5 font-display text-[10px] text-fg backdrop-blur-sm active:bg-primary/25 sm:text-[11px]";
  return (
    <div
      className={`pointer-events-none absolute z-20 flex gap-1.5 ${
        portrait
          ? "inset-x-0 top-0 justify-end p-2 pt-[max(0.4rem,env(safe-area-inset-top))]"
          : "right-2 top-2 flex-col items-end pt-[max(0.25rem,env(safe-area-inset-top))]"
      }`}
    >
      <div className={`pointer-events-auto flex gap-1.5 ${portrait ? "" : "flex-col"}`}>
        <button type="button" className={chrome} onClick={onHelp}>
          ?
        </button>
        <button type="button" className={chrome} onClick={onKeys}>
          KEYS
        </button>
        <button type="button" className={chrome} onClick={onPause}>
          {paused ? "▶" : "❚❚"}
        </button>
        <button type="button" className={chrome} onClick={onMenu}>
          ☰
        </button>
      </div>
    </div>
  );
}

/**
 * Arcade pad — separate from keyboard.
 * Portrait: docked under true 16:9 cabinet stage (thumbs at bottom).
 * Landscape: side rails left (D-pad) / right (faces) so the 16:9 arena stays FIT-centered.
 */
function MobileArcadePad({
  on,
  landscape,
}: {
  on: (k: keyof FightState["touch"], v: boolean) => void;
  landscape: boolean;
}) {
  const hold = (k: keyof FightState["touch"]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      on(k, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      on(k, false);
    },
    onPointerCancel: () => on(k, false),
  });
  const tap = (k: keyof FightState["touch"]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      on(k, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      on(k, false);
    },
    onPointerCancel: () => on(k, false),
  });

  const dpad = landscape
    ? "flex h-11 w-11 items-center justify-center rounded-xl border-2 border-cyan-400/55 bg-gradient-to-b from-slate-700/95 to-slate-950 text-sm font-bold text-cyan-100 shadow-md active:scale-95"
    : "flex h-14 w-14 items-center justify-center rounded-xl border-2 border-cyan-400/55 bg-gradient-to-b from-slate-700/95 to-slate-950 text-base font-bold text-cyan-100 shadow-md active:scale-95";
  const face = (color: string) =>
    landscape
      ? `flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 ${color} bg-gradient-to-b from-slate-700/95 to-slate-950 text-[8px] font-display font-bold leading-none text-white shadow-md active:scale-95`
      : `flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 ${color} bg-gradient-to-b from-slate-700/95 to-slate-950 text-[10px] font-display font-bold leading-none text-white shadow-md active:scale-95`;

  const dpadBlock = (
    <div className="grid grid-cols-3 gap-1 rounded-2xl border border-border/40 bg-black/55 p-1.5 backdrop-blur-sm">
      <div />
      <button type="button" className={dpad} aria-label="Jump" {...hold("up")}>
        ▲
      </button>
      <div />
      <button type="button" className={dpad} aria-label="Left" {...hold("left")}>
        ◀
      </button>
      <button type="button" className={dpad} aria-label="Block" {...hold("down")}>
        ▼
      </button>
      <button type="button" className={dpad} aria-label="Right" {...hold("right")}>
        ▶
      </button>
    </div>
  );

  const faceBlock = (
    <div className="rounded-2xl border border-border/40 bg-black/55 p-1.5 backdrop-blur-sm">
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" className={face("border-lime-400/60")} aria-label="Assist" {...tap("frog")}>
          ASSIST
        </button>
        <button type="button" className={face("border-violet-400/60")} aria-label="Special" {...tap("special")}>
          SP
        </button>
        <button type="button" className={face("border-amber-400/60")} aria-label="Wave" {...tap("disc")}>
          WAVE
        </button>
        <button type="button" className={face("border-sky-400/70")} aria-label="Light" {...tap("light")}>
          LP
        </button>
        <button type="button" className={face("border-rose-400/70")} aria-label="Heavy" {...tap("heavy")}>
          HP
        </button>
        <button type="button" className={face("border-orange-400/70")} aria-label="Kick" {...tap("kick")}>
          KICK
        </button>
      </div>
    </div>
  );

  if (landscape) {
    // Side rails — arena stays true 16:9 FIT in the center
    return (
      <div className="pointer-events-none absolute inset-0 z-20" style={{ touchAction: "none" }}>
        <div className="pointer-events-auto absolute bottom-3 left-2 flex flex-col justify-end pl-[max(0.25rem,env(safe-area-inset-left))]">
          {dpadBlock}
        </div>
        <div className="pointer-events-auto absolute bottom-3 right-2 flex flex-col justify-end pr-[max(0.25rem,env(safe-area-inset-right))]">
          {faceBlock}
        </div>
      </div>
    );
  }

  // Portrait cabinet: big pad under the letterboxed 16:9 stage
  return (
    <div
      className="pointer-events-auto z-20 shrink-0 border-t border-cyan-500/15 bg-gradient-to-t from-black via-[#070d16] to-[#0a1220] px-3 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      style={{ touchAction: "none" }}
    >
      <div className="mx-auto flex max-w-md items-end justify-between gap-3">
        {dpadBlock}
        {faceBlock}
      </div>
    </div>
  );
}

function HelpModal({
  hero,
  keybinds,
  onClose,
  onOpenKeys,
}: {
  hero: FighterDef;
  keybinds: KeybindMap;
  onClose: () => void;
  onOpenKeys: () => void;
}) {
  const list = [
    { name: "Move", keys: `${codeDisplay(keybinds.left)} / ${codeDisplay(keybinds.right)}` },
    { name: "Jump", keys: codeDisplay(keybinds.up) },
    { name: "Crouch / Block", keys: codeDisplay(keybinds.down) },
    { name: "Light Punch", keys: codeDisplay(keybinds.light) },
    { name: "Heavy Punch", keys: codeDisplay(keybinds.heavy) },
    { name: "Kick", keys: codeDisplay(keybinds.kick) },
    { name: "Special", keys: codeDisplay(keybinds.special) },
    { name: "Frog Assist", keys: codeDisplay(keybinds.assist) },
    { name: "Quick Wave", keys: codeDisplay(keybinds.wave) },
    { name: "Pause", keys: `${codeDisplay(keybinds.pause)} / Esc` },
  ];
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="panel-glass max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-lg text-primary">MOVES — {hero.hudName}</h3>
          <button type="button" onClick={onClose} className="rounded border border-border px-2 py-1 text-sm">
            Close
          </button>
        </div>
        <div className="mb-3 space-y-1">
          {list.map((c) => (
            <div key={c.name} className="flex justify-between gap-3 text-sm">
              <span style={nameTextStyle(hero.color)}>{c.name}</span>
              <span className="font-mono text-muted">{c.keys}</span>
            </div>
          ))}
        </div>
        <div className="mb-3 space-y-1 border-t border-border/60 pt-3">
          <div className="mb-1 text-xs font-display text-primary/80">HERO SPECIALS</div>
          {comboListForHero(hero).map((c) => (
            <div key={c.name + c.keys} className="flex justify-between gap-3 text-sm">
              <span style={nameTextStyle(hero.color)}>{c.name}</span>
              <span className="font-mono text-muted">{c.keys}</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenKeys}
          className="mb-3 w-full rounded-lg border border-primary/40 bg-primary/10 py-2 font-display text-sm text-primary"
        >
          EDIT KEYBOARD BINDS
        </button>
        <p className="text-xs text-muted">
          On phones, use the arcade pad (D-pad + LP/HP/KICK). Keyboard binds only apply to keyboards —
          remap anytime. Public pilot is a 10-fight climb with 10 champions. Custom mode unlocks campaigns & the full bog
          challengers.
        </p>
      </div>
    </div>
  );
}

function KeybindModal({
  keybinds,
  onChange,
  onClose,
}: {
  keybinds: KeybindMap;
  onChange: (m: KeybindMap) => void;
  onClose: () => void;
}) {
  const [listening, setListening] = useState<ActionId | null>(null);
  const [draft, setDraft] = useState<KeybindMap>({ ...keybinds });

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setListening(null);
        return;
      }
      // refuse modifier-only
      if (["ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight"].includes(e.code)) {
        return;
      }
      const next = { ...draft, [listening]: e.code };
      setDraft(next);
      onChange(next);
      setListening(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, draft, onChange]);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="panel-glass max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-lg text-primary">KEYBOARD BINDS</h3>
          <button type="button" onClick={onClose} className="rounded border border-border px-2 py-1 text-sm">
            Done
          </button>
        </div>
        <p className="mb-3 text-xs text-muted">
          Tap a row, then press a key. Arrow keys always work for movement. Mobile arcade pad is separate and
          unaffected.
        </p>
        <div className="space-y-1.5">
          {REBINDABLE_ACTIONS.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => setListening(action)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                listening === action
                  ? "border-primary bg-primary/20 text-primary"
                  : "border-border/70 bg-card/50 hover:border-primary/40"
              }`}
            >
              <span>{ACTION_LABELS[action]}</span>
              <span className="font-mono font-bold text-accent">
                {listening === action ? "PRESS KEY…" : codeDisplay(draft[action])}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mt-4 w-full rounded-lg border border-border py-2 text-sm text-muted hover:text-fg"
          onClick={() => {
            const next = resetKeybinds();
            setDraft(next);
            onChange(next);
            setListening(null);
          }}
        >
          Reset to defaults
        </button>
      </div>
    </div>
  );
}
