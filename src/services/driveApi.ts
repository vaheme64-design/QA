import type { DriveItem } from '../types/qms';

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export class DriveAuthError extends Error {
  status = 401;
  constructor(message = 'اعتبار دسترسی گوگل درایو منقضی شده است.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function driveFetch<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`خطا در دریافت اطلاعات از گوگل درایو (${res.status}): ${body.slice(0, 140)}`);
  }
  return (await res.json()) as T;
}

export async function listDriveFolderContents(
  accessToken: string,
  folderId: string = 'root',
  searchQuery?: string,
): Promise<{ folders: DriveItem[]; files: DriveItem[] }> {
  const escapedSearch = searchQuery?.trim().replace(/'/g, "\\'");
  const qParts = ['trashed = false'];

  if (escapedSearch) {
    qParts.push(`name contains '${escapedSearch}'`);
  } else {
    qParts.push(`'${folderId}' in parents`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: '100',
    fields:
      'files(id,name,mimeType,webViewLink,modifiedTime,size,parents,driveId)',
    orderBy: 'folder,name',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const data = await driveFetch<{ files?: DriveItem[] }>(
    `${DRIVE_API}?${params.toString()}`,
    accessToken,
  );

  const items = data.files || [];
  return {
    folders: items.filter((item) => item.mimeType === FOLDER_MIME),
    files: items.filter((item) => item.mimeType !== FOLDER_MIME),
  };
}

export async function listAllFolders(
  accessToken: string,
  searchQuery?: string,
): Promise<DriveItem[]> {
  const escaped = searchQuery?.trim().replace(/'/g, "\\'");
  const qParts = [`mimeType = '${FOLDER_MIME}'`, 'trashed = false'];
  if (escaped) {
    qParts.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: '100',
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime,parents,driveId)',
    orderBy: 'modifiedTime desc',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const data = await driveFetch<{ files?: DriveItem[] }>(
    `${DRIVE_API}?${params.toString()}`,
    accessToken,
  );
  return data.files || [];
}

export async function findFolderByName(
  accessToken: string,
  folderName: string,
): Promise<{ exact: DriveItem | null; matches: DriveItem[] }> {
  const cleaned = folderName.trim();
  const escaped = cleaned.replace(/'/g, "\\'");
  const qParts = [`mimeType = '${FOLDER_MIME}'`, 'trashed = false', `name contains '${escaped}'`];

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: '25',
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime,parents,driveId)',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const data = await driveFetch<{ files?: DriveItem[] }>(
    `${DRIVE_API}?${params.toString()}`,
    accessToken,
  );

  const matches = data.files || [];
  const lowerTarget = cleaned.toLowerCase();
  const exact = matches.find((f) => f.name.trim().toLowerCase() === lowerTarget) || null;
  return { exact, matches };
}

export async function getFolderById(
  accessToken: string,
  folderIdOrUrl: string,
): Promise<DriveItem> {
  const raw = folderIdOrUrl.trim();
  const urlMatch = raw.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  const folderId = urlMatch ? urlMatch[1] : raw;

  const params = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink,modifiedTime,parents,driveId',
    supportsAllDrives: 'true',
  });
  return driveFetch<DriveItem>(
    `${DRIVE_API}/${encodeURIComponent(folderId)}?${params.toString()}`,
    accessToken,
  );
}

export async function scanFolderRecursively(
  accessToken: string,
  rootFolderId: string,
  rootFolderName: string,
  options?: {
    maxFiles?: number;
    maxDepth?: number;
    onProgress?: (info: { scannedFolders: number; foundFiles: number; currentFolder: string }) => void;
  },
): Promise<{ files: DriveItem[]; subfolderCount: number }> {
  const maxFiles = options?.maxFiles ?? 150;
  const maxDepth = options?.maxDepth ?? 4;

  const queue: Array<{ id: string; path: string; depth: number }> = [
    { id: rootFolderId, path: rootFolderName, depth: 0 },
  ];
  const visited = new Set<string>([rootFolderId]);
  const allFiles: DriveItem[] = [];
  let subfolderCount = 0;

  while (queue.length > 0 && allFiles.length < maxFiles) {
    const current = queue.shift()!;
    options?.onProgress?.({
      scannedFolders: visited.size,
      foundFiles: allFiles.length,
      currentFolder: current.path,
    });

    const { folders, files } = await listDriveFolderContents(accessToken, current.id);

    for (const file of files) {
      if (allFiles.length >= maxFiles) break;
      allFiles.push({ ...file, parentPath: current.path });
    }

    if (current.depth < maxDepth) {
      for (const folder of folders) {
        if (!visited.has(folder.id)) {
          visited.add(folder.id);
          subfolderCount += 1;
          queue.push({
            id: folder.id,
            path: `${current.path} / ${folder.name}`,
            depth: current.depth + 1,
          });
        }
      }
    }
  }

  return { files: allFiles, subfolderCount };
}

export function formatDriveMimeLabel(mimeType: string, name?: string): string {
  if (mimeType === FOLDER_MIME) return 'پوشه';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Doc';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'application/vnd.google-apps.form') return 'Google Form';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.includes('wordprocessingml')) return 'Word (DOCX)';
  if (mimeType.includes('spreadsheetml') || mimeType.includes('ms-excel')) return 'Excel';
  if (mimeType.startsWith('image/')) return 'تصویر';
  if (mimeType.startsWith('text/')) return 'متن';
  const ext = name?.split('.').pop();
  return ext && ext.length <= 5 ? ext.toUpperCase() : 'فایل';
}

export function formatFileSize(sizeStr?: string): string {
  if (!sizeStr) return '—';
  const bytes = Number(sizeStr);
  if (Number.isNaN(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
