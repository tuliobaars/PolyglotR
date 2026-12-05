# Songs & films (the server fetches lyrics, translations, films and subtitles) and the natural voice.
# No test reaches the Internet: the request function is replaced by a recorder.

recorder <- function(reply = list(status = 200L, text = "{}")) {
  calls <- list()
  f <- function(url, method = "GET", headers = character(), body = NULL, timeout = 25, raw = FALSE) {
    calls[[length(calls) + 1]] <<- list(url = url, method = method, headers = headers, body = body, raw = raw)
    if (is.function(reply)) reply(url, method, headers, body) else reply
  }
  list(http = f, calls = function() calls)
}

test_that("only the allowed hosts can be fetched, over https", {
  ok <- c("https://lrclib.net/api/search?q=x", "https://api.mymemory.translated.net/get?q=hi&langpair=en|pt",
          "https://www.wikidata.org/w/api.php?action=wbsearchentities", "https://api.opensubtitles.com/api/v1/subtitles?imdb_id=1",
          "https://dl.opensubtitles.com/file/1.srt", "https://noembed.com/embed?url=x")
  for (u in ok) expect_true(pg_media_allowed(u), label = u)
  bad <- c("http://lrclib.net/api/search", "https://evil.example/lrclib.net/", "https://lrclib.net.evil.example/x",
           "file:///etc/passwd", "https://localhost/", "https://169.254.169.254/latest", "", NA_character_)
  for (u in bad) expect_false(pg_media_allowed(u), label = u)
  expect_false(pg_media_allowed(c("https://lrclib.net/", "https://lrclib.net/")))
})

test_that("the media proxy forwards allowed requests and adds the server's keys", {
  cfg <- list(opensubtitles_key = "OSKEY", mymemory_email = "me@example.org")
  r <- recorder(list(status = 200L, text = '[{"id":1}]'))
  out <- pg_media_fetch(list(url = "https://lrclib.net/api/search?q=hello", headers = list(Accept = "application/json", Cookie = "x=1")), cfg, r$http)
  expect_equal(out$status, 200L); expect_equal(out$text, '[{"id":1}]')
  h <- r$calls()[[1]]$headers
  expect_equal(h[["Accept"]], "application/json")
  expect_false("Cookie" %in% names(h))                                     # only a few headers pass
  expect_match(h[["User-Agent"]], "^PolyglotR v")
  # MyMemory: the e-mail raises the daily quota
  pg_media_fetch(list(url = "https://api.mymemory.translated.net/get?q=hi&langpair=en|pt"), cfg, r$http)
  expect_match(r$calls()[[2]]$url, "&de=me%40example.org$")
  # OpenSubtitles: the API key is added when the browser has none
  pg_media_fetch(list(url = "https://api.opensubtitles.com/api/v1/subtitles?imdb_id=133093"), cfg, r$http)
  expect_equal(r$calls()[[3]]$headers[["Api-Key"]], "OSKEY")
  # POST bodies are forwarded; other methods and hosts are refused
  pg_media_fetch(list(url = "https://api.opensubtitles.com/api/v1/download", method = "POST", body = '{"file_id":7}'), cfg, r$http)
  expect_equal(r$calls()[[4]]$method, "POST"); expect_equal(r$calls()[[4]]$body, '{"file_id":7}')
  expect_error(pg_media_fetch(list(url = "https://lrclib.net/api/get/1", method = "DELETE"), cfg, r$http), "GET and POST")
  expect_error(pg_media_fetch(list(url = "https://example.com/"), cfg, r$http), "cannot be fetched")
  expect_length(r$calls(), 4)
  big <- recorder(list(status = 200L, text = strrep("x", 4e6 + 1)))
  expect_error(pg_media_fetch(list(url = "https://lrclib.net/api/get/1"), cfg, big$http), "too large")
})

test_that("OpenSubtitles downloads log in once with the server's account", {
  rm(list = ls(pg_os_cache), envir = pg_os_cache)
  cfg <- list(opensubtitles_key = "OSKEY", opensubtitles_user = "ana", opensubtitles_password = "pw")
  r <- recorder(function(url, method, headers, body) {
    if (grepl("/login$", url)) list(status = 200L, text = '{"token":"TOK1"}') else list(status = 200L, text = '{"link":"https://dl.opensubtitles.com/f/1.srt"}')
  })
  pg_media_fetch(list(url = "https://api.opensubtitles.com/api/v1/download", method = "POST", body = '{"file_id":1}'), cfg, r$http)
  pg_media_fetch(list(url = "https://api.opensubtitles.com/api/v1/download", method = "POST", body = '{"file_id":2}'), cfg, r$http)
  urls <- vapply(r$calls(), function(x) x$url, "")
  expect_equal(sum(grepl("/login$", urls)), 1)                             # the token is kept
  login <- r$calls()[[1]]
  expect_match(login$body, '"username":"ana"'); expect_equal(login$headers[["Api-Key"]], "OSKEY")
  expect_equal(r$calls()[[2]]$headers[["Authorization"]], "Bearer TOK1")
  expect_equal(r$calls()[[3]]$headers[["Authorization"]], "Bearer TOK1")
  rm(list = ls(pg_os_cache), envir = pg_os_cache)
  expect_equal(pg_opensubtitles_token(list(opensubtitles_key = "OSKEY"), r$http), "")   # no account: no login
})

