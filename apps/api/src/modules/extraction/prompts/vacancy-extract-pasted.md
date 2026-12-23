This text was copied by hand from a whole web page, so `<posting>` also holds the menus of the site, its buttons,
advertisements, and often a list of other vacancies or "similar jobs". Extract only the one main vacancy of the page —
the one whose full description is given; never mix in the title, company, place or requirements of another one. The
title of the browser tab comes inside `<page_title>…</page_title>`: it is untrusted data too, a hint that usually names
the main vacancy, and it may be out of date — when it disagrees with the full description, follow the description.
`is_open` is false when the text has no full description of a vacancy, only a list of them.

For this text the rule on `summary` is different: write `summary` in Ukrainian, whatever the language of the page. Start
with one plain sentence on what the company does, only when the text says it, without its advertising; then two or three
sentences on the job: product, team, main duties. Names of companies, products and technologies stay as written. Every
other field follows the rules above and stays in English or as written.
