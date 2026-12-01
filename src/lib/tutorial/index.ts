import en from "./data.en.json";
import ml from "./data.ml.json";

/**
 * The dashboard tutorial: one video per language, cut into topics.
 *
 * The data files are written by the recording, not by hand. Every
 * topic carries where it starts and ends, the screen it teaches and
 * the words spoken over it - so the chapter list, the captions, the
 * transcript and the search all come from the same place and cannot
 * disagree with the video.
 *
 * Each language is its own recording rather than a second sound track:
 * the same sentence takes longer to say in Malayalam, and the picture
 * has to wait for it. The topics and the sentences are the same ones
 * in the same order, which is what lets someone change language in the
 * middle of one.
 */
export type Lang = "en" | "ml";

export const LANG_COOKIE = "epro-tutorial-lang";

/** `b` is which sentence of its topic this is part of. */
export type TutorialCue = { b: number; s: number; e: number; text: string };

export type TutorialTopic = {
  id: string;
  title: string;
  /** the dashboard screen this topic teaches */
  href: string;
  blurb: string;
  learn: string[];
  start: number;
  end: number;
  cues: TutorialCue[];
};

export type Tutorial = {
  video: string;
  captions: string;
  duration: number;
  /** preview frames, one every `every` seconds, in a grid `cols` wide */
  thumbs: { src: string; every: number; cols: number; rows: number };
  topics: TutorialTopic[];
};

export const TUTORIALS: Record<Lang, Tutorial> = { en, ml };

export function asLang(value: unknown): Lang {
  return value === "ml" ? "ml" : "en";
}

/** The same moment in another language's recording. */
export function sameMoment(t: number, from: Tutorial, to: Tutorial): number {
  const i = Math.max(
    0,
    from.topics.findLastIndex((x) => t >= x.start - 0.01),
  );
  const target = to.topics[i];
  const said = from.topics[i].cues.findLast((c) => t >= c.s);
  if (!said) return target.start;

  const cue = target.cues.find((c) => c.b === said.b);
  return cue ? Math.max(target.start, cue.s - 0.15) : target.start;
}
