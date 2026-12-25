/**
 * The farmer form, based on the two Google Forms: [Gujarati, English].
 * `ids` are the Google question ids and the choice texts are Google's too, because the backend
 * recognises answers by them (backend/src/modules/forms/googleForm.mapping.ts).
 */
const spraying = (a) => a.service === 0 || a.service === 2;
const crops = (season) => (a) => a.season === season;
const VEGETABLES = ['શાકભાજી', 'Vegetables'];
const MOONG = ['મગ', 'Moong'];
const SESAME = ['તલ', 'Sesame (Til)'];
const SEASONS = [
  ['ખરીફ (ચોમાસું: જૂન – ઑક્ટો)', 'Kharif (Monsoon: Jun – Oct)'],
  ['રવી (શિયાળુ: નવે – માર્ચ)', 'Rabi (Winter: Nov – Mar)'],
  ['ઉનાળુ / ઝાયદ (માર્ચ – જૂન)', 'Zaid / Summer (Mar – Jun)'],
  ['બારમાસી / બાગાયત', 'Perennial / Horticulture'],
];
const cropQuestion = (key, season, ids, options) => ({
  key, ids, type: 'many', other: true, required: true, show: crops(season), options,
  title: [`પાક – ${SEASONS[season][0]}`, `Crop – ${SEASONS[season][1]}`],
});

/** Every form is a request for the drone service. The backend needs this answer of the Google Forms, so it is always sent. */
export const PURPOSE = {
  ids: [171146896, 1283301896],
  answer: ['નોંધણી કરો અને ડ્રોન સેવાની વિનંતી કરો (છંટકાવ / સર્વેલન્સ)', 'Register and request drone service (spraying / surveillance)'],
};

export const TEXT = {
  title: ['સ્માર્ટ એગ્રી ટેક – ખેડૂત નોંધણી અને ડ્રોન છંટકાવ વિનંતી', 'Smart Agri Tech – Farmer Registration & Drone Spraying Request'],
  intro: [
    'સ્માર્ટ એગ્રી ટેક / નમો ડ્રોન કાર્યક્રમ હેઠળ ખેડૂત તરીકે નોંધણી કરો અને ડ્રોન દ્વારા છંટકાવ અથવા પાક સર્વેલન્સની વિનંતી કરો. તમારી વિનંતી તમારા જિલ્લાના સુપરવાઇઝરને જશે, જે તારીખ નક્કી કરવા તમને ફોન કરશે.',
    'Register as a farmer and request drone spraying or crop surveillance under the Smart Agri Tech / Namo Drone programme. Your request goes to the supervisor of your district, who will call you to confirm the date.',
  ],
  thanks: [
    'આભાર! તમારી વિનંતી તમારા જિલ્લાના સુપરવાઇઝરને મોકલવામાં આવી છે. તેઓ તમે આપેલા મોબાઇલ નંબર પર ફોન કરશે.',
    'Thank you! Your request has been sent to your district supervisor. They will call you on the mobile number you gave.',
  ],
  another: ['બીજું ફોર્મ ભરો', 'Submit another response'],
  submit: ['સબમિટ કરો', 'Submit'],
  material: ['નોંધ: છંટકાવની સામગ્રી (દવા / ખાતર) તમારે જાતે લાવવાની રહેશે.', 'Note: You have to arrange the spraying material yourself.'],
  sending: ['મોકલાઈ રહ્યું છે…', 'Sending…'],
  type: ['લખો અથવા પસંદ કરો', 'Type or select'],
  noMatch: ['કંઈ મળ્યું નહીં', 'No match'],
  other: ['અન્ય', 'Other'],
  otherVillage: ['ગામનું નામ લખો', 'Write the name of your village'],
  loading: ['યાદી ખૂલી રહી છે…', 'Loading the list…'],
  noList: ['યાદી ખૂલી નથી.', 'The list did not load.'],
  retry: ['ફરી પ્રયાસ કરો', 'Try again'],
  required: ['આ પ્રશ્નનો જવાબ જરૂરી છે', 'This is a required question'],
  fix: ['લાલ રંગમાં બતાવેલા પ્રશ્નો તપાસો.', 'Check the questions marked in red.'],
  refused: ['વિગતો સ્વીકારાઈ નથી. મોબાઇલ નંબર અને વિસ્તાર તપાસો.', 'The details were not accepted. Check the mobile number and the area.'],
  failed: [
    'ફોર્મ મોકલાયું નથી. તમારા જવાબો અહીં જ છે – થોડી વાર પછી ફરી સબમિટ કરો.',
    'The form was not sent. Your answers are still here. Press Submit again in a little while.',
  ],
};

