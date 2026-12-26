// Paste into the Cinny browser console AFTER 1-export-raw.js has finished.
// Uses the insecure password "password" for the Cinny/Element key import file.
(async () => {
  if (!window.ct || !window.roomKeys) {
    throw new Error('Run 1-export-raw.js first and wait for it to finish');
  }

  const password = 'password';

  const enc = window.ct.machine.roomKeys.constructor.encryptExportedRoomKeys(
    JSON.stringify(window.roomKeys),
    password,
    500000
  );

  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([enc], { type: 'text/plain;charset=us-ascii' })
  );
  a.download = 'cinny-room-keys.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);

  console.log('Saved cinny-room-keys.txt with password:', password);
})().catch((e) => console.error(e));
