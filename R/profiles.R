# Learner profiles (server side) ----------------------------------------------------
#
# Everything the Shiny app stores lives under one data folder (plain files, easy to back up):
#
#   <data>/
#     profiles/<name>-<hash>.json       one learner: settings, XP, daily activity, badges and, per
#                                       course, lessons, flashcards (spaced repetition), skill tallies,
#                                       mistakes, pronunciation and skill-check history
#     checks/<checkId>.json             server log of a skill check: every answer graded by the server
#     completed/<time>_<name>_<id>.json finished skill checks (browser result + verified server block)
#     responses.csv                     one row per graded check answer (item analysis)
#     audit.log                         one JSON line per event (enter, new profile, check start/finish, ...)
#
# A profile is found by its name (case-insensitive, see pg_name_key()); there is no password, as in
# the first PolyglotR draft. Behind Posit Connect authentication the signed-in user name is used.
# The same profile format is kept in the browser's localStorage by the standalone page.

PG_PROFILE_SCHEMA <- "polyglotr/profile@2"

pg_profile_file <- function(dir, key) {
  file.path(dir, "profiles", paste0(pg_slug(key, 30), "-", pg_hash(key), ".json"))
}

pg_ms <- function() round(as.numeric(Sys.time()) * 1000)

pg_num <- function(x, default = 0) { v <- suppressWarnings(as.numeric(x %||% default)); if (length(v) != 1 || is.na(v)) default else v }

pg_new_profile <- function(name) {
  now <- pg_ms()
  list(schema = PG_PROFILE_SCHEMA, key = pg_name_key(name), name = pg_clean_name(name), createdAt = now, updatedAt = now,
       xp = 0, settings = pg_json_obj(), days = pg_json_obj(), badges = pg_json_obj(), courses = pg_json_obj(), resets = pg_json_obj(),
       info = pg_json_obj())
}

pg_profile_load <- function(dir, key) {
  f <- pg_profile_file(dir, key)
  if (!file.exists(f)) return(NULL)
  p <- pg_from_json(pg_read_file(f))
  if (!identical(p$key, key)) stop("This name is already used by another profile. Please add a letter or a surname.", call. = FALSE)
  p
}

pg_profile_write <- function(dir, p) {
  for (k in c("settings", "days", "badges", "courses", "resets", "info")) if (!length(p[[k]])) p[[k]] <- pg_json_obj()
  pg_write_atomic(pg_to_json(p), pg_profile_file(dir, p$key))
  invisible(p)
}

#' Find or create a learner profile by name
#'
#' @param name The name typed by the learner.
#' @param dir Data folder of the app.
#' @return `"bad_name"`, or a list with `status` (`"new"` or `"existing"`) and `profile`.
#' @examples
#' d <- tempfile()
#' pg_profile_enter("Ana Lima", d)$status     # "new"
#' pg_profile_enter("  ana LIMA", d)$status   # "existing"
#' @export
pg_profile_enter <- function(name, dir = pg_default_data()) {
  if (!is.character(name) || length(name) != 1 || !pg_valid_name(name)) return("bad_name")
  key <- pg_name_key(name)
  p <- pg_profile_load(dir, key)
  if (!is.null(p)) return(list(status = "existing", profile = p))
  p <- pg_new_profile(name)
  pg_profile_write(dir, p)
  list(status = "new", profile = p)
}

#' Save a profile sent by a browser, merged with what is already stored
#'
#' Nothing is lost when two devices or tabs save: XP and counters keep their
#' maximum, flashcards keep their most recent review, check histories and
#' badges are combined (see [pg_merge_profile()]).
#' @param incoming Profile (a list, as parsed from JSON).
#' @param key The profile key the Shiny session entered with.
#' @inheritParams pg_profile_enter
#' @return The stored (merged) profile.
#' @export
pg_profile_save <- function(incoming, key, dir = pg_default_data()) {
  if (!identical(pg_name_key(incoming$name %||% ""), key) && !identical(incoming$key, key))
    stop("This profile belongs to someone else.", call. = FALSE)
  incoming$key <- key
  old <- pg_profile_load(dir, key)
  p <- pg_merge_profile(old, incoming)
  p$schema <- PG_PROFILE_SCHEMA
  pg_profile_write(dir, p)
}

# ---- merging ---------------------------------------------------------------------------

