test_that("TSV reader: comments, blank lines, short rows, line numbers", {
  f <- tempfile(fileext = ".tsv")
  writeLines(c("\ufeffid\ten\tpt", "# a comment", "hello\thello\tol\u00e1", "", "bye\tbye"), f, useBytes = TRUE)
  d <- pg_read_tsv(f)
  expect_equal(names(d), c("id", "en", "pt", ".line"))
  expect_equal(d$id, c("hello", "bye"))
  expect_equal(d$pt, c("ol\u00e1", ""))
  expect_equal(d$.line, c(3L, 5L))
  writeLines(c("a\tb", "1\t2\t3"), f)
  expect_error(pg_read_tsv(f))
})

# one build of the shipped sources, shared by the tests below (takes a few seconds)
.built <- new.env()
built <- function() {
  if (is.null(.built$r)) { .built$dir <- pg_test_dir(); .built$r <- pg_build_curriculum(pg_content_dir(), .built$dir, pictures_dir = file.path(pg_curriculum_dir(), "pictures")) }
  .built$r
}

test_that("the shipped curriculum builds without errors or warnings, deterministically", {
  r <- built()
  expect_length(r$warnings$warning, 0)
  expect_true(all(file.exists(file.path(.built$dir, c("curriculum.json", "check_keys.tsv", "validation.csv")))))
  expect_match(r$version, "^[0-9.]+\\+[0-9a-f]{6}$")
  # the files shipped in inst/extdata are up to date with the sources
  shipped <- pg_read_tsv(file.path(pg_curriculum_dir(), "check_keys.tsv"))
  fresh <- pg_read_tsv(file.path(.built$dir, "check_keys.tsv"))
  expect_identical(fresh[, setdiff(names(fresh), ".line")], shipped[, setdiff(names(shipped), ".line")])
  # curriculum.json: the same content; its version label and build time may differ (the label carries the
  # package version, so a copy built before a version bump is still current if nothing else changed)
  strip <- function(x) sub('"built":"[^"]*"', "", sub('"version":"[^"]*"', "", x))
  shipped_json <- strip(pg_read_file(file.path(pg_curriculum_dir(), "curriculum.json")))
  fresh_json <- strip(pg_read_file(file.path(.built$dir, "curriculum.json")))
  expect_true(identical(shipped_json, fresh_json),
              label = "inst/extdata/curriculum.json is up to date with the sources (if not: source(\"data-raw/build.R\"))")
})

test_that("all ten languages are taught", {
  b <- built()$bundle
  ids <- function(x, k = "id") vapply(x, function(r) as.character(r[[k]]), "")
  en <- ids(Filter(function(l) isTRUE(l$enabled), b$languages))
  expect_setequal(en, c("en", "pt", "zh", "es", "fr", "de", "hi", "ar", "ru", "he"))
  expect_equal(length(b$languages), 10)
  expect_setequal(ids(b$skills), c("vocab", "grammar", "phonetics", "listening", "idioms", "writing", "speaking"))
  expect_true(length(b$units) >= 49)
  expect_setequal(unique(ids(b$units, "level")), c("A1", "A2", "B1", "B2"))
  # the 2.5 curriculum: about a thousand words and 678 sentences in ten languages, grammar, sounds, writing and idioms for each
  expect_true(length(b$lexicon$id) >= 1000); expect_true(length(b$sentences$id) >= 670)
  expect_true(length(b$exercises$id) >= 2500); expect_true(length(b$idioms$id) >= 300)
  path <- vapply(b$units, function(u) if (u$kind == "path") u$id else NA_character_, "")
  path <- path[!is.na(path)]
  expect_equal(length(path), 42)
  expect_true(all(vapply(path, function(u) sum(unlist(b$lexicon$unit) == u) >= 15 && sum(unlist(b$sentences$unit) == u) >= 10, TRUE)))
  gram <- vapply(b$topics, function(t) if (t$kind == "grammar") paste(t$lang, t$unit) else NA_character_, "")
  for (l in en) expect_true(all(paste(l, path) %in% gram), label = paste("a grammar topic in every unit,", l))
  expect_true(all(nzchar(vapply(b$units, function(u) u$icon, ""))))
  # every word and sentence exists in every taught language
  for (l in en) {
    expect_true(all(nzchar(b$lexicon[[l]])), label = paste("lexicon", l))
    expect_true(all(nzchar(b$sentences[[l]])), label = paste("sentences", l))
  }
  for (l in c("zh", "hi", "ar", "ru", "he")) expect_true(all(nzchar(b$lexicon[[paste0(l, "_roman")]])), label = paste("romanization", l))
})

test_that("grammar, phonetics and writing topics and idioms exist for every taught language", {
  b <- built()$bundle
  kinds <- vapply(b$topics, function(t) t$kind, "")
  langs <- vapply(b$topics, function(t) t$lang, "")
  for (l in unique(langs)) for (k in c("grammar", "phonetics", "writing"))
    expect_true(sum(kinds == k & langs == l) >= 3, label = paste(l, k))
  expect_equal(length(unique(langs)), 10)
  expect_true(all(table(unlist(b$idioms$lang)) >= 15))
  # every idiom's equivalents exist (symmetry is added by the front-end)
  ids <- unlist(b$idioms$id)
  expect_true(all(unlist(strsplit(unlist(b$idioms$equiv), "|", fixed = TRUE)) %in% ids))
})

