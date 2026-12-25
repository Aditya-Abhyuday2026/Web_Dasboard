import { DISTRICTS } from './form-questions.js';
import { check, choices, dialog, field, form, h, passwordFields, send, upload } from './ui.js';

const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
/** Errors about one field that the backend sends without naming the field. */
const TAKEN = {
  MOBILE_ALREADY_REGISTERED: 'mobile',
  RPCLI_ALREADY_REGISTERED: 'profile.rpcliNumber',
  UAN_ALREADY_REGISTERED: 'profile.uanNumber',
};

/**
 * The same details as the pilot registration in the mobile app, for any district. `own` are the
 * supervisor's districts: a pilot of another district is listed only for the supervisors there.
 */
export function addPilot(own, added) {
  dialog('Add a pilot', (close) => {
    const f = {
      name: field({ name: 'profile.name', label: 'Full name', maxLength: 60, autocomplete: 'off', check: check.name }),
      mobile: field({ name: 'mobile', label: 'Mobile number', type: 'tel', inputMode: 'tel', autocomplete: 'off', check: check.mobile }),
      email: field({ name: 'profile.email', label: 'Email ID', type: 'email', optional: true, autocomplete: 'off' }),
      state: field({ name: 'profile.address.stateId', label: 'State', options: [['GJ', 'Gujarat']] }),
      district: field({ name: 'profile.address.districtId', label: 'District', options: DISTRICTS }),
      pincode: field({ name: 'profile.address.pincode', label: 'PIN code', inputMode: 'numeric', maxLength: 6, autocomplete: 'off', check: check.pincode }),
      line: field({ name: 'profile.address.line', label: 'Address', optional: true, maxLength: 200, autocomplete: 'off', placeholder: 'House, street, village' }),
      sizes: choices({ name: 'profile.categories', label: 'Drone / equipment category', help: 'Select all that apply', options: SIZES }),
      rpcli: field({ name: 'profile.rpcliNumber', label: 'RPCLI number', help: 'Remote Pilot Certificate number issued by DGCA', placeholder: 'e.g. RPC-2026-GUJ-7890', autocomplete: 'off', check: check.rpcli }),
      document: field({ name: 'rpcliDocument', label: 'Upload RPCLI', help: 'PDF, JPG or PNG, up to 5 MB', type: 'file' }),
      uan: field({ name: 'profile.uanNumber', label: 'UAN number', help: 'Unique number of the drone', placeholder: 'e.g. UA-2026-0001', autocomplete: 'off', check: check.uan }),
    };
    f.state.input.value = 'GJ';
    if (own.length === 1) f.district.input.value = own[0].id;
    const passwords = passwordFields('password');
    for (const item of [f.email, f.sizes, f.document]) item.node.classList.add('wide');
    const block = (title, about, ...fields) => h('section', { className: 'block' },
      h('h3', {}, title), h('p', { className: 'muted' }, about),
      h('div', { className: 'columns' }, fields.map((item) => item.node)));
    return form({
      fields: () => [...Object.values(f), ...passwords],
      content: [
        block('Personal information', 'The pilot logs in to the mobile app with this mobile number.', f.name, f.mobile, f.email),
        block('Address', 'A pilot from a district that is not yours is shown to the supervisors of that district, not to you.', f.state, f.district, f.pincode, f.line),
        block('Drone details', 'The drone and the pilot’s licence to fly it.', f.sizes, f.uan, f.rpcli, f.document),
        block('Password', 'Give this password to the pilot.', ...passwords),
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
        added(pilot, own.some(({ id }) => id === f.district.value));
      },
    });
  });
}
