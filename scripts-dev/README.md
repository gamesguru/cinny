# Export encrypted room keys from Cinny

Paste `export-room-keys.js` into the Cinny browser DevTools console. It prompts for a required room ID, exports that room's keys, encrypts them, and downloads `cinny-room-keys.txt`.

Import the file via Cinny Settings -> Devices -> Local Backup -> Import Messages Data.

Make sure the room's messages have loaded before running the script. Rerun it to export another room.

## Notes

- The file uses the password `password`. Change `const password` in `export-room-keys.js` if needed.
