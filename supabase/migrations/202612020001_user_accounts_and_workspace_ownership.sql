create table if not exists public.app_users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_users enable row level security;
grant select, update on public.app_users to authenticated;
revoke all on public.app_users from anon;

create policy "users can read their own account"
  on public.app_users for select to authenticated
  using (id = auth.uid());
create policy "users can update their own account"
  on public.app_users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.app_users (id, email, display_name)
  values (
    new.id,
    lower(new.email),
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    )
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(excluded.display_name, app_users.display_name),
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update on auth.users
  for each row execute function public.handle_new_auth_user();

alter table public.canvas_workspaces
  add column if not exists owner_user_id uuid references public.app_users (id) on delete set null;

create index if not exists canvas_workspaces_owner_updated_at_idx
  on public.canvas_workspaces (owner_user_id, updated_at desc);

create or replace function public.set_canvas_workspace_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.owner_user_id is null then
    new.owner_user_id := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists set_canvas_workspace_owner_before_insert on public.canvas_workspaces;
create trigger set_canvas_workspace_owner_before_insert
  before insert on public.canvas_workspaces
  for each row execute function public.set_canvas_workspace_owner();

drop policy if exists "prototype can read canvas workspaces" on public.canvas_workspaces;
drop policy if exists "prototype can create canvas workspaces" on public.canvas_workspaces;
drop policy if exists "prototype can update canvas workspaces" on public.canvas_workspaces;

create policy "users can read owned or legacy workspaces"
  on public.canvas_workspaces for select to authenticated
  using (owner_user_id = auth.uid() or owner_user_id is null);
create policy "users can create owned workspaces"
  on public.canvas_workspaces for insert to authenticated
  with check (owner_user_id = auth.uid());
create policy "users can delete owned workspaces"
  on public.canvas_workspaces for delete to authenticated
  using (owner_user_id = auth.uid());

revoke all on public.canvas_workspaces from anon;
grant select, insert, update, delete on public.canvas_workspaces to authenticated;

drop policy if exists "prototype can read canvas documents" on public.canvas_documents;
drop policy if exists "prototype can create canvas documents" on public.canvas_documents;
drop policy if exists "prototype can update canvas documents" on public.canvas_documents;
drop policy if exists "prototype can delete canvas documents" on public.canvas_documents;

create policy "users can read documents in owned or legacy workspaces"
  on public.canvas_documents for select to authenticated
  using (exists (
    select 1 from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (workspace.owner_user_id = auth.uid() or workspace.owner_user_id is null)
  ));
create policy "users can create documents in owned workspaces"
  on public.canvas_documents for insert to authenticated
  with check (exists (
    select 1 from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and workspace.owner_user_id = auth.uid()
  ));
create policy "users can update documents in owned or legacy workspaces"
  on public.canvas_documents for update to authenticated
  using (exists (
    select 1 from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (workspace.owner_user_id = auth.uid() or workspace.owner_user_id is null)
  ))
  with check (exists (
    select 1 from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (workspace.owner_user_id = auth.uid() or workspace.owner_user_id is null)
  ));
create policy "users can delete documents in owned or legacy workspaces"
  on public.canvas_documents for delete to authenticated
  using (exists (
    select 1 from public.canvas_workspaces as workspace
    where workspace.id = canvas_documents.workspace_id
      and (workspace.owner_user_id = auth.uid() or workspace.owner_user_id is null)
  ));

revoke all on public.canvas_documents from anon;
grant select, insert, update, delete on public.canvas_documents to authenticated;
revoke execute on function public.save_canvas_document(uuid, jsonb, integer) from anon;
grant execute on function public.save_canvas_document(uuid, jsonb, integer) to authenticated;

drop policy if exists "prototype can read canvas assets" on storage.objects;
drop policy if exists "prototype can upload canvas assets" on storage.objects;
drop policy if exists "prototype can replace canvas assets" on storage.objects;
drop policy if exists "prototype can delete canvas assets" on storage.objects;

create policy "authenticated users can read canvas assets"
  on storage.objects for select to authenticated
  using (bucket_id = 'canvas-originals');
create policy "authenticated users can upload canvas assets"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'canvas-originals');
create policy "authenticated users can replace canvas assets"
  on storage.objects for update to authenticated
  using (bucket_id = 'canvas-originals') with check (bucket_id = 'canvas-originals');
create policy "authenticated users can delete canvas assets"
  on storage.objects for delete to authenticated
  using (bucket_id = 'canvas-originals');