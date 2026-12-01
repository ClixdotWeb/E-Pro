"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/ui";
import {
  LANG_COOKIE,
  LANG_NAME,
  LANGS,
  asLang,
  sameMoment,
  type Lang,
  type Tutorial,
} from "@/lib/tutorial";
import { STRINGS } from "@/lib/tutorial/strings";
import { ControlButton, Glyph, Shortcuts, Thumb, clock } from "./parts";
import { LanguageSwitch } from "./LanguageSwitch";
import { TutorialSidebar } from "./TutorialSidebar";

/**
 * The tutorial player.
 *
 * One video, with the things people expect from a video they learn
 * from: a timeline split into topics with a preview on hover, a list
 * to jump around in, captions, a searchable transcript, speed, what
 * is coming next, and picking up where they stopped.
 *
 * The controls are ours rather than the browser's because the
 * browser's know nothing about topics. They keep their own dark
 * treatment in both themes, like every other control that sits on top
 * of a picture in the shop; everything around the video follows the
 * theme.
 *
 * Changing the audio changes the voice and its captions, and nothing
 * else: the screen stays in English, like the dashboard it explains.
 * It carries on from the same sentence. What has been watched is
 * counted by topic, so it holds in both.
 *
 * What someone has watched is kept in this browser only. It is a
 * bookmark, not a record of anybody.
 */

const STORE = "epro-tutorial";
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
/** how long before a topic ends to say what is next */
const NEXT_LEAD = 6;

type Saved = {
  at: number;
  /** which recording `at` is a time in */
  lang: Lang;
  watched: string[];
  speed: number;
  captions: boolean;
  autoNext: boolean;
  volume: number;
};

const DEFAULTS: Saved = {
  at: 0,
  lang: "en",
  watched: [],
  speed: 1,
  captions: true,
  autoNext: true,
  volume: 1,
};

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return {
      at: Number.isFinite(raw.at) ? raw.at : DEFAULTS.at,
      lang: asLang(raw.lang),
      watched: Array.isArray(raw.watched) ? raw.watched : [],
      speed: SPEEDS.includes(raw.speed) ? raw.speed : DEFAULTS.speed,
      captions: raw.captions !== false,
      autoNext: raw.autoNext !== false,
      volume:
        raw.volume >= 0 && raw.volume <= 1 ? raw.volume : DEFAULTS.volume,
    };
  } catch {
    return DEFAULTS;
  }
}

