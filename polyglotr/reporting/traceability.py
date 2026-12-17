"""SHA-256 provenance pointers linking study & quiz artifacts to exact source offsets."""

from __future__ import annotations

import hashlib
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional


def content_hash(text: str) -> str:
    """Compute canonical SHA-256 hex digest of UTF-8 text."""
    return hashlib.sha256(text.encode("utf-8", errors="replace")).hexdigest()


@dataclass(frozen=True)
class ProvenancePointer:
    """Immutable provenance citation linking a generated artifact to a source span."""

    source_file: str
    line_start: int
    line_end: int
    byte_start: int
    byte_end: int
    sha256: str
    symbol: Optional[str] = None
    excerpt: str = ""

    def citation(self) -> str:
        loc = f"{self.source_file}:L{self.line_start}-L{self.line_end}"
        if self.symbol:
            loc += f" ({self.symbol})"
        return f"{loc} [sha256:{self.sha256[:12]}]"

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["citation"] = self.citation()
        return d


def make_pointer(
    source_file: str,
    excerpt: str,
    line_start: int = 1,
    line_end: Optional[int] = None,
    byte_start: int = 0,
    byte_end: Optional[int] = None,
    symbol: Optional[str] = None,
) -> ProvenancePointer:
    """Create a ProvenancePointer with deterministic SHA-256 hash."""
    l_end = line_end if line_end is not None else line_start
    b_end = byte_end if byte_end is not None else (byte_start + len(excerpt.encode("utf-8")))
    return ProvenancePointer(
        source_file=str(source_file),
        line_start=int(line_start),
        line_end=int(l_end),
        byte_start=int(byte_start),
        byte_end=int(b_end),
        sha256=content_hash(excerpt),
        symbol=symbol,
        excerpt=excerpt[:240],
    )


def verify_pointer(pointer: ProvenancePointer, source_text: str) -> bool:
    """Verify that the pointer's SHA-256 matches the exact span in ``source_text``."""
    raw = source_text.encode("utf-8", errors="replace")
    if pointer.byte_start < 0 or pointer.byte_end > len(raw) or pointer.byte_start > pointer.byte_end:
        return False
    span = raw[pointer.byte_start : pointer.byte_end].decode("utf-8", errors="replace")
    return content_hash(span) == pointer.sha256


class ProvenanceRegistry:
    """Registry tracking all provenance pointers by artifact ID."""

    def __init__(self) -> None:
        self._entries: Dict[str, List[ProvenancePointer]] = {}

    def register(self, artifact_id: str, pointer: ProvenancePointer) -> None:
        self._entries.setdefault(artifact_id, []).append(pointer)

    def get(self, artifact_id: str) -> List[ProvenancePointer]:
        return list(self._entries.get(artifact_id, ()))

    def all_pointers(self) -> Dict[str, List[Dict[str, Any]]]:
        return {k: [p.to_dict() for p in v] for k, v in self._entries.items()}

    def verify_against_files(self, root_dir: Optional[str | Path] = None) -> Dict[str, bool]:
        """Verify all registered pointers whose files exist on disk."""
        cache: Dict[str, str] = {}
        results: Dict[str, bool] = {}
        base = Path(root_dir) if root_dir else None
        for aid, ptrs in self._entries.items():
            ok = True
            for p in ptrs:
                fpath = Path(p.source_file)
                if not fpath.is_absolute() and base is not None:
                    fpath = base / fpath
                key = str(fpath)
                if key not in cache:
                    if not fpath.exists():
                        ok = False
                        break
                    cache[key] = fpath.read_text(encoding="utf-8", errors="replace")
                if not verify_pointer(p, cache[key]):
                    ok = False
                    break
            results[aid] = ok
        return results
