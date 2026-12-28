# Video Speed Controller — Second Listen

Missed a sentence while listening at 1.5×? **Alt + J** replays the last ten seconds at normal speed and returns to 1.5× automatically. A paused lesson pauses again at the original position.

![Second Listen showing a ten-second replay and a time budget](store-listing/chrome-web-store/media/screenshots/01-video-speed-and-replay.png)

[Privacy](PRIVACY.md) · [Report a problem](https://github.com/molodchyk/SecondListen/issues) · [Release history](CHANGELOG.md)

## Try it in a minute

Open [index.html](index.html) from a local copy of this folder in Chrome. The bundled 42-second lesson is paused 12 seconds in. Try **Replay 10s at 1×**. You can listen to the question, then press Play to hear the answer. You can also choose a local audio or video file that Chrome supports.

To use the controls on a website, open the extension on a tab with a video or podcast. When several players are available, the popup offers a picker. Try [W3C’s HTML video demo](https://www.w3.org/2010/05/video/mediaevents.html). Choose **Settings → Try a sample video** to open the included example from within the extension.

## Playback controls

| What you want | What to use |
| --- | --- |
| Hear the last passage again | Alt + J or the replay button. Repeat to jump back immediately. |
| Speed up or slow down | Alt + period or Alt + comma. Change the step in Settings. |
| Choose an exact speed | Use the ruler or its arrow keys for 0.05× steps. The five labels are presets. |
| Reset to 1× | Select the large speed readout. You can assign a shortcut in Chrome. |
| Open the toolbar controls | Alt + Shift + J or the extension icon. |

Chrome or another app may already use a shortcut. Open the **Keyboard shortcuts** section under Settings to check what Chrome assigned. Change assignments at `chrome://extensions/shortcuts`. On other keyboard layouts or on a Mac, use the bindings Chrome shows.

### Set a time budget

Suppose you have 30 minutes of video left. At 1.5×, that takes 20 minutes. If you have 15 minutes instead, enter 15 under **Finish in** and select **Set 2×**. The controller applies the new speed once. It rounds up to the nearest hundredth and warns if the target would need more than 3×. Short clips under one minute use seconds. The estimates assume uninterrupted playback and exclude buffering and future pauses.

### Replay on your terms

Choose 5, 10, 15, 20 or 30 seconds. The replay speed is the lower of your current pace and your chosen limit. The extension stays inside the available seek range. A manual pause, seek or speed change ends automatic replay. Optional captions use a native caption or subtitle track when available. They do not transcribe audio. The popup can close during replay.

## Where it works

The extension uses regular HTML5 audio and video controls on HTTP and HTTPS pages. It supports the main document, accessible same-origin frames and open shadow roots. A player inside an embed from another site may work on its original page. Browser pages, the Chrome Web Store, closed components and some custom players limit access. Some players enforce their own speed or require a manual start. A live stream may have no known end time or seekable history. The extension leaves real-time media streams alone.

## Local data

Only seven preferences are saved in `chrome.storage.local`. Writes are checked and retried. If a preference could not be saved, the popup shows a retry action. The standalone file example keeps a separate set of preferences in that browser’s local storage under `second-listen-v1-*`. It cannot write to the source directory. No media file, browsing history or transcript is saved. See the [privacy policy](PRIVACY.md) for the optional website that opens on removal.

## Build and verification

Chrome 120 or later. No build is needed for local development. Use a fresh Chrome test profile, open `chrome://extensions`, enable Developer mode, select **Load unpacked** and choose the directory containing [manifest.json](manifest.json).

With Node.js 22.15 or later, the unit tests and reproducible package use only built-in modules.

```sh
npm test
npm run build
```

The [build script](scripts/build.cjs) writes a deterministic ZIP under `dist` using an explicit list of 19 runtime files. It refuses to overwrite a different package at the same version. Test code, project notes, store images and development scripts stay outside the package. All runtime assets are checked in.

The optional [Chrome integration checks](test/browser.cjs) require Playwright and a recent Chrome for Testing build that supports the [extension action command](https://developer.chrome.com/blog/debug-extensions-puppeteer-devtools-agents). Set `CHROME_FOR_TESTING` to the browser executable or use Playwright’s installed Chromium. Run `node test/browser.cjs` with Playwright available. This uses a fresh temporary profile, a loopback-only sample and the actual toolbar popup. An optional first argument points to an unpacked release folder. The test exercises the shortcut handler after granting access. Verify physical shortcuts on your keyboard separately.

## Included assets

The English lesson uses original graphics, a synthetic narration and timed captions. [Lesson renderer](scripts/lesson.cjs) and [icon renderer](scripts/art.cjs) are optional authoring tools. They require Sharp, and the lesson renderer also needs FFmpeg and a narration recording. The finished clip ships in the repository. Rebuilding the extension does not require the authoring tools or audio sources.

Lexend is bundled locally under the [SIL Open Font License](fonts/OFL.txt). No runtime script, media or font is loaded from a CDN.
