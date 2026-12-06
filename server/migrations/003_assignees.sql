ALTER TABLE users ADD COLUMN name text;
ALTER TABLE users ADD COLUMN phone text;

UPDATE users
SET name = split_part(email, '@', 1)
WHERE name IS NULL OR btrim(name) = '';

DELETE FROM users WHERE lower(email) = 'setup-check@example.com';

ALTER TABLE users ALTER COLUMN name SET NOT NULL;

CREATE UNIQUE INDEX users_name_lower_idx ON users (lower(name));

ALTER TABLE deals ADD COLUMN assignee_id uuid REFERENCES users (id) ON DELETE SET NULL;

UPDATE deals
SET assignee_id = users.id
FROM users
WHERE deals.assignee_id IS NULL
  AND deals.responsible_name IS NOT NULL
  AND lower(btrim(deals.responsible_name)) = lower(users.name);
