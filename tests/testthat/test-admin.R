test_that("learners, activity, checks, responses and the event log as data frames", {
  d <- pg_admin_fixture()
  l <- pg_learners(d)
  expect_equal(nrow(l), 2)                                           # Lia's course + Noor (no course yet)
  lia <- l[l$key == "lia", ]
  expect_equal(lia$course, "en>pt"); expect_equal(lia$lessons_done, 2); expect_equal(lia$words_learned, 1)
  expect_equal(lia$cards_due, 2); expect_equal(lia$practice_accuracy, 0.85); expect_equal(lia$xp_7d, 80); expect_equal(lia$streak, 2L)
  expect_true(is.na(l$course[l$key == "noor"]))
  a <- pg_activity(d)
  expect_equal(nrow(a), 2); expect_equal(sum(a$xp), 80); expect_equal(a$minutes[a$xp == 50], 10)
  ch <- pg_checks(d)
  expect_equal(nrow(ch), 1); expect_true(ch$verified); expect_equal(ch$area, "vocab"); expect_equal(ch$self_rating, 6)
  w <- pg_checks(d, "wide")
  expect_true(all(c("vocab_score", "vocab_band", "vocab_gap") %in% names(w)))
  expect_equal(nrow(pg_responses(d)), 2)
  ev <- pg_audit(d)$event
  expect_true(all(c("new_profile", "check_finish") %in% ev))
})

test_that("the archive holds the data and CSV exports; clean removes finished checks only", {
  d <- pg_admin_fixture()
  f <- tempfile(fileext = ".tar.gz")
  pg_archive(d, f)
  files <- utils::untar(f, list = TRUE, tar = "internal")
  expect_true(any(grepl("polyglotr-data/profiles/lia-", files)))
  expect_true(all(paste0("polyglotr-data/exports/", c("learners.csv", "activity.csv", "checks.csv", "checks_wide.csv")) %in% files))
  pg_archive(d, tempfile(fileext = ".tar.gz"), clean = TRUE)
  expect_false(dir.exists(file.path(d, "completed")))
  expect_length(list.files(file.path(d, "profiles")), 2)
})

test_that("empty data folders give empty data frames", {
  d <- pg_test_dir()
  expect_equal(nrow(pg_learners(d)), 0); expect_equal(nrow(pg_activity(d)), 0)
  expect_equal(nrow(pg_checks(d)), 0); expect_equal(nrow(pg_responses(d)), 0); expect_equal(nrow(pg_audit(d)), 0)
})

test_that("engagement: funnel, lessons, exercises, features, time per page, retention", {
  d <- pg_test_dir()
  day <- function(k, s = 0) as.numeric(as.POSIXct("2026-03-01 10:00:00", tz = "UTC")) * 1000 + k * 86400000 + s * 1000
  st1 <- pg_new_state(); st1$key <- "ana"; st2 <- pg_new_state(); st2$key <- "bo"
  E <- function(t, k, v = "", d = NULL, s = "s1") list(t = t, s = s, k = k, v = v, c = "en>pt", d = d)
  pg_usage_write(d, list(events = list(
    E(day(0), "session", d = list(mode = "html")), E(day(0, 1), "setup", d = list(step = "languages")), E(day(0, 2), "setup", d = list(step = "objectives")),
    E(day(0, 3), "objectives", d = list(ids = list("travel", "work"))), E(day(0, 4), "setup", d = list(step = "about")), E(day(0, 5), "setup", d = list(step = "plan")),
    E(day(0, 6), "setup", d = list(step = "done", choice = "path")),
    E(day(0, 10), "view", d = list(view = "path")), E(day(0, 70), "view_end", d = list(view = "path", ms = 60000)),
    E(day(0, 71), "lesson_start", "player", list(id = "greetings:words1", kind = "words1")),
    E(day(0, 80), "answer", "player", list(type = "pick:ex.meaning", ok = TRUE, ms = 3000)), E(day(0, 90), "answer", "player", list(type = "pick:ex.meaning", ok = FALSE, ms = 5000)),
    E(day(0, 200), "lesson_end", "player", list(id = "greetings:words1", kind = "words1", pct = 90, ms = 129000)),
    E(day(1), "view", d = list(view = "cards"), s = "s2"), E(day(1, 5), "cards", d = list(rating = "good"), s = "s2"),
    E(day(7), "lesson_start", "player", list(id = "greetings:words2", kind = "words2"), s = "s3"),
    E(day(7, 30), "lesson_quit", "player", list(id = "greetings:words2", kind = "words2", answered = 3), s = "s3"))), st1)
  pg_usage_write(d, list(events = list(
    E(day(2), "session", s = "t1"), E(day(2, 1), "setup", d = list(step = "languages"), s = "t1"), E(day(2, 3), "objectives", d = list(ids = list("travel")), s = "t1"),
    E(day(2, 9), "practice_start", "player", list(mode = "speaking"), s = "t1"), E(day(2, 60), "practice_end", "player", list(mode = "speaking", pct = 50, ms = 51000), s = "t1"),
    E(day(2, 61), "speak", d = list(score = 80), s = "t1"), E(day(2, 62), "tonecoach", d = list(n = 2, ok = TRUE), s = "t1"))), st2)
  u <- pg_usage(d)
  expect_equal(nrow(u), 24)
  e <- pg_engagement(u)
  expect_equal(e$overview$learners, 2L); expect_equal(e$overview$sessions, 4L)
  expect_equal(e$funnel$learners, c(2L, 1L, 1L, 1L, 1L)); expect_equal(e$funnel$share[5], 0.5)
  w <- e$lessons[e$lessons$kind == "words", ]
  expect_equal(c(w$started, w$finished, w$left, w$completion), c(2, 1, 1, 0.5)); expect_equal(w$median_min, 2.15)
  expect_equal(e$lessons$completion[e$lessons$kind == "practice:speaking"], 1)
  ex <- e$exercises[e$exercises$type == "pick:ex.meaning", ]
  expect_equal(c(ex$answers, ex$accuracy, ex$median_sec), c(2, 0.5, 4))
  expect_equal(e$features$share[e$features$feature == "tonecoach"], 0.5)
  expect_equal(e$views$median_sec[e$views$view == "path"], 60)
  expect_equal(e$objectives$chosen[e$objectives$objective == "travel"], 2L)
  expect_equal(e$retention$cohort, 2L)
  expect_equal(e$retention$d1, 0.5)                                      # ana came back on day 1, bo did not
  expect_equal(e$retention$d7, 1)                                        # of the learners first seen 7+ days before the end: ana
  e0 <- pg_engagement(pg_usage(pg_test_dir()))
  expect_equal(e0$overview$events, 0L); expect_equal(nrow(e0$lessons), 0L)
})
