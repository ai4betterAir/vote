# Zoom public-client account linking (test phase)
- App type: user-managed General App; enable Public Client OAuth and confirm the configured ID is the separate Public Client ID.
- Set the public-client redirect URL and OAuth allow list to https://ai4betterair.github.io/vote/components/meetings/ exactly.
- Add user:read:user only for the first test. Follow Zoom distribution/approval requirements for other users.
- OAuth code flow with S256 PKCE, random state, single-use 10-minute transaction bound to the verified SURMA user. The callback removes OAuth query parameters. No client secret.
- Only the temporary state/verifier and SURMA user ID use sessionStorage. Tokens, Zoom profile and refresh tokens are not persisted. Navigating away clears linked status, including any Google page-session connection during the full-page Zoom redirect.
- Real browser token exchange and profile requests must pass Zoom CORS restrictions; if blocked, use a dedicated secured backend. No live account verification yet.
- Test: signed-out blocked, consent succeeds, wrong/missing state blocked, expired transaction blocked, sign-out clears, disconnect clears and attempts revoke, second account cannot inherit a token. No calendar sync or meeting creation in this phase.
