/**
 * Helpers for the API tests.
 * Starts the Express app on a free port and sends requests to it with fetch,
 * the same way the website does.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import app from '../src/app';
import pool from '../src/config/db';

export const PASSWORD = 'Test@2026';

let server: Server;
let baseUrl = '';

export async function startServer() {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const port = (server.address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${port}/api`;
}

export async function stopServer() {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
}

// runs SQL on the test database and returns the rows
export async function q(sql: string, params: unknown[] = []) {
  return (await pool.query(sql, params)).rows;
}

// sends a request; body can be an object (JSON) or FormData (file upload)
// raw = true returns the file bytes instead of JSON
export async function api(method: string, path: string, token?: string, body?: object | FormData, raw = false) {
  const options: RequestInit = { method, headers: {} };
  const headers = options.headers as Record<string, string>;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body instanceof FormData) {
    options.body = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(baseUrl + path, options);
  if (raw) {
    return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()), data: {} as any };
  }
  const data: any = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, buf: Buffer.alloc(0), data };
}

export function register(fullName: string, email: string, role: string, organisation: string, extra = {}) {
  return api('POST', '/auth/register', undefined, {
    fullName, email, password: PASSWORD, confirmPassword: PASSWORD, role, organisation, ...extra,
  });
}

export async function login(email: string, password = PASSWORD) {
  return (await api('POST', '/auth/login', undefined, { email, password })).data;
}

export async function getToken(email: string): Promise<string> {
  return (await login(email)).token;
}

// uploads a file to the data room
export function upload(token: string, docType: string, fileName: string, content: Buffer) {
  const form = new FormData();
  form.append('docType', docType);
  form.append('file', new Blob([new Uint8Array(content)]), fileName);
  return api('POST', '/documents', token, form);
}
