<template>
  <div class="models-panel">
    <div class="panel-header">
      <div>
        <h4>模型管理</h4>
        <p>管理 LLM Provider 与其对应的模型配置。</p>
      </div>
      <div class="action-bar">
        <el-button @click="refresh" :loading="loading">刷新</el-button>
        <el-button type="primary" @click="openProviderDialog()">添加 Provider</el-button>
      </div>
    </div>

    <el-alert
      v-if="healthProblems.length"
      :type="missingRequired.length ? 'error' : 'warning'"
      :closable="false"
      show-icon
      class="health-alert"
    >
      <template #title>
        {{
          missingRequired.length
            ? `缺少 ${missingRequired.length} 个必需模型，聊天会被拒绝`
            : '部分使用点没有可用模型，对应功能会不可用'
        }}
      </template>
      <ul class="health-list">
        <li v-for="item in healthProblems" :key="item.type">
          <strong>{{ item.label }}</strong>
          <span class="health-meta">{{ item.type }}</span>
          <el-tag size="small" effect="plain" :type="item.required ? 'danger' : 'warning'">
            {{ item.required ? '必需' : '可选' }}
          </el-tag>
          <span class="health-meta">{{ item.reason }}</span>
        </li>
      </ul>
      <div class="health-hint">在「设置」标签里为这些使用点选择模型。</div>
    </el-alert>

    <div v-if="providers.length" class="panel-body">
      <div class="provider-list">
        <div
          v-for="provider in providers"
          :key="provider.provider_name"
          :class="[
            'provider-card',
            { active: activeProvider?.provider_name === provider.provider_name },
          ]"
          @click="selectProvider(provider.provider_name)"
        >
          <div class="provider-card-top">
            <strong>{{ provider.provider_name }}</strong>
            <el-tag size="small" effect="plain">{{ provider.provider_type || 'unknown' }}</el-tag>
          </div>
          <div class="provider-meta">{{ provider.url || '未配置地址' }}</div>
          <div class="provider-meta">模型数：{{ provider.models?.length || 0 }}</div>
        </div>
      </div>

      <div class="provider-detail">
        <div v-if="activeProvider" class="detail-card">
          <div class="detail-header">
            <div>
              <h5>{{ activeProvider.provider_name }}</h5>
              <p>{{ activeProvider.provider_type || '未指定类型' }}</p>
            </div>
            <div class="detail-actions">
              <el-button size="small" type="primary" @click="openModelDialog()">添加模型</el-button>
              <el-button size="small" plain @click="openProviderDialog(activeProvider)"
                >编辑 Provider</el-button
              >
              <el-button size="small" type="danger" plain @click="handleDeleteProvider"
                >删除 Provider</el-button
              >
            </div>
          </div>

          <div class="detail-info">
            <div>
              <span>地址</span><strong>{{ activeProvider.url || '未配置' }}</strong>
            </div>
            <div>
              <span>密钥</span>
              <div class="key-tags">
                <el-tag
                  v-for="item in activeProvider.api_key || []"
                  :key="item.name"
                  size="small"
                  effect="plain"
                >
                  {{ item.name }}
                </el-tag>
                <span v-if="!activeProvider.api_key?.length">未配置</span>
              </div>
            </div>
          </div>

          <div class="model-list">
            <template v-if="activeProvider.models?.length">
              <div v-for="model in activeProvider.models" :key="model.name" class="model-item">
                <div>
                  <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
                    <div class="model-name">{{ model.name }}</div>
                    <template v-if="normalizeModelTypes(model.type).length">
                      <el-tag
                        v-for="type in normalizeModelTypes(model.type)"
                        :key="`${model.name}-${type}`"
                        size="small"
                        :type="typeColor(type)"
                        class="model-type-tag"
                      >
                        {{ typeLabel(modelTypes, type) }}
                      </el-tag>
                    </template>
                    <el-tag
                      v-for="keyName in normalizeKeySelectors(model.api_key)"
                      :key="`${model.name}-key-${keyName}`"
                      size="small"
                      effect="plain"
                    >
                      密钥: {{ displayKeyName(keyName) }}
                    </el-tag>
                    <el-tag
                      v-if="!normalizeKeySelectors(model.api_key).length"
                      size="small"
                      type="info"
                      effect="plain"
                    >
                      默认密钥
                    </el-tag>
                  </div>
                  <div class="model-meta">{{ model.model }} · temp {{ model.temperature }}</div>
                  <div class="model-meta">{{ pricingText(model.pricing) }}</div>
                </div>
                <div style="display: flex; gap: 8px">
                  <el-button
                    size="small"
                    type="success"
                    plain
                    :loading="testingModelName === model.name"
                    :disabled="!!testingModelName"
                    @click="handleTestModel(model)"
                    >测试 API</el-button
                  >
                  <el-button size="small" plain @click="openModelDialog(model)">编辑</el-button>
                  <el-button size="small" type="danger" plain @click="handleDeleteModel(model.name)"
                    >删除</el-button
                  >
                </div>
              </div>
            </template>
            <div v-else class="empty-state">当前 Provider 暂无模型</div>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="providersError" class="empty-state" role="alert">
      <p>{{ providersError }}</p>
      <el-button :loading="loading" @click="loadProviders">重试</el-button>
    </div>
    <div v-else class="empty-state">暂无 Provider，请先添加一个。</div>

    <el-dialog
      v-model="providerDialogVisible"
      :title="providerEditMode ? '编辑 Provider' : '添加 Provider'"
      :before-close="handleProviderBeforeClose"
      :close-on-click-modal="false"
      width="560px"
    >
      <el-form ref="providerFormRef" :model="providerForm" :rules="providerRules" label-position="top">
        <el-form-item label="Provider 名称" prop="provider_name">
          <el-input v-model="providerForm.provider_name" placeholder="例如 siliconflow" />
        </el-form-item>
        <el-form-item label="Provider 类型">
          <el-select
            :model-value="providerForm.provider_type"
            @update:model-value="handleProviderTypeChange"
            placeholder="请选择 Provider 类型"
            :loading="typeOptionsLoading"
            class="w-full"
          >
            <el-option
              v-for="item in providerTypes"
              :key="item.value"
              :label="typeLabel(providerTypes, item.value)"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="API 地址" prop="url">
          <el-input
            v-model="providerForm.url"
            :placeholder="providerTypeHint(providerForm.provider_type)"
          />
        </el-form-item>
        <el-form-item label="API Key">
          <div class="key-editor">
            <div v-for="(item, index) in providerForm.api_key" :key="index" class="key-row">
              <el-input v-model="item.name" placeholder="名称（如 main）" />
              <el-input
                v-model="item.key"
                placeholder="密钥；留空保持原密钥"
                show-password
              />
              <el-button text type="danger" @click="removeKey(index)">删除</el-button>
            </div>
            <el-button text type="primary" @click="addKey">+ 添加密钥</el-button>
            <div class="api-hint">
              一个 Provider 只对应一个 URL。密钥可命名，模型可按名称选择；未选择时默认使用第一个密钥。
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="closeProviderDialog">取消</el-button>
          <el-button type="primary" :loading="submitting" @click="handleSaveProvider"
            >确认</el-button
          >
        </span>
      </template>
    </el-dialog>

    <el-dialog
      v-model="modelDialogVisible"
      :title="modelEditMode ? '编辑模型' : '添加模型'"
      :before-close="handleModelBeforeClose"
      :close-on-click-modal="false"
      width="560px"
    >
      <el-form ref="modelFormRef" :model="modelForm" :rules="modelRules" label-position="top">
        <el-form-item label="显示名称" prop="name">
          <el-input v-model="modelForm.name" placeholder="例如 my-model" />
        </el-form-item>
        <el-form-item label="模型名称" prop="model">
          <el-input v-model="modelForm.model" placeholder="例如 gpt-4o" />
        </el-form-item>
        <el-form-item label="温度">
          <el-input-number v-model="modelForm.temperature" :min="0" :max="2" :step="0.1" />
        </el-form-item>
        <el-form-item label="API 密钥">
          <el-select
            :model-value="normalizeKeySelectors(modelForm.api_key)"
            :multiple="true"
            collapse-tags
            collapse-tags-tooltip
            clearable
            placeholder="留空 = 使用第一个密钥"
            class="w-full"
            @update:model-value="handleKeySelectionChange"
          >
            <el-option label="全部密钥（含以后新增）" value="all" />
            <el-option
              v-for="item in activeProvider?.api_key || []"
              :key="item.name"
              :label="item.name"
              :value="item.name"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="类型">
          <el-select
            :model-value="normalizeModelTypes(modelForm.type)"
            @update:model-value="modelForm.type = $event"
            multiple
            collapse-tags
            collapse-tags-tooltip
            clearable
            placeholder="请选择模型类型"
            :loading="typeOptionsLoading"
            class="w-full"
          >
            <el-option
              v-for="item in modelTypes"
              :key="item.value"
              :label="typeLabel(modelTypes, item.value)"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="缓存标识字段">
          <el-select v-model="modelForm.cache_field" :disabled="cacheLocked" class="w-full">
            <el-option
              v-for="item in cacheFields"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <span class="feature-hint">
            缓存标识形如 atri-8f3k2a1q-think。留空 = 不发。
            DeepSeek 固定使用 user_id，不可改。
          </span>
        </el-form-item>
        <el-form-item label="流式输出">
          <el-switch v-model="modelForm.stream" />
          <span class="feature-hint">
            按分块接收再拼成完整结果，长回复不会卡在读超时上；解析与发送逻辑不变。
          </span>
        </el-form-item>

        <el-form-item label="附加配置 (JSON)">
          <el-input
            v-model="modelDataText"
            type="textarea"
            :rows="4"
            placeholder='{"max_tokens": 2048, "response_format": {"type": "json_object"}}'
          />
        </el-form-item>
        <el-form-item label="计费配置">
          <div class="pricing-block">
            <div class="pricing-switch">
              <el-switch v-model="pricingEnabled" active-text="启用计费" />
              <span class="pricing-hint">单价单位：元 / 每 100 万 Token，留空即 0，没有缓存命中价格则配置缓存命中价格与输入价格一致即可</span>
            </div>
            <div v-if="pricingEnabled" class="pricing-grid">
              <label>
                <span>输入单价</span>
                <el-input-number
                  v-model="pricingForm.input"
                  :min="0"
                  :step="0.1"
                  :precision="4"
                  controls-position="right"
                />
              </label>
              <label>
                <span>输出单价</span>
                <el-input-number
                  v-model="pricingForm.output"
                  :min="0"
                  :step="0.1"
                  :precision="4"
                  controls-position="right"
                />
              </label>
              <label>
                <span>缓存命中单价</span>
                <el-input-number
                  v-model="pricingForm.cache_hit"
                  :min="0"
                  :step="0.1"
                  :precision="4"
                  controls-position="right"
                />
              </label>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="closeModelDialog">取消</el-button>
          <el-button type="primary" :loading="submitting" @click="handleSaveModel">确认</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { EP } from '@/utils/endpoints'
