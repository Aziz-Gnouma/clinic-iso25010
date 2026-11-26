// Generates the Postman collection (API contract tests) run by Newman.
// Edit this file, then: node api/build-collection.mjs
import { writeFileSync } from 'node:fs';

const json = (obj) => ({ mode: 'raw', raw: JSON.stringify(obj, null, 2), options: { raw: { language: 'json' } } });
const auth = (role) => (role ? [{ key: 'Authorization', value: `Bearer {{token_${role}}}` }] : []);

function req(name, method, path, { role, body, tests = [], pre = [] } = {}) {
  return {
    name,
    event: [
      ...(pre.length ? [{ listen: 'prerequest', script: { exec: pre, type: 'text/javascript' } }] : []),
      { listen: 'test', script: { exec: tests, type: 'text/javascript' } },
    ],
    request: {
      method,
      header: [{ key: 'Content-Type', value: 'application/json' }, ...auth(role)],
      url: { raw: `{{baseUrl}}${path}`, host: ['{{baseUrl}}'], path: path.split('?')[0].split('/').filter(Boolean) , query: queryOf(path) },
      ...(body ? { body: json(body) } : {}),
    },
  };
}

function queryOf(path) {
  const qs = path.split('?')[1];
  return qs ? qs.split('&').map((kv) => { const [key, value] = kv.split('='); return { key, value }; }) : [];
}

const status = (code) => `pm.test('status ${code}', () => pm.response.to.have.status(${code}));`;
const fast = `pm.test('responds in < 500 ms', () => pm.expect(pm.response.responseTime).to.be.below(500));`;
const isJson = `pm.test('JSON content type', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/json'));`;
const errorCode = (code) => `pm.test('error code ${code}', () => pm.expect(pm.response.json().error).to.eql('${code}'));`;

const login = (role, email, password) =>
  req(`Login as ${role}`, 'POST', '/auth/login', {
    body: { email, password },
    tests: [
      status(200), fast, isJson,
      `const body = pm.response.json();`,
      `pm.test('token and profile, no password hash', () => { pm.expect(body.accessToken).to.be.a('string'); pm.expect(body.user.role).to.eql('${role.toUpperCase()}'); pm.expect(body.user).to.not.have.property('passwordHash'); });`,
      `pm.collectionVariables.set('token_${role}', body.accessToken);`,
      ...(role === 'doctor' ? [`pm.collectionVariables.set('doctorId', body.user.doctorId);`] : []),
    ],
  });

const futureSlotScript = [
  `const d = new Date(Date.now() + (20 + Math.floor(Math.random() * 30)) * 86400000);`,
  `if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);`,
  `d.setUTCHours(15, 0, 0, 0);`,
  `pm.collectionVariables.set('slot', d.toISOString());`,
];

