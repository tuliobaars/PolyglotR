# Shiny server -------------------------------------------------------------------------

pg_default_data <- function() pg_env("POLYGLOTR_DATA", "user_data")

#' Configuration of a PolyglotR server
#'
#' Reads the built curriculum once (it is sent to every browser as is) and the
#' answer keys of the skill check (they stay on the server, which grades every
#' check answer itself). Learners saved by the first PolyglotR draft
#' (`<data_dir>/users.json`) are imported on start.
#' @param curriculum_dir Folder with `curriculum.json` and `check_keys.tsv`
#'   (default: the package's, or the `POLYGLOTR_CURRICULUM` environment
#'   variable). Build your own with [pg_build_curriculum()].
#' @param data_dir Folder where profiles, checks and logs are stored (default:
#'   `POLYGLOTR_DATA` or `"user_data"`). Use persistent storage in production.
#' @param admin_code Code that unlocks the class dashboard and the archive
#'   download (default: `POLYGLOTR_ADMIN_CODE`; the dashboard is off when empty).
#' @return A list used by [app_server()] and [pg_handle()].
#' @export
pg_config <- function(curriculum_dir = pg_env("POLYGLOTR_CURRICULUM", pg_curriculum_dir()),
                      data_dir = pg_default_data(),
                      admin_code = pg_env("POLYGLOTR_ADMIN_CODE", "")) {
  cj <- file.path(curriculum_dir, "curriculum.json")
  kt <- file.path(curriculum_dir, "check_keys.tsv")
  if (!file.exists(cj) || !file.exists(kt))
    stop("No built curriculum in ", curriculum_dir, ". Run pg_build_curriculum() on the content folder first.", call. = FALSE)
  keys <- pg_read_tsv(kt)
  keys$.line <- NULL
  for (k in c("a", "b", "c")) keys[[k]] <- as.numeric(keys[[k]])
  rownames(keys) <- keys$id
  txt <- pg_read_file(cj)
  version <- regmatches(txt, regexpr("\"version\":\"[^\"]*\"", txt))
  pg_ensure_dir(data_dir)
  legacy <- file.path(data_dir, "users.json")
  if (file.exists(legacy)) {
    pg_migrate_users(legacy, data_dir)
    file.rename(legacy, paste0(legacy, ".migrated"))
  }
  pics <- file.path(curriculum_dir, "pictures")
  list(curriculum = txt, keys = keys, version = gsub("^\"version\":\"|\"$", "", version %||% "\"version\":\"local\""),
       data_dir = data_dir, admin_code = admin_code,
       pictures_dir = if (length(pg_picture_files(pics))) normalizePath(pics) else "",
       # Songs & films and the natural voice (see R/media.R)
       opensubtitles_key = pg_env("POLYGLOTR_OPENSUBTITLES_KEY"), opensubtitles_user = pg_env("POLYGLOTR_OPENSUBTITLES_USER"),
       opensubtitles_password = pg_env("POLYGLOTR_OPENSUBTITLES_PASSWORD"), mymemory_email = pg_env("POLYGLOTR_MYMEMORY_EMAIL"),
       tts_url = pg_env("POLYGLOTR_TTS_URL"), tts_key = pg_env("POLYGLOTR_TTS_KEY"), tts_voices = pg_env("POLYGLOTR_TTS_VOICES"),
       tts_model = pg_env("POLYGLOTR_TTS_MODEL", "kokoro"))
}

pg_new_state <- function() {
  st <- new.env(parent = emptyenv())
  st$key <- NULL       # learner profile attached to this Shiny session
  st$admin <- FALSE
  st
}

pg_audit_write <- function(dir, event, check_id = NULL, key = NULL, token = NULL, detail = NULL) {
  line <- pg_to_json(list(time = pg_now(), event = event, checkId = check_id, learner = key, shiny = token, detail = detail))
  pg_ensure_dir(dir)
  cat(line, "\n", file = file.path(dir, "audit.log"), append = TRUE, sep = "")
  invisible(NULL)
}

