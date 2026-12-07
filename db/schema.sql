-- Phase 1 MVP schema (Postgres 14+).
-- Design rule: the engine is generic. Everything topic-specific lives in the
-- curriculum tables and the question bank, so a new topic is a data pack, not code.

create extension if not exists pgcrypto;

-- ---------- curriculum graph ----------
create table curriculum_pack (
  id            text primary key,              -- e.g. 'maths-srf'
  version       text not null,
  subject       text not null,                 -- 'Mathematics'
  unit          text not null,                 -- 'Sets, Relations and Functions'
  syllabus_refs text[] not null default '{}',
  class_start_level jsonb not null default '{}',   -- prior level by school class, e.g. {"Class 6": 1}
  published_at  timestamptz
);

create table level (
  pack_id text references curriculum_pack(id) on delete cascade,
  level   smallint not null check (level >= 1),
  label   text not null,
  short   text not null,
  hours_factor numeric(3,2) not null default 1,
  primary key (pack_id, level)
);

create table sub_topic (
  id              text primary key,            -- globally unique, e.g. 'srf.setop'
  pack_id         text not null references curriculum_pack(id) on delete cascade,
  name            text not null,
  min_level       smallint not null,
  max_level       smallint,                  -- foundation sub-topics stop early
  hours_per_level numeric(4,1) not null
);

-- Prerequisite edges. Phase 2 adds edges across packs and classes
-- (e.g. Class 7 algebra -> Class 11 functions).
create table prerequisite (
  sub_topic_id    text references sub_topic(id) on delete cascade,
  requires_id     text references sub_topic(id) on delete cascade,
  min_level       smallint not null default 1,  -- level of the prerequisite that is needed
  primary key (sub_topic_id, requires_id)
);

create table exam (
  id         text primary key,                 -- 'jm', 'ja', 'b12', ...
  name       text not null
);

-- Exam blueprint per pack: target level and weight (1-3) per sub-topic.
create table exam_blueprint (
  exam_id      text references exam(id),
  pack_id      text references curriculum_pack(id) on delete cascade,
  target_level smallint not null,
  unit_marks   smallint,
  primary key (exam_id, pack_id)
);
create table exam_weight (
  exam_id      text references exam(id),
  sub_topic_id text references sub_topic(id) on delete cascade,
  weight       smallint not null check (weight between 1 and 3),
  primary key (exam_id, sub_topic_id)
);

-- ---------- question bank with IRT tags ----------
create type item_status as enum ('draft', 'in_review', 'approved', 'retired');
create type item_source as enum ('claude_generated', 'claude_authored', 'teacher', 'pyq', 'imported');

create table item (
  id            text primary key,
  sub_topic_id  text not null references sub_topic(id),
  -- 3PL IRT parameters on the 6-level scale
  a             numeric(4,2) not null default 1.7,   -- discrimination
  b             numeric(4,2) not null,               -- difficulty on the pack's level scale (1 = Class 6 ... 9 = JEE Advanced)
  c             numeric(3,2) not null default 0.25,  -- guessing (4-option MCQ)
  calibrated_n  int not null default 0,              -- responses used in the last calibration
  stem          text not null,
  options       jsonb not null,                      -- array of strings (KaTeX allowed)
  answer_index  smallint not null,
  solution      text not null,
  tags          text[] not null default '{}',
  check_spec    jsonb,                               -- for computed items: kind + parameters, re-solved by check-bank
  status        item_status not null default 'draft',
  source        item_source not null,
  created_by    uuid,
  created_at    timestamptz not null default now()
);
create index item_pick on item (sub_topic_id, status, b);

-- Short notes shown before practice on each rung.
create table note (
  sub_topic_id text references sub_topic(id) on delete cascade,
  level        smallint not null,
  title        text not null,
  points       jsonb not null,                      -- array of strings
  example      text,
  primary key (sub_topic_id, level)
);

-- Review: automated checks run on every import; humans (or students) can flag or fix.
create table item_review (
  id         uuid primary key default gen_random_uuid(),
  item_id    text not null references item(id) on delete cascade,
  reviewer   uuid,                              -- null for automated checks
  verdict    text not null check (verdict in ('approve', 'fix', 'reject', 'student_flag')),
  notes      text,
  created_at timestamptz not null default now()
);

-- ---------- people ----------
create table app_user (
  id         uuid primary key default gen_random_uuid(),
  role       text not null check (role in ('student', 'parent', 'teacher', 'admin')),
  name       text not null,
  phone      text unique,                       -- OTP login
  email      text unique,
  lang       text not null default 'English',
  created_at timestamptz not null default now()
);

create table student_profile (
  user_id         uuid primary key references app_user(id) on delete cascade,
  class           text not null,                -- 'Class 11', 'Dropper', ...
  board           text,
  city            text,
  exam_id         text not null references exam(id),
  exam_date       date not null,
  weekday_hours   numeric(3,1) not null,
  weekend_hours   numeric(3,1) not null,
  prefs           jsonb not null default '{}'   -- plan mode, content type
);

create table parent_link (
  parent_id    uuid references app_user(id) on delete cascade,
  student_id   uuid references app_user(id) on delete cascade,
  whatsapp_opt_in boolean not null default false,
  primary key (parent_id, student_id)
);

-- ---------- measurement ----------
create type response_source as enum ('diagnostic', 'practice', 'topic_mock', 'gate_mock', 'full_mock');

create table test_session (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references app_user(id) on delete cascade,
  kind        response_source not null,
  level       smallint,                         -- for gate mocks
  sub_topic_id text references sub_topic(id),   -- for topic mocks
  score_pct   smallint,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);

