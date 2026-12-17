"""Offline deterministic ingestion for documents and multi-language repositories."""

from polyglotr.ingest.docs import (
    DocumentChunk,
    IngestedDocument,
    ingest_document,
    ingest_html,
    ingest_markdown,
    ingest_pdf_text,
    ingest_textbook,
)
from polyglotr.ingest.repo import (
    CodeSymbol,
    CrossLanguageIdiom,
    RepoAnalysis,
    analyze_file,
    analyze_repo,
    detect_language,
    map_cross_language_idioms,
)

__all__ = [
    "CodeSymbol",
    "CrossLanguageIdiom",
    "DocumentChunk",
    "IngestedDocument",
    "RepoAnalysis",
    "analyze_file",
    "analyze_repo",
    "detect_language",
    "ingest_document",
    "ingest_html",
    "ingest_markdown",
    "ingest_pdf_text",
    "ingest_textbook",
    "map_cross_language_idioms",
]
