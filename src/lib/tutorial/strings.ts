import type { Lang } from ".";

/**
 * Every word on the tutorial screen that is not in the video.
 *
 * Both languages are the same shape, so a sentence added to one and
 * forgotten in the other does not compile. Names of buttons in the
 * dashboard stay in English in the Malayalam narration: that is what
 * is written on the screen the person is looking at.
 */
const en = {
  title: "Tutorial",
  about: (minutes: number) =>
    `Every screen explained in ${minutes} minutes. Watch it through, or jump to the topic you need.`,
  language: "Language",
  switchTo: "മലയാളത്തിൽ കാണുക",

  play: "Play",
  pause: "Pause",
  playTutorial: "Play the tutorial",
  continueTutorial: "Continue the tutorial",
  continueFrom: "Continue from",
  fromStart: "Start from the beginning",
  start: "Start the tutorial",
  previous: "Previous topic",
  next: (title: string) => `Next: ${title}`,
  noNext: "No next topic",
  back10: "Back 10 seconds",
  forward10: "Forward 10 seconds",
  seconds: (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n)} seconds`,
  volume: "Volume",
  soundOn: "Sound on",
  soundOff: "Sound off",
  captionsOn: "Captions on",
  captionsOff: "Captions off",
  speed: "Speed",
  speedIs: (n: number) => `${n}× speed`,
  normal: "Normal",
  shortcuts: "Keyboard shortcuts",
  smallWindow: "Small window",
  wideView: "Wide view",
  normalView: "Normal view",
  fullScreen: "Full screen",
  leaveFullScreen: "Leave full screen",
  position: "Position in the tutorial",
  close: "Close",

  failed: "The video could not be loaded",
  failedHelp:
    "Check your connection and reload the page. Every topic is also written out in the transcript.",

  upNextIn: (n: number) => `Up next in ${n}`,
  skipToIt: "Skip to it",
  hideNext: "Hide what is next",
  allDone: "That is everything",
  youKnow: "You know the dashboard",
  finished: (title: string) => `You finished ${title}`,
  watchAgain: "Watch again",
  replay: "Replay topic",
  toOverview: "Go to the Overview",
  playNext: "Play next",

  introduction: "Introduction",
  topicOf: (n: number, of: number) => `Topic ${n} of ${of}`,
  copyLink: "Copy link",
  copied: "Link copied",
  notCopied: "Could not copy",
  tryIt: "Try it yourself",
  upNext: "Up next",

  topicsLabel: "Tutorial topics",
  watchedOf: (n: number, of: number) => `${n} of ${of} watched`,
  allWatched: "Everything watched",
  watched: "Watched",
  reset: "Reset",
  autoNext: "Play the next topic by itself",
  search: "Search the tutorial",
  topics: "Topics",
  transcript: "Transcript",
  nowShowing: "Now showing",
  nothing: (q: string) =>
    `Nothing in the tutorial mentions “${q}”. Try one simple word, like price or stock.`,

  keys: [
    ["Space / K", "Play or pause"],
    ["J / L", "Back or forward 10 seconds"],
    ["← / →", "Back or forward 5 seconds"],
    ["P / N", "Previous or next topic"],
    ["0 – 9", "Jump through the video"],
    ["< / >", "Slower or faster"],
    ["C", "Captions"],
    ["M", "Sound"],
    ["F", "Full screen"],
    ["T", "Wide view"],
    ["I", "Small window"],
    ["?", "Show this list"],
  ] as [string, string][],
};

export type Strings = typeof en;

const ml: Strings = {
  title: "ട്യൂട്ടോറിയൽ",
  about: (minutes) =>
    `എല്ലാ പേജും ${minutes} മിനിറ്റിൽ മനസ്സിലാക്കാം. മുഴുവൻ കാണാം, അല്ലെങ്കിൽ വേണ്ട വിഷയത്തിലേക്ക് നേരെ പോകാം.`,
  language: "ഭാഷ",
  switchTo: "Watch in English",

  play: "പ്ലേ ചെയ്യുക",
  pause: "നിർത്തുക",
  playTutorial: "ട്യൂട്ടോറിയൽ പ്ലേ ചെയ്യുക",
  continueTutorial: "ട്യൂട്ടോറിയൽ തുടരുക",
  continueFrom: "തുടരുക:",
  fromStart: "ആദ്യം മുതൽ കാണുക",
  start: "ട്യൂട്ടോറിയൽ തുടങ്ങുക",
  previous: "മുമ്പത്തെ വിഷയം",
  next: (title) => `അടുത്തത്: ${title}`,
  noNext: "അടുത്ത വിഷയം ഇല്ല",
  back10: "10 സെക്കൻഡ് പിന്നോട്ട്",
  forward10: "10 സെക്കൻഡ് മുന്നോട്ട്",
  seconds: (n) => `${n > 0 ? "+" : "−"}${Math.abs(n)} സെക്കൻഡ്`,
  volume: "ശബ്ദം",
  soundOn: "ശബ്ദം ഓൺ",
  soundOff: "ശബ്ദം ഓഫ്",
  captionsOn: "സബ്ടൈറ്റിൽ ഓൺ",
  captionsOff: "സബ്ടൈറ്റിൽ ഓഫ്",
  speed: "വേഗത",
  speedIs: (n) => `വേഗത ${n}×`,
  normal: "സാധാരണ",
  shortcuts: "കീബോർഡ് കുറുക്കുവഴികൾ",
  smallWindow: "ചെറിയ വിൻഡോ",
  wideView: "വീതിയിൽ കാണുക",
  normalView: "സാധാരണ കാഴ്ച",
  fullScreen: "ഫുൾ സ്ക്രീൻ",
  leaveFullScreen: "ഫുൾ സ്ക്രീൻ നിർത്തുക",
  position: "ട്യൂട്ടോറിയലിലെ സ്ഥാനം",
  close: "അടയ്ക്കുക",

  failed: "വീഡിയോ തുറക്കാൻ കഴിഞ്ഞില്ല",
  failedHelp:
    "ഇന്റർനെറ്റ് പരിശോധിച്ച് പേജ് വീണ്ടും തുറക്കുക. എല്ലാ വിഷയവും എഴുത്ത് രൂപത്തിലും ഉണ്ട്.",

  upNextIn: (n) => `അടുത്തത് ${n} സെക്കൻഡിൽ`,
  skipToIt: "അതിലേക്ക് പോകുക",
  hideNext: "ഇത് മറയ്ക്കുക",
  allDone: "എല്ലാം കഴിഞ്ഞു",
  youKnow: "ഇനി ഡാഷ്ബോർഡ് നിങ്ങൾക്ക് അറിയാം",
  finished: (title) => `${title} കഴിഞ്ഞു`,
  watchAgain: "വീണ്ടും കാണുക",
  replay: "ഈ വിഷയം വീണ്ടും",
  toOverview: "ഓവർവ്യൂ തുറക്കുക",
  playNext: "അടുത്തത് കാണുക",

  introduction: "ആമുഖം",
  topicOf: (n, of) => `വിഷയം ${n} / ${of}`,
  copyLink: "ലിങ്ക് കോപ്പി ചെയ്യുക",
  copied: "ലിങ്ക് കോപ്പി ചെയ്തു",
  notCopied: "കോപ്പി ചെയ്യാൻ കഴിഞ്ഞില്ല",
  tryIt: "സ്വയം ചെയ്തു നോക്കുക",
  upNext: "അടുത്തത്",

  topicsLabel: "ട്യൂട്ടോറിയൽ വിഷയങ്ങൾ",
  watchedOf: (n, of) => `${of} ൽ ${n} കണ്ടു`,
  allWatched: "എല്ലാം കണ്ടു",
  watched: "കണ്ടു",
  reset: "റീസെറ്റ്",
  autoNext: "അടുത്ത വിഷയം തനിയെ പ്ലേ ചെയ്യുക",
  search: "ട്യൂട്ടോറിയലിൽ തിരയുക",
  topics: "വിഷയങ്ങൾ",
  transcript: "എഴുത്ത്",
  nowShowing: "ഇപ്പോൾ കാണുന്നു",
  nothing: (q) =>
    `“${q}” ട്യൂട്ടോറിയലിൽ ഇല്ല. വില, സ്റ്റോക്ക് പോലെ ഒരു ലളിതമായ വാക്ക് നോക്കൂ.`,

  keys: [
    ["Space / K", "പ്ലേ, നിർത്തൽ"],
    ["J / L", "10 സെക്കൻഡ് പിന്നോട്ട്, മുന്നോട്ട്"],
    ["← / →", "5 സെക്കൻഡ് പിന്നോട്ട്, മുന്നോട്ട്"],
    ["P / N", "മുമ്പത്തെ, അടുത്ത വിഷയം"],
    ["0 – 9", "വീഡിയോയിൽ ചാടുക"],
    ["< / >", "വേഗത കുറയ്ക്കുക, കൂട്ടുക"],
    ["C", "സബ്ടൈറ്റിൽ"],
    ["M", "ശബ്ദം"],
    ["F", "ഫുൾ സ്ക്രീൻ"],
    ["T", "വീതിയിൽ കാണുക"],
    ["I", "ചെറിയ വിൻഡോ"],
    ["?", "ഈ ലിസ്റ്റ് കാണിക്കുക"],
  ],
};

export const STRINGS: Record<Lang, Strings> = { en, ml };