create table response (
  id          bigserial primary key,
  student_id  uuid not null references app_user(id) on delete cascade,
  session_id  uuid references test_session(id) on delete cascade,
  item_id     text not null references item(id),
  correct     boolean not null,
  confidence  text not null check (confidence in ('sure', 'unsure', 'guess')),
  seconds     int not null,
  answered_at timestamptz not null default now()
);
create index response_student on response (student_id, answered_at);

-- Ability per sub-topic, recomputed after each session (cache; responses are the truth).
create table ability (
  student_id   uuid references app_user(id) on delete cascade,
  sub_topic_id text references sub_topic(id),
  theta        numeric(4,2) not null,
  sd           numeric(4,2) not null,
  n            int not null,
  as_of        date not null,
  primary key (student_id, sub_topic_id, as_of)
);

-- ---------- SWOT, plan, daily loop ----------
create table swot_snapshot (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references app_user(id) on delete cascade,
  rows        jsonb not null,                   -- [{subTopicId, theta, mastery, weight, quadrant, why}]
  flags       jsonb not null,                   -- [{kind, text}]
  student_review jsonb,                         -- self-rating and "already covered" per sub-topic
  locked_at   timestamptz,
  created_at  timestamptz not null default now()
);

create table study_plan (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references app_user(id) on delete cascade,
  swot_id     uuid references swot_snapshot(id),
  start_date  date not null,
  base_theta  jsonb not null,
  plan        jsonb not null,                   -- engine output: rungs, weeks, gates
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table rung_done (
  student_id   uuid references app_user(id) on delete cascade,
  sub_topic_id text references sub_topic(id),
  level        smallint not null,
  done_on      date not null,
  primary key (student_id, sub_topic_id, level)
);

create table gate_pass (
  student_id uuid references app_user(id) on delete cascade,
  pack_id    text references curriculum_pack(id),
  level      smallint not null,
  passed_on  date not null,
  session_id uuid references test_session(id),
  primary key (student_id, pack_id, level)
);

create table study_log (
  id         bigserial primary key,
  student_id uuid not null references app_user(id) on delete cascade,
  day        date not null,
  kind       text not null,                     -- 'learn', 'practice', 'revise', 'mock'
  minutes    int not null
);

-- ---------- reports ----------
create table report (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references app_user(id) on delete cascade,
  period_days smallint not null,                -- 1, 7, 30, 91
  data        jsonb not null,                   -- numbers from the engine
  parent_text text,                             -- Claude-written text, from the numbers only
  sent_whatsapp_at timestamptz,
  created_at  timestamptz not null default now()
);

-- ---------- login (week 3) ----------
-- One-time login codes. Only a hash is stored. Codes expire and allow a few attempts.
create table otp_code (
  id          bigserial primary key,
  phone       text not null,
  code_hash   text not null,
  expires_at  timestamptz not null,
  attempts    smallint not null default 0,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index otp_phone on otp_code (phone, created_at desc);

alter table student_profile
  add column parent_name text,
  add column consent_by  text check (consent_by in ('self_adult', 'parent')),
  add column consent_at  timestamptz,
  add column pack_id     text references curriculum_pack(id);

-- ---------- daily loop and mocks (week 4) ----------
-- A test session holds its question list up front, so a reload shows the same questions.
-- purpose: practice | revise | step_test | topic_mock | gate_mock | full_mock (diagnostic sessions leave it null)
alter table test_session
  add column purpose      text,
  add column item_ids     text[],
  add column feedback     boolean not null default false,  -- show the answer after each question
  add column time_limit_s int;
create index test_session_student on test_session (student_id, started_at desc);
create index study_log_student on study_log (student_id, day);
alter table response add column choice smallint;   -- option picked, for the answer review

-- ---------- pilot feedback and team view (week 8) ----------
alter table swot_snapshot add column accuracy_rating smallint check (accuracy_rating between 1 and 5);  -- "my SWOT is accurate"
create table step_rating (
  student_id   uuid references app_user(id) on delete cascade,
  sub_topic_id text references sub_topic(id),
  level        smallint not null,
  rating       smallint not null check (rating between 1 and 5),   -- how good the notes and questions were
  comment      text,
  created_at   timestamptz not null default now(),
  primary key (student_id, sub_topic_id, level)
);
-- Student flags go into item_review with verdict 'student_flag', reviewer = the student, notes = reason.
alter table item_review add column resolved_at timestamptz;
create index item_review_open on item_review (item_id) where resolved_at is null;

-- ---------- parent message language (Claude rewrite) ----------
alter table report add column lang text not null default 'English', add column writer text not null default 'template';  -- 'template' or the model id

-- ---------- rich lessons, formula sheets and question tiers (Dec 2026) ----------
-- Safe to run more than once: db/update-content.sql repeats these lines for a database that already has data.
alter table curriculum_pack add column if not exists tiers jsonb not null default '[]';   -- question tiers: board, topic-wise, JEE Main, ...
alter table item add column if not exists tier text;                                       -- tier id from the pack, set by db/seed.mjs
alter table test_session add column if not exists tier text;                               -- tier practice sessions
create index if not exists item_tier on item (sub_topic_id, tier);
-- One full lesson per step: sections with diagrams, worked examples, key notes, applications, mistakes (see apps/web/lib/lesson.ts).
create table if not exists lesson (
  sub_topic_id text references sub_topic(id) on delete cascade,
  level        smallint not null,
  title        text not null,
  content      jsonb not null,
  primary key (sub_topic_id, level)
);
create table if not exists formula_sheet (
  sub_topic_id text primary key references sub_topic(id) on delete cascade,
  title        text not null,
  content      jsonb not null
);
