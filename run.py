"""Yagona terminal oynasida barcha kutubxonalarni avtomatik o'rnatib,
Backend (FastAPI) va Frontend (React/Vite) ni birga ishga tushiruvchi skript.

Faqat Python standart kutubxonasidan foydalanadi, shuning uchun toza kompyuterda ham darhol ishlaydi.
"""
from __future__ import annotations

import ctypes
from ctypes import wintypes
import hashlib
import os
import platform
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
TOOLS_DIR = ROOT / ".tools"

NODE_VERSION = "v22.12.0"
NODE_FOLDER = f"node-{NODE_VERSION}-win-x64"
NODE_URL = f"https://nodejs.org/dist/{NODE_VERSION}/{NODE_FOLDER}.zip"

BACKEND_PORT = int(os.environ.get("IMO_BACKEND_PORT", "8000"))
FRONTEND_PORT = int(os.environ.get("IMO_FRONTEND_PORT", "5173"))

IS_WIN = platform.system() == "Windows"


def enable_ansi() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    if not IS_WIN:
        return
    try:
        k32 = ctypes.windll.kernel32
        handle = k32.GetStdHandle(-11)  # STD_OUTPUT_HANDLE
        mode = wintypes.DWORD()
        if k32.GetConsoleMode(handle, ctypes.byref(mode)):
            k32.SetConsoleMode(handle, mode.value | 0x0004)
    except Exception:
        pass


C_RESET = "\033[0m"
C_BOLD = "\033[1m"
C_BLUE = "\033[94m"
C_GREEN = "\033[92m"
C_YELLOW = "\033[93m"
C_RED = "\033[91m"
C_CYAN = "\033[96m"


def info(msg: str) -> None:
    print(f"{C_CYAN}[SOZLASH]{C_RESET} {msg}", flush=True)


def ok(msg: str) -> None:
    print(f"{C_GREEN}[TAYYOR]{C_RESET}  {msg}", flush=True)


def warn(msg: str) -> None:
    print(f"{C_YELLOW}[DIQQAT]{C_RESET}  {msg}", flush=True)


def err(msg: str) -> None:
    print(f"{C_RED}[XATO]{C_RESET}    {msg}", flush=True)


def sha256_files(*paths: Path) -> str:
    h = hashlib.sha256()
    for p in paths:
        if p.exists():
            h.update(p.read_bytes())
    return h.hexdigest()


# ---------------------------------------------------------------- Windows Job Object
# Foydalanuvchi yagona terminal oynasini "X" tugmasi bilan yopganda ham
# barcha ichki jarayonlar (uvicorn + vite) avtomatik va toza yopilishi uchun.
class WinJob:
    def __init__(self) -> None:
        self.handle = None
        if not IS_WIN:
            return
        try:
            k32 = ctypes.windll.kernel32

            class JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
                _fields_ = [
                    ("PerProcessUserTimeLimit", ctypes.c_int64),
                    ("PerJobUserTimeLimit", ctypes.c_int64),
                    ("LimitFlags", wintypes.DWORD),
                    ("MinimumWorkingSetSize", ctypes.c_size_t),
                    ("MaximumWorkingSetSize", ctypes.c_size_t),
                    ("ActiveProcessLimit", wintypes.DWORD),
                    ("Affinity", ctypes.c_size_t),
                    ("PriorityClass", wintypes.DWORD),
                    ("SchedulingClass", wintypes.DWORD),
                ]

            class IO_COUNTERS(ctypes.Structure):
                _fields_ = [(f, ctypes.c_uint64) for f in ("r", "w", "o", "rb", "wb", "ob")]

            class JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
                _fields_ = [
                    ("BasicLimitInformation", JOBOBJECT_BASIC_LIMIT_INFORMATION),
                    ("IoInfo", IO_COUNTERS),
                    ("ProcessMemoryLimit", ctypes.c_size_t),
                    ("JobMemoryLimit", ctypes.c_size_t),
                    ("PeakProcessMemoryUsed", ctypes.c_size_t),
                    ("PeakJobMemoryUsed", ctypes.c_size_t),
                ]

            job = k32.CreateJobObjectW(None, None)
            if job:
                ext = JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
                ext.BasicLimitInformation.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                if k32.SetInformationJobObject(job, 9, ctypes.byref(ext), ctypes.sizeof(ext)):
                    self.handle = job
        except Exception:
            self.handle = None

    def assign(self, proc: subprocess.Popen) -> None:
        if not (IS_WIN and self.handle):
            return
        try:
            ctypes.windll.kernel32.AssignProcessToJobObject(self.handle, int(proc._handle))
        except Exception:
            pass