export function TutorialPlayer({
  tutorials,
  initialLang,
  startAt,
}: {
  tutorials: Record<Lang, Tutorial>;
  initialLang: Lang;
  startAt: string | null;
}) {
  const [lang, setLang] = useState(initialLang);
  const tutorial = tutorials[lang];
  const { topics, duration, thumbs } = tutorial;
  const s = STRINGS;

  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const ready = useRef(false);
  const lastTap = useRef({ at: 0, x: 0 });
  /** the topic whose end we already stopped at, so Play carries on */
  const stoppedAt = useRef<string | null>(null);
  /** set while one recording is being swapped for another */
  const swapping = useRef<{ t: number; play: boolean } | null>(null);

  const [at, setAt] = useState(
    () => topics.find((t) => t.id === startAt)?.start ?? 0,
  );
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [buffered, setBuffered] = useState(0);
  const [prefs, setPrefs] = useState<Saved>(DEFAULTS);
  const [muted, setMuted] = useState(false);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [chrome, setChrome] = useState(true);
  const [hover, setHover] = useState<{ t: number; x: number } | null>(null);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [theatre, setTheatre] = useState(false);
  const [help, setHelp] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [pausedAfter, setPausedAfter] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);

  const index = Math.max(
    0,
    topics.findLastIndex((t) => at >= t.start - 0.01),
  );
  const topic = topics[index];
  const next = topics[index + 1] ?? null;
  const cue = topic.spoken.find((c) => at >= c.s && at < c.e) ?? null;

  /* ---------------- remembering ---------------- */

  const remember = useCallback((patch: Partial<Saved>) => {
    setPrefs((p) => ({ ...p, ...patch }));
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...load(), ...patch }));
    } catch {
      // Storage blocked: everything still works for this visit.
    }
  }, []);

  /**
   * Once, as soon as the video knows its own length. That can happen
   * before React has attached its handlers, so the effect below checks
   * for it as well.
   */
  const prepare = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;

    const swap = swapping.current;
    if (swap) {
      swapping.current = null;
      // Loading a new file puts the speed back to normal.
      v.playbackRate = load().speed;
      v.currentTime = swap.t;
      if (swap.play) v.play().catch(() => {});
      return;
    }

    if (ready.current) return;
    ready.current = true;

    const saved = load();
    v.playbackRate = saved.speed;
    v.volume = saved.volume;
    setPrefs(saved);

    const asked = topics.find((t) => t.id === startAt);
    if (asked) v.currentTime = asked.start;
    else {
      const at =
        saved.lang === lang
          ? saved.at
          : sameMoment(saved.at, tutorials[saved.lang], tutorials[lang]);
      if (at > 10 && at < duration - 10) setResumeAt(at);
    }
  }, [topics, startAt, duration, lang, tutorials]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if ((videoRef.current?.readyState ?? 0) >= 1) prepare();
    });
    return () => cancelAnimationFrame(id);
  }, [prepare]);

  /** Carries on from the same sentence in the other recording. */
  const changeLang = useCallback(
    (to: Lang) => {
      const v = videoRef.current;
      if (!v || to === lang) return;
      // Switched again before the last switch finished loading.
      const from = swapping.current?.t ?? v.currentTime;
      const t = sameMoment(from, tutorials[lang], tutorials[to]);
      swapping.current = { t, play: swapping.current?.play ?? !v.paused };
      stoppedAt.current = null;

      setLang(to);
      setAt(t);
      setBuffered(0);
      setFailed(false);
      setEnded(false);
      setPausedAfter(null);
      setDismissed(null);
      setResumeAt((r) =>
        r === null ? null : sameMoment(r, tutorials[lang], tutorials[to]),
      );
      remember({ lang: to, at: t });
      document.cookie = `${LANG_COOKIE}=${to}; path=/admin; max-age=31536000; SameSite=Lax`;
    },
    [lang, tutorials, remember],
  );

  /* ---------------- moving around ---------------- */

  const play = useCallback(() => {
    setStarted(true);
    setEnded(false);
    setPausedAfter(null);
    // Refused only when the browser wants a click first; the big
    // button is then still there to be clicked.
    videoRef.current?.play().catch(() => setPlaying(false));
  }, []);

  const seek = useCallback(
    (t: number) => {
      const v = videoRef.current;
      if (!v) return;
      const to = Math.min(duration - 0.1, Math.max(0, t));
      v.currentTime = to;
      stoppedAt.current = null;
      setAt(to);
      setEnded(false);
      setPausedAfter(null);
      setDismissed(null);
    },
    [duration],
  );

  const jump = useCallback(
    (t: number) => {
      seek(t);
      play();
    },
    [seek, play],
  );

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) play();
    else v.pause();
  }, [play]);

  const say = useCallback((text: string) => {
    setFlash(text);
    window.setTimeout(() => setFlash((f) => (f === text ? null : f)), 700);
  }, []);

  const skip = useCallback(
    (by: number) => {
      const v = videoRef.current;
      if (!v) return;
      seek(v.currentTime + by);
      say(s.seconds(by));
    },
    [seek, say, s],
  );

  const goNext = useCallback(() => {
    if (next) jump(next.start);
  }, [next, jump]);

  /** Like a music player: back to the start, then to the one before. */
  const goPrev = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const early = v.currentTime - topic.start < 3;
    jump(early && index > 0 ? topics[index - 1].start : topic.start);
  }, [topic, index, topics, jump]);

  const setSpeed = useCallback(
    (n: number) => {
      if (videoRef.current) videoRef.current.playbackRate = n;
      remember({ speed: n });
      setSpeedOpen(false);
      say(s.speedIs(n));
    },
    [remember, say, s],
  );

  const setVolume = useCallback(
    (n: number) => {
      const v = videoRef.current;
      if (!v) return;
      const to = Math.min(1, Math.max(0, n));
      v.volume = to;
      v.muted = to === 0;
      setMuted(to === 0);
      remember({ volume: to });
    },
    [remember],
  );

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    // Unmuting at volume zero would look broken.
    if (v.muted && v.volume === 0) setVolume(0.6);
    v.muted = !v.muted;
    setMuted(v.muted);
    say(v.muted ? s.soundOff : s.soundOn);
  }, [say, setVolume, s]);

  const toggleCaptions = useCallback(() => {
    remember({ captions: !prefs.captions });
    say(prefs.captions ? s.captionsOff : s.captionsOn);
  }, [prefs.captions, remember, say, s]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
      return;
    }
    const shell = shellRef.current;
    if (shell?.requestFullscreen) {
      shell.requestFullscreen().catch(() => {});
      return;
    }
    // iPhones can only make the video itself full screen.
    const v = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    v?.webkitEnterFullscreen?.();
  }, []);

  const togglePip = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (document.pictureInPictureElement) document.exitPictureInPicture();
    else v.requestPictureInPicture?.().catch(() => {});
  }, []);

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(
        `${location.origin}/admin/tutorial?topic=${topic.id}`,
      );
      say(s.copied);
    } catch {
      say(s.notCopied);
    }
  }, [topic.id, say, s]);

  /* ---------------- showing and hiding the controls ---------------- */

  const wake = useCallback(() => {
    setChrome(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setChrome(false), 2600);
  }, []);

  useEffect(() => {
    const onChange = () =>
      setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.clearTimeout(hideTimer.current);
    };
  }, []);

  /* ---------------- keyboard ---------------- */

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      // Space and Enter belong to whichever button has focus.
      const onButton = Boolean(el.closest("button, a, [role=slider]"));
      const key = e.key.toLowerCase();

      const actions: Record<string, () => void> = {
        k: toggle,
        j: () => skip(-10),
        l: () => skip(10),
        arrowleft: () => skip(-5),
        arrowright: () => skip(5),
        n: goNext,
        p: goPrev,
        m: toggleMute,
        c: toggleCaptions,
        f: toggleFullscreen,
        t: () => setTheatre((v) => !v),
        i: togglePip,
        "?": () => setHelp((v) => !v),
        escape: () => {
          setHelp(false);
          setSpeedOpen(false);
          setAudioOpen(false);
        },
      };
      if (!onButton) actions[" "] = toggle;
      if (/^[0-9]$/.test(key)) actions[key] = () => seek((duration * Number(key)) / 10);
      if (e.key === ">" || e.key === "<")
        actions[key] = () => {
          const i = SPEEDS.indexOf(prefs.speed) + (e.key === ">" ? 1 : -1);
          if (SPEEDS[i]) setSpeed(SPEEDS[i]);
        };

      if (!actions[key]) return;
      e.preventDefault();
      actions[key]();
      wake();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggle, skip, goNext, goPrev, toggleMute, toggleCaptions, toggleFullscreen, togglePip, seek, duration, prefs.speed, setSpeed, wake]);

  /* ---------------- the video's own events ---------------- */

  function onTime() {
    const v = videoRef.current;
    // Before preparing, the time is zero because nothing has happened
    // yet - and saving that would wipe the bookmark.
    if (!v || !ready.current || swapping.current) return;
    const t = v.currentTime;
    setAt(t);
    if (v.paused) return;

    const now = topics.findLast((x) => t >= x.start) ?? topics[0];

    // Most of a topic counts as watched; nobody waits for the last word.
    const seen = load();
    const done = t > now.start + (now.end - now.start) * 0.85;
    remember({
      at: t,
      lang,
      watched:
        done && !seen.watched.includes(now.id)
          ? [...seen.watched, now.id]
          : seen.watched,
    });

    if (
      !prefs.autoNext &&
      now.end - t < 0.35 &&
      now.end < duration - 0.5 &&
      stoppedAt.current !== now.id
    ) {
      stoppedAt.current = now.id;
      v.pause();
      setPausedAfter(now.id);
    }
  }

  function onProgress() {
    const v = videoRef.current;
    if (!v || v.buffered.length === 0) return;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= v.currentTime + 0.5)
        setBuffered(v.buffered.end(i));
    }
  }

  function timeAt(clientX: number) {
    const r = barRef.current!.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    return { t: k * duration, x: k * r.width, width: r.width };
  }

  /** A tap shows the controls; two taps on one side skip ten seconds. */
  function onTap(e: React.PointerEvent) {
    if (e.pointerType === "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const now = e.timeStamp;
    const double =
      now - lastTap.current.at < 320 && Math.abs(x - lastTap.current.x) < 0.25;
    lastTap.current = { at: double ? 0 : now, x };

    if (double && x < 0.35) skip(-10);
    else if (double && x > 0.65) skip(10);
    else if (double) toggle();
    if (chrome && !double && playing) setChrome(false);
    else wake();
  }

  /* ---------------- what is on screen ---------------- */

  const showChrome = chrome || !playing || speedOpen || audioOpen || hover !== null;
  const leftInTopic = topic.end - at;
  const showNext =
    playing &&
    next !== null &&
    prefs.autoNext &&
    leftInTopic <= NEXT_LEAD &&
    dismissed !== topic.id;
  const stopped = pausedAfter
    ? (topics.find((t) => t.id === pausedAfter) ?? null)
    : null;
  const afterStopped = stopped ? topics[topics.indexOf(stopped) + 1] : null;
  const hoverTopic = hover
    ? (topics.findLast((t) => hover.t >= t.start) ?? topics[0])
    : null;

  return (
    <div
    >
    <div className="flex flex-wrap items-start justify-between gap-x-6">
      <PageHeader title={s.title} description={s.about(Math.round(duration / 60))} />
      <LanguageSwitch lang={lang} label={s.audio} onChange={changeLang} />
    </div>

    <div
      className={`grid items-start gap-6 ${
        theatre ? "" : "xl:grid-cols-[minmax(0,1fr)_340px]"
      }`}
    >
      <div className="min-w-0">
        {/* ---------------- the picture ---------------- */}
        <div
          ref={shellRef}
          onMouseMove={wake}
          onMouseLeave={() => playing && setChrome(false)}
          onFocus={wake}
          className={`group/player relative overflow-hidden bg-black text-white ${
            fullscreen
              ? "flex items-center"
              : "aspect-video rounded-[14px] border border-hairline"
          } ${showChrome ? "" : "cursor-none"}`}
        >
          <video
            ref={videoRef}
            src={tutorial.video}
            poster="/tutorial/poster.jpg"
            preload="metadata"
            playsInline
            aria-label={s.title}
            className="h-full w-full"
            onLoadedMetadata={prepare}
            onTimeUpdate={onTime}
            onProgress={onProgress}
            onPlay={() => {
              setPlaying(true);
              setStarted(true);
              wake();
            }}
            onPause={() => setPlaying(false)}
            onWaiting={() => setWaiting(true)}
            onPlaying={() => setWaiting(false)}
            onCanPlay={() => setWaiting(false)}
            onError={() => setFailed(true)}
            onEnded={() => {
              setEnded(true);
              remember({ at: 0, lang });
            }}
            onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          >
            {/* For the one place our own captions cannot reach: an
                iPhone's native full-screen player. */}
            <track key={lang} kind="captions" src={tutorial.captions} srcLang={lang} label={LANG_NAME[lang]} />
          </video>

          {/* click anywhere to play or pause */}
          <div
            aria-hidden
            className="absolute inset-0"
            onClick={(e) => {
              // A touch is handled below; the click it also fires is not
              // a second instruction.
              if ((e.nativeEvent as PointerEvent).pointerType === "touch") return;
              toggle();
            }}
            onDoubleClick={toggleFullscreen}
            onPointerUp={onTap}
          />

          {failed && (
            <div role="alert" className="absolute inset-0 grid place-items-center bg-black/80 px-6 text-center">
              <div>
                <p className="text-[15px] font-bold">{s.failed}</p>
                <p className="mt-2 text-[13px] text-white/70">
                  {s.failedHelp}
                </p>
              </div>
            </div>
          )}

          {waiting && playing && !failed && (
            <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-[3px] border-white/25 border-t-accent" />
          )}

          {flash && (
            <span role="status" className="pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-[13px] font-bold">
              {flash}
            </span>
          )}

          {/* ---------------- before it starts ---------------- */}
          {!started && !failed && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/55 backdrop-blur-md">
              <div className="pointer-events-auto flex flex-col items-center gap-4">
                <button
                  type="button"
                  onClick={() => (resumeAt ? jump(resumeAt) : play())}
                  aria-label={resumeAt ? s.continueTutorial : s.playTutorial}
                  className="grid h-[72px] w-[72px] place-items-center rounded-full bg-accent text-black transition-transform hover:scale-105 hover:bg-accent-hover"
                >
                  <Glyph name="play" size={30} />
                </button>
                {resumeAt ? (
                  <div className="flex flex-col items-center gap-2 text-center">
                    <p className="rounded-full bg-black/75 px-4 py-2 text-[13px] font-bold">
                      {s.continueFrom}{" "}
                      {(topics.findLast((t) => resumeAt >= t.start) ?? topics[0]).title}{" "}
                      · {clock(resumeAt)}
                    </p>
                    <button
                      type="button"
                      onClick={() => jump(0)}
                      className="rounded-full px-3 py-1.5 text-[12.5px] font-medium text-white/80 underline-offset-4 hover:text-white hover:underline"
                    >
                      {s.fromStart}
                    </button>
                  </div>
                ) : (
                  <p className="rounded-full bg-black/75 px-4 py-2 text-[13px] font-bold">
                    {startAt ? topic.title : s.start} ·{" "}
                    {clock(startAt ? topic.end - topic.start : duration)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ---------------- captions ---------------- */}
          {prefs.captions && cue && started && !ended && !stopped && (
            <p
              aria-hidden
              lang={lang}
              style={{
                fontFamily:
                  "var(--font-sans-stack), var(--font-malayalam), sans-serif",
              }}
              className={`pointer-events-none absolute inset-x-0 mx-auto w-fit max-w-[86%] rounded-[8px] bg-black/80 px-3.5 py-2 text-center font-medium leading-snug transition-[bottom] duration-200 ${
                fullscreen ? "text-[22px]" : "text-[13px] sm:text-[15px]"
              } ${showChrome ? "bottom-[84px]" : "bottom-5"}`}
            >
              {cue.text}
            </p>
          )}

          {/* ---------------- up next ---------------- */}
          {showNext && next && (
            <div className="absolute bottom-[92px] right-4 flex w-[280px] items-center gap-3 rounded-[12px] border border-white/15 bg-black/85 p-2.5">
              <Thumb thumbs={thumbs} at={next.start + 5} className="w-[92px] shrink-0 rounded-[7px]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-white/65">
                  {s.upNextIn(Math.max(1, Math.ceil(leftInTopic)))}
                </p>
                <p className="truncate text-[14px] font-bold">{next.title}</p>
                <button
                  type="button"
                  onClick={goNext}
                  className="mt-1.5 rounded-full bg-accent px-3 py-1 text-[11.5px] font-bold text-black hover:bg-accent-hover"
                >
                  {s.skipToIt}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDismissed(topic.id)}
                aria-label={s.hideNext}
                className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full text-white/60 hover:text-white"
              >
                <Glyph name="close" size={13} />
              </button>
            </div>
          )}

          {/* ---------------- the end of a topic, or of everything ---------------- */}
          {(stopped || ended) && (
            <div className="absolute inset-0 grid place-items-center bg-black/80 px-6 text-center">
              <div>
                <p className="text-[12px] font-bold text-white/65">
                  {ended ? s.allDone : s.finished(stopped!.title)}
                </p>
                <p className="mt-2 text-[24px] font-bold tracking-tight">
                  {ended ? s.youKnow : s.next(afterStopped?.title ?? "")}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => jump(ended ? 0 : stopped!.start)}
                    className="h-11 rounded-full border border-white/30 px-6 text-[14px] font-bold hover:border-white"
                  >
                    {ended ? s.watchAgain : s.replay}
                  </button>
                  {ended ? (
                    <Link
                      href="/admin"
                      className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-[14px] font-bold text-black hover:bg-accent-hover"
                    >
                      {s.toOverview}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => afterStopped && jump(afterStopped.start)}
                      className="h-11 rounded-full bg-accent px-6 text-[14px] font-bold text-black hover:bg-accent-hover"
                    >
                      {s.playNext}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ---------------- controls ---------------- */}
          <div
            className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-2 pt-10 transition-opacity duration-200 sm:px-4 ${
              showChrome ? "opacity-100" : "pointer-events-none opacity-0"
            } ${started ? "" : "max-sm:hidden"}`}
          >
            {/* timeline */}
            <div
              ref={barRef}
              role="slider"
              tabIndex={0}
              aria-label={s.position}
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(at)}
              aria-valuetext={`${clock(at)}, ${topic.title}`}
              className="group/bar relative flex h-5 cursor-pointer touch-none items-center gap-[3px]"
              onKeyDown={(e) => {
                if (e.key === "Home") seek(0);
                if (e.key === "End") seek(duration - 1);
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setStarted(true);
                seek(timeAt(e.clientX).t);
              }}
              onPointerMove={(e) => {
                const p = timeAt(e.clientX);
                setHover({ t: p.t, x: Math.min(p.width - 84, Math.max(84, p.x)) });
                if (e.buttons === 1) seek(p.t);
              }}
              onPointerLeave={() => setHover(null)}
              onPointerUp={(e) => e.pointerType !== "mouse" && setHover(null)}
            >
              {topics.map((t) => {
                const len = t.end - t.start;
                const part = (n: number) =>
                  `${Math.min(100, Math.max(0, ((n - t.start) / len) * 100))}%`;
                return (
                  <span
                    key={t.id}
                    style={{ flexGrow: len, flexBasis: 0 }}
                    className={`relative overflow-hidden rounded-full bg-white/25 transition-[height] ${
                      hoverTopic?.id === t.id ? "h-[8px]" : "h-[4px] group-hover/bar:h-[5px]"
                    }`}
                  >
                    <span className="absolute inset-y-0 left-0 bg-white/30" style={{ width: part(buffered) }} />
                    <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: part(at) }} />
                  </span>
                );
              })}
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow"
                style={{ left: `${(at / duration) * 100}%` }}
              />
              {hover && hoverTopic && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-7 w-[168px] -translate-x-1/2 overflow-hidden rounded-[8px] border border-white/20 bg-black text-center"
                  style={{ left: hover.x }}
                >
                  <Thumb thumbs={thumbs} at={hover.t} className="w-full" />
                  <span className="block truncate px-2 pt-1.5 text-[12px] font-bold">
                    {hoverTopic.title}
                  </span>
                  <span className="block pb-1.5 text-[11px] tabular-nums text-white/65">
                    {clock(hover.t)}
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1">
              <ControlButton name={playing ? "pause" : "play"} label={`${playing ? s.pause : s.play} (K)`} onClick={toggle} />
              <ControlButton name="prev" label={`${s.previous} (P)`} onClick={goPrev} className="hidden sm:grid" />
              <ControlButton name="next" label={next ? `${s.next(next.title)} (N)` : s.noNext} onClick={goNext} disabled={!next} />
              {/* on a phone these are a double tap on either side */}
              <ControlButton name="back10" label={`${s.back10} (J)`} onClick={() => skip(-10)} className="hidden sm:grid" />
              <ControlButton name="fwd10" label={`${s.forward10} (L)`} onClick={() => skip(10)} className="hidden sm:grid" />

              <span className="group/vol hidden items-center sm:flex">
                <ControlButton name={muted ? "muted" : "volume"} label={`${muted ? s.soundOn : s.soundOff} (M)`} onClick={toggleMute} />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : prefs.volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label={s.volume}
                  className="h-1 w-0 cursor-pointer accent-accent opacity-0 transition-[width,opacity] duration-200 focus:w-[68px] focus:opacity-100 group-hover/vol:w-[68px] group-hover/vol:opacity-100"
                />
              </span>

              <span className="ml-1.5 whitespace-nowrap text-[12px] tabular-nums text-white/85">
                {clock(at)} <span className="hidden text-white/55 sm:inline">/ {clock(duration)}</span>
              </span>
              <span className="ml-2 hidden min-w-0 truncate text-[12px] font-bold text-white/85 md:block">
                · {topic.title}
              </span>

              <span className="ml-auto flex items-center gap-0.5 sm:gap-1">
                <ControlButton name="captions" label={`${prefs.captions ? s.captionsOff : s.captionsOn} (C)`} onClick={toggleCaptions} pressed={prefs.captions} />
                <span className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setAudioOpen((v) => !v);
                      setSpeedOpen(false);
                    }}
                    aria-expanded={audioOpen}
                    aria-label={`${s.audio}, ${LANG_NAME[lang]}`}
                    title={s.audio}
                    className="inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-[6px] px-1.5 text-[12.5px] font-bold uppercase text-white/85 hover:text-white"
                  >
                    <Glyph name="audio" size={18} />
                    {lang}
                  </button>
                  {audioOpen && (
                    <span className="absolute bottom-11 right-0 w-[148px] overflow-hidden rounded-[10px] border border-white/15 bg-black/95 py-1.5">
                      <span className="block px-4 pb-1 pt-1.5 text-[11px] text-white/55">
                        {s.audio}
                      </span>
                      {LANGS.map((l) => (
                        <button
                          key={l}
                          type="button"
                          lang={l}
                          onClick={() => {
                            changeLang(l);
                            setAudioOpen(false);
                          }}
                          aria-pressed={l === lang}
                          className={`block w-full px-4 py-1.5 text-left text-[13px] hover:bg-white/10 ${
                            l === lang ? "font-bold text-[#00c763]" : "text-white/85"
                          }`}
                        >
                          {LANG_NAME[l]}
                        </button>
                      ))}
                    </span>
                  )}
                </span>
                <span className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setSpeedOpen((v) => !v);
                      setAudioOpen(false);
                    }}
                    aria-expanded={speedOpen}
                    aria-label={`${s.speed}, ${prefs.speed}×`}
                    title={s.speed}
                    className="h-9 min-w-9 rounded-[6px] px-1.5 text-[12.5px] font-bold tabular-nums text-white/85 hover:text-white"
                  >
                    {prefs.speed}×
                  </button>
                  {speedOpen && (
                    <span className="absolute bottom-11 right-0 w-[120px] overflow-hidden rounded-[10px] border border-white/15 bg-black/95 py-1.5">
                      {SPEEDS.map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setSpeed(n)}
                          aria-pressed={n === prefs.speed}
                          className={`block w-full px-4 py-1.5 text-left text-[13px] hover:bg-white/10 ${
                            n === prefs.speed ? "font-bold text-[#00c763]" : "text-white/85"
                          }`}
                        >
                          {n === 1 ? s.normal : `${n}×`}
                        </button>
                      ))}
                    </span>
                  )}
                </span>
                <ControlButton name="keys" label={`${s.shortcuts} (?)`} onClick={() => setHelp(true)} className="hidden md:grid" />
                <ControlButton name="pip" label={`${s.smallWindow} (I)`} onClick={togglePip} className="hidden md:grid" />
                <ControlButton name="theatre" label={`${theatre ? s.normalView : s.wideView} (T)`} onClick={() => setTheatre((v) => !v)} className="hidden xl:grid" pressed={theatre} />
                <ControlButton name={fullscreen ? "unfull" : "full"} label={`${fullscreen ? s.leaveFullScreen : s.fullScreen} (F)`} onClick={toggleFullscreen} />
              </span>
            </div>
          </div>

          {help && <Shortcuts strings={s} onClose={() => setHelp(false)} />}
        </div>

        {/* ---------------- about this topic ---------------- */}
        <section className="mt-5 rounded-[14px] border border-hairline bg-surface-1 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-text-mid">
                {/* counted the way the video counts: the welcome is not one */}
                {index === 0
                  ? s.introduction
                  : s.topicOf(index, topics.length - 1)}
              </p>
              <h2 className="mt-1 text-[20px] font-bold tracking-tight text-text-hi">
                {topic.title}
              </h2>
              <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-text-mid">
                {topic.blurb}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={copyLink}
                className="h-10 rounded-full border border-hairline px-5 text-[13px] font-bold text-text-mid transition-colors hover:border-hairline-strong hover:text-text-hi"
              >
                {s.copyLink}
              </button>
              <Link
                href={topic.href}
                className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-[13px] font-bold text-black transition-colors hover:bg-accent-hover"
              >
                {s.tryIt}
              </Link>
            </div>
          </div>

          <ul className="mt-5 grid gap-x-6 gap-y-2.5 border-t border-hairline pt-5 sm:grid-cols-2">
            {topic.learn.map((l) => (
              <li key={l} className="flex items-start gap-2.5 text-[13.5px] text-text-hi">
                <span className="mt-0.5 text-accent">
                  <Glyph name="check" size={15} />
                </span>
                {l}
              </li>
            ))}
          </ul>

          {next && (
            <button
              type="button"
              onClick={goNext}
              className="group mt-6 flex w-full items-center gap-4 rounded-[12px] border border-hairline bg-surface-2 p-3 text-left transition-colors hover:border-hairline-strong"
            >
              <Thumb thumbs={thumbs} at={next.start + 5} className="w-[112px] shrink-0 rounded-[8px]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-text-mid">
                  {s.upNext} · {clock(next.end - next.start)}
                </span>
                <span className="mt-0.5 block text-[15px] font-bold text-text-hi">
                  {next.title}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-text-mid">
                  {next.blurb}
                </span>
              </span>
              <span className="text-text-low transition-transform group-hover:translate-x-0.5 group-hover:text-text-hi">
                <Glyph name="chevron" size={17} />
              </span>
            </button>
          )}
        </section>
      </div>

      <TutorialSidebar
        tutorial={tutorial}
        strings={s}
        at={at}
        current={topic.id}
        watched={prefs.watched}
        autoNext={prefs.autoNext}
        onAutoNext={() => remember({ autoNext: !prefs.autoNext })}
        onJump={jump}
        onReset={() => remember({ watched: [], at: 0 })}
      />
    </div>
    </div>
  );
}
