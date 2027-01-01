# easyStudy: homework sign-off portal

Teacher gives homework, the parent signs it at home with face or fingerprint, and the class panel shows the next day how many finished it, with a kite for each child who did.

## Try it

Needs Node.js 22 or newer (`node -v`; with nvm: `nvm install 22 && nvm use 22`).

    npm run setup     # first time only
    npm run demo      # open http://localhost:4000

The demo starts its own temporary MongoDB (downloaded the first time) and fills it with dummy data. Everything is erased when you stop it.

| Who | Login | Password |
| --- | --- | --- |
| Teacher | teacher@demo.test | easystudy123 |
| Admin | admin@demo.test | easystudy123 |

To try the parent side on the same computer: sign in as teacher, open **Students**, press **Show QR code**, then **Open the link on this device**. Touch ID or Windows Hello does the scan.

### A test site on the internet

`npm run build:demo` builds it and `npm run demo` runs it. Set `NODE_ENV=production`, `HOST=0.0.0.0`, a random `JWT_SECRET`, your own `DEMO_PASSWORD` and `MONGOMS_DOWNLOAD_DIR` inside the project folder. Never give it `MONGODB_URI` of a real database: the demo uses its own, and everything in it is erased at every restart.

## Run it with your own MongoDB

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`.
2. `npm run seed --prefix server` loads dummy data into an empty database.
3. `npm run dev:server` and, in a second terminal, `npm run dev:client`. Open http://localhost:5173.

`npm test` runs the server and client tests.

## Add a real class

1. Main admin: press **School logins** to make one admin teacher login for every school. The login IDs and first passwords come as an Excel file, once; the server keeps only hashes. Never add that file to this repository.
2. Admin teacher of the school: choose an own password, then under **Teachers** paste all names at once (email optional) and download their logins. Add the classes, their class teachers, **Subject teachers** and the **Holidays**. They reach their own school only.
3. Class teacher: open **Students**, press **Add a class list** and paste the cells from Excel (Roll, Student, Mother, Father, Guardian). The same list can be sent again later; only new names are added.
4. At a parents' meeting, press **Print QR slips** and hand each parent their own slip, or show the QR codes one after another on the phone.
5. On the smart panel open the portal, tap **This is a classroom screen**, and type the code it shows under **Settings** in the class on the teacher's phone. It then opens that class every day without a password and reaches nothing else.

Every day the teacher gives the homework of all subjects in one form, can send it to the class WhatsApp group with one tap (the text names no child), and goes through **Daily check** in the morning. A child whose parent did not sign is shown as "Sign missing", never as "not done", and does not lower the class goal. **Signed in diary: several at once** takes in the paper diaries of children whose parents have no phone here.

The classroom screen and the bot name only children who finished. For the rest they give a number; the names are in the daily check on the teacher's phone. A class teacher who wants the names on the screen turns them on under **Settings**.

On a day without homework the class teacher presses **None that day**, and parents see that it was not forgotten.

A mistake in the homework can be corrected while parents can still sign. Signs on the old text go, and those parents are asked to sign again. Subject teachers give and check only their own homework; children, parents and settings belong to the class teacher.

A child who leaves is removed with **Edit**, which also deletes their records. The school's admin teacher can move a child to another class of the school there, with parents and phones.

## Why homework was not done, and what happens then

| Cause | What the portal does |
| --- | --- |
| Not understood | The parent picks "Did not understand" and can write which question. The teacher sees it under **Stuck questions**; the class screen shows only subject and question number. **I explained it again** tells those parents. |
| Absent | The teacher taps **Absent** in the daily check. It never counts as "not done", and neither does a parent's "Was ill". The missed work appears on the parent's **Progress** page. |
| Too much at once | Each homework can carry its minutes. The class total is compared with the School Bag Policy 2020. |
| Someone else did it | The teacher's check and the lucky check have the last word. |
| It keeps happening | The class teacher opens a support plan on the child's page: talked, called, met, plan. Its notes are for the class teacher only; the admin sees only how many plans are open. |

**The signed ones are fine** in the daily check marks every answer a parent signed as done. It never fills in a missing sign and never replaces a mark made by hand.

The school's **Today** page lists what needs the admin. **Report** prints one month without any child's name and shows who changed logins, teachers and classes in the last year.

## School list

`server/src/schools/source.js` is the only place that knows where schools come from. With `PORTAL_MONGODB_URI` set, it reads name, UDISE code, block and district from the DNH ICT portal's database and never writes there. Without it, the 48 school names in `dnh-list.json` (copied from that portal's code) are used. Refresh with **Update school list** on the admin page or `npm run sync-schools --prefix server`.

## Before real parents use it

- Passkeys need HTTPS and are tied to the domain. Choose the final domain first; if it changes, every parent registers again.
- Set `NODE_ENV=production`, `APP_ORIGIN` (not needed on Render) and `MONGODB_URI`. The sign-in and reminder keys are made on the first start and kept in the database. After `npm run setup`, `npm start --prefix server` serves the app and the API together.
- `render.yaml` sets up one Render service that serves everything. Push this folder to a Git repository, choose **New > Blueprint** on Render and fill in the values it asks for. Any other host with Node 22 works too: `npm run build:deploy`, then `npm start`.
- Use a new, separate database for easyStudy, with its own user. MongoDB Atlas makes no backups of a free database, see **Backup** below.
- Render's free plan sleeps after 15 minutes without visitors. From 6:30 AM to 10:30 PM India time the portal visits its own address every 10 minutes, so after the first visit of the day it stays on until night (`KEEP_AWAKE=off` stops this). That is about 500 of the 750 free hours a month, which all free services of a Render workspace share. It cannot wake itself: the first visitor does, or `.github/workflows/evening-reminder.yml`, where `PORTAL_URL` must be the portal's address. A paid plan never sleeps.
- The app itself is kept on each phone (`client/public/sw.js`), so it opens at once and says that the portal is waking up. Homework and names are never kept there.
- Cheap phones and slow lines: every page is a file of its own (`PAGES` in `client/vite.config.js`, a new page belongs there and in `main.jsx`), and the first picture in `index.html` needs no other file. Phones with 2 GB of memory or less, or with data saving on, get fewer small animations (`.light-phone` in `client/src/css/fx.css`).
- Do not load the dummy data on the real database: its passwords are public. On an empty database the first admin comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD`; change that password after the first sign-in. Another way: `npm run create-admin --prefix server -- you@school.example "Your Name"`.
- A phone's PIN also passes the scan, so a child who knows it can sign. The lucky check and the teacher's own mark are there for this.

