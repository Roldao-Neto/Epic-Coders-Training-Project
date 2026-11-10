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
4. The backend provisions or refreshes the account, answers 302 to `/` and sets the `EpicCoders.Session` cookie.
5. In the browser devtools, check the callback response carries `Set-Cookie: EpicCoders.Session=...; httponly` and that the cookie is stored for `localhost`.
6. Copy the cookie value and send it with the `me` and `logout` requests to check the session endpoints (see `me.bru` and `logout.bru`).

The round-trip cannot be automated: it needs real credentials and a browser session. `login.bru` only asserts the challenge redirect; `AuthCallbackTests` asserts the 302 and the session `Set-Cookie` without GitHub. `me.bru` and `logout.bru` assert the anonymous 401 only.
