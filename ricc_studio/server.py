"""RICC Studio - local workbench for the Rhodes Island Communication Channel.

Serves:
  /                     landing page
  /channel              the extracted official H5 front-end (custom data)
  /studio               the post editor
  /ricc/*               H5 app static files (JS is rewritten to stay local)
  /avatars/*            operator avatars extracted from the game client
  /media/*              images / audio uploaded from the editor
  /sub-server/.../api/* mock API consumed by the official front-end
  /studio/api/*         editor backend (state, save, upload, avatars)

Everything binds to 127.0.0.1 and writes only inside ricc_studio/data.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import mimetypes
import os
import re
import shutil
import socket
import sys
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import sensitive

mimetypes.add_type("application/manifest+json", ".webmanifest")

HERE = os.environ.get("RICC_BASE") or os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "app")
EDITOR = os.path.join(HERE, "editor")
DATA = os.path.join(HERE, "data")
AVATARS = os.path.join(DATA, "avatars")
UPLOADS = os.path.join(DATA, "uploads")
STATE = os.environ.get("RICC_STATE") or os.path.join(DATA, "posts.json")
STATE_BAK = STATE + ".bak"
AVATAR_META = os.path.join(DATA, "avatars.json")

API = "/sub-server/communication-channel"
MAX_UPLOAD = 30 * 1024 * 1024
DEFAULT_CATEGORIES = [
    {"id": 1, "name": "舰内日常", "sortOrder": 1},
    {"id": 2, "name": "外勤记录", "sortOrder": 2},
    {"id": 3, "name": "随手拍", "sortOrder": 3},
    {"id": 4, "name": "音乐分享", "sortOrder": 4},
]


# --------------------------------------------------------------------------- data
def ensure_dirs() -> None:
    for path in (DATA, AVATARS, UPLOADS):
        os.makedirs(path, exist_ok=True)
    if not os.path.isfile(STATE):
        write_state({"categories": DEFAULT_CATEGORIES, "emojis": {}, "posts": []})




def normalize_feed_post(post: dict) -> dict:
    """Fill media fields required by the official waterfall layout."""
    item = dict(post)
    ratio = item.get("coverAspectRatio")
    assets = item.get("assets") or []
    first = assets[0] if assets and isinstance(assets[0], dict) else {}
    if not isinstance(ratio, (int, float)) or ratio <= 0:
        if item.get("type") == "text":
            ratio = 1.505
        elif item.get("type") == "pic" and first.get("width") and first.get("height"):
            ratio = float(first["width"]) / float(first["height"])
        else:
            ratio = 1.0
    item["coverAspectRatio"] = max(0.2, min(5.0, float(ratio)))
    if not item.get("coverUrl"):
        assets = item.get("assets") or []
        first = assets[0] if assets and isinstance(assets[0], dict) else {}
        if item.get("type") == "pic":
            item["coverUrl"] = first.get("url") or ""
        elif item.get("type") == "music":
            item["coverUrl"] = first.get("coverUrl") or ""
        else:
            cover = item.get("coverParams") or {}
            item["coverUrl"] = cover.get("backgroundUrl") or ""
    return item

def read_state() -> dict:
    try:
        with open(STATE, encoding="utf-8") as fh:
            state = json.load(fh)
    except Exception:
        state = {}
    state.setdefault("categories", DEFAULT_CATEGORIES)
    state.setdefault("emojis", {})
    state.setdefault("posts", [])
    return state


def write_state(state: dict) -> None:
    tmp = STATE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=1)
    if os.path.isfile(STATE):
        try:
            shutil.copyfile(STATE, STATE_BAK)
        except OSError:
            pass
    os.replace(tmp, STATE)


def read_avatars() -> list[dict]:
    try:
        with open(AVATAR_META, encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return []


# --------------------------------------------------------------------------- handlers
def extract_embedded_cover(blob: bytes):
    """Return a /media/... URL for embedded album art, or None."""
    try:
        import mutagen
    except Exception:
        return None
    try:
        audio = mutagen.File(io.BytesIO(blob))
    except Exception:
        return None
    if audio is None:
        return None
    data = None
    tags = getattr(audio, "tags", None)
    if tags is not None:
        try:
            pictures = tags.getall("APIC") if hasattr(tags, "getall") else []
            if pictures:
                data = pictures[0].data
        except Exception:
            pass
        if data is None:
            try:
                covers = tags.get("covr")
                if covers:
                    data = bytes(covers[0])
            except Exception:
                pass
    if data is None:
        pictures = getattr(audio, "pictures", None)
        if pictures:
            data = pictures[0].data
    if not data:
        return None
    try:
        from PIL import Image
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            if max(img.size) > 1200:
                img.thumbnail((1200, 1200))
            name = uuid.uuid4().hex[:16] + ".jpg"
            img.convert("RGB").save(os.path.join(UPLOADS, name), "JPEG", quality=90)
        return "/media/" + name
    except Exception:
        return None


class Handler(BaseHTTPRequestHandler):
    server_version = "RICCStudio/1.0"
    protocol_version = "HTTP/1.0"

    # -- helpers ---------------------------------------------------------
    def _send(self, status: int, body, ctype="application/json; charset=utf-8", extra=None) -> None:
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, payload, status: int = 200) -> None:
        self._send(status, json.dumps(payload, ensure_ascii=False))

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_UPLOAD:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def _file(self, base: str, rel: str, rewrite_js=False) -> None:
        path = os.path.normpath(os.path.join(base, rel.replace("/", os.sep)))
        if not path.startswith(base) or not os.path.isfile(path):
            return self._send(404, b"not found", "text/plain; charset=utf-8")
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        with open(path, "rb") as fh:
            body = fh.read()
        if rewrite_js and path.endswith((".js", ".css")):
            text = body.decode("utf-8", "replace")
            text = text.replace(
                "https://web.hycdn.cn/arknights/webview/m114Lb9F2RNzXrZy/communication_channel/",
                "/ricc/",
            ).replace(
                "https://web.hycdn.cn/webview/static/fonts/",
                "/ricc/fonts/",
            ).replace(
                "https://ak-webview.hypergryph.com/sub-server/communication-channel",
                "/sub-server/communication-channel",
            ).replace(
                # The page normally runs inside the game webview; outside it the
                # bridge reports "Unknown" and the app refuses to start. Treat a
                # plain browser as the supported Web platform instead.
                'eE("PlayStation")?eS.PlayStation:et?eS.Web:eS.Unknown',
                'eE("PlayStation")?eS.PlayStation:eS.Web',
            )
            body = text.encode("utf-8")
        self._send(200, body, ctype)

    # -- mock API --------------------------------------------------------
    def _mock_api(self, path: str, query: dict) -> None:
        state = read_state()
        posts = state.get("posts", [])
        if path == "/api/auth/token":
            return self._json({"code": 0, "msg": "", "data": {
                "accessToken": "studio-token", "expiresIn": 3600,
                "uid": "10001", "nickname": "博士",
            }})
        if path == "/api/current-user":
            return self._json({"code": 0, "msg": "", "data": {"uid": "10001", "nickname": "博士"}})
        if path == "/api/categories":
            return self._json({"code": 0, "msg": "", "data": {"categories": state.get("categories", [])}})
        if path == "/api/emojis":
            return self._json({"code": 0, "msg": "", "data": {"emojis": state.get("emojis", {})}})
        if path == "/api/posts":
            cat = (query.get("category") or ["all"])[0]
            result = posts
            if cat == "favorites":
                result = [p for p in posts if p.get("isFavorited")]
            elif cat not in ("all", None):
                result = [p for p in posts if cat in [str(c) for c in p.get("categories", [])]]
            return self._json({"code": 0, "msg": "", "data": {
                "posts": [normalize_feed_post(p) for p in result], "nextCursor": None, "hasMore": False,
            }})
        if path == "/api/posts/mark-read":
            return self._json({"code": 0, "msg": "", "data": {}})
        match = re.fullmatch(r"/api/posts/([^/]+)/favorite", path)
        if match:
            return self._json({"code": 0, "msg": "", "data": {"favorited": self.command == "POST"}})
        match = re.fullmatch(r"/api/posts/([^/]+)", path)
        if match:
            post = next((p for p in posts if str(p.get("id")) == match.group(1)), None)
            if post is None:
                return self._json({"message": "Not Found", "statusCode": 404}, 404)
            return self._json({"code": 0, "msg": "", "data": normalize_feed_post(post)})
        return self._json({"message": "Not Found", "statusCode": 404}, 404)

    # -- studio API ------------------------------------------------------
    def _studio_api(self, path: str) -> None:
        if path == "/api/state":
            return self._json(read_state())
        if path == "/api/avatars":
            return self._json(read_avatars())
        if path == "/api/comment":
            payload = self._read_json()
            post_id = str(payload.get("postId", ""))
            content = str(payload.get("content", "")).strip()
            image_url = str(payload.get("imageUrl", "") or "").strip()
            if not content and not image_url:
                return self._json({"ok": False, "error": "评论内容不能为空"}, 400)
            if len(content) > 500:
                return self._json({"ok": False, "error": "评论内容最多 500 字"}, 400)
            if image_url and (not image_url.startswith("/media/") or ".." in image_url):
                return self._json({"ok": False, "error": "图片地址不合法"}, 400)
            state = read_state()
            post = next((p for p in state.get("posts", []) if str(p.get("id")) == post_id), None)
            if post is None:
                return self._json({"ok": False, "error": "找不到这条动态"}, 404)
            parent_id = payload.get("parentId")
            root_id = None
            if parent_id:
                parent = next((c for c in post.get("comments", []) if str(c.get("id")) == str(parent_id)), None)
                if parent is None:
                    return self._json({"ok": False, "error": "找不到被回复的评论"}, 404)
                root_id = parent.get("rootId") or parent.get("id")
            author = payload.get("author") or {}
            name = str(author.get("name", "") or "匿名").strip()[:24]
            avatar = str(author.get("avatar", "") or "")
            if sensitive.scan(name + "\n" + content).get("level") == "high":
                return self._json({"ok": False, "error": "评论包含高风险内容"}, 400)
            comment = {
                "id": "cm_" + uuid.uuid4().hex[:10],
                "parentId": parent_id or None,
                "rootId": root_id,
                "author": {"name": name, "avatar": avatar},
                "content": content,
                "imageUrl": image_url,
                "createdAt": int(time.time() * 1000),
            }
            post.setdefault("comments", []).append(comment)
            write_state(state)
            return self._json({"ok": True, "comment": comment, "count": len(post["comments"])})

        if path == "/api/save":
            payload = self._read_json()
            if not isinstance(payload.get("posts"), list):
                return self._json({"ok": False, "error": "posts must be a list"}, 400)
            for post in payload["posts"]:
                text = "\n".join([
                    str(post.get("author", {}).get("name", "")),
                    str(post.get("title", "")),
                    str(post.get("content", "")),
                    "、".join(str(item.get("name", "")) for item in post.get("likedBy", [])),
                    "\n".join(
                        "{} {}".format(item.get("author", {}).get("name", ""), item.get("content", ""))
                        for item in post.get("comments", [])
                    ),
                ])
                if sensitive.scan(text).get("level") == "high":
                    return self._json({"ok": False, "error": "内容包含高风险词"}, 400)
            state = read_state()
            state["posts"] = payload["posts"]
            if isinstance(payload.get("categories"), list):
                state["categories"] = payload["categories"]
            if isinstance(payload.get("emojis"), dict):
                state["emojis"] = payload["emojis"]
            write_state(state)
            return self._json({"ok": True, "count": len(state["posts"])})
        if path == "/api/upload":
            payload = self._read_json()
            name = str(payload.get("filename") or "upload.bin")
            data = str(payload.get("data") or "")
            if "," in data and data.lstrip().startswith("data:"):
                data = data.split(",", 1)[1]
            try:
                blob = base64.b64decode(data, validate=True)
            except Exception:
                return self._json({"ok": False, "error": "bad base64"}, 400)
            if len(blob) > MAX_UPLOAD:
                return self._json({"ok": False, "error": "file too large"}, 413)
            ext = os.path.splitext(name)[1].lower()
            if ext not in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp3", ".ogg", ".wav", ".m4a"):
                ext = ".bin"
            filename = uuid.uuid4().hex[:16] + ext
            dest = os.path.join(UPLOADS, filename)
            with open(dest, "wb") as fh:
                fh.write(blob)
            result = {"ok": True, "url": "/media/" + filename, "size": len(blob)}
            if ext in (".png", ".jpg", ".jpeg", ".webp", ".gif"):
                try:
                    from PIL import Image
                    with Image.open(io.BytesIO(blob)) as img:
                        result["width"], result["height"] = img.size
                except Exception:
                    pass
            elif ext in (".mp3", ".ogg", ".m4a", ".wav"):
                embedded = extract_embedded_cover(blob)
                if embedded:
                    result["embeddedCoverUrl"] = embedded
            return self._json(result)
        return self._json({"ok": False, "error": "not found"}, 404)

    def _channel_page(self, mobile: bool = False) -> None:
        """Serve the official H5, but replace its favicon with the neutral one."""
        index = os.path.join(APP, "index.html")
        if not os.path.isfile(index):
            return self._send(404, b"app not found", "text/plain; charset=utf-8")
        with open(index, encoding="utf-8", errors="replace") as fh:
            html = fh.read()
        html = re.sub(r"""<link[^>]+rel=["'](?:shortcut\s+)?icon["'][^>]*>""", "", html, flags=re.I)
        icon = (
            '<link rel="icon" type="image/svg+xml" href="/studio/assets/favicon.svg">\n'
            '<link rel="alternate icon" type="image/png" href="/studio/assets/favicon.png">\n'
            '<link rel="stylesheet" href="/studio/channel-comments.css">\n'
            '<script defer src="/studio/channel-comments.js"></script>\n'
            '<style id="ricc-viewport-fix">.uXEkRw{opacity:1!important}</style>'
        )
        if mobile:
            icon += (
                '<link rel="stylesheet" href="/studio/channel-mobile.css">\n'
                '<script>window.__RICC_MOBILE_CHANNEL__=true;</script>\n'
            )
        if re.search(r"</head>", html, re.I):
            html = re.sub(r"</head>", icon + "\n</head>", html, count=1, flags=re.I)
        else:
            html = icon + html
        self._send(200, html.encode("utf-8"), "text/html; charset=utf-8")

    # -- routing ---------------------------------------------------------
    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path, query = parsed.path, parse_qs(parsed.query)
        if path in ("/", "/index.html"):
            return self._file(EDITOR, "landing.html")
        if path in ("/channel", "/channel/"):
            if "token" not in query:
                return self._send(302, b"", "text/plain", {"Location": "/channel?token=studio"})
            return self._channel_page()
        if path in ("/m/channel", "/m/channel/"):
            if "token" not in query:
                return self._send(302, b"", "text/plain", {"Location": "/m/channel?token=studio"})
            return self._channel_page(mobile=True)
        if path in ("/m/studio", "/m/studio/"):
            return self._file(EDITOR, "mobile.html")
        if path == "/sw.js":
            return self._file(EDITOR, "sw.js")
        if path == "/studio/manifest.webmanifest":
            return self._file(EDITOR, "manifest.webmanifest")
        if path == "/studio" or path.startswith("/studio/"):
            if path.startswith("/studio/api/"):
                return self._studio_api(path[len("/studio"):])
            rel = path[len("/studio"):].lstrip("/") or "index.html"
            return self._file(EDITOR, rel)
        if path == "/ricc/favicon.png":
            return self._file(EDITOR, "assets/favicon.png")
        if path.startswith("/ricc/"):
            return self._file(APP, path[len("/ricc/"):], rewrite_js=True)
        if path.startswith("/avatars/"):
            return self._file(AVATARS, path[len("/avatars/"):])
        if path.startswith("/media/"):
            return self._file(UPLOADS, path[len("/media/"):])
        if path.startswith(API + "/api/"):
            return self._mock_api(path[len(API):], query)
        if path == "/favicon.ico":
            icon_path = os.path.join(EDITOR, "assets", "favicon.png")
            if os.path.isfile(icon_path):
                with open(icon_path, "rb") as fh:
                    return self._send(200, fh.read(), "image/png")
            return self._send(204, b"", "image/x-icon")
        return self._send(404, b"not found", "text/plain; charset=utf-8")

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        if path.startswith("/studio/api/"):
            return self._studio_api(path[len("/studio"):])
        if path.startswith(API + "/api/"):
            self._read_json()
            return self._mock_api(path[len(API):], parse_qs(parsed.query))
        return self._send(404, b"not found", "text/plain; charset=utf-8")

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path.startswith(API + "/api/"):
            return self._mock_api(parsed.path[len(API):], parse_qs(parsed.query))
        return self._send(404, b"not found", "text/plain; charset=utf-8")

    def log_message(self, fmt, *args) -> None:  # quieter console
        return


def pick_port(host: str, preferred: int) -> int:
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((host, port))
                return port
            except OSError:
                continue
    raise SystemExit("no free port")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8770)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    ensure_dirs()
    port = pick_port(args.host, args.port)
    url = f"http://127.0.0.1:{port}/"
    server = ThreadingHTTPServer((args.host, port), Handler)
    print(f"RICC Studio  ->  {url}")
    print("  PC   /studio      /channel")
    print("  手机 /m/studio    /m/channel")
    if args.open:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")


if __name__ == "__main__":
    main()