import type { ApiResult } from '@/types/api'
import { computed, inject, nextTick, onMounted, reactive, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { getRequest, postRequest } from '@/utils/api'
import { message } from '@/utils/message'
import type { ModelHealthItem, ModelHealthSnapshot, ModelPricing } from '@/types/agent'

interface LLMModel {
  name: string
  model: string
  temperature: number
  type: string | string[]
  api_key?: string | string[]
  pricing?: ModelPricing | null
  cache_field?: string
  stream?: boolean
  // 附加配置是后端原样透传的任意 JSON，这里只要求是对象
  data?: Record<string, unknown>
}

interface LLMProviderKey {
  name: string
  key: string
  previous_name?: string
}

interface LLMProvider {
  provider_name: string
  provider_type: string
  url: string
  api_key: LLMProviderKey[]
  models: LLMModel[]
}

interface LLMProviderForm {
  provider_name: string
  provider_type: string
  url: string
  api_key: LLMProviderKey[]
  models: LLMModel[]
}

type ProviderResponse = ApiResult<LLMProvider[]>

interface TypeOption {
  value: string
  label: string
  color?: string
  endpoint?: string
  /** 供应商定死了该项，用户不可改 */
  locked?: boolean
}

type TypeOptionsResponse = ApiResult<TypeOption[]>

type HealthResponse = ApiResult<ModelHealthSnapshot>

const prefix = inject<string>('prefix', '/atri/api')
const loading = ref(false)
const submitting = ref(false)
const providerFormRef = ref<FormInstance>()
const modelFormRef = ref<FormInstance>()

const providerRules: FormRules = {
  provider_name: [{ required: true, message: '请填写 Provider 名称', trigger: 'blur' }],
  url: [{ required: true, message: '请填写 API 地址', trigger: 'blur' }],
}

const modelRules: FormRules = {
  name: [{ required: true, message: '请填写显示名称', trigger: 'blur' }],
  model: [{ required: true, message: '请填写模型名称', trigger: 'blur' }],
}
const testingModelName = ref('')
const typeOptionsLoading = ref(false)
const providers = ref<LLMProvider[]>([])
const providersError = ref('')
const providerTypes = ref<TypeOption[]>([])
const modelTypes = ref<TypeOption[]>([])
const cacheFields = ref<TypeOption[]>([])
const health = ref<ModelHealthSnapshot | null>(null)

/** 后端把 12 个使用点按「必需 / 功能必需 / 可选」分好组，这里只摊平取坏的那些。 */
const healthProblems = computed<ModelHealthItem[]>(() =>
  (health.value?.groups ?? []).flatMap((group) => group.items).filter((item) => !item.ok),
)

const missingRequired = computed<string[]>(() => health.value?.missingRequired ?? [])

const loadHealth = async () => {
  try {
    const resp = await getRequest(`${prefix}${EP.agentGetModelHealth}`)
    const payload = resp.data as HealthResponse
    if (payload?.suc && payload.data) {
      health.value = payload.data
    } else {
      console.error('loadHealth failed', payload?.info)
    }
  } catch (error) {
    console.error('loadHealth error', error)
  }
}

/** 显示名与配色全部来自后端；这里只做「值 → 选项」的查表。 */
const typeOption = (options: TypeOption[], value: string) =>
  options.find((item) => item.value === value)

const typeLabel = (options: TypeOption[], value: string) => {
  const label = typeOption(options, value)?.label
  return label ? `${label}（${value}）` : value
}

const providerTypeHint = (type: string) =>
  typeOption(providerTypes.value, type)?.endpoint || 'https://api.example.com/v1'

/** 选类型即填官方地址；用户已手改过就不覆盖。 */
const handleProviderTypeChange = (value: string) => {
  const previousHint = providerTypeHint(providerForm.provider_type)
  providerForm.provider_type = value
  const hint = typeOption(providerTypes.value, value)?.endpoint || ''
  if (!hint) return
  if (!providerForm.url.trim() || providerForm.url.trim() === previousHint) {
    providerForm.url = hint
  }
}
const activeProviderName = ref('')
const providerDialogVisible = ref(false)
const modelDialogVisible = ref(false)
const providerEditMode = ref(false)
const providerOriginalName = ref('')
const modelEditMode = ref(false)
const modelOriginalName = ref('')

const emptyKey = (): LLMProviderKey => ({
  name: '',
  key: '',
  previous_name: '',
})

const providerForm = reactive<LLMProviderForm>({
  provider_name: '',
  provider_type: '',
  url: '',
  api_key: [emptyKey()],
  models: [],
})

const addKey = () => {
  providerForm.api_key.push(emptyKey())
}

const removeKey = (index: number) => {
  providerForm.api_key.splice(index, 1)
}

const providerKeysPayload = () =>
  providerForm.api_key
    .filter((item) => item.name.trim() || item.key.trim())
    .map((item) => ({
      name: item.name.trim(),
      key: item.key.trim(),
      previous_name: item.previous_name || '',
    }))

const normalizeKeySelectors = (value?: string | string[] | null): string[] => {
  if (!value) return []
  return Array.isArray(value) ? [...value] : [value]
}

const displayKeyName = (name: string) =>
  name === 'all' || name === '*' ? '全部密钥' : name

/** “全部密钥”与具体名称互斥，避免保存出无意义的组合 */
const handleKeySelectionChange = (values: string[]) => {
  modelForm.api_key = values.includes('all') ? ['all'] : [...values]
}

const normalizeModelTypes = (value?: string | string[] | null) => {
  if (!value) return []
  const values = Array.isArray(value) ? value : [value]
  return values
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim())
    .filter((item) => item !== 'click' && item !== 'Click')
}

