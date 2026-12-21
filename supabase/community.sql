-- 커뮤니티 기능: 추천, 저장, 수정 기록, 기간별 딸깍 순위
-- (prompts.chat의 PromptVote / Collection / PromptVersion / 순위 구조를 참고)

-- 1. 추천 (누구나 개수를 보고, 회원은 자기 추천만 넣고 뺌)
create table if not exists public.recipe_votes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipe_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
create index if not exists recipe_votes_recipe_idx on public.recipe_votes(recipe_id);
alter table public.recipe_votes enable row level security;
drop policy if exists "votes read" on public.recipe_votes;
create policy "votes read" on public.recipe_votes for select using (true);
drop policy if exists "votes write own" on public.recipe_votes;
create policy "votes write own" on public.recipe_votes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. 저장 (내 저장함, 본인만 보임)
create table if not exists public.saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipe_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
alter table public.saves enable row level security;
drop policy if exists "saves own" on public.saves;
create policy "saves own" on public.saves for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 3. 수정 기록 (제목·프롬프트가 바뀌면 바뀌기 전 내용을 남김)
create table if not exists public.recipe_versions (
  id bigserial primary key,
  recipe_id text not null,
  title text not null,
  prompt text not null,
  created_at timestamptz not null default now()
);
create index if not exists recipe_versions_recipe_idx on public.recipe_versions(recipe_id);
alter table public.recipe_versions enable row level security;
drop policy if exists "versions read" on public.recipe_versions;
create policy "versions read" on public.recipe_versions for select using (true);

create or replace function public.keep_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.prompt is distinct from new.prompt or old.title is distinct from new.title then
    insert into public.recipe_versions(recipe_id, title, prompt, created_at) values (old.id, old.title, old.prompt, now());
  end if;
  return new;
end $$;
drop trigger if exists recipes_keep_version on public.recipes;
create trigger recipes_keep_version before update on public.recipes for each row execute function public.keep_version();

-- 4. 기간별 딸깍 수 (크리에이터 순위: 이번 주 / 이번 달 / 전체)
create or replace function public.open_counts_since(days int default 0) returns table(recipe_id text, n bigint)
language sql stable security definer set search_path = public as $$
  select recipe_id, count(*) from public.recipe_events
  where kind = 'open' and (days <= 0 or created_at > now() - make_interval(days => least(days, 3650)))
  group by recipe_id
$$;
grant execute on function public.open_counts_since(int) to anon, authenticated;

-- 5. 추천 수
create or replace function public.vote_counts() returns table(recipe_id text, n bigint)
language sql stable security definer set search_path = public as $$
  select recipe_id, count(*) from public.recipe_votes group by recipe_id
$$;
grant execute on function public.vote_counts() to anon, authenticated;
