"""One-click launcher for the packaged Windows release.

The exe lives next to editor/, app/ and data/.  server.py derives those paths
from RICC_BASE so a frozen executable does not look inside its temp folder.
"""
from __future__ import annotations

import os
import socket
import sys

BASE = os.path.dirname(os.path.abspath(sys.executable)) if getattr(sys, "frozen", False) else os.path.dirname(os.path.abspath(__file__))
os.environ["RICC_BASE"] = BASE
os.chdir(BASE)


def pick_release_port(preferred: int) -> int:
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("0.0.0.0", port))
                return port
            except OSError:
                continue
    return preferred


PORT = pick_release_port(8770)
sys.argv = ["RICC-Studio", "--port", str(PORT), "--host", "0.0.0.0", "--open"]


def lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"


if __name__ == "__main__":
    print("RICC Studio 本机版")
    print("电脑访问: http://127.0.0.1:{}/".format(PORT))
    print("安卓访问: http://{}:{}/m/studio".format(lan_ip(), PORT))
    print("关闭此窗口即可停止服务。")
    from server import main
    main()
