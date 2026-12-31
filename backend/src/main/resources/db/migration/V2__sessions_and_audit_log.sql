-- Goes up when a password changes or an account is closed. A session with an older number is over.
alter table app_user add column session_epoch integer not null default 0;

-- The tables of Spring Session 4.2, unchanged.
create table spring_session (
  primary_id            char(36) not null,
  session_id            char(36) not null,
  creation_time         bigint not null,
  last_access_time      bigint not null,
  max_inactive_interval int not null,
  expiry_time           bigint not null,
  principal_name        varchar(100),
  constraint spring_session_pk primary key (primary_id)
);
create unique index spring_session_ix1 on spring_session (session_id);
create index spring_session_ix2 on spring_session (expiry_time);
create index spring_session_ix3 on spring_session (principal_name);

create table spring_session_attributes (
  session_primary_id char(36) not null,
  attribute_name     varchar(200) not null,
  attribute_bytes    bytea not null,
  constraint spring_session_attributes_pk primary key (session_primary_id, attribute_name),
  constraint spring_session_attributes_fk foreign key (session_primary_id)
    references spring_session (primary_id) on delete cascade
);

create table audit_event (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid not null references app_user,
  action      text not null,
  entity_type text not null,
  entity_id   uuid not null,
  details     jsonb not null default '{}'
);
create index audit_event_entity_idx on audit_event (entity_id, id);

create function reject_change() returns trigger language plpgsql as $$
begin
  raise exception 'Rows of % cannot be changed', tg_table_name using errcode = 'restrict_violation';
end $$;

create trigger audit_event_append_only before update or delete on audit_event
  for each row execute function reject_change();
create trigger audit_event_no_truncate before truncate on audit_event
  for each statement execute function reject_change();
