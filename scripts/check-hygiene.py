#!/usr/bin/env python3
"""Code hygiene, 300-line cap, secret & privacy leak scanner for Folio (stdlib, Python 3.9+)."""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
SRC_EXTS = {".ts", ".tsx", ".css"}
TEXT_EXTS = {
    ".ts",
    ".tsx",
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".json",
    ".html",
    ".md",
    ".txt",
    ".py",
    ".sh",
    ".yml",
    ".yaml",
}
ROOT_FILES = (
    "README.md",
    "DEVPOST_SUBMISSION.md",
    "DESIGN.md",
    "AGENTS.md",
    "MEMORY.md",
    "index.html",
    "package.json",
    "vite.config.ts",
    "tsconfig.json",
    "tsconfig.test.json",
    "vercel.json",
    "public/theme-init.js",
    ".gitignore",
)
MAX_LINES = 300
SKIP_DIRS = {"node_modules", "dist", "__pycache__", ".git"}

SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"sk-[A-Za-z0-9_-]{20,}"), "Potential API secret key (sk-*)"),
    (re.compile(r"AIza[0-9A-Za-z_-]{35}"), "Potential Google API key (AIza*)"),
    (re.compile(r"ghp_[A-Za-z0-9]{30,}"), "Potential GitHub token (ghp_*)"),
    (re.compile(r"github_pat_[A-Za-z0-9_]{20,}"), "Potential GitHub fine-grained token (github_pat_*)"),
]

# Construct private-token regexes via concatenation so this script never self-flags.
_LOCAL_MAC_PATH = "/Us" + "ers/" + "[A-Za-z0-9._-]+"
_BLOCKED_NAMES = (
    "Jor" + "dan[-_ ]?(?:Work)?Space|"
    + "Jor" + "dan|"
    + "jou" + "rdes|"
    + "UT" + "2J"
)

PRIVACY_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(_LOCAL_MAC_PATH), "Hardcoded local macOS user path"),
    (re.compile(_BLOCKED_NAMES, re.I), "Blocked private name or workspace reference"),
]


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def scan_text(rel_label: str, text: str, errors: list[str]) -> None:
    """Scan file contents for all occurrences of secrets and privacy leaks."""
    for rx, label in SECRET_PATTERNS + PRIVACY_PATTERNS:
        for m in rx.finditer(text):
            ln = line_of(text, m.start())
            errors.append(f"HYGIENE_LEAK ({label}): {rel_label}:{ln}")


def scan_relative_paths(errors: list[str]) -> int:
    """Scan all non-skipped relative directory and file paths across the repo."""
    checked = 0
    seen: set[tuple[str, str]] = set()
    for path in sorted(ROOT.rglob("*")):
        rel_parts = path.relative_to(ROOT).parts
        if any(part in SKIP_DIRS for part in rel_parts):
            continue
        rel = path.relative_to(ROOT).as_posix()
        checked += 1
        for rx, label in SECRET_PATTERNS + PRIVACY_PATTERNS:
            for _m in rx.finditer(rel):
                key = (rel, label)
                if key in seen:
                    continue
                seen.add(key)
                errors.append(f"HYGIENE_PATH_LEAK ({label}): {rel}")
    return checked


def iter_dir_files(directory: pathlib.Path, exts: set[str]) -> list[pathlib.Path]:
    if not directory.is_dir():
        return []
    result: list[pathlib.Path] = []
    for path in sorted(directory.rglob("*")):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.relative_to(directory).parts):
            continue
        if path.suffix.lower() in exts:
            result.append(path)
    return result


def main() -> int:
    errors: list[str] = []
    src_checked = 0
    leak_checked = 0

    for path in iter_dir_files(SRC_DIR, SRC_EXTS):
        src_checked += 1
        leak_checked += 1
        text = path.read_text(encoding="utf-8", errors="replace")
        rel = path.relative_to(ROOT).as_posix()
        line_count = len(text.splitlines())
        if line_count > MAX_LINES:
            errors.append(f"LINE_CAP: {rel} has {line_count} lines (max {MAX_LINES})")
        scan_text(rel, text, errors)

    for path in iter_dir_files(ROOT / "scripts", TEXT_EXTS):
        leak_checked += 1
        text = path.read_text(encoding="utf-8", errors="replace")
        scan_text(path.relative_to(ROOT).as_posix(), text, errors)

    for path in iter_dir_files(ROOT / ".agents", TEXT_EXTS):
        leak_checked += 1
        text = path.read_text(encoding="utf-8", errors="replace")
        scan_text(path.relative_to(ROOT).as_posix(), text, errors)

    for rel_name in ROOT_FILES:
        path = ROOT / rel_name
        if not path.is_file():
            continue
        leak_checked += 1
        text = path.read_text(encoding="utf-8", errors="replace")
        scan_text(rel_name, text, errors)

    paths_checked = scan_relative_paths(errors)

    if errors:
        print(
            f"HYGIENE_FAIL ({len(errors)} issue(s); "
            f"{src_checked} src files, {leak_checked} content files, {paths_checked} paths scanned):"
        )
        for err in errors:
            print(f"  - {err}")
        return 1

    print(
        f"HYGIENE_PASS: {src_checked} src file(s) <= {MAX_LINES} lines, "
        f"{leak_checked} file(s) & {paths_checked} path(s) scanned for secrets/privacy leaks, 0 issues."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
