test_that("scalars, arrays, objects and null", {
  expect_equal(pg_to_json(list(a = 1, b = "x", c = TRUE)), '{"a":1,"b":"x","c":true}')
  expect_equal(pg_to_json(list(v = I("only"), w = c(1.5, 2))), '{"v":["only"],"w":[1.5,2]}')
  expect_equal(pg_to_json(list(n = NULL, m = NA, k = character())), '{"n":null,"m":null,"k":[]}')
  expect_equal(pg_to_json(list()), "[]")
  expect_equal(pg_to_json(pg_json_obj()), "{}")
  expect_equal(pg_to_json(list(list(a = 1), list(a = 2))), '[{"a":1},{"a":2}]')
  expect_equal(pg_to_json(c(Inf, NaN, 3)), "[null,null,3]")
  expect_equal(pg_to_json(1e15 + 0.5), "1e+15")
})

test_that("strings are escaped for JSON and for inlining in HTML", {
  expect_equal(pg_to_json("a\"b\\c\nd\te"), '"a\\"b\\\\c\\nd\\te"')
  expect_equal(pg_to_json("</script>"), '"\\u003c/script>"')
  expect_equal(pg_to_json("\u2028"), '"\\u2028"')
  expect_equal(pg_to_json("caf\u00e9 \u4f60\u597d"), "\"caf\u00e9 \u4f60\u597d\"")
})

test_that("data frames become arrays of objects; verbatim JSON is inserted as is", {
  df <- data.frame(id = c("a", "b"), n = 1:2, stringsAsFactors = FALSE)
  expect_equal(pg_to_json(df), '[{"id":"a","n":1},{"id":"b","n":2}]')
  expect_equal(pg_to_json(list(x = pg_json_verbatim('{"y":[1,2]}'))), '{"x":{"y":[1,2]}}')
})

test_that("round trip through a JSON parser", {
  x <- list(name = "Jos\u00e9", xp = 120, days = list("2026-03-01" = list(xp = 20)), tags = I(c("a", "b")), empty = pg_json_obj())
  y <- jsonlite::fromJSON(pg_to_json(x), simplifyVector = FALSE)
  expect_equal(y$name, "Jos\u00e9")
  expect_equal(y$days[["2026-03-01"]]$xp, 20)
  expect_equal(unlist(y$tags), c("a", "b"))
  expect_length(y$empty, 0)
})
