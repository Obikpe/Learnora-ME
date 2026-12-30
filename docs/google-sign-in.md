# Google sign-in configuration

Learnora's Google sign-in uses Google Identity Services (GIS) to obtain an ID token in the browser. The backend verifies the token signature, issuer, audience and verified-email claim, then issues Learnora's existing HttpOnly access and rotating refresh cookies. Google tokens are not stored.

## Google Cloud setup

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen.
2. Create an OAuth Client ID of type **Web application**.
3. Add these authorised JavaScript origins:
   - `https://learnorame.vercel.app`
   - `https://learnora-me-v02.vercel.app`
   - `http://localhost:3000` for local development only.
4. No redirect URI is needed for the GIS popup credential flow used by Learnora.
5. Restrict the consent screen and client configuration to the Learnora application and its intended audience.

## Environment variables

Set the same Web Client ID in both frontend and backend environments:

- Frontend (`frontend-v02`): `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
- Backend: `GOOGLE_OAUTH_CLIENT_ID`

Configure the frontend variable in the Vercel project that builds `frontend-v02`, and the backend variable in the backend deployment environment. Redeploy each service after adding its variable.

Do not put a Google client secret in frontend environment variables. This implementation does not require a client secret.

## Account behaviour

- Google sign-in is currently for individual learner accounts only. Administrator, cohort and organisation-managed accounts retain their dedicated sign-in routes.
- Google sign-in accepts any Google-authenticated account with a Google-verified email, including Google Workspace accounts using work or school domains. The email domain is not used to decide whether the identity is Google-authenticated; the backend verifies Google's signed ID token, issuer, signature, audience, expiry, nonce and `email_verified` claim.
- If a Gmail address already belongs to an individual learner account created with email and password, Google authentication links to and signs into that existing account; it does not create a second account. The unique `users.email` constraint is the database-level duplicate guard, while `auth_identities` enforces one Google identity per learner and one learner per Google identity.
- A Google-verified email can be linked to an existing normal learner account with the same email. Pending email verification is completed using Google's verified-email claim.
- A first-time learner must provide date of birth, age confirmations and acceptance of the Terms of Use and Privacy Policy before the account is created.
- Google-created accounts do not receive an initial Learnora password. They can use Google sign-in; if they later want a password as an alternative, the existing password-recovery flow can be used to establish one after email ownership is re-verified.
- Google sign-out auto-selection is disabled locally after Learnora sign-out. A learner can still explicitly choose Google on their next visit.

## Deployment verification

After setting both variables, test:
- Existing password account with matching Google email.
- New Google learner registration and profile completion.
- Sign-in with the same Google account on a subsequent visit.
- Sign-out followed by a visit to the login page (One Tap must not immediately sign the user back in).
- Account conflicts with administrator/cohort emails.
