// Fake secrets are built from pieces so that no file holds a realistic key.
const run = (length: number, seed = 'a1B2c3D4') =>
  seed.repeat(Math.ceil(length / seed.length)).slice(0, length);

export const fakes = {
  aws: 'AKIA' + 'Q7'.repeat(8),
  github: 'gh' + 'p_' + run(36),
  githubFine: 'github_' + 'pat_' + run(82),
  aiProject: 'sk-' + 'proj-' + run(48),
  aiAnthropic: 'sk-' + 'ant-' + run(40),
  aiPlain: 'sk-' + run(48),
  npm: 'np' + 'm_' + run(36),
  huggingFace: 'h' + 'f_' + run(34),
  google: 'AI' + 'za' + run(35),
  stripe: 'sk_' + 'live_' + run(24),
  stripeRestricted: 'rk_' + 'live_' + run(24),
  slack: 'xox' + 'b-' + '1234567890-' + run(16),
  supabase: 'sb' + 'p_' + run(40, 'a1b2c3d4'),
  supabaseSecret: 'sb_' + 'secret_' + run(31),
  privateKey: `-----BEGIN RSA ${'PRIVATE'} KEY-----\n${run(64)}\n-----END RSA ${'PRIVATE'} KEY-----`,
  jwt: ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjMifQ', run(30)].join('.'),
};
