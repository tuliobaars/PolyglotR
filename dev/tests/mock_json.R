# Stand-in for jsonlite (webR has no packages): fromJSON() only; adapted from QuantSkill.
# Used only by the dev test harness; string tokens are located with precomputed
# quote positions, so large messages parse in linear time.
mockjson_fromJSON <- function(txt, simplifyVector = TRUE) {
  if (length(txt) == 1 && nchar(txt) < 400 && !grepl("^\\s*[\\[{\"]", txt) && file.exists(txt)) txt <- readLines(txt, encoding = "UTF-8", warn = FALSE)
  s <- paste(txt, collapse = "\n")
  chars <- strsplit(s, "")[[1]]; n <- length(chars); i <- 1L
  q <- which(chars == "\"")
  bs <- chars == "\\"
  # a quote is escaped when preceded by an odd number of backslashes
  esc <- vapply(q, function(p) { k <- 0L; j <- p - 1L; while (j >= 1L && bs[j]) { k <- k + 1L; j <- j - 1L }; k %% 2L == 1L }, logical(1))
  endq <- q[!esc]
  unescape <- function(x) {
    if (!grepl("\\", x, fixed = TRUE)) return(x)
    x <- gsub("\\\\\\\\", "\001", x)                    # protect escaped backslashes
    m <- gregexpr("\\\\u[0-9a-fA-F]{4}", x)
    regmatches(x, m) <- lapply(regmatches(x, m), function(u) vapply(u, function(v) intToUtf8(strtoi(substr(v, 3, 6), 16L)), ""))
    x <- gsub("\\\\n", "\n", x); x <- gsub("\\\\t", "\t", x); x <- gsub("\\\\r", "\r", x)
    x <- gsub("\\\\b", "\b", x); x <- gsub("\\\\f", "\f", x); x <- gsub("\\\\/", "/", x)
    x <- gsub("\\\\\"", "\"", x)
    gsub("\001", "\\", x, fixed = TRUE)
  }
  qi <- 1L
  parse_str <- function() {
    while (endq[qi] <= i) qi <<- qi + 1L
    e <- endq[qi]; qi <<- qi + 1L
    v <- if (e > i + 1L) paste(chars[(i + 1L):(e - 1L)], collapse = "") else ""
    i <<- e + 1L
    unescape(v)
  }
  ws <- function() while (i <= n && (chars[i] == " " || chars[i] == "\n" || chars[i] == "\t" || chars[i] == "\r")) i <<- i + 1L
  val <- function() {
    ws(); ch <- chars[i]
    if (ch == "{") {
      i <<- i + 1L; keys <- character(); vals <- list(); ws()
      if (chars[i] == "}") { i <<- i + 1L; return(structure(list(), names = character())) }
      repeat {
        ws(); k <- parse_str(); ws(); i <<- i + 1L
        v <- val(); keys <- c(keys, k); vals[length(vals) + 1L] <- list(v); ws()
        if (chars[i] == ",") { i <<- i + 1L; next }
        i <<- i + 1L; break
      }
      names(vals) <- keys
      return(vals)
    }
    if (ch == "[") {
      i <<- i + 1L; res <- vector("list", 16L); m <- 0L; ws()
      if (chars[i] == "]") { i <<- i + 1L; return(if (simplifyVector) vector() else list()) }
      repeat {
        v <- val(); m <- m + 1L
        if (m > length(res)) length(res) <- 2L * length(res)
        if (!is.null(v)) res[[m]] <- v
        ws()
        if (chars[i] == ",") { i <<- i + 1L; next }
        i <<- i + 1L; break
      }
      res <- res[seq_len(m)]
      if (simplifyVector && all(vapply(res, function(x) is.null(x) || (is.atomic(x) && length(x) == 1), logical(1)))) {
        res[vapply(res, is.null, logical(1))] <- NA
        return(unlist(res))
      }
      return(res)
    }
    if (ch == "\"") return(parse_str())
    if (ch == "t") { i <<- i + 4L; return(TRUE) }
    if (ch == "f") { i <<- i + 5L; return(FALSE) }
    if (ch == "n") { i <<- i + 4L; return(NULL) }
    j <- i; while (i <= n && grepl("[-+0-9.eE]", chars[i])) i <<- i + 1L
    tok <- paste(chars[j:(i - 1L)], collapse = "")
    num <- as.numeric(tok)
    if (!grepl("[.eE]", tok) && abs(num) < .Machine$integer.max) as.integer(num) else num
  }
  val()
}
