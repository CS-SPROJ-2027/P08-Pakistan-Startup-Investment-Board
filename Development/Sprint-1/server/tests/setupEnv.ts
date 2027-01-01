/**
 * Runs before each test file, before the app is loaded,
 * so the app connects to the test database and uses the test settings.
 */
import { testEnv } from './testEnv';

Object.assign(process.env, testEnv);
