# ---------------------------------------------------------------------------
# Scoring engine, mirrored from srcjs/js/20-engine.js (adapted from QuantSkill).
# The Shiny server uses it to grade every check answer itself and to re-score
# finished checks independently of the browser. tests/testthat/test-engine.R and
# tests/fixtures/parity.json keep R and JavaScript identical.
# ---------------------------------------------------------------------------

#' Level bands of the 0-10 scale (indicative CEFR levels)
#' @noRd
PG_BANDS  <- c("Starter", "A1", "A2", "B1", "B2")
PG_PRIOR  <- list(mu = 0, sd = 1.25)
PG_GRID   <- round(seq(-4, 4, by = 0.05), 2)
# Ability -> score 0-10, piecewise linear; the bands are two points wide.
PG_SCALE_THETA <- c(-2.5, -1.0, -0.25, 0.8, 1.5, 2.5)
PG_SCALE_SCORE <- c(0, 2, 4, 6, 8, 10)

# Round half up, like JavaScript's Math.round(x * 10^d) / 10^d (R's round() rounds half to even).
pg_round <- function(x, d = 0) { m <- 10^d; floor(x * m + 0.5) / m }

# ---- typed answers ------------------------------------------------------------------

PG_TONES <- list(a = c("\u0101", "\u00e1", "\u01ce", "\u00e0"), e = c("\u0113", "\u00e9", "\u011b", "\u00e8"),
                 i = c("\u012b", "\u00ed", "\u01d0", "\u00ec"), o = c("\u014d", "\u00f3", "\u01d2", "\u00f2"),
                 u = c("\u016b", "\u00fa", "\u01d4", "\u00f9"), "\u00fc" = c("\u01d6", "\u01d8", "\u01da", "\u01dc"))

#' Pinyin with tone numbers -> tone marks
#'
#' `ni3 hao3` gets its tone marks (as typed by learners without a pinyin
#' keyboard); `v` and `u:` stand for u-umlaut; tone 5 (or 0) is
#' the neutral tone. The mark goes on a or e, on the o of ou, otherwise on the
#' last vowel.
#' @param x Character vector.
#' @return Character vector.
#' @examples
#' pg_pinyin_marks(c("ni3 hao3", "lv4", "xie4xie5"))
#' @export
pg_pinyin_marks <- function(x) {
  syl <- function(y) {
    tone <- as.integer(substr(y, nchar(y), nchar(y)))
    b <- gsub("u:|v", "\u00fc", substr(y, 1, nchar(y) - 1))
    if (tone %in% c(0L, 5L)) return(b)
    ch <- strsplit(b, "")[[1]]; low <- tolower(ch)
    vow <- which(low %in% c("a", "e", "i", "o", "u", "\u00fc"))
    if (!length(vow)) return(b)
    k <- if (any(low == "a")) which(low == "a")[1] else if (any(low == "e")) which(low == "e")[1]
         else if (grepl("ou", paste(low, collapse = ""), fixed = TRUE)) which(low == "o")[1] else max(vow)
    mark <- PG_TONES[[low[k]]][tone]
    ch[k] <- if (ch[k] == low[k]) mark else toupper(mark)
    paste(ch, collapse = "")
  }
  vapply(enc2utf8(as.character(x)), function(s) {
    tok <- strsplit(s, " ", fixed = TRUE)[[1]]
    py <- grepl("^(?:[A-Za-z\u00fc\u00dc:]+[0-5])+$", tok, perl = TRUE)   # only whole tokens like ni3, xie4xie5, lv4
    tok[py] <- vapply(tok[py], function(t) {
      parts <- regmatches(t, gregexpr("[A-Za-z\u00fc\u00dc:]+[0-5]", t, perl = TRUE))[[1]]
      paste(vapply(parts, syl, ""), collapse = "")
    }, "")
    paste(tok, collapse = " ")
  }, "", USE.NAMES = FALSE)
}

