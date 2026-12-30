-- Keep published global Courses attached to a published Programme.
-- Prevent Programme status changes that would invalidate published Course membership.

create or replace function public.learnora_protect_published_course_programme_link()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
    v_course_status text;
    v_programme_status text;
begin
    select status into v_course_status
      from public.learnora_courses
     where id = old.course_id
     for key share;

    if v_course_status = 'published' then
        if tg_op = 'DELETE' then
            raise exception 'A published global Course cannot be removed from its Programme';
        end if;

        select status into v_programme_status
          from public.learnora_catalogue_programmes
         where id = new.programme_id;

        if v_programme_status is distinct from 'published' then
            raise exception 'A published global Course must remain assigned to a published Programme';
        end if;
    end if;

    if tg_op = 'DELETE' then
        return old;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_protect_published_course_programme_link
    on public.learnora_catalogue_programme_courses;
create trigger trg_protect_published_course_programme_link
before delete or update of programme_id
on public.learnora_catalogue_programme_courses
for each row execute function public.learnora_protect_published_course_programme_link();

create or replace function public.learnora_protect_programme_with_published_courses()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
    if old.status = 'published'
       and new.status is distinct from 'published'
       and exists (
           select 1
             from public.learnora_catalogue_programme_courses pc
             join public.learnora_courses c on c.id = pc.course_id
            where pc.programme_id = old.id
              and c.status = 'published'
       ) then
        raise exception 'A Programme with published Courses cannot be unpublished or archived';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_protect_programme_with_published_courses
    on public.learnora_catalogue_programmes;
create trigger trg_protect_programme_with_published_courses
before update of status
on public.learnora_catalogue_programmes
for each row execute function public.learnora_protect_programme_with_published_courses();

revoke all on function public.learnora_protect_published_course_programme_link() from public, anon, authenticated;
revoke all on function public.learnora_protect_programme_with_published_courses() from public, anon, authenticated;
