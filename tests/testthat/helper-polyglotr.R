# Shared helpers of the test suite.
pg_test_dir <- function() {
  d <- tempfile("pg-data-")
  dir.create(d)
  d
}
.pg_cfg <- new.env()
# configuration on the shipped curriculum, with a fresh data folder
pg_test_config <- function(data_dir = pg_test_dir(), admin_code = "s3cret") {
  if (is.null(.pg_cfg$cfg)) .pg_cfg$cfg <- pg_config(curriculum_dir = pg_curriculum_dir(), data_dir = pg_test_dir(), admin_code = "s3cret")
  cfg <- .pg_cfg$cfg
  cfg$data_dir <- data_dir
  cfg$admin_code <- admin_code
  cfg
}
# send one message as the browser would and return the reply re-parsed as plain R lists
pg_send <- function(st, cfg, ..., .token = "shiny-token") {
  out <- pg_handle(pg_to_json(list(...)), st, cfg, user = NULL, token = .token)
  if (is.null(out)) return(NULL)
  jsonlite::fromJSON(pg_to_json(out), simplifyVector = FALSE)
}
# a right or wrong response to a check item, from the server's own key
pg_test_response <- function(cfg, id, correct = TRUE) {
  k <- cfg$keys[id, ]
  switch(k$type,
    single = list(choice = if (correct) as.integer(k$answer) else (as.integer(k$answer) + 1L) %% 3L),
    order = { key <- as.integer(strsplit(k$answer, "|", fixed = TRUE)[[1]]); list(order = I(if (correct) key else rev(key))) },
    text = list(text = if (correct) strsplit(k$answer, "|", fixed = TRUE)[[1]][1] else "zzz"))
}

# a small data folder: two learners, one finished check
pg_admin_fixture <- function() {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Lia")
  today <- format(Sys.Date())
  p <- pg_profile_load(cfg$data_dir, "lia")
  p$xp <- 80; p$updatedAt <- p$updatedAt + 1
  p$days <- stats::setNames(list(list(xp = 50, ms = 600000, lessons = 2, answered = 20, correct = 17), list(xp = 30, ms = 120000)), c(today, format(Sys.Date() - 1)))
  p$courses <- list("en>pt" = list(startedAt = 1, lessons = list("greetings:words1" = list(best = 90, done = 1), "greetings:words2" = list(best = 70, done = 1)),
                                   cards = list("w:hello" = list(due = today, reps = 2, last = today), "w:bye" = list(due = "2099-01-01", reps = 0, last = today), "i:x" = list(due = today, reps = 3)),
                                   skills = list(vocab = list(n = 20, ok = 17))))
  pg_send(st, cfg, kind = "save", rid = "s", profileJson = pg_to_json(p))
  pg_send(pg_new_state(), cfg, kind = "enter", rid = "e2", name = "Noor")
  k <- cfg$keys; id <- k$id[k$target == "pt" & k$area == "vocab"][1:2]
  resp <- lapply(id, function(i) list(itemId = i, area = "vocab", score = 1, response = pg_test_response(cfg, i, TRUE)))
  res <- list(check = list(id = "ck-adm", course = "en>pt", length = "quick", selfRatings = list(vocab = 6), startedAt = 1, finishedAt = 2, responses = resp),
              summary = list(overall = list(score = 6), calibration = list(label = "well"), areas = list(list(id = "vocab", selfRating = 6, score = 6, n = 2))))
  pg_send(st, cfg, kind = "check_finish", rid = "f", resultJson = pg_to_json(res))
  cfg$data_dir
}

