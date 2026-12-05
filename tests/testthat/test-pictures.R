# Word photos: pictures.tsv, the photo files, their credits, and how each app gets them
# (embedded in the standalone page and the PWA, served by the Shiny app).

pg_fake_jpeg <- function(path, n = 200) {             # enough for the R side (it never decodes images)
  writeBin(c(as.raw(c(0xff, 0xd8, 0xff, 0xe0)), as.raw(seq_len(n) %% 256), as.raw(c(0xff, 0xd9))), path)
  path
}
pg_pic_rows <- function() pg_df(id = c("water", "bread", "map"), query = c("glass of water", "loaf of bread", "paper map"),
  file = c("water.jpg", "bread.jpg", ""), title = c("Water glass", "Bread", ""), creator = c("Ana", "", ""),
  license = c("by", "cc0", ""), license_url = c("https://creativecommons.org/licenses/by/4.0/", "", ""),
  source_url = c("https://example.org/water", "", ""), provider = c("wikimedia", "openverse", ""))

test_that("base64 encoding matches RFC 4648 test vectors", {
  v <- c("", "f", "fo", "foo", "foob", "fooba", "foobar")
  expect_equal(unname(vapply(v, function(x) pg_base64(charToRaw(x)), "")), c("", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"))
  expect_equal(pg_base64(as.raw(c(0, 255, 16, 128))), "AP8QgA==")
  expect_equal(pg_base64(as.raw(0:255)), paste0("AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0+P0BBQkNERUZHSElKS0xNTk9Q",
    "UVJTVFVWV1hZWltcXV5fYGFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6e3x9fn+AgYKDhIWGh4iJiouMjY6PkJGSk5SVlpeYmZqbnJ2en6ChoqOkpaanqKmqq6ytrq+wsbKz",
    "tLW2t7i5uru8vb6/wMHCw8TFxsfIycrLzM3Oz9DR0tPU1dbX2Nna29zd3t/g4eLj5OXm5+jp6uvs7e7v8PHy8/T19vf4+fr7/P3+/w=="))
  expect_equal(pg_picture_mime(c("a.jpg", "b.JPEG", "c.png", "d.webp")), c("image/jpeg", "image/jpeg", "image/png", "image/webp"))
})

test_that("the build keeps the photos that exist, with their credits, and warns about missing files", {
  src <- pg_mini_content(function(t) { t$pictures <- pg_pic_rows(); t })
  out <- tempfile("pg-out-"); dir.create(file.path(out, "pictures"), recursive = TRUE)
  pg_fake_jpeg(file.path(out, "pictures", "water.jpg"))
  r <- pg_build_curriculum(src, out)
  expect_equal(unname(r$pictures), c(3, 1))
  p <- r$bundle$pictures
  expect_equal(unclass(p$id), "water"); expect_equal(unclass(p$creator), "Ana"); expect_equal(unclass(p$license), "by")
  expect_equal(unclass(p$source_url), "https://example.org/water")
  expect_match(paste(r$warnings$warning, collapse = "\n"), "bread: pictures/bread.jpg is missing")
  j <- jsonlite::fromJSON(pg_read_file(file.path(out, "curriculum.json")), simplifyVector = FALSE)
  expect_equal(j$pictures$file[[1]], "water.jpg")
  # the credits table for authors
  pp <- pg_pictures(src, file.path(out, "pictures"))
  expect_equal(pp$id, c("water", "bread", "map")); expect_equal(pp$present, c(TRUE, FALSE, FALSE))
  expect_false(".line" %in% names(pp))
  # non-commercial licences are accepted with a warning
  src2 <- pg_mini_content(function(t) { t$pictures <- pg_pic_rows(); t$pictures$license[1] <- "BY-NC"; t })
  r2 <- pg_build_curriculum(src2, out)
  expect_match(paste(r2$warnings$warning, collapse = "\n"), "water: licence by-nc allows non-commercial use only")
  # a curriculum without pictures.tsv has no photos
  r3 <- pg_build_curriculum(pg_mini_content(), tempfile("pg-out-"))
  expect_length(r3$bundle$pictures$id, 0); expect_equal(unname(r3$pictures), c(0, 0))
  expect_equal(nrow(pg_pictures(pg_mini_content(), tempfile())), 0)
})

test_that("the standalone page and the PWA embed the photos; the Shiny app serves them", {
  src <- pg_mini_content(function(t) { t$pictures <- pg_pic_rows(); t })
  out <- tempfile("pg-out-"); dir.create(file.path(out, "pictures"), recursive = TRUE)
  jpg <- pg_fake_jpeg(file.path(out, "pictures", "water.jpg"))
  pg_build_curriculum(src, out)
  f <- tempfile(fileext = ".html"); pg_export_html(f, curriculum_dir = out)
  html <- pg_read_file(f)
  expect_match(html, "<script type=\"application/json\" id=\"polyglotr-pictures\">", fixed = TRUE)
  expect_match(html, paste0("\"water.jpg\":\"data:image/jpeg;base64,", pg_base64(readBin(jpg, "raw", file.size(jpg))), "\""), fixed = TRUE)
  f2 <- tempfile(fileext = ".html"); pg_export_html(f2, curriculum_dir = out, pictures = FALSE)
  expect_false(grepl("id=\"polyglotr-pictures\"", pg_read_file(f2), fixed = TRUE))
  d <- file.path(tempfile("pg-pwa-"), "app"); pg_export_pwa(d, curriculum_dir = out)
  expect_match(pg_read_file(file.path(d, "index.html")), "id=\"polyglotr-pictures\"", fixed = TRUE)
  expect_equal(pg_pictures_script(tempfile()), "")
  # Shiny: the server announces where the photos are served
  cfg <- pg_config(curriculum_dir = out, data_dir = pg_test_dir())
  expect_equal(cfg$pictures_dir, normalizePath(file.path(out, "pictures")))
  hello <- pg_send(pg_new_state(), cfg, kind = "hello")
  expect_equal(hello$data$pictures, "polyglotr-pictures/")
  expect_equal(pg_send(pg_new_state(), pg_test_config(), kind = "hello")$data$pictures,
               if (length(pg_picture_files(file.path(pg_curriculum_dir(), "pictures")))) "polyglotr-pictures/" else "")
})
