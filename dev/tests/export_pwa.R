# Export the installable web app with the package's own code (used by dev/tests/e2e_pwa.py):
#   node dev/tests/webr_run.mjs dev/tests/export_pwa.R R DESCRIPTION inst/extdata/curriculum.json inst/app/www inst/standalone/template.html inst/pwa --out=dev/tests/_pwa
for (f in sort(list.files("R", pattern = "\\.R$", full.names = TRUE))) sys.source(f, envir = environment())
d <- pg_export_pwa("dev/tests/_pwa", curriculum_dir = "inst/extdata", www = "inst/app/www", template = "inst/standalone/template.html", pwa = "inst/pwa")
cat("PWA exported:", paste(sort(list.files(d, recursive = TRUE)), collapse = " "), "\n")
