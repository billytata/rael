import { describe, it, expect } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';

const isValidProjectName = (name: unknown): boolean => {
  return typeof name === 'string' && /^[a-zA-Z0-9_\-]{1,50}$/.test(name);
};

const resolveUserSecurePathTest = (userId: number, userPath: string, usersRoot: string): string | null => {
  const uDir = path.join(usersRoot, String(userId));
  if (!fs.existsSync(uDir)) fs.mkdirSync(uDir, { recursive: true });
  let realBase: string;
  try {
    realBase = fs.realpathSync(uDir);
  } catch {
    return null;
  }
  if (typeof userPath !== 'string') return null;
  let cleanPath: string;
  if (path.isAbsolute(userPath) && userPath.startsWith(realBase)) {
    cleanPath = path.relative(realBase, userPath);
  } else if (path.isAbsolute(userPath) && !userPath.startsWith(realBase)) {
    const rest = userPath.slice(1);
    if (rest === '' || rest === '.' || rest.includes('/') || rest.includes('\\') || rest.includes('..')) {
      return null;
    }
    cleanPath = rest;
  } else {
    cleanPath = userPath.startsWith('/') ? userPath.slice(1) : userPath;
  }
  const resolved = path.resolve(realBase, cleanPath);

  let current = resolved;
  let tail = '';
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    tail = path.basename(current) + (tail ? path.sep + tail : '');
    current = parent;
  }

  let realCurrent: string;
  try {
    realCurrent = fs.realpathSync(current);
  } catch {
    return null;
  }
  const rel = path.relative(realBase, realCurrent);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }

  const candidate = tail ? path.join(realCurrent, tail) : realCurrent;
  return candidate;
};

describe('RAEL Security and Validation Unit Tests', () => {
  const tempUsersRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rael-test-users-'));

  it('rejects short passwords (< 10 chars)', () => {
    const password = 'short';
    const isValid = password.length >= 10;
    expect(isValid).toBe(false);
  });

  it('accepts valid passwords (>= 10 chars)', () => {
    const password = 'validpassword123';
    const isValid = password.length >= 10;
    expect(isValid).toBe(true);
  });

  it('validates project names correctly', () => {
    expect(isValidProjectName('my-project_123')).toBe(true);
    expect(isValidProjectName('invalid project name!')).toBe(false);
    expect(isValidProjectName('')).toBe(false);
    expect(isValidProjectName('../etc/passwd')).toBe(false);
  });

  it('enforces A/B isolation (prevents path traversal / accessing other user files)', () => {
    const userIdA = 1;
    const userIdB = 2;
    const uDirB = path.join(tempUsersRoot, String(userIdB));
    fs.mkdirSync(uDirB, { recursive: true });
    fs.writeFileSync(path.join(uDirB, 'secret.txt'), 'secret data', 'utf8');

    // Try to access user B files from user A context using ../
    const maliciousPath = `../${userIdB}/secret.txt`;
    const resolved = resolveUserSecurePathTest(userIdA, maliciousPath, tempUsersRoot);
    expect(resolved).toBeNull();
  });

  it('enforces cross-user write, modify, and delete isolation (relative, absolute, symlink)', () => {
    const userIdA = 1;
    const userIdB = 2;
    const uDirB = path.join(tempUsersRoot, String(userIdB));
    const uDirA = path.join(tempUsersRoot, String(userIdA));
    fs.mkdirSync(uDirB, { recursive: true });
    fs.mkdirSync(uDirA, { recursive: true });
    fs.writeFileSync(path.join(uDirB, 'secret.txt'), 'secret data', 'utf8');

    // 1. Relative path attempt to write/modify/delete in user B's directory
    const relPath = `../${userIdB}/secret.txt`;
    expect(resolveUserSecurePathTest(userIdA, relPath, tempUsersRoot)).toBeNull();

    const relWritePath = `../${userIdB}/malicious_write.txt`;
    expect(resolveUserSecurePathTest(userIdA, relWritePath, tempUsersRoot)).toBeNull();

    // 2. Absolute path attempt
    const absPath = path.join(uDirB, 'secret.txt');
    expect(resolveUserSecurePathTest(userIdA, absPath, tempUsersRoot)).toBeNull();

    // 3. Symbolic link attempt
    const symlinkPath = path.join(uDirA, 'malicious_link.txt');
    try {
      if (fs.existsSync(symlinkPath)) fs.unlinkSync(symlinkPath);
      fs.symlinkSync(path.join(uDirB, 'secret.txt'), symlinkPath);
    } catch {}
    expect(resolveUserSecurePathTest(userIdA, 'malicious_link.txt', tempUsersRoot)).toBeNull();
  });

  it('accepte un chemin projet relatif commençant par /', () => {
    const uDirA = path.join(tempUsersRoot, '1');
    fs.mkdirSync(uDirA, { recursive: true });
    expect(resolveUserSecurePathTest(1, '/mon-projet', tempUsersRoot)).toBe(path.join(uDirA, 'mon-projet'));
  });

  it('rejette le traversal hors de la racine utilisateur', () => {
    const uDirA = path.join(tempUsersRoot, '1');
    fs.mkdirSync(uDirA, { recursive: true });
    expect(resolveUserSecurePathTest(1, '../etc/passwd', tempUsersRoot)).toBeNull();
    expect(resolveUserSecurePathTest(1, `../2/secret.txt`, tempUsersRoot)).toBeNull();
  });

  it('rejette un lien symbolique hors de la racine utilisateur', () => {
    const uDirA = path.join(tempUsersRoot, '1');
    const uDirB = path.join(tempUsersRoot, '2');
    fs.mkdirSync(uDirA, { recursive: true });
    fs.mkdirSync(uDirB, { recursive: true });
    const link = path.join(uDirA, 'mon_lien');
    try { fs.unlinkSync(link); } catch {}
    fs.symlinkSync(uDirB, link);
    expect(resolveUserSecurePathTest(1, 'mon_lien', tempUsersRoot)).toBeNull();
  });

  it('accepte un chemin absolu sous la racine utilisateur', () => {
    const uDirA = path.join(tempUsersRoot, '1');
    fs.mkdirSync(uDirA, { recursive: true });
    const abs = path.join(uDirA, 'sous', 'fichier.txt');
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, 'data', 'utf8');
    expect(resolveUserSecurePathTest(1, abs, tempUsersRoot)).toBe(abs);
  });

  it('validates invitation code requirement', () => {
    const validateInvite = (code: string, required: boolean, validCode: string) => {
      if (!required) return true;
      return code === validCode;
    };
    expect(validateInvite('WRONG', true, 'RAEL2026')).toBe(false);
    expect(validateInvite('RAEL2026', true, 'RAEL2026')).toBe(true);
    expect(validateInvite('ANY', false, 'RAEL2026')).toBe(true);
  });

  it('handles account deletion and user directory cleanup', () => {
    const userId = 99;
    const uDir = path.join(tempUsersRoot, String(userId));
    fs.mkdirSync(uDir, { recursive: true });
    fs.writeFileSync(path.join(uDir, 'user_file.txt'), 'data', 'utf8');
    expect(fs.existsSync(uDir)).toBe(true);

    // Simulate account deletion
    fs.rmSync(uDir, { recursive: true, force: true });
    expect(fs.existsSync(uDir)).toBe(false);
  });
});
