# Edge cases of the server, profiles, admin functions and helpers: the paths a normal session
# does not take (corrupt files, concurrent devices, odd inputs, environment settings).

test_that("environment variables configure the app", {
  old <- Sys.getenv(c("POLYGLOTR_DATA", "PG_TEST_VAR"), unset = NA)
  on.exit({ for (k in names(old)) if (is.na(old[[k]])) Sys.unsetenv(k) else do.call(Sys.setenv, stats::setNames(list(old[[k]]), k)) })
  Sys.setenv(PG_TEST_VAR = "value"); expect_equal(pg_env("PG_TEST_VAR", "default"), "value")
  Sys.setenv(PG_TEST_VAR = ""); expect_equal(pg_env("PG_TEST_VAR", "default"), "default")
  Sys.setenv(POLYGLOTR_DATA = "/srv/polyglotr"); expect_equal(pg_default_data(), "/srv/polyglotr")
  Sys.unsetenv("POLYGLOTR_DATA"); expect_equal(pg_default_data(), "user_data")
})

test_that("files, slugs and hashes", {
  f <- tempfile(); file.create(f); expect_equal(pg_read_file(f), "")
  expect_equal(pg_read_file(tempfile()), "")
  p <- file.path(tempfile(), "a", "b.txt"); pg_write_atomic(c("x", "y"), p); expect_equal(pg_read_file(p), "x\ny")
  pg_write_atomic("z", p); expect_equal(pg_read_file(p), "z")
  expect_equal(pg_slug(NULL), "anonymous"); expect_equal(pg_slug(NA), "anonymous")
  expect_equal(pg_slug("!!!"), "learner"); expect_equal(pg_slug("Jos\u00e9 da Silva"), "jose-da-silva")
  expect_equal(nchar(pg_slug(strrep("a", 80), 10)), 10)
  expect_equal(pg_hash("abc"), pg_hash("abc")); expect_false(pg_hash("abc") == pg_hash("abd"))
  expect_error(pg_check_id("../x", "check id"), "check id")
  expect_equal(pg_names(list(1, 2)), c("", "")); expect_equal(pg_names(list(a = 1)), "a")
})

test_that("the protocol ignores what it cannot read and uses the Connect user", {
  cfg <- pg_test_config()
  expect_null(pg_handle('{"kind":"ping"}', pg_new_state(), cfg))            # no rid: no answer
  st <- pg_new_state()
  out <- pg_handle('{"kind":"enter","rid":"1","name":"ignored"}', st, cfg, user = "Connect User")
  expect_equal(out$data$profile$name, "Connect User")
  expect_equal(st$key, "connect user")
  expect_error(pg_config(curriculum_dir = tempfile(), data_dir = pg_test_dir()), "No built curriculum")
})

test_that("skill-check logs: answers before the start, after the end, and empty finishes", {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Edge")
  k <- cfg$keys; id <- k$id[k$target == "pt" & k$type == "single"][1]
  a <- pg_send(st, cfg, kind = "check_answer", rid = "a", checkId = "ck-edge1", itemId = id, response = pg_test_response(cfg, id, TRUE))
  expect_true(a$data$correct)                                                # no check_start: the log is created
  res <- list(check = list(id = "ck-edge1", course = "en>pt", selfRatings = pg_json_obj(), responses = list()),
              summary = list(areas = list()))
  fin <- pg_send(st, cfg, kind = "check_finish", rid = "f", resultJson = pg_to_json(res))
  expect_false(fin$data$verified)                                            # the browser sent no answers
  expect_equal(fin$data$gradedOnServer, 1)
  expect_match(pg_send(st, cfg, kind = "check_answer", rid = "b", checkId = "ck-edge1", itemId = id, response = list(choice = 0))$error, "already submitted")
  empty <- list(check = list(id = "ck-edge2", course = "en>pt", responses = list()), summary = list(areas = list()))
  fin2 <- pg_send(st, cfg, kind = "check_finish", rid = "g", resultJson = pg_to_json(empty))
  expect_equal(fin2$data$gradedOnServer, 0)
  expect_equal(nrow(pg_checks(cfg$data_dir)), 0)                             # results without areas are skipped
})

