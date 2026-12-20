import { cp, readdir } from 'node:fs/promises';
import path from 'node:path';
import { configuredUploadDir, uploadRoot } from './uploads';
import { privateRoot } from './documents';

async function hasFiles(dir: string) {
  return (await readdir(dir).catch(() => [])).length > 0;
}

/** Copy files left in the old in-app folders to the persistent ones. Never overwrites, never deletes. */
export async function moveOldUploads() {
  const oldUploads = configuredUploadDir();
  const oldPrivate = process.env.PRIVATE_DIR ? path.resolve(process.cwd(), process.env.PRIVATE_DIR) : path.join(oldUploads, '..', 'private-documents');
  const pairs: [string, string][] = [[oldUploads, uploadRoot()], [oldPrivate, privateRoot()]];
  for (const [from, to] of pairs) {
    if (path.resolve(from) === path.resolve(to) || !(await hasFiles(from))) continue;
    await cp(from, to, { recursive: true, force: false, errorOnExist: false }).catch((e) => console.error('[uploads] could not copy', from, '→', to, e?.message));
  }
}
