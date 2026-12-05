# The curriculum build on a tiny curriculum: it builds, and every kind of mistake an author can make
# stops the build with a message naming the file and the problem (or, for soft issues, a warning).

test_that("a small curriculum with an objective and a mission builds", {
  src <- pg_mini_content(); out <- tempfile("pg-out-")
  r <- pg_build_curriculum(src, out, version = "test-1")
  expect_equal(r$version, "test-1")
  b <- r$bundle
  expect_equal(vapply(b$units, function(u) u$kind, ""), c("path", "path", "mission"))
  expect_equal(b$units[[3]]$objective, "travel")
  expect_length(b$objectives, 1)
  o <- b$objectives[[1]]
  expect_equal(unclass(o$units), c("m1", "u1", "u2"))
  expect_equal(o$skills$vocab, 3); expect_equal(o$target$listening, 4)
  expect_equal(unclass(o$practice), c("listening", "pictures"))
  expect_equal(b$languages[[3]]$scale, 1.2)
  expect_true(nrow(r$keys) > 40)
  expect_true(all(file.exists(file.path(out, c("curriculum.json", "check_keys.tsv", "validation.csv")))))
  j <- jsonlite::fromJSON(pg_read_file(file.path(out, "curriculum.json")), simplifyVector = FALSE)
  expect_equal(j$objectives[[1]]$title$pt, "Viagem")
})

test_that("curricula made before objectives existed still build", {
  src <- pg_mini_content(function(t) { t$objectives <- NULL; t$units$kind <- NULL; t$units$objective <- NULL; t$units$icon <- NULL; t$units <- t$units[1:2, ]
    t$lexicon <- t$lexicon[t$lexicon$unit != "m1", ]; t$sentences <- t$sentences[t$sentences$unit != "m1", ]; t })
  r <- pg_build_curriculum(src, tempfile("pg-out-"))
  expect_length(r$bundle$objectives, 0)
  expect_equal(r$bundle$units[[1]]$kind, "path")
  expect_match(r$version, "\\+[0-9a-f]{6}$")
})

