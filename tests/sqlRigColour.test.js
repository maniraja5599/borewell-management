// Lorry colour of a rig: supabase/drillrig/0048_rig_colour.sql on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, OFF, STR] = ['a1', 'a2', 'a3', 'a5'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR, OFF, STR]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0]; co = c.company_id; rig = c.rigs[0].id;
}, 120000);

describe('0048 a colour for every rig', () => {
    it('new rigs take the colours in turn; everyone gets the colour with the rig', async () => {
        await as(OWN);
        for (let i = 2; i <= 8; i++) await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, `Rig ${i}`, `R${i}`]);
        const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0];
        expect(c.rigs.map((r) => r.color)).toEqual(['green', 'blue', 'red', 'orange', 'violet', 'teal', 'green', 'blue']);
    });
    it('the owner changes it; renaming keeps it; running the file again keeps it', async () => {
        await as(OWN);
        const r = await rpc('drillrig_rig_color', '$1,$2,$3', [co, rig, 'violet']);
        expect(r).toMatchObject({ id: rig, color: 'violet', active: true });
        expect((await rpc('drillrig_save_rig', '$1,$2,$3,$4', [co, rig, 'New name', 'A'])).color).toBe('violet');
        await db.exec(readFileSync(new URL('0048_rig_colour.sql', dir), 'utf8'));
        expect((await rows('select color from drillrig.rig where id=$1', [rig]))[0].color).toBe('violet');
    });
    it('no other colour, no other person, no other business', async () => {
        await as(OWN);
        await expect(rpc('drillrig_rig_color', '$1,$2,$3', [co, rig, 'pink'])).rejects.toThrow(/six colours/);
        await expect(rpc('drillrig_rig_color', '$1,$2,null', [co, rig])).rejects.toThrow(/six colours/);
        await as(STR);
        await expect(rpc('drillrig_rig_color', '$1,$2,$3', [co, rig, 'red'])).rejects.toThrow(/only the owner/i);
        const mine = (await rows(`select * from public.drillrig_my_company('Co B','B')`))[0];
        await expect(rpc('drillrig_rig_color', '$1,$2,$3', [mine.company_id, rig, 'red'])).rejects.toThrow(/rig not found/);
    });
});
