# DB 규칙 시험(로컬 Postgres 16)
Supabase의 auth.uid()와 anon/authenticated 역할을 흉내 낸 로컬 DB에서 db/schema.sql의 규칙을 시험한다.
```
createdb qz
psql -d qz -f tests/db/00_mock_supabase.sql
psql -d qz -f db/schema.sql
psql -d qz -At -f tests/db/01_rules_test.sql
psql -d qz -At -f tests/db/02_submit_test.sql
```
주의: 실제 Supabase에서의 확인은 따로 해야 한다(Supabase MCP 또는 SQL Editor).
