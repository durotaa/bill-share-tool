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

## Your name

**Settings > Your name** records who owns the account. New purchases start with them as the person who paid, and they
are not shown on the friends list. Their display name is what
appears everywhere. A friend already listed under it becomes the owner and keeps their history.
Until it is filled in, the form asks who paid each time.

Everyone's display name is unique. If two phones add the same one while offline, the second gets a number.

## Settling up

**Settings > How to settle up** has two choices, used for everyone and on shared links:

- **Pay who you owe:** everyone pays the person who paid for them. New accounts start with this.
- **Fewest transfers:** open debts are combined into as few payments as possible. Once someone clears their bill, their
  next purchase stays between the people in it. Accounts from before this setting use it.

Switching keeps every balance. Payments already made still count.

## Shared links

When signed in, **Share card** makes a link that always opens the latest settlement, for the whole group or one person.
Anyone with the link can see that card without the password, but can't change anything. Settings lists every link. Up to
5 can be active; a link can be disabled, enabled again, or deleted once disabled. Changing the password does not
disable links.

The starting names are part of the public code (`src/lib/storage.ts`).

## Feedback

The button at the bottom right saves messages in the `feedback` table of the Neon database. To read them, open the Neon
console and choose **Tables > feedback**, or run `select created_at, message from feedback order by created_at desc`.
People can send feedback without signing in, up to 5 messages an hour each.
