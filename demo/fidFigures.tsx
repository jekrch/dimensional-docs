import { useMemo } from "react";
import { useDocState } from "../src/index";

/*
 * Figures for the free indirect discourse example. Lines marked as the
 * novel's own are quoted from the Project Gutenberg texts (Gutenberg's "--"
 * set as a dash); the other ways of telling each thought are rewrites, and the
 * figure says so.
 */

// ---------------------------------------------------------------------------
// fid-modes: one thought told four ways.

type Owner = "n" | "c";
type Kind = "frame" | "person" | "tense" | "deixis" | "voice";
type Seg = { text: string; kind?: Kind; owner?: Owner };

const KIND_NAMES: Record<Kind, string> = {
  frame: "reporting clause",
  person: "person",
  tense: "tense",
  deixis: "here and now",
  voice: "own words",
};
const KIND_ORDER: Kind[] = ["frame", "person", "tense", "deixis", "voice"];

/** `[tense.n|were]` marks a span: its kind, and whose it is (n narrator, c character). */
function parseMarked(src: string): Seg[] {
  const out: Seg[] = [];
  const re = /\[(\w+)\.([nc])\|([^\]]+)\]/g;
  let at = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > at) out.push({ text: src.slice(at, m.index) });
    out.push({ text: m[3], kind: m[1] as Kind, owner: m[2] as Owner });
    at = m.index + m[0].length;
  }
  if (at < src.length) out.push({ text: src.slice(at) });
  return out;
}

type ModeId = "narrated" | "indirect" | "free" | "direct";
const MODES: { id: ModeId; name: string; gloss: string }[] = [
  { id: "narrated", name: "Narrated", gloss: "Psycho-narration: the narrator sums the thought up in the narrator's own words." },
  { id: "indirect", name: "Indirect", gloss: "Indirect thought: a reporting clause, the narrator's grammar, and mostly the narrator's words for what the character thinks." },
  { id: "free", name: "Free indirect", gloss: "Free indirect: no reporting clause. The narrator's person and tense, and the character's words, questions, exclamations and here and now." },
  { id: "direct", name: "Direct", gloss: "Quoted thought: the character's person, tense and words, framed by the narrator's reporting clause." },
];

const THOUGHTS: { id: string; who: string; source: string; lines: Record<ModeId, string> }[] = [
  {
    id: "anne",
    who: "Anne Elliot",
    source: "Persuasion, chapter 7",
    lines: {
      narrated: "[person.n|She] [frame.n|wondered] what Wentworth [tense.n|felt] for [person.n|her] now.",
      indirect: "[person.n|She] [frame.n|asked herself] how his sentiments [tense.n|were] to be read [deixis.n|at that moment].",
      free: "[deixis.c|Now], [voice.c|how] [tense.n|were] his sentiments to be read[voice.c|?]",
      direct: "[person.n|She] [frame.n|asked herself], “[deixis.c|Now], [voice.c|how] [tense.c|are] his sentiments to be read[voice.c|?]”",
    },
  },
  {
    id: "emma",
    who: "Emma Woodhouse",
    source: "Emma, volume I, chapter 16",
    lines: {
      narrated: "[person.n|She] [frame.n|dwelt on] the distance in rank between [person.n|her] family and his.",
      indirect: "[person.n|She] [frame.n|thought] that he must know that [person.n|the Woodhouses] [tense.n|had been] settled at Hartfield for generations, and that the Eltons [tense.n|were] of no consequence.",
      free: "He must know that [person.n|the Woodhouses] [tense.n|had been] settled for several generations at Hartfield, [voice.c|the younger branch of a very ancient family]—and that the Eltons [tense.n|were] [voice.c|nobody].",
      direct: "“He must know that [person.c|we Woodhouses] [tense.c|have been] settled for several generations at Hartfield, [voice.c|the younger branch of a very ancient family]—and that the Eltons [tense.c|are] [voice.c|nobody],” [person.n|she] [frame.n|thought].",
    },
  },
  {
    id: "bea",
    who: "Bea Sorenson",
    source: "Main Street, chapter 4",
    lines: {
      narrated: "[person.n|She] [frame.n|looked forward to] seeing a great many films.",
      indirect: "[person.n|She] [frame.n|thought] that [deixis.n|in town] [person.n|she] [tense.n|would be able to] go to the pictures any evening, since the theater [tense.n|was] three minutes' walk away.",
      free: "But [deixis.c|here] [person.n|she] [tense.n|could] put on [person.n|her] hat any evening, and in three minutes' walk [voice.c|be to the movies], and see [voice.c|lovely fellows in dress-suits and Bill Hart and everything][voice.c|!]",
      direct: "“But [deixis.c|here] [person.c|I] [tense.c|can] put on [person.c|my] hat any evening, and in three minutes' walk [voice.c|be to the movies][voice.c|!]” [person.n|she] [frame.n|thought].",
    },
  },
];

