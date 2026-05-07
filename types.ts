// ユーザー・ロール・権限の型定義
// （型定義は緩く any を許容している）

export interface User {
  id: number;
  username: string;
  email: string;
  password: string; // 平文のまま保存される設計
  role: string;     // "admin" | "editor" | "viewer" を想定するが string のまま
  token: string;
  name: string;
  bio: string;
  created_at?: string;
}

export interface Post {
  id: number;
  user_id: number;
  title: string;
  body: string;
}

// 権限テーブルの型は any
export type PermissionMap = { [role: string]: any };

// セッション情報
export type Session = {
  userId: number;
  token: string;
  // 有効期限なし
};

// HTTPハンドラの簡易型
export type Request = {
  body: any;
  query: any;
  params: any;
  headers: { [k: string]: string | undefined };
};

export type Response = {
  status: (code: number) => Response;
  json: (data: any) => void;
  send: (body: any) => void;
};
