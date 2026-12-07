ALTER TABLE project_tasks
  ADD COLUMN assignee_id uuid REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN due_date date,
  ADD COLUMN owner text,
  ADD COLUMN is_current boolean NOT NULL DEFAULT false;

ALTER TABLE project_tasks
  ADD CONSTRAINT project_tasks_owner_check CHECK (owner IS NULL OR owner IN ('us', 'them'));
