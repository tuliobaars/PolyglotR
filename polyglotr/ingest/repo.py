"""Multi-language code repository analyzer (Python AST + R, SAS, SQL, JS, C/C++).

Extracts function/class/proc/macro signatures, docstrings/comments, call graphs,
cross-language idioms, and SHA-256 provenance pointers — 100% offline.
"""

from __future__ import annotations

import ast
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from polyglotr.reporting.traceability import ProvenancePointer, make_pointer

EXT_LANG: Dict[str, str] = {
    ".py": "python",
    ".r": "r",
    ".sas": "sas",
    ".sql": "sql",
    ".js": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".jsx": "javascript",
    ".c": "c",
    ".h": "c",
    ".cpp": "cpp",
    ".cc": "cpp",
    ".cxx": "cpp",
    ".hpp": "cpp",
}

SKIP_DIRS = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    "dist",
    "build",
    ".mypy_cache",
}


@dataclass
class CodeSymbol:
    """A parsed function, class, method, macro, procedure, or table definition."""

    name: str
    kind: str  # function, class, method, macro, proc, table, view
    language: str
    signature: str
    docstring: str
    calls: List[str]
    source_file: str
    line_start: int
    line_end: int
    body_snippet: str
    provenance: ProvenancePointer

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "kind": self.kind,
            "language": self.language,
            "signature": self.signature,
            "docstring": self.docstring,
            "calls": self.calls,
            "source_file": self.source_file,
            "line_start": self.line_start,
            "line_end": self.line_end,
            "body_snippet": self.body_snippet,
            "provenance": self.provenance.to_dict(),
        }


@dataclass
class CrossLanguageIdiom:
    """Detected cross-language concept comparison (e.g., group_by / PROC MEANS / GROUP BY)."""

    concept: str
    description: str
    examples: Dict[str, List[Dict[str, Any]]] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "concept": self.concept,
            "description": self.description,
            "examples": self.examples,
        }


@dataclass
class RepoAnalysis:
    """Aggregated structural analysis of a multi-language codebase."""

    root: str
    languages: Dict[str, int]
    symbols: List[CodeSymbol]
    call_graph: Dict[str, List[str]]
    idioms: List[CrossLanguageIdiom]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "root": self.root,
            "languages": self.languages,
            "symbols": [s.to_dict() for s in self.symbols],
            "call_graph": self.call_graph,
            "idioms": [i.to_dict() for i in self.idioms],
        }


def detect_language(path: str | Path) -> Optional[str]:
    return EXT_LANG.get(Path(path).suffix.lower())


def _line_spans(text: str) -> List[Tuple[int, int, str]]:
    out: List[Tuple[int, int, str]] = []
    pos = 0
    for raw in text.splitlines(keepends=True):
        blen = len(raw.encode("utf-8", errors="replace"))
        out.append((pos, pos + blen, raw.rstrip("\r\n")))
        pos += blen
    return out


def _span_bytes(spans: List[Tuple[int, int, str]], l_start: int, l_end: int) -> Tuple[int, int]:
    if not spans:
        return 0, 0
    s_i = max(0, min(len(spans) - 1, l_start - 1))
    e_i = max(s_i, min(len(spans) - 1, l_end - 1))
    return spans[s_i][0], spans[e_i][1]


def _extract_calls_from_ast(node: ast.AST) -> List[str]:
    calls: List[str] = []
    for sub in ast.walk(node):
        if isinstance(sub, ast.Call):
            fn = sub.func
            if isinstance(fn, ast.Name):
                calls.append(fn.id)
            elif isinstance(fn, ast.Attribute):
                calls.append(fn.attr)
    return sorted(set(calls))


