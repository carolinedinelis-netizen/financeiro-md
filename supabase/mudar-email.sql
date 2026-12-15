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
