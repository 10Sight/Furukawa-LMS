import asyncio
import platform
import shutil
import socket
import subprocess
import time
import uuid
from pathlib import Path

import edge_tts
from flask import (Flask, abort, redirect, render_template_string, request,
                   send_from_directory, url_for)

# ---------- SETTINGS ----------
PORT = 5000
FONT = "Nirmala UI" if platform.system() == "Windows" else "Noto Sans Devanagari"
FONT_SIZE = 20
KEEP_JOBS_HOURS = 24
MAX_SPEEDUP = 1.5   # voice is never sped up more than this
VOICES = {
    "Madhur - Hindi (male)": "hi-IN-MadhurNeural",
    "Swara - Hindi (female)": "hi-IN-SwaraNeural",
    "Prabhat - English India (male)": "en-IN-PrabhatNeural",
    "Neerja - English India (female)": "en-IN-NeerjaNeural",
}
# ------------------------------

BASE = Path(__file__).resolve().parent
JOBS = BASE / "jobs"
JOBS.mkdir(exist_ok=True)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 1024 * 1024 * 1024  # 1 GB upload limit

class ToolError(Exception):
    pass


# ---------------- video / audio helpers ----------------

def run(cmd, cwd):
    result = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True,
                            encoding="utf-8", errors="replace")
    if result.returncode != 0:
        tail = "\n".join(result.stderr.strip().splitlines()[-6:])
        raise ToolError(f"ffmpeg error:\n{tail}")
    return result.stdout


def duration(path, cwd):
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
               "-of", "default=noprint_wrappers=1:nokey=1", str(path)], cwd)
    return float(out.strip())


