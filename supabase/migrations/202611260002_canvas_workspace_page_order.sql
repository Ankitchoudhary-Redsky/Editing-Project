alter table public.canvas_workspaces
  add column if not exists page_order jsonb not null default '[]'::jsonb;

update public.canvas_workspaces as workspace
set page_order = coalesce(
  (
    select jsonb_agg(document.id order by document.created_at asc)
    from public.canvas_documents as document
    where document.workspace_id = workspace.id
  ),
  '[]'::jsonb
)
where workspace.page_order = '[]'::jsonb;