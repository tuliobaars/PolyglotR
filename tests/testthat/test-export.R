test_that("the standalone page embeds the front-end and the curriculum safely", {
  f <- tempfile(fileext = ".html")
  pg_export_html(f)
  html <- pg_read_file(f)
  expect_match(html, "<script type=\"application/json\" id=\"polyglotr-content\">", fixed = TRUE)
  expect_false(grepl("<!--PG:", html, fixed = TRUE))
  tag <- "id=\"polyglotr-content\">"
  rest <- substring(html, regexpr(tag, html, fixed = TRUE) + nchar(tag))
  body <- substr(rest, 1, regexpr("</script>", rest, fixed = TRUE) - 1)
  expect_true(nchar(body) > 5e5)
  expect_false(grepl("<", body, fixed = TRUE))                        # nothing can close the script early
  expect_true(nchar(html) > 1e6)
  photos <- length(pg_picture_files(file.path(pg_curriculum_dir(), "pictures")))   # word photos are one more script
  expect_equal(length(gregexpr("</script>", html, fixed = TRUE)[[1]]), 2L + (photos > 0))
})

test_that("the installable web app: index, manifest, service worker and icons", {
  d <- file.path(tempfile("pg-pwa-"), "app")
  pg_export_pwa(d)
  expect_setequal(list.files(d, recursive = TRUE),
                  c("index.html", "manifest.webmanifest", "sw.js", paste0("icons/", c("apple-touch-icon.png", "favicon-32.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon.svg"))))
  html <- pg_read_file(file.path(d, "index.html"))
  expect_match(html, "<link rel=\"manifest\" href=\"manifest.webmanifest\">", fixed = TRUE)
  expect_match(html, "apple-touch-icon", fixed = TRUE)
  expect_false(grepl("<!--PG:", html, fixed = TRUE))
  m <- pg_from_json(pg_read_file(file.path(d, "manifest.webmanifest")))
  expect_equal(m$display, "standalone"); expect_equal(m$start_url, "./index.html")
  expect_match(m$version, "^[0-9.]+-[0-9a-f]{8}$")
  sw <- pg_read_file(file.path(d, "sw.js"))
  expect_match(sw, paste0("polyglotr-", m$version), fixed = TRUE)
  expect_false(grepl("{{VERSION}}", sw, fixed = TRUE))
  png <- readBin(file.path(d, "icons", "icon-512.png"), "raw", 24)
  expect_equal(png[2:4], charToRaw("PNG"))
  # the single-file page stays without manifest (it is opened from disk)
  f <- tempfile(fileext = ".html"); pg_export_html(f)
  expect_false(grepl("<link rel=\"manifest\"", pg_read_file(f), fixed = TRUE))
})
