import { useEffect, useRef, useState, useCallback, type CSSProperties } from "react";
import {
  HEROES,
  BOG_CLASSES,
  FINAL_BOSS,
  ARCADE_LADDER,
  getHero,
  comboListForHero,
  visibleHeroes,
  ANL_UNLOCK_KEY,
  SECRET_HERO_ID,
  type FighterDef,
  type EnemyClass,
} from "@/game/data";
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
  type FightState,
  type GameMode,
} from "@/game/engine";

const SPRITE_V = "bogPolish10v1";
type Screen = GameMode;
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
  const [anlUnlocked, setAnlUnlocked] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    setAnlUnlocked(readAnlUnlocked());
  }, []);

  const roster = visibleHeroes(anlUnlocked);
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
    (async () => {
      const state = stateRef.current;
      await preloadAssets(state);
      // Preload arcade ladder first; rest lazy
      await Promise.all(
        ARCADE_LADDER.map(async (e) => {
          try {
            const img = new Image();
            img.crossOrigin = "anonymous";
            await new Promise<void>((res, rej) => {
              img.onload = () => res();
              img.onerror = () => rej();
              img.src = `${e.sprite}?v=${SPRITE_V}`;
            });
            state.images.set(e.sprite, img);
          } catch {
            /* optional */
          }
        }),
      );
      if (alive) setReady(true);
    })();

    const loop = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      if (st.mode === "fight") {
        update(st, dt);
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext("2d");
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
        tick((n) => n + 1);
      }
      requestAnimationFrame(loop);
    };
    const raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (stateRef.current.mode !== "fight") return;
      onKeyDown(stateRef.current, e.code, e.key);
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (stateRef.current.mode !== "fight") return;
      onKeyUp(stateRef.current, e.code, e.key);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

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
    setHero(stateRef.current, id);
    if (pending === "arcade") {
      startArcade(stateRef.current, ARCADE_LADDER, id);
      stateRef.current.mode = "fight";
      setScreen("fight");
    } else if (pending === "versus") {
      stateRef.current.mode = "versus_select";
      setSelected(0);
      setScreen("versus_select");
    }
  };

  const startVs = (def: EnemyClass) => {
    startVersus(stateRef.current, def, stateRef.current.heroId);
    stateRef.current.mode = "fight";
    setScreen("fight");
  };

  const onVictoryContinue = () => {
    if (stateRef.current.arcadeMode) {
      const next = stateRef.current.arcadeIndex + 1;
      if (next >= ARCADE_LADDER.length) {
        stateRef.current.mode = "arcade_win";
        setScreen("arcade_win");
      } else {
        advanceArcade(stateRef.current, ARCADE_LADDER);
        stateRef.current.mode = "fight";
        setScreen("fight");
      }
    } else {
      goMenu();
    }
  };

  const onDefeatContinue = () => {
    if (stateRef.current.arcadeMode) {
      retryArcadeFight(stateRef.current, ARCADE_LADDER);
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
          onUnlockAnl={unlockAnl}
          onArcade={() => {
            setPending("arcade");
            setSelected(0);
            stateRef.current.mode = "hero_select";
            setScreen("hero_select");
          }}
          onVersus={() => {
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
          onHelp={() => setShowHelp(true)}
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
        <RosterScreen selected={selected} onSelect={setSelected} onBack={goMenu} />
      )}

      {screen === "victory" && (
        <EndScreen
          win
          fatality={stateRef.current.fatalityDone}
          arcade={stateRef.current.arcadeMode}
          index={stateRef.current.arcadeIndex}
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
            {getHero(stateRef.current.heroId).name} conquered the arcade ladder. Versus still holds{" "}
            {BOG_CLASSES.length} bog challengers — pick a rival and keep fighting.
          </p>
          <MenuBtn primary onClick={goMenu}>
            Title Screen
          </MenuBtn>
        </div>
      )}

      {showCanvas && (
        <>
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            className="mx-auto max-h-[min(72dvh,720px)] w-full max-w-6xl touch-none object-contain"
          />
          <TouchPad
            on={(k, v) => setTouch(k, v)}
            paused={stateRef.current.paused}
            onPause={() => {
              stateRef.current.paused = !stateRef.current.paused;
              tick((n) => n + 1);
            }}
            onHelp={() => setShowHelp(true)}
            onMenu={goMenu}
          />
        </>
      )}

      {showHelp && <HelpModal hero={hero} onClose={() => setShowHelp(false)} />}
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
  onHelp,
  anlUnlocked,
  onUnlockAnl,
}: {
  onArcade: () => void;
  onVersus: () => void;
  onRoster: () => void;
  onHelp: () => void;
  anlUnlocked: boolean;
  onUnlockAnl: () => void;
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

  return (
    <div className="relative z-10 flex h-full w-full flex-col overflow-hidden bg-bg">
      {/* Cover art — high visibility */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-[center_30%]"
        style={{
          backgroundImage: "url('/title-hero.jpg?v=playerCover1')",
        }}
        aria-hidden
      />
      {/* Soft edge vignette only — keep center art bright */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 50% 38%, transparent 0%, transparent 45%, rgba(5,8,15,0.35) 75%, rgba(5,8,15,0.75) 100%), linear-gradient(180deg, rgba(5,8,15,0.25) 0%, transparent 28%, transparent 58%, rgba(5,8,15,0.88) 100%)",
        }}
        aria-hidden
      />

      {/* Centered stack with glass panel for readable menus */}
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
            <p className="mt-4 w-full text-balance text-xs leading-relaxed text-muted sm:text-sm">
              {HEROES.filter((h) => !h.secret).length}
              {anlUnlocked ? "+1" : ""} champions · Q-finishers · motion inputs
              <br className="hidden sm:block" />
              <span className="sm:hidden"> · </span>
              {BOG_CLASSES.length} bog challengers · Quantum Frog assists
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
                ARCADE LADDER
              </MenuBtn>
              <MenuBtn onClick={onVersus}>VERSUS</MenuBtn>
              <MenuBtn onClick={onRoster}>BOG ROSTER</MenuBtn>
              <MenuBtn onClick={onHelp}>MOVES / HELP</MenuBtn>
            </div>

            <p className="mt-5 w-full text-[10px] leading-snug text-muted/90 sm:text-[11px]">
              Move WASD / Arrows · Punch J · Heavy K · Kick L
              <br />
              Special I · Assist U · Block ↓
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
              <div className="flex h-24 w-full items-end justify-center rounded-md bg-gradient-to-b from-slate-600/40 to-slate-900/80 sm:h-28">
                <img
                  src={`${h.sprites.idle}?v=${SPRITE_V}`}
                  alt={h.name}
                  className="h-full w-full object-contain object-bottom"
                  crossOrigin="anonymous"
                />
              </div>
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
          <img
            src={`${hero.sprites.idle}?v=${SPRITE_V}`}
            alt=""
            className="mx-auto my-2 h-48 w-full rounded-lg bg-gradient-to-b from-slate-600/35 to-slate-900/70 object-contain object-bottom sm:h-56"
            crossOrigin="anonymous"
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
  selected,
  onSelect,
  onFight,
  onBack,
}: {
  selected: number;
  onSelect: (i: number) => void;
  onFight: (def: EnemyClass) => void;
  onBack: () => void;
}) {
  const [q, setQ] = useState("");
  const [faction, setFaction] = useState("all");
  const list = [...BOG_CLASSES, FINAL_BOSS];
  const filtered = list
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => {
      if (faction !== "all") {
        const f = BOG_FACTIONS.find((x) => x.id === faction);
        if (f && !f.titles.includes(e.title) && e.id !== "omega_grift_lord") return false;
      }
      if (!q.trim()) return true;
      const qq = q.toLowerCase();
      return `${e.name} ${e.title} ${e.specialName} ${e.bio}`.toLowerCase().includes(qq);
    });
  const enemy = list[selected] ?? list[0];
  const fac = factionForEnemy(enemy);
  return (
    <div className="relative z-10 flex h-full flex-col gap-2 overflow-hidden p-2 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl text-primary">SELECT OPPONENT</h2>
        <div className="flex flex-1 items-center justify-end gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${list.length}…`}
            className="w-36 rounded-md border border-border bg-bg/60 px-2 py-1 text-xs sm:w-48"
          />
          <button type="button" onClick={onBack} className="rounded-md border border-border px-3 py-1.5 text-sm">
            Back
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setFaction("all")}
          className={`rounded-full px-2 py-0.5 font-display text-[10px] ${
            faction === "all" ? "bg-primary text-bg" : "bg-bg/40 text-muted ring-1 ring-border"
          }`}
        >
          All ({list.length})
        </button>
        {BOG_FACTIONS.map((f) => {
          const n = list.filter((e) => f.titles.includes(e.title)).length;
          if (!n) return null;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFaction(f.id)}
              className={`rounded-full px-2 py-0.5 font-display text-[10px] ${
                faction === f.id ? "text-bg" : "bg-bg/40 text-muted ring-1 ring-border"
              }`}
              style={faction === f.id ? { background: f.color } : undefined}
            >
              {f.label} ({n})
            </button>
          );
        })}
      </div>
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[1fr_260px]">
        <div className="grid grid-cols-4 content-start gap-1 overflow-y-auto sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8">
          {filtered.map(({ e, i }) => (
            <button
              key={e.id}
              type="button"
              onClick={() => onSelect(i)}
              onDoubleClick={() => onFight(e)}
              className={`panel-glass flex flex-col items-center rounded-md p-1 ${
                selected === i ? "ring-2 ring-primary" : ""
              }`}
            >
              <div className="flex h-20 w-full items-end justify-center rounded bg-gradient-to-b from-slate-600/35 to-slate-900/75 sm:h-24">
                <img
                  src={`${e.sprite}?v=${SPRITE_V}`}
                  alt={e.name}
                  className="h-full w-full object-contain object-bottom"
                  loading="lazy"
                  crossOrigin="anonymous"
                />
              </div>
              <span
                className="mt-0.5 line-clamp-2 text-center font-display text-[10px] leading-tight text-fg"
                style={nameTextStyle(e.color)}
              >
                {e.name}
              </span>
              <span className="text-[7px] text-muted">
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
          <img
            src={`${enemy.sprite}?v=${SPRITE_V}`}
            alt=""
            className="mx-auto my-2 h-44 w-full rounded-lg bg-gradient-to-b from-slate-600/35 to-slate-900/70 object-contain object-bottom sm:h-48"
            crossOrigin="anonymous"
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
            <p className="mt-1 text-[10px] text-muted">
              Light · Heavy · Kick · Super · Aggro {Math.round(enemy.aggression * 100)}%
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
  selected,
  onSelect,
  onBack,
}: {
  selected: number;
  onSelect: (i: number) => void;
  onBack: () => void;
}) {
  const [q, setQ] = useState("");
  const [faction, setFaction] = useState("all");
  const list = [...BOG_CLASSES, FINAL_BOSS];
  const filtered = list
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => {
      if (faction !== "all") {
        const f = BOG_FACTIONS.find((x) => x.id === faction);
        if (f && !f.titles.includes(e.title) && e.id !== "omega_grift_lord") return false;
      }
      if (!q.trim()) return true;
      const qq = q.toLowerCase();
      return `${e.name} ${e.title} ${e.specialName} ${e.bio}`.toLowerCase().includes(qq);
    });
  const enemy = list[selected] ?? list[0];
  const fac = factionForEnemy(enemy);
  return (
    <div className="relative z-10 flex h-full flex-col gap-2 overflow-hidden p-2 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg text-primary sm:text-xl">
          BOG ROSTER — {BOG_CLASSES.length} CHALLENGERS · 10 FACTIONS
        </h2>
        <div className="flex flex-1 items-center justify-end gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search or pick a faction…"
            className="w-36 rounded-md border border-border bg-bg/60 px-2 py-1 text-xs sm:w-48"
          />
          <button type="button" onClick={onBack} className="rounded-md border border-border px-3 py-1.5 text-sm">
            Back
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setFaction("all")}
          className={`rounded-full px-2 py-0.5 font-display text-[10px] ${
            faction === "all" ? "bg-primary text-bg" : "bg-bg/40 text-muted ring-1 ring-border"
          }`}
        >
          All ({list.length})
        </button>
        {BOG_FACTIONS.map((f) => {
          const n = list.filter((e) => f.titles.includes(e.title)).length;
          if (!n) return null;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFaction(f.id)}
              className={`rounded-full px-2 py-0.5 font-display text-[10px] ${
                faction === f.id ? "text-bg" : "bg-bg/40 text-muted ring-1 ring-border"
              }`}
              style={faction === f.id ? { background: f.color } : undefined}
            >
              {f.label} ({n})
            </button>
          );
        })}
      </div>
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[1fr_280px]">
        <div className="grid grid-cols-4 content-start gap-1 overflow-y-auto sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8">
          {filtered.map(({ e, i }) => (
            <button
              key={e.id}
              type="button"
              onClick={() => onSelect(i)}
              className={`panel-glass flex flex-col items-center rounded-md p-1 ${
                selected === i ? "ring-2 ring-primary" : ""
              }`}
            >
              <div className="flex h-20 w-full items-end justify-center rounded bg-gradient-to-b from-slate-600/35 to-slate-900/75 sm:h-24">
                <img
                  src={`${e.sprite}?v=${SPRITE_V}`}
                  alt={e.name}
                  className="h-full w-full object-contain object-bottom"
                  loading="lazy"
                  crossOrigin="anonymous"
                />
              </div>
              <span
                className="mt-0.5 line-clamp-2 text-center font-display text-[10px] leading-tight text-fg"
                style={nameTextStyle(e.color)}
              >
                {e.name}
              </span>
              <span className="text-[7px] text-muted">T{e.tier}</span>
            </button>
          ))}
        </div>
        <div className="panel-glass overflow-y-auto rounded-xl p-3">
          <h3 className="font-display text-base" style={nameTextStyle(enemy.color)}>
            {enemy.name}
          </h3>
          <p className="text-[10px] text-primary">
            {enemy.title} · {fac.label} · Tier {enemy.tier} ({tierLabel(enemy.tier)})
          </p>
          <img
            src={`${enemy.sprite}?v=${SPRITE_V}`}
            alt=""
            className="mx-auto my-2 h-48 w-full rounded-lg bg-gradient-to-b from-slate-600/35 to-slate-900/70 object-contain object-bottom"
            crossOrigin="anonymous"
          />
          <div className="rounded-md border border-accent/25 bg-accent/5 p-2">
            <p className="font-display text-[9px] tracking-[0.18em] text-accent">GAFFE FILE</p>
            <p className="mt-1 text-[12px] leading-snug text-fg/90">{enemy.bio}</p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1 text-[10px]">
            <div>HP {enemy.maxHp}</div>
            <div>SPD {enemy.speed}</div>
            <div>DMG ×{enemy.damage}</div>
            <div>DEF ×{enemy.defense}</div>
          </div>
          <div className="mt-2 rounded-md bg-primary/10 p-2">
            <p className="font-display text-[10px] text-primary">SIGNATURE MOVE</p>
            <p className="font-display text-sm" style={nameTextStyle(enemy.color)}>
              {enemy.specialName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function EndScreen({
  win,
  fatality,
  arcade,
  index,
  hero,
  enemyName,
  onContinue,
  onMenu,
}: {
  win: boolean;
  fatality: boolean;
  arcade: boolean;
  index: number;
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
          ? `${hero.name} defeated ${enemyName}${arcade ? ` · Arcade ${index + 1}/${ARCADE_LADDER.length}` : ""}`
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

function TouchPad({
  on,
  paused,
  onPause,
  onHelp,
  onMenu,
}: {
  on: (k: keyof FightState["touch"], v: boolean) => void;
  paused: boolean;
  onPause: () => void;
  onHelp: () => void;
  onMenu: () => void;
}) {
  const press = (k: keyof FightState["touch"]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      on(k, true);
    },
    onPointerUp: () => on(k, false),
    onPointerCancel: () => on(k, false),
    onPointerLeave: () => on(k, false),
  });
  const btn =
    "select-none rounded-lg border border-border/60 bg-card/70 px-3 py-2 font-display text-xs text-fg active:bg-primary/30 sm:px-4 sm:py-3 sm:text-sm";
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2 sm:p-3">
      <div className="pointer-events-auto flex justify-end gap-2">
        <button type="button" className={btn} onClick={onHelp}>
          ?
        </button>
        <button type="button" className={btn} onClick={onPause}>
          {paused ? "▶" : "❚❚"}
        </button>
        <button type="button" className={btn} onClick={onMenu}>
          ☰
        </button>
      </div>
      <div className="pointer-events-auto flex items-end justify-between gap-2">
        <div className="grid grid-cols-3 gap-1">
          <div />
          <button type="button" className={btn} {...press("up")}>
            ↑
          </button>
          <div />
          <button type="button" className={btn} {...press("left")}>
            ←
          </button>
          <button type="button" className={btn} {...press("down")}>
            ↓
          </button>
          <button type="button" className={btn} {...press("right")}>
            →
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button type="button" className={btn} {...press("frog")}>
            U
          </button>
          <button type="button" className={btn} {...press("special")}>
            I
          </button>
          <button type="button" className={btn} {...press("disc")}>
            ●
          </button>
          <button type="button" className={btn} {...press("light")}>
            J
          </button>
          <button type="button" className={btn} {...press("heavy")}>
            K
          </button>
          <button type="button" className={btn} {...press("kick")}>
            L
          </button>
        </div>
      </div>
    </div>
  );
}

function HelpModal({ hero, onClose }: { hero: FighterDef; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="panel-glass max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-lg text-primary">MOVES — {hero.hudName}</h3>
          <button type="button" onClick={onClose} className="rounded border border-border px-2 py-1 text-sm">
            Close
          </button>
        </div>
        <div className="space-y-1">
          {comboListForHero(hero).map((c) => (
            <div key={c.name + c.keys} className="flex justify-between gap-3 text-sm">
              <span style={nameTextStyle(hero.color)}>{c.name}</span>
              <span className="font-mono text-muted">{c.keys}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">
          Arcade is a curated 20-fight climb. Versus unlocks all {BOG_CLASSES.length} bog
          challengers. Search the roster. Finish them.
        </p>
      </div>
    </div>
  );
}
