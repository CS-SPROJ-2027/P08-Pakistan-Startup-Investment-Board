/**
 * Builds the diligence memo (UC-016) from the shared profile, the latest financial
 * statement and the readiness flags. Every number is calculated here, in code,
 * and every claim keeps a link to where it came from.
 */
import { Profile } from './profileRules';
import { Flag } from './readinessRules';
import { MonthValue } from './extractFields';

// where a claim came from: a cell in an uploaded file, or the founder's profile
export interface Evidence {
  type: 'document' | 'profile';
  label: string;
  documentId?: number;
  cell?: string;
}

export interface Claim {
  text: string;
  evidence: Evidence[];
}

export interface Section {
  title: string;
  claims: Claim[];
  // E1: shown instead of claims when there is not enough data
  insufficient?: string;
}

export interface StatementField {
  field_name: string;
  value: number;
  source: string;
  status: string;
  series: MonthValue[] | null;
  document_id: number;
  file_name: string;
}

export interface MemoInput {
  profile: Profile;
  profileVersion: number;
  documents: { doc_type: string }[];
  statement: StatementField[];
  flags: Flag[] | null;
}

export function pkr(amount: number) {
  return `PKR ${Math.round(amount).toLocaleString('en-US')}`;
}

function percent(value: number) {
  return `${value.toFixed(1)}%`;
}

// link to one cell of the financial statement
function cellLink(field: StatementField, cell = field.source): Evidence {
  return { type: 'document', label: `${field.file_name}, ${cell}`, documentId: field.document_id, cell };
}

// E2: values marked "Verify" are left out of all calculations
function usable(statement: StatementField[], name: string) {
  return statement.find((f) => f.field_name === name && f.status !== 'verify') || null;
}

// ---- calculations ----

// monthly revenue, with the latest month replaced by the confirmed value if the founder corrected it
function getMonths(revenue: StatementField | null) {
  const months = [...(revenue?.series || [])];
  const latest = months.pop();
  if (revenue && latest) {
    months.push({ ...latest, value: revenue.value });
  }
  return months;
}

// change from one month to another in percent, or null if there is nothing to compare with
function getChange(from?: MonthValue, to?: MonthValue) {
  if (!from || !to || from.value <= 0) return null;
  return ((to.value - from.value) / from.value) * 100;
}

function getGrossMargin(revenue: StatementField | null, cogs: StatementField | null) {
  if (!revenue || !cogs || revenue.value <= 0) return null;
  return ((revenue.value - cogs.value) / revenue.value) * 100;
}

interface Burn {
  value: number;
  text: string;
  evidence: Evidence[];
}

// burn from the statement, or worked out as all costs minus revenue
function getBurn(statement: StatementField[]): Burn | null {
  const burnField = usable(statement, 'burn');
  if (burnField) {
    return { value: burnField.value, text: `Monthly burn is ${pkr(burnField.value)}.`, evidence: [cellLink(burnField)] };
  }

  const revenue = usable(statement, 'revenue');
  const costs = usable(statement, 'costs');
  const cogs = usable(statement, 'cogs');
  if (!revenue || !costs) return null;

  const value = costs.value + (cogs ? cogs.value : 0) - revenue.value;
  const evidence = [cellLink(costs), cellLink(revenue)];
  if (cogs) evidence.push(cellLink(cogs));
  const text =
    value > 0
      ? `Monthly burn is ${pkr(value)} (costs minus revenue).`
      : `The startup is profitable: revenue is ${pkr(-value)} more than costs this month.`;
  return { value, text, evidence };
}

// All values and calculated numbers the sections below use
function calculate(statement: StatementField[]) {
  const revenue = usable(statement, 'revenue');
  const cogs = usable(statement, 'cogs');
  const cash = usable(statement, 'cash');
  const burn = getBurn(statement);
  const months = getMonths(revenue);
  return {
    revenue,
    cogs,
    cash,
    burn,
    months,
    headcount: usable(statement, 'headcount'),
    growth: getChange(months.at(-2), months.at(-1)),
    totalGrowth: months.length >= 3 ? getChange(months[0], months.at(-1)) : null,
    grossMargin: getGrossMargin(revenue, cogs),
    runway: cash && burn && burn.value > 0 ? cash.value / burn.value : null,
  };
}

type Numbers = ReturnType<typeof calculate>;

function getMembers(profile: Profile) {
  return profile.team.filter((m) => m.name.trim() !== '');
}

// ownership held by people who are also in the team list
function getTeamShare(profile: Profile) {
  const teamNames = new Set(getMembers(profile).map((m) => m.name.trim().toLowerCase()));
  return profile.capTable
    .filter((s) => teamNames.has(s.holder.trim().toLowerCase()))
    .reduce((total, s) => total + (s.percentage || 0), 0);
}

// ---- sections ----

