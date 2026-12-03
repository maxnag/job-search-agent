CREATE TABLE "viewed_records" (
	"viewed_record_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "viewed_records_viewed_record_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"viewed_record_kind" text NOT NULL,
	"viewed_record_key" text NOT NULL,
	"viewed_record_viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone,
	CONSTRAINT "viewed_records_kind_key_uq" UNIQUE("viewed_record_kind","viewed_record_key")
);
--> statement-breakpoint
CREATE TRIGGER viewed_records_set_dt_update BEFORE UPDATE ON "viewed_records" FOR EACH ROW EXECUTE FUNCTION set_dt_update();
