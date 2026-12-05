ALTER TABLE "application_events" ADD COLUMN "application_event_source" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "application_events" ADD COLUMN "job_mail_message_id" integer;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_reply_kind" text;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "application_id" integer;--> statement-breakpoint
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_job_mail_message_id_job_mail_messages_job_mail_message_id_fk" FOREIGN KEY ("job_mail_message_id") REFERENCES "public"."job_mail_messages"("job_mail_message_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD CONSTRAINT "job_mail_messages_application_id_applications_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("application_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_job_mail_message_id_uq" UNIQUE("job_mail_message_id");