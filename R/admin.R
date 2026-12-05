# Administration: what learners did, as data frames ----------------------------------

pg_null_chr <- function(x) if (is.null(x) || !length(x)) NA_character_ else as.character(x[[1]])
pg_ms_time <- function(x) { x <- pg_num(x, NA); if (is.na(x)) as.POSIXct(NA) else as.POSIXct(x / 1000, origin = "1970-01-01", tz = "UTC") }

pg_read_profiles <- function(dir) {
  ps <- lapply(pg_profile_files(dir), function(f) tryCatch(pg_from_json(pg_read_file(f)), error = function(e) NULL))
  Filter(Negate(is.null), ps)
}

#' Learners and their courses
#'
#' One row per learner and course (a course is a pair such as `"en>pt"`: from
#' English to Portuguese) with XP, streak, activity, lessons completed, words
#' learned, flashcards due, practice accuracy and the latest skill check, plus
#' what the learner told the setup: objectives (`travel`, `work`...), starting
#' level (0 nothing yet to 3 many topics), target date and placement.
#' @param dir Data folder of the app (default: `POLYGLOTR_DATA` or `"user_data"`).
#' @param today Reference date for streaks and due cards.
#' @return A data frame.
#' @examples
#' \dontrun{
#' l <- pg_learners("user_data")
#' l[order(-l$xp_7d), c("name", "course", "xp_7d", "streak", "words_learned")]
#' }
#' @export
pg_learners <- function(dir = pg_default_data(), today = Sys.Date()) {
  rows <- lapply(pg_read_profiles(dir), function(p) {
    days <- p$days %||% list()
    dd <- as.Date(pg_names(days), optional = TRUE)
    xp7 <- sum(vapply(seq_along(days), function(i) if (!is.na(dd[i]) && dd[i] > today - 7) pg_num(days[[i]]$xp) else 0, 0))
    active <- pg_names(days)[vapply(days, function(d) pg_num(d$xp) > 0, logical(1))]
    base <- data.frame(key = pg_null_chr(p$key), name = pg_null_chr(p$name), xp = pg_num(p$xp), xp_7d = xp7,
                       streak = pg_streak(days, today), active_days = length(active),
                       last_active = if (length(active)) max(active) else NA_character_,
                       created_at = pg_ms_time(p$createdAt), setup_at = pg_ms_time(p$info$setupAt), stringsAsFactors = FALSE)
    cs <- p$courses %||% list()
    if (!length(cs)) return(cbind(base, course = NA_character_, native = NA_character_, target = NA_character_,
                                  lessons_done = 0L, words_learned = 0L, cards_due = 0L, practice_answers = 0,
                                  practice_accuracy = NA_real_, checks = 0L, last_check_score = NA_real_, last_check_at = as.POSIXct(NA),
                                  objectives = NA_character_, start_level = NA_real_, deadline = NA_character_, placement = NA_character_))
    do.call(rbind, lapply(pg_names(cs), function(ck) {
      c0 <- cs[[ck]]
      cards <- c0$cards %||% list()
      words <- cards[startsWith(pg_names(cards), "w:")]
      sk <- c0$skills %||% list()
      n <- sum(vapply(sk, function(s) pg_num(s$n), 0)); ok <- sum(vapply(sk, function(s) pg_num(s$ok), 0))
      ch <- c0$checks %||% list()
      last <- if (length(ch)) ch[[length(ch)]] else NULL
      pr <- strsplit(ck, ">", fixed = TRUE)[[1]]
      cbind(base, course = ck, native = pr[1], target = pr[2] %||% NA_character_,
            lessons_done = sum(vapply(c0$lessons %||% list(), function(l) pg_num(l$done) > 0, logical(1))),
            words_learned = sum(vapply(words, function(w) pg_num(w$reps) > 0, logical(1))),
            cards_due = sum(vapply(cards, function(w) !is.null(w$due) && w$due <= format(today), logical(1))),
            practice_answers = n, practice_accuracy = if (n > 0) round(ok / n, 3) else NA_real_,
            checks = length(ch), last_check_score = if (is.null(last)) NA_real_ else pg_num(last$overall, NA),
            last_check_at = if (is.null(last)) as.POSIXct(NA) else pg_ms_time(last$finishedAt),
            objectives = if (length(c0$objectives)) paste(unlist(c0$objectives), collapse = ",") else NA_character_,
            start_level = pg_num(c0$plan$level, NA), deadline = pg_null_chr(c0$plan$deadline), placement = pg_null_chr(c0$placement$level))
    }))
  })
  out <- do.call(rbind, rows)
  if (is.null(out)) data.frame() else { rownames(out) <- NULL; out }
}

