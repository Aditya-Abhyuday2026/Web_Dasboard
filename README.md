# Krushi Shetra supervisor dashboard

Shows the farmers' Google Form responses (Gujarati and English), the pilots registered in the
mobile app, and lets the supervisor assign each request to a pilot. The request then appears in
that pilot's app.

```
Google Forms ──► Apps Script ──► Backend ◄── Dashboard (this folder, on Render)
                                    ▲
                                    └────── Mobile app (pilot, farmer)
```

The dashboard keeps no data. It asks the backend, so **the backend must be running at an address
Render can reach**.

## 1. Connect the Google Forms (once, about 10 minutes)

1. Open <https://script.google.com> with the Google account that owns the forms → **New project**.
2. Delete what is there and paste all of [`google-form/Code.gs`](google-form/Code.gs).
3. At the top, replace the two `PASTE …` texts with the **edit** links of the Gujarati and the
   English form. Open the form for editing and copy the address; it ends in `/edit`. The link you
   send to farmers does not work here.
4. Choose `setup` next to **Run**, press **Run** and allow access. The log shows both form titles
   and a line `GOOGLE_FORM_FEED_KEY=…`. Copy that key.
5. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**. Press
   **Deploy** and copy the web app address (it ends in `/exec`). Without the key it returns nothing.
6. Put both values in the backend's `.env` and restart the backend:

   ```
   GOOGLE_FORM_FEED_URL=https://script.google.com/macros/s/…/exec
   GOOGLE_FORM_FEED_KEY=…
   ```

After changing `Code.gs`, publish it again: **Deploy → Manage deployments → Edit → New version**.

Aadhaar numbers: the script sends only the last 4 digits. The full number stays in Google.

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
- The form is read again at most every 30 seconds, or at once with **Refresh**.
- Area is converted for the app and the price: 1 acre = 2.5 vigha, 1 hectare = 6.18 vigha,
  1 bigha = 1 vigha. Change `AREA_UNITS` in `backend/src/modules/forms/googleForm.mapping.ts` if
  your area uses another measure.
- If you delete and re-create a question in a form, or change the text of a choice, update the
  same file. "Unreadable" at the top of the dashboard counts responses that could not be used, for
  example without a valid mobile number.

Tests: `node --test`
