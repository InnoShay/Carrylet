// Run at build time only: the words of each page, as real HTML before any code runs.
import { renderToStaticMarkup } from 'react-dom/server';
import { Landing } from './landing/Landing.tsx';
import { Changelog, HowToSteps, Privacy } from './pages/Content.tsx';
import { Frame } from './pages/Frame.tsx';
import { Download, Extension } from './pages/Get.tsx';
import { HOME, HOW_TOS, INFO_ROUTES, type Route, TOOL_ROUTES } from './routes.ts';

export interface Page {
  route: Route;
  /** The built file the words go into. */
  file: string;
  /** Name of the preview picture for links. */
  image: string;
  body: string;
}

const page = (route: Route, children?: React.ReactNode, image?: string): Page => {
  const name = route.path === '/' ? 'index' : route.path.slice(1);
  return {
    route,
    file: `${name}.html`,
    image: image ?? name,
    body: renderToStaticMarkup(
      <Frame path={route.path} heading={route.heading} line={route.description}>
        {children}
      </Frame>,
    ),
  };
};

const INFO = {
  download: <Download />,
  extension: <Extension />,
  settings: undefined,
  privacy: (
    <section className="sheet glass">
      <Privacy />
    </section>
  ),
  changelog: (
    <section className="sheet glass">
      <Changelog />
    </section>
  ),
};

export const pages: Page[] = [
  // The home page has its own header and footer.
  {
    route: HOME,
    file: 'index.html',
    image: 'index',
    body: renderToStaticMarkup(<Landing />),
  },
  ...Object.values(TOOL_ROUTES).map((route) => page(route)),
  ...(Object.keys(INFO_ROUTES) as (keyof typeof INFO)[]).map((name) =>
    page(INFO_ROUTES[name], INFO[name], 'index'),
  ),
  ...HOW_TOS.map((howTo) => page(howTo, <HowToSteps howTo={howTo} />, howTo.tool)),
];
