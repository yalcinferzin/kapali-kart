import { build, transform } from 'esbuild'; import fs from 'fs';
const min = async (f, loader) => (await transform(fs.readFileSync(f, 'utf8'), { loader, minify: true, charset: 'utf8' })).code;
const app = await min('src/app.js', 'js'), sw = await min('src/sw.js', 'js'), css = await min('src/style.css', 'css');
await build({ entryPoints: ['src/worker.js'], outfile: 'dist/worker.js', bundle: true, format: 'esm', minifyWhitespace: true, minifySyntax: true, charset: 'utf8', external: ['cloudflare:workers'],
  plugins: [{ name: 'metin', setup(b) {
    b.onResolve({ filter: /\.js\.txt$/ }, a => ({ path: a.path, namespace: 'm' }));
    b.onLoad({ filter: /.*/, namespace: 'm' }, a => ({ contents: a.path.includes('sw') ? sw : app, loader: 'text' }));
    b.onLoad({ filter: /\.css$/ }, () => ({ contents: css, loader: 'text' }));
  } }], loader: { '.html': 'text', '.png': 'base64' } });
console.log(fs.statSync('dist/worker.js').size);
