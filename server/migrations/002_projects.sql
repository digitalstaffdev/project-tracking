ALTER TABLE deals
  ADD COLUMN description text,
  ADD COLUMN start_date date,
  ADD COLUMN project_due_date date,
  ADD COLUMN next_task text,
  ADD COLUMN responsible_name text,
  ADD COLUMN task_due_date date,
  ADD COLUMN last_reminder_at timestamptz;

CREATE TABLE team_members (
  id uuid PRIMARY KEY,
  name text NOT NULL UNIQUE,
  phone text,
  updated_at timestamptz NOT NULL
);

INSERT INTO team_members (id, name, phone, updated_at)
VALUES ('10000000-0000-4000-8000-0000000000c0', 'Kenny', NULL, now());
