# Vercel deployment

The app uses MongoDB for player registration, sessions, profiles, leaderboards, and game state.

## Configure production

1. In the Vercel project, add `MONGODB_URI` as an Environment Variable for Production (and Preview if you use preview deployments). Use a MongoDB Atlas connection string for a database user with access to the app database; URL-encode special characters in its password. Do not commit the URI to the repository.
2. Optionally add `MONGODB_DB` to select a database. If omitted, the app uses `christmas_games`.
3. In MongoDB Atlas Network Access, allow connections from the Vercel deployment. Prefer a static egress IP if available. If your plan has dynamic egress, choose an Atlas network rule that permits the deployment while following your security requirements.
4. Redeploy after changing environment variables.

MongoDB API routes use Next.js's default Node.js runtime. If joining still fails after deployment, inspect the Vercel Function Logs for `[api/join] Player registration failed`; the response intentionally does not expose database details to visitors.