def has_audio(path, cwd):
    out = run(["ffprobe", "-v", "error", "-select_streams", "a",
               "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(path)], cwd)
    return bool(out.strip())


def srt_time(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


async def synth(text, voice, out_path):
    await edge_tts.Communicate(text, voice).save(str(out_path))


async def synth_all(texts, voice, folder):
    for i, text in enumerate(texts):
        last_error = None
        for _ in range(3):  # small retry for flaky network
            try:
                await synth(text, voice, folder / f"{i}.mp3")
                last_error = None
                break
            except Exception as e:  # noqa: BLE001
                last_error = e
                await asyncio.sleep(1)
        if last_error is not None:
            raise ToolError(
                "Could not generate the voice. Please check your internet connection (the voice is generated online).\n"
                f"Detail: {last_error}")


# ---------------- main pipeline ----------------

def process(job_dir, video_name, rows, voice, keep_audio):
    # rows: list of dicts with float "start", float "end" and str "text"
    parts = job_dir / "parts"
    parts.mkdir(exist_ok=True)
    warnings = []

    total = duration(video_name, job_dir)
    video_has_audio = has_audio(video_name, job_dir)

    rows = sorted(rows, key=lambda r: r["start"])
    kept = []
    for n, r in enumerate(rows, 1):
        if r["start"] >= total - 0.5:
            warnings.append(f"Row {n} starts after the video ends, so it was removed.")
            continue
        if r["end"] > total:
            r["end"] = total
            warnings.append(f"Row {n}: the end time was beyond the video length, so it was set to the video end.")
        kept.append(r)
    rows = kept
    if not rows:
        raise ToolError("All rows start after the video ends. Please use smaller times.")

    for i in range(len(rows) - 1):
        if rows[i]["end"] > rows[i + 1]["start"]:
            warnings.append(f"Row {i + 1} and row {i + 2} overlap in time.")

    texts = [r["text"] for r in rows]
    asyncio.run(synth_all(texts, voice, parts))
    durs = [duration(f"parts/{i}.mp3", job_dir) for i in range(len(rows))]

    # Subtitle file: each line is shown for exactly its time range
    srt = []
    for i, r in enumerate(rows):
        end = min(r["end"], total - 0.05)
        srt.append(f"{i + 1}\n{srt_time(r['start'])} --> {srt_time(end)}\n{r['text']}\n")
    (job_dir / "subs.srt").write_text("\n".join(srt), encoding="utf-8")

    # One audio track: each voice clip starts at its row start and is sped up
    # (at most MAX_SPEEDUP) when it is longer than its time range
    cmd = ["ffmpeg", "-y"]
    for i in range(len(rows)):
        cmd += ["-i", f"parts/{i}.mp3"]
    chains = []
    for i, r in enumerate(rows):
        slot = r["end"] - r["start"]
        chain = f"[{i}:a]"
        if durs[i] > slot:
            factor = durs[i] / slot
            if factor > MAX_SPEEDUP:
                warnings.append(
                    f"Row {i + 1}: the text is too long for {slot:.1f} sec, so the voice is cut. "
                    "Increase the time range or shorten the text.")
                chain += f"atempo={MAX_SPEEDUP},atrim=duration={slot:.3f},"
            else:
                if factor > 1.25:
                    warnings.append(
                        f"Row {i + 1}: the voice was sped up {factor:.2f}x to fit {slot:.1f} sec.")
                chain += f"atempo={factor:.3f},"
        ms = int(r["start"] * 1000)
        chains.append(chain + f"adelay={ms}|{ms}[a{i}];")
    n = len(rows)
    fc = "".join(chains) + "".join(f"[a{i}]" for i in range(n))
    fc += f"amix=inputs={n}:normalize=0,apad=whole_dur={total}[a]"
    cmd += ["-filter_complex", fc, "-map", "[a]", "-t", str(total), "voice.wav"]
    run(cmd, job_dir)

    # Merge video + voice + subtitles
    style = (f"FontName={FONT},FontSize={FONT_SIZE},Bold=1,PrimaryColour=&HFFFFFF&,"
             "OutlineColour=&H000000&,BackColour=&H99000000&,BorderStyle=3,"
             "Outline=3,Shadow=0,Alignment=2,MarginV=14,MarginL=30,MarginR=30")
    vf = f"subtitles=subs.srt:force_style='{style}'"

    cmd = ["ffmpeg", "-y", "-i", video_name, "-i", "voice.wav"]
    if keep_audio and video_has_audio:
        cmd += ["-filter_complex",
                "[0:a]volume=0.15[a0];[a0][1:a]amix=inputs=2:duration=longest[a]",
                "-vf", vf, "-map", "0:v", "-map", "[a]"]
    else:
        cmd += ["-vf", vf, "-map", "0:v", "-map", "1:a"]
    cmd += ["-t", str(total), "-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart", "output.mp4"]
    run(cmd, job_dir)
    return warnings


def cleanup_old_jobs():
    limit = time.time() - KEEP_JOBS_HOURS * 3600
    for folder in JOBS.iterdir():
        if folder.is_dir() and folder.stat().st_mtime < limit:
            shutil.rmtree(folder, ignore_errors=True)


# ---------------- web pages ----------------

PAGE = """
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Video Voice + Subtitle Tool</title>
<style>
  body { font-family: Segoe UI, Arial, sans-serif; background:#f3f5f9; margin:0; color:#1d2433; }
  .box { max-width: 860px; margin: 30px auto; background:#fff; padding: 28px 32px;
         border-radius: 14px; box-shadow: 0 4px 18px rgba(0,0,0,.08); }
  h1 { margin-top:0; font-size: 24px; }
  label.t { display:block; font-weight:600; margin: 20px 0 6px; }
  select, input[type=file] { font-size:15px; }
  .hint { color:#5b6577; font-size: 13px; margin-top:6px; line-height:1.5; }
  .head, .row { display:grid; grid-template-columns: 90px 90px 1fr 36px; gap:10px; align-items:start; }
  .head { font-size:13px; font-weight:600; color:#5b6577; margin-bottom:4px; }
  .row { margin-bottom:10px; }
  .row input, .row textarea { width:100%; box-sizing:border-box; padding:9px; font-size:15px;
        border:1px solid #c5ccd8; border-radius:8px; font-family: inherit; }
  .row textarea { height:62px; resize:vertical; }
  .rm { background:#fdecec; color:#b42318; border:0; border-radius:8px; height:36px; font-size:18px;
        cursor:pointer; margin:0; padding:0; }
  .add { background:#eef2ff; color:#2563eb; border:1px solid #c7d2fe; padding:9px 16px; font-size:15px;
         border-radius:8px; cursor:pointer; margin-top:4px; }
  button.go { margin-top:22px; background:#2563eb; color:#fff; border:0; padding:13px 28px;
           font-size:17px; border-radius:9px; cursor:pointer; }
  button.go:disabled { background:#8aa6e8; cursor:wait; }
  .err { background:#fdecec; border:1px solid #f3b4b4; padding:12px 14px; border-radius:8px;
         white-space:pre-wrap; margin-bottom:10px; }
  .warn { background:#fff7e0; border:1px solid #f0d98c; padding:10px 14px; border-radius:8px; margin:12px 0; }
  video { width:100%; border-radius:10px; background:#000; }
  a.btn { display:inline-block; margin-top:16px; background:#16a34a; color:#fff; padding:12px 24px;
          border-radius:9px; text-decoration:none; font-size:17px; }
  a.link { margin-left:16px; color:#2563eb; }
  #wait { display:none; margin-top:14px; color:#2563eb; font-weight:600; }
</style>
</head>
<body>
<div class="box">
{% if page == 'form' %}
  <h1>Video + Voice + Subtitle</h1>
  {% if error %}<div class="err">{{ error }}</div>{% endif %}
  <form method="post" action="/make" enctype="multipart/form-data" id="f">
    <label class="t">1. Upload video</label>
    <input type="file" name="video" accept="video/*" required>

    <label class="t">2. Script with time ranges</label>
    <div class="head"><div>From (sec)</div><div>To (sec)</div><div>Script</div><div></div></div>
    <div id="rows">
      {% for r in rows %}
      <div class="row">
        <input name="start" value="{{ r.start }}" placeholder="0" required>
        <input name="end" value="{{ r.end }}" placeholder="8" required>
        <textarea name="text" placeholder="Write the script for this part" required>{{ r.text }}</textarea>
        <button type="button" class="rm" title="Remove row">&times;</button>
      </div>
      {% endfor %}
    </div>
    <button type="button" class="add" id="add">+ Add row</button>
    <div class="hint">
      The voice and the subtitle for each row play inside its From-To time.<br>
      You can write time in seconds (8.5) or minutes:seconds (1:05). If the text is too long for its time,
      the voice is sped up a little.
    </div>

    <label class="t">3. Voice</label>
    <select name="voice">
      {% for name, v in voices.items() %}<option value="{{ v }}">{{ name }}</option>{% endfor %}
    </select>

    <label class="t"><input type="checkbox" name="keep_audio"> Keep the original video audio (low volume)</label>

    <button type="submit" class="go" id="go">Create video</button>
    <div id="wait">Creating video... this can take 1 to 3 minutes. Please do not close this page.</div>
  </form>
  <script>
    var rowsBox = document.getElementById('rows');

    function bindRemove(btn) {
      btn.addEventListener('click', function () {
        if (rowsBox.children.length > 1) { btn.parentNode.remove(); }
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('.rm'), bindRemove);

    document.getElementById('add').addEventListener('click', function () {
      var last = rowsBox.lastElementChild;
      var prevEnd = last ? last.querySelector('input[name=end]').value : '0';
      var div = document.createElement('div');
      div.className = 'row';
      div.innerHTML =
        '<input name="start" placeholder="0" required>' +
        '<input name="end" placeholder="8" required>' +
        '<textarea name="text" placeholder="Write the script for this part" required></textarea>' +
        '<button type="button" class="rm" title="Remove row">&times;</button>';
      div.querySelector('input[name=start]').value = prevEnd;
      bindRemove(div.querySelector('.rm'));
      rowsBox.appendChild(div);
      div.querySelector('input[name=end]').focus();
    });

    document.getElementById('f').addEventListener('submit', function () {
      var b = document.getElementById('go');
      b.disabled = true; b.textContent = 'Creating...';
      document.getElementById('wait').style.display = 'block';
    });
  </script>
{% else %}
  <h1>Video is ready</h1>
  {% for w in warnings %}<div class="warn">{{ w }}</div>{% endfor %}
  <video controls src="{{ url_for('file', job_id=job_id, name='output.mp4') }}"></video>
  <a class="btn" href="{{ url_for('file', job_id=job_id, name='output.mp4') }}" download="output.mp4">Download video</a>
  <a class="link" href="/">Create another video</a>
{% endif %}
</div>
</body>
</html>
"""

EXAMPLE_ROWS = [
    {"start": "0.8", "end": "11.8", "text": "सबसे पहले Harness को ERP में Scan करें।"},
    {"start": "12", "end": "21.8", "text": "Harness को Start Point से Check करना शुरू करें।"},
    {"start": "22", "end": "31.8", "text": "Clamp से Clamp Dimension को Jig के द्वारा ही Check करें।"},
    {"start": "32", "end": "40", "text": "End Branch को Go-No-Go Jig में ही Check करें।"},
    {"start": "40.5", "end": "48.8",
     "text": "Harness पास करने के बाद दोबारा Enter करें और अगले Process के लिए Hanger पर रखें।"},
]


def form_page(error=None, rows=None):
    return render_template_string(PAGE, page="form", voices=VOICES, error=error,
                                  rows=rows or EXAMPLE_ROWS)


def to_seconds(value):
    # Accepts "12", "12.5" or "1:05" (minutes:seconds)
    value = value.strip()
    if ":" in value:
        minutes, seconds = value.split(":", 1)
        return int(minutes) * 60 + float(seconds)
    return float(value)


def read_rows():
    # Returns (raw_rows_for_the_form, parsed_rows)
    starts = request.form.getlist("start")
    ends = request.form.getlist("end")
    texts = request.form.getlist("text")
    raw, parsed = [], []
    for n, (s, e, t) in enumerate(zip(starts, ends, texts), 1):
        raw.append({"start": s, "end": e, "text": t})
        if not t.strip():
            continue
        try:
            start, end = to_seconds(s), to_seconds(e)
        except ValueError:
            raise ToolError(f"Row {n}: please enter the time as a number, like 8 or 1:05.")
        if start < 0 or end <= start:
            raise ToolError(f"Row {n}: the To time must be bigger than the From time.")
        parsed.append({"start": start, "end": end, "text": t.strip()})
    if not parsed:
        raise ToolError("Please write the script in at least one row.")
    return raw, parsed


@app.get("/")
def index():
    cleanup_old_jobs()
    return form_page()


@app.post("/make")
def make():
    video = request.files.get("video")
    voice = request.form.get("voice", "hi-IN-MadhurNeural")
    keep_audio = bool(request.form.get("keep_audio"))
    if voice not in VOICES.values():
        voice = "hi-IN-MadhurNeural"

    raw = None
    try:
        raw, rows = read_rows()
    except ToolError as e:
        raw = [{"start": s, "end": en, "text": t} for s, en, t in zip(
            request.form.getlist("start"), request.form.getlist("end"), request.form.getlist("text"))]
        return form_page(str(e), raw)

    if video is None or not video.filename:
        return form_page("Please choose a video.", raw)

    ext = Path(video.filename).suffix.lower()
    if ext not in {".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"}:
        return form_page("Please choose a video file (mp4, mov, mkv, avi, webm).", raw)

    job_id = uuid.uuid4().hex[:10]
    job_dir = JOBS / job_id
    job_dir.mkdir()
    video_name = f"input{ext}"
    video.save(job_dir / video_name)

    try:
        warnings = process(job_dir, video_name, rows, voice, keep_audio)
    except ToolError as e:
        shutil.rmtree(job_dir, ignore_errors=True)
        return form_page(str(e), raw)
    except Exception as e:  # noqa: BLE001
        shutil.rmtree(job_dir, ignore_errors=True)
        return form_page(f"Something went wrong: {e}", raw)

    (job_dir / "warnings.txt").write_text("\n".join(warnings), encoding="utf-8")
    return redirect(url_for("result", job_id=job_id))


@app.get("/result/<job_id>")
def result(job_id):
    job_dir = JOBS / Path(job_id).name
    if not (job_dir / "output.mp4").exists():
        abort(404)
    warn_file = job_dir / "warnings.txt"
    warnings = [w for w in warn_file.read_text(encoding="utf-8").splitlines() if w] \
        if warn_file.exists() else []
    return render_template_string(PAGE, page="result", job_id=job_id, warnings=warnings)


@app.get("/file/<job_id>/<name>")
def file(job_id, name):
    if name != "output.mp4":
        abort(404)
    return send_from_directory(JOBS / Path(job_id).name, name)


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return "127.0.0.1"


if __name__ == "__main__":
    print(f"\nOpen on this PC:          http://localhost:{PORT}")
    print(f"Other PCs on the network: http://{lan_ip()}:{PORT}\n")
    app.run(host="0.0.0.0", port=PORT, threaded=True)