pg_merge_map <- function(a, b, f) {
  keys <- union(names(a), names(b))
  if (!length(keys)) return(pg_json_obj())
  stats::setNames(lapply(keys, function(k) {
    x <- a[[k]]; y <- b[[k]]
    if (is.null(x)) y else if (is.null(y)) x else f(x, y)
  }), keys)
}
pg_max_fields <- function(x, y) pg_merge_map(x, y, function(u, v) if (is.numeric(u) && is.numeric(v)) max(u, v) else v)

pg_merge_course <- function(x, y) {          # y is the course from the more recent profile
  out <- y
  # what the learner set up (objectives, plan, placement) survives a save from a copy without it;
  # objectives changed on both copies: the most recent change wins
  for (k in c("plan", "placement", "setupDone", "unlockedTo")) if (is.null(out[[k]]) && !is.null(x[[k]])) out[k] <- list(x[[k]])
  if (!is.null(x$objectives) && (is.null(y$objectives) || pg_num(x$objectivesAt) > pg_num(y$objectivesAt))) {
    out["objectives"] <- list(x$objectives); out["objectivesAt"] <- list(x$objectivesAt)
  }
  out$startedAt <- min(pg_num(x$startedAt, Inf), pg_num(y$startedAt, Inf))
  out$lessons <- pg_merge_map(x$lessons, y$lessons, pg_max_fields)
  out$cards <- pg_merge_map(x$cards, y$cards, function(u, v) {
    lu <- u$last %||% ""; lv <- v$last %||% ""
    if (lu > lv || (lu == lv && pg_num(u$reps) > pg_num(v$reps))) u else v
  })
  pick_n <- function(u, v) if (pg_num(u$n) > pg_num(v$n)) u else v
  out$skills <- pg_merge_map(x$skills, y$skills, pick_n)
  out$counters <- pg_max_fields(x$counters, y$counters)
  out$topics <- pg_merge_map(x$topics, y$topics, pick_n)
  if (!is.null(x$words) || !is.null(y$words)) out$words <- pg_merge_map(x$words, y$words, pg_max_fields)
  if (!is.null(x$speak) || !is.null(y$speak)) out$speak <- if (is.null(y$speak) || pg_num(x$speak$n) > pg_num(y$speak$n)) x$speak else y$speak
  m <- c(x$mistakes %||% list(), y$mistakes %||% list())
  if (length(m)) {
    refs <- vapply(m, function(r) as.character(r$ref %||% ""), ""); at <- vapply(m, function(r) pg_num(r$at), 0)
    o <- order(-at); m <- m[o][!duplicated(refs[o])]
    out$mistakes <- utils::head(m, 60)
  }
  ch <- c(x$checks %||% list(), y$checks %||% list())
  if (length(ch)) {
    ids <- vapply(ch, function(r) as.character(r$id %||% ""), "")
    ch <- ch[!duplicated(ids)]
    out$checks <- ch[order(vapply(ch, function(r) pg_num(r$finishedAt), 0))]
  }
  cx <- x$check; cy <- y$check
  out["check"] <- list(if (is.null(cy)) cx else if (is.null(cx)) cy else if (pg_num(cx$updatedAt) > pg_num(cy$updatedAt)) cx else cy)
  if (!is.null(out$check) && any(vapply(out$checks %||% list(), function(r) identical(r$id, out$check$id), logical(1)))) out["check"] <- list(NULL)
  out
}

#' Merge two copies of a profile
#'
#' Used when a browser saves a profile that was also changed elsewhere (another
#' device or tab). Settings and names come from the most recent copy; XP,
#' lesson results and daily activity keep their maximum; each flashcard keeps
#' its most recent review; badges, mistakes and skill checks are combined. A
#' course reset on one copy removes the older progress of that course.
#' @param a,b Profiles (lists), or `NULL`.
#' @return The merged profile.
#' @export
pg_merge_profile <- function(a, b) {
  if (is.null(a)) return(b)
  if (is.null(b)) return(a)
  newer <- if (pg_num(b$updatedAt) >= pg_num(a$updatedAt)) b else a
  older <- if (identical(newer, b)) a else b
  out <- newer
  out$xp <- max(pg_num(a$xp), pg_num(b$xp))
  out$createdAt <- min(pg_num(a$createdAt, Inf), pg_num(b$createdAt, Inf))
  out$updatedAt <- max(pg_num(a$updatedAt), pg_num(b$updatedAt))
  out$days <- pg_merge_map(older$days, newer$days, pg_max_fields)
  out$badges <- pg_merge_map(older$badges, newer$badges, function(u, v) min(pg_num(u), pg_num(v)))
  out$resets <- pg_merge_map(older$resets, newer$resets, function(u, v) max(pg_num(u), pg_num(v)))
  drop_reset <- function(cs) {
    if (!length(cs)) return(pg_json_obj())
    keep <- vapply(pg_names(cs), function(k) pg_num(cs[[k]]$startedAt) >= pg_num(out$resets[[k]]), logical(1))
    if (!any(keep)) pg_json_obj() else cs[keep]
  }
  out$courses <- pg_merge_map(drop_reset(older$courses), drop_reset(newer$courses), pg_merge_course)
  # basic information (setup date, ...) is kept from either copy, the newer one winning
  out$info <- pg_merge_map(older$info, newer$info, function(u, v) v)
  # the learner's own content corrections: every edit made on either copy, in time order
  ed <- c(older$edits %||% list(), newer$edits %||% list())
  if (length(ed)) {
    ids <- vapply(ed, function(e) as.character(e$id %||% ""), "")
    ed <- ed[nzchar(ids) & !duplicated(ids)]; ids <- ids[nzchar(ids) & !duplicated(ids)]
    at <- vapply(ed, function(e) pg_num(e$at), 0)
    out$edits <- ed[order(at, ids, method = "radix")]
  }
  for (k in c("settings", "days", "badges", "courses", "resets", "info")) if (!length(out[[k]])) out[[k]] <- pg_json_obj()
  out
}

