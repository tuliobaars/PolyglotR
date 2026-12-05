# Full build of PolyglotR (run from the package root): Rscript data-raw/build.R
#   1. validate the curriculum (inst/extdata/content/*.tsv) and build curriculum.json + check_keys.tsv
#   2. assemble the front-end from srcjs/ into inst/app/www (served by Shiny)
#   3. write the standalone offline app inst/standalone/polyglotr.html
# Needs only base R. Pass --assets (or set PG_ASSETS_ONLY=1) to skip step 1 (front-end changes only).
args <- commandArgs(trailingOnly = TRUE)
for (f in sort(list.files("R", pattern = "\\.R$", full.names = TRUE))) sys.source(f, envir = environment())
if (!"--assets" %in% args && !nzchar(Sys.getenv("PG_ASSETS_ONLY"))) {
  r <- pg_build_curriculum("inst/extdata/content", "inst/extdata")
  cat("curriculum", r$version, "|", length(r$bundle$lexicon$id), "words |", length(r$bundle$sentences$id), "sentences |",
      length(r$bundle$topics), "topics |", length(r$bundle$exercises$id), "exercises |", length(r$bundle$idioms$id), "idioms |",
      nrow(r$keys), "check items |", r$pictures[["photos"]], "of", r$pictures[["words"]], "photos |", nrow(r$warnings), "warnings\n")
}
js <- sort(list.files("srcjs/js", pattern = "\\.js$", full.names = TRUE))
banner <- sprintf("/*! PolyglotR %s | built from srcjs/ by data-raw/build.R: do not edit */\n", pg_pkg_version())
pg_write_atomic(paste0(banner, paste(vapply(js, pg_read_file, ""), collapse = "\n")), "inst/app/www/polyglotr.js")
pg_write_atomic(paste0(banner, pg_read_file("srcjs/css/polyglotr.css")), "inst/app/www/polyglotr.css")
pg_export_html("inst/standalone/polyglotr.html", curriculum_dir = "inst/extdata", www = "inst/app/www", template = "inst/standalone/template.html")
cat("assets:", length(js), "js files ->", file.size("inst/app/www/polyglotr.js"), "bytes; standalone page", file.size("inst/standalone/polyglotr.html"), "bytes\n")
