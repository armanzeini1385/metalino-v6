-- Rollback 071: حذف کامل استودیوی محتوا
-- نکته: اگر در سبد content-media فایلی بارگذاری شده باشد، سبد حذف نمی‌شود و فقط سیاست دسترسی برداشته می‌شود.
begin;

drop function if exists public.ls_content_channel_set_071(text, boolean, text, text);
drop function if exists public.ls_content_job_mark_071(uuid, text, text, text);
drop function if exists public.ls_content_job_authorize_071(uuid);
drop function if exists public.ls_content_job_queue_071(uuid);
drop function if exists public.ls_content_job_save_071(jsonb);
drop function if exists public.ls_content_studio_071();

drop policy if exists ls_content_media_upload_071 on storage.objects;

do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'content-media') then
    raise notice 'Bucket content-media contains objects; left in place. Remove them manually before deleting the bucket.';
  else
    delete from storage.buckets where id = 'content-media';
  end if;
end $$;

drop table if exists public.ls_content_jobs_071;
drop table if exists public.ls_content_channels_071;

delete from public.ls_role_permissions_053
where module_key = 'marketing.content' and role in ('admin', 'operations')
  and action in ('view', 'create', 'edit', 'publish');

commit;
