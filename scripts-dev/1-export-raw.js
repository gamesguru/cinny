// Paste into the Cinny browser console to download encrypted keys for one room.
(async () => {
  delete window.ct;
  delete window.roomId;
  delete window.roomKeys;

  const roomId = window.prompt('Room ID to export (for example: !room:server)')?.trim();
  if (!roomId) throw new Error('A room ID is required');

  function findCtx() {
    const isCt = (v) =>
      v && typeof v === 'object' && v.session &&
      typeof v.session.userId === 'string' && v.machine && v.machine.roomKeys;

    const isMx = (v) =>
      v && typeof v === 'object' && typeof v.getCrypto === 'function';

    const good = (v) => (isCt(v) || isMx(v) ? v : null);

    const check = (v) => {
      if (!v || typeof v !== 'object') return null;
      const r = good(v);
      if (r) return r;
      if (good(v.value)) return v.value;
      return null;
    };

    const inspect = (f) => {
      for (const p of [f.memoizedProps, f.pendingProps, f.stateNode]) {
        const r = check(p);
        if (r) return r;
        if (p && typeof p === 'object' && !p.nodeType && p !== window) {
          for (const k of Object.keys(p)) {
            if (k === 'children') continue;
            const r2 = check(p[k]);
            if (r2) return r2;
          }
        }
      }
      let d = f.dependencies && f.dependencies.firstContext;
      for (let i = 0; d && i < 50; i++, d = d.next) {
        if (good(d.memoizedValue)) return d.memoizedValue;
      }
      return null;
    };

    const seen = new Set();
    const scan = (start) => {
      const stack = [start];
      while (stack.length) {
        const f = stack.pop();
        if (!f || seen.has(f) || seen.size > 200000) continue;
        seen.add(f);
        const found = inspect(f);
        if (found) return found;
        if (f.child) stack.push(f.child);
        if (f.sibling) stack.push(f.sibling);
      }
      return null;
    };

    for (const container of [
      document.getElementById('root'),
      document.getElementById('portalContainer'),
      document.body,
    ]) {
      if (!container) continue;
      for (const k of Object.getOwnPropertyNames(container)) {
        if (k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$')) {
          const v = container[k];
          const found = scan(v && v.current ? v.current : v);
          if (found) return found;
        }
      }
    }

    const el = document.querySelector('#root *') || document.body;
    for (const k of Object.getOwnPropertyNames(el)) {
      if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) {
        let f = el[k];
        while (f) {
          const found = inspect(f);
          if (found) return found;
          f = f.return;
        }
      }
    }
    return null;
  }

  const ctx = findCtx();
  if (!ctx) throw new Error('Client context not found');
  console.log('User:', ctx.session ? ctx.session.userId : '(v4 client)');

  const keysJson = ctx.machine
    ? await ctx.machine.roomKeys.exportRoomKeysToJson()
    : await ctx.getCrypto().exportRoomKeysAsJson();

  const all = JSON.parse(keysJson);
  const roomKeys = all.filter((k) => k.room_id === roomId);
  console.log(`Found ${roomKeys.length} key(s) for ${roomId} out of ${all.length}`);

  if (!roomKeys.length) {
    console.log('Rooms present:', [...new Set(all.map((k) => k.room_id))]);
    return;
  }

  const password = 'password';
  const encrypted = ctx.machine.roomKeys.constructor.encryptExportedRoomKeys(
    JSON.stringify(roomKeys),
    password,
    500000
  );

  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([encrypted], { type: 'text/plain;charset=us-ascii' })
  );
  a.download = 'cinny-room-keys.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);

  console.log(`Saved cinny-room-keys.txt for ${roomId} with password:`, password);
})().catch((e) => console.error(e));
