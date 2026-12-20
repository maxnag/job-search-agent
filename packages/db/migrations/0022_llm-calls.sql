CREATE TABLE "llm_calls" (
	"llm_call_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "llm_calls_llm_call_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"llm_call_provider" text NOT NULL,
	"llm_call_model" text NOT NULL,
	"llm_call_step" text NOT NULL,
	"llm_call_outcome" text NOT NULL,
	"llm_call_input_tokens" integer,
	"llm_call_output_tokens" integer,
	"llm_call_cache_read_tokens" integer,
	"llm_call_cache_write_tokens" integer,
	"llm_call_cost_usd" numeric(14, 8),
	"llm_call_duration_ms" integer NOT NULL,
	"llm_call_request_id" text,
	"dt_create" timestamp with time zone DEFAULT now() NOT NULL,
	"dt_update" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "llm_calls_dt_create_idx" ON "llm_calls" USING btree ("dt_create");
--> statement-breakpoint
CREATE TRIGGER llm_calls_set_dt_update BEFORE UPDATE ON "llm_calls" FOR EACH ROW EXECUTE FUNCTION set_dt_update();
