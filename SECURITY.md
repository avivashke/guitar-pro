# Security Policy

## Reporting a Vulnerability
If you discover a security or privacy vulnerability in **Guitar Pro**, please report it responsibly to **Aviv Ashkenazi** at **avivashke95@gmail.com** instead of opening a public issue.

- **Contact:** `avivashke95@gmail.com`
- **Preferred Languages:** Hebrew (`he`), English (`en`)
- **Target Response:** Initial acknowledgement within 72 hours.

## Scope & Architecture Controls
- Strict `https://` allowlist and private-IP block on URL fetching and Microsoft Graph calls.
- Same-origin CSRF enforcement on all state-changing API routes.
- HttpOnly HMAC-signed guest session cookies when guest mode is active.
- Security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy) enforced at the Worker edge.
- Never commit `.env`, `.dev.vars`, D1 local state, or Microsoft Graph OAuth tokens.
