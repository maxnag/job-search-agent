-- A changed e-mail row tells the web that the replies waiting for the owner changed
CREATE OR REPLACE TRIGGER job_mail_messages_notify_ui_change AFTER INSERT OR UPDATE OR DELETE ON job_mail_messages FOR EACH STATEMENT EXECUTE FUNCTION notify_ui_change('job_mail');
