"""Zero-LLM study synthesis using TF-IDF, TextRank, BM25 & co-occurrence graphs.

Produces grounded summaries, concept dependency graphs, cross-language
comparisons, flashcards, and two-voice study-guide scripts with exact SHA-256
provenance citations.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple

from polyglotr.ingest.docs import DocumentChunk, IngestedDocument
from polyglotr.ingest.repo import CodeSymbol, CrossLanguageIdiom, RepoAnalysis

STOPWORDS = frozenset(
    {
        "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
        "can", "could", "did", "do", "does", "done", "each", "for", "from", "had",
        "has", "have", "he", "her", "here", "him", "his", "how", "i", "if", "in",
        "into", "is", "it", "its", "may", "more", "most", "must", "no", "not",
        "of", "on", "one", "only", "or", "other", "our", "out", "over", "same",
        "she", "should", "so", "some", "such", "than", "that", "the", "their",
        "them", "then", "there", "these", "they", "this", "those", "to", "under",
        "up", "use", "used", "using", "very", "was", "we", "were", "what", "when",
        "where", "which", "while", "who", "will", "with", "would", "you", "your",
    }
)

_TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_\-]{1,}")


def tokenize(text: str) -> List[str]:
    """Deterministic lowercase content tokenizer filtering English stopwords."""
    return [
        tok.lower()
        for tok in _TOKEN_RE.findall(text)
        if len(tok) >= 2 and tok.lower() not in STOPWORDS
    ]


def _split_sentences(text: str) -> List[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if len(p.strip()) >= 20]


class BM25Index:
    """Offline Okapi BM25 ranking index over grounded text passages."""

    def __init__(
        self,
        documents: Sequence[Tuple[str, str, Dict[str, Any]]],
        k1: float = 1.5,
        b: float = 0.75,
    ) -> None:
        self.k1 = k1
        self.b = b
        self.docs: List[Tuple[str, str, Dict[str, Any]]] = list(documents)
        self.doc_tokens: List[List[str]] = [tokenize(d[1]) for d in self.docs]
        self.doc_lens: List[int] = [len(t) for t in self.doc_tokens]
        self.avgdl: float = (
            sum(self.doc_lens) / len(self.doc_lens) if self.doc_lens else 1.0
        )
        self.df: Counter = Counter()
        self.tfs: List[Counter] = []
        for toks in self.doc_tokens:
            tf = Counter(toks)
            self.tfs.append(tf)
            for term in tf:
                self.df[term] += 1
        self.n_docs = len(self.docs)

    def score(self, query: str, idx: int) -> float:
        q_tokens = tokenize(query)
        if not q_tokens or idx >= self.n_docs:
            return 0.0
        dl = self.doc_lens[idx]
        tf = self.tfs[idx]
        total = 0.0
        for term in q_tokens:
            freq = tf.get(term, 0)
            if freq == 0:
                continue
            df = self.df.get(term, 0)
            idf = math.log(1.0 + (self.n_docs - df + 0.5) / (df + 0.5))
            num = freq * (self.k1 + 1.0)
            den = freq + self.k1 * (1.0 - self.b + self.b * (dl / max(self.avgdl, 1e-6)))
            total += idf * (num / den)
        return round(total, 6)

    def search(self, query: str, top_k: int = 5) -> List[Dict[str, Any]]:
        scored = [
            (self.score(query, i), i)
            for i in range(self.n_docs)
        ]
        scored = [x for x in scored if x[0] > 0]
        scored.sort(key=lambda x: (-x[0], x[1]))
        out: List[Dict[str, Any]] = []
        for sc, i in scored[:top_k]:
            doc_id, text, meta = self.docs[i]
            out.append({"id": doc_id, "score": sc, "text": text, "meta": meta})
        return out


def extract_keyphrases_tfidf(
    chunks: Sequence[DocumentChunk], top_k: int = 15
) -> List[Dict[str, Any]]:
    """Extract top unigram and bigram keyphrases using TF-IDF across chunks."""
    if not chunks:
        return []
    doc_terms: List[Counter] = []
    df: Counter = Counter()
    term_prov: Dict[str, Dict[str, Any]] = {}

    for ch in chunks:
        if ch.kind == "code":
            continue
        toks = tokenize(ch.text)
        bigrams = [f"{toks[i]} {toks[i + 1]}" for i in range(len(toks) - 1)]
        combined = toks + bigrams
        tf = Counter(combined)
        doc_terms.append(tf)
        for t in tf:
            df[t] += 1
            term_prov.setdefault(t, ch.provenance.to_dict())

    n_docs = max(len(doc_terms), 1)
    scores: Dict[str, float] = {}
    counts: Counter = Counter()
    for tf in doc_terms:
        total = max(sum(tf.values()), 1)
        for term, cnt in tf.items():
            counts[term] += cnt
            idf = math.log((n_docs + 1.0) / (df[term] + 1.0)) + 1.0
            # Slight boost to informative bigrams
            boost = 1.25 if " " in term else 1.0
            scores[term] = scores.get(term, 0.0) + (cnt / total) * idf * boost

    ranked = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[:top_k]
    return [
        {
            "term": term,
            "score": round(score, 4),
            "count": counts[term],
            "provenance": term_prov.get(term),
        }
        for term, score in ranked
    ]


def extractive_summary_textrank(
    chunks: Sequence[DocumentChunk],
    max_bullets: int = 8,
    damping: float = 0.85,
    iterations: int = 20,
) -> List[Dict[str, Any]]:
    """Rank sentences with TextRank (cosine/overlap PageRank) and return cited bullets."""
    candidates: List[Tuple[str, List[str], DocumentChunk]] = []
    for ch in chunks:
        if ch.kind not in ("paragraph", "page", "definition"):
            continue
        for sent in _split_sentences(ch.text):
            toks = tokenize(sent)
            if len(toks) >= 4:
                candidates.append((sent, toks, ch))

    if not candidates:
        return []

    # Cap at 120 sentences for fast O(N^2) offline execution
    candidates = candidates[:120]
    n = len(candidates)
    sets = [set(t) for _, t, _ in candidates]

    adj: List[List[Tuple[int, float]]] = [[] for _ in range(n)]
    out_sum = [0.0] * n
    for i in range(n):
        for j in range(i + 1, n):
            overlap = len(sets[i] & sets[j])
            if overlap == 0:
                continue
            denom = math.log(len(sets[i]) + 1.0) + math.log(len(sets[j]) + 1.0)
            w = overlap / max(denom, 1.0)
            if w > 0:
                adj[i].append((j, w))
                adj[j].append((i, w))
                out_sum[i] += w
                out_sum[j] += w

    ranks = [1.0 / n] * n
    for _ in range(iterations):
        new_ranks = [(1.0 - damping) / n] * n
        for i in range(n):
            if out_sum[i] <= 0:
                continue
            share = damping * ranks[i] / out_sum[i]
            for j, w in adj[i]:
                new_ranks[j] += share * w
        ranks = new_ranks

    scored = sorted(range(n), key=lambda idx: (-ranks[idx], idx))
    chosen_indices = sorted(scored[:max_bullets])
    bullets: List[Dict[str, Any]] = []
    for idx in chosen_indices:
        sent, _, ch = candidates[idx]
        bullets.append(
            {
                "text": sent,
                "heading": ch.heading,
                "score": round(ranks[idx], 5),
                "provenance": ch.provenance.to_dict(),
            }
        )
    return bullets


def build_concept_graph(
    chunks: Sequence[DocumentChunk],
    keyphrases: Sequence[Dict[str, Any]],
    symbols: Optional[Sequence[CodeSymbol]] = None,
) -> Dict[str, Any]:
    """Build a concept dependency/co-occurrence graph from chunks and code call graphs."""
    concepts = [kp["term"] for kp in keyphrases[:20]]
    node_map: Dict[str, Dict[str, Any]] = {}
    for kp in keyphrases[:20]:
        node_map[kp["term"]] = {
            "id": kp["term"],
            "label": kp["term"],
            "kind": "concept",
            "weight": kp["score"],
            "provenance": kp.get("provenance"),
        }

    edge_weights: Counter = Counter()
    for ch in chunks:
        low = ch.text.lower()
        present = [c for c in concepts if c in low]
        for i in range(len(present)):
            for j in range(i + 1, len(present)):
                a, b = sorted((present[i], present[j]))
                edge_weights[(a, b)] += 1

    # Add code symbols and call edges if present
    sym_names = set()
    for sym in (symbols or ())[:30]:
        sid = f"{sym.language}:{sym.name}"
        sym_names.add(sym.name)
        node_map[sid] = {
            "id": sid,
            "label": f"{sym.name} ({sym.language})",
            "kind": "symbol",
            "weight": 1.0 + 0.2 * len(sym.calls),
            "provenance": sym.provenance.to_dict(),
        }

    edges: List[Dict[str, Any]] = [
        {"source": a, "target": b, "weight": w, "relation": "co_occurs"}
        for (a, b), w in edge_weights.most_common(40)
    ]

    for sym in (symbols or ())[:30]:
        src_id = f"{sym.language}:{sym.name}"
        for callee in sym.calls:
            for other in (symbols or ())[:30]:
                if other.name == callee and other.name != sym.name:
                    edges.append(
                        {
                            "source": src_id,
                            "target": f"{other.language}:{other.name}",
                            "weight": 1,
                            "relation": "calls",
                        }
                    )
                    break

    return {
        "nodes": list(node_map.values()),
        "edges": edges,
    }


def generate_flashcards(
    docs: Sequence[IngestedDocument],
    repo: Optional[RepoAnalysis] = None,
    max_cards: int = 30,
) -> List[Dict[str, Any]]:
    """Generate grounded flashcards from definitions, code symbols, and idioms."""
    cards: List[Dict[str, Any]] = []
    seen_fronts: set = set()

    for doc in docs:
        for d in doc.definitions:
            front = f"Define: {d['term']}"
            if front.lower() in seen_fronts:
                continue
            seen_fronts.add(front.lower())
            cards.append(
                {
                    "id": f"fc-{len(cards) + 1}",
                    "category": d.get("heading") or doc.title,
                    "front": front,
                    "back": d["definition"],
                    "provenance": d["provenance"],
                }
            )
            if len(cards) >= max_cards:
                return cards

    if repo:
        for sym in repo.symbols:
            if len(cards) >= max_cards:
                break
            front = f"What is the signature and role of `{sym.name}` ({sym.language})?"
            if front.lower() in seen_fronts:
                continue
            seen_fronts.add(front.lower())
            role = sym.docstring or f"Calls: {', '.join(sym.calls) or 'none'}"
            cards.append(
                {
                    "id": f"fc-{len(cards) + 1}",
                    "category": sym.language,
                    "front": front,
                    "back": f"{sym.signature}\n{role}",
                    "provenance": sym.provenance.to_dict(),
                }
            )
        for idiom in repo.idioms:
            if len(cards) >= max_cards:
                break
            langs = ", ".join(sorted(idiom.examples.keys()))
            front = f"Cross-language idiom: {idiom.concept} ({langs})"
            lines = [idiom.description]
            first_cit = None
            for lang, exs in sorted(idiom.examples.items()):
                lines.append(f"- {lang}: {exs[0]['signature']}")
                first_cit = first_cit or exs[0]["citation"]
            cards.append(
                {
                    "id": f"fc-{len(cards) + 1}",
                    "category": "cross-language",
                    "front": front,
                    "back": "\n".join(lines),
                    "provenance": {"citation": first_cit or "repo"},
                }
            )

    return cards


def generate_two_voice_script(
    title: str,
    summary_bullets: Sequence[Dict[str, Any]],
    flashcards: Sequence[Dict[str, Any]],
    idioms: Sequence[CrossLanguageIdiom] = (),
) -> List[Dict[str, Any]]:
    """Build a deterministic two-voice (Host / Expert) study-guide script with citations."""
    turns: List[Dict[str, Any]] = [
        {
            "speaker": "Host",
            "line": f"Welcome to this offline study briefing on {title}. Let's walk through the core ideas grounded directly in your sources.",
            "citation": None,
        }
    ]
    for idx, bullet in enumerate(summary_bullets[:6], start=1):
        cit = bullet["provenance"]["citation"]
        turns.append(
            {
                "speaker": "Host",
                "line": f"Point {idx} comes from '{bullet['heading']}'. What is the key takeaway?",
                "citation": cit,
            }
        )
        turns.append(
            {
                "speaker": "Expert",
                "line": f"{bullet['text']} (Source: {cit})",
                "citation": cit,
            }
        )
    for card in flashcards[:3]:
        cit = (card.get("provenance") or {}).get("citation")
        turns.append(
            {
                "speaker": "Host",
                "line": f"Quick recall check: {card['front']}",
                "citation": cit,
            }
        )
        turns.append(
            {
                "speaker": "Expert",
                "line": f"{card['back']}",
                "citation": cit,
            }
        )
    for idiom in idioms[:2]:
        langs = ", ".join(sorted(idiom.examples.keys()))
        turns.append(
            {
                "speaker": "Host",
                "line": f"How does '{idiom.concept}' compare across {langs}?",
                "citation": None,
            }
        )
        summary = "; ".join(
            f"{lang} uses `{exs[0]['signature']}`"
            for lang, exs in sorted(idiom.examples.items())
        )
        turns.append(
            {
                "speaker": "Expert",
                "line": f"{idiom.description} In your codebase: {summary}.",
                "citation": None,
            }
        )
    turns.append(
        {
            "speaker": "Host",
            "line": "That wraps up the grounded briefing. Test your calibration in the confidence-staked quiz next!",
            "citation": None,
        }
    )
    return turns


@dataclass
class StudyPack:
    """Complete zero-LLM study pack compiled from user documents and/or repos."""

    title: str
    sources: List[str]
    keyphrases: List[Dict[str, Any]]
    summary: List[Dict[str, Any]]
    concept_graph: Dict[str, Any]
    flashcards: List[Dict[str, Any]]
    study_script: List[Dict[str, Any]]
    cross_language_idioms: List[Dict[str, Any]] = field(default_factory=list)
    bm25_doc_count: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "title": self.title,
            "sources": self.sources,
            "keyphrases": self.keyphrases,
            "summary": self.summary,
            "concept_graph": self.concept_graph,
            "flashcards": self.flashcards,
            "study_script": self.study_script,
            "cross_language_idioms": self.cross_language_idioms,
            "bm25_doc_count": self.bm25_doc_count,
        }


def build_study_pack(
    docs: Sequence[IngestedDocument] = (),
    repo: Optional[RepoAnalysis] = None,
    title: Optional[str] = None,
) -> Tuple[StudyPack, BM25Index]:
    """Compile a full offline StudyPack and BM25 search index."""
    all_chunks: List[DocumentChunk] = []
    sources: List[str] = []
    for d in docs:
        sources.append(d.source_file)
        all_chunks.extend(d.chunks)
    if repo:
        sources.append(repo.root)

    pack_title = title or (docs[0].title if docs else (repo.root if repo else "Study Pack"))
    keyphrases = extract_keyphrases_tfidf(all_chunks, top_k=20)
    summary = extractive_summary_textrank(all_chunks, max_bullets=8)
    graph = build_concept_graph(all_chunks, keyphrases, symbols=repo.symbols if repo else None)
    flashcards = generate_flashcards(docs, repo=repo, max_cards=30)
    idioms = repo.idioms if repo else []
    script = generate_two_voice_script(pack_title, summary, flashcards, idioms=idioms)

    bm25_docs: List[Tuple[str, str, Dict[str, Any]]] = [
        (ch.chunk_id, ch.text, {"source_file": ch.source_file, "heading": ch.heading, "provenance": ch.provenance.to_dict()})
        for ch in all_chunks
    ]
    if repo:
        for sym in repo.symbols:
            bm25_docs.append(
                (
                    f"sym:{sym.language}:{sym.name}",
                    f"{sym.signature} {sym.docstring} {sym.body_snippet}",
                    {"source_file": sym.source_file, "heading": sym.name, "provenance": sym.provenance.to_dict()},
                )
            )
    index = BM25Index(bm25_docs)

    pack = StudyPack(
        title=pack_title,
        sources=sources,
        keyphrases=keyphrases,
        summary=summary,
        concept_graph=graph,
        flashcards=flashcards,
        study_script=script,
        cross_language_idioms=[i.to_dict() for i in idioms],
        bm25_doc_count=len(bm25_docs),
    )
    return pack, index
