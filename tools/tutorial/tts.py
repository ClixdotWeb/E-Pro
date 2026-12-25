import json, os, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("models/kokoro-v1.0.onnx", "models/voices-v1.0.bin")
lines = json.load(open("out/narration.json", encoding="utf8"))
os.makedirs("out/wav", exist_ok=True)
durs = []
for i, t in enumerate(lines):
    t = t.replace("Epro", "E-pro").replace("FAQ", "F A Q").replace("GST", "G S T")
    s, sr = k.create(t, voice="af_heart", speed=1.0, lang="en-us")
    sf.write(f"out/wav/{i:03d}.wav", s, sr)
    durs.append(round(len(s) / sr, 3))
json.dump(durs, open("out/durations.json", "w"))
print(len(durs), "lines", round(sum(durs)), "s")