def _analyze_python(text: str, source_file: str) -> List[CodeSymbol]:
    spans = _line_spans(text)
    raw_bytes = text.encode("utf-8", errors="replace")
    try:
        tree = ast.parse(text)
    except SyntaxError:
        return []

    symbols: List[CodeSymbol] = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            args = [a.arg for a in node.args.args]
            prefix = "async def " if isinstance(node, ast.AsyncFunctionDef) else "def "
            sig = f"{prefix}{node.name}({', '.join(args)})"
            doc = ast.get_docstring(node) or ""
            l_start = node.lineno
            l_end = getattr(node, "end_lineno", l_start) or l_start
            b_s, b_e = _span_bytes(spans, l_start, l_end)
            excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
            symbols.append(
                CodeSymbol(
                    name=node.name,
                    kind="function",
                    language="python",
                    signature=sig,
                    docstring=doc.strip(),
                    calls=_extract_calls_from_ast(node),
                    source_file=source_file,
                    line_start=l_start,
                    line_end=l_end,
                    body_snippet=excerpt[:400],
                    provenance=make_pointer(
                        source_file=source_file,
                        excerpt=excerpt,
                        line_start=l_start,
                        line_end=l_end,
                        byte_start=b_s,
                        byte_end=b_e,
                        symbol=node.name,
                    ),
                )
            )
        elif isinstance(node, ast.ClassDef):
            bases = [ast.unparse(b) if hasattr(ast, "unparse") else "" for b in node.bases]
            base_str = f"({', '.join(b for b in bases if b)})" if bases else ""
            sig = f"class {node.name}{base_str}"
            doc = ast.get_docstring(node) or ""
            l_start = node.lineno
            l_end = getattr(node, "end_lineno", l_start) or l_start
            b_s, b_e = _span_bytes(spans, l_start, l_end)
            excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
            symbols.append(
                CodeSymbol(
                    name=node.name,
                    kind="class",
                    language="python",
                    signature=sig,
                    docstring=doc.strip(),
                    calls=_extract_calls_from_ast(node),
                    source_file=source_file,
                    line_start=l_start,
                    line_end=l_end,
                    body_snippet=excerpt[:400],
                    provenance=make_pointer(
                        source_file=source_file,
                        excerpt=excerpt,
                        line_start=l_start,
                        line_end=l_end,
                        byte_start=b_s,
                        byte_end=b_e,
                        symbol=node.name,
                    ),
                )
            )
    symbols.sort(key=lambda s: (s.line_start, s.name))
    return symbols


_CALL_TOKEN_RE = re.compile(r"\b([A-Za-z_][A-Za-z0-9_\.]*)\s*\(")
_STOP_CALLS = {
    "if", "for", "while", "switch", "return", "function", "catch", "sizeof",
    "typeof", "elif", "when", "where", "select", "from", "into", "values",
}


def _preceding_comments(lines: List[str], line_idx: int, prefix: str) -> str:
    docs: List[str] = []
    j = line_idx - 1
    while j >= 0:
        s = lines[j].strip()
        if s.startswith(prefix):
            docs.append(s.lstrip(prefix + "'* ").strip())
            j -= 1
        else:
            break
    docs.reverse()
    return " ".join(docs).strip()


def _find_brace_end(lines: List[str], start_idx: int) -> int:
    depth = 0
    seen_open = False
    for idx in range(start_idx, min(len(lines), start_idx + 200)):
        for ch in lines[idx]:
            if ch == "{":
                depth += 1
                seen_open = True
            elif ch == "}":
                depth -= 1
                if seen_open and depth <= 0:
                    return idx
    return min(len(lines) - 1, start_idx + 10)


def _extract_regex_calls(snippet: str, own_name: str) -> List[str]:
    found = {
        m.group(1)
        for m in _CALL_TOKEN_RE.finditer(snippet)
        if m.group(1).lower() not in _STOP_CALLS and m.group(1) != own_name
    }
    return sorted(found)


def _analyze_r(text: str, source_file: str) -> List[CodeSymbol]:
    spans = _line_spans(text)
    lines = [s[2] for s in spans]
    raw_bytes = text.encode("utf-8", errors="replace")
    pat = re.compile(r"^\s*([A-Za-z_.][A-Za-z0-9_.]*)\s*(?:<-|=)\s*function\s*\(([^)]*)\)")
    symbols: List[CodeSymbol] = []
    for idx, line in enumerate(lines):
        m = pat.match(line)
        if not m:
            continue
        name, params = m.group(1), m.group(2).strip()
        end_idx = _find_brace_end(lines, idx)
        doc = _preceding_comments(lines, idx, "#")
        b_s, b_e = _span_bytes(spans, idx + 1, end_idx + 1)
        excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
        symbols.append(
            CodeSymbol(
                name=name,
                kind="function",
                language="r",
                signature=f"{name} <- function({params})",
                docstring=doc,
                calls=_extract_regex_calls(excerpt, name),
                source_file=source_file,
                line_start=idx + 1,
                line_end=end_idx + 1,
                body_snippet=excerpt[:400],
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=idx + 1,
                    line_end=end_idx + 1,
                    byte_start=b_s,
                    byte_end=b_e,
                    symbol=name,
                ),
            )
        )
    return symbols