const modelDataText = ref('{}')

/** 计费开关：关闭时保存 pricing=null，即该模型不计费 */
const pricingEnabled = ref(false)

const emptyPricing = (): ModelPricing => ({ input: 0, output: 0, cache_hit: 0 })

/** 与 modelForm 平行的计费表单，避免嵌套可选字段带来的空值判断 */
const pricingForm = reactive<ModelPricing>(emptyPricing())

/** 后端 pricing 为 null/缺省时视为未启用计费 */
const normalizePricing = (pricing?: ModelPricing | null): ModelPricing => ({
  input: Number(pricing?.input ?? 0),
  output: Number(pricing?.output ?? 0),
  cache_hit: Number(pricing?.cache_hit ?? 0),
})

const pricingText = (pricing?: ModelPricing | null) => {
  if (!pricing) return '未配置计费'
  return `计费 ${pricing.input}/${pricing.output}/${pricing.cache_hit} 元·M⁻¹（输入/输出/缓存）`
}

const modelForm = reactive<LLMModel>({
  name: '',
  model: '',
  temperature: 0.7,
  type: [],
  api_key: [],
  cache_field: '',
  stream: false,
  data: {},
})

const activeProvider = computed(() => {
  return (
    providers.value.find((provider) => provider.provider_name === activeProviderName.value) || null
  )
})

