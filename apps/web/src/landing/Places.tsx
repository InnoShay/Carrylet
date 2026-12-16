import { Icon } from '@carrylet/ui';
import { useState } from 'react';
import { release } from '../release.ts';
import { INFO_ROUTES, TOOL_ROUTES } from '../routes.ts';
import { landing as words } from './strings.ts';

const PLACES = [
  {
    id: 'mac',
    name: words.mac,
    line: release ? words.macLine : `${words.macLine} ${words.notReleased}`,
    link: words.macLink,
    href: INFO_ROUTES.download.path,
    art: (
      <span className="win">
        <span className="mini-desk">
          <span className="mini-notch">
            {(['safe', 'clean', 'shots', 'files'] as const).map((name) => (
              <Icon key={name} name={name} />
            ))}
          </span>
        </span>
      </span>
    ),
  },
  {
    id: 'browser',
    name: words.browser,
    line: words.browserLine,
    link: words.browserLink,
    href: INFO_ROUTES.extension.path,
    art: (
      <span className="win">
        <span className="win-bar">
          <i />
          <i />
          <i />
        </span>
        <span className="win-body">
          <span className="line" />
          <span className="line short" />
          <span className="pcard">
            <span className="tag bad">{words.secretsFound}</span>
            <span className="line" />
            <span className="tag">{words.pasteMasked}</span>
          </span>
        </span>
      </span>
    ),
  },
  {
    id: 'phone',
    name: words.phone,
    line: words.phoneLine,
    link: words.phoneLink,
    href: TOOL_ROUTES.app.path,
    art: (
      <span className="win phone">
        <span className="win-body">
          <b>Safe Paste</b>
          <span className="pcard">
            <span className="line" />
            <span className="line short" />
            <span className="line" />
          </span>
          <span className="btn btn-primary btn-sm">{words.maskAndCopy}</span>
        </span>
      </span>
    ),
  },
] as const;

/** Three panels; the one you are on widens. */
export function Places() {
  const [on, setOn] = useState<string>('mac');
  return (
    <section className="places" id="places" aria-label={words.places}>
      <h2>{words.placesTitle}</h2>
      <div className="plist">
        {PLACES.map((place) => (
          <article
            key={place.id}
            className={place.id === on ? 'place on' : 'place'}
            onPointerEnter={() => setOn(place.id)}
            onFocus={() => setOn(place.id)}
          >
            <div>
              <h3>{place.name}</h3>
              <p>{place.line}</p>
            </div>
            <div className="art" aria-hidden="true">
              {place.art}
            </div>
            <a className="btn btn-ink btn-sm" href={place.href}>
              {place.link}
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
