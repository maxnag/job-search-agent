CREATE TABLE "application_events" (
	"application_event_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "application_events_application_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"application_id" integer NOT NULL,
	"application_event_status" text NOT NULL,
	"application_event_at" date NOT NULL,
	"application_event_note" text,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"application_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "applications_application_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"vacancy_id" integer NOT NULL,
	"resume_id" integer,
	"application_channel" text,
	"application_status" text NOT NULL,
	"application_applied_at" timestamp with time zone NOT NULL,
	"application_status_at" date NOT NULL,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone,
	CONSTRAINT "applications_vacancy_id_uq" UNIQUE("vacancy_id")
);
--> statement-breakpoint
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_application_id_applications_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("application_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_vacancy_id_vacancies_vacancy_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("vacancy_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_resume_id_resumes_resume_id_fk" FOREIGN KEY ("resume_id") REFERENCES "public"."resumes"("resume_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "application_events_application_id_idx" ON "application_events" USING btree ("application_id");--> statement-breakpoint
CREATE TRIGGER applications_set_dt_update BEFORE UPDATE ON "applications" FOR EACH ROW EXECUTE FUNCTION set_dt_update();--> statement-breakpoint
CREATE TRIGGER application_events_set_dt_update BEFORE UPDATE ON "application_events" FOR EACH ROW EXECUTE FUNCTION set_dt_update();--> statement-breakpoint
INSERT INTO "applications" ("vacancy_id", "application_status", "application_applied_at", "application_status_at")
SELECT "vacancy_id", 'applied', min("dt_create"), min("dt_create")::date
FROM "vacancy_actions"
WHERE "vacancy_action_kind" = 'applied'
GROUP BY "vacancy_id"
ON CONFLICT ("vacancy_id") DO NOTHING;--> statement-breakpoint
INSERT INTO "application_events" ("application_id", "application_event_status", "application_event_at")
SELECT "application_id", 'applied', "application_status_at"
FROM "applications";
