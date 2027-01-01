import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const node = process.execPath;
const npm = (...args) => execFileSync(node, [process.env.npm_execpath, ...args], {encoding:'utf8'});
// The consumer inherits peer packages and TypeScript from the parent project.
const dir = await mkdtemp(join(process.cwd(), '.pack-test-'));
try {
  const [pkg] = JSON.parse(npm('pack','--json','--ignore-scripts','--offline','--pack-destination',dir));
  const names = new Set(pkg.files.map(file => file.path));
  const expected = new Set(['package.json','README.md','README.ru.md','LICENSE','CHANGELOG.md']);
  for (const name of ['core','draft','index','react-hook-form','devtools']) {
    for (const ext of ['js','cjs','d.ts','d.cts']) expected.add('dist/' + name + '.' + ext);
  }
  assert.deepEqual(names,expected);
  await writeFile(join(dir,'package.json'),'{"name":"consumer","private":true}');
  npm('install','--prefix',dir,'--offline','--ignore-scripts','--no-fund','--no-audit',
    '--legacy-peer-deps','--no-package-lock',join(dir,pkg.filename));
  for (const esm of [true,false]) {
    const mods = ['form-rebase','form-rebase/core','form-rebase/draft','form-rebase/react-hook-form','form-rebase/devtools'];
    const statements = mods.map((mod, i) => esm
      ? 'import * as p' + i + " from '" + mod + "';"
      : 'const p' + i + " = require('" + mod + "');").join('\n');
    execFileSync(node, ['--input-type=' + (esm ? 'module':'commonjs'), '-e', statements + `
      if (p0.rebaseRows !== p1.rebaseRows || p0.encodeDraft !== p2.encodeDraft ||
          !p2.restoreDraft || !p3.useRebasedForm || !p4.RebaseInspector) throw Error('Package exports');
      const result = p0.rebaseRows({base:[], local:[{id:1}],remote:[],getRowId:x=>x.id});
      if (result.rows[0].id !== 1 || !result.canSave) throw Error('Consumer merge');
      console.log('Consumer OK');
    `], { cwd:dir, stdio:'inherit' });
    await writeFile(join(dir,esm?'app.mts':'app.cts'), `
      import { rebaseRows, type RebaseResult } from 'form-rebase';
      import { encodeDraft } from 'form-rebase/draft';
      import { useRebasedForm } from 'form-rebase/react-hook-form';
      import { RebaseInspector } from 'form-rebase/devtools';
      import type { RowId } from 'form-rebase/core';
      const lines = [{ id: 1, qty: 3 }];
      const result: RebaseResult<typeof lines[number]> = rebaseRows({
        base: lines, local: [], remote: [], getRowId: x => x.id
      });
      const dirty: RowId[] = result.dirtyIds;
      const text: string = encodeDraft({ scope: 'example',base: lines,local: [],getRowId: x=>x.id });
      const hook = useRebasedForm({ initialRows: lines, getRowId: x=>x.id });
      hook.form.setValue('rows.0.qty', 2);
      // @ts-expect-error qty is a number
      hook.form.setValue('rows.0.qty', 'two');
      RebaseInspector({result});
    `);
  }
  execFileSync(node, [require.resolve('typescript/bin/tsc'), '--strict','--module','NodeNext',
    '--target','ES2020','--noEmit','app.mts','app.cts'], { cwd:dir, stdio:'inherit' });
  console.log(pkg.filename, pkg.size, 'bytes. Verified all files, runtime exports and TS declarations.');
} finally {
  await rm(dir,{recursive:true,force:true});
}