const typeColor = (t: string) => typeOption(modelTypes.value, t)?.color || 'info'

const loadProviders = async () => {
  loading.value = true
  providersError.value = ''
  try {
    const resp = await getRequest(`${prefix}${EP.agentGetProviders}`)
    const payload = resp.data as ProviderResponse

    if (payload.suc) {
      providers.value = payload.data || []
      if (!activeProviderName.value && providers.value.length) {
        activeProviderName.value = providers.value[0]?.provider_name || ''
      } else if (activeProviderName.value) {
        const exists = providers.value.some(
          (provider) => provider.provider_name === activeProviderName.value,
        )
        if (!exists) {
          activeProviderName.value = providers.value[0]?.provider_name || ''
        }
      }
    } else {
      providersError.value = payload.info || '获取 Provider 列表失败'
      message.error(providersError.value)
    }
  } catch (error) {
    console.error('loadProviders error', error)
    providersError.value = error instanceof Error ? error.message : '获取 Provider 列表失败'
    message.error('获取 Provider 列表失败')
  } finally {
    loading.value = false
  }
}

const refresh = async () => {
  await Promise.all([loadProviders(), loadHealth()])
}

const loadTypeOptions = async () => {
  typeOptionsLoading.value = true
  const [providerResult, modelResult] = await Promise.allSettled([
    postRequest(`${prefix}${EP.agentGetProviderType}`),
    postRequest(`${prefix}${EP.agentGetModelType}`),
  ])

  if (providerResult.status === 'fulfilled') {
    const payload = providerResult.value.data as TypeOptionsResponse
    if (payload?.suc && Array.isArray(payload.data)) {
      providerTypes.value = payload.data
    } else {
      console.error('loadProviderTypes failed', payload?.info)
      message.error(payload?.info || '获取 Provider 类型失败')
    }
  } else {
    console.error('loadProviderTypes error', providerResult.reason)
    message.error('获取 Provider 类型失败')
  }

  if (modelResult.status === 'fulfilled') {
    const payload = modelResult.value.data as TypeOptionsResponse
    if (payload?.suc && Array.isArray(payload.data)) {
      modelTypes.value = payload.data
    } else {
      console.error('loadModelTypes failed', payload?.info)
      message.error(payload?.info || '获取模型类型失败')
    }
  } else {
    console.error('loadModelTypes error', modelResult.reason)
    message.error('获取模型类型失败')
  }

  typeOptionsLoading.value = false
}

