import { strings } from './strings.ts';

export function App() {
  return (
    <main>
      <h1>{strings.name}</h1>
      <p>{strings.line}</p>
      <p>{strings.status}</p>
    </main>
  );
}
