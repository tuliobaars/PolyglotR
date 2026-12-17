"""Deterministic offline parsers for Markdown, saved HTML, textbooks, and PDF text.

Every parsed chunk carries exact ``line_start``, ``line_end``, ``byte_start``,
``byte_end``, and a SHA-256 ``ProvenancePointer`` back to the raw source file.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from polyglotr.reporting.traceability import ProvenancePointer, content_hash, make_pointer


@dataclass
class DocumentChunk:
    """A grounded section/paragraph/code/definition unit from a source document."""

    chunk_id: str
    source_file: str
    kind: str  # heading, paragraph, code, definition, list, page
    heading: str
    text: str
    provenance: ProvenancePointer
    language: Optional[str] = None
    term: Optional[str] = None
    definition: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "chunk_id": self.chunk_id,
            "source_file": self.source_file,
            "kind": self.kind,
            "heading": self.heading,
            "text": self.text,
            "language": self.language,
            "term": self.term,
            "definition": self.definition,
            "provenance": self.provenance.to_dict(),
        }


@dataclass
class IngestedDocument:
    """Structured result of ingesting one document."""

    source_file: str
    source_type: str  # markdown, html, textbook, pdf_text
    title: str
    sha256: str
    chunks: List[DocumentChunk] = field(default_factory=list)
    definitions: List[Dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "source_file": self.source_file,
            "source_type": self.source_type,
            "title": self.title,
            "sha256": self.sha256,
            "chunks": [c.to_dict() for c in self.chunks],
            "definitions": self.definitions,
        }


def _line_byte_offsets(text: str) -> List[Tuple[int, int, str]]:
    """Return ``(byte_start, byte_end, line_without_nl)`` for each 1-indexed line."""
    lines = text.splitlines(keepends=True)
    offsets: List[Tuple[int, int, str]] = []
    cursor = 0
    for raw_line in lines:
        b_len = len(raw_line.encode("utf-8", errors="replace"))
        offsets.append((cursor, cursor + b_len, raw_line.rstrip("\r\n")))
        cursor += b_len
    return offsets


_DEF_PATTERNS = (
    re.compile(r"^\s*\*\*([^*]{2,80})\*\*\s*[:\u2014\-]+\s*(.{8,})$"),
    re.compile(r"^\s*`([^`]{2,60})`\s*[:\u2014\-]+\s*(.{8,})$"),
    re.compile(r"^\s*(?:Definition|Term)\s*:\s*([A-Za-z0-9_\-\s]{2,60})\s*(?:is|means|refers to|:)\s*(.{8,})$", re.I),
    re.compile(r"^\s*([A-Z][A-Za-z0-9_\-]{1,40}(?:\s+[A-Za-z0-9_\-]{1,25}){0,3})\s+is defined as\s+(.{8,})$"),
)


def _extract_definition(line: str) -> Optional[Tuple[str, str]]:
    for pat in _DEF_PATTERNS:
        m = pat.match(line.strip())
        if m:
            term = m.group(1).strip(" *`:-")
            defn = m.group(2).strip()
            if len(term) >= 2 and len(defn) >= 8:
                return term, defn
    return None


def ingest_markdown(text: str, source_file: str = "<markdown>") -> IngestedDocument:
    """Parse Markdown into grounded chunks with exact byte/line provenance."""
    lines_info = _line_byte_offsets(text)
    raw_bytes = text.encode("utf-8", errors="replace")
    chunks: List[DocumentChunk] = []
    definitions: List[Dict[str, Any]] = []
    title = Path(source_file).stem or "Untitled"
    current_heading = title

    i = 0
    n = len(lines_info)
    chunk_idx = 0

    while i < n:
        b_start, b_end, line = lines_info[i]
        stripped = line.strip()
        if not stripped:
            i += 1
            continue

        # Fenced code block
        fence = re.match(r"^(`{3,}|~{3,})\s*([A-Za-z0-9_+-]*)", stripped)
        if fence:
            marker = fence.group(1)[0] * len(fence.group(1))
            lang = fence.group(2).lower() or "text"
            start_line = i + 1
            block_b_start = b_start
            i += 1
            code_lines: List[str] = []
            while i < n and not lines_info[i][2].strip().startswith(marker):
                code_lines.append(lines_info[i][2])
                i += 1
            end_idx = min(i, n - 1)
            block_b_end = lines_info[end_idx][1]
            end_line = end_idx + 1
            i += 1
            excerpt = raw_bytes[block_b_start:block_b_end].decode("utf-8", errors="replace")
            chunk_idx += 1
            chunks.append(
                DocumentChunk(
                    chunk_id=f"{Path(source_file).stem}:c{chunk_idx}",
                    source_file=source_file,
                    kind="code",
                    heading=current_heading,
                    text="\n".join(code_lines).strip(),
                    language=lang,
                    provenance=make_pointer(
                        source_file=source_file,
                        excerpt=excerpt,
                        line_start=start_line,
                        line_end=end_line,
                        byte_start=block_b_start,
                        byte_end=block_b_end,
                        symbol=current_heading,
                    ),
                )
            )
            continue

        # ATX Heading
        h_match = re.match(r"^(#{1,6})\s+(.+?)\s*#*$", stripped)
        if h_match:
            heading_text = h_match.group(2).strip()
            if len(h_match.group(1)) == 1 and title == (Path(source_file).stem or "Untitled"):
                title = heading_text
            current_heading = heading_text
            excerpt = raw_bytes[b_start:b_end].decode("utf-8", errors="replace")
            chunk_idx += 1
            chunks.append(
                DocumentChunk(
                    chunk_id=f"{Path(source_file).stem}:c{chunk_idx}",
                    source_file=source_file,
                    kind="heading",
                    heading=heading_text,
                    text=heading_text,
                    provenance=make_pointer(
                        source_file=source_file,
                        excerpt=excerpt,
                        line_start=i + 1,
                        line_end=i + 1,
                        byte_start=b_start,
                        byte_end=b_end,
                        symbol=heading_text,
                    ),
                )
            )
            i += 1
            continue

        # Paragraph / list / definition block
        start_i = i
        para_lines: List[str] = []
        while i < n:
            _, _, cur = lines_info[i]
            cur_s = cur.strip()
            if not cur_s:
                break
            if re.match(r"^(#{1,6}\s+|`{3,}|~{3,})", cur_s):
                break
            para_lines.append(cur)
            i += 1
        end_i = i - 1
        p_b_start = lines_info[start_i][0]
        p_b_end = lines_info[end_i][1]
        excerpt = raw_bytes[p_b_start:p_b_end].decode("utf-8", errors="replace")
        body = " ".join(x.strip() for x in para_lines).strip()
        if not body:
            continue

        # Check individual lines for definitions
        for rel_idx, pline in enumerate(para_lines):
            cleaned_line = re.sub(r"^\s*[-*+]\s+", "", pline)
            defn = _extract_definition(cleaned_line)
            if defn:
                term, meaning = defn
                l_idx = start_i + rel_idx
                lb_s, lb_e, _ = lines_info[l_idx]
                lexcerpt = raw_bytes[lb_s:lb_e].decode("utf-8", errors="replace")
                ptr = make_pointer(
                    source_file=source_file,
                    excerpt=lexcerpt,
                    line_start=l_idx + 1,
                    line_end=l_idx + 1,
                    byte_start=lb_s,
                    byte_end=lb_e,
                    symbol=term,
                )
                definitions.append(
                    {
                        "term": term,
                        "definition": meaning,
                        "heading": current_heading,
                        "provenance": ptr.to_dict(),
                    }
                )

        chunk_idx += 1
        chunks.append(
            DocumentChunk(
                chunk_id=f"{Path(source_file).stem}:c{chunk_idx}",
                source_file=source_file,
                kind="paragraph",
                heading=current_heading,
                text=body,
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=start_i + 1,
                    line_end=end_i + 1,
                    byte_start=p_b_start,
                    byte_end=p_b_end,
                    symbol=current_heading,
                ),
            )
        )

    return IngestedDocument(
        source_file=source_file,
        source_type="markdown",
        title=title,
        sha256=content_hash(text),
        chunks=chunks,
        definitions=definitions,
    )


class _SectionHTMLParser(HTMLParser):
    """Tolerant HTML5 parser capturing headings, paragraphs, list items, and code."""

    SKIP_TAGS = {"script", "style", "noscript", "svg", "iframe"}
    BLOCK_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "pre", "blockquote", "dt", "dd", "title"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.skip_depth = 0
        self.current_tag: Optional[str] = None
        self.buf: List[str] = []
        self.start_line = 1
        self.blocks: List[Tuple[str, str, int, int]] = []

    def _flush(self) -> None:
        if self.current_tag and self.buf:
            txt = "".join(self.buf).strip()
            if txt:
                end_line = self.getpos()[0]
                self.blocks.append((self.current_tag, txt, self.start_line, max(self.start_line, end_line)))
        self.buf = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            self.skip_depth += 1
            return
        if self.skip_depth > 0:
            return
        if t in self.BLOCK_TAGS:
            self._flush()
            self.current_tag = t
            self.start_line = self.getpos()[0]

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self.SKIP_TAGS:
            self.skip_depth = max(0, self.skip_depth - 1)
            return
        if self.skip_depth > 0:
            return
        if t == self.current_tag:
            self._flush()
            self.current_tag = None

    def handle_data(self, data: str) -> None:
        if self.skip_depth > 0:
            return
        if self.current_tag:
            self.buf.append(data)


def ingest_html(raw_html: str, source_file: str = "<html_doc>") -> IngestedDocument:
    """Parse saved HTML webpages safely (tolerates malformed tags)."""
    parser = _SectionHTMLParser()
    parser.feed(raw_html)
    parser.close()
    parser._flush()

    lines_info = _line_byte_offsets(raw_html)
    raw_bytes = raw_html.encode("utf-8", errors="replace")
    title = Path(source_file).stem or "Untitled HTML"
    current_heading = title
    chunks: List[DocumentChunk] = []
    definitions: List[Dict[str, Any]] = []
    pending_dt: Optional[str] = None
    chunk_idx = 0

    for tag, txt, l_start, l_end in parser.blocks:
        clean = re.sub(r"\s+", " ", txt).strip() if tag != "pre" else txt.strip()
        if not clean:
            continue
        if tag == "title":
            title = clean
            if current_heading == (Path(source_file).stem or "Untitled HTML"):
                current_heading = clean
            continue

        s_idx = max(0, min(len(lines_info) - 1, l_start - 1)) if lines_info else 0
        e_idx = max(s_idx, min(len(lines_info) - 1, l_end - 1)) if lines_info else 0
        b_start = lines_info[s_idx][0] if lines_info else 0
        b_end = lines_info[e_idx][1] if lines_info else len(raw_bytes)
        excerpt = raw_bytes[b_start:b_end].decode("utf-8", errors="replace")

        if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            current_heading = clean
            if tag == "h1" and title == (Path(source_file).stem or "Untitled HTML"):
                title = clean
            kind = "heading"
        elif tag == "pre":
            kind = "code"
        elif tag == "dt":
            pending_dt = clean
            kind = "paragraph"
        elif tag == "dd" and pending_dt:
            ptr = make_pointer(
                source_file=source_file,
                excerpt=excerpt,
                line_start=l_start,
                line_end=l_end,
                byte_start=b_start,
                byte_end=b_end,
                symbol=pending_dt,
            )
            definitions.append(
                {
                    "term": pending_dt,
                    "definition": clean,
                    "heading": current_heading,
                    "provenance": ptr.to_dict(),
                }
            )
            pending_dt = None
            kind = "definition"
        else:
            kind = "paragraph"
            defn = _extract_definition(clean)
            if defn:
                ptr = make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=l_start,
                    line_end=l_end,
                    byte_start=b_start,
                    byte_end=b_end,
                    symbol=defn[0],
                )
                definitions.append(
                    {
                        "term": defn[0],
                        "definition": defn[1],
                        "heading": current_heading,
                        "provenance": ptr.to_dict(),
                    }
                )

        chunk_idx += 1
        chunks.append(
            DocumentChunk(
                chunk_id=f"{Path(source_file).stem}:h{chunk_idx}",
                source_file=source_file,
                kind=kind,
                heading=current_heading,
                text=clean,
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=l_start,
                    line_end=l_end,
                    byte_start=b_start,
                    byte_end=b_end,
                    symbol=current_heading,
                ),
            )
        )

    return IngestedDocument(
        source_file=source_file,
        source_type="html",
        title=title,
        sha256=content_hash(raw_html),
        chunks=chunks,
        definitions=definitions,
    )


def ingest_textbook(text: str, source_file: str = "<textbook>") -> IngestedDocument:
    """Parse plain-text textbooks with Chapter/Section headings & definitions."""
    lines_info = _line_byte_offsets(text)
    raw_bytes = text.encode("utf-8", errors="replace")
    title = Path(source_file).stem or "Textbook"
    current_heading = title
    chunks: List[DocumentChunk] = []
    definitions: List[Dict[str, Any]] = []
    heading_re = re.compile(
        r"^(?:Chapter|Section|Unit|Module|Part)\s+[0-9IVX]+(?:[\.\-][0-9]+)*\s*[:\.\-]?\s*(.*)$",
        re.I,
    )

    i = 0
    n = len(lines_info)
    chunk_idx = 0
    while i < n:
        b_s, b_e, line = lines_info[i]
        stripped = line.strip()
        if not stripped:
            i += 1
            continue
        if heading_re.match(stripped) or (
            len(stripped) <= 80 and stripped.isupper() and any(c.isalpha() for c in stripped)
        ):
            current_heading = stripped
            if title == (Path(source_file).stem or "Textbook"):
                title = stripped
            excerpt = raw_bytes[b_s:b_e].decode("utf-8", errors="replace")
            chunk_idx += 1
            chunks.append(
                DocumentChunk(
                    chunk_id=f"{Path(source_file).stem}:t{chunk_idx}",
                    source_file=source_file,
                    kind="heading",
                    heading=current_heading,
                    text=stripped,
                    provenance=make_pointer(
                        source_file=source_file,
                        excerpt=excerpt,
                        line_start=i + 1,
                        line_end=i + 1,
                        byte_start=b_s,
                        byte_end=b_e,
                        symbol=current_heading,
                    ),
                )
            )
            i += 1
            continue

        start_i = i
        para_lines: List[str] = []
        while i < n and lines_info[i][2].strip():
            if heading_re.match(lines_info[i][2].strip()):
                break
            para_lines.append(lines_info[i][2])
            i += 1
        end_i = i - 1
        p_b_s = lines_info[start_i][0]
        p_b_e = lines_info[end_i][1]
        excerpt = raw_bytes[p_b_s:p_b_e].decode("utf-8", errors="replace")
        body = " ".join(x.strip() for x in para_lines).strip()
        if not body:
            continue
        defn = _extract_definition(body)
        if defn:
            ptr = make_pointer(
                source_file=source_file,
                excerpt=excerpt,
                line_start=start_i + 1,
                line_end=end_i + 1,
                byte_start=p_b_s,
                byte_end=p_b_e,
                symbol=defn[0],
            )
            definitions.append(
                {
                    "term": defn[0],
                    "definition": defn[1],
                    "heading": current_heading,
                    "provenance": ptr.to_dict(),
                }
            )
        chunk_idx += 1
        chunks.append(
            DocumentChunk(
                chunk_id=f"{Path(source_file).stem}:t{chunk_idx}",
                source_file=source_file,
                kind="paragraph",
                heading=current_heading,
                text=body,
                provenance=make_pointer(
                    source_file=source_file,
                    excerpt=excerpt,
                    line_start=start_i + 1,
                    line_end=end_i + 1,
                    byte_start=p_b_s,
                    byte_end=p_b_e,
                    symbol=current_heading,
                ),
            )
        )

    return IngestedDocument(
        source_file=source_file,
        source_type="textbook",
        title=title,
        sha256=content_hash(text),
        chunks=chunks,
        definitions=definitions,
    )


def ingest_pdf_text(text: str, source_file: str = "<pdf_text>") -> IngestedDocument:
    """Parse extracted PDF text (handles form-feed page breaks, ligatures, de-hyphenation)."""
    # Normalize common PDF ligatures without changing raw source offsets for provenance
    raw_bytes = text.encode("utf-8", errors="replace")
    lines_info = _line_byte_offsets(text)
    title = Path(source_file).stem or "PDF Document"
    chunks: List[DocumentChunk] = []
    definitions: List[Dict[str, Any]] = []

    pages = text.split("\f")
    line_cursor = 1
    byte_cursor = 0
    chunk_idx = 0

    for page_num, page_raw in enumerate(pages, start=1):
        p_bytes = len(page_raw.encode("utf-8", errors="replace"))
        p_lines = page_raw.splitlines()
        p_end_line = line_cursor + max(len(p_lines) - 1, 0)
        cleaned = (
            page_raw.replace("\ufb01", "fi")
            .replace("\ufb02", "fl")
            .replace("-\n", "")
        )
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if cleaned:
            heading = f"Page {page_num}"
            excerpt = raw_bytes[byte_cursor : byte_cursor + p_bytes].decode("utf-8", errors="replace")
            chunk_idx += 1
            ptr = make_pointer(
                source_file=source_file,
                excerpt=excerpt,
                line_start=line_cursor,
                line_end=max(line_cursor, p_end_line),
                byte_start=byte_cursor,
                byte_end=byte_cursor + p_bytes,
                symbol=heading,
            )
            chunks.append(
                DocumentChunk(
                    chunk_id=f"{Path(source_file).stem}:p{chunk_idx}",
                    source_file=source_file,
                    kind="page",
                    heading=heading,
                    text=cleaned,
                    provenance=ptr,
                )
            )
            for sent in re.split(r"(?<=[.!?])\s+", cleaned):
                defn = _extract_definition(sent)
                if defn:
                    definitions.append(
                        {
                            "term": defn[0],
                            "definition": defn[1],
                            "heading": heading,
                            "provenance": ptr.to_dict(),
                        }
                    )
        line_cursor += len(p_lines)
        byte_cursor += p_bytes + 1  # +1 for '\f'

    return IngestedDocument(
        source_file=source_file,
        source_type="pdf_text",
        title=title,
        sha256=content_hash(text),
        chunks=chunks,
        definitions=definitions,
    )


def ingest_document(path: str | Path) -> IngestedDocument:
    """Auto-detect document format by extension and parse it with provenance."""
    p = Path(path)
    text = p.read_text(encoding="utf-8", errors="replace")
    ext = p.suffix.lower()
    if ext in (".md", ".markdown", ".qmd", ".rmd"):
        return ingest_markdown(text, source_file=str(p))
    if ext in (".html", ".htm", ".xhtml"):
        return ingest_html(text, source_file=str(p))
    if ext == ".pdf.txt" or "\f" in text:
        return ingest_pdf_text(text, source_file=str(p))
    return ingest_textbook(text, source_file=str(p))
