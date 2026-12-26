ALTER TABLE "source_candidates" ADD COLUMN "source_candidate_read_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "source_candidates" ADD COLUMN "source_candidate_preferences_hash" text;--> statement-breakpoint
ALTER TABLE "source_candidates" ADD COLUMN "source_candidate_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "source_candidates" ADD COLUMN "source_candidate_error" text;