#' Daily activity of every learner
#'
#' One row per learner and active day: XP, minutes studied, lessons, flashcard
#' reviews and practice answers. Dates are the learner's local dates.
#' @inheritParams pg_learners
#' @return A data frame.
#' @export
pg_activity <- function(dir = pg_default_data()) {
  rows <- lapply(pg_read_profiles(dir), function(p) {
    d <- p$days %||% list()
    if (!length(d)) return(NULL)
    data.frame(key = pg_null_chr(p$key), name = pg_null_chr(p$name), date = as.Date(pg_names(d), optional = TRUE),
               xp = vapply(d, function(x) pg_num(x$xp), 0), minutes = round(vapply(d, function(x) pg_num(x$ms), 0) / 60000, 1),
               lessons = vapply(d, function(x) pg_num(x$lessons), 0), reviews = vapply(d, function(x) pg_num(x$reviews), 0),
               answered = vapply(d, function(x) pg_num(x$answered), 0), correct = vapply(d, function(x) pg_num(x$correct), 0),
               stringsAsFactors = FALSE, row.names = NULL)
  })
  out <- do.call(rbind, rows)
  if (is.null(out)) data.frame() else out[order(out$date, out$name), , drop = FALSE]
}

#' Finished skill checks
#'
#' Reads `completed/*.json`. Scores (0-10, with indicative CEFR bands) come from
#' the server's own grading when available; `verified` tells whether the
#' browser's record matched it.
#' @inheritParams pg_learners
#' @param format `"long"` (one row per check and skill area, default) or
#'   `"wide"` (one row per check).
#' @return A data frame.
#' @export
pg_checks <- function(dir = pg_default_data(), format = c("long", "wide")) {
  format <- match.arg(format)
  files <- sort(list.files(file.path(dir, "completed"), pattern = "\\.json$", full.names = TRUE))
  rows <- lapply(files, function(f) {
    r <- tryCatch(pg_from_json(pg_read_file(f)), error = function(e) NULL)
    if (is.null(r)) return(NULL)
    ck <- r$check %||% list(); srv <- r$server$areas %||% list()
    areas <- r$summary$areas %||% list()
    if (!length(areas)) return(NULL)
    do.call(rbind, lapply(areas, function(a) {
      v <- srv[[a$id]] %||% a
      data.frame(file = basename(f), check_id = pg_null_chr(ck$id), key = pg_null_chr(r$learner$key), name = pg_null_chr(r$learner$name),
                 course = pg_null_chr(ck$course), length = pg_null_chr(ck$length), placement = isTRUE(ck$placement),
                 started_at = pg_ms_time(ck$startedAt), finished_at = pg_ms_time(ck$finishedAt), verified = isTRUE(r$server$verified),
                 area = a$id, n = pg_num(v$n, NA), score = pg_num(v$score, NA), ci_low = pg_num(v$ciLow, NA), ci_high = pg_num(v$ciHigh, NA),
                 band = if (is.na(pg_num(v$score, NA))) NA_character_ else PG_BANDS[pg_band(pg_num(v$score))],
                 self_rating = pg_num(a$selfRating, NA), gap = pg_num(v$gap %||% a$gap, NA), accuracy = pg_num(v$accuracy, NA),
                 overall = pg_num(r$summary$overall$score, NA), calibration = pg_null_chr(r$summary$calibration$label),
                 stringsAsFactors = FALSE)
    }))
  })
  out <- do.call(rbind, rows)
  if (is.null(out)) return(data.frame())
  rownames(out) <- NULL
  if (format == "long") return(out)
  id_cols <- c("file", "check_id", "key", "name", "course", "length", "placement", "started_at", "finished_at", "verified", "overall", "calibration")
  wide <- unique(out[, id_cols])
  for (a in unique(out$area)) for (k in c("self_rating", "score", "band", "gap")) {
    sub <- out[out$area == a, c("file", k)]
    wide[[paste0(a, "_", k)]] <- sub[[k]][match(wide$file, sub$file)]
  }
  rownames(wide) <- NULL
  wide
}

