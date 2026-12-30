/**
 * Rules for incubation programs (UC-002).
 * cleanProgram keeps only allowed values from the request, so the client
 * cannot save anything outside the lists below. validateProgram is used
 * when the manager saves the program (not for autosave).
 */
import { SECTORS, STAGES } from './profileRules';
import { RUBRIC_CATEGORIES } from './readinessRules';

export interface ProgramInput {
  name: string;
  intakeStart: string;
  intakeEnd: string;
  sectors: string[];
  stages: string[];
  weights: Record<string, number | null>;
}

// "2026-12-31" style date, or '' if empty or not a real date
function cleanDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  return Number.isNaN(new Date(value).getTime()) ? '' : value;
}

// A weight is a whole number from 0 to 100, anything else becomes null
function cleanWeight(value: unknown) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 100 ? number : null;
}

export function cleanProgram(body: any): ProgramInput {
  const list = (value: unknown, allowed: string[]) =>
    Array.isArray(value) ? allowed.filter((item) => value.includes(item)) : [];

  const weights: Record<string, number | null> = {};
  for (const category of RUBRIC_CATEGORIES) {
    weights[category] = cleanWeight(body.weights ? body.weights[category] : null);
  }

  return {
    name: typeof body.name === 'string' ? body.name.trim().slice(0, 150) : '',
    intakeStart: cleanDate(body.intakeStart),
    intakeEnd: cleanDate(body.intakeEnd),
    sectors: list(body.sectors, SECTORS),
    stages: list(body.stages, STAGES),
    weights,
  };
}

export function getWeightTotal(weights: Record<string, number | null>) {
  return Object.values(weights).reduce((total: number, w) => total + (w || 0), 0);
}

// E1 and E2: returns a message for each field that is missing or wrong
export function validateProgram(program: ProgramInput) {
  const errors: Record<string, string> = {};

  if (program.name.length < 3) {
    errors.name = 'Program name must be at least 3 characters';
  }
  if (!program.intakeStart) {
    errors.intakeStart = 'Please choose the date applications open';
  }
  if (!program.intakeEnd) {
    errors.intakeEnd = 'Please choose the date applications close';
  } else if (program.intakeStart && program.intakeEnd < program.intakeStart) {
    errors.intakeEnd = 'Closing date must be after the opening date';
  }
  if (program.sectors.length === 0) {
    errors.sectors = 'Choose at least one target sector';
  }
  if (program.stages.length === 0) {
    errors.stages = 'Choose at least one target stage';
  }

  const missing = RUBRIC_CATEGORIES.filter((c) => program.weights[c] === null);
  const total = getWeightTotal(program.weights);
  if (missing.length > 0) {
    errors.weights = `Enter a weight from 0 to 100 for: ${missing.join(', ')}`;
  } else if (total !== 100) {
    errors.weights = `Weights add up to ${total}%. They must add up to 100%.`;
  }
  return errors;
}
