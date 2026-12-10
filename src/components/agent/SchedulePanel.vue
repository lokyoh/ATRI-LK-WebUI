<template>
  <div class="schedule-panel">
    <div class="panel-header">
      <h4>日程</h4>
      <div class="header-actions">
        <el-date-picker
          v-model="date"
          type="date"
          size="small"
          value-format="YYYY-MM-DD"
          :clearable="false"
          class="date-picker"
        />
        <el-button size="small" :loading="loading" @click="load">刷新</el-button>
        <el-button
          size="small"
          :disabled="!entries.length || clearing"
          :loading="clearing"
          @click="clear"
        >
          清空填入
        </el-button>
        <el-button size="small" type="primary" plain @click="openEditor">添加安排</el-button>
      </div>
    </div>

    <el-alert v-if="location" type="info" :closable="false" class="location-alert">
      <template #title>此刻</template>
      {{ location.text }}
    </el-alert>

    <div class="outfit-card">
      <div class="outfit-head">
        <span class="outfit-title">穿搭</span>
        <span class="outfit-now">
          此刻穿：{{ outfit?.current || '未记录' }}
          <template v-if="outfit && outfit.date !== today"> · {{ outfit.date }}</template>
        </span>
      </div>
      <div class="outfit-row">
        <label>白天</label>
        <el-input
          v-model="outfitForm.day"
          size="small"
          maxlength="120"
          placeholder="如：白色连衣裙"
          :disabled="savingOutfit !== ''"
        />
        <el-button
          size="small"
          :loading="savingOutfit === 'day'"
          :disabled="!canEditOutfit"
          @click="saveOutfit('day')"
          >保存</el-button
        >
      </div>
      <div class="outfit-row">
        <label>晚上</label>
        <el-input
          v-model="outfitForm.night"
          size="small"
          maxlength="120"
          placeholder="如：米色居家服"
          :disabled="savingOutfit !== ''"
        />
        <el-button
          size="small"
          :loading="savingOutfit === 'night'"
          :disabled="!canEditOutfit"
          @click="saveOutfit('night')"
          >保存</el-button
        >
      </div>
      <div v-if="!canEditOutfit" class="outfit-hint">只能改今天（{{ today }}）的穿搭</div>
    </div>

    <el-table
      v-loading="loading"
      :data="rows"
      row-key="key"
      empty-text="这天还没有安排"
      stripe
    >
      <el-table-column label="时间" width="196">
        <template #default="{ row }">
          <div class="time-cell">
            <span class="time">{{ shownStart(row) }} – {{ row.end }}</span>
            <el-tag v-if="crossesMidnight(row)" size="small" type="warning">跨天</el-tag>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="活动" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.activity || '（无描述）' }}
        </template>
      </el-table-column>
      <el-table-column label="地点" width="160" show-overflow-tooltip>
        <template #default="{ row }">
          <span v-if="row.kind === 'travel'" class="muted">
            {{ row.from_place }} → {{ row.to_place }}
          </span>
          <span v-else>{{ row.place || '—' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="来源" width="120">
        <template #default="{ row }">
          <el-tag :type="sourceTagType(row)" size="small">{{ sourceLabel(row) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="outfit" label="此刻穿搭" width="140" show-overflow-tooltip>
        <template #default>{{ outfit.current }}</template>
      </el-table-column>
      <el-table-column label="操作" width="76" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="canRemove(row)"
            size="small"
            link
            type="danger"
            :loading="removing === row.key"
            :disabled="!!removing"
            @click="removeEntry(row)"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="editorVisible"
      title="添加安排"
      width="760px"
      :before-close="handleEditorBeforeClose"
      :close-on-click-modal="false"
    >
      <el-form label-width="86px" label-position="left">
        <el-form-item label="日期">
          <span class="mono">{{ date }}</span>
        </el-form-item>
        <el-form-item
          v-for="(item, index) in drafts"
          :key="index"
          :label="index === 0 ? '时段' : ''"
        >
          <div class="draft-row">
            <el-time-picker
              v-model="item.start"
              format="HH:mm"
              value-format="HH:mm"
              placeholder="开始"
              class="time-input"
            />
            <span class="dash">–</span>
            <el-time-picker
              v-model="item.end"
              format="HH:mm"
              value-format="HH:mm"
              placeholder="结束"
              class="time-input"
            />
            <el-select v-model="item.kind" class="kind-input">
              <el-option
                v-for="option in options.kinds"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
            <el-input
              v-if="item.kind === 'stay'"
              v-model="item.place"
              placeholder="地点"
              class="place-input"
            />
            <template v-else>
              <el-input v-model="item.from" placeholder="从" class="place-input" />
              <el-input v-model="item.to" placeholder="到" class="place-input" />
            </template>
            <el-input v-model="item.activity" placeholder="做什么" class="activity-input" />
            <el-button
              v-if="drafts.length > 1"
              link
              type="danger"
              :icon="Delete"
              @click="drafts.splice(index, 1)"
            />
          </div>
          <div v-if="isDraftIncomplete(item)" class="draft-error" role="alert">
            请补全开始 / 结束时间{{ item.kind === 'travel' ? '' : '与活动内容' }}
          </div>
        </el-form-item>
        <el-form-item>
          <el-button size="small" plain @click="addDraft">再加一条</el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="closeEditor">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">写入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { EP } from '@/utils/endpoints'
import { computed, inject, reactive, ref, watch } from 'vue'
import { Delete } from '@element-plus/icons-vue'
import { ElMessageBox } from 'element-plus'
import { getRequest, postRequest } from '@/utils/api'
import { message } from '@/utils/message'
import { confirmDestructiveAction } from '@/utils/confirm'
import type {
  LifeOptions,
  LocationInfo,
  OutfitInfo,
  ScheduleEntryInfo,
  ScheduleEntryInput,
} from '@/types/agent-life'

const prefix = inject<string>('prefix')
const formatDate = (value: Date) => {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const date = ref(formatDate(new Date()))
const loading = ref(false)
const saving = ref(false)
const clearing = ref(false)
const editorVisible = ref(false)
const entries = ref<ScheduleEntryInfo[]>([])
const location = ref<LocationInfo | null>(null)
const outfit = ref<OutfitInfo | null>(null)
const outfitForm = reactive({ day: '', night: '' })
const savingOutfit = ref('')
/** set_outfit 没有日期参数，永远写「今天」；日期选择器可能停在前一天，所以跟着刷新。 */
const today = ref(formatDate(new Date()))
const canEditOutfit = computed(() => date.value === today.value)
const options = ref<LifeOptions>({
  kinds: [],
  note_labels: {},
  note_colors: {},
  source_labels: {},
  source_colors: {},
})

interface Draft extends ScheduleEntryInput {
  __key: number
}

const drafts = ref<Draft[]>([])
let draftSeed = 0

interface Row extends ScheduleEntryInfo {
  key: string
}

const rows = computed<Row[]>(() =>
  entries.value.map((entry, index) => ({ ...entry, key: `${index}-${entry.start}` })),
)
const crossesMidnight = (row: ScheduleEntryInfo) => row.end <= shownStart(row)
const removing = ref('')
const canRemove = (row: Row) => row.source === 'fill' || row.source === 'go'

async function removeEntry(row: Row) {
  if (removing.value) return
  const confirmed = await confirmDestructiveAction({
    title: '删除日程安排',
    target: `${date.value} ${shownStart(row)}–${row.end} ${row.activity}`,
    impact: '该时段安排将从日程中删除',
    confirmText: '删除安排',
  })
  if (!confirmed) return

  removing.value = row.key
  try {
    const response = await postRequest(`${prefix}${EP.agentRemoveLifePlanEntry}`, {
      date: date.value,
      start: shownStart(row),
      end: row.end,
      activity: row.activity,
    })
    if (response.data.suc) {
      apply(response.data.data)
      message?.success(response.data.info || '已删除')
    } else {
      message?.error(response.data.info)
    }
  } catch (error) {
    console.error('删除安排失败:', error)
    message?.error('删除安排失败')
  } finally {
    removing.value = ''
  }
}
// 遗留条目的 start 只是当天那一段的 00:00，活动其实从前一天就开始了。
const shownStart = (row: ScheduleEntryInfo) => row.origin_start || row.start

const sourceLabel = (row: ScheduleEntryInfo) =>
  options.value.note_labels[row.note] ??
  options.value.source_labels[row.source] ??
  row.source

const sourceTagType = (row: ScheduleEntryInfo) =>
  options.value.note_colors[row.note] ?? options.value.source_colors[row.source] ?? 'success'

function apply(data: {
  schedule: ScheduleEntryInfo[]
  location: LocationInfo
  outfit: OutfitInfo
  options?: LifeOptions
}) {
  entries.value = data.schedule ?? []
  location.value = data.location ?? null
  outfit.value = data.outfit ?? null
  outfitForm.day = outfit.value?.day ?? ''
  outfitForm.night = outfit.value?.night ?? ''
  if (data.options) options.value = data.options
}

async function saveOutfit(period: 'day' | 'night') {
  const text = outfitForm[period].trim()
  if (!text) {
    message?.warning('穿搭不能为空')
    return
  }
  savingOutfit.value = period
  try {
    const response = await postRequest(`${prefix}${EP.agentSetOutfit}`, { period, text })
    if (response.data.suc) {
      // set_outfit 返回的「此刻穿」按后端默认切换点算，与 get_life 读配置的口径不同；
      // 重新拉一次快照，保证界面只有一个来源。
      await load()
      message?.success(response.data.info || '已设置穿搭')
    } else {
      message?.error(response.data.info)
    }
  } catch (error) {
    console.error('设置穿搭失败:', error)
    message?.error('设置穿搭失败')
  } finally {
    savingOutfit.value = ''
  }
}

async function load() {
  loading.value = true
  // 页面开着过了零点时，按钮可用性要跟着刷新
  today.value = formatDate(new Date())
  try {
    const response = await getRequest(`${prefix}${EP.agentGetLife}`, { date: date.value })
    if (response.data.suc) apply(response.data.data)
    else message?.error(response.data.info)
  } catch (error) {
    console.error('读取日程失败:', error)
    message?.error('读取日程失败')
  } finally {
    loading.value = false
  }
}

function addDraft() {
  drafts.value.push({ __key: ++draftSeed, start: '', end: '', kind: 'stay', activity: '' })
}

function openEditor() {
  drafts.value = []
  addDraft()
  editorVisible.value = true
}

/** 草稿非空即视为可能丢内容；全空时直接关，不打扰 */
const hasDraftInput = () =>
  drafts.value.some((item) => Boolean(item.start || item.end || item.activity || item.place))

const confirmDiscardDrafts = async () => {
  if (!hasDraftInput()) return true
  try {
    await ElMessageBox.confirm('有未写入的安排，确定放弃吗？', '放弃编辑', {
      confirmButtonText: '放弃',
      cancelButtonText: '继续编辑',
      type: 'warning',
    })
    return true
  } catch {
    return false
  }
}

const closeEditor = async () => {
  if (saving.value) return
  if (await confirmDiscardDrafts()) editorVisible.value = false
}

const handleEditorBeforeClose = async (done: () => void) => {
  if (saving.value) return
  if (await confirmDiscardDrafts()) done()
}

/** 填了一半的行要挡住提交，不能像以前那样静默丢掉 */
const isDraftIncomplete = (item: Draft) => {
  const touched = Boolean(
    item.start || item.end || item.activity || item.place || item.from || item.to,
  )
  if (!touched) return false
  return !item.start || !item.end || (!item.activity && item.kind !== 'travel')
}

async function submit() {
  if (drafts.value.some(isDraftIncomplete)) {
    message?.warning('有安排没填完整，请补全或删除该行')
    return
  }
  const payload = drafts.value
    .filter((item) => item.start && item.end && (item.activity || item.kind === 'travel'))
    .map((item) => ({
      start: item.start,
      end: item.end,
      kind: item.kind ?? 'stay',
      activity: item.activity || (item.kind === 'travel' ? '路上' : ''),
      place: item.kind === 'stay' ? item.place || '' : '',
      from: item.kind === 'travel' ? item.from || '' : '',
      to: item.kind === 'travel' ? item.to || '' : '',
    }))
  if (!payload.length) {
    message?.warning('至少填一条完整的时段')
    return
  }
  saving.value = true
  try {
    const response = await postRequest(`${prefix}${EP.agentFillLifePlan}`, {
      date: date.value,
      entries: payload,
    })
    if (response.data.suc) {
      apply(response.data.data)
      message?.success(response.data.info || '已写入日程')
      editorVisible.value = false
    } else {
      message?.error(response.data.info)
    }
  } catch (error) {
    console.error('写入日程失败:', error)
    message?.error('写入日程失败')
  } finally {
    saving.value = false
  }
}

async function clear() {
  if (clearing.value) return
  const confirmed = await confirmDestructiveAction({
    title: '清空当天日程',
    target: date.value,
    impact: `删除当天的 ${entries.value.length} 条安排`,
    confirmText: '清空日程',
  })
  if (!confirmed) return

  clearing.value = true
  try {
    // 后端 clear_life_plan 的 date 是 query 参数，放 body 会被忽略并清掉「今天」
    const response = await postRequest(
      `${prefix}${EP.agentClearLifePlan}?date=${encodeURIComponent(date.value)}`,
    )
    if (response.data.suc) {
      apply(response.data.data)
      message?.success(response.data.info || '已清空')
    } else {
      message?.error(response.data.info)
    }
  } catch (error) {
    console.error('清空日程失败:', error)
    message?.error('清空日程失败')
  } finally {
    clearing.value = false
  }
}

watch(date, load)
load()

defineExpose({ rows, outfit })
</script>

<style scoped>
.schedule-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.panel-header h4 {
  margin: 0;
  font-size: 16px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.date-picker {
  width: 140px;
}

.location-alert {
  padding: 8px 12px;
}

.outfit-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--bg-color);
}

.outfit-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.outfit-title {
  font-weight: 600;
  font-size: 14px;
}

.outfit-now {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.outfit-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.outfit-row label {
  width: 32px;
  flex: 0 0 32px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.outfit-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.time-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.time {
  font-family: var(--el-font-family-mono, monospace);
  white-space: nowrap;
}

.muted {
  color: var(--el-text-color-secondary);
}

.mono {
  font-family: var(--el-font-family-mono, monospace);
}

.draft-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}

.draft-error {
  margin-top: 4px;
  color: var(--el-color-danger);
  font-size: 12px;
}

.time-input {
  width: 100px;
  flex: 0 0 100px;
}

.kind-input {
  width: 120px;
  flex: 0 0 120px;
}

.place-input {
  width: 100px;
  flex: 0 0 100px;
}

.activity-input {
  flex: 1;
  min-width: 100px;
}

.dash {
  color: var(--el-text-color-secondary);
}
</style>
