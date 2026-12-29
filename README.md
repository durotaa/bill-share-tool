# Bill Share

Log shared purchases and see who should pay whom. Works in one browser on its own, or on everyone's devices with a
shared password.

## Run it

```sh
npm install
npm run dev
```

`npm test` runs the tests. `npm run build` makes the production version in `dist`. Signing in needs the server code
in `api`, which `npm run dev` does not run; use `npx vercel dev` for that.

## Put it on Vercel

1. Import this repository in Vercel and keep the detected Vite settings.
2. In the project, open **Storage**, create a **Neon** database and connect it. This adds `DATABASE_URL`.
3. In **Settings > Environment Variables**, add `APP_PASSWORD` with a password of at least 10 characters.
4. Redeploy. Vercel applies new settings only to new deployments.

The app creates its own database tables. Changing `APP_PASSWORD` and redeploying signs everyone out.

## Where the data lives

- **Signed out:** only in the browser being used.
- **Signed in:** in the Neon database, with a copy in the browser so the app works offline. Everyone with the password
  can see and change everything.

The first person to sign in moves the purchases logged in their browser online. When people make changes at the same
time, the changes are combined. Purchases and payments are confirmed
before saving. A purchase can be edited later from History; a payment can't be changed once saved.

The starting names are part of the public code (`src/lib/storage.ts`).