# ---------------------------------------------------------------- 1. Python muhiti
RUNTIME_IMPORTS = "import fastapi, uvicorn, numpy, pydantic, edge_tts"


def _has_runtime_pkgs(py_exe: Path) -> bool:
    try:
        res = subprocess.run(
            [str(py_exe), "-c", RUNTIME_IMPORTS],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=15,
        )
        return res.returncode == 0
    except Exception:
        return False


def ensure_backend_env() -> Path:
    req_file = BACKEND_DIR / "requirements.txt"
    venv_dir = BACKEND_DIR / ".venv"
    venv_py = venv_dir / ("Scripts/python.exe" if IS_WIN else "bin/python")

    # Agar joriy Python'da yoki mavjud .venv ichida barcha kerakli paketlar tayyor bo'lsa — darhol ishlatamiz
    if venv_py.exists() and _has_runtime_pkgs(venv_py):
        ok("Backend Python muhiti (.venv) tayyor.")
        return venv_py
    if _has_runtime_pkgs(Path(sys.executable)):
        ok("Backend Python kutubxonalari tayyor.")
        return Path(sys.executable)

    # Yangi kompyuterda: virtual muhit yaratib (--system-site-packages bilan mavjud og'ir paketlarni qayta ishlatadi),
    # barcha yetishmayotgan kutubxonalarni avtomatik o'rnatamiz.
    use_venv = True
    if not venv_py.exists():
        info("Python virtual muhiti (.venv) yaratilmoqda...")
        res = subprocess.run([sys.executable, "-m", "venv", "--system-site-packages", str(venv_dir)])
        if res.returncode != 0 or not venv_py.exists():
            warn("Virtual muhit yaratib bo'lmadi, asosiy Python ishlatiladi.")
            use_venv = False

    py_exe = venv_py if (use_venv and venv_py.exists()) else Path(sys.executable)
    info("Backend Python kutubxonalari o'rnatilmoqda (fastapi, uvicorn, numpy, edge-tts)...")
    cmd = [str(py_exe), "-m", "pip", "install", "--disable-pip-version-check", "-r", str(req_file)]
    if not use_venv:
        cmd.insert(4, "--user")
    res = subprocess.run(cmd)
    if res.returncode != 0:
        raise RuntimeError("Python kutubxonalarini o'rnatishda xatolik yuz berdi. Internet aloqasini tekshiring.")
    ok("Backend kutubxonalari muvaffaqiyatli o'rnatildi.")
    return py_exe


# ---------------------------------------------------------------- 2. Node.js muhiti
def _valid_system_node() -> tuple[Path, Path] | None:
    node_path = shutil.which("node")
    if not node_path:
        return None
    try:
        out = subprocess.check_output([node_path, "-v"], text=True, timeout=5).strip()
        major = int(out.lstrip("v").split(".")[0])
        if major < 18:
            return None
    except Exception:
        return None
    node_p = Path(node_path).resolve()
    npm_cli = node_p.parent / "node_modules" / "npm" / "bin" / "npm-cli.js"
    if npm_cli.exists():
        return node_p, npm_cli
    npm_cmd = shutil.which("npm.cmd" if IS_WIN else "npm")
    return (node_p, Path(npm_cmd)) if npm_cmd else None


