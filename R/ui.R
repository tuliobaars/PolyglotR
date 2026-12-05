# Shiny UI -------------------------------------------------------------------------

#' The PolyglotR Shiny UI
#'
#' A single mount point for the shared front-end (`inst/app/www`), plus a
#' hidden download link used by administrators to fetch the data archive. The
#' page links a web app manifest and icons, so phones can add it to the home
#' screen (the offline, installable version is [pg_export_pwa()]).
#' @param request Shiny request (unused; allows bookmarking-style UI functions).
#' @return A Shiny UI definition.
#' @export
app_ui <- function(request = NULL) {
  shiny::tagList(
    shiny::tags$head(
      shiny::tags$meta(name = "viewport", content = "width=device-width, initial-scale=1, viewport-fit=cover"),
      shiny::tags$meta(name = "color-scheme", content = "light dark"),
      shiny::tags$meta(name = "theme-color", content = "#4f46e5"),
      shiny::tags$meta(name = "mobile-web-app-capable", content = "yes"),
      shiny::tags$meta(name = "apple-mobile-web-app-capable", content = "yes"),
      shiny::tags$meta(name = "apple-mobile-web-app-title", content = "PolyglotR"),
      shiny::tags$link(rel = "manifest", href = "polyglotr-pwa/manifest-shiny.webmanifest"),
      shiny::tags$link(rel = "apple-touch-icon", href = "polyglotr-pwa/icons/apple-touch-icon.png"),
      shiny::tags$link(rel = "icon", type = "image/png", sizes = "32x32", href = "polyglotr-pwa/icons/favicon-32.png"),
      shiny::tags$title("PolyglotR \u00b7 Languages, learned."),
      shiny::tags$link(rel = "stylesheet", href = "polyglotr-assets/polyglotr.css")
    ),
    shiny::div(id = "polyglotr", `data-mode` = "shiny"),
    shiny::div(class = "pg-hidden-downloads", style = "display:none",
               shiny::downloadLink("pg_archive", "Download archive")),
    shiny::tags$script(src = "polyglotr-assets/polyglotr.js")
  )
}
