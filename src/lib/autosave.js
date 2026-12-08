export function createAutosave(write, { delay = 350, onStatus = () => {} } = {}) {
  let timer, pending, chain = Promise.resolve(), revision = 0;
  const flush = () => {
    clearTimeout(timer);
    if (pending === undefined) return chain;
    const value = pending, current = revision;
    pending = undefined;
    chain = chain.catch(() => {}).then(() => write(value)).then(() => {
      if (current === revision) onStatus('saved');
    }, error => {
      if (current === revision) { pending = value; onStatus('error', error); }
      throw error;
    });
    return chain;
  };
  return {
    schedule(value) {
      pending = value;
      revision += 1;
      onStatus('saving');
      clearTimeout(timer);
      timer = setTimeout(() => { flush().catch(() => {}); }, delay);
    },
    flush,
  };
}
