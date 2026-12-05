test_that("names: cleaning, case-insensitive keys, validation", {
  expect_equal(pg_clean_name("  Ana \u00a0 Lima "), "Ana Lima")
  expect_equal(pg_name_key("ANA lima"), "ana lima")
  expect_equal(pg_valid_name(c("Ana", "\u674e\u660e", "O'Neil", "_x", "", strrep("a", 31), "a<b")), c(TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE))
})

test_that("profiles are found by name, created once, and never overwritten by another key", {
  d <- pg_test_dir()
  a <- pg_profile_enter("Ana Lima", d)
  expect_equal(a$status, "new")
  expect_equal(a$profile$key, "ana lima")
  b <- pg_profile_enter("  ANA   lima", d)
  expect_equal(b$status, "existing")
  expect_equal(pg_profile_enter("<script>", d), "bad_name")
  expect_equal(pg_profile_enter(c("a", "b"), d), "bad_name")
  expect_length(list.files(file.path(d, "profiles")), 1)
  expect_match(basename(list.files(file.path(d, "profiles"))), "^ana-lima-[0-9a-f]+\\.json$")
})

test_that("saving merges with what is stored (two devices)", {
  d <- pg_test_dir()
  p <- pg_profile_enter("Bo", d)$profile
  dev1 <- p; dev1$updatedAt <- p$updatedAt + 10; dev1$xp <- 40
  dev1$courses <- list("en>pt" = list(startedAt = 1, lessons = list("greetings:words1" = list(best = 90, stars = 2, done = 1, last = 5)),
                                      cards = list("w:hello" = list(due = "2026-01-02", ivl = 1, ease = 2.5, reps = 1, lapses = 0, last = "2026-01-01"))))
  dev1$days <- list("2026-01-01" = list(xp = 40))
  pg_profile_save(dev1, "bo", d)
  dev2 <- p; dev2$updatedAt <- p$updatedAt + 20; dev2$xp <- 25
  dev2$courses <- list("en>pt" = list(startedAt = 1, lessons = list("greetings:words2" = list(best = 100, stars = 3, done = 1, last = 6)),
                                      cards = list("w:hello" = list(due = "2026-01-05", ivl = 4, ease = 2.6, reps = 2, lapses = 0, last = "2026-01-02"))))
  dev2$days <- list("2026-01-01" = list(xp = 25), "2026-01-02" = list(xp = 10))
  m <- pg_profile_save(dev2, "bo", d)
  expect_equal(m$xp, 40)
  expect_setequal(names(m$courses[["en>pt"]]$lessons), c("greetings:words1", "greetings:words2"))
  expect_equal(m$courses[["en>pt"]]$cards[["w:hello"]]$last, "2026-01-02")
  expect_equal(m$days[["2026-01-01"]]$xp, 40)
  stored <- pg_profile_load(d, "bo")
  expect_equal(stored$xp, 40)
  expect_error(pg_profile_save(list(name = "Someone Else", key = "someone else"), "bo", d))
})

test_that("a course reset on one device removes the older progress of that course", {
  a <- list(key = "x", updatedAt = 10, xp = 5, courses = list("en>zh" = list(startedAt = 1, lessons = list(u = list(best = 50)))), resets = list())
  b <- list(key = "x", updatedAt = 20, xp = 5, courses = list("en>zh" = list(startedAt = 15, lessons = list())), resets = list("en>zh" = 14))
  m <- pg_merge_profile(a, b)
  expect_length(m$courses[["en>zh"]]$lessons, 0)
  expect_equal(m$courses[["en>zh"]]$startedAt, 15)    # only the copy started after the reset is kept
})

test_that("streaks count consecutive active days up to today or yesterday", {
  today <- as.Date("2026-03-10")
  days <- function(...) { k <- c(...); stats::setNames(lapply(k, function(i) list(xp = 10)), format(today - k)) }
  expect_equal(pg_streak(list(), today), 0L)
  expect_equal(pg_streak(days(0, 1, 2, 4), today), 3L)
  expect_equal(pg_streak(days(1, 2), today), 2L)
  expect_equal(pg_streak(days(2, 3), today), 0L)
})

test_that("learners of the first draft are imported once, with their progress", {
  d <- pg_test_dir()
  keys <- pg_migrate_users(test_path("fixtures", "legacy_users.json"), d)
  expect_setequal(keys, c("tbaars", "tulio"))                     # the invalid name is skipped
  p <- pg_profile_load(d, "tbaars")
  expect_equal(p$xp, 30)
  expect_setequal(names(p$courses[["en>pt"]]$cards), c("w:hello", "w:thanks"))
  expect_equal(p$courses[["en>pt"]]$cards[["w:hello"]]$reps, 2)
  expect_equal(p$courses[["en>pt"]]$lessons[["greetings:review"]]$best, 90)
  expect_null(p$hash)
  expect_length(pg_migrate_users(test_path("fixtures", "legacy_users.json"), d), 0)
  expect_equal(sum(pg_audit(d)$event == "migrated"), 2)
})
