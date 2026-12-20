import { AsyncLocalStorage } from 'node:async_hooks'

// リクエスト単位で保持したい値。増やすなら userId などをここに足す。
export type RequestContext = {
  requestId: string
}

// AsyncLocalStorage.run() で囲んだ async 処理の中なら、
// どの層（ミドルウェア/ユースケース/リポジトリ/ロガー）からでも
// store を取り出せる。引数でバケツリレーしないのがポイント。
export const requestContext = new AsyncLocalStorage<RequestContext>()

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId
}
