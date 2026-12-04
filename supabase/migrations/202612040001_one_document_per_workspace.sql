create or replace function public.prevent_duplicate_workspace_document()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.workspace_id is null then
    return new;
  end if;

  perform 1
  from public.canvas_workspaces
  where id = new.workspace_id
  for update;

  if exists (
    select 1
    from public.canvas_documents
    where workspace_id = new.workspace_id
      and id <> new.id
  ) then
    raise exception 'canvas_workspace_document_exists'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

create trigger canvas_documents_one_per_workspace
before insert or update of workspace_id on public.canvas_documents
for each row
execute function public.prevent_duplicate_workspace_document();