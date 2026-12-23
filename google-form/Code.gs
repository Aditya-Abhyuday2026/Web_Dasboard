/**
 * Gives the Krushi Shetra backend the responses of both farmer forms.
 * Set-up steps are in Web_Dashboard/README.md.
 */

// Paste the two EDIT links (they end in /edit), not the links farmers open.
const FORM_EDIT_LINKS = [
  'PASTE THE GUJARATI FORM EDIT LINK HERE',
  'PASTE THE ENGLISH FORM EDIT LINK HERE',
];

// Aadhaar questions (Gujarati, English): only the last 4 digits ever leave Google.
const AADHAAR_ITEMS = ['727873533', '77190581'];

/** Run once: asks for permission, checks both forms and prints the key for the backend. */
function setup() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('KEY')) {
    properties.setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  FORM_EDIT_LINKS.forEach((link) => {
    const form = FormApp.openByUrl(link);
    console.log('Found: ' + form.getTitle() + ' (' + form.getResponses().length + ' responses)');
  });
  console.log('GOOGLE_FORM_FEED_KEY=' + properties.getProperty('KEY'));
}

function doPost(event) {
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  let sent = null;
  try {
    sent = JSON.parse(event.postData.contents).key;
  } catch (error) {
    // Falls through to the refusal below.
  }
  if (!key || sent !== key) return json({ ok: false });

  const responses = [];
  FORM_EDIT_LINKS.forEach((link) => {
    FormApp.openByUrl(link).getResponses().forEach((response) => {
      const answers = {};
      response.getItemResponses().forEach((itemResponse) => {
        const id = String(itemResponse.getItem().getId());
        const value = itemResponse.getResponse();
        if (AADHAAR_ITEMS.indexOf(id) >= 0) {
          answers[id] = String(value).slice(-4);
        } else {
          answers[id] = Array.isArray(value) ? value.map(String) : String(value);
        }
      });
      responses.push({
        id: response.getId(),
        submittedAt: response.getTimestamp().toISOString(),
        answers: answers,
      });
    });
  });
  return json({ ok: true, responses: responses });
}

function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
