"""Offline content pre-check.

The lexicon is AES-256-GCM encrypted.  Python never receives the word list:
the Windows DLL or the Android Java class decrypts it, builds an in-memory
set, and exposes only a scan result (0 = ok, 3 = high risk).

This is an offline defence-in-depth measure, not a guarantee that a determined
attacker with runtime instrumentation cannot recover decrypted memory.
"""
from __future__ import annotations

import ctypes
import os
import re
import unicodedata
from typing import Any

HERE = os.environ.get("RICC_BASE") or os.path.dirname(os.path.abspath(__file__))
WORDS_PATH = os.path.join(HERE, "data", "sensitive.dat")

_SEVERITY_ORDER = {"high": 3, "medium": 2, "low": 1, "ok": 0}
_LABEL = {"high": "高风险", "medium": "中风险", "low": "提示"}

_VARIANTS = (
    ("薇信", "微信"), ("威信", "微信"), ("威芯", "微信"),
    ("v信", "微信"), ("vx", "微信"), ("加v", "加微信"),
    ("+v", "加微信"), ("扣扣", "qq"), ("企鹅号", "qq"),
)

_backend = None
_backend_ready = False


def normalize(text: Any) -> str:
    value = unicodedata.normalize("NFKC", str(text or "")).lower()
    for src, dst in _VARIANTS:
        value = value.replace(src, dst)
    value = re.sub(r"[\s\u200b-\u200f\u202a-\u202e\ufeff]", "", value)
    return re.sub(r"[\W_]+", "", value, flags=re.UNICODE)


def _load_backend() -> None:
    global _backend, _backend_ready
    if _backend_ready:
        return
    _backend_ready = True
    # Android / Chaquopy: call the Java AES-GCM matcher directly.
    try:
        from java import jclass  # type: ignore
        cls = jclass("com.ricc.studio.SensitiveFilter")
        if cls.load(WORDS_PATH):
            _backend = ("java", cls)
            return
    except Exception:
        pass
    # Windows: native DLL, keyed AES-GCM + native set.
    try:
        dll = os.path.join(HERE, "sensitive_native.dll")
        lib = ctypes.CDLL(dll)
        data = open(WORDS_PATH, "rb").read()
        buf = ctypes.create_string_buffer(data, len(data))
        lib.ricc_load.argtypes = [ctypes.c_char_p, ctypes.c_int]
        lib.ricc_load.restype = ctypes.c_int
        lib.ricc_scan.argtypes = [ctypes.c_char_p]
        lib.ricc_scan.restype = ctypes.c_int
        if lib.ricc_load(buf, len(data)):
            _backend = ("native", lib)
            return
    except Exception:
        pass
    _backend = None


def scan(text: Any) -> dict:
    _load_backend()
    normalized = normalize(text)
    if not normalized or not _backend:
        return {"level": "ok", "hits": []}
    kind, backend = _backend
    try:
        if kind == "java":
            level = "high" if backend.scan(normalized) == 3 else "ok"
        else:
            level = "high" if backend.ricc_scan(normalized.encode("utf-8")) == 3 else "ok"
    except Exception:
        level = "ok"
    return {"level": level, "hits": []}


def label(severity: str) -> str:
    return _LABEL.get(severity, "正常")


def format_hits(result: dict, limit: int = 8) -> str:
    return ""