#' Handle one message from the browser
#'
#' The whole client/server protocol of the Shiny app as a plain function (the
#' Shiny server only forwards `input$pg_msg` to it), which makes it easy to
#' test. Messages are JSON strings `{"kind": ..., "rid": ...}`.
#' @param raw JSON string sent by the browser.
#' @param st Per-connection state (an environment created by the server).
#' @param cfg Configuration from [pg_config()].
#' @param user,token Shiny user name (Posit Connect sign-in) and session token.
#' @return The message to send back (a list), or `NULL`.
#' @details Kinds: `hello` (send the curriculum), `enter` (find or create a
#'   profile by name), `save` (merge and store the profile), `leaderboard`,
#'   `check_start`, `check_answer` (graded on the server), `check_finish`
#'   (independent re-scoring and verification), `class` (administrators),
#'   `telemetry` (anonymous performance reports, see [pg_telemetry()]), `usage`
#'   (usage and engagement events under a pseudonym, see [pg_usage()]), `fetch`
#'   (web requests of Songs & films, to a few allowed hosts only) and `tts` (the
#'   natural voice service, when configured), and `ping`.
#' @export
pg_handle <- function(raw, st, cfg, user = NULL, token = NULL) {
  msg <- tryCatch(pg_from_json(raw), error = function(e) NULL)
  if (!is.list(msg) || is.null(msg$kind)) return(NULL)
  if (identical(msg$kind, "hello")) {
    return(list(kind = "init", ok = TRUE, data = list(
      content = pg_json_verbatim(cfg$curriculum), user = user,
      pictures = if (nzchar(cfg$pictures_dir %||% "")) "polyglotr-pictures/" else "",
      features = list(classFromServer = nzchar(cfg$admin_code), persistence = TRUE, leaderboard = TRUE, mediaProxy = TRUE,
                      opensubtitles = nzchar(cfg$opensubtitles_key %||% ""),
                      tts = if (nzchar(cfg$tts_url %||% "")) I(names(pg_tts_voices(cfg$tts_voices))) else I(character())))))
  }
  out <- tryCatch(list(ok = TRUE, data = pg_dispatch(msg, st, cfg, user, token)),
                  error = function(e) list(ok = FALSE, error = conditionMessage(e)))
  if (is.null(msg$rid)) return(NULL)
  c(list(rid = msg$rid), out)
}

pg_need_key <- function(st) {
  if (is.null(st$key)) stop("Please enter your name first.", call. = FALSE)
  st$key
}

