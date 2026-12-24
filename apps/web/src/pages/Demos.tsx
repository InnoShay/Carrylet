import { Icon } from '@carrylet/ui';
import { ITEMS } from '../toolList.ts';

/** The Mac panel, drawn: it drops from the notch, so the page can show it before it ships. */
export function PanelDemo() {
  return (
    <div
      className="demo mac-demo"
      role="img"
      aria-label="The Carrylet panel open at the top of a Mac screen, with the clipboard, recent screenshots and the tools."
    >
      <div className="mac-panel">
        <span className="mp-clip">
          <Icon name="clip" />
          Clipboard: a table, 3 rows
          <b>Copy for Sheets</b>
        </span>
        <span className="mp-shots">
          <i />
          <i />
          <i />
        </span>
        <span className="mp-tools">
          {ITEMS.map((item) => (
            <i key={item.id}>
              <Icon name={item.icon} />
            </i>
          ))}
        </span>
      </div>
    </div>
  );
}

/** The notice the extension shows, drawn beside a plain message box. The key is made up. */
export function PasteDemo() {
  return (
    <div
      className="demo paste-demo"
      role="img"
      aria-label="A notice from Carrylet over a chat box: this paste holds something private, with buttons to paste masked, paste as is or cancel."
    >
      <div className="pd-ask">
        <b>This paste holds something private</b>
        <span>AWS key: AKIA…</span>
        <span className="pd-buttons">
          <i>Paste masked</i>
          <i>Paste as is</i>
          <i>Cancel</i>
        </span>
      </div>
      <div className="pd-box">Why does this fail? AWS_ACCESS_KEY_ID=[[AWS_KEY_1]]</div>
    </div>
  );
}