function buildTeam(profile: Profile, numbers: Numbers, fromProfile: Evidence) {
  const { headcount } = numbers;
  const members = getMembers(profile);
  const teamShare = getTeamShare(profile);

  const team: Section = { title: 'Team', claims: [] };
  if (members.length > 0) {
    const names = members.map((m) => `${m.name} (${m.role || 'role not given'})`).join(', ');
    team.claims.push({ text: `Team of ${members.length}: ${names}.`, evidence: [fromProfile] });
  }
  if (teamShare > 0) {
    team.claims.push({ text: `Team members own ${percent(teamShare)} of the company.`, evidence: [fromProfile] });
  }
  if (headcount) {
    team.claims.push({ text: `Headcount in the financial statement is ${headcount.value}.`, evidence: [cellLink(headcount)] });
  }
  if (team.claims.length === 0) {
    team.insufficient = 'Insufficient data. The team section of the startup profile is empty.';
  }
  return team;
}

function buildMarket(profile: Profile, fromProfile: Evidence) {
  const market: Section = { title: 'Market position', claims: [] };
  if (profile.sector || profile.stage) {
    const words = [profile.stage, profile.sector, 'startup'].filter(Boolean).join(' ');
    const place = profile.city ? ` based in ${profile.city}` : '';
    market.claims.push({ text: `${words}${place}.`, evidence: [fromProfile] });
  }
  if (profile.roundAmount) {
    const instrument = profile.roundInstrument ? ` through ${profile.roundInstrument}` : '';
    market.claims.push({ text: `Raising ${pkr(profile.roundAmount)}${instrument}.`, evidence: [fromProfile] });
  }
  if (profile.useOfFunds.trim()) {
    market.claims.push({ text: `Use of funds: ${profile.useOfFunds.trim()}`, evidence: [fromProfile] });
  }
  if (market.claims.length === 0) {
    market.insufficient = 'Insufficient data. Sector, stage and round details are missing from the profile.';
  }
  return market;
}

function buildTraction(profile: Profile, numbers: Numbers, fromProfile: Evidence) {
  const { revenue, months, growth, totalGrowth } = numbers;
  const traction: Section = { title: 'Traction', claims: [] };
  if (profile.activeCustomers !== null) {
    traction.claims.push({ text: `${profile.activeCustomers.toLocaleString('en-US')} active customers.`, evidence: [fromProfile] });
  }
  if (growth !== null) {
    const last = months.at(-1)!;
    const previous = months.at(-2)!;
    traction.claims.push({
      text: `Revenue ${growth >= 0 ? 'grew' : 'fell'} ${percent(Math.abs(growth))} in the latest month (${pkr(previous.value)} to ${pkr(last.value)}).`,
      evidence: [cellLink(revenue!, previous.cell), cellLink(revenue!, last.cell)],
    });
  }
  if (totalGrowth !== null) {
    traction.claims.push({
      text: `Over ${months.length} months revenue changed by ${percent(totalGrowth)}.`,
      evidence: [cellLink(revenue!, months[0].cell), cellLink(revenue!, months.at(-1)!.cell)],
    });
  }
  if (revenue && profile.activeCustomers) {
    traction.claims.push({
      text: `Revenue per customer is ${pkr(revenue.value / profile.activeCustomers)} per month.`,
      evidence: [cellLink(revenue), fromProfile],
    });
  }
  if (traction.claims.length === 0) {
    traction.insufficient = 'Insufficient data. Needs active customers in the profile and a financial statement (XLSX) with monthly revenue.';
  }
  return traction;
}

function buildFinancials(numbers: Numbers) {
  const { revenue, cogs, cash, burn, grossMargin, runway } = numbers;
  const financials: Section = { title: 'Financials', claims: [] };
  if (revenue) {
    financials.claims.push({ text: `Latest monthly revenue is ${pkr(revenue.value)}.`, evidence: [cellLink(revenue)] });
  }
  if (grossMargin !== null) {
    financials.claims.push({
      text: `Gross margin is ${percent(grossMargin)}.`,
      evidence: [cellLink(revenue!), cellLink(cogs!)],
    });
  }
  if (burn) {
    financials.claims.push({ text: burn.text, evidence: burn.evidence });
  }
  if (cash) {
    financials.claims.push({ text: `Cash in bank is ${pkr(cash.value)}.`, evidence: [cellLink(cash)] });
  }
  if (runway !== null) {
    financials.claims.push({
      text: `Runway is about ${runway.toFixed(1)} months (cash divided by burn).`,
      evidence: [cellLink(cash!), ...burn!.evidence],
    });
  }
  if (financials.claims.length === 0) {
    financials.insufficient = 'Insufficient data. Upload a financial statement (XLSX) with revenue, costs and cash.';
  }
  return financials;
}

// ---- risks and red flags (rules) ----