pg_dispatch <- function(msg, st, cfg, user, token) {
  dir <- cfg$data_dir
  switch(msg$kind,
    ping = list(pong = pg_now()),
    enter = {
      name <- if (!is.null(user) && nzchar(user)) user else msg$name
      r <- pg_profile_enter(name %||% "", dir)
      if (identical(r, "bad_name")) stop("bad_name", call. = FALSE)
      st$key <- r$profile$key
      pg_audit_write(dir, if (r$status == "new") "new_profile" else "enter", NULL, st$key, token)
      list(status = r$status, profile = r$profile)
    },
    save = {
      key <- pg_need_key(st)
      p <- pg_profile_save(pg_from_json(msg$profileJson), key, dir)
      list(saved = TRUE, updatedAt = p$updatedAt, xp = p$xp, profile = if (isTRUE(msg$wantMerged)) p else NULL)
    },
    leaderboard = pg_leaderboard(dir, week_start = msg$weekStart),
    check_start = {
      key <- pg_need_key(st)
      id <- pg_check_id(msg$checkId, "check id")
      f <- pg_check_file(dir, id)
      if (!file.exists(f))
        pg_write_atomic(pg_to_json(list(checkId = id, learner = key, course = msg$course, areas = I(unlist(msg$areas)),
                                        length = msg$length, status = "in_progress", createdAt = pg_now(), graded = pg_json_obj())), f)
      pg_audit_write(dir, "check_start", id, key, token, list(course = msg$course))
      list(registered = TRUE)
    },
    check_answer = {
      key <- pg_need_key(st)
      rec <- pg_check_grade(cfg, msg)
      pg_check_update(dir, msg$checkId, key, function(s) { s$graded[[rec$itemId]] <- rec; s })
      list(score = rec$score, correct = rec$score >= 0.999, partial = rec$score > 0 && rec$score < 0.999)
    },
    check_finish = pg_check_finish(msg, st, cfg, token),
    telemetry = pg_telemetry_write(cfg$data_dir, msg, token),
    usage = pg_usage_write(cfg$data_dir, msg, st, token),
    fetch = { pg_need_key(st); pg_media_fetch(msg, cfg) },
    tts = { pg_need_key(st); pg_tts(msg, cfg) },
    class = {
      if (!nzchar(cfg$admin_code)) stop("The class dashboard is disabled. Set POLYGLOTR_ADMIN_CODE on the server.", call. = FALSE)
      if (!identical(as.character(msg$code), cfg$admin_code)) { Sys.sleep(1); stop("Wrong admin code.", call. = FALSE) }
      st$admin <- TRUE
      pg_audit_write(dir, "class_view", NULL, NULL, token)
      list(profiles = pg_profiles_json(dir), archive = TRUE)
    },
    stop("Unknown message kind: ", msg$kind, call. = FALSE)
  )
}

# ---- skill checks ------------------------------------------------------------------------

pg_check_file <- function(dir, id) file.path(dir, "checks", paste0(pg_check_id(id, "check id"), ".json"))

pg_check_update <- function(dir, id, key, fun) {
  f <- pg_check_file(dir, id)
  s <- if (file.exists(f)) pg_from_json(pg_read_file(f)) else
    list(checkId = id, learner = key, status = "in_progress", createdAt = pg_now(), graded = pg_json_obj())
  if (!identical(s$learner, key)) stop("This skill check belongs to someone else.", call. = FALSE)
  if (identical(s$status, "finished")) stop("This skill check was already submitted.", call. = FALSE)
  s <- fun(s)
  if (!length(s$graded)) s$graded <- pg_json_obj()
  s$updatedAt <- pg_now()
  pg_write_atomic(pg_to_json(s), f)
  invisible(s)
}

pg_check_grade <- function(cfg, msg) {
  id <- as.character(msg$itemId %||% "")
  if (length(id) != 1 || !id %in% cfg$keys$id) stop("Unknown check item: ", id, call. = FALSE)
  k <- cfg$keys[id, ]
  g <- pg_grade(k$type, k$answer, msg$response)
  list(itemId = id, area = k$area, topic = k$topic, level = k$level, score = g$score,
       confidence = msg$confidence %||% NA, timeMs = pg_num(msg$timeMs, NA), gradedAt = pg_now())
}