def _analyze_sas(text: str, source_file: str) -> List[CodeSymbol]:
    spans = _line_spans(text)
    lines = [s[2] for s in spans]
    raw_bytes = text.encode("utf-8", errors="replace")
    macro_pat = re.compile(r"^\s*%macro\s+([A-Za-z_][A-Za-z0-9_]*)\s*(\([^)]*\))?", re.I)
    proc_pat = re.compile(r"^\s*proc\s+([A-Za-z_][A-Za-z0-9_]*)\b([^;]*);", re.I)
    data_pat = re.compile(r"^\s*data\s+([A-Za-z_][A-Za-z0-9_.]*)\s*;", re.I)
    symbols: List[CodeSymbol] = []

    for idx, line in enumerate(lines):
        m_mac = macro_pat.match(line)
        m_proc = proc_pat.match(line)
        m_data = data_pat.match(line)
        if m_mac:
            name = m_mac.group(1)
            params = m_mac.group(2) or "()"
            end_idx = idx
            for j in range(idx + 1, min(len(lines), idx + 200)):
                if re.search(r"%mend\b", lines[j], re.I):
                    end_idx = j
                    break
            kind, sig = "macro", f"%macro {name}{params}"
        elif m_proc:
            name = f"proc_{m_proc.group(1).lower()}"
            end_idx = idx
            for j in range(idx + 1, min(len(lines), idx + 150)):
                if re.match(r"^\s*(run|quit)\s*;", lines[j], re.I):
                    end_idx = j
                    break
            kind, sig = "proc", f"PROC {m_proc.group(1).upper()}{m_proc.group(2).strip()}"
        elif m_data:
            name = m_data.group(1)
            end_idx = idx
            for j in range(idx + 1, min(len(lines), idx + 150)):
                if re.match(r"^\s*run\s*;", lines[j], re.I):
                    end_idx = j
                    break
            kind, sig = "data_step", f"DATA {name}"
        else:
            continue

        b_s, b_e = _span_bytes(spans, idx + 1, end_idx + 1)
        excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
        doc = _preceding_comments(lines, idx, "*")
        symbols.append(
            CodeSymbol(
                name=name,
                kind=kind,
                language="sas",
                signature=sig,
                docstring=doc,
                calls=_extract_regex_calls(excerpt, name),
                source_file=source_file,
                line_start=idx + 1,
                line_end=end_idx + 1,
                body_snippet=excerpt[:400],
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=idx + 1,
                    line_end=end_idx + 1,
                    byte_start=b_s,
                    byte_end=b_e,
                    symbol=name,
                ),
            )
        )
    return symbols


def _analyze_sql(text: str, source_file: str) -> List[CodeSymbol]:
    spans = _line_spans(text)
    lines = [s[2] for s in spans]
    raw_bytes = text.encode("utf-8", errors="replace")
    pat = re.compile(
        r"^\s*create\s+(?:or\s+replace\s+)?(table|view|function|procedure)\s+(?:if\s+not\s+exists\s+)?([A-Za-z_][A-Za-z0-9_.]*)",
        re.I,
    )
    symbols: List[CodeSymbol] = []
    for idx, line in enumerate(lines):
        m = pat.match(line)
        if not m:
            continue
        kind = m.group(1).lower()
        name = m.group(2)
        end_idx = idx
        for j in range(idx, min(len(lines), idx + 120)):
            if ";" in lines[j]:
                end_idx = j
                break
        b_s, b_e = _span_bytes(spans, idx + 1, end_idx + 1)
        excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
        doc = _preceding_comments(lines, idx, "--")
        symbols.append(
            CodeSymbol(
                name=name,
                kind=kind,
                language="sql",
                signature=line.strip().rstrip(";"),
                docstring=doc,
                calls=_extract_regex_calls(excerpt, name),
                source_file=source_file,
                line_start=idx + 1,
                line_end=end_idx + 1,
                body_snippet=excerpt[:400],
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=idx + 1,
                    line_end=end_idx + 1,
                    byte_start=b_s,
                    byte_end=b_e,
                    symbol=name,
                ),
            )
        )
    return symbols


