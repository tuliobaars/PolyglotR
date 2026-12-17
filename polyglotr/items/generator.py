"""Template- and AST-driven offline assessment item generator.

Generates cloze, definition-matching, code-output, bug-spotting, and
cross-language drill items with same-category distractors, 3PL IRT parameters,
and SHA-256 provenance pointers.
"""

from __future__ import annotations

import ast
import hashlib
import random
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

from polyglotr.assessment.penalization import guess_c
from polyglotr.ingest.docs import IngestedDocument
from polyglotr.ingest.repo import CodeSymbol, RepoAnalysis
from polyglotr.study.synthesis import extract_keyphrases_tfidf


def _stable_id(prefix: str, seed_text: str) -> str:
    h = hashlib.sha256(seed_text.encode("utf-8", errors="replace")).hexdigest()[:8].upper()
    return f"{prefix}-{h}"


def _shuffle_options(
    correct: str, distractors: Sequence[str], seed_key: str
) -> Tuple[List[str], int]:
    """Deterministically shuffle correct option with up to 3 unique distractors."""
    uniq: List[str] = []
    seen = {correct.strip().lower()}
    for d in distractors:
        ds = str(d).strip()
        if ds and ds.lower() not in seen:
            seen.add(ds.lower())
            uniq.append(ds)
        if len(uniq) == 3:
            break
    opts = [correct] + uniq
    rng = random.Random(int(hashlib.sha256(seed_key.encode("utf-8")).hexdigest()[:8], 16))
    rng.shuffle(opts)
    return opts, opts.index(correct)


def generate_definition_items(
    docs: Sequence[IngestedDocument], max_items: int = 12
) -> List[Dict[str, Any]]:
    """Generate definition-matching single-choice items with same-category distractors."""
    all_defs: List[Dict[str, Any]] = []
    for doc in docs:
        for d in doc.definitions:
            all_defs.append({**d, "category_id": doc.title.lower().replace(" ", "_")[:32]})
    if len(all_defs) < 2:
        return []

    items: List[Dict[str, Any]] = []
    for idx, d in enumerate(all_defs[:max_items]):
        cat = d["category_id"]
        same_cat = [x["definition"] for j, x in enumerate(all_defs) if j != idx and x["category_id"] == cat]
        other_cat = [x["definition"] for j, x in enumerate(all_defs) if j != idx and x["category_id"] != cat]
        distractors = (same_cat + other_cat)[:3]
        if not distractors:
            continue
        opts, ans = _shuffle_options(d["definition"], distractors, f"def:{d['term']}")
        items.append(
            {
                "id": _stable_id("DEF", f"{d['term']}:{d['definition']}"),
                "type": "single",
                "status": "active",
                "category_id": cat,
                "topic": d.get("heading") or "Definitions",
                "difficulty": "Easy",
                "prompt": f"Which statement best defines '{d['term']}'?",
                "options": opts,
                "answer": ans,
                "explanation": f"{d['term']}: {d['definition']} (Source: {d['provenance']['citation']})",
                "irt_a": 1.25,
                "irt_b": -0.6,
                "irt_c": guess_c("single", len(opts)),
                "provenance": d["provenance"],
            }
        )
    return items


def generate_cloze_items(
    docs: Sequence[IngestedDocument], max_items: int = 12
) -> List[Dict[str, Any]]:
    """Generate cloze fill-in-the-blank items masking TF-IDF keyphrases."""
    all_chunks = [c for d in docs for c in d.chunks if c.kind in ("paragraph", "page")]
    if not all_chunks:
        return []
    kps = extract_keyphrases_tfidf(all_chunks, top_k=30)
    terms = [kp["term"] for kp in kps if len(kp["term"]) >= 4]
    if len(terms) < 4:
        return []

    items: List[Dict[str, Any]] = []
    used_terms: set = set()
    for ch in all_chunks:
        if len(items) >= max_items:
            break
        sents = re.split(r"(?<=[.!?])\s+", ch.text)
        for sent in sents:
            if len(items) >= max_items:
                break
            if len(sent) < 40 or len(sent) > 260:
                continue
            for term in terms:
                if term in used_terms:
                    continue
                m = re.search(rf"\b({re.escape(term)})\b", sent, flags=re.IGNORECASE)
                if not m:
                    continue
                matched = m.group(1)
                blanked = sent[: m.start()] + "______" + sent[m.end() :]
                distractors = [t for t in terms if t.lower() != matched.lower()][:6]
                opts, ans = _shuffle_options(matched, distractors, f"cloze:{blanked}")
                if len(opts) < 2:
                    continue
                used_terms.add(term)
                cat = ch.heading.lower().replace(" ", "_")[:32] or "concepts"
                items.append(
                    {
                        "id": _stable_id("CLZ", blanked),
                        "type": "single",
                        "status": "active",
                        "category_id": cat,
                        "topic": ch.heading,
                        "difficulty": "Moderate",
                        "prompt": f"Fill in the blank:\n{blanked}",
                        "options": opts,
                        "answer": ans,
                        "explanation": f"Original sentence: '{sent}' (Source: {ch.provenance.citation()})",
                        "irt_a": 1.3,
                        "irt_b": 0.1,
                        "irt_c": guess_c("single", len(opts)),
                        "provenance": ch.provenance.to_dict(),
                    }
                )
                break
    return items


