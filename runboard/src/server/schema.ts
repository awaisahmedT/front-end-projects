export const SCHEMA = `
create table if not exists users (
  id serial primary key,
  email text not null unique,
  name text not null,
  role text not null check (role in ('admin','tester','viewer')),
  password_hash text not null
);
create table if not exists test_cases (
  id serial primary key,
  title text not null,
  suite text not null,
  priority text not null check (priority in ('high','medium','low')),
  steps text not null default ''
);
create table if not exists runs (
  id serial primary key,
  name text not null,
  environment text not null,
  created_by int not null references users(id),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table if not exists results (
  run_id int not null references runs(id) on delete cascade,
  case_id int not null references test_cases(id),
  status text not null default 'untested' check (status in ('untested','passed','failed','blocked')),
  note text not null default '',
  updated_by int references users(id),
  updated_at timestamptz,
  primary key (run_id, case_id)
);
create index if not exists results_failed_by_case on results (case_id) where status = 'failed';
`;
