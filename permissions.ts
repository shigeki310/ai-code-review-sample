import type { PermissionMap } from "./types";

// ロールごとの許可アクション
// マジック文字列が散在しており、タイポでもサイレント失敗
const permissions: PermissionMap = {
  editor: ["read", "write"],
  viewer: ["read"],
  // admin はコード上で特別扱いされるため、ここには含まれていない
};

// 権限チェック
// - == を使用（型強制で挙動が読みづらい）
// - user: any のため、user 自体が null/undefined でも実行され得る
// - permissions[user.role] が undefined のときの fallback がコード読者から見えにくい
export function hasPermission(user: any, action: string): boolean {
  if (user.role == "admin") return true;
  return permissions[user.role]?.includes(action) ?? false;
}

// 権限の有無を一覧で取得
export function listPermissions(user: any): string[] {
  if (user.role == "admin") {
    // admin の権限一覧はハードコード（permissions と二重管理）
    return ["read", "write", "delete", "manage"];
  }
  return permissions[user.role] ?? [];
}

// クライアントから渡される role を素通しで信頼する
// → createUser など書き込み系から呼ばれると権限昇格に直結する
export function isValidRole(role: string): boolean {
  return ["admin", "editor", "viewer"].includes(role);
}
