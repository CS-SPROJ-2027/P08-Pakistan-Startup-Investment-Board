/**
 * A fake backend for the page tests.
 * Replaces fetch so the pages get prepared answers instead of calling the real server.
 * The prepared answers in fixtures/api.json were recorded from the real API.
 */
import { vi } from 'vitest';
import recorded from './fixtures/api.json';

export const fixtures = recorded;

// copies a recorded answer so a test can change it without affecting other tests
export function copy<T>(value: T): T {
  return structuredClone(value);
}

type Answer = object | ((body: any) => object);

interface Call {
  method: string;
  url: string;
  body: any;
}

// a route without "?" matches the address with any query, e.g. filters
function sameRoute(route: string, method: string, url: string) {
  if (route === `${method} ${url}`) return true;
  return !route.includes('?') && route === `${method} ${url.split('?')[0]}`;
}

/**
 * routes maps "METHOD /path" to the answer, e.g. { 'GET /access': fixtures.access }.
 * Add " !400" after the path to send an error status, e.g. 'POST /access !400'.
 * Returns the list of requests the page sent.
 */
export function fakeApi(routes: Record<string, Answer>) {
  const calls: Call[] = [];
  const fakeFetch = vi.fn(async (address: string, options: RequestInit = {}) => {
    const method = options.method || 'GET';
    const url = address.replace(/^\/api/, '');
    let body: any = options.body;
    if (typeof body === 'string') body = JSON.parse(body);
    calls.push({ method, url, body });

    const key = Object.keys(routes).find((k) => sameRoute(k.split(' !')[0], method, url));
    if (!key) {
      return new Response(JSON.stringify({ error: `No fake answer for ${method} ${url}` }), { status: 404 });
    }
    const status = Number(key.split(' !')[1] || 200);
    const answer = routes[key];
    const data = typeof answer === 'function' ? answer(body) : answer;
    return new Response(JSON.stringify(data), { status });
  });
  vi.stubGlobal('fetch', fakeFetch);
  return calls;
}

// number of requests sent to one address, e.g. count(calls, 'GET /access')
export function count(calls: Call[], route: string) {
  return calls.filter((c) => sameRoute(route, c.method, c.url)).length;
}
