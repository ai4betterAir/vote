# Zoom server-side exchange — deployed; live OAuth test pending
Project: icdbowlocgwbksstritz (SURMA only). Function: zoom-oauth-exchange.
The Z2 browser error is consistent with a CORS/network rejection; Zoom configuration still needs verification.

## Deployment gate
1. Confirm Zoom Public Client OAuth ID and exact public-client redirect URL https://ai4betterair.github.io/vote/components/meetings/. Scope user:read:user.
2. Deploy supabase/functions/zoom-oauth-exchange/index.ts to SURMA, with JWT verification enabled. Do not deploy to any other project. Supabase URL and anon key are runtime-provided environment variables. Do not add a Zoom secret.
3. Verify unauthenticated requests and incorrect origin/user ID are rejected; verify legitimate preflight and exchange. Check a real Zoom test account.
4. Only after the function is available, change the frontend finish() in components/meetings/zoom-connect.js to use db.functions.invoke('zoom-oauth-exchange',{body:{action:'exchange',owner:requestOwner,code:cb.code,verifier:tx.verifier}}), validate response, retain existing state/owner/expiry guards and use returned profile. Replace revoke request with the authenticated invoke using action:'revoke', owner and token. Keep all access tokens in memory only. Bump script version and test sign-out and two-user isolation.
5. If upstream still rejects, check returned stage and upstream HTTP status. Do not log tokens, codes, verifiers or profile data.

The function has fixed Zoom destinations, validates the Supabase caller and input, and does not store tokens or refresh tokens. It is a phase-1 transport fix, not persistent linking. The function is deployed with JWT verification in the OpenPoll project, and the frontend now uses it. Real Zoom account testing is pending. No database migration or persistent token storage.
