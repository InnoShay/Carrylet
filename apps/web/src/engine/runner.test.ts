import { describe, expect, it } from 'vitest';
import { createRunner, type Port } from './runner.ts';

function fake() {
  const made: (Port & { got: unknown[]; dead: boolean })[] = [];
  const runner = createRunner<string>(() => {
    const port = {
      got: [] as unknown[],
      dead: false,
      onmessage: null as Port['onmessage'],
      onerror: null as Port['onerror'],
      postMessage(job: unknown) {
        this.got.push(job);
      },
      terminate() {
        this.dead = true;
      },
    };
    made.push(port);
    return port;
  });
  const reply = (data: unknown) => made.at(-1)?.onmessage?.({ data });
  return { runner, made, reply };
}

describe('one worker shared by every caller', () => {
  it('runs one job at a time and gives each caller its own reply', () => {
    const { runner, made, reply } = fake();
    const heard: unknown[] = [];
    runner.run(
      'a',
      (data) => heard.push(['a', data]),
      () => {},
    );
    runner.run(
      'b',
      (data) => heard.push(['b', data]),
      () => {},
    );
    expect(made).toHaveLength(1);
    expect(made[0]?.got).toEqual(['a']);
    reply(1);
    reply(2);
    expect(heard).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
    expect(made).toHaveLength(1);
  });

  it('stops a running job without losing the one waiting behind it', () => {
    const { runner, made, reply } = fake();
    const heard: unknown[] = [];
    const stop = runner.run(
      'slow',
      () => heard.push('slow'),
      () => {},
    );
    runner.run(
      'next',
      () => heard.push('next'),
      () => {},
    );
    stop();
    expect(made[0]?.dead).toBe(true);
    expect(made[1]?.got).toEqual(['next']);
    reply(0);
    expect(heard).toEqual(['next']);
  });

  it('drops a waiting job without touching the running one', () => {
    const { runner, made, reply } = fake();
    const heard: unknown[] = [];
    runner.run(
      'a',
      () => heard.push('a'),
      () => {},
    );
    runner.run(
      'b',
      () => heard.push('b'),
      () => {},
    )();
    reply(0);
    expect(made[0]?.dead).toBe(false);
    expect(made[0]?.got).toEqual(['a']);
    expect(heard).toEqual(['a']);
  });

  it('reports a failure to its caller and carries on with a new worker', () => {
    const { runner, made } = fake();
    const heard: unknown[] = [];
    runner.run(
      'a',
      () => {},
      () => heard.push('a failed'),
    );
    runner.run(
      'b',
      () => {},
      () => {},
    );
    made[0]?.onerror?.();
    expect(heard).toEqual(['a failed']);
    expect(made[1]?.got).toEqual(['b']);
  });

  it('does nothing when a finished job is stopped', () => {
    const { runner, made, reply } = fake();
    const stop = runner.run(
      'a',
      () => {},
      () => {},
    );
    reply(0);
    stop();
    expect(made[0]?.dead).toBe(false);
  });
});
