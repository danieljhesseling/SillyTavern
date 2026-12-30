import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from '@jest/globals';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STRAHD_DIR = join(ROOT, 'wiki', 'campanas', 'strahd');
const REGIONS_DIR = join(STRAHD_DIR, 'regiones');
const REGIONS = [
    'el-valle-oriental',
    'rio-ivlis',
    'el-valle-central',
    'las-colinas-occidentales',
    'lago-baratok',
    'rio-luna',
    'borde-de-la-niebla',
];

describe('S0.4: Strahd repartido por regiones', () => {
    test('existen original.json, comun.json y los siete archivos de región', () => {
        expect(existsSync(join(STRAHD_DIR, 'original.json'))).toBe(true);
        expect(existsSync(join(STRAHD_DIR, 'comun.json'))).toBe(true);
        expect(existsSync(join(STRAHD_DIR, 'libro.json'))).toBe(false);
        expect(existsSync(join(STRAHD_DIR, 'mejoras.json'))).toBe(false);
        for (const slug of REGIONS) {
            expect(existsSync(join(REGIONS_DIR, `${slug}.json`))).toBe(true);
        }
    });

    test('campana-a-paquete strahd --check está al día', () => {
        const run = spawnSync(process.execPath, [join(ROOT, 'tools', 'campana-a-paquete.mjs'), 'strahd', '--check'], {
            cwd: ROOT,
            encoding: 'utf8',
        });
        expect(run.status).toBe(0);
        expect(`${run.stdout}${run.stderr}`).toContain('strahd: al día');
    });

    test('conserva el punto de partida, conteos y mejoras E1.4/E1.5', () => {
        const pack = JSON.parse(readFileSync(join(ROOT, 'public', 'mundos', 'strahd.pack.json'), 'utf8'));
        expect(pack.locations[0].name).toBe('Aldea de Barovia');
        expect(pack.locations).toHaveLength(14);
        expect(pack.boards).toHaveLength(18);
        expect(pack.plot.milestones).toHaveLength(13);

        const comedor = pack.boards.find(b => b.id === 'comedor_ravenloft');
        expect(comedor.map.some(row => row.includes('H'))).toBe(true);

        const patio = pack.boards.find(b => b.id === 'patio_argynvostholt');
        expect(patio.map.some(row => row.includes('S'))).toBe(true);
        expect(patio.map.some(row => row.includes('g'))).toBe(true);
        expect(Array.isArray(patio.chests) && patio.chests.length > 0).toBe(true);
    });
});