pg_check_finish <- function(msg, st, cfg, token) {
  key <- pg_need_key(st)
  dir <- cfg$data_dir
  res <- pg_from_json(msg$resultJson)
  ck <- res$check
  id <- pg_check_id(ck$id, "check id")
  f <- pg_check_file(dir, id)
  log <- if (file.exists(f)) pg_from_json(pg_read_file(f)) else list(graded = list())
  if (identical(log$status, "finished")) stop("This skill check was already submitted.", call. = FALSE)
  g <- log$graded %||% list()
  # answers given while the server was unreachable are graded now, from the learner's own responses
  for (r in ck$responses %||% list()) if (is.null(g[[r$itemId]]) && r$itemId %in% cfg$keys$id)
    g[[r$itemId]] <- pg_check_grade(cfg, list(itemId = r$itemId, response = r$response, confidence = r$confidence, timeMs = r$timeMs))
  areas <- list()
  if (length(g)) {
    gd <- data.frame(itemId = vapply(g, function(r) r$itemId, ""), area = vapply(g, function(r) r$area, ""),
                     score = vapply(g, function(r) as.numeric(r$score), 0), stringsAsFactors = FALSE)
    gd$a <- cfg$keys[gd$itemId, "a"]; gd$b <- cfg$keys[gd$itemId, "b"]; gd$c <- cfg$keys[gd$itemId, "c"]
    for (a in unique(gd$area)) {
      self <- ck$selfRatings[[a]]
      areas[[a]] <- pg_score_area(gd[gd$area == a, , drop = FALSE], if (is.null(self)) NA else as.numeric(self))
    }
  }
  mismatch <- 0L
  for (r in ck$responses %||% list()) {
    s <- g[[r$itemId]]
    if (is.null(s) || abs(as.numeric(r$score) - as.numeric(s$score)) > 1e-6) mismatch <- mismatch + 1L
  }
  n_client <- length(ck$responses %||% list())
  verified <- n_client > 0 && mismatch == 0L && n_client == length(g)
  block <- list(saved = TRUE, verified = verified, mismatches = mismatch, gradedOnServer = length(g), savedAt = pg_now(),
                areas = if (length(areas)) areas else pg_json_obj())
  p <- pg_profile_load(dir, key)
  fn <- sprintf("%s_%s_%s.json", gsub("[^0-9-]", "", format(Sys.time(), "%Y%m%d-%H%M%OS3")), pg_slug(p$name %||% key, 24), pg_slug(id, 40))
  full <- paste0("{\"server\":", pg_to_json(block), ",\"learner\":", pg_to_json(list(key = key, name = p$name %||% key)), ",",
                 sub("^\\s*\\{", "", msg$resultJson))
  pg_write_atomic(full, file.path(dir, "completed", fn))
  if (length(g)) {
    rows <- do.call(rbind, lapply(g, function(r) data.frame(
      saved_at = pg_now(), check_id = id, learner = key, course = ck$course %||% "", item_id = r$itemId, area = r$area,
      topic = r$topic %||% "", level = r$level %||% "", score = as.numeric(r$score), confidence = as.character(r$confidence %||% NA),
      time_ms = pg_num(r$timeMs, NA), graded_at = r$gradedAt %||% "", curriculum = cfg$version, stringsAsFactors = FALSE)))
    pg_append_csv(rows, file.path(dir, "responses.csv"))
  }
  log$graded <- if (length(g)) g else pg_json_obj()
  log$status <- "finished"; log$finishedAt <- pg_now(); log$resultFile <- fn; log$verified <- verified
  log$learner <- log$learner %||% key; log$checkId <- id
  pg_write_atomic(pg_to_json(log), f)
  pg_audit_write(dir, "check_finish", id, key, token, list(file = fn, verified = verified, answered = length(g)))
  block$file <- fn
  block
}

pg_append_csv <- function(rows, path) {
  new <- !file.exists(path)
  pg_ensure_dir(dirname(path))
  utils::write.table(rows, path, sep = ",", row.names = FALSE, col.names = new, append = !new,
                     qmethod = "double", fileEncoding = "UTF-8")
  invisible(path)
}

# ---- class-wide views ------------------------------------------------------------------------

pg_profile_files <- function(dir) sort(list.files(file.path(dir, "profiles"), pattern = "\\.json$", full.names = TRUE))

#' All profiles as one JSON array (verbatim, for the class dashboard)
#' @noRd
pg_profiles_json <- function(dir) {
  files <- pg_profile_files(dir)
  pg_json_verbatim(if (!length(files)) "[]" else paste0("[", paste(vapply(files, pg_read_file, ""), collapse = ","), "]"))
}

