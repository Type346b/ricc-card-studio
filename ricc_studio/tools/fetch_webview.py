"""Refresh the extracted RICC web front-end into ricc_studio/app.

The in-game "Rhodes Island Communication Channel" is an H5 page served from
ak-webview.hypergryph.com and web.hycdn.cn.  This script downloads the current
build (HTML, JS chunks, CSS, images, fonts, the 3D background model, BGM) and
rewrites absolute CDN URLs to local /ricc/ paths.

Usage:
    python tools/fetch_webview.py [--dest ricc_studio/app]
"""
from __future__ import annotations

import argparse
import gzip
import io
import json
import os
import re
import sys
import urllib.request

PAGE = "https://ak-webview.hypergryph.com/page/communication-channel"
CDN = "https://web.hycdn.cn/arknights/webview/m114Lb9F2RNzXrZy/communication_channel"
FONT_BASE = "https://web.hycdn.cn/webview/static/fonts/"
REACT = {
    "vendor/react.js": "https://web.hycdn.cn/static/js/umd/react/react@18.3.1.js",
    "vendor/react-dom.js": "https://web.hycdn.cn/static/js/umd/react-dom/react-dom@18.3.1.js",
}
FONTS = [
    "SourceHanSansCN-Medium.woff2",
    "SourceHanSansCN-Bold.woff2",
    "SourceHanSerifCN-Medium.woff2",
    "Oswald-Regular.woff2",
]


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 hgwebpc",
        "Accept-Encoding": "gzip",
    })
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
        if resp.headers.get("Content-Encoding") == "gzip":
            data = gzip.GzipFile(fileobj=io.BytesIO(data)).read()
        return data


def save(dest: str, rel: str, data: bytes) -> None:
    path = os.path.join(dest, rel.replace("/", os.sep))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(data)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dest", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"))
    args = ap.parse_args()
    dest = os.path.abspath(args.dest)

    print(f"[1/5] page {PAGE}")
    html = fetch(PAGE).decode("utf-8")
    css_name = re.search(r"/communication_channel/(index\.[0-9a-f]+\.css)", html).group(1)
    js_name = re.search(r"/communication_channel/(index\.[0-9a-f]+\.js)", html).group(1)

    print(f"[2/5] css {css_name} / js {js_name}")
    css = fetch(f"{CDN}/{css_name}")
    js = fetch(f"{CDN}/{js_name}")
    save(dest, css_name, css)
    save(dest, js_name, js)

    print("[3/5] lazy chunks")
    chunk_map = {}
    m = re.search(r's\.u=function\(e\)\{return""\+e\+"\."\+\((\{[^}]+\})\)\[e\]\+"\.js"\}', js.decode("utf-8", "replace"))
    if m:
        chunk_map = dict(re.findall(r'(\d+):"([0-9a-f]+)"', m.group(1)))
    for chunk_id, h in chunk_map.items():
        name = f"{chunk_id}.{h}.js"
        try:
            save(dest, name, fetch(f"{CDN}/{name}"))
            print("   +", name)
        except Exception as exc:  # noqa: BLE001
            print("   !", name, exc)

    print("[4/5] images / glb / bgm")
    text = js.decode("utf-8", "replace")
    rels = sorted(set(re.findall(r'assets/[A-Za-z0-9_\-/\.]+\.(?:png|svg|webp|jpg|jpeg|mp3)', text)))
    rels += sorted(set(re.findall(r'([0-9a-f]{16}\.glb)', text)))
    for rel in rels:
        try:
            save(dest, rel, fetch(f"{CDN}/{rel}"))
            print("   +", rel)
        except Exception as exc:  # noqa: BLE001
            print("   !", rel, exc)

    print("[5/5] fonts / react / favicon")
    for font in FONTS:
        try:
            save(dest, f"fonts/{font}", fetch(FONT_BASE + font))
        except Exception as exc:  # noqa: BLE001
            print("   ! font", font, exc)
    for rel, url in REACT.items():
        save(dest, rel, fetch(url))
    try:
        save(dest, "favicon.png", fetch(f"{CDN}/favicon.png"))
    except Exception:
        pass

    with open(os.path.join(dest, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>罗德岛动态频道 - Rhodes Island Communication Channel</title>
<link href="/ricc/favicon.png" rel="icon">
<link href="/ricc/{css_name}" rel="stylesheet">
<style>.VUaj3w {{ display: none !important; }}</style>
<script src="/ricc/vendor/react.js"></script>
<script src="/ricc/vendor/react-dom.js"></script>
</head>
<body>
<div id="startup-cover"></div>
<div id="root"></div>
<script>
(function () {{
  var orig = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {{
    var el = this;
    return orig.call(el).catch(function (err) {{
      if (err && err.name === "NotAllowedError") {{
        el.muted = true;
        return orig.call(el).catch(function () {{}});
      }}
      throw err;
    }});
  }};
  document.addEventListener("click", function () {{
    document.querySelectorAll("audio").forEach(function (a) {{
      a.muted = false; a.play().catch(function () {{}});
    }});
  }}, {{ once: true }});
}})();
</script>
<script defer src="/ricc/{js_name}"></script>
</body>
</html>
""")
    print(f"done -> {dest}")


if __name__ == "__main__":
    main()
