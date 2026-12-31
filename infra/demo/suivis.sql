-- Suivis de démonstration : chaque compte actif suit des joueurs et deux équipes, et retrouve leurs dernières nouvelles.
-- À la connexion suivante, un but puis des cartons passent en plein écran, sur le site et sur le téléphone. Les matchs sont réels.
-- Peut être relancé autant de fois que l'on veut : l'animation rejoue à chaque fois.
--   docker compose exec -T postgres psql -U scouthub -d scouthub < infra/demo/suivis.sql
\set ON_ERROR_STOP on
begin;

create temp table fans on commit drop as
    select id from users where enabled and email not like 'demo%@demo.scouthub.test';
create temp table chosen on commit drop as
    select id, club_id, market_value_eur from players
    where name in ('Trey Nyoni', 'Florian Wirtz', 'Erling Haaland', 'Charalampos Kostoulas', 'Lamine Yamal', 'Achraf Hakimi', 'Tyrone Mings', 'Alexis Mac Allister');

insert into watchlist (user_id, player_id, followed_value, seen_value)
select f.id, c.id, c.market_value_eur, c.market_value_eur from fans f cross join chosen c
on conflict (user_id, player_id) do nothing;

insert into club_follows (user_id, club_id)
select f.id, c.id from fans f cross join clubs c where c.name in ('Liverpool FC', 'FC Barcelona')
on conflict do nothing;

delete from alerts a using fans f where a.user_id = f.id and a.match_id is not null;
update alerts a set read_at = coalesce(read_at, now()) from fans f where a.user_id = f.id;

-- what comes next, and the last results of the teams
insert into alerts (user_id, player_id, kind, message, match_id, club_id, read_at, published_at)
select w.user_id, p.id, 'MATCH', p.name || ' joue bientôt : ' || h.name || ' - ' || v.name, m.id, p.club_id, now(), now()
from watchlist w join fans f on f.id = w.user_id join players p on p.id = w.player_id
join matches m on p.club_id in (m.home_club_id, m.away_club_id) join clubs h on h.id = m.home_club_id join clubs v on v.id = m.away_club_id
where m.home_goals is null and m.day between current_date and current_date + 3 and w.status <> 'DISMISSED'
order by m.day desc
on conflict do nothing;

insert into alerts (user_id, kind, message, match_id, club_id, read_at, published_at)
select cf.user_id, 'RESULT', h.name || ' ' || m.home_goals || ' - ' || m.away_goals || ' ' || v.name, m.id, cf.club_id, now(), now()
from club_follows cf join fans f on f.id = cf.user_id join matches m on cf.club_id in (m.home_club_id, m.away_club_id)
join clubs h on h.id = m.home_club_id join clubs v on v.id = m.away_club_id
where m.home_goals is not null and m.day >= current_date - 14
order by m.day
on conflict do nothing;

-- goals and cards: the freshest goal of the youngest scorer, one yellow and one red stay unread, the goal on top
with news as (
    select w.user_id, e.player_id, e.kind, e.minute, e.match_id, e.club_id, p.name, o.name as other, m.day,
           row_number() over (partition by w.user_id, e.kind
                              order by m.day desc, coalesce(p.birth_date, make_date(p.birth_year, 7, 1)) desc, e.minute desc) as place
    from match_events e
    join matches m on m.id = e.match_id
    join watchlist w on w.player_id = e.player_id
    join fans f on f.id = w.user_id
    join players p on p.id = e.player_id
    join clubs o on o.id = case when e.club_id = m.home_club_id then m.away_club_id else m.home_club_id end
    where m.day >= current_date - 14 and w.status <> 'DISMISSED'
)
insert into alerts (user_id, player_id, kind, message, match_id, minute, club_id, read_at, published_at)
select user_id, player_id, kind,
       name || case kind when 'GOAL' then ' a marqué' when 'YELLOW' then ' a pris un carton jaune' else ' a été expulsé' end
            || ' à la ' || minute || case when minute = 1 then 're' else 'e' end || ' minute contre ' || other,
       match_id, minute, club_id, case when place > 1 then now() end, now()
from news
order by place = 1, case when place = 1 then case kind when 'RED' then 1 when 'YELLOW' then 2 else 3 end end, day, minute
on conflict do nothing;

commit;

select u.email as compte, a.kind as nouvelle, a.message as detail
from alerts a join users u on u.id = a.user_id where a.read_at is null and a.match_id is not null order by u.email, a.id desc;
