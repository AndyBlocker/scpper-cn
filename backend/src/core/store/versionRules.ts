import { Logger } from '../../utils/Logger.js';

export function arraysEqual(a: any[] | undefined | null, b: any[] | undefined | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const UNTITLED = 'Untitled';

/**
 * Wikidot 允许页面没有标题（首页、fragment 页常见），入库时统一存成 'Untitled'。
 * 写入和比较都必须先过这个函数：拿原始空标题去比库里的 'Untitled' 永远不相等，
 * 会让这些页面每轮同步都被判成标题变更，各多出一个内容相同的版本。
 */
export function normalizeTitle(title: string | null | undefined): string {
  return title || UNTITLED;
}

/**
 * Decide whether a new PageVersion should be created.
 * Only content/structure changes should trigger a new version; statistics like rating/voteCount should not.
 */
export function shouldCreateNewVersion(currentVersion: any | null | undefined, newData: any): boolean {
  if (!currentVersion) return true;

  try {
    // 调用方只在页面远端存活时走到这里；当前版本若是删除墓碑，
    // 即使内容完全相同也必须开新的存活版本，否则删除态无法解除
    const revivedFromDeleted = currentVersion.isDeleted === true;
    const titleChanged = newData.title !== undefined && normalizeTitle(currentVersion.title) !== normalizeTitle(newData.title);
    const categoryChanged = (currentVersion.category ?? null) !== (newData.category ?? null) && newData.category !== undefined;
    const tagsChanged = newData.tags !== undefined && !arraysEqual(currentVersion.tags ?? [], newData.tags ?? []);
    // 空源码、空正文入库时存成 null，比较前同样要统一
    const sourceChanged = newData.source !== undefined && (currentVersion.source || null) !== (newData.source || null);
    const textChanged = newData.textContent !== undefined && (currentVersion.textContent || null) !== (newData.textContent || null);

    return Boolean(revivedFromDeleted || titleChanged || categoryChanged || tagsChanged || sourceChanged || textChanged);
  } catch (e) {
    // Be safe: if we cannot determine, do not create a new version by default
    Logger.warn('shouldCreateNewVersion failed to compare; defaulting to no new version');
    return false;
  }
}


