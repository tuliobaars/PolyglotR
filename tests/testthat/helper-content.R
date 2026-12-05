# A tiny but complete curriculum (English and Portuguese taught, Chinese on the roadmap), written
# to a folder: fast to build, easy to break on purpose in the validation tests.
pg_wtsv <- function(df, path) {
  lines <- c(paste(names(df), collapse = "\t"), do.call(paste, c(unname(as.list(df)), sep = "\t")))
  writeLines(enc2utf8(lines), path, useBytes = TRUE)
}
pg_df <- function(...) data.frame(..., stringsAsFactors = FALSE, check.names = FALSE)

pg_mini_tables <- function() {
  skills <- c("vocab", "grammar", "phonetics", "listening", "idioms", "writing", "speaking")
  list(
    languages = pg_df(id = c("en", "pt", "zh"), name_en = c("English", "Portuguese", "Chinese"), name_pt = c("Ingl\u00eas", "Portugu\u00eas", "Chin\u00eas"),
      endonym = c("English", "Portugu\u00eas", "\u4e2d\u6587"), bcp47 = c("en-US", "pt-BR", "zh-CN"), dir = "ltr", script = c("Latn", "Latn", "Hans"),
      roman = c("", "", "pinyin"), enabled = c("yes", "yes", "no"), order = 1:3, color = "#2563EB", color2 = "#7C3AED", tile = c("EN", "PT", "ZH"), scale = c("1", "1", "1.2")),
    skills = pg_df(id = skills, order = seq_along(skills), icon = "book", color = "#2563EB", color2 = "#7C3AED",
      check = c(rep("yes", 6), "no"), label_en = skills, label_pt = skills, short_en = skills, short_pt = skills, tagline_en = "t", tagline_pt = "t"),
    units = pg_df(id = c("u1", "u2", "m1"), order = c(1, 2, 101), level = c("A1", "A2", "A1"), icon = c("hand", "hash", "compass"), color = "#2563EB", color2 = "#7C3AED",
      title_en = c("One", "Two", "Trip"), title_pt = c("Um", "Dois", "Viagem"), kind = c("path", "path", "mission"), objective = c("", "", "travel")),
    objectives = pg_df(id = "travel", order = 1, icon = "compass", color = "#0EA5E9", color2 = "#14B8A6", units = "m1|u1|u2",
      skills = "vocab=3|listening=2", target = "vocab=5|listening=4", practice = "listening|pictures",
      title_en = "Travel", title_pt = "Viagem", tagline_en = "Go", tagline_pt = "Vai", goal_en = "I can travel.", goal_pt = "Consigo viajar."),
    lexicon = pg_df(id = c("hello", "thanks", "water", "bread", "one", "two", "money", "shop", "ticket", "hotel", "map", "bus"),
      unit = c(rep("u1", 6), "u2", "u2", rep("m1", 4)), level = c(rep("A1", 6), "A2", "A2", rep("A1", 4)),
      pos = c("phrase", "phrase", "noun", "noun", "num", "num", "noun", "noun", "noun", "noun", "noun", "noun"),
      en = c("hello", "thanks", "water", "bread", "one", "two", "money", "shop", "ticket", "hotel", "map", "bus"), en_alt = "",
      pt = c("ol\u00e1", "obrigado", "\u00e1gua", "p\u00e3o", "um", "dois", "dinheiro", "loja", "passagem", "hotel", "mapa", "\u00f4nibus"),
      pt_alt = c("oi", "obrigada", "", "", "", "", "", "", "bilhete", "", "", ""), pt_gender = c("", "", "f", "m", "", "", "m", "f", "f", "m", "m", "m")),
    sentences = pg_df(id = paste0("s", 1:8), unit = c("u1", "u1", "u1", "u2", rep("m1", 4)), level = c("A1", "A1", "A1", "A2", rep("A1", 4)),
      dialogue = c("d1", "d1", "", "", "", "", "", ""), turn = c("1", "2", "", "", "", "", "", ""),
      en = c("Hello! How are you?", "I am fine, thanks.", "The water is cold.", "The shop is open.", "Where is the bus?", "One ticket, please.", "I have a map.", "The hotel is near."),
      en_alt = "", pt = c("Ol\u00e1! Tudo bem?", "Estou bem, obrigado.", "A \u00e1gua est\u00e1 fria.", "A loja est\u00e1 aberta.", "Onde est\u00e1 o \u00f4nibus?",
        "Uma passagem, por favor.", "Eu tenho um mapa.", "O hotel fica perto."), pt_alt = ""),
    topics = pg_df(id = c("g-pt", "g-en", "w-pt"), lang = c("pt", "en", "pt"), kind = c("grammar", "grammar", "writing"), unit = "u1", level = "A1"),
    guide = pg_df(topic = c("g-pt", "g-pt", "g-pt", "g-en", "g-en", "w-pt", "w-pt"), part = c("title", "note", "rule1", "title", "note", "title", "note"),
      en = c("Ser", "Use **ser**.", "eu sou", "", "", "Accents", "Write them."), pt = c("", "", "", "To be", "Use **be**.", "", "")),
    exercises = pg_df(id = c("g-pt-1", "g-pt-2", "g-pt-3", "g-pt-4", "g-en-1", "w-pt-1"), topic = c("g-pt", "g-pt", "g-pt", "g-pt", "g-en", "w-pt"), level = "",
      type = c("gap", "choice", "text", "order", "gap", "prompt"), stem = c("", "", "", "", "", ""),
      prompt = c("Eu ___ estudante.", "", "Ela ___ daqui.", "Eu sou estudante", "I ___ a student.", "Eu sou a Ana."), roman = "",
      options = c("sou|\u00e9", "a|b|c", "\u00e9", "", "am|is", "sou|moro"), rule = c("1", "", "1", "", "", ""), audio = "",
      q_en = c("", "Which one?", "", "", "", "Introduce yourself."), q_pt = c("", "", "", "", "", ""),
      tr_en = c("I am a student.", "", "She is from here.", "I am a student", "", ""), tr_pt = c("", "", "", "", "Eu sou estudante.", ""),
      extra = c("", "", "(ser)", "", "", "min=5")),
    idioms = pg_df(id = c("i-pt", "i-en"), lang = c("pt", "en"), unit = "u1", level = "A2", text = c("quebrar o gelo", "break the ice"), roman = "",
      blank = c("gelo", "ice"), literal_en = c("break the ice", ""), literal_pt = c("", "quebrar o gelo"), meaning_en = "to relax people", meaning_pt = "descontrair",
      example = c("Ele quebrou o gelo.", "He broke the ice."), example_en = c("He broke the ice.", ""), example_pt = c("", "Ele quebrou o gelo."), equiv = c("i-en", "")),
    descriptors = pg_df(area = rep(skills[1:6], each = 5), band = rep(as.character(1:5), 6), en = "I can.", pt = "Eu consigo."),
    ui = pg_df(key = c("app.name", "app.tagline"), en = c("PolyglotR", "Languages"), pt = c("PolyglotR", "L\u00ednguas"))
  )
}
# write a curriculum (optionally changed by `edit(tables)`) and return its folder
pg_mini_content <- function(edit = NULL, dir = tempfile("pg-mini-")) {
  tabs <- pg_mini_tables()
  if (!is.null(edit)) tabs <- edit(tabs)
  dir.create(dir, recursive = TRUE, showWarnings = FALSE)
  for (n in names(tabs)) if (!is.null(tabs[[n]])) pg_wtsv(tabs[[n]], file.path(dir, paste0(n, ".tsv")))
  dir
}
# the build's error message for a broken curriculum ("" when it builds)
pg_build_error <- function(edit) {
  src <- pg_mini_content(edit)
  tryCatch({ pg_build_curriculum(src, tempfile("pg-out-")); "" }, error = function(e) conditionMessage(e))
}
