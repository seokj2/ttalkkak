-- 자동 품질 검사: 걸린 ㄸㄲ은 hold에 이유를 적어 목록에서 숨김 (운영자가 검토)
alter table public.recipes add column if not exists hold text;
alter table public.recipes add column if not exists hold_note text;

-- hold는 서버(서비스 키)나 운영자만 바꿀 수 있게: 작성자가 직접 풀지 못하게 막음
create or replace function public.guard_hold() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.hold is distinct from old.hold or new.hold_note is distinct from old.hold_note)
     and coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    new.hold := old.hold;
    new.hold_note := old.hold_note;
  end if;
  return new;
end $$;
drop trigger if exists recipes_guard_hold on public.recipes;
create trigger recipes_guard_hold before update on public.recipes for each row execute function public.guard_hold();

create or replace function public.guard_hold_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    new.hold := null;
    new.hold_note := null;
  end if;
  return new;
end $$;
drop trigger if exists recipes_guard_hold_insert on public.recipes;
create trigger recipes_guard_hold_insert before insert on public.recipes for each row execute function public.guard_hold_insert();
