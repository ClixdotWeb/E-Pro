# Dashboard tutorial video

Re-record after the dashboard changes. Runs locally only, never against live.

1. Local DB on :5433 (`C:/Users/user/epro-localdb`, `node start.mjs`), then `sh reset-demo.sh` (copies it to `epro_demo` with made-up orders).
2. Production build, started with `DATABASE_URL=.../epro_demo` on port 3100.
3. Edit `script.mjs` (topics, spoken lines, what happens on screen).
4. `python tts.py` (Kokoro-82M, voice af_heart; model files in `models/`), then
   `node record.mjs http://127.0.0.1:3100 <admin email> <password file>` (add `--dry` to test the clicks), then `python build.py`.
5. Copy `out/final/*` to `public/tutorial/` and `data.json` to `src/lib/tutorial/`.

Needs Playwright with Chromium, ffmpeg, and `pip install kokoro-onnx soundfile numpy`.
