#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packageJsonPath = path.join(root, 'package.json');
const packageLockPath = path.join(root, 'package-lock.json');
const changelogPath = path.join(root, 'CHANGELOG.md');

const UNRELEASED_HEADER = '## [Unreleased]';

function read(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function write(filePath, content) {
  fs.writeFileSync(filePath, content.endsWith('\n') ? content : `${content}\n`, 'utf8');
}

function parseArguments(argv) {
  const versionArgument = argv.find((argument) => argument.startsWith('--version='));
  const explicitVersion = versionArgument
    ? versionArgument.slice('--version='.length)
    : process.env.RELEASE_VERSION;

  return {
    type: argv.includes('--major') ? 'major' : argv.includes('--minor') ? 'minor' : 'patch',
    version: explicitVersion,
  };
}

function assertValidVersion(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Versión inválida: "${version}". Usa el formato x.y.z.`);
  }
}

function bumpVersion(version, type) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) {
    throw new Error(`La versión actual no es válida: "${version}".`);
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (type === 'major') {
    return `${major + 1}.0.0`;
  }
  if (type === 'minor') {
    return `${major}.${minor + 1}.0`;
  }
  return `${major}.${minor}.${patch + 1}`;
}

function extractUnreleased(text) {
  const start = text.indexOf(UNRELEASED_HEADER);
  if (start === -1) {
    throw new Error(`No se encontró "${UNRELEASED_HEADER}" en CHANGELOG.md.`);
  }

  const bodyStart = start + UNRELEASED_HEADER.length;
  const rest = text.slice(bodyStart);
  const nextSection = /^## \[|^\[[^\]]+\]:/m.exec(rest);
  const bodyEnd = nextSection ? bodyStart + nextSection.index : text.length;

  return {
    start,
    bodyEnd,
    body: text.slice(bodyStart, bodyEnd).trim(),
  };
}

function main() {
  const arguments_ = parseArguments(process.argv.slice(2));
  const changelog = read(changelogPath);
  const unreleased = extractUnreleased(changelog);

  if (unreleased.body.length === 0) {
    console.log('CHANGELOG: [Unreleased] está vacío; se mantiene la versión actual.');
    return;
  }

  const packageJson = JSON.parse(read(packageJsonPath));
  const currentVersion = packageJson.version;
  const nextVersion = arguments_.version
    ? arguments_.version.trim()
    : bumpVersion(currentVersion, arguments_.type);

  assertValidVersion(nextVersion);

  if (nextVersion === currentVersion) {
    throw new Error(`La nueva versión debe ser distinta de la actual (${currentVersion}).`);
  }

  const now = new Date();
  const releaseDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const releaseSection = `${UNRELEASED_HEADER}\n\n## [${nextVersion}] - ${releaseDate}\n\n${unreleased.body}\n\n`;
  const updatedChangelog = changelog.slice(0, unreleased.start) + releaseSection + changelog.slice(unreleased.bodyEnd);
  write(changelogPath, updatedChangelog);

  packageJson.version = nextVersion;
  write(packageJsonPath, JSON.stringify(packageJson, null, 2));

  if (fs.existsSync(packageLockPath)) {
    const packageLock = JSON.parse(read(packageLockPath));
    packageLock.version = nextVersion;
    if (packageLock.packages && packageLock.packages['']) {
      packageLock.packages[''].version = nextVersion;
    }
    write(packageLockPath, JSON.stringify(packageLock, null, 2));
  }

  console.log(`Versión: ${currentVersion} -> ${nextVersion}`);
  console.log(`CHANGELOG: [Unreleased] -> [${nextVersion}] - ${releaseDate}`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