test_that("performance telemetry is stored anonymously and read back", {
  cfg <- pg_test_config(); st <- pg_new_state()
  rep <- list(app = "2.1.0", curriculum = "c1", load = list(pageKB = 1600, domContentLoaded = 230, firstPaint = 120),
              boot = list(firstView = 540, contentToFirstView = 300), views = list(n = 12, medianMs = 90, maxMs = 400),
              fps = list(idle = 58.5, idleP95Ms = 20, medianAfterViews = 50, worst = 31), longTasks = list(n = 3, totalMs = 420),
              heapMB = 7.1, effects = "full", effectsReason = "auto",
              device = list(browser = "Chrome 141 \u00b7 Linux", cores = 8, memoryGB = 8, dpr = 2, viewport = "1280x860", touch = FALSE))
  r <- pg_send(st, cfg, kind = "telemetry", rid = "t1", event = "boot", report = rep, .token = "token-1")
  expect_true(r$data$stored)
  pg_send(st, cfg, kind = "telemetry", rid = "t2", event = "ses<sion>!", report = list(boot = list(firstView = "fast"), device = list(browser = "x,y\nz")))
  tl <- pg_telemetry(cfg$data_dir)
  expect_equal(nrow(tl), 2)
  expect_equal(tl$first_view_ms[1], 540); expect_equal(tl$fps_idle[1], 58.5); expect_equal(tl$browser[1], "Chrome 141 \u00b7 Linux")
  expect_equal(tl$event, c("boot", "session"))
  expect_true(is.na(tl$first_view_ms[2]))
  expect_false(grepl("token", tl$session[1]))
  expect_false(any(grepl("Edge|name", names(tl))))
  expect_equal(nrow(pg_telemetry(pg_test_dir())), 0)
})

test_that("leaderboard: week start, corrupt profiles, dates", {
  cfg <- pg_test_config(); st <- pg_new_state()
  p <- pg_send(st, cfg, kind = "enter", rid = "e", name = "Week")$data$profile
  p$days <- list("2026-03-02" = list(xp = 10), "2026-03-09" = list(xp = 7), "not-a-date" = list(xp = 99)); p$updatedAt <- p$updatedAt + 1
  pg_send(st, cfg, kind = "save", rid = "s", profileJson = pg_to_json(p))
  writeLines("{ broken", file.path(cfg$data_dir, "profiles", "zz-broken.json"))
  lb <- pg_leaderboard(cfg$data_dir, week_start = "2026-03-09")
  expect_equal(lb$weekStart, "2026-03-09"); expect_equal(lb$rows[[1]]$week, 7)
  expect_match(pg_leaderboard(cfg$data_dir, week_start = "garbage")$weekStart, "^\\d{4}-\\d{2}-\\d{2}$")
  expect_equal(nrow(pg_learners(cfg$data_dir)), 1)                           # the broken file is skipped
})

test_that("profiles: a name whose file holds another key, and setup fields", {
  d <- pg_test_dir()
  pg_profile_enter("Ada", d)
  f <- pg_profile_file(d, "ada"); txt <- sub('"key":"ada"', '"key":"other"', pg_read_file(f)); pg_write_atomic(txt, f)
  expect_error(pg_profile_load(d, "ada"), "already used")
  expect_null(pg_profile_load(d, "nobody"))
  expect_equal(pg_profile_enter("Bea", d)$profile$info, pg_json_obj())
})

test_that("merging keeps objectives, plan, placement, mistakes, checks and the check in progress", {
  base <- function(upd, course) list(key = "m", name = "M", updatedAt = upd, xp = 1, courses = list("en>pt" = course))
  a <- base(10, list(startedAt = 1, objectives = list("travel"), objectivesAt = 5, plan = list(level = 1), placement = list(level = "A2"), setupDone = 3,
                      speak = list(n = 4, ok = 2), check = list(id = "ck-1", updatedAt = 9),
                      mistakes = list(list(ref = "w:a", at = 5), list(ref = "w:b", at = 1)), checks = list(list(id = "c1", finishedAt = 2)),
                      skills = list(vocab = list(n = 9, ok = 5)), counters = list(idioms = 3, mode = "x")))
  b <- base(20, list(startedAt = 2, objectives = list("work"), objectivesAt = 4, speak = list(n = 1, ok = 1),
                      mistakes = list(list(ref = "w:a", at = 7)), checks = list(list(id = "c2", finishedAt = 3), list(id = "ck-1", finishedAt = 4)),
                      skills = list(vocab = list(n = 3, ok = 3)), counters = list(idioms = 2, mode = "y")))
  m <- pg_merge_profile(a, b)$courses[["en>pt"]]
  expect_equal(unlist(m$objectives), "travel")                               # changed more recently on a
  expect_equal(m$plan$level, 1); expect_equal(m$placement$level, "A2"); expect_equal(m$setupDone, 3)
  expect_equal(m$speak$n, 4)
  expect_equal(vapply(m$mistakes, function(r) r$ref, ""), c("w:a", "w:b")); expect_equal(m$mistakes[[1]]$at, 7)
  expect_equal(vapply(m$checks, function(r) r$id, ""), c("c1", "c2", "ck-1"))
  expect_null(m$check)                                                       # finished on the other device
  expect_equal(m$skills$vocab$n, 9); expect_equal(m$counters$idioms, 3); expect_equal(m$counters$mode, "y")
  expect_identical(pg_merge_profile(NULL, a), a); expect_identical(pg_merge_profile(a, NULL), a)
  r1 <- list(key = "r", updatedAt = 1, courses = list("en>zh" = list(startedAt = 1)), resets = list("en>zh" = 5))
  expect_length(pg_merge_profile(r1, r1)$courses, 0)
  i1 <- list(key = "i", updatedAt = 1, info = list(setupAt = 100, note = "a")); i2 <- list(key = "i", updatedAt = 2, info = list(note = "b"))
  mi <- pg_merge_profile(i1, i2)$info
  expect_equal(mi$setupAt, 100); expect_equal(mi$note, "b")
})

