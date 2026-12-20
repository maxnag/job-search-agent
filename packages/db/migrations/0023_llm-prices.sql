CREATE TABLE "llm_prices" (
	"llm_price_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "llm_prices_llm_price_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"llm_price_provider" text NOT NULL,
	"llm_price_model" text NOT NULL,
	"llm_price_max_request_tokens" integer,
	"llm_price_input" numeric(12, 6) NOT NULL,
	"llm_price_output" numeric(12, 6) NOT NULL,
	"llm_price_cache_read" numeric(12, 6) NOT NULL,
	"llm_price_cache_write" numeric(12, 6) NOT NULL,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone,
	CONSTRAINT "llm_prices_provider_model_tier_uq" UNIQUE NULLS NOT DISTINCT("llm_price_provider","llm_price_model","llm_price_max_request_tokens")
);

--> statement-breakpoint
CREATE TRIGGER llm_prices_set_dt_update BEFORE UPDATE ON "llm_prices" FOR EACH ROW EXECUTE FUNCTION set_dt_update();
