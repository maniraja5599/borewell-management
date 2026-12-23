// Another business on this phone: the page opens again only after the old lists are gone from the disk.
import { it, expect, vi } from 'vitest';
import { clearPhoneAndReload } from '../src/cloud/sync.js';
import { storage } from '../src/data/storage.js';

it('waits for the disk, then opens the app again', async () => {
    let saved; const flush = vi.spyOn(storage, 'flush').mockReturnValue(new Promise((r) => { saved = r; }));
    const reload = vi.fn();
    const done = clearPhoneAndReload(reload);
    await Promise.resolve();
    expect(flush).toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    saved(); await done;
    expect(reload).toHaveBeenCalledTimes(1);
});
