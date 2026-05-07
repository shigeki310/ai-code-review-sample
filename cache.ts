// インメモリキャッシュ（クロスカッティングバグの中心）
// - TTL（有効期限）なし
// - サイズ上限なし
// - 無効化（invalidate）APIなし
// - undefined（負ヒット）も cache.has() で誤判定する余地

const userCache = new Map<string, any>();

export function cacheGet(key: string): any | undefined {
  return userCache.get(key);
}

export function cacheHas(key: string): boolean {
  return userCache.has(key);
}

export function cacheSet(key: string, value: any): void {
  // 大きさチェックなし
  // null/undefined もそのまま保存（負キャッシュとして機能しない）
  userCache.set(key, value);
}

// 無効化APIは「全削除」しか提供されていない
// → 個別ユーザー更新時にキー単位で無効化できない
// → アカウント停止後もキャッシュが残り続ける（権限失効の遅延）
export function cacheClearAll(): void {
  userCache.clear();
}

// デバッグ用にサイズを返すが、これに基づくeviction機構はない
export function cacheSize(): number {
  return userCache.size;
}

// 雑な eviction（先頭N件削除）— 本番運用には到底耐えない
export function cacheEvictOldest(n: number): void {
  let deleted = 0;
  for (const key of userCache.keys()) {
    if (deleted >= n) break;
    userCache.delete(key);
    deleted++;
  }
}