#' Normalise a typed answer for comparison: pinyin numbers to marks, lower case,
#' no punctuation, single spaces (curly apostrophes and the like are dropped).
#' @noRd
pg_norm_text <- function(x) {
  x <- gsub("[\\p{Z}\\s]+", " ", enc2utf8(as.character(x)), perl = TRUE)
  x <- gsub("['\u2019\u2018`]", "", x)
  x <- gsub("[\u064B-\u065F\u0670\u0640\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0300\u0301]", "", x)
  x <- gsub("\u0451", "\u0435", gsub("\u0401", "\u0415", x, fixed = TRUE), fixed = TRUE)
  x <- pg_pinyin_marks(trimws(x))
  x <- tolower(x)
  x <- gsub("[\\p{P}\\p{S}]+", "", x, perl = TRUE)
  trimws(gsub("[\\p{Z}\\s]+", " ", x, perl = TRUE))
}

#' Grade a typed answer against the accepted answers
#'
#' Matching ignores case, punctuation and spacing. An answer that only differs
#' in accents or tone marks scores 0.5 (half credit); anything else scores 0.
#' @param accepted Accepted answers (character vector, or one string with `|`).
#' @param typed The learner's answer.
#' @return A list: `score` (0, 0.5 or 1) and `match` (`"exact"`, `"accents"` or `"none"`).
#' @examples
#' pg_grade_text("t\u00eam", "T\u00eam!")$score               # 1: case and punctuation ignored
#' pg_grade_text("t\u00eam", "tem")$score                    # 0.5: only the accent is missing
#' pg_grade_text(c("\u6c34", "shu\u01d0"), "shui3")$score     # 1: pinyin typed with tone numbers
#' @export
pg_grade_text <- function(accepted, typed) {
  acc <- unlist(strsplit(as.character(accepted), "|", fixed = TRUE))
  acc <- acc[nzchar(trimws(acc))]
  t <- pg_norm_text(typed %||% "")
  if (!nzchar(t) || !length(acc)) return(list(score = 0, match = "none"))
  a <- pg_norm_text(acc)
  nos <- function(v) gsub(" ", "", v, fixed = TRUE)
  if (any(nos(a) == nos(t))) return(list(score = 1, match = "exact"))
  if (any(nos(pg_fold(a)) == nos(pg_fold(t)))) return(list(score = 0.5, match = "accents"))
  list(score = 0, match = "none")
}

#' Grade one check answer
#'
#' @param type `"single"`, `"order"` or `"text"`.
#' @param answer The key: the 0-based index of the right option (single), the
#'   0-based option indices in the right order separated by `|` (order), or the
#'   accepted answers separated by `|` (text).
#' @param response `list(choice = )`, `list(order = )`, `list(text = )` or
#'   `list(dontKnow = TRUE)`.
#' @return `list(score, correct, partial)`; score is in \[0, 1\].
#' @examples
#' pg_grade("single", "2", list(choice = 2))$score
#' pg_grade("order", "2|0|1", list(order = c(2, 1, 0)))$score
#' @export
pg_grade <- function(type, answer, response) {
  score <- 0
  if (!is.null(response) && !isTRUE(response$dontKnow)) {
    if (identical(type, "single")) {
      ch <- suppressWarnings(as.integer(unlist(response$choice)))
      score <- if (length(ch) == 1 && !is.na(ch)) as.numeric(ch == as.integer(answer)) else 0
    } else if (identical(type, "order")) {
      key <- as.integer(strsplit(as.character(answer), "|", fixed = TRUE)[[1]])
      ord <- suppressWarnings(as.integer(unlist(response$order)))
      n <- length(key); pos <- match(key, ord); conc <- 0; tot <- 0
      for (i in seq_len(n - 1)) for (j in (i + 1):n) { tot <- tot + 1; if (!is.na(pos[i]) && !is.na(pos[j]) && pos[i] < pos[j]) conc <- conc + 1 }
      exact <- length(ord) == n && all(ord == key)
      score <- if (exact) 1 else max(0, 2 * (conc / max(tot, 1)) - 1)
    } else if (identical(type, "text")) {
      score <- pg_grade_text(answer, as.character(unlist(response$text) %||% ""))$score
    }
  }
  score <- pg_round(max(0, min(1, score)), 3)
  list(score = score, correct = score >= 0.999, partial = score > 0 && score < 0.999)
}

