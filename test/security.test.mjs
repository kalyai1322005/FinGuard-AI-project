import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {service} from '../server.mjs'

test('security regression: local access, one-use login, role enforcement, and session invalidation', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'finguard-security-'))
  let time = Date.now()
  const {srv, issue} = service(join(dir, 'security.sqlite'), () => time)
  t.after(async () => {
    if (srv.listening) await new Promise(resolve => srv.close(resolve))
    rmSync(dir, {recursive: true, force: true})
  })
  srv.listen(0, '127.0.0.1')
  await once(srv, 'listening')
  const base = 'http://127.0.0.1:' + srv.address().port

  async function post(path, body = {}, authorization = '', origin = base) {
    return fetch(base + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: origin,
        ...(authorization ? {Authorization: 'Bearer ' + authorization} : {})
      },
      body: JSON.stringify(body)
    })
  }

  const homepage = await fetch(base + '/')
  assert.equal(homepage.status, 200)
  assert.equal(homepage.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(homepage.headers.get('referrer-policy'), 'no-referrer')
  assert.match(homepage.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
  assert.equal((await fetch(base + '/server.mjs')).status, 404)

  const unauth = await post('/api/state')
  assert.equal(unauth.status, 401)

  const analystCode = issue('Analyst')
  assert.equal((await post('/api/login', {code: analystCode}, '', 'https://untrusted.example')).status, 403)
  const analystLogin = await post('/api/login', {code: analystCode})
  assert.equal(analystLogin.status, 200)
  const analystKey = (await analystLogin.json()).key
  assert.equal((await post('/api/login', {code: analystCode})).status, 401)
  assert.equal((await post('/api/state', {}, analystKey, 'https://untrusted.example')).status, 403)

  const reviewerLogin = await post('/api/login', {code: issue('Reviewer')})
  const reviewerKey = (await reviewerLogin.json()).key
  assert.equal((await post('/api/simulate', {scenario: 'Unusual transfer'}, reviewerKey)).status, 409)
  assert.equal((await post('/api/simulate', {scenario: 'Unusual transfer'}, analystKey)).status, 200)

  assert.equal((await post('/api/logout', {}, analystKey)).status, 200)
  assert.equal((await post('/api/state', {}, analystKey)).status, 401)

  time += 1800001
  assert.equal((await post('/api/state', {}, reviewerKey)).status, 401)
})

test('security regression: reject oversized JSON and invalid JSON bodies', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'finguard-body-'))
  const {srv} = service(join(dir, 'security.sqlite'))
  t.after(async () => {
    if (srv.listening) await new Promise(resolve => srv.close(resolve))
    rmSync(dir, {recursive: true, force: true})
  })
  srv.listen(0, '127.0.0.1')
  await once(srv, 'listening')
  const url = 'http://127.0.0.1:' + srv.address().port + '/api/login'
  const headers = {'Content-Type': 'application/json'}
  assert.equal((await fetch(url, {method: 'POST', headers, body: '{broken'})).status, 400)
  assert.equal((await fetch(url, {method: 'POST', headers, body: JSON.stringify({payload: 'x'.repeat(5000)})})).status, 413)
})
