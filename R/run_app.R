# Entry points -----------------------------------------------------------------------

pg_asset <- function(...) {
  p <- system.file(..., package = "PolyglotR")
  if (!nzchar(p)) stop("PolyglotR asset not found: ", file.path(...), call. = FALSE)
  p
}

#' Build the PolyglotR Shiny app object
#'
#' Use this in an `app.R` file for deployment (Posit Connect, Shiny Server,
#' shinyapps.io): `PolyglotR::polyglotr_app()`.
#' @inheritParams pg_config
#' @param ... Passed to [shiny::shinyApp()] (e.g. `options`).
#' @return A `shiny.appobj`.
#' @export
polyglotr_app <- function(curriculum_dir = pg_env("POLYGLOTR_CURRICULUM", pg_curriculum_dir()),
                          data_dir = pg_default_data(),
                          admin_code = pg_env("POLYGLOTR_ADMIN_CODE", ""), ...) {
  cfg <- pg_config(curriculum_dir = curriculum_dir, data_dir = data_dir, admin_code = admin_code)
  shiny::addResourcePath("polyglotr-assets", pg_asset("app", "www"))
  shiny::addResourcePath("polyglotr-pwa", pg_asset("pwa"))
  if (nzchar(cfg$pictures_dir)) shiny::addResourcePath("polyglotr-pictures", cfg$pictures_dir)   # word photos (see pg_pictures())
  shiny::shinyApp(ui = app_ui, server = app_server(cfg), ...)
}

#' Run PolyglotR locally
#'
#' @inheritParams polyglotr_app
#' @param ... Passed to [shiny::runApp()] (e.g. `port`, `launch.browser`).
#' @return Called for its side effect (runs the app).
#' @examples
#' \dontrun{
#' run_app(data_dir = "~/polyglotr-data", admin_code = "change-me")
#' }
#' @export
run_app <- function(curriculum_dir = pg_env("POLYGLOTR_CURRICULUM", pg_curriculum_dir()),
                    data_dir = pg_default_data(),
                    admin_code = pg_env("POLYGLOTR_ADMIN_CODE", ""), ...) {
  shiny::runApp(polyglotr_app(curriculum_dir, data_dir, admin_code), ...)
}