test_that("admin: learners with objectives, checks files without areas, broken audit lines", {
  d <- pg_admin_fixture()
  p <- pg_profile_load(d, "lia"); p$updatedAt <- p$updatedAt + 5
  p$courses[["en>pt"]]$objectives <- list("travel", "work"); p$courses[["en>pt"]]$plan <- list(level = 2, deadline = "2027-01-01")
  p$courses[["en>pt"]]$placement <- list(level = "A2"); p$info <- list(setupAt = 1794700000000)
  p$courses[["en>pt"]]$checks <- list(list(id = "x", overall = 5.5, finishedAt = 1794700000000))
  pg_profile_write(d, p)
  l <- pg_learners(d)
  lia <- l[l$key == "lia", ]
  expect_equal(lia$objectives, "travel,work"); expect_equal(lia$start_level, 2); expect_equal(lia$deadline, "2027-01-01"); expect_equal(lia$placement, "A2")
  expect_equal(lia$last_check_score, 5.5); expect_false(is.na(lia$setup_at))
  writeLines("{ not json", file.path(d, "completed", "broken.json"))
  expect_equal(nrow(pg_checks(d)), 1)
  cat("not json\n", file = file.path(d, "audit.log"), append = TRUE)
  expect_true(nrow(pg_audit(d)) >= 3)
})

test_that("the draft's users.json: missing file, learners without courses", {
  d <- pg_test_dir()
  expect_length(pg_migrate_users(file.path(d, "nope.json"), d), 0)
  f <- file.path(d, "users.json"); writeLines('{"users":{"kim":{"progress":{"xp":3,"courses":{"en>zh":{"srs":{},"units":{}}}}}}}', f)
  expect_equal(pg_migrate_users(f, d), "kim")
  expect_length(pg_profile_load(d, "kim")$courses[["en>zh"]]$lessons, 0)
})

test_that("engine and JSON corner cases", {
  expect_true(is.na(pg_score10(NA)))
  expect_equal(pg_pinyin_marks("ng5 m2"), "ng m")                            # tone 5, and a syllable without a vowel
  expect_equal(pg_pinyin_marks(""), "")
  expect_length(pg_json_escape(character()), 0)
  expect_equal(pg_json_atom(factor("a")), "\"a\"")
  expect_equal(pg_to_json(structure("[1]", class = "json")), "[1]")
  expect_equal(pg_to_json(list(1, b = 2)), "[1,2]")                          # partly named lists are arrays
  expect_equal(pg_to_json(I(character())), "[]")
  expect_equal(pg_grade("single", "1", NULL)$score, 0)
  expect_equal(pg_grade("other", "1", list(choice = 1))$score, 0)
})

test_that("the package finds its files", {
  expect_true(dir.exists(pg_content_dir()))
  expect_true(file.exists(file.path(pg_curriculum_dir(), "curriculum.json")))
  expect_true(file.exists(pg_asset("app", "www", "polyglotr.js")))
  expect_error(pg_asset("no", "such", "file"), "not found")
  expect_match(pg_pkg_version(), "^[0-9]")
  expect_error(pg_replace_once("abc", "<!--X-->", "y"), "marker not found")
})

test_that("the Shiny app object and server (needs shiny)", {
  skip_if_not_installed("shiny")
  app <- polyglotr_app(data_dir = pg_test_dir(), admin_code = "s3cret")
  expect_s3_class(app, "shiny.appobj")
  cfg <- pg_test_config()
  shiny::testServer(app_server(cfg), {
    session$setInputs(pg_msg = '{"kind":"enter","rid":"r1","name":"Una"}')
    expect_equal(st$key, "una")
    session$setInputs(pg_msg = '{"kind":"class","rid":"r2","code":"s3cret"}')
    expect_true(st$admin)
  })
})
