CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE deals (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  company text,
  stage text NOT NULL,
  next_action text,
  next_action_owner text,
  due_date date,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CONSTRAINT deals_stage_check CHECK (
    stage IN (
      'new',
      'in_conversation',
      'proposal',
      'decision',
      'on_hold',
      'won',
      'lost',
      'shut_down'
    )
  ),
  CONSTRAINT deals_owner_check CHECK (
    next_action_owner IS NULL OR next_action_owner IN ('us', 'them')
  )
);

CREATE TABLE contacts (
  id uuid PRIMARY KEY,
  deal_id uuid NOT NULL REFERENCES deals (id) ON DELETE CASCADE,
  name text NOT NULL,
  role text,
  email text,
  phone text
);

CREATE TABLE notes (
  id uuid PRIMARY KEY,
  deal_id uuid NOT NULL REFERENCES deals (id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX contacts_deal_id_idx ON contacts (deal_id);
CREATE INDEX notes_deal_id_idx ON notes (deal_id);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