#' Every graded skill-check answer
#'
#' Reads `responses.csv`: one row per check answer graded by the server. Use it
#' to study the items (how hard they really are) and recalibrate the check.
#' @inheritParams pg_learners
#' @return A data frame.
#' @export
pg_responses <- function(dir = pg_default_data()) {
  f <- file.path(dir, "responses.csv")
  if (!file.exists(f)) return(data.frame())
  utils::read.csv(f, stringsAsFactors = FALSE, encoding = "UTF-8")
}

#' Content corrections made by learners
#'
#' Every learner can correct the course content for themselves (*Edit content*
#' in the app: a translation, a sentence, an explanation, an interface text).
#' The corrections are stored in their profile and change only their own
#' lessons. This lists them, so that course authors can review them and fix
#' the shared curriculum (the TSV files) where a learner found a real mistake.
#' @inheritParams pg_learners
#' @return A data frame with one row per correction: `learner`, `time`, `kind`
#'   (word, sentence, idiom, topic, exercise or ui), `ref` (the item's id or
#'   interface key), `field` (e.g. `t.pt`, `meaning.en`, `rules.0.es`, or the
#'   interface language), `old` and `new` text. Several learners correcting the
#'   same field in the same way is a strong hint.
#' @examples
#' \dontrun{
#' e <- pg_content_edits("user_data")
#' sort(table(paste(e$kind, e$ref, e$field)), decreasing = TRUE)[1:10]
#' }
#' @export
pg_content_edits <- function(dir = pg_default_data()) {
  empty <- data.frame(learner = character(), time = as.POSIXct(character(), tz = "UTC"), kind = character(), ref = character(),
                      field = character(), old = character(), new = character(), stringsAsFactors = FALSE)
  rows <- lapply(pg_read_profiles(dir), function(p) {
    ed <- p$edits
    if (!length(ed)) return(NULL)
    data.frame(learner = pg_null_chr(p$name), time = do.call(c, lapply(ed, function(e) pg_ms_time(e$at))),
               kind = vapply(ed, function(e) pg_null_chr(e$kind), ""), ref = vapply(ed, function(e) pg_null_chr(e$ref), ""),
               field = vapply(ed, function(e) pg_null_chr(e$field), ""), old = vapply(ed, function(e) pg_null_chr(e$old), ""),
               new = vapply(ed, function(e) pg_null_chr(e$value), ""), stringsAsFactors = FALSE)
  })
  out <- do.call(rbind, Filter(Negate(is.null), rows))
  if (is.null(out)) return(empty)
  out <- out[order(out$time), , drop = FALSE]
  rownames(out) <- NULL
  out
}

#' The event log
#' @inheritParams pg_learners
#' @return A data frame with one row per event (time, event, learner, check, detail as JSON).
#' @export
pg_audit <- function(dir = pg_default_data()) {
  f <- file.path(dir, "audit.log")
  if (!file.exists(f)) return(data.frame())
  lines <- readLines(f, encoding = "UTF-8", warn = FALSE)
  rows <- lapply(lines[nzchar(lines)], function(l) {
    x <- tryCatch(pg_from_json(l), error = function(e) NULL)
    if (is.null(x)) return(NULL)
    data.frame(time = pg_null_chr(x$time), event = pg_null_chr(x$event), learner = pg_null_chr(x$learner),
               check_id = pg_null_chr(x$checkId), shiny = pg_null_chr(x$shiny),
               detail = if (is.null(x$detail)) NA_character_ else pg_to_json(x$detail), stringsAsFactors = FALSE)
  })
  do.call(rbind, rows) %||% data.frame()
}

