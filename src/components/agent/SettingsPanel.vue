<template>
  <div class="settings-panel">
    <div class="settings-header">
      <div>
        <h4>AI 插件设置</h4>
        <p>配置 Agent 插件参数。</p>
      </div>
      <div class="action-bar">
        <span v-if="schemaInfo" class="schema-info" :title="schemaInfo">
          {{ schemaInfo }}
        </span>
        <el-button :loading="loading" :disabled="submitting" @click="loadSettings">刷新</el-button>
        <el-button
          type="primary"
          :loading="submitting"
          :disabled="loading || fields.length === 0 || !!loadError"
          @click="saveSettings"
        >
          保存设置
        </el-button>
      </div>
    </div>

    <div v-loading="loading" class="settings-content">
      <!-- 失败优先展示错误，避免旧数据看起来像「加载成功」 -->
      <div v-if="loadError" class="load-error" role="alert">
        <p>{{ loadError }}</p>
        <el-button :loading="loading" @click="loadSettings">重试</el-button>
      </div>
      <ConfigSections
        v-else-if="fields.length && sections.length"
        :sections="sections"
        :fields="fields"
        :json-drafts="jsonDrafts"
        :json-errors="jsonErrors"
        @field-change="updateField"
        @json-input="updateJsonDraft"
        @json-blur="parseJsonDraft"
        @field-error="updateFieldError"
      />
      <DictChildren
        v-else-if="fields.length"
        :children="fields"
        :json-drafts="jsonDrafts"
        :json-errors="jsonErrors"
        @field-change="updateField"
        @json-input="updateJsonDraft"
        @json-blur="parseJsonDraft"
        @field-error="updateFieldError"
      />
      <el-empty v-else-if="!loading" description="暂无可配置项" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { EP } from '@/utils/endpoints'
import type { ApiResult } from '@/types/api'
import { inject, onMounted, ref } from 'vue'
import DictChildren from '@/components/plugin/DictChildren.vue'
import ConfigSections from '@/components/plugin/ConfigSections.vue'
import type {
  PluginConfigField,
  PluginConfigSchema,
  PluginConfigSection,
} from '@/types/plugin-config'
import { getRequest, postRequest } from '@/utils/api'
import { message } from '@/utils/message'

type SettingsResponse = ApiResult<PluginConfigSchema>

const prefix = inject<string>('prefix', '/atri/api')
const fields = ref<PluginConfigField[]>([])
const sections = ref<PluginConfigSection[]>([])
const jsonDrafts = ref<Record<string, string>>({})
const jsonErrors = ref<Record<string, string>>({})
const loading = ref(false)
const submitting = ref(false)
const schemaInfo = ref('')
const loadError = ref('')

onMounted(() => {
  void loadSettings()
})

async function loadSettings() {
  loading.value = true
  loadError.value = ''
  try {
    const resp = await getRequest(`${prefix}${EP.agentGetSettings}`)
    const payload = resp.data as SettingsResponse
    if (!payload.suc || !payload.data) {
      throw new Error(payload.info || '获取配置失败')
    }
    if (!Array.isArray(payload.data.fields)) {
      throw new TypeError('Agent 配置响应缺少 fields schema')
    }

    fields.value = payload.data.fields
    sections.value = payload.data.sections ?? []
    // 配置版本来自 get_settings 的 schemaVersion，用来核对「保存后是否按新 schema 生效」
    schemaInfo.value = `配置 v${payload.data.schemaVersion || '?'} · ${payload.data.service || ''}`.trim()
    jsonDrafts.value = {}
    jsonErrors.value = {}
    initializeJsonDrafts(fields.value)
  } catch (error) {
    console.error('获取 Agent 配置失败:', error)
    loadError.value = error instanceof Error ? `获取配置失败：${error.message}` : '获取配置失败'
    message.error(loadError.value)
  } finally {
    loading.value = false
  }
}

function initializeJsonDrafts(configFields: PluginConfigField[], parentPath = '') {
  for (const field of configFields) {
    const path = parentPath ? `${parentPath}.${field.key}` : field.key
    if (field.type === 'json' || field.type === 'object-list') {
      jsonDrafts.value[path] = JSON.stringify(field.value, null, 2) ?? ''
    }
    if (field.children) initializeJsonDrafts(field.children, path)
    if (field.type === 'category-collection' && field.itemField?.children) {
      // 分类卡片的子字段路径是 `<字段>.<分类键>.<子字段>`。草稿必须按每个
      // 实际存在的分类键分别初始化，否则分类内的 JSON 字段提交时找不到草稿，
      // 会被 parseJsonDraft 直接跳过、静默漏存。
      const items = field.value
      const keys =
        items && typeof items === 'object' && !Array.isArray(items)
          ? Object.keys(items)
          : []
      for (const key of keys) {
        initializeJsonDrafts(field.itemField.children, `${path}.${key}`)
      }
    }
  }
}

