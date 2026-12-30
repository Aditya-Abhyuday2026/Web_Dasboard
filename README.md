# Krushi Shetra supervisor dashboard

Shows the farmers' Google Form responses (Gujarati and English), the pilots registered in the
mobile app, and lets the supervisor assign each request to a pilot. The request then appears in
that pilot's app.

```
Google Forms ──► form script ──► Dashboard (this folder, on Render) ──► Backend ◄── Mobile app
```

The dashboard keeps no data. It asks the backend, so **the backend must be running at an address
Render can reach**.

## Logins

| Address | Who | What |
| --- | --- | --- |
| `/register` | New supervisor | Name, mobile number, one or more districts, at least 2 drones (UAN number, DGCA certificate number and file for each) and a password |
| `/login` | Approved supervisor | Mobile number and password. Opens the dashboard at `/`: sidebar with Dashboard (income and jobs of their districts), Requests, Pilots and Profile |
| `/forgot-password` | Supervisor or pilot | Registered mobile number, then a new password |
| `/admin` | Admin | Sidebar with Dashboard (a pie chart of the income by district in rupees or percentage, for all time, 6 or 3 months or chosen dates), Farmer requests (the admin chooses the pilot), New supervisors (registrations to approve or reject), Supervisors (all details; stop, remove), Pilots, Notifications (each farmer request and its phase; the number in the menu counts those not opened yet; removable) and Profile. No page links to it |

- The first admin login is in the README of the (private) backend. **Change it at once** with
  "Change password" in the admin panel: anyone can guess it.
- A rejected supervisor is logged out at once, and may register again with corrected details.
- After 5 wrong passwords an account is locked for 15 minutes. A login lasts 12 hours. Changing a
  password logs out that account everywhere else.
- Supervisors add pilots under **Pilots → Add pilot** with the same details as in the mobile app.
  The pilot logs in to the app with the mobile number and password given there.
- A supervisor sees and assigns only the requests and pilots of their own districts. When
  several supervisors have the same district, each of them sees it.
- Requests from a district without an approved supervisor go to **Farmer requests** in the admin panel,
  where the admin assigns any registered pilot.
- A supervisor whose own pilots cannot take a request presses **Ask admin for a pilot** in it. The
  request then appears in the same admin list. If the pilot declines, it goes back to that list.
- The numbers in both menus count only what was not opened yet. Opening the details lowers them; when
  the item changes, for example because a pilot declines, it counts again.
- **Set new password** is for a pilot who forgot it: their supervisor (Pilots) or the admin (Pilots)
  chooses a new one and tells the pilot, who is logged out everywhere.
- **Stop temporarily** ends the login of a supervisor (admin panel) or pilot (Pilots section) until
  **Start again**. **Remove** deletes the account; a pilot with unfinished jobs cannot be removed.
- The admin sets the **Help & Support number** of the mobile app under Profile.
- The admin can use **Forgot password** only after saving a mobile number under Profile.
- Accounts are kept in the backend. The dashboard and the backend must be updated together.

## 1. Connect the Google Forms (once, done by the owner of the forms)

1. Set `GOOGLE_FORM_KEY` in the backend's `.env` (32 or more random characters) and restart the backend.
2. Copy [`google-form/Code.gs`](google-form/Code.gs), put the same key in `FORM_KEY`, and send it
   privately to the owner of the forms. Never commit the key to GitHub.
3. The owner opens <https://script.google.com> → **New project**, pastes the script, and puts in the
   two form **edit** links (they end in `/edit`; the link farmers open does not work).
4. The owner chooses `setup` next to **Run**, presses **Run** and allows access. The log shows the
   form titles and how many responses were sent.

The API behind it, for any other sender: `POST https://krushi-shetra-dashboard-86sl.onrender.com/api/form-responses`
with the header `X-Form-Key` and `{"responses":[{"id","submittedAt","answers":{"<question id>":"…"}}]}`.
The key can only add responses; it cannot read anything.

Aadhaar numbers: the script sends only the last 4 digits. The full number stays in Google.

## Or use the form in this dashboard

`/form` (for example <https://krushi-shetra-dashboard-86sl.onrender.com/form>) asks nearly the same questions in
Gujarati and English, and sends each answer straight to the dashboard. It needs no Google account or
script. `/form?lang=en` opens in English. The questions are in `public/form-questions.js`. Unlike the
Google Forms it is only for service requests, asks for no email, Aadhaar or who brings the spray material, and the taluka and village are chosen from the official
list in `data/gujarat-lgd.json` (a copy of the one in the backend) or typed after choosing "Other".

## 2. Run it on your computer

`.env` here already has the key that matches the backend's `.env`. Start the backend, then in this folder:

```
D:\Aditya\nodejs\node.exe server.js
```

Open <http://localhost:4000>.

## 3. Put it on Render

1. Put this folder in its own GitHub repository. `.gitignore` leaves out `.env`; never upload it.
2. On Render: **New → Blueprint**, choose the repository. It reads `render.yaml`.
   (Or **New → Web Service**: build command `true`, start command `node server.js`.)
3. Fill in the two values Render asks for:

   | Name | Value |
   | --- | --- |
   | `BACKEND_URL` | Public https address of the backend, without `/api/v1` |
   | `SUPERVISOR_API_KEY` | Same value as in the backend's `.env` |

The mobile app must use the same backend: a request assigned in one backend is not visible in
another.

## What to know

- Without `MONGODB_URI` the backend keeps everything in memory and loses it on a restart.
- With `SUPERVISOR_API_KEY` set in the backend, a pilot sees only the new requests assigned to
  them. Remove it and every pilot sees all new requests, as before.
- The pilot sees a new assignment after login or after pulling the list down to refresh.
- The script sends a response when the farmer submits, and re-sends the last 60 days every 10
  minutes. Each response is added only once.
- Area is converted for the app and the price: 1 acre = 2.5 vigha, 1 hectare = 6.18 vigha,
  1 bigha = 1 vigha. Change `AREA_UNITS` in `src/modules/forms/googleForm.mapping.ts` of the backend if
  your area uses another measure.
- If you delete and re-create a question in a form, or change the text of a choice, update the
  same file. "Unreadable" at the top of the dashboard counts responses that could not be used, for
  example without a valid mobile number.

Tests: `node --test`
