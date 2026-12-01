ALTER TABLE "vacancies" DISABLE TRIGGER vacancies_set_dt_update;
--> statement-breakpoint
UPDATE "vacancies"
SET "vacancy_data" = ("vacancy_data" - 'workMode' - 'requiredLanguages' - 'preferredLanguages' - 'frameworks' - 'yearsRequired')
  || jsonb_build_object(
    'work_mode', "vacancy_data" -> 'workMode',
    'required_languages', (
      SELECT coalesce(jsonb_agg((skill - 'isUnknown') || jsonb_build_object('is_unknown', skill -> 'isUnknown') ORDER BY position), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce("vacancy_data" -> 'requiredLanguages', '[]'::jsonb)) WITH ORDINALITY AS skills(skill, position)
    ),
    'preferred_languages', (
      SELECT coalesce(jsonb_agg((skill - 'isUnknown') || jsonb_build_object('is_unknown', skill -> 'isUnknown') ORDER BY position), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce("vacancy_data" -> 'preferredLanguages', '[]'::jsonb)) WITH ORDINALITY AS skills(skill, position)
    ),
    'frameworks', (
      SELECT coalesce(jsonb_agg((skill - 'isUnknown') || jsonb_build_object('is_unknown', skill -> 'isUnknown') ORDER BY position), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce("vacancy_data" -> 'frameworks', '[]'::jsonb)) WITH ORDINALITY AS skills(skill, position)
    ),
    'years_required', "vacancy_data" -> 'yearsRequired'
  )
WHERE "vacancy_data" ? 'workMode';
--> statement-breakpoint
ALTER TABLE "vacancies" ENABLE TRIGGER vacancies_set_dt_update;
