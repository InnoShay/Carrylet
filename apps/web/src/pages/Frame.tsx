import { Logo } from '@carrylet/ui';
import type { ReactNode } from 'react';
import { reportAddress } from '../report.ts';
import { INFO_ROUTES, TOOL_ROUTES } from '../routes.ts';
import { strings } from '../strings.ts';

export function Footer({ where }: { where: string }) {
  return (
    <nav className="foot" aria-label={strings.about}>
      <a href={TOOL_ROUTES.app.path}>{strings.tools}</a>
      {Object.values(INFO_ROUTES).map((each) => (
        <a key={each.path} href={each.path}>
          {each.heading}
        </a>
      ))}
      <a href="https://github.com/InnoShay/Carrylet">{strings.source}</a>
      <a href={reportAddress(where)}>{strings.report}</a>
    </nav>
  );
}

/** A page of words: the name at the top, links at the foot. */
export function Frame({
  path,
  heading,
  line,
  children,
}: {
  path: string;
  heading: string;
  line: string;
  children?: ReactNode;
}) {
  return (
    <main className="work page">
      <a className="brand" href="/">
        <Logo />
        {strings.name}
      </a>
      <h1>{heading}</h1>
      <p>{line}</p>
      {children}
      <Footer where={path} />
    </main>
  );
}
