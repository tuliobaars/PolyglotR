# Songs & films, and the natural voice: the Shiny server makes the web requests ----------
#
# In the Shiny app the browser asks the server to fetch lyrics (LRCLIB), line translations
# (MyMemory), films (Wikidata) and subtitles (OpenSubtitles), so there are no cross-origin
# limits and the API keys stay on the server (environment variables below). Only these
# hosts can be reached (no open proxy). The same goes for speech from a natural voice
# service (any OpenAI-compatible /v1/audio/speech endpoint, e.g. a Kokoro server).
#
#   POLYGLOTR_OPENSUBTITLES_KEY   OpenSubtitles API key (free account, opensubtitles.com)
#   POLYGLOTR_OPENSUBTITLES_USER, POLYGLOTR_OPENSUBTITLES_PASSWORD   optional: a login raises the download quota
#   POLYGLOTR_MYMEMORY_EMAIL      optional: MyMemory allows more translated text per day with an e-mail
#   POLYGLOTR_TTS_URL             e.g. http://localhost:8880/v1 (Kokoro-FastAPI, or dev/tts_server.py)
#   POLYGLOTR_TTS_KEY             optional bearer key of that service
#   POLYGLOTR_TTS_VOICES          optional: "en=af_heart,pt=pf_dora,..." (the service's voice names)
#   POLYGLOTR_TTS_MODEL           optional model name sent to the service (default "kokoro")

PG_MEDIA_HOSTS <- c("lrclib.net", "api.mymemory.translated.net", "www.wikidata.org", "api.opensubtitles.com", "noembed.com")
PG_MEDIA_HOST_SUFFIXES <- c(".opensubtitles.com", ".opensubtitles.org")     # download links of OpenSubtitles
PG_TTS_VOICES <- c(en = "af_heart", pt = "pf_dora", es = "ef_dora", fr = "ff_siwis", hi = "hf_alpha", zh = "zf_xiaoxiao")

pg_url_host <- function(url) tolower(sub("^https?://([^/:?#]+).*$", "\\1", url))

#' Is a URL one the media proxy may fetch?
#' @noRd
pg_media_allowed <- function(url) {
  if (!is.character(url) || length(url) != 1 || !grepl("^https://[^/]+/", url)) return(FALSE)
  h <- pg_url_host(url)
  h %in% PG_MEDIA_HOSTS || any(endsWith(h, PG_MEDIA_HOST_SUFFIXES))
}

#' One HTTP request (curl when installed; base R's url() for GET otherwise)
#' @param url,method,headers,body The request (`headers`: named character vector).
#' @param timeout Seconds.
#' @param raw Return the body as raw bytes (audio) instead of text.
#' @return `list(status, text)` (or `list(status, raw, type)`).
#' @noRd
pg_http <- function(url, method = "GET", headers = character(), body = NULL, timeout = 25, raw = FALSE) {
  if (requireNamespace("curl", quietly = TRUE)) {
    h <- curl::new_handle()
    curl::handle_setopt(h, timeout = timeout, followlocation = TRUE, customrequest = method)
    if (length(headers)) curl::handle_setheaders(h, .list = as.list(headers))
    if (!is.null(body) && nzchar(body)) curl::handle_setopt(h, postfields = body)
    r <- curl::curl_fetch_memory(url, handle = h)
    type <- sub(";.*$", "", curl::parse_headers_list(r$headers)[["content-type"]] %||% "")
    if (raw) return(list(status = r$status_code, raw = r$content, type = type))
    return(list(status = r$status_code, text = rawToChar(r$content)))
  }
  if (!identical(method, "GET")) stop("This request needs the curl package on the server: install.packages(\"curl\")", call. = FALSE)
  con <- url(url, open = "rb", method = "libcurl", headers = headers)
  on.exit(close(con))
  bytes <- readBin(con, "raw", 8e6)
  if (raw) return(list(status = 200L, raw = bytes, type = ""))
  txt <- rawToChar(bytes); Encoding(txt) <- "UTF-8"
  list(status = 200L, text = txt)
}