/** 供应商定死字段时只返回一项，此时下拉不可改。 */
const cacheLocked = computed(() => cacheFields.value.some((item) => item.locked))

const loadCacheFields = async () => {
  const providerType = activeProvider.value?.provider_type || ''
  try {
    const resp = await postRequest(
      `${prefix}${EP.agentGetCacheField}?provider_type_name=${encodeURIComponent(providerType)}`,
    )
    const payload = resp.data as TypeOptionsResponse
    if (payload?.suc && Array.isArray(payload.data)) {
      cacheFields.value = payload.data
    } else {
      console.error('loadCacheFields failed', payload?.info)
    }
  } catch (error) {
    // 拿不到可选项只影响下拉，不应打断打开弹窗
    console.error('loadCacheFields error', error)
  }
}

const selectProvider = (providerName: string) => {
  activeProviderName.value = providerName
}

// 打开弹窗时的表单快照：有改动时关闭前先确认，避免误点遮罩丢掉编辑
let providerSnapshot = ''
let modelSnapshot = ''

const providerDraft = () => JSON.stringify(providerForm)
const modelDraft = () =>
  JSON.stringify({
    form: modelForm,
    data: modelDataText.value,
    pricing: pricingForm,
    enabled: pricingEnabled.value,
  })

const isDirty = (snapshot: string, current: string) => snapshot !== '' && snapshot !== current

const confirmDiscard = async () => {
  try {
    await ElMessageBox.confirm('有未保存的修改，确定放弃吗？', '放弃修改', {
      confirmButtonText: '放弃',
      cancelButtonText: '继续编辑',
      type: 'warning',
    })
    return true
  } catch {
    return false
  }
}

