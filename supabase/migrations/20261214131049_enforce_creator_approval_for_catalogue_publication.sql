-- Preserve the existing Creator approval gate in the Programme-led catalogue.
-- Creator publishing/monetisation workflows remain deferred.

create or replace function public.learnora_require_catalogue_programme_before_publish()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
    v_programme_status text;
begin
    if new.organisation_id is null
       and new.ownership in ('learnora','creator')
       and new.status = 'published'
       and (tg_op = 'INSERT' or old.status is distinct from 'published') then

        select p.status into v_programme_status
          from public.learnora_catalogue_programme_courses pc
          join public.learnora_catalogue_programmes p on p.id = pc.programme_id
         where pc.course_id = new.id;

        if v_programme_status is distinct from 'published' then
            raise exception 'A global catalogue Course must belong to exactly one published Programme before publication';
        end if;

        if new.ownership = 'creator' and not exists (
            select 1 from public.learnora_creator_accounts ca
             where ca.id = new.creator_id and ca.status in ('approved','active')
        ) then
            raise exception 'Creator account approval is required before publishing a Creator Course';
        end if;
    end if;
    return new;
end;
$$;

create or replace function public.learnora_require_programme_courses_before_publish()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
    if new.status = 'published'
       and (tg_op = 'INSERT' or old.status is distinct from 'published')
       and not exists (
           select 1
             from public.learnora_catalogue_programme_courses pc
             join public.learnora_courses c on c.id = pc.course_id
             left join public.learnora_creator_accounts ca on ca.id = c.creator_id
            where pc.programme_id = new.id
              and c.organisation_id is null
              and (
                  c.ownership = 'learnora'
                  or (c.ownership = 'creator' and ca.status in ('approved','active'))
              )
       ) then
        raise exception 'A catalogue Programme must contain at least one publicly eligible global Course before publication';
    end if;
    return new;
end;
$$;

revoke all on function public.learnora_require_catalogue_programme_before_publish() from public, anon, authenticated;
revoke all on function public.learnora_require_programme_courses_before_publish() from public, anon, authenticated;