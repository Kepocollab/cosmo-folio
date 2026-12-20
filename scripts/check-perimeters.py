#!/usr/bin/env python3
"""Folio architectural, accessibility & motion perimeter guard (stdlib, Python 3.9+)."""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ERRORS: list[str] = []

REGEX_PREFIX = {
    "return",
    "typeof",
    "instanceof",
    "in",
    "of",
    "new",
    "delete",
    "void",
    "throw",
    "case",
    "do",
    "else",
    "yield",
    "await",
    "export",
    "default",
}
REGEX_AFTER = set("([{,;:=!?&|+-*%^~<")

_JS_CACHE: dict[str, tuple[str, str, str]] = {}

DATE_INPUT_RE = re.compile(
    r"<input\b(?:=>|[^>])*?\btype\s*=\s*(?:\"date\"|'date'|\{\s*(?:\"date\"|'date')\s*\})"
)
SELECT_TAG_RE = re.compile(r"<select(?:\s|>|/)")
TS_DIRECTIVE_RE = re.compile(r"@ts-(?:ignore|nocheck)\b")
ANY_TYPE_RE = re.compile(
    r":\s*any\b|\bas\s+any\b|[<,]\s*any\s*(?=[>,]|\|(?!\|)|&(?!&))|\bany\s*\[\s*\]|(?<!\|)\|\s*any\b|(?<!&)\&\s*any\b|(?::\s*|\bas\s+|<\s*|,\s*)\(\s*any\s*\)"
)
OUTLINE_AUTO_RE = re.compile(r"outline\s*:\s*auto\b", re.I)
TRANSITION_DECL_RE = re.compile(r"\btransition(?:-property)?\s*:\s*([^;{}]+)", re.I)
TRANSITION_ALL_RE = re.compile(r"\btransition\s*:\s*all\b", re.I)
GRID_ROWS_PROP_RE = re.compile(r"\bgrid-template-rows\b", re.I)
LAYOUT_ID_RE = re.compile(r"\blayoutId\s*(?:=|:)")
ANIMATE_PRESENCE_OPEN_RE = re.compile(r"<AnimatePresence\b")
MODE_WAIT_RE = re.compile(
    r"\bmode\s*=\s*(?:\"wait\"|'wait'|\{\s*(?:\"wait\"|'wait')\s*\})"
)
HEIGHT_AUTO_RE = re.compile(r"\bheight\s*:\s*(?:\"auto\"|'auto')")
DANGEROUS_HTML_RE = re.compile(r"\bdangerouslySetInnerHTML\b")
INNER_HTML_RE = re.compile(r"\.innerHTML\s*(?:\+=|=)(?!=)")
OUTER_HTML_RE = re.compile(r"\.outerHTML\s*(?:\+=|=)(?!=)")
INSERT_ADJACENT_HTML_RE = re.compile(r"\.insertAdjacentHTML\s*\(")
EVAL_CALL_RE = re.compile(r"(?<![.$\w])eval\s*\(")
NEW_FUNCTION_RE = re.compile(r"\bnew\s+Function\b")
DOCUMENT_WRITE_RE = re.compile(r"\bdocument\.write(?:ln)?\s*\(")
WINDOW_OPEN_RE = re.compile(r"\bwindow\.open\s*\(")
JS_PROTO_RE = re.compile(r"[\"'`]\s*javascript\s*:", re.I)
VBSCRIPT_PROTO_RE = re.compile(r"[\"'`]\s*vbscript\s*:", re.I)
DATA_HTML_RE = re.compile(r"[\"'`]\s*data\s*:\s*text\/html", re.I)


def rel(path: pathlib.Path) -> str:
    return path.resolve().relative_to(ROOT).as_posix()


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def add_error(rule: str, path: pathlib.Path, line: int, msg: str) -> None:
    ERRORS.append(f"ERROR {rel(path)}:{line} [{rule}] {msg}")


def is_test_file(path: pathlib.Path) -> bool:
    return ".test." in path.name or ".spec." in path.name


def files_under(base: str, exts: set[str]) -> list[pathlib.Path]:
    root = ROOT / base
    if not root.is_dir():
        return []
    return sorted(
        p
        for p in root.rglob("*")
        if p.is_file() and p.suffix in exts and not is_test_file(p)
    )


def test_files_under(base: str, exts: set[str]) -> list[pathlib.Path]:
    root = ROOT / base
    if not root.is_dir():
        return []
    return sorted(
        p
        for p in root.rglob("*")
        if p.is_file() and p.suffix in exts and is_test_file(p)
    )


