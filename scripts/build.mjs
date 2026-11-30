import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('index.html', 'dist/index.html');
cpSync('src', 'dist/src', { recursive: true });
cpSync('sw.js', 'dist/sw.js');
cpSync('manifest.webmanifest', 'dist/manifest.webmanifest');
cpSync('todolab.svg', 'dist/todolab.svg');
console.log('Build aprovado: artefato gerado em dist/.');
