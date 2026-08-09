/**
 * Catchphrases for pilot pack + common heroes.
 * Spoken via Web Speech + shown as in-fight callouts.
 */

export type PhraseMoment = "intro" | "special" | "hit" | "win" | "lose" | "taunt" | "finish";

export interface PhraseBank {
  intro: string[];
  special: string[];
  hit: string[];
  win: string[];
  lose: string[];
  taunt: string[];
  finish: string[];
  /** Speech pitch 0.5–2, rate 0.7–1.4 */
  voice?: { pitch?: number; rate?: number };
}

const DEFAULT: PhraseBank = {
  intro: ["Let's dance.", "You're in my swamp now."],
  special: ["Eat this!", "Special delivery!"],
  hit: ["Too slow!", "Got you!"],
  win: ["That's how it's done.", "Next."],
  lose: ["Rematch. Now.", "I had you…"],
  taunt: ["Come on!", "Is that all?"],
  finish: ["It's over.", "Lights out."],
  voice: { pitch: 1, rate: 1 },
};

/** Pilot 10 heroes + secret + pilot 10 enemies — custom banks. */
export const PHRASES: Record<string, PhraseBank> = {
  kitt: {
    intro: ["Quantum online.", "Flux locked. Let's finish this."],
    special: ["Disc storm!", "Omega phase!"],
    hit: ["Precision.", "Read the timeline."],
    win: ["Omega clear.", "Frogs out. Good fight."],
    lose: ["Recalibrating…", "Not the timeline I wanted."],
    taunt: ["You're lagging.", "Blink and you're mud."],
    finish: ["OMEGA ANNIHILATION!", "Quantum. Collapse."],
    voice: { pitch: 0.85, rate: 1.05 },
  },
  massie: {
    intro: ["I vote no. I punch yes.", "Constitution in the chamber."],
    special: ["Mr. No!", "Nay storm!"],
    hit: ["That's a hard no.", "Filibuster this."],
    win: ["Motion carries. You're done.", "Principles win."],
    lose: ["I'll be back with a better bill.", "Recount."],
    taunt: ["Read the bill.", "Liberty's heavier than you."],
    finish: ["FINAL NAY!", "Gavel drop."],
    voice: { pitch: 0.75, rate: 0.95 },
  },
  kekius: {
    intro: ["To the moon, through you.", "Posting mid-combo."],
    special: ["Kekius fury!", "Starship upper!"],
    hit: ["Ratioed.", "Based hit."],
    win: ["Ship it.", "Free speech absolute."],
    lose: ["Bug. We'll patch live.", "Still shipping."],
    taunt: ["Touch grass? Touch this.", "Doges out."],
    finish: ["TO THE MOON!", "Maximus out."],
    voice: { pitch: 0.9, rate: 1.15 },
  },
  bigfoot: {
    intro: ["Big. Foot. Problem.", "Legend steps in."],
    special: ["Sasquatch slam!", "Timber!"],
    hit: ["Felt that?", "Heavy steps."],
    win: ["Trail ends here.", "Camera never lies."],
    lose: ["Back to the woods…", "Next full moon."],
    taunt: ["Try tracking me.", "Size wins."],
    finish: ["EXTINCT EVENT!", "Footprint forever."],
    voice: { pitch: 0.55, rate: 0.85 },
  },
  green_kahn: {
    intro: ["Frog dominion rises.", "The bog answers."],
    special: ["Lily launch!", "Ribbit wrath!"],
    hit: ["Croak.", "Swamp kisses."],
    win: ["Dominion held.", "Hop off my throne."],
    lose: ["Tide goes out…", "The pad will remember."],
    taunt: ["Kiss the frog.", "You're all tadpoles."],
    finish: ["BOG CROWN!", "Green forever."],
    voice: { pitch: 1.15, rate: 1.0 },
  },
  kittsung: {
    intro: ["Discipline. Flux. Silence.", "The student became the storm."],
    special: ["Chi disc!", "Stillness breaks!"],
    hit: ["Centered.", "Your form is open."],
    win: ["Lesson complete.", "Bow. Or don't."],
    lose: ["The path continues.", "Again."],
    taunt: ["Breathe.", "Empty cup."],
    finish: ["FINAL MEDITATION!", "Silence."],
    voice: { pitch: 0.8, rate: 0.9 },
  },
  freedom: {
    intro: ["Don't tread. Just fight.", "Liberty enters the arena."],
    special: ["Eagle strike!", "Stars and fists!"],
    hit: ["Free hit!", "Unalienable."],
    win: ["Land of the free — of you.", "Rights secured."],
    lose: ["Freedom's a marathon.", "We'll be back."],
    taunt: ["Live free.", "Tyrants flinch."],
    finish: ["LIBERTY BELL!", "Ring out."],
    voice: { pitch: 1.0, rate: 1.05 },
  },
  yo_kahn: {
    intro: ["Yo. Kahn. Time.", "Mic check — fight check."],
    special: ["Drop the beat-down!", "Yo upper!"],
    hit: ["Bars.", "That slapped."],
    win: ["Encore's cancelled.", "Yo out."],
    lose: ["Remix incoming.", "Studio session."],
    taunt: ["Spit hotter.", "Where's the energy?"],
    finish: ["MIC DROP!", "Silence the room."],
    voice: { pitch: 1.05, rate: 1.12 },
  },
  war_goose: {
    intro: ["Honk if you're ready.", "Air superiority online."],
    special: ["Dive bomb!", "Feather fury!"],
    hit: ["Honked.", "Wing clip."],
    win: ["Airspace clear.", "Migration complete."],
    lose: ["Forced landing…", "V formation next time."],
    taunt: ["Bread's overrated.", "Don't feed the enemy."],
    finish: ["FINAL HONK!", "Grounded."],
    voice: { pitch: 1.35, rate: 1.2 },
  },
  supremator: {
    intro: ["Peak performance.", "I am the ceiling."],
    special: ["Apex crush!", "Supreme protocol!"],
    hit: ["Dominant.", "Outclassed."],
    win: ["Supremacy held.", "Next challenger."],
    lose: ["Impossible… almost.", "Recalibrate the peak."],
    taunt: ["Look up.", "You're the undercard."],
    finish: ["SUPREME VERDICT!", "Absolute."],
    voice: { pitch: 0.7, rate: 0.92 },
  },
  anl: {
    intro: ["Adventure mode: on.", "ANL in the building."],
    special: ["Learn this!", "Production special!"],
    hit: ["Logged.", "Ship that hit."],
    win: ["Ship it.", "GreenFrog approved."],
    lose: ["Patch notes incoming.", "We'll iterate."],
    taunt: ["Build something better.", "Watch the trailer."],
    finish: ["FINAL ADVENTURE!", "Cut. Print."],
    voice: { pitch: 0.95, rate: 1.08 },
  },
  // Pilot enemies
  catturd: {
    intro: ["Howdy. Bad news.", "Bar fight rules."],
    special: ["Meme stampede!", "Cowboy combo!"],
    hit: ["Yeehaw.", "Mud in your eye."],
    win: ["Another stool cleared.", "Tweet that loss."],
    lose: ["Back to the ranch…", "Timeline's rough."],
    taunt: ["Post harder.", "Saddle up, softie."],
    finish: ["LAST CALL!", "Lights out, partner."],
    voice: { pitch: 0.65, rate: 0.88 },
  },
  loomer: {
    intro: ["I've got receipts.", "Camera's already rolling."],
    special: ["Expose!", "Ambush drop!"],
    hit: ["Caught.", "On record."],
    win: ["Story filed.", "You're the headline."],
    lose: ["This isn't over.", "I have more footage."],
    taunt: ["Smile for the lens.", "Any comment?"],
    finish: ["FINAL SCOOP!", "Published."],
    voice: { pitch: 1.2, rate: 1.18 },
  },
  candace: {
    intro: ["Let's be honest.", "Truth round."],
    special: ["Blacklisted!", "Candace crush!"],
    hit: ["Facts.", "Keep up."],
    win: ["Conversation over.", "Next topic."],
    lose: ["Interesting take…", "We'll revisit."],
    taunt: ["Say it with your chest.", "Courage missing?"],
    finish: ["MIC CLOSED!", "Honest ending."],
    voice: { pitch: 1.1, rate: 1.05 },
  },
  tucker: {
    intro: ["What is happening here?", "Primetime opens."],
    special: ["Monologue smash!", "Cable upper!"],
    hit: ["That's the story.", "Cut to me."],
    win: ["We'll be right back — without you.", "Sign off."],
    lose: ["Commercial break…", "Writers room."],
    taunt: ["It's simple, really.", "Why is that?"],
    finish: ["GOODNIGHT AMERICA!", "Fade to black."],
    voice: { pitch: 0.78, rate: 0.95 },
  },
  aoc: {
    intro: ["Tax the combo.", "Squads up."],
    special: ["Green New Beatdown!", "Tax the rich hit!"],
    hit: ["Owned.", "That's the point."],
    win: ["We did that.", "For the people."],
    lose: ["Organize and return.", "Long game."],
    taunt: ["Clap back incoming.", "Read the thread."],
    finish: ["CLASS WARRIOR!", "Redistributed."],
    voice: { pitch: 1.15, rate: 1.1 },
  },
  mtg: {
    intro: ["Fight like you mean it.", "No filter."],
    special: ["Firebrand!", "Gavel of fury!"],
    hit: ["Direct.", "No spin."],
    win: ["Session adjourned.", "You're muted."],
    lose: ["Motion to reconsider.", "Watch this space."],
    taunt: ["Bring it.", "Soft."],
    finish: ["FLOOR IS YOURS — NOT!", "Gaveled."],
    voice: { pitch: 1.05, rate: 1.12 },
  },
  pelosi: {
    intro: ["We have the votes.", "Order in the arena."],
    special: ["Gavel slam!", "Ice cream upper!"],
    hit: ["Noted.", "Cloture."],
    win: ["The chair recognizes… victory.", "Adjourned."],
    lose: ["We'll reconvene.", "Whips are calling."],
    taunt: ["Are you serious?", "Please."],
    finish: ["WITH THAT, I GAVEL!", "Session closed."],
    voice: { pitch: 1.0, rate: 0.92 },
  },
  fauci: {
    intro: ["Follow the science… of pain.", "Trust this special."],
    special: ["Gain of function!", "Lab leak upper!"],
    hit: ["Peer reviewed.", "Boosted."],
    win: ["Science settled.", "Mask optional — for me."],
    lose: ["Data pending…", "More trials."],
    taunt: ["I am the science.", "Six feet back."],
    finish: ["FINAL BOOSTER!", "Study closed."],
    voice: { pitch: 0.82, rate: 0.9 },
  },
  schwab: {
    intro: ["You will own nothing… and like this loss.", "Great reset: round one."],
    special: ["Stakeholder smash!", "Davos dive!"],
    hit: ["Compliant.", "Aligned."],
    win: ["Reset complete.", "Agenda advanced."],
    lose: ["Recalibrate stakeholders…", "Next summit."],
    taunt: ["By 2030…", "You will own nothing."],
    finish: ["GREAT RESET!", "Owned."],
    voice: { pitch: 0.7, rate: 0.88 },
  },
  zuck: {
    intro: ["Move fast. Hit things.", "Meta opens."],
    special: ["Algorithm crush!", "VR uppercut!"],
    hit: ["Engaged.", "Notified."],
    win: ["Account suspended.", "See you in the feed."],
    lose: ["We're learning… publicly.", "Beta."],
    taunt: ["It's just a platform.", "Robot smile."],
    finish: ["CONNECTION LOST!", "Logged out."],
    voice: { pitch: 0.88, rate: 0.98 },
  },
};

export function getBank(id: string): PhraseBank {
  return PHRASES[id] ?? DEFAULT;
}

export function pickPhrase(id: string, moment: PhraseMoment): string {
  const bank = getBank(id);
  const list = bank[moment] ?? DEFAULT[moment];
  return list[Math.floor(Math.random() * list.length)] ?? list[0] ?? "…";
}

export function voiceFor(id: string): { pitch: number; rate: number } {
  const v = getBank(id).voice ?? {};
  return { pitch: v.pitch ?? 1, rate: v.rate ?? 1 };
}
