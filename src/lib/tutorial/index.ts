import data from "./data.json";

/**
 * The dashboard tutorial: one video, cut into topics.
 *
 * data.json is written by the recording, not by hand. Every topic
 * carries where it starts and ends, the screen it teaches and the
 * words spoken over it - so the chapter list, the captions, the
 * transcript and the search all come from the same place and cannot
 * disagree with the video.
 */
export type TutorialCue = { s: number; e: number; text: string };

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
  duration: number;
  /** preview frames, one every `every` seconds, in a grid `cols` wide */
  thumbs: { every: number; cols: number; rows: number };
  topics: TutorialTopic[];
};

export const TUTORIAL = data as Tutorial;
