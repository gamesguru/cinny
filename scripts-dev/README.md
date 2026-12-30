# Export encrypted room keys from Cinny

Paste `export-room-keys.js` into the Cinny browser DevTools console. It prompts for a room ID and a password, exports that room's keys, encrypts them, and downloads `cinny-room-keys.txt`.

Import the file via Cinny Settings -> Devices -> Local Backup -> Import Messages Data.

Make sure the room's messages have loaded before running the script. Rerun it to export another room.

## Notes

- Use a strong password. Anyone with the file and its password can read the room's messages.
