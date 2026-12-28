# Bill Share

Log shared purchases and see who should pay whom.

## Run it

```sh
npm install
npm run dev
```

`npm test` checks the calculations. `npm run build` makes the production version in `dist`.

## Put it on Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, choose **Add New > Project** and import the repository.
3. Keep the detected Vite settings and select **Deploy**.

Or run `npx vercel` in this folder and follow the prompts.

## Where the data lives

Purchases, payments and added friends are saved only in the browser you use. Other people who open the site get their
own empty copy. The five starting names are part of the public app code (`src/lib/storage.ts`).

Data does not follow you between devices or web addresses, including from `localhost` to Vercel. Use
**Settings > Export backup** and **Import backup** to move it, and export regularly in case browser data is cleared.