function Choice<T extends string>(props: { label: string; value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="lk-tabs" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.id} type="button" className="bloom-btn is-quiet" aria-pressed={o.id === props.value} onClick={() => props.onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

function FidModes() {
  const [state, setState] = useDocState<{ thought: string; mode: ModeId }>("fid.modes", { thought: "anne", mode: "free" });
  const t = THOUGHTS.find((x) => x.id === state.thought) ?? THOUGHTS[0];
  const mode = MODES.find((m) => m.id === state.mode) ?? MODES[2];
  const segs = useMemo(() => parseMarked(t.lines[mode.id]), [t, mode]);

  const owners = (o: Owner) => KIND_ORDER.filter((k) => segs.some((s) => s.kind === k && s.owner === o)).map((k) => KIND_NAMES[k]);
  const fromNarrator = owners("n");
  const fromCharacter = owners("c");

  return (
    <div className="lk fid">
      <Choice label="Whose thought" value={t.id} options={THOUGHTS.map((x) => ({ id: x.id, name: x.who }))} onChange={(id) => setState({ ...state, thought: id })} />
      <Choice label="Way of telling" value={mode.id} options={MODES} onChange={(id) => setState({ ...state, mode: id })} />
      <p className="fid-line" aria-live="polite">
        {segs.map((s, i) =>
          s.kind ? (
            <mark key={i} className="fid-mark" data-owner={s.owner} title={`${KIND_NAMES[s.kind]}, ${s.owner === "n" ? "narrator's" : `${t.who.split(" ")[0]}'s`}`}>
              {s.text}
            </mark>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </p>
      <p className="fid-source">{mode.id === "free" ? `${t.source}, the novel's own sentence` : `Rewritten from ${t.source}`}</p>
      <div className="fid-owners">
        <p>
          <span className="fid-key" data-owner="n" aria-hidden="true" />
          <span className="lk-infer-tag">Narrator</span>
          <span>{fromNarrator.length ? fromNarrator.join(" · ") : "nothing marked"}</span>
        </p>
        <p>
          <span className="fid-key" data-owner="c" aria-hidden="true" />
          <span className="lk-infer-tag">{t.who.split(" ")[0]}</span>
          <span>{fromCharacter.length ? fromCharacter.join(" · ") : "nothing: the words are all the narrator's"}</span>
        </p>
      </div>
      <p className="gist-stats">{mode.gloss}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// fid-whose: seven sentences from Emma, volume I, chapter 16.

type Voice = "narrator" | "emma" | "both";
const VOICES: { id: Voice; name: string }[] = [
  { id: "narrator", name: "Narrator" },
  { id: "emma", name: "Emma" },
  { id: "both", name: "Both" },
];

const WHOSE: { text: string; read: Voice; cues: string }[] = [
  {
    text: "The hair was curled, and the maid sent away, and Emma sat down to think and be miserable.",
    read: "narrator",
    cues: "A plain past-tense report of what she did, with her name used from outside. The list that ends by booking misery like an appointment is the narrator's joke at her expense.",
  },
  {
    text: "It was a wretched business indeed!",
    read: "emma",
    cues: "An exclamation, and “indeed”, the word of someone agreeing with herself. The narrator, who finds the evening funny, wouldn't put it so.",
  },
  {
    text: "“If I had not persuaded Harriet into liking the man, I could have borne any thing.”",
    read: "emma",
    cues: "Quotation marks and the first person: quoted thought, the one sentence here that is hers by its grammar.",
  },
  {
    text: "She looked back as well as she could; but it was all confusion.",
    read: "both",
    cues: "“She looked back” reports from outside; “it was all confusion” is how the evening feels to her. The voice turns at the semicolon.",
  },
  {
    text: "Who could have seen through such thick-headed nonsense?",
    read: "emma",
    cues: "A rhetorical question in her temper. “Thick-headed nonsense” is her verdict on Elton's charade, and an excuse for having been taken in by it.",
  },
  {
    text: "He must know that the Woodhouses had been settled for several generations at Hartfield, the younger branch of a very ancient family—and that the Eltons were nobody.",
    read: "both",
    cues: "The pride and the “nobody” are Emma's. But the paragraph before has her blaming Elton for “understanding the gradations of rank below him”, and the narrator lets her do the same in the next breath.",
  },
  {
    text: "Contrary to the usual course of things, Mr. Elton's wanting to pay his addresses to her had sunk him in her opinion.",
    read: "narrator",
    cues: "“The usual course of things” is a general view from outside the story, and “in her opinion” names her view instead of speaking in it.",
  },
];
const VOICE_NAME: Record<Voice, string> = { narrator: "the narrator", emma: "Emma", both: "both, the narrator's frame around Emma's words" };

function FidWhose() {
  const [picks, setPicks] = useDocState<Record<number, Voice>>("fid.whose", {});
  const answered = WHOSE.filter((_, i) => picks[i]).length;
  const agree = WHOSE.filter((s, i) => picks[i] === s.read).length;

  return (
    <div className="lk fid">
      <ol className="fid-whose">
        {WHOSE.map((s, i) => {
          const pick = picks[i];
          return (
            <li key={i} className="fid-sentence" data-picked={pick ? (pick === s.read ? "agree" : "differ") : undefined}>
              <p className="fid-quote">{s.text}</p>
              <Choice label={`Whose words, sentence ${i + 1}`} value={pick ?? ("" as Voice)} options={VOICES} onChange={(v) => setPicks({ ...picks, [i]: v })} />
              {pick && (
                <p className="fid-cues">
                  <span className="lk-infer-tag">The cues point to {VOICE_NAME[s.read]}</span>
                  {s.cues}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="bloom-row fid-foot">
        <p className="gist-stats" aria-live="polite">
          {answered === 0 ? "Pick an answer for any sentence to see its cues." : `${answered} of ${WHOSE.length} read · you and the cues agree on ${agree}`}
        </p>
        <button type="button" className="bloom-btn is-quiet" disabled={answered === 0} onClick={() => setPicks({})}>
          Start again
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// fid-street: Main Street, chapter 4, walked by Carol and then by Bea.

/** `[word]` marks a judging word. */
function Judged({ text, mark }: { text: string; mark: boolean }) {
  const parts = text.split(/(\[[^\]]+\])/);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("[") ? (
          mark ? (
            <mark key={i} className="fid-judge">
              {p.slice(1, -1)}
            </mark>
          ) : (
            <span key={i}>{p.slice(1, -1)}</span>
          )
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
const countMarks = (s: string) => (s.match(/\[[^\]]+\]/g) ?? []).length;

const STOPS: { id: string; name: string; carol: string; bea: string; note: string }[] = [
  {
    id: "hotel",
    name: "Hotel",
    carol: "the Minniemashie House. It was a tall lean [shabby] structure, three stories of [yellow-streaked] wood, the corners covered with sanded pine slabs [purporting] to symbolize stone.",
    bea: "A hotel, [awful high], [higher than Oscar Tollefson's new red barn]; three stories, one right on top of another; you had to stick your head back to look clear up to the top.",
    note: "Both count three stories. Carol measures them against stone, Bea against a barn.",
  },
  {
    id: "drug",
    name: "Drug store",
    carol: "Inside the store, a [greasy] marble soda-fountain with an electric lamp of red and green and [curdled-yellow] mosaic shade.",
    bea: "A drug store with a soda fountain that was [just huge, awful long], and [all lovely] marble; and on it there was a great big lamp with [the biggest shade you ever saw]—all different kinds colored glass stuck together.",
    note: "The same marble and the same lamp. Carol's colours curdle; Bea's are stuck together.",
  },
  {
    id: "bonton",
    name: "Bon Ton",
    carol: "The Bon Ton Store—Haydock & Simons'—the largest shop in town. The first-story front of clear glass, the plates [cleverly] bound at the edges with brass. … His shop was [clean]!",
    bea: "The Bon Ton Store—[big as four barns]—[my!] it would [simply scare a person] to go in there, with seven or eight clerks all looking at you.",
    note: "The one shop Carol likes, and her one exclamation on the walk.",
  },
  {
    id: "egge",
    name: "Axel Egge's",
    carol: "Axel Egge's General Store, frequented by Scandinavian farmers. In the shallow dark window-space heaps of [sleazy] sateens, [badly woven] galateas, … steel and red glass buttons upon cards with [broken edges].",
    bea: "And Axel Egge's, [like home], lots of Swedes and Norskes in there, and a card of [dandy] buttons, [like rubies].",
    note: "The same card of red glass buttons: broken edges for Carol, rubies for Bea.",
  },
  {
    id: "movies",
    name: "Movies",
    carol: "A [small wooden] motion-picture theater called “The Rosebud Movie Palace.” Lithographs announcing a film called “Fatty in Love.”",
    bea: "A [regular] theater, just for movies. With the sign “Change of bill every evening.” [Pictures every evening!]",
    note: "Carol judges by quoting the posters; Bea quotes the sign and exclaims.",
  },
  {
    id: "jeweler",
    name: "Jeweler",
    carol: "A jewelry shop with [tinny-looking] wrist-watches for women. In front of it, at the curb, a huge wooden clock [which did not go].",
    bea: "and the jeweler was laying out bracelets and wrist-watches and [EVERYTHING] on [real velvet].",
    note: "The same wrist-watches. Lewis sets Bea's “EVERYTHING” in capitals.",
  },
  {
    id: "corner",
    name: "The corner",
    carol: "she stood at the corner of Main Street and Washington Avenue and [despaired].",
    bea: "Bea stood on the corner of Main Street and Washington Avenue. [The roar of the city] began to frighten her. There were five automobiles on the street [all at the same time].",
    note: "Each ends her walk at the same corner, one in despair, the other in a city's roar.",
  },
];

function FidStreet() {
  const [state, setState] = useDocState<{ stop: string; mark: boolean }>("fid.street", { stop: "hotel", mark: true });
  const stop = STOPS.find((s) => s.id === state.stop) ?? STOPS[0];
  const carolWords = STOPS.reduce((n, s) => n + countMarks(s.carol), 0);
  const beaWords = STOPS.reduce((n, s) => n + countMarks(s.bea), 0);

  return (
    <div className="lk fid">
      <Choice label="Place on Main Street" value={stop.id} options={STOPS} onChange={(id) => setState({ ...state, stop: id })} />
      <div className="fid-pair">
        <div className="fid-side">
          <span className="lk-head">Carol Kennicott</span>
          <p className="fid-quote">
            <Judged text={stop.carol} mark={state.mark} />
          </p>
        </div>
        <div className="fid-side">
          <span className="lk-head">Bea Sorenson</span>
          <p className="fid-quote">
            <Judged text={stop.bea} mark={state.mark} />
          </p>
        </div>
      </div>
      <p className="fid-cues">{stop.note}</p>
      <div className="bloom-row fid-foot">
        <p className="gist-stats" aria-live="polite">
          {state.mark ? `Judging words across the walk: Carol ${carolWords} · Bea ${beaWords}` : "Marking off"}
        </p>
        <button type="button" className="bloom-btn is-quiet" aria-pressed={state.mark} onClick={() => setState({ ...state, mark: !state.mark })}>
          Mark judging words
        </button>
      </div>
    </div>
  );
}

export const FID_FIGURES = {
  "fid-modes": FidModes,
  "fid-whose": FidWhose,
  "fid-street": FidStreet,
};
