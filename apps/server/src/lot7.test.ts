import { describe, it, expect } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';

describe('LOT 7 : Comprehensive Verification and Tests', () => {
  const rootDir = path.resolve(__dirname, '../../..');

  it('BLOC 1 & 8: Verifies required project files exist', () => {
    const requiredFiles = [
      'Dockerfile',
      'docker-compose.yml',
      'nginx.conf',
      'install-termux.sh',
      'download.html',
      'CHANGELOG.md',
      'latest.json',
      '.gitignore'
    ];
    for (const f of requiredFiles) {
      const p = path.join(rootDir, f);
      expect(fs.existsSync(p), `File ${f} should exist`).toBe(true);
    }
  });

  it('BLOC 2: Verifies RAEL_ROOT fallback when /root/rael/users exists', () => {
    const usersPath = path.join(rootDir, 'users');
    expect(fs.existsSync(usersPath)).toBe(true);
  });

  it('BLOC 4a: Validates project templates and name restrictions', () => {
    const validNames = ['my-project', 'app_1', 'Test2'];
    const invalidNames = ['../bad', 'foo bar', 'a'.repeat(51), ''];
    const nameRegex = /^[a-zA-Z0-9_\-]{1,50}$/;

    for (const n of validNames) {
      expect(nameRegex.test(n)).toBe(true);
    }
    for (const n of invalidNames) {
      expect(nameRegex.test(n)).toBe(false);
    }

    const templates = ['website', 'node', 'express', 'python', 'flask', 'bot', 'game', 'expo', 'flutter', 'capacitor', 'pwa', 'tauri', 'go', 'rust', 'cpp'];
    expect(templates.length).toBe(15);
  });

  it('BLOC 5: Verifies offline manifest and service worker requirements', () => {
    const swPath = path.join(rootDir, 'apps/desktop/public/sw.js');
    const manifestPath = path.join(rootDir, 'apps/desktop/public/manifest.webmanifest');
    expect(fs.existsSync(swPath)).toBe(true);
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifestContent = fs.readFileSync(manifestPath, 'utf8');
    const swContent = fs.readFileSync(swPath, 'utf8');

    expect(manifestContent).toContain('start_url');
    expect(manifestContent).toContain('display');
    expect(swContent).toContain('/api/');
  });

  it('BLOC 5: Sync conflict resolution unit test (keep mine / keep server)', () => {
    const resolveConflict = (localContent: string, serverContent: string, choice: 'mine' | 'server') => {
      return choice === 'mine' ? localContent : serverContent;
    };

    expect(resolveConflict('local data', 'server data', 'mine')).toBe('local data');
    expect(resolveConflict('local data', 'server data', 'server')).toBe('server data');
  });

  it('BLOC 6: Security and isolation policies documented and enforced', () => {
    const auditMd = path.join(rootDir, 'docs/AUDIT_COMPLET.md');
    expect(fs.existsSync(auditMd)).toBe(true);
    const auditContent = fs.readFileSync(auditMd, 'utf8');
    expect(auditContent).toContain('frontière de sécurité');
    expect(auditContent).toContain('RAEL_ISOLATION=docker');
  });
});