export const QUESTIONS = [
  { section: ['1. ખેડૂતની અંગત વિગતો', '1. Farmer personal details'] },
  { key: 'name', ids: [2146847915, 1257597188], type: 'text', required: true, max: 80, autocomplete: 'name', title: ['પૂરું નામ', 'Full name'] },
  {
    key: 'mobile', ids: [1728426868, 1180363087], type: 'digits', required: true, max: 10, pattern: /^[6-9]\d{9}$/,
    title: ['મોબાઇલ નંબર', 'Mobile number'],
    help: ['+91 વગર 10 અંકનો મોબાઇલ નંબર', '10-digit mobile number, without +91'],
    error: ['માન્ય 10 અંકનો મોબાઇલ નંબર લખો', 'Please enter a valid 10-digit mobile number'],
  },
  {
    key: 'district', ids: [2061817842, 1389868257], type: 'list', required: true, title: ['જિલ્લો', 'District'],
    // The number is the district's code in data/gujarat-lgd.json, which has its talukas and villages.
    options: [
      ['અમદાવાદ', 'Ahmedabad', 438], ['અમરેલી', 'Amreli', 439], ['આણંદ', 'Anand', 440], ['અરવલ્લી', 'Aravalli', 672], ['બનાસકાંઠા', 'Banaskantha', 441],
      ['ભરૂચ', 'Bharuch', 442], ['ભાવનગર', 'Bhavnagar', 443], ['બોટાદ', 'Botad', 676], ['છોટા ઉદેપુર', 'Chhota Udaipur', 668], ['દાહોદ', 'Dahod', 445],
      ['ડાંગ', 'Dang', 444], ['દેવભૂમિ દ્વારકા', 'Devbhumi Dwarka', 674], ['ગાંધીનગર', 'Gandhinagar', 446], ['ગીર સોમનાથ', 'Gir Somnath', 675],
      ['જામનગર', 'Jamnagar', 447], ['જૂનાગઢ', 'Junagadh', 448], ['ખેડા', 'Kheda', 450], ['કચ્છ', 'Kutch', 449], ['મહીસાગર', 'Mahisagar', 669],
      ['મહેસાણા', 'Mehsana', 451], ['મોરબી', 'Morbi', 673], ['નર્મદા', 'Narmada', 452], ['નવસારી', 'Navsari', 453], ['પંચમહાલ', 'Panchmahal', 454],
      ['પાટણ', 'Patan', 455], ['પોરબંદર', 'Porbandar', 456], ['રાજકોટ', 'Rajkot', 457], ['સાબરકાંઠા', 'Sabarkantha', 458], ['સુરત', 'Surat', 459],
      ['સુરેન્દ્રનગર', 'Surendranagar', 460], ['તાપી', 'Tapi', 641], ['વડોદરા', 'Vadodara', 461], ['વલસાડ', 'Valsad', 462], ['વાવ-થરાદ', 'Vav-Tharad', 789],
    ],
  },
  { key: 'taluka', ids: [2106508299, 986876320], type: 'place', parent: 'district', required: true, title: ['તાલુકો', 'Taluka'], first: ['પહેલા જિલ્લો પસંદ કરો', 'Choose the district first'] },
  {
    key: 'village', ids: [622782765, 880765081], type: 'place', parent: 'taluka', other: true, required: true, title: ['ગામ', 'Village'],
    first: ['પહેલા તાલુકો પસંદ કરો', 'Choose the taluka first'],
    help: ['તમારું ગામ યાદીમાં ન હોય તો યાદીના અંતે "અન્ય" પસંદ કરો.', 'If your village is not in the list, choose "Other" at the end of the list.'],
  },

  { section: ['2. છંટકાવની વિગતો', '2. Spraying details'] },
  {
    key: 'service', ids: [1901314149, 1734239893], type: 'one', required: true, title: ['સેવાનો પ્રકાર', 'Service type'],
    options: [['છંટકાવ', 'Spraying'], ['સર્વેલન્સ (પાક આરોગ્ય સર્વે)', 'Surveillance (crop health survey)'], ['બંને', 'Both']],
  },
  {
    key: 'season', ids: [134703718, 447185371], type: 'one', required: true, title: ['ઋતુ', 'Season'], options: SEASONS,
    help: ['પાકની ઋતુ પસંદ કરો – નીચે તે ઋતુના પાક દેખાશે', 'Select the season of the crop. The crops for that season appear below.'],
  },
  cropQuestion('cropKharif', 0, [1787634953, 1509457109], [
    ['કપાસ', 'Cotton'], ['મગફળી', 'Groundnut'], ['ડાંગર', 'Paddy (Rice)'], ['બાજરી', 'Bajra'], ['મકાઈ', 'Maize'], ['એરંડા', 'Castor'],
    ['સોયાબીન', 'Soybean'], ['તુવેર', 'Tur (Pigeon pea)'], MOONG, ['અડદ', 'Urad'], SESAME, VEGETABLES,
  ]),
  cropQuestion('cropRabi', 1, [1088275153, 786994253], [
    ['ઘઉં', 'Wheat'], ['જીરું', 'Cumin (Jeera)'], ['રાઈ', 'Mustard (Rai)'], ['ચણા', 'Gram (Chana)'], ['બટાકા', 'Potato'], ['ડુંગળી', 'Onion'],
    ['લસણ', 'Garlic'], ['વરિયાળી', 'Fennel (Variyali)'], ['ધાણા', 'Coriander (Dhana)'], ['ઇસબગુલ', 'Isabgol'], VEGETABLES,
  ]),
  cropQuestion('cropZaid', 2, [1573949358, 1400828971], [
    ['ઉનાળુ મગફળી', 'Summer Groundnut'], ['ઉનાળુ બાજરી', 'Summer Bajra'], MOONG, SESAME, ['તરબૂચ / શક્કરટેટી', 'Watermelon / Muskmelon'],
    VEGETABLES, ['ઘાસચારો', 'Fodder crops'],
  ]),
  cropQuestion('cropOther', 3, [298109440, 595787910], [
    ['શેરડી', 'Sugarcane'], ['કેરી', 'Mango'], ['કેળા', 'Banana'], ['દાડમ', 'Pomegranate'], ['પપૈયા', 'Papaya'], ['ચીકુ', 'Chikoo (Sapota)'],
    ['નાળિયેર', 'Coconut'], ['લીંબુ', 'Lemon / Citrus'],
  ]),

  { section: ['3. શું, કેટલું અને ક્યાં', '3. What, how much and where'] },
  {
    key: 'spray', ids: [1943212023, 1426941844], type: 'many', other: true, show: spraying, title: ['શું છાંટવું છે?', 'What to spray'],
    options: [
      ['જંતુનાશક દવા', 'Pesticide / insecticide (medicine)'], ['ફૂગનાશક', 'Fungicide'], ['નીંદણનાશક', 'Herbicide / weedicide'],
      ['પ્રવાહી ખાતર / સૂક્ષ્મ પોષક તત્વો (દા.ત. નેનો યુરિયા, નેનો DAP)', 'Liquid fertilizer / micronutrient (e.g. Nano Urea, Nano DAP)'],
      ['જૈવિક / ઓર્ગેનિક દવા', 'Bio-pesticide / organic'], ['વૃદ્ધિ નિયંત્રક (PGR)', 'Plant growth regulator'], ['ફક્ત પાણી', 'Water only'],
    ],
  },
  {
    key: 'area', ids: [971056692, 131268718], type: 'number', required: true, max: 8, pattern: /^(?=.*[1-9])\d+(\.\d+)?$/,
    title: ['છંટકાવ / સર્વે કરવાનો વિસ્તાર', 'Area to be sprayed / surveyed'], error: ['સંખ્યા લખો, દા.ત. 2.5', 'Enter a number, e.g. 2.5'],
  },
  {
    key: 'areaUnit', ids: [2062067475, 1060961120], type: 'one', required: true, title: ['વિસ્તારનો એકમ', 'Area unit'],
    options: [['એકર', 'Acre'], ['બીઘા', 'Bigha'], ['હેક્ટર', 'Hectare'], ['વીઘા', 'Vigha']],
  },
  { key: 'survey', ids: [1871229983, 1739631884], type: 'text', max: 200, title: ['સર્વે નંબર / ખેતરની ઓળખ (વૈકલ્પિક)', 'Survey number / landmark of the field (optional)'] },
  {
    key: 'maps', ids: [390821353, 67366446], type: 'text', max: 500,
    title: ['ખેતરની Google Maps લોકેશન લિંક (વૈકલ્પિક)', 'Google Maps location link of the field (optional)'],
    help: ['Google Maps ખોલો → ખેતર પર લાંબું દબાવો → Share → Copy link → અહીં પેસ્ટ કરો', 'Open Google Maps → long-press on your field → Share → Copy link → paste here'],
  },
  { key: 'date', ids: [1534453957, 306222926], type: 'date', title: ['છંટકાવની તારીખ', 'Date of Spraying'] },
  { key: 'notes', ids: [542005471, 1078995763], type: 'long', max: 1000, title: ['અન્ય કોઈ વિગત (વૈકલ્પિક)', 'Any other details (optional)'] },

  { section: ['સંમતિ', 'Consent'] },
  {
    key: 'consent', ids: [645491952, 162227237], type: 'many', required: true, title: ['સંમતિ', 'Consent'],
    options: [[
      'હું સંમત છું કે મારી વિગતોનો ઉપયોગ કાર્યક્રમ અને મારા જિલ્લાના સુપરવાઇઝર મારો સંપર્ક કરવા અને ડ્રોન સેવા આપવા માટે કરી શકે છે.',
      'I agree that my details may be used by the programme and my district supervisor to contact me and provide drone services.',
    ]],
  },
];

/** Every district as [backend id, English name], for the supervisor and pilot registration. */
export const DISTRICTS = QUESTIONS.find((question) => question.key === 'district').options
  .map(([, name, code]) => [`GJ-D${code}`, name]).sort((a, b) => a[1].localeCompare(b[1]));
