# Minimal testthat stand-in for webR (no packages available there); adapted from QuantSkill.
.tt <- new.env(); .tt$pass <- 0L; .tt$fail <- 0L; .tt$skip <- 0L; .tt$err <- 0L; .tt$test <- ""
test_path <- function(...) file.path("tests", "testthat", ...)
.tt_fail <- function(msg) { .tt$fail <- .tt$fail + 1L; if (.tt$fail < 40) cat("    FAIL [", .tt$test, "] ", msg, "\n", sep = "") }
.tt_ok <- function(cond, msg) if (isTRUE(cond)) .tt$pass <- .tt$pass + 1L else .tt_fail(msg)
.lbl <- function(x) paste(deparse(x, width.cutoff = 60L)[1], collapse = "")
# testthat 3rd edition: expect_equal() compares attributes (names, classes) too, like waldo::compare()
expect_equal <- function(object, expected, tolerance = 1.5e-8, label = NULL, ignore_attr = FALSE, ...) {
  ok <- isTRUE(all.equal(object, expected, tolerance = tolerance, check.attributes = !isTRUE(ignore_attr)))
  .tt_ok(ok, paste0(label %||% .lbl(substitute(object)), ": got ", paste(utils::head(format(object), 3), collapse = ","), " expected ", paste(utils::head(format(expected), 3), collapse = ",")))
}
expect_identical <- function(object, expected, ...) .tt_ok(identical(object, expected), paste(.lbl(substitute(object)), "not identical"))
expect_true <- function(object, ...) .tt_ok(isTRUE(object), paste(.lbl(substitute(object)), "is not TRUE"))
expect_false <- function(object, ...) .tt_ok(identical(object, FALSE) || (is.logical(object) && length(object) == 1 && !is.na(object) && !object), paste(.lbl(substitute(object)), "is not FALSE"))
expect_null <- function(object, ...) .tt_ok(is.null(object), paste(.lbl(substitute(object)), "is not NULL"))
expect_length <- function(object, n) .tt_ok(length(object) == n, paste0(.lbl(substitute(object)), " has length ", length(object), " not ", n))
expect_match <- function(object, regexp, fixed = FALSE, ...) {
  if (!is.character(object)) stop("`object` must be a character vector")
  .tt_ok(length(object) > 0 && all(grepl(regexp, object, fixed = fixed)), paste(.lbl(substitute(object)), "does not match", regexp))
}
# like testthat: both sides must be vectors (NULL is an error, not an empty set)
expect_setequal <- function(object, expected) {
  if (!is.vector(object) || is.null(object)) stop("`object` must be a vector, not ", if (is.null(object)) "`NULL`" else class(object)[1])
  if (!is.vector(expected) || is.null(expected)) stop("`expected` must be a vector, not ", if (is.null(expected)) "`NULL`" else class(expected)[1])
  .tt_ok(setequal(object, expected), paste(.lbl(substitute(object)), "sets differ"))
}
expect_gt <- function(object, expected) .tt_ok(isTRUE(object > expected), paste(.lbl(substitute(object)), "not >", expected))
expect_error <- function(object, ...) .tt_ok(inherits(tryCatch({ object; NULL }, error = function(e) e), "error"), "no error")
skip_if_not_installed <- function(pkg) if (!requireNamespace(pkg, quietly = TRUE)) stop(structure(class = c("skip", "condition"), list(message = paste(pkg, "not installed"), call = NULL)))
test_that <- function(desc, code) {
  .tt$test <- desc
  r <- tryCatch({ eval(substitute(code), new.env(parent = globalenv())); "ok" },
                skip = function(e) { .tt$skip <- .tt$skip + 1L; paste("SKIP:", conditionMessage(e)) },
                error = function(e) { .tt$err <- .tt$err + 1L; paste("ERROR:", conditionMessage(e)) })
  cat(sprintf("  %-4s %s%s\n", if (r == "ok") "ok" else substr(r, 1, 4), desc, if (r == "ok") "" else paste0("  (", sub("^[A-Z]+: ", "", r), ")")))
}