def scan_js(text: str, mask_strings: bool = False) -> str:
    """Blank JS/TS comments (and optionally string/template/regex literals), keeping newlines."""
    out = list(text)
    n = len(text)
    i = 0
    last = "start"

    def blank(a: int, b: int) -> None:
        for k in range(a, min(b, n)):
            if out[k] != "\n":
                out[k] = " "

    while i < n:
        ch = text[i]
        if ch.isspace():
            i += 1
            continue
        if ch in "\"'`":
            j = i + 1
            while j < n and (ch == "`" or text[j] != "\n"):
                if text[j] == "\\":
                    j += 2
                elif text[j] == ch:
                    j += 1
                    break
                else:
                    j += 1
            if mask_strings:
                blank(i, j)
            i, last = j, "value"
            continue
        if ch == "/" and text.startswith("//", i):
            j = text.find("\n", i)
            j = n if j < 0 else j
            blank(i, j)
            i = j
            continue
        if ch == "/" and text.startswith("/*", i):
            j = text.find("*/", i + 2)
            j = n if j < 0 else j + 2
            blank(i, j)
            i = j
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == ">":
            i += 1
            continue
        if (
            ch == "/"
            and last != "<"
            and (last in ("start", "=>") or last in REGEX_PREFIX or last in REGEX_AFTER)
        ):
            j = i + 1
            in_class = False
            while j < n and text[j] != "\n":
                c = text[j]
                if c == "\\":
                    j += 2
                    continue
                if c == "[":
                    in_class = True
                elif c == "]":
                    in_class = False
                elif c == "/" and not in_class:
                    j += 1
                    break
                j += 1
            while j < n and text[j].isalpha():
                j += 1
            if mask_strings:
                blank(i, j)
            i, last = j, "value"
            continue
        if ch.isalpha() or ch in "_$":
            j = i + 1
            while j < n and (text[j].isalnum() or text[j] in "_$"):
                j += 1
            last = text[i:j]
            i = j
            continue
        if ch == "=" and i + 1 < n and text[i + 1] == ">":
            i, last = i + 2, "=>"
            continue
        last = "value" if ch in ")]}" else ch
        i += 1
    return "".join(out)


def js_texts(path: pathlib.Path) -> tuple[str, str, str]:
    key = str(path)
    if key not in _JS_CACHE:
        raw = path.read_text(encoding="utf-8", errors="replace")
        _JS_CACHE[key] = (raw, scan_js(raw, False), scan_js(raw, True))
    return _JS_CACHE[key]


def strip_css(text: str) -> str:
    return re.sub(
        r"/\*.*?\*/",
        lambda m: re.sub(r"[^\n]", " ", m.group(0)),
        text,
        flags=re.S,
    )


def find_jsx_tag_end(code: str, start: int) -> int:
    """Return index right after the closing '>' of a JSX opening tag, respecting braces and '=>'."""
    brace_depth = 0
    i = start
    n = len(code)
    while i < n:
        ch = code[i]
        if ch == "{":
            brace_depth += 1
        elif ch == "}":
            if brace_depth > 0:
                brace_depth -= 1
        elif ch == "=" and i + 1 < n and code[i + 1] == ">":
            i += 2
            continue
        elif ch == ">" and brace_depth == 0:
            return i + 1
        i += 1
    return n


def check_native_select() -> None:
    for path in files_under("src", {".tsx"}):
        _, _, code = js_texts(path)
        for m in SELECT_TAG_RE.finditer(code):
            add_error(
                "NO_NATIVE_SELECT",
                path,
                line_of(code, m.start()),
                "native <select> forbidden; use AppSelect",
            )


def check_native_date_input() -> None:
    for path in files_under("src", {".tsx"}):
        _, cf, code = js_texts(path)
        for m in DATE_INPUT_RE.finditer(cf):
            if code[m.start()] == "<":
                add_error(
                    "NO_NATIVE_DATE_INPUT",
                    path,
                    line_of(cf, m.start()),
                    'native <input type="date"> forbidden; use DatePickerPopover',
                )


def check_ts_ignore_or_any() -> None:
    for path in files_under("src", {".ts", ".tsx"}):
        if path.name.endswith(".d.ts"):
            continue
        raw, _, code = js_texts(path)
        for m in TS_DIRECTIVE_RE.finditer(raw):
            add_error(
                "NO_TS_IGNORE_OR_ANY",
                path,
                line_of(raw, m.start()),
                f"{m.group(0)} forbidden",
            )
        for m in ANY_TYPE_RE.finditer(code):
            add_error(
                "NO_TS_IGNORE_OR_ANY",
                path,
                line_of(code, m.start()),
                "explicit any type forbidden",
            )


def check_outline_auto() -> None:
    for path in files_under("src", {".css"}):
        clean = strip_css(path.read_text(encoding="utf-8", errors="replace"))
        for m in OUTLINE_AUTO_RE.finditer(clean):
            add_error(
                "NO_OUTLINE_AUTO",
                path,
                line_of(clean, m.start()),
                "outline: auto forbidden; use a neutral :focus-visible ring",
            )


def check_css_transitions() -> None:
    for path in files_under("src", {".css"}):
        clean = strip_css(path.read_text(encoding="utf-8", errors="replace"))
        for m in TRANSITION_ALL_RE.finditer(clean):
            add_error(
                "NO_CSS_TRANSITION_ALL",
                path,
                line_of(clean, m.start()),
                "transition: all forbidden; list explicit compositor properties",
            )
        for m in TRANSITION_DECL_RE.finditer(clean):
            gm = GRID_ROWS_PROP_RE.search(m.group(1))
            if gm:
                add_error(
                    "NO_GRID_ROW_TRANSITION",
                    path,
                    line_of(clean, m.start(1) + gm.start()),
                    "grid-template-rows inside transition forbidden; use compositor-only reveal",
                )


