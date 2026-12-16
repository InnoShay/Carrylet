import { Icon } from '@carrylet/ui';
import { release } from '../release.ts';
import { INFO_ROUTES, TOOL_ROUTES } from '../routes.ts';
import { landing as words } from './strings.ts';

const DMG = 'https://github.com/InnoShay/Carrylet/releases/latest/download/Carrylet.dmg';

/** The download block, shaped like the notch. It says so when there is no release. */
export function GetBlock() {
  return (
    <section className="get" id="get" aria-label={words.download}>
      <div className="get-box">
        <h2>{words.getTitle}</h2>
        <p>
          {words.getLine} {release ? words.notChecked : words.notReleased}
        </p>
        <div className="hero-cta">
          <a className="btn btn-primary" href={release ? DMG : INFO_ROUTES.download.path}>
            {release && <Icon name="down" />}
            {release ? words.downloadMac : words.macStatus}
          </a>
          <a className="btn btn-glass" href={TOOL_ROUTES.app.path}>
            {words.useWeb}
          </a>
        </div>
        {release && (
          <details className="firstopen">
            <summary>
              {words.firstOpen}
              <Icon name="chev" />
            </summary>
            <ol>
              {words.firstSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </section>
  );
}
