test_that("hello sends the curriculum as built, and the features of the server", {
  cfg <- pg_test_config()
  out <- pg_handle('{"kind":"hello"}', pg_new_state(), cfg)
  expect_equal(out$kind, "init")
  expect_true(inherits(out$data$content, "json"))
  expect_identical(unclass(out$data$content), cfg$curriculum)
  expect_true(out$data$features$classFromServer)
  expect_false(pg_test_config(admin_code = "")$admin_code != "")
  expect_null(pg_handle("not json", pg_new_state(), cfg))
  expect_null(pg_handle('{"rid":"1"}', pg_new_state(), cfg))
})

test_that("enter, save and the weekly leaderboard", {
  cfg <- pg_test_config(); st <- pg_new_state()
  r <- pg_send(st, cfg, kind = "save", rid = "r0", profileJson = "{}")
  expect_false(r$ok); expect_match(r$error, "name first")
  r <- pg_send(st, cfg, kind = "enter", rid = "r1", name = "<bad>")
  expect_false(r$ok); expect_equal(r$error, "bad_name")
  r <- pg_send(st, cfg, kind = "enter", rid = "r2", name = "Mei Chen")
  expect_true(r$ok); expect_equal(r$data$status, "new"); expect_equal(st$key, "mei chen")
  p <- r$data$profile
  today <- format(Sys.Date())
  p$xp <- 55; p$updatedAt <- p$updatedAt + 1
  p$days <- stats::setNames(list(list(xp = 55)), today)
  r <- pg_send(st, cfg, kind = "save", rid = "r3", profileJson = pg_to_json(p), wantMerged = TRUE)
  expect_true(r$data$saved); expect_equal(r$data$xp, 55); expect_equal(r$data$profile$xp, 55)
  st2 <- pg_new_state()
  expect_equal(pg_send(st2, cfg, kind = "enter", rid = "a", name = "MEI chen")$data$status, "existing")
  q <- pg_send(st2, cfg, kind = "enter", rid = "b", name = "Rui")$data$profile
  q$settings <- list(leaderboard = FALSE); q$days <- stats::setNames(list(list(xp = 500)), today); q$updatedAt <- q$updatedAt + 1
  pg_send(st2, cfg, kind = "save", rid = "c", profileJson = pg_to_json(q))
  lb <- pg_send(st, cfg, kind = "leaderboard", rid = "r4")$data
  expect_equal(vapply(lb$rows, function(x) x$name, ""), "Mei Chen")       # Rui opted out
  expect_equal(lb$rows[[1]]$week, 55)
  expect_equal(pg_send(st, cfg, kind = "ping", rid = "p")$data$pong != "", TRUE)
  expect_match(pg_send(st, cfg, kind = "nope", rid = "n")$error, "Unknown")
})

# a finished check as the browser sends it
pg_result <- function(id, items, responses, self = list(vocab = 5, grammar = 4)) {
  list(schema = "polyglotr/check-result@1", check = list(id = id, course = "en>pt", length = "quick", placement = FALSE, selfRatings = self,
       startedAt = 1, finishedAt = 2, responses = responses),
       summary = list(overall = list(score = 4.2), calibration = list(label = "well"),
                      areas = lapply(names(self), function(a) list(id = a, selfRating = self[[a]], score = 4, n = 2))),
       learner = list(name = "Ana"))
}