def check_layout_id() -> None:
    for path in files_under("src", {".ts", ".tsx"}):
        _, _, code = js_texts(path)
        for m in LAYOUT_ID_RE.finditer(code):
            add_error(
                "NO_LAYOUT_ID",
                path,
                line_of(code, m.start()),
                "layoutId prop forbidden; use transform-based sliding pill transitions",
            )


def check_animate_presence_wait() -> None:
    for path in files_under("src", {".tsx"}):
        _, cf, code = js_texts(path)
        for m in ANIMATE_PRESENCE_OPEN_RE.finditer(cf):
            if code[m.start()] != "<":
                continue
            tag_end = find_jsx_tag_end(code, m.start())
            tag_slice = cf[m.start() : tag_end]
            wm = MODE_WAIT_RE.search(tag_slice)
            if wm:
                add_error(
                    "NO_ANIMATE_PRESENCE_WAIT",
                    path,
                    line_of(cf, m.start() + wm.start()),
                    'AnimatePresence mode="wait" forbidden; use simultaneous cross-fade or CSS exit',
                )


def check_height_auto_motion() -> None:
    # Strip comments first (and skip CSS files such as print media queries).
    for path in files_under("src", {".ts", ".tsx"}):
        _, cf, code = js_texts(path)
        for m in HEIGHT_AUTO_RE.finditer(cf):
            if code[m.start()] == "h":
                add_error(
                    "NO_HEIGHT_AUTO_MOTION",
                    path,
                    line_of(cf, m.start()),
                    'height: "auto" forbidden in TS/TSX motion props; use compositor-only opacity + translate3d reveal (zero grid-template-rows)',
                )


def check_security_sinks() -> None:
    code_sinks = (
        (DANGEROUS_HTML_RE, "dangerouslySetInnerHTML forbidden"),
        (INNER_HTML_RE, ".innerHTML assignment forbidden"),
        (OUTER_HTML_RE, ".outerHTML assignment forbidden"),
        (INSERT_ADJACENT_HTML_RE, ".insertAdjacentHTML() forbidden"),
        (EVAL_CALL_RE, "eval() forbidden"),
        (NEW_FUNCTION_RE, "new Function forbidden"),
        (DOCUMENT_WRITE_RE, "document.write() forbidden"),
        (WINDOW_OPEN_RE, "window.open() forbidden"),
    )
    proto_sinks = (
        (JS_PROTO_RE, "javascript: URL forbidden"),
        (VBSCRIPT_PROTO_RE, "vbscript: URL forbidden"),
        (DATA_HTML_RE, "data:text/html URL forbidden"),
    )
    for path in files_under("src", {".ts", ".tsx"}):
        _, cf, code = js_texts(path)
        for regex, msg in code_sinks:
            for m in regex.finditer(code):
                add_error("NO_SECURITY_SINK", path, line_of(code, m.start()), msg)
        for regex, msg in proto_sinks:
            for m in regex.finditer(cf):
                add_error("NO_SECURITY_SINK", path, line_of(cf, m.start()), msg)


def check_test_files() -> None:
    test_sinks = (
        (DANGEROUS_HTML_RE, "dangerouslySetInnerHTML forbidden"),
        (INNER_HTML_RE, ".innerHTML assignment forbidden"),
        (OUTER_HTML_RE, ".outerHTML assignment forbidden"),
        (INSERT_ADJACENT_HTML_RE, ".insertAdjacentHTML() forbidden"),
        (EVAL_CALL_RE, "eval() forbidden"),
        (NEW_FUNCTION_RE, "new Function forbidden"),
        (DOCUMENT_WRITE_RE, "document.write() forbidden"),
    )
    for path in test_files_under("src", {".ts", ".tsx"}):
        raw, _, code = js_texts(path)
        for m in TS_DIRECTIVE_RE.finditer(raw):
            add_error(
                "NO_TS_IGNORE_OR_ANY",
                path,
                line_of(raw, m.start()),
                f"{m.group(0)} forbidden",
            )
        for regex, msg in test_sinks:
            for m in regex.finditer(code):
                add_error("NO_SECURITY_SINK", path, line_of(code, m.start()), msg)


def main() -> int:
    for check in (
        check_native_select,
        check_native_date_input,
        check_ts_ignore_or_any,
        check_outline_auto,
        check_css_transitions,
        check_layout_id,
        check_animate_presence_wait,
        check_height_auto_motion,
        check_security_sinks,
        check_test_files,
    ):
        check()

    if ERRORS:
        for line in ERRORS:
            print(line)
        print(f"PERIMETERS_FAIL: {len(ERRORS)} error(s).")
        return 1

    checked = len(files_under("src", {".ts", ".tsx", ".css"}))
    test_checked = len(test_files_under("src", {".ts", ".tsx"}))
    print(f"PERIMETERS_PASS: {checked} non-test src file(s) and {test_checked} test file(s) checked, 0 error(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
