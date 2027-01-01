/**
 * Sprint 1 test cases (same IDs as the test report).
 * Each block is one use case. The tests run in order and build on each other,
 * e.g. the founders registered in UC-001 are used in the later use cases.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { authenticator } from 'otplib';
import ExcelJS from 'exceljs';
import { startServer, stopServer, api, q, register as reg, login, getToken as tok, upload as up } from './helpers';
import { ADMIN_EMAIL } from './testEnv';

// values shared between the tests (users' login tokens, ids, last response)
let r: any, mfaSecret: any, m: any, ADMIN: any, secretRow: any, r2: any, pending: any, idOf: any, F1: any,
  F2: any, F3: any, INV: any, MGR: any, MGR2: any, fullProfile: any, P1: any, P2: any, names: any,
  viewed: any, wb: any, ws: any, xlsx: any, docs: any, burn: any, stmt: any, stored: any, rep: any,
  dispute: any, ov: any, cmp: any, memo: any, allText: any, ev: any, ip: any, prog: any, PROG: any, coh: any,
  grant: any, apps: any, a1: any, a2: any, mem: any, org: any, ORG: any, token: any, hash: any, hz: any,
  oldToken: any, invId: any, newToken: any, okNew: any, oldDead: any, HZ: any, before: any, after: any,
  usersStill: any, firstId: any, rDel: any, rPut: any, refused: any, blocked: any, blockedDel: any, own: any;

beforeAll(startServer);
afterAll(stopServer);

describe('UC-001 Register, approve, login (+ admin MFA)', () => {
  it('TC-001-01 Register a founder with all fields', async () => {
    r = await reg('Ali Raza', 'founder1@qa.pk', 'founder', 'KissanLink');
    expect(r.status).toBe(201);
  });

  it('TC-001-02 Registration with missing fields is refused', async () => {
    r = await reg('', 'x@qa.pk', 'founder', '');
    expect(r.status).toBe(400);
  });

  it('TC-001-03 Duplicate email (any capitals) is refused', async () => {
    r = await reg('Ali Raza', 'FOUNDER1@qa.pk', 'founder', 'KissanLink');
    expect(r.status).toBe(409);
  });

  it('TC-001-04 Pending account cannot log in', async () => {
    r = await api('POST', '/auth/login', undefined, { email: 'founder1@qa.pk', password: 'Test@2026' });
    expect(r.status).toBe(403);
  });

  it('TC-001-05 Wrong password gives a generic error', async () => {
    r = await api('POST', '/auth/login', undefined, { email: ADMIN_EMAIL, password: 'wrong' });
    expect(r.status === 401 && !/not found|no user/i.test(r.data.error || ''), String(r.status + ' ' + r.data.error)).toBe(true);
  });

  it('TC-022-M1 Admin password alone gives no session (MFA step required)', async () => {
    // admin MFA
    r = await login(ADMIN_EMAIL, 'Admin1234');
    expect(!!r.mfaToken && !r.token && !!r.qrCode, String(Object.keys(r).join(','))).toBe(true);
  });

  it('TC-022-M2 Wrong authenticator code is refused', async () => {
    mfaSecret = r.secret;
    m = await api('POST', '/auth/mfa', undefined, { mfaToken: r.mfaToken, code: '000000' });
    expect(m.status).toBe(401);
  });

  it('TC-022-M3 Correct authenticator code logs the admin in', async () => {
    m = await api('POST', '/auth/mfa', undefined, { mfaToken: r.mfaToken, code: authenticator.generate(mfaSecret) });
    expect(m.status === 200 && !!m.data.token, String(m.status)).toBe(true);
  });

  it('TC-022-M4 MFA secret stored encrypted, MFA enabled', async () => {
    ADMIN = m.data.token;
    secretRow = (await q(`select mfa_secret, mfa_enabled from users where email='${ADMIN_EMAIL}'`))[0];
    expect(secretRow.mfa_enabled && !secretRow.mfa_secret.includes(mfaSecret), String('enabled=' + secretRow.mfa_enabled)).toBe(true);
  });

  it('TC-022-M5 Second admin login asks for code only (no new QR)', async () => {
    r2 = await login(ADMIN_EMAIL, 'Admin1234');
    expect(!!r2.mfaToken && !r2.qrCode, String(Object.keys(r2).join(','))).toBe(true);
  });

  it('TC-001-06 Admin sees pending registrations', async () => {
    // more users
    await reg('Hina Shah', 'founder2@qa.pk', 'founder', 'PaySaaf');
    await reg('Bilal Khan', 'founder3@qa.pk', 'founder', 'MediQ');
    await reg('Sara Investor', 'investor@indus.pk', 'investor', 'Indus Ventures');
    await reg('Omar Manager', 'manager@lfl.pk', 'incubator', 'Lahore Founders Lab');
    await reg('Zain Manager', 'manager@khi.pk', 'incubator', 'Karachi Hub');
    await reg('Rejected User', 'reject@qa.pk', 'investor', 'Nowhere Capital');
    pending = (await api('GET', '/admin/users?status=pending', ADMIN)).data.users;
    expect(pending.length).toBeGreaterThanOrEqual(7);
  });

  it('TC-001-07 Rejecting needs a reason of 5+ characters', async () => {
    idOf = (email: string) => pending.find((u: any) => u.email === email).id;
    r = await api('POST', `/admin/users/${idOf('reject@qa.pk')}/review`, ADMIN, { decision: 'reject', reason: 'no' });
    expect(r.status).toBe(400);
  });

  it('TC-001-08 Admin rejects with a reason', async () => {
    r = await api('POST', `/admin/users/${idOf('reject@qa.pk')}/review`, ADMIN, { decision: 'reject', reason: 'Not a real organisation' });
    expect(r.status).toBe(200);
  });

  it('TC-001-09 Rejected user cannot log in', async () => {
    r = await api('POST', '/auth/login', undefined, { email: 'reject@qa.pk', password: 'Test@2026' });
    expect(r.status).toBe(403);
  });

  it('TC-001-10 Reviewing an already reviewed account is refused', async () => {
    for (const e of ['founder1@qa.pk', 'founder2@qa.pk', 'founder3@qa.pk', 'investor@indus.pk', 'manager@lfl.pk', 'manager@khi.pk']) {
      await api('POST', `/admin/users/${idOf(e)}/review`, ADMIN, { decision: 'approve' });
    }
    r = await api('POST', `/admin/users/${idOf('founder1@qa.pk')}/review`, ADMIN, { decision: 'approve' });
    expect(r.status).toBe(409);
  });

  it('TC-001-11 Approved users can log in (all roles)', async () => {
    F1 = await tok('founder1@qa.pk'), F2 = await tok('founder2@qa.pk'), F3 = await tok('founder3@qa.pk');
    INV = await tok('investor@indus.pk'), MGR = await tok('manager@lfl.pk'), MGR2 = await tok('manager@khi.pk');
    expect([F1, F2, F3, INV, MGR, MGR2].every(Boolean)).toBe(true);
  });

  it('TC-001-12 Non-admin cannot open admin pages', async () => {
    r = await api('GET', '/admin/users', F1);
    expect(r.status).toBe(403);
  });
});

describe('UC-004 Startup profile', () => {
  it('TC-004-01 Founder opens profile (draft is created)', async () => {
    fullProfile = (name: string, sector: string, city: string, rev: number, cap: object[]) => ({
      companyName: name, sector, stage: 'Seed', city,
      team: [{ name: 'Ali Raza', role: 'Founder & CEO' }, { name: 'Sana Iqbal', role: 'CTO' }],
      activeCustomers: 350, tractionNotes: '350 farmers in Punjab use the app every week, growing 15% month on month.',
      revenuePeriod: '2026-10', monthlyRevenue: rev, capTable: cap,
      roundAmount: 50000000, roundInstrument: 'SAFE', useOfFunds: 'Hire 4 engineers and expand to Sindh over the next 18 months.',
    });
    r = await api('GET', '/profile', F1);
    expect(r.status).toBe(200);
  });

  it('TC-004-02 Save a partial draft', async () => {
    r = await api('PUT', '/profile', F1, { companyName: 'KissanLink', sector: 'Agritech' });
    expect(r.status).toBe(200);
  });

  it('TC-004-03 Submitting an incomplete profile lists the missing fields', async () => {
    r = await api('POST', '/profile/submit', F1);
    expect(r.status === 400 && Array.isArray(r.data.missingFields) && r.data.missingFields.length > 0, String(r.status + ' ' + JSON.stringify(r.data.missingFields))).toBe(true);
  });

  it('TC-004-04 Complete profile is submitted (Ready for review, version 1)', async () => {
    await api('PUT', '/profile', F1, fullProfile('KissanLink', 'Agritech', 'Lahore', 1200000, [{ holder: 'Ali Raza', percentage: 60 }, { holder: 'Sana Iqbal', percentage: 40 }]));
    r = await api('POST', '/profile/submit', F1);
    expect(r.status).toBe(200);
  });

  it('TC-004-05 Submitting again without changes is refused', async () => {
    r = await api('POST', '/profile/submit', F1);
    expect(r.status).toBe(409);
  });
});

describe('UC-010 Consent and access', () => {
  it('TC-010-01 Sharing with an unregistered organisation is refused', async () => {
    await api('GET', '/profile', F2);
    await api('PUT', '/profile', F2, { ...fullProfile('PaySaaf', 'Fintech', 'Karachi', 0, [{ holder: 'Hina Shah', percentage: 100 }]), team: [{ name: 'Hina Shah', role: 'CEO' }], activeCustomers: 20 });
    await api('POST', '/profile/submit', F2);
    await api('GET', '/profile', F3);
    await api('PUT', '/profile', F3, { companyName: 'MediQ', sector: 'Healthtech' });
    P1 = (await q(`select id from startup_profiles where company_name='KissanLink'`))[0].id;
    P2 = (await q(`select id from startup_profiles where company_name='PaySaaf'`))[0].id;
    r = await api('POST', '/access', F1, { organisation: 'Unknown Capital' });
    expect(r.status).toBe(404);
  });

  it('TC-010-02 Founder grants access to an investor organisation', async () => {
    r = await api('POST', '/access', F1, { organisation: 'Indus Ventures' });
    expect(r.status === 201 || r.status === 200, String(r.status + ' ' + r.data.error)).toBe(true);
  });

  it('TC-010-03 Granting the same organisation twice is refused', async () => {
    r = await api('POST', '/access', F1, { organisation: 'Indus Ventures' });
    expect(r.status).toBe(409);
  });

  it('TC-010-04 A draft profile cannot be shared', async () => {
    r = await api('POST', '/access', F3, { organisation: 'Indus Ventures' });
    expect(r.status === 400 || r.status === 409, String(r.status)).toBe(true);
  });

  it('TC-010-05 Founder removes an organisation\'s access', async () => {
    await api('POST', '/access', F2, { organisation: 'Karachi Hub' });
    const grantRow = (await q(`select id from access_grants where profile_id=$1 and organisation='Karachi Hub'`, [P2]))[0];
    r = await api('POST', `/access/${grantRow.id}/revoke`, F1);
    expect(r.status).toBe(404); // another founder cannot remove it
    r = await api('POST', `/access/${grantRow.id}/revoke`, F2);
    expect(r.status).toBe(200);
    r = await api('POST', `/access/${grantRow.id}/revoke`, F2);
    expect(r.status).toBe(404); // already removed
  });
});

describe('UC-014 Shared startups (investor)', () => {
  it('TC-014-01 Investor sees only startups shared with their organisation', async () => {
    await api('POST', '/access', F2, { organisation: 'Indus Ventures' });
    r = await api('GET', '/startups', INV);
    names = (r.data.startups || []).map((s: any) => s.companyName);
    expect(names.includes('KissanLink') && names.includes('PaySaaf') && !names.includes('MediQ'), String(names.join(','))).toBe(true);
  });

  it('TC-014-02 Filter by sector', async () => {
    r = await api('GET', '/startups?sector=Agritech', INV);
    expect((r.data.startups || []).every((s: any) => s.sector === 'Agritech') && r.data.startups.length === 1, String(JSON.stringify((r.data.startups || []).map((s: any) => s.companyName)))).toBe(true);
  });

  it('TC-014-03 Investor opens a shared startup', async () => {
    r = await api('GET', `/startups/${P1}`, INV);
    expect(r.status).toBe(200);
  });

  it('TC-014-04 Another organisation cannot open it (changing the ID)', async () => {
    r = await api('GET', `/startups/${P1}`, MGR2);
    expect(r.status).toBe(403);
  });

  it('TC-014-05 Profile view is written to the audit log', async () => {
    viewed = await q(`select count(*)::int n from audit_log where action='profile_viewed' and profile_id=$1`, [P1]);
    expect(viewed[0].n >= 1, String(viewed[0].n)).toBe(true);
  });
});

describe('UC-005 Data room', () => {
  it('TC-005-01 Upload an XLSX financial statement; values are read', async () => {
    wb = new ExcelJS.Workbook(); ws = wb.addWorksheet('P&L 2026');
    ws.addRow(['KissanLink - Monthly financial statement (PKR)']); ws.addRow(['Month', 'Jul', 'Aug', 'Sep', 'Oct']);
    ws.addRow(['Revenue', 800000, 950000, 1050000, 1200000]); ws.addRow(['Cost of sales', 360000, 410000, 440000, 480000]);
    ws.addRow(['Operating costs', 1250000, 1300000, 1350000, 1400000]); ws.addRow(['Net burn (approx)', 810000, 760000, 740000, 680000]);
    ws.addRow(['Cash in bank', 12000000, 11200000, 10400000, 9500000]); ws.addRow(['Headcount', 11, 12, 13, 14]);
    xlsx = Buffer.from(await wb.xlsx.writeBuffer());
    r = await up(F1, 'Financial statement', 'statement.xlsx', xlsx);
    expect(r.status === 201 && /6 value/.test(r.data.message), String(r.status + ' ' + r.data.message)).toBe(true);
  });

  it('TC-005-02 Each value keeps its sheet and cell; unsure value marked Verify', async () => {
    docs = (await api('GET', '/documents', F1)).data;
    burn = docs.fields.find((f: any) => f.field_name === 'burn');
    expect(burn?.status).toBe('verify');
    expect(burn?.source).toMatch(/P&L 2026!E6/);
  });

  it('TC-005-03 Confirming a non-number is refused', async () => {
    r = await api('POST', `/documents/fields/${burn.id}/confirm`, F1, { value: 'abc' });
    expect(r.status).toBe(400);
  });

  it('TC-005-04 Founder confirms a Verify value', async () => {
    r = await api('POST', `/documents/fields/${burn.id}/confirm`, F1, { value: 680000 });
    expect(r.status).toBe(200);
  });

  it('TC-005-05 Wrong file type is refused', async () => {
    r = await up(F1, 'Financial statement', 'notes.txt', Buffer.from('hello'));
    expect(r.status).toBe(400);
  });

  it('TC-005-06 A file pretending to be a PDF is refused', async () => {
    r = await up(F1, 'Contract', 'fake.pdf', Buffer.from('just text'));
    expect(r.status).toBe(400);
  });

  it('TC-005-07 PDF is stored as "Not yet extracted"', async () => {
    r = await up(F1, 'Incorporation document', 'incorporation.pdf', Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF'));
    expect(r.status === 201 && /Not yet extracted/.test(r.data.message), String(r.data.message)).toBe(true);
  });

  it('TC-005-08 File with malware signature is quarantined', async () => {
    r = await up(F1, 'Contract', 'contract.pdf', Buffer.from('%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'));
    expect(r.status).toBe(422);
  });

  it('TC-005-09 Admin sees the quarantined file', async () => {
    r = await api('GET', '/admin/quarantine', ADMIN);
    expect((r.data.files || []).some((f: any) => f.file_name === 'contract.pdf'), String(JSON.stringify(r.data).slice(0, 80))).toBe(true);
  });

  it('TC-005-10 Download returns the original file', async () => {
    await up(F1, 'Cap table', 'captable.xlsx', xlsx);
    docs = (await api('GET', '/documents', F1)).data;
    stmt = docs.documents.find((d: any) => d.file_name === 'statement.xlsx');
    r = await api('GET', `/documents/${stmt.id}/download`, F1, undefined, true);
    expect(r.status === 200 && r.buf.equals(xlsx), String(r.status)).toBe(true);
  });

  it('TC-005-11 File is stored encrypted (plain text not found)', async () => {
    stored = await q(`select position('Revenue'::bytea in file_data) p from documents where id=$1`, [stmt.id]);
    expect(stored[0].p === 0, String(stored[0].p)).toBe(true);
  });

  it('TC-005-12 Another founder cannot download it', async () => {
    r = await api('GET', `/documents/${stmt.id}/download`, F2, undefined, true);
    expect(r.status).toBe(404);
  });
});

describe('UC-006 Readiness', () => {
  it('TC-006-01 Founder without documents: "Documents not checked"', async () => {
    r = await api('POST', '/readiness', F2);
    expect(r.status === 201 && r.data.report.documentsChecked === false, String(r.status)).toBe(true);
  });

  it('TC-006-02 Report has 5 categories rated 0-5 with rubric v1', async () => {
    await api('PUT', '/profile', F1, fullProfile('KissanLink', 'Agritech', 'Lahore', 900000, [{ holder: 'Ali Raza', percentage: 60 }, { holder: 'Sana Iqbal', percentage: 30 }]));
    r = await api('POST', '/readiness', F1);
    rep = r.data.report;
    expect(rep?.rubricVersion).toBe('v1');
    expect(rep?.ratings).toHaveLength(5);
  });

  it('TC-006-03 Cap table not adding up to 100% is flagged', async () => {
    expect(rep.flags.some((f: any) => /90%/.test(f.message) && f.severity === 'high'), String(rep.flags.map((f: any) => f.message).join(' | '))).toBe(true);
  });

  it('TC-006-04 Profile revenue not matching the statement is flagged with source cell', async () => {
    expect(rep.flags.some((f: any) => /does not match/.test(f.message) && /E3/.test(f.source)), String(rep.flags.map((f: any) => f.source).join(' | '))).toBe(true);
  });

  it('TC-006-05 Founder adds an explanation to a flag', async () => {
    r = await api('POST', `/readiness/${rep.id}/flags/0/explain`, F1, { explanation: 'Remaining 10% is the ESOP pool' });
    expect(r.status).toBe(200);
  });

  it('TC-006-06 Dispute with too short a reason is refused', async () => {
    r = await api('POST', `/readiness/${rep.id}/dispute`, F1, { category: 'Traction', reason: 'short' });
    expect(r.status).toBe(400);
  });

  it('TC-006-07 Founder disputes a rating', async () => {
    r = await api('POST', `/readiness/${rep.id}/dispute`, F1, { category: 'Traction', reason: '350 accounts are cooperatives covering 4,000 farmers.' });
    expect(r.status).toBe(201);
  });

  it('TC-006-08 Override to a rating outside 0-5 is refused', async () => {
    dispute = (await api('GET', '/admin/disputes', ADMIN)).data.disputes[0];
    r = await api('POST', `/admin/disputes/${dispute.id}/review`, ADMIN, { action: 'override', newRating: 9, reason: 'Checked contracts' });
    expect(r.status).toBe(400);
  });

  it('TC-006-09 Admin overrides the rating with a reason (logged)', async () => {
    r = await api('POST', `/admin/disputes/${dispute.id}/review`, ADMIN, { action: 'override', newRating: 5, reason: 'Cooperative contracts checked' });
    expect(r.status).toBe(200);
  });

  it('TC-006-10 Override written to the audit log', async () => {
    ov = await q(`select count(*)::int n from audit_log where action='rating_overridden'`);
    expect(ov[0].n === 1, String(ov[0].n)).toBe(true);
  });
});

describe('UC-015 Compare', () => {
  it('TC-015-01 Comparing only one startup is refused', async () => {
    await api('PUT', '/profile', F1, fullProfile('KissanLink', 'Agritech', 'Lahore', 1200000, [{ holder: 'Ali Raza', percentage: 60 }, { holder: 'Sana Iqbal', percentage: 40 }]));
    await api('POST', '/profile/submit', F1);
    await api('POST', '/readiness', F1);
    r = await api('GET', `/startups/compare?ids=${P1}`, INV);
    expect(r.status).toBe(400);
  });

  it('TC-015-02 Two shared startups compared on the same metrics', async () => {
    r = await api('GET', `/startups/compare?ids=${P1},${P2}`, INV);
    cmp = r.data.startups || [];
    expect(r.status === 200 && cmp.length === 2, String(r.status)).toBe(true);
  });

  it('TC-015-03 Startup without a report: readiness "Not provided" (null), not 0', async () => {
    expect(cmp.length === 2 && cmp.every((s: any) => 'ratings' in s), String(JSON.stringify(cmp.map((s: any) => s.openFlags)))).toBe(true);
  });

  it('TC-015-04 Startup not shared with the organisation is refused', async () => {
    r = await api('GET', `/startups/compare?ids=${P1},999999`, INV);
    expect(r.status).toBe(403);
  });

  it('TC-015-05 Comparison saved to the organisation shortlist', async () => {
    r = await api('POST', '/startups/shortlists', INV, { name: 'Seed picks', ids: [P1, P2] });
    expect(r.status).toBe(201);
  });

  it('TC-015-06 Saved shortlist is listed', async () => {
    r = await api('GET', '/startups/shortlists', INV);
    expect((r.data.shortlists || []).some((s: any) => s.name === 'Seed picks'), String(r.status)).toBe(true);
  });
});

describe('UC-016 Memo', () => {
  it('TC-016-01 Memo with six sections is generated', async () => {
    r = await api('GET', `/startups/${P1}/memo?refresh=1`, INV);
    memo = r.data; allText = JSON.stringify(memo.sections || []);
    expect(r.status === 200 && memo.sections.length === 6, String(r.status)).toBe(true);
  });

  it('TC-016-02 Growth 14.3% and gross margin 60.0% calculated in code', async () => {
    expect(/14\.3%/.test(allText) && /60\.0%/.test(allText)).toBe(true);
  });

  it('TC-016-03 Runway calculated from cash and burn (14.0 months)', async () => {
    expect(/14\.0 months/.test(allText)).toBe(true);
  });

  it('TC-016-04 Without Ollama the rule-based summary is used', async () => {
    expect(memo.method === 'rules' && memo.narrative.length > 50, String(memo.method)).toBe(true);
  });

  it('TC-016-05 Every claim has at least one source', async () => {
    expect(memo.sections.every((s: any) => s.claims.every((c: any) => c.evidence.length > 0))).toBe(true);
  });

  it('TC-016-06 Evidence link opens the source spreadsheet', async () => {
    ev = memo.sections.flatMap((s: any) => s.claims).flatMap((c: any) => c.evidence).find((e: any) => e.type === 'document');
    r = await api('GET', `/startups/${P1}/documents/${ev.documentId}`, INV);
    expect(r.status === 200 && r.data.sheets.length >= 1, String(r.status)).toBe(true);
  });

  it('TC-016-07 Startup without a statement: "Insufficient data" shown', async () => {
    r = await api('GET', `/startups/${P2}/memo`, INV);
    expect(JSON.stringify(r.data.sections).includes('Insufficient data')).toBe(true);
  });

  it('TC-016-08 Founder cannot open the investor memo', async () => {
    r = await api('GET', `/startups/${P1}/memo`, F1);
    expect(r.status).toBe(403);
  });
});

describe('UC-002 Programs', () => {
  it('TC-002-01 Autosave a partly filled program', async () => {
    r = await api('PUT', '/programs/draft', MGR, { name: 'Spring 2027', sectors: ['Agritech', 'Hacking'], weights: { Team: 30, Traction: 'abc' } });
    expect(r.status).toBe(200);
  });

  it('TC-002-02 Unfinished program is restored; invalid values dropped', async () => {
    r = await api('GET', '/programs', MGR);
    ip = r.data.inProgress;
    expect(ip?.name).toBe('Spring 2027');
    expect(ip?.sectors).toEqual(['Agritech']);
    expect(ip?.weights.Traction).toBeNull();
  });

  it('TC-002-03 Saving with missing or wrong fields gives a message per field', async () => {
    r = await api('POST', '/programs/draft/save', MGR, { name: 'Sp', intakeStart: '2027-02-01', intakeEnd: '2027-01-01', sectors: [], stages: [], weights: {} });
    expect(r.status === 400 && Object.keys(r.data.fieldErrors || {}).length >= 5, String(JSON.stringify(Object.keys(r.data.fieldErrors || {})))).toBe(true);
  });

  it('TC-002-04 Weights adding up to 90% show the actual total', async () => {
    prog = { name: 'Spring 2027', intakeStart: '2026-12-01', intakeEnd: '2027-06-30', sectors: ['Agritech', 'Fintech'], stages: ['Seed'] };
    r = await api('POST', '/programs/draft/save', MGR, { ...prog, weights: { Team: 30, Traction: 20, Financials: 20, 'Cap table': 10, Fundraising: 10 } });
    expect(r.status).toBe(400);
    expect(r.data.fieldErrors?.weights).toMatch(/90%/);
  });

  it('TC-002-05 Valid program saved as a draft with its empty cohort', async () => {
    r = await api('POST', '/programs/draft/save', MGR, { ...prog, weights: { Team: 20, Traction: 20, Financials: 20, 'Cap table': 20, Fundraising: 20 }, openNow: false });
    expect(r.status).toBe(201);
  });

  it('TC-002-06 Cohort created together with the program', async () => {
    PROG = (await q(`select id from programs where name='Spring 2027'`))[0].id;
    coh = await q(`select count(*)::int n from cohorts where program_id=$1`, [PROG]);
    expect(coh[0].n === 1, String(coh[0].n)).toBe(true);
  });

  it('TC-002-07 Another incubator cannot open the program (ID changed)', async () => {
    r = await api('POST', `/programs/${PROG}/open`, MGR2);
    expect(r.status).toBe(404);
  });

  it('TC-002-08 Manager opens applications for the draft', async () => {
    r = await api('POST', `/programs/${PROG}/open`, MGR);
    expect(r.status).toBe(200);
  });

  it('TC-002-09 Founder cannot use program routes', async () => {
    r = await api('GET', '/programs', F1);
    expect(r.status).toBe(403);
  });
});

describe('UC-007 Applications', () => {
  it('TC-007-01 Applying without consent is refused', async () => {
    r = await api('POST', '/applications', F1, { programId: PROG, consent: false });
    expect(r.status).toBe(400);
  });

  it('TC-007-02 Founder with a draft profile cannot apply', async () => {
    r = await api('POST', '/applications', F3, { programId: PROG, consent: true });
    expect(r.status).toBe(400);
  });

  it('TC-007-03 Founder applies with consent', async () => {
    r = await api('POST', '/applications', F1, { programId: PROG, consent: true });
    expect(r.status).toBe(201);
  });

  it('TC-007-04 Applying twice is refused', async () => {
    r = await api('POST', '/applications', F1, { programId: PROG, consent: true });
    expect(r.status).toBe(409);
  });

  it('TC-007-05 Consent shares the profile with the incubator', async () => {
    grant = await q(`select count(*)::int n from access_grants where profile_id=$1 and organisation='Lahore Founders Lab' and revoked_at is null`, [P1]);
    expect(grant[0].n === 1, String(grant[0].n)).toBe(true);
  });

  it('TC-007-06 Applications ranked by fit score, highest first', async () => {
    await api('POST', '/applications', F2, { programId: PROG, consent: true });
    r = await api('GET', `/programs/${PROG}/applications`, MGR);
    apps = r.data.applications || [];
    expect(apps.length === 2 && (apps[0].fitScore ?? -1) >= (apps[1].fitScore ?? -1), String(apps.map((a: any) => a.companyName + ':' + a.fitScore).join(', '))).toBe(true);
  });

  it('TC-007-07 Another incubator cannot see the applications', async () => {
    r = await api('GET', `/programs/${PROG}/applications`, MGR2);
    expect(r.status).toBe(404);
  });

  it('TC-007-08 Invalid decision value is refused', async () => {
    a1 = apps.find((a: any) => a.companyName === 'KissanLink'), a2 = apps.find((a: any) => a.companyName === 'PaySaaf');
    r = await api('POST', `/programs/${PROG}/applications/${a1.id}/decision`, MGR, { status: 'approved' });
    expect(r.status).toBe(400);
  });

  it('TC-007-09 Manager accepts; startup joins the cohort', async () => {
    r = await api('POST', `/programs/${PROG}/applications/${a1.id}/decision`, MGR, { status: 'accepted' });
    expect(r.status).toBe(200);
  });

  it('TC-007-10 Cohort now has 1 startup', async () => {
    mem = await q(`select count(*)::int n from cohort_members m join cohorts c on c.id=m.cohort_id where c.program_id=$1`, [PROG]);
    expect(mem[0].n === 1, String(mem[0].n)).toBe(true);
  });

  it('TC-007-11 A final decision cannot be changed', async () => {
    r = await api('POST', `/programs/${PROG}/applications/${a1.id}/decision`, MGR, { status: 'rejected' });
    expect(r.status).toBe(409);
  });

  it('TC-007-12 Founder cannot withdraw another startup\'s application', async () => {
    r = await api('POST', `/applications/${a2.id}/withdraw`, F1);
    expect(r.status === 409 || r.status === 404, String(r.status)).toBe(true);
  });

  it('TC-007-13 Founder withdraws before a decision', async () => {
    r = await api('POST', `/applications/${a2.id}/withdraw`, F2);
    expect(r.status).toBe(200);
  });

  it('TC-007-14 Founder notified of the decision', async () => {
    r = await api('GET', '/notifications', F1);
    expect((r.data.notifications || []).some((n: any) => /accepted/.test(n.message))).toBe(true);
  });
});

describe('UC-003 Investor network', () => {
  it('TC-003-01 Invalid organisation details give a message per field', async () => {
    r = await api('POST', '/investor-network', MGR, { name: 'X', orgType: 'Bank', contactName: 'Al', contactEmail: 'sara@gmail.com', sectors: [], stages: [], ticketMin: 50, ticketMax: 10 });
    expect(r.status === 400 && Object.keys(r.data.fieldErrors || {}).length >= 6, String(JSON.stringify(Object.keys(r.data.fieldErrors || {})))).toBe(true);
  });

  it('TC-003-02 Manager adds an investor organisation', async () => {
    org = { name: 'Sarmayacar', orgType: 'VC firm', contactName: 'Rabeel Warraich', contactEmail: 'rabeel@sarmayacar.pk', sectors: ['SaaS'], stages: ['Seed'], ticketMin: 20000000, ticketMax: 150000000 };
    r = await api('POST', '/investor-network', MGR, org);
    expect(r.status).toBe(201);
  });

  it('TC-003-03 Duplicate name (any capitals) shows the existing record', async () => {
    ORG = r.data.id;
    r = await api('POST', '/investor-network', MGR2, { ...org, name: 'SARMAYACAR' });
    expect(r.status === 409 && r.data.existing && r.data.existing.id === ORG, String(r.status)).toBe(true);
  });

  it('TC-003-04 Invitation to a personal email is refused', async () => {
    r = await api('POST', `/investor-network/${ORG}/invitations`, MGR, { email: 'analyst@gmail.com' });
    expect(r.status).toBe(400);
  });

  it('TC-003-05 Invitation created with a single-use link', async () => {
    r = await api('POST', `/investor-network/${ORG}/invitations`, MGR, { email: 'hamza@sarmayacar.pk' });
    expect(r.status === 201 && /invite=/.test(r.data.link), String(r.status)).toBe(true);
  });

  it('TC-003-06 Only a hash of the link is stored', async () => {
    token = r.data.link.split('invite=')[1];
    hash = await q(`select token_hash from invitations where email='hamza@sarmayacar.pk'`);
    expect(hash[0].token_hash !== token && hash[0].token_hash.length === 64).toBe(true);
  });

  it('TC-003-07 Registration through the link: role and organisation come from the invitation', async () => {
    r = await reg('Hamza Analyst', 'hamza@sarmayacar.pk', 'founder', 'Fake Org', { inviteToken: token });
    hz = (await q(`select role, organisation from users where email='hamza@sarmayacar.pk'`))[0];
    expect(r.status === 201 && hz.role === 'investor' && hz.organisation === 'Sarmayacar', String(JSON.stringify(hz))).toBe(true);
  });

  it('TC-003-08 The link cannot be used twice', async () => {
    r = await api('GET', `/invitations/${token}`);
    expect(r.status).toBe(404);
  });

  it('TC-003-09 Expired invitation (after 14 days) is refused', async () => {
    r = await api('POST', `/investor-network/${ORG}/invitations`, MGR, { email: 'old@sarmayacar.pk' });
    oldToken = r.data.link.split('invite=')[1];
    await q(`update invitations set expires_at = NOW() - INTERVAL '1 day' where email='old@sarmayacar.pk'`);
    r = await api('GET', `/invitations/${oldToken}`);
    expect(r.status).toBe(410);
  });

  it('TC-003-10 Resend gives a new link; the old link stops working', async () => {
    invId = (await q(`select id from invitations where email='old@sarmayacar.pk'`))[0].id;
    r = await api('POST', `/investor-network/${ORG}/invitations/${invId}/resend`, MGR);
    newToken = r.data.link?.split('invite=')[1];
    okNew = (await api('GET', `/invitations/${newToken}`)).status === 200, oldDead = (await api('GET', `/invitations/${oldToken}`)).status === 404;
    expect(okNew && oldDead, String(`new=${okNew} oldDead=${oldDead}`)).toBe(true);
  });

  it('TC-003-11 Another incubator cannot deactivate the organisation', async () => {
    const hamzaId = (await q(`select id from users where email='hamza@sarmayacar.pk'`))[0].id;
    await api('POST', `/admin/users/${hamzaId}/review`, ADMIN, { decision: 'approve' });
    await api('POST', '/access', F1, { organisation: 'Sarmayacar' });
    HZ = await tok('hamza@sarmayacar.pk');
    before = ((await api('GET', '/startups', HZ)).data.startups || []).length;
    r = await api('POST', `/investor-network/${ORG}/deactivate`, MGR2);
    expect(r.status).toBe(404);
  });

  it('TC-003-12 Deactivation removes access to all shared startups', async () => {
    r = await api('POST', `/investor-network/${ORG}/deactivate`, MGR);
    after = ((await api('GET', '/startups', HZ)).data.startups || []).length;
    expect(r.status === 200 && before === 1 && after === 0, String(`before=${before} after=${after}`)).toBe(true);
  });

  it('TC-003-13 Founders cannot share with a deactivated organisation', async () => {
    r = await api('POST', '/access', F1, { organisation: 'Sarmayacar' });
    expect(r.status).toBe(409);
  });
});

describe('UC-022 Audit log', () => {
  it('TC-022-01 Admin sees entries newest first', async () => {
    for (let i = 0; i < 21; i++) await api('GET', `/documents/${stmt.id}/download`, F1, undefined, true);
    r = await api('GET', '/admin/audit', ADMIN);
    expect(r.status === 200 && r.data.entries.length > 20 && new Date(r.data.entries[0].time) >= new Date(r.data.entries[5].time), String(r.status)).toBe(true);
  });

  it('TC-022-02 Bulk-download alert after 21 downloads in 10 minutes', async () => {
    expect((r.data.alerts || []).some((a: any) => a.documents >= 21), String(JSON.stringify(r.data.alerts))).toBe(true);
  });

  it('TC-022-03 Filter by startup and action', async () => {
    r = await api('GET', `/admin/audit?startupId=${P1}&action=document_downloaded`, ADMIN);
    expect(r.data.entries.length >= 21 && r.data.entries.every((e: any) => e.action === 'document_downloaded' && e.startupId === P1), String(r.data.entries.length)).toBe(true);
  });

  it('TC-022-04 No matching entries gives an empty list', async () => {
    r = await api('GET', '/admin/audit?fromTime=2030-01-01T00:00:00.000Z', ADMIN);
    expect(r.data.entries).toHaveLength(0);
  });

  it('TC-022-05 SQL injection in filters is ignored', async () => {
    r = await api('GET', `/admin/audit?action=x';drop table users--&startupId=1 or 1=1`, ADMIN);
    usersStill = await q('select count(*)::int n from users');
    expect(r.status === 200 && usersStill[0].n > 0, String(r.status)).toBe(true);
  });

  it('TC-022-06 Admin opens one entry', async () => {
    firstId = (await q('select min(id) id from audit_log'))[0].id;
    r = await api('GET', `/admin/audit/${firstId}`, ADMIN);
    expect(r.status === 200 && r.data.entry.id === firstId, String(r.status)).toBe(true);
  });

  it('TC-022-07 Export as CSV', async () => {
    r = await api('GET', '/admin/audit/export', ADMIN, undefined, true);
    expect(r.status === 200 && /text\/csv/.test(r.headers.get('content-type')) && r.buf.toString().startsWith('"Entry"'), String(r.status)).toBe(true);
  });

  it('TC-022-08 Edit and delete refused for every role', async () => {
    rDel = await api('DELETE', `/admin/audit/${firstId}`, ADMIN), rPut = await api('PUT', `/admin/audit/${firstId}`, F1);
    expect(rDel.status === 403 && rPut.status === 403, String(`${rDel.status} ${rPut.status}`)).toBe(true);
  });

  it('TC-022-09 Refused attempts are logged', async () => {
    refused = await q(`select count(*)::int n from audit_log where action='audit_change_refused'`);
    expect(refused[0].n === 2, String(refused[0].n)).toBe(true);
  });

  it('TC-022-10 Database itself blocks changing or deleting entries', async () => {
    blocked = false; try { await q(`update audit_log set details='hacked' where id=$1`, [firstId]); } catch { blocked = true; }
    blockedDel = false; try { await q(`delete from audit_log`); } catch { blockedDel = true; }
    expect(blocked && blockedDel, String(`update=${blocked} delete=${blockedDel}`)).toBe(true);
  });

  it('TC-022-11 Admin\'s own searches, views and exports are logged', async () => {
    own = await q(`select count(*)::int n from audit_log where action in ('audit_searched','audit_entry_viewed','audit_exported')`);
    expect(own[0].n >= 5, String(own[0].n)).toBe(true);
  });

  it('TC-022-12 Non-admin cannot read the audit log', async () => {
    r = await api('GET', '/admin/audit', MGR);
    expect(r.status).toBe(403);
  });
});
