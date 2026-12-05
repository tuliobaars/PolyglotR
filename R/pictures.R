# Word photos -----------------------------------------------------------------------------
#
# Picture exercises, flashcards and the vocabulary list use real photos (no emoji). The list of
# photographable words and the credit of each photo live in content/pictures.tsv; the image files
# (JPEG, about 480 x 360) live in the curriculum folder's pictures/ subfolder. The photos come from
# openly licensed collections (Openverse, Wikimedia Commons, Pexels, Pixabay): see
# data-raw/fetch_pictures.py, which searches, downloads, crops and credits them.

# Licences a photo may have. NC (non-commercial) photos are allowed with a warning (the package
# itself may be used commercially); ND (no derivatives) photos are refused: they are cropped.
PG_PIC_LICENSES <- c("cc0", "pdm", "by", "by-sa", "pexels", "pixabay", "unsplash", "own")
PG_PIC_LICENSES_NC <- c("by-nc", "by-nc-sa")
PG_PIC_NEED_CREDIT <- c("by", "by-sa", "by-nc", "by-nc-sa")
PG_PIC_COLS <- c("id", "query", "file", "title", "creator", "license", "license_url", "source_url", "provider")

pg_picture_files <- function(dir) {
  if (!nzchar(dir %||% "") || !dir.exists(dir)) return(character())
  list.files(dir, pattern = "\\.(jpe?g|png|webp)$", ignore.case = TRUE)
}

pg_picture_mime <- function(file) {
  ext <- tolower(sub(".*\\.", "", file))
  unname(c(jpg = "image/jpeg", jpeg = "image/jpeg", png = "image/png", webp = "image/webp")[ext])
}

#' Base64 encoding of a raw vector (base R only, used to embed photos in the standalone page)
#' @noRd
pg_base64 <- function(x) {
  n <- length(x)
  if (!n) return("")
  chars <- strsplit("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", "")[[1]]
  pad <- (3 - n %% 3) %% 3
  m <- matrix(as.integer(c(x, as.raw(rep(0L, pad)))), nrow = 3)
  b <- m[1, ] * 65536 + m[2, ] * 256 + m[3, ]
  out <- chars[rbind(b %/% 262144, (b %/% 4096) %% 64, (b %/% 64) %% 64, b %% 64) + 1]
  if (pad) out[(length(out) - pad + 1):length(out)] <- "="
  paste(out, collapse = "")
}

#' Read and check pictures.tsv (optional file). Returns the table with a `present` column.
#' @noRd
pg_read_pictures <- function(content_dir, pictures_dir, lexicon = NULL, V = NULL) {
  path <- file.path(content_dir, "pictures.tsv")
  empty <- as.data.frame(stats::setNames(lapply(PG_PIC_COLS, function(x) character()), PG_PIC_COLS), stringsAsFactors = FALSE)
  if (!file.exists(path)) return(cbind(empty, present = logical(), .line = integer()))
  P <- pg_read_tsv(path)
  for (col in setdiff(PG_PIC_COLS, names(P))) P[[col]] <- rep("", nrow(P))
  P$license <- tolower(P$license)
  have <- pg_picture_files(pictures_dir)
  P$present <- nzchar(P$file) & P$file %in% have
  if (!is.null(V)) {
    f <- "pictures.tsv"
    d <- P$id[duplicated(P$id)]
    for (x in unique(d)) V$err(f, P$.line[P$id == x][2], paste0("duplicate id '", x, "'"))
    if (!is.null(lexicon)) for (i in which(!P$id %in% lexicon$id)) V$err(f, P$.line[i], paste0(P$id[i], ": not a word of the lexicon"))
    for (i in which(nzchar(P$file))) {
      r <- P[i, ]
      if (grepl("[/\\\\]", r$file)) { V$err(f, r$.line, paste0(r$id, ": file must be a plain name inside pictures/")); next }
      if (is.na(pg_picture_mime(r$file))) V$err(f, r$.line, paste0(r$id, ": photos are .jpg, .png or .webp files"))
      if (!r$present) V$warn(f, r$.line, paste0(r$id, ": pictures/", r$file, " is missing (run data-raw/fetch_pictures.py or clear the file column)"))
      if (r$license %in% PG_PIC_LICENSES_NC) V$warn(f, r$.line, paste0(r$id, ": licence ", r$license, " allows non-commercial use only"))
      else if (!r$license %in% PG_PIC_LICENSES) V$err(f, r$.line, paste0(r$id, ": licence '", r$license, "' is not accepted (", paste(c(PG_PIC_LICENSES, PG_PIC_LICENSES_NC), collapse = ", "), "; no-derivatives licences cannot be cropped)"))
      if (r$license %in% PG_PIC_NEED_CREDIT && (!nzchar(r$creator) || !nzchar(r$source_url))) V$err(f, r$.line, paste0(r$id, ": a ", r$license, " photo needs its creator and source_url (attribution)"))
    }
  }
  P
}

#' Word photos and their credits
#'
#' Lists the words that can have a photo (`content/pictures.tsv`), the photo
#' file when there is one, and its credit (title, creator, licence and source).
#' Photos make the picture exercises, flashcards and vocabulary lists; words
#' without a photo are simply taught without one. Fetch photos from openly
#' licensed collections with `data-raw/fetch_pictures.py` (see the README),
#' then rebuild the curriculum.
#' @param content_dir Folder with the TSV sources (default: the package's).
#' @param pictures_dir Folder with the image files (default: `pictures/` next
#'   to the content folder, where the built curriculum lives).
#' @return A data frame: `id` (word), `query` (what the fetch script searches
#'   for), `file`, `title`, `creator`, `license`, `license_url`, `source_url`,
#'   `provider` and `present` (`TRUE` when the image file exists).
#' @examples
#' \dontrun{
#' p <- pg_pictures()
#' table(p$present)
#' p[p$present, c("id", "creator", "license", "source_url")]
#' }
#' @export
pg_pictures <- function(content_dir = pg_content_dir(), pictures_dir = file.path(dirname(content_dir), "pictures")) {
  P <- pg_read_pictures(content_dir, pictures_dir)
  P$.line <- NULL
  rownames(P) <- NULL
  P
}

# <script> with every photo of `dir` as a data: URI, keyed by file name (standalone page and PWA).
pg_pictures_script <- function(dir) {
  files <- pg_picture_files(dir)
  if (!length(files)) return("")
  uris <- vapply(files, function(f) {
    p <- file.path(dir, f)
    paste0("data:", pg_picture_mime(f), ";base64,", pg_base64(readBin(p, "raw", file.size(p))))
  }, "")
  paste0("<script type=\"application/json\" id=\"polyglotr-pictures\">",
         pg_to_json(stats::setNames(as.list(unname(uris)), files)), "</script>")
}
