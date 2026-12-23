import { describe, expect, it } from 'vitest';
import {
  HD_MAX_PHOTOS,
  canAddToBatch,
  canSwitchBatchMode,
  canUpdateBatchItemCopies,
  countBatchPhotoItems,
  countBatchPhotos,
} from '../batch/batchRules';
import type { BatchItem } from '../types/batch';

function makeItem(kind: BatchItem['kind'], copies = 1, id = 'item-1'): Pick<BatchItem, 'id' | 'kind' | 'copies'> {
  return { id, kind, copies };
}

function makePhotos(count: number, copies = 1): Pick<BatchItem, 'id' | 'kind' | 'copies'>[] {
  return Array.from({ length: count }, (_, idx) => makeItem('photo', copies, `photo-${idx + 1}`));
}

describe('batchRules', () => {
  it('exposes HD_MAX_PHOTOS = 5', () => {
    expect(HD_MAX_PHOTOS).toBe(5);
  });

  it('allows up to 5 photos in HD mode', () => {
    const existing = makePhotos(4);
    const result = canAddToBatch(existing, [makeItem('photo', 1, 'photo-5')], 'hd');
    expect(result.allowed).toBe(true);
    expect(result.hdPhotoCount).toBe(5);
    expect(result.limit).toBe(5);
    expect(result.reason).toBeUndefined();
  });

  it('blocks adding a 6th photo in HD mode with Ukrainian overheat message', () => {
    const existing = makePhotos(5);
    const result = canAddToBatch(existing, [makeItem('photo', 1, 'photo-6')], 'hd');
    expect(result.allowed).toBe(false);
    expect(result.hdPhotoCount).toBe(6);
    expect(result.limit).toBe(5);
    expect(result.reason).toMatch(/HD/);
    expect(result.reason).toMatch(/5/);
    expect(result.reason).toMatch(/перегріт/i);
  });

  it('allows 6+ photos in fast mode without limit', () => {
    const existing = makePhotos(5);
    const result = canAddToBatch(existing, makePhotos(4), 'fast');
    expect(result.allowed).toBe(true);
    expect(result.hdPhotoCount).toBe(9);
  });

  it('blocks when copies push HD photo print count above 5', () => {
    const existing = makePhotos(2, 2); // 4 prints
    const blocked = canAddToBatch(existing, [makeItem('photo', 2, 'photo-3')], 'hd'); // +2 = 6
    expect(blocked.allowed).toBe(false);
    expect(blocked.hdPhotoCount).toBe(6);

    const allowed = canAddToBatch(existing, [makeItem('photo', 1, 'photo-3')], 'hd'); // +1 = 5
    expect(allowed.allowed).toBe(true);
    expect(allowed.hdPhotoCount).toBe(5);

    expect(countBatchPhotoItems(existing)).toBe(2);
    expect(countBatchPhotos(existing)).toBe(4);
  });

  it('blocks increasing copies on an existing photo past 5 in HD mode', () => {
    const items = [makeItem('photo', 3, 'p1'), makeItem('photo', 2, 'p2')];
    const blocked = canUpdateBatchItemCopies(items, 'p2', 3, 'hd');
    expect(blocked.allowed).toBe(false);
    expect(blocked.hdPhotoCount).toBe(6);

    const allowedFast = canUpdateBatchItemCopies(items, 'p2', 5, 'fast');
    expect(allowedFast.allowed).toBe(true);
    expect(allowedFast.hdPhotoCount).toBe(8);
  });

  it('does not count non-photo items (todo, sticker, studio) toward the 5-photo HD limit', () => {
    const existing = [
      ...makePhotos(5),
      makeItem('todo', 2, 't1'),
      makeItem('sticker', 4, 's1'),
      makeItem('studio', 3, 'c1'),
    ];
    const addNonPhotos = canAddToBatch(
      existing,
      [makeItem('todo', 1, 't2'), makeItem('sticker', 2, 's2'), makeItem('studio', 1, 'c2')],
      'hd'
    );
    expect(addNonPhotos.allowed).toBe(true);
    expect(addNonPhotos.hdPhotoCount).toBe(5);
  });

  it('blocks switching from fast to HD when queue has 6+ photos', () => {
    const sixPhotos = makePhotos(6);
    const result = canSwitchBatchMode(sixPhotos, 'hd');
    expect(result.allowed).toBe(false);
    expect(result.hdPhotoCount).toBe(6);
    expect(result.reason).toMatch(/перегріт/i);
  });

  it('allows switching from fast to HD when queue has 5 photos', () => {
    const fivePhotos = makePhotos(5);
    const result = canSwitchBatchMode(fivePhotos, 'hd');
    expect(result.allowed).toBe(true);
    expect(result.hdPhotoCount).toBe(5);
  });

  it('allows switching back to fast regardless of photo count', () => {
    const manyPhotos = makePhotos(12);
    const result = canSwitchBatchMode(manyPhotos, 'fast');
    expect(result.allowed).toBe(true);
    expect(result.hdPhotoCount).toBe(12);
  });

  it('unblocks HD mode after removing photos down to 5', () => {
    const sixPhotos = makePhotos(6);
    expect(canSwitchBatchMode(sixPhotos, 'hd').allowed).toBe(false);

    const trimmed = sixPhotos.slice(0, 5);
    expect(canSwitchBatchMode(trimmed, 'hd').allowed).toBe(true);
    expect(canAddToBatch(trimmed, [makeItem('sticker', 2, 's1')], 'hd').allowed).toBe(true);
    expect(canAddToBatch(trimmed, [makeItem('photo', 1, 'p7')], 'hd').allowed).toBe(false);
  });
});
