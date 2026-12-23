/**
 * The questions of the two Google Forms, word for word: [Gujarati, English].
 * `ids` are the Google question ids and the choice texts are Google's too, because the backend
 * recognises answers by them (backend/src/modules/forms/googleForm.mapping.ts).
 */
const request = (a) => a.purpose === 0;
const spraying = (a) => request(a) && (a.service === 0 || a.service === 2);
const crops = (season) => (a) => request(a) && a.season === season;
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
  sending: ['મોકલાઈ રહ્યું છે…', 'Sending…'],
  choose: ['પસંદ કરો', 'Choose'],
  other: ['અન્ય', 'Other'],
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
    key: 'email', ids: [1924105216, 55431367], type: 'email', max: 200, autocomplete: 'email', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    title: ['ઈમેલ (વૈકલ્પિક)', 'Email (optional)'], error: ['માન્ય ઈમેલ લખો', 'Please enter a valid email'],
  },
  {
    key: 'aadhaar', ids: [727873533, 77190581], type: 'digits', max: 12, pattern: /^[2-9]\d{11}$/,
    title: ['આધાર નંબર (વૈકલ્પિક)', 'Aadhaar number (optional)'],
    help: ['12 અંક, જગ્યા વગર. ફક્ત યોજનામાં તમારી ચકાસણી માટે.', '12 digits, no spaces. Used only to verify you for the scheme.'],
    error: ['આધાર નંબર 12 અંકનો હોવો જોઈએ', 'Aadhaar must be 12 digits'],
  },
  {
    key: 'district', ids: [2061817842, 1389868257], type: 'list', required: true, title: ['જિલ્લો', 'District'],
    options: [
      ['અમદાવાદ', 'Ahmedabad'], ['અમરેલી', 'Amreli'], ['આણંદ', 'Anand'], ['અરવલ્લી', 'Aravalli'], ['બનાસકાંઠા', 'Banaskantha'],
      ['ભરૂચ', 'Bharuch'], ['ભાવનગર', 'Bhavnagar'], ['બોટાદ', 'Botad'], ['છોટા ઉદેપુર', 'Chhota Udaipur'], ['દાહોદ', 'Dahod'],
      ['ડાંગ', 'Dang'], ['દેવભૂમિ દ્વારકા', 'Devbhumi Dwarka'], ['ગાંધીનગર', 'Gandhinagar'], ['ગીર સોમનાથ', 'Gir Somnath'],
      ['જામનગર', 'Jamnagar'], ['જૂનાગઢ', 'Junagadh'], ['ખેડા', 'Kheda'], ['કચ્છ', 'Kutch'], ['મહીસાગર', 'Mahisagar'],
      ['મહેસાણા', 'Mehsana'], ['મોરબી', 'Morbi'], ['નર્મદા', 'Narmada'], ['નવસારી', 'Navsari'], ['પંચમહાલ', 'Panchmahal'],
      ['પાટણ', 'Patan'], ['પોરબંદર', 'Porbandar'], ['રાજકોટ', 'Rajkot'], ['સાબરકાંઠા', 'Sabarkantha'], ['સુરત', 'Surat'],
      ['સુરેન્દ્રનગર', 'Surendranagar'], ['તાપી', 'Tapi'], ['વડોદરા', 'Vadodara'], ['વલસાડ', 'Valsad'], ['વાવ-થરાદ', 'Vav-Tharad'],
    ],
  },
  { key: 'taluka', ids: [2106508299, 986876320], type: 'text', required: true, max: 60, title: ['તાલુકો', 'Taluka'] },
  { key: 'village', ids: [622782765, 880765081], type: 'text', required: true, max: 60, title: ['ગામ', 'Village'] },
  {
    key: 'purpose', ids: [171146896, 1283301896], type: 'one', required: true, title: ['તમે શું કરવા માંગો છો?', 'What would you like to do?'],
    options: [
      ['નોંધણી કરો અને ડ્રોન સેવાની વિનંતી કરો (છંટકાવ / સર્વેલન્સ)', 'Register and request drone service (spraying / surveillance)'],
      ['ફક્ત પ્રશ્ન / પૂછપરછ કરવી છે', 'Only ask a question / inquiry'],
    ],
  },

  { section: ['2. છંટકાવની વિગતો', '2. Spraying details'], show: request },
  {
    key: 'service', ids: [1901314149, 1734239893], type: 'one', required: true, show: request, title: ['સેવાનો પ્રકાર', 'Service type'],
    options: [['છંટકાવ', 'Spraying'], ['સર્વેલન્સ (પાક આરોગ્ય સર્વે)', 'Surveillance (crop health survey)'], ['બંને', 'Both']],
  },
  {
    key: 'season', ids: [134703718, 447185371], type: 'one', required: true, show: request, title: ['ઋતુ', 'Season'], options: SEASONS,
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

  { section: ['3. શું, કેટલું અને ક્યાં', '3. What, how much and where'], show: request },
  {
    key: 'spray', ids: [1943212023, 1426941844], type: 'many', other: true, show: spraying, title: ['શું છાંટવું છે?', 'What to spray'],
    options: [
      ['જંતુનાશક દવા', 'Pesticide / insecticide (medicine)'], ['ફૂગનાશક', 'Fungicide'], ['નીંદણનાશક', 'Herbicide / weedicide'],
      ['પ્રવાહી ખાતર / સૂક્ષ્મ પોષક તત્વો (દા.ત. નેનો યુરિયા, નેનો DAP)', 'Liquid fertilizer / micronutrient (e.g. Nano Urea, Nano DAP)'],
      ['જૈવિક / ઓર્ગેનિક દવા', 'Bio-pesticide / organic'], ['વૃદ્ધિ નિયંત્રક (PGR)', 'Plant growth regulator'], ['ફક્ત પાણી', 'Water only'],
    ],
  },
  {
    key: 'material', ids: [1108440915, 2143546084], type: 'one', required: true, show: spraying,
    title: ['છંટકાવની દવા કોણ લાવશે?', 'Who will arrange the spray material?'],
    options: [['હું લાવીશ', 'I will provide it'], ['સેવા આપનાર વ્યવસ્થા કરે', 'Service provider should arrange it'], ['ખબર નથી – સલાહ આપો', 'Not sure – please advise']],
  },
  {
    key: 'area', ids: [971056692, 131268718], type: 'number', required: true, show: request, max: 8, pattern: /^(?=.*[1-9])\d+(\.\d+)?$/,
    title: ['છંટકાવ / સર્વે કરવાનો વિસ્તાર', 'Area to be sprayed / surveyed'], error: ['સંખ્યા લખો, દા.ત. 2.5', 'Enter a number, e.g. 2.5'],
  },
  {
    key: 'areaUnit', ids: [2062067475, 1060961120], type: 'one', required: true, show: request, title: ['વિસ્તારનો એકમ', 'Area unit'],
    options: [['એકર', 'Acre'], ['બીઘા', 'Bigha'], ['હેક્ટર', 'Hectare'], ['વીઘા', 'Vigha']],
  },
  { key: 'survey', ids: [1871229983, 1739631884], type: 'text', max: 200, show: request, title: ['સર્વે નંબર / ખેતરની ઓળખ (વૈકલ્પિક)', 'Survey number / landmark of the field (optional)'] },
  {
    key: 'maps', ids: [390821353, 67366446], type: 'text', max: 500, show: request,
    title: ['ખેતરની Google Maps લોકેશન લિંક (વૈકલ્પિક)', 'Google Maps location link of the field (optional)'],
    help: ['Google Maps ખોલો → ખેતર પર લાંબું દબાવો → Share → Copy link → અહીં પેસ્ટ કરો', 'Open Google Maps → long-press on your field → Share → Copy link → paste here'],
  },
  { key: 'date', ids: [1534453957, 306222926], type: 'date', show: request, title: ['પસંદગીની તારીખ', 'Preferred date'] },
  { key: 'notes', ids: [542005471, 1078995763], type: 'long', max: 1000, show: request, title: ['અન્ય કોઈ વિગત (વૈકલ્પિક)', 'Any other details (optional)'] },

  { section: ['તમારો પ્રશ્ન', 'Your question'], show: (a) => a.purpose === 1 },
  { key: 'question', ids: [845829546, 413266588], type: 'long', required: true, max: 2000, show: (a) => a.purpose === 1, title: ['તમારો પ્રશ્ન / પૂછપરછ', 'Your question / inquiry'] },

  { section: ['સંમતિ', 'Consent'], show: (a) => a.purpose !== undefined },
  {
    key: 'consent', ids: [645491952, 162227237], type: 'many', required: true, show: (a) => a.purpose !== undefined, title: ['સંમતિ', 'Consent'],
    options: [[
      'હું સંમત છું કે મારી વિગતોનો ઉપયોગ કાર્યક્રમ અને મારા જિલ્લાના સુપરવાઇઝર મારો સંપર્ક કરવા અને ડ્રોન સેવા આપવા માટે કરી શકે છે.',
      'I agree that my details may be used by the programme and my district supervisor to contact me and provide drone services.',
    ]],
  },
];
