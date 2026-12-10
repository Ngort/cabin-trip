"""Bundle the standalone derby with its audio, fonts, and images."""
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return (ROOT / name).read_text()


def data_url(path, mime):
    content = base64.b64encode((ROOT / path).read_bytes()).decode()
    return f"data:{mime};base64,{content}"


def standalone_script(filename):
    return re.sub(r"^import .*?;\n", "", read(filename), flags=re.MULTILINE).replace("export function ", "function ")


def build():
    audio_credit = re.search(r'<p id="derby-audio-credit">.*?</p>', read("index.html")).group()
    dialog = re.search(r'<dialog id="snail-derby".*?</dialog>', read("index.html"), re.DOTALL).group()
    dialog = re.sub(r"assets/final-countdown\.mp3(?:\?v=\d+)?", data_url("assets/final-countdown.mp3", "audio/mpeg"), dialog)
    styles = read("snail-race.css")
    for path in ("assets/grain.png", "assets/derby-snails.png"):
        styles = styles.replace(path, data_url(path, "image/png"))
    fonts = []
    licenses = []
    for family, filename in (("Book", "book"), ("Typewriter", "typewriter")):
        url = data_url(f"assets/fonts/{filename}.woff2", "font/woff2")
        fonts.append(f'@font-face{{font-family:{family};src:url({url}) format("woff2");font-display:swap}}')
        licenses.append(read(f"assets/fonts/{filename}-license.txt"))
    scripts = "\n".join(standalone_script(name) for name in ("derby-course.js", "derby-sounds.js", "bedroom-draft.js", "snail-race.js"))
    for path in ("assets/derby-snore.wav", "assets/derby-finish.wav"):
        scripts = re.sub(re.escape(path) + r"(?:\?v=\d+)?", data_url(path, "audio/wav"), scripts)
    # Read every referenced room photo so a missing image fails the offline build.
    scripts = re.sub(r"assets/bedrooms/[\w-]+\.webp", lambda m: data_url(m[0], "image/webp"), scripts)
    base_styles = """
*{box-sizing:border-box}
:root{--book:Book,Georgia,serif;--mono:Typewriter,"Courier New",monospace}
body{background:#233f32;color:#243f32;font:18px/1.5 var(--book);margin:0}
h2,h3,p{margin:0;font-weight:400}
.derby-cover{min-height:100vh;display:grid;place-content:center;justify-items:center;gap:18px;text-align:center;color:#f4eed9}
.derby-cover h1{font:55px/1 var(--book);margin:0}
.derby-cover #derby-audio-credit{max-width:42ch;font:13px/1.5 var(--mono)}
.derby-cover a{color:inherit}
.derby-cover button{font:16px var(--mono);padding:12px 22px;border:1px solid #f4eed9;cursor:pointer;color:inherit;background:none}
"""
    content = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Snail race</title>
<!-- Generated with tools/build-derby.py. Snail sprites adapted from Kenney’s Platformer Art Deluxe, CC0. -->
<script type="text/plain" id="font-licenses">{chr(10).join(licenses)}</script>
<style>{''.join(fonts)}{base_styles}{styles}</style></head><body>
<main class="derby-cover"><h1>Snail race</h1><button id="open-derby" type="button">Open the race</button>{audio_credit}</main>
{dialog}
<script>
{scripts}
const entry = document.getElementById('open-derby');
entry.addEventListener('click', () => openDerby(entry));
openDerby(entry);
</script>
</body></html>
"""
    (ROOT / "snail-derby.html").write_text(content)


if __name__ == "__main__":
    build()
