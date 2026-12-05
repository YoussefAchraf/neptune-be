#!/usr/bin/env node
/**
 * SCRIPT   npm run jobs:daily - calls POST /v1/internal/jobs/daily once and prints the report (task 009, ADR 0008:
 *          no in-process scheduler). Production calls the same route from .github/workflows/daily-jobs.yml.
 * ENV      JOBS_URL   default http://127.0.0.1:3000/api/v1/internal/jobs/daily (the compose stack through nginx)
 *          JOBS_TOKEN default the local compose value (never a production secret)
 * EXIT     0 on HTTP 200, 1 otherwise. Never prints the token.
 */
const url = process.env.JOBS_URL || 'http://127.0.0.1:3000/api/v1/internal/jobs/daily';
const token = process.env.JOBS_TOKEN || 'local-dev-jobs-token-0123456789abcdef';

const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
const body = await response.text();
console.log(`POST ${url} -> ${response.status}`);
console.log(body);
process.exit(response.ok ? 0 : 1);