#' Archive everything the app stored
#'
#' Writes a `.tar.gz` with the data folder plus CSV exports (`learners.csv`,
#' `activity.csv`, `checks.csv`, `checks_wide.csv`). With `clean = TRUE`, the
#' finished skill checks, their logs and the event log are removed afterwards;
#' learner profiles are never removed.
#' @inheritParams pg_learners
#' @param file Output archive.
#' @param clean Remove archived check results and logs afterwards.
#' @return The archive path, invisibly.
#' @export
pg_archive <- function(dir = pg_default_data(), file = sprintf("polyglotr-archive-%s.tar.gz", format(Sys.Date())), clean = FALSE) {
  stage <- tempfile("polyglotr-archive-")
  root <- file.path(stage, "polyglotr-data")
  pg_ensure_dir(root)
  file.copy(list.files(dir, full.names = TRUE, all.files = FALSE), root, recursive = TRUE)
  ex <- pg_ensure_dir(file.path(root, "exports"))
  w <- function(df, nm) if (nrow(df)) utils::write.csv(df, file.path(ex, nm), row.names = FALSE, fileEncoding = "UTF-8")
  w(pg_learners(dir), "learners.csv"); w(pg_activity(dir), "activity.csv")
  w(pg_checks(dir), "checks.csv"); w(pg_checks(dir, "wide"), "checks_wide.csv")
  file <- normalizePath(file, mustWork = FALSE)
  old <- setwd(stage); on.exit(setwd(old), add = TRUE)
  utils::tar(file, "polyglotr-data", compression = "gzip")
  if (clean) {
    unlink(file.path(dir, c("completed", "checks")), recursive = TRUE)
    unlink(file.path(dir, c("audit.log", "responses.csv")))
  }
  invisible(file)
}

#' Performance telemetry of the app
#'
#' Reads `telemetry.csv`: one row per report the browsers sent (at start-up and
#' when the page is hidden). Reports are anonymous: app and curriculum version,
#' browser and device class, load and start-up times, time to open a page,
#' frame rates at rest and during effects, long main-thread tasks, memory and
#' the effects level (full or lite). Use it to see how the app performs for
#' your learners, for example `aggregate(first_view_ms ~ browser, pg_telemetry(), median)`.
#' @inheritParams pg_learners
#' @return A data frame.
#' @export
pg_telemetry <- function(dir = pg_default_data()) {
  f <- file.path(dir, "telemetry.csv")
  if (!file.exists(f)) return(data.frame())
  utils::read.csv(f, stringsAsFactors = FALSE, encoding = "UTF-8")
}

#' Usage and engagement events
#'
#' Reads `usage.csv`, written by the Shiny app when learners leave "Share usage
#' statistics" on (Settings): one row per event, with the time (UTC), the
#' browser session, a pseudonym of the learner (a hash of the profile key salted
#' with a random secret kept in `usage_salt.txt`; never the name), the course, the kind of event, the page (`view`) and a small JSON
#' `data` field. Kinds: `session` (device class, interface language, installed
#' app or not), `view` / `view_end` (time on each page), `setup` (one-time setup
#' steps), `objectives`, `lesson_start` / `lesson_end` / `lesson_quit`,
#' `practice_start` / `practice_end` / `practice_quit`, `answer` (exercise type,
#' right or wrong, seconds), `cards`, `speak`, `dialogue`, `tonecoach`, `audio`,
#' `speed`, `mute`, `check_start` / `check_end`, `ui_lang`, `install`.
#' @inheritParams pg_learners
#' @return A data frame with `time` as POSIXct and `date` as Date.
#' @seealso [pg_engagement()] for the summaries.
#' @export
pg_usage <- function(dir = pg_default_data()) {
  f <- file.path(dir, "usage.csv")
  if (!file.exists(f)) return(data.frame(time = as.POSIXct(character()), date = as.Date(character()), session = character(), learner = character(),
                                         course = character(), kind = character(), view = character(), data = character(), stringsAsFactors = FALSE))
  u <- utils::read.csv(f, stringsAsFactors = FALSE, encoding = "UTF-8", colClasses = "character")
  u$time <- as.POSIXct(sub("Z$", "", u$time), format = "%Y-%m-%dT%H:%M:%OS", tz = "UTC")
  u$date <- as.Date(u$time)
  u[order(u$time), , drop = FALSE]
}

# one field of the JSON data column of each event (NA when missing)
pg_usage_field <- function(data, field) {
  vapply(data, function(x) {
    if (!nzchar(x %||% "")) return(NA_character_)
    v <- tryCatch(pg_from_json(x)[[field]], error = function(e) NULL)
    if (is.null(v) || !length(v)) NA_character_ else as.character(v[[1]])
  }, "", USE.NAMES = FALSE)
}

