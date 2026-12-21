-- 스킬 자동 검증 기록: 같은 요청을 스킬 없이/스킬 써서 돌린 결과와 AI 심사 결과
create table if not exists public.skill_evals (
  id uuid primary key default gen_random_uuid(),
  repo text not null,
  task text not null,
  out text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','failed')),
  plain jsonb not null default '{}'::jsonb,   -- {imgs:{desktop,mobile}, text, usage:{in,out,cost,turns,ms}}
  skill jsonb not null default '{}'::jsonb,
  judge jsonb not null default '{}'::jsonb,   -- {winner:'skill'|'plain'|'tie', plain, skill, reasons[]}
  note text,
  run_url text,
  created_at timestamptz not null default now()
);
create index if not exists skill_evals_repo_idx on public.skill_evals(repo);
alter table public.skill_evals enable row level security;
-- 읽기·쓰기는 서버(서비스 키)만. 공개 화면에는 승인된 결과만 site_settings 로 옮겨서 보여줌
