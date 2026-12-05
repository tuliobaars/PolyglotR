# Standalone HTML export ------------------------------------------------------------

pg_replace_once <- function(text, marker, value) {
  pos <- regexpr(marker, text, fixed = TRUE)
  if (pos < 0) stop("Template marker not found: ", marker, call. = FALSE)
  paste0(substr(text, 1, pos - 1), value, substr(text, pos + attr(pos, "match.length"), nchar(text)))
}

#' Export the standalone, offline HTML app
#'
#' Writes one self-contained HTML file (front-end and curriculum) that works
#' offline in any modern browser: email it, put it on a USB stick or host it
#' anywhere. Learners' progress stays in that browser (and can be exported to a
#' file and imported on another device).
#' @param file Output HTML file.
#' @param curriculum_dir Folder with the built `curriculum.json` (default: the package's).
#' @param www,template Front-end assets and page template (defaults: the
#'   installed package's `app/www` and `standalone/template.html`).
#' @param pictures Embed the word photos of `curriculum_dir/pictures` (as
#'   `data:` URIs, so the page stays a single offline file). `FALSE` makes a
#'   smaller page whose exercises simply do without photos.
#' @return The output path, invisibly.
#' @examples
#' \dontrun{
#' pg_export_html("polyglotr.html")
#' }
#' @export
pg_export_html <- function(file = "polyglotr.html", curriculum_dir = pg_curriculum_dir(),
                           www = pg_asset("app", "www"), template = pg_asset("standalone", "template.html"),
                           pictures = TRUE) {
  pg_write_atomic(pg_html_page(curriculum_dir, www, template, pwa = FALSE, pictures = pictures), file)
  invisible(file)
}

# The standalone page as a string; pwa = TRUE links the web app manifest and icons (see pg_export_pwa()).
pg_html_page <- function(curriculum_dir, www, template, pwa = FALSE, pictures = TRUE) {
  css <- pg_read_file(file.path(www, "polyglotr.css"))
  js <- pg_read_file(file.path(www, "polyglotr.js"))
  js <- gsub("</script", "<\\/script", gsub("<!--", "<\\!--", js, fixed = TRUE), fixed = TRUE)   # cannot end the inline <script>
  content <- pg_read_file(file.path(curriculum_dir, "curriculum.json"))
  content <- gsub("<", "\\u003c", content, fixed = TRUE)      # safe inside <script> even if built elsewhere
  html <- pg_read_file(template)
  html <- pg_replace_once(html, "<!--PG:CSS-->", paste0("<style>\n", css, "\n</style>"))
  pics <- if (isTRUE(pictures)) pg_pictures_script(file.path(curriculum_dir, "pictures")) else ""
  html <- pg_replace_once(html, "<!--PG:CONTENT-->", paste0("<script type=\"application/json\" id=\"polyglotr-content\">", content, "</script>", pics))
  html <- pg_replace_once(html, "<!--PG:JS-->", paste0("<script>\n", js, "\n</script>"))
  pwa_tags <- if (pwa) paste(c("<link rel=\"manifest\" href=\"manifest.webmanifest\">",
                               "<link rel=\"apple-touch-icon\" href=\"icons/apple-touch-icon.png\">",
                               "<link rel=\"icon\" type=\"image/png\" sizes=\"32x32\" href=\"icons/favicon-32.png\">"), collapse = "\n") else ""
  if (grepl("<!--PG:PWA-->", html, fixed = TRUE)) html <- pg_replace_once(html, "<!--PG:PWA-->", pwa_tags)
  html
}

#' Export the installable web app (PWA)
#'
#' Writes a folder that any static web server (GitHub Pages, Netlify, a school
#' server, `python3 -m http.server`) can host: the standalone app as
#' `index.html`, a web app manifest, icons and a service worker. Opened once
#' over `https://` (or on `localhost`), it installs on phones, tablets and
#' computers ("Add to Home Screen" / "Install app") and then works fully
#' offline, like the single HTML file. Progress stays on the device, as with
#' [pg_export_html()].
#' @param dir Output folder (created if needed; existing files are replaced).
#' @inheritParams pg_export_html
#' @param pwa Folder with the manifest, service worker and icons (default: the
#'   installed package's `pwa`).
#' @return The output folder, invisibly.
#' @examples
#' \dontrun{
#' pg_export_pwa("polyglotr-app")
#' # then, to try it on this computer: python3 -m http.server -d polyglotr-app 8000
#' }
#' @export
pg_export_pwa <- function(dir = "polyglotr-app", curriculum_dir = pg_curriculum_dir(),
                          www = pg_asset("app", "www"), template = pg_asset("standalone", "template.html"),
                          pwa = pg_asset("pwa"), pictures = TRUE) {
  pg_ensure_dir(file.path(dir, "icons"))
  html <- pg_html_page(curriculum_dir, www, template, pwa = TRUE, pictures = pictures)
  version <- paste0(pg_pkg_version(), "-", substr(pg_hash(html), 1, 8))
  pg_write_atomic(html, file.path(dir, "index.html"))
  for (f in c("manifest.webmanifest", "sw.js"))
    pg_write_atomic(gsub("{{VERSION}}", version, pg_read_file(file.path(pwa, f)), fixed = TRUE), file.path(dir, f))
  icons <- list.files(file.path(pwa, "icons"), full.names = TRUE)
  ok <- file.copy(icons, file.path(dir, "icons", basename(icons)), overwrite = TRUE)
  if (!all(ok)) stop("Could not copy the app icons to ", dir, call. = FALSE)
  invisible(dir)
}
