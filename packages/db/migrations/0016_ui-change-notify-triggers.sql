-- A changed table tells the API which part of the data changed, the API tells the web: one notification per
-- statement, whoever wrote it — a worker, a command, an MCP tool or the web. The payload names the topic, never the data
CREATE OR REPLACE FUNCTION notify_ui_change() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_notify('ui_changes', json_build_object('scope', 'owner', 'topic', TG_ARGV[0])::text);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER vacancies_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON vacancies FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('vacancies');
--> statement-breakpoint
CREATE TRIGGER vacancy_matches_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON vacancy_matches FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('vacancies');
--> statement-breakpoint
CREATE TRIGGER vacancy_actions_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON vacancy_actions FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('vacancies');
--> statement-breakpoint
CREATE TRIGGER applications_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON applications FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('applications');
--> statement-breakpoint
CREATE TRIGGER application_events_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON application_events FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('applications');
--> statement-breakpoint
CREATE TRIGGER sources_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON sources FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('sources');
--> statement-breakpoint
CREATE TRIGGER source_candidates_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON source_candidates FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('candidates');
--> statement-breakpoint
CREATE TRIGGER profiles_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON profiles FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('resumes');
--> statement-breakpoint
CREATE TRIGGER resumes_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON resumes FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('resumes');
--> statement-breakpoint
CREATE TRIGGER viewed_records_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON viewed_records FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('viewed');
