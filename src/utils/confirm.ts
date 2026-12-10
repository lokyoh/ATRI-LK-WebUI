import { h } from 'vue'
import { ElMessageBox } from 'element-plus'

interface ConfirmActionOptions {
  title: string
  target: string
  impact: string
  confirmText?: string
}

export const confirmDestructiveAction = async ({
  title,
  target,
  impact,
  confirmText = '确认执行',
}: ConfirmActionOptions): Promise<boolean> => {
  try {
    await ElMessageBox.confirm(
      // 文本节点会自动转义，不用 HTML 拼接
      h('div', { style: 'line-height: 1.7' }, [
        h('div', `操作对象：${target}`),
        h('div', `影响：${impact}`),
      ]),
      title,
      {
        confirmButtonText: confirmText,
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
    return true
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') console.error('confirm error', error)
    return false
  }
}
