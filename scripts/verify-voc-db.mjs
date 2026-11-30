import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

export async function verifyVocDatabase({sql, asUser, userA, userC, vite, parallelSql}) {
  const workspaces = () => sql('select jsonb_agg(to_jsonb(w) order by user_id) from individualsavingflow.user_workspaces w');
  const before = workspaces();
  assert.notEqual(before, '', 'workspace preservation needs existing rows to compare');
  sql(`set role migration_admin; ${await readFile(new URL('../supabase/migrations/202611300001_isf_voc_feedback.sql', import.meta.url), 'utf8')}`);
  assert.equal(workspaces(), before, 'migration leaves every workspace unchanged');

  const text = value => value === null ? 'null' : `'${String(value).replaceAll("'", "''")}'`;
  const array = value => value === null ? 'null::text[]' : value.length === 0 ? "'{}'::text[]"
    : `array[${value.map(item => Array.isArray(item) ? `array[${item.map(text)}]` : text(item))}]::text[]`;
  const get = (user = userA) => JSON.parse(sql(asUser('select individualsavingflow.get_my_voc_feedback()', user)) || 'null');
  const submitSql = (needs, note = '', user = userA) => asUser(`select individualsavingflow.submit_voc_feedback(${array(needs)},${text(note)})`, user);
  const submit = (...args) => JSON.parse(sql(submitSql(...args)));
  const row = user => sql(`select to_jsonb(v) from individualsavingflow.voc_feedback v where user_id='${user}'`);

  // TS and SQL must accept exactly the same selections.
  const {parseVocFeedback, parseVocNeedIds, normalizeVocNote, VOC_NEED_IDS} = await vite.ssrLoadModule('/src/voc/domain/voc.ts');
  const all = [...VOC_NEED_IDS];
  const selections = [...all.map(need => [need]), all, [...all].reverse(), ['goal_simulation', 'cashflow_map'], null, [], [''], ['unknown'],
    ['CASHFLOW_MAP'], [' cashflow_map'], [null], ['cashflow_map', null], ['cashflow_map', 'cashflow_map'], ['cashflow_map', 'unknown'],
    [...all, 'cashflow_map'], [...all, 'unknown'], [['cashflow_map'], ['monthly_checkin']], [['cashflow_map', 'monthly_checkin']]];
  for (const value of selections) {
    const valid = parseVocNeedIds(value) !== null;
    assert.equal(sql(`select individualsavingflow_private.valid_voc_needs(${array(value)})`), valid ? 't' : 'f', `selection parity: ${JSON.stringify(value)}`);
    if (!valid) assert.equal(submit(value).status, 'invalid', `selection rejected: ${JSON.stringify(value)}`);
  }

  assert.equal(get(), null);
  const first = submit(['cashflow_map', 'goal_simulation'], ' 첫 의견 ');
  assert.equal(first.status, 'saved'); assert.ok(parseVocFeedback(first.feedback));
  assert.deepEqual(first.feedback.selectedNeeds, ['cashflow_map', 'goal_simulation']); assert.equal(first.feedback.note, '첫 의견');
  assert.deepEqual(get(), first.feedback); assert.ok(!JSON.stringify(first).includes(userA));
  const createdAt = sql(`select created_at from individualsavingflow.voc_feedback where user_id='${userA}'`);
  const retry = submit(['cashflow_map', 'goal_simulation'], '첫 의견');
  assert.deepEqual({...retry.feedback, updatedAt: ''}, {...first.feedback, updatedAt: ''}, 'a retry keeps the same single response');
  const lines = '한 줄\r\n\n두 줄\r세 줄\n';
  const updated = submit(['monthly_checkin'], lines);
  assert.equal(updated.feedback.note, '한 줄 두 줄 세 줄'); assert.equal(updated.feedback.note, normalizeVocNote(lines));
  assert.ok(Date.parse(updated.feedback.updatedAt) >= Date.parse(first.feedback.updatedAt));
  assert.equal(sql('select count(*) from individualsavingflow.voc_feedback'), '1', 'one row per account');
  assert.equal(sql(`select created_at from individualsavingflow.voc_feedback where user_id='${userA}'`), createdAt);
  assert.equal(submit(['monthly_checkin'], null).feedback.note, '');
  assert.equal(JSON.parse(sql(asUser("select individualsavingflow.submit_voc_feedback(array['monthly_checkin'])"))).feedback.note, '', 'note is optional');
  assert.equal(submit(['monthly_checkin'], '😀'.repeat(300)).status, 'saved', 'length counts characters');
  assert.equal(submit(['monthly_checkin'], "'); drop table x; --<b>").feedback.note, "'); drop table x; --<b>");

  const kept = row(userA);
  for (const note of ['가'.repeat(301), '탭\t문자', '\u0001', '지움\u007f']) assert.equal(submit(['monthly_checkin'], note).status, 'invalid');
  assert.equal(row(userA), kept, 'invalid input never changes the saved response');

  // Two accounts, then the RPC owner itself, stay inside their own row.
  assert.equal(get(userC), null);
  assert.equal(submit(['actual_portfolio'], 'C 의견', userC).status, 'saved');
  assert.equal(row(userA), kept); assert.equal(get(userC).note, 'C 의견'); assert.deepEqual(get().selectedNeeds, ['monthly_checkin']);
  const asOwner = statement => sql(asUser(statement, userA, 'isf_voc_rpc_owner'));
  assert.equal(asOwner('select string_agg(user_id::text, \',\') from individualsavingflow.voc_feedback'), userA);
  assert.equal(asOwner(`with changed as (update individualsavingflow.voc_feedback set note='x' where user_id='${userC}' returning 1) select count(*) from changed`), '0');
  assert.throws(() => asOwner(`insert into individualsavingflow.voc_feedback(user_id,selected_needs) values('${randomUUID()}',array['cashflow_map'])`), /row-level security/);
  assert.throws(() => asOwner('delete from individualsavingflow.voc_feedback'), /permission denied/);
  assert.equal(sql(asUser('select count(*) from individualsavingflow.voc_feedback', null, 'isf_voc_rpc_owner')), '0');
  assert.equal(sql('set role isf_voc_count_owner; select count(*) from individualsavingflow.voc_feedback'), '2');
  for (const column of ['user_id', 'selected_needs', 'note', 'updated_at']) {
    assert.throws(() => sql(`set role isf_voc_count_owner; select ${column} from individualsavingflow.voc_feedback`), /permission denied/);
  }

  for (const role of ['anon', 'authenticated', 'service_role']) {
    for (const statement of ['select * from individualsavingflow.voc_feedback', 'delete from individualsavingflow.voc_feedback',
      "update individualsavingflow.voc_feedback set note='stolen'", `insert into individualsavingflow.voc_feedback(user_id,selected_needs) values('${userA}',array['cashflow_map'])`,
      "select individualsavingflow_private.valid_voc_needs(array['cashflow_map'])", 'select individualsavingflow_private.voc_feedback_count()']) {
      assert.throws(() => sql(asUser(statement, userA, role)), /permission denied/);
    }
  }
  const rpcs = ['individualsavingflow.get_my_voc_feedback()', 'individualsavingflow.submit_voc_feedback(text[],text)'];
  for (const name of rpcs) for (const [role, expected] of [['anon', 'f'], ['service_role', 'f'], ['authenticated', 't']]) {
    assert.equal(sql(`select has_function_privilege('${role}','${name}','execute')`), expected);
  }
  for (const statement of ['select individualsavingflow.get_my_voc_feedback()', "select individualsavingflow.submit_voc_feedback(array['cashflow_map'],'')"]) {
    for (const role of ['anon', 'service_role']) assert.throws(() => sql(asUser(statement, userA, role)), /permission denied/);
    assert.throws(() => sql(asUser(statement, null)), /authentication required/);
  }
  assert.equal(sql("select count(*) from pg_roles where rolname in ('isf_voc_rpc_owner','isf_voc_count_owner') and not (rolcanlogin or rolinherit or rolbypassrls or rolsuper or rolcreaterole)"), '2');
  assert.equal(sql("select relrowsecurity and relforcerowsecurity from pg_class where oid='individualsavingflow.voc_feedback'::regclass"), 't');
  assert.equal(sql(`select count(*) from pg_proc p where p.oid in (${rpcs.map(name => `'${name}'::regprocedure`)}) and p.prosecdef
    and p.proowner='isf_voc_rpc_owner'::regrole and p.proconfig @> array['search_path=""']`), '2');
  assert.equal(sql(`select count(*) from pg_proc p where p.oid='individualsavingflow_private.voc_feedback_count()'::regprocedure and p.prosecdef
    and p.proowner='isf_voc_count_owner'::regrole and p.proconfig @> array['search_path=""']`), '1');
  for (const role of ['isf_voc_rpc_owner', 'isf_voc_count_owner']) {
    assert.equal(sql(`select has_table_privilege('${role}','individualsavingflow.user_workspaces','select,insert,update,delete')`), 'f');
    assert.throws(() => sql(`set role ${role}; select * from individualsavingflow.user_workspaces`), /permission denied/);
    for (const schema of ['individualsavingflow', 'individualsavingflow_private']) assert.equal(sql(`select has_schema_privilege('${role}','${schema}','create')`), 'f');
    assert.equal(sql(`select coalesce(string_agg(c.relname,','),'') from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname in ('individualsavingflow','individualsavingflow_private') and c.relkind in ('r','v','m','p') and c.relname<>'voc_feedback'
      and has_any_column_privilege('${role}',c.oid,'select,insert,update')`), '', `${role} reaches no other ISF table`);
  }

  const temp = randomUUID(); sql(`insert into auth.users(id) values('${temp}')`);
  assert.equal(submit(['cashflow_map'], '', temp).status, 'saved');
  sql(`delete from auth.users where id='${temp}'`);
  assert.equal(row(temp), '', 'feedback follows account deletion');

  // The cap is global although RLS shows each caller only their own row.
  const newcomers = [randomUUID(), randomUUID(), randomUUID()];
  sql(`insert into auth.users(id) select unnest(array['${newcomers.join("','")}']::uuid[]);
    with filler as (insert into auth.users(id) select gen_random_uuid() from generate_series(1,4997) returning id)
      select count(*) from filler;`);
  sql(`insert into individualsavingflow.voc_feedback(user_id,selected_needs)
    select id,array['cashflow_map'] from auth.users where id <> all(array['${[userA, userC, ...newcomers].join("','")}']::uuid[]) limit 4997`);
  assert.equal(sql('select count(*) from individualsavingflow.voc_feedback'), '4999');
  const race = await Promise.all(newcomers.slice(0, 2).map(user => parallelSql(submitSql(['cashflow_map'], '', user))));
  assert.deepEqual(race.map(result => result.status).sort(), ['full', 'saved'], 'concurrent newcomers cannot exceed the cap');
  assert.equal(submit(['cashflow_map'], '', newcomers[2]).status, 'full'); assert.equal(get(newcomers[2]), null);
  assert.equal(submit(['goal_simulation'], '상한에서도 수정', userC).feedback.note, '상한에서도 수정');
  assert.equal(sql('select count(*) from individualsavingflow.voc_feedback'), '5000');
  assert.match(sql("select prosrc from pg_proc where oid='individualsavingflow.submit_voc_feedback(text[],text)'::regprocedure"), /pg_database_size\(current_database\(\)\) >= 400::bigint \* 1024 \* 1024/);
  assert.equal(workspaces(), before, 'feedback never changes a workspace');
  console.log('PASS: VoC TS/SQL selection parity, own-row RLS and two-account isolation, role/RPC privileges, normalization, invalid rejection, cascade, concurrent global 5000-row cap, unchanged workspaces.');
}
