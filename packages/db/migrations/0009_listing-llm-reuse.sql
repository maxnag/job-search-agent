CREATE TABLE "listing_links" (
	"listing_link_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "listing_links_listing_link_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source_id" integer NOT NULL,
	"listing_link_url" text NOT NULL,
	"listing_link_hash" text NOT NULL,
	"listing_link_read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone,
	CONSTRAINT "listing_links_source_id_url_uq" UNIQUE("source_id","listing_link_url")
);
--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "vacancy_listing_read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listing_links" ADD CONSTRAINT "listing_links_source_id_sources_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("source_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER listing_links_set_dt_update BEFORE UPDATE ON "listing_links" FOR EACH ROW EXECUTE FUNCTION set_dt_update();