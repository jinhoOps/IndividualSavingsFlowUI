begin;
create role isf_voc_rpc_owner nologin noinherit nobypassrls;
-- Counts rows for the capacity cap. It can read created_at only, never who wrote what.
create role isf_voc_count_owner nologin noinherit nobypassrls;
do $$ begin
  execute format('grant isf_voc_rpc_owner to %I', current_user);
  execute format('grant isf_voc_count_owner to %I', current_user);
end $$;
grant usage on schema individualsavingflow, individualsavingflow_private to isf_voc_rpc_owner, isf_voc_count_owner;
grant create on schema individualsavingflow to isf_voc_rpc_owner;
grant create on schema individualsavingflow_private to isf_voc_count_owner;
grant execute on function individualsavingflow_private.request_uid() to isf_voc_rpc_owner;

create function individualsavingflow_private.valid_voc_needs(p_needs text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    p_needs is not null
    and array_ndims(p_needs) = 1
    and cardinality(p_needs) between 1 and 4
    -- A NULL element is never contained, so it is rejected here too.
    and p_needs <@ array['cashflow_map','monthly_checkin','actual_portfolio','goal_simulation']
    and (select count(distinct x) from unnest(p_needs) x) = cardinality(p_needs)
  , false)
$$;
revoke all on function individualsavingflow_private.valid_voc_needs(text[]) from public, anon, authenticated, service_role;
grant execute on function individualsavingflow_private.valid_voc_needs(text[]) to isf_voc_rpc_owner;

create table individualsavingflow.voc_feedback (
  user_id uuid primary key references auth.users(id) on delete cascade,
  selected_needs text[] not null check (individualsavingflow_private.valid_voc_needs(selected_needs)),
  note text not null default '' check (length(note) <= 300 and note !~ '[[:cntrl:]]'),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table individualsavingflow.voc_feedback enable row level security;
alter table individualsavingflow.voc_feedback force row level security;
revoke all on individualsavingflow.voc_feedback from public, anon, authenticated, service_role;
grant select, insert, update on individualsavingflow.voc_feedback to isf_voc_rpc_owner;
grant select (created_at) on individualsavingflow.voc_feedback to isf_voc_count_owner;
create policy voc_read on individualsavingflow.voc_feedback for select to isf_voc_rpc_owner using (user_id = (select individualsavingflow_private.request_uid()));
create policy voc_insert on individualsavingflow.voc_feedback for insert to isf_voc_rpc_owner with check (user_id = (select individualsavingflow_private.request_uid()));
create policy voc_update on individualsavingflow.voc_feedback for update to isf_voc_rpc_owner using (user_id = (select individualsavingflow_private.request_uid())) with check (user_id = (select individualsavingflow_private.request_uid()));
create policy voc_count on individualsavingflow.voc_feedback for select to isf_voc_count_owner using (true);

-- RLS limits isf_voc_rpc_owner to the caller's own row, so it cannot count the table itself.
create function individualsavingflow_private.voc_feedback_count() returns bigint
language sql volatile security definer set search_path = '' as $$
  select count(*) from individualsavingflow.voc_feedback
$$;
alter function individualsavingflow_private.voc_feedback_count() owner to isf_voc_count_owner;
revoke all on function individualsavingflow_private.voc_feedback_count() from public, anon, authenticated, service_role;
grant execute on function individualsavingflow_private.voc_feedback_count() to isf_voc_rpc_owner;

create function individualsavingflow.get_my_voc_feedback() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := individualsavingflow_private.request_uid();
begin
  if uid is null then raise exception 'authentication required' using errcode='28000'; end if;
  return (select jsonb_build_object('selectedNeeds',selected_needs,'note',note,'updatedAt',updated_at)
    from individualsavingflow.voc_feedback where user_id=uid);
end $$;

create function individualsavingflow.submit_voc_feedback(p_selected_needs text[], p_note text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := individualsavingflow_private.request_uid();
  v_note text;
  saved individualsavingflow.voc_feedback;
begin
  if uid is null then raise exception 'authentication required' using errcode='28000'; end if;
  v_note := btrim(regexp_replace(coalesce(p_note,''), E'[\\r\\n]+', ' ', 'g'));
  if not individualsavingflow_private.valid_voc_needs(p_selected_needs) or length(v_note) > 300 or v_note ~ '[[:cntrl:]]'
    then return jsonb_build_object('status','invalid'); end if;
  -- Serialize one account's submissions, including a retry after a lost response.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 1130));
  if not exists(select 1 from individualsavingflow.voc_feedback where user_id=uid) then
    -- One new row at a time, so concurrent accounts cannot pass the cap together.
    perform pg_advisory_xact_lock(1130, 1);
    if individualsavingflow_private.voc_feedback_count() >= 5000
      or pg_database_size(current_database()) >= 400::bigint * 1024 * 1024
      then return jsonb_build_object('status','full'); end if;
  end if;
  insert into individualsavingflow.voc_feedback(user_id,selected_needs,note) values(uid,p_selected_needs,v_note)
    on conflict (user_id) do update set selected_needs=excluded.selected_needs,note=excluded.note,updated_at=clock_timestamp()
    returning * into saved;
  return jsonb_build_object('status','saved','feedback',
    jsonb_build_object('selectedNeeds',saved.selected_needs,'note',saved.note,'updatedAt',saved.updated_at));
end $$;

alter function individualsavingflow.get_my_voc_feedback() owner to isf_voc_rpc_owner;
alter function individualsavingflow.submit_voc_feedback(text[],text) owner to isf_voc_rpc_owner;
revoke all on function individualsavingflow.get_my_voc_feedback(), individualsavingflow.submit_voc_feedback(text[],text) from public, anon, service_role;
grant execute on function individualsavingflow.get_my_voc_feedback(), individualsavingflow.submit_voc_feedback(text[],text) to authenticated;
revoke create on schema individualsavingflow from isf_voc_rpc_owner;
revoke create on schema individualsavingflow_private from isf_voc_count_owner;
commit;
