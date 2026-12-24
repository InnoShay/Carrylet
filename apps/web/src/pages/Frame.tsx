import { Icon, Logo } from '@carrylet/ui';
import type { ReactNode } from 'react';
import { reportAddress } from '../report.ts';
import { INFO_ROUTES, TOOL_ROUTES } from '../routes.ts';
import { strings } from '../strings.ts';
import { switchTheme } from '../theme.ts';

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

/** A page of words: the name and a way to the tools at the top, links at the foot. */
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
    <>
      <header className="app-top">
        <a className="brand" href="/">
          <Logo />
          {strings.name}
        </a>
        <span className="app-actions">
          <a className="btn btn-glass btn-sm" href={TOOL_ROUTES.app.path}>
            {strings.openTools}
          </a>
          <button
            type="button"
            className="icon-btn"
            aria-label={strings.theme}
            onClick={switchTheme}
          >
            <Icon name="sun" />
          </button>
        </span>
      </header>
      <main className="work page">
        <div className="work-head">
          <div>
            <h1>{heading}</h1>
            <p>{line}</p>
          </div>
        </div>
        {children}
        <Footer where={path} />
      </main>
    </>
  );
}
