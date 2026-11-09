# Manual callback round-trip

Needs a GitHub OAuth app whose callback URL is `http://localhost:5254/api/auth/callback`, plus the local secrets:

```bash
cd backend
dotnet user-secrets set "GitHub:ClientId" <value>
dotnet user-secrets set "GitHub:ClientSecret" <value>
```

1. Start the backend with the `http` profile (`dotnet run`).
2. Send `auth/login`; copy the `Location` header and open it in a browser.
3. Authorize the app; GitHub redirects to `/api/auth/callback`.
4. The backend provisions or refreshes the account, then answers 302 to `/`.

The round-trip cannot be automated: it needs real credentials and a browser session. `login.bru` only asserts the challenge redirect.
