-- How many parts left the lot because of this decision. A part with two defects counts only for the first one.
alter table nonconformity add column quantity_removed integer;

-- Until now, every affected part of a scrap or return counted as removed, even beyond the size of the lot. The later
-- decisions are cut to what was left. What belongs to finished records is only completed here, not changed.
alter table nonconformity disable trigger nonconformity_protected;
update nonconformity n
set quantity_removed = greatest(0, least(n.quantity_affected, l.quantity - before.parts))
from lot l, (
  select id, coalesce(sum(quantity_affected) over (
           partition by lot_id order by closed_at, number rows between unbounded preceding and 1 preceding), 0) as parts
  from nonconformity
  where status = 'CLOSED' and disposition in ('SCRAP', 'RETURN')
) before
where before.id = n.id and l.id = n.lot_id;
alter table nonconformity enable trigger nonconformity_protected;

alter table nonconformity
  add constraint nonconformity_removed_when_closed
    check ((quantity_removed is not null) = (status = 'CLOSED' and disposition in ('SCRAP', 'RETURN'))),
  add constraint nonconformity_removed_of_affected check (quantity_removed between 0 and quantity_affected);

-- The lock on the lot makes two decisions at the same moment wait for each other. The second one then sees the first.
create function check_parts_removed() returns trigger language plpgsql as $$
declare
  lot_quantity integer;
  removed      bigint;
begin
  select quantity into lot_quantity from lot where id = new.lot_id for no key update;
  select coalesce(sum(quantity_removed), 0) into removed from nonconformity where lot_id = new.lot_id and id <> new.id;
  if removed + new.quantity_removed > lot_quantity then
    raise exception 'This would remove more parts than the lot has' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;
create trigger nonconformity_parts_removed before insert or update on nonconformity
  for each row when (new.quantity_removed is not null) execute function check_parts_removed();
