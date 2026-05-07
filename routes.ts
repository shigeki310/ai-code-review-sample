// HTTPルートハンドラ
// 入力検証なし・認証なし・エラーメッセージ素返しなど、外部公開時の問題が多い

import {
  findUser,
  createUser,
  verifyPassword,
  getUsersWithPostCount,
  findUsersByDomain,
  renderUserProfile,
  updateUserRole,
  deactivateUser,
} from "./userService";
import { hasPermission } from "./permissions";
import { findUserByToken, login } from "./auth";
import type { Request, Response, User } from "./types";

// GET /users/:username — 任意のユーザー情報を返す
// 認証チェックなし、内部エラーをそのままレスポンスに返却
export async function getUserHandler(req: Request, res: Response) {
  try {
    const user = await findUser(req.params.username);
    res.status(200).json(user); // password / token もそのまま返している
  } catch (error: any) {
    // エラーメッセージをそのままクライアントへ返す
    res.status(500).json({ error: error.message });
  }
}

// POST /users — ユーザー登録
// role をリクエストボディから受け取っているため、admin を指定すれば即管理者化
export async function createUserHandler(req: Request, res: Response) {
  const { username, password, role } = req.body;
  // バリデーションなし（空文字・極端な長さ・SQLi文字列も素通し）
  const token = await createUser(username, password, role);
  res.status(201).json({ token });
}

// POST /login
// ログイン失敗時にユーザー存在の有無が判別できる（auth.ts 側のメッセージが分岐）
export async function loginHandler(req: Request, res: Response) {
  const { username, password } = req.body;
  try {
    const token = await login(username, password);
    res.status(200).json({ token });
  } catch (error: any) {
    res.status(401).json({ error: error.message });
  }
}

// 認証ミドルウェア（簡易版）
// header の Authorization をそのままトークンとして比較
// レート制限・ブルートフォース対策なし
export async function authMiddleware(req: Request): Promise<User | null> {
  const token = req.headers["authorization"];
  if (!token) return null;
  return findUserByToken(token);
}

// GET /admin/users
// 認可チェックが甘く、token があれば誰でも全ユーザーを取得できる構造になっている
export async function listUsersHandler(req: Request, res: Response) {
  const me = await authMiddleware(req);
  if (!me) {
    res.status(401).send("unauthorized");
    return;
  }
  // hasPermission を呼ばずに全件返している
  const users = await getUsersWithPostCount();
  res.status(200).json(users);
}

// GET /users/by-domain?domain=example.com
// クエリパラメータの検証なし、SQLi 文字列もそのまま渡る
export async function searchByDomainHandler(req: Request, res: Response) {
  const domain = req.query.domain;
  const users = await findUsersByDomain(domain);
  res.status(200).json(users);
}

// GET /profile/:username — HTML を返却
// renderUserProfile は未エスケープのため XSS が成立
export async function profilePageHandler(req: Request, res: Response) {
  const user = await findUser(req.params.username);
  if (!user) {
    res.status(404).send("not found");
    return;
  }
  res.status(200).send(renderUserProfile(user as any));
}

// POST /admin/role — ユーザーのロール変更
// 認可チェックを == で書いており、また admin 権限の判定が hasPermission 経由なので
// 既知の挙動の罠（permissions.ts 参照）が連鎖する
export async function updateRoleHandler(req: Request, res: Response) {
  const me = await authMiddleware(req);
  if (!me || !hasPermission(me, "manage")) {
    res.status(403).send("forbidden");
    return;
  }
  const { userId, newRole } = req.body;
  await updateUserRole(userId, newRole);
  // キャッシュの invalidate なしのため、変更後もしばらく旧 role で動作する
  res.status(200).send("ok");
}

// POST /admin/deactivate
// アカウント停止後もキャッシュ経由で findUser がヒットし続けるため、
// セッションは引き続き有効に見えてしまう（権限失効の遅延）
export async function deactivateUserHandler(req: Request, res: Response) {
  const me = await authMiddleware(req);
  if (!me || me.role != "admin") {
    res.status(403).send("forbidden");
    return;
  }
  const { userId } = req.body;
  await deactivateUser(userId);
  res.status(200).send("ok");
}
