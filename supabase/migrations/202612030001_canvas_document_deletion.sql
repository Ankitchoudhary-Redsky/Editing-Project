grant delete on public.canvas_documents to anon, authenticated;
grant delete on public.canvas_workspaces to anon, authenticated;

create policy "prototype can delete canvas documents"
  on public.canvas_documents for delete to anon, authenticated
  using (true);

create policy "prototype can delete empty canvas workspaces"
  on public.canvas_workspaces for delete to anon, authenticated
  using (
    not exists (
      select 1
      from public.canvas_documents
      where workspace_id = canvas_workspaces.id
    )
  );

create policy "prototype can delete canvas assets"
  on storage.objects for delete to anon, authenticated
  using (bucket_id = 'canvas-originals');