def ensure_node() -> tuple[Path, Path, dict[str, str]]:
    env = os.environ.copy()
    found = _valid_system_node()
    if found:
        ok(f"Node.js topildi: {found[0]}")
        return found[0], found[1], env

    portable_dir = TOOLS_DIR / NODE_FOLDER
    node_exe = portable_dir / ("node.exe" if IS_WIN else "bin/node")
    npm_cli = portable_dir / "node_modules" / "npm" / "bin" / "npm-cli.js"

    if not node_exe.exists():
        if not IS_WIN:
            raise RuntimeError("Node.js 18+ topilmadi. Iltimos, https://nodejs.org orqali Node.js o'rnating.")
        info(f"Kompyuterda Node.js topilmadi — portativ Node.js ({NODE_VERSION}) avtomatik yuklab olinmoqda...")
        TOOLS_DIR.mkdir(parents=True, exist_ok=True)
        zip_path = TOOLS_DIR / "node.zip"
        curl = shutil.which("curl.exe") or shutil.which("curl")
        if curl:
            res = subprocess.run([curl, "-fL", "--progress-bar", NODE_URL, "-o", str(zip_path)])
            if res.returncode != 0:
                raise RuntimeError("Node.js yuklab olinmadi. Internet aloqasini tekshiring.")
        else:
            urllib.request.urlretrieve(NODE_URL, zip_path)

        info("Node.js arxivdan chiqarilmoqda...")
        with zipfile.ZipFile(zip_path) as zf:
            zf.extractall(TOOLS_DIR)
        zip_path.unlink(missing_ok=True)
        ok(f"Portativ Node.js tayyor: {node_exe}")
    else:
        ok("Portativ Node.js tekshirildi.")

    env["PATH"] = f"{portable_dir}{os.pathsep}{env.get('PATH', '')}"
    return node_exe, npm_cli, env


def run_npm(node_exe: Path, npm_target: Path, args: list[str], cwd: Path, env: dict[str, str]) -> int:
    if npm_target.suffix.lower() == ".js":
        cmd = [str(node_exe), str(npm_target), *args]
    else:
        cmd = [str(npm_target), *args]
    return subprocess.run(cmd, cwd=str(cwd), env=env).returncode


# ---------------------------------------------------------------- 3. Frontend + MediaPipe
def ensure_frontend_deps(node_exe: Path, npm_target: Path, env: dict[str, str]) -> Path:
    nm_dir = FRONTEND_DIR / "node_modules"
    vite_js = nm_dir / "vite" / "bin" / "vite.js"
    stamp_file = nm_dir / ".deps_stamp"
    want_hash = sha256_files(FRONTEND_DIR / "package.json", FRONTEND_DIR / "package-lock.json")

    need_install = not vite_js.exists() or (
        stamp_file.exists() and stamp_file.read_text(encoding="utf-8").strip() != want_hash
    )
    if need_install:
        info("Frontend kutubxonalari o'rnatilmoqda (React, Tailwind, Three.js, MediaPipe)...")
        code = run_npm(node_exe, npm_target, ["install", "--no-fund", "--no-audit"], FRONTEND_DIR, env)
        if code != 0 or not vite_js.exists():
            raise RuntimeError("Frontend kutubxonalarini (npm install) o'rnatishda xatolik yuz berdi.")
        stamp_file.write_text(want_hash, encoding="utf-8")
        ok("Frontend kutubxonalari o'rnatildi.")
    else:
        if not stamp_file.exists():
            stamp_file.write_text(want_hash, encoding="utf-8")
        ok("Frontend kutubxonalari tayyor.")

    mp_models = FRONTEND_DIR / "public" / "mediapipe" / "models"
    needed = ["hand_landmarker.task", "pose_landmarker_lite.task", "face_landmarker.task"]
    wasm_js = FRONTEND_DIR / "public" / "mediapipe" / "wasm" / "vision_wasm_internal.js"
    if not wasm_js.exists() or not all((mp_models / m).exists() for m in needed):
        info("MediaPipe WASM va AI modellari tayyorlanmoqda...")
        subprocess.run([str(node_exe), "scripts/setup-mediapipe.mjs"], cwd=str(FRONTEND_DIR), env=env)
    else:
        ok("MediaPipe AI modellari tekshirildi.")
    return vite_js


