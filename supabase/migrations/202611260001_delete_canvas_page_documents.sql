create policy "prototype can delete canvas documents"
  on public.canvas_documents for delete to anon, authenticated using (true);
grant delete on public.canvas_documents to anon, authenticated;

create policy "prototype can delete canvas assets"
  on storage.objects for delete to anon, authenticated
  using (bucket_id = 'canvas-originals');