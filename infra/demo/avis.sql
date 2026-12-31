-- Avis de démonstration : huit comptes fictifs, sans mot de passe valable et désactivés, notent les joueurs connus et les jeunes.
-- Ils servent à montrer la moyenne des autres à côté de sa propre note. Rien ici ne vient de vrais utilisateurs.
-- Peut être relancé : les avis de démonstration sont remplacés.
--   docker compose exec -T postgres psql -U scouthub -d scouthub < infra/demo/avis.sql
\set ON_ERROR_STOP on
begin;

insert into users (email, password_hash, full_name, role, enabled)
select 'demo' || i || '@demo.scouthub.test', '!', 'Démonstration ' || i, 'SCOUT', false from generate_series(1, 8) i
on conflict (email) do nothing;

delete from observations o using users u where u.id = o.author_id and u.email like 'demo%@demo.scouthub.test';

-- each mark starts from what he does on the pitch and what he is worth, among the players of his line; then every account has its own eye
with ranked as (
    select p.id, p.name, p.market_value_eur, coalesce(p.birth_date, make_date(p.birth_year, 7, 1)) as born,
           percent_rank() over (partition by p.position order by p.dribbles_p90 + p.prog_carries_p90 / 4) as technique,
           percent_rank() over (partition by p.position order by p.assists_p90 * 8 + p.prog_passes_p90)   as vision,
           percent_rank() over (partition by p.position order by coalesce(p.height_cm, 181) + p.minutes / 400.0)  as physique,
           percent_rank() over (partition by p.position order by p.minutes)                                as mental,
           percent_rank() over (partition by p.position order by p.prog_carries_p90)                       as speed,
           percent_rank() over (partition by p.position order by p.market_value_eur nulls first)            as fame
    from players p
    where p.xg_p90 is not null and p.position <> 'Goalkeeper' and p.stats_season = (select max(stats_season) from players)
), chosen as (
    (select * from ranked order by market_value_eur desc nulls last limit 90)
    union
    (select * from ranked where born > current_date - interval '22 years')
), votes as (
    select c.*, u.id as author, u.email, abs(hashtext(c.id || u.email)) as seed
    from chosen c join users u on u.email like 'demo%@demo.scouthub.test'
)
insert into observations (client_id, author_id, player_id, player_name, seen_at, technique, vision, physique, mental, speed, verdict, note)
select gen_random_uuid(), author, id, name, timestamptz '2026-12-01 20:00+00' + (seed % 27) * interval '1 day',
       greatest(1, least(5, round(2.1 + 1.2 * fame + 1.3 * technique + (abs(hashtext(seed || 't')) % 200 - 100) / 110.0))),
       greatest(1, least(5, round(2.1 + 1.2 * fame + 1.3 * vision    + (abs(hashtext(seed || 'v')) % 200 - 100) / 110.0))),
       greatest(1, least(5, round(2.1 + 1.2 * fame + 1.3 * physique  + (abs(hashtext(seed || 'p')) % 200 - 100) / 110.0))),
       greatest(1, least(5, round(2.1 + 1.2 * fame + 1.3 * mental    + (abs(hashtext(seed || 'm')) % 200 - 100) / 110.0))),
       greatest(1, least(5, round(2.1 + 1.2 * fame + 1.3 * speed     + (abs(hashtext(seed || 's')) % 200 - 100) / 110.0))),
       case when seed % 3 = 0 then 'SIGN' else 'FOLLOW' end, 'Avis de démonstration'
from votes
where seed % 10 < 7;  -- nobody has seen everybody

commit;
select count(*) as avis, count(distinct player_id) as joueurs from observations o join users u on u.id = o.author_id where u.email like 'demo%';