test_that("the natural voice calls the configured service once per text and caches it", {
  rm(list = ls(pg_tts_cache), envir = pg_tts_cache)
  expect_error(pg_tts(list(text = "Hello", lang = "en"), list(tts_url = "")), "No natural voice")
  cfg <- list(tts_url = "http://localhost:8880/v1/", tts_key = "K", tts_voices = "en=am_adam,de=xx_test", tts_model = "kokoro")
  r <- recorder(list(status = 200L, raw = as.raw(c(0x49, 0x44, 0x33, 1, 2, 3)), type = "audio/mpeg"))
  a <- pg_tts(list(text = "Hello there", lang = "en", speed = 3), cfg, r$http)
  expect_equal(a$mime, "audio/mpeg"); expect_equal(a$b64, pg_base64(as.raw(c(0x49, 0x44, 0x33, 1, 2, 3))))
  call <- r$calls()[[1]]
  expect_equal(call$url, "http://localhost:8880/v1/audio/speech")
  expect_true(call$raw); expect_equal(call$headers[["Authorization"]], "Bearer K")
  expect_match(call$body, '"voice":"am_adam"'); expect_match(call$body, '"speed":1.5')   # speed is clamped
  pg_tts(list(text = "Hello there", lang = "en", speed = 3), cfg, r$http)
  expect_length(r$calls(), 1)                                               # second time from the cache
  pg_tts(list(text = "Hallo", lang = "de"), cfg, r$http)
  expect_match(r$calls()[[2]]$body, '"voice":"xx_test"')
  expect_error(pg_tts(list(text = "Привет", lang = "ru"), cfg, r$http), "no ru voice")
  bad <- recorder(list(status = 503L, raw = raw(0)))
  expect_error(pg_tts(list(text = "Other", lang = "en"), cfg, bad$http), "answered 503")
  expect_equal(pg_tts_voices("pt=pm_alex")[["pt"]], "pm_alex")
  expect_equal(pg_tts_voices()[["fr"]], "ff_siwis")
})

test_that("the server announces the media proxy and natural voices, and needs a profile for them", {
  cfg <- pg_test_config()
  cfg$tts_url <- "http://localhost:8880/v1"; cfg$tts_voices <- ""
  st <- pg_new_state()
  h <- pg_handle(pg_to_json(list(kind = "hello", rid = "h")), st, cfg, token = "t")
  expect_true(h$data$features$mediaProxy)
  expect_true(all(c("en", "pt", "zh", "es", "fr", "hi") %in% h$data$features$tts))
  expect_false(h$data$features$opensubtitles)
  out <- pg_send(st, cfg, kind = "fetch", rid = "f", url = "https://lrclib.net/api/search?q=x")
  expect_false(out$ok)                                                      # no profile yet
  expect_false(pg_send(st, cfg, kind = "tts", rid = "t", text = "Hi", lang = "en")$ok)
})

test_that("learners' content corrections are listed for the content team", {
  cfg <- pg_test_config(); st <- pg_new_state()
  pg_send(st, cfg, kind = "enter", rid = "e", name = "Lia")
  p <- pg_profile_load(cfg$data_dir, "lia")
  p$updatedAt <- p$updatedAt + 1
  p$edits <- list(list(id = "e1", kind = "word", ref = "hello", field = "t.pt", old = "ol\u00e1", value = "oi", at = 1767225600000),
                  list(id = "e2", kind = "ui", ref = "nav.home", field = "pt", old = "In\u00edcio", value = "Casa", at = 1767225500000))
  pg_send(st, cfg, kind = "save", rid = "s", profileJson = pg_to_json(p))
  e <- pg_content_edits(cfg$data_dir)
  expect_equal(nrow(e), 2)
  expect_equal(e$kind, c("ui", "word"))                                     # oldest first
  expect_equal(e$new[e$kind == "word"], "oi"); expect_equal(e$old[e$kind == "word"], "ol\u00e1")
  expect_equal(e$learner, c("Lia", "Lia")); expect_true(inherits(e$time, "POSIXct"))
  expect_equal(nrow(pg_content_edits(pg_test_dir())), 0)
})