# ---- ability estimation --------------------------------------------------------------

pg_prob <- function(theta, a, b, c) c + (1 - c) * stats::plogis(a * (theta - b))

#' Expected a-posteriori ability estimate (3PL IRT, fractional scores allowed)
#' @param a,b,c Item discrimination, difficulty and guessing parameters.
#' @param score Scores in 0-1.
#' @param prior Normal prior, `list(mu, sd)`.
#' @return `list(theta, se)`.
#' @export
pg_eap <- function(a, b, c, score, prior = PG_PRIOR) {
  keep <- !is.na(score)
  a <- a[keep]; b <- b[keep]; c <- c[keep]; score <- score[keep]
  lp <- vapply(PG_GRID, function(t) {
    z <- (t - prior$mu) / prior$sd
    p <- pmin(1 - 1e-9, pmax(1e-9, pg_prob(t, a, b, c)))
    -0.5 * z * z + sum(score * log(p) + (1 - score) * log(1 - p))
  }, numeric(1))
  w <- exp(lp - max(lp)); w <- w / sum(w)
  m <- sum(PG_GRID * w)
  list(theta = round(m, 3), se = round(sqrt(sum((PG_GRID - m)^2 * w)), 3))
}

#' Score (0-10) from ability, and the band of a score
#'
#' `pg_score10()` maps the ability estimate to the 0-10 scale used in all
#' reports. The five bands are two points wide and are labelled with indicative
#' CEFR levels: Starter (0-2), A1 (2-4), A2 (4-6), B1 (6-8), B2 (8-10).
#' `pg_band()` returns the band (1-5) of a score.
#' @param theta Ability estimate(s).
#' @param score Score(s) on the 0-10 scale.
#' @return Numeric scores rounded to one decimal; integer bands.
#' @export
pg_score10 <- function(theta) {
  x <- PG_SCALE_THETA; y <- PG_SCALE_SCORE; n <- length(x)
  vapply(theta, function(t) {
    if (is.na(t)) return(NA_real_)
    if (t <= x[1]) return(y[1])
    if (t >= x[n]) return(y[n])
    i <- which(t <= x[-1])[1]
    pg_round(y[i] + (t - x[i]) / (x[i + 1] - x[i]) * (y[i + 1] - y[i]), 1)
  }, numeric(1))
}

#' @rdname pg_score10
#' @export
pg_band <- function(score) as.integer(pmin(5L, pmax(1L, floor(score / 2 + 1e-9) + 1L)))

#' Score one skill area from graded answers
#' @param resp Data frame with columns `a`, `b`, `c`, `score`.
#' @param self_rating Self-rating on the 0-10 scale, or `NA`.
#' @return A list: ability, 0-10 score with its 95% range, band, self-rating and gap.
#' @export
pg_score_area <- function(resp, self_rating = NA) {
  est <- pg_eap(resp$a, resp$b, resp$c, resp$score)
  sc <- pg_score10(est$theta); lv <- pg_band(sc)
  list(n = nrow(resp), theta = est$theta, se = est$se, score = sc,
       ciLow = pg_score10(est$theta - 1.96 * est$se), ciHigh = pg_score10(est$theta + 1.96 * est$se),
       level = lv, levelName = PG_BANDS[lv], accuracy = round(mean(resp$score), 3),
       selfRating = if (is.na(self_rating)) NULL else self_rating,
       gap = if (is.na(self_rating)) NULL else pg_round(self_rating - sc, 1))
}