test_that("skill check: every answer graded on the server, the finished result verified", {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Ana")
  k <- cfg$keys
  ids <- c(k$id[k$target == "pt" & k$area == "vocab" & k$type == "single"][1:2],
           k$id[k$target == "pt" & k$area == "grammar" & k$type == "text"][1],
           k$id[k$target == "pt" & k$area == "grammar" & k$type == "order"][1])
  expect_true(pg_send(st, cfg, kind = "check_start", rid = "s", checkId = "ck-test1", course = "en>pt", areas = I(c("vocab", "grammar")), length = "quick")$data$registered)
  right <- c(TRUE, FALSE, TRUE, TRUE)
  resp <- list()
  for (i in seq_along(ids)) {
    rsp <- pg_test_response(cfg, ids[i], right[i])
    g <- pg_send(st, cfg, kind = "check_answer", rid = paste0("a", i), checkId = "ck-test1", itemId = ids[i], response = rsp, confidence = "mid", timeMs = 900)
    expect_equal(g$data$correct, right[i], label = ids[i])
    resp[[i]] <- list(itemId = ids[i], area = k[ids[i], "area"], score = as.numeric(right[i]), response = rsp, confidence = "mid")
  }
  expect_match(pg_send(st, cfg, kind = "check_answer", rid = "x", checkId = "ck-test1", itemId = "no.such.item", response = list(choice = 1))$error, "Unknown")
  fin <- pg_send(st, cfg, kind = "check_finish", rid = "f", resultJson = pg_to_json(pg_result("ck-test1", ids, resp)))
  expect_true(fin$ok)
  expect_true(fin$data$verified); expect_equal(fin$data$mismatches, 0); expect_equal(fin$data$gradedOnServer, 4)
  expect_setequal(names(fin$data$areas), c("vocab", "grammar"))
  expect_equal(fin$data$areas$vocab$n, 2)
  # the same check cannot be submitted twice
  expect_match(pg_send(st, cfg, kind = "check_finish", rid = "f2", resultJson = pg_to_json(pg_result("ck-test1", ids, resp)))$error, "already")
  expect_length(list.files(file.path(cfg$data_dir, "completed")), 1)
  expect_equal(nrow(pg_responses(cfg$data_dir)), 4)
})

test_that("a tampered result is saved but not verified; checks belong to one learner", {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Cheat")
  k <- cfg$keys; id <- k$id[k$target == "en" & k$type == "single"][1]
  pg_send(st, cfg, kind = "check_start", rid = "s", checkId = "ck-test2", course = "pt>en", areas = I("vocab"), length = "quick")
  pg_send(st, cfg, kind = "check_answer", rid = "a", checkId = "ck-test2", itemId = id, response = pg_test_response(cfg, id, FALSE), confidence = "high")
  other <- pg_new_state(); pg_send(other, cfg, kind = "enter", rid = "o", name = "Other")
  expect_match(pg_send(other, cfg, kind = "check_answer", rid = "b", checkId = "ck-test2", itemId = id, response = list(choice = 0))$error, "someone else")
  claimed <- list(list(itemId = id, area = "vocab", score = 1, response = pg_test_response(cfg, id, FALSE)))
  fin <- pg_send(st, cfg, kind = "check_finish", rid = "f", resultJson = pg_to_json(pg_result("ck-test2", id, claimed, list(vocab = 3))))
  expect_true(fin$ok); expect_false(fin$data$verified); expect_equal(fin$data$mismatches, 1)
  expect_equal(fin$data$areas$vocab$accuracy, 0)
  expect_match(pg_send(st, cfg, kind = "check_start", rid = "z", checkId = "../etc", course = "x")$error, "check id")
})

test_that("answers given offline are graded at the end", {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Offline")
  k <- cfg$keys; id <- k$id[k$target == "zh" & k$type == "single"][1]
  resp <- list(list(itemId = id, area = k[id, "area"], score = 1, response = pg_test_response(cfg, id, TRUE)))
  fin <- pg_send(st, cfg, kind = "check_finish", rid = "f", resultJson = pg_to_json(pg_result("ck-test3", id, resp, stats::setNames(list(5), k[id, "area"]))))
  expect_true(fin$data$verified); expect_equal(fin$data$gradedOnServer, 1)
})

test_that("class dashboard needs the admin code", {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Teacher")
  expect_match(pg_send(st, cfg, kind = "class", rid = "c1", code = "guess")$error, "Wrong")
  expect_false(st$admin)
  r <- pg_send(st, cfg, kind = "class", rid = "c2", code = "s3cret")
  expect_true(r$ok); expect_true(st$admin)
  expect_equal(vapply(r$data$profiles, function(p) p$name, ""), "Teacher")
  off <- pg_test_config(admin_code = "")
  expect_match(pg_send(pg_new_state(), off, kind = "class", rid = "c3", code = "")$error, "disabled")
})

