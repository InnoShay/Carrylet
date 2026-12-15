import { Logo } from '@carrylet/ui';
import { lazy, Suspense } from 'react';
import { TOOL_ROUTES } from './routes.ts';
import { strings } from './strings.ts';

const Workspace = lazy(async () => ({
  default: (await import('./Workspace.tsx')).Workspace,
}));

export function App() {
  if (location.pathname !== '/' && location.pathname !== '/index.html') {
    return (
      <Suspense fallback={null}>
        <Workspace />
      </Suspense>
    );
  }
  return (
    <main className="work">
      <p className="brand">
        <Logo />
      </p>
      <h1>{strings.name}</h1>
      <p>{strings.line}</p>
      <p>{strings.status}</p>
      <p>
        <a className="btn btn-primary" href={TOOL_ROUTES.app.path}>
          {strings.open}
        </a>
      </p>
    </main>
  );
}
