/** Shared server clock: group nearby events, never interrupt a running batch. */
export const PRESENTATION_MS = 5600;
export const GROUP_MS = 450;
export function createPresentationQueue() {
  let pending = [], active = [], nextId = 0, readyAt = 0, start = 0, end = 0;
  function advance(now) {
    for (;;) {
      if (active.length && now >= end) { active = []; readyAt = end; }
      if (active.length || !pending.length || now < readyAt) break;
      start = readyAt;
      const owners = new Set();
      active = [];
      pending = pending.filter(event => {
        if (active.length < 4 && !owners.has(event.owner)) { active.push(event); owners.add(event.owner); return false; }
        return true;
      });
      end = start + PRESENTATION_MS;
    }
  }
  return {
    add(events, now) {
      advance(now);
      if (!events.length) return;
      if (!pending.length && !active.length) readyAt = now + GROUP_MS;
      pending.push(...events.map(event => ({...event, id:++nextId})));
    },
    view(now) { advance(now); return {active:active.map(e=>({...e})), queue:pending.map(e=>({...e})), start, end, duration:PRESENTATION_MS}; },
    busy(now) { advance(now); return Boolean(active.length || pending.length); },
    next(now) { advance(now); return active.length ? end : pending.length ? readyAt : Infinity; },
  };
}