def _safe_eval_expr(node: ast.AST, env: Dict[str, Any]) -> Any:
    """Strictly safe pure-AST evaluator (no exec, no builtins, no I/O)."""
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, ast.Name):
        if node.id in env:
            return env[node.id]
        raise ValueError("unknown var")
    if isinstance(node, ast.BinOp):
        l = _safe_eval_expr(node.left, env)
        r = _safe_eval_expr(node.right, env)
        if isinstance(node.op, ast.Add):
            return l + r
        if isinstance(node.op, ast.Sub):
            return l - r
        if isinstance(node.op, ast.Mult):
            return l * r
        if isinstance(node.op, ast.FloorDiv) and r != 0:
            return l // r
        if isinstance(node.op, ast.Mod) and r != 0:
            return l % r
        raise ValueError("unsupported op")
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        return -_safe_eval_expr(node.operand, env)
    if isinstance(node, ast.List):
        return [_safe_eval_expr(e, env) for e in node.elts]
    raise ValueError("unsupported node")


def generate_code_output_items(
    repo: Optional[RepoAnalysis], max_items: int = 8
) -> List[Dict[str, Any]]:
    """Generate code-output prediction drills from pure Python AST functions."""
    if not repo:
        return []
    items: List[Dict[str, Any]] = []
    for sym in repo.symbols:
        if len(items) >= max_items:
            break
        if sym.language != "python" or sym.kind != "function":
            continue
        try:
            tree = ast.parse(sym.body_snippet)
        except SyntaxError:
            continue
        fn = next((n for n in tree.body if isinstance(n, ast.FunctionDef)), None)
        if fn is None or not fn.args.args or len(fn.args.args) > 2:
            continue
        ret = next((n for n in fn.body if isinstance(n, ast.Return) and n.value is not None), None)
        if ret is None:
            continue
        arg_names = [a.arg for a in fn.args.args]
        sample_vals = [3, 2][: len(arg_names)]
        env = dict(zip(arg_names, sample_vals))
        try:
            val = _safe_eval_expr(ret.value, env)
        except Exception:
            continue
        if not isinstance(val, (int, float)) or isinstance(val, bool):
            continue
        correct_str = str(val)
        distractors = [str(val + 1), str(val - 1), str(val * 2 if val != 0 else 4)]
        call_str = f"{sym.name}({', '.join(str(v) for v in sample_vals)})"
        opts, ans = _shuffle_options(correct_str, distractors, f"out:{call_str}")
        items.append(
            {
                "id": _stable_id("OUT", f"{sym.source_file}:{sym.name}:{call_str}"),
                "type": "single",
                "status": "active",
                "category_id": "python",
                "topic": "Code Output",
                "difficulty": "Moderate",
                "prompt": f"What does `{call_str}` return?",
                "code": sym.body_snippet,
                "code_lang": "python",
                "options": opts,
                "answer": ans,
                "explanation": f"`{call_str}` evaluates to `{correct_str}` (Source: {sym.provenance.citation()}).",
                "irt_a": 1.35,
                "irt_b": 0.3,
                "irt_c": guess_c("single", len(opts)),
                "provenance": sym.provenance.to_dict(),
            }
        )
    return items


