# Financial Dashboard

Personal finance app built with **Angular 22 microfrontends** (Native Federation), an **Nx** monorepo and a **NestJS + PostgreSQL** API with JWT authentication.

It is a portfolio project focused on architecture: independent frontends that are deployed separately and share a session, libraries and events. The interface uses Angular Material, with one theme defined in the shell that the remotes inherit.

**Live demo:** [financial-dashboard-shell.onrender.com](https://financial-dashboard-shell.onrender.com) (access on request). The API runs on a free plan and can take up to a minute to wake up.

## Architecture

```
                 shell  (session, routing, notifications)
                   │  loads at runtime
     ┌─────────────┼──────────────┐
 dashboard    transactions     profile
     └─────────────┼──────────────┘
                   │  HTTP + JWT
              NestJS API  ──►  PostgreSQL
```

| Project | What it does |
| --- | --- |
| `apps/shell` | Host app: login, route guard, session state and the remote loader |
| `apps/dashboard` | Remote: balance summary |
| `apps/transactions` | Remote: transaction list with filters, and a form to add new ones |
| `apps/profile` | Remote: profile form |
| `apps/api` | REST API: auth, users and transactions |
| `libs/shared-core` | Event bus used between microfrontends |
| `libs/shared-transactions` | Transaction model and API client |

## Technical highlights

- **Remotes loaded at runtime** from a manifest, so each one can be deployed without rebuilding the shell.
- **Communication through an event bus.** When `transactions` creates a transaction, the shell shows a notification, and neither imports the other.
- **Session state with NgRx** (Store and Effects). The guard waits for the saved session to be checked before it redirects, so reloading a page does not send you to the login.
- **Refresh token rotation in the API.** Each refresh issues a new pair of tokens, and only a hash of the refresh token is stored. bcrypt only reads the first 72 bytes of its input, and two JWTs of the same user can start with the same 72, so the token goes through SHA-256 first. Without that step, an old token could be accepted as the current one.
- **Automatic token renewal in the shell.** When a request gets a 401, an interceptor renews the access token and repeats the request once. The API accepts each refresh token only once, so requests that fail together share a single refresh, and the tokens live only in `localStorage`, so every tab uses the latest one. Only a rejected refresh token closes the session; a network failure does not.
- **Cold starts handled.** The API sleeps on Render's free plan. The app wakes it up when the login opens, tells the user and retries, but never repeats a request that creates data.
- **Local and production settings by build.** Production builds replace the API URL and the federation manifest through Angular's `fileReplacements`, so nothing has to be edited by hand.
- **Virtual scrolling** (Angular CDK) and debounced reactive filters in the transaction list.
- **Database migrations** with TypeORM, instead of automatic schema sync.
- **Swagger documentation** generated from the API.

## API

All routes are under `/api`. The interactive documentation is at `/api/docs`.

| Method and path | Purpose | Auth |
| --- | --- | --- |
| `POST /auth/register` | Create an account | No |
| `POST /auth/login` | Get access and refresh tokens | No |
| `POST /auth/refresh` | Rotate the tokens | Refresh token |
| `POST /auth/logout` | Invalidate the refresh token | Yes |
| `GET /auth/me` | Current user | Yes |
| `GET /users/me` | Read the profile | Yes |
| `PATCH /users/me` | Update the name | Yes |
| `PATCH /users/me/password` | Change the password | Yes |
| `GET /transactions` | List with filters and pagination | Yes |
| `POST /transactions` | Create a transaction | Yes |

## Run it locally

Requires Node 22 and Docker.

**1. Install the project and start the database and the API**

```bash
git clone https://github.com/aleexst99/financial-dashboard.git
cd financial-dashboard
npm ci
docker compose up -d
```

**2. Create the tables**

Add `apps/api/.env` with the development credentials from `docker-compose.yml`:

```
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=financial_user
DB_PASSWORD=financial_pass
DB_NAME=financial_dashboard
```

```bash
npm run migration:run
```

**3. Start the frontends**

Run each one in its own terminal, with the shell last:

```bash
npx nx serve dashboard      # http://localhost:4201
npx nx serve transactions   # http://localhost:4202
npx nx serve profile        # http://localhost:4203
npx nx serve shell          # http://localhost:4200
```

There is no registration screen yet, so create a user from the terminal. The password needs at least 8 characters:

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"demo-password","name":"Demo"}'
```

## Tests

```bash
npx nx run-many -t test     # all projects
npx nx test shell           # one project
```

Unit tests use Jest and Angular Testing Library. GitHub Actions runs the tests and builds every project on each push and pull request to `main` and `dev`.

## Next steps

- Registration screen.
- One refresh token per device. The API stores one per user, so signing in on another device ends the previous session when its access token expires.
- Move the refresh token from `localStorage` to an `HttpOnly` cookie, out of reach of scripts.
- End-to-end tests; the current ones are the generated examples.

## Stack

Angular 22 · Angular Material · Native Federation · Nx · NgRx · RxJS · NestJS 11 · TypeORM · PostgreSQL · Jest · Docker · GitHub Actions
