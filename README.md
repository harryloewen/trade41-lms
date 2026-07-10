# Trade41 LMS

A Tajik-language school operations system built with Vue 3, Express, Prisma, and SQLite.

## Run locally

1. Copy `server/.env.example` to `server/.env` and set a strong `JWT_SECRET`.
2. Run `npm install` from this directory.
3. Run `npm run db:migrate -- --name init`, then `npm run db:seed`.
4. Start the API with `npm run dev`, and in another terminal run `npm run dev:client`.
5. Open `http://localhost:5173`; the first visit creates the initial Master account.

SQLite and uploaded photos/PDFs are local-server storage and should be backed up together.