# ---- streaks (shared definition with the browser) ---------------------------------------

#' Current streak: consecutive active days ending today (or yesterday, so that a
#' streak is not lost before the day is over)
#' @param days Named list of day records (`YYYY-MM-DD` -> list(xp = ...)).
#' @param today A `Date`.
#' @noRd
pg_streak <- function(days, today = Sys.Date()) {
  act <- pg_names(days)[vapply(days, function(d) pg_num(d$xp) > 0, logical(1))]
  if (!length(act)) return(0L)
  d <- today
  if (!format(d) %in% act) d <- d - 1
  n <- 0L
  while (format(d) %in% act) { n <- n + 1L; d <- d - 1 }
  n
}

# ---- migration from the first PolyglotR draft ----------------------------------------------

PG_LEGACY_DAYS <- c(0, 1, 3, 7, 14)

#' Import learners from the first PolyglotR draft
#'
#' The draft kept every learner in one `user_data/users.json` file
#' (`progress$xp`, Leitner flashcard boxes and best unit scores per course).
#' Each learner becomes a profile: XP is kept, flashcards keep their due dates
#' (box 1-5 becomes 0-4 successful reviews with the old interval) and units
#' passed with 80% or more count as done. Existing profiles are not touched.
#' @param path The draft's `users.json`.
#' @inheritParams pg_profile_enter
#' @return Invisibly, the keys of the imported learners.
#' @export
pg_migrate_users <- function(path = "user_data/users.json", dir = pg_default_data()) {
  if (!file.exists(path)) return(invisible(character()))
  db <- pg_from_json(pg_read_file(path))
  done <- character()
  for (k in names(db$users %||% list())) {
    if (!pg_valid_name(k)) next
    key <- pg_name_key(k)
    if (file.exists(pg_profile_file(dir, key))) next
    old <- db$users[[k]]$progress %||% list()
    p <- pg_new_profile(k)
    p$xp <- pg_num(old$xp)
    p$legacy <- list(source = "users.json", importedAt = pg_now())
    courses <- list()
    for (ck in names(old$courses %||% list())) {
      c0 <- old$courses[[ck]]
      cards <- lapply(c0$srs %||% list(), function(s) {
        box <- max(1, min(5, pg_num(s$box, 1)))
        list(due = s$due %||% format(Sys.Date()), ivl = PG_LEGACY_DAYS[box], ease = 2.5, reps = box - 1, lapses = 0, last = format(Sys.Date()))
      })
      if (length(cards)) names(cards) <- paste0("w:", names(c0$srs))
      lessons <- lapply(c0$units %||% list(), function(pct) list(best = pg_num(pct), stars = if (pg_num(pct) >= 80) 1 else 0, done = 1, last = p$createdAt))
      if (length(lessons)) names(lessons) <- paste0(names(c0$units), ":review")
      courses[[ck]] <- list(startedAt = p$createdAt, lessons = if (length(lessons)) lessons else pg_json_obj(),
                            cards = if (length(cards)) cards else pg_json_obj())
    }
    if (length(courses)) p$courses <- courses
    pg_profile_write(dir, p)
    pg_audit_write(dir, "migrated", NULL, key, NULL, list(from = basename(path)))
    done <- c(done, key)
  }
  invisible(done)
}