def _analyze_js(text: str, source_file: str) -> List[CodeSymbol]:
    spans = _line_spans(text)
    lines = [s[2] for s in spans]
    raw_bytes = text.encode("utf-8", errors="replace")
    fn_pat = re.compile(
        r"^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(([^)]*)\)"
    )
    arrow_pat = re.compile(
        r"^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>"
    )
    cls_pat = re.compile(r"^\s*(?:export\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)")
    symbols: List[CodeSymbol] = []
    for idx, line in enumerate(lines):
        m_fn = fn_pat.match(line)
        m_ar = arrow_pat.match(line)
        m_cl = cls_pat.match(line)
        if m_fn:
            name, kind, sig = m_fn.group(1), "function", f"function {m_fn.group(1)}({m_fn.group(2).strip()})"
        elif m_ar:
            name, kind, sig = m_ar.group(1), "function", f"const {m_ar.group(1)} = ({m_ar.group(2).strip()}) =>"
        elif m_cl:
            name, kind, sig = m_cl.group(1), "class", f"class {m_cl.group(1)}"
        else:
            continue
        end_idx = _find_brace_end(lines, idx)
        doc = _preceding_comments(lines, idx, "//")
        b_s, b_e = _span_bytes(spans, idx + 1, end_idx + 1)
        excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
        symbols.append(
            CodeSymbol(
                name=name,
                kind=kind,
                language="javascript",
                signature=sig,
                docstring=doc,
                calls=_extract_regex_calls(excerpt, name),
                source_file=source_file,
                line_start=idx + 1,
                line_end=end_idx + 1,
                body_snippet=excerpt[:400],
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=idx + 1,
                    line_end=end_idx + 1,
                    byte_start=b_s,
                    byte_end=b_e,
                    symbol=name,
                ),
            )
        )
    return symbols


def _analyze_c_cpp(text: str, source_file: str, lang: str) -> List[CodeSymbol]:
    spans = _line_spans(text)
    lines = [s[2] for s in spans]
    raw_bytes = text.encode("utf-8", errors="replace")
    pat = re.compile(
        r"^\s*(?:static\s+|inline\s+|const\s+|unsigned\s+|virtual\s+)*"
        r"([A-Za-z_][A-Za-z0-9_:*&<>]*)\s+([A-Za-z_][A-Za-z0-9_:]*)\s*\(([^;{}]*)\)\s*(?:\{|$)"
    )
    symbols: List[CodeSymbol] = []
    for idx, line in enumerate(lines):
        m = pat.match(line)
        if not m:
            continue
        ret_type, name, params = m.group(1), m.group(2), m.group(3).strip()
        if ret_type in ("if", "for", "while", "switch", "return", "else"):
            continue
        end_idx = _find_brace_end(lines, idx)
        doc = _preceding_comments(lines, idx, "//")
        b_s, b_e = _span_bytes(spans, idx + 1, end_idx + 1)
        excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
        symbols.append(
            CodeSymbol(
                name=name,
                kind="function",
                language=lang,
                signature=f"{ret_type} {name}({params})",
                docstring=doc,
                calls=_extract_regex_calls(excerpt, name),
                source_file=source_file,
                line_start=idx + 1,
                line_end=end_idx + 1,
                body_snippet=excerpt[:400],
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=idx + 1,
                    line_end=end_idx + 1,
                    byte_start=b_s,
                    byte_end=b_e,
                    symbol=name,
                ),
            )
        )
    return symbols


def analyze_file(path: str | Path, text: Optional[str] = None) -> List[CodeSymbol]:
    """Analyze a single source code file in Python, R, SAS, SQL, JS, or C/C++."""
    p = Path(path)
    lang = detect_language(p)
    if lang is None:
        return []
    src = text if text is not None else p.read_text(encoding="utf-8", errors="replace")
    if lang == "python":
        return _analyze_python(src, str(p))
    if lang == "r":
        return _analyze_r(src, str(p))
    if lang == "sas":
        return _analyze_sas(src, str(p))
    if lang == "sql":
        return _analyze_sql(src, str(p))
    if lang == "javascript":
        return _analyze_js(src, str(p))
    if lang in ("c", "cpp"):
        return _analyze_c_cpp(src, str(p), lang)
    return []