const folders = [
  {
    name: '1. Health & authentication',
    item: [
      req('Health check (public)', 'GET', '/health', { tests: [status(200), fast, `pm.test('db up', () => pm.expect(pm.response.json()).to.eql({ status: 'ok', database: 'up' }));`] }),
      login('admin', 'admin@mediclinic.tn', 'Admin#2026!'),
      login('receptionist', 'reception@mediclinic.tn', 'Recep#2026!'),
      login('doctor', 'dr.benali@mediclinic.tn', 'Doctor#2026!'),
      login('patient', 'patient@mediclinic.tn', 'Patient#2026!'),
      req('Login with wrong password → 401 generic message', 'POST', '/auth/login', {
        body: { email: 'admin@mediclinic.tn', password: 'nope' },
        tests: [status(401), `pm.test('generic message', () => pm.expect(pm.response.json().message).to.eql('Invalid email or password'));`],
      }),
      req('No token → 401', 'GET', '/patients', { tests: [status(401)] }),
      req('Unknown property rejected → 400', 'POST', '/auth/login', {
        body: { email: 'a@b.tn', password: 'x', role: 'ADMIN' },
        tests: [status(400)],
      }),
    ],
  },
  {
    name: '2. Patients (CRUD + search)',
    item: [
      req('Create patient', 'POST', '/patients', {
        role: 'receptionist',
        pre: [`const cin = String(40000000 + Math.floor(Math.random() * 59999999)); pm.collectionVariables.set('cin', cin);`],
        body: { nationalId: '{{cin}}', firstName: 'Newman', lastName: 'Contract{{cin}}', email: 'newman{{cin}}@api.tn', phone: '+21622333444', birthDate: '1988-02-03' },
        tests: [status(201), fast, isJson, `const p = pm.response.json();`, `pm.test('schema', () => { pm.expect(p).to.include.all.keys('id','nationalId','firstName','lastName','email','phone','birthDate'); pm.expect(p.email).to.eql(p.email.toLowerCase()); });`, `pm.collectionVariables.set('patientId', p.id);`],
      }),
      req('Duplicate CIN → 409 BR-07', 'POST', '/patients', {
        role: 'receptionist',
        body: { nationalId: '{{cin}}', firstName: 'Dup', lastName: 'Dup', email: 'dup{{cin}}@api.tn', phone: '22333444', birthDate: '1988-02-03' },
        tests: [status(409), errorCode('BR-07')],
      }),
      req('Invalid CIN → 400', 'POST', '/patients', {
        role: 'receptionist',
        body: { nationalId: '12', firstName: 'X', lastName: 'Y', email: 'x@y.tn', phone: '22333444', birthDate: '1988-02-03' },
        tests: [status(400)],
      }),
      req('Search patients (paginated)', 'GET', '/patients?q=contract{{cin}}&page=1&pageSize=10', {
        role: 'receptionist',
        tests: [status(200), fast, `const r = pm.response.json();`, `pm.test('page envelope', () => pm.expect(r).to.include.all.keys('items','total','page','pageSize'));`, `pm.test('finds the patient', () => pm.expect(r.total).to.eql(1));`],
      }),
      req('Get patient', 'GET', '/patients/{{patientId}}', { role: 'receptionist', tests: [status(200), `pm.test('counts', () => pm.expect(pm.response.json()._count).to.eql({ appointments: 0, prescriptions: 0 }));`] }),
      req('Update contact', 'PATCH', '/patients/{{patientId}}/contact', { role: 'receptionist', body: { email: 'updated{{cin}}@api.tn', phone: '99888777' }, tests: [status(204)] }),
      req('Patient role cannot list patients → 403', 'GET', '/patients', { role: 'patient', tests: [status(403)] }),
      req('Receptionist cannot read medical record → 403', 'GET', '/patients/{{patientId}}/medical-record', { role: 'receptionist', tests: [status(403)] }),
      req('Unknown patient → 404', 'GET', '/patients/00000000-0000-4000-8000-000000000000', { role: 'receptionist', tests: [status(404)] }),
      req('Malformed id → 400', 'GET', '/patients/not-a-uuid', { role: 'receptionist', tests: [status(400)] }),
    ],
  },
  {
    name: '3. Appointments workflow',
    item: [
      req('Book appointment', 'POST', '/appointments', {
        role: 'receptionist',
        pre: futureSlotScript,
        body: { patientId: '{{patientId}}', doctorId: '{{doctorId}}', start: '{{slot}}', durationMinutes: 30, reason: 'Contract test' },
        tests: [status(201), fast, `const a = pm.response.json();`, `pm.test('REQUESTED', () => pm.expect(a.status).to.eql('REQUESTED'));`, `pm.test('30 min slot', () => pm.expect(new Date(a.end) - new Date(a.start)).to.eql(1800000));`, `pm.collectionVariables.set('appointmentId', a.id);`],
      }),
      req('Same slot again → 409 (BR-01 or BR-02)', 'POST', '/appointments', {
        role: 'receptionist',
        body: { patientId: '{{patientId}}', doctorId: '{{doctorId}}', start: '{{slot}}', durationMinutes: 30, reason: 'Duplicate' },
        tests: [status(409), `pm.test('rule code', () => pm.expect(['BR-01','BR-02']).to.include(pm.response.json().error));`],
      }),
      req('Doctor cannot confirm → 403', 'POST', '/appointments/{{appointmentId}}/actions', { role: 'doctor', body: { action: 'confirm' }, tests: [status(403)] }),
      req('Complete before check-in → 409 STATE_TRANSITION', 'POST', '/appointments/{{appointmentId}}/actions', { role: 'doctor', body: { action: 'complete' }, tests: [status(409), errorCode('STATE_TRANSITION')] }),
      req('Confirm', 'POST', '/appointments/{{appointmentId}}/actions', { role: 'receptionist', body: { action: 'confirm' }, tests: [status(201), `pm.test('CONFIRMED', () => pm.expect(pm.response.json().status).to.eql('CONFIRMED'));`] }),
      req('Check in', 'POST', '/appointments/{{appointmentId}}/actions', { role: 'receptionist', body: { action: 'check-in' }, tests: [status(201)] }),
      req('Clinical note', 'POST', '/appointments/{{appointmentId}}/notes', { role: 'doctor', body: { content: 'Contract test note' }, tests: [status(201)] }),
      req('Complete', 'POST', '/appointments/{{appointmentId}}/actions', { role: 'doctor', body: { action: 'complete' }, tests: [status(201), `pm.test('COMPLETED', () => pm.expect(pm.response.json().status).to.eql('COMPLETED'));`] }),
      req('Unknown action → 400', 'POST', '/appointments/{{appointmentId}}/actions', { role: 'receptionist', body: { action: 'teleport' }, tests: [status(400)] }),
      req('List appointments filtered by status', 'GET', '/appointments?status=COMPLETED&pageSize=5', { role: 'admin', tests: [status(200), fast, `pm.test('all COMPLETED', () => pm.response.json().items.forEach((a) => pm.expect(a.status).to.eql('COMPLETED')));`] }),
    ],
  },
  {
    name: '4. Prescriptions & medications',
    item: [
      req('Medication catalogue', 'GET', '/medications', { role: 'doctor', tests: [status(200), `const m = pm.response.json();`, `pm.test('non empty', () => pm.expect(m.length).to.be.above(0));`, `pm.collectionVariables.set('medicationId', m[0].id);`] }),
      req('Draft prescription', 'POST', '/prescriptions', { role: 'doctor', body: { appointmentId: '{{appointmentId}}' }, tests: [status(201), `pm.collectionVariables.set('prescriptionId', pm.response.json().id);`, `pm.test('DRAFT', () => pm.expect(pm.response.json().status).to.eql('DRAFT'));`] }),
      req('Sign empty prescription → 422 BR-06', 'POST', '/prescriptions/{{prescriptionId}}/sign', { role: 'doctor', tests: [status(422), errorCode('BR-06')] }),
      req('Add item', 'POST', '/prescriptions/{{prescriptionId}}/items', { role: 'doctor', body: { medicationId: '{{medicationId}}', dosage: '1 cp x2', quantity: 1, durationDays: 7 }, tests: [status(201), `pm.test('1 item', () => pm.expect(pm.response.json().items).to.have.length(1));`] }),
      req('Quantity 0 → 400', 'POST', '/prescriptions/{{prescriptionId}}/items', { role: 'doctor', body: { medicationId: '{{medicationId}}', dosage: 'x', quantity: 0, durationDays: 7 }, tests: [status(400)] }),
      req('Sign', 'POST', '/prescriptions/{{prescriptionId}}/sign', { role: 'doctor', tests: [status(201), `pm.test('SIGNED with date', () => { const r = pm.response.json(); pm.expect(r.status).to.eql('SIGNED'); pm.expect(r.signedAt).to.be.a('string'); });`] }),
      req('Edit after signature → 422 BR-06', 'POST', '/prescriptions/{{prescriptionId}}/items', { role: 'doctor', body: { medicationId: '{{medicationId}}', dosage: 'x', quantity: 1, durationDays: 1 }, tests: [status(422), errorCode('BR-06')] }),
      req('Dispense (reception)', 'POST', '/prescriptions/{{prescriptionId}}/dispense', { role: 'receptionist', tests: [status(201), `pm.test('DISPENSED', () => pm.expect(pm.response.json().status).to.eql('DISPENSED'));`] }),
      req('Doctor cannot create medication → 403', 'POST', '/medications', { role: 'doctor', body: { name: 'X', form: 'Y', strength: 'Z' }, tests: [status(403)] }),
      req('Admin creates medication', 'POST', '/medications', { role: 'admin', pre: [`pm.collectionVariables.set('medName', 'Newman-' + Date.now());`], body: { name: '{{medName}}', form: 'Sirop', strength: '5 mg/ml' }, tests: [status(201), `pm.collectionVariables.set('newMedId', pm.response.json().id);`] }),
      req('Admin updates medication', 'PATCH', '/medications/{{newMedId}}', { role: 'admin', body: { strength: '10 mg/ml' }, tests: [status(200), `pm.test('updated', () => pm.expect(pm.response.json().strength).to.eql('10 mg/ml'));`] }),
      req('Admin deletes medication', 'DELETE', '/medications/{{newMedId}}', { role: 'admin', tests: [status(204)] }),
      req('Deleted medication → 404', 'GET', '/medications/{{newMedId}}', { role: 'admin', tests: [status(404)] }),
    ],
  },
  {
    name: '5. Dashboard & audit',
    item: [
      req('Dashboard KPIs', 'GET', '/dashboard', { role: 'admin', tests: [status(200), fast, `const d = pm.response.json();`, `pm.test('shape', () => { pm.expect(d.appointments).to.include.all.keys('total','byStatus','completionRate','noShowRate'); pm.expect(d.perDoctor).to.be.an('array'); });`] }),
      req('Audit trail contains the signature', 'GET', '/audit-logs?action=PRESCRIPTION_SIGNED&pageSize=5', { role: 'admin', tests: [status(200), `pm.test('our prescription audited', () => pm.expect(pm.response.json().items.map((e) => e.entityId)).to.include(pm.collectionVariables.get('prescriptionId')));`] }),
      req('Audit forbidden to reception → 403', 'GET', '/audit-logs', { role: 'receptionist', tests: [status(403)] }),
      req('OpenAPI document available', 'GET', '/docs-json', { tests: [status(200), `pm.test('OpenAPI 3', () => pm.expect(pm.response.json().openapi).to.match(/^3\\./));`] }),
    ],
  },
];

const collection = {
  info: { name: 'MediClinic API contract tests', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  item: folders,
  variable: [],
};

writeFileSync(new URL('./mediclinic.postman_collection.json', import.meta.url), JSON.stringify(collection, null, 2));
writeFileSync(
  new URL('./docker.postman_environment.json', import.meta.url),
  JSON.stringify({ name: 'docker', values: [{ key: 'baseUrl', value: 'http://localhost:8080/api', enabled: true }] }, null, 2),
);
console.log(`Collection written: ${folders.reduce((n, f) => n + f.item.length, 0)} requests.`);
