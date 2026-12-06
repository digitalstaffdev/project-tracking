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

Deals, contacts, and notes are stored in this browser under the key `deal-tracker:v1`. They survive refresh and reopening the app in the same browser profile and on the same site. Another browser, profile, or device has its own copy. Clearing site data for this origin deletes the deals. There is no account, sync, or login.

If the saved value cannot be read, the app shows an error and leaves that value in place.
