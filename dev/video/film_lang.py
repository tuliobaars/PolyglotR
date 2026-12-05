"""The language of a film: PG_FILM_LANG=en (default) | pt | he.

Everything that changes with the language lives here: the browser locale the app is filmed with (the
app picks its interface language from it), the learner's own language and main course, the voice-over
script and voice, the words on screen of the edit (window.L10N of the stage), output names and the
build folder (each language records its own footage, so they can be built side by side).
"""
import os

LANG = os.environ.get("PG_FILM_LANG", "en")

CONF = {
    # ui: interface language · locale: the browser's · native/main: the learner's course (main = filmed lessons)
    "en": dict(ui="en", locale="en-US", native="en", main="pt", dir="ltr", script="vo_script.json", suffix="",
               voice="af_heart", g2p="en", speed=1.0, label="English"),
    "pt": dict(ui="pt", locale="pt-BR", native="pt", main="en", dir="ltr", script="vo_script.pt.json", suffix="_pt-BR",
               voice="pf_dora", g2p="pt", speed=1.0, label="Brazilian Portuguese"),
    # Hebrew is not an enabled course language: a Hebrew interface over an English > Portuguese course
    # ipa_subs: the Spanish voice has no uvular sounds, so ʁ is read as a tap and χ as the Spanish jota
    # (checked with Whisper: far more words come through than with ʁ/χ or with the other voices)
    "he": dict(ui="he", locale="he-IL", native="en", main="pt", dir="rtl", script="vo_script.he.json", suffix="_he",
               voice="ef_dora", g2p=None, speed=0.95, label="Hebrew", ipa_subs={"χ": "x", "ʁ": "ɾ"}),
}
if LANG not in CONF:
    raise SystemExit("PG_FILM_LANG must be one of: " + ", ".join(CONF))
C = CONF[LANG]

# words on screen of the edit (stage/common.js, demo.js, teaser.js read them through PGV.t(key))
TEXT = {
    "en": {},   # the English defaults are written in the timelines
    "pt": {
        "tagline": "Línguas, aprendidas.",
        "small": "English  ·  中文  ·  Português  ·  app Shiny, página offline e app instalável  ·  licença MIT",
        "demo.langs": "English  ·  中文  ·  Português  ·  interface em 10 idiomas",
        "demo.hsk": "HSK 1 e 2: lido · ouvido · falado · escrito",
        "demo.phone1": "Instala no celular.", "demo.phone2": "Funciona offline.",
        "chip.shiny": "App Shiny", "chip.html": "Página offline", "chip.app": "App instalável",
        "hello": ["Olá. ", "Hello. ", "你好。"],
        "teaser.langs": "Interface em dez idiomas. Até da direita para a esquerda.",
        "teaser.goals": "Seus objetivos moldam a sua trilha.",
        "teaser.cards": "Volta logo antes de você esquecer.",
        "teaser.tones": "Veja a altura dos seus tons.",
        "teaser.rhs": ["Leia. ", "Ouça. ", "Fale."],
        "teaser.phone1": "Instala.", "teaser.phone2": "Funciona offline.",
    },
    "he": {
        "tagline": "שפות, נלמדות.",
        "small": "English  ·  中文  ·  Português  ·  אפליקציית Shiny, דף אופליין ואפליקציה להתקנה  ·  רישיון MIT",
        "demo.langs": "English  ·  中文  ·  Português  ·  ממשק בעשר שפות",
        "demo.hsk": "HSK 1 ו־2: נקרא · נשמע · נאמר · נכתב",
        "demo.phone1": "מותקנת בטלפון.", "demo.phone2": "עובדת בלי אינטרנט.",
        "chip.shiny": "אפליקציית Shiny", "chip.html": "דף אופליין", "chip.app": "אפליקציה להתקנה",
        "hello": ["שלום. ", "Hello. ", "Olá."],
        "teaser.langs": "ממשק בעשר שפות. גם מימין לשמאל.",
        "teaser.goals": "המטרות שלכם בונות את המסלול.",
        "teaser.cards": "חוזרות רגע לפני שתשכחו.",
        "teaser.tones": "ראו את גובה הטונים שלכם.",
        "teaser.rhs": ["קראו. ", "שמעו. ", "אמרו."],
        "teaser.phone1": "מותקנת.", "teaser.phone2": "עובדת בלי אינטרנט.",
    },
}


def build_dir():
    """$PG_VIDEO_BUILD, else /tmp/pgvideo (English) or /tmp/pgvideo-<lang>."""
    return os.environ.get("PG_VIDEO_BUILD") or ("/tmp/pgvideo" if LANG == "en" else "/tmp/pgvideo-" + LANG)


def out_name(base):
    """PolyglotR_demo_60s -> PolyglotR_demo_60s_pt-BR (English keeps the plain names)."""
    return base + C["suffix"]


def l10n():
    """window.L10N of the stage."""
    return {"lang": LANG, "dir": C["dir"], "t": TEXT[LANG]}


def missing_words():
    """Keys the timelines ask for (PGV.t) that the film language does not translate (English needs none)."""
    import re
    if LANG == "en": return []
    here = os.path.dirname(os.path.abspath(__file__))
    keys = set()
    for f in ("common.js", "demo.js", "teaser.js"):
        keys |= set(re.findall(r"P\.t\('([^']+)'", open(os.path.join(here, "stage", f), encoding="utf-8").read()))
    return sorted(keys - set(TEXT[LANG]))
