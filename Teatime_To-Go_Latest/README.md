# Teatime To-Go (Chrome Extension)

Teatime To-Go brings your **Teatime Teachers** toolkit into the browser as a **Side Panel** and a **lightweight “on-page” assistant**.

The goal of this extension is to let you:

- Use Teatime Teachers tools from any tab via the Chrome Side Panel
- Optionally include **page context** when prompting
- Target a specific text field / editable region and **inject an AI-generated response**
- On supported workflows (Toddle), pull student work (PDF / Word) for evaluation

This repository is the source for **Teatime To-Go v0.2.0**.

## What this extension does

### 1) Side Panel: “My Tools” (Teatime Teachers)

The extension’s primary UI is a Chrome **Side Panel** that loads Teatime Teachers’ **My Tools** page inside a sandboxed iframe:

- **URL**: `https://www.teatimeteachers.com/my-tools/`
- **Auth flow**: the side panel checks for a valid Teatime Teachers login cookie, then requests an **ephemeral token** via the extension’s background service worker.
- **Token refresh**: the side panel schedules refresh before expiry.
- **PIN requirement**: if your account uses an encryption PIN, the side panel will prompt you to sync it (see “PIN Sync”).

You can open the side panel via:

- The extension toolbar action
- The keyboard shortcut `Ctrl+Shift+Y` (Chrome command `_execute_action`)

### 2) PIN Sync (from TeatimeTeachers.com)

When you are on `teatimeteachers.com` / `www.teatimeteachers.com`, the content script reads your `user_encryption_pin` from the site’s `localStorage` and syncs it into the extension’s `chrome.storage.local`.

This allows the extension to make authenticated tool requests without asking you to manually re-enter the PIN each time.

### 3) “On-page” Quick Prompt + Targeted Injection (Any website)

On any page, the extension can help you draft text and place it into a specific field:

- When you hover over eligible inputs / textareas / contenteditable areas, the extension can show a small **blue targeting dot**.
- Clicking the dot:
  - Captures a lightweight “AI map” of editable elements and a page summary
  - Marks the selected target element
  - Opens a compact Teatime modal where you can:
    - Write a prompt
    - Toggle **Include page contents**
    - Submit and then **Inject** the result into the targeted element
    - Choose between “Submit & Review” and “Submit & Inject”

This flow is designed to speed up tasks like drafting replies, filling in forms, and editing text directly in-page.

### 4) Toddle workflow support (cloud.toddleapp.com)

The extension includes dedicated integration for Toddle pages:

- Detects student work files (including PDFs)
- Can extract **PDF text** (and optionally images) using an offscreen document running PDF.js
- Can extract **Word (DOC/DOCX) content** using `mammoth` and optionally compress/attach embedded images
- Submits extracted student work + rubric / teacher notes to Teatime Teachers for AI processing

Note: Toddle support is limited to the domains configured in `manifest.json`.

## Privacy, security, and data flow (high level)

- The extension uses Chrome’s MV3 service worker (`background.js`) to mediate authenticated requests.
- Teatime Teachers authentication relies on the user’s existing TeatimeTeachers.com login session cookie (`wordpress_logged_in_*`).
- For AI actions that include page context, the extension may read visible/editable page content and send a summary as part of the request.
- For Toddle evaluation, the extension may download and parse a student work file (PDF/Word) and send extracted content.

If you are packaging this for broader distribution, you should ensure your published privacy policy matches the actual behavior above.

## Installation (Developer mode)

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the extension folder (the folder containing `manifest.json`).
5. (Recommended) Pin **Teatime To-Go** to your toolbar.

## Usage

### Open the side panel

- Click the extension icon, then click **Open Panel**.
- Or use `Ctrl+Shift+Y`.

If you are not logged in to Teatime Teachers, the panel will prompt you to log in / sign up in a new tab.

### Sync your PIN (if prompted)

1. Visit `https://www.teatimeteachers.com/` and log in.
2. If your account uses a PIN, follow the link in the side panel to `https://www.teatimeteachers.com/sync_pin`.
3. Re-open the side panel once the PIN is synced.

### Use the on-page assistant

1. Hover over a text field until the blue targeting dot appears.
2. Click the dot to target that field.
3. Enter a prompt and submit.
4. Review, then click **Inject** (or use “Submit & Inject” mode).

## Permissions (why they are needed)

This extension requests the following permissions:

- **`cookies`**
  - Used to detect Teatime Teachers login state and to authenticate certain Teatime requests.
- **`storage`**
  - Used to store the synced PIN, user preferences (include page contents, allow AI control), and cached token data.
- **`tabs`**
  - Used to open/target the side panel for the active tab and to associate actions with a tab.
- **`sidePanel`**
  - Required for the Chrome Side Panel UI.
- **`alarms`**
  - Used for time-based actions like token refresh / keepalive.
- **`webRequest`**
  - Used to detect PDF downloads on supported Toddle pages.
- **`offscreen`**
  - Used to run PDF parsing (PDF.js) and image compression in an offscreen document.
- **`downloads`**
  - Used when handling certain file workflows (e.g., saving extracted assets).

Host permissions:

- `https://teatimeteachers.com/*` and `https://www.teatimeteachers.com/*`
- `https://cloud.toddleapp.com/*`

Content scripts:

- `<all_urls>` (for targeting + on-page modal)
- Toddle-specific scripts on Toddle domains

## Project structure

- `manifest.json`
  - MV3 manifest, permissions, content scripts, and side panel configuration
- `background.js`
  - MV3 service worker
  - Token/PIN handling, API mediation, Toddle file processing, offscreen orchestration
- `sidepanel.html` / `sidepanel.js` / `sidepanel.css`
  - Side panel UI and token gating
- `popup.html`
  - Small launcher that opens the side panel (with a fallback to opening My Tools in a tab)
- `contentScript.js` / `contentScript.css`
  - On-page targeting dot, Teatime modal, page-context capture, injection
  - PIN sync when browsing TeatimeTeachers.com
- `toddlecontentScript.js` / `toddlecontentScript.css`
  - Toddle-specific UI + workflow helpers (student work evaluation)
- `offscreen.html` / `offscreen.js`
  - PDF.js parsing + image extraction/compression in an offscreen document
- `lib/`
  - Bundled libraries (PDF.js worker, Mammoth, etc.)

## Development

- **Build step**: none (load unpacked).
- **Local debugging**:
  - Side panel: open DevTools for the side panel
  - Background: inspect the service worker from `chrome://extensions/`
  - Offscreen: debug via background logs + `chrome://extensions/` service worker inspection

## Roadmap / intentions

- Improve UX around targeting + injection across a wider variety of rich editors
- Connect Teatime Tools outputs to the inject handler
- Harden privacy controls and add clear user-facing toggles for what context is sent
- Expand supported education workflows beyond Toddle (where appropriate)

## License

[Your License Here]
