import { HD_MAX_PHOTOS, type BatchItem, type BatchValidationResult } from '../types/batch';
import type { PrintMode } from '../types/printer';

export { HD_MAX_PHOTOS };

export const HD_LIMIT_REASON =
  'У режимі HD не можна додати більше 5 фото за раз — термоголовка може перегрітися. Оберіть швидкий режим або розбийте друк на кілька партій.';

export const HD_SWITCH_LIMIT_REASON =
  'У режимі HD не можна друкувати більше 5 фото за раз — термоголовка може перегрітися. Видаліть зайві фото або залиште швидкий режим.';

/**
 * Counts the number of distinct photo items in a batch queue.
 */
export function countBatchPhotoItems(items: Pick<BatchItem, 'kind'>[]): number {
  return items.reduce((count, item) => count + (item.kind === 'photo' ? 1 : 0), 0);
}

/**
 * Counts total physical photo prints (respecting `copies`) for thermal safety checks.
 * Overheating depends on how many dense HD photos are actually printed sequentially.
 */
export function countBatchPhotos(items: Pick<BatchItem, 'kind' | 'copies'>[]): number {
  return items.reduce((sum, item) => {
    if (item.kind !== 'photo') return sum;
    const copies = Number.isFinite(item.copies) ? Math.max(0, Math.floor(item.copies)) : 0;
    return sum + copies;
  }, 0);
}

/**
 * Alias matching copy-aware naming.
 */
export const countBatchPhotoCopies = countBatchPhotos;

/**
 * Validates whether `newItems` can be added to `existingItems` under the given `mode`.
 * - In `'hd'` mode, total photo prints must not exceed `HD_MAX_PHOTOS` (5).
 * - In `'fast'` mode, any number of photos is allowed.
 */
export function canAddToBatch(
  existingItems: Pick<BatchItem, 'kind' | 'copies'>[],
  newItems: Pick<BatchItem, 'kind' | 'copies'>[],
  mode: PrintMode
): BatchValidationResult {
  const hdPhotoCount = countBatchPhotos(existingItems) + countBatchPhotos(newItems);

  if (mode === 'hd' && hdPhotoCount > HD_MAX_PHOTOS) {
    return {
      allowed: false,
      hdPhotoCount,
      limit: HD_MAX_PHOTOS,
      reason: HD_LIMIT_REASON,
    };
  }

  return {
    allowed: true,
    hdPhotoCount,
    limit: HD_MAX_PHOTOS,
  };
}

/**
 * Validates whether an existing batch queue can be switched to `targetMode`.
 * Switching from `'fast'` to `'hd'` is blocked when total photo prints exceed `HD_MAX_PHOTOS`.
 */
export function canSwitchBatchMode(
  items: Pick<BatchItem, 'kind' | 'copies'>[],
  targetMode: PrintMode
): BatchValidationResult {
  const hdPhotoCount = countBatchPhotos(items);

  if (targetMode === 'hd' && hdPhotoCount > HD_MAX_PHOTOS) {
    return {
      allowed: false,
      hdPhotoCount,
      limit: HD_MAX_PHOTOS,
      reason: HD_SWITCH_LIMIT_REASON,
    };
  }

  return {
    allowed: true,
    hdPhotoCount,
    limit: HD_MAX_PHOTOS,
  };
}

/**
 * Checks whether updating a single item's copy count stays safe under the current mode.
 */
export function canUpdateBatchItemCopies(
  items: Pick<BatchItem, 'id' | 'kind' | 'copies'>[],
  itemId: string,
  nextCopies: number,
  mode: PrintMode
): BatchValidationResult {
  const projected = items.map((item) =>
    item.id === itemId ? { kind: item.kind, copies: Math.max(1, Math.floor(nextCopies)) } : item
  );
  const hdPhotoCount = countBatchPhotos(projected);

  if (mode === 'hd' && hdPhotoCount > HD_MAX_PHOTOS) {
    return {
      allowed: false,
      hdPhotoCount,
      limit: HD_MAX_PHOTOS,
      reason: HD_LIMIT_REASON,
    };
  }

  return {
    allowed: true,
    hdPhotoCount,
    limit: HD_MAX_PHOTOS,
  };
}
