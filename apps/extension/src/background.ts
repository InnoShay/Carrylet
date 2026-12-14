import { type Destination, run } from '@carrylet/engine';
import { COPY_FOR, readSelection, writeClipboard } from './clean.ts';
import type { Message } from './messages.ts';
import { loadSettings } from './settings.ts';
import { SITES } from './sites.ts';
import { loadSaved, maskText, restoreText } from './vault.ts';

const EXPIRY = 'expire';

/** Sites the person added are registered alongside the three built in. */
async function registerExtra(): Promise<void> {
  const { extraSites } = await loadSettings();
  const wanted = extraSites
    .filter((host) => !SITES[host])
    .map((host) => `https://${host}/*`);
  const matches = [];
  for (const match of wanted) {
    if (await chrome.permissions.contains({ origins: [match] })) matches.push(match);
  }
  await chrome.scripting.unregisterContentScripts({ ids: ['extra'] }).catch(() => {});
  if (matches.length === 0) return;
  await chrome.scripting.registerContentScripts([
    { id: 'extra', matches, js: ['content.js'], runAt: 'document_start' },
  ]);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const [id, title] of COPY_FOR)
      chrome.contextMenus.create({ id, title, contexts: ['selection'] });
  });
  void chrome.alarms.create(EXPIRY, { periodInMinutes: 5 });
  void registerExtra();
});
chrome.runtime.onStartup.addListener(() => void registerExtra());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) void registerExtra();
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === EXPIRY) void loadSaved();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  const target = {
    tabId: tab.id,
    ...(info.frameId !== undefined && { frameIds: [info.frameId] }),
  };
  const [found] = await chrome.scripting.executeScript({ target, func: readSelection });
  const selected = found?.result ?? { text: info.selectionText ?? '', html: '' };
  const destination = info.menuItemId as Destination;
  const out = run('cleanCopy', {
    text: selected.text,
    ...(selected.html && { html: selected.html }),
    options: { tool: 'cleanCopy', destination },
  });
  const [copied] =
    'error' in out
      ? []
      : await chrome.scripting.executeScript({
          target,
          func: writeClipboard,
          args: [out.text, out.html ?? null],
        });
  await chrome.action.setBadgeText({ tabId: tab.id, text: copied?.result ? '✓' : '!' });
  setTimeout(
    () => void chrome.action.setBadgeText({ tabId: tab.id as number, text: '' }),
    2000,
  );
});

async function answer(message: Message, tabId: number | undefined): Promise<unknown> {
  if (message.kind === 'mask') return maskText(message.text, await loadSettings());
  if (message.kind === 'restore') return restoreText(message.text);
  if (message.kind === 'state') return { masked: (await loadSaved()).masked };
  if (message.kind === 'status' && tabId !== undefined) {
    // Grey wording and no badge when a page is not protected.
    await chrome.action.setTitle({
      tabId,
      title: message.protected
        ? 'Carrylet: protected'
        : 'Carrylet: not protected on this page',
    });
    await chrome.action.setBadgeBackgroundColor({
      tabId,
      color: message.protected ? '#2f45e0' : '#6b7089',
    });
    await chrome.action.setBadgeText({ tabId, text: message.protected ? 'on' : 'off' });
  }
  return undefined;
}

chrome.runtime.onMessage.addListener((message: Message, sender, reply) => {
  // Only this extension's own pages and scripts are heard.
  if (sender.id !== chrome.runtime.id) return false;
  answer(message, sender.tab?.id).then(reply, () => reply(undefined));
  return true;
});
