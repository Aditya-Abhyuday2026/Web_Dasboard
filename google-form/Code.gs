/**
 * Sends the farmer form responses to the Krushi Shetra dashboard.
 *
 * 1. Paste the EDIT link of each form below (Gujarati and English). It ends in /edit.
 * 2. Fill in FORM_KEY if it is empty (ask the dashboard owner).
 * 3. Choose "setup" next to Run, press Run and allow access.
 *
 * From then on new responses are sent when a farmer submits, and checked again every 10 minutes.
 */
const FORM_EDIT_LINKS = [
  'PASTE THE GUJARATI FORM EDIT LINK HERE',
  'PASTE THE ENGLISH FORM EDIT LINK HERE',
];
const API_URL = 'https://krushi-shetra-dashboard-86sl.onrender.com/api/form-responses';
const FORM_KEY = '';

// Aadhaar questions (Gujarati, English): only the last 4 digits are sent.
const AADHAAR_ITEMS = ['727873533', '77190581'];
const DAYS = 60;
const BATCH = 10;

/** Run once. Running it again is safe. */
function setup() {
  const forms = FORM_EDIT_LINKS.map((link) => FormApp.openByUrl(link));
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === 'sendResponses') ScriptApp.deleteTrigger(trigger);
  });
  forms.forEach((form) => {
    ScriptApp.newTrigger('sendResponses').forForm(form).onFormSubmit().create();
    console.log('Connected: ' + form.getTitle());
  });
  ScriptApp.newTrigger('sendResponses').timeBased().everyMinutes(10).create();
  sendResponses();
}

/** Sends the last 60 days. The dashboard adds each response only once. */
function sendResponses() {
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);
  const responses = [];
  FORM_EDIT_LINKS.forEach((link) => {
    FormApp.openByUrl(link).getResponses(since).forEach((response) => responses.push(toData(response)));
  });
  // Also sent when there are no responses, so the dashboard shows that the form is connected.
  for (let start = 0; start === 0 || start < responses.length; start += BATCH) {
    const answer = UrlFetchApp.fetch(API_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Form-Key': FORM_KEY },
      payload: JSON.stringify({ responses: responses.slice(start, start + BATCH) }),
      muteHttpExceptions: true,
    });
    if (answer.getResponseCode() !== 200) {
      throw new Error('Not sent (' + answer.getResponseCode() + '): ' + answer.getContentText().slice(0, 300));
    }
  }
  console.log('Sent ' + responses.length + ' responses');
}

function toData(response) {
  const answers = {};
  response.getItemResponses().forEach((itemResponse) => {
    const id = String(itemResponse.getItem().getId());
    const value = itemResponse.getResponse();
    if (AADHAAR_ITEMS.indexOf(id) >= 0) {
      answers[id] = String(value).slice(-4);
    } else {
      answers[id] = Array.isArray(value) ? value.map(String) : String(value).slice(0, 1000);
    }
  });
  return { id: response.getId(), submittedAt: response.getTimestamp().toISOString(), answers: answers };
}
