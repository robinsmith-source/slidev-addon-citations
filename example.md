---
theme: seriph
highlighter: shiki
biblio:
  filename:
    - ig2022.bib
    - ig2022.json
  template: ieee
---

# slidev-addon-citations

Citations and bibliography for Slidev, powered by [citation-js](https://citation.js.org).

---

# Basic usage

Reference by BibTeX key — component or markdown shorthand:

```md
<Cite bref="IG2022CARDIOLOGY" />
[@IG2022CARDIOLOGY]
```

Both render identically: [@IG2022CARDIOLOGY], [@IG2022BIOLOGY]

Resolve by DOI at runtime:

```md
<Cite input="10.1037/h0028070" bref="doi1" />
```

<Cite input="10.1037/h0028070" bref="doi1" />

---

# Markdown shorthand

```md
[@key]                     normal citation
[@key, p. 5]               with locator
[@key1; @key2]             multiple refs in one bracket
[@key1, p. 3; @key2]       each with its own locator
```

- [@IG2022CARDIOLOGY]
- [@IG2022BIOLOGY, p. 12]
- [@IG2022CARDIOLOGY; @IG2022BIOLOGY]
- [@IG2022LITERATURE, p. 3; @IG2022ARTHISTORY]

---

# Citation forms

Mirrors Typst's `#cite(<key>, form: ...)`.

| `form=` | Output |
|---|---|
| `normal` *(default)* | [@IG2022CARDIOLOGY] |
| `author` | <Cite bref="IG2022CARDIOLOGY" form="author" /> |
| `year` | <Cite bref="IG2022CARDIOLOGY" form="year" /> |
| `prose` | <Cite bref="IG2022CARDIOLOGY" form="prose" /> |
| `full` | <Cite bref="IG2022CARDIOLOGY" form="full" /> |

`prose` is designed for mid-sentence use:

> <Cite bref="IG2022BIOLOGY" form="prose" /> studied balance on an inclined treadmill.

---

# CSL styles

Any name not built-in (`apa`, `vancouver`, `harvard1`) is auto-fetched from the [CSL styles repository](https://github.com/citation-style-language/styles):

```yaml
biblio:
  template: ieee
  template: chicago-author-date
  template: nature
```

---
biblio:
  tooltips: true
  footnotes: short
---

# Tooltips & footnotes

```yaml
biblio:
  tooltips: true        # hover to see full reference
  footnotes: short      # short | full | none
```

Hover over [@IG2022ECONOMICS]. The footnote below is auto-generated.

---
layout: center
---

Citation numbers link to the bibliography →

---
layout: biblio
biblio:
  item_per_page: 5
---

<BiblioDownload />
<BiblioDownload format="json" />
