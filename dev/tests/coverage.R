# Statement coverage of the package's R code by the testthat suite, without covr (runs in webR:
#   node dev/tests/webr_run.mjs dev/tests/coverage.R DESCRIPTION R tests inst dev/tests --out=dev/tests/_coverage.tsv
# With a local R you can use covr instead: covr::package_coverage() / covr::report()).
#
# How: every R file is parsed with its source references; each statement inside a `{ }` block and each
# branch of `if`/`else`, `switch` and `tryCatch` handlers gets a counter; the suite runs through the
# testthat stand-in; a statement is covered when its counter was hit. Like covr, this counts
# statements (not lines) and reports them per file and per function, with the lines never run.
source("dev/tests/mock_json.R")
system.file <- function(..., package = "base") {
  if (identical(package, "PolyglotR")) { p <- file.path("inst", ...); if (file.exists(p)) normalizePath(p) else "" }
  else base::system.file(..., package = package)
}
.cov <- new.env()
.cov$hit <- integer(); .cov$file <- character(); .cov$line <- integer(); .cov$fun <- character()
.pg_cov <- function(i) .cov$hit[i] <- .cov$hit[i] + 1L
cov_new <- function(file, line, fun) {
  i <- length(.cov$hit) + 1L
  .cov$hit[i] <- 0L; .cov$file[i] <- file; .cov$line[i] <- as.integer(line); .cov$fun[i] <- fun
  i
}
is_missing_arg <- function(lst, i) identical(lst[i], list(quote(expr = )))
counted <- function(expr, file, line, fun) { i <- cov_new(file, line, fun); call("{", call(".pg_cov", i), expr) }
# instrument one expression; `line` is the best known source line
cov_walk <- function(e, file, line, fun) {
  if (!is.call(e)) return(e)
  head <- e[[1]]
  if (identical(head, as.name("{"))) {
    sr <- attr(e, "srcref")
    for (k in seq_along(e)[-1]) {
      ln <- if (!is.null(sr) && length(sr) >= k) sr[[k]][1] else line
      e[[k]] <- counted(cov_walk(e[[k]], file, ln, fun), file, ln, fun)
    }
    attr(e, "srcref") <- NULL; attr(e, "srcfile") <- NULL; attr(e, "wholeSrcref") <- NULL
    return(e)
  }
  if (identical(head, as.name("function"))) {
    b <- e[[3]]
    e[[3]] <- if (is.call(b) && identical(b[[1]], as.name("{"))) cov_walk(b, file, line, fun) else counted(cov_walk(b, file, line, fun), file, line, fun)
    if (length(e) >= 4) e[[4]] <- NULL        # drop the srcref of the function
    return(e)
  }
  branch <- function(x) if (is.call(x) && identical(x[[1]], as.name("{"))) cov_walk(x, file, line, fun) else counted(cov_walk(x, file, line, fun), file, line, fun)
  if (identical(head, as.name("if"))) {
    e[[2]] <- cov_walk(e[[2]], file, line, fun)
    e[[3]] <- branch(e[[3]])
    if (length(e) == 4) e[[4]] <- branch(e[[4]])
    return(e)
  }
  if (identical(head, as.name("switch"))) {
    for (k in seq_along(e)[-(1:2)]) if (!is_missing_arg(as.list(e), k)) e[[k]] <- branch(e[[k]])
    return(e)
  }
  lst <- as.list(e)
  for (k in seq_along(lst)[-1]) if (!is_missing_arg(lst, k) && is.call(lst[[k]])) e[[k]] <- cov_walk(lst[[k]], file, line, fun)
  e
}

rfiles <- sort(list.files("R", pattern = "\\.R$", full.names = TRUE))
for (f in rfiles) {
  txt <- gsub("jsonlite::", "mockjson_", readLines(f, encoding = "UTF-8"), fixed = TRUE)
  exprs <- parse(text = txt, keep.source = TRUE, srcfile = srcfilecopy(f, txt))
  srs <- attr(exprs, "srcref")
  for (k in seq_along(exprs)) {
    e <- exprs[[k]]; ln <- srs[[k]][1]
    fun <- if (is.call(e) && as.character(e[[1]]) %in% c("<-", "=") && is.name(e[[2]])) as.character(e[[2]]) else "(top level)"
    if (is.call(e) && as.character(e[[1]]) %in% c("<-", "=") && is.call(e[[3]]) && identical(e[[3]][[1]], as.name("function")))
      e[[3]] <- cov_walk(e[[3]], basename(f), ln, fun)
    eval(e, envir = globalenv())
  }
}
n_stmt <- length(.cov$hit)
cat("instrumented", n_stmt, "statements in", length(rfiles), "files\n")

# ---- run the suite (same harness as dev/tests/check_package.R)
source("dev/tests/testthat_shim.R")
tsrc <- function(f) eval(parse(text = gsub("PolyglotR:::", "", gsub("jsonlite::", "mockjson_", readLines(f, encoding = "UTF-8"), fixed = TRUE), fixed = TRUE), encoding = "UTF-8"), envir = globalenv())
invisible(capture.output({
  for (f in sort(list.files("tests/testthat", pattern = "^helper.*\\.R$", full.names = TRUE))) tsrc(f)
  for (f in sort(list.files("tests/testthat", pattern = "^test.*\\.R$", full.names = TRUE))) tsrc(f)
}))
cat(sprintf("suite: %d expectations passed, %d failed, %d errors\n", .tt$pass, .tt$fail, .tt$err))

# ---- report
d <- data.frame(file = .cov$file, fun = .cov$fun, line = .cov$line, hit = .cov$hit, stringsAsFactors = FALSE)
pct <- function(x) sprintf("%5.1f%%", 100 * mean(x > 0))
byfile <- do.call(rbind, lapply(split(d, d$file), function(x) data.frame(file = x$file[1], statements = nrow(x), covered = sum(x$hit > 0), stringsAsFactors = FALSE)))
byfile$coverage <- sprintf("%5.1f%%", 100 * byfile$covered / byfile$statements)
cat("\n== R statement coverage by file\n")
print(byfile[order(byfile$file), ], row.names = FALSE)
cat(sprintf("\nR COVERAGE: %.1f%% (%d of %d statements)\n", 100 * mean(d$hit > 0), sum(d$hit > 0), nrow(d)))
byfun <- do.call(rbind, lapply(split(d, paste(d$file, d$fun)), function(x) data.frame(file = x$file[1], fun = x$fun[1], statements = nrow(x), covered = sum(x$hit > 0))))
low <- byfun[byfun$covered < byfun$statements, ]
low <- low[order(low$covered / low$statements), ]
cat("\n== functions not fully covered (uncovered lines)\n")
for (i in seq_len(nrow(low))) {
  x <- d[d$file == low$file[i] & d$fun == low$fun[i] & d$hit == 0, ]
  cat(sprintf("  %-14s %-26s %3d/%-3d  lines %s\n", low$file[i], low$fun[i], low$covered[i], low$statements[i], paste(unique(x$line), collapse = ",")))
}
dir.create("dev/tests", showWarnings = FALSE)
utils::write.table(d, "dev/tests/_coverage.tsv", sep = "\t", row.names = FALSE, quote = FALSE)
