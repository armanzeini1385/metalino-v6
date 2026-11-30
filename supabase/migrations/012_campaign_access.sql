begin;
-- Add restrictive gates; retain the existing permissive policies and ACLs for rollback.
create or replace function public.ls_campaign_owner(v uuid) returns boolean language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
 select public.ls_is_vendor_member(v) and exists(select 1 from public.ls_vendors s join public.ls_profiles p on p.id=s.owner_id where s.id=v and p.id=auth.uid() and p.role='vendor_owner')
$$;
revoke all on function public.ls_campaign_owner(uuid) from public,anon;
grant execute on function public.ls_campaign_owner(uuid) to authenticated;
drop policy if exists campaign_guest on public.ls_ad_campaigns;
create policy campaign_guest on public.ls_ad_campaigns as restrictive for all to anon using(false) with check(false);
drop policy if exists campaign_read on public.ls_ad_campaigns;
create policy campaign_read on public.ls_ad_campaigns as restrictive for select to authenticated using(public.ls_is_admin() or public.ls_is_vendor_member(vendor_id));
drop policy if exists campaign_create on public.ls_ad_campaigns;
create policy campaign_create on public.ls_ad_campaigns as restrictive for insert to authenticated with check(public.ls_is_admin() or (public.ls_campaign_owner(vendor_id) and status='draft' and metrics='{}'::jsonb));
drop policy if exists campaign_edit on public.ls_ad_campaigns;
create policy campaign_edit on public.ls_ad_campaigns as restrictive for update to authenticated using(public.ls_is_admin() or public.ls_campaign_owner(vendor_id)) with check(public.ls_is_admin() or public.ls_campaign_owner(vendor_id));
drop policy if exists campaign_remove on public.ls_ad_campaigns;
create policy campaign_remove on public.ls_ad_campaigns as restrictive for delete to authenticated using(public.ls_is_admin() or (public.ls_campaign_owner(vendor_id) and status='draft'));
create or replace function public.ls_campaign_change_guard() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if public.ls_is_admin() then return new; end if;
 if tg_op='INSERT' then new.created_at:=now(); return new; end if;
 if old.vendor_id<>new.vendor_id or old.id<>new.id or old.created_at<>new.created_at or old.metrics<>new.metrics then raise exception 'Protected campaign fields'; end if;
 if old.status='draft' and new.status='draft' then return new; end if;
 if ((old.status='draft' and new.status='pending') or (old.status='active' and new.status='paused')) and (to_jsonb(old)-'status')=(to_jsonb(new)-'status') then return new; end if;
 raise exception 'Campaign transition denied';
end $$;
revoke all on function public.ls_campaign_change_guard() from public,anon,authenticated;
drop trigger if exists ls_campaign_change_guard on public.ls_ad_campaigns;
create trigger ls_campaign_change_guard before insert or update on public.ls_ad_campaigns for each row execute function public.ls_campaign_change_guard();
commit;