const closeProviderDialog = async () => {
  if (submitting.value) return
  if (isDirty(providerSnapshot, providerDraft()) && !(await confirmDiscard())) return
  providerSnapshot = ''
  providerDialogVisible.value = false
}

const handleProviderBeforeClose = async (done: () => void) => {
  if (submitting.value) return
  if (isDirty(providerSnapshot, providerDraft()) && !(await confirmDiscard())) return
  providerSnapshot = ''
  done()
}

const closeModelDialog = async () => {
  if (submitting.value) return
  if (isDirty(modelSnapshot, modelDraft()) && !(await confirmDiscard())) return
  modelSnapshot = ''
  modelDialogVisible.value = false
}

const handleModelBeforeClose = async (done: () => void) => {
  if (submitting.value) return
  if (isDirty(modelSnapshot, modelDraft()) && !(await confirmDiscard())) return
  modelSnapshot = ''
  done()
}

const openProviderDialog = (provider?: LLMProvider | null) => {
  providerEditMode.value = !!provider
  providerDialogVisible.value = true
  if (provider) {
    providerOriginalName.value = provider.provider_name
    Object.assign(providerForm, {
      provider_name: provider.provider_name,
      provider_type: provider.provider_type,
      url: provider.url || '',
      // 密钥内容不回填；留空表示按名称沿用原密钥
      api_key: (provider.api_key?.length ? provider.api_key : [emptyKey()]).map((item) => ({
        name: item.name,
        key: '',
        previous_name: item.name,
      })),
      models: provider.models || [],
    })
  } else {
    providerOriginalName.value = ''
    const defaultType = providerTypes.value[0]?.value || ''
    Object.assign(providerForm, {
      provider_name: '',
      provider_type: defaultType,
      url: typeOption(providerTypes.value, defaultType)?.endpoint || '',
      api_key: [emptyKey()],
      models: [],
    })
  }
  providerSnapshot = providerDraft()
  void nextTick(() => providerFormRef.value?.clearValidate())
}

const openModelDialog = async (model?: LLMModel | null) => {
  if (!activeProvider.value) {
    message.warning('请先选择一个 Provider')
    return
  }
  modelEditMode.value = !!model
  modelDialogVisible.value = true
  if (model) {
    modelOriginalName.value = model.name
    Object.assign(pricingForm, normalizePricing(model.pricing))
    pricingEnabled.value = !!model.pricing
    Object.assign(modelForm, {
      name: model.name,
      model: model.model,
      temperature: Number(model.temperature ?? 0.7),
      type: normalizeModelTypes(model.type),
      api_key: normalizeKeySelectors(model.api_key),
      cache_field: model.cache_field || '',
      stream: !!model.stream,
      data: model.data || {},
    })
  } else {
    modelOriginalName.value = ''
    Object.assign(pricingForm, emptyPricing())
    pricingEnabled.value = false
    Object.assign(modelForm, {
      name: '',
      model: '',
      temperature: 0.7,
      type: modelTypes.value[0] ? [modelTypes.value[0].value] : [],
      api_key: [],
      cache_field: '',
      stream: false,
          data: {},
    })
  }
  modelDataText.value = JSON.stringify(modelForm.data || {}, null, 2)
  void nextTick(() => modelFormRef.value?.clearValidate())
  // 先立基线：loadCacheFields 失败也不能让脏检查失效
  modelSnapshot = modelDraft()
  await loadCacheFields()
  if (cacheLocked.value && cacheFields.value[0]) {
    modelForm.cache_field = cacheFields.value[0].value
    modelSnapshot = modelDraft()
  }
}