#' Engagement summaries
#'
#' Turns the usage log into the numbers that show how the app is used:
#' \describe{
#'   \item{overview}{learners, sessions, events, days covered, median session minutes}
#'   \item{funnel}{one-time setup: learners who reached each step (languages,
#'     objectives, about, plan, done) and the share of those who started it}
#'   \item{lessons}{per lesson kind (words, phrases, grammar, ... and practice
#'     modes): started, finished, left, completion rate, median minutes}
#'   \item{exercises}{per exercise type: answers, accuracy, median seconds}
#'   \item{features}{share of learners who used each page or feature}
#'   \item{views}{time spent per page: visits, median seconds, total minutes}
#'   \item{objectives}{how often each objective was chosen}
#'   \item{retention}{D1 and D7 retention: of the learners first seen at least
#'     1 (7) days before the last event, the share active again exactly 1 (7)
#'     days after their first day, and on any day from day 7 on}
#' }
#' @param usage A data frame from [pg_usage()] (default: read from `dir`).
#' @inheritParams pg_learners
#' @return A list of data frames.
#' @examples
#' \dontrun{
#' e <- pg_engagement()
#' e$lessons[order(e$lessons$completion), ]
#' e$retention
#' }
#' @export
pg_engagement <- function(usage = pg_usage(dir), dir = pg_default_data()) {
  u <- usage
  empty <- function(...) data.frame(..., stringsAsFactors = FALSE)
  if (!nrow(u)) return(list(overview = empty(learners = 0L, sessions = 0L, events = 0L, days = 0L, median_session_min = NA_real_),
                            funnel = empty(step = character(), learners = integer(), share = numeric()),
                            lessons = empty(kind = character(), started = integer(), finished = integer(), left = integer(), completion = numeric(), median_min = numeric()),
                            exercises = empty(type = character(), answers = integer(), accuracy = numeric(), median_sec = numeric()),
                            features = empty(feature = character(), learners = integer(), share = numeric()),
                            views = empty(view = character(), visits = integer(), median_sec = numeric(), total_min = numeric()),
                            objectives = empty(objective = character(), chosen = integer()),
                            retention = empty(cohort = 0L, d1 = NA_real_, d7 = NA_real_, d7_plus = NA_real_)))
  who <- ifelse(is.na(u$learner) | !nzchar(u$learner), paste0("s:", u$session), u$learner)
  learners <- unique(who[!startsWith(who, "s:")])
  # sessions
  st <- tapply(as.numeric(u$time), u$session, function(x) (max(x) - min(x)) / 60)
  overview <- empty(learners = length(learners), sessions = length(unique(u$session)), events = nrow(u),
                    days = length(unique(u$date)), median_session_min = round(stats::median(st), 1))
  # setup funnel
  steps <- c("languages", "objectives", "about", "plan", "done")
  su <- u[u$kind == "setup", , drop = FALSE]; sw <- who[u$kind == "setup"]; ss <- pg_usage_field(su$data, "step")
  nstep <- vapply(steps, function(k) length(unique(sw[ss == k])), 0L)
  base <- max(nstep[1], 1L)
  funnel <- empty(step = steps, learners = as.integer(nstep), share = round(nstep / base, 3))
  # lessons and practice
  ls <- u[grepl("^(lesson|practice)_(start|end|quit)$", u$kind), , drop = FALSE]
  kind <- ifelse(startsWith(ls$kind, "practice"), paste0("practice:", pg_usage_field(ls$data, "mode")), sub("^words[0-9]+$", "words", pg_usage_field(ls$data, "kind")))
  ev <- sub("^(lesson|practice)_", "", ls$kind)
  ms <- suppressWarnings(as.numeric(pg_usage_field(ls$data, "ms")))
  ks <- sort(unique(kind))
  lessons <- do.call(rbind, lapply(ks, function(k) {
    i <- kind == k; s <- sum(i & ev == "start"); f <- sum(i & ev == "end"); q <- sum(i & ev == "quit")
    empty(kind = k, started = s, finished = f, left = q, completion = if (s) round(f / s, 3) else NA_real_,
          median_min = round(stats::median(ms[i & ev == "end"], na.rm = TRUE) / 60000, 2))
  }))
  if (is.null(lessons)) lessons <- empty(kind = character(), started = integer(), finished = integer(), left = integer(), completion = numeric(), median_min = numeric())
  # exercises
  an <- u[u$kind == "answer", , drop = FALSE]
  ty <- pg_usage_field(an$data, "type"); ok <- pg_usage_field(an$data, "ok") %in% c("TRUE", "true"); sec <- suppressWarnings(as.numeric(pg_usage_field(an$data, "ms"))) / 1000
  exercises <- do.call(rbind, lapply(sort(unique(ty)), function(k) { i <- ty == k
    empty(type = k, answers = sum(i), accuracy = round(mean(ok[i]), 3), median_sec = round(stats::median(sec[i], na.rm = TRUE), 1)) }))
  if (is.null(exercises)) exercises <- empty(type = character(), answers = integer(), accuracy = numeric(), median_sec = numeric())
  # features: pages visited and tools used, by learner
  vw <- u$kind == "view"; vname <- pg_usage_field(u$data[vw], "view")
  feat <- c(stats::setNames(vname, who[vw]), stats::setNames(u$kind[u$kind %in% c("speak", "dialogue", "tonecoach", "audio", "speed", "mute", "cards", "ui_lang", "install")],
                                                              who[u$kind %in% c("speak", "dialogue", "tonecoach", "audio", "speed", "mute", "cards", "ui_lang", "install")]))
  nlearn <- max(length(unique(who)), 1L)
  features <- do.call(rbind, lapply(sort(unique(feat)), function(k) { n <- length(unique(names(feat)[feat == k])); empty(feature = k, learners = n, share = round(n / nlearn, 3)) }))
  if (is.null(features)) features <- empty(feature = character(), learners = integer(), share = numeric())
  features <- features[order(-features$share), , drop = FALSE]
  # time per view
  ve <- u[u$kind == "view_end", , drop = FALSE]; vv <- pg_usage_field(ve$data, "view"); vms <- suppressWarnings(as.numeric(pg_usage_field(ve$data, "ms")))
  views <- do.call(rbind, lapply(sort(unique(vv)), function(k) { i <- vv == k
    empty(view = k, visits = sum(i), median_sec = round(stats::median(vms[i], na.rm = TRUE) / 1000, 1), total_min = round(sum(vms[i], na.rm = TRUE) / 60000, 1)) }))
  if (is.null(views)) views <- empty(view = character(), visits = integer(), median_sec = numeric(), total_min = numeric())
  views <- views[order(-views$total_min), , drop = FALSE]
  # objectives chosen
  ob <- u$data[u$kind == "objectives"]
  ids <- unlist(lapply(ob, function(x) unlist(tryCatch(pg_from_json(x)$ids, error = function(e) NULL))))
  objectives <- if (length(ids)) { tb <- table(ids); empty(objective = names(tb), chosen = as.integer(tb)) } else empty(objective = character(), chosen = integer())
  # retention (learners only)
  lu <- u[!startsWith(who, "s:"), , drop = FALSE]; lw <- who[!startsWith(who, "s:")]
  last <- if (nrow(lu)) max(lu$date, na.rm = TRUE) else NA
  ret <- lapply(unique(lw), function(k) { d <- sort(unique(lu$date[lw == k])); f <- d[1]
    c(first = as.numeric(f), d1 = (f + 1) %in% d, d7 = (f + 7) %in% d, d7p = any(d >= f + 7), old1 = !is.na(last) && last >= f + 1, old7 = !is.na(last) && last >= f + 7) })
  ret <- if (length(ret)) do.call(rbind, ret) else NULL
  share <- function(hit, old) { if (is.null(ret) || !sum(ret[, old])) NA_real_ else round(sum(ret[, hit] & ret[, old]) / sum(ret[, old]), 3) }
  retention <- empty(cohort = if (is.null(ret)) 0L else nrow(ret), d1 = share("d1", "old1"), d7 = share("d7", "old7"), d7_plus = share("d7p", "old7"))
  rownames(lessons) <- rownames(exercises) <- rownames(features) <- rownames(views) <- NULL
  list(overview = overview, funnel = funnel, lessons = lessons, exercises = exercises, features = features, views = views,
       objectives = objectives, retention = retention)
}