def generate_bug_spotting_items(
    repo: Optional[RepoAnalysis], max_items: int = 8
) -> List[Dict[str, Any]]:
    """Generate AST-driven bug-spotting items by injecting deterministic semantic defects."""
    if not repo:
        return []
    mutations = [
        ("==", "!=", "Inverted equality check (`==` changed to `!=`)"),
        ("<=", "<", "Off-by-one boundary condition (`<=` changed to `<`)"),
        (">=", ">", "Off-by-one boundary condition (`>=` changed to `>`)"),
        ("return ", "pass # BUG: missing return of ", "Missing return statement (function returns None)"),
        (" + ", " - ", "Wrong arithmetic operator (`+` changed to `-`)"),
    ]
    all_reasons = [m[2] for m in mutations]
    items: List[Dict[str, Any]] = []
    for sym in repo.symbols:
        if len(items) >= max_items:
            break
        if sym.language != "python" or sym.kind != "function":
            continue
        for old, new, reason in mutations:
            if old in sym.body_snippet:
                buggy = sym.body_snippet.replace(old, new, 1)
                distractors = [r for r in all_reasons if r != reason][:3]
                opts, ans = _shuffle_options(reason, distractors, f"bug:{sym.name}:{reason}")
                items.append(
                    {
                        "id": _stable_id("BUG", f"{sym.source_file}:{sym.name}:{old}"),
                        "type": "single",
                        "status": "active",
                        "category_id": "python",
                        "topic": "Bug Spotting",
                        "difficulty": "Advanced",
                        "prompt": f"Spot the injected defect in `{sym.name}`:",
                        "code": buggy,
                        "code_lang": "python",
                        "options": opts,
                        "answer": ans,
                        "explanation": f"{reason}. Compare with verified source at {sym.provenance.citation()}.",
                        "irt_a": 1.45,
                        "irt_b": 0.9,
                        "irt_c": guess_c("single", len(opts)),
                        "provenance": sym.provenance.to_dict(),
                    }
                )
                break
    return items


def generate_cross_language_items(
    repo: Optional[RepoAnalysis], max_items: int = 8
) -> List[Dict[str, Any]]:
    """Generate cross-language idiom comparison drills across detected languages."""
    if not repo or not repo.idioms:
        return []
    items: List[Dict[str, Any]] = []
    all_sigs = [
        f"[{sym.language}] {sym.signature}"
        for sym in repo.symbols
    ]
    for idiom in repo.idioms[:max_items]:
        langs = sorted(idiom.examples.keys())
        if len(langs) < 2:
            continue
        src_lang, tgt_lang = langs[0], langs[1]
        src_ex = idiom.examples[src_lang][0]
        tgt_ex = idiom.examples[tgt_lang][0]
        correct = f"[{tgt_lang}] {tgt_ex['signature']}"
        distractors = [
            s for s in all_sigs if s != correct and s != f"[{src_lang}] {src_ex['signature']}"
        ][:3]
        if len(distractors) < 1:
            distractors = [
                f"[{tgt_lang}] noop_placeholder()",
                f"[{tgt_lang}] exit_program()",
                f"[{tgt_lang}] sleep_forever()",
            ]
        opts, ans = _shuffle_options(correct, distractors, f"xlang:{idiom.concept}:{tgt_lang}")
        items.append(
            {
                "id": _stable_id("XLG", f"{idiom.concept}:{src_lang}:{tgt_lang}"),
                "type": "single",
                "status": "active",
                "category_id": "cross_language",
                "topic": idiom.concept,
                "difficulty": "Moderate",
                "prompt": (
                    f"In {src_lang.upper()}, `{src_ex['signature']}` implements '{idiom.concept}'. "
                    f"Which {tgt_lang.upper()} symbol implements the equivalent idiom?"
                ),
                "options": opts,
                "answer": ans,
                "explanation": f"{idiom.description} Verified at {tgt_ex['citation']}.",
                "irt_a": 1.35,
                "irt_b": 0.5,
                "irt_c": guess_c("single", len(opts)),
                "provenance": {"citation": tgt_ex["citation"]},
            }
        )
    return items


def generate_item_bank(
    docs: Sequence[IngestedDocument] = (),
    repo: Optional[RepoAnalysis] = None,
) -> List[Dict[str, Any]]:
    """Generate a unified offline assessment item bank from documents and code."""
    bank: List[Dict[str, Any]] = []
    bank.extend(generate_definition_items(docs))
    bank.extend(generate_cloze_items(docs))
    bank.extend(generate_code_output_items(repo))
    bank.extend(generate_bug_spotting_items(repo))
    bank.extend(generate_cross_language_items(repo))
    return bank
