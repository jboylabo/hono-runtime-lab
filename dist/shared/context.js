import { AsyncLocalStorage } from 'node:async_hooks';
// AsyncLocalStorage.run() で囲んだ async 処理の中なら、
// どの層（ミドルウェア/ユースケース/リポジトリ/ロガー）からでも
// store を取り出せる。引数でバケツリレーしないのがポイント。
export const requestContext = new AsyncLocalStorage();
export function getRequestId() {
    return requestContext.getStore()?.requestId;
}
