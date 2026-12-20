-- The account of the metrics collector: a login without any right. Docker runs this file only for an empty database;
-- for an existing one run it once by hand, a second run only sets the password again.

-- The text of a command with the password must not stay in pg_stat_statements
SET pg_stat_statements.track_utility = off;

\getenv metrics_password POSTGRES_METRICS_PASSWORD

SELECT 'CREATE ROLE metrics LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'metrics') \gexec

ALTER ROLE metrics WITH LOGIN PASSWORD :'metrics_password';
