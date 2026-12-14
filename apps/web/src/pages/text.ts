import type { ToolName } from '../routes.ts';

export interface HowTo {
  path: string;
  title: string;
  description: string;
  heading: string;
  tool: ToolName;
  steps: readonly string[];
  note: string;
}

export const HOW_TOS: readonly HowTo[] = [
  {
    path: '/paste-chatgpt-answer-into-whatsapp',
    title: 'Paste a ChatGPT answer into WhatsApp · Carrylet',
    description:
      'Turn stars and hashes into WhatsApp bold and lists, on your own device.',
    heading: 'Paste a ChatGPT answer into WhatsApp without the symbols',
    tool: 'clean-copy',
    steps: [
      'Copy the answer and paste it into the box on the left.',
      'Choose WhatsApp. Headings and bold become WhatsApp bold, and lists stay lists.',
      'Press Copy, then paste into your chat.',
    ],
    note: 'It also works with answers from other assistants. Carrylet is not connected to any of them.',
  },
  {
    path: '/fix-broken-json',
    title: 'Fix broken JSON · Carrylet',
    description: 'Repair missing quotes and trailing commas, and see each change.',
    heading: 'Fix broken JSON and see what was changed',
    tool: 'fix-json',
    steps: [
      'Paste the JSON, even with text around it.',
      'Read the list of repairs. Anything that had to be guessed is marked.',
      'Copy the result, or download it.',
    ],
    note: 'Check any value that was cut off before you use it.',
  },
  {
    path: '/hide-api-keys-before-pasting',
    title: 'Hide API keys before pasting · Carrylet',
    description:
      'Swap keys and passwords for stand-ins, then put them back in the reply.',
    heading: 'Hide API keys before you paste code anywhere',
    tool: 'safe-paste',
    steps: [
      'Paste your text. Keys and passwords found in it are swapped for stand-ins.',
      'Click any word that was missed, then copy the safe text.',
      'Paste the reply under Put back to restore your real values.',
    ],
    note: 'No check finds every secret. Read the result before you send it.',
  },
  {
    path: '/copy-table-to-google-sheets',
    title: 'Copy a table to Google Sheets · Carrylet',
    description: 'Move a table from a chat, web page or file into rows and columns.',
    heading: 'Copy a table into Google Sheets without it falling apart',
    tool: 'table-mover',
    steps: [
      'Paste the table as you copied it.',
      'Check the preview, then drop or sort columns if you wish.',
      'Press Copy and paste into the first cell of your sheet.',
    ],
    note: 'Long numbers and codes are kept as text, so their digits do not change.',
  },
];
