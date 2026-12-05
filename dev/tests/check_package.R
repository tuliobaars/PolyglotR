# Static package checks + the testthat suite, runnable without a local R in webR
# (see dev/tests/run_all.sh):  node dev/tests/webr_run.mjs dev/tests/check_package.R DESCRIPTION NAMESPACE R man tests inst dev/tests
# With a local R, prefer: Rscript -e 'devtools::test()' and R CMD check.
problems <- character()
note <- function(...) { m <- paste0(...); problems <<- c(problems, m); cat("  PROBLEM:", m, "\n") }
t0 <- Sys.time()

cat("== DESCRIPTION\n")
d <- read.dcf("DESCRIPTION")
for (f in c("Package", "Version", "Title", "Description", "License", "Imports", "Encoding")) if (!f %in% colnames(d)) note("DESCRIPTION lacks ", f)
imports <- trimws(sub("\\(.*", "", strsplit(d[, "Imports"], ",")[[1]]))
suggests <- trimws(sub("\\(.*", "", strsplit(d[, "Suggests"], ",")[[1]]))
cat("   package", d[, "Package"], d[, "Version"], "| imports:", paste(imports, collapse = " "), "\n")

cat("== R code: parses, ASCII only, declared dependencies\n")
rfiles <- sort(list.files("R", pattern = "\\.R$", full.names = TRUE))
used <- character()
for (f in rfiles) {
  ex <- tryCatch(parse(f, keep.source = FALSE), error = function(e) { note(f, " does not parse: ", conditionMessage(e)); NULL })
  if (length(tools::showNonASCIIfile(f))) note(f, " has non-ASCII characters")
  txt <- readLines(f, warn = FALSE)
  used <- c(used, sub("::$", "", unlist(regmatches(txt, gregexpr("\\b([A-Za-z][A-Za-z0-9.]*)::", txt)))))
}
used <- setdiff(unique(used), c("base", "PolyglotR"))
undeclared <- setdiff(used, c(imports, suggests))
if (length(undeclared)) note("packages used with :: but not declared: ", paste(undeclared, collapse = ", "))
unused <- setdiff(imports, used)
if (length(unused)) note("Imports not used in R/: ", paste(unused, collapse = ", "))
cat("   packages used via :: ", paste(sort(used), collapse = " "), "\n")

cat("== load package code (jsonlite stand-in, system.file -> inst/)\n")
source("dev/tests/mock_json.R")
system.file <- function(..., package = "base") {
  if (identical(package, "PolyglotR")) { p <- file.path("inst", ...); if (file.exists(p)) normalizePath(p) else "" }
  else base::system.file(..., package = package)
}
for (f in rfiles) eval(parse(text = gsub("jsonlite::", "mockjson_", readLines(f, encoding = "UTF-8"), fixed = TRUE), encoding = "UTF-8"), envir = globalenv())

cat("== NAMESPACE exports exist and are documented\n")
exports <- sub("^export\\((.*)\\)$", "\\1", grep("^export\\(", readLines("NAMESPACE"), value = TRUE))
for (e in exports) if (!exists(e, mode = "function")) note("exported but not defined: ", e)
tagged <- unlist(lapply(rfiles, function(f) { l <- readLines(f); i <- grep("^#' @export", l)
  vapply(i, function(k) { j <- k + 1; while (!grepl("<- function", l[j])) j <- j + 1; sub("\\s*<-.*", "", l[j]) }, "") }))
if (!setequal(tagged, exports)) note("@export tags and NAMESPACE differ: ", paste(setdiff(union(tagged, exports), intersect(tagged, exports)), collapse = ", "))

cat("== Rd files: checkRd, aliases, usage matches the code\n")
rds <- list.files("man", pattern = "\\.Rd$", full.names = TRUE)
aliases <- character()
for (f in rds) {
  res <- tools::checkRd(f)
  if (length(res)) note(f, ": ", paste(res, collapse = "; "))
  rd <- tools::parse_Rd(f)
  tags <- vapply(rd, function(x) attr(x, "Rd_tag"), "")
  aliases <- c(aliases, unlist(lapply(rd[tags == "\\alias"], as.character)))
  usage <- paste(unlist(lapply(rd[tags == "\\usage"], as.character)), collapse = "")
  if (nzchar(trimws(usage))) {
    calls <- tryCatch(as.list(parse(text = usage)), error = function(e) { note(f, " usage does not parse"); list() })
    documented <- unlist(lapply(rd[tags == "\\arguments"], function(a) unlist(lapply(a, function(it) if (identical(attr(it, "Rd_tag"), "\\item")) trimws(strsplit(as.character(it[[1]]), ",")[[1]])))))
    for (cl in calls) {
      fn <- as.character(cl[[1]]); if (!exists(fn)) { note(f, ": usage of unknown function ", fn); next }
      args <- as.list(cl)[-1]; nms <- names(args) %||% rep("", length(args))
      ua <- vapply(seq_along(args), function(k) if (nzchar(nms[k])) nms[k] else deparse(args[[k]]), "")
      fa <- as.character(names(formals(get(fn))))
      if (!identical(fa, ua)) note(f, ": usage of ", fn, " (", paste(ua, collapse = ","), ") != formals (", paste(fa, collapse = ","), ")")
      miss <- setdiff(fa, documented); if (length(miss)) note(f, ": undocumented arguments ", paste(miss, collapse = ","))
    }
  }
  # runnable examples (outside \dontrun) must run
  ex <- tryCatch({ tf <- tempfile(fileext = ".R"); tools::Rd2ex(f, tf); if (file.exists(tf)) readLines(tf) else character() }, error = function(e) character())
  if (length(ex)) {
    ok <- tryCatch({ eval(parse(text = gsub("jsonlite::", "mockjson_", ex, fixed = TRUE)), envir = new.env(parent = globalenv())); TRUE },
                   error = function(e) { note(f, ": example fails: ", conditionMessage(e)); FALSE })
  }
}
for (e in exports) if (!e %in% aliases) note("export without documentation: ", e)
cat("   ", length(rds), "Rd files,", length(exports), "exports\n")

cat("== testthat suite (shim)\n")
source("dev/tests/testthat_shim.R")
tsrc <- function(f) eval(parse(text = gsub("PolyglotR:::", "", gsub("jsonlite::", "mockjson_", readLines(f, encoding = "UTF-8"), fixed = TRUE), fixed = TRUE), encoding = "UTF-8"), envir = globalenv())
for (f in sort(list.files("tests/testthat", pattern = "^helper.*\\.R$", full.names = TRUE))) tsrc(f)
for (f in sort(list.files("tests/testthat", pattern = "^test.*\\.R$", full.names = TRUE))) { cat(" ", basename(f), "\n"); tsrc(f) }
cat(sprintf("\nTESTS: %d expectations passed, %d failed, %d errors, %d skipped\n", .tt$pass, .tt$fail, .tt$err, .tt$skip))
cat(sprintf("STATIC PROBLEMS: %d\n", length(problems)))
cat(sprintf("(%.0f s)\n", as.numeric(difftime(Sys.time(), t0, units = "secs"))))
