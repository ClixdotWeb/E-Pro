# Turns out/frames + out/wav + out/timeline.json into the files the
# dashboard's tutorial player reads: dashboard.mp4, captions.vtt,
# thumbs.jpg, poster.jpg and data.json.
import json, math, os, subprocess, sys
import numpy as np, soundfile as sf

sys.path.insert(0, os.path.dirname(__file__))
OUT = "out"
DEST = sys.argv[1] if len(sys.argv) > 1 else "out/final"
os.makedirs(DEST, exist_ok=True)
tl = json.load(open(f"{OUT}/timeline.json"))
lines = json.load(open(f"{OUT}/narration.json", encoding="utf8"))
T0, END = tl["T0"], tl["END"]

# scene metadata straight from script.mjs
meta = json.loads(subprocess.check_output(["node", "-e",
  'import("./script.mjs").then(m=>process.stdout.write(JSON.stringify(m.SCENES.map(({steps,...s})=>s))))'], text=True, encoding="utf8"))
meta = {m["id"]: m for m in meta}

# ---- video
frames = [(f["t"] - T0, f["file"]) for f in tl["frames"]]
frames.sort()
first = max([i for i, (t, _) in enumerate(frames) if t <= 0] or [0])
frames = [(max(0.0, t), f) for t, f in frames[first:] if t < END]
frames[0] = (0.0, frames[0][1])
with open(f"{OUT}/frames.txt", "w") as fh:
    for i, (t, f) in enumerate(frames):
        nxt = frames[i + 1][0] if i + 1 < len(frames) else END
        fh.write(f"file 'frames/{f}'\nduration {max(nxt - t, 0.001):.4f}\n")
    fh.write(f"file 'frames/{frames[-1][1]}'\n")

# ---- audio
SR = 24000
mix = np.zeros(int(math.ceil(END * SR)) + SR, dtype=np.float32)
cues = []
for sc in tl["scenes"]:
    for st in sc["steps"]:
        w, sr = sf.read(f"{OUT}/wav/{st['idx']:03d}.wav", dtype="float32")
        a = int(st["s"] * SR)
        mix[a:a + len(w)] += w[: len(mix) - a]
        cues.append({"s": round(st["s"], 2), "e": round(st["e"], 2), "text": lines[st["idx"]]})
peak = float(np.max(np.abs(mix))) or 1.0
sf.write(f"{OUT}/voice.wav", mix * (0.92 / peak), SR)

subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{OUT}/frames.txt",
  "-i", f"{OUT}/voice.wav", "-vf", "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p",
  "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-tune", "stillimage",
  "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-t", f"{END:.2f}", "-movflags", "+faststart",
  f"{DEST}/dashboard.mp4"], check=True)

# ---- captions
def ts(x):
    h, r = divmod(x, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"
with open(f"{DEST}/captions.vtt", "w", encoding="utf8") as fh:
    fh.write("WEBVTT\n\n")
    for c in cues:
        fh.write(f"{ts(c['s'])} --> {ts(c['e'])}\n{c['text']}\n\n")

# ---- thumbs + poster
n = math.ceil(END / 5)
rows = math.ceil(n / 10)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{DEST}/dashboard.mp4", "-vf",
  f"fps=1/5,scale=320:180,tile=10x{rows}", "-frames:v", "1", "-q:v", "4", f"{DEST}/thumbs.jpg"], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "2", "-i", f"{DEST}/dashboard.mp4",
  "-frames:v", "1", "-q:v", "3", f"{DEST}/poster.jpg"], check=True)

# ---- data.json
topics = []
scenes = tl["scenes"]
for i, sc in enumerate(scenes):
    m = meta[sc["id"]]
    start = 0 if i == 0 else round(sc["start"], 2)
    end = round(scenes[i + 1]["start"], 2) if i + 1 < len(scenes) else round(END, 2)
    tc = [{"s": round(st["s"], 2), "e": round(st["e"], 2), "text": lines[st["idx"]]} for st in sc["steps"]]
    topics.append({"id": m["id"], "title": m["title"], "href": m["href"], "blurb": m["blurb"],
                   "learn": m["learn"], "start": start, "end": end, "cues": tc})
json.dump({"duration": round(END, 2), "thumbs": {"every": 5, "cols": 10, "rows": rows}, "topics": topics},
          open(f"{DEST}/data.json", "w", encoding="utf8"), indent=1, ensure_ascii=False)
print("built", round(END, 1), "s,", len(cues), "captions,", len(topics), "topics")
