import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile, writeFile, rm } from 'node:fs/promises';
const require = createRequire(import.meta.url);
await rm('dist', { recursive: true, force: true });
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json'], { stdio: 'inherit' });
for (const name of ['core','draft','index','react-hook-form','devtools']) {
  const convert = text => text.replace(/\.\/(core|draft)\.js(?=["'])/g, './$1.cjs');
  const declarations = await readFile('dist/' + name + '.d.ts','utf8');
  await writeFile('dist/' + name + '.d.cts', convert(declarations));
  for (const format of ['esm','cjs']) {
    const { outputFiles } = await build({ entryPoints:['src/' + name + (name === 'devtools' ? '.tsx' : '.ts')], jsx: 'automatic', platform:'neutral',
      target:'es2020', format, write:false, bundle:false, legalComments:'none' });
    const text = outputFiles[0].text;
    await writeFile('dist/' + name + (format === 'esm' ? '.js' : '.cjs'), format === 'esm' ? text : convert(text));
  }
}