test_that("every authoring mistake is reported with its file", {
  pic <- function(...) { p <- pg_df(id = "water", query = "glass of water", file = "", title = "", creator = "", license = "", license_url = "", source_url = "", provider = "")
    v <- list(...); for (k in names(v)) p[[k]] <- v[[k]]; p }
  cases <- list(
    list(function(t) { t$languages$enabled <- "no"; t }, "No enabled language"),
    list(function(t) { t$languages$bcp47 <- NULL; t }, "languages.tsv.*missing columns: bcp47"),
    list(function(t) { t$languages$name_pt <- NULL; t }, "missing column name_pt"),
    list(function(t) { t$skills$label_en[2] <- ""; t }, "empty label_en"),
    list(function(t) { t$units$level[2] <- "C9"; t }, "unknown level C9"),
    list(function(t) { t$units$kind[1] <- "bonus"; t }, "kind must be path or mission"),
    list(function(t) { t$units$objective[3] <- "space"; t }, "mission needs a known objective"),
    list(function(t) { t$units$id[2] <- "u1"; t }, "duplicate id 'u1'"),
    list(function(t) { t$objectives$units <- "m1|nowhere"; t }, "unknown unit 'nowhere'"),
    list(function(t) { t$objectives$units <- ""; t }, "no units"),
    list(function(t) { t$objectives$skills <- "magic=2"; t }, "unknown skill 'magic'"),
    list(function(t) { t$objectives$skills <- "vocab=7"; t }, "weights are numbers from 0 to 3"),
    list(function(t) { t$objectives$target <- "speaking=5"; t }, "not a skill measured by the check"),
    list(function(t) { t$objectives$target <- "vocab=12"; t }, "targets are scores from 0 to 10"),
    list(function(t) { t$objectives$practice <- "karaoke"; t }, "unknown practice mode 'karaoke'"),
    list(function(t) { t$objectives$color <- "blue"; t }, "colours are #RRGGBB"),
    list(function(t) { t$objectives$goal_pt <- ""; t }, "no goal_pt"),
    list(function(t) { t$objectives$id <- c("travel"); t$objectives <- rbind(t$objectives, t$objectives); t }, "objectives.tsv.*duplicate id 'travel'"),
    list(function(t) { t$units$icon[1] <- "Hand!"; t }, "u1: icon must be an icon name"),
    list(function(t) { t$pictures <- pic(id = "unicorn"); t }, "pictures.tsv.*unicorn: not a word of the lexicon"),
    list(function(t) { t$pictures <- rbind(pic(), pic()); t }, "pictures.tsv.*duplicate id 'water'"),
    list(function(t) { t$pictures <- pic(file = "../water.jpg", license = "cc0"); t }, "file must be a plain name"),
    list(function(t) { t$pictures <- pic(file = "water.gif", license = "cc0"); t }, "photos are .jpg, .png or .webp"),
    list(function(t) { t$pictures <- pic(file = "water.jpg", license = "by-nd"); t }, "licence 'by-nd' is not accepted"),
    list(function(t) { t$pictures <- pic(file = "water.jpg", license = "by", creator = "Ana"); t }, "a by photo needs its creator and source_url"),
    list(function(t) { t$lexicon$unit[1] <- "u9"; t }, "hello: unknown unit 'u9'"),
    list(function(t) { t$lexicon$level[1] <- "Z1"; t }, "hello: unknown level"),
    list(function(t) { t$lexicon$pos[1] <- "verbish"; t }, "unknown part of speech 'verbish'"),
    list(function(t) { t$lexicon$pt[2] <- ""; t }, "thanks: no pt text"),
    list(function(t) { t$lexicon$pt_gender[3] <- "x"; t }, "pt_gender must be m, f, n, mp, fp or np"),
    list(function(t) { t$lexicon$en <- NULL; t }, "lexicon.tsv.*missing columns: en"),
    list(function(t) { t$languages$roman[2] <- "ipa"; t }, "missing column pt_roman"),
    list(function(t) { t$sentences$unit[3] <- "u9"; t }, "s3: unknown unit 'u9'"),
    list(function(t) { t$sentences$en[3] <- ""; t }, "s3: no en text"),
    list(function(t) { t$sentences$turn[2] <- "3"; t }, "dialogue d1: turns must be 1, 2, 3"),
    list(function(t) { t$topics$lang[1] <- "xx"; t }, "g-pt: unknown language"),
    list(function(t) { t$topics$kind[1] <- "poetry"; t }, "kind must be grammar, phonetics or writing"),
    list(function(t) { t$topics$unit[1] <- "u9"; t }, "g-pt: unknown unit"),
    list(function(t) { t$guide$topic[1] <- "nope"; t }, "unknown topic 'nope'"),
    list(function(t) { t$guide$part[3] <- "rule9"; t }, "unknown part 'rule9'"),
    list(function(t) { t$guide <- t$guide[-2, ]; t }, "g-pt: no note"),
    list(function(t) { t$guide$en[3] <- ""; t }, "g-pt rule1: no en text"),
    list(function(t) { t$exercises$topic[1] <- "nope"; t }, "g-pt-1: unknown topic 'nope'"),
    list(function(t) { t$exercises$type[1] <- "essay"; t }, "unknown type 'essay'"),
    list(function(t) { t$exercises$level[1] <- "Q"; t }, "g-pt-1: unknown level"),
    list(function(t) { t$exercises$stem[2] <- "riddle"; t }, "unknown stem 'riddle'"),
    list(function(t) { t$exercises$options[1] <- "sou"; t }, "needs at least 2 options"),
    list(function(t) { t$exercises$options[1] <- "sou|sou"; t }, "duplicate options"),
    list(function(t) { t$exercises$prompt[1] <- "Eu sou estudante."; t }, "a gap needs ___"),
    list(function(t) { t$exercises$options[3] <- ""; t }, "text needs ___ and at least one accepted answer"),
    list(function(t) { t$exercises$prompt[4] <- "Eu sou"; t }, "order needs 3 words or more"),
    list(function(t) { t$exercises$type[2] <- "tone"; t$exercises$audio[2] <- "ma"; t }, "tone options are T0 to T4"),
    list(function(t) { t$exercises$type[2] <- "listen"; t }, "needs audio"),
    list(function(t) { t$exercises$q_en[2] <- ""; t }, "g-pt-2: no question in en"),
    list(function(t) { t$exercises$extra[6] <- ""; t }, "prompts need extra = min=<words>"),
    list(function(t) { t$exercises$q_en[6] <- ""; t }, "no task in en"),
    list(function(t) { t$exercises$rule[1] <- "4"; t }, "rule must be 1, 2 or 3"),
    list(function(t) { t$exercises$options[2] <- "@nothing|b|c"; t }, "option @nothing is not in the lexicon"),
    list(function(t) { t$exercises$extra[6] <- "min=5;unit=u9"; t }, "unknown unit u9"),
    list(function(t) { t$idioms$lang[1] <- "xx"; t }, "i-pt: unknown language"),
    list(function(t) { t$idioms$unit[1] <- "u9"; t }, "i-pt: unknown unit"),
    list(function(t) { t$idioms$blank[1] <- "fogo"; t }, "the blank must be part of the idiom"),
    list(function(t) { t$idioms$meaning_en[1] <- ""; t }, "i-pt: no en meaning"),
    list(function(t) { t$idioms$equiv[1] <- "i-xx"; t }, "unknown equivalent i-xx"),
    list(function(t) { t$descriptors <- t$descriptors[-1, ]; t }, "vocab: needs bands 1 to 5"),
    list(function(t) { t$descriptors$pt[2] <- ""; t }, "vocab band 2: no pt text"),
    list(function(t) { t$ui <- rbind(t$ui, t$ui[1, ]); t }, "duplicate key 'app.name'"),
    list(function(t) { t$ui$pt <- NULL; t }, "ui.tsv.*missing column pt")
  )
  for (cs in cases) {
    msg <- pg_build_error(cs[[1]])
    expect_match(msg, cs[[2]], label = cs[[2]])
  }
})

