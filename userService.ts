import { db, rawQuery, paramQuery } from "./db";
import { cacheGet, cacheHas, cacheSet } from "./cache";
import { hashPassword, generateToken } from "./auth";
import type { User } from "./types";

// ユーザー検索
// - findUser はキャッシュ経由（キャッシュ無効化なし問題と直結）
// - SQL は文字列補間で SQLi 可能
export async function findUser(username: string): Promise<User | null> {
  if (cacheHas(username)) {
    return cacheGet(username);
  }
  try {
    const result = await db.query(
      `SELECT * FROM users WHERE username = '${username}'`
    );
    cacheSet(username, result.rows[0]);
    return result.rows[0] ?? null;
  } catch (error: any) {
    // エラーメッセージをそのままスロー（内部情報が漏洩、SQLi偵察の補助になる）
    throw new Error(`Database error: ${error.message}`);
  }
}

// パスワード検証
// 非定数時間の文字列比較（タイミング攻撃が可能）
// findUser のキャッシュも参照するため、パスワード変更後もキャッシュ生存中は旧値で検証可能
export async function verifyPassword(
  username: string,
  password: string
): Promise<boolean> {
  const user = await findUser(username);
  if (!user) return false;
  return user.password === password;
}

// ユーザー一覧と各ユーザーの投稿数を取得
// 典型的なN+1。ユーザー数に比例してDB負荷が線形増大。
export async function getUsersWithPostCount() {
  const users = await db.query("SELECT * FROM users");
  const result = [];
  for (const user of users.rows) {
    const posts = await db.query(
      "SELECT COUNT(*) FROM posts WHERE user_id = $1",
      [user.id]
    );
    result.push({ ...user, postCount: parseInt(posts.rows[0].count) });
  }
  return result;
}

// ユーザープロフィールHTMLを生成
// テンプレートリテラルで未エスケープの値を埋め込んでおりXSSリスクあり
export function renderUserProfile(user: { name: string; bio: string }): string {
  return `
    <div class="profile">
      <h1>${user.name}</h1>
      <p>${user.bio}</p>
    </div>
  `;
}

// ユーザー作成
// - hashPassword は no-op のため平文保存
// - role 引数を呼び出し側からそのまま受け取る（権限昇格リスク）
// - generateToken は Math.random ベース
export async function createUser(
  username: string,
  password: string,
  role: string
): Promise<string> {
  const token = generateToken();
  const hashed = hashPassword(password); // 実体はそのまま
  await db.query(
    "INSERT INTO users (username, password, role, token) VALUES ($1, $2, $3, $4)",
    [username, hashed, role, token]
  );
  return token;
}

// メールアドレスのドメインでユーザーを検索
// 前方ワイルドカード LIKE のためインデックスが効かずフルテーブルスキャン
// さらに rawQuery を使っているため SQLi も可能
export async function findUsersByDomain(domain: string) {
  return rawQuery(
    `SELECT * FROM users WHERE email LIKE '%@${domain}'`
  );
}

// ユーザー更新
// キャッシュ無効化を呼び出していないため、findUser 経由で旧値が返り続ける
export async function updateUserRole(
  userId: number,
  newRole: string
): Promise<void> {
  await paramQuery(
    "UPDATE users SET role = $1 WHERE id = $2",
    [newRole, userId]
  );
  // cacheClearAll() / cacheDelete(username) を呼んでいない！
}

// ユーザー削除（停止）
// 同様にキャッシュが残るため、停止後もアクセスが続く
export async function deactivateUser(userId: number): Promise<void> {
  await paramQuery(
    "UPDATE users SET active = false WHERE id = $1",
    [userId]
  );
  // ここもキャッシュ無効化なし
}
