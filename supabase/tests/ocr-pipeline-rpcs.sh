#!/usr/bin/env bash
# Protects: state/concurrency guarantee and wrong money in the receipt reading RPCs.
# Runs against a throwaway database inside the local Supabase Postgres container (`supabase start` must be running):
# it copies the auth and storage schemas, applies every migration, runs the assertions and drops the database.
# The local app database is never touched.
set -euo pipefail
cd "$(dirname "$0")/../.."

container=$(docker ps --format '{{.Names}}' | grep -m1 '^supabase_db_')
db="ocr_rpc_test_$$"
sql() { docker exec -i "$container" psql -U supabase_admin -d "$db" -v ON_ERROR_STOP=1 -q -At "$@"; }

docker exec "$container" psql -U postgres -d postgres -q -c "create database $db"
trap 'docker exec "$container" psql -U postgres -d postgres -q -c "drop database $db with (force)"' EXIT

docker exec "$container" pg_dump -U postgres -d postgres -s -n auth -n storage -n extensions | sql >/dev/null
# The realtime publication belongs to the hosted setup, not to the schema under test.
sql -c 'create publication supabase_realtime' >/dev/null
for migration in supabase/migrations/*.sql; do sql >/dev/null < "$migration"; done

sql >/dev/null < supabase/tests/ocr-pipeline-rpcs.sql
echo 'ok: double delivery and failure midway'

# Ten receipts reserve 1 USD each at the same time against a 3 USD limit: exactly 3 may pass.
sql >/dev/null <<'SQL'
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001');
insert into public.tickets(id, user_id, image_path, image_storage, page_count, ocr_status)
select ('00000000-0000-4000-8000-0000000001' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-4000-8000-000000000001', 'tickets/p', 's3', 1, 'processing'
from generate_series(1, 10) n;
insert into public.extraction_attempts(ticket_id, attempt_key) select id, 'k' from public.tickets;
SQL
for n in $(seq -w 1 10); do
	sql -c "begin; select public.reserve_ocr_budget('00000000-0000-4000-8000-0000000001$n', 'k', 1, 3); select pg_sleep(0.2); commit;" >/dev/null &
done
wait
result=$(sql -c "select reserved_usd::numeric(10,0) || ' ' || (select count(*) from public.tickets where ocr_status = 'paused_budget') from public.ocr_budget_periods")
[ "$result" = '3 7' ] || { echo "parallel reservations: expected '3 7', got '$result'"; exit 1; }
echo 'ok: parallel reservations stop at the limit'
