# Second Listen privacy policy

**Effective 28 December 2026** · Video Speed Controller — Second Listen · Published by [molodchyk](https://github.com/molodchyk)

Second Listen controls playback when you ask. It has no account, ads, analytics service or media upload. You can use its bundled example offline.

## What happens when you use a control

- Chrome gives the extension temporary access to the active tab when you invoke it. It checks the current tab address to recognize supported web pages and its own example. This can include private URLs. It keeps no list of visited pages.
- A bundled script runs in Chrome’s isolated environment. It looks for audio and video players on the page, including accessible frames from the same origin and open shadow roots. It checks properties such as which player is visible, playing or muted, its position, duration, available seek range, speed, media source and native caption tracks. It avoids shortcut actions when it detects an editable field in focus. It does not record what you type.
- These local checks let you select a player, estimate the time left, adjust playback, replay a passage and restore the previous settings. The controller reads the current state while the panel is open. Replay can continue in the page after the panel closes. Temporary handles, playback values and the selected player stay in memory for the current page. The extension does not save a viewing history, transcripts, page text or media copies.
- If you choose a file in the sample player, Chrome plays it locally. The extension does not upload the file or retain its name or contents. The example uses an original, bundled English clip and captions.

## Settings and retention

The installed extension uses local Chrome extension storage for your replay length, replay speed limit, caption preference, shortcut feedback preference, speed increment and two time-budget fields. These preferences stay in your current profile until you edit them or uninstall the extension. The extension does not sync them. Chrome manages keyboard assignments separately.

If you open the standalone example directly from the source files, it uses that browser’s local storage for its own preferences. Those settings are separate from the installed extension. Clearing the example’s local storage resets them.

## Connections and feedback

The extension sends no page address, viewing history, player state, media, file or usage log to its developer or an analytics service. The website playing your media still operates normally. For example, seeking may cause the player to request media segments or captions from its own server. The website may observe playback changes.

On removal, Chrome opens an optional feedback page on [molodchyk.com](https://molodchyk.com/). The address fragment contains the product name, browser family, extension version and interface language. It contains no user ID or media information. A page visit makes a normal web request, including connection information such as the IP address. The fragment stays in the browser until the page reads it. You can close the page without submitting any answers.

If you choose to send feedback, the form sends the product and version details, browser family, language, reason, comments and any reply address you choose to enter to the developer through [Formspree](https://formspree.io/legal/privacy-policy/). The developer uses this information to understand reports, improve the extension and reply if requested. Do not include private media, passwords or confidential links. To ask about or request removal of a response, use the [developer contact page](https://molodchyk.com/#contact).

## Limited use

Second Listen’s use of user data complies with the Chrome Web Store User Data Policy, including the [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use). User data is never sold or used for advertising, credit decisions or unrelated purposes. The extension has no remote code. All playback code is in the package.

For a public bug report, use [GitHub Issues](https://github.com/molodchyk/SecondListen/issues) without private information. Changes to this policy will be posted here with an updated effective date.
