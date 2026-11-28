import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('dist/ directory not found. Run npm.cmd run build first.');
  process.exit(1);
}

const remoteUrl = execFileSync('git', ['remote', 'get-url', 'origin'], {
  cwd: rootDir,
  encoding: 'utf8',
}).trim();

if (!remoteUrl) {
  console.error('Could not determine git remote origin URL.');
  process.exit(1);
}

fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

const gitInDist = (args) =>
  execFileSync('git', args, {
    cwd: distDir,
    stdio: 'inherit',
  });

const distGitDir = path.join(distDir, '.git');
if (fs.existsSync(distGitDir)) {
  fs.rmSync(distGitDir, { recursive: true, force: true });
}

gitInDist(['init', '-b', 'gh-pages']);
gitInDist(['add', '-A']);
gitInDist(['commit', '-m', 'Deploy built static assets to gh-pages']);
gitInDist(['remote', 'add', 'origin', remoteUrl]);
gitInDist(['push', '--force', 'origin', 'gh-pages']);

const sha = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: distDir,
  encoding: 'utf8',
}).trim();

fs.rmSync(distGitDir, { recursive: true, force: true });
console.log('Successfully pushed dist/ to origin gh-pages.');
console.log(`DEPLOYED_GH_PAGES_SHA=${sha}`);
