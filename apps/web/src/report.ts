const ISSUES = 'https://github.com/InnoShay/Carrylet/issues/new';

/** A filled-in report the person reads before sending. It never holds content. */
export function reportAddress(where: string): string {
  const body = [
    'What happened:',
    '',
    'What you expected:',
    '',
    `Surface: web`,
    `Page: ${where}`,
    '',
    'Please do not paste real keys or private text.',
  ].join('\n');
  return `${ISSUES}?${new URLSearchParams({ title: 'Problem: ', body })}`;
}