#' Fetch for Songs & films (message kind `fetch`)
#' @param msg `list(url, method, headers, body)` from the browser.
#' @param cfg Server configuration ([pg_config()]).
#' @param http The request function (replaced in the tests).
#' @return `list(status, text)`.
#' @noRd
pg_media_fetch <- function(msg, cfg, http = pg_http) {
  url <- as.character(msg$url %||% "")
  if (!pg_media_allowed(url)) stop("This address cannot be fetched by the server: ", pg_url_host(url), call. = FALSE)
  method <- toupper(as.character(msg$method %||% "GET"))
  if (!method %in% c("GET", "POST")) stop("Only GET and POST requests", call. = FALSE)
  hd <- unlist(msg$headers %||% list())
  hd <- hd[names(hd) %in% c("Accept", "Content-Type", "Api-Key", "Authorization", "X-User-Agent", "Lrclib-Client")]
  hd[["User-Agent"]] <- paste0("PolyglotR v", pg_pkg_version())
  host <- pg_url_host(url)
  if (identical(host, "api.opensubtitles.com")) {
    if (!nzchar(hd[["Api-Key"]] %||% "") && nzchar(cfg$opensubtitles_key %||% "")) hd[["Api-Key"]] <- cfg$opensubtitles_key
    if (grepl("/download$", url) && !nzchar(hd[["Authorization"]] %||% "")) {
      tok <- pg_opensubtitles_token(cfg, http)
      if (nzchar(tok)) hd[["Authorization"]] <- paste("Bearer", tok)
    }
  }
  if (identical(host, "api.mymemory.translated.net") && nzchar(cfg$mymemory_email %||% "") && !grepl("[?&]de=", url))
    url <- paste0(url, "&de=", utils::URLencode(cfg$mymemory_email, reserved = TRUE))
  r <- http(url, method = method, headers = hd, body = if (method == "POST") as.character(msg$body %||% "") else NULL)
  txt <- r$text %||% ""
  if (nchar(txt, type = "bytes") > 4e6) stop("The answer is too large", call. = FALSE)
  list(status = as.integer(r$status %||% 200L), text = txt)
}

# a login token of OpenSubtitles (when a user and password are configured), kept for 12 hours
pg_os_cache <- new.env(parent = emptyenv())
pg_opensubtitles_token <- function(cfg, http = pg_http) {
  if (!nzchar(cfg$opensubtitles_user %||% "") || !nzchar(cfg$opensubtitles_key %||% "")) return("")
  if (!is.null(pg_os_cache$token) && pg_os_cache$at > Sys.time() - 12 * 3600) return(pg_os_cache$token)
  r <- tryCatch(http("https://api.opensubtitles.com/api/v1/login", method = "POST",
                     headers = c("Api-Key" = cfg$opensubtitles_key, "Content-Type" = "application/json", Accept = "application/json",
                                 "User-Agent" = paste0("PolyglotR v", pg_pkg_version())),
                     body = pg_to_json(list(username = cfg$opensubtitles_user, password = cfg$opensubtitles_password %||% ""))),
                error = function(e) NULL)
  tok <- tryCatch(pg_from_json(r$text)$token %||% "", error = function(e) "")
  if (nzchar(tok)) { pg_os_cache$token <- tok; pg_os_cache$at <- Sys.time() }
  tok
}

#' Voices of the natural voice service, per language ("en=af_heart,pt=pf_dora")
#' @noRd
pg_tts_voices <- function(spec = "") {
  v <- PG_TTS_VOICES
  for (kv in strsplit(strsplit(spec %||% "", ",", fixed = TRUE)[[1]], "=", fixed = TRUE))
    if (length(kv) == 2) v[[trimws(kv[1])]] <- trimws(kv[2])
  v
}

# the last spoken texts, so that a word heard again is not synthesised again
pg_tts_cache <- new.env(parent = emptyenv())

#' Speech from the natural voice service (message kind `tts`)
#' @param msg `list(text, lang, speed)`.
#' @return `list(mime, b64)`: the audio, base64.
#' @noRd
pg_tts <- function(msg, cfg, http = pg_http) {
  if (!nzchar(cfg$tts_url %||% "")) stop("No natural voice service on this server (POLYGLOTR_TTS_URL)", call. = FALSE)
  text <- substr(as.character(msg$text %||% ""), 1, 600)
  lang <- as.character(msg$lang %||% "")
  voices <- pg_tts_voices(cfg$tts_voices)
  if (!nzchar(text) || !lang %in% names(voices)) stop("The natural voice has no ", lang, " voice", call. = FALSE)
  speed <- max(0.5, min(1.5, pg_num(msg$speed, 1)))
  key <- pg_hash(paste(lang, speed, text, sep = "\u0001"))
  if (!is.null(pg_tts_cache[[key]])) return(pg_tts_cache[[key]])
  body <- pg_to_json(list(model = cfg$tts_model %||% "kokoro", input = text, voice = voices[[lang]], response_format = "mp3",
                          speed = speed, lang_code = lang))
  hd <- c("Content-Type" = "application/json")
  if (nzchar(cfg$tts_key %||% "")) hd[["Authorization"]] <- paste("Bearer", cfg$tts_key)
  r <- http(paste0(sub("/+$", "", cfg$tts_url), "/audio/speech"), method = "POST", headers = hd, body = body, timeout = 40, raw = TRUE)
  if (as.integer(r$status %||% 500L) >= 400 || !length(r$raw)) stop("The natural voice service answered ", r$status, call. = FALSE)
  out <- list(mime = if (nzchar(r$type %||% "")) r$type else "audio/mpeg", b64 = pg_base64(r$raw))
  if (length(ls(pg_tts_cache)) > 400) rm(list = ls(pg_tts_cache), envir = pg_tts_cache)
  assign(key, out, envir = pg_tts_cache)
  out
}
