import { check, choices, dialog, field, form, h, passwordFields, send, upload } from './ui.js';

const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
/** Errors about one field that the backend sends without naming the field. */
const TAKEN = {
  MOBILE_ALREADY_REGISTERED: 'mobile',
  RPCLI_ALREADY_REGISTERED: 'profile.rpcliNumber',
  UAN_ALREADY_REGISTERED: 'profile.uanNumber',
};

/** The same details as the pilot registration in the mobile app, in one of the supervisor's own `districts`. */
export function addPilot(districts, added) {
  dialog('Add a pilot', (close) => {
    const f = {
      name: field({ name: 'profile.name', label: 'Full name', maxLength: 60, autocomplete: 'off', check: check.name }),
      mobile: field({ name: 'mobile', label: 'Mobile number', type: 'tel', inputMode: 'tel', autocomplete: 'off', check: check.mobile }),
      email: field({ name: 'profile.email', label: 'Email ID', type: 'email', optional: true, autocomplete: 'off' }),
      state: field({ name: 'profile.address.stateId', label: 'State', options: [['GJ', 'Gujarat']] }),
      district: field({ name: 'profile.address.districtId', label: 'District', options: districts.map(({ id, name }) => [id, name]) }),
      pincode: field({ name: 'profile.address.pincode', label: 'PIN code', inputMode: 'numeric', maxLength: 6, autocomplete: 'off', check: check.pincode }),
      line: field({ name: 'profile.address.line', label: 'Address', optional: true, maxLength: 200, autocomplete: 'off', placeholder: 'House, street, village' }),
      sizes: choices({ name: 'profile.categories', label: 'Drone / equipment category', help: 'Select all that apply', options: SIZES }),
      rpcli: field({ name: 'profile.rpcliNumber', label: 'RPCLI number', help: 'Remote Pilot Certificate number issued by DGCA', placeholder: 'e.g. RPC-2026-GUJ-7890', autocomplete: 'off', check: check.rpcli }),
      document: field({ name: 'rpcliDocument', label: 'Upload RPCLI', help: 'PDF, JPG or PNG, up to 5 MB', type: 'file' }),
      uan: field({ name: 'profile.uanNumber', label: 'UAN number (drone vehicle number)', placeholder: 'e.g. UA-2026-0001', autocomplete: 'off', check: check.uan }),
    };
    f.state.input.value = 'GJ';
    if (districts.length === 1) f.district.input.value = districts[0].id;
    const passwords = passwordFields('password');
    const section = (title, ...fields) => [h('h3', {}, title), h('div', { className: 'columns' }, fields.map((item) => item.node))];
    return form({
      fields: () => [...Object.values(f), ...passwords],
      content: [
        section('Personal details', f.name, f.mobile, f.email),
        section('Address', f.state, f.district, f.pincode, f.line),
        section('Licence details', f.sizes, f.rpcli, f.document),
        section('Drone details', f.uan),
        h('h3', {}, 'Password'),
        h('p', { className: 'muted' }, 'Give the pilot this password. They log in to the mobile app with it and their mobile number.'),
        h('div', { className: 'columns' }, passwords.map((item) => item.node)),
      ],
      button: 'Add pilot',
      busy: 'Saving…',
      submit: async (progress) => {
        progress('Uploading the document…');
        const rpcliDocument = await upload(f.document.value, 'RPCLI_DOCUMENT').catch((error) => {
          throw error.status === 401 ? error : Object.assign(error, { details: [{ field: 'rpcliDocument', message: error.message }] });
        });
        progress('Saving…');
        const pilot = await send('POST', '/api/pilots', {
          mobile: f.mobile.value,
          password: passwords[0].value,
          profile: {
            name: f.name.value,
            ...(f.email.value ? { email: f.email.value } : {}),
            categories: f.sizes.value,
            rpcliNumber: f.rpcli.value,
            uanNumber: f.uan.value,
            address: {
              stateId: f.state.value,
              districtId: f.district.value,
              pincode: f.pincode.value,
              ...(f.line.value ? { line: f.line.value } : {}),
            },
            rpcliDocument,
          },
        }).catch((error) => {
          if (TAKEN[error.code]) error.details = [{ field: TAKEN[error.code], message: error.message.replace(' Please log in', '').replace(/\.$/, '') }];
          throw error;
        });
        close();
        added(pilot);
      },
    });
  });
}
