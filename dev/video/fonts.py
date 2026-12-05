"""Inter (SIL OFL, stage/INTER_LICENSE.txt), stored as base64 text so it survives any copy or sync."""
import base64, os

HERE = os.path.dirname(os.path.abspath(__file__))
B64 = os.path.join(HERE, "stage", "inter.woff2.b64")
WOFF2 = os.path.join(HERE, "stage", "inter.woff2")


def inter_woff2():
    """bytes of the Inter variable font (woff2), or None if it is missing (system fonts are used then)"""
    if os.path.exists(B64):
        return base64.b64decode("".join(open(B64).read().split()))
    if os.path.exists(WOFF2):
        return open(WOFF2, "rb").read()
    return None


RUBIK_HE = os.path.join(HERE, "stage", "rubik-hebrew.woff2.b64")


def rubik_hebrew_woff2():
    """bytes of the Hebrew part of Rubik (variable, SIL OFL, stage/RUBIK_LICENSE.txt; @fontsource-variable/rubik),
    used for Hebrew letters next to Inter (which has none), or None"""
    if os.path.exists(RUBIK_HE):
        return base64.b64decode("".join(open(RUBIK_HE).read().split()))
    return None


# the Hebrew block and presentation forms: the only code points the Rubik part covers
HEBREW_RANGE = "U+0590-05FF, U+FB1D-FB4F"
