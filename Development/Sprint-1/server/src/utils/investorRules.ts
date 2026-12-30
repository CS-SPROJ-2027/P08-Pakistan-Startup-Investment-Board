/**
 * Rules for investor organisations and analyst invitations (UC-003).
 */
import crypto from 'node:crypto';
import { SECTORS, STAGES } from './profileRules';

export const ORG_TYPES = ['VC firm', 'Angel network', 'Family office', 'Corporate investor', 'Other'];
export const INVITE_DAYS = 14;

// personal email providers are not accepted as an organisation email
const PERSONAL_DOMAINS = new Set(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'icloud.com', 'aol.com', 'proton.me']);
// something@domain.com, the domain parts are separated by single dots
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

// "Sara@Indus.vc" -> "indus.vc"
export function emailDomain(email: string) {
  return email.trim().toLowerCase().split('@')[1] || '';
}

export function isOrganisationEmail(email: string) {
  return EMAIL_PATTERN.test(email.trim()) && !PERSONAL_DOMAINS.has(emailDomain(email));
}

export interface InvestorOrgInput {
  name: string;
  orgType: string;
  contactName: string;
  contactEmail: string;
  sectors: string[];
  stages: string[];
  ticketMin: number | null;
  ticketMax: number | null;
}

// Keeps only allowed values from the request
export function cleanInvestorOrg(body: any): InvestorOrgInput {
  const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const list = (value: unknown, allowed: string[]) => (Array.isArray(value) ? allowed.filter((item) => value.includes(item)) : []);
  const amount = (value: unknown) => {
    const number = Number(value);
    return value !== '' && value !== null && Number.isSafeInteger(number) && number >= 0 ? number : null;
  };
  return {
    name: text(body.name, 150),
    orgType: ORG_TYPES.includes(body.orgType) ? body.orgType : '',
    contactName: text(body.contactName, 100),
    contactEmail: text(body.contactEmail, 255).toLowerCase(),
    sectors: list(body.sectors, SECTORS),
    stages: list(body.stages, STAGES),
    ticketMin: amount(body.ticketMin),
    ticketMax: amount(body.ticketMax),
  };
}

// A message for each field that is missing or wrong
export function validateInvestorOrg(org: InvestorOrgInput) {
  const errors: Record<string, string> = {};
  if (org.name.length < 2) errors.name = 'Organisation name must be at least 2 characters';
  if (!org.orgType) errors.orgType = 'Please choose the organisation type';
  if (org.contactName.length < 3) errors.contactName = 'Contact name must be at least 3 characters';
  if (!isOrganisationEmail(org.contactEmail)) {
    errors.contactEmail = 'Enter the contact\'s organisation email (not Gmail, Yahoo, Outlook etc.)';
  }
  if (org.sectors.length === 0) errors.sectors = 'Choose at least one preferred sector';
  if (org.stages.length === 0) errors.stages = 'Choose at least one preferred stage';
  if (org.ticketMin === null || org.ticketMax === null) {
    errors.ticket = 'Enter the ticket size range in PKR';
  } else if (org.ticketMax < org.ticketMin) {
    errors.ticket = 'Maximum ticket size must be at least the minimum';
  }
  return errors;
}

// A new random invitation token and the hash that is saved in the database
export function createInviteToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
