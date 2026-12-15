import { lazy, Suspense } from 'react';
import { Changelog, Home, Privacy } from './pages/Content.tsx';
import { Frame } from './pages/Frame.tsx';
import { Download, Extension } from './pages/Get.tsx';
import { HOME, INFO_ROUTES, type InfoName } from './routes.ts';

const Workspace = lazy(async () => ({
  default: (await import('./Workspace.tsx')).Workspace,
}));
const Settings = lazy(async () => ({
  default: (await import('./pages/Settings.tsx')).Settings,
}));

const BODIES: Record<InfoName, () => React.ReactNode> = {
  settings: () => (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  ),
  privacy: () => <Privacy />,
  download: () => <Download />,
  extension: () => <Extension />,
  changelog: () => <Changelog />,
};

export function App() {
  const path = location.pathname.replace(/(\/index\.html|\/)$/, '') || '/';
  if (path === '/') {
    return (
      <Frame path={path} heading={HOME.heading} line={HOME.description}>
        <Home />
      </Frame>
    );
  }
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
