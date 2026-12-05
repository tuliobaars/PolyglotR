test_that("pinyin tone numbers become tone marks", {
  expect_equal(pg_pinyin_marks(c("ni3 hao3", "xie4xie5", "lv4", "nu:3", "Ma1", "hao3 de5")),
               c("n\u01d0 h\u01ceo", "xi\u00e8xie", "l\u01dc", "n\u01da", "M\u0101", "h\u01ceo de"))
  expect_equal(pg_pinyin_marks("gou3 xiu1 guo2"), "g\u01d2u xi\u016b gu\u00f3")     # ou -> o, else last vowel
  expect_equal(pg_pinyin_marks("I have 3 cats"), "I have 3 cats")                 # only whole pinyin tokens
})

test_that("typed answers: exact, accents only (half credit), wrong", {
  expect_equal(pg_grade_text("t\u00eam", "T\u00eam!")$score, 1)
  expect_equal(pg_grade_text("t\u00eam", "tem")$score, 0.5)
  expect_equal(pg_grade_text("t\u00eam", "tim")$score, 0)
  expect_equal(pg_grade_text("\u6c34|shu\u01d0", "shui3")$score, 1)
  expect_equal(pg_grade_text("\u6c34|shu\u01d0", "shui")$score, 0.5)
  expect_equal(pg_grade_text("I'm a student|I am a student", "im a student")$match, "exact")
  expect_equal(pg_grade_text("\u6211\u662f\u5b66\u751f", "\u6211 \u662f \u5b66\u751f\u3002")$score, 1)
  expect_equal(pg_grade_text("abc", "")$score, 0)
})

test_that("check grading: single choice, ordering (pairwise concordance), text", {
  expect_equal(pg_grade("single", "2", list(choice = 2))$score, 1)
  expect_equal(pg_grade("single", "2", list(choice = 0))$score, 0)
  expect_equal(pg_grade("single", "2", list(dontKnow = TRUE))$score, 0)
  expect_equal(pg_grade("order", "2|0|1", list(order = c(2, 0, 1)))$score, 1)
  expect_equal(pg_grade("order", "0|1|2|3", list(order = c(0, 2, 1, 3)))$score, 0.667)
  expect_equal(pg_grade("order", "0|1|2|3", list(order = c(3, 2, 1, 0)))$score, 0)
  g <- pg_grade("text", "t\u00eam", list(text = "tem"))
  expect_equal(g$score, 0.5); expect_true(g$partial); expect_false(g$correct)
})

test_that("ability estimates move the right way and the 0-10 scale has CEFR-style bands", {
  e0 <- pg_eap(numeric(), numeric(), numeric(), numeric())
  expect_equal(e0$theta, 0)
  right <- pg_eap(rep(1.5, 5), c(-1, -0.5, 0, 0.5, 1), rep(0.25, 5), rep(1, 5))
  wrong <- pg_eap(rep(1.5, 5), c(-1, -0.5, 0, 0.5, 1), rep(0.25, 5), rep(0, 5))
  mixed <- pg_eap(rep(1.5, 5), c(-1, -0.5, 0, 0.5, 1), rep(0.25, 5), c(1, 1, 1, 0, 0))
  expect_true(right$theta > mixed$theta && mixed$theta > wrong$theta)
  expect_true(mixed$se < e0$se)
  expect_equal(pg_score10(c(-3, -2.5, -1, -0.25, 0.8, 1.5, 2.5, 9)), c(0, 0, 2, 4, 6, 8, 10, 10))
  expect_equal(pg_band(c(0, 1.99, 2, 4, 5.99, 6, 8, 10)), c(1L, 1L, 2L, 3L, 3L, 4L, 5L, 5L))
  expect_equal(PG_BANDS[pg_band(c(1, 3, 5, 7, 9))], c("Starter", "A1", "A2", "B1", "B2"))
})

test_that("an area score carries its 95% range and the gap to the self-rating", {
  rs <- data.frame(a = rep(1.5, 5), b = c(-1, -0.5, 0, 0.5, 1), c = rep(0.25, 5), score = c(1, 1, 1, 0, 0))
  s <- pg_score_area(rs, self_rating = 7)
  expect_equal(s$n, 5)
  expect_true(s$ciLow <= s$score && s$score <= s$ciHigh)
  expect_equal(s$gap, pg_round(7 - s$score, 1))
  expect_equal(s$levelName, PG_BANDS[s$level])
  expect_null(pg_score_area(rs)$gap)
})
