import { Pool } from "pg";

// データベース接続プール
// max・idleTimeout・statement_timeout はすべて未指定（デフォルトのまま）
export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// プール全体のエラーハンドラなし
// → アイドル接続の例外でプロセスが落ちる可能性
// db.on("error", ...); ← 設定なし

// プロセス終了時の clean shutdown なし
// process.on("SIGTERM", () => db.end()); ← 設定なし

// 簡易クエリヘルパー
// 内部でも文字列補間を多用しており、呼び出し側がパラメータ化を怠るとSQLi可能
export async function rawQuery(sql: string) {
  try {
    const result = await db.query(sql);
    return result.rows;
  } catch (error: any) {
    // エラー詳細をそのまま投げ返す（SQLi偵察を容易にする）
    throw new Error(`DB query failed: ${error.message}`);
  }
}

// パラメータ化クエリヘルパー（こちらは安全）
export async function paramQuery<T = any>(
  sql: string,
  params: any[]
): Promise<T[]> {
  const result = await db.query(sql, params);
  return result.rows;
}

// トランザクションヘルパー
// rollback 失敗時のハンドリングが甘い
export async function withTransaction<T>(
  fn: (client: any) => Promise<T>
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK"); // この行が失敗するとプロセスが詰む
    throw error;
  } finally {
    client.release();
  }
}
