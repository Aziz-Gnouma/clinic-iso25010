// k6 load test — ISO 25010 §6.2 Performance efficiency.
// Requirement: p95 response time < 500 ms with 20 concurrent users, error rate < 1 %.
import { check, group, sleep } from 'k6';
import http from 'k6/http';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.1.0/index.js';

const BASE = __ENV.BASE_URL || 'http://web:8080/api';
const TERMS = ['ben', 'trabelsi', 'amira', 'gharbi', 'mohamed', '1000', 'sarra', 'mejri'];

export const options = {
  scenarios: {
    clinic_staff: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '15s', target: 20 }, // ramp-up
        { duration: '60s', target: 20 }, // 20 simultaneous users
        { duration: '10s', target: 0 }, // ramp-down
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:search}': ['p(95)<500'],
    'http_req_duration{endpoint:dashboard}': ['p(95)<500'],
    'http_req_duration{endpoint:create_patient}': ['p(95)<500'],
    checks: ['rate>0.99'],
  },
};

const json = { headers: { 'Content-Type': 'application/json' } };

export function setup() {
  const login = (email, password) => {
    const res = http.post(`${BASE}/auth/login`, JSON.stringify({ email, password }), json);
    check(res, { 'login 200': (r) => r.status === 200 });
    return res.json('accessToken');
  };
  return {
    reception: login('reception@mediclinic.tn', 'Recep#2026!'),
    doctor: login('dr.benali@mediclinic.tn', 'Doctor#2026!'),
  };
}

const authed = (token, endpoint) => ({ headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, tags: { endpoint } });

export default function (tokens) {
  const term = TERMS[Math.floor(Math.random() * TERMS.length)];

  group('reception: search and open a patient', () => {
    const res = http.get(`${BASE}/patients?q=${term}&pageSize=20`, authed(tokens.reception, 'search'));
    check(res, { 'search 200': (r) => r.status === 200 });
    const items = res.json('items') || [];
    if (items.length > 0) {
      const id = items[Math.floor(Math.random() * items.length)].id;
      check(http.get(`${BASE}/patients/${id}`, authed(tokens.reception, 'patient_detail')), { 'detail 200': (r) => r.status === 200 });
    }
  });

  group('reception: appointment list', () => {
    const res = http.get(`${BASE}/appointments?status=CONFIRMED&pageSize=20`, authed(tokens.reception, 'appointments'));
    check(res, { 'appointments 200': (r) => r.status === 200 });
  });

  group('doctor: dashboard', () => {
    check(http.get(`${BASE}/dashboard`, authed(tokens.doctor, 'dashboard')), { 'dashboard 200': (r) => r.status === 200 });
  });

  group('reception: register a patient (write)', () => {
    const cin = String(50000000 + Math.floor(Math.random() * 49999999));
    const body = JSON.stringify({ nationalId: cin, firstName: 'Perf', lastName: `Load${cin}`, email: `perf${cin}@k6.tn`, phone: '22333444', birthDate: '1990-01-01' });
    const res = http.post(`${BASE}/patients`, body, authed(tokens.reception, 'create_patient'));
    check(res, { 'create 201': (r) => r.status === 201 });
  });

  sleep(1); // think time
}

export function handleSummary(data) {
  return {
    '/reports/k6-summary.json': JSON.stringify(data, null, 2),
    '/reports/k6-summary.txt': textSummary(data, { indent: ' ', enableColors: false }),
    stdout: textSummary(data, { indent: ' ', enableColors: false }),
  };
}
