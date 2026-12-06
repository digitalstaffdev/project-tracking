# Deal Tracker

A single-user deal tracker that runs in the browser. The dashboard shows which deals are active, what is due today, who has the next move, and which deals are on hold or closed.

## Setup

```bash
npm install
npm run dev
```

Open the URL Vite prints, usually http://localhost:5173. The app starts with no deals.

## Scripts

- `npm run dev` starts the local app
- `npm test` runs the acceptance tests
- `npm run build` typechecks and builds the app
- `npm run preview` serves the production build

## Sample data

For development or verification, open `/?sample=1` while the tracker has no saved deals. That loads fictional deals into this browser. It does not replace deals you have already saved.

## Storage

Deals, contacts, and notes are stored in this browser under the key `deal-tracker:v1`. They survive refresh and reopening the app in the same browser profile and on the same site. Another browser, profile, or device has its own copy. Clearing site data for this origin deletes the deals. This browser copy has no login of its own. Accounts and the shared database are described under Backend.

If the saved value cannot be read, the app shows an error and leaves that value in place.

## Backend

Set `VITE_API_URL` to the API address, for example `http://localhost:3001`, and rebuild the site to use that API. Without it, the site keeps its own copy in this browser.

The API stores one shared set of deals in Postgres. Anyone with an account sees the same deals. Registration stays open unless `ALLOW_REGISTRATION` is `false`.

```bash
docker compose up -d
copy .env.example .env
npm run migrate
npm run dev:api
```

Postgres is published on port 5433 so it does not collide with another database already using 5432. The API listens on http://localhost:3001. Create an account, then save a deal:

```bash
curl -c cookies.txt -H "Content-Type: application/json" -d "{\"name\":\"Kenny\",\"email\":\"kenny@example.com\",\"password\":\"correct horse\"}" http://localhost:3001/api/auth/register
curl -b cookies.txt -H "Content-Type: application/json" -d "{\"title\":\"Manual pilot\",\"company\":\"Northwind\"}" http://localhost:3001/api/deals
```

`npm test` does not need Postgres. Set `RUN_DB_TESTS=1` to also run the database check against the local `DATABASE_URL`.

Each morning the reminder job texts an assignee once, with every active project that is 5, 3, or 1 day from its task due date. After a project is one day overdue, it is included every day. The text names the project, the client, the next step, and the due date. The assignee has to be someone who can sign in. The account names are Miljan, Vuk, and Kenny, and everyone who signs in sees the same deals. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` on the API and the reminder job. Save each person's mobile number in the app.
