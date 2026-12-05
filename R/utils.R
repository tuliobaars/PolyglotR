# Small internal helpers ---------------------------------------------------------

`%||%` <- function(a, b) if (is.null(a) || length(a) == 0) b else a

# names() that is never NULL (JSON objects may arrive as empty unnamed lists)
pg_names <- function(x) { n <- names(x); if (is.null(n)) character(length(x)) else n }

#' Read an environment variable, treating empty values as unset
#' @noRd
pg_env <- function(name, default = "") {
  v <- Sys.getenv(name, "")
  if (nzchar(v)) v else default
}

pg_now <- function() format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")

#' Identifiers coming from the browser end up in file names: be strict.
#' @noRd
pg_valid_id <- function(x) {
  is.character(x) && length(x) == 1 && !is.na(x) && grepl("^[A-Za-z0-9_-]{4,64}$", x)
}
pg_check_id <- function(x, what = "id") {
  if (!pg_valid_id(x)) stop("Invalid ", what, ".", call. = FALSE)
  x
}

pg_from_json <- function(txt, simplify = FALSE) jsonlite::fromJSON(txt, simplifyVector = simplify)

pg_read_file <- function(path) {
  # byte-exact (keeps final newlines), declared UTF-8
  size <- file.info(path)$size
  if (is.na(size) || size == 0) return("")
  x <- readChar(path, size, useBytes = TRUE)
  Encoding(x) <- "UTF-8"
  x
}

pg_ensure_dir <- function(dir) { dir.create(dir, recursive = TRUE, showWarnings = FALSE); dir }

#' Write text atomically (temp file + rename) so readers never see partial files.
#' @noRd
pg_write_atomic <- function(text, path) {
  pg_ensure_dir(dirname(path))
  tmp <- paste0(path, ".tmp-", Sys.getpid(), "-", format(as.numeric(Sys.time()) * 1e6, scientific = FALSE, digits = 16))   # no RNG use
  writeBin(charToRaw(enc2utf8(paste(text, collapse = "\n"))), tmp)
  if (!file.rename(tmp, path)) { file.copy(tmp, path, overwrite = TRUE); unlink(tmp) }
  invisible(path)
}

# ---- learner names ---------------------------------------------------------------
# A profile is identified by a name (no password, as in the first PolyglotR draft).
# Names match case-insensitively and ignore repeated or unusual spaces. The same
# rules live in srcjs/js/20-engine.js (PG.engine.validName / nameKey).

PG_NAME_RE <- "^[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N} _'\u2019-]{0,29}$"

#' Learner names: cleaning, matching key and validation
#'
#' `pg_clean_name()` collapses runs of (Unicode) spaces and trims;
#' `pg_name_key()` is the case-insensitive key used to find a profile;
#' `pg_valid_name()` accepts 1 to 30 letters or digits (any script), plus
#' spaces, hyphens, apostrophes and underscores after the first character.
#' @param x Character vector of names.
#' @return A character or logical vector.
#' @examples
#' pg_name_key("  Ana   LIMA ")
#' pg_valid_name(c("Ana", "\u674e\u660e", "_x"))
#' @export
pg_name_key <- function(x) tolower(pg_clean_name(x))

#' @rdname pg_name_key
#' @export
pg_clean_name <- function(x) trimws(gsub("[\\p{Z}\\s]+", " ", enc2utf8(as.character(x)), perl = TRUE))

#' @rdname pg_name_key
#' @export
pg_valid_name <- function(x) grepl(PG_NAME_RE, pg_clean_name(x), perl = TRUE)

# ---- slugs and hashes --------------------------------------------------------------

# Latin letters with diacritics -> ASCII (portable: iconv's //TRANSLIT differs between platforms).
PG_FOLD_FROM <- "\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f9\u00fa\u00fb\u00fc\u00fd\u00ff\u0101\u0113\u012b\u014d\u016b\u01ce\u011b\u01d0\u01d2\u01d4\u01d6\u01d8\u01da\u01dc"
PG_FOLD_TO   <- "aaaaaaceeeeiiiinooooouuuuyyaeiouaeiouuuuu"

PG_FOLD2 <- c("\u00df" = "ss", "\u0153" = "oe", "\u00e6" = "ae", "\u0623" = "\u0627", "\u0625" = "\u0627", "\u0622" = "\u0627", "\u0671" = "\u0627",
              "\u0649" = "\u064a", "\u0629" = "\u0647", "\u0624" = "\u0648", "\u0626" = "\u064a", "\u0901" = "\u0902", "\u093c" = "")
pg_fold <- function(x) {
  x <- chartr(PG_FOLD_FROM, PG_FOLD_TO, tolower(enc2utf8(as.character(x))))
  for (k in names(PG_FOLD2)) x <- gsub(k, PG_FOLD2[[k]], x, fixed = TRUE)
  x
}

pg_slug <- function(x, n = 40) {
  if (is.null(x) || !length(x) || is.na(x[1])) x <- "anonymous"
  x <- gsub("[^a-z0-9]+", "-", pg_fold(x[1]))
  x <- gsub("^-+|-+$", "", x)
  if (nzchar(x)) substr(x, 1, n) else "learner"
}

#' 32-bit FNV-1a hash of the UTF-8 bytes of a string, as 8 hex digits.
#' Doubles keep the arithmetic exact (no integer overflow).
#' @noRd
pg_hash <- function(x) {
  h <- 2166136261
  for (b in as.integer(charToRaw(enc2utf8(x)))) {
    lo <- h %% 256
    h <- h - lo + bitwXor(as.integer(lo), b)                        # xor only touches the low byte
    h <- ((h * 403) %% 2^32 + (h %% 2^8) * 2^24) %% 2^32              # h * 16777619 (= 2^24 + 403) mod 2^32
  }
  paste0(sprintf("%04x", as.integer(h %/% 2^16)), sprintf("%04x", as.integer(h %% 2^16)))
}