_IDIOM_RULES: Tuple[Tuple[str, str, Dict[str, str]], ...] = (
    (
        "Group & Aggregate",
        "Grouping records by key and computing summary statistics across languages.",
        {
            "python": r"\b(groupby|agg|aggregate|Counter)\b",
            "r": r"\b(group_by|summarise|summarize|aggregate|tapply)\b",
            "sas": r"\b(proc\s+means|proc\s+summary|class\s+|by\s+)\b",
            "sql": r"\bgroup\s+by\b",
            "javascript": r"\.reduce\s*\(",
        },
    ),
    (
        "Filtering & Subsetting",
        "Selecting rows or items matching a boolean predicate.",
        {
            "python": r"\b(filter\s*\(|\[.+\s+for\s+.+\s+if\s+)",
            "r": r"\b(filter|subset)\s*\(",
            "sas": r"\b(where\s+|if\s+.+\s+then\s+output)\b",
            "sql": r"\bwhere\b",
            "javascript": r"\.filter\s*\(",
            "c": r"\bif\s*\(",
        },
    ),
    (
        "Joining & Merging",
        "Combining datasets or tables on shared keys.",
        {
            "python": r"\b(merge|join)\s*\(",
            "r": r"\b(left_join|inner_join|full_join|merge)\s*\(",
            "sas": r"\bmerge\s+[A-Za-z_]",
            "sql": r"\b(left|inner|right|full)?\s*join\b",
        },
    ),
    (
        "Missing Value Handling",
        "Detecting, coalescing, or dropping null/NA/missing values.",
        {
            "python": r"\b(isna|isnull|fillna|dropna|is\s+None)\b",
            "r": r"\b(is\.na|na\.rm|coalesce|replace_na)\b",
            "sas": r"\b(missing\s*\(|coalesce\s*\(|nmiss\s*\()\b",
            "sql": r"\b(is\s+null|coalesce\s*\()\b",
            "javascript": r"(\?\?|===\s*null|===\s*undefined)",
        },
    ),
)


def map_cross_language_idioms(
    symbols: Sequence[CodeSymbol],
) -> List[CrossLanguageIdiom]:
    """Detect shared idioms appearing across symbols in one or more languages."""
    idioms: List[CrossLanguageIdiom] = []
    for concept, desc, lang_patterns in _IDIOM_RULES:
        examples: Dict[str, List[Dict[str, Any]]] = {}
        for sym in symbols:
            pat = lang_patterns.get(sym.language)
            if not pat:
                continue
            if re.search(pat, sym.body_snippet, flags=re.IGNORECASE):
                examples.setdefault(sym.language, []).append(
                    {
                        "symbol": sym.name,
                        "signature": sym.signature,
                        "citation": sym.provenance.citation(),
                    }
                )
        if examples:
            idioms.append(
                CrossLanguageIdiom(
                    concept=concept, description=desc, examples=examples
                )
            )
    return idioms


def analyze_repo(root: str | Path, max_files: int = 500) -> RepoAnalysis:
    """Walk a local code repository and analyze all supported source files."""
    root_path = Path(root)
    languages: Dict[str, int] = {}
    symbols: List[CodeSymbol] = []
    call_graph: Dict[str, List[str]] = {}
    count = 0

    for path in sorted(root_path.rglob("*")):
        if count >= max_files:
            break
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if not path.is_file():
            continue
        lang = detect_language(path)
        if lang is None:
            continue
        count += 1
        languages[lang] = languages.get(lang, 0) + 1
        file_syms = analyze_file(path)
        for s in file_syms:
            symbols.append(s)
            call_graph[f"{path.name}:{s.name}"] = s.calls

    idioms = map_cross_language_idioms(symbols)
    return RepoAnalysis(
        root=str(root_path),
        languages=languages,
        symbols=symbols,
        call_graph=call_graph,
        idioms=idioms,
    )
