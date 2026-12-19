"""Run a built NullTrace checkout on loopback. Use the project virtual environment."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"


def main():
    node = shutil.which("node")
    if not node or not (WEB / ".next/BUILD_ID").is_file():
        raise SystemExit("Install Node and run npm ci and npm run build in web first.")
    for port in (8000, 3000):
        with socket.socket() as sock:
            try:
                sock.bind(("127.0.0.1", port))
            except OSError:
                raise SystemExit(f"Local port {port} is in use. Stop the other server and retry.")
    processes = []
    try:
        processes.append(subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8000"],
            cwd=ROOT, env={**os.environ, "DATABASE_URL": "sqlite:///./nulltrace.db", "SECURE_COOKIE": "0"},
        ))
        processes.append(subprocess.Popen(
            [node, "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3000"],
            cwd=WEB,
        ))
        while all(process.poll() is None for process in processes):
            time.sleep(0.5)
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
            try:
                process.wait(timeout=6)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    sys.exit(main())
