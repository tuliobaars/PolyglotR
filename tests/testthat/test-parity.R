# The R server and the JavaScript front-end must agree on everything they both compute.
# The fixture holds the JavaScript engine's answers (node dev/tests/make_parity.mjs).
fx <- jsonlite::fromJSON(test_path("fixtures", "parity.json"), simplifyVector = FALSE)
num <- function(x) if (is.null(x)) NA_real_ else as.numeric(x)

test_that("names: cleaning, keys and validation match the browser", {
  for (x in fx$names) {
    expect_equal(pg_clean_name(x$input), x$clean, label = x$input)
    expect_equal(pg_name_key(x$input), x$key, label = x$input)
    expect_equal(pg_valid_name(x$input), x$valid, label = x$input)
  }
})

test_that("accent folding, pinyin marks and text normalisation match", {
  for (x in fx$fold) expect_equal(pg_fold(x$input), x$out, label = x$input)
  for (x in fx$pinyin) expect_equal(pg_pinyin_marks(x$input), x$out, label = x$input)
  for (x in fx$normText) expect_equal(pg_norm_text(x$input), x$out, label = x$input)
})

test_that("typed-answer and check grading match", {
  for (x in fx$gradeText) expect_equal(pg_grade_text(x$accepted, x$typed)$score, x$score, label = paste(x$accepted, "/", x$typed))
  for (x in fx$grade) expect_equal(pg_grade(x$type, x$answer, x$response)$score, x$score, label = paste(x$type, x$answer))
})

test_that("IRT estimates, the 0-10 scale and bands match", {
  col <- function(rs, k) vapply(rs, function(r) as.numeric(r[[k]]), 0)
  for (x in fx$eap) {
    e <- pg_eap(col(x$responses, "a"), col(x$responses, "b"), col(x$responses, "c"), col(x$responses, "score"))
    expect_equal(e$theta, x$theta, tolerance = 1e-9); expect_equal(e$se, x$se, tolerance = 1e-9)
  }
  for (x in fx$score10) expect_equal(pg_score10(x$theta), x$score, label = paste("theta", x$theta))
  for (x in fx$band) expect_equal(pg_band(x$score), as.integer(x$band), label = paste("score", x$score))
  for (x in fx$scoreOf) {
    rs <- data.frame(a = col(x$responses, "a"), b = col(x$responses, "b"), c = col(x$responses, "c"), score = col(x$responses, "score"))
    s <- pg_score_area(rs, if (is.null(x$self)) NA else x$self)
    for (k in c("n", "theta", "se", "score", "ciLow", "ciHigh", "accuracy")) expect_equal(num(s[[k]]), num(x$out[[k]]), label = k)
    expect_equal(s$level, as.integer(x$out$level))
    expect_equal(num(s$gap), num(x$out$gap))
  }
})

test_that("streaks match", {
  for (x in fx$streak) expect_equal(pg_streak(x$days, as.Date(x$today)), as.integer(x$n))
})

test_that("profile merging keeps the same things as in the browser", {
  for (x in fx$merge) {
    m <- pg_merge_profile(x$a, x$b)
    o <- x$out
    expect_equal(num(m$xp), num(o$xp)); expect_equal(num(m$createdAt), num(o$createdAt)); expect_equal(num(m$updatedAt), num(o$updatedAt))
    expect_equal(jsonlite::fromJSON(pg_to_json(m$days)), jsonlite::fromJSON(pg_to_json(o$days)))
    expect_equal(jsonlite::fromJSON(pg_to_json(m$badges)), jsonlite::fromJSON(pg_to_json(o$badges)))
    expect_equal(vapply(m$edits %||% list(), function(e) e$id, ""), unlist(o$edits) %||% character())   # content corrections, time order
    expect_setequal(names(m$courses), names(o$courses))
    for (ck in names(o$courses)) {
      a <- m$courses[[ck]]; b <- o$courses[[ck]]
      expect_equal(num(a$startedAt), num(b$startedAt))
      expect_setequal(names(a$lessons), names(b$lessons))
      for (l in names(b$lessons)) expect_equal(num(a$lessons[[l]]$best), num(b$lessons[[l]]$best))
      expect_setequal(names(a$cards), names(b$cards))
      for (w in names(b$cards)) expect_equal(a$cards[[w]]$last, b$cards[[w]]$last)
      for (s in names(b$skills)) expect_equal(num(a$skills[[s]]$n), num(b$skills[[s]]$n))
      for (s in names(b$counters)) expect_equal(num(a$counters[[s]]), num(b$counters[[s]]))
      expect_equal(vapply(a$mistakes %||% list(), function(r) r$ref, ""), unlist(b$mistakes) %||% character())
      expect_setequal(vapply(a$checks %||% list(), function(r) r$id, ""), unlist(b$checks) %||% character())
      expect_setequal(names(a$words) %||% character(), names(b$words) %||% character())   # read / heard / said / written per word
      for (w in names(b$words)) for (f in names(b$words[[w]])) expect_equal(num(a$words[[w]][[f]]), num(b$words[[w]][[f]]))
    }
  }
})
