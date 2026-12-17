"""Single-file portable offline HTML study & exam bundle exporter (zero CDNs)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict

_WEB_DIR = Path(__file__).parent / "web"


def export_portable_html(
    notebook_payload: Dict[str, Any],
    output_path: str | Path,
) -> Path:
    """Compile a self-contained single-file offline HTML bundle with embedded data, CSS, and JS."""
    html_tpl = (_WEB_DIR / "index.html").read_text(encoding="utf-8")
    css = (_WEB_DIR / "styles.css").read_text(encoding="utf-8")
    js = (_WEB_DIR / "app.js").read_text(encoding="utf-8")

    safe_json = json.dumps(notebook_payload, ensure_ascii=False).replace("<", "\\u003c")
    embedded_script = (
        f'<script type="application/json" id="polyglotr-bundle">{safe_json}</script>'
    )

    out_html = html_tpl.replace(
        '<link rel="stylesheet" href="/styles.css">',
        f"<style>\n{css}\n</style>",
    )
    out_html = out_html.replace(
        "<!--POLYGLOTR:BUNDLE-->",
        embedded_script,
    )
    out_html = out_html.replace(
        '<script src="/app.js"></script>',
        f"<script>\n{js}\n</script>",
    )

    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(out_html, encoding="utf-8")
    return out