test_that("check items: keys match items, every area has items at several levels", {
  r <- built()
  k <- r$keys
  expect_equal(anyDuplicated(k$id), 0L)
  expect_true(all(k$type %in% c("single", "order", "text")))
  expect_true(all(k$level %in% c("A1", "A2", "B1", "B2")))
  expect_true(all(as.numeric(k$a) > 0) && all(as.numeric(k$c) >= 0 & as.numeric(k$c) <= 0.5))
  expect_equal(length(unique(k$target)), 10)
  for (l in unique(k$target)) for (a in c("vocab", "grammar", "phonetics", "listening", "idioms", "writing")) {
    s <- k[k$target == l & k$area == a, ]
    expect_true(nrow(s) >= 12, label = paste(l, a, "items"))
    expect_true(length(unique(s$level)) >= 2, label = paste(l, a, "levels"))
  }
  # single-choice keys point at an existing option
  it <- r$bundle$check$items
  sg <- which(it$type == "single")
  nopt <- lengths(strsplit(it$options[sg], "|", fixed = TRUE))
  expect_true(all(as.integer(it$answer[sg]) < nopt))
})

test_that("curriculum.json stores the check items packed, and they unpack to the same items", {
  r <- built()
  txt <- pg_read_file(file.path(.built$dir, "curriculum.json"))
  expect_true(grepl('"check":{"packed":{"n":', txt, fixed = TRUE))
  it <- r$bundle$check$items
  p <- pg_pack_check(as.data.frame(lapply(it, unclass), stringsAsFactors = FALSE))
  cut <- function(s, w) if (!nzchar(s)) integer() else strtoi(substring(s, seq(1, nchar(s), w), seq(w, nchar(s), w)), 36L)
  un <- function(c) as.character(c$d)[cut(c$i, c$w) + 1]
  expect_equal(p$n, length(it$id))
  for (k in c("target", "area", "kind", "ref", "topic", "level", "type", "answer")) expect_identical(un(p$cols[[k]]), as.character(unclass(it[[k]])), label = k)
  expect_equal(as.numeric(un(p$cols$b)), as.numeric(it$b))
  tok <- as.character(p$tokens)
  opts <- vapply(as.character(p$options), function(s) paste(tok[cut(s, p$w) + 1], collapse = "|"), "")
  expect_identical(unname(opts), as.character(unclass(it$options)))
  kind <- un(p$cols$kind); target <- un(p$cols$target); ref <- un(p$cols$ref)
  expect_identical(ifelse(kind %in% PG_EX_KINDS, paste0("ex.", ref), paste(kind, target, ref, sep = ".")), as.character(unclass(it$id)))
  expect_true(nchar(txt, type = "bytes") < 6e6)        # ten languages in under 6 MB
})

test_that("the build stops on broken content and names the file and line", {
  src <- file.path(pg_test_dir(), "content")
  dir.create(src)
  file.copy(list.files(pg_content_dir(), full.names = TRUE), src)
  ex <- readLines(file.path(src, "exercises.tsv"), encoding = "UTF-8")
  i <- grep("\tgap\t", ex)[1]
  parts <- strsplit(ex[i], "\t", fixed = TRUE)[[1]]
  parts[3] <- "Z9"                                                   # unknown level
  ex[i] <- paste(parts, collapse = "\t")
  writeLines(ex, file.path(src, "exercises.tsv"), useBytes = TRUE)
  e <- tryCatch(pg_build_curriculum(src, tempfile()), error = function(e) conditionMessage(e))
  expect_match(e, "problem")
  expect_match(e, "exercises.tsv")
})

test_that("HSK 1-2 is fully taught, Chinese-only words are marked, ten interface languages are complete", {
  b <- built()$bundle
  h <- b$hsk
  expect_true(length(h$zh) >= 300)
  expect_setequal(unique(unlist(h$level)), c("1", "2"))
  expect_true(all(nzchar(unlist(h$word))))
  expect_true(all(unlist(h$word) %in% unlist(b$lexicon$id)))
  zh_only <- unlist(b$lexicon$id)[unlist(b$lexicon$langs) == "zh"]
  expect_true(all(c("ma_q", "le_particle", "ge") %in% zh_only))
  k <- built()$keys
  expect_false(any(k$target != "zh" & sub("^[a-z]+\\.[a-z]+\\.", "", k$id) %in% zh_only & k$kind %in% c("vm", "vr", "vt", "lw")))
  expect_equal(length(b$zh_pinyin) >= 4000, TRUE)
  ids <- vapply(b$languages, function(l) l$id, "")
  expect_setequal(ids, c("en", "zh", "pt", "hi", "es", "fr", "ar", "de", "ru", "he"))
  dirs <- vapply(b$languages, function(l) l$dir, "")
  expect_equal(sort(ids[dirs == "rtl"]), c("ar", "he"))
  n_en <- length(b$ui$en)
  for (l in ids) expect_equal(length(b$ui[[l]]), n_en, label = paste("interface strings in", l))
  for (l in ids) expect_true(all(nzchar(vapply(b$units, function(u) u$title[[l]] %||% "", ""))), label = paste("unit titles in", l))
})
