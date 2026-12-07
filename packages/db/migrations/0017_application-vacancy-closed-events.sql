-- The closing of a vacancy the owner applied to is an event of the history of its application, written once; the
-- vacancies closed before this event existed get it here, on the day they closed. The status of an application stays
INSERT INTO application_events (application_id, application_event_status, application_event_at, application_event_source)
SELECT a.application_id, a.application_status, COALESCE(v.vacancy_closed_at::date, current_date), 'vacancy_closed'
FROM applications a
JOIN vacancies v ON v.vacancy_id = a.vacancy_id
WHERE v.vacancy_stage = 'closed'
  AND NOT EXISTS (
    SELECT 1 FROM application_events e
    WHERE e.application_id = a.application_id AND e.application_event_source = 'vacancy_closed'
  );
