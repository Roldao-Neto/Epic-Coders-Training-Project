# Manual callback round-trip

Needs a GitHub OAuth app whose callback URL is `http://localhost:5254/api/auth/callback`, plus the local secrets:

```bash
cd backend
dotnet user-secrets set "GitHub:ClientId" <value>
dotnet user-secrets set "GitHub:ClientSecret" <value>
```

1. Start the backend with the `http` profile (`dotnet run`).
2. Open `http://localhost:5254/api/auth/login` in a browser; it redirects to GitHub.
3. Authorize the app; GitHub redirects to `/api/auth/callback`.
4. The backend provisions or refreshes the account, answers 302 to `Frontend:Url` when set, otherwise `/api/auth/me`, and sets the `EpicCoders.Session` cookie. With `/api/auth/me` the browser shows the session claims as JSON, proving the cookie works.
5. In the browser devtools, check the callback response carries `Set-Cookie: EpicCoders.Session=...; httponly` and that the cookie is stored for `localhost`.
6. To use the session in Bruno: devtools → Storage → Cookies → `http://localhost:5254` → copy the `EpicCoders.Session` value into the `Local` environment's secret var `sessionCookie`. Bruno keeps secret values locally, outside the `.bru` files, so the credential is never committed. `me` then answers 200 and `logout` 204 (which revokes the session; clear `sessionCookie` afterwards).
7. The admin cookie works for every write and is required for moderation, approval and roadmap writes (`adminSessionCookie`): add a second GitHub account's email to `ADMIN_EMAILS` in `.env` (container: `docker compose up -d backend` to apply) or run `dotnet user-secrets set "Admin:Emails" <email>` (`dotnet run`), restart, log in with that account and copy its `EpicCoders.Session` value into `adminSessionCookie`. An account already in a team or study group stays a user (see the backend log warning).

## Through the frontend (Docker or Vite proxy)

GitHub OAuth apps accept one callback URL whose host and port must match, so register `http://localhost:5173/api/auth/callback` (a second OAuth app for frontend work, or switch the existing one).

1. Docker: `docker compose up -d --build` serves the frontend on 5173 and defaults `Frontend:Url` to `http://localhost:5173/`. `dotnet run --launch-profile http` also defaults it to `http://localhost:5173/` (`backend/Properties/launchSettings.json`).
2. Vite only: start the backend and `npm run dev` in `frontend/` (stop the `frontend` container first; both use 5173).
3. Open `http://localhost:5173/` and click "Entrar com GitHub" (`http://localhost:5173/api/auth/login` also works).
4. After GitHub you land on the SPA with the `EpicCoders.Session` cookie for `localhost`. Cookies ignore the port, so the same value works for Bruno on 5254.
5. A failure lands on `/?loginError=deactivated|failed`.

The round-trip cannot be automated: it needs real credentials and a browser session. `login.bru` only asserts the challenge redirect; `AuthCallbackTests` asserts the 302 and the session `Set-Cookie` without GitHub. `me.bru` and `logout.bru` assert the anonymous 401 when `sessionCookie` is empty.
