create table if not exists public.canvas_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.canvas_workspaces enable row level security;

create policy "prototype can read canvas workspaces"
  on public.canvas_workspaces for select to anon, authenticated using (true);
create policy "prototype can create canvas workspaces"
  on public.canvas_workspaces for insert to anon, authenticated with check (true);
create policy "prototype can update canvas workspaces"
  on public.canvas_workspaces for update to anon, authenticated using (true) with check (true);
grant select, insert, update on public.canvas_workspaces to anon, authenticated;

alter table public.canvas_documents
  add column workspace_id uuid references public.canvas_workspaces (id) on delete cascade;

-- Preserve existing shared links by placing each existing document in its own workspace.
insert into public.canvas_workspaces (id, name, created_at, updated_at)
select id, name, created_at, updated_at
from public.canvas_documents;

update public.canvas_documents
set workspace_id = id
where workspace_id is null;

alter table public.canvas_documents
  alter column workspace_id set not null;

create index if not exists canvas_documents_workspace_updated_at_idx
  on public.canvas_documents (workspace_id, updated_at desc);