function updateField(field: PluginConfigField, value: unknown) {
  field.value = value as PluginConfigField['value']
}

function updateJsonDraft(path: string, value: string) {
  jsonDrafts.value[path] = value
  delete jsonErrors.value[path]
}

function updateFieldError(path: string, error: string | undefined) {
  if (error) {
    jsonErrors.value[path] = error
  } else {
    delete jsonErrors.value[path]
  }
}

/**
 * 按点号路径找字段。分类集合的子字段路径是 `<字段>.<分类键>.<子字段>`，
 * 比普通 group 多一层「分类键」，所以这里要记住上一步是不是分类集合，
 * 跳过分类型的那一段路径；用栈保存状态以支持分类里再嵌套分类。
 */
function findField(
  path: string,
  root: PluginConfigField[],
): PluginConfigField | undefined {
  const keys = path.split('.')
  let currentFields = root
  let field: PluginConfigField | undefined
  const skipKey: boolean[] = []
  for (const key of keys) {
    if (skipKey.pop()) {
      // 这一段是分类键：分类键本身不是字段，直接切到 item 子字段继续
      currentFields = field?.itemField?.children || []
      continue
    }
    field = currentFields.find((item) => item.key === key)
    if (!field) return undefined
    if (field.type === 'category-collection') {
      skipKey.push(true)
      continue
    }
    currentFields = field.children || []
  }
  return field
}

function parseJsonDraft(path: string): boolean {
  const field = findField(path, fields.value)
  if (!field) return false
  try {
    const value: unknown = JSON.parse(jsonDrafts.value[path] ?? '')
    if (field.type === 'object-list' && !Array.isArray(value)) {
      throw new TypeError('此项必须是 JSON 数组')
    }
    if (
      field.type === 'json' &&
      (value === null || typeof value !== 'object' || Array.isArray(value))
    ) {
      throw new TypeError('此项必须是 JSON 对象')
    }
    field.value = value as PluginConfigField['value']
    delete jsonErrors.value[path]
    return true
  } catch (error) {
    jsonErrors.value[path] = error instanceof Error ? error.message : 'JSON 格式无效'
    return false
  }
}

function collectValues(configFields: PluginConfigField[]): Record<string, unknown> {
  return Object.fromEntries(
    configFields
      .filter((field) => field.editable)
      .map((field) => [
        field.key,
        field.type === 'group'
          ? collectValues(field.children || [])
          : field.value,
      ]),
  )
}

function validateRequired(
  configFields: PluginConfigField[],
  parentEditable = true,
): string | undefined {
  for (const field of configFields) {
    const editable = parentEditable && field.editable
    if (!editable) continue
    if (field.type === 'group') {
      const nestedError = validateRequired(field.children || [], editable)
      if (nestedError) return nestedError
    } else if (
      field.required &&
      (field.value === null ||
        field.value === undefined ||
        (typeof field.value === 'string' && !field.value.trim()))
    ) {
      return `“${field.label}”为必填项`
    }
  }
  return undefined
}

async function saveSettings() {
  for (const path of Object.keys(jsonDrafts.value)) {
    if (!parseJsonDraft(path)) {
      message.error(`请修正 JSON 配置：${path}`)
      return
    }
  }
  const jsonError = Object.values(jsonErrors.value)[0]
  if (jsonError) {
    message.warning(jsonError)
    return
  }
  const validationError = validateRequired(fields.value)
  if (validationError) {
    message.warning(validationError)
    return
  }

  submitting.value = true
  try {
    const resp = await postRequest(`${prefix}${EP.agentSetSettings}`, collectValues(fields.value))
    const payload = resp.data as SettingsResponse
    if (payload.suc) {
      if (payload.warning) {
        message.warning(payload.warning)
      } else {
        message.success(payload.info || '设置成功')
      }
    } else {
      message.error(payload.info || '设置失败')
    }
  } catch (error) {
    console.error('保存 Agent 配置失败:', error)
    message.error(error instanceof Error ? `保存失败：${error.message}` : '保存失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.settings-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.settings-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.settings-header h4 {
  margin: 0 0 4px;
  font-size: 18px;
}

.settings-header p {
  margin: 0;
  color: var(--text-color-secondary);
}

.action-bar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.schema-info {
  font-size: 12px;
  color: var(--text-color-secondary);
  padding: 2px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  white-space: nowrap;
}

.settings-content {
  min-height: 0;
}

.load-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px 16px;
  color: var(--el-color-danger);
  text-align: center;
}
</style>
