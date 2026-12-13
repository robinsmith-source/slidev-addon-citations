---
theme: seriph
highlighter: shiki
biblio:
  filename:
    - example.bib
  template: apa
  debug: false
---

# slidev-addon-citations

Citations for Slidev via [citation-js](https://citation.js.org).

---

# Quick demo

| Syntax | Outcome |
|---|---|
| `[@einstein1905]` | [@einstein1905] |
| `[@einstein1905, p. 10]` | [@einstein1905, p. 10] |
| `[@einstein1905; @turing1936]` | [@einstein1905; @turing1936] |
| `[@einstein1905, p. 10; @turing1936, ch. 2]` | [@einstein1905, p. 10; @turing1936, ch. 2] |
| `<Cite bref="einstein1905" />` | <Cite bref="einstein1905" /> |
| `<Cite bref="einstein1905" supplement="p. 10" />` | <Cite bref="einstein1905" supplement="p. 10" /> |
| `<Cite input="10.1037/h0028070" bref="doi1" />` | <Cite input="10.1037/h0028070" bref="doi1" /> |

---
layout: two-cols
---

# Citation forms

| Syntax | Outcome |
|---|---|
| `<Cite bref="einstein1905" form="normal" />` | <Cite bref="einstein1905" form="normal" /> |
| `<Cite bref="einstein1905" form="ref" />` | <Cite bref="einstein1905" form="ref" /> |
| `<Cite bref="einstein1905" form="author" />` | <Cite bref="einstein1905" form="author" /> |
| `<Cite bref="einstein1905" form="year" />` | <Cite bref="einstein1905" form="year" /> |
| `<Cite bref="einstein1905" form="prose" />` | <Cite bref="einstein1905" form="prose" /> |
| `<Cite bref="einstein1905" form="full" />` | <Cite bref="einstein1905" form="full" /> |

::right::

## In sentence

`<Cite bref="einstein1905" form="prose" />` showed that relativity follows from simple postulates.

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