const handleSaveProvider = async () => {
  const valid = await providerFormRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    if (providerEditMode.value) {
      // 改名也走 set_provider：后端会保留现有密钥，并在成功后删除旧名称。
      const resp = await postRequest(
        `${prefix}${EP.agentSetProvider}?provider_name=${encodeURIComponent(providerOriginalName.value || providerForm.provider_name)}`,
        {
          provider_name: providerForm.provider_name,
          provider_type: providerForm.provider_type,
          url: providerForm.url.trim(),
          api_key: providerKeysPayload(),
          models: providerForm.models || [],
        },
      )
      if (resp.data?.suc) {
        message.success(resp.data.info || '修改 Provider 成功')
        providerSnapshot = ''
        providerDialogVisible.value = false
        await refresh()
      } else {
        message.error(resp.data?.info || '修改 Provider 失败')
      }
    } else {
      // add new
      const payload = await postRequest(`${prefix}${EP.agentAddProvider}`, {
        provider_name: providerForm.provider_name,
        provider_type: providerForm.provider_type,
        url: providerForm.url.trim(),
        api_key: providerKeysPayload(),
        models: [],
      })
      if (payload.data?.suc) {
        message.success(payload.data.info || '添加 Provider 成功')
        providerSnapshot = ''
        providerDialogVisible.value = false
        await refresh()
      } else {
        message.error(payload.data?.info || '添加 Provider 失败')
      }
    }
  } catch (error) {
    console.error('saveProvider error', error)
    message.error('保存 Provider 失败')
  } finally {
    submitting.value = false
    providerEditMode.value = false
    providerOriginalName.value = ''
  }
}

const handleSaveModel = async () => {
  if (!activeProvider.value) {
    message.warning('请先选择 Provider')
    return
  }
  const valid = await modelFormRef.value?.validate().catch(() => false)
  if (!valid) return

  const normalizedTypes = normalizeModelTypes(modelForm.type)
  if (!normalizedTypes.length) {
    message.warning('请选择模型类型')
    return
  }

  let parsedData: Record<string, unknown> = {}
  const rawData = modelDataText.value.trim()
  if (rawData) {
    try {
      const parsed: unknown = JSON.parse(rawData)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedData = parsed as Record<string, unknown>
      } else {
        throw new Error('JSON 必须是对象')
      }
    } catch {
      message.warning('附加配置必须是合法的 JSON 对象')
      return
    }
  }

  // 计费配置：关闭开关即写入 null（不计费）；开启时三项单价必须为非负有限数
  let pricingPayload: ModelPricing | null = null
  if (pricingEnabled.value) {
    const pricing = normalizePricing(pricingForm)
    const invalid = Object.values(pricing).some((value) => !Number.isFinite(value) || value < 0)
    if (invalid) {
      message.warning('计费单价必须是非负数字')
      return
    }
    pricingPayload = pricing
  }

  const keySelectors = normalizeKeySelectors(modelForm.api_key)
  const nextName = modelForm.name.trim()
  // 后端 add_model 同名即覆盖：新增同名也要拦下来，不能静默替换已有模型
  if (
    nextName !== modelOriginalName.value &&
    activeProvider.value.models.some((model) => model.name === nextName)
  ) {
    message.error(`模型名称「${nextName}」已存在`)
    return
  }

  submitting.value = true
  const wasEditing = modelEditMode.value
  const originalName = modelOriginalName.value
  const providerName = activeProvider.value.provider_name
  try {
    const payload = await postRequest(
      `${prefix}${EP.agentAddModel}?provider_name=${encodeURIComponent(providerName)}`,
      {
        name: nextName,
        model: modelForm.model,
        temperature: modelForm.temperature,
        type: normalizedTypes.length === 1 ? normalizedTypes[0] : normalizedTypes,
        api_key: keySelectors.length === 1 ? keySelectors[0] : keySelectors,
        pricing: pricingPayload,
        cache_field: modelForm.cache_field || '',
        stream: !!modelForm.stream,
        data: parsedData,
      },
    )

    if (payload.data?.suc) {
      if (wasEditing && originalName !== nextName) {
        try {
          const deleteResponse = await postRequest(
            `${prefix}${EP.agentDelModel}?provider_name=${encodeURIComponent(providerName)}&model_name=${encodeURIComponent(originalName)}`,
          )
          if (!deleteResponse.data?.suc) {
            message.warning(deleteResponse.data?.info || '旧模型未能清理，请检查模型列表')
          }
        } catch (error) {
          console.error('delete renamed model error', error)
          message.warning('新模型已保存，但旧模型删除失败，请手动检查模型列表')
        }
      }
      modelSnapshot = ''
      modelDialogVisible.value = false
      modelEditMode.value = false
      modelOriginalName.value = ''
      message.success(payload.data.info || (wasEditing ? '修改模型成功' : '添加模型成功'))
      await refresh()
    } else {
      message.error(payload.data?.info || (wasEditing ? '修改模型失败' : '添加模型失败'))
    }
  } catch (error) {
    console.error('saveModel error', error)
    message.error(wasEditing ? '修改模型失败' : '添加模型失败')
  } finally {
    submitting.value = false
  }
}

