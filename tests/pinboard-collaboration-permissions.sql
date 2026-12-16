-- Execute only on the disposable fixture plus the proposed collaboration schema.
set role authenticated;
do $$
declare
 a uuid:='11111111-1111-4111-8111-111111111111';
 b uuid:='22222222-2222-4222-8222-222222222222';
 c uuid:='33333333-3333-4333-8333-333333333333';
 d uuid:='44444444-4444-4444-8444-444444444444';
 e uuid:='55555555-5555-4555-8555-555555555555';
 id uuid; bi uuid; ci uuid; di uuid; r jsonb; notes jsonb; changed jsonb; rev bigint;
begin
 perform set_config('pinboard.test_uid',a::text,true);
 notes:='[{"id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","title":"Planning","text":"Initial","color":"green","tag":"Work"}]'::jsonb;
 changed:=jsonb_set(notes,'{0,text}','"Updated"'::jsonb);
 r:=public.kypyn_pinboard_collab('create',p_title=>'Shared planning',p_notes=>notes);id:=(r->>'id')::uuid;
 if not (r->>'ok')::boolean or id is null then raise exception 'create failed';end if;
 begin
  perform 1 from kypy_private.kypyn_pin_boards;raise exception 'table read unexpectedly allowed';
 exception when insufficient_privilege then null;end;
 begin
  perform public.kypyn_pinboard_collab('create',p_title=>'Private attachment forbidden',p_notes=>jsonb_set(notes,'{0,pinImage}','{"kind":"cloud","name":"private"}'::jsonb));raise exception 'private metadata accepted';
 exception when invalid_parameter_value then null;end;
 r:=public.kypyn_pinboard_collab('invite',p_board=>id,p_email=>'viewer@example.invalid',p_role=>'viewer');
 if not (r->>'ok')::boolean then raise exception 'viewer invitation failed';end if;
 perform public.kypyn_pinboard_collab('invite',p_board=>id,p_email=>'editor@example.invalid',p_role=>'editor');
 perform public.kypyn_pinboard_collab('invite',p_board=>id,p_email=>'other@example.invalid',p_role=>'viewer');
 r:=public.kypyn_pinboard_collab('detail',p_board=>id);
 select (x->>'id')::uuid into bi from jsonb_array_elements(r->'invites') x where x->>'email'='viewer@example.invalid';
 select (x->>'id')::uuid into ci from jsonb_array_elements(r->'invites') x where x->>'email'='editor@example.invalid';
 select (x->>'id')::uuid into di from jsonb_array_elements(r->'invites') x where x->>'email'='other@example.invalid';
 perform public.kypyn_pinboard_collab('revoke_invite',p_board=>id,p_invite=>di);
 perform set_config('pinboard.test_uid',d::text,true);
 if jsonb_array_length(public.kypyn_pinboard_collab('list'))<>0 or jsonb_array_length(public.kypyn_pinboard_collab('inbox'))<>0 then raise exception 'unrelated user can enumerate boards/invites';end if;
 begin
  perform public.kypyn_pinboard_collab('accept',p_invite=>bi);raise exception 'wrong email accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform public.kypyn_pinboard_collab('accept',p_invite=>di);raise exception 'revoked invite accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform public.kypyn_pinboard_collab('detail',p_board=>id);raise exception 'unrelated user read board';
 exception when insufficient_privilege then null;end;
 perform set_config('pinboard.test_uid',b::text,true);
 if jsonb_array_length(public.kypyn_pinboard_collab('inbox'))<>1 then raise exception 'wrong inbox';end if;
 perform public.kypyn_pinboard_collab('accept',p_invite=>bi);
 r:=public.kypyn_pinboard_collab('detail',p_board=>id);
 if r->>'role'<>'viewer' or r->'board'->'notes'<>notes or jsonb_array_length(r->'members')<>0 then raise exception 'viewer access invalid';end if;
 begin
  perform public.kypyn_pinboard_collab('save',p_board=>id,p_revision=>1,p_title=>'Unauthorized',p_notes=>changed);raise exception 'viewer edited';
 exception when insufficient_privilege then null;end;
 begin
  perform public.kypyn_pinboard_collab('invite',p_board=>id,p_email=>'other@example.invalid',p_role=>'editor');raise exception 'viewer invited';
 exception when insufficient_privilege then null;end;
 perform set_config('pinboard.test_uid',c::text,true);
 perform public.kypyn_pinboard_collab('accept',p_invite=>ci);
 r:=public.kypyn_pinboard_collab('save',p_board=>id,p_revision=>1,p_title=>'Shared planning',p_notes=>changed);
 if not (r->>'ok')::boolean or (r->>'revision')::bigint<>2 then raise exception 'editor save failed';end if;
 r:=public.kypyn_pinboard_collab('save',p_board=>id,p_revision=>1,p_title=>'Stale',p_notes=>notes);
 if not (r->>'conflict')::boolean then raise exception 'stale edit not rejected';end if;
 r:=public.kypyn_pinboard_collab('version',p_board=>id,p_revision=>1);
 if r->'notes'<>notes then raise exception 'old content missing';end if;
 perform set_config('pinboard.test_uid',b::text,true);
 if (public.kypyn_pinboard_collab('snapshot',p_board=>id)->'board'->'notes')<>changed then raise exception 'viewer cannot see saved update';end if;
 begin
  perform public.kypyn_pinboard_collab('version',p_board=>id,p_revision=>1);raise exception 'viewer read version';
 exception when insufficient_privilege then null;end;
 perform set_config('pinboard.test_uid',a::text,true);
 perform public.kypyn_pinboard_collab('set_role',p_board=>id,p_member=>c,p_role=>'viewer');
 perform set_config('pinboard.test_uid',c::text,true);
 begin
  perform public.kypyn_pinboard_collab('save',p_board=>id,p_revision=>2,p_title=>'Downgraded',p_notes=>notes);raise exception 'downgraded editor saved';
 exception when insufficient_privilege then null;end;
 perform set_config('pinboard.test_uid',a::text,true);
 perform public.kypyn_pinboard_collab('remove_member',p_board=>id,p_member=>b);
 perform set_config('pinboard.test_uid',b::text,true);
 begin
  perform public.kypyn_pinboard_collab('snapshot',p_board=>id);raise exception 'removed member still sees board';
 exception when insufficient_privilege then null;end;
 perform set_config('pinboard.test_uid',e::text,true);
 begin
  perform public.kypyn_pinboard_collab('list');raise exception 'unverified account allowed';
 exception when insufficient_privilege then null;end;
 perform set_config('pinboard.test_uid',a::text,true);
 rev:=2;
 for i in 1..22 loop
  r:=public.kypyn_pinboard_collab('save',p_board=>id,p_revision=>rev,p_title=>'Revision '||i,p_notes=>changed);
  rev:=(r->>'revision')::bigint;
 end loop;
 r:=public.kypyn_pinboard_collab('detail',p_board=>id);
 if jsonb_array_length(r->'versions')<>20 or jsonb_array_length(r->'activity')<1 then raise exception 'version retention or activity invalid';end if;
 raise notice 'PASS board access, verified invitations, viewer/editor enforcement, revision conflict, history retention, revocation, private metadata rejection';
end $$;
reset role;
set role anon;
do $$ begin
 begin perform public.kypyn_pinboard_collab('list');raise exception 'anonymous endpoint allowed';
 exception when insufficient_privilege then raise notice 'PASS anonymous API denied';end;
end $$;
reset role;
