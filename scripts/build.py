"""Stage the static site with its source commit and course session."""
import argparse
import json
import shutil
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("session_file", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
shutil.copytree(root / "app", args.destination, dirs_exist_ok=True)
config = args.destination / "config.js"
config.write_text(
    "export const API = 'https://hq.mega.dev/challenges/show-me-when/api';\n"
    f"export const SESSION = {json.dumps(args.session_file.read_text().strip())};\n"
)
index = args.destination / "index.html"
index.write_text(index.read_text().replace("development", sha))
