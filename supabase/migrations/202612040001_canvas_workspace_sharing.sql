create table if not exists public.canvas_workspace_shares (
  workspace_id uuid not null references public.canvas_workspaces (id) on delete cascade,
  shared_with_user_id uuid not null references public.app_users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, shared_with_user_id),
  constraint canvas_workspace_shares_email_not_empty check (length(trim(email)) > 0)
);

create index if not exists canvas_workspace_shares_recipient_idx
  on public.canvas_workspace_shares (shared_with_user_id, workspace_id);

alter table public.canvas_workspace_shares enable row level security;
revoke all on public.canvas_workspace_shares from anon;
revoke all on public.canvas_workspace_shares from authenticated;
grant select, delete on public.canvas_workspace_shares to authenticated;

create or replace function public.has_canvas_workspace_share(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.canvas_workspace_shares as share
    where share.workspace_id = p_workspace_id
      and share.shared_with_user_id = auth.uid()
  );
$$;

revoke all on function public.has_canvas_workspace_share(uuid) from public, anon;
grant execute on function public.has_canvas_workspace_share(uuid) to authenticated;

create policy "workspace shares are visible to owners and recipients"
  on public.canvas_workspace_shares for select to authenticated
  using (
    shared_with_user_id = auth.uid()
    or exists (
      select 1
      from public.canvas_workspaces as workspace
      where workspace.id = canvas_workspace_shares.workspace_id
        and workspace.owner_user_id = auth.uid()
    )
  );

create policy "only workspace owners can revoke shares"
  on public.canvas_workspace_shares for delete to authenticated
  using (exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = canvas_workspace_shares.workspace_id
      and workspace.owner_user_id = auth.uid()
  ));

create or replace function public.share_canvas_workspace_by_email(
  p_workspace_id uuid,
  p_email text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_email text := lower(trim(p_email));
  recipient_id uuid;
  recipient_email text;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required to share a workspace.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = p_workspace_id
      and workspace.owner_user_id = auth.uid()
  ) then
    raise exception 'Only the workspace owner can share this workspace.'
      using errcode = '42501';
  end if;

  if normalized_email = '' or position('@' in normalized_email) < 2 then
    raise exception 'Enter a valid account email address.'
      using errcode = '22023';
  end if;

  select account.id, lower(account.email)
    into recipient_id, recipient_email
  from public.app_users as account
  where lower(account.email) = normalized_email;

  if recipient_id is null then
    raise exception 'No account is registered with that email address.'
      using errcode = 'P0002';
  end if;

  if recipient_id = auth.uid() then
    raise exception 'You already own this workspace.'
      using errcode = '22023';
  end if;

  insert into public.canvas_workspace_shares (
    workspace_id,
    shared_with_user_id,
    email
  ) values (
    p_workspace_id,
    recipient_id,
    recipient_email
  )
  on conflict (workspace_id, shared_with_user_id)
  do update set email = excluded.email;

  return recipient_email;
end;
$$;

revoke all on function public.share_canvas_workspace_by_email(uuid, text) from public, anon;
grant execute on function public.share_canvas_workspace_by_email(uuid, text) to authenticated;

create or replace function public.prevent_canvas_workspace_identity_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'Workspace identity and ownership cannot be changed.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_canvas_workspace_identity_change on public.canvas_workspaces;
create trigger prevent_canvas_workspace_identity_change
  before update on public.canvas_workspaces
  for each row execute function public.prevent_canvas_workspace_identity_change();

drop policy if exists "users can read owned or legacy workspaces" on public.canvas_workspaces;
drop policy if exists "users can create owned workspaces" on public.canvas_workspaces;
drop policy if exists "users can delete owned workspaces" on public.canvas_workspaces;
drop policy if exists "users can read owned or shared workspaces" on public.canvas_workspaces;
drop policy if exists "users can update owned or shared workspaces" on public.canvas_workspaces;
drop policy if exists "users can create owned workspaces" on public.canvas_workspaces;
drop policy if exists "users can delete owned workspaces" on public.canvas_workspaces;

create policy "users can read owned or shared workspaces"
  on public.canvas_workspaces for select to authenticated
  using (
    owner_user_id = auth.uid()
    or owner_user_id is null
    or public.has_canvas_workspace_share(id)
  );

create policy "users can update owned or shared workspaces"
  on public.canvas_workspaces for update to authenticated
  using (owner_user_id = auth.uid() or public.has_canvas_workspace_share(id))
  with check (owner_user_id = auth.uid() or public.has_canvas_workspace_share(id));

create policy "users can create owned workspaces"
  on public.canvas_workspaces for insert to authenticated
  with check (owner_user_id = auth.uid());

create policy "users can delete owned workspaces"
  on public.canvas_workspaces for delete to authenticated
  using (owner_user_id = auth.uid());

drop policy if exists "users can read documents in owned or legacy workspaces" on public.canvas_documents;
drop policy if exists "users can create documents in owned workspaces" on public.canvas_documents;
drop policy if exists "users can update documents in owned or legacy workspaces" on public.canvas_documents;
drop policy if exists "users can delete documents in owned or legacy workspaces" on public.canvas_documents;

create policy "users can read documents in owned or shared workspaces"
  on public.canvas_documents for select to authenticated
  using (exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (
        workspace.owner_user_id = auth.uid()
        or workspace.owner_user_id is null
        or public.has_canvas_workspace_share(workspace.id)
      )
  ));

create policy "users can create documents in owned or shared workspaces"
  on public.canvas_documents for insert to authenticated
  with check (exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (
        workspace.owner_user_id = auth.uid()
        or public.has_canvas_workspace_share(workspace.id)
      )
  ));

create policy "users can update documents in owned or shared workspaces"
  on public.canvas_documents for update to authenticated
  using (exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (
        workspace.owner_user_id = auth.uid()
        or workspace.owner_user_id is null
        or public.has_canvas_workspace_share(workspace.id)
      )
  ))
  with check (exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (
        workspace.owner_user_id = auth.uid()
        or workspace.owner_user_id is null
        or public.has_canvas_workspace_share(workspace.id)
      )
  ));

create policy "users can delete documents in owned or shared workspaces"
  on public.canvas_documents for delete to authenticated
  using (exists (
    select 1
    from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (
        workspace.owner_user_id = auth.uid()
        or workspace.owner_user_id is null
        or public.has_canvas_workspace_share(workspace.id)
      )
  ));