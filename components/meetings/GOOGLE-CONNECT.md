# Google Meet account authorisation (phase 1)

OAuth web client: configured public client ID in google-connect.js. No client secret, access tokens or profile information is stored in browser storage or on a server.

Google Cloud prerequisites:
- OAuth client type Web application; authorised JavaScript origin https://ai4betterair.github.io (no /vote path).
- External audience: add test users if Testing. In production follow Google verification requirements.
- Scopes: openid, email, profile. Calendar API and calendar scopes are separate future work.

Acceptance checks:
1. Signed-out SURMA user cannot connect; signed-in verified SURMA user can.
2. Connect opens Google account selection/consent, then verified email appears.
3. Cancel/deny/popup block reports an actionable error; retry works.
4. Disconnect clears memory and requests Google revocation. Sign out, switch SURMA account, navigate away or expire clears memory.
5. No access token or email in localStorage/sessionStorage, URL, logs, or Supabase.
6. A second SURMA user must independently consent; no token is inherited.
7. Teams/Zoom and local invitations remain unchanged.

Current limitation: page-session authorisation, no persistent link, meeting creation, calendar sync or background access. Test with real Google account before enabling additional scopes. 
