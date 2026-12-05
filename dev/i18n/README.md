# Interface strings and their translations

`inst/extdata/content/ui.tsv` has one column per interface language (`en pt zh es fr de hi ar ru he`).

* **Add or change strings**: write `key<TAB>en<TAB>pt<TAB>zh<TAB>es<TAB>fr<TAB>de<TAB>hi<TAB>ar<TAB>ru<TAB>he`
  lines to a file and run `python3 dev/i18n/ui.py set that-file.tsv` (new keys go next to their siblings;
  an empty cell keeps the current text). `python3 dev/i18n/ui.py drop key ...` removes strings.
* `python3 dev/i18n/ui.py check` lists empty cells and `{placeholders}` that differ from English.
* The build (`pg_build_curriculum()`) checks it again: an untranslated string is a warning (English is
  shown), a placeholder mismatch is an error.

Languages with more plural forms than English (Russian, Arabic, Hebrew...) use `key_other` for every
number other than one, so those strings are phrased with the number apart ("Карточек: {n}").
The translations into es, fr, de, hi, ar, ru and he were written without a native-speaker review;
learners can correct any of them for themselves in the app (Settings > Edit content).
