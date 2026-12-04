"""Android entry point for the embedded RICC Studio server."""
import os
import sys


def run(base: str) -> None:
    base = os.path.abspath(base)
    os.environ["RICC_BASE"] = base
    os.chdir(base)
    if base not in sys.path:
        sys.path.insert(0, base)
    import server

    sys.argv = ["server.py", "--port", "8770"]
    server.main()
