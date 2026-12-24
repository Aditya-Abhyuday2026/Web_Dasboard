# Krushi Shetra supervisor dashboard

Shows the farmers' Google Form responses (Gujarati and English), the pilots registered in the
mobile app, and lets the supervisor assign each request to a pilot. The request then appears in
that pilot's app.

```
Google Forms ──► form script ──► Dashboard (this folder, on Render) ──► Backend ◄── Mobile app
```

The dashboard keeps no data. It asks the backend, so **the backend must be running at an address
Render can reach**.

## 1. Connect the Google Forms (once, done by the owner of the forms)

1. Set `GOOGLE_FORM_KEY` in `backend/.env` (32 or more random characters) and restart the backend.
2. Copy [`google-form/Code.gs`](google-form/Code.gs), put the same key in `FORM_KEY`, and send it
   privately to the owner of the forms. Never commit the key to GitHub.
3. The owner opens <https://script.google.com> → **New project**, pastes the script, and puts in the
   two form **edit** links (they end in `/edit`; the link farmers open does not work).
4. The owner chooses `setup` next to **Run**, presses **Run** and allows access. The log shows the
   form titles and how many responses were sent.

The API behind it, for any other sender: `POST https://krushi-shetra-dashboard.onrender.com/api/form-responses`
with the header `X-Form-Key` and `{"responses":[{"id","submittedAt","answers":{"<question id>":"…"}}]}`.
The key can only add responses; it cannot read anything.

Aadhaar numbers: the script sends only the last 4 digits. The full number stays in Google.

## Or use the form in this dashboard

`/form` (for example <https://krushi-shetra-dashboard.onrender.com/form>) asks nearly the same questions in
Gujarati and English, and sends each answer straight to the dashboard. It needs no Google account or
script. `/form?lang=en` opens in English. The questions are in `public/form-questions.js`. Unlike the
Google Forms it is only for service requests, asks for no email or Aadhaar, and the taluka and village are chosen from the official
list in `data/gujarat-lgd.json` (a copy of the one in the backend) or typed after choosing "Other".

Google keeps no copy of these answers, so they are lost when the backend restarts until it has a
database. Also, anyone with this link can find the dashboard, which has no login: add one before
sharing the link with farmers.

## 2. Run it on your computer

`.env` here already has the key that matches `backend/.env`. Start the backend, then in this folder:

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
   | `SUPERVISOR_API_KEY` | Same value as in `backend/.env` |

The mobile app must use the same backend: a request assigned in one backend is not visible in
another.

## What to know

- **There is no login.** Anyone who has the dashboard address can see farmers' names and mobile
  numbers and can assign work. Do not share the address, and add a login before real use.
- **The backend has no database yet.** When it restarts, pilots, app requests and assignments are
  lost. Google Form responses come back by themselves, but as unassigned.
- With `SUPERVISOR_API_KEY` set in the backend, a pilot sees only the new requests assigned to
  them. Remove it and every pilot sees all new requests, as before.
- The pilot sees a new assignment after login or after pulling the list down to refresh.
- The script sends a response when the farmer submits, and re-sends the last 60 days every 10
  minutes. Each response is added only once.
- Area is converted for the app and the price: 1 acre = 2.5 vigha, 1 hectare = 6.18 vigha,
  1 bigha = 1 vigha. Change `AREA_UNITS` in `backend/src/modules/forms/googleForm.mapping.ts` if
  your area uses another measure.
- If you delete and re-create a question in a form, or change the text of a choice, update the
  same file. "Unreadable" at the top of the dashboard counts responses that could not be used, for
  example without a valid mobile number.

Tests: `node --test`
