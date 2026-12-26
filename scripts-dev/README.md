# Export encryption keys for one room from Cinny

These scripts are meant to be pasted into the Cinny browser DevTools console.

## Current room
`!nA3iIjOXxla4QtQvED:nutra.tk`

## Steps

1. Open Cinny in the browser, logged in, and make sure the room's messages have loaded.
2. Open DevTools Console.
3. Paste the contents of `1-export-raw.js` and run it.
   - Downloads `cinny-room-keys.json` (raw JSON for only that room).
   - Also copies the JSON to the clipboard.
   - Sets `window.ct` and `window.roomKeys` for the next script.
4. Wait for it to finish, then paste and run `2-encrypt-for-import.js`.
   - Downloads `cinny-room-keys.txt`, encrypted with password `password`.
   - Import that file via Cinny Settings -> Devices -> Local Backup -> Import Messages Data.

## For another room

Edit the `ROOM_ID` line at the top of `1-export-raw.js`:

```js
const ROOM_ID = '!the-other-room-id:server';
```

Then run step 3 and step 4 again. If the page was reloaded between steps, rerun `1-export-raw.js` first.

## Notes

- The password `password` is intentionally insecure. Change `const password` in `2-encrypt-for-import.js` if needed.
- The raw JSON download is unencrypted; delete it when you're done.