// Risks found in the calculated numbers
function numberRisks(numbers: Numbers) {
  const { revenue, cogs, cash, burn, grossMargin, runway } = numbers;
  const claims: Claim[] = [];
  if (runway !== null && runway >= 6 && runway < 12) {
    claims.push({ text: `Runway is under 12 months (${runway.toFixed(1)} months).`, evidence: [cellLink(cash!), ...burn!.evidence] });
  }
  if (grossMargin !== null && grossMargin < 20) {
    claims.push({ text: `Low gross margin (${percent(grossMargin)}).`, evidence: [cellLink(revenue!), cellLink(cogs!)] });
  }
  return claims;
}

// Risks found in the profile and the list of documents
function profileRisks(input: MemoInput, fromProfile: Evidence) {
  const { profile, documents } = input;
  const members = getMembers(profile);
  const teamShare = getTeamShare(profile);
  const claims: Claim[] = [];
  if (members.length === 1) {
    claims.push({ text: 'Only one team member is listed.', evidence: [fromProfile] });
  }
  if (members.length > 0 && profile.capTable.length > 0 && teamShare <= 50) {
    claims.push({ text: `Team members own only ${percent(teamShare)} of the company.`, evidence: [fromProfile] });
  }
  for (const type of ['Incorporation document', 'Cap table']) {
    if (!documents.some((d) => d.doc_type === type)) {
      claims.push({ text: `${type} has not been uploaded to the data room.`, evidence: [fromProfile] });
    }
  }
  return claims;
}

function findRedFlags(profile: Profile, numbers: Numbers, fromProfile: Evidence) {
  const { revenue, cash, burn, months, runway } = numbers;
  const claims: Claim[] = [];
  if (runway !== null && runway < 6) {
    claims.push({ text: `Runway is under 6 months (${runway.toFixed(1)} months).`, evidence: [cellLink(cash!), ...burn!.evidence] });
  }
  if (months.length >= 3) {
    const [a, b, c] = months.slice(-3);
    if (b.value < a.value && c.value < b.value) {
      claims.push({
        text: 'Revenue fell in each of the last two months.',
        evidence: [cellLink(revenue!, a.cell), cellLink(revenue!, b.cell), cellLink(revenue!, c.cell)],
      });
    }
  }
  if (revenue && profile.monthlyRevenue !== null && Math.abs(profile.monthlyRevenue - revenue.value) > revenue.value * 0.1) {
    claims.push({
      text: `Profile revenue (${pkr(profile.monthlyRevenue)}) does not match the financial statement (${pkr(revenue.value)}).`,
      evidence: [fromProfile, cellLink(revenue)],
    });
  }
  return claims;
}

// Adds the flags from the founder's latest readiness report (UC-006)
function addReportFlags(flags: Flag[], risks: Claim[], redFlags: Claim[]) {
  for (const flag of flags) {
    const explanation = flag.explanation ? ` Founder's explanation: "${flag.explanation}"` : ' Not explained by the founder.';
    // the same problem may already be found above, then only the explanation is added
    const same = [...redFlags, ...risks].find((c) => c.text.startsWith(flag.message));
    if (same) {
      same.text += explanation;
      continue;
    }
    const list = flag.severity === 'high' ? redFlags : risks;
    list.push({ text: `${flag.message}.${explanation}`, evidence: [{ type: 'profile', label: `Readiness report: ${flag.source}` }] });
  }
}

export function buildMemo(input: MemoInput) {
  const { profile, statement } = input;
  const fromProfile: Evidence = { type: 'profile', label: `Founder-entered profile (version ${input.profileVersion})` };
  const numbers = calculate(statement);

  const risks = [...numberRisks(numbers), ...profileRisks(input, fromProfile)];
  const redFlags = findRedFlags(profile, numbers, fromProfile);
  addReportFlags(input.flags || [], risks, redFlags);
  if (redFlags.length === 0) {
    redFlags.push({ text: 'No red flags found in the available data.', evidence: [fromProfile] });
  }

  const sections: Section[] = [
    buildTeam(profile, numbers, fromProfile),
    buildMarket(profile, fromProfile),
    buildTraction(profile, numbers, fromProfile),
    buildFinancials(numbers),
    { title: 'Risks', claims: risks },
    { title: 'Red flags', claims: redFlags },
  ];

  return {
    sections,
    // E2: shown separately so the analyst knows what was left out
    pending: statement
      .filter((f) => f.status === 'verify')
      .map((f) => ({ field: f.field_name, value: f.value, label: `${f.file_name}, ${f.source}` })),
    numbers: {
      revenue: numbers.revenue ? numbers.revenue.value : null,
      growth: numbers.growth,
      totalGrowth: numbers.totalGrowth,
      grossMargin: numbers.grossMargin,
      burn: numbers.burn ? numbers.burn.value : null,
      cash: numbers.cash ? numbers.cash.value : null,
      runway: numbers.runway,
    },
  };
}

export type Memo = ReturnType<typeof buildMemo>;
