const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

function load(file, globals = {}) {
  const source = fs.readFileSync(file, 'utf8')
  const code = source.includes('<script>')
    ? source.split('<script>')[1].split('</script>')[0]
    : source
  const context = vm.createContext({ URL, ...globals })
  vm.runInContext(
    code.replace(/^import .+\r?\n/gm, '').replace(/^export function /m, 'function ').replace('export default', 'var component ='),
    context
  )
  return context
}

const { publicRegisterUrl } = load('src/utils/public-register-url.js')
const panel = 'https://aa.xwarp.me:50240/p-abc/#/login'

assert.equal(publicRegisterUrl('https://aa.xwarp.me/register', panel), 'https://aa.xwarp.me/register')
assert.equal(publicRegisterUrl('  https://aa.xwarp.me/register  ', panel), 'https://aa.xwarp.me/register')
assert.equal(publicRegisterUrl('https://[2001:db8::1]/register', panel), 'https://[2001:db8::1]/register')

for (const value of [
  '',
  '   ',
  null,
  undefined,
  1,
  {},
  '/register',
  'register',
  'http://aa.xwarp.me/register',
  'https://aa.xwarp.me:443/register',
  'https://aa.xwarp.me:50240/register',
  'https://aa.xwarp.me/register/',
  'https://aa.xwarp.me/p-abc/register',
  'https://aa.xwarp.me/register?next=/login',
  'https://aa.xwarp.me/register#panel',
  'https://user:pass@aa.xwarp.me/register',
  'https://AA.xwarp.me/register',
  'https://aa.xwarp.me/register/../login',
  'javascript:alert(1)',
  'https://aa.xwarp.me/register',
]) {
  const page = value === 'https://aa.xwarp.me/register' ? 'https://aa.xwarp.me/#/login' : panel
  assert.equal(publicRegisterUrl(value, page), '', JSON.stringify(value))
}

const accepted = publicRegisterUrl('https://aa.xwarp.me/register', panel)
assert.equal(accepted.includes(':443'), false)
assert.equal(accepted.includes(':50240'), false)
assert.equal(accepted.includes('/p-abc'), false)

const loginSource = fs.readFileSync('src/views/login/index.vue', 'utf8')
assert.match(loginSource, /:href="registerHref"/)
assert.match(loginSource, /to="\/register"/)
assert.equal(loginSource.includes(':443'), false)
assert.equal(loginSource.includes('50240'), false)

;(async () => {
const login = load('src/views/login/index.vue', {
  LangSelect: {},
  publicRegisterUrl,
  setting: () => Promise.resolve({
    data: {
      registerEnable: 1,
      registerUrl: 'https://aa.xwarp.me/register',
      systemName: 'XWarp',
      captchaEnable: 0
    }
  }),
  window: { location: { href: panel } }
}).component
const withPublicUrl = {}
login.methods.setting.call(withPublicUrl)
await new Promise((resolve) => setImmediate(resolve))
assert.equal(withPublicUrl.registerHref, 'https://aa.xwarp.me/register')
assert.equal(withPublicUrl.registerEnable, 1)

const loginFallback = load('src/views/login/index.vue', {
  LangSelect: {},
  publicRegisterUrl,
  setting: () => Promise.resolve({
    data: { registerEnable: 1, systemName: 'XWarp', captchaEnable: 0 }
  }),
  window: { location: { href: panel } }
}).component
const withoutPublicUrl = { registerHref: 'stale' }
loginFallback.methods.setting.call(withoutPublicUrl)
await new Promise((resolve) => setImmediate(resolve))
assert.equal(withoutPublicUrl.registerHref, '')
assert.equal(withoutPublicUrl.registerEnable, 1)

const replaced = []
let captchaCalls = 0
const register = load('src/views/register/index.vue', {
  copy: () => true,
  publicRegisterUrl,
  setting: () => Promise.resolve({
    data: { captchaEnable: 1, registerUrl: 'https://aa.xwarp.me/register' }
  }),
  generateCaptcha: () => { captchaCalls++; return Promise.resolve({ data: {} }) },
  window: { location: { href: panel, replace: (url) => { replaced.push(url) } } }
}).component
const redirecting = { $t: (key) => key }
Object.assign(redirecting, register.data.call(redirecting))
register.created.call(redirecting)
await new Promise((resolve) => setImmediate(resolve))
assert.deepEqual(replaced, ['https://aa.xwarp.me/register'])
assert.equal(redirecting.publicRedirect, true)
assert.equal(redirecting.settingsLoaded, false)
assert.equal(captchaCalls, 0)

const registerFallback = load('src/views/register/index.vue', {
  copy: () => true,
  publicRegisterUrl,
  setting: () => Promise.resolve({ data: { captchaEnable: 0 } }),
  generateCaptcha: () => { throw new Error('captcha is disabled') },
  window: { location: { href: panel, replace: () => { throw new Error('must not leave the panel') } } }
}).component
const staying = { $t: (key) => key }
Object.assign(staying, registerFallback.data.call(staying))
registerFallback.created.call(staying)
await new Promise((resolve) => setImmediate(resolve))
assert.equal(staying.publicRedirect, false)
assert.equal(staying.settingsLoaded, true)
assert.equal(staying.captchaEnable, 0)

console.log('Public registration URL checks passed')
})().catch((error) => { console.error(error); process.exitCode = 1 })
