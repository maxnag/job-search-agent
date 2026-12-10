-- Statistics of every statement the server runs, normalized ($1, $2) — no values; the server loads the module through
-- shared_preload_libraries (docker-compose.yml), the extension gives the view to read it
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
