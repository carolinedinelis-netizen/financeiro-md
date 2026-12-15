-- Financeiro Moutta & Dinelis: estrutura do banco no Supabase.
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.

create table if not exists public.docs (
  path text primary key,          -- ex.: lancamentos/abc123
  col text not null,              -- coleção: lancamentos, clientes, guias...
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists docs_col_idx on public.docs (col);
alter table public.docs enable row level security;

-- Quem tem cadastro em "colaboradores" é membro do escritório.
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.docs where path = 'colaboradores/' || auth.uid()::text)
$$;
-- Usado na tela de login para saber se é o primeiro acesso (não revela nenhum dado).
create or replace function public.has_members() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.docs where col = 'colaboradores')
$$;
revoke all on function public.is_member() from public;
revoke all on function public.has_members() from public;
grant execute on function public.is_member() to authenticated;
grant execute on function public.has_members() to anon, authenticated;

drop policy if exists "membros leem" on public.docs;
drop policy if exists "membros inserem" on public.docs;
drop policy if exists "membros alteram" on public.docs;
drop policy if exists "membros apagam" on public.docs;
create policy "membros leem" on public.docs for select to authenticated
  using (public.is_member() or path = 'colaboradores/' || auth.uid()::text);
create policy "membros inserem" on public.docs for insert to authenticated
  with check (public.is_member() or (path = 'colaboradores/' || auth.uid()::text and not public.has_members()));
create policy "membros alteram" on public.docs for update to authenticated
  using (public.is_member()) with check (public.is_member());
create policy "membros apagam" on public.docs for delete to authenticated
  using (public.is_member());

-- Atualização em tempo real entre computadores.
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- Arquivos (comprovantes), privados para membros.
insert into storage.buckets (id, name, public) values ('comprovantes', 'comprovantes', false)
  on conflict (id) do nothing;
drop policy if exists "membros arquivos" on storage.objects;
create policy "membros arquivos" on storage.objects for all to authenticated
  using (bucket_id = 'comprovantes' and public.is_member())
  with check (bucket_id = 'comprovantes' and public.is_member());
-- Permite que um(a) sócio(a) troque o e-mail de acesso de outra pessoa da equipe (tela Equipe).
-- Rode uma vez no SQL Editor do Supabase.
create or replace function public.admin_set_email(target uuid, novo text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare e text := lower(trim(novo));
begin
  if not exists (select 1 from public.docs where path = 'colaboradores/' || auth.uid()::text and data->>'papel' = 'socio') then
    raise exception 'Somente sócios podem trocar o e-mail de outra pessoa.';
  end if;
  if not exists (select 1 from public.docs where path = 'colaboradores/' || target::text) then
    raise exception 'Essa pessoa não faz parte da equipe.';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido.'; end if;
  if exists (select 1 from auth.users where lower(email) = e and id <> target) then
    raise exception 'Esse e-mail já é usado por outro login.';
  end if;
  update auth.users set email = e, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = target;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', e), updated_at = now()
    where user_id = target and provider = 'email';
  update public.docs set data = data || jsonb_build_object('email', e), updated_at = now() where path = 'colaboradores/' || target::text;
end $$;
revoke all on function public.admin_set_email(uuid, text) from public;
grant execute on function public.admin_set_email(uuid, text) to authenticated;
