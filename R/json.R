# ---------------------------------------------------------------------------
# Minimal, dependency-free JSON serialiser (base R), adapted from QuantSkill.
# Used by the curriculum build and by the Shiny server so that both produce
# exactly the structures the front-end expects.
#
#   * NULL / length-0 / NA                -> null
#   * atomic length 1 (not AsIs)          -> scalar
#   * atomic length != 1, or I(x)         -> array
#   * named list                          -> object
#   * unnamed list                        -> array
#   * class "json" character              -> inserted verbatim
# Strings are escaped for safe inlining inside <script> ("<" -> \u003c).
# ---------------------------------------------------------------------------

pg_json_escape <- function(x) {
  if (!length(x)) return(character())
  x <- enc2utf8(as.character(x))
  x <- gsub("\\", "\\\\", x, fixed = TRUE)
  x <- gsub("\"", "\\\"", x, fixed = TRUE)
  x <- gsub("\n", "\\n", x, fixed = TRUE)
  x <- gsub("\r", "\\r", x, fixed = TRUE)
  x <- gsub("\t", "\\t", x, fixed = TRUE)
  x <- gsub("\b", "\\b", x, fixed = TRUE)
  x <- gsub("\f", "\\f", x, fixed = TRUE)
  x <- gsub("<", "\\u003c", x, fixed = TRUE)
  x <- gsub("\u2028", "\\u2028", x, fixed = TRUE)
  x <- gsub("\u2029", "\\u2029", x, fixed = TRUE)
  x <- gsub("([\001-\037])", "", x, perl = TRUE)       # remaining control characters
  paste0("\"", x, "\"")
}

pg_json_atom <- function(v) {
  if (is.factor(v)) v <- as.character(v)
  out <- character(length(v))
  na <- is.na(v)
  if (is.logical(v)) out[!na] <- ifelse(v[!na], "true", "false")
  else if (is.numeric(v)) {
    ok <- !na & is.finite(v)
    out[ok] <- vapply(v[ok], function(z) if (z == round(z) && abs(z) < 1e15) sprintf("%.0f", z) else as.character(z), "")
    out[!ok] <- "null"
  } else out[!na] <- pg_json_escape(v[!na])
  out[na] <- "null"
  out
}

#' Serialise R objects to JSON (dependency-free)
#'
#' Length-1 vectors become scalars unless wrapped in [I()]; named lists become
#' objects; `NA`/`NULL` become `null`; strings are escaped for safe inlining in
#' HTML (`<` is written as `\\u003c`).
#' @param x An R object.
#' @return A JSON string.
#' @examples
#' pg_to_json(list(name = "Ana", xp = 120, units = I("greetings")))
#' @export
pg_to_json <- function(x) {
  if (inherits(x, "json")) return(paste(as.character(x), collapse = ""))
  if (is.null(x)) return("null")
  if (is.data.frame(x)) {            # data frames -> array of row objects
    rows <- lapply(seq_len(nrow(x)), function(i) lapply(as.list(x[i, , drop = FALSE]), function(v) v[[1]]))
    return(pg_to_json(rows))
  }
  if (is.list(x)) {
    if (!length(x)) return(if (is.null(names(x))) "[]" else "{}")
    nm <- names(x)
    parts <- vapply(x, pg_to_json, character(1))
    if (!is.null(nm) && all(nzchar(nm)))
      return(paste0("{", paste0(pg_json_escape(nm), ":", parts, collapse = ","), "}"))
    return(paste0("[", paste(parts, collapse = ","), "]"))
  }
  as_array <- inherits(x, "AsIs") || length(x) != 1
  if (inherits(x, "AsIs")) class(x) <- setdiff(class(x), "AsIs")
  if (length(x) == 0) return(if (as_array) "[]" else "null")
  a <- pg_json_atom(x)
  if (as_array) paste0("[", paste(a, collapse = ","), "]") else a
}

#' Mark a character string as pre-serialised JSON (inserted as is by [pg_to_json()])
#' @noRd
pg_json_verbatim <- function(txt) structure(paste(txt, collapse = ""), class = "json")

#' An empty JSON object (`{}`), which a named empty list cannot express portably.
#' @noRd
pg_json_obj <- function() structure(list(), names = character())