# ---------------------------------------------------------------- 4. Jarayonlarni yagona oynada ishga tushirish
def find_free_port(preferred: int) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_http(url: str, timeout: float = 25.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.5) as resp:
                if resp.status < 500:
                    return True
        except Exception:
            time.sleep(0.35)
    return False


def stream_output(proc: subprocess.Popen, tag: str, color: str) -> None:
    assert proc.stdout is not None
    for line in iter(proc.stdout.readline, ""):
        text = line.rstrip("\r\n")
        if text:
            print(f"{color}[{tag}]{C_RESET} {text}", flush=True)


def kill_proc(proc: subprocess.Popen | None) -> None:
    if not proc or proc.poll() is not None:
        return
    try:
        if IS_WIN:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            proc.terminate()
            proc.wait(timeout=3)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def main() -> int:
    enable_ansi()
    print(f"\n{C_BOLD}================================================================{C_RESET}")
    print(f"{C_BOLD}   O'zbek imo-ishora tili AI tarjimoni — Yagona oyna ishga tushirgich{C_RESET}")
    print(f"{C_BOLD}================================================================{C_RESET}\n")

    try:
        py_exe = ensure_backend_env()
        node_exe, npm_target, env = ensure_node()
        vite_js = ensure_frontend_deps(node_exe, npm_target, env)
    except Exception as exc:
        err(str(exc))
        return 1

    back_port = find_free_port(BACKEND_PORT)
    front_port = find_free_port(FRONTEND_PORT)
    back_url = f"http://127.0.0.1:{back_port}"
    front_url = f"http://localhost:{front_port}"

    env["VITE_BACKEND_URL"] = back_url
    env["IMO_CORS_ORIGINS"] = f"http://localhost:{front_port},http://127.0.0.1:{front_port}"
    env["PYTHONUNBUFFERED"] = "1"

    job = WinJob()
    back_proc: subprocess.Popen | None = None
    front_proc: subprocess.Popen | None = None

    try:
        info(f"Backend server ishga tushirilmoqda ({back_url})...")
        back_proc = subprocess.Popen(
            [str(py_exe), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(back_port)],
            cwd=str(BACKEND_DIR),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        job.assign(back_proc)
        threading.Thread(target=stream_output, args=(back_proc, "BACKEND ", C_BLUE), daemon=True).start()

        info(f"Frontend server ishga tushirilmoqda ({front_url})...")
        front_proc = subprocess.Popen(
            [str(node_exe), str(vite_js), "--host", "127.0.0.1", "--port", str(front_port), "--strictPort"],
            cwd=str(FRONTEND_DIR),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        job.assign(front_proc)
        threading.Thread(target=stream_output, args=(front_proc, "FRONTEND", C_GREEN), daemon=True).start()

        wait_http(f"{back_url}/api/health", timeout=20)
        wait_http(f"http://127.0.0.1:{front_port}", timeout=20)

        print(f"\n{C_GREEN}{C_BOLD}================================================================{C_RESET}")
        print(f"{C_GREEN}{C_BOLD}   Platforma ishga tushdi!{C_RESET}")
        print(f"   Web sayt     : {C_BOLD}{front_url}{C_RESET}")
        print(f"   Backend API  : {back_url}/docs")
        print(f"   To'xtatish   : {C_YELLOW}Ctrl + C{C_RESET} bosing yoki ushbu oynani yoping.")
        print(f"{C_GREEN}{C_BOLD}================================================================{C_RESET}\n", flush=True)

        if os.environ.get("IMO_NO_BROWSER") != "1":
            webbrowser.open(front_url)

        while True:
            if back_proc.poll() is not None:
                err("Backend jarayoni to'xtadi.")
                return back_proc.returncode or 1
            if front_proc.poll() is not None:
                err("Frontend jarayoni to'xtadi.")
                return front_proc.returncode or 1
            time.sleep(0.5)

    except KeyboardInterrupt:
        print(f"\n{C_YELLOW}To'xtatilmoqda...{C_RESET}", flush=True)
        return 0
    finally:
        kill_proc(front_proc)
        kill_proc(back_proc)


if __name__ == "__main__":
    signal.signal(signal.SIGINT, signal.default_int_handler)
    sys.exit(main())
