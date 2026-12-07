CREATE TABLE project_tasks (
  id uuid PRIMARY KEY,
  deal_id uuid NOT NULL REFERENCES deals (id) ON DELETE CASCADE,
  parent_id uuid REFERENCES project_tasks (id) ON DELETE CASCADE,
  title text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  blocker boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0
);

CREATE INDEX project_tasks_deal_id_idx ON project_tasks (deal_id);
