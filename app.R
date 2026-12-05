# Deployment entry point for Posit Connect / Shiny Server / shinyapps.io, and for
# shiny::runApp() from this folder.
#
# Option A (deploy the source folder): the package is loaded from this folder.
# Option B (package installed on the server): replace the first line by library(PolyglotR).
#
# Configure with environment variables (Connect: Settings > Vars):
#   POLYGLOTR_DATA         persistent folder for profiles, skill checks and logs (default "user_data")
#   POLYGLOTR_ADMIN_CODE   unlocks the class dashboard and the archive download (off when empty)
#   POLYGLOTR_CURRICULUM   optional: folder with a curriculum built by pg_build_curriculum()
pkgload::load_all(".", export_all = FALSE, helpers = FALSE, attach_testthat = FALSE, quiet = TRUE)
PolyglotR::polyglotr_app()
