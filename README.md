# slidev-addon-citations

Add bibliography and citation features to [Slidev](https://sli.dev) powered by [citation-js](https://citation.js.org).

A live demo is available at [aeudes.github.io/slidev-addon-citations](https://aeudes.github.io/slidev-addon-citations).

---

## Install

```bash
npm install slidev-addon-citations
```

Requires Slidev ≥ 53 and Node.js ≥ 22.22.

Enable the addon in your presentation's frontmatter:

```yaml
addons:
  - slidev-addon-citations
```

---

## Quick start

### 1. Add your bibliography file

Place `.bib` or `.json` (CSL-JSON) files in your presentation's `public/biblio/` folder.

```
public/
  biblio/
    references.bib
```

### 2. Configure

In the frontmatter of your first slide:

```yaml
biblio:
  filename: references.bib
```

Multiple files:

```yaml
biblio:
  filename:
    - references.bib
    - extra.json
```

### 3. Cite

```markdown
As shown by [@smith2023].

<Cite bref="smith2023" />
```

### 4. Show bibliography

Using the `biblio` layout:

```markdown
---
layout: biblio
---
```

Or with the component:

```markdown
<BiblioList />
```

---

## Citation syntax

### Markdown shorthand

```markdown
[@key]                    → [1] or (Smith, 2023)
[@key, p. 5]              → [1, p. 5]
[@key1; @key2]            → [1][2]  (adjacent citations)
[@key1, p. 3; @key2]      → [1, p. 3][2]
```

This syntax works in both the CLI and the [Sli.dev online editor](https://sli.dev/resources/covers).

### Component

```markdown
<Cite bref="key" />
<Cite bref="key" supplement="p. 5" />
```

#### `form` prop — matches Typst's `#cite(form: ...)`

The `form` prop mirrors Typst's citation forms exactly:

| Prop value | Typst equivalent | Example output |
|---|---|---|
| `form="normal"` (default) | `#cite(<key>)` | `[1]` / `(Smith, 2023)` |
| `form="prose"` | `#cite(<key>, form: "prose")` | `Smith et al. [1]` |
| `form="full"` | `#cite(<key>, form: "full")` | Full formatted entry |
| `form="author"` | `#cite(<key>, form: "author")` | `Smith et al.` |
| `form="year"` | `#cite(<key>, form: "year")` | `(2023)` |

`"ref"` is accepted as a backward-compatible alias for `"normal"`.

```markdown
<!-- Typst: #cite(<key>, form: "prose") -->
<Cite bref="key" form="prose" /> demonstrated that ...

<!-- Typst: @key[p. 5] -->
<Cite bref="key" supplement="p. 5" />

<!-- Compose author + year like Typst's author-date styles -->
According to <Cite bref="key" form="author" /> (<Cite bref="key" form="year" />) ...
```

### DOI / identifier input

Citation-js can resolve identifiers (DOI, Wikidata, etc.) directly at runtime:

```markdown
<Cite input="10.1000/xyz123" />
<Cite input="10.1000/xyz123" bref="myid" />
```

Use `bref` to give the resolved entry a stable key so you can cite it again:

```markdown
[@myid]
```

---

## Bibliography display

### Layout

```markdown
---
layout: biblio
---
```

Renders a "Bibliography" heading followed by `<BiblioList />`.

### Component

```markdown
<BiblioList />
```

Props:

| Prop | Type | Default | Description |
|---|---|---|---|
| `itemPerPage` | Number | — | Maximum entries per slide (adds click pagination) |

### Download

Add a download button to export the bibliography:

```markdown
<BiblioDownload />
<BiblioDownload format="json" />
<BiblioDownload :cited="false" />
```

Props:

| Prop | Type | Default | Description |
|---|---|---|---|
| `format` | `"bibtex"` \| `"json"` | `"bibtex"` | Export format |
| `cited` | Boolean | `true` | Export only cited entries (false = all loaded entries) |

---

## Configuration reference

All options go under the `biblio` key. They can be set globally (first slide) or per-slide for display options.

### Input

| Option | Type | Description |
|---|---|---|
| `filename` | `string \| string[]` | Bibliography file(s) from `public/biblio/` |

### Citation style

| Option | Type | Default | Description |
|---|---|---|---|
| `template` | string | `"vancouver"` | CSL style name — built-in or any name from the [CSL styles repository](https://github.com/citation-style-language/styles) |
| `locale` | string | `"en-US"` | BCP 47 locale for formatting |
| `numerical_ref` | boolean | `false` | Force numeric `[1]` style regardless of template |
| `csl_template_file` | string | — | JSON file in `public/biblio/` containing custom/local CSL templates |
| `csl_locales_file` | string | — | JSON file in `public/biblio/` containing custom CSL locales |
| `csl_style_url` | string | — | Explicit URL to a `.csl` file to fetch at runtime |

#### Style name auto-resolution — like Typst's `style:` parameter

Any `template` name that is not a citation-js built-in (`apa`, `vancouver`, `harvard1`) is automatically fetched from the CSL styles repository at startup. This mirrors Typst's `#bibliography("refs.bib", style: "ieee")`:

```yaml
# Built-ins — no network request needed
biblio:
  template: vancouver   # or apa, harvard1

# Auto-fetched from https://github.com/citation-style-language/styles
biblio:
  template: ieee
biblio:
  template: chicago-author-date
biblio:
  template: nature
biblio:
  template: american-chemical-society
```

Over 9 000 style names are available. The style filename without `.csl` is the name (e.g. `chicago-author-date` from `chicago-author-date.csl`).

`csl_template_file` and `csl_style_url` take priority over auto-resolution and are useful for custom or locally-modified styles.

### Display

| Option | Type | Default | Description |
|---|---|---|---|
| `tooltips` | boolean | `false` | Show full reference on hover |
| `footnotes` | `false \| "none" \| "short" \| "full"` | `"none"` | Show reference(s) at the bottom of the slide |
| `item_per_page` | number | — | Max bibliography entries per slide |
| `show_id` | boolean | auto | Show reference ID (e.g. `[1]`) in bibliography list |

---

## Custom CSL templates

### Local file

Create `public/biblio/style.json` mapping template names to CSL XML strings:

```json
{
  "my-style": "<?xml version=\"1.0\"...>...</style>"
}
```

```yaml
biblio:
  csl_template_file: style.json
  template: my-style
```

### Remote URL

```yaml
biblio:
  csl_style_url: "https://raw.githubusercontent.com/citation-style-language/styles/master/ieee.csl"
```

The template name is derived from the filename (e.g. `ieee` from `ieee.csl`) and set automatically.

---

## Extending citation-js

Install additional citation-js plugins to support more identifier types (Wikidata, ISBN, etc.):

```bash
npm install @citation-js/plugin-wikidata
```

Register the plugin in `setup/main.ts` of your presentation:

```typescript
import { defineAppSetup } from '@slidev/types'
import '@citation-js/plugin-wikidata'

export default defineAppSetup(() => {})
```

---

## CSS customization

The addon exposes these CSS classes for styling:

| Class | Element |
|---|---|
| `.biblio_ref` | Inline citation span |
| `.biblio_ref_link` | Citation link to bibliography slide |
| `.biblio_tooltips` | `<a>` wrapper when tooltips are enabled |
| `.biblio_foot` | Footnote container |
| `.biblio_foot_elm` | Individual footnote entry |
| `.biblio_id` | Reference ID token (`[1]`) |
| `.biblio_shortref` | Short reference in footnote |
| `.biblio_fullref` | Full reference text |
| `.biblio_graphy` | Bibliography container |
| `.biblio_list` | Bibliography `<ul>` |
| `.biblio_line` | Bibliography entry `<li>` |
| `.biblio_pageref` | Page back-reference links |
| `.biblio_download_btn` | Download button |

---

## Known issues

- Section-level bibliography separation is not yet supported.
- Custom CSL templates with `<link rel="independent-parent">` may not resolve parent styles.
- Global installation of citation-js plugins (outside the presentation) may not work reliably.
- Additional citation-js plugins must match the bundled core version (`@citation-js/*@^0.9`).
- Styles that are not bundled (anything other than `apa`, `vancouver`, `harvard1`) are fetched from GitHub at runtime, so presenting offline needs `csl_template_file`. If a style cannot be loaded the addon falls back to `vancouver` and logs a warning.
- Numbering and formatting are global to the deck. A per-slide `biblio:` override applies to the whole deck while that slide is shown.
