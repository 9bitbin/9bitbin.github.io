-- 3D room map: people count and last-7-days activity for the rooms you're in. Safe to run twice.
-- Run in Supabase > SQL Editor > New query.
--
-- Privacy: only returns rooms the signed-in person is in. Private messages (to_id is set) are never
-- counted, so nobody can tell from a planet's size or lights that other people are messaging privately.
-- Scheduled notes don't count until they're visible.

create or replace function public.planet_rooms()
returns table (id uuid, name text, locked boolean, member_count integer, activity_7d integer)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select
    b.id,
    coalesce(b.name, 'Unnamed room') as name,
    coalesce(b.locked, false) as locked,
    (select count(*)::int from public.board_members m where m.board_id = b.id) as member_count,
    (
      (select count(*) from public.messages x
         where x.board_id = b.id and x.created_at > now() - interval '7 days'
           and x.to_id is null)  -- group messages only, never private ones
    + (select count(*) from public.replies x
         where x.board_id = b.id and x.created_at > now() - interval '7 days')
    + (select count(*) from public.notes x
         where x.board_id = b.id and x.created_at > now() - interval '7 days'
           and (x.show_at is null or x.show_at <= now()))
    + (select count(*) from public.strokes x
         where x.board_id = b.id and x.created_at > now() - interval '7 days')
    )::int as activity_7d
  from public.boards b
  where exists (
    select 1 from public.board_members me
    where me.board_id = b.id and me.user_id = auth.uid()
  )
  limit 50;
$$;

revoke all on function public.planet_rooms() from public, anon;
grant execute on function public.planet_rooms() to authenticated;
