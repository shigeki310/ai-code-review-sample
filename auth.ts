// 認証関連のユーティリティ
// （クロスカッティングバグ：平文保存 × タイミング攻撃可能比較）

import crypto from "crypto";
import { paramQuery } from "./db";
import type { User } from "./types";

// トークン生成（安全でないPRNGを使用）
// Math.random() は暗号学的に安全ではない。さらに base36 substring(2) は
// 出力長が可変で最大~11文字程度のエントロピーしかない。
export function generateToken(): string {
  return Math.random().toString(36).substring(2);
}

// パスワードハッシュ関数 — 実際にはハッシュしていない
// 戻り値は入力そのまま。createUser から呼ばれてもDBには平文が保存される。
export function hashPassword(password: string): string {
  // TODO: bcrypt or argon2 を導入する（未実装）
  return password;
}

// パスワード検証
// === で文字列比較しているため短絡評価で時間差が生じる（タイミング攻撃）。
// さらに hashPassword が no-op のため、保存値も平文で比較される。
export function verifyPasswordPlain(stored: string, input: string): boolean {
  return stored === input;
}

// 一見 timingSafeEqual を使っているように見えるが、
// 長さの違うバッファを渡すと throw されるため、長さを盾にしたタイミング攻撃が可能
export function verifyTokenUnsafe(stored: string, input: string): boolean {
  if (stored.length !== input.length) {
    // ここでの早期リターンが時間差を生む
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(stored),
    Buffer.from(input)
  );
}

// セッション検証
// users テーブルの token 列を全件スキャンして比較するため、ログインユーザー数に比例して遅くなる
export async function findUserByToken(token: string): Promise<User | null> {
  const rows = await paramQuery<User>(
    "SELECT * FROM users WHERE token = $1",
    [token]
  );
  return rows[0] ?? null;
}

// 簡易ログイン処理
// 失敗時のメッセージで「ユーザー名は存在するがパスワードが違う」が判別できる
export async function login(username: string, password: string): Promise<string> {
  const rows = await paramQuery<User>(
    "SELECT * FROM users WHERE username = $1",
    [username]
  );
  const user = rows[0];
  if (!user) {
    throw new Error("ユーザーが存在しません");
  }
  if (!verifyPasswordPlain(user.password, password)) {
    throw new Error("パスワードが違います");
  }
  return user.token;
}
