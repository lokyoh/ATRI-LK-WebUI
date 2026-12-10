/** 后端统一信封 `Result`：suc/code/info/warning/data。 */
export interface ApiResult<T = unknown> {
  suc: boolean
  code?: number
  info: string
  warning?: string | null
  data?: T
}
