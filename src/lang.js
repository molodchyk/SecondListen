(() => {
  'use strict';
  const strings = {
    en: {
      slower: 'Slow down', faster: 'Speed up', normal: 'Reset to 1×', speed: 'Playback speed',
      player: 'Choose a player', audio: 'Audio', video: 'Video', playing: 'Playing', live: 'Live',
      prefs: 'Settings', done: 'Done', length: 'Replay length', limit: 'Replay speed limit', increment: 'Speed step',
      cc: 'Show native captions during replay', tip: 'Show shortcut feedback',
      prefHint: 'Replay never speeds up a slower video. Captions need a built-in subtitle track. Settings stay on this device.',
      shortcuts: 'Keyboard shortcuts', rebind: 'Change shortcuts in Chrome', unbound: 'Unassigned',
      result: 'Replay', open: 'Open controls', replay: 'Replay {s}s at {rate}', after: 'Then back to {rate}',
      paused: 'Then pause at {time}', again: 'Return now', remaining: '{s}s until {rate}', pausedIn: 'Pauses in {s}s',
      left: '{time} left', saved: '{time} saved', longer: '{time} extra', actual: 'Normal speed',
      finish: 'Finish in', min: 'min', apply: 'Set {rate}', fastest: 'At 3× the shortest watch time is {time}.',
      invalid: 'Enter a number from 0.01 to 9999.', earlier: 'At 0.5× you’ll finish earlier.',
      sec: 'sec', budgetSec: 'Seconds available',
      liveTime: 'No end time', waiting: 'Waiting for playback', complete: 'Finished', seekFirst: 'Play a few seconds first',
      go: 'Play', playFirst: 'Start the video to enable replay.', cannotSeek: 'This part cannot be replayed.',
      missing: 'No player found', noPlayer: 'Start a video or podcast in this tab, then try again.',
      embedded: 'If the player is embedded from another site, open the video on its original page.',
      restricted: 'Open a web video', noAccess: 'Chrome limits access here. Try a video on a regular web page.',
      stale: 'The page changed', reload: 'Open Second Listen again on the video you want to control.',
      blocked: 'The player blocked replay. Start playback and try again.',
      changed: 'The player changed the speed. Its setting takes priority.', retry: 'Try again',
      example: 'Try a sample video', tryIt: 'Try Second Listen', localFile: 'Open local media',
      demoHint: 'Press play or try replay. Your file stays on this device.', sample: 'Back to the sample',
      unsupported: 'Chrome could not play this file. Choose a different video or audio file.',
      writeFailed: 'Settings weren’t saved.', saving: 'Saving settings', verified: 'Settings saved on this device',
      replan: 'Replay adds {time}. Set a new speed after it ends.', applied: 'Set to {rate}. Estimated watch time is {time}.',
      hold: 'Finish time assumes uninterrupted playback.', minutes: 'Minutes available', first: 'Replay at {rate}',
      manual: 'Replay cancelled by a player change.', reading: 'Looking for a player…', loading: 'Loading…'
    },
    de: {
      slower: 'Langsamer', faster: 'Schneller', normal: 'Zurück auf 1×', speed: 'Wiedergabetempo',
      player: 'Player auswählen', audio: 'Audio', video: 'Video', playing: 'Läuft', live: 'Live',
      prefs: 'Einstellungen', done: 'Fertig', length: 'Wiederholung', limit: 'Max. Wiederholtempo', increment: 'Temposchritt',
      cc: 'Untertitel bei Wiederholung', tip: 'Hinweise bei Tastenkürzeln',
      prefHint: 'Langsamere Videos bleiben langsam. Untertitel brauchen eine native Textspur. Einstellungen bleiben auf diesem Gerät.',
      shortcuts: 'Tastenkürzel', rebind: 'Tastenkürzel in Chrome ändern', unbound: 'Nicht belegt',
      result: 'Wiederholen', open: 'Steuerung öffnen', replay: '{s} s erneut bei {rate}', after: 'Danach wieder {rate}',
      paused: 'Dann Pause bei {time}', again: 'Jetzt zurück', remaining: 'In {s} s wieder {rate}', pausedIn: 'Pause in {s} s',
      left: 'Noch {time}', saved: '{time} gespart', longer: '{time} länger', actual: 'Normaltempo',
      finish: 'Fertig in', min: 'Min.', apply: 'Auf {rate}', fastest: 'Bei 3× dauert es mindestens {time}.',
      invalid: 'Gib eine Zahl von 0,01 bis 9999 ein.', earlier: 'Bei 0,5× wirst du früher fertig.',
      sec: 'Sek.', budgetSec: 'Verfügbare Sekunden',
      liveTime: 'Ende offen', waiting: 'Warte auf Wiedergabe', complete: 'Beendet', seekFirst: 'Erst kurz abspielen',
      go: 'Start', playFirst: 'Starte das Video, um eine Stelle zu wiederholen.', cannotSeek: 'Diese Stelle lässt sich nicht wiederholen.',
      missing: 'Kein Player gefunden', noPlayer: 'Starte ein Video oder einen Podcast in diesem Tab und versuche es erneut.',
      embedded: 'Öffne eingebettete Videos auf der ursprünglichen Website.',
      restricted: 'Webvideo öffnen', noAccess: 'Chrome beschränkt hier den Zugriff. Öffne ein Video auf einer normalen Webseite.',
      stale: 'Seite gewechselt', reload: 'Öffne Second Listen noch einmal beim gewünschten Video.',
      blocked: 'Der Player hat die Wiederholung blockiert. Starte die Wiedergabe und versuche es erneut.',
      changed: 'Der Player hat das Tempo geändert. Seine Einstellung hat Vorrang.', retry: 'Erneut versuchen',
      example: 'Beispielvideo testen', tryIt: 'Second Listen testen', localFile: 'Lokale Datei öffnen',
      demoHint: 'Drücke auf Play oder wiederhole die letzte Stelle. Die Datei bleibt auf deinem Gerät.', sample: 'Zurück zum Beispiel',
      unsupported: 'Chrome kann diese Datei nicht abspielen. Wähle eine andere Video- oder Audiodatei.',
      writeFailed: 'Einstellungen nicht gespeichert.', saving: 'Speichere Einstellungen', verified: 'Lokal gespeichert',
      replan: 'Noch {time} Wiederholung. Danach kannst du ein neues Tempo wählen.', applied: '{rate} eingestellt. Verbleibende Zeit etwa {time}.',
      hold: 'Die Schätzung gilt bei ununterbrochener Wiedergabe.', minutes: 'Verfügbare Minuten', first: 'Nochmal bei {rate}',
      manual: 'Der Player hat die Wiederholung beendet.', reading: 'Suche Player…', loading: 'Lädt…'
    }
  };
  const supported = new Set(Object.keys(strings));
  const lang = [navigator.language, ...navigator.languages, 'en'].map(l => l.split('-')[0]).find(l => supported.has(l));
  const t = (id, args = {}) => (strings[lang][id] || strings.en[id] || id).replace(/\{(\w+)\}/g, (_, key) => args[key] ?? '');
  const decimal = new Intl.NumberFormat(lang, { maximumFractionDigits: 2, useGrouping: false });
  globalThis.SecondListenLang = Object.freeze({ lang, t, rate: n => decimal.format(n) + '×' });
})();