#' Weekly XP leaderboard of the learners who did not opt out
#' @noRd
pg_leaderboard <- function(dir, week_start = NULL) {
  ws <- tryCatch(as.Date(week_start %||% ""), error = function(e) NA)
  if (is.na(ws)) ws <- Sys.Date() - (as.integer(format(Sys.Date(), "%u")) - 1L)
  rows <- lapply(pg_profile_files(dir), function(f) {
    p <- tryCatch(pg_from_json(pg_read_file(f)), error = function(e) NULL)
    if (is.null(p) || identical(p$settings$leaderboard, FALSE)) return(NULL)
    d <- p$days %||% list()
    wk <- sum(vapply(pg_names(d), function(k) if (!is.na(as.Date(k, optional = TRUE)) && as.Date(k) >= ws) pg_num(d[[k]]$xp) else 0, 0))
    list(name = p$name %||% p$key, week = wk, xp = pg_num(p$xp), streak = pg_streak(d))
  })
  rows <- Filter(Negate(is.null), rows)
  rows <- rows[order(-vapply(rows, function(r) r$week, 0), -vapply(rows, function(r) r$xp, 0))]
  list(weekStart = format(ws), rows = utils::head(rows, 30))
}

#' The PolyglotR Shiny server
#'
#' Forwards every browser message (`input$pg_msg`) to [pg_handle()], serves the
#' administrators' archive download and keeps sessions through short network
#' drops (`session$allowReconnect(TRUE)`).
#' @param cfg Configuration from [pg_config()].
#' @return A Shiny server function.
#' @export
app_server <- function(cfg = pg_config()) {
  force(cfg)
  function(input, output, session) {
    st <- pg_new_state()
    try(session$allowReconnect(TRUE), silent = TRUE)
    shiny::observeEvent(input$pg_msg, {
      out <- pg_handle(input$pg_msg, st, cfg, user = session$user, token = session$token)
      if (!is.null(out)) session$sendCustomMessage("pg-msg", list(json = pg_to_json(out)))
    })
    output$pg_archive <- shiny::downloadHandler(
      filename = function() sprintf("polyglotr-archive-%s.tar.gz", format(Sys.time(), "%Y%m%d-%H%M%S")),
      content = function(file) {
        if (!isTRUE(st$admin)) stop("Not authorised. Open the class dashboard with the admin code first.")
        pg_audit_write(cfg$data_dir, "archive_download", NULL, NULL, session$token)
        pg_archive(cfg$data_dir, file = file)
      }
    )
    shiny::outputOptions(output, "pg_archive", suspendWhenHidden = FALSE)
  }
}

# ---- telemetry ------------------------------------------------------------------------------

PG_TELEMETRY_COLS <- c("received_at", "session", "event", "app", "curriculum", "browser", "cores", "memory_gb", "dpr", "viewport", "touch",
                       "page_kb", "dom_content_loaded_ms", "first_paint_ms", "first_view_ms", "boot_ms", "views", "view_median_ms", "view_max_ms",
                       "fps_idle", "fps_idle_p95_ms", "fps_effects", "fps_worst", "long_tasks", "long_tasks_ms", "heap_mb", "effects", "effects_reason")

#' Store one anonymous performance report (one CSV row; no learner information).
#' @noRd
pg_telemetry_write <- function(dir, msg, token = NULL) {
  r <- msg$report %||% list()
  g <- function(...) { x <- r; for (k in c(...)) { if (!is.list(x)) return(NA); x <- x[[k]] }; if (is.null(x) || is.list(x) || !length(x)) NA else x[[1]] }
  n <- function(...) suppressWarnings(as.numeric(g(...)))
  ch <- function(...) { v <- g(...); if (is.na(v)) NA_character_ else substr(gsub("[\r\n,]", " ", as.character(v)), 1, 80) }
  row <- data.frame(received_at = pg_now(), session = if (is.null(token)) NA_character_ else substr(pg_hash(token), 1, 8),
    event = ch("event") %||% NA, app = ch("app"), curriculum = ch("curriculum"), browser = ch("device", "browser"), cores = n("device", "cores"),
    memory_gb = n("device", "memoryGB"), dpr = n("device", "dpr"), viewport = ch("device", "viewport"), touch = isTRUE(g("device", "touch")),
    page_kb = n("load", "pageKB"), dom_content_loaded_ms = n("load", "domContentLoaded"), first_paint_ms = n("load", "firstPaint"),
    first_view_ms = n("boot", "firstView"), boot_ms = n("boot", "contentToFirstView"), views = n("views", "n"), view_median_ms = n("views", "medianMs"),
    view_max_ms = n("views", "maxMs"), fps_idle = n("fps", "idle"), fps_idle_p95_ms = n("fps", "idleP95Ms"), fps_effects = n("fps", "medianAfterViews"),
    fps_worst = n("fps", "worst"), long_tasks = n("longTasks", "n"), long_tasks_ms = n("longTasks", "totalMs"), heap_mb = n("heapMB"),
    effects = ch("effects"), effects_reason = ch("effectsReason"), stringsAsFactors = FALSE)
  row$event <- substr(gsub("[^a-z_]", "", as.character(msg$event %||% "report")), 1, 20)
  pg_append_csv(row[, PG_TELEMETRY_COLS], file.path(dir, "telemetry.csv"))
  list(stored = TRUE)
}