test_that("the server imports the first draft's users.json on start", {
  d <- pg_test_dir()
  file.copy(test_path("fixtures", "legacy_users.json"), file.path(d, "users.json"))
  cfg <- pg_config(curriculum_dir = pg_curriculum_dir(), data_dir = d, admin_code = "")
  expect_true(file.exists(file.path(d, "users.json.migrated")))
  expect_false(file.exists(file.path(d, "users.json")))
  st <- pg_new_state()
  r <- pg_send(st, cfg, kind = "enter", rid = "e", name = "TBaars")
  expect_equal(r$data$status, "existing"); expect_equal(r$data$profile$xp, 30)
})

test_that("the Shiny UI mounts the shared front-end", {
  skip_if_not_installed("shiny")
  html <- as.character(app_ui())
  expect_match(html, "id=\"polyglotr\"", fixed = TRUE)
  expect_match(html, "polyglotr-assets/polyglotr.js", fixed = TRUE)
  expect_match(html, "pg_archive", fixed = TRUE)
})

test_that("usage events are stored under a salted pseudonym, never with the name", {
  cfg <- pg_test_config(data_dir = pg_test_dir()); st <- pg_new_state()
  ev <- list(list(t = 1767225600000, s = "abc123", k = "session", v = "", c = "en>pt", d = list(mode = "shiny", w = "phone")),
             list(t = 1767225601000, s = "abc123", k = "view", v = "path", c = "en>pt", d = list(view = "path")),
             list(t = 1767225602000, s = "abc123", k = "answer\n<script>", v = "player", c = "en>pt", d = list(type = "pick", ok = TRUE, ms = 2500)))
  r <- pg_send(st, cfg, kind = "usage", rid = "u0", events = ev)
  expect_true(r$ok); expect_equal(r$data$stored, 3L)
  u <- pg_usage(cfg$data_dir)
  expect_true(all(is.na(u$learner)))                                   # nobody signed in on this connection yet
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Usage Ursula")
  pg_send(st, cfg, kind = "usage", rid = "u1", events = ev[2])
  u <- pg_usage(cfg$data_dir)
  expect_equal(nrow(u), 4)
  who <- u$learner[!is.na(u$learner)]
  expect_length(who, 1)
  expect_match(who, "^L[0-9a-f]{16}$")
  expect_false(any(grepl("Ursula|ursula", unlist(u))))
  expect_true(any(startsWith(u$kind, "answerscript")))                  # kinds are sanitised
  expect_false(any(grepl("[<\n]", u$kind)))
  expect_true(file.exists(file.path(cfg$data_dir, "usage_salt.txt")))
  expect_equal(pg_usage_pseudonym(st$key, cfg$data_dir), who)
  expect_false(identical(pg_usage_pseudonym(st$key, pg_test_dir()), who))   # another server, another salt
  expect_equal(format(u$time[1], "%Y-%m-%d %H:%M:%S", tz = "UTC"), "2026-01-01 00:00:00")
  big <- rep(ev[2], 250)
  expect_equal(pg_send(st, cfg, kind = "usage", rid = "u2", events = big)$data$stored, 200L)
  expect_equal(pg_send(st, cfg, kind = "usage", rid = "u3", events = list())$data$stored, 0L)
})

test_that("the Shiny UI links the web app manifest and icons", {
  skip_if_not_installed("shiny")
  skip_if_not_installed("htmltools")
  # tags$head() content is moved out of the body when the page is rendered: look at the rendered <head>
  r <- htmltools::renderTags(app_ui())
  html <- paste(as.character(r$head), as.character(r$html))
  expect_match(html, "polyglotr-pwa/manifest-shiny.webmanifest", fixed = TRUE)
  expect_match(html, "apple-mobile-web-app-capable", fixed = TRUE)
})
