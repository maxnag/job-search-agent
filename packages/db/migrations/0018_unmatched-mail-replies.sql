CREATE TABLE "job_mail_sender_companies" (
	"job_mail_sender_company_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "job_mail_sender_companies_job_mail_sender_company_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"job_mail_sender_company_domain" text NOT NULL,
	"job_mail_sender_company_key" text NOT NULL,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone,
	CONSTRAINT "job_mail_sender_companies_domain_uq" UNIQUE("job_mail_sender_company_domain")
);
--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_reply_company" text;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_reply_position" text;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_reply_summary" text;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_reply_event_date" date;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_by_owner" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job_mail_messages" ADD COLUMN "job_mail_message_archive_due" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "job_mail_messages_status_idx" ON "job_mail_messages" USING btree ("job_mail_message_status");
--> statement-breakpoint
CREATE TRIGGER job_mail_sender_companies_set_dt_update BEFORE UPDATE ON "job_mail_sender_companies" FOR EACH ROW EXECUTE FUNCTION set_dt_update();