# ---- usage and engagement events ----------------------------------------------------------------

PG_USAGE_COLS <- c("received_at", "time", "session", "learner", "course", "kind", "view", "data", "shiny")

#' Pseudonym of a learner in the usage log: a salted hash of the profile key. The salt is a random
#' secret kept in the data folder (usage_salt.txt), so the pseudonym cannot be recomputed from a name
#' without access to the server; the name itself never leaves the profile.
#' @noRd
pg_usage_pseudonym <- function(key, dir) {
  if (is.null(key) || !nzchar(key)) return(NA_character_)
  salt <- pg_usage_salt(dir)
  paste0("L", pg_hash(paste0(salt, ":", key)), pg_hash(paste0(key, ":", salt)))
}
pg_usage_salt <- function(dir) {
  f <- file.path(dir, "usage_salt.txt")
  if (file.exists(f)) return(readLines(f, warn = FALSE)[1])
  salt <- paste(sprintf("%04x", sample.int(65536, 8) - 1L), collapse = "")
  pg_ensure_dir(dir)
  writeLines(salt, f)
  salt
}

#' Store a batch of usage events sent by a browser (see srcjs/js/36-usage.js): one CSV row per event.
#' The learner is identified by the server (the profile attached to this connection), under a pseudonym.
#' @noRd
pg_usage_write <- function(dir, msg, st, token = NULL) {
  ev <- msg$events %||% list()
  if (is.data.frame(ev)) ev <- lapply(seq_len(nrow(ev)), function(i) as.list(ev[i, , drop = FALSE]))
  ev <- utils::head(Filter(is.list, ev), 200)
  if (!length(ev)) return(list(stored = 0L))
  clean <- function(x, n = 40) { v <- if (is.null(x) || !length(x)) NA_character_ else as.character(x[[1]]); if (is.na(v)) v else substr(gsub("[^A-Za-z0-9_:>./-]", "", v), 1, n) }
  rows <- do.call(rbind, lapply(ev, function(e) {
    t <- pg_num(e$t, NA)
    d <- e$d
    data.frame(received_at = pg_now(),
               time = if (is.na(t)) NA_character_ else format(as.POSIXct(t / 1000, origin = "1970-01-01", tz = "UTC"), "%Y-%m-%dT%H:%M:%OS3Z"),
               session = clean(e$s, 16), learner = pg_usage_pseudonym(st$key, dir), course = clean(e$c, 12), kind = clean(e$k, 24), view = clean(e$v, 24),
               data = if (is.null(d) || !length(d)) "" else substr(gsub("[\r\n]", " ", pg_to_json(d)), 1, 400),
               shiny = if (is.null(token)) NA_character_ else substr(pg_hash(token), 1, 8), stringsAsFactors = FALSE)
  }))
  pg_append_csv(rows[, PG_USAGE_COLS], file.path(dir, "usage.csv"))
  list(stored = nrow(rows))
}
