import { lstat, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import {
  DEPARTMENT_IDS,
  isDepartmentId,
  isIcmDocumentType,
  type DepartmentId,
  type FounderProfileBundle,
  type IcmDepartmentInfo,
  type IcmDocumentType,
} from '@jarvis/shared';
import { IcmNotFoundError, IcmPathError } from './icm.errors.js';

const DOCUMENT_FILE: Record<IcmDocumentType, string> = {
  agents: 'AGENTS.md',
  abstract: '.abstract.md',
  overview: '.overview.md',
  guardrails: 'GUARDRAILS.md',
};

const FOUNDER_FILES = {
  styleAndValues: 'STYLE_AND_VALUES.md',
  learnedPreferences: 'LEARNED_PREFERENCES.md',
  weeklyPulse: 'WEEKLY_PULSE.md',
} as const;

export class IcmService {
  constructor(private readonly workspacesDir: string) {}

  async listDepartments(): Promise<IcmDepartmentInfo[]> {
    const root = await this.workspaceRoot();
    const found: IcmDepartmentInfo[] = [];
    for (const id of DEPARTMENT_IDS) {
      const dir = resolve(root, id);
      if (escapes(root, dir)) {
        throw new IcmPathError();
      }
      try {
        const info = await lstat(dir);
        if (info.isDirectory()) {
          found.push({ id, path: id });
        }
      } catch (error: unknown) {
        if (!hasCode(error, 'ENOENT')) {
          throw error;
        }
      }
    }
    return found;
  }

  async readDocument(department: string, docType: IcmDocumentType): Promise<string> {
    if (!isIcmDocumentType(docType)) {
      throw new IcmPathError('Unknown document type.');
    }
    const id = this.parseDepartment(department);
    const fileName = DOCUMENT_FILE[docType];
    if (fileName === undefined) {
      throw new IcmPathError('Unknown document type.');
    }
    return this.readLabeled(id, fileName);
  }

  async readFounderProfile(): Promise<FounderProfileBundle> {
    return {
      styleAndValues: await this.readLabeled(
        'jarvis',
        'founder_profile',
        FOUNDER_FILES.styleAndValues,
      ),
      learnedPreferences: await this.readLabeled(
        'jarvis',
        'founder_profile',
        FOUNDER_FILES.learnedPreferences,
      ),
      weeklyPulse: await this.readLabeled('jarvis', 'founder_profile', FOUNDER_FILES.weeklyPulse),
    };
  }

  private async readLabeled(...parts: readonly string[]): Promise<string> {
    return readText(await this.resolveInside(...parts), parts.join('/'));
  }

  private parseDepartment(department: string): DepartmentId {
    assertSafeSegment(department);
    if (!isDepartmentId(department)) {
      throw new IcmNotFoundError(`Unknown department: ${department}`);
    }
    return department;
  }

  private async workspaceRoot(): Promise<string> {
    try {
      return await realpath(this.workspacesDir);
    } catch (error: unknown) {
      if (hasCode(error, 'ENOENT')) {
        throw new IcmNotFoundError('WORKSPACES_DIR does not exist.');
      }
      throw error;
    }
  }

  private async resolveInside(...parts: readonly string[]): Promise<string> {
    for (const part of parts) {
      assertSafeSegment(part);
    }
    const root = await this.workspaceRoot();
    const lexical = resolve(root, ...parts);
    if (relative(root, lexical) === '' || escapes(root, lexical)) {
      throw new IcmPathError();
    }
    try {
      const real = await realpath(lexical);
      if (relative(root, real) === '' || escapes(root, real)) {
        throw new IcmPathError();
      }
      return real;
    } catch (error: unknown) {
      if (error instanceof IcmPathError) {
        throw error;
      }
      if (hasCode(error, 'ENOENT') || hasCode(error, 'EISDIR')) {
        throw new IcmNotFoundError(`ICM file not found: ${parts.join('/')}`);
      }
      throw error;
    }
  }
}

function assertSafeSegment(segment: string): void {
  if (
    segment.length === 0 ||
    segment === '.' ||
    segment === '..' ||
    segment.includes('/') ||
    segment.includes('\\') ||
    segment.includes('\0')
  ) {
    throw new IcmPathError();
  }
}

function escapes(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '..' || rel.startsWith(`..${sep}`) || rel.startsWith('../') || isAbsolute(rel);
}

async function readText(filePath: string, label: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error: unknown) {
    if (hasCode(error, 'ENOENT') || hasCode(error, 'EISDIR')) {
      throw new IcmNotFoundError(`ICM file not found: ${label}`);
    }
    throw error;
  }
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
