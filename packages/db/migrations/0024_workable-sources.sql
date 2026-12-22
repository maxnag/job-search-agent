UPDATE "sources" AS s
SET "source_url" = regexp_replace(s."source_url", '/$', ''), "source_fetch_mode" = 'ats'
WHERE s."source_fetch_mode" IN ('html', 'rendered')
  AND s."source_url" ~ '^https://apply\.workable\.com/[A-Za-z0-9][A-Za-z0-9._-]*/?$'
  AND s."source_url" !~ '^https://apply\.workable\.com/(j|api)/?$'
  AND NOT EXISTS (
    SELECT 1 FROM "sources" AS other
    WHERE other."source_id" <> s."source_id" AND other."source_url" = regexp_replace(s."source_url", '/$', '')
  );--> statement-breakpoint
UPDATE "vacancies" AS v
SET "vacancy_external_id" = substring(v."vacancy_url" FROM '^https://apply\.workable\.com/[^/]+/j/([A-Za-z0-9]+)/?$')
FROM "sources" AS s
WHERE s."source_id" = v."source_id"
  AND s."source_fetch_mode" = 'ats'
  AND s."source_url" LIKE 'https://apply.workable.com/%'
  AND v."vacancy_external_id" IS NULL
  AND v."vacancy_url" ~ '^https://apply\.workable\.com/[^/]+/j/[A-Za-z0-9]+/?$';
