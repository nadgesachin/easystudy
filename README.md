# easyStudy: homework sign-off portal

Teacher gives homework, the parent signs it at home with face or fingerprint, and the class panel shows who finished it the next day.

## Try it

Needs Node.js 22 or newer.

    npm run setup     # first time only
    npm run demo      # open http://localhost:4000

The demo starts its own temporary MongoDB (downloaded the first time) and fills it with dummy data. Everything is erased when you stop it.

| Who | Login | Password |
| --- | --- | --- |
| Teacher | teacher@demo.test | easystudy123 |
| Admin | admin@demo.test | easystudy123 |

To try the parent side on the same computer: sign in as teacher, open **Students and parents**, press **Show QR code**, then **Open the link on this device**. Touch ID or Windows Hello does the scan.

## Run it with your own MongoDB

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`.
2. `npm run seed --prefix server` loads dummy data into an empty database.
3. `npm run dev:server` and, in a second terminal, `npm run dev:client`. Open http://localhost:5173.

`npm test` runs the server tests.

## School list

`server/src/schools/source.js` is the only place that knows where schools come from. With `PORTAL_MONGODB_URI` set, it reads name, UDISE code, block and district from the DNH ICT portal's database and never writes there. Without it, dummy schools are used. Refresh with **Update school list** on the admin page or `npm run sync-schools --prefix server`.

## Before real parents use it

- Passkeys need HTTPS and are tied to the domain. Choose the final domain first; if it changes, every parent registers again.
- Set `NODE_ENV=production`, `JWT_SECRET`, `APP_ORIGIN` and `MONGODB_URI`. After `npm run setup`, `npm start --prefix server` serves the app and the API together.
- Do not load the dummy data on the real database: its passwords are public. Create the first admin with `npm run create-admin --prefix server -- you@school.example "Your Name"`.
- A phone's PIN also passes the scan, so a child who knows it can sign. The lucky check and the teacher's own mark are there for this.

## Not built yet

Evening reminders, SMS or WhatsApp, photo of the notebook, and the talking bot. The notebook character on the panel (`Notebook` in `client/src/ui.jsx`) is where the bot will go.
