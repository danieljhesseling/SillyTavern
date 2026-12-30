/**
 * SK6.2 · Pipeline híbrido de Pixel Art (`Nano Banana / ilustración → nearest-neighbor`).
 *
 * Uso:
 *   node tools/pixelize-art.mjs --in ./entrada --out ./public/img --size 64 --scale 2
 *   node tools/pixelize-art.mjs --in ./entrada/retrato.png --out ./salida --dry-run
 *
 * Requiere `sharp` únicamente cuando no se usa `--dry-run`.
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * Parsea argumentos CLI en formato `--clave valor` o `--flag`.
 * @param {string[]} argv
 */
function parseArgs(argv) {
    /** @type {Record<string, string|boolean>} */
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        const token = argv[i];
        if (!token.startsWith('--')) continue;
        const key = token.slice(2);
        const next = argv[i + 1];
        if (!next || next.startsWith('--')) {
            args[key] = true;
        } else {
            args[key] = next;
            i += 1;
        }
    }
    return args;
}

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const inputPath = String(args.in || '').trim();
    const outDir = String(args.out || '').trim();
    const size = Math.max(16, Math.min(256, Math.floor(Number(args.size) || 64)));
    const scale = Math.max(1, Math.min(8, Math.floor(Number(args.scale) || 2)));
    const dryRun = Boolean(args['dry-run']);

    if (!inputPath || !outDir) {
        console.log('Uso: node tools/pixelize-art.mjs --in <archivo|carpeta> --out <carpeta> [--size 64] [--scale 2] [--dry-run]');
        process.exitCode = 1;
        return;
    }

    if (!fs.existsSync(inputPath)) {
        console.error(`No existe la ruta de entrada: ${inputPath}`);
        process.exitCode = 1;
        return;
    }

    const stat = fs.statSync(inputPath);
    const files = stat.isDirectory()
        ? fs.readdirSync(inputPath)
            .filter(f => IMAGE_EXT.has(path.extname(f).toLowerCase()))
            .map(f => path.join(inputPath, f))
        : [inputPath];

    console.log(`Pixelize pipeline: ${files.length} archivo(s) → ${size}x${size} ×${scale} (nearest-neighbor)`);
    if (dryRun) {
        for (const f of files) console.log(`  [dry-run] ${f} → ${path.join(outDir, path.basename(f, path.extname(f)) + '.png')}`);
        return;
    }

    /** @type {any} */
    let sharp;
    try {
        const mod = await import('sharp');
        sharp = mod.default || mod;
    } catch {
        console.error('Falta la dependencia opcional "sharp". Instálala con: npm install --no-save sharp');
        process.exitCode = 1;
        return;
    }

    fs.mkdirSync(outDir, { recursive: true });
    for (const file of files) {
        const target = path.join(outDir, `${path.basename(file, path.extname(file))}.png`);
        const down = await sharp(file)
            .resize(size, size, { fit: 'cover', kernel: 'nearest' })
            .png()
            .toBuffer();
        await sharp(down)
            .resize(size * scale, size * scale, { kernel: 'nearest' })
            .png()
            .toFile(target);
        console.log(`  ✔ ${target}`);
    }
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