const handleDeleteProvider = async () => {
  if (!activeProvider.value) return

  try {
    await ElMessageBox.confirm(
      `确定删除 Provider ${activeProvider.value.provider_name} 吗？`,
      '提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )

    const payload = await postRequest(
      `${prefix}${EP.agentDelProvider}?provider_name=${encodeURIComponent(activeProvider.value.provider_name)}`,
    )
    if (payload.data?.suc) {
      message.success(payload.data.info || '删除 Provider 成功')
      await refresh()
    } else {
      message.error(payload.data?.info || '删除 Provider 失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('deleteProvider error', error)
      message.error('删除 Provider 失败')
    }
  }
}

const handleDeleteModel = async (modelName: string) => {
  if (!activeProvider.value) return

  try {
    await ElMessageBox.confirm(`确定删除模型 ${modelName} 吗？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })

    const payload = await postRequest(
      `${prefix}${EP.agentDelModel}?provider_name=${encodeURIComponent(activeProvider.value.provider_name)}&model_name=${encodeURIComponent(modelName)}`,
    )
    if (payload.data?.suc) {
      message.success(payload.data.info || '删除模型成功')
      await refresh()
    } else {
      message.error(payload.data?.info || '删除模型失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('deleteModel error', error)
      message.error('删除模型失败')
    }
  }
}

const handleTestModel = async (model: LLMModel) => {
  if (!activeProvider.value || testingModelName.value) return

  testingModelName.value = model.name
  try {
    const response = await postRequest(
      `${prefix}${EP.agentTestModel}?provider_name=${encodeURIComponent(activeProvider.value.provider_name)}&model_name=${encodeURIComponent(model.name)}`,
    )
    if (response.data?.suc) {
      message.success(response.data.info || 'API 测试成功')
    } else {
      message.error(response.data?.info || 'API 测试失败')
    }
  } catch (error) {
    console.error('testModel error', error)
    message.error('API 测试失败')
  } finally {
    testingModelName.value = ''
  }
}

onMounted(() => {
  refresh()
  loadTypeOptions()
})
</script>

<style scoped>
.models-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.panel-header h4 {
  margin: 0 0 4px;
  font-size: 18px;
}

.panel-header p {
  margin: 0;
  color: var(--text-color-secondary);
}

.action-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.panel-body {
  display: grid;
  grid-template-columns: minmax(240px, 280px) 1fr;
  gap: 16px;
}

.provider-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.provider-card {
  padding: 14px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: var(--text-color);
  cursor: pointer;
  transition: all 0.2s ease;
}

.provider-card:hover,
.provider-card.active {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px var(--el-color-primary-light-7);
}

.provider-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.provider-meta {
  font-size: 12px;
  color: var(--text-color-secondary);
  margin-top: 4px;
  word-break: break-all;
}

.provider-detail {
  min-width: 0;
}

.detail-card {
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  padding: 16px;
  background: var(--el-bg-color);
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
}

.detail-header h5 {
  margin: 0 0 4px;
  font-size: 16px;
}

.detail-header p {
  margin: 0;
  color: var(--text-color-secondary);
}

.detail-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-info {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--bg-color);
  color: var(--text-color);
}

.detail-info span {
  display: block;
  font-size: 12px;
  color: var(--text-color-secondary);
  margin-bottom: 4px;
}

.api-hint {
  font-size: 12px;
  color: var(--text-color-secondary);
}

.key-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.key-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
  gap: 8px;
  align-items: center;
}

.key-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.model-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.model-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: var(--text-color);
  gap: 10px;
}

.model-name {
  font-weight: 600;
  margin-bottom: 4px;
}

.model-meta {
  font-size: 12px;
  color: var(--text-color-secondary);
}

.pricing-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.pricing-switch {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.pricing-hint {
  font-size: 12px;
  color: var(--text-color-secondary);
}

.pricing-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.pricing-grid label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--text-color-secondary);
}

.pricing-grid :deep(.el-input-number) {
  width: 100%;
}

.feature-hint {
  display: block;
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.health-alert {
  margin: 0;
}

.health-list {
  margin: 6px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}

.health-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.health-meta {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.health-hint {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.empty-state {
  padding: 20px;
  text-align: center;
  color: var(--el-text-color-regular);
  border: 1px dashed var(--el-border-color-light);
  border-radius: 10px;
  background: var(--el-fill-color-extra-light);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 900px) {
  .panel-body {
    grid-template-columns: 1fr;
  }
}
</style>