## Backup

The main admin finds **System** next to **Schools**: space in the database, the last evening reminder, whether the bot's chat is connected, and **Download a backup**. That is one file with everything, encrypted with a password chosen at that moment (AES-256-GCM). Without the password nobody can open it. The server's own keys are not in it. Download one every week.

To put it back, point `MONGODB_URI` at a new, empty database and run:

    BACKUP_PASSWORD='the password of the file' npm run restore --prefix server -- /path/to/easystudy-2026-12-30.backup

It checks the whole file first and refuses a database that already has classes. Parents keep their phones as long as the address of the portal stays the same; staff sign in again, and parents turn the evening reminder on again.

Main admin locked out? On the server set `ADMIN_RESET_PASSWORD` (`ADMIN_EMAIL` must be their address) and restart. It works once as a first password; then remove the value.

## Privacy

`/privacy` tells parents in Hindi and English what is kept and who sees it, and is linked where they register. There a parent can also take back their permission: their phones and reminders go at once, and the paper diary takes over. The school should read that page before the first parent registers. `/help` has short guides for parents, teachers and the school admin.

The main admin writes on the **System** page whom parents can ask about their data; it appears on `/privacy`. There, too, homework older than 400 days can be removed with its signs and files. The school's **Report** page lists who signed in and who opened a list of children; those lines leave after 400 days.

India's data protection rules (DPDP Rules 2025) apply to schools in full from May 2027. They ask for a parent's permission before a child's data is used, so collect permission slips before entering real names, and tell the parents and the Data Protection Board without delay if data ever leaks.

## Month report

The class teacher finds it on the class page: a register with every child and every homework day of a month, made for printing or saving as PDF (`server/src/report.js`). Missing signs, illness and absence are shown apart and never count against a child. The school's own report has numbers of whole classes only.

## Notebook photos

Off until the class teacher turns them on under **Settings**. Then a parent can add a photo of the notebook page of each subject on the page where they sign, up to the time the sign closes. Nobody has to. The class teacher, and the subject teacher who gave that homework, look through them in the daily check; the portal does not show them to admins or on the classroom screen.

The phone makes the photo small, and the server removes the place, time and phone details from it (`server/src/jpeg.js`). MongoDB deletes it 7 days after the homework was due. It also goes when the parent takes back their permission, when their phone is removed, and when the child changes class. Photos are not in the backup and use at most 30% of the database (`server/src/routes/photos.js`).

## Security

- A new QR code opens only the children the teacher manages. A parent with a child in another class gets a second code from that teacher.
- Messages about one child are seen by the class teacher, not by subject teachers.
- A classroom screen changes the lucky check of the latest homework day only.
- Passwords that are easy to guess are refused. After 10 wrong ones a login waits 15 minutes on that connection.

## Evening reminder

Parents turn it on from their homework page. At `REMINDER_TIME` (7:30 PM India time) the server sends one message a day, only to parents who still have homework to sign. The message never names the child.

- It needs HTTPS. The portal makes the two `VAPID_` keys by itself in production; the demo uses temporary ones.
- On iPhone the parent first adds easyStudy to the Home Screen.
- The server must be running at that time, see the free plan above.

## The panel bot

Copy Bhai reads who finished, praises, gives an activity from the teacher's list, runs the lucky check and tells jokes. The teacher can tap, type or speak: "kisne homework kiya", "ek activity do", "lucky check", "chup", "kitne baki hain", "aarav ki tareef karo", "ek aur", "phir se bolo", "english mein bolo".

- Commands are in `client/src/bot/commands.js`, what it says is in `lines.js`. Words are compared by how they sound (`words.js`), so "nahi", "nhi" and "नहीं" are the same. A sentence with a word that has nothing to do with the panel goes to the chat; voice is in `speech.js`.
- The screen is in English. The bot speaks Hindi or English, chosen with **Bot voice** on the panel, together with the speed and the voice (or by words: "dheere bolo", "tez bolo"). This is kept on that device. It uses the voices the browser offers, the best one first (`voices.js`); when one fails or the internet is gone, the next one takes over. Without a Hindi voice it says its lines in English, and the panel shows how to add one.
- Free chat works when `OPENROUTER_API_KEY` is set. The class list and the homework results are never sent. Names in the teacher's message are removed when they sound like a name on the class list, which can miss an unusual spelling.
- Listening uses the browser's own speech service, which may send the sound to the browser maker's servers.

### Class games

**Games** on the panel (or "paheli pucho", "maths quiz", "antakshari khelo") starts riddles, a number quiz or antakshari for two teams. The first with 5 points wins. The sums follow the class: adding in class 1, then tables. Riddles and letters are in `client/src/bot/gameList.js`, the rules in `games.js`. Nothing is saved, no child is named, and no OpenRouter key is needed.

## Not built yet

SMS or WhatsApp messages to each parent.
