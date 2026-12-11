import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchWithTimeout } from '../src/cloud/auth.js';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('fetchWithTimeout', () => {
    it('gives up when the cloud never answers', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', (_u, init) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(init.signal.reason))));
        const p = fetchWithTimeout('x', {}, 1000);
        const check = expect(p).rejects.toThrow('did not answer');
        await vi.advanceTimersByTimeAsync(1001);
        await check;
    });
    it('passes a normal answer through', async () => {
        vi.stubGlobal('fetch', async () => 'ok');
        await expect(fetchWithTimeout('x', {}, 1000)).resolves.toBe('ok');
    });
});
