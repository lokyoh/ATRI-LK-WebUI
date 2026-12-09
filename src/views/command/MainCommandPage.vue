<template>
  <div
    class="base"
    :style="{
      height: computedHeight + 'px',
      background: 'linear-gradient(to bottom right, var(--bg-color), var(--bg-color-hover))',
    }"
  >
    <el-row :gutter="12" class="command-grid h-full">
      <!-- 左列：这台机器人的身份卡与专项配置 -->
      <el-col :xs="24" :sm="24" :md="8" :span="8" class="left-column h-full">
        <div class="base-info h-full">
          <CommandLeftInfo class="h-full" />
        </div>
      </el-col>

      <!-- 右列：全局配置 + LK 插件配置 -->
      <el-col :xs="24" :sm="24" :md="16" :span="16" class="right-column h-full">
        <div class="work-info h-full">
          <div class="global-info">
            <BotStatusConfig scope="global" />
          </div>
          <div class="plugin-info">
            <LKPluginConfig class="h-full" />
          </div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import CommandLeftInfo from '@/components/command/CommandLeftInfo.vue'
import BotStatusConfig from '@/components/command/BotStatusConfig.vue'
import LKPluginConfig from '@/components/command/LKPluginConfig.vue'
import { getContentViewportHeight } from '@/utils/utils'

const windowHeight = ref(window.innerHeight)

const computedHeight = computed(() => {
  return getContentViewportHeight(windowHeight.value)
})

onMounted(() => {
  window.addEventListener('resize', handleResize)
})

function handleResize() {
  windowHeight.value = window.innerHeight
}

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<style scoped>
.base {
  overflow: auto;
  padding: 0.75rem;
}

.el-row {
  justify-content: stretch;
}

/* 左列固定宽：身份卡内容宽度稳定，头像/统计不随窗口抖动 */
.el-col.left-column {
  flex: 0 0 420px;
  width: auto;
  max-width: none;
}

.el-col.right-column {
  flex: 1 1 0;
  width: auto;
  max-width: none;
  min-width: 0;
}

.work-info {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  height: 100%;
  min-height: 0;
  padding: 0.125rem;
  overflow-y: auto;
}

/* 全局配置自适应内容高度；黑白名单列表很长时右列整体滚动 */
.global-info {
  flex: 0 0 auto;
}

/* LK 插件配置吃掉剩余高度，内部自行滚动 */
.plugin-info {
  flex: 1 1 auto;
  min-height: 320px;
  display: flex;
  flex-direction: column;
}

@media (max-width: 1024px) {
  .base {
    overflow: auto;
    padding: 0.5rem;
  }

  .el-row.h-full,
  .el-col.h-full,
  .el-col > div,
  .base-info > * {
    height: auto !important;
  }

  .el-row.h-full {
    min-height: 0;
  }

  .el-col.h-full {
    flex: none;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .el-col.left-column,
  .el-col.right-column {
    margin-bottom: 0.75rem;
  }

  .work-info {
    height: auto !important;
    overflow: visible;
    padding: 0;
  }

  .plugin-info {
    min-height: 320px;
  }
}

@media (max-width: 768px) {
  .el-row {
    flex-direction: column;
  }
}
</style>
