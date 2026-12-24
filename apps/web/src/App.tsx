import { lazy, Suspense } from 'react';
import { Changelog, Privacy } from './pages/Content.tsx';
import { Frame } from './pages/Frame.tsx';
import { Download, Extension } from './pages/Get.tsx';
import { INFO_ROUTES, type InfoName } from './routes.ts';

const Workspace = lazy(async () => ({
  default: (await import('./Workspace.tsx')).Workspace,
}));
const Settings = lazy(async () => ({
  default: (await import('./pages/Settings.tsx')).Settings,
}));

const BODIES: Record<InfoName, () => React.ReactNode> = {
  settings: () => (
    // The card arrives with what is in it, never empty.
    <Suspense fallback={null}>
      <section className="sheet glass">
        <Settings />
      </section>
    </Suspense>
  ),
  privacy: () => (
    <section className="sheet glass">
      <Privacy />
    </section>
  ),
  download: () => <Download />,
  extension: () => <Extension />,
  changelog: () => (
    <section className="sheet glass">
      <Changelog />
    </section>
  ),
};

export function App() {
  const path = location.pathname.replace(/(\/index\.html|\/)$/, '') || '/';
  const info = (Object.keys(INFO_ROUTES) as InfoName[]).find(
    (name) => INFO_ROUTES[name].path === path,
  );
  if (info) {
    const page = INFO_ROUTES[info];
    return (
      <Frame path={path} heading={page.heading} line={page.description}>
        {BODIES[info]()}
      </Frame>
    );
  }
  return (
    <Suspense fallback={null}>
      <Workspace />
    </Suspense>
  );
}
