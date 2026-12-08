# Zoom server-side OAuth — standard confidential client

Project OpenPoll (SURMA): icdbowlocgwbksstritz. Function: zoom-oauth-exchange. 
Client ID: standard Zoom app ID. Store matching regenerated secret only in Supabase Edge Function secret ZOOM_CLIENT_SECRET. Never commit or log the value. Standard redirect URL: https://ai4betterair.github.io/vote/components/meetings/ exactly. Use user-managed General App and user:read:user scope.

Flow: authenticated backend start generates a ten-minute HMAC state bound to the SURMA user. Browser stores only state and user ID in sessionStorage; redirect back consumes this transaction. Backend verifies user, state signature and expiry, then exchanges code using Basic client authentication. Zoom authorization codes are single-use. The server retrieves the user's profile; only short-lived access token and minimal profile are returned to page memory. Refresh tokens discarded. Explicit disconnect requests revocation. No persistent account linking, meeting sync or DB changes. Legacy public-client PKCE transaction is no longer accepted.

Validate signed-out, incorrect owner, tampered/expired state, missing secret, successful mock exchange, no refresh token, sign-out, and revoke. Real Zoom test still required. If invalid_client persists, match development/production credentials and standard redirect in Zoom. Never return raw upstream errors.