test_that("soft issues are warnings, listed in validation.csv", {
  src <- pg_mini_content(function(t) {
    t$exercises$tr_en[1] <- ""                                  # a gap without translation
    t$idioms$literal_en[1] <- ""                                # an idiom without literal translation
    t$pictures <- pg_df(id = c("water", "bread"), query = c("glass of water", "bread"), file = c("water.jpg", ""), title = "", creator = "",
      license = c("cc0", ""), license_url = "", source_url = "", provider = "")    # a photo whose file is missing
    t$lexicon$en[4] <- "water"                                  # two words that read the same in a unit
    t$ui$pt[2] <- ""                                            # an untranslated interface string
    t$lexicon <- t$lexicon[!(t$lexicon$id %in% c("map", "bus")), ]      # a mission with few words
    t$sentences <- t$sentences[t$sentences$id != "s8", ]                # ... and few sentences
    t })
  out <- tempfile("pg-out-")
  r <- pg_build_curriculum(src, out)
  w <- paste(r$warnings$warning, collapse = "\n")
  for (x in c("no en translation", "no en literal translation", "pictures/water.jpg is missing", "two words read 'water'", "no pt text \\(English is shown\\)", "mission m1 has fewer than 4 words",
            "mission m1 has fewer than 4 sentences", "dialogue d1 has no title"))
    expect_match(w, x, label = x)
  v <- utils::read.csv(file.path(out, "validation.csv"), stringsAsFactors = FALSE)
  expect_equal(nrow(v), nrow(r$warnings))
})

test_that("the TSV reader reports missing and empty files", {
  expect_error(pg_read_tsv(tempfile()), "Missing file")
  f <- tempfile(fileext = ".tsv"); writeLines(c("# only a comment", ""), f)
  expect_error(pg_read_tsv(f), "Empty file")
  writeLines("id\ten", f)
  expect_equal(nrow(pg_read_tsv(f)), 0)
})

test_that("key=value lists and multilingual fields", {
  expect_equal(pg_kv("a=1|b=2.5"), c(a = 1, b = 2.5))
  expect_length(pg_kv(""), 0)
  expect_true(is.na(pg_kv("a")[["a"]]))
  expect_equal(pg_ml(list(t_en = "x", t_pt = ""), "t", c("en", "pt")), list(en = "x"))
  expect_length(pg_ml(list(t_en = ""), "t", "en"), 0)
  expect_equal(pg_det_order("a", 1), "a")
  expect_equal(sort(pg_det_order(letters[1:5], "seed")), letters[1:5])
  expect_identical(pg_det_order(letters[1:5], "seed"), pg_det_order(letters[1:5], "seed"))
})

test_that("course-specific words, HSK lists and interface languages are validated", {
  expect_match(pg_build_error(function(t) { t$lexicon$langs <- ""; t$lexicon$langs[3] <- "xx"; t }), "water: unknown language in langs: xx")
  expect_equal(pg_build_error(function(t) { t$lexicon$langs <- ""; t$lexicon$langs[3] <- "pt"; t$lexicon$pos[4] <- "measure"; t }), "")
  # a translated interface string must keep the English {placeholders}
  expect_match(pg_build_error(function(t) { t$ui <- pg_df(key = "x.n", en = "{n} words", pt = "palavras"); t }), "x.n \\(pt\\): placeholders")
  src <- pg_mini_content(function(t) {
    t$ui <- pg_df(key = c("a.b", "c.d"), en = c("One {n}", "Two"), pt = c("Um {n}", "Dois"), zh = c("\u4e00 {n}", ""))
    t$hsk <- pg_df(zh = c("\u6c34", "\u8c22\u8c22"), pinyin = c("shu\u01d0", "xi\u00e8xie"), level = c("1", "1"))
    t$lexicon$zh <- ""; t$lexicon$zh[3] <- "\u6c34"
    t
  })
  r <- pg_build_curriculum(src, tempfile("pg-out-"))
  w <- r$warnings$warning
  expect_true(any(grepl("interface language zh: 1 strings not translated", w)))
  expect_true(any(grepl("HSK 1 word \u8c22\u8c22 .* is not in the lexicon", w)))
  expect_equal(as.character(r$bundle$hsk$word), c("water", ""))
  expect_true(all(c("en", "pt", "zh") %in% names(r$bundle$ui)))
})

test_that("words taught only in some courses stay out of the other courses' check items", {
  src <- pg_mini_content(function(t) { t$lexicon$langs <- ""; t$lexicon$langs[3] <- "pt"; t })
  r <- pg_build_curriculum(src, tempfile("pg-out-"))
  ids <- r$keys$id
  expect_true(any(ids == "vm.pt.water"))
  expect_false(any(grepl("^v[mrt]\\.en\\.water$|^lw\\.en\\.water$", ids)))
  # and never as a distractor of another word in English
  it <- r$bundle$check$items
  en_vm <- it$options[it$target == "en" & it$kind == "vm"]
  expect_false(any(grepl("(^|\\|)water(\\||$)", en_vm)